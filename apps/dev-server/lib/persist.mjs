// Encrypted-at-rest persistence: the whole database is serialised, encrypted with AES-256-GCM and written atomically.
import fs from "node:fs";
import path from "node:path";
import { decrypt, encrypt } from "./security.mjs";

export function createStore(dir) {
  const file = path.join(dir, "store.enc"); let dirty = false;
  return {
    load() { if (!fs.existsSync(file)) return null; return JSON.parse(decrypt(fs.readFileSync(file, "utf8"), "store")); },
    mark() { dirty = true; },
    save(db) { if (!dirty) return; dirty = false; fs.mkdirSync(dir, { recursive: true }); const tmp = file + ".tmp"; fs.writeFileSync(tmp, encrypt(JSON.stringify(db), "store"), { mode: 0o600 }); fs.renameSync(tmp, file); },
    flush(db) { dirty = true; this.save(db); },
  };
}
