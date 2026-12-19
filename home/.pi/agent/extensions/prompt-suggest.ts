import { CustomEditor, type ExtensionAPI, type ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Key, matchesKey, truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";

const PROMPT = `[SUGGESTION MODE: Suggest what the user might naturally type next into their coding agent.]

FIRST: Look at the user's recent messages and original request.

Your job is to predict what THEY would type - not what you think they should do.

THE TEST: Would they think "I was just about to type that"?

EXAMPLES:
User asked "fix the bug and run tests", bug is fixed → "run the tests"
After code written → "try it out"
Agent offers options → suggest the one the user would likely pick, based on conversation
Agent asks to continue → "yes" or "go ahead"
Task complete, obvious follow-up → "commit this" or "push it"
After error or misunderstanding → NONE (let them assess/correct)

Be specific: "run the tests" beats "continue". Name things, never their list number or letter: "fix the login timeout", not "fix 2" or "do A".

NEVER SUGGEST:
- Evaluative ("looks good", "thanks")
- Questions ("what about...?")
- Agent-voice ("Let me...", "I'll...", "Here's...")
- New ideas they didn't ask about
- Multiple sentences

Reply NONE if the next step isn't obvious from what the user said.

Reply NONE if a suggestion could be unsafe or inappropriate, including any sensitive topic (security incidents, credentials, harm, private data).

Format: 2-12 words, match the user's style. Or NONE.

Reply with ONLY the suggestion, no quotes or explanation.

Conversation:
`;

const AGENT_VOICE = /^(let me|i'll|i've|i'm|i can|i would|i think|here's|here is|sure,|of course|certainly)\b/i;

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

function conversation(ctx: ExtensionContext) {
	const turns: string[] = [];
	let users = 0;
	let replied = false;
	const branch = ctx.sessionManager.getBranch();
	for (let i = branch.length - 1; i >= 0 && users < 4; i--) {
		const entry = branch[i]!;
		if (entry.type !== "message") continue;
		const { role, content } = entry.message as { role: string; content: unknown };
		if (role !== "user" && role !== "assistant") continue;
		const text = textOf(content).trim();
		if (!text) continue;
		if (role === "user") {
			if (!replied) return "";
			users++;
			turns.unshift(`User: ${text.slice(0, 1500)}`);
		} else {
			turns.unshift(`Agent: ${replied ? text.slice(-1500) : text.slice(-6000)}`);
			replied = true;
		}
	}
	return turns.join("\n\n");
}

function clean(raw: string) {
	const text = raw.trim().split("\n")[0]?.replace(/^["'`]+|["'`]+$/g, "").trim() ?? "";
	if (!text || /^none\b/i.test(text) || text.length > 200) return undefined;
	if (text.endsWith("?") || AGENT_VOICE.test(text)) return undefined;
	return text;
}

async function suggest(ctx: ExtensionContext, signal: AbortSignal) {
	const model = ctx.modelRegistry.find("claude-code", "claude-haiku-5-5") ?? ctx.model;
	if (!model || !ctx.modelRegistry.hasConfiguredAuth(model)) return undefined;
	const recent = conversation(ctx);
	if (!recent) return undefined;
	const response = await ctx.modelRegistry.complete(
		model,
		{ messages: [{ role: "user", content: [{ type: "text", text: PROMPT + recent }], timestamp: Date.now() }] },
		{ cacheRetention: "none", signal },
	);
	return clean(textOf(response.content));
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
