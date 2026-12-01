/**
 * P2P Quick Transfer — WebRTC data channel between two browsers.
 *
 * Only SDP/ICE JSON is relayed by the Cloudflare Durable Object; file bytes go
 * browser -> browser. Frames on the ordered data channel are either:
 *   - a JSON string control message ("meta", "accept", "done", ...), or
 *   - binary: [4B fileIndex][4B offset][chunk]
 */

export interface SharedFile {
  name: string;
  size: number;
  type: string;
}

export type P2PState =
  | "connecting"
  | "waiting"
  | "paired"
  | "awaiting-accept"
  | "negotiating"
  | "transferring"
  | "sent"
  | "received"
  | "peer-left"
  | "error";

export interface P2PHandlers {
  onState: (state: P2PState, info?: string) => void;
  onMeta?: (files: SharedFile[], note: string) => void;
  /** sender: upload progress; receiver: download progress */
  onProgress?: (bytes: number, total: number) => void;
  /** receiver: a finished file, ready to save */
  onFile?: (index: number, name: string, blob: Blob) => void;
  /** once the channel opens: whether ICE chose a direct or TURN-relayed path */
  onPath?: (path: "direct" | "relay") => void;
}

const ICE_FALLBACK: RTCConfiguration = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun.cloudflare.com:3478" },
  ],
};

let icePromise: Promise<RTCConfiguration> | null = null;
/**
 * ICE list from the Worker: STUN + free TURN relay fallbacks (Cloudflare
 * Realtime TURN / freeturn.net). If the endpoint is unreachable we still
 * get plain STUN, exactly as before.
 */
function getIce(): Promise<RTCConfiguration> {
  icePromise ??= fetch("/api/p2p/ice")
    .then((r) => (r.ok ? (r.json() as Promise<RTCConfiguration>) : ICE_FALLBACK))
    .catch(() => ICE_FALLBACK);
  return icePromise;
}

const CHUNK = 64 * 1024;
// Deep pipeline: relayed (TURN) paths have high RTT, so a small send buffer
// starves the channel — 8 MB in flight keeps a 200 ms path saturated.
const HIGH_WATER = 8 * 1024 * 1024;
const LOW_WATER = 2 * 1024 * 1024;
const HEADER_BYTES = 8;

function wsUrl(code: string): string {
  const proto = location.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${location.host}/signal/${code}`;
}

export class P2P {
  private ws: WebSocket | null = null;
  private pc: RTCPeerConnection | null = null;
  private channel: RTCDataChannel | null = null;
  private role: "sender" | "receiver";
  private handlers: P2PHandlers;
  private paired = false;
  private closed = false;
  private queued: File[] | null = null;
  /** ICE candidates that arrived before the remote description was applied. */
  private pendingCandidates: RTCIceCandidateInit[] = [];
  private remoteDescSet = false;
  /** Candidate tally — surfaced in failure messages so errors are actionable. */
  private gathered = { host: 0, srflx: 0, relay: 0, prflx: 0 };

  meta: SharedFile[] = [];
  note = "";

  constructor(role: "sender" | "receiver", private code: string, handlers: P2PHandlers) {
    this.role = role;
    this.handlers = handlers;
  }

  /* ----------------------------------------------------------- signalling */

  connect(): void {
    this.setState("connecting");
    const ws = new WebSocket(wsUrl(this.code));
    this.ws = ws;

    ws.onopen = () => {
      this.sendWs({ t: "join", role: this.role });
      if (this.role === "sender") this.setState("waiting");
      else this.setState("connecting");
    };

    ws.onmessage = (ev) => this.onSignal(String(ev.data));

    ws.onerror = () => {
      if (!this.closed) this.setState("error", "Could not reach the relay server.");
    };

    ws.onclose = () => {
      if (this.closed) return;
      if (this.paired) this.setState("peer-left");
      else this.setState("error", "Room closed.");
    };
  }

  private sendWs(msg: unknown): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  private setState(state: P2PState, info?: string): void {
    this.handlers.onState(state, info);
  }

  private async onSignal(raw: string): Promise<void> {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }

    switch (msg.t) {
      case "paired": {
        this.paired = true;
        if (this.role === "sender") {
          this.setState("awaiting-accept");
        } else {
          this.setState("paired");
        }
        break;
      }

      case "meta": {
        this.meta = (msg.files as SharedFile[]) ?? [];
        this.note = String(msg.note ?? "");
        this.handlers.onMeta?.(this.meta, this.note);
        break;
      }

      case "accept": {
        if (this.role === "sender") await this.beginHandshake();
        break;
      }

      case "signal": {
        await this.onRemoteSignal(
          msg.payload as { sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit } | null,
        );
        break;
      }

      case "done": {
        if (this.role === "receiver") this.setState("received", "sender-done");
        break;
      }

      case "peer-left": {
        this.setState("peer-left");
        break;
      }

      case "error": {
        this.setState("error", String(msg.message ?? "Peer error."));
        break;
      }
      default:
        break;
    }
  }

  /* -------------------------------------------------------------- sender */

  /** Sender only: called after the receiver accepts. */
  private async beginHandshake(): Promise<void> {
    this.setState("negotiating");
    this.remoteDescSet = false;
    this.pendingCandidates = [];
    const pc = new RTCPeerConnection(await getIce());
    this.pc = pc;

    const channel = pc.createDataChannel("files", { ordered: true });
    this.channel = channel;
    channel.bufferedAmountLowThreshold = LOW_WATER;
    channel.onopen = () => {
      this.watchPath();
      void this.flush();
    };

    pc.onicecandidate = (e) => this.onLocalCandidate(e);

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed") void this.onFailed(pc);
    };

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    this.sendWs({ t: "signal", payload: { sdp: pc.localDescription } });
  }

  private async onRemoteSignal(
    payload: { sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit } | null,
  ): Promise<void> {
    const p = payload ?? {};

    if (p.sdp) {
      if (this.role === "receiver") {
        this.setState("negotiating");
        const pc = new RTCPeerConnection(await getIce());
        this.pc = pc;
        pc.ondatachannel = (e) => this.attachReceiverChannel(e.channel);
        pc.onicecandidate = (e) => this.onLocalCandidate(e);
        pc.onconnectionstatechange = () => {
          if (pc.connectionState === "failed") void this.onFailed(pc);
        };
        await pc.setRemoteDescription(p.sdp);
        this.remoteDescSet = true;
        await this.drainCandidates(pc);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        this.sendWs({ t: "signal", payload: { sdp: pc.localDescription } });
      } else if (this.pc) {
        await this.pc.setRemoteDescription(p.sdp);
        this.remoteDescSet = true;
        await this.drainCandidates(this.pc);
      }
      return;
    }

    if (p.candidate) {
      if (this.pc && this.remoteDescSet) {
        try {
          await this.pc.addIceCandidate(new RTCIceCandidate(p.candidate));
        } catch {
          /* an unusable candidate — ICE keeps trying the others */
        }
      } else {
        // Trickle ICE routinely beats the remote description across the wire.
        // Dropping those candidates can leave the pair with no route at all.
        this.pendingCandidates.push(p.candidate);
      }
    }
  }

  private async drainCandidates(pc: RTCPeerConnection): Promise<void> {
    const queued = this.pendingCandidates;
    this.pendingCandidates = [];
    for (const c of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(c));
      } catch {
        /* ignore individually unusable candidates */
      }
    }
  }

  private onLocalCandidate(e: RTCPeerConnectionIceEvent): void {
    if (!e.candidate) return;
    const t = e.candidate.type as keyof typeof this.gathered | undefined;
    if (t && t in this.gathered) this.gathered[t]++;
    this.sendWs({ t: "signal", payload: { candidate: e.candidate } });
  }

  /**
   * Turn "Peer connection failed" into something actionable: how many
   * candidates this side gathered (relay > 0 means TURN was reachable) and
   * which candidate pair ICE last attempted. Shown verbatim in the UI.
   */
  private async onFailed(pc: RTCPeerConnection): Promise<void> {
    const g = this.gathered;
    let detail = `gathered host ${g.host} · srflx ${g.srflx} · relay ${g.relay}`;
    try {
      const stats = await pc.getStats();
      let chosen: Record<string, unknown> | undefined;
      stats.forEach((r) => {
        const rep = r as Record<string, unknown>;
        if (rep.type !== "candidate-pair") return;
        if (!chosen || (rep.nominated === true && chosen.nominated !== true)) chosen = rep;
      });
      if (chosen) {
        const loc = stats.get(String(chosen.localCandidateId)) as
          | Record<string, unknown>
          | undefined;
        const rem = stats.get(String(chosen.remoteCandidateId)) as
          | Record<string, unknown>
          | undefined;
        if (loc && rem) {
          detail += ` · tried ${loc.candidateType}→${rem.candidateType} (${String(chosen.state)})`;
        }
      }
    } catch {
      /* getStats is best-effort */
    }
    this.setState("error", `Peer connection failed — ${detail}.`);
  }

  /** Report whether the live channel is direct or relayed through TURN. */
  private watchPath(): void {
    void (async () => {
      try {
        const pc = this.pc;
        if (!pc) return;
        const stats = await pc.getStats();
        let pair: Record<string, unknown> | undefined;
        stats.forEach((r) => {
          const rep = r as Record<string, unknown>;
          if (rep.type !== "candidate-pair" || rep.state !== "succeeded") return;
          if (!pair || (rep.nominated === true && pair.nominated !== true)) pair = rep;
        });
        if (!pair) return;
        const local = stats.get(String(pair.localCandidateId)) as
          | Record<string, unknown>
          | undefined;
        this.handlers.onPath?.(local?.candidateType === "relay" ? "relay" : "direct");
      } catch {
        /* path hint is best-effort */
      }
    })();
  }

  /* ----------------------------------------------------- receiver channel */

  private attachReceiverChannel(channel: RTCDataChannel): void {
    this.channel = channel;
    this.watchPath();
    const meta = this.meta ?? [];
    const buffers: Uint8Array[][] = meta.map(() => []);
    const received = meta.map(() => 0);
    const total = meta.reduce((n, f) => n + f.size, 0);
    let done = 0;

    channel.binaryType = "arraybuffer";
    channel.onmessage = (ev) => {
      if (typeof ev.data === "string") return;

      const view = new Uint8Array(ev.data as ArrayBuffer);
      const fileIndex =
        ((view[0] << 24) | (view[1] << 16) | (view[2] << 8) | view[3]) >>> 0;
      const offset = ((view[4] << 24) | (view[5] << 16) | (view[6] << 8) | view[7]) >>> 0;
      const chunk = view.subarray(HEADER_BYTES);

      const file = meta[fileIndex];
      if (!file) return;

      const expected = received[fileIndex];
      if (offset !== expected) return; // ordered channel: gaps mean corruption/drop

      buffers[fileIndex].push(chunk);
      received[fileIndex] += chunk.length;
      done += chunk.length;
      this.handlers.onProgress?.(done, total);

      if (received[fileIndex] >= file.size) {
        const blob = new Blob(buffers[fileIndex] as BlobPart[], {
          type: file.type || "application/octet-stream",
        });
        buffers[fileIndex] = [];
        this.handlers.onFile?.(fileIndex, file.name, blob);
      }
    };
  }

  /* ------------------------------------------------------------- actions */

  /** Sender: publish the file manifest so the receiver knows what's coming. */
  announce(files: SharedFile[], note = ""): void {
    this.meta = files;
    this.note = note;
    this.sendWs({ t: "meta", files, note });
  }

  /** Receiver: accept the offered files and start the WebRTC handshake. */
  accept(): void {
    this.sendWs({ t: "accept" });
    this.setState("negotiating");
  }

  /** Sender: stream all files over the open data channel (queues if still connecting). */
  async send(files: File[]): Promise<void> {
    const channel = this.channel;

    if (!channel) {
      this.queued = files; // handshake not started yet — flushed on channel open
      return;
    }
    if (channel.readyState === "connecting") {
      this.queued = files;
      return;
    }
    if (channel.readyState !== "open") {
      this.setState("error", "Connection not ready.");
      return;
    }
    await this.stream(files);
  }

  private async flush(): Promise<void> {
    const files = this.queued;
    this.queued = null;
    if (files) await this.stream(files);
  }

  private async stream(files: File[]): Promise<void> {
    const channel = this.channel;
    if (!channel || channel.readyState !== "open") {
      this.setState("error", "Connection not ready.");
      return;
    }

    const total = files.reduce((n, f) => n + f.size, 0);
    let sent = 0;
    this.setState("transferring");

    const waitForDrain = () =>
      new Promise<void>((resolve) => {
        const done = () => {
          if (channel.bufferedAmount <= LOW_WATER) {
            channel.removeEventListener("bufferedamountlow", done);
            resolve();
          }
        };
        channel.addEventListener("bufferedamountlow", done);
        done(); // may already have drained before the listener was attached
      });

    for (let index = 0; index < files.length; index++) {
      const file = files[index];
      let offset = 0;

      // Zero-byte files never enter the read loop, so send a header-only frame
      // — otherwise the receiver waits forever for a completion event.
      if (file.size === 0) {
        const frame = new Uint8Array(HEADER_BYTES);
        frame[3] = index & 0xff;
        channel.send(frame);
        continue;
      }

      while (offset < file.size) {
        if (channel.bufferedAmount > HIGH_WATER) await waitForDrain();
        if (channel.readyState !== "open") {
          this.setState("peer-left");
          return;
        }

        const end = Math.min(offset + CHUNK, file.size);
        const slice = await file.slice(offset, end).arrayBuffer();

        const frame = new Uint8Array(HEADER_BYTES + slice.byteLength);
        frame[0] = (index >>> 24) & 0xff;
        frame[1] = (index >>> 16) & 0xff;
        frame[2] = (index >>> 8) & 0xff;
        frame[3] = index & 0xff;
        frame[4] = (offset >>> 24) & 0xff;
        frame[5] = (offset >>> 16) & 0xff;
        frame[6] = (offset >>> 8) & 0xff;
        frame[7] = offset & 0xff;
        frame.set(new Uint8Array(slice), HEADER_BYTES);

        channel.send(frame);
        offset = end;
        sent += slice.byteLength; // payload only — matches the receiver's total
        this.handlers.onProgress?.(sent, total);
      }
    }

    this.sendWs({ t: "done" });
    this.setState("sent");
  }

  close(): void {
    this.closed = true;
    try {
      this.channel?.close();
    } catch {
      /* ignore */
    }
    try {
      this.pc?.close();
    } catch {
      /* ignore */
    }
    try {
      this.ws?.close();
    } catch {
      /* ignore */
    }
  }
}
