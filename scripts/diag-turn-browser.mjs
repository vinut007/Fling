/**
 * diag-turn-browser.mjs — end-to-end proof that the free TURN relay works,
 * using a real browser (Edge/Chrome headless) doing actual WebRTC ICE
 * gathering — the exact code path the app uses.
 *
 * 1. Fetch fresh creds from speed.cloudflare.com (browser headers)
 * 2. Local HTTP server receives the results via navigation (no CORS games)
 * 3. Headless browser loads a page that gathers ICE candidates with those
 *    creds and then navigates to http://127.0.0.1:<port>/result?d=...
 * 4. PASS if at least one "relay" candidate is gathered (TURN allocation OK)
 *
 * NOTE: no --virtual-time-budget here — it fast-forwards timers past real
 * network events, which produced an empty result in an earlier version.
 *
 * Run: node scripts/diag-turn-browser.mjs
 */
import { spawn } from "node:child_process";
import { writeFileSync, unlinkSync, existsSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BROWSERS = [
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  process.env.LOCALAPPDATA + "\\Google\\Chrome\\Application\\chrome.exe",
];

function findBrowser() {
  for (const b of BROWSERS) if (existsSync(b)) return b;
  return null;
}

async function fetchCreds() {
  const res = await fetch("https://speed.cloudflare.com/turn-creds", {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36",
      Referer: "https://speed.cloudflare.com/",
      Accept: "application/json",
    },
  });
  if (!res.ok) throw new Error(`creds endpoint HTTP ${res.status}`);
  return res.json();
}

function page(iceServers, port) {
  return `<!doctype html><html><body><pre id="out">gathering...</pre>
<script>
const iceServers = ${JSON.stringify(iceServers)};
const log = [];
const pc = new RTCPeerConnection({ iceServers, iceCandidatePoolSize: 4 });
pc.onicecandidate = (e) => {
  if (e.candidate) log.push(e.candidate.type + " | " + e.candidate.candidate);
};
pc.onicegatheringstatechange = () => {
  if (pc.iceGatheringState === "complete") setTimeout(finish, 500);
};
pc.createDataChannel("probe");
pc.createOffer().then((o) => pc.setLocalDescription(o));
function finish() {
  location.href = "http://127.0.0.1:${port}/result?d=" +
    encodeURIComponent(JSON.stringify(log));
}
setTimeout(finish, 15000); // real time — no virtual-time budget
</script></body></html>`;
}

async function main() {
  const browser = findBrowser();
  if (!browser) throw new Error("no Edge/Chrome found on this machine");
  console.log("1. browser:", browser);

  console.log("2. fetching fresh free TURN creds…");
  const creds = await fetchCreds();
  const iceServers = (creds.urls || [])
    .filter((u) => !u.startsWith("stun:"))
    .map((u) => ({ urls: u, username: creds.username, credential: creds.credential }));
  if (!iceServers.length) throw new Error("no TURN urls in creds");
  console.log("   turn urls:", iceServers.map((s) => s.urls));

  // local server: serves the test page, receives the results
  const htmlFile = join(tmpdir(), "fling-turn-test.html");
  let resolveResult;
  const resultPromise = new Promise((r) => (resolveResult = r));
  let resolvePort;
  const portPromise = new Promise((r) => (resolvePort = r));
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, "http://127.0.0.1");
    if (u.pathname === "/result") {
      res.end("<ok>");
      resolveResult(u.searchParams.get("d") || "[]");
    } else {
      res.end("ok");
    }
  });
  server.listen(0, "127.0.0.1", () => resolvePort(server.address().port));
  const port = await portPromise;
  console.log("3. local result server on 127.0.0.1:" + port);

  writeFileSync(htmlFile, page(iceServers, port));
  const fileUrl = "file:///" + htmlFile.replace(/\\/g, "/");
  console.log("4. running headless ICE gathering (real ~15s)…");

  const child = spawn(
    browser,
    ["--headless=new", "--disable-gpu", "--no-first-run", fileUrl],
    { windowsHide: true, stdio: "ignore" },
  );

  let payload;
  try {
    payload = await Promise.race([
      resultPromise,
      new Promise((_, rej) => setTimeout(() => rej(new Error("timed out waiting for results")), 30000)),
    ]);
  } finally {
    child.kill();
    server.close();
    try {
      unlinkSync(htmlFile);
    } catch {}
  }

  const lines = JSON.parse(payload);
  console.log("\ncandidates gathered:");
  for (const l of lines) console.log("  " + l);

  const relay = lines.filter((l) => l.startsWith("relay"));
  const srflx = lines.filter((l) => l.startsWith("srflx"));
  const host = lines.filter((l) => l.startsWith("host"));

  console.log(`\nhost=${host.length} srflx=${srflx.length} relay=${relay.length}`);
  if (relay.length > 0) {
    console.log("PASS — browser allocated a TURN relay candidate with the free creds.");
    console.log("Symmetric-NAT peers now have a fallback path.");
  } else {
    console.log("FAIL — no relay candidate; TURN allocation did not succeed.");
    process.exitCode = 1;
  }
}

main().catch((e) => {
  console.error("FAIL —", e.message);
  process.exit(1);
});
