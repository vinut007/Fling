import { Link } from "react-router-dom";
import { usePageMeta } from "../lib/meta";

export default function NotFound() {
  usePageMeta("Page not found · Fling");
  return (
    <section className="section">
      <div className="wrap center" style={{ maxWidth: 560 }}>
        <span className="kicker">404 / misrouted</span>
        <h1 className="display-xl" style={{ margin: "1rem 0" }}>
          Lost<br />
          <span className="orange">parcel.</span>
        </h1>
        <p className="muted">
          This address doesn't exist. If you were following a transfer link, the link itself is
          probably right — it looks like <span className="mono">/d/…</span>.
        </p>
        <div className="hero__actions" style={{ justifyContent: "center", marginTop: "1.4rem" }}>
          <Link to="/" className="btn btn--accent">
            Back to the counter
          </Link>
          <Link to="/faq" className="btn btn--ghost">
            Read the FAQ
          </Link>
        </div>
        <div className="barcode" style={{ width: "280px", margin: "2.5rem auto 0" }} />
      </div>
    </section>
  );
}
