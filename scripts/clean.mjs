// Removes every build cache so the next start is clean. Fixes stale-cache errors like "Cannot read properties of undefined (reading 'call')".
import fs from "node:fs";
import path from "node:path";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
for (const group of ["apps", "packages"]) {
  const dir = path.join(root, group); if (!fs.existsSync(dir)) continue;
  for (const name of fs.readdirSync(dir)) for (const sub of [".next", ".turbo", path.join("node_modules", ".cache")]) { const p = path.join(dir, name, sub); if (fs.existsSync(p)) { fs.rmSync(p, { recursive: true, force: true }); console.log("removed", path.relative(root, p)); } }
}
for (const sub of [".turbo"]) { const p = path.join(root, sub); if (fs.existsSync(p)) fs.rmSync(p, { recursive: true, force: true }); }
console.log("clean ✔");
