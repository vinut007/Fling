import { Hono } from "hono";
import type { Env } from "./util";
import { fail, originAllowed } from "./util";
import { registerTransferRoutes } from "./transfers";
import { registerAuthRoutes } from "./auth";
import { handleScheduled } from "./cleanup";
import { SignalRoom } from "./signal";

const app = new Hono<{ Bindings: Env }>();

app.get("/api/health", (c) => c.json({ ok: true, service: "fling" }));

registerTransferRoutes(app);
registerAuthRoutes(app);

/* WebRTC signalling proxy -> one Durable Object per room code */
app.get("/signal/:code", async (c) => {
  const code = c.req.param("code");
  if (!/^\d{6}$/.test(code)) return fail(400, "Room code must be 6 digits.", "bad_request");
  if (!originAllowed(c.req.raw, c.env)) return fail(403, "Origin not allowed.", "unauthorized");
  if (c.req.raw.headers.get("Upgrade") !== "websocket") {
    return fail(426, "WebSocket only.", "bad_request");
  }

  const room = await c.env.DB.prepare(
    `SELECT code FROM rooms WHERE code = ? AND expires_at > ?`,
  )
    .bind(code, Math.floor(Date.now() / 1000))
    .first<{ code: string }>();
  if (!room) return fail(404, "That room code is not active.", "not_found");

  const id = c.env.SIGNAL.idFromName(code);
  return c.env.SIGNAL.get(id).fetch(c.req.raw);
});

app.notFound((c) => {
  if (c.req.path.startsWith("/api/") || c.req.path.startsWith("/signal/")) {
    return fail(404, "Not found.", "not_found");
  }
  return c.env.ASSETS.fetch(c.req.raw);
});

export default {
  fetch: app.fetch,
  scheduled: handleScheduled,
};

export { SignalRoom };
