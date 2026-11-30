// Verify the Worker's OTHER self-issued storage call: presigned DELETE (used
// by hourly cleanup). Reuses transfer mEzboelia4 (owner cookie from the first
// smoke run) so no new transfer is created (hourly create budget).
//   complete?debug=1 -> probe URL + HEAD/UA/range diagnostics
//   Node HEAD        -> object present?
//   owner delete     -> deleteObject (Worker-signed DELETE, Worker-fetched)
//   Node HEAD again  -> 404 means DELETE worked; 200 means silent orphan leak
const BASE = process.env.FLING_BASE || "https://fling.vinutnaik53.workers.dev";
const ID = "mEzboelia4";
const COOKIE = "own_mEzboelia4=c36a88e55c23a5fd3efe06fc8008a0c4c91e26218081aa929e1f67d8df843589";
const log = (...a) => console.log(...a);

async function run() {
  const done = await fetch(`${BASE}/api/transfers/${ID}/complete?debug=1`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: COOKIE },
    body: "{}",
  });
  const data = await done.json().catch(() => ({}));
  log(`complete?debug=1 -> ${done.status}`);
  log(`  ${JSON.stringify(data)}\n`);
  const url = data.probes?.[0]?.url;
  if (!url) {
    log("no probe URL — cannot continue");
    process.exit(1);
  }

  const before = await fetch(url, { method: "HEAD" });
  log(`Node HEAD before delete -> ${before.status} content-length=${before.headers.get("content-length")}`);

  const del = await fetch(`${BASE}/api/transfers/${ID}/delete`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: COOKIE },
    body: "{}",
  });
  log(`owner delete -> ${del.status} ${await del.text().catch(() => "")}`);

  const after = await fetch(url, { method: "HEAD" });
  log(`Node HEAD after delete  -> ${after.status}`);
  log(
    after.status === 404
      ? "\nVERDICT: Worker-signed DELETE works — cleanup is safe."
      : "\nVERDICT: Worker-signed DELETE FAILED — cleanup would leak objects into the bucket.",
  );
}

run().catch((e) => {
  console.error("diag crashed:", e);
  process.exit(1);
});
