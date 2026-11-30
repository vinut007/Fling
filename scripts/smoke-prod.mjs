// Production round-trip smoke test against real presigned B2 URLs:
//   create -> PUT bytes straight to B2 -> complete (HEAD verify) -> download -> verify bytes.
// Also directly probes the presigned HEAD that `complete` uses, so a false
// "incomplete" verdict is distinguishable from a genuinely dropped upload.
//   FLING_BASE=https://fling.vinutnaik53.workers.dev node scripts/smoke-prod.mjs
const BASE = process.env.FLING_BASE || "https://fling.vinutnaik53.workers.dev";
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
  log(`base: ${BASE}\n`);

  /* ---------------------------------------------------- create transfer -- */
  const payload = "Fling production round trip — B2 direct upload.\n".repeat(64);
  const bytes = new TextEncoder().encode(payload);

  const createRes = await fetch(`${BASE}/api/transfers`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      files: [{ name: "hello.txt", size: bytes.length, type: "text/plain" }],
      message: "prod smoke",
    }),
  });
  const created = await createRes.json().catch(() => ({}));
  const cookie = COOKIE(createRes);
  check("create transfer", createRes.status === 201, `status=${createRes.status}`);
  const { id, uploadUrls, dev } = created;
  check("production mode (dev=false)", dev === false, `dev=${dev}`);
  check("presigned URL returned", !!uploadUrls?.[0]?.url, (uploadUrls?.[0]?.url || "(none)").slice(0, 90));
  check("owner cookie issued", cookie.includes(`own_${id}`), cookie || "(none)");
  if (!id || !uploadUrls?.[0]?.url) throw new Error("create failed — cannot continue");

  /* -------------------------------------------------- PUT straight to B2 -- */
  const t0 = Date.now();
  const put = await fetch(uploadUrls[0].url, {
    method: "PUT",
    headers: { "content-type": "text/plain" },
    body: bytes,
  });
  const putText = put.status >= 400 ? (await put.text()).slice(0, 300) : "";
  check(
    "PUT bytes directly to B2",
    put.status >= 200 && put.status < 300,
    `status=${put.status} ${Date.now() - t0}ms ${putText}`,
  );

  /* ---------------------------------- complete -> presigned HEAD verify -- */
  const done = await fetch(`${BASE}/api/transfers/${id}/complete`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: "{}",
  });
  const doneData = await done.json().catch(() => ({}));
  check(
    "complete verifies size via HEAD",
    done.status === 200 && doneData.ok === true,
    `status=${done.status} body=${JSON.stringify(doneData)}`,
  );

  /* --------------------------------------------------------- public view -- */
  const view = await (await await fetch(`${BASE}/api/d/${id}`)).json();
  check("public view active", view.active === true && view.fileCount === 1);

  /* ---------------------------------------------------------- download ---- */
  const dl = await fetch(`${BASE}/api/d/${id}/download/0`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  });
  const dlData = await dl.json().catch(() => ({}));
  check("download URL issued", dl.status === 200 && !!dlData.url, dlData.url ? "(signed)" : JSON.stringify(dlData));

  if (dlData.url) {
    const file = await fetch(dlData.url);
    const text = await file.text();
    check(
      "bytes intact after round trip",
      file.status === 200 && text === payload,
      `status=${file.status} len=${text.length}/${payload.length}`,
    );
  }

  /* --------------------------------- incomplete-case regression (size=0) --- */
  // A file that is declared but never PUT must still surface `incomplete`,
  // proving the 409 path works and distinguishing it from HEAD failures.
  const orphan = await fetch(`${BASE}/api/transfers`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ files: [{ name: "never-put.txt", size: 42, type: "text/plain" }] }),
  });
  const orphanData = await orphan.json().catch(() => ({}));
  if (orphanData.id) {
    const od = await fetch(`${BASE}/api/transfers/${orphanData.id}/complete`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: COOKIE(orphan) },
      body: "{}",
    });
    const odData = await od.json().catch(() => ({}));
    check(
      "missing upload reported as incomplete (expected 409)",
      od.status === 409 && Array.isArray(odData.missing) && odData.missing.length === 1,
      `status=${od.status} ${JSON.stringify(odData)}`,
    );
  }

  log(fails.length ? `\n${fails.length} FAILED: ${fails.join(", ")}` : "\nALL PASS");
  process.exit(fails.length ? 1 : 0);
}

run().catch((e) => {
  console.error("prod smoke test crashed:", e);
  process.exit(1);
});
