import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import Dropzone from "./Dropzone";
import { dispatch, type UploadState } from "../lib/upload";
import { bytes, expiryLabel, speed } from "../lib/format";
import { errorMessage } from "../lib/api";
import { BRAND } from "../lib/brand";

type Step = "idle" | "uploading" | "done";

interface Result {
  url: string;
  expiresAt: number;
  id: string;
}

const MAX_FILES = 20;

export default function DispatchPanel() {
  const [step, setStep] = useState<Step>("idle");
  const [files, setFiles] = useState<File[]>([]);
  const [message, setMessage] = useState("");
  const [password, setPassword] = useState("");
  const [options, setOptions] = useState(false);
  const [progress, setProgress] = useState<UploadState | null>(null);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [copied, setCopied] = useState(false);

  const speedRef = useRef({ loaded: 0, at: Date.now(), value: 0 });

  const total = files.reduce((n, f) => n + f.size, 0);

  const addFiles = (incoming: File[]) => {
    setError("");
    setFiles((prev) => {
      const merged = [...prev, ...incoming];
      if (merged.length > MAX_FILES) {
        setError(`Maximum ${MAX_FILES} files per transfer.`);
        return prev;
      }
      if (merged.reduce((n, f) => n + f.size, 0) > BRAND.maxBytes) {
        setError(`That's over the ${bytes(BRAND.maxBytes)} limit for a single transfer.`);
        return prev;
      }
      return merged;
    });
  };

  const start = async () => {
    if (!files.length) return;
    setStep("uploading");
    setError("");
    speedRef.current = { loaded: 0, at: Date.now(), value: 0 };

    try {
      const res = await dispatch(
        files,
        { message, password },
        (s) => {
          const now = Date.now();
          const prev = speedRef.current;
          const dt = now - prev.at;
          if (dt > 600) {
            speedRef.current = {
              loaded: s.overallLoaded,
              at: now,
              value: ((s.overallLoaded - prev.loaded) / dt) * 1000,
            };
          }
          setProgress(s);
        },
      );
      setResult(res);
      setStep("done");
    } catch (e) {
      setError(errorMessage(e));
      setStep("idle");
    }
  };

  const shareUrl = result ? `${window.location.origin}${result.url}` : "";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      /* clipboard blocked â€” the input is selectable */
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const reset = () => {
    setStep("idle");
    setFiles([]);
    setResult(null);
    setError("");
    setProgress(null);
    setMessage("");
    setPassword("");
    setOptions(false);
  };

  /* ------------------------------------------------------------- DONE ---- */
  if (step === "done" && result) {
    return (
      <div className="card dispatch reveal">
        <div className="dispatch__head">
          <span className="kicker">Transfer {result.id}</span>
          <span className="stamp stamp-in">Dispatched</span>
        </div>

        <div className="linkbox">
          <input className="linkbox__input" readOnly value={shareUrl} onFocus={(e) => e.target.select()} />
          <button className="btn btn--accent" onClick={copy}>
            {copied ? "Copied âœ“" : "Copy link"}
          </button>
        </div>

        <div className="dispatch__grid">
          <div className="stat">
            <span className="stat__k">Files</span>
            <span className="stat__v">{files.length}</span>
          </div>
          <div className="stat">
            <span className="stat__k">Total size</span>
            <span className="stat__v">{bytes(total)}</span>
          </div>
          <div className="stat">
            <span className="stat__k">Expires</span>
            <span className="stat__v">{expiryLabel(result.expiresAt)}</span>
          </div>
          {password && (
            <div className="stat">
              <span className="stat__k">Lock</span>
              <span className="stat__v orange">Password</span>
            </div>
          )}
        </div>

        <div className="perf" />

        <ul className="manifest-list">
          {files.map((f) => (
            <li key={f.name + f.size}>
              <span className="mono">FILE</span>
              <span className="manifest-list__name">{f.name}</span>
              <span className="mono muted">{bytes(f.size)}</span>
            </li>
          ))}
        </ul>

        <div className="dispatch__actions">
          <Link className="btn btn--ghost btn--sm" to={result.url}>
            Open download page
          </Link>
          <a
            className="btn btn--ghost btn--sm"
            href={`https://wa.me/?text=${encodeURIComponent(`Here are the files: ${shareUrl}`)}`}
            target="_blank"
            rel="noreferrer"
          >
            WhatsApp
          </a>
          <a
            className="btn btn--ghost btn--sm"
            href={`mailto:?subject=${encodeURIComponent("Files for you")}&body=${encodeURIComponent(shareUrl)}`}
          >
            Email
          </a>
          <button className="btn btn--accent btn--sm" onClick={reset}>
            Send another
          </button>
        </div>

        <p className="dispatch__note mono">
          Link works for anyone â€” no account needed to download.
        </p>
      </div>
    );
  }

  /* --------------------------------------------------------- UPLOADING ---- */
  if (step === "uploading" && progress) {
    const now = Date.now();
    const elapsed = (now - speedRef.current.at) / 1000;
    const currentSpeed = elapsed < 3 ? speedRef.current.value : 0;

    return (
      <div className="card dispatch reveal">
        <div className="dispatch__head">
          <span className="kicker">
            {progress.phase === "signing"
              ? "Preparing label"
              : progress.phase === "verifying"
                ? "Verifying cargo"
                : "In transit"}
          </span>
          <span className="mono muted">
            {progress.fileIndex + 1} / {files.length}
          </span>
        </div>

        <div className="bigpct">{progress.percent}%</div>

        <div className="progress">
          <div className="progress__bar" style={{ width: `${progress.percent}%` }} />
        </div>

        <div className="dispatch__status">
          <span className="manifest-list__name" title={progress.fileName}>
            {progress.fileName}
          </span>
          <span className="mono muted">
            {bytes(progress.overallLoaded)} / {bytes(progress.overallTotal)}
            {currentSpeed > 0 ? ` Â· ${speed(currentSpeed, 1000)}` : ""}
          </span>
        </div>

        {progress.phase === "verifying" && (
          <p className="mono muted center" style={{ marginTop: "1.2rem" }}>
            Checking every file landed intactâ€¦
          </p>
        )}
      </div>
    );
  }

  /* ------------------------------------------------------------- IDLE ---- */
  return (
    <div className="card dispatch">
      <div className="dispatch__head">
        <span className="kicker">New dispatch</span>
        <span className="mono muted">MAX {bytes(BRAND.maxBytes)} Â· NO ACCOUNT</span>
      </div>

      {error && <div className="alert">{error}</div>}

      <Dropzone onFiles={addFiles} />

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
                  onClick={() => setFiles((prev) => prev.filter((_, j) => j !== i))}
                >
                  âœ•
                </button>
              </li>
            ))}
          </ul>

          {!options && (
            <button className="linkish" onClick={() => setOptions(true)}>
              + Add a message or password
            </button>
          )}

          {options && (
            <div className="reveal reveal-1">
              <label className="field">
                <span>Message (optional)</span>
                <textarea
                  className="input"
                  value={message}
                  maxLength={500}
                  placeholder="It's the final version â€” sorry for the size!"
                  onChange={(e) => setMessage(e.target.value)}
                />
              </label>
              <label className="field">
                <span>Password (optional, free)</span>
                <input
                  className="input"
                  type="password"
                  value={password}
                  placeholder="Leave empty for no password"
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
            </div>
          )}

          <div className="dispatch__foot">
            <div className="mono muted">
              {files.length} file{files.length === 1 ? "" : "s"} Â· {bytes(total)}
            </div>
            <button className="btn btn--accent" onClick={start} disabled={!total}>
              Dispatch files â–¸
            </button>
          </div>
        </>
      )}

      <p className="dispatch__note mono">
        Files go straight to encrypted storage Â· auto-deleted after 7 days Â· nothing is read or
        used for AI training
      </p>
    </div>
  );
}

