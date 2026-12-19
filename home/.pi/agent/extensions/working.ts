import { homedir } from "node:os";
import { isAbsolute, relative } from "node:path";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";

function shortPath(p: unknown, cwd: string) {
	if (typeof p !== "string" || !p) return ".";
	if (isAbsolute(p) && p.startsWith(`${cwd}/`)) return relative(cwd, p);
	const home = homedir();
	return p.startsWith(home) ? `~${p.slice(home.length)}` : p;
}

function clip(s: string, n = 40) {
	const line = s.split("\n")[0].trim();
	return line.length > n ? `${line.slice(0, n - 1)}…` : line;
}

function describe(tool: string, a: any, cwd: string) {
	switch (tool) {
		case "read":
			return `reading ${shortPath(a.path, cwd)}`;
		case "bash":
			return `running ${clip(String(a.command ?? ""))}`;
		case "edit":
		case "write":
			return `editing ${shortPath(a.path, cwd)}`;
		case "apply_patch":
			return "applying patch";
		case "grep":
		case "find":
		case "ls":
			return `searching ${shortPath(a.path, cwd)}`;
		case "web_search":
		case "source_check":
			return "searching the web";
		case "fetch_content":
			return `fetching ${clip(String(a.url ?? a.urls?.[0] ?? "").replace(/^https?:\/\//, ""))}`;
		case "subagent":
			return "waiting on subagent";
		case "bg_wait":
			return "waiting on background work";
		case "ask_user_question":
			return "waiting for your answer";
	}
	return `running ${tool}`;
}

export default function (pi: ExtensionAPI) {
	const running = new Map<string, string>();
	let phase = "thinking";
	let active = false;
	let ui: ExtensionContext["ui"] | undefined;

	const update = () => {
		if (!ui || !active) return;
		const tools = [...running.values()];
		const what = tools.length ? tools[0] + (tools.length > 1 ? ` +${tools.length - 1} more` : "") : phase;
		ui.setWorkingMessage(`${what[0].toUpperCase()}${what.slice(1)}`);
	};

	const stop = () => {
		active = false;
		running.clear();
		ui?.setWorkingMessage();
	};

	pi.on("agent_start", (_event, ctx) => {
		if (ctx.mode !== "tui") return;
		ui = ctx.ui;
		active = true;
		phase = "thinking";
		update();
	});

	pi.on("message_update", (event) => {
		const type = event.assistantMessageEvent?.type ?? "";
		const next = type.startsWith("thinking") ? "thinking" : type.startsWith("text") ? "writing" : type.startsWith("toolcall") ? "preparing tool call" : phase;
		if (next === phase) return;
		phase = next;
		update();
	});

	pi.on("tool_execution_start", (event, ctx) => {
		if (event.parentToolCallId) return;
		running.set(event.toolCallId, describe(event.toolName, event.args ?? {}, ctx.cwd));
		phase = "thinking";
		update();
	});

	pi.on("tool_execution_end", (event) => {
		if (!running.delete(event.toolCallId)) return;
		update();
	});

	pi.on("agent_settled", stop);
	pi.on("session_shutdown", stop);
}
