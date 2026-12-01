import { execFile } from "node:child_process";
import { closeSync, openSync, readdirSync, readFileSync, readSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { promisify } from "node:util";
import type { ExtensionAPI, Theme } from "@earendil-works/pi-coding-agent";
import { VERSION } from "@earendil-works/pi-coding-agent";
import { truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";

const run = promisify(execFile);
const DAY = 86_400_000;
const sessionsRoot = join(process.env.PI_CODING_AGENT_DIR ?? join(homedir(), ".pi/agent"), "sessions");

const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function ago(ms: number) {
	const m = Math.round((Date.now() - ms) / 60_000);
	if (m < 1) return "just now";
	if (m < 60) return `${m}m ago`;
	const h = Math.round(m / 60);
	if (h < 24) return `${h}h ago`;
	const d = Math.round(h / 24);
	return d === 1 ? "yesterday" : `${d} days ago`;
}

function streak(days: Set<string>) {
	const d = new Date();
	if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1);
	let n = 0;
	while (days.has(dayKey(d))) {
		n++;
		d.setDate(d.getDate() - 1);
	}
	return n;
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

function fileTime(file: string) {
	const m = basename(file).match(/^(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z/);
	return m ? Date.parse(`${m[1]}T${m[2]}:${m[3]}:${m[4]}.${m[5]}Z`) : 0;
}

function headerCwd(file: string) {
	const fd = openSync(file, "r");
	try {
		const buf = Buffer.alloc(1024);
		const line = buf.toString("utf8", 0, readSync(fd, buf, 0, buf.length, 0)).split("\n")[0];
		return JSON.parse(line).cwd as string;
	} catch {
		return undefined;
	} finally {
		closeSync(fd);
	}
}

function lastSession(dir: string, current: string | undefined) {
	let files: string[];
	try {
		files = readdirSync(dir).filter((f) => f.endsWith(".jsonl")).map((f) => join(dir, f));
	} catch {
		return undefined;
	}
	const file = files.filter((f) => f !== current).sort().pop();
	if (!file) return undefined;
	let title: string | undefined;
	let firstPrompt: string | undefined;
	let last = fileTime(file);
	for (const line of readFileSync(file, "utf8").split("\n")) {
		if (!line) continue;
		try {
			const e = JSON.parse(line);
			if (e.timestamp) last = Date.parse(e.timestamp) || last;
			if (e.type === "session_info" && e.name) title = e.name;
			if (!firstPrompt && e.type === "message" && e.message?.role === "user") {
				const c = e.message.content;
				const text = typeof c === "string" ? c : c?.find?.((b: { type: string }) => b.type === "text")?.text;
				if (text) firstPrompt = text.replace(/\s+/g, " ").trim();
			}
		} catch {}
	}
	const label = title ?? (firstPrompt ? `"${firstPrompt}"` : undefined);
	return label ? { label, at: last } : undefined;
}

function piStats() {
	const days = new Set<string>();
	const perProject = new Map<string, number>();
	let today = 0;
	let week = 0;
	const todayKey = dayKey(new Date());
	for (const dir of readdirSync(sessionsRoot, { withFileTypes: true })) {
		if (!dir.isDirectory()) continue;
		const path = join(sessionsRoot, dir.name);
		for (const f of readdirSync(path)) {
			if (!f.endsWith(".jsonl")) continue;
			const t = fileTime(f);
			if (!t) continue;
			days.add(dayKey(new Date(t)));
			if (dayKey(new Date(t)) === todayKey) today++;
			if (Date.now() - t < 7 * DAY) {
				week++;
				perProject.set(path, (perProject.get(path) ?? 0) + 1);
			}
		}
	}
	const top = [...perProject].sort((a, b) => b[1] - a[1])[0];
	let topName: string | undefined;
	if (top) {
		const newest = readdirSync(top[0]).filter((f) => f.endsWith(".jsonl")).sort().pop();
		const cwd = newest && headerCwd(join(top[0], newest));
		topName = cwd ? basename(cwd) : undefined;
	}
	return { today, week, streak: streak(days), topName };
}

async function gitLine(cwd: string, theme: Theme) {
	const git = (...args: string[]) => run("git", args, { cwd, timeout: 2000 }).then((r) => r.stdout.trim());
	try {
		const [branch, status, lastCommit, email] = await Promise.all([
			git("branch", "--show-current"),
			git("status", "--porcelain"),
			git("log", "-1", "--format=%ct").catch(() => ""),
			git("config", "user.email").catch(() => ""),
		]);
		const mine = email ? await git("log", `--author=${email}`, "--since=90.days", "--format=%cd", "--date=short").catch(() => "") : "";
		const dirty = status ? status.split("\n").length : 0;
		const parts = [theme.fg("accent", branch || "detached")];
		parts.push(dirty ? theme.fg("warning", `${dirty} uncommitted`) : "clean");
		if (lastCommit) parts.push(`last commit ${ago(Number(lastCommit) * 1000)}`);
		const s = streak(new Set(mine.split("\n").filter(Boolean)));
		if (s > 1) parts.push(`${s}-day commit streak`);
		return parts.join(theme.fg("dim", " · "));
	} catch {
		return undefined;
	}
}

function findRepos(dir: string, depth: number): string[] {
	let entries;
	try {
		entries = readdirSync(dir, { withFileTypes: true });
	} catch {
		return [];
	}
	if (entries.some((e) => e.name === ".git")) return [dir];
	if (depth === 0) return [];
	return entries
		.filter((e) => e.isDirectory() && !e.name.startsWith(".") && e.name !== "node_modules")
		.flatMap((e) => findRepos(join(dir, e.name), depth - 1));
}

async function weekLine(theme: Theme) {
	const repos = findRepos(process.env.CODE_DIR ?? join(homedir(), "code"), 3);
	const logs = await Promise.all(
		repos.map(async (cwd) => {
			const git = (...args: string[]) => run("git", args, { cwd, timeout: 3000 }).then((r) => r.stdout.trim());
			try {
				const email = await git("config", "user.email");
				return await git("log", "--branches", `--author=${email}`, "--since=7.days", "--shortstat", "--format=@%cd", "--date=short");
			} catch {
				return "";
			}
		}),
	);
	let commits = 0;
	let added = 0;
	let removed = 0;
	let active = 0;
	for (const log of logs) {
		if (log) active++;
		for (const line of log.split("\n")) {
			if (line.startsWith("@")) commits++;
			added += Number(line.match(/(\d+) insertion/)?.[1] ?? 0);
			removed += Number(line.match(/(\d+) deletion/)?.[1] ?? 0);
		}
	}
	if (!commits) return "no commits this week";
	return [
		`${commits} commit${commits === 1 ? "" : "s"} in ${active} repo${active === 1 ? "" : "s"}`,
		`${theme.fg("success", `+${added}`)} ${theme.fg("error", `-${removed}`)}`,
	].join(theme.fg("dim", " · "));
}

export default function (pi: ExtensionAPI) {
	pi.on("session_start", async (event, ctx) => {
		if (ctx.mode !== "tui" || event.reason !== "startup") return;
		const cwd = ctx.sessionManager.getCwd();
		const name = (process.env.USER ?? "friend").toLowerCase();
		let last: ReturnType<typeof lastSession>;
		let stats: ReturnType<typeof piStats> | undefined;
		try {
			last = lastSession(ctx.sessionManager.getSessionDir(), ctx.sessionManager.getSessionFile());
		} catch {}
		try {
			stats = piStats();
		} catch {}

		ctx.ui.setHeader((tui, theme) => {
			let repo: string | undefined;
			let week: string | undefined;
			weekLine(theme).then((line) => {
				week = line;
				tui.requestRender();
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
					const body = ["", theme.bold(paint(text)), ""];
					body.push(muted(`${model} · ${pi.getThinkingLevel()} effort`), dim(where), "");
					if (last) {
						const title = truncateToWidth(last.label, Math.max(10, inner - 30), "…");
						body.push(`${dim("last")}  ${title} ${dim(`· ${ago(last.at)}`)}`);
					}
					if (repo) body.push(`${dim("repo")}  ${repo}`);
					if (week) body.push(`${dim("week")}  ${week}`);
					if (stats) {
						const parts = [`${stats.today} today`, `${stats.week} this week`];
						if (stats.streak > 1) parts.push(`${stats.streak}-day streak`);
						if (stats.topName) parts.push(`mostly ${stats.topName}`);
						body.push(`${dim("pi")}  ${parts.join(dim(" · "))}`);
					}
					body.push("");
					const title = ` ${paint("Pi")} v${VERSION} `;
					const top = paint("╭───") + title + paint("─".repeat(Math.max(0, inner - 3 - visibleWidth(title))) + "╮");
					return [
						top,
						...body.map((l) => paint("│") + center(l, inner) + paint("│")),
						paint(`╰${"─".repeat(inner)}╯`),
					];
				},
				invalidate() {},
			};
		});
	});
}
