# Security notes

## What is protected, and how
| Data | Protection |
|---|---|
| Whole database file | AES-256-GCM, key from `FUDOO_DATA_KEY` (dev: generated `data/.keyfile`, mode 600) |
| Payment gateway credentials | Field-level AES-256-GCM (separate derived key); **write-only**: no endpoint returns them |
| Passwords | scrypt (N=16384, r=8, p=1), per-user salt, constant-time compare |
| Recovery key, 6-digit codes, owner mobile number | HMAC-SHA256 with a derived key. Can be compared, never read back |
| Customer phone numbers | Encrypted per order. Staff see `•••••• 1234`. Reveal is role-restricted and audit-logged |
| Sessions | Random 256-bit token in an HttpOnly, SameSite=Lax (Secure in production) cookie; only a SHA-256 of it is stored; 12 h sliding, 7 d absolute; revoked on password change |
| Webhooks | Signature verified per provider; idempotent; amount must match the order |

## Access control
Every endpoint re-checks role, tenant and branch scope on the server. Owners are scoped to their tenant; managers to their branches; waiters to their tables. Platform admin routes are separate. Payment settings: owner only. Refunds: owner and branch manager.

## Abuse controls
Rate limits: sign-in (per IP and per email), recovery (per email and IP), 6-digit codes (5 wrong tries burn the code), signup, orders, refunds, gateway test calls. Generic errors avoid revealing whether an email exists.

## Before going to production
1. HTTPS everywhere (cookies are `Secure` when `NODE_ENV=production`); set `FUDOO_COOKIE_DOMAIN` if apps live on subdomains.
2. Provide `FUDOO_DATA_KEY` via a secrets manager; plan key rotation and backups.
3. Replace the single-file store with PostgreSQL (the data model maps 1:1) and keep encryption for the credential and PII columns.
4. Add e-mail/SMS delivery for recovery codes if you want to automate them.
5. Run each gateway adapter against its sandbox, then a live ₹1 payment and refund.
6. Add `ALLOWED_ORIGINS` for your real domains; review the CSP in each `next.config.mjs`.
7. Independent penetration test before launch.
