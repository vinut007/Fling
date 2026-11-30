import PageShell from "../components/PageShell";
import { Link } from "react-router-dom";

export default function About() {
  return (
    <PageShell
      kicker="About / the counter"
      title="About Fling â€” a small free shipping counter"
      lead="Fling exists because sending a file shouldn't require an account, an ad, or a subscription. Here's why it's free, how the numbers work, and who we built it for."
    >
      <div className="prose">
        <h2>Why we built it</h2>
        <p>
          Every file-sharing site eventually hits the same wall: the free tier
          gets worse until it's an advertisement for the paid one. Sign up, watch
          a countdown, sit through an interstitial, discover the link dies in 24
          hours, then find out password protection costs more than the coffee
          you're sending the file over. We got tired of watching people apologise
          for the tools they used.
        </p>
        <p>
          So Fling is a counter, not a funnel. You walk up, you hand over the
          parcel, you get a receipt. The link works for a week, the files delete
          themselves, nobody asks your name. That's the entire product, and we
          resist the urge to make it more complicated than that.
        </p>

        <h2>Why it can be free (honestly explained)</h2>
        <p>
          Free usually means someone else is the customer. Here's the actual
          arithmetic instead: Fling runs on Cloudflare's free tier, the site and
          the API both. Files live in Cloudflare R2, an object store whose free
          tier includes 10 GB of storage and â€” this is the part that makes the
          model work â€” <strong>zero egress fees</strong>. Downloading a file
          costs us nothing to serve, because Cloudflare doesn't charge for the
          bytes leaving. There's no per-gigabyte bill waiting at the end of the
          month.
        </p>
        <p>
          What's left is a fixed ceiling: 10 GB of storage and 100,000 requests a
          day, shared across everyone. We manage that with hard limits rather
          than with prices â€” 500 MB per transfer, up to 20 files, 10 new transfers
          per hour per network, and links that delete at 7 days (15 if you're
          signed in). Expired files are cleaned up hourly, which is how a finite
          bucket keeps serving an unlimited number of people. When the free tier
          stops being enough, we'll say so plainly and put a price on the table
          â€” we won't hollow out the free lane first.
        </p>

        <div className="callout">
          No ads. No data resale. No "free" that quietly bills your attention.
          If that ever changes, it changes on this page before it changes in the
          product.
        </div>

        <h2>Four things we won't do</h2>
      </div>

      <div style={{ marginTop: "1.4rem", maxWidth: "72ch" }}>
        <div className="manifest">
          <span className="manifest__n">01</span>
          <div>
            <strong>No ads, ever.</strong>
            <p style={{ margin: "0.35rem 0 0", color: "var(--ink-soft)", lineHeight: 1.6 }}>
              Nothing on Fling is trying to sell you anything. The page you land
              on is the page you use.
            </p>
          </div>
        </div>
        <div className="manifest">
          <span className="manifest__n">02</span>
          <div>
            <strong>No AI training, no content scanning.</strong>
            <p style={{ margin: "0.35rem 0 0", color: "var(--ink-soft)", lineHeight: 1.6 }}>
              We never read your files. Names and sizes are metadata for building
              the link, not raw material for a model.
            </p>
          </div>
        </div>
        <div className="manifest">
          <span className="manifest__n">03</span>
          <div>
            <strong>Auto-expiry is a feature, not a limitation.</strong>
            <p style={{ margin: "0.35rem 0 0", color: "var(--ink-soft)", lineHeight: 1.6 }}>
              Files disappear on schedule â€” 7 days anonymous, 15 signed-in. Nothing
              lingers in a bucket waiting to be breached.
            </p>
          </div>
        </div>
        <div className="manifest">
          <span className="manifest__n">04</span>
          <div>
            <strong>No account required.</strong>
            <p style={{ margin: "0.35rem 0 0", color: "var(--ink-soft)", lineHeight: 1.6 }}>
              Send and receive without signing up. An account only earns you a
              longer-lived link and a dashboard.
            </p>
          </div>
        </div>
      </div>

      <div className="prose" style={{ marginTop: "2.6rem" }}>
        <h2>Who it's for</h2>
        <p>
          The photographer handing over a shoot to a client who doesn't need a
          portal login. The developer zipping a build for a colleague. The student
          sending a 1.6 GB video assignment at 11pm. The person who just needs
          their file to arrive, today, without creating yet another account to
          manage tomorrow.
        </p>
        <p>
          If you need version history, team folders and an audit trail, you want a
          different, paid tool and we'll say so without offense. Fling is for the
          dispatch: one parcel, one link, one week.
        </p>

        <h2>Who runs it</h2>
        <p>
          A very small team with a day job and a stubborn conviction that this
          corner of the internet could be less annoying. Contact is{" "}
          <strong>hello@fling.example.com</strong> â€” bug reports, feature
          requests and rude notes all reach the same inbox. Start at the{" "}
          <Link to="/">counter</Link>, read the <Link to="/faq">FAQ</Link>, or
          skim the <Link to="/privacy">privacy policy</Link> (it's short â€” we
          didn't pad it).
        </p>
      </div>
    </PageShell>
  );
}

