import PageShell from "../components/PageShell";
import { Link } from "react-router-dom";

export default function SendLargeFiles() {
  return (
    <PageShell
      kicker="Guide / 02"
      title="How to send large files"
      lead="A practical guide to sending large files free: 500 MB cloud transfers with ZIP tips, splitting archives, keeping the tab open, and going peer-to-peer when the file is bigger than 500 MB."
    >
      <div className="prose">
        <p>
          "Large" is relative, so let's split the problem in two. Under 500 MB,
          Fling's cloud route handles it and gives you a link that works for
          anyone, any time, for seven days. Over 500 MB, there's a different route â€”
          peer-to-peer â€” which has no size cap because nothing is stored at all.
          Pick your lane first; the rest is just technique.
        </p>
        <h2>The cloud route: up to 500 MB, one link</h2>
        <p>
          This is the default counter. Drop up to 20 files (500 MB combined), add a
          password if the contents are sensitive, get a link. The steps below are
          the ones that actually matter â€” everything else is clicking.
        </p>
      </div>

      <div style={{ marginTop: "1.4rem", maxWidth: "72ch" }}>
        <div className="manifest">
          <span className="manifest__n">01</span>
          <div>
            <strong>Compress first.</strong>
            <p style={{ margin: "0.35rem 0 0", color: "var(--ink-soft)", lineHeight: 1.6 }}>
              Folders can't be uploaded as-is â€” ZIP them. Photos and documents
              often shrink 40â€“60%; video usually won't compress much at all, so
              don't waste an hour re-encoding for a 3% gain.
            </p>
          </div>
        </div>
        <div className="manifest">
          <span className="manifest__n">02</span>
          <div>
            <strong>Watch the total, not the file count.</strong>
            <p style={{ margin: "0.35rem 0 0", color: "var(--ink-soft)", lineHeight: 1.6 }}>
              The cap is 500 MB across all files in one transfer, up to 20 files.
              Ten small files are fine; one 2.4 GB file isn't â€” that one goes
              P2P (step 6 of this page).
            </p>
          </div>
        </div>
        <div className="manifest">
          <span className="manifest__n">03</span>
          <div>
            <strong>Keep the tab open during the upload.</strong>
            <p style={{ margin: "0.35rem 0 0", color: "var(--ink-soft)", lineHeight: 1.6 }}>
              The link is only created when the upload finishes. Closing the tab
              abandons the transfer rather than pausing it. On a phone, disable
              auto-lock or keep the screen awake until it's done.
            </p>
          </div>
        </div>
        <div className="manifest">
          <span className="manifest__n">04</span>
          <div>
            <strong>If the upload stalls, don't wait it out.</strong>
            <p style={{ margin: "0.35rem 0 0", color: "var(--ink-soft)", lineHeight: 1.6 }}>
              Check that your connection is still alive, then refresh and
              restart â€” resumes are supported, so a dropped connection picks up
              where it left off, but a frozen progress bar means the socket is
              dead. Starting over costs minutes, not the transfer.
            </p>
          </div>
        </div>
        <div className="manifest">
          <span className="manifest__n">05</span>
          <div>
            <strong>Split what won't fit.</strong>
            <p style={{ margin: "0.35rem 0 0", color: "var(--ink-soft)", lineHeight: 1.6 }}>
              A 4 GB project becomes two 500 MB ZIP parts (7-Zip and macOS Archive
              Utility can both split), each with its own link. Send them in the
              same message so the recipient grabs both. The old multi-part RAR
              dance still works fine â€” it just got friendlier.
            </p>
          </div>
        </div>
        <div className="manifest">
          <span className="manifest__n">06</span>
          <div>
            <strong>Over 500 MB? Skip the cloud entirely.</strong>
            <p style={{ margin: "0.35rem 0 0", color: "var(--ink-soft)", lineHeight: 1.6 }}>
              If the other person is online right now, use Quick Transfer: a
              6-digit room code, direct browser-to-browser, no size limit and
              nothing stored anywhere. Both sides need to stay open â€” see{" "}
              <Link to="/p2p-file-transfer">how P2P works</Link>.
            </p>
          </div>
        </div>
      </div>

      <div className="prose" style={{ marginTop: "2.6rem" }}>
        <h2>What actually slows an upload down</h2>
        <p>
          Upload speeds are usually your connection's upstream, which is far lower
          than the download number your ISP advertises. Other regular offenders:
          Wi-Fi on the edge of range, a VPN doing deep packet inspection, a laptop
          that dropped to battery-saver mode, and 37 open browser tabs holding
          memory hostage. Wired beats wireless for big transfers almost every time.
        </p>
        <p>
          Also worth knowing: the limit isn't a speed limit. Fling doesn't
          throttle transfers to push you toward a paid tier â€” there isn't one.
          If it's going slowly, it's the network, and the page will tell you
          rather than lie to you.
        </p>

        <div className="callout">
          Send it before you need it. Uploading 1.8 GB over a hotel connection at
          9:58am is how people end up emailing "sorry, still uploading". Dispatch
          early; the link waits seven days.
        </div>

        <h2>When something goes wrong</h2>
        <p>
          A rate limit of 10 new transfers per hour per network is the one guard
          rail you might hit while testing â€” it resets on its own. A link that
          404s means the transfer hit its 7-day expiry (15 if you were signed in),
          not that anything failed; if you still have the files, re-send. And if
          the upload genuinely won't complete, mail hello@fling.example.com with
          roughly what happened and the file size â€” that's a bug we want to know
          about.
        </p>

        <h2>Two doors, same building</h2>
        <p>
          Cloud route for a link that outlives the conversation, P2P for sheer
          size. Most people need both, which is why neither is hidden behind a
          paywall. Start at the <Link to="/">counter</Link> for the cloud route, or
          open <Link to="/p2p/send">Quick Transfer</Link> and type a room code for
          the other one. The <Link to="/faq">FAQ</Link> covers the edge cases.
        </p>
      </div>
    </PageShell>
  );
}

