// Diagnose the presigned HEAD that `complete` uses — reproduce the Worker's
// exact signing (aws4fetch, same endpoint/region/bucket) against a stored key.
//   node scripts/diag-head.mjs transfers/GP9V0X5fpE/0-w7q5Da2o-Title_set2_Final.zip
import { readFileSync } from "node:fs";

const raw = readFileSync(new URL("../.dev.vars", import.meta.url));
// The file may be UTF-16LE (PowerShell `>` redirection writes that).
const text =
  raw[0] === 0xff && raw[1] === 0xfe
    ? raw.subarray(2).toString("utf16le")
    : raw.toString("utf8");
const vars = Object.fromEntries(
  text
    .split(/\r?\n/)
    .filter((l) => l.includes("="))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
);

const { AwsClient } = await import("aws4fetch");
const aws = new AwsClient({
  accessKeyId: vars.S3_ACCESS_KEY_ID,
  secretAccessKey: vars.S3_SECRET_ACCESS_KEY,
  service: "s3",
  region: vars.S3_REGION,
});

const key = process.argv[2];
const bucket = vars.S3_BUCKET;
const objectUrl = `${vars.S3_ENDPOINT}/${bucket}/${key.split("/").map(encodeURIComponent).join("/")}`;
console.log("object:", objectUrl, "\n");

// 1. Worker's exact HEAD presign (expiresIn 300, no extra headers)
const headSigned = await aws.sign(objectUrl, {
  method: "HEAD",
  headers: {},
  aws: { signQuery: true },
});
console.log("signed HEAD url:", headSigned.url.slice(0, 200) + "...\n");
const head = await fetch(headSigned.url, { method: "HEAD" });
console.log("HEAD status:", head.status, head.statusText);
for (const [k, v] of head.headers) console.log("  ", k + ":", v);
if (!head.ok) console.log("HEAD body:", (await head.text()).slice(0, 500));

// 2. plain (unsigned) HEAD for comparison
const plain = await fetch(objectUrl, { method: "HEAD" });
console.log("\nplain HEAD status:", plain.status, "content-length:", plain.headers.get("content-length"));

// 3. presigned GET first byte — proves object exists + lets us see ETag
const getSigned = await aws.sign(objectUrl + "?X-Amz-Expires=300", {
  method: "GET",
  headers: {},
  aws: { signQuery: true },
});
const get = await fetch(getSigned.url, { headers: { range: "bytes=0-0" } });
console.log("presigned GET status:", get.status, "content-range:", get.headers.get("content-range"), "etag:", get.headers.get("etag"));

// 4. presigned GET full content-length (HEAD of small control object)
const controlUrl = process.argv[3];
if (controlUrl) {
  const cSigned = await aws.sign(
    `${vars.S3_ENDPOINT}/${bucket}/${controlUrl.split("/").map(encodeURIComponent).join("/")}`,
    { method: "HEAD", headers: {}, aws: { signQuery: true } },
  );
  const c = await fetch(cSigned.url, { method: "HEAD" });
  console.log("\ncontrol HEAD status:", c.status, "content-length:", c.headers.get("content-length"));
}
