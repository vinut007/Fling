import PageShell from "../components/PageShell";
import { Link } from "react-router-dom";

const STEPS: { t: string; d: string }[] = [
  {
    t: "Open Quick Transfer on your side",
    d: "The sender starts at /p2p/send and picks the files. Nothing is uploaded â€” Fling is just minting a room at this point.",
  },
  {
    t: "Read out the 6-digit room code",
    d: "Send it however you already talk to the other person: a chat window, a call, a text. Different channel than the link is the safe habit.",
  },
  {
    t: "They enter the code",
    d: "The receiver opens /p2p/receive and types the same six digits. That's the whole handshake â€” no accounts, no invite emails.",
  },
  {
    t: "The browsers find each other",
    d: "A tiny coordination message goes through our server so the two peers can negotiate a direct path. After that, the file bytes travel straight across.",
  },
  {
    t: "Both sides stay open until it finishes",
    d: "The sender watches progress; the receiver accepts and the download streams in. Keep both tabs alive â€” closing the sender's tab ends the transfer.",
  },
];

export default function P2PFileTransfer() {
  return (
    <PageShell
      kicker="Guide / 03"
      title="Peer-to-peer file transfer"
      lead="Peer-to-peer file transfer explained plainly: WebRTC data channels, a 6-digit room code, no size limit and no server storage â€” plus the honest limits of going direct."
    >
      <div className="prose">
        <h2>What P2P actually means here</h2>
        <p>
          Normally a file goes browser â†’ our storage â†’ other browser. Peer-to-peer
          removes the middle shelf: your browser talks directly to theirs and the
          bytes stream across a WebRTC data channel, which is the same
          browser-to-browser pipe video calls use for their media. Our server
          never holds the file, never writes it to disk, and never sees its
          contents.
        </p>
        <p>
          The practical payoff is size. Cloud transfers stop at 500 MB because
          something has to store them; P2P has no such ceiling â€” if your machine
          can read the file and their connection can drink it, it can move. The
          trade-off is timing: there's no shelf to leave a parcel on, so both
          people have to be there.
        </p>

        <h2>The 6-digit room flow</h2>
      </div>

      <div style={{ marginTop: "1.4rem", maxWidth: "72ch" }}>
        {STEPS.map((s, i) => (
          <div className="manifest" key={s.t}>
            <span className="manifest__n">{String(i + 1).padStart(2, "0")}</span>
            <div>
              <strong>{s.t}</strong>
              <p style={{ margin: "0.35rem 0 0", color: "var(--ink-soft)", lineHeight: 1.6 }}>
                {s.d}
              </p>
            </div>
          </div>
        ))}
      </div>

      <div className="prose" style={{ marginTop: "2.6rem" }}>
        <h2>What "signaling" is, and why no bytes touch the server</h2>
        <p>
          Two browsers can't just find each other â€” they have to exchange
          addresses and capabilities first, like two people agreeing on a cafÃ©.
          That preliminary chat is <em>signaling</em>, and on Fling it's the only
          thing our server handles: a few hundred bytes of coordination to match
          the room code and introduce the peers. It's the difference between a
          switchboard and a warehouse. The switchboard connects the call; it never
          hears what you say on it.
        </p>
        <p>
          Once the introduction succeeds, the data channel opens directly and the
          file flows across it. WebRTC also encrypts the peer connection in
          transit (DTLS-SRTP), so the stream is unreadable to anyone passively
          watching the network. And because nothing is stored, there's no
          expiry clock either â€” but also nothing to resume from.
        </p>

        <div className="callout">
          P2P = no size limit, no storage, both people online at once. Cloud = 500 MB
          cap, stored for 7 days, works whenever the recipient shows up. Choosing
          is a scheduling question, not a quality one.
        </div>

        <h2>The honest limitations</h2>
        <p>
          <strong>Both must be online.</strong> If the receiver opens the room
          tomorrow, they'll find nothing â€” the sender's browser is where the file
          lives while it's being sent. Coordinate first, then dispatch.
        </p>
        <p>
          <strong>Symmetric NATs occasionally block direct tunnels.</strong> Some
          networks (corporate firewalls, aggressive mobile carriers, double-NAT
          home routers) refuse to let two peers connect directly despite the
          negotiation. When that happens Fling says so rather than hanging, and
          your fallback is the <Link to="/how-to-send-large-files">cloud route</Link>:
          same files, 500 MB per transfer, but a link the other person can collect
          later.
        </p>
        <p>
          <strong>No resume if the sender closes the tab.</strong> Because the
          file is in the sender's browser and nowhere else, an interrupted P2P
          transfer starts over from zero. Cloud uploads resume; P2P doesn't. Keep
          the tab in front until the progress bar hits 100%.
        </p>

        <h2>Cloud vs P2P, side by side</h2>
      </div>

      <div style={{ marginTop: "1.4rem", overflowX: "auto" }}>
        <table className="table">
          <thead>
            <tr>
              <th>Question</th>
              <th>Cloud route</th>
              <th>P2P (Quick Transfer)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Max size</td>
              <td>500 MB per transfer, up to 20 files</td>
              <td>No limit</td>
            </tr>
            <tr>
              <td>Storage</td>
              <td>Cloudflare R2, deleted on expiry</td>
              <td>None â€” never stored</td>
            </tr>
            <tr>
              <td>Both online?</td>
              <td>No â€” sender uploads once</td>
              <td>Yes, simultaneously</td>
            </tr>
            <tr>
              <td>Works later?</td>
              <td>Link lives 7 days (15 signed in)</td>
              <td>No â€” room exists only while open</td>
            </tr>
            <tr>
              <td>Privacy</td>
              <td>Files at rest, auto-deleted</td>
              <td>Server never sees file bytes</td>
            </tr>
            <tr>
              <td>Interrupted?</td>
              <td>Upload resumes</td>
              <td>Restarts from zero</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="prose" style={{ marginTop: "2.6rem" }}>
        <p>
          Ready when you are: <Link to="/p2p/send">open a room as the sender</Link>{" "}
          or <Link to="/p2p/receive">join one with a code</Link>. Under 500 MB and in
          no rush? The <Link to="/">cloud counter</Link> is the calmer option.
        </p>
      </div>
    </PageShell>
  );
}

