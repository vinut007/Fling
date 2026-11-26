import type { Hono } from "hono";
import type { Env } from "./util";
import {
  SESSION_TTL_S,
  clearCookie,
  clientIp,
  fail,
  isSecure,
  json,
  parseCookies,
  randomHex,
  rateLimit,
  setCookie,
  sha256Hex,
  timingSafeEqual,
} from "./util";
import type { SessionUser } from "../shared/types";

interface UserRow {
  id: string;
  email: string;
  cred: string;
  created_at: number;
}

const SESSION_COOKIE = "sid";

/**
 * NOTE ON PASSWORDS (Workers Free = 10 ms CPU per request):
 * The client derives a high-iteration PBKDF2 key in the browser and sends that
 * key; the server only stores/compares sha256(key). Stretching never burns
 * edge CPU, and a database leak still does not reveal usable passwords.
 */
export async function getUserFromRequest(req: Request, env: Env): Promise<SessionUser | null> {
  const token = parseCookies(req.headers.get("cookie"))[SESSION_COOKIE];
  if (!token || token.length !== 64) return null;
  const hash = await sha256Hex(token);
  const row = await env.DB.prepare(
    `SELECT u.id, u.email, u.created_at, s.expires_at
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ?`,
  )
    .bind(hash)
    .first<{ id: string; email: string; created_at: number; expires_at: number }>();
  if (!row || row.expires_at * 1000 < Date.now()) return null;
  return { id: row.id, email: row.email, since: row.created_at * 1000 };
}

/**
 * Creates a session row and returns the `Set-Cookie` header value.
 * It must be passed straight into `json()` — Hono's `c.header()` is lost when a
 * handler returns a raw `Response`, which is exactly how these handlers respond.
 */
async function startSession(req: Request, env: Env, userId: string): Promise<string> {
  const token = randomHex(32);
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare(
    `INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)`,
  )
    .bind(await sha256Hex(token), userId, now, now + SESSION_TTL_S)
    .run();
  return setCookie(SESSION_COOKIE, token, SESSION_TTL_S, isSecure(req));
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function registerAuthRoutes(app: Hono<{ Bindings: Env }>): void {
  app.post("/api/auth/register", async (c) => {
    const env = c.env;
    const ip = clientIp(c.req.raw);
    if (!(await rateLimit(env.DB, `reg:${ip}`, 5, 3600))) {
      return fail(429, "Too many sign-up attempts. Try again in an hour.", "rate_limited");
    }

    let body: { email?: string; passKey?: string };
    try {
      body = await c.req.json();
    } catch {
      return fail(400, "Invalid request.", "bad_request");
    }

    const email = String(body.email ?? "").trim().toLowerCase();
    const passKey = String(body.passKey ?? "").toLowerCase().trim();
    if (!EMAIL_RE.test(email) || email.length > 254) return fail(400, "Enter a valid email address.", "bad_request");
    if (passKey.length !== 64) return fail(400, "Invalid credentials payload.", "bad_request");

    const cred = await sha256Hex(passKey);
    const id = randomHex(16);
    const now = Math.floor(Date.now() / 1000);

    try {
      await env.DB.prepare(
        `INSERT INTO users (id, email, cred, created_at) VALUES (?, ?, ?, ?)`,
      )
        .bind(id, email, cred, now)
        .run();
    } catch {
      return fail(409, "That email already has an account.", "bad_request");
    }

    const cookie = await startSession(c.req.raw, env, id);
    return json({ user: { id, email, since: now * 1000 } }, 201, { "set-cookie": cookie });
  });

  app.post("/api/auth/login", async (c) => {
    const env = c.env;
    const ip = clientIp(c.req.raw);
    if (!(await rateLimit(env.DB, `login:${ip}`, 10, 900))) {
      return fail(429, "Too many attempts. Try again in 15 minutes.", "rate_limited");
    }

    let body: { email?: string; passKey?: string };
    try {
      body = await c.req.json();
    } catch {
      return fail(400, "Invalid request.", "bad_request");
    }

    const email = String(body.email ?? "").trim().toLowerCase();
    const passKey = String(body.passKey ?? "").toLowerCase().trim();

    // Always run a hash so the response time does not reveal whether the email exists.
    const candidate = await sha256Hex(passKey || "x");
    const user = await env.DB.prepare(`SELECT * FROM users WHERE email = ?`)
      .bind(email)
      .first<UserRow>();

    if (!user || !timingSafeEqual(candidate, user.cred)) {
      return fail(401, "Wrong email or password.", "unauthorized");
    }

    const cookie = await startSession(c.req.raw, env, user.id);
    return json(
      { user: { id: user.id, email: user.email, since: user.created_at * 1000 } },
      200,
      { "set-cookie": cookie },
    );
  });

  app.post("/api/auth/logout", async (c) => {
    const env = c.env;
    const token = parseCookies(c.req.raw.headers.get("cookie"))[SESSION_COOKIE];
    if (token) {
      await env.DB.prepare(`DELETE FROM sessions WHERE token_hash = ?`).bind(await sha256Hex(token)).run();
    }
    return json({ ok: true }, 200, {
      "set-cookie": clearCookie(SESSION_COOKIE, isSecure(c.req.raw)),
    });
  });

  app.get("/api/auth/me", async (c) => {
    const user = await getUserFromRequest(c.req.raw, c.env);
    return json({ user });
  });
}
