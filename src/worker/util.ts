/**
 * Worker utilities: ids, hashing, cookies, rate limiting, R2 presigning.
 */

export interface Env {
  ASSETS: { fetch(req: Request): Promise<Response> };
  DB: D1Database;
  FILES: R2Bucket;
  SIGNAL: DurableObjectNamespace;

  // vars (wrangler.toml)
  ALLOWED_ORIGIN?: string;
  MAX_UPLOAD_BYTES?: string;
  MAX_ACTIVE_BYTES?: string;

  // secrets (wrangler secret put / .dev.vars)
  R2_ACCOUNT_ID?: string;
  R2_ACCESS_KEY_ID?: string;
  R2_SECRET_ACCESS_KEY?: string;
  R2_BUCKET?: string;
  SESSION_SECRET?: string;
  TURNSTILE_SECRET?: string;
}

export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB
export const MAX_ACTIVE_BYTES = 10 * 1024 * 1024 * 1024; // stay inside R2 free tier
export const MAX_FILES = 20;
export const ANON_TTL_S = 7 * 24 * 3600;
export const USER_TTL_S = 15 * 24 * 3600;
export const SESSION_TTL_S = 30 * 24 * 3600;
export const BUCKET = "fling-files";

/* ---------------------------------------------------------------- ids ---- */

const B62 = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

export function randomId(length = 10): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  let out = "";
  for (let i = 0; i < length; i++) out += B62[bytes[i] % B62.length];
  return out;
}

export function randomHex(bytes = 32): string {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}

/* -------------------------------------------------------------- crypto ---- */

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Constant-time string comparison (no timing leak on password checks). */
export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function sessionSecret(env: Env): string {
  return env.SESSION_SECRET || "fling-dev-secret-change-me";
}

/* ------------------------------------------------------------- cookies ---- */

export function parseCookies(header: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

export function setCookie(
  name: string,
  value: string,
  maxAge: number,
  secure = true,
): string {
  const base = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; SameSite=Lax; HttpOnly`;
  return secure ? `${base}; Secure` : base;
}

export function clearCookie(name: string, secure = true): string {
  return `${name}=; Path=/; Max-Age=0; SameSite=Lax; HttpOnly${secure ? "; Secure" : ""}`;
}

/** Secure flag must be off for plain http://localhost dev. */
export function isSecure(req: Request): boolean {
  return new URL(req.url).protocol === "https:";
}

/* ------------------------------------------------------------ requests ---- */

export function clientIp(req: Request): string {
  return (
    req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

export function json(
  data: unknown,
  status = 200,
  headers: Record<string, string | string[]> = {},
): Response {
  const h = new Headers();
  h.set("content-type", "application/json; charset=utf-8");
  for (const [key, value] of Object.entries(headers)) {
    // append() so multiple Set-Cookie headers survive (an object literal would merge them)
    if (Array.isArray(value)) value.forEach((v) => h.append(key, v));
    else h.set(key, value);
  }
  return new Response(JSON.stringify(data), { status, headers: h });
}

export function fail(
  status: number,
  error: string,
  code?: string,
): Response {
  return json({ error, code }, status);
}

export function baseUrl(req: Request): string {
  return new URL(req.url).origin;
}

/* --------------------------------------------------------- rate limits ---- */

/**
 * Fixed-window counter backed by D1 (KV only allows 1000 writes/day — too small).
 * Returns true when the request is allowed.
 */
export async function rateLimit(
  db: D1Database,
  key: string,
  limit: number,
  windowSec: number,
): Promise<boolean> {
  const now = Math.floor(Date.now() / 1000);
  const win = Math.floor(now / windowSec) * windowSec;

  const row = await db
    .prepare(`SELECT count, window_start FROM rate_limits WHERE k = ?`)
    .bind(key)
    .first<{ count: number; window_start: number }>();

  if (!row || row.window_start !== win) {
    // New window (or first sighting): reset the counter to 1.
    await db
      .prepare(
        `INSERT INTO rate_limits (k, window_start, count) VALUES (?, ?, 1)
         ON CONFLICT(k) DO UPDATE SET count = 1, window_start = excluded.window_start`,
      )
      .bind(key, win)
      .run();
    return 1 <= limit;
  }

  if (row.count + 1 > limit) return false; // over quota: don't burn writes

  await db.prepare(`UPDATE rate_limits SET count = count + 1 WHERE k = ?`).bind(key).run();
  return true;
}

/** Opportunistic cleanup of cold rate-limit rows (called from cron). */
export async function purgeRateLimits(db: D1Database, olderThanSec = 24 * 3600): Promise<void> {
  const cutoff = Math.floor(Date.now() / 1000) - olderThanSec;
  await db.prepare(`DELETE FROM rate_limits WHERE window_start < ?`).bind(cutoff).run();
}

/* ------------------------------------------------------------- R2/S3 ------ */

export function r2Endpoint(env: Env): string {
  const account = env.R2_ACCOUNT_ID;
  if (!account) throw new Error("R2_ACCOUNT_ID is not configured");
  return `https://${account}.r2.cloudflarestorage.com`;
}

/**
 * True once real R2 credentials are present. The committed placeholder values
 * would "sign" successfully and then fail with a confusing 403 inside the
 * browser, so callers short-circuit with a clear 503 instead.
 */
export function r2Configured(env: Env): boolean {
  const { R2_ACCOUNT_ID: a, R2_ACCESS_KEY_ID: k, R2_SECRET_ACCESS_KEY: s } = env;
  const placeholder = (v: string | undefined) =>
    !v || /REPLACE_WITH|^your_|^change_me/i.test(v);
  return !placeholder(a) && !placeholder(k) && !placeholder(s);
}

export function objectKey(transferId: string, index: number, name: string): string {
  // Never trust the client's filename inside the key.
  return `transfers/${transferId}/${index}-${randomId(8)}-${safeName(name).slice(0, 60)}`;
}

export function safeName(raw: string): string {
  const cleaned = String(raw ?? "")
    .replace(/[\\/\u0000-\u001f\u007f]/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);
  return cleaned || "file";
}

/**
 * Presigned S3 URL (SigV4) so file bytes travel browser <-> R2 and never
 * through the Worker — that is what makes 2 GB uploads possible on free plan.
 */
export async function presign(
  env: Env,
  method: "PUT" | "GET",
  key: string,
  opts: { contentType?: string; downloadName?: string; expiresIn?: number } = {},
): Promise<string> {
  const { AwsClient } = await import("aws4fetch");
  const aws = new AwsClient({
    accessKeyId: env.R2_ACCESS_KEY_ID!,
    secretAccessKey: env.R2_SECRET_ACCESS_KEY!,
    service: "s3",
    region: "auto",
  });

  const url = new URL(
    `${r2Endpoint(env)}/${encodeURIComponent(env.R2_BUCKET || BUCKET)}/${key.split("/").map(encodeURIComponent).join("/")}`,
  );
  const headers: Record<string, string> = {};
  if (opts.contentType && method === "PUT") headers["content-type"] = opts.contentType;

  if (method === "GET" && opts.downloadName) {
    const fallback = safeName(opts.downloadName).replace(/["\\]/g, "_");
    const star = encodeURIComponent(opts.downloadName).replace(/['()*]/g, (c) =>
      "%" + c.charCodeAt(0).toString(16).toUpperCase(),
    );
    url.searchParams.set(
      "response-content-disposition",
      `attachment; filename="${fallback}"; filename*=UTF-8''${star}`,
    );
  }

  if (method === "GET") {
    // aws4fetch defaults X-Amz-Expires to 86400 for S3 — set our own window.
    url.searchParams.set("X-Amz-Expires", String(opts.expiresIn ?? 3600));
  }

  const signed = await aws.sign(url.toString(), {
    method,
    headers,
    aws: { signQuery: true },
  });
  return signed.url;
}

/** Optional Cloudflare Turnstile check (free, only enforced if a secret is set). */
export async function verifyCaptcha(env: Env, token: string | undefined, ip: string): Promise<boolean> {
  if (!env.TURNSTILE_SECRET) return true; // captcha disabled
  if (!token) return false;
  try {
    const res = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ secret: env.TURNSTILE_SECRET, response: token, remoteip: ip }),
      },
    );
    const data = (await res.json()) as { success?: boolean };
    return !!data.success;
  } catch {
    return false;
  }
}

/** WebSocket signalling is only served to our own origins (stops free-riding). */
export function originAllowed(req: Request, env: Env): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // same-origin navigations / curl
  const allowed = (env.ALLOWED_ORIGIN || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const self = new URL(req.url).origin;
  allowed.push(self, "http://localhost:5173", "http://127.0.0.1:8787");
  return allowed.includes(origin);
}
