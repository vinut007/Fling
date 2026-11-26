import { DurableObject } from "cloudflare:workers";
import { originAllowed, type Env } from "./util";

/**
 * SignalRoom — WebRTC signalling only.
 *
 * Relays SDP offers/answers and ICE candidates between exactly two browsers
 * over WebSocket. File bytes never touch this object; they travel browser to
 * browser over an RTCDataChannel. One Durable Object instance per 6-digit room.
 *
 * Uses the WebSocket Hibernation API so an idle room costs ~nothing
 * (free plan: 100k requests/day, 13,000 GB-s duration per day).
 * Abandoned rooms are dropped by the runtime when sockets close, and the
 * `rooms` rows are reaped hourly by the cron handler.
 */

type Role = "sender" | "receiver";

interface PeerMeta {
  role?: Role;
  paired?: boolean;
}

const MAX_ROOM = 2;

export class SignalRoom extends DurableObject<Env> {
  async fetch(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("WebSocket only.", { status: 426 });
    }
    if (!originAllowed(request, this.env)) {
      return new Response("Origin not allowed.", { status: 403 });
    }
    if (this.ctx.getWebSockets().length >= MAX_ROOM) {
      return new Response("Room is full.", { status: 409 });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair) as unknown as [WebSocket, WebSocket];
    server.serializeAttachment({} satisfies PeerMeta);
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== "string") return; // signalling channel is JSON-only

    let msg: { t?: string; role?: Role };
    try {
      msg = JSON.parse(message);
    } catch {
      return;
    }

    if (msg.t === "ping") {
      this.send(ws, { t: "pong" });
      return;
    }

    if (msg.t === "join") {
      const meta = ((ws.deserializeAttachment() ?? {}) as PeerMeta);
      meta.role = msg.role === "receiver" ? "receiver" : "sender";
      ws.serializeAttachment(meta);
      this.notifyPaired();
      return;
    }

    // Everything else is relayed verbatim to the other peer.
    const other = this.otherPeer(ws);
    if (!other) return;
    try {
      other.send(message);
    } catch {
      /* peer may have just disconnected */
    }
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    const other = this.otherPeer(ws);
    if (other) this.send(other, { t: "peer-left" });
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws);
  }

  /* -------------------------------------------------------------- helpers */

  private peers(): WebSocket[] {
    return this.ctx.getWebSockets();
  }

  private otherPeer(me: WebSocket): WebSocket | null {
    return this.peers().find((w) => w !== me) ?? null;
  }

  private send(ws: WebSocket, data: unknown): void {
    try {
      ws.send(JSON.stringify(data));
    } catch {
      /* ignore */
    }
  }

  private notifyPaired(): void {
    const peers = this.peers();
    if (peers.length < MAX_ROOM) return;
    const roles = peers.map(
      (p) => ((p.deserializeAttachment() as PeerMeta | undefined)?.role ?? "sender") as Role,
    );
    if (roles.filter((r) => r === "receiver").length !== 1) return;
    for (const p of peers) {
      const meta = ((p.deserializeAttachment() ?? {}) as PeerMeta);
      if (!meta.paired) {
        meta.paired = true;
        p.serializeAttachment(meta);
        this.send(p, { t: "paired" });
      }
    }
  }
}
