import { homedir } from "node:os";
import { isAbsolute, relative } from "node:path";
import type { ExtensionAPI, Theme, ToolRenderers } from "@earendil-works/pi-coding-agent";
import { type Component, Container, Text, truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";

type Result = { content: { type: string; text?: string }[]; details?: any };
type Ctx = {
	cwd: string;
	isError: boolean;
	durationMs: number | undefined;
	outputPad: number;
	keyHint: (id: string, description: string) => string;
};
type Body = (theme: Theme, width: number) => string[];
type Row = {
	label: string;
	target: string;
	summary?: (r: Result, isError: boolean) => string;
	body?: (r: Result) => string[];
	files?: (r: Result) => { name: string; stats: string }[];
	diff?: (r: Result) => string[];
	tail?: boolean;
};

const PREVIEW = 15;
const DIFF_PREVIEW = 8;
const LABEL = 8;

class Header implements Component {
	constructor(
		private start: string,
		private target: string,
		private end: string,
		private pad: number,
	) {}
	render(width: number) {
		const inner = width - this.pad * 2;
		const end = this.end ? ` ${this.end}` : "";
		const room = Math.max(10, inner - visibleWidth(this.start) - visibleWidth(end));
		const target = truncateToWidth(this.target, room, "…");
		const gap = Math.max(0, inner - visibleWidth(this.start) - visibleWidth(target) - visibleWidth(end));
		return [" ".repeat(this.pad) + this.start + target + " ".repeat(gap) + end];
	}
	invalidate() {}
}

class Lines implements Component {
	constructor(
		private draw: Body,
		private theme: Theme,
		private pad: number,
	) {}
	render(width: number) {
		const pad = " ".repeat(this.pad);
		return this.draw(this.theme, width - this.pad * 2).map((l) => pad + l);
	}
	invalidate() {}
}

const textOf = (r: Result) =>
	r.content
		.filter((c) => c.type === "text")
		.map((c) => c.text ?? "")
		.join("\n");
const lines = (s: string) => s.split("\n").filter((l) => l.trim());
const plural = (n: number, word: string, many = `${word}s`) => `${n.toLocaleString()} ${n === 1 ? word : many}`;
const noProtocol = (u: unknown) => String(u ?? "").replace(/^https?:\/\/(www\.)?/, "");

function shortPath(p: unknown, cwd: string) {
	if (typeof p !== "string" || !p) return ".";
	if (isAbsolute(p) && p.startsWith(`${cwd}/`)) return relative(cwd, p);
	const home = homedir();
	return p.startsWith(home) ? `~${p.slice(home.length)}` : p;
}

function bashOutput(r: Result) {
	const text = textOf(r).replace(/\n*Command exited with code \d+\s*$/, "");
	return { out: lines(text), code: textOf(r).match(/Command exited with code (\d+)\s*$/)?.[1] };
}

function mainCommand(command: string) {
	const first = command.split("\n")[0].replace(/^\s*cd\s+[^&;]+(&&|;)\s*/, "");
	return first.trim().split(/\s+/)[0] ?? "";
}

function bashSummary(command: string, r: Result) {
	const { out, code } = bashOutput(r);
	const cmd = mainCommand(command);
	const text = out.join("\n");
	if (/^(rg|grep|ag)$/.test(cmd)) return out.length ? plural(out.length, "match", "matches") : "no matches";
	if (/^git$/.test(cmd) && /\bstatus\b/.test(command)) {
		if (!out.length) return "clean";
		const fresh = out.filter((l) => l.startsWith("??")).length;
		return [out.length - fresh && `${out.length - fresh} changed`, fresh && `${fresh} new`].filter(Boolean).join(", ");
	}
	const passed = text.match(/(\d+) (passed|passing)/)?.[1];
	const failed = text.match(/(\d+) (failed|failing)/)?.[1];
	if (passed || failed) return [failed && `${failed} failed`, passed && `${passed} passed`].filter(Boolean).join(", ");
	if (code) return `exit ${code}`;
	return out.length ? plural(out.length, "line") : "";
}

function diffStats(diff: string) {
	const all = diff.split("\n");
	return { add: all.filter((l) => /^\+\s*\d/.test(l)).length, del: all.filter((l) => /^-\s*\d/.test(l)).length };
}

function stats(add?: number, del?: number) {
	return [add && `+${add}`, del && `−${del}`].filter(Boolean).join(" ");
}

function changed(a: string, b: string) {
	let start = 0;
	while (start < a.length && start < b.length && a[start] === b[start]) start++;
	let end = 0;
	while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
	return { start, aEnd: a.length - end, bEnd: b.length - end };
}

function diffBody(diff: string): Body {
	return (theme, width) => {
		const parsed = diff.split("\n").map((l) => {
			const m = l.match(/^([+\- ])(\s*\d*)\s(.*)$/);
			return m ? { sign: m[1], num: m[2], text: m[3].replace(/\t/g, "   ") } : { sign: " ", num: "", text: l };
		});
		const emphasis = new Map<number, [number, number]>();
		for (let i = 0; i + 1 < parsed.length; i++) {
			const [a, b] = [parsed[i], parsed[i + 1]];
			const lone = parsed[i - 1]?.sign !== "-" && parsed[i + 2]?.sign !== "+";
			if (a.sign === "-" && b.sign === "+" && lone) {
				const c = changed(a.text, b.text);
				if (c.aEnd > c.start) emphasis.set(i, [c.start, c.aEnd]);
				if (c.bEnd > c.start) emphasis.set(i + 1, [c.start, c.bEnd]);
			}
		}
		return parsed.map((p, i) => {
			const span = emphasis.get(i);
			const text = span ? p.text.slice(0, span[0]) + theme.inverse(p.text.slice(span[0], span[1])) + p.text.slice(span[1]) : p.text;
			const num = theme.fg("dim", `${p.num} │`);
			if (p.sign === " ") return truncateToWidth(`${num}   ${theme.fg("toolDiffContext", text)}`, width, "…");
			const color = p.sign === "+" ? "toolDiffAdded" : "toolDiffRemoved";
			const bg = p.sign === "+" ? "toolSuccessBg" : "toolErrorBg";
			const line = truncateToWidth(`${num} ${theme.fg(color, `${p.sign} ${text}`)}`, width, "…", true);
			return theme.bg(bg, line);
		});
	};
}

function prSummary(text: string) {
	const state = text.split("\n")[2]?.split(" · ")[0]?.toLowerCase() ?? "";
	const checks = text.match(/checks: \w+ · (\d+) ok, (\d+) failing, (\d+) running/);
	const review = text.match(/review: (\w+)/)?.[1];
	const threads = Number(text.match(/unresolved threads: (\d+)/)?.[1] ?? 0);
	const ci = !checks ? "" : checks[2] !== "0" ? `${checks[2]} failing` : checks[3] !== "0" ? `${checks[3]} running` : "checks ok";
	const reviewed = review === "APPROVED" ? "approved" : review === "CHANGES_REQUESTED" ? "changes requested" : "";
	return [state, ci, reviewed, threads && plural(threads, "thread")].filter(Boolean).join(" · ");
}

function when(schedule: unknown) {
	const s = String(schedule ?? "");
	const date = /^\d{4}-\d\d-\d\dT/.test(s) ? new Date(s) : undefined;
	if (!date || Number.isNaN(date.getTime())) return s;
	return date.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function monitorSource(a: any) {
	if (a.gh_pr) return `PR ${String(a.gh_pr).match(/(\d+)\/?$/)?.[1] ?? a.gh_pr}`;
	if (a.gh_run) return `run ${a.gh_run}`;
	if (a.file) return "file";
	if (a.url) return "url";
	if (a.pid) return `pid ${a.pid}`;
	return a.command ? "command" : "";
}

function patchFiles(input: unknown) {
	return [...String(input ?? "").matchAll(/^\*\*\* (Add|Update|Delete) File: (.+)$/gm)].map((m) => m[2].trim());
}

function rows(cwd: string): Record<string, (args: any) => Row> {
	return {
		read: (a) => ({
			label: "Read",
			target: shortPath(a.path, cwd) + (a.offset || a.limit ? `:${a.offset ?? 1}${a.limit ? `+${a.limit}` : ""}` : ""),
			summary: (r) => (r.content[0]?.type === "image" ? "image" : plural(textOf(r).split("\n").length, "line")),
			body: (r) => textOf(r).split("\n"),
		}),
		bash: (a) => ({
			label: "Bash",
			target: String(a.command ?? "").split("\n")[0],
			summary: (r) => bashSummary(String(a.command ?? ""), r),
			body: (r) => bashOutput(r).out,
			tail: true,
		}),
		edit: (a) => ({
			label: "Edit",
			target: shortPath(a.path, cwd),
			summary: (r) => {
				const { add, del } = diffStats(r.details?.diff ?? "");
				return stats(add, del);
			},
			diff: (r) => (r.details?.diff ? [r.details.diff] : []),
		}),
		write: (a) => ({
			label: "Write",
			target: shortPath(a.path, cwd),
			summary: () => plural(String(a.content ?? "").split("\n").length, "line"),
		}),
		apply_patch: (a) => {
			const names = patchFiles(a.input);
			return {
				label: "Patch",
				target: names.length === 1 ? shortPath(names[0], cwd) : plural(names.length, "file"),
				summary: (r) => {
					const files: any[] = r.details?.files ?? [];
					return stats(
						files.reduce((n, f) => n + (f.added ?? 0), 0),
						files.reduce((n, f) => n + (f.removed ?? 0), 0),
					);
				},
				files: (r) => {
					const files: any[] = r.details?.files ?? [];
					if (files.length < 2) return [];
					const kind: Record<string, string> = { add: "A", update: "M", delete: "D" };
					return files.map((f) => ({
						name: `${kind[f.kind] ?? "?"} ${shortPath(f.path, cwd)}${f.moveTo ? ` → ${shortPath(f.moveTo, cwd)}` : ""}`,
						stats: stats(f.added, f.removed),
					}));
				},
				diff: (r) => (r.details?.files ?? []).map((f: any) => f.diff).filter(Boolean),
			};
		},
		grep: (a) => ({
			label: "Grep",
			target: `${a.pattern} in ${shortPath(a.path, cwd)}${a.glob ? ` (${a.glob})` : ""}`,
			summary: (r) => (textOf(r) === "No matches found" ? "no matches" : plural(lines(textOf(r)).length, "match", "matches")),
			body: (r) => lines(textOf(r)),
		}),
		find: (a) => ({
			label: "Find",
			target: `${a.pattern} in ${shortPath(a.path, cwd)}`,
			summary: (r) => (textOf(r).startsWith("No files found") ? "no files" : plural(lines(textOf(r)).length, "file")),
			body: (r) => lines(textOf(r)),
		}),
		ls: (a) => ({
			label: "List",
			target: shortPath(a.path, cwd),
			summary: (r) => (textOf(r) === "(empty directory)" ? "empty" : plural(lines(textOf(r)).length, "entry", "entries")),
			body: (r) => lines(textOf(r)),
		}),
		web_search: (a) => {
			const queries: string[] = a.queries ?? (a.query ? [a.query] : []);
			return {
				label: "Search",
				target: `"${queries[0] ?? ""}"${queries.length > 1 ? ` +${queries.length - 1} more` : ""}`,
				summary: (r) => (r.details?.totalResults !== undefined ? plural(r.details.totalResults, "result") : ""),
				body: (r) => lines(textOf(r)),
			};
		},
		fetch_content: (a) => {
			const urls: string[] = a.urls ?? (a.url ? [a.url] : []);
			return {
				label: "Fetch",
				target: noProtocol(urls[0]) + (urls.length > 1 ? ` +${urls.length - 1} more` : ""),
				summary: (r) => plural(textOf(r).split("\n").length, "line"),
				body: (r) => textOf(r).split("\n"),
			};
		},
		get_search_content: (a) => ({
			label: "Content",
			target: a.url ? noProtocol(a.url) : a.findText ? `find "${[a.findText].flat().join('", "')}"` : (a.query ?? a.responseId ?? ""),
			summary: (r) => plural(textOf(r).split("\n").length, "line"),
			body: (r) => textOf(r).split("\n"),
		}),
		pr_glance: (a) => ({
			label: "PR",
			target: String(a.pr ?? "").replace(/^https:\/\/github\.com\/[^/]+\/([^/]+)\/pull\/(\d+).*/, "$1#$2").replace(/^[^/#]+\//, ""),
			summary: (r) => prSummary(textOf(r)),
			body: (r) => textOf(r).split("\n"),
		}),
		schedule_prompt: (a) => {
			const name = a.name ?? a.jobId ?? "";
			return {
				label: "Schedule",
				target: a.action === "list" || a.action === "cleanup" ? a.action : `${a.action} ${name}`.trim(),
				summary: (r) => {
					if (a.action === "list") return plural(r.details?.jobs?.length ?? 0, "job");
					const job = r.details?.jobs?.[0];
					if (a.action !== "add" || !job) return "";
					return a.type === "once" ? `once · ${when(job.schedule)}` : `${a.type ?? "cron"} · ${job.schedule}`;
				},
				body: (r) => textOf(r).split("\n"),
			};
		},
		monitor: (a) => ({
			label: "Monitor",
			target: String(a.description ?? ""),
			summary: (r) => [r.details?.id, monitorSource(a)].filter(Boolean).join(" · "),
			body: (r) => lines(textOf(r)),
		}),
		monitor_stop: (a) => ({
			label: "Monitor",
			target: `stop ${a.id ?? ""}`,
			summary: (r) => (/^Stopped/.test(textOf(r)) ? "stopped" : ""),
			body: (r) => lines(textOf(r)),
		}),
		source_check: (a) => ({
			label: "Check",
			target: String(a.claim ?? ""),
			summary: (r) => (r.details?.sourceCount !== undefined ? plural(r.details.sourceCount, "source") : ""),
			body: (r) => lines(textOf(r)),
		}),
	};
}

function rowFor(toolName: string, cwd: string, args: any) {
	return rows(cwd)[toolName](args);
}

function header(theme: Theme, icon: string, row: Row, extra: string[], pad: number) {
	const end = extra.filter(Boolean).join(" · ");
	const label = theme.fg("accent", theme.bold(row.label.padEnd(LABEL)));
	return new Header(`${icon} ${label} `, theme.fg("muted", row.target), theme.fg("dim", end), pad);
}

function preview(theme: Theme, body: string[], expanded: boolean, tail: boolean, error: boolean, ctx: Ctx) {
	if (!body.length) return [];
	const shown = expanded ? body : tail ? body.slice(-PREVIEW) : body.slice(0, PREVIEW);
	const hidden = body.length - shown.length;
	const color = (l: string) => (error ? theme.fg("error", l) : theme.fg("toolOutput", l));
	const more = theme.fg("dim", `… ${plural(hidden, "more line")}, `) + ctx.keyHint("app.tools.expand", "to expand");
	const out = shown.map(color);
	if (hidden) tail ? out.unshift(more) : out.push(more);
	return out.map((l, i) => theme.fg("dim", i === out.length - 1 ? "└ " : "│ ") + l);
}

function diffPreview(diffs: string[], expanded: boolean, ctx: Ctx): Body {
	return (theme, width) => {
		const all = diffs.flatMap((d, i) => [...(i ? [""] : []), ...diffBody(d)(theme, width)]);
		if (expanded || all.length <= DIFF_PREVIEW) return all;
		const more = theme.fg("dim", `… ${plural(all.length - DIFF_PREVIEW, "more line")}, `) + ctx.keyHint("app.tools.expand", "to expand");
		return [...all.slice(0, DIFF_PREVIEW), more];
	};
}

function renderer(toolName: string): ToolRenderers {
	return {
		renderShell: "self",
		renderCall(args, theme, context) {
			if (!context.isPartial) return new Container();
			const row = rowFor(toolName, context.cwd, args ?? {});
			return header(theme, theme.fg("warning", "◌"), row, [], context.outputPad);
		},
		renderResult(result, { expanded, isPartial }, theme, context) {
			if (isPartial) return new Container();
			const ctx = context as unknown as Ctx;
			const args = (context as any).args ?? {};
			const row = rowFor(toolName, ctx.cwd, args);
			const r = result as Result;
			const soft = toolName === "bash" && ctx.isError && /Command exited with code 1\s*$/.test(textOf(r)) && !bashOutput(r).out.length;
			const isError = ctx.isError && !soft;
			const icon = soft ? theme.fg("muted", "•") : isError ? theme.fg("error", "✗") : theme.fg("success", "✓");
			const secs = ctx.durationMs && ctx.durationMs >= 1000 ? `${(ctx.durationMs / 1000).toFixed(1)}s` : "";
			const head = header(theme, icon, row, [row.summary?.(r, isError) ?? "", secs], ctx.outputPad);
			const wrapped = new Container();
			wrapped.addChild(head);
			if (isError) {
				const body = toolName === "bash" ? bashOutput(r).out : lines(textOf(r));
				const rest = preview(theme, body, expanded, !!row.tail, true, ctx);
				if (rest.length) wrapped.addChild(new Text(rest.join("\n"), ctx.outputPad, 0));
				return wrapped;
			}
			const list = row.files?.(r) ?? [];
			for (const f of list) wrapped.addChild(new Header("  ", theme.fg("toolOutput", f.name), theme.fg("dim", f.stats), ctx.outputPad));
			const diffs = row.diff?.(r) ?? [];
			if (diffs.length && (expanded || !list.length)) wrapped.addChild(new Lines(diffPreview(diffs, expanded, ctx), theme, ctx.outputPad + 2));
			if (!row.diff && expanded) {
				const rest = preview(theme, row.body?.(r) ?? [], expanded, !!row.tail, false, ctx);
				if (rest.length) wrapped.addChild(new Text(rest.join("\n"), ctx.outputPad, 0));
			}
			return wrapped;
		},
	};
}

export default function (pi: ExtensionAPI) {
	const tools = Object.keys(rows(""));
	pi.registerToolRenderer((toolName, next) => (tools.includes(toolName) ? renderer(toolName) : next()));
}
