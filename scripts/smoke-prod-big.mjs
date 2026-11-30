// Large-binary reproduction: exercises the exact failing scenario —
// a big (215 MB) application/zip upload straight to B2, then the HEAD verify.
//   FLING_BASE=https://fling.vinutnaik53.workers.dev MB=215 node scripts/smoke-prod-big.mjs
const BASE = process.env.FLING_BASE || "https://fling.vinutnaik53.workers.dev";
const MB = Number(process.env.MB || 215);
const SIZE = MB * 1024 * 1024;

const log = (...a) => console.log(...a);
const fails = [];
const check = (name, ok, detail = "") => {
  log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
  if (!ok) fails.push(name);
};
const COOKIE = (res) =>
  (res.headers.getSetCookie?.() ?? [res.headers.get("set-cookie")])
    .filter(Boolean)
    .map((c) => c.split(";")[0])
    .join("; ");

async function run() {
  log(`base: ${BASE} | payload: ${MB} MB application/zip\n`);

  const createRes = await fetch(`${BASE}/api/transfers`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      files: [{ name: "Title_set2_Final.zip", size: SIZE, type: "application/zip" }],
      message: "big repro",
    }),
  });
  const created = await createRes.json().catch(() => ({}));
  const cookie = COOKIE(createRes);
  check("create 215MB transfer", createRes.status === 201, `status=${createRes.status} ${JSON.stringify(created).slice(0, 200)}`);
  if (!created.id) throw new Error("create failed");

  // Random-ish incompressible bytes (better than zeros for catching truncation)
  const buf = Buffer.allocUnsafe(SIZE);
  for (let i = 0; i < SIZE; i += 4096) buf.writeUInt32LE((i * 2654435761) >>> 0, i % (SIZE - 4));
  buf.fill(0x5a, SIZE - 4096);

  const t0 = Date.now();
  const put = await fetch(created.uploadUrls[0].url, {
    method: "PUT",
    headers: { "content-type": "application/zip" },
    body: buf,
    duplex: "half",
  } ).catch((e) => ({ status: 0, text: async () => String(e) }));
  const putMs = Date.now() - t0;
  const putText = put.status >= 400 ? (await put.text()).slice(0, 400) : "";
  check(`PUT ${MB}MB to B2`, put.status >= 200 && put.status < 300, `status=${put.status} ${(putMs / 1000).toFixed(1)}s ${putText}`);

  // Immediately verify, exactly like `complete` does — no sleep.
  const t1 = Date.now();
  const done = await fetch(`${BASE}/api/transfers/${created.id}/complete`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: "{}",
  });
  const doneData = await done.json().catch(() => ({}));
  check(
    "complete verifies immediately after PUT",
    done.status === 200 && doneData.ok === true,
    `status=${done.status} ${Date.now() - t1}ms body=${JSON.stringify(doneData)}`,
  );

  // If it failed, retry after a pause to prove eventual visibility.
  if (done.status !== 200) {
    await new Promise((r) => setTimeout(r, 15000));
    const again = await fetch(`${BASE}/api/transfers/${created.id}/complete`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie },
      body: "{}",
    });
    const againData = await again.json().catch(() => ({}));
    check("complete after 15s delay", again.status === 200, `status=${again.status} ${JSON.stringify(againData)}`);
  }

  log(fails.length ? `\n${fails.length} FAILED: ${fails.join(", ")}` : "\nALL PASS");
  process.exit(fails.length ? 1 : 0);
}

run().catch((e) => {
  console.error("big smoke crashed:", e);
  process.exit(1);
});
