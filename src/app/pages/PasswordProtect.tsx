import PageShell from "../components/PageShell";
import { Link } from "react-router-dom";

export default function PasswordProtect() {
  return (
    <PageShell
      kicker="Feature / security"
      title="Password-protect your files — free"
      lead="Lock any Fling transfer behind a password at no cost: the password is stretched in your browser before storage and the file list stays hidden until it's entered."
    >
      <div className="prose">
        <h2>A lock on every parcel, at no charge</h2>
        <p>
          Some services treat link passwords as a premium feature — the sort of
          basic hygiene you have to upgrade to get. Fling includes it on every
          transfer, for everyone, forever, because a client deck and a personal
          video shouldn't have the same exposure just because one of them was
          sent for free.
        </p>
        <p>
          What you get: set one password when you create the transfer, share the
          link and the password in <em>separate</em> messages, and anyone who
          opens the link sees a prompt instead of your file list. Wrong password,
          no filenames, no sizes, no download buttons — just a locked door.
        </p>

        <h2>How it works, without the marketing</h2>
        <p>
          The interesting part happens before anything is stored. When you set the
          password, your browser stretches it with <strong>PBKDF2 at 310,000
          iterations</strong> against a random salt and only the resulting hash
          travels to the server. That iteration count is the point: it makes each
          guess expensive, so a stolen hash doesn't fall to a dictionary attack
          overnight. The plaintext password never leaves the tab it was typed in.
        </p>
        <p>
          On the receiving side, the password is put through the identical
          stretching in their browser and compared. Match, and the file list
          unlocks for that session — the unlock lives in a session cookie, so
          closing the browser relocks the door.
        </p>

        <div className="callout">
          Being straight with you: this protects the <em>listing</em> — it gates
          who can see and download the files through the link. It does not encrypt
          the file bytes at rest on the server. For genuinely secret contents,
          encrypt the archive yourself (7-Zip with AES-256) and then send it.
          Layered beats trusting any single lock.
        </div>

        <h2>The limits, stated up front</h2>
        <ul>
          <li>
            <strong>One password per transfer.</strong> Not one per file — if
            you need different locks, send different transfers.
          </li>
          <li>
            <strong>Share the password out-of-band.</strong> A password in the
            same message as the link protects nothing. Different channel, ideally
            a few minutes apart.
          </li>
          <li>
            <strong>There's no password reset.</strong> We hold a hash, not the
            password, so if you forget it the transfer is unreadable — including
            to you. Write it down somewhere before you send.
          </li>
          <li>
            <strong>Expiry still applies.</strong> A locked transfer deletes on
            schedule like any other: 7 days anonymous, 15 if you were signed in.
          </li>
        </ul>

        <h2>Using it: about twenty seconds</h2>
        <p>
          Start a transfer at the <Link to="/">counter</Link> as normal — drop your
          files, then tick <em>protect with a password</em> and choose one. Long
          beats clever: four unrelated words are stronger and easier to relay
          than <span className="mono">Tr0ub4dor&3</span>. Dispatch, copy the
          link, then send the password somewhere else. Your recipient opens the
          link, types the password, and the manifest appears.
        </p>
        <p>
          That's the whole feature. No tier check, no upgrade banner, no
          "premium" watermark — just a door that was always going to be free. If
          anything about the flow misbehaves, mail hello@fling.example.com; and
          if you want the detail on what we store while all this happens, the{" "}
          <Link to="/privacy">privacy policy</Link> spells it out in one sitting.
        </p>
      </div>
    </PageShell>
  );
}
