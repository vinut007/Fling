import PageShell from "../components/PageShell";
import { Link } from "react-router-dom";

export default function WetransferAlternative() {
  return (
    <PageShell
      kicker="Comparison / 01"
      title="A free WeTransfer alternative"
      lead="Fling is a free WeTransfer alternative: 500 MB per transfer, 7-day links, free password protection and no account needed â€” here's how it compares to WeTransfer free and typical tools."
    >
      <div className="prose">
        <h2>The short version</h2>
        <p>
          WeTransfer built the pattern everyone now copies: drop files, get a
          link, move on. It's still a fine product â€” but the free tier has
          tightened over the years, and a few things that used to be included
          now sit behind Pro. If all you want is the original promise (a link
          that works, for free, without an account), a WeTransfer alternative
          like Fling gets you there with fewer asterisks.
        </p>
        <p>
          Below is an honest comparison. Where we describe competitors we're
          describing <em>typical free tiers</em> and WeTransfer's publicly
          documented free plan as of late 2026 â€” not a live audit, and plans
          change. Check the current terms of any tool before you rely on it for
          something important.
        </p>
      </div>

      <div style={{ marginTop: "2rem", overflowX: "auto" }}>
        <table className="table">
          <thead>
            <tr>
              <th>Feature</th>
              <th>Fling</th>
              <th>WeTransfer (free)</th>
              <th>Typical free tiers</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Price</td>
              <td>Free, no trial</td>
              <td>Free</td>
              <td>Free, with upsells</td>
            </tr>
            <tr>
              <td>File size</td>
              <td>500 MB per transfer (20 files)</td>
              <td>3 GB per transfer</td>
              <td>1â€“5 GB, often throttled</td>
            </tr>
            <tr>
              <td>Expiry</td>
              <td>7 days (15 signed in)</td>
              <td>7 days</td>
              <td>24 hours to 7 days</td>
            </tr>
            <tr>
              <td>Password protection</td>
              <td>Free, every transfer</td>
              <td>Pro feature (paid)</td>
              <td>Rarely free, if offered</td>
            </tr>
            <tr>
              <td>Account required</td>
              <td>Never â€” optional only</td>
              <td>Often prompted</td>
              <td>Frequently required</td>
            </tr>
            <tr>
              <td>Ads</td>
              <td>None</td>
              <td>None in-app; marketing on pages</td>
              <td>Download-page ads are common</td>
            </tr>
            <tr>
              <td>AI training / scanning</td>
              <td>Never â€” no content scanning</td>
              <td>Check current policy</td>
              <td>Varies; often buried in terms</td>
            </tr>
            <tr>
              <td>Bigger than the limit?</td>
              <td>Go P2P: unlimited size, no storage</td>
              <td>Upgrade to Pro</td>
              <td>Upgrade</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="prose" style={{ marginTop: "2.6rem" }}>
        <h2>Where Fling wins</h2>
        <p>
          Password protection, for one. Locking a link before handing it over is
          basic hygiene for client work, and charging extra for it is backwards â€”
          so on Fling it's free on every transfer, password hashed in your browser
          before it ever touches storage. It takes about ten seconds;{" "}
          <Link to="/password-protect-file-sharing">here's how it works</Link>.
        </p>
        <p>
          Then there's the account question. Fling never forces a sign-up to send
          or receive, we don't put ads on your download page, and expired files
          are deleted on a published schedule rather than "eventually". The{" "}
          <Link to="/privacy">privacy policy</Link> is one readable page because
          there's little to disclose.
        </p>
        <p>
          And past 500 MB, you don't upgrade â€” you switch routes.{" "}
          <Link to="/p2p-file-transfer">Peer-to-peer transfer</Link> has no size
          cap at all, because the files go straight between the two browsers
          instead of through a storage bucket.
        </p>

        <div className="callout">
          Rule of thumb: under 500 MB and you want a durable link â†’ cloud route.
          Over 500 MB and the other person is online right now â†’ Quick Transfer.
          That combination covers roughly everything a free account used to.
        </div>

        <h2>When to stick with WeTransfer</h2>
        <p>
          Honestly? If you already pay for Pro and use its shared workspaces,
          folders and brand customisation, switching would cost you more than it
          saves. Same if your recipient expects a WeTransfer link specifically,
          or your workflow depends on features we simply don't have â€” Fling is
          one counter, not a collaboration suite. We're not trying to replace
          your whole stack; we're trying to make the errand free again.
        </p>
        <p>
          If the free tier is what you actually use â€” a link, a download, no
          strings â€” it's worth two minutes to compare. Start at the{" "}
          <Link to="/">counter</Link> or read the <Link to="/faq">FAQ</Link> first.
        </p>
      </div>
    </PageShell>
  );
}

