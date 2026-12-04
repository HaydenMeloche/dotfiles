import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const run = promisify(execFile);

export default function (pi: ExtensionAPI) {
	if (!process.env.REX_SESSION && !process.env.REX_BLOCK) return;

	let context: Promise<string | undefined> | undefined;

	pi.on("session_start", () => {
		context = run("rex", ["__internal", "session-start", "--agent", "pi", "--feature-session-naming=false"], { timeout: 5000 })
			.then((r) => r.stdout.trim() || undefined)
			.catch(() => undefined);
	});

	pi.on("before_agent_start", async (event) => {
		const text = await context;
		if (text) event.systemPromptOptions.sections.rex = text;
	});
}
