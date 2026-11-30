import { Link } from "react-router-dom";
import DispatchPanel from "../components/DispatchPanel";
import Faq from "../components/Faq";
import { usePageMeta } from "../lib/meta";

const FAQS = [
  {
    q: "Is this really free?",
    a: "Yes â€” $0, no credit card, no ads, no trial. The site runs entirely inside Cloudflare's free tier: free worker compute, free database and 10 GB of free object storage with zero egress fees on downloads. Nothing is metered behind your back.",
  },
  {
    q: "Do I need an account to send or receive?",
    a: "No. Anyone can drop files, get a link and share it. A free account is optional â€” it extends link life from 7 to 15 days and adds a dashboard where you can see every transfer, its download count and delete it early.",
  },
  {
    q: "How long do my files stay online?",
    a: "7 days without an account, 15 days if you're signed in. After that the transfer is deleted from storage automatically â€” on schedule, not 'eventually'. You can also delete a transfer yourself at any time.",
  },
  {
    q: "What is the file size limit?",
    a: "500 MB per cloud transfer. If you need to move something bigger, use Quick Transfer (P2P): it streams directly between the two browsers with no server storage, so there is no size limit at all â€” just make sure both people are online at the same time.",
  },
  {
    q: "Can I protect a link with a password?",
    a: "Yes, and it's free. The password is stretched in your browser before it's stored, so even a database leak would not reveal it. Anyone who opens the link needs the password before the file list even appears.",
  },
  {
    q: "Do you read, scan or train AI on my files?",
    a: "Never. Files are stored as-is and served back to whoever holds the link. There is no content scanning, no ad profiling and no model training on anything you send.",
  },
];

export default function Home() {
  usePageMeta(
    "Fling â€” free file transfer up to 500 MB, no sign-up",
    "Send files up to 500 MB with a link that expires in 7 days. No account, no cost, no ads â€” optional password protection and unlimited P2P transfers.",
  );

  return (
    <>
      {/* ---------------------------------------------------------- hero -- */}
      <section className="hero">
        <div className="wrap hero__grid">
          <div>
            <span className="kicker reveal">Dispatch counter â€” open 24/7</span>
            <h1 className="display-xl reveal reveal-1" style={{ margin: "1rem 0 0" }}>
              Send files
              <br />
              <span className="hero__accent">like cargo.</span>
            </h1>
            <p className="hero__lead reveal reveal-2">
              Drop up to 2Â GB on the counter, get a tracking link, hand it to anyone. No
              account to send, no account to receive, no ads in the way. Links expire on their
              own in 7 days.
            </p>
            <div className="hero__actions reveal reveal-3">
              <a href="#counter" className="btn btn--accent">
                Dispatch files â–¸
              </a>
              <Link to="/p2p/send" className="btn btn--ghost">
                Quick transfer (no limit)
              </Link>
            </div>
            <ul className="hero__facts reveal reveal-4">
              <li className="tag">500 MB / link</li>
              <li className="tag">Password lock</li>
              <li className="tag">7-day expiry</li>
              <li className="tag">15-day with account</li>
              <li className="tag tag--accent">$0 forever</li>
            </ul>
          </div>

          <div className="hero__panel reveal reveal-2" id="counter">
            <DispatchPanel />
          </div>
        </div>
      </section>

      {/* --------------------------------------------------------- lanes -- */}
      <section className="section section--ink">
        <div className="wrap">
          <span className="kicker">Two lanes, zero friction</span>
          <h2 className="display-lg" style={{ margin: "1rem 0 2.4rem" }}>
            Choose your route
          </h2>

          <div className="grid-2">
            <article className="card card--ink lane">
              <span className="tag lane__badge" style={{ alignSelf: "flex-start" }}>
                Cloud route
              </span>
              <h3 className="display-md">Ship it, forget it</h3>
              <p style={{ opacity: 0.82 }}>
                Upload once and the link works whenever the receiver is ready â€” tomorrow, on
                their phone, in another timezone. Files sit in encrypted storage and are
                deleted automatically when the clock runs out.
              </p>
              <ul className="hero__facts">
                <li className="tag">Up to 500 MB</li>
                <li className="tag">7-day link</li>
                <li className="tag">Multi-file</li>
              </ul>
            </article>

            <article className="card lane" style={{ background: "var(--orange)", borderColor: "var(--ink)" }}>
              <span className="tag" style={{ alignSelf: "flex-start" }}>
                P2P route
              </span>
              <h3 className="display-md">Bigger than 500 MB?</h3>
              <p>
                Quick Transfer streams the file straight from your browser to theirs over an
                encrypted WebRTC channel. Nothing is stored anywhere, there is no size limit,
                and the speed is whatever your connection can do.
              </p>
              <ul className="hero__facts">
                <li className="tag">No size limit</li>
                <li className="tag">6-digit room</li>
                <li className="tag">Zero storage</li>
              </ul>
              <div className="chip-row">
                <Link to="/p2p/send" className="btn btn--sm">
                  Start quick transfer
                </Link>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* --------------------------------------------------------- steps --- */}
      <section className="section">
        <div className="wrap">
          <span className="kicker">How it works</span>
          <h2 className="display-lg" style={{ margin: "1rem 0 2.4rem" }}>
            Three moves, no paperwork
          </h2>

          <div className="steps">
            <div className="step">
              <div className="step__n">STEP 01</div>
              <h3>Drop the files</h3>
              <p>
                Drag anything onto the counter â€” documents, RAW photos, 4K exports, archives.
                Add a message or a password if you want, then hit dispatch.
              </p>
            </div>
            <div className="step">
              <div className="step__n">STEP 02</div>
              <h3>Copy the link</h3>
              <p>
                You get a short tracking link the moment the upload verifies. Send it over
                WhatsApp, email, Slack â€” it works for everyone who has it.
              </p>
            </div>
            <div className="step">
              <div className="step__n">STEP 03</div>
              <h3>They download</h3>
              <p>
                The receiver opens the link and pulls the files â€” no sign-up, no app, no
                "create an account to continue". It disappears by itself after 7 days.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------ features --- */}
      <section className="section section--kraft">
        <div className="wrap">
          <span className="kicker">Built into every transfer</span>
          <h2 className="display-lg" style={{ margin: "1rem 0 2.4rem" }}>
            What you get, free
          </h2>

          <div className="grid-4">
            <div className="feature">
              <div className="feature__icon">[â–£]</div>
              <h3>Up to 500 MB</h3>
              <p>Per transfer, not per month. Far past what email (25 MB) or chat apps allow.</p>
            </div>
            <div className="feature">
              <div className="feature__icon">[â—·]</div>
              <h3>Auto expiry</h3>
              <p>7 days without an account, 15 days with one. Deletion is automatic and total.</p>
            </div>
            <div className="feature">
              <div className="feature__icon">[âš¿]</div>
              <h3>Password lock</h3>
              <p>Free, unlike paid competitors. The file list stays hidden until it's entered.</p>
            </div>
            <div className="feature">
              <div className="feature__icon">[â‡…]</div>
              <h3>Download tracking</h3>
              <p>Account holders see how many times each transfer was pulled, and when.</p>
            </div>
            <div className="feature">
              <div className="feature__icon">[âš¡]</div>
              <h3>No size limit P2P</h3>
              <p>WebRTC room codes stream browser-to-browser â€” nothing touches a server.</p>
            </div>
            <div className="feature">
              <div className="feature__icon">[$0]</div>
              <h3>Actually free</h3>
              <p>No trial, no card, no ads, no "premium speed". Zero-egress storage keeps it free.</p>
            </div>
            <div className="feature">
              <div className="feature__icon">[â—ˆ]</div>
              <h3>Private by default</h3>
              <p>No scanning, no profiling, no AI training on your files. Ever.</p>
            </div>
            <div className="feature">
              <div className="feature__icon">[â†¯]</div>
              <h3>Direct upload</h3>
              <p>Bytes go browser â†’ storage, skipping the server â€” so big files stay fast.</p>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------ FAQ -- */}
      <section className="section">
        <div className="wrap">
          <div className="grid-2" style={{ alignItems: "start" }}>
            <div>
              <span className="kicker">Counter questions</span>
              <h2 className="display-lg" style={{ margin: "1rem 0 1rem" }}>
                Before you send
              </h2>
              <p className="muted" style={{ maxWidth: "40ch" }}>
                Everything about limits, expiry, passwords and the P2P lane â€” answered without
                the marketing fog.
              </p>
              <Link to="/faq" className="btn btn--ghost" style={{ marginTop: "0.6rem" }}>
                Read full FAQ â†’
              </Link>
            </div>
            <Faq items={FAQS} />
          </div>
        </div>
      </section>
    </>
  );
}

