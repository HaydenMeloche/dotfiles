import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export default function (pi: ExtensionAPI) {
  pi.on("tool_result", (event) => {
    if (event.toolName !== "apply_patch" || event.isError) return;
    const { details } = event;
    if (!details || typeof details !== "object" || "result" in details ||
        !("files" in details) || !Array.isArray(details.files)) return;

    const changedFiles: string[] = [];
    const createdFiles: string[] = [];
    const deletedFiles: string[] = [];
    const movedFiles: { from: string; to: string }[] = [];
    for (const file of details.files) {
      if (typeof file?.path !== "string") return;
      if (file.kind === "add") createdFiles.push(file.path);
      else if (file.kind === "delete") deletedFiles.push(file.path);
      else if (file.kind !== "update") return;
      else if (file.moveTo === undefined) changedFiles.push(file.path);
      else if (typeof file.moveTo === "string") movedFiles.push({ from: file.path, to: file.moveTo });
      else return;
    }

    return {
      details: {
        ...details,
        status: "success",
        result: { changedFiles, createdFiles, deletedFiles, movedFiles },
      },
    };
  });
}
