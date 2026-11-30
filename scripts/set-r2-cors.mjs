/**
 * One-time setup: allow the browser to PUT/GET directly in the storage bucket.
 *
 *   node scripts/set-r2-cors.mjs        (npm run r2:cors  /  npm run b2:cors)
 *
 * Works with any S3-compatible provider:
 *   - Backblaze B2: set S3_ENDPOINT (https://s3.<region>.backblazeb2.com),
 *     S3_REGION, S3_BUCKET + S3_ACCESS_KEY_ID / S3_SECRET_ACCESS_KEY
 *   - Cloudflare R2: set R2_ACCOUNT_ID + R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY
 * Values are read from `.dev.vars` / `.env` or the process environment.
 * Both providers support the S3 `PUT /<bucket>?cors` call this signs.
 */
import { readFileSync, existsSync } from "node:fs";
import { AwsClient } from "aws4fetch";
import crypto from "crypto";

function loadEnv() {
  const out = {};
  for (const file of [".dev.vars", ".env"]) {
    if (!existsSync(file)) continue;
    for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.+?)\s*$/);
      if (m && !out[m[1]]) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
  for (const k of [
    "S3_ENDPOINT",
    "S3_REGION",
    "S3_BUCKET",
    "S3_ACCESS_KEY_ID",
    "S3_SECRET_ACCESS_KEY",
    "R2_ACCOUNT_ID",
    "R2_ACCESS_KEY_ID",
    "R2_SECRET_ACCESS_KEY",
  ]) {
    if (process.env[k]) out[k] = process.env[k];
  }
  return out;
}

const env = loadEnv();

const placeholder = (v) => !v || /^REPLACE_WITH|^your_|^change_me/i.test(v);
const accessKeyId = env.S3_ACCESS_KEY_ID || env.R2_ACCESS_KEY_ID;
const secretAccessKey = env.S3_SECRET_ACCESS_KEY || env.R2_SECRET_ACCESS_KEY;
const endpoint = (env.S3_ENDPOINT || "").trim().replace(/\/+$/, "")
  || (env.R2_ACCOUNT_ID ? `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com` : "");
const bucket = env.S3_BUCKET || env.R2_BUCKET || "fling-files";
const region = env.S3_REGION || (endpoint.includes("backblazeb2") ? "" : "auto");

if (placeholder(accessKeyId) || placeholder(secretAccessKey) || !endpoint) {
  console.error("✗ Missing credentials/endpoint — fill in .dev.vars (see .dev.vars.example).");
  process.exit(1);
}
if (!region) {
  console.error("✗ S3_REGION is required for Backblaze B2 (e.g. us-west-004 — it is in the endpoint URL).");
  process.exit(1);
}

// One rule covering every operation the app performs from the browser.
const cors = `<?xml version="1.0" encoding="UTF-8"?>
<CORSConfiguration>
  <CORSRule>
    <AllowedOrigin>*</AllowedOrigin>
    <AllowedMethod>PUT</AllowedMethod>
    <AllowedMethod>POST</AllowedMethod>
    <AllowedMethod>GET</AllowedMethod>
    <AllowedMethod>HEAD</AllowedMethod>
    <AllowedMethod>DELETE</AllowedMethod>
    <AllowedHeader>*</AllowedHeader>
    <ExposeHeader>ETag</ExposeHeader>
    <ExposeHeader>Content-Length</ExposeHeader>
    <MaxAgeSeconds>3600</MaxAgeSeconds>
  </CORSRule>
</CORSConfiguration>`;

// Compute Content-MD5 for the CORS XML body (S3 requires this for PUT).
const corsMd5 = crypto.createHash("md5").update(cors).digest("base64");

/** S3-compatible SigV4 signing with Content-MD5. */
const aws = new AwsClient({ accessKeyId, secretAccessKey, service: "s3", region });
const url = `${endpoint}/${encodeURIComponent(bucket)}?cors`;
const signed = await aws.sign(url, {
  method: "PUT",
  headers: { "content-type": "application/xml", "content-md5": corsMd5 },
  body: cors,
});
const out = await fetch(signed.url, { method: "PUT", headers: signed.headers, body: cors });

if (out.ok) {
  console.log(`✓ CORS configured on "${bucket}" at ${endpoint} (uploads from any origin allowed).`);
} else {
  console.error(`✗ CORS update failed: ${out.status} ${await out.text()}`);
  process.exit(1);
}