// Catch a FRESH-object HEAD 403 with full diagnostics: create -> PUT ->
// complete?debug=1 immediately. If the Worker HEAD 403s, the response carries
// the 403's headers, the URL for replay, and the HEAD+User-Agent variant.
// Uses exactly 1 create (hourly budget aware).
const BASE = process.env.FLING_BASE || "https://fling.vinutnaik53.workers.dev";
const log = (...a) => console.log(...a);
const COOKIE = (res) =>
  (res.headers.getSetCookie?.() ?? [res.headers.get("set-cookie")])
    .filter(Boolean)
    .map((c) => c.split(";")[0])
    .join("; ");

async function run() {
  const payload = "fresh-object probe\n".repeat(16);
  const bytes = new TextEncoder().encode(payload);

  const create = await fetch(`${BASE}/api/transfers`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ files: [{ name: "fresh.bin", size: bytes.length, type: "application/octet-stream" }] }),
  });
  const c = await create.json().catch(() => ({}));
  const cookie = COOKIE(create);
  log(`create ${create.status} id=${c.id}`);

  const put = await fetch(c.uploadUrls[0].url, {
    method: "PUT",
    headers: { "content-type": "application/octet-stream" },
    body: bytes,
  });
  log(`PUT ${put.status}`);

  const done = await fetch(`${BASE}/api/transfers/${c.id}/complete?debug=1`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: "{}",
  });
  const d = await done.json().catch(() => ({}));
  log(`complete ${done.status}`);
  log(JSON.stringify(d, null, 2));

  const p = d.probes?.[0];
  if (p?.url && p.status !== 200) {
    const { execFileSync } = await import("node:child_process");
    try {
      const out = execFileSync("curl", ["-sS", "-I", p.url], { encoding: "utf8", timeout: 20000 });
      log(`\ncurl -I replay:\n${out}`);
    } catch (e) {
      log(`\ncurl -I replay error: ${String(e.message || e).slice(0, 400)}`);
      if (e.stdout) log(`stdout: ${String(e.stdout).slice(0, 500)}`);
    }
  }

  // cleanup the test artifact
  const del = await fetch(`${BASE}/api/transfers/${c.id}/delete`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: "{}",
  });
  log(`cleanup delete: ${del.status}`);
}

run().catch((e) => {
  console.error("crashed:", e);
  process.exit(1);
});
