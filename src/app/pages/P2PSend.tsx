import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import QRCode from "qrcode";
import Dropzone from "../components/Dropzone";
import { P2P, type P2PState, type SharedFile } from "../lib/p2p";
import { api, errorMessage } from "../lib/api";
import { bytes, pct } from "../lib/format";
import { usePageMeta } from "../lib/meta";

type Phase = "select" | "room";

const STATUS: Record<string, string> = {
  connecting: "Connecting to the relay…",
  waiting: "Room open — waiting for the receiver",
  "awaiting-accept": "Receiver joined — waiting for Accept",
  negotiating: "Setting up the direct tunnel…",
  transferring: "Streaming browser to browser…",
  sent: "Complete — every byte delivered",
  "peer-left": "The other side disconnected",
  error: "Connection problem",
};

export default function P2PSend() {
  usePageMeta(
    "Quick Transfer (P2P) — send files with no size limit · Fling",
    "Stream files directly between two browsers with a 6-digit code. No server storage, no size limit, no account.",
  );

  const [phase, setPhase] = useState<Phase>("select");
  const [files, setFiles] = useState<File[]>([]);
  const [note, setNote] = useState("");
  const [code, setCode] = useState("");
  const [state, setState] = useState<P2PState>("connecting");
  const [info, setInfo] = useState("");
  const [progress, setProgress] = useState({ bytes: 0, total: 0 });
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [qr, setQr] = useState("");
  const [path, setPath] = useState<"direct" | "relay">("direct");

  const p2pRef = useRef<P2P | null>(null);
  const filesRef = useRef<File[]>([]);
  filesRef.current = files;

  const total = files.reduce((n, f) => n + f.size, 0);

  useEffect(() => () => p2pRef.current?.close(), []);

  /* QR of the invite link — the receiver just points a camera at it. */
  useEffect(() => {
    if (!code) {
      setQr("");
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(`${window.location.origin}/p2p/receive?c=${code}`, {
      width: 264,
      margin: 1,
      color: { dark: "#141414", light: "#ffffff" },
    })
      .then((url) => {
        if (!cancelled) setQr(url);
      })
      .catch(() => setQr(""));
    return () => {
      cancelled = true;
    };
  }, [code]);

  const addFiles = (incoming: File[]) => {
    setError("");
    setFiles((prev) => {
      const merged = [...prev, ...incoming];
      if (merged.length > 20) {
        setError("Maximum 20 files per room.");
        return prev;
      }
      return merged;
    });
  };

  const createRoom = async () => {
    if (!files.length) return;
    setError("");
    try {
      const res = await api<{ code: string }>("/api/p2p/room", {
        method: "POST",
        body: JSON.stringify({}),
      });
      setCode(res.code);
      setPhase("room");

      const p2p = new P2P("sender", res.code, {
        onState: (s, message) => {
          setState(s);
          setInfo(message ?? "");
          if (s === "awaiting-accept") {
            p2p.announce(
              filesRef.current.map((f) => ({ name: f.name, size: f.size, type: f.type })),
              note,
            );
          }
          if (s === "negotiating") {
            void p2p.send(filesRef.current);
          }
        },
        onProgress: (bytes, t) => setProgress({ bytes, total: t }),
        onPath: (p) => setPath(p),
      });
      p2pRef.current = p2p;
      p2p.connect();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const shareUrl = code ? `${window.location.origin}/p2p/receive?c=${code}` : "";

  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      /* ignore */
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const startOver = () => {
    p2pRef.current?.close();
    p2pRef.current = null;
    setPhase("select");
    setCode("");
    setProgress({ bytes: 0, total: 0 });
    setState("connecting");
  };

  /* ------------------------------------------------------------- select -- */
  if (phase === "select") {
    return (
      <section className="section">
        <div className="wrap">
          <div className="p2p">
            <span className="kicker reveal">Quick transfer — lane 02</span>
            <h1 className="display-lg reveal reveal-1" style={{ margin: "1rem 0 1rem" }}>
              No size limit.<br />
              <span className="orange">No server.</span>
            </h1>
            <p className="hero__lead reveal reveal-2" style={{ marginTop: 0 }}>
              Files stream straight from this browser to the other one over an encrypted
              WebRTC channel — nothing is uploaded, nothing is stored, so there is nothing to
              cap. Both people just need to be online.
            </p>

            <div className="card reveal reveal-2" style={{ marginTop: "1.6rem" }}>
              {error && <div className="alert">{error}</div>}

              <Dropzone
                onFiles={addFiles}
                label="Drop files for a direct transfer"
                compact={files.length > 0}
              />

              {files.length > 0 && (
                <>
                  <div className="perf" />
                  <ul className="manifest-list">
                    {files.map((f, i) => (
                      <li key={f.name + i}>
                        <span className="mono muted">{String(i + 1).padStart(2, "0")}</span>
                        <span className="manifest-list__name">{f.name}</span>
                        <span className="mono muted">{bytes(f.size)}</span>
                        <button
                          className="manifest-list__x"
                          aria-label={`Remove ${f.name}`}
                          onClick={() => setFiles((p) => p.filter((_, j) => j !== i))}
                        >
                          ✕
                        </button>
                      </li>
                    ))}
                  </ul>

                  <label className="field" style={{ marginTop: "1.1rem" }}>
                    <span>Note for the receiver (optional)</span>
                    <input
                      className="input"
                      value={note}
                      maxLength={200}
                      placeholder="Say what this is…"
                      onChange={(e) => setNote(e.target.value)}
                    />
                  </label>

                  <div className="dispatch__foot">
                    <div className="mono muted">
                      {files.length} file{files.length === 1 ? "" : "s"} · {bytes(total)}
                    </div>
                    <button className="btn btn--accent" onClick={createRoom}>
                      Open a room ▸
                    </button>
                  </div>
                </>
              )}
            </div>

            <p className="mono muted" style={{ marginTop: "1.2rem", fontSize: "0.7rem" }}>
              Sending 500 MB or less? The{" "}
              <Link to="/" style={{ color: "var(--orange-deep)" }}>
                cloud route
              </Link>{" "}
              also works — and the receiver doesn't have to be online.
            </p>
          </div>
        </div>
      </section>
    );
  }

  /* --------------------------------------------------------------- room -- */
  const p = progress.total ? pct(progress.bytes, progress.total) : 0;

  return (
    <section className="section">
      <div className="wrap">
        <div className="p2p">
          <span className="kicker reveal">Room {code}</span>
          <h1 className="display-lg reveal reveal-1" style={{ margin: "1rem 0 1.6rem" }}>
            Hand them the code
          </h1>

          <div className="card reveal reveal-2">
            <div className="code" aria-label={`Room code ${code}`}>
              {code.split("").map((d, i) => (
                <span className="code__digit stamp-in" key={i} style={{ animationDelay: `${i * 70}ms` }}>
                  {d}
                </span>
              ))}
            </div>

            <div
              style={{
                display: "flex",
                gap: "1.5rem",
                alignItems: "center",
                flexWrap: "wrap",
                marginTop: "1.6rem",
              }}
            >
              <div className="linkbox" style={{ flex: "1 1 260px", marginTop: 0 }}>
                <input className="linkbox__input" readOnly value={shareUrl} onFocus={(e) => e.target.select()} />
                <button className="btn btn--accent" onClick={() => copy(shareUrl)}>
                  {copied ? "Copied ✓" : "Copy invite"}
                </button>
              </div>
              {qr && (
                <figure style={{ margin: 0, textAlign: "center" }}>
                  <img
                    src={qr}
                    alt={`QR code for room ${code}`}
                    width={148}
                    height={148}
                    style={{ background: "#fff", padding: 8, borderRadius: 10, display: "block" }}
                  />
                  <figcaption className="mono muted" style={{ fontSize: "0.64rem", marginTop: "0.45rem" }}>
                    scan to join
                  </figcaption>
                </figure>
              )}
            </div>

            <div className="perf" />

            <div className={`p2p__status ${state === "sent" ? "is-live" : ""}`}>
              {info || STATUS[state] || state}
            </div>

            {(state === "transferring" || state === "sent") && (
              <div style={{ marginTop: "1.2rem" }}>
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
                      : "direct · unencrypted storage: none"}
                  </span>
                </div>
              </div>
            )}

            {state === "sent" && (
              <div className="center" style={{ marginTop: "1.4rem" }}>
                <span className="stamp stamp--green stamp-in">Transfer complete</span>
              </div>
            )}

            {(state === "error" || state === "peer-left") && (
              <div className="alert" style={{ marginTop: "1.1rem" }}>
                {info || (state === "peer-left" ? "Receiver left the room." : "Connection failed.")}{" "}
                Symmetric networks occasionally block direct tunnels — retry, or use the cloud
                route instead.
              </div>
            )}

            <div className="dispatch__actions" style={{ justifyContent: "center" }}>
              <Link to="/" className="btn btn--ghost btn--sm">
                Use cloud route
              </Link>
              <button className="btn btn--ghost btn--sm" onClick={startOver}>
                Start over
              </button>
            </div>
          </div>

          <p className="mono muted center" style={{ marginTop: "1.2rem", fontSize: "0.68rem" }}>
            Keep this tab open until the transfer finishes — the sender is the storage.
          </p>
        </div>
      </div>
    </section>
  );
}

