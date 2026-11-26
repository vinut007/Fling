import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, errorMessage } from "../lib/api";
import { bytes, expiryLabel, formatDate } from "../lib/format";
import { usePageMeta } from "../lib/meta";
import type { PublicTransfer } from "../../shared/types";

const EXT = (name: string) => (name.split(".").pop() || "bin").slice(0, 4).toUpperCase();

export default function Download() {
  const { id = "" } = useParams();
  const [data, setData] = useState<PublicTransfer | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState("");
  const [downloading, setDownloading] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const d = await api<PublicTransfer>(`/api/d/${id}`);
      setData(d);
      setError("");
    } catch (e) {
      setError(errorMessage(e));
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  usePageMeta(
    data ? `${data.fileCount} file(s) — ${bytes(data.totalSize)} · Fling` : "Fling — download",
    "Download shared files from Fling.",
  );

  const unlock = async () => {
    setBusy(true);
    setError("");
    try {
      const d = await api<PublicTransfer>(`/api/d/${id}/unlock`, {
        method: "POST",
        body: JSON.stringify({ key }),
      });
      setData(d);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const download = async (index: number) => {
    setDownloading(index);
    try {
      const d = await api<{ url: string }>(`/api/d/${id}/download/${index}`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      window.location.href = d.url;
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setDownloading(null);
    }
  };

  const downloadAll = async () => {
    if (!data) return;
    for (const f of data.files) {
      await download(f.index);
      await new Promise((r) => setTimeout(r, 700));
    }
  };

  /* ---------------------------------------------------------- states ---- */

  if (loading) {
    return (
      <section className="section">
        <div className="wrap center">
          <div className="p2p__status">Locating parcel…</div>
        </div>
      </section>
    );
  }

  if (!data) {
    return (
      <section className="section">
        <div className="wrap center" style={{ maxWidth: 560 }}>
          <span className="kicker">404 / void</span>
          <h1 className="display-lg" style={{ margin: "1rem 0" }}>
            {error || "Not found"}
          </h1>
          <p className="muted">
            Transfers expire 7 days after sending (15 with an account) and are then deleted
            completely. The sender may also have removed it early.
          </p>
          <Link to="/" className="btn btn--accent" style={{ marginTop: "1rem" }}>
            Send a new transfer
          </Link>
        </div>
      </section>
    );
  }

  if (data.locked) {
    return (
      <section className="section">
        <div className="wrap">
          <div className="card lock reveal">
            <div className="lock__glyph">⚿</div>
            <span className="kicker" style={{ marginTop: "0.6rem" }}>
              Protected transfer
            </span>
            <h1 className="display-md" style={{ margin: "0.7rem 0 0.4rem" }}>
              Password required
            </h1>
            <p className="muted" style={{ fontSize: "0.95rem" }}>
              {data.fileCount} file{data.fileCount === 1 ? "" : "s"} · {bytes(data.totalSize)} ·
              locked
            </p>
            {error && <div className="alert" style={{ marginTop: "1rem" }}>{error}</div>}
            <label className="field" style={{ textAlign: "left" }}>
              <span>Transfer password</span>
              <input
                className="input"
                type="password"
                autoFocus
                value={key}
                onChange={(e) => setKey(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && key && unlock()}
              />
            </label>
            <button className="btn btn--accent btn--wide" disabled={!key || busy} onClick={unlock}>
              {busy ? "Checking…" : "Unlock files"}
            </button>
          </div>
        </div>
      </section>
    );
  }

  /* ------------------------------------------------------------ ready ---- */
  return (
    <section className="section">
      <div className="wrap">
        <div className="dl">
          <span className="kicker reveal">Transfer {data.id}</span>
          <h1 className="display-lg reveal reveal-1" style={{ margin: "1rem 0 0" }}>
            {data.fileCount === 1 ? "Your file" : "Your files"}
            <span className="orange">.</span>
          </h1>

          {error && <div className="alert" style={{ marginTop: "1.2rem" }}>{error}</div>}

          <div className="card reveal reveal-2" style={{ marginTop: "1.6rem" }}>
            <div className="dl__meta">
              <div className="dispatch__grid" style={{ margin: 0, flex: 1 }}>
                <div className="stat">
                  <span className="stat__k">Files</span>
                  <span className="stat__v">{data.fileCount}</span>
                </div>
                <div className="stat">
                  <span className="stat__k">Total</span>
                  <span className="stat__v">{bytes(data.totalSize)}</span>
                </div>
                <div className="stat">
                  <span className="stat__k">Expires</span>
                  <span className="stat__v">{expiryLabel(data.expiresAt)}</span>
                </div>
                <div className="stat">
                  <span className="stat__k">Downloads</span>
                  <span className="stat__v">{data.downloads}</span>
                </div>
              </div>
            </div>

            {data.message && (
              <>
                <div className="perf" />
                <p className="muted" style={{ fontStyle: "italic", margin: 0 }}>
                  “{data.message}”
                </p>
              </>
            )}

            <div className="dl__files">
              {data.files.map((f) => (
                <div className="dl__file" key={f.key}>
                  <span className="dl__icon">{EXT(f.name)}</span>
                  <span className="dl__name" title={f.name}>
                    {f.name}
                  </span>
                  <span className="mono muted">{bytes(f.size)}</span>
                  <button
                    className="btn btn--sm btn--accent"
                    disabled={downloading === f.index}
                    onClick={() => download(f.index)}
                  >
                    {downloading === f.index ? "…" : "Download"}
                  </button>
                </div>
              ))}
            </div>

            <div className="dispatch__actions" style={{ marginTop: "1.3rem" }}>
              {data.fileCount > 1 && (
                <button className="btn" onClick={downloadAll}>
                  Download all
                </button>
              )}
              <Link to="/" className="btn btn--ghost">
                Send files back
              </Link>
            </div>

            <p className="dispatch__note mono">
              Expires {formatDate(data.expiresAt)} · no account needed · don't share this link
              publicly if the transfer is protected
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
