// Root-cause probe for the persistent 403 on Worker-side presigned HEAD:
//   A) declared 100 / PUT 99 bytes  -> complete 409 reveals probes (HEAD
//      status + signed URL + ranged-GET fallback), then replays that URL from
//      outside the Workers runtime with header variants.
//   B) honest small round-trip      -> must complete 200 now (fallback path).
//   node scripts/diag-probe.mjs
const BASE = process.env.FLING_BASE || "https://fling.vinutnaik53.workers.dev";
const log = (...a) => console.log(...a);
const COOKIE = (res) =>
  (res.headers.getSetCookie?.() ?? [res.headers.get("set-cookie")])
    .filter(Boolean)
    .map((c) => c.split(";")[0])
    .join("; ");

const create = async (files) => {
  const res = await fetch(`${BASE}/api/transfers`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ files }),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, cookie: COOKIE(res) };
};

async function run() {
  /* --- A: mismatch so `complete` returns its probe diagnostics ---------- */
  const a = await create([{ name: "probe.bin", size: 100, type: "application/octet-stream" }]);
  log(`A create: ${a.status} id=${a.data.id} dev=${a.data.dev}`);
  const putA = await fetch(a.data.uploadUrls[0].url, {
    method: "PUT",
    headers: { "content-type": "application/octet-stream" },
    body: new Uint8Array(99),
  });
  log(`A PUT 99/100 bytes: ${putA.status}`);
  const done = await fetch(`${BASE}/api/transfers/${a.data.id}/complete`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: a.cookie },
    body: "{}",
  });
  const doneData = await done.json().catch(() => ({}));
  log(`A complete: ${done.status} ${JSON.stringify(doneData)}\n`);

  const headUrl = doneData.probes?.[0]?.url;
  if (headUrl) {
    log("A-1: replaying the Worker-signed HEAD URL from outside the runtime:");
    const { execFileSync } = await import("node:child_process");
    for (const [label, args] of [
      ["curl default UA", []],
      ["NO User-Agent", ["-H", "User-Agent:"]],
      ["UA: Cloudflare-Workers", ["-H", "User-Agent: Cloudflare-Workers"]],
      ["UA: empty", ["-H", "User-Agent:"]],
      ["plain node fetch", null],
    ]) {
      if (args === null) {
        const r = await fetch(headUrl, { method: "HEAD" }).catch((e) => ({ status: 0, statusText: String(e) }));
        log(`  ${String(r.status).padEnd(4)} ${label}`);
        continue;
      }
      try {
        const out = execFileSync(
          "curl",
          ["-sS", "-o", "NUL", "-D", "-", "-X", "HEAD", ...args, headUrl],
          { encoding: "utf8", timeout: 30000 },
        );
        const status = (out.match(/HTTP\/[\d.]+\s+(\d+)/) || [])[1] || "?";
        const hint = out
          .split(/\r?\n/)
          .filter((l) => /^(x-amz-request-id|content-length|x-b2)/i.test(l))
          .map((l) => l.trim())
          .join(" | ");
        log(`  ${status.padEnd(4)} ${label.padEnd(24)} ${hint}`);
      } catch (e) {
        log(`  ERR  ${label} ${String(e.message || e).slice(0, 120)}`);
      }
    }
  } else {
    log("A: no signed URL in probes — HEAD likely succeeded (fallback may have worked)");
  }

  /* --- B: honest small round trip — must complete 200 ------------------- */
  const payload = "fix validation payload\n".repeat(32);
  const bytes = new TextEncoder().encode(payload);
  const b = await create([{ name: "verify.txt", size: bytes.length, type: "text/plain" }]);
  log(`\nB create: ${b.status} id=${b.data.id} dev=${b.data.dev}`);
  const putB = await fetch(b.data.uploadUrls[0].url, {
    method: "PUT",
    headers: { "content-type": "text/plain" },
    body: bytes,
  });
  const doneB = await fetch(`${BASE}/api/transfers/${b.data.id}/complete`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: b.cookie },
    body: "{}",
  });
  const doneBData = await doneB.json().catch(() => ({}));
  log(`B PUT: ${putB.status} | B complete: ${doneB.status} ${JSON.stringify(doneBData)}`);
}

run().catch((e) => {
  console.error("diag crashed:", e);
  process.exit(1);
});
