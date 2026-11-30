// Poll `complete` after a 215 MB PUT to measure how long B2 takes to make the
// object visible to the Worker's presigned HEAD. Distinguishes eventual
// consistency (flips to 200 after N seconds) from a persistent Worker bug.
//   node scripts/smoke-prod-poll.mjs
const BASE = process.env.FLING_BASE || "https://fling.vinutnaik53.workers.dev";
const SIZE = 215 * 1024 * 1024;
const log = (...a) => console.log(...a);
const COOKIE = (res) =>
  (res.headers.getSetCookie?.() ?? [res.headers.get("set-cookie")])
    .filter(Boolean)
    .map((c) => c.split(";")[0])
    .join("; ");

async function run() {
  const createRes = await fetch(`${BASE}/api/transfers`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      files: [{ name: "Title_set2_Final.zip", size: SIZE, type: "application/zip" }],
      message: "poll repro",
    }),
  });
  const created = await createRes.json().catch(() => ({}));
  const cookie = COOKIE(createRes);
  if (!created.id) throw new Error("create failed: " + JSON.stringify(created).slice(0, 300));
  log(`created ${created.id} (status=${createRes.status})`);

  const buf = Buffer.alloc(SIZE);
  buf.fill(0x5a);
  let t = Date.now();
  const put = await fetch(created.uploadUrls[0].url, {
    method: "PUT",
    headers: { "content-type": "application/zip" },
    body: buf,
  });
  log(`PUT status=${put.status} in ${((Date.now() - t) / 1000).toFixed(1)}s`);
  if (!put.ok) throw new Error("PUT failed " + put.status);

  const tUploadEnd = Date.now();
  const schedule = [0, 2, 5, 10, 20, 30, 45, 60, 90, 120, 180];
  let passedAt = null;
  for (const at of schedule) {
    const wait = tUploadEnd + at * 1000 - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    t = Date.now();
    const res = await fetch(`${BASE}/api/transfers/${created.id}/complete`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie },
      body: "{}",
    });
    const data = await res.json().catch(() => ({}));
    log(
      `t=+${at}s complete -> ${res.status} ${JSON.stringify(data)} (${Date.now() - t}ms)`,
    );
    if (res.status === 200) {
      passedAt = at;
      break;
    }
  }
  log(passedAt === null ? "\nNEVER PASSED — persistent verification bug" : `\nVERIFIED after ~${passedAt}s`);
}

run().catch((e) => {
  console.error("poll crashed:", e);
  process.exit(1);
});
