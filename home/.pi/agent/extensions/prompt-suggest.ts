import { CustomEditor, type ExtensionAPI, type ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Key, matchesKey, truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";

const PROMPT = `Below is the last message a coding agent sent to its user. Write the reply the user is most likely to send back: an instruction or answer from the user to the agent, never a question or offer from the agent. Keep it short and plain, lowercase is fine. If the agent asked something or offered a next step, answer it (e.g. "go ahead and build it", "yes do 1 and 3"). Reply with the user's message only, on one line, no quotes. If there's no obvious reply, reply with NONE.

Agent's last message:
`;

const CURSOR_END = /(\x1b_pi:\/fc\x07)( *)/;

let suggestion: string | undefined;
let requestRender: (() => void) | undefined;
let dim = (text: string) => `\x1b[2m${text}\x1b[22m`;

class SuggestEditor extends CustomEditor {
	handleInput(data: string) {
		if (suggestion && !this.getText() && (matchesKey(data, Key.tab) || matchesKey(data, Key.right))) {
			this.setText(suggestion);
			suggestion = undefined;
			return;
		}
		super.handleInput(data);
	}

	render(width: number) {
		const lines = super.render(width);
		if (!suggestion || this.getText()) return lines;
		const i = lines.findIndex((line) => CURSOR_END.test(line));
		if (i < 0) return lines;
		lines[i] = lines[i]!.replace(CURSOR_END, (_match, end: string, pad: string) => {
			const ghost = truncateToWidth(suggestion!, pad.length, "…");
			return end + dim(ghost) + " ".repeat(Math.max(0, pad.length - visibleWidth(ghost)));
		});
		return lines;
	}
}

function textOf(content: unknown) {
	if (typeof content === "string") return content;
	if (!Array.isArray(content)) return "";
	return content
		.filter((c) => c?.type === "text")
		.map((c) => c.text)
		.join("\n");
}

function lastReply(ctx: ExtensionContext) {
	const branch = ctx.sessionManager.getBranch();
	for (let i = branch.length - 1; i >= 0; i--) {
		const entry = branch[i]!;
		if (entry.type !== "message") continue;
		const { role, content } = entry.message as { role: string; content: unknown };
		if (role === "user") return "";
		if (role !== "assistant") continue;
		const text = textOf(content).trim();
		if (text) return text.slice(-6000);
	}
	return "";
}

async function suggest(ctx: ExtensionContext, signal: AbortSignal) {
	const model = ctx.modelRegistry.find("claude-code", "claude-haiku-5-5") ?? ctx.model;
	if (!model || !ctx.modelRegistry.hasConfiguredAuth(model)) return undefined;
	const reply = lastReply(ctx);
	if (!reply) return undefined;
	const response = await ctx.modelRegistry.complete(
		model,
		{ messages: [{ role: "user", content: [{ type: "text", text: PROMPT + reply }], timestamp: Date.now() }] },
		{ cacheRetention: "none", signal },
	);
	const text = textOf(response.content).trim().split("\n")[0]?.replace(/^["'`]|["'`]$/g, "").trim();
	return text && text !== "NONE" && text.length <= 500 ? text : undefined;
}

export default function (pi: ExtensionAPI) {
	let controller: AbortController | undefined;

	const clear = () => {
		controller?.abort();
		controller = undefined;
		if (suggestion) {
			suggestion = undefined;
			requestRender?.();
		}
	};

	pi.on("session_start", (_event, ctx) => {
		clear();
		if (ctx.mode !== "tui") return;
		dim = (text) => ctx.ui.theme.fg("dim", text);
		ctx.ui.setEditorComponent((tui, theme, keybindings) => {
			requestRender = () => tui.requestRender();
			return new SuggestEditor(tui, theme, keybindings);
		});
	});

	pi.on("agent_start", clear);
	pi.on("input", clear);

	pi.on("agent_settled", (event, ctx) => {
		clear();
		if (event.aborted || ctx.mode !== "tui") return;
		const own = new AbortController();
		controller = own;
		suggest(ctx, own.signal)
			.then((text) => {
				if (!text || own.signal.aborted || !ctx.isIdle()) return;
				suggestion = text;
				requestRender?.();
			})
			.catch(() => {})
			.finally(() => {
				if (controller === own) controller = undefined;
			});
	});
}
