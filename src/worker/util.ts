/**
 * Worker utilities: ids, hashing, cookies, rate limiting, R2 presigning.
 */

export interface Env {
  ASSETS: { fetch(req: Request): Promise<Response> };
  DB: D1Database;
  /** Local-dev binding only — production storage is any S3-compatible bucket (B2, R2, …). */
  FILES?: R2Bucket;
  SIGNAL: DurableObjectNamespace;

  // vars (wrangler.toml)
  ALLOWED_ORIGIN?: string;
  MAX_UPLOAD_BYTES?: string;
  MAX_ACTIVE_BYTES?: string;
  /** S3-compatible storage target. Endpoint/region/bucket are not secret. */
  S3_ENDPOINT?: string;
  S3_REGION?: string;
  S3_BUCKET?: string;

  // secrets (wrangler secret put / .dev.vars) — S3_* preferred, R2_* accepted
  S3_ACCESS_KEY_ID?: string;
  S3_SECRET_ACCESS_KEY?: string;
  R2_ACCOUNT_ID?: string;
  R2_ACCESS_KEY_ID?: string;
  R2_SECRET_ACCESS_KEY?: string;
  R2_BUCKET?: string;
  SESSION_SECRET?: string;
  TURNSTILE_SECRET?: string;

  // Cloudflare Realtime TURN (optional — 1 TB/month free tier)
  CF_TURN_KEY_ID?: string;
  CF_TURN_API_TOKEN?: string;
}

/** 500 MB per transfer — personal-use cap. */
export const MAX_UPLOAD_BYTES = 500 * 1024 * 1024;
/**
 * User-Agent for Worker-originated storage requests (unsigned under SigV4, so
 * it never affects the signature). Some B2-fronted edges 403 UA-less requests;
 * the real safety net is `probeObject`'s ranged-GET fallback either way.
 */
export const STORAGE_UA = "fling-storage/1.0";
/** 8 GB — stays inside Backblaze B2's free 10 GB forever. */
export const MAX_ACTIVE_BYTES = 8 * 1024 * 1024 * 1024;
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
 * Storage endpoint for presigned URLs. Set `S3_ENDPOINT` for any S3-compatible
 * provider (Backblaze B2: `https://s3.<region>.backblazeb2.com`); without it we
 * fall back to Cloudflare R2's account-derived endpoint.
 */
export function s3Endpoint(env: Env): string {
  const custom = env.S3_ENDPOINT?.trim().replace(/\/+$/, "");
  if (custom) return custom;
  if (env.R2_ACCOUNT_ID) return r2Endpoint(env);
  return "";
}

/** Access key pair, accepting both S3_* (provider-neutral) and legacy R2_* names. */
export function storageCreds(env: Env): { accessKeyId: string; secretAccessKey: string } | null {
  const placeholder = (v?: string) => !v || /REPLACE_WITH|^your_|^change_me/i.test(v);
  const accessKeyId = env.S3_ACCESS_KEY_ID || env.R2_ACCESS_KEY_ID;
  const secretAccessKey = env.S3_SECRET_ACCESS_KEY || env.R2_SECRET_ACCESS_KEY;
  if (placeholder(accessKeyId) || placeholder(secretAccessKey)) return null;
  return { accessKeyId: accessKeyId!, secretAccessKey: secretAccessKey! };
}

/**
 * True once real storage credentials are present. Placeholder values would
 * "sign" successfully and then fail with a confusing 403 inside the browser,
 * so callers behave differently instead.
 */
export function s3Configured(env: Env): boolean {
  return !!storageCreds(env) && !!s3Endpoint(env);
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
 * SigV4 region for signing. Explicit `S3_REGION` wins (Backblaze B2 needs its
 * real region, e.g. `us-west-004`); otherwise derive it from the endpoint host
 * (`s3.us-west-004.backblazeb2.com`) and finally fall back to `auto` (R2).
 */
export function s3Region(env: Env): string {
  const explicit = env.S3_REGION?.trim();
  if (explicit) return explicit;
  try {
    const host = new URL(s3Endpoint(env)).hostname;
    const m = host.match(/^s3[.-]([a-z0-9-]+)\.(backblazeb2|amazonaws)\./);
    if (m) return m[1];
  } catch {
    /* ignore */
  }
  return "auto";
}

/**
 * Presigned S3 URL (SigV4) so file bytes travel browser <-> storage and never
 * through the Worker — that is what keeps large uploads possible on free plans.
 */
export async function presign(
  env: Env,
  method: "PUT" | "GET" | "HEAD" | "DELETE",
  key: string,
  opts: { contentType?: string; downloadName?: string; expiresIn?: number } = {},
): Promise<string> {
  const creds = storageCreds(env);
  if (!creds) throw new Error("storage credentials are not configured");
  const { AwsClient } = await import("aws4fetch");
  const aws = new AwsClient({
    accessKeyId: creds.accessKeyId,
    secretAccessKey: creds.secretAccessKey,
    service: "s3",
    region: s3Region(env),
  });

  const bucket = env.S3_BUCKET || env.R2_BUCKET || BUCKET;
  const url = new URL(
    `${s3Endpoint(env)}/${encodeURIComponent(bucket)}/${key.split("/").map(encodeURIComponent).join("/")}`,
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

/**
 * Size of a stored object in bytes, or null when it is missing. Works against
 * any S3-compatible backend: a presigned HEAD for cloud storage, the local
 * `FILES` binding in `wrangler dev`.
 */
export async function objectSize(env: Env, key: string): Promise<number | null> {
  return (await probeObject(env, key)).size;
}

/** Result of a storage HEAD probe — `status`/`error` explain a null size. */
export interface ObjectProbe {
  size: number | null;
  status?: number;
  error?: string;
  /** Signed HEAD URL when the HEAD failed — replayable for diagnostics. */
  url?: string;
  /** Fallback ranged-GET result: "status=206 range=bytes 0-0/123". */
  range?: string;
  rangeSize?: number | null;
}

/**
 * Like `objectSize`, but reports *why* a size could not be read (HTTP status,
 * thrown error, missing header). Used by `complete` so a failed verification
 * is diagnosable instead of a bare `null`.
 *
 * Verified against production B2 (Nov 2026): a Worker-originated presigned HEAD
 * intermittently gets 403 from the Cloudflare edge in front of B2 — the URL's
 * signature is fine (it replays 200 from any other network). So a failed HEAD
 * falls back to a 1-byte ranged GET, whose Content-Range carries the full
 * object size; that path has returned correct 206/404 answers every time.
 * Never report "incomplete" off a HEAD failure alone.
 */
export async function probeObject(env: Env, key: string): Promise<ObjectProbe> {
  if (s3Configured(env)) {
    let headUrl: string | undefined;
    try {
      headUrl = await presign(env, "HEAD", key, { expiresIn: 300 });
      const res = await fetch(headUrl, { method: "HEAD", headers: { "user-agent": STORAGE_UA } });
      if (res.ok) {
        const len = res.headers.get("content-length");
        if (len === null) return { size: null, status: res.status, url: headUrl, error: "no content-length" };
        const n = Number(len);
        if (!Number.isFinite(n)) return { size: null, status: res.status, url: headUrl, error: `bad content-length ${JSON.stringify(len)}` };
        return { size: n, status: res.status, url: headUrl };
      }
      const probe: ObjectProbe = { size: null, status: res.status, url: headUrl };
      probe.error =
        [...res.headers.entries()]
          .filter(([k]) => /^(x-amz|x-b2|server|www-authenticate|cf-)/i.test(k))
          .map(([k, v]) => `${k}=${v}`)
          .slice(0, 10)
          .join("; ") || "(no diagnostic headers)";

      // Fallback: 1-byte ranged GET — same signature scheme, yields the total
      // size from Content-Range ("bytes 0-0/225443840").
      try {
        const getUrl = await presign(env, "GET", key, { expiresIn: 300 });
        const g = await fetch(getUrl, { headers: { range: "bytes=0-0", "user-agent": STORAGE_UA } });
        probe.range = `status=${g.status} range=${g.headers.get("content-range") ?? "(none)"}`;
        const cr = g.headers.get("content-range") || "";
        const m = cr.match(/\/(\d+)\s*$/);
        probe.rangeSize = m ? Number(m[1]) : null;
        if (g.ok && probe.rangeSize !== null && Number.isFinite(probe.rangeSize)) {
          // Keep `error` (the 403's headers) — size came from Content-Range.
          return { ...probe, size: probe.rangeSize, status: res.status };
        }
      } catch (e) {
        probe.range = `error=${e instanceof Error ? e.message : String(e)}`;
      }
      return probe;
    } catch (e) {
      return { size: null, error: e instanceof Error ? e.message : String(e), url: headUrl };
    }
  }
  if (!env.FILES) return { size: null, error: "no storage binding" };
  try {
    const obj = await env.FILES.head(key);
    return { size: obj ? obj.size : null, error: obj ? undefined : "object not found" };
  } catch (e) {
    return { size: null, error: e instanceof Error ? e.message : String(e) };
  }
}

/** Best-effort object delete: signed S3 DELETE in cloud mode, binding locally. */
export async function deleteObject(env: Env, key: string): Promise<void> {
  if (s3Configured(env)) {
    try {
      const url = await presign(env, "DELETE", key, { expiresIn: 300 });
      await fetch(url, { method: "DELETE", headers: { "user-agent": STORAGE_UA } });
    } catch {
      /* the row still goes away; orphaned objects are cleaned by expiry */
    }
    return;
  }
  try {
    await env.FILES?.delete(key);
  } catch {
    /* ignore */
  }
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
