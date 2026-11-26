/**
 * One-time setup: allow the browser to PUT directly into the R2 bucket.
 *
 *   node scripts/set-r2-cors.mjs
 *
 * Reads R2_ACCOUNT_ID / R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY from
 * `.dev.vars` (or the environment). R2 bucket CORS cannot be set from
 * wrangler.toml, so this signs a S3 PUT ?cors request once.
 */
import { readFileSync, existsSync } from "node:fs";
import { AwsClient } from "aws4fetch";

function loadEnv() {
  const out = {};
  for (const file of [".dev.vars", ".env"]) {
    if (!existsSync(file)) continue;
    for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.+?)\s*$/);
      if (m && !out[m[1]]) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
  for (const k of ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"]) {
    if (process.env[k]) out[k] = process.env[k];
  }
  return out;
}

const env = loadEnv();
const bucket = process.env.R2_BUCKET || "fling-files";

for (const k of ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"]) {
  if (!env[k]) {
    console.error(`✗ Missing ${k} — add it to .dev.vars (see .dev.vars.example).`);
    process.exit(1);
  }
}

const cors = `<?xml version="1.0" encoding="UTF-8"?>
<CORSConfiguration>
  <CORSRule>
    <AllowedOrigin>*</AllowedOrigin>
    <AllowedMethod>PUT</AllowedMethod>
    <AllowedMethod>POST</AllowedMethod>
    <AllowedMethod>GET</AllowedMethod>
    <AllowedMethod>HEAD</AllowedMethod>
    <AllowedHeader>*</AllowedHeader>
    <ExposeHeader>ETag</ExposeHeader>
    <ExposeHeader>Content-Length</ExposeHeader>
    <MaxAgeSeconds>3600</MaxAgeSeconds>
  </CORSRule>
</CORSConfiguration>`;

const aws = new AwsClient({
  accessKeyId: env.R2_ACCESS_KEY_ID,
  secretAccessKey: env.R2_SECRET_ACCESS_KEY,
  service: "s3",
  region: "auto",
});

const url = `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${bucket}?cors`;
const res = await aws.sign(url, {
  method: "PUT",
  headers: { "content-type": "application/xml" },
  body: cors,
});
const out = await fetch(res.url, { method: "PUT", headers: res.headers, body: cors });

if (out.ok) {
  console.log(`✓ CORS configured on bucket "${bucket}" (uploads from any origin allowed).`);
} else {
  console.error(`✗ CORS update failed: ${out.status} ${await out.text()}`);
  process.exit(1);
}
