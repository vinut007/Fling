# FLING — free file transfer (Transferly-style), $0 to run

A production-ready clone of the transferly.in *idea*: drag-drop up to **2 GB**, get a shareable
link, optional password, **7-day auto-expiry**, plus a **P2P Quick Transfer** mode with no size
limit, accounts with a dashboard + download tracking, and guide/legal pages for SEO.

Everything runs on **Cloudflare's free tier — no credit card anywhere**:

| Layer | Service | Free allowance (verified Nov 2026) |
|---|---|---|
| Frontend + API | Workers / Pages static assets | static requests free & unlimited, 100k API requests/day |
| File storage | **Cloudflare R2** | 10 GB-month storage, 1M writes + 10M reads/mo, **$0 egress forever** |
| Metadata / users | D1 (SQLite) | 5 GB, 5M rows read + 100k written/day |
| P2P signalling | Durable Objects (WebSocket hibernation) | 100k req/day, 13,000 GB-s/day |
| Cleanup | Cron trigger (hourly) | free |
| Domain | `yourname.workers.dev` | free (custom domain ≈ $10/yr if you want one) |

**Why it's free at scale:** browsers upload/download *directly* with presigned S3 URLs, so file
bytes never pass through the Worker (which is the only metered compute), and R2 charges nothing
for egress — downloads are the expensive part of a file host, and they're $0 here.

---

## 1. Prerequisites

- Node.js 20.19+ (22/24 recommended) and npm
- A free Cloudflare account — **no credit card**: https://dash.cloudflare.com/sign-up
- (Optional) `git` for version control

## 2. One-time setup (~10 minutes)

```bash
npm install
npx wrangler login
```

**A. Database**

```bash
npm run db:create
```

Copy the printed `database_id` into `wrangler.toml` (replaces `REPLACE_WITH_D1_ID`), then:

```bash
npm run db:schema
```

**B. Storage**

```bash
npx wrangler r2 bucket create fling-files
```

Then create an **R2 API token** (S3 API credentials) so the Worker can mint presigned
upload/download URLs:
Cloudflare dashboard → R2 → *Manage R2 API Tokens* → *Create API token* → permissions:
*Object Read & Write* on `fling-files` → copy the **Access Key ID**, **Secret Access Key** and
your **Account ID**.

```bash
cp .dev.vars.example .dev.vars     # then paste those three values in
# also generate a session secret:
#   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

**C. Bucket CORS** (lets browsers PUT straight into R2):

```bash
npm run r2:cors
```

**D. Production secrets** (Workers never read `.dev.vars`):

```bash
npx wrangler secret put R2_ACCOUNT_ID
npx wrangler secret put R2_ACCESS_KEY_ID
npx wrangler secret put R2_SECRET_ACCESS_KEY
npx wrangler secret put SESSION_SECRET
```

## 3. Run it

```bash
# one-time: create the local D1 schema used by `wrangler dev`
npm run db:schema:local

# two terminals for development
npm run dev:worker     # API + signalling on http://127.0.0.1:8787
npm run dev            # UI on http://localhost:5173 (proxies /api and /signal)

# or build + preview exactly like production
npm run preview
```

Optional sanity checks while the dev server is running:

```bash
npm run smoke         # upload/link/password/download round trip + P2P signalling
npm run smoke:upload  # create → PUT → complete → unlock → download → verify bytes
npm run smoke:signal  # P2P signalling: pairing, message relays, disconnect
# hourly cleanup:  curl http://127.0.0.1:8787/cdn-cgi/local/scheduled
```

> **No credentials? Use the built-in dev storage proxy.** When R2 credentials are missing, the
> Worker serves `/api/dev/upload/*` and `/api/dev/download/*` from its own R2 binding, so the
> entire app — upload, shareable link, password gate, downloads — works locally out of the box
> (the create response flags it with `dev: true`). Caveats: it's for `wrangler dev` only (a
> production Worker caps request bodies around 100 MB, and you want real R2 in production), it
> enforces the same owner-cookie and unlock checks as the normal routes, and adding real
> credentials switches every URL back to presigned R2 automatically.

## 4. Deploy

```bash
npm run deploy         # vite build + wrangler deploy
```

Live at `https://fling.<your-subdomain>.workers.dev` — free, HTTPS, instantly.

### Custom domain (optional, ~$10/yr)
Register a domain, add it to the Cloudflare zone (DNS is free), then
`npx wrangler domains add yourdomain.com`, and update `ALLOWED_ORIGIN` in `wrangler.toml`
plus the canonical/SEO URLs in `index.html` and `src/app/lib/brand.ts`.

## 5. Configuration

| Where | What |
|---|---|
| `wrangler.toml` → `vars` | `ALLOWED_ORIGIN`, `MAX_UPLOAD_BYTES` (default 2 GB), `MAX_ACTIVE_BYTES` (default 10 GB = free-tier cap) |
| `src/app/lib/brand.ts` | Brand name, tagline, domain, contact email, limits shown in copy |
| `schema.sql` | D1 schema (re-run with `npm run db:schema` after changes) |
| Turnstile CAPTCHA (optional) | Create a Turnstile widget, then `npx wrangler secret put TURNSTILE_SECRET`. The Worker already verifies a `captcha` token on `POST /api/transfers` — wire the widget into the upload form (`dispatch()` would send `captcha` alongside `files`) before enabling the secret, otherwise uploads are rejected by design. |
| Hourly cleanup | `[triggers] crons` in `wrangler.toml` — deletes expired transfers from R2 + D1 |

## 6. How the product works

- **Cloud route** — `POST /api/transfers` registers metadata + returns presigned PUT URLs →
  browser uploads straight to R2 → `POST /api/transfers/:id/complete` verifies sizes with
  `head()` and activates the link → downloads 307-redirect to a presigned GET URL.
- **Expiry** — every row carries `expires_at` (7 days anon / 15 signed-in); the hourly cron
  deletes the R2 objects (deletes are free) and the row.
- **Passwords** — PBKDF2-SHA256 (310k iterations) runs *in the browser*; the server only
  stores `sha256(derivedKey)`. This keeps Worker CPU inside the free plan's 10 ms/request
  while a database leak still reveals nothing usable. Unlock sets an HMAC cookie.
- **Accounts** — sessions in D1, HttpOnly cookies, constant-time compares, per-IP rate limits
  (10 transfers/hour, 10 unlock attempts/15 min, 120 downloads/min).
- **P2P route** — `/api/p2p/room` reserves a unique 6-digit code in D1; `/signal/:code`
  proxies WebSockets to one Durable Object that relays *only* SDP/ICE JSON; file bytes cross
  an ordered `RTCDataChannel` in 64 KB frames with backpressure.

## 7. Launch extras

**Analytics (free, cookieless)** — Cloudflare Web Analytics: dashboard → *Analytics & Logs* →
*Web Analytics* → create a site → paste the two-line beacon into `index.html` right before
`</head>`. No cookie banner needed and it doesn't count against any free limit.

**File previews** — the only planned feature not in this build (view images/PDF/video inline
before downloading). It's a Phase-4 item: fetch the presigned GET with a `Range` header and
render via `<img>/<video>/<iframe>` on the download page. Everything else in the four-week
plan (MVP, P2P, accounts/dashboard/tracking, SEO + legal) is implemented.

## 8. Honest free-tier limits

| Limit | Value | If you outgrow it |
|---|---|---|
| Active storage | 10 GB-month (≈20 live 2 GB transfers) | soft-capped in code with a friendly 507; storage past free tier is $0.015/GB-month |
| API requests | 100k/day | presigning keeps a transfer to ~3 API calls |
| D1 writes | 100k/day (rate-limit rows + metadata) | plenty for ~10k transfers/day |
| P2P rooms | 100k WS messages/day | signalling is a few hundred bytes each |
| Downloads | unlimited ($0 egress) | this is why the model works at all |

## 9. Repo layout

```
├─ wrangler.toml          # bindings: assets, D1, R2, Durable Object, cron
├─ schema.sql             # D1 schema
├─ scripts/set-r2-cors.mjs# one-time bucket CORS setup
├─ src/
│  ├─ worker/             # Hono API + WebRTC signalling + cleanup cron
│  │  ├─ index.ts         # routes & default export
│  │  ├─ transfers.ts     # create/complete/view/unlock/download/delete + P2P rooms
│  │  ├─ auth.ts          # register/login/logout/me + session cookies
│  │  ├─ signal.ts        # SignalRoom Durable Object
│  │  ├─ cleanup.ts       # hourly expiry sweep
│  │  └─ util.ts          # presigning, hashing, cookies, rate limits
│  ├─ shared/types.ts     # API contract shared by both sides
│  └─ app/                # React UI (dispatch-counter design system)
│     ├─ pages/           # Home, Download, P2P send/receive, auth, dashboard, SEO pages
│     ├─ components/      # Nav, Footer, Dropzone, DispatchPanel, Faq, PageShell
│     ├─ lib/             # api, upload (presigned), p2p (WebRTC), crypto, format, auth
│     └─ styles/          # global.css (tokens) + components.css
```

## 10. Abuse / legal notes

File hosts get abused. This project already ships the usual defences: 7-day auto-expiry
(so it's a *transfer* service, not a hosting service), per-IP rate limits, optional CAPTCHA,
no public directory of files, no filename in URLs, and a DMCA contact in the footer.
Add abuse@yourdomain and a `report` flow before advertising it publicly.
