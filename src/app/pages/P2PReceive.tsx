import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { P2P, type P2PHandlers, type P2PState, type SharedFile } from "../lib/p2p";
import { api, errorMessage } from "../lib/api";
import { bytes, pct } from "../lib/format";
import { usePageMeta } from "../lib/meta";

interface Received {
  name: string;
  size: number;
  url: string;
}

const STATUS: Record<string, string> = {
  connecting: "Connecting to the relay…",
  paired: "Connected — waiting for the file list…",
  negotiating: "Setting up the direct tunnel…",
  transferring: "Receiving straight into this browser…",
  received: "Sender finished — grab the files below",
  "peer-left": "Sender closed the tab",
  error: "Connection problem",
};

export default function P2PReceive() {
  usePageMeta(
    "Receive files directly (P2P) · Fling",
    "Enter the 6-digit room code and pull files straight from the sender's browser. Nothing is stored.",
  );

  const [params, setParams] = useSearchParams();
  const [code, setCode] = useState((params.get("c") || "").toUpperCase().slice(0, 6));
  const [joined, setJoined] = useState(false);
  const [state, setState] = useState<P2PState>("connecting");
  const [info, setInfo] = useState("");
  const [meta, setMeta] = useState<SharedFile[] | null>(null);
  const [note, setNote] = useState("");
  const [progress, setProgress] = useState({ bytes: 0, total: 0 });
  const [received, setReceived] = useState<Received[]>([]);
  const [error, setError] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [path, setPath] = useState<"direct" | "relay">("direct");

  const p2pRef = useRef<P2P | null>(null);

  useEffect(() => {
    return () => p2pRef.current?.close();
  }, []);

  const connect = async () => {
    if (!/^\d{6}$/.test(code)) {
      setError("The room code is 6 digits.");
      return;
    }
    setError("");
    try {
      await api(`/api/p2p/room/${code}`);
    } catch (e) {
      setError(errorMessage(e));
      return;
    }

    const handlers: P2PHandlers = {
      onState: (s, message) => {
        setState(s);
        setInfo(message ?? "");
      },
      onMeta: (files, n) => {
        setMeta(files);
        setNote(n);
      },
      onProgress: (bytes, total) => setProgress({ bytes, total }),
      onPath: (p) => setPath(p),
      onFile: (index, name, blob) => {
        const url = URL.createObjectURL(blob);
        setReceived((prev) => [...prev.filter((f) => f.name !== name), { name, size: blob.size, url }]);
        void index;
      },
    };

    const p2p = new P2P("receiver", code, handlers);
    p2pRef.current = p2p;
    p2p.connect();
    setJoined(true);
    setParams({}, { replace: true });
  };

  /* Auto-join when the invite link / QR carried a room code (?c=123456). */
  useEffect(() => {
    const c = params.get("c");
    if (c && /^\d{6}$/.test(c)) void connect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const accept = () => {
    setAccepted(true);
    p2pRef.current?.accept();
  };

  const p = progress.total ? pct(progress.bytes, progress.total) : 0;
  const totalSize = meta?.reduce((n, f) => n + f.size, 0) ?? 0;

  /* ------------------------------------------------------------- join ---- */
  if (!joined) {
    return (
      <section className="section">
        <div className="wrap">
          <div className="p2p" style={{ maxWidth: 560 }}>
            <span className="kicker reveal">Quick transfer — receiver</span>
            <h1 className="display-lg reveal reveal-1" style={{ margin: "1rem 0 1rem" }}>
              Enter the room code
            </h1>
            <p className="hero__lead reveal reveal-2" style={{ marginTop: 0 }}>
              Ask the sender for their 6-digit code (or just open the link they sent you). The
              files stream directly into your browser — nothing passes through storage.
            </p>

            <div className="card reveal reveal-2">
              {error && <div className="alert">{error}</div>}
              <label className="field">
                <span>Room code</span>
                <input
                  className="input code-input"
                  inputMode="numeric"
                  autoFocus
                  value={code}
                  placeholder="000000"
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  onKeyDown={(e) => e.key === "Enter" && code.length === 6 && connect()}
                />
              </label>
              <button
                className="btn btn--accent btn--wide"
                disabled={code.length !== 6}
                onClick={connect}
              >
                Join room ▸
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  /* ------------------------------------------------------------- live ----- */
  return (
    <section className="section">
      <div className="wrap">
        <div className="p2p">
          <span className="kicker reveal">Room {code}</span>
          <h1 className="display-lg reveal reveal-1" style={{ margin: "1rem 0 1.6rem" }}>
            Incoming<span className="orange">.</span>
          </h1>

          <div className="card reveal reveal-2">
            <div className={`p2p__status ${state === "received" ? "is-live" : ""}`}>
              {info || STATUS[state] || state}
            </div>

            {note && meta && (
              <p className="muted" style={{ fontStyle: "italic", marginTop: "1rem" }}>
                “{note}”
              </p>
            )}

            {/* manifest + accept */}
            {meta && !accepted && (
              <>
                <div className="perf" />
                <ul className="manifest-list">
                  {meta.map((f, i) => (
                    <li key={i}>
                      <span className="mono muted">{String(i + 1).padStart(2, "0")}</span>
                      <span className="manifest-list__name">{f.name}</span>
                      <span className="mono muted">{bytes(f.size)}</span>
                      <span />
                    </li>
                  ))}
                </ul>
                <div className="dispatch__foot">
                  <div className="mono muted">
                    {meta.length} file{meta.length === 1 ? "" : "s"} · {bytes(totalSize)}
                  </div>
                  <button className="btn btn--accent" onClick={accept}>
                    Accept & receive ▸
                  </button>
                </div>
              </>
            )}

            {/* progress */}
            {(state === "transferring" || state === "received") && (
              <div style={{ marginTop: "1.3rem" }}>
                <div className="bigpct" style={{ marginBottom: "0.6rem" }}>
                  {p}%
                </div>
                <div className="progress">
                  <div className="progress__bar" style={{ width: `${p}%` }} />
                </div>
                <div className="dispatch__status">
                  <span className="mono muted">
                    {bytes(progress.bytes)} / {bytes(progress.total)}
                  </span>
                  <span className="mono muted">
                    {path === "relay"
                      ? "relayed via TURN · zero storage"
                      : "peer-to-peer · direct · zero storage"}
                  </span>
                </div>
              </div>
            )}

            {/* delivered files */}
            {received.length > 0 && (
              <div className="received-list">
                <span className="kicker">Delivered to this browser</span>
                {received.map((f) => (
                  <div className="dl__file" key={f.url}>
                    <span className="dl__icon">OK</span>
                    <span className="dl__name" title={f.name}>
                      {f.name}
                    </span>
                    <span className="mono muted">{bytes(f.size)}</span>
                    <a className="btn btn--sm btn--accent" href={f.url} download={f.name}>
                      Save
                    </a>
                  </div>
                ))}
              </div>
            )}

            {(state === "error" || state === "peer-left") && (
              <div className="alert" style={{ marginTop: "1.1rem" }}>
                {info ||
                  (state === "peer-left"
                    ? "The sender left before the transfer finished."
                    : "Could not connect.")}{" "}
                Both sides need a working connection — retry, or ask them to use the{" "}
                <Link to="/" style={{ color: "inherit", textDecoration: "underline" }}>
                  cloud route
                </Link>
                .
              </div>
            )}

            <div className="dispatch__actions" style={{ justifyContent: "center" }}>
              <Link to="/p2p/send" className="btn btn--ghost btn--sm">
                Send instead
              </Link>
              <Link to="/" className="btn btn--ghost btn--sm">
                Cloud transfer
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
