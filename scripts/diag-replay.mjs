// Replay a Worker-signed HEAD URL from outside the Workers runtime, varying
// request headers, to split "bad signature" from "runtime/network rejected".
// Root-cause hypothesis: Cloudflare Workers' fetch sends no User-Agent, and B2
// answers 403 to UA-less requests (UA is unsigned, so it can't break SigV4).
//
//   node scripts/diag-replay.mjs "<signed-head-url>"
import { execFileSync } from "node:child_process";

const url = process.argv[2];
if (!url) {
  console.error("usage: node scripts/diag-replay.mjs <signed-url>");
  process.exit(2);
}

function curl(extraArgs) {
  try {
    const out = execFileSync(
      "curl",
      ["-sS", "-o", "NUL", "-D", "-", "-X", "HEAD", ...extraArgs, url],
      { encoding: "utf8", timeout: 30000 },
    );
    const status = (out.match(/HTTP\/[\d.]+\s+(\d+)/) || [])[1] || "?";
    const headers = out
      .split(/\r?\n/)
      .filter((l) => /^(x-amz-request-id|x-b2-error-code|content-length|server|www-authenticate|retry-after)/i.test(l))
      .map((l) => l.trim())
      .join(" | ");
    return { status, headers };
  } catch (e) {
    return { status: "ERR", headers: String(e.message || e).slice(0, 200) };
  }
}

const variants = [
  ["default curl UA", []],
  ["NO User-Agent header", ["-H", "User-Agent:"]],
  ["UA: Cloudflare-Workers", ["-H", "User-Agent: Cloudflare-Workers"]],
  ["UA: empty string", ["-H", "User-Agent: "]],
  ["with Accept-Encoding: gzip", ["-H", "Accept-Encoding: gzip"]],
  ["HTTP/1.0", ["--http1.0"]],
];

console.log("url:", url.slice(0, 140) + "...\n");
for (const [label, args] of variants) {
  const r = curl(args);
  console.log(`${r.status.padEnd(4)}  ${label.padEnd(30)}  ${r.headers}`);
}
