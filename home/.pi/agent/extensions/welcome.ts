import { execFile } from "node:child_process";
import { mkdir, readdir, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import type { ExtensionAPI, Theme } from "@earendil-works/pi-coding-agent";
import { VERSION } from "@earendil-works/pi-coding-agent";
import { getCapabilities, getPngDimensions, renderImage, truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";

const run = promisify(execFile);
const agentDir = process.env.PI_CODING_AGENT_DIR ?? join(homedir(), ".pi/agent");

function ago(ms: number) {
	const m = Math.round((Date.now() - ms) / 60_000);
	if (m < 1) return "just now";
	if (m < 60) return `${m}m ago`;
	const h = Math.round(m / 60);
	if (h < 24) return `${h}h ago`;
	const d = Math.round(h / 24);
	return d === 1 ? "yesterday" : `${d} days ago`;
}

function greeting(name: string) {
	const h = new Date().getHours();
	const day = new Date().getDay();
	if (h >= 1 && h < 5) return `go to bed ${name}`;
	if (h < 12) return `morning ${name}`;
	if (day === 5 && h >= 15) return `happy friday ${name}`;
	if (h < 17) return `afternoon ${name}`;
	return `evening ${name}`;
}

function center(text: string, width: number) {
	const t = truncateToWidth(text, width - 4, "…");
	const pad = width - visibleWidth(t);
	const left = Math.floor(pad / 2);
	return " ".repeat(left) + t + " ".repeat(pad - left);
}

async function gitLine(cwd: string, theme: Theme) {
	const git = (...args: string[]) => run("git", args, { cwd, timeout: 2000 }).then((r) => r.stdout.trim());
	try {
		const [branch, status, lastCommit] = await Promise.all([
			git("branch", "--show-current"),
			git("status", "--porcelain"),
			git("log", "-1", "--format=%ct").catch(() => ""),
		]);
		const dirty = status ? status.split("\n").length : 0;
		const parts = [theme.fg("accent", branch || "detached")];
		parts.push(dirty ? theme.fg("warning", `${dirty} uncommitted`) : "clean");
		if (lastCommit) parts.push(`last commit ${ago(Number(lastCommit) * 1000)}`);
		return parts.join(theme.fg("dim", " · "));
	} catch {
		return undefined;
	}
}

async function todoLines(cwd: string, theme: Theme) {
	const dir = resolve(cwd, process.env.PI_TODO_PATH?.trim() || ".pi/todos");
	const files = (await readdir(dir).catch(() => [])).filter((f) => f.endsWith(".md"));
	const todos = (
		await Promise.all(
			files.map(async (f) => {
				try {
					return JSON.parse((await readFile(join(dir, f), "utf8")).split("\n\n")[0]);
				} catch {
					return undefined;
				}
			}),
		)
	)
		.filter((t) => t && !/^(closed|done)$/i.test(t.status ?? ""))
		.sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
	const lines = todos.slice(0, 3).map((t) => `${theme.fg("dim", "todo")}  ${t.title || t.id}`);
	if (todos.length > 3) lines.push(theme.fg("dim", `+${todos.length - 3} more`));
	return lines;
}

const prQuery = `{
	mine: search(query: "is:pr is:open author:@me archived:false sort:updated-desc", type: ISSUE, first: 5) {
		issueCount
		nodes { ... on PullRequest { number url title isDraft reviewDecision repository { name } commits(last: 1) { nodes { commit { statusCheckRollup { state } } } } } }
	}
	reviews: search(query: "is:pr is:open user-review-requested:@me archived:false", type: ISSUE) { issueCount }
}`;

async function prLines(theme: Theme) {
	const { stdout } = await run("gh", ["api", "graphql", "-f", `query=${prQuery}`], { timeout: 8000 });
	const { mine, reviews } = JSON.parse(stdout).data;
	const lines = mine.nodes.map((pr: any) => {
		const ci = pr.commits.nodes[0]?.commit.statusCheckRollup?.state;
		const state = pr.isDraft
			? theme.fg("dim", "draft")
			: ci === "FAILURE" || ci === "ERROR"
				? theme.fg("error", "CI failing")
				: ci === "PENDING" || ci === "EXPECTED"
					? theme.fg("warning", "CI running")
					: pr.reviewDecision === "APPROVED"
						? theme.fg("success", "approved")
						: pr.reviewDecision === "CHANGES_REQUESTED"
							? theme.fg("warning", "changes requested")
							: "needs review";
		const title = truncateToWidth(pr.title, 40, "…");
		return `${theme.fg("dim", "pr")}  ${theme.fg("accent", `\x1b]8;;${pr.url}\x07${pr.repository.name}#${pr.number}\x1b]8;;\x07`)} ${state} ${theme.fg("dim", title)}`;
	});
	if (mine.issueCount > mine.nodes.length) lines.push(theme.fg("dim", `+${mine.issueCount - mine.nodes.length} more`));
	if (reviews.issueCount) lines.push(theme.fg("warning", `${reviews.issueCount} PR${reviews.issueCount === 1 ? "" : "s"} waiting on your review`));
	return lines;
}

const avatarPath = join(homedir(), ".cache/pi/avatar.png");

async function avatar() {
	const cached = await readFile(avatarPath, "base64").catch(() => undefined);
	if (cached) return cached;
	const { stdout } = await run("gh", ["api", "user", "-q", ".avatar_url"], { timeout: 5000 });
	await mkdir(join(homedir(), ".cache/pi"), { recursive: true });
	const jpg = `${avatarPath}.src`;
	await run("curl", ["-fsSL", "-o", jpg, `${stdout.trim()}&s=160`], { timeout: 8000 });
	await run("sips", ["-s", "format", "png", jpg, "--out", avatarPath], { timeout: 5000 });
	return readFile(avatarPath, "base64");
}

function when(ms: number) {
	const d = new Date(ms);
	const time = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
	const days = Math.round((new Date(ms).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86_400_000);
	if (days === 0) return time;
	if (days === 1) return `tomorrow ${time}`;
	return `${d.toLocaleDateString([], { month: "short", day: "numeric" })} ${time}`;
}

async function scheduleLines(theme: Theme) {
	const dir = join(agentDir, "schedule-prompts/projects");
	const files = (await readdir(dir).catch(() => [])).filter((f) => f.endsWith(".json"));
	const jobs = (
		await Promise.all(files.map((f) => readFile(join(dir, f), "utf8").then((s) => JSON.parse(s).jobs ?? []).catch(() => [])))
	)
		.flat()
		.filter((j) => j.enabled)
		.map((j) => ({ ...j, at: Date.parse(j.nextRun ?? (j.type === "once" ? j.schedule : "")) }))
		.filter((j) => j.at > Date.now())
		.sort((a, b) => a.at - b.at);
	const lines = jobs.slice(0, 2).map((j) => `${theme.fg("dim", "next")}  ${theme.fg("accent", when(j.at))} ${j.name}`);
	if (jobs.length > 2) lines.push(theme.fg("dim", `+${jobs.length - 2} more scheduled`));
	return lines;
}

export default function (pi: ExtensionAPI) {
	pi.on("session_start", async (event, ctx) => {
		if (ctx.mode !== "tui" || (event.reason !== "startup" && event.reason !== "new")) return;
		const cwd = ctx.sessionManager.getCwd();
		const name = (process.env.USER ?? "friend").toLowerCase();

		ctx.ui.setHeader((tui, theme) => {
			let repo: string | undefined;
			let todos: string[] = [];
			let prs: string[] = [];
			let scheduled: string[] = [];
			let image: { sequence: string; columns: number; rows: number } | undefined;
			if (getCapabilities().images) {
				avatar()
					.then((png) => {
						const dims = getPngDimensions(png);
						image = (dims && renderImage(png, dims, { maxWidthCells: 10, moveCursor: false })) || undefined;
						if (image) tui.requestRender();
					})
					.catch(() => {});
			}
			todoLines(cwd, theme).then((lines) => {
				todos = lines;
				if (lines.length) tui.requestRender();
			});
			prLines(theme)
				.then((lines) => {
					prs = lines;
					if (lines.length) tui.requestRender();
				})
				.catch(() => {});
			scheduleLines(theme).then((lines) => {
				scheduled = lines;
				if (lines.length) tui.requestRender();
			});
			gitLine(cwd, theme).then((line) => {
				repo = line;
				if (line) tui.requestRender();
			});
			return {
				render(width: number) {
					const paint = (t: string) => theme.fg("accent", t);
					const dim = (t: string) => theme.fg("dim", t);
					const muted = (t: string) => theme.fg("muted", t);
					const inner = width - 2;
					if (inner < 20) return [truncateToWidth(paint(greeting(name)), width)];
					const text = greeting(name);
					const model = ctx.model ? `${ctx.model.provider}/${ctx.model.id}` : "no model";
					const home = homedir();
					const where = cwd.startsWith(home) ? `~${cwd.slice(home.length)}` : cwd;
					const avatarRows: string[] = [];
					if (image && inner > image.columns + 4) {
						const left = Math.floor((inner - image.columns) / 2);
						const blank = " ".repeat(inner);
						avatarRows.push(" ".repeat(left) + image.sequence + " ".repeat(inner - left), ...Array(image.rows - 1).fill(blank), blank);
					}
					const body = [`${theme.bold(paint(text))} 👋`, ""];
					body.push(muted(`${model} · ${pi.getThinkingLevel()} effort`), dim(where), "");
					if (repo) body.push(`${dim("repo")}  ${repo}`);
					if (todos.length) body.push("", ...todos);
					if (scheduled.length) body.push("", ...scheduled);
					if (prs.length) body.push("", ...prs);
					body.push("");
					const title = ` ${paint("Pi")} v${VERSION} `;
					const top = paint("╭───") + title + paint("─".repeat(Math.max(0, inner - 3 - visibleWidth(title))) + "╮");
					return [
						top,
						paint("│") + " ".repeat(inner) + paint("│"),
						...avatarRows.map((l) => paint("│") + l + paint("│")),
						...body.map((l) => paint("│") + center(l, inner) + paint("│")),
						paint(`╰${"─".repeat(inner)}╯`),
					];
				},
				invalidate() {},
			};
		});
	});
}
