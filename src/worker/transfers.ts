import type { Hono } from "hono";
import type { Env } from "./util";
import {
  ANON_TTL_S,
  MAX_ACTIVE_BYTES,
  MAX_FILES,
  MAX_UPLOAD_BYTES,
  STORAGE_UA,
  USER_TTL_S,
  baseUrl,
  clientIp,
  clearCookie,
  deleteObject,
  fail,
  hmacHex,
  isSecure,
  json,
  objectKey,
  probeObject,
  parseCookies,
  presign,
  randomHex,
  randomId,
  rateLimit,
  s3Configured,
  safeName,
  sessionSecret,
  setCookie,
  sha256Hex,
  timingSafeEqual,
  verifyCaptcha,
} from "./util";
import { getUserFromRequest } from "./auth";
import type { PublicTransfer, TransferFile } from "../shared/types";

interface TransferRow {
  id: string;
  user_id: string | null;
  owner_token_hash: string;
  files: string;
  file_count: number;
  total_size: number;
  message: string | null;
  password_hash: string | null;
  downloads: number;
  active: number;
  created_at: number;
  expires_at: number;
}

const downloadCookie = (id: string) => `u_${id}`;
const ownerCookie = (id: string) => `own_${id}`;

/**
 * Local-dev storage proxy: when R2 credentials are missing, uploads/download
 * URLs point back at the Worker instead of presigned S3 URLs, and the Worker
 * reads/writes its R2 binding directly. Only reachable in that state, and only
 * under `transfers/` keys (the prefixes `objectKey()` generates).
 */
const DEV_UPLOAD_PREFIX = "/api/dev/upload/";
const DEV_DOWNLOAD_PREFIX = "/api/dev/download/";

/** Strips the route prefix from the request path and percent-decodes the object key. */
function objectKeyFromUrl(url: string, prefix: string): string {
  try {
    const path = new URL(url).pathname;
    if (!path.startsWith(prefix)) return "";
    return decodeURIComponent(path.slice(prefix.length));
  } catch {
    return "";
  }
}

function parseFiles(row: TransferRow): TransferFile[] {
  try {
    return JSON.parse(row.files) as TransferFile[];
  } catch {
    return [];
  }
}

async function isUnlocked(req: Request, env: Env, row: TransferRow): Promise<boolean> {
  if (!row.password_hash) return true;
  const cookies = parseCookies(req.headers.get("cookie"));
  const value = cookies[downloadCookie(row.id)];
  if (!value) return false;
  const expected = await hmacHex(sessionSecret(env), `dl:${row.id}`);
  return timingSafeEqual(value, expected);
}

async function isOwner(req: Request, env: Env, row: TransferRow): Promise<boolean> {
  const user = await getUserFromRequest(req, env);
  if (user && row.user_id && user.id === row.user_id) return true;
  const cookies = parseCookies(req.headers.get("cookie"));
  const token = cookies[ownerCookie(row.id)];
  if (!token) return false;
  return timingSafeEqual(await sha256Hex(token), row.owner_token_hash);
}

function publicView(row: TransferRow, unlocked: boolean): PublicTransfer {
  const files = parseFiles(row);
  return {
    id: row.id,
    locked: !!row.password_hash && !unlocked,
    active: row.active === 1,
    message: row.message,
    createdAt: row.created_at * 1000,
    expiresAt: row.expires_at * 1000,
    downloads: row.downloads,
    totalSize: row.total_size,
    fileCount: row.file_count,
    files: unlocked ? files : [],
    protected: !!row.password_hash,
  };
}

async function getTransfer(db: D1Database, id: string): Promise<TransferRow | null> {
  if (!/^[0-9a-zA-Z]{4,20}$/.test(id)) return null;
  const row = await db
    .prepare(`SELECT * FROM transfers WHERE id = ?`)
    .bind(id)
    .first<TransferRow>();
  if (!row) return null;
  if (row.expires_at * 1000 < Date.now()) return null; // expired (cron will clean it)
  return row;
}

export function registerTransferRoutes(app: Hono<{ Bindings: Env }>): void {
  /* ------------------------------------------------------- create ------- */
  app.post("/api/transfers", async (c) => {
    const env = c.env;
    const ip = clientIp(c.req.raw);

    // Without R2 credentials we fall back to the local-dev storage proxy
    // (`/api/dev/upload`), so the app is fully usable before any Cloudflare
    // setup. Production should always have real credentials — see README 2B.
    const dev = !s3Configured(env);

    if (!(await rateLimit(env.DB, `create:${ip}`, 10, 3600))) {
      return fail(429, "Too many transfers from this network. Try again in an hour.", "rate_limited");
    }

    let body: {
      files?: { name: string; size: number; type?: string }[];
      message?: string;
      passwordKey?: string;
      captcha?: string;
    };
    try {
      body = await c.req.json();
    } catch {
      return fail(400, "Invalid JSON body.", "bad_request");
    }

    const files = body.files ?? [];
    if (!Array.isArray(files) || files.length === 0) {
      return fail(400, "Select at least one file.", "bad_request");
    }
    if (files.length > MAX_FILES) {
      return fail(400, `Maximum ${MAX_FILES} files per transfer.`, "bad_request");
    }

    const maxBytes = parseInt(env.MAX_UPLOAD_BYTES || "", 10) || MAX_UPLOAD_BYTES;
    let totalSize = 0;
    for (const f of files) {
      const size = Number(f?.size);
      if (!Number.isFinite(size) || size < 0) return fail(400, "Invalid file size.", "bad_request");
      if (size > maxBytes) {
        return fail(413, `“${safeName(f.name)}” is larger than the ${fmtBytes(maxBytes)} limit.`, "too_large");
      }
      totalSize += size;
    }
    if (totalSize > maxBytes) {
      return fail(413, `Total is ${fmtBytes(totalSize)} — the limit is ${fmtBytes(maxBytes)} per transfer.`, "too_large");
    }
    if (totalSize === 0) return fail(400, "Files are empty.", "bad_request");

    if (!(await verifyCaptcha(env, body.captcha, ip))) {
      return fail(400, "CAPTCHA verification failed. Please retry.", "captcha_failed");
    }

    // Keep total active storage inside the free 10 GB R2 tier.
    const activeCap = parseInt(env.MAX_ACTIVE_BYTES || "", 10) || MAX_ACTIVE_BYTES;
    const usage = await env.DB.prepare(
      `SELECT COALESCE(SUM(total_size), 0) AS used FROM transfers WHERE expires_at > ?`,
    )
      .bind(Math.floor(Date.now() / 1000))
      .first<{ used: number }>();
    if ((usage?.used ?? 0) + totalSize > activeCap) {
      return fail(507, "Storage is full right now — some transfers are still expiring. Try again shortly.", "storage_full");
    }

    const user = await getUserFromRequest(c.req.raw, env);
    const now = Math.floor(Date.now() / 1000);
    const ttl = user ? USER_TTL_S : ANON_TTL_S;
    const id = randomId(10);
    const ownerToken = randomHex(32);

    const stored: TransferFile[] = files.map((f, i) => ({
      key: objectKey(id, i, f.name),
      name: safeName(f.name),
      size: Math.floor(Number(f.size)),
      type: (f.type || "application/octet-stream").slice(0, 120),
      index: i,
    }));

    const passwordHash = body.passwordKey
      ? await sha256Hex(body.passwordKey.toLowerCase().trim())
      : null;
    const message = String(body.message ?? "")
      .replace(/[\u0000-\u001f]/g, " ")
      .trim()
      .slice(0, 500);

    await env.DB.prepare(
      `INSERT INTO transfers
        (id, user_id, owner_token_hash, files, file_count, total_size, message,
         password_hash, downloads, active, created_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)`,
    )
      .bind(
        id,
        user?.id ?? null,
        await sha256Hex(ownerToken),
        JSON.stringify(stored),
        stored.length,
        totalSize,
        message || null,
        passwordHash,
        now,
        now + ttl,
      )
      .run();

    const uploadUrls: { index: number; url: string }[] = [];
    for (const f of stored) {
      uploadUrls.push({
        index: f.index,
        url: dev
          ? `${DEV_UPLOAD_PREFIX}${f.key}`
          : await presign(env, "PUT", f.key, {
              contentType: f.type,
              expiresIn: 6 * 3600,
            }),
      });
    }

    return json(
      { id, expiresAt: (now + ttl) * 1000, maxBytes, uploadUrls, dev },
      201,
      {
        "set-cookie": setCookie(ownerCookie(id), ownerToken, ttl, isSecure(c.req.raw)),
      },
    );
  });

  /* ------------------------------------------------------ complete ------ */
  app.post("/api/transfers/:id/complete", async (c) => {
    const env = c.env;
    const row = await getTransfer(env.DB, c.req.param("id"));
    if (!row) return fail(404, "Transfer not found.", "not_found");
    if (!(await isOwner(c.req.raw, env, row))) return fail(401, "Not your transfer.", "unauthorized");

    const files = parseFiles(row);
    const probes = [] as {
      index: number;
      expected: number;
      size: number | null;
      status?: number;
      error?: string;
      url?: string;
      range?: string;
      rangeSize?: number | null;
    }[];
    for (const f of files) {
      const p = await probeObject(env, f.key);
      probes.push({ index: f.index, expected: f.size, ...p });
    }
    const missing = probes.filter((p) => p.size !== p.expected).map((p) => p.index);
    if (missing.length) {
      console.log("complete: verification failed", JSON.stringify({ id: row.id, missing, probes }));
      return json(
        { error: "Some files did not finish uploading.", code: "incomplete", missing, probes },
        409,
      );
    }

    if (row.active !== 1) {
      await env.DB.prepare(`UPDATE transfers SET active = 1 WHERE id = ?`).bind(row.id).run();
    }
    // Owner-only diagnostics: `?debug=1` returns the storage probes even on
    // success (used to inspect HEAD/GET behaviour against the bucket).
    let debug = false;
    try {
      const q = new URL(c.req.url).searchParams.get("debug");
      debug = q === "1" || q === "true";
    } catch {
      /* no query */
    }
    return json({ ok: true, url: `/d/${row.id}`, ...(debug ? { probes } : {}) });
  });

  /* ---------------------------------------------------- public view ----- */
  app.get("/api/d/:id", async (c) => {
    const row = await getTransfer(c.env.DB, c.req.param("id"));
    if (!row || row.active !== 1) return fail(404, "This transfer has expired or does not exist.", "not_found");
    const unlocked = await isUnlocked(c.req.raw, c.env, row);
    return json(publicView(row, unlocked));
  });

  /* ------------------------------------------------------- unlock -------- */
  app.post("/api/d/:id/unlock", async (c) => {
    const env = c.env;
    const ip = clientIp(c.req.raw);
    const row = await getTransfer(env.DB, c.req.param("id"));
    if (!row || row.active !== 1) return fail(404, "Transfer not found.", "not_found");
    if (!row.password_hash) return json(publicView(row, true));

    if (!(await rateLimit(env.DB, `unlock:${ip}:${row.id}`, 10, 900))) {
      return fail(429, "Too many attempts. Wait 15 minutes and try again.", "rate_limited");
    }

    let key = "";
    try {
      const body = (await c.req.json()) as { key?: string };
      key = String(body.key ?? "");
    } catch {
      /* fall through */
    }
    if (!key) return fail(400, "Enter the password.", "bad_request");

    const candidate = await sha256Hex(key.toLowerCase().trim());
    if (!timingSafeEqual(candidate, row.password_hash)) {
      return fail(401, "Wrong password.", "locked");
    }

    const token = await hmacHex(sessionSecret(env), `dl:${row.id}`);
    return json(publicView(row, true), 200, {
      "set-cookie": setCookie(downloadCookie(row.id), token, 12 * 3600, isSecure(c.req.raw)),
    });
  });

  /* ------------------------------------------------------ download ------ */
  app.post("/api/d/:id/download/:index", async (c) => {
    const env = c.env;
    const ip = clientIp(c.req.raw);
    const row = await getTransfer(env.DB, c.req.param("id"));
    if (!row || row.active !== 1) return fail(404, "This transfer has expired.", "not_found");

    if (!(await rateLimit(env.DB, `dl:${ip}`, 120, 60))) {
      return fail(429, "Too many downloads right now. Slow down.", "rate_limited");
    }
    if (!(await isUnlocked(c.req.raw, env, row))) {
      return fail(401, "This transfer is password protected.", "locked");
    }

    const index = parseInt(c.req.param("index"), 10);
    const files = parseFiles(row);
    const file = files.find((f) => f.index === index);
    if (!file) return fail(404, "File not found.", "not_found");

    const url = s3Configured(env)
      ? await presign(env, "GET", file.key, { downloadName: file.name, expiresIn: 3600 })
      : `${DEV_DOWNLOAD_PREFIX}${file.key}?name=${encodeURIComponent(file.name)}`;

    await env.DB.prepare(
      `UPDATE transfers SET downloads = downloads + 1, last_download_at = ? WHERE id = ?`,
    )
      .bind(Math.floor(Date.now() / 1000), row.id)
      .run();

    return json({ url, name: file.name, size: file.size });
  });

    // ── NEW: Worker‑side download (bypasses RDP header stripping) ──
    app.get("/api/dl/:id/:index", async (c) => {
      const env = c.env;
      const id = c.req.param("id");
      const index = parseInt(c.req.param("index"), 10);

      const row = await getTransfer(env.DB, id);
      if (!row || row.active !== 1) return fail(404, "Transfer not found.");
      if (!(await isUnlocked(c.req.raw, env, row))) return fail(401, "This transfer is password protected.");

      const files = parseFiles(row);
      const file = files.find((f) => f.index === index);
      if (!file) return fail(404, "File not found.");

      const url = await presign(env, "GET", file.key, {
        downloadName: file.name,
        expiresIn: 3600,
      });

      try {
        const res = await fetch(url, { headers: { "User-Agent": STORAGE_UA } });
        if (!res.ok) {
          const txt = await res.text();
          return fail(502, `B2 error: ${txt.slice(0, 200)}`);
        }
        return new Response(res.body, {
          headers: {
            "Content-Disposition": `attachment; filename="${file.name}"`,
            "Content-Type": res.headers.get("content-type") || "application/octet-stream",
            "Cache-Control": "private, max-age=0",
          },
        });
      } catch (e) {
        return fail(500, "Download failed");
      }
    });

  /* -------------------------------------------------------- delete ------ */
  app.post("/api/transfers/:id/delete", async (c) => {
    const env = c.env;
    const row = await getTransfer(env.DB, c.req.param("id"));
    if (!row) return fail(404, "Transfer not found.", "not_found");
    if (!(await isOwner(c.req.raw, env, row))) return fail(401, "Not your transfer.", "unauthorized");

    await deleteTransfer(env, row);
    return json({ ok: true });
  });

  /* ------------------------------------- local-dev storage proxy -------- */
  // Only reachable while real R2 credentials are absent (local `wrangler dev`).
  // In production the URLs above are presigned and these routes refuse.
  app.put("/api/dev/upload/*", async (c) => {
    const env = c.env;
    if (s3Configured(env)) {
      return fail(400, "Dev storage proxy is disabled — real R2 credentials are set.", "bad_request");
    }
    const key = objectKeyFromUrl(c.req.url, DEV_UPLOAD_PREFIX);
    const parts = key.split("/");
    if (parts.length < 3 || parts[0] !== "transfers" || key.length > 400) {
      return fail(400, "Bad object key.", "bad_request");
    }

    // Same capability check as the rest of the transfer API: only the uploader
    // (owner cookie set at create time) may write into this transfer's prefix.
    const row = await getTransfer(env.DB, parts[1]);
    if (!row) return fail(404, "Transfer not found.", "not_found");
    if (!(await isOwner(c.req.raw, env, row))) {
      return fail(403, "Not your transfer.", "unauthorized");
    }

    const maxBytes = parseInt(env.MAX_UPLOAD_BYTES || "", 10) || MAX_UPLOAD_BYTES;
    const body = await c.req.raw.arrayBuffer();
    if (body.byteLength > maxBytes) {
      return fail(413, "That file is over the upload limit.", "too_large");
    }
    if (!env.FILES) return fail(503, "Local storage is unavailable.", "storage_unavailable");
    await env.FILES.put(key, body, {
      httpMetadata: { contentType: c.req.header("content-type") || undefined },
    });
    return json({ ok: true, size: body.byteLength }, 200, { "x-fling-storage": "dev-proxy" });
  });

  app.get("/api/dev/download/*", async (c) => {
    const env = c.env;
    if (s3Configured(env)) {
      return fail(400, "Dev storage proxy is disabled — real R2 credentials are set.", "bad_request");
    }
    const key = objectKeyFromUrl(c.req.url, DEV_DOWNLOAD_PREFIX);
    const parts = key.split("/");
    if (parts.length < 3 || parts[0] !== "transfers" || key.length > 400) {
      return fail(400, "Bad object key.", "bad_request");
    }

    // Mirrors the normal download gate: active transfer + password unlocked.
    const row = await getTransfer(env.DB, parts[1]);
    if (!row || row.active !== 1) return fail(404, "This transfer has expired.", "not_found");
    if (!(await isUnlocked(c.req.raw, env, row))) {
      return fail(401, "This transfer is password protected.", "locked");
    }

    if (!env.FILES) return fail(503, "Local storage is unavailable.", "storage_unavailable");
    const obj = await env.FILES.get(key);
    if (!obj) return fail(404, "File not found.", "not_found");
    const name = safeName(String(c.req.query("name") || "download")).replace(/["\\]/g, "_");

    return new Response(obj.body, {
      headers: {
        "content-type": obj.httpMetadata?.contentType || "application/octet-stream",
        "content-length": String(obj.size),
        "content-disposition": `attachment; filename="${name}"`,
        "cache-control": "private, max-age=0",
        "x-fling-storage": "dev-proxy",
      },
    });
  });

  /* --------------------------------------------- account dashboard ------ */
  app.get("/api/account/transfers", async (c) => {
    const env = c.env;
    const user = await getUserFromRequest(c.req.raw, env);
    if (!user) return fail(401, "Sign in to see your transfers.", "unauthorized");

    const rows = await env.DB.prepare(
      `SELECT * FROM transfers WHERE user_id = ? ORDER BY created_at DESC LIMIT 100`,
    )
      .bind(user.id)
      .all<TransferRow>();

    const now = Math.floor(Date.now() / 1000);
    const list = rows.results
      .filter((r: TransferRow) => r.expires_at > now)
      .map((r: TransferRow) => ({ ...publicView(r, true), userId: r.user_id, isMine: true }));

    const totals = await env.DB.prepare(
      `SELECT COUNT(*) AS n, COALESCE(SUM(total_size),0) AS size, COALESCE(SUM(downloads),0) AS dls
       FROM transfers WHERE user_id = ? AND expires_at > ?`,
    )
      .bind(user.id, now)
      .first<{ n: number; size: number; dls: number }>();

    return json({ user, transfers: list, totals: totals ?? { n: 0, size: 0, dls: 0 } });
  });

  /* ------------------------------------------------- create P2P room ----- */
  app.post("/api/p2p/room", async (c) => {
    const env = c.env;
    const ip = clientIp(c.req.raw);
    if (!(await rateLimit(env.DB, `room:${ip}`, 20, 3600))) {
      return fail(429, "Too many rooms created. Try again later.", "rate_limited");
    }
    const now = Math.floor(Date.now() / 1000);
    const expires = now + 12 * 3600;

    // 6-digit code, unique among active rooms.
    for (let attempt = 0; attempt < 8; attempt++) {
      const code = String(crypto.getRandomValues(new Uint16Array(1))[0] % 1000000).padStart(6, "0");
      try {
        await env.DB.prepare(`INSERT INTO rooms (code, created_at, expires_at) VALUES (?, ?, ?)`)
          .bind(code, now, expires)
          .run();
        return json({ code, expiresAt: expires * 1000 });
      } catch {
        /* collision — retry */
      }
    }
    return fail(503, "Could not allocate a room code. Try again.", "bad_request");
  });

  app.get("/api/p2p/room/:code", async (c) => {
    const code = c.req.param("code");
    if (!/^\d{6}$/.test(code)) return fail(400, "Room code must be 6 digits.", "bad_request");
    const room = await c.env.DB.prepare(
      `SELECT code FROM rooms WHERE code = ? AND expires_at > ?`,
    )
      .bind(code, Math.floor(Date.now() / 1000))
      .first<{ code: string }>();
    if (!room) return fail(404, "That room code is not active.", "not_found");
    return json({ code, active: true });
  });

  /* ------------------------------------------------- ICE server list ----- *
   * STUN only gets peers discovered; TURN relays bytes when both sides are
   * behind symmetric NAT. Two free relay sources, no card anywhere:
   *   1. Cloudflare speed-test TURN — official creds endpoint, no signup;
   *      fetched server-side (it 403s non-browser User-Agents)
   *   2. Cloudflare Realtime TURN — 1 TB/month free, short-lived credentials
   *      issued server-side when CF_TURN_KEY_ID/CF_TURN_API_TOKEN are set.
   * The list is cached briefly per isolate; credentials are only checked by
   * TURN at allocation time, so a session that connects stays connected even
   * if the credentials age out mid-transfer.
   */
  interface IceServer {
    urls: string | string[];
    username?: string;
    credential?: string;
  }
  let iceCache: { at: number; servers: IceServer[] } | null = null;
  const ICE_CACHE_MS = 60_000;

  app.get("/api/p2p/ice", async (c) => {
    if (!(iceCache && Date.now() - iceCache.at < ICE_CACHE_MS)) {
      const servers: IceServer[] = [
        { urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] },
      ];
      servers.push(...(await turnServers(c.env)));
      iceCache = { at: Date.now(), servers };
    }
    return c.json({ iceServers: iceCache.servers }, 200, {
      "Cache-Control": "private, max-age=60",
    });
  });

  /** TURN relay servers: official key if configured, else the public creds endpoint. */
  async function turnServers(env: Env): Promise<IceServer[]> {
    // 1. Cloudflare Realtime TURN (own key — 1 TB/month free tier)
    if (env.CF_TURN_KEY_ID && env.CF_TURN_API_TOKEN) {
      try {
        const res = await fetch(
          `https://rtc.live.cloudflare.com/v1/turn/keys/${env.CF_TURN_KEY_ID}/credentials/generate-ice-servers`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${env.CF_TURN_API_TOKEN}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ ttl: 86400 }),
          },
        );
        if (res.ok) {
          const data = (await res.json()) as { iceServers?: IceServer[] };
          const turn = (data.iceServers ?? []).filter(
            (s) => !String(s.urls ?? "").includes("stun:"),
          );
          if (turn.length) return turn;
        }
      } catch {
        /* fall through to the public endpoint */
      }
    }

    // 2. Cloudflare's public speed-test credentials (no signup, no card)
    try {
      const res = await fetch("https://speed.cloudflare.com/turn-creds", {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36",
          Referer: "https://speed.cloudflare.com/",
          Accept: "application/json",
        },
      });
      if (res.ok) {
        const d = (await res.json()) as {
          urls?: string[];
          username?: string;
          credential?: string;
        };
        if (d.urls?.length && d.username && d.credential) {
          // Drop exact port-53 TURN URLs — browsers block them (Cloudflare's
          // own docs warn about it). Don't match ":5349" though!
          const urls = d.urls.filter((u) => !u.startsWith("stun:") && !/:53(?![0-9])/.test(u));
          // RDP/corporate networks often allow only 443 out. Cloudflare's TURN
          // also listens on 443 (UDP + TLS) — append those transports so a
          // strict firewall still gets a relay path.
          if (urls.some((u) => u.includes("turn.cloudflare.com"))) {
            for (const extra of [
              "turn:turn.cloudflare.com:443?transport=udp",
              "turns:turn.cloudflare.com:443?transport=tcp",
            ]) {
              if (!urls.includes(extra)) urls.push(extra);
            }
          }
          if (urls.length) {
            return [{ urls, username: d.username, credential: d.credential }];
          }
        }
      }
    } catch {
      /* STUN-only is still returned — same behaviour as before TURN existed */
    }
    return [];
  }
}

export async function deleteTransfer(env: Env, row: { id: string; files: string }): Promise<void> {
  let files: TransferFile[] = [];
  try {
    files = JSON.parse(row.files) as TransferFile[];
  } catch {
    /* ignore */
  }
  for (const f of files) {
    await deleteObject(env, f.key);
  }
  await env.DB.prepare(`DELETE FROM transfers WHERE id = ?`).bind(row.id).run();
}

function fmtBytes(n: number): string {
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(n % 1024 ** 3 ? 1 : 0)} GB`;
  if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toFixed(n % 1024 ** 2 ? 1 : 0)} MB`;
  if (n >= 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${n} B`;
}

export { baseUrl };
