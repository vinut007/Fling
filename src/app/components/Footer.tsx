import { Link } from "react-router-dom";
import { BRAND } from "../lib/brand";

export default function Footer() {
  return (
    <footer className="footer">
      <div className="wrap">
        <div className="footer__grid">
          <div>
            <div className="brand" style={{ color: "var(--paper-hi)" }}>
              <span className="brand__mark">Fâ–¸</span> Fling
            </div>
            <p style={{ marginTop: "0.9rem", maxWidth: "34ch", opacity: 0.8, fontSize: "0.95rem" }}>
              Free file dispatch â€” no account, no ads, no AI training on your files. Links expire
              on their own.
            </p>
            <div className="barcode barcode--light" style={{ marginTop: "1.2rem", width: "210px" }} />
          </div>

          <div>
            <div className="footer__head">Features</div>
            <ul className="footer__list">
              <li><Link to="/p2p-file-transfer">P2P file transfer</Link></li>
              <li><Link to="/password-protect-file-sharing">Password protection</Link></li>
              <li><Link to="/dashboard">Download tracking</Link></li>
              <li><Link to="/how-to-send-large-files">Send large files</Link></li>
            </ul>
          </div>

          <div>
            <div className="footer__head">Resources</div>
            <ul className="footer__list">
              <li><Link to="/faq">FAQ</Link></li>
              <li><Link to="/wetransfer-alternative">WeTransfer alternative</Link></li>
              <li><Link to="/about">About</Link></li>
              <li><Link to="/p2p/send">Quick transfer</Link></li>
            </ul>
          </div>

          <div>
            <div className="footer__head">Legal</div>
            <ul className="footer__list">
              <li><Link to="/privacy">Privacy policy</Link></li>
              <li><Link to="/terms">Terms of service</Link></li>
              <li><a href={`mailto:${BRAND.email}`}>DMCA / support</a></li>
            </ul>
          </div>
        </div>

        <div className="footer__base">
          <span>
            Â© {new Date().getFullYear()} Fling â€” free file transfer, $0 hosting
          </span>
          <span>Backblaze B2 Â· zero-egress Cloudflare Â· 500 MB / link Â· 7-day expiry</span>
        </div>
      </div>
    </footer>
  );
}

