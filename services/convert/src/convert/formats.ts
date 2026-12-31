export const INPUTS = ["epub", "mobi", "azw3", "azw", "fb2", "docx", "txt"] as const;
export const TARGETS = ["mobi", "azw3", "epub"] as const;

export function mimeFor(target: string): string {
  if (target === "mobi") return "application/x-mobipocket-ebook";
  if (target === "azw3") return "application/vnd.amazon.mobi8-ebook";
  if (target === "epub") return "application/epub+zip";
  return "application/octet-stream";
}

export function calibreArgs(sourceExt: string, target: string, inputEncoding?: string): string[] {
  const args = [`source.${sourceExt}`, `out.${target}`];
  if (target === "mobi") args.push("--mobi-file-type", "old");
  if (sourceExt === "txt" && inputEncoding) args.push("--input-encoding", inputEncoding);
  return args;
}
