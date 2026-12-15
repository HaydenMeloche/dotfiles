import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { foregroundAnsi, getTerminalColorMode, oklchColor } from "@earendil-works/pi-tui";

const BRAILLE = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
const STEPS = 20;
const RESET = "\x1b[39m";

export default function (pi: ExtensionAPI) {
	pi.on("session_start", (_event, ctx) => {
		if (ctx.mode !== "tui") return;
		const mode = getTerminalColorMode();
		const lightness = ctx.ui.theme.appearance === "light" ? 0.55 : 0.78;
		const color = (t: number) => foregroundAnsi(oklchColor(lightness, 0.14, 200 + 120 * t), mode);

		const frames = Array.from({ length: STEPS }, (_, i) => {
			const t = i < STEPS / 2 ? i / (STEPS / 2) : (STEPS - i) / (STEPS / 2);
			return `${color(t)}${BRAILLE[i % BRAILLE.length]}${RESET}`;
		});
		ctx.ui.setWorkingIndicator({ frames, intervalMs: 80 });
	});
}
