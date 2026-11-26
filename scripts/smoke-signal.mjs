// End-to-end check of the /signal/:code relay used by P2P Quick Transfer.
const BASE = "http://127.0.0.1:8787";
const log = (...a) => console.log(...a);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function open(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    ws.inbox = [];
    ws.onmessage = (e) => ws.inbox.push(JSON.parse(e.data));
    ws.onopen = () => resolve(ws);
    ws.onerror = (e) => reject(new Error("ws error " + url));
    ws.onclose = (e) => {
      ws.closedWith = e.code;
    };
  });
}

async function nextMsg(ws, timeout = 4000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (ws.inbox.length) return ws.inbox.shift();
    await wait(40);
  }
  return null;
}

const room = await (
  await fetch(`${BASE}/api/p2p/room`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  })
).json();
log("room created:", room.code);

const url = `ws://127.0.0.1:8787/signal/${room.code}`;
const sender = await open(url);
const receiver = await open(url);
log("both sockets open");

// third peer must be refused
const third = await fetch(`ws://127.0.0.1:8787/signal/${room.code}`, {
  headers: { Upgrade: "websocket", Origin: "http://127.0.0.1:8787" },
}).catch(() => null);
log("third connect status:", third ? third.status : "fetch-failed(expected)");

sender.send(JSON.stringify({ t: "join", role: "sender" }));
log("sender paired:", JSON.stringify(await nextMsg(sender)));
receiver.send(JSON.stringify({ t: "join", role: "receiver" }));
log("receiver paired:", JSON.stringify(await nextMsg(receiver)));
log("sender saw paired after receiver joined:", JSON.stringify(await nextMsg(sender)));

// relay sender -> receiver
sender.send(JSON.stringify({ t: "meta", files: [{ name: "big.zip", size: 5e9 }], note: "hello" }));
log("relay meta ->", JSON.stringify(await nextMsg(receiver)));

// relay receiver -> sender (accept)
receiver.send(JSON.stringify({ t: "accept" }));
log("relay accept ->", JSON.stringify(await nextMsg(sender)));

// fake SDP signal both ways
sender.send(JSON.stringify({ t: "signal", payload: { sdp: { type: "offer", sdp: "v=0" } } }));
log("relay sdp ->", JSON.stringify(await nextMsg(receiver)));

// ping/pong keepalive
sender.send(JSON.stringify({ t: "ping" }));
log("ping ->", JSON.stringify(await nextMsg(sender)));

// peer disconnect notification
receiver.close();
log("sender after receiver left:", JSON.stringify(await nextMsg(sender)));

sender.close();
log("DONE");
