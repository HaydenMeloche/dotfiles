import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { getCapabilities } from "@earendil-works/pi-tui";

const MAX = 40;

function label(url: string) {
	const gh = url.match(/^https:\/\/github\.com\/([^/]+)\/([^/]+)\/(pull|issues)\/(\d+)/);
	if (gh) return `${gh[2]}#${gh[4]}`;
	const short = url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
	if (short.length <= MAX) return short;
	const host = short.split("/")[0];
	const last = short.split(/[/?#]/).filter(Boolean).pop() ?? "";
	const tail = last && last !== host ? `/…/${last}` : "/…";
	return (host + tail).length <= MAX + 10 ? host + tail : `${host}/…`;
}

function relabel(link: string) {
	return link.replace(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/, (all, name, url) => (name === url ? `[${label(url)}](${url})` : all));
}

function prose(text: string) {
	const links = getCapabilities().hyperlinks;
	return text
		.replace(/(^|[\s(])(https?:\/\/[^\s)<>\]]+[^\s)<>\].,;:!?'"])/g, (all, pre, url) => (links ? `${pre}[${label(url)}](${url})` : all))
		.replace(/(^|[\s(])((?:~|\.{1,2})?\/?(?:[\w.@-]+\/)+[\w.@-]+\.[a-z]{1,5}(?::\d+(?:-\d+)?)?)(?=$|[\s),.;:!?])/g, (_all, pre, path) => `${pre}\`${path}\``);
}

function outsideCode(line: string) {
	return line
		.split(/(`[^`]*`|\[[^\]]*\]\([^)]*\))/)
		.map((part, i) => (i % 2 ? (part.startsWith("[") && getCapabilities().hyperlinks ? relabel(part) : part) : prose(part)))
		.join("");
}

export default function (pi: ExtensionAPI) {
	pi.registerMarkdownTransformer(
		(markdown) => {
			let fenced = false;
			return markdown
				.split("\n")
				.map((line) => {
					if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
					if (fenced || /^\s*(```|~~~)/.test(line) || /^( {4}|\t)/.test(line)) return line;
					return outsideCode(line);
				})
				.join("\n");
		},
		{ messageTypes: ["assistant", "user"] },
	);
}
