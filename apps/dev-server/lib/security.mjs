// Cryptographic helpers. Passwords: scrypt. Data at rest: AES-256-GCM. Secrets/PII lookups: HMAC. All randomness: crypto.randomBytes/randomInt.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

const scrypt = promisify(crypto.scrypt), SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString("hex");
export const sha256 = (s) => crypto.createHash("sha256").update(s).digest("hex");
export const safeEqual = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

export async function hashPassword(pw) { const salt = crypto.randomBytes(16), h = await scrypt(pw, salt, 64, SCRYPT); return `scrypt$${salt.toString("hex")}$${h.toString("hex")}`; }
export async function verifyPassword(pw, stored) {
  try { const [alg, s, h] = String(stored).split("$"); if (alg !== "scrypt") return false; const got = await scrypt(pw, Buffer.from(s, "hex"), 64, SCRYPT); return crypto.timingSafeEqual(got, Buffer.from(h, "hex")); } catch { return false; }
}
/** Rules: 8–128 characters with at least one letter and one number. */
export const passwordProblem = (pw) => (typeof pw !== "string" || pw.length < 8 ? "Use at least 8 characters." : pw.length > 128 ? "That password is too long." : !/[A-Za-z]/.test(pw) || !/\d/.test(pw) ? "Use letters and numbers." : "");
const ALNUM = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
export const tempPassword = () => { let s; do { s = Array.from({ length: 12 }, () => ALNUM[crypto.randomInt(ALNUM.length)]).join(""); } while (passwordProblem(s)); return s; };
export const sixDigits = () => String(crypto.randomInt(0, 1e6)).padStart(6, "0");
const B62 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
/** 16 characters (upper, lower and digits, at least one of each) formatted xxxx-xxxx-xxxx-xxxx. */
export function recoveryKey() { let k; do { k = Array.from({ length: 16 }, () => B62[crypto.randomInt(B62.length)]).join(""); } while (!/[A-Z]/.test(k) || !/[a-z]/.test(k) || !/\d/.test(k)); return k.match(/.{4}/g).join("-"); }
export const normalizeKey = (s) => String(s ?? "").replace(/[\s-]/g, "");

/* ---- master key + derived keys ---- */
export function loadMasterKey(dir) {
  const env = process.env.FUDOO_DATA_KEY; if (env) { if (!/^[0-9a-f]{64}$/i.test(env)) throw new Error("FUDOO_DATA_KEY must be 64 hex characters (32 bytes)."); return Buffer.from(env, "hex"); }
  if (process.env.NODE_ENV === "production") throw new Error("Set FUDOO_DATA_KEY in production (use a secrets manager).");
  fs.mkdirSync(dir, { recursive: true }); const f = path.join(dir, ".keyfile");
  if (fs.existsSync(f)) return Buffer.from(fs.readFileSync(f, "utf8").trim(), "hex");
  const k = crypto.randomBytes(32); fs.writeFileSync(f, k.toString("hex"), { mode: 0o600 }); return k;
}
const derived = new Map();
export function setMasterKey(k) { derived.clear(); derived.set("__master", k); }
const keyFor = (ctx) => { if (!derived.has(ctx)) derived.set(ctx, Buffer.from(crypto.hkdfSync("sha256", derived.get("__master"), Buffer.alloc(0), `fudoo:${ctx}`, 32))); return derived.get(ctx); };
export function encrypt(plain, ctx) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", keyFor(ctx), iv), ct = Buffer.concat([c.update(String(plain), "utf8"), c.final()]);
  return "enc:v1:" + Buffer.concat([iv, c.getAuthTag(), ct]).toString("base64");
}
export function decrypt(blob, ctx) {
  if (!String(blob).startsWith("enc:v1:")) throw new Error("Not an encrypted value."); const b = Buffer.from(String(blob).slice(7), "base64");
  const d = crypto.createDecipheriv("aes-256-gcm", keyFor(ctx), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
}
/** Keyed hash for values we only need to COMPARE (phone numbers, recovery keys, codes). */
export const hmac = (data, ctx) => crypto.createHmac("sha256", keyFor("hmac:" + ctx)).update(String(data)).digest("hex");
export const phoneDigits = (p) => String(p ?? "").replace(/\D/g, "").slice(-10);
export const maskPhone = (p) => { const d = phoneDigits(p); return d.length >= 4 ? `•••••• ${d.slice(-4)}` : "••••"; };
