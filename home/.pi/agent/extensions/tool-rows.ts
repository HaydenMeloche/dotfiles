import { homedir } from "node:os";
import { isAbsolute, relative } from "node:path";
import type { ExtensionAPI, Theme, ToolRenderers } from "@earendil-works/pi-coding-agent";
import { renderDiff } from "@earendil-works/pi-coding-agent";
import { type Component, Container, Text, truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";

type Result = { content: { type: string; text?: string }[]; details?: any };
type Ctx = {
	cwd: string;
	isError: boolean;
	durationMs: number | undefined;
	outputPad: number;
	keyHint: (id: string, description: string) => string;
};
type Row = { label: string; target: string; summary?: (r: Result) => string; body?: (r: Result) => string[]; tail?: boolean };

const PREVIEW = 15;

class Header implements Component {
	constructor(
		private start: string,
		private target: string,
		private end: string,
		private pad: number,
	) {}
	render(width: number) {
		const room = Math.max(10, width - this.pad * 2 - visibleWidth(this.start) - visibleWidth(this.end));
		return [" ".repeat(this.pad) + this.start + truncateToWidth(this.target, room, "…") + this.end];
	}
	invalidate() {}
}

const textOf = (r: Result) =>
	r.content
		.filter((c) => c.type === "text")
		.map((c) => c.text ?? "")
		.join("\n");
const lines = (s: string) => s.split("\n").filter((l) => l.trim());
const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

function shortPath(p: unknown, cwd: string) {
	if (typeof p !== "string" || !p) return ".";
	if (isAbsolute(p) && p.startsWith(`${cwd}/`)) return relative(cwd, p);
	const home = homedir();
	return p.startsWith(home) ? `~${p.slice(home.length)}` : p;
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
			summary: (r) => {
				const code = textOf(r).match(/Command exited with code (\d+)/)?.[1];
				return code ? `exit ${code}` : "";
			},
			body: (r) => lines(textOf(r)),
			tail: true,
		}),
		edit: (a) => ({
			label: "Edit",
			target: shortPath(a.path, cwd),
			summary: (r) => {
				const diff: string = r.details?.diff ?? "";
				const add = diff.split("\n").filter((l) => l.startsWith("+")).length;
				const del = diff.split("\n").filter((l) => l.startsWith("-")).length;
				return diff ? `+${add} -${del}` : "";
			},
			body: (r) => (r.details?.diff ? renderDiff(r.details.diff, { filePath: a.path }).split("\n") : []),
		}),
		write: (a) => ({
			label: "Write",
			target: shortPath(a.path, cwd),
			summary: () => plural(String(a.content ?? "").split("\n").length, "line"),
		}),
		grep: (a) => ({
			label: "Grep",
			target: `${a.pattern} in ${shortPath(a.path, cwd)}${a.glob ? ` (${a.glob})` : ""}`,
			summary: (r) => (textOf(r) === "No matches found" ? "no matches" : plural(lines(textOf(r)).length, "line")),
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
	};
}

function header(theme: Theme, icon: string, row: Row, extra: string[], pad: number) {
	const details = extra.filter(Boolean).map((s) => theme.fg("dim", ` · ${s}`)).join("");
	return new Header(`${icon} ${theme.fg("accent", theme.bold(row.label))} `, theme.fg("muted", row.target), details, pad);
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

function renderer(toolName: string): ToolRenderers {
	return {
		renderShell: "self",
		renderCall(args, theme, context) {
			if (!context.isPartial) return new Container();
			const row = rows(context.cwd)[toolName](args ?? {});
			return header(theme, theme.fg("warning", "◌"), row, [], context.outputPad);
		},
		renderResult(result, { expanded, isPartial }, theme, context) {
			if (isPartial) return new Container();
			const ctx = context as unknown as Ctx;
			const args = (context as any).args ?? {};
			const row = rows(ctx.cwd)[toolName](args);
			const r = result as Result;
			const soft = toolName === "bash" && ctx.isError && /Command exited with code 1$/.test(textOf(r).trimEnd());
			const isError = ctx.isError && !soft;
			const icon = soft ? theme.fg("muted", "•") : isError ? theme.fg("error", "✗") : theme.fg("success", "✓");
			const secs = ctx.durationMs && ctx.durationMs >= 1000 ? `${(ctx.durationMs / 1000).toFixed(1)}s` : "";
			const head = header(theme, icon, row, [row.summary?.(r) ?? "", secs], ctx.outputPad);
			const body = isError ? lines(textOf(r)) : (row.body?.(r) ?? []);
			const rest = expanded || isError ? preview(theme, body, expanded, !!row.tail, isError, ctx) : [];
			if (!rest.length) return head;
			const wrapped = new Container();
			wrapped.addChild(head);
			wrapped.addChild(new Text(rest.join("\n"), ctx.outputPad, 0));
			return wrapped;
		},
	};
}

export default function (pi: ExtensionAPI) {
	const tools = Object.keys(rows(""));
	pi.registerToolRenderer((toolName, next) => (tools.includes(toolName) ? renderer(toolName) : next()));
}
