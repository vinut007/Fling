import PageShell from "../components/PageShell";
import { Link } from "react-router-dom";
import { BRAND } from "../lib/brand";

export default function Terms() {
  return (
    <PageShell
      kicker="Legal / terms"
      title="Terms of service"
      lead="The terms for using Fling: acceptable use, your files stay yours, DMCA takedowns, the free service is provided as-is, and how deletion and termination work."
    >
      <div className="prose">
        <p className="mono" style={{ letterSpacing: "0.08em" }}>
          EFFECTIVE: NOVEMBER 2026
        </p>
        <p>
          These terms are the agreement between you and Fling for using this
          site. Using the service means accepting them. They're written to be
          read, not to be survived â€” if a clause feels like it's hiding
          something, tell us at <strong>{BRAND.email}</strong> and we'll explain
          it plainly.
        </p>

        <h2>Acceptable use</h2>
        <p>You may not use Fling to:</p>
        <ul>
          <li>
            store or distribute illegal content, including material that is
            unlawful in your jurisdiction;
          </li>
          <li>
            distribute malware, ransomware, phishing kits or other malicious
            software â€” sending a sample to a researcher you've contacted is a
            different thing, and we'll use judgement;
          </li>
          <li>
            infringe copyright or other intellectual property rights you don't
            hold;
          </li>
          <li>
            spam, harass, or run bulk abuse â€” the 10 new transfers per hour per
            network limit exists partly to make this uneconomical;
          </li>
          <li>
            probe, disrupt or attempt to bypass the service's security or rate
            limits.
          </li>
        </ul>
        <p>
          We may suspend a transfer, a session or an account when we reasonably
          believe these terms are being broken, and we'll tell you what happened
          where telling you is lawful and safe.
        </p>

        <h2>Your files remain yours</h2>
        <p>
          You keep every bit of ownership in what you upload. Fling claims no
          ownership, no licence beyond what's needed to run the service, and no
          interest in your content whatsoever. We don't get to use your photos in
          a marketing deck, we don't get to train anything on them, and we don't
          read them in the first place â€” see the{" "}
          <Link to="/privacy">privacy policy</Link>. You're responsible for what
          you send and for having the right to send it.
        </p>

        <h2>Takedowns and copyright notices</h2>
        <p>
          If you believe material on Fling infringes your rights, email{" "}
          <strong>{BRAND.email}</strong> with: the transfer link, identification
          of the work you claim, your contact details, a statement of good-faith
          belief, and a statement â€” under penalty of perjury â€” that the
          information is accurate and you're authorised to act. We remove the
          transfer promptly upon a properly formed notice. Because transfers
          expire on their own (7 days anonymous, 15 signed in), the fastest fix
          is often simply waiting; repeat or egregious infringement ends with
          access being withdrawn. Counter-notices: same inbox.
        </p>

        <h2>The service is provided "as is"</h2>
        <p>
          Fling is free. There's no subscription, no SLA, and no uptime
          guarantee â€” we don't charge for the service, so we can't promise it
          will always be there when you need it. It's maintained in spare time
          and runs on free-tier infrastructure with fixed ceilings (500 MB per
          transfer, up to 20 files, 10 transfers per hour per network, 10 GB of
          shared storage). Features may change, limits may move, and something
          may occasionally be broken while we fix it.
        </p>
        <p>
          To the fullest extent the law allows, we provide the service without
          warranties of any kind â€” merchantability, fitness for a particular
          purpose, or that files will always arrive intact.
        </p>

        <div className="callout">
          Don't use Fling as your only copy of anything. Uploads are a dispatch,
          not an archive: files delete themselves at 7 or 15 days, and the
          original stays your responsibility. Keep a backup of what matters.
        </div>

        <h2>Limitation of liability</h2>
        <p>
          Because Fling is free, our total liability for anything arising from
          your use of it is limited to the amount you paid us â€” zero. We're not
          liable for lost or corrupted files, missed deadlines, lost profits or
          indirect and consequential damages. Some jurisdictions don't allow
          these limits, so parts of this clause may not apply to you; the rest
          stands. Nothing here limits liability that can't be limited by law.
        </p>

        <h2>Deletion and termination</h2>
        <p>
          Files delete themselves on schedule: 7 days for anonymous transfers,
          15 days when you're signed in, with an hourly sweep clearing anything
          past due. You can delete your transfers earlier from the dashboard (or
          the session controls for anonymous sends) and closing your account
          removes your email, password derivation and transfer records. When a
          transfer expires or is deleted, it's gone â€” we can't restore it, so
          download anything you still need before the clock runs out.
        </p>
        <p>
          We may end your access if these terms are broken. You may stop using
          Fling at any time; there's no account to cancel unless you made one.
        </p>

        <h2>Changes to these terms</h2>
        <p>
          When these terms change, the date at the top moves and the new wording
          appears here. Continuing to use the service after a change means you
          accept it; if you don't, stop using the service and (if you have an
          account) delete it. Material changes get surfaced on the site rather
          than slipped in silently.
        </p>

        <h2>Contact</h2>
        <p>
          Questions, complaints, legal notices or a clause you'd like argued
          about: <strong>{BRAND.email}</strong>. Related reading â€” the{" "}
          <Link to="/privacy">privacy policy</Link>, the <Link to="/faq">FAQ</Link>,
          and the <Link to="/about">about page</Link> for why any of this is free.
        </p>
      </div>
    </PageShell>
  );
}

