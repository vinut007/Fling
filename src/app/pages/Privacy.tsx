import PageShell from "../components/PageShell";
import { Link } from "react-router-dom";
import { BRAND } from "../lib/brand";

export default function Privacy() {
  return (
    <PageShell
      kicker="Legal / privacy"
      title="Privacy policy"
      lead="Plain-language privacy policy for Fling: what transfer metadata we store, what we never do, how logs and cookies work, and when your files are deleted."
    >
      <div className="prose">
        <p className="mono" style={{ letterSpacing: "0.08em" }}>
          LAST UPDATED: NOVEMBER 2026
        </p>
        <p>
          This policy is short because the product is simple. Fling moves files
          from one person to another and deletes them. It doesn't sell anything,
          doesn't profile anyone, and doesn't read what you send. Written out
          below: what we do store, what we deliberately never do, and how long any
          of it lasts.
        </p>

        <h2>What we store</h2>
        <p>
          <strong>Transfer metadata.</strong> For each transfer we keep the file
          names, file sizes, the expiry date, and whichever identifier the link
          points at. That's what's needed to build a download page and delete the
          thing on schedule. We also keep a download count.
        </p>
        <p>
          <strong>Account details.</strong> If you choose to sign up, we store
          your email address and a <em>password derivation</em> — a salted hash
          produced by stretching your password, never the plaintext password
          itself. We could not read your password if asked; there is no field
          holding it. The account exists only to give you 15-day links and a
          dashboard of what you sent.
        </p>
        <p>
          <strong>Nothing else.</strong> No address book, no payment details
          (there's no payment), no device fingerprint, no behavioural profile.
        </p>

        <h2>What we never do</h2>
        <ul>
          <li>
            <strong>No content scanning.</strong> File contents are never read,
            indexed, categorized or previewed by us.
          </li>
          <li>
            <strong>No AI training.</strong> Nothing you upload — and no metadata
            derived from it — is used to train models, ours or anyone else's.
          </li>
          <li>
            <strong>No ads, no trackers, no profiling.</strong> There is no
            advertising network on this site and no third-party analytics script
            following you between pages.
          </li>
          <li>
            <strong>No data resale.</strong> We don't sell, rent or trade
            personal information. There is no buyer.
          </li>
        </ul>

        <h2>Logs</h2>
        <p>
          Like essentially every site behind it, Cloudflare records standard
          request metadata: IP address, user agent, requested path, timestamps
          and response status. We use this for security, abuse handling (the 10
          new transfers per hour per network limit works this way) and debugging
          errors people report. We don't join logs to build profiles of who
          sends what to whom, and we don't enrich them with anything.
        </p>

        <h2>Cookies</h2>
        <p>
          Two kinds, both functional. A <strong>session cookie</strong> keeps
          you signed in if you have an account; it's HttpOnly, so browser
          JavaScript can't read it. An <strong>unlock cookie</strong> remembers
          that you've already entered a transfer password in this browser
          session, so you're not re-prompted on every refresh — also HttpOnly,
          also cleared when the session ends. No cookie on Fling is used for
          advertising or cross-site tracking, and there's no consent banner
          because there's nothing to consent to.
        </p>

        <h2>When your files are deleted</h2>
        <p>
          Automatically, on a published schedule: <strong>7 days</strong> for
          anonymous transfers, <strong>15 days</strong> if you were signed in. A
          cleanup job runs hourly and removes everything past its expiry —
          storage objects, download pages, the lot. You can also delete a
          transfer early from the dashboard or (for anonymous, session-bound
          transfers) from the control shown while your session is open, and
          deletion takes effect immediately rather than at the next sweep.
        </p>
        <p>
          Transfers live on <strong>Cloudflare R2</strong>, which is also how
          the site is served. When expiry hits, the object is removed from the
          bucket — it is not archived, backed up elsewhere, or kept "just in
          case".
        </p>

        <h2>Third parties</h2>
        <p>
          One category: infrastructure. Cloudflare operates as our processor —
          hosting, DNS, request handling and object storage — under our
          instructions. They process request metadata and store transfer objects
          as described above; they don't get an independent licence to use your
          content. We use no other processors: no ad networks, no session
          recorders, no chat widgets.
        </p>

        <h2>Your choices and your rights</h2>
        <p>
          Send anonymously and you create almost nothing to ask about. With an
          account you can request access to, correction of, or deletion of the
          data we hold about you — email{" "}
          <strong>{BRAND.email}</strong> and we'll action it. Don't want an
          account at all? You don't need one to{" "}
          <Link to="/">send or receive</Link>.
        </p>

        <h2>Changes to this policy</h2>
        <p>
          If the way we handle data changes, this page changes first and the
          "last updated" date at the top moves. Material changes get a note on
          the site rather than a quiet edit. Questions, requests or something
          that reads wrong to you: <strong>{BRAND.email}</strong>. See also the{" "}
          <Link to="/terms">terms of service</Link>, which covers acceptable use.
        </p>
      </div>
    </PageShell>
  );
}
