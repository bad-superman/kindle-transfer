import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const coreRoot = path.join(root, "packages/core/src");
const banned = [/\bwindow\b/, /\bdocument\b/, /\bfetch\b/, /\blocalStorage\b/, /\bwx\./, /\bxhs\./, /@tarojs\//, /from ["']react["']/];

function walk(dir) {
  const entries = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) {
      entries.push(...walk(full));
    } else if (full.endsWith(".ts")) {
      entries.push(full);
    }
  }
  return entries;
}

const failures = [];
for (const file of walk(coreRoot)) {
  const text = readFileSync(file, "utf8");
  for (const pattern of banned) {
    if (pattern.test(text)) {
      failures.push(`${path.relative(root, file)} matches ${pattern}`);
    }
  }
  const relative = path.relative(coreRoot, file);
  if (relative.startsWith(`transfer${path.sep}`) && /from ["'].*convert\//.test(text)) {
    failures.push(`${relative} imports convert`);
  }
  if (relative.startsWith(`convert${path.sep}`) && /from ["'].*transfer\//.test(text)) {
    failures.push(`${relative} imports transfer`);
  }
}

const convertRoot = path.join(root, "services/convert/src");
const workerRoot = path.join(root, "src");
for (const file of walk(convertRoot)) {
  const text = readFileSync(file, "utf8");
  if (/from ["'][^"']*(?:\.\.\/)+(?:src|apps|packages)\//.test(text) || text.includes("kindle-transfer")) {
    failures.push(`${path.relative(root, file)} imports transfer code`);
  }
}
for (const file of walk(workerRoot)) {
  const text = readFileSync(file, "utf8");
  if (text.includes("services/convert") || text.includes("kt-convert")) {
    failures.push(`${path.relative(root, file)} references the conversion service`);
  }
}

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log("boundary check passed");
