# fudoo: restaurant operations SaaS

Guests order from a table QR (or a takeaway link). Kitchen, counter and waiters are alerted instantly. Bills are exact. Each restaurant can take online payments into its **own** bank account. This repo is a monorepo of seven Next.js apps, shared packages and a development backend.

> **Honest status.** Everything here was written and syntax-checked without being able to run `pnpm install` or `next build` (the build sandbox has no network). The backend has **128 automated checks** that pass (`pnpm test`). The first `pnpm dev` on your machine may still surface type or lint errors; send them and they will be fixed. The Razorpay, Cashfree and PhonePe adapters follow the providers' public docs but have **not** been run against the live services: test each in its own sandbox first.

## Run it

```bash
npm i -g pnpm@9.12.0        # Windows: avoids the corepack permission error
pnpm install
pnpm clean                  # always safe; removes stale .next caches
pnpm dev                    # starts the backend and all apps
```

| URL | What it is |
|---|---|
| http://localhost:3006 | **Website / home page and the one sign-in page** (`/login`, `/forgot`, `/buy`) |
| http://localhost:3001 | Restaurant dashboard (owner, branch manager) |
| http://localhost:3002 | Kitchen display (chef) |
| http://localhost:3003 | Counter display |
| http://localhost:3004 | Waiter app |
| http://localhost:3005 | Platform admin |
| http://localhost:3000 | Customer ordering (`/r/<restaurant>` or a table QR) |
| http://localhost:4000 | Backend API |

**Use one hostname for everything** (`localhost` *or* your LAN IP, not both). Sign-in is a cookie, and browsers keep cookies per hostname.

### First run
1. Start the app. The backend console prints the **platform admin** email and a temporary password (or set `FUDOO_ADMIN_EMAIL` / `FUDOO_ADMIN_PASSWORD`, see `apps/dev-server/.env.example`). Sign in at http://localhost:3006/login and choose a new password.
2. Create a restaurant: either from the website (**Start free trial**) or in the platform admin (**Restaurants → Onboard**).
3. There is **no demo data**. A new workspace is empty and the dashboard shows a setup checklist.

If you ever see `TypeError: Cannot read properties of undefined (reading 'call')`, it is a stale Next.js cache: run `pnpm clean` and start again (`pnpm dev` also clears each app's `.next` on start).

## One sign-in, role-based screens (RBAC)
Everyone signs in at **/login**. The server returns the role and you land on the right app:

| Role | Lands on | Can use |
|---|---|---|
| Platform admin | Platform admin | everything on the platform side |
| Owner | Restaurant dashboard | all branches, billing, payments, staff, settings |
| Branch manager | Restaurant dashboard (manager home) | own branch: menu, staff, tables, requests, billing, refunds |
| Chef | Kitchen display | orders for their stations |
| Counter | Counter display | dispatch, assignment, bills |
| Waiter | Waiter app | shifts, deliveries, table requests, bills |

Opening any app while signed out sends you to `/login` and back afterwards. Owners and managers can open the other screens from the account menu. Every API call is re-checked on the server; the UI hiding things is a convenience, not security.

## Passwords and recovery
* **Staff** get a one-time temporary password when created and **must choose their own at first sign-in**.
* **Staff forgot their password:** the owner or their manager opens *Staff → Reset code* and gives them a **6-digit code** (works once, 15 minutes, 5 tries). They use it on `/forgot`.
* **Owner forgot their password**, three ways on `/forgot`:
  1. **6-digit backup code** that the platform admin generates (*Restaurants → open the restaurant → Generate backup code*).
  2. **Mobile number:** enter the sign-in email, then the mobile number registered at sign-up; if it matches, choose a new password.
  3. **Recovery key:** a 16-character key (`xxxx-xxxx-xxxx-xxxx`, upper, lower and digits) created in *Security*; entered in 16 boxes. It works once and a **new key is generated automatically** and shown after use.
* Resets sign the account out on every device. All attempts are rate-limited.

## Online payments
* **Each restaurant connects its own gateway** (Razorpay, Cashfree or PhonePe) in *Payments*. Owner only; managers and staff cannot see or change keys. Money goes to the restaurant's bank. The platform never holds it.
* Flow: guest picks **Pay online** → server creates the gateway order (amount computed on the server) → hosted checkout → **three independent confirmations**: signed webhook, the client signature (Razorpay), and a server-to-server status check. The order only reaches the kitchen after payment is confirmed; failed or abandoned payments never do. Webhooks are idempotent and amount-checked.
* **Refunds** (full or partial, with a reason) from *Payments* by owner or manager; idempotent.
* Online-paid orders are already counted when the table bill is generated; the counter only collects the remainder.
* **Subscriptions on your website** use the **platform's own** gateway, configured in *Platform admin → Payment gateway*. Buying creates the workspace only after payment is confirmed.
* The in-app page lists official documentation links for each provider. **Test simulator** (development only) runs the identical flow with no money.
* Webhook URLs are shown in the settings pages. In production set `PUBLIC_API_URL` to your public API address so gateways can reach them.

## Ordering page customisation
*Dashboard → Ordering page* (owner): 5 colour themes + your own brand colour, 3 font styles, corner style, hero (cover photo / gradient / minimal), menu layout (cards / two columns / compact), photo shape, category navigation, toggles (photos, Popular section, veg marks, prep time), welcome message, banner, footer, social links, logo and cover photo. Live preview with your real dishes.

## Security model (development backend)
* **At rest:** the whole database is encrypted with AES-256-GCM (`apps/dev-server/data/store.enc`); gateway keys are additionally field-encrypted and **never returned by any endpoint** (only "saved" and a masked preview). Customer phone numbers are encrypted. Passwords are scrypt-hashed; recovery codes/keys and mobile numbers are keyed hashes (not readable back).
* **In the browser:** the session is an **HttpOnly cookie**, so there is no token or personal data in localStorage/sessionStorage for DevTools to find. Staff views show **masked phone numbers** (`•••••• 1234`); revealing one is allowed only for owner/manager/counter and is written to the audit log.
* **Requests:** CORS allow-list with credentials, Origin check on cookie-authenticated writes (CSRF), security headers (and a CSP in production builds), rate limits on sign-in, recovery, signup, orders and refunds.
* Production must add: HTTPS, `FUDOO_DATA_KEY` from a secrets manager, a real database, and a managed key rotation plan. See `docs/SECURITY.md`.

## Tests
```bash
pnpm test    # unit tests (crypto, gateway signatures) + 110 end-to-end API checks on a temporary encrypted data dir
```

## Known gaps
Nothing has been built or run under Next here (see the status note). Updates between apps use short polling (2 to 8 s), not WebSockets. Recovery codes are handed over by people, not by email or SMS (no mail/SMS provider is wired). QR codes encode `http://localhost:3000` unless `NEXT_PUBLIC_CUSTOMER_URL` is set. Support tickets are plain text threads. The dev backend is a single process, not the NestJS/Postgres/Redis target in the PRD.
