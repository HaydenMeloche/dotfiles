import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";

const BRANCH = "status:branch";
const CONTEXT = "status:context";

export default function (pi: ExtensionAPI) {
	let ctx: ExtensionContext | undefined;
	let lifecycle: string | undefined;
	let branch = "";

	const publish = () => {
		if (!ctx || !lifecycle) return;
		const theme = ctx.ui.theme;
		pi.events.emit("open-tui:footer:set", {
			lifecycle,
			key: BRANCH,
			position: { row: 1, side: "right", edge: "start" },
			text: branch ? theme.fg("accent", branch) : "",
			priority: 1,
		});
		const pct = ctx.getContextUsage()?.percent;
		const color = pct == null ? "dim" : pct >= 90 ? "error" : pct >= 70 ? "warning" : "dim";
		pi.events.emit("open-tui:footer:set", {
			lifecycle,
			key: CONTEXT,
			position: { row: 1, side: "right", edge: "end" },
			text: pct == null ? "" : theme.fg(color, `${pct.toFixed(1)}%`),
			priority: 2,
		});
	};

	const refresh = async () => {
		if (!ctx) return;
		const result = await pi.exec("git", ["branch", "--show-current"], { cwd: ctx.cwd, timeout: 2000 }).catch(() => undefined);
		branch = result?.code === 0 ? result.stdout.trim() : "";
		publish();
	};

	pi.events.on("open-tui:footer:state", (data: any) => {
		if (!ctx) return;
		const next = data?.available === true && typeof data.lifecycle === "string" ? data.lifecycle : undefined;
		if (next === lifecycle) return;
		lifecycle = next;
		publish();
	});

	pi.on("session_start", (_event, next) => {
		if (next.mode !== "tui") return;
		ctx = next;
		pi.events.emit("open-tui:footer:query", undefined);
		void refresh();
	});

	pi.on("turn_end", () => publish());
	pi.on("agent_settled", () => void refresh());

	pi.on("session_shutdown", () => {
		if (lifecycle) {
			pi.events.emit("open-tui:footer:remove", { lifecycle, key: BRANCH });
			pi.events.emit("open-tui:footer:remove", { lifecycle, key: CONTEXT });
		}
		ctx = undefined;
		lifecycle = undefined;
	});
}
