import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";

const dir = path.resolve(import.meta.dirname, "../public/send/assets");
const files = readdirSync(dir);
let js = 0;
let css = 0;
for (const name of files) {
  const gz = gzipSync(readFileSync(path.join(dir, name))).length;
  if (name.endsWith(".js")) js += gz;
  if (name.endsWith(".css")) css += gz;
}
console.log(JSON.stringify({ jsGzip: js, cssGzip: css }));
if (js > 200 * 1024) {
  console.error(`first-screen JS gzip ${js} exceeds 200KB`);
  process.exit(1);
}
if (css > 30 * 1024) {
  console.error(`CSS gzip ${css} exceeds 30KB`);
  process.exit(1);
}
