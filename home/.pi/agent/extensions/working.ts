import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";

export default function (pi: ExtensionAPI) {
	let queued = 0;
	let waiting = false;
	let ui: ExtensionContext["ui"] | undefined;

	const update = () => {
		if (!ui) return;
		if (waiting) ui.setWorkingMessage("waiting for your answer");
		else if (queued) ui.setWorkingMessage(`${queued} message${queued === 1 ? "" : "s"} queued`);
		else ui.setWorkingMessage("");
	};

	pi.on("agent_start", (_event, ctx) => {
		if (ctx.mode !== "tui") return;
		ui = ctx.ui;
		update();
	});

	pi.on("input", (event) => {
		if (!event.streamingBehavior) return;
		queued++;
		update();
	});

	pi.on("message_start", (event) => {
		if ((event.message as { role?: string }).role !== "user" || !queued) return;
		queued--;
		update();
	});

	pi.on("ui_prompt_start", () => {
		waiting = true;
		update();
	});

	pi.on("ui_prompt_end", () => {
		waiting = false;
		update();
	});

	const reset = () => {
		queued = 0;
		waiting = false;
		ui?.setWorkingMessage();
	};

	pi.on("agent_settled", reset);
	pi.on("session_shutdown", reset);
}
