import PageShell from "../components/PageShell";
import Faq from "../components/Faq";
import { Link } from "react-router-dom";

const TOP: { q: string; a: string }[] = [
  {
    q: "Is Fling actually free?",
    a: "Yes â€” the whole thing. Sending, receiving, password protection, the lot. There's no trial, no premium tier hiding behind a paywall, and no ads quietly funding the difference. The economics are on the About page if you want the boring detail.",
  },
  {
    q: "Do I need an account?",
    a: "No. Drop files, get a link, send it. An account is optional and only buys you two things: links that live 15 days instead of 7, and a dashboard listing everything you've sent.",
  },
  {
    q: "How long does a link live?",
    a: "7 days for anonymous transfers, 15 days if you're signed in. When the clock runs out the files are deleted â€” not archived, not parked in a cold bucket, deleted. If someone still has the link after that, they'll get a polite 404.",
  },
  {
    q: "Why is there a 500 MB limit?",
    a: "Cloud transfers cap at 500 MB total per transfer, up to 20 files. That's the free lane, and it's generous next to most no-account tools. Need more than 500 MB? Use Quick Transfer (peer-to-peer) instead â€” that one has no size limit at all.",
  },
  {
    q: "What's the peer-to-peer option?",
    a: "Quick Transfer connects two browsers directly over WebRTC. You get a 6-digit room, they type it in, the bytes go straight across. No size limit, nothing stored on our side â€” but both people have to be online at the same time, because there's nowhere to leave a parcel.",
  },
  {
    q: "Is password protection free too?",
    a: "It is. Set one password per transfer, share it out-of-band (a different message than the link), and the file list stays hidden until someone types it. Some services charge for this. We don't â€” see how it works.",
  },
  {
    q: "Do you scan my files or train AI on them?",
    a: "No and no. We don't read file contents, we don't run them through classifiers, and nothing you upload becomes training data for anything. The only things we look at are names, sizes and expiry â€” the metadata needed to hand the right file back to the right link.",
  },
  {
    q: "Can I delete a transfer before it expires?",
    a: "Yes. If you created an account, open the dashboard and hit delete â€” it's gone immediately, link included. Anonymous transfers are tied to your browser session, so the same controls show up while you still have that session open.",
  },
];

export default function FaqPage() {
  return (
    <PageShell
      kicker="Answers / FAQ"
      title="Fling FAQ â€” answers before you have to ask"
      lead="Free transfers, 500 MB per parcel, 7-day links, a password if you want one, and no AI anywhere near your files â€” here are the answers to what people actually ask."
    >
      <div className="prose" style={{ marginBottom: "2.4rem" }}>
        <p>
          Short version: Fling sends files for free, no account, no ads, links that
          expire on their own. The long version is below, split into the eight
          questions that land in our inbox most often and the rest for the curious.
        </p>
        <p>
          Still stuck after reading? Mail{" "}
          <strong>hello@fling.example.com</strong> â€” a human replies.
        </p>
      </div>

      <Faq items={TOP} />

      <div className="prose" style={{ marginTop: "3rem" }}>
        <h2>Are there rate limits?</h2>
        <p>
          One, and it's simple: <strong>10 new transfers per hour per network</strong>.
          That's per IP, not per person â€” so a shared office Wi-Fi shares the same
          budget. It exists to stop bulk-abuse of the free lane, and in normal use
          you'll never notice it. If you genuinely need more, mail us rather than
          reaching for a VPN.
        </p>

        <h2>What file types can I send?</h2>
        <p>
          All of them. Videos, RAW photos, ZIPs, disk images, a 1.8 GB keynote
          nobody will watch â€” we don't care what's inside the envelope, and we
          don't open it. The only constraints are total size (500 MB per cloud
          transfer) and count (up to 20 files). Extensions aren't filtered.
        </p>

        <h2>What happens if the upload gets interrupted?</h2>
        <p>
          Cloud uploads resume: if your connection drops mid-transfer, Fling
          picks up where it left off instead of restarting from zero. Close the
          tab and the partial upload is abandoned, though â€” the transfer isn't
          created until the upload finishes, so there's no half-link floating
          around. If an upload genuinely stalls, refresh; a stale connection is
          the usual culprit, and a restart costs you nothing.
        </p>

        <h2>Does it work on mobile?</h2>
        <p>
          Yes. The upload flow, the download page and Quick Transfer all run in
          a mobile browser â€” iOS Safari and Android Chrome included. Two honest
          caveats: very large uploads are happier on Wi-Fi than cellular, and
          backgrounding an iOS tab can suspend the upload, so keep the screen
          awake until the progress bar finishes.
        </p>

        <h2>Is this legal? What about DMCA?</h2>
        <p>
          Sending your own files is legal, and that's what Fling is for. You're
          responsible for what you dispatch â€” no illegal content, no malware, no
          infringing copies. We don't monitor transfers, but we act on properly
          formatted notices: mail <strong>hello@fling.example.com</strong> with
          the link and your basis for the claim, and we'll take the transfer
          down. Repeat abuse ends with the account (or network) being closed.
          The full wording lives in the <Link to="/terms">terms of service</Link>.
        </p>

        <h2>Where are my files actually stored?</h2>
        <p>
          On Cloudflare R2, in the same infrastructure that serves the site â€”
          which is also why downloads are free: R2's free tier charges no egress,
          so serving a file costs us nothing to serve. Files sit there until their
          link expires (7 days anonymous, 15 days signed-in), then an hourly
          cleanup job removes them. Nothing is kept afterwards.{" "}
          <Link to="/privacy">The privacy policy</Link> lists exactly what
          metadata survives â€” it's a short list.
        </p>
      </div>
    </PageShell>
  );
}

