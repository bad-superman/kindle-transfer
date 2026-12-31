export function log(level: "info" | "warn" | "error", event: string, fields: Record<string, unknown> = {}): void {
  const line = { t: new Date().toISOString(), level, event, ...fields };
  const text = JSON.stringify(line);
  if (level === "error") console.error(text);
  else console.log(text);
}
