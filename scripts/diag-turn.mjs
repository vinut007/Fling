/**
 * diag-turn.mjs — prove free TURN creds really relay (over TCP).
 *
 * This machine's outbound UDP is blocked, so we use TURN over TCP
 * (RFC 6062) against turn.cloudflare.com:3478:
 *   1. GET https://speed.cloudflare.com/turn-creds (browser headers)
 *   2. Allocate (requested-transport UDP/17)  -> expect 401 + REALM + NONCE
 *   3. Allocate again with USERNAME/REALM/NONCE + MESSAGE-INTEGRITY
 *      (HMAC-SHA1, key = MD5(user:realm:pass))
 *   4. 0x0103 Allocate Success carrying XOR-RELAYED-ADDRESS = relay granted.
 *
 * Run: node scripts/diag-turn.mjs
 */
import net from "node:net";
import crypto from "node:crypto";

const MAGIC = 0x2112a442;
const ATTR = {
  USERNAME: 0x0006,
  MESSAGE_INTEGRITY: 0x0008,
  ERROR_CODE: 0x000a,
  REALM: 0x0014,
  NONCE: 0x0015,
  XOR_RELAYED_ADDRESS: 0x0016,
  REQUESTED_TRANSPORT: 0x0019,
  XOR_MAPPED_ADDRESS: 0x0020,
};
const ALLOCATE = 0x0003;
const ALLOCATE_SUCCESS = 0x0103;
const ALLOCATE_ERROR = 0x0101;

const pad4 = (n) => (4 - (n % 4)) % 4;

function attr(type, value) {
  const len = value.length;
  const buf = Buffer.alloc(4 + len + pad4(len));
  buf.writeUInt16BE(type, 0);
  buf.writeUInt16BE(len, 2);
  value.copy(buf, 4);
  return buf;
}

function build(type, attrs, tid) {
  const body = Buffer.concat(attrs);
  // STUN header is 20 bytes: type(2) + length(2) + magic(4) + tid(12)
  const head = Buffer.alloc(20);
  head.writeUInt16BE(type, 0);
  head.writeUInt16BE(body.length, 2);
  head.writeUInt32BE(MAGIC, 4);
  tid.copy(head, 8);
  return Buffer.concat([head, body]);
}

function parseAttrs(buf) {
  const out = {};
  let off = 20;
  const end = 20 + buf.readUInt16BE(2);
  while (off + 4 <= end && off + 4 <= buf.length) {
    const type = buf.readUInt16BE(off);
    const len = buf.readUInt16BE(off + 2);
    out[type] = buf.subarray(off + 4, off + 4 + len);
    off += 4 + len + pad4(len);
  }
  return out;
}

function xorAddr(buf, tid) {
  if (!buf || buf.length < 8) return null;
  const port = buf.readUInt16BE(0) ^ (MAGIC >>> 16);
  if (buf[1] === 1) {
    const ip = [...buf.subarray(4, 8)].map((b, i) => b ^ tid[i + 4]).join(".");
    return `${ip}:${port}`;
  }
  return `ipv6 port ${port}`;
}

/** Read one full STUN message off the TCP stream (20-byte header + length field). */
function readMsg(sock, buf, tid, timeoutMs = 6000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout waiting for TURN response")), timeoutMs);
    const onData = (chunk) => {
      buf.push(chunk);
      const all = Buffer.concat(buf);
      if (all.length >= 20) {
        const need = 20 + all.readUInt16BE(2);
        if (all.length >= need) {
          clearTimeout(timer);
          sock.off("data", onData);
          const msg = all.subarray(0, need);
          buf.length = 0;
          if (all.length > need) buf.push(all.subarray(need));
          if (msg.subarray(8, 12).equals(tid)) resolve(msg);
          else reject(new Error("transaction id mismatch"));
        }
      }
    };
    sock.on("data", onData);
  });
}

async function main() {
  console.log("1. fetching free TURN creds from Cloudflare…");
  const res = await fetch("https://speed.cloudflare.com/turn-creds", {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36",
      Referer: "https://speed.cloudflare.com/",
      Accept: "application/json",
    },
  });
  if (!res.ok) throw new Error(`creds endpoint HTTP ${res.status}`);
  const creds = await res.json();
  console.log("   urls:", creds.urls);
  if (!creds.username || !creds.credential) throw new Error("no username/credential");
  const turnUrl = (creds.urls || []).find((u) => u.startsWith("turn:") && u.includes(":3478"));
  if (!turnUrl) throw new Error("no turn: URL on port 3478");
  const host = turnUrl.replace(/^turn:/, "").split("?")[0].split(":")[0];

  console.log(`2. connecting TCP ${host}:3478…`);
  const sock = net.connect(3478, host);
  await new Promise((res2, rej) => {
    sock.once("connect", res2);
    sock.once("error", rej);
  });
  const tid = crypto.randomBytes(12);
  const chunks = [];

  // 3. bare Allocate -> expect 401 challenge
  console.log("3. Allocate (no credentials)…");
  sock.write(build(ALLOCATE, [attr(ATTR.REQUESTED_TRANSPORT, Buffer.from([17]))], tid));
  const r1 = await readMsg(sock, chunks, tid);
  const a1 = parseAttrs(r1);
  if (!a1[ATTR.REALM] || !a1[ATTR.NONCE]) {
    throw new Error(
      `expected 401 with REALM+NONCE, got type 0x${r1.readUInt16BE(0).toString(16)}`,
    );
  }
  const realm = a1[ATTR.REALM].toString();
  const nonce = a1[ATTR.NONCE].toString();
  console.log("   401 challenge ok — realm:", realm);

  // 4. Allocate with long-term credentials
  console.log("4. Allocate + MESSAGE-INTEGRITY…");
  const key = crypto
    .createHash("md5")
    .update(`${creds.username}:${realm}:${creds.credential}`)
    .digest();
  const msg = build(
    ALLOCATE,
    [
      attr(ATTR.USERNAME, Buffer.from(creds.username)),
      attr(ATTR.REALM, Buffer.from(realm)),
      attr(ATTR.NONCE, Buffer.from(nonce)),
      attr(ATTR.REQUESTED_TRANSPORT, Buffer.from([17])),
    ],
    tid,
  );
  msg.writeUInt16BE(msg.readUInt16BE(2) + 24, 2); // include MI attribute
  const mac = crypto.createHmac("sha1", key).update(msg).digest();
  sock.write(Buffer.concat([msg, attr(ATTR.MESSAGE_INTEGRITY, mac)]));

  const r2 = await readMsg(sock, chunks, tid);
  const type2 = r2.readUInt16BE(0);
  const a2 = parseAttrs(r2);
  sock.end();
  sock.destroy();

  if (type2 === ALLOCATE_SUCCESS) {
    const relayed = xorAddr(a2[ATTR.XOR_RELAYED_ADDRESS], tid);
    const mapped = xorAddr(a2[ATTR.XOR_MAPPED_ADDRESS], tid);
    console.log("   ✅ ALLOCATE SUCCESS");
    console.log("   relayed address:", relayed);
    console.log("   mapped address: ", mapped);
    console.log("\nPASS — free TURN relay granted a transport address.");
    console.log("Peers behind symmetric NAT now have a path.");
  } else if (type2 === ALLOCATE_ERROR) {
    const codeAttr = a2[ATTR.ERROR_CODE];
    const code = codeAttr ? `${codeAttr[2]}.${codeAttr[3]}` : "?";
    const reason = a2[0x000b] ? a2[0x000b].toString() : "";
    console.log(`   ❌ ALLOCATE ERROR ${code} ${reason}`);
    process.exitCode = 1;
  } else {
    console.log(`   ❌ unexpected type 0x${type2.toString(16)}`);
    process.exitCode = 1;
  }
}

main().catch((e) => {
  console.error("FAIL —", e.message);
  process.exit(1);
});
