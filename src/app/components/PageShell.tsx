import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { usePageMeta } from "../lib/meta";

interface Props {
  kicker: string;
  title: string;
  lead?: string;
  children: ReactNode;
}

/** Shared chrome for the guide/legal/SEO pages. */
export default function PageShell({ kicker, title, lead, children }: Props) {
  usePageMeta(`${title} â€” Fling`, lead);

  return (
    <>
      <header className="pagehead">
        <div className="wrap">
          <span className="kicker">{kicker}</span>
          <h1 className="display-lg">{title}</h1>
          {lead && <p className="prose" style={{ fontSize: "1.08rem", margin: 0 }}>{lead}</p>}
          <div className="barcode" style={{ width: "260px", marginTop: "1.6rem" }} />
        </div>
      </header>

      <section className="section">
        <div className="wrap">{children}</div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <div className="card card--ink center">
            <h2 className="display-md">Ready to send something?</h2>
            <p style={{ opacity: 0.8, maxWidth: "46ch", margin: "1rem auto 1.6rem" }}>
              500 MB per transfer, password optional, link expires on its own. No account needed.
            </p>
            <Link to="/" className="btn btn--accent">
              Start a transfer
            </Link>
            <Link to="/p2p/send" className="btn btn--ghost" style={{ marginLeft: "0.8rem", color: "var(--paper-hi)", borderColor: "var(--paper-hi)" }}>
              Or go P2P â†’
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

