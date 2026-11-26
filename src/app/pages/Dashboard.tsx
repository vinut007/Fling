import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, errorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { bytes, expiryLabel, formatDate } from "../lib/format";
import { usePageMeta } from "../lib/meta";
import type { AccountTransfer } from "../../shared/types";

interface DashData {
  transfers: AccountTransfer[];
  totals: { n: number; size: number; dls: number };
}

export default function Dashboard() {
  usePageMeta("Dashboard · Fling", "Every transfer you've sent: links, sizes, download counts and expiry.");
  const { user } = useAuth();
  const [data, setData] = useState<DashData | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");

  const load = useCallback(async () => {
    try {
      const d = await api<DashData>("/api/account/transfers");
      setData(d);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const copy = async (url: string, id: string) => {
    const full = `${window.location.origin}${url}`;
    try {
      await navigator.clipboard.writeText(full);
    } catch {
      /* ignore */
    }
    setCopied(id);
    setTimeout(() => setCopied(""), 1800);
  };

  const remove = async (id: string) => {
    if (!confirm("Delete this transfer now? Downloads stop immediately.")) return;
    try {
      await api(`/api/transfers/${id}/delete`, { method: "POST", body: JSON.stringify({}) });
      load();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <section className="section">
      <div className="wrap">
        <span className="kicker reveal">Dispatch records</span>
        <div className="tx__row" style={{ margin: "1rem 0 1.8rem" }}>
          <h1 className="display-lg reveal reveal-1">Your transfers</h1>
          <div className="hero__actions">
            <Link to="/" className="btn btn--accent btn--sm">
              New transfer
            </Link>
            <Link to="/p2p/send" className="btn btn--ghost btn--sm">
              Quick transfer
            </Link>
          </div>
        </div>

        {error && <div className="alert">{error}</div>}

        <div className="dash__stats reveal reveal-2" style={{ marginBottom: "2rem" }}>
          <div className="stat">
            <span className="stat__k">Active transfers</span>
            <span className="stat__v">{data?.totals.n ?? "—"}</span>
          </div>
          <div className="stat">
            <span className="stat__k">Stored right now</span>
            <span className="stat__v">{data ? bytes(data.totals.size) : "—"}</span>
          </div>
          <div className="stat">
            <span className="stat__k">Total downloads</span>
            <span className="stat__v">{data?.totals.dls ?? "—"}</span>
          </div>
          <div className="stat">
            <span className="stat__k">Signed in as</span>
            <span className="stat__v" style={{ fontSize: "0.8rem" }}>
              {user?.email}
            </span>
          </div>
        </div>

        {!data && !error && <div className="p2p__status">Loading records…</div>}

        {data && data.transfers.length === 0 && (
          <div className="card center">
            <span className="stamp stamp--ink">No parcels yet</span>
            <p className="muted" style={{ marginTop: "1rem" }}>
              Every transfer you send from a signed-in session lands here automatically.
            </p>
            <Link to="/" className="btn btn--accent" style={{ marginTop: "0.4rem" }}>
              Send your first file
            </Link>
          </div>
        )}

        <div className="grid-2">
          {data?.transfers.map((t) => (
            <article className="tx reveal" key={t.id}>
              <div className="tx__row">
                <span className="mono muted">TRANSFER {t.id}</span>
                <span className={`tag ${t.protected ? "tag--accent" : ""}`}>
                  {t.protected ? "⚿ password" : "open link"}
                </span>
              </div>

              <div className="tx__row" style={{ fontSize: "1.05rem", fontWeight: 700 }}>
                <span>
                  {t.fileCount} file{t.fileCount === 1 ? "" : "s"} · {bytes(t.totalSize)}
                </span>
                <span className="mono orange">{expiryLabel(t.expiresAt)}</span>
              </div>

              {t.message && <p className="muted" style={{ margin: 0, fontSize: "0.9rem" }}>“{t.message}”</p>}

              <div className="tx__row mono muted" style={{ fontSize: "0.7rem" }}>
                <span>{formatDate(t.createdAt)}</span>
                <span>{t.downloads} download{t.downloads === 1 ? "" : "s"}</span>
              </div>

              <a className="tx__link" href={`/d/${t.id}`}>
                {`${window.location.origin}/d/${t.id}`}
              </a>

              <div className="tx__row">
                <button className="btn btn--sm" onClick={() => copy(`/d/${t.id}`, t.id)}>
                  {copied === t.id ? "Copied ✓" : "Copy link"}
                </button>
                <a className="btn btn--sm btn--ghost" href={`/d/${t.id}`}>
                  Open
                </a>
                <button className="btn btn--sm btn--ghost" onClick={() => remove(t.id)}>
                  Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
