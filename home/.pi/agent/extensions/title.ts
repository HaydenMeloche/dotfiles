import { basename } from "node:path";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";

const PROMPT = `Name this coding session in 2-5 words, sentence case, no punctuation or quotes. Reply with the name only.

Request:
`;

async function nameFor(prompt: string, ctx: ExtensionContext) {
	const model = ctx.modelRegistry.find("claude-code", "claude-haiku-5-5") ?? ctx.model;
	if (!model || !ctx.modelRegistry.hasConfiguredAuth(model)) return undefined;
	const response = await ctx.modelRegistry.complete(
		model,
		{ messages: [{ role: "user", content: [{ type: "text", text: PROMPT + prompt.slice(0, 2000) }], timestamp: Date.now() }] },
		{ cacheRetention: "none" },
	);
	const text = response.content
		.filter((c) => c.type === "text")
		.map((c) => c.text)
		.join("")
		.trim()
		.split("\n")[0]
		?.replace(/["'`.]/g, "")
		.trim();
	return text && text.length <= 60 ? text : undefined;
}

export default function (pi: ExtensionAPI) {
	let pending = false;
	let herdrTab = false;

	const renameHerdrTab = (ctx: ExtensionContext) => {
		if (!herdrTab) return;
		const label = pi.getSessionName() || basename(ctx.cwd);
		pi.exec(process.env.HERDR_BIN_PATH || "herdr", ["tab", "rename", process.env.HERDR_TAB_ID!, label], { timeout: 2000 }).catch(() => {});
	};

	pi.on("session_start", (_event, ctx) => {
		herdrTab = ctx.mode === "tui" && process.env.HERDR_ENV === "1" && !!process.env.HERDR_TAB_ID;
		renameHerdrTab(ctx);
	});

	pi.on("session_info_changed", (_event, ctx) => renameHerdrTab(ctx));

	pi.on("before_agent_start", (event, ctx) => {
		if (pending || pi.getSessionName() || event.messageType !== "user" || !event.prompt?.trim()) return;
		if (event.prompt.trim().startsWith("/")) return;
		pending = true;
		nameFor(event.prompt, ctx)
			.then((name) => {
				if (name && !pi.getSessionName()) pi.setSessionName(name);
			})
			.catch(() => {})
			.finally(() => {
				pending = false;
			});
	});
}
