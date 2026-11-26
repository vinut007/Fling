// Full round-trip smoke test for the local-dev storage proxy:
//   create → PUT bytes → complete → public view → password unlock → download → verify bytes.
// Run against `npm run dev:worker` (no R2 credentials needed):
//   npm run smoke:upload
const BASE = process.env.FLING_BASE || "http://127.0.0.1:8787";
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

async function createTransfer(body, cookie) {
  const res = await fetch(`${BASE}/api/transfers`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, cookie: COOKIE(res) };
}

async function run() {
  /* ---------------------------------------------------------- happy path -- */
  const payload = "Fling test payload — dispatched and retrieved intact.\n".repeat(64);
  const bytes = new TextEncoder().encode(payload);

  const created = await createTransfer({
    files: [{ name: "hello.txt", size: bytes.length, type: "text/plain" }],
    message: "round trip",
  });
  check("create transfer", created.status === 201, `status=${created.status}`);
  const { id, uploadUrls, dev } = created.data;
  check("storage is in dev-proxy mode", dev === true, `dev=${dev}`);
  check("owner cookie issued", created.cookie.includes(`own_${id}`), created.cookie || "(none)");

  // dev-proxy URLs are root-relative (as the browser gets them) — resolve for Node
  const put = await fetch(new URL(uploadUrls[0].url, BASE), {
    method: "PUT",
    headers: { "content-type": "text/plain", cookie: created.cookie },
    body: bytes,
  });
  check("PUT bytes to dev storage", put.status === 200, `status=${put.status}`);

  const done = await fetch(`${BASE}/api/transfers/${id}/complete`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: created.cookie },
    body: "{}",
  });
  const doneData = await done.json().catch(() => ({}));
  check("complete verifies size", done.status === 200 && doneData.ok === true, `status=${done.status}`);

  const view = await (await fetch(`${BASE}/api/d/${id}`)).json();
  check("public view active", view.active === true && view.fileCount === 1);
  check("message survived", view.message === "round trip", JSON.stringify(view.message));

  const dl = await fetch(`${BASE}/api/d/${id}/download/0`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  });
  const dlData = await dl.json().catch(() => ({}));
  check("download URL issued", dl.status === 200 && !!dlData.url, `status=${dl.status}`);

  const file = await fetch(new URL(dlData.url, BASE));
  const got = await file.text();
  check(
    "bytes intact after round trip",
    file.status === 200 && got === payload,
    `status=${file.status} len=${got.length}/${payload.length}`,
  );
  check(
    "served as an attachment",
    (file.headers.get("content-disposition") || "").includes("attachment"),
    file.headers.get("content-disposition") || "(none)",
  );

  /* ------------------------------------------------------ password path -- */
  const pwKey = "c".repeat(64); // stands in for the browser's PBKDF2 output
  const secret = "Top secret cargo\n";
  const sb = new TextEncoder().encode(secret);

  const locked = await createTransfer({
    files: [{ name: "secret.txt", size: sb.length, type: "text/plain" }],
    passwordKey: pwKey,
  });
  check("create password transfer", locked.status === 201, `status=${locked.status}`);
  const lid = locked.data.id;

  const put2 = await fetch(new URL(locked.data.uploadUrls[0].url, BASE), {
    method: "PUT",
    headers: { "content-type": "text/plain", cookie: locked.cookie },
    body: sb,
  });
  const done2 = await fetch(`${BASE}/api/transfers/${lid}/complete`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: locked.cookie },
    body: "{}",
  });
  check("protected transfer uploaded + completed", put2.status === 200 && done2.status === 200);

  const gated = await (await fetch(`${BASE}/api/d/${lid}`)).json();
  check("file list hidden while locked", gated.locked === true && gated.files.length === 0);

  const wrong = await fetch(`${BASE}/api/d/${lid}/unlock`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ key: "d".repeat(64) }),
  });
  check("wrong password rejected", wrong.status === 401, `status=${wrong.status}`);

  const rightRes = await fetch(`${BASE}/api/d/${lid}/unlock`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ key: pwKey }),
  });
  const unlockCookie = COOKIE(rightRes);
  const right = await rightRes.json();
  check("correct password unlocks", rightRes.status === 200 && right.files.length === 1);

  const dl2 = await fetch(`${BASE}/api/d/${lid}/download/0`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: unlockCookie },
    body: "{}",
  });
  const dl2Data = await dl2.json().catch(() => ({}));
  const file2 = await fetch(new URL(dl2Data.url, BASE), { headers: { cookie: unlockCookie } });
  const got2 = await file2.text();
  check(
    "protected download needs unlock cookie",
    dl2.status === 200 && got2 === secret,
    `status=${dl2.status} body=${JSON.stringify(got2.slice(0, 24))}`,
  );

  const noCookie = await fetch(new URL(dl2Data.url, BASE));
  check("dev download URL still gated without cookie", noCookie.status === 401, `status=${noCookie.status}`);

  /* ------------------------------------------------------------- verdict -- */
  log(fails.length ? `\n${fails.length} FAILED: ${fails.join(", ")}` : "\nALL PASS");
  process.exit(fails.length ? 1 : 0);
}

run().catch((e) => {
  console.error("smoke test crashed:", e);
  process.exit(1);
});
