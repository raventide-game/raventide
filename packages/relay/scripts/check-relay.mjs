const base = process.argv[2];
if (!base || !/^wss?:\/\//.test(base)) {
  console.error("Usage: npm run check --workspace=@raventide/relay -- wss://relay.example.test");
  process.exit(2);
}

const TIMEOUT_MS = 10_000;
const room = `CHECK-${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
const url = `${base.replace(/\/+$/, "")}/${room}`;
const frame = JSON.stringify({ roomId: room, kind: "PRESENCE", from: "check-sender" });

function withTimeout(promise, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`timeout: ${label}`)), TIMEOUT_MS))
  ]);
}

function open() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    ws.onopen = () => resolve(ws);
    ws.onerror = () => reject(new Error(`cannot open ${url}`));
  });
}

try {
  const sender = await withTimeout(open(), "open sender");
  const receiver = await withTimeout(open(), "open receiver");
  const received = withTimeout(
    new Promise((resolve) => {
      receiver.onmessage = (ev) => resolve(ev.data);
    }),
    "fan-out"
  );
  sender.send(frame);
  const data = await received;
  sender.close();
  receiver.close();
  if (data !== frame) {
    throw new Error("fan-out delivered a different frame");
  }

  const probe = await withTimeout(open(), "open probe");
  const closeCode = await withTimeout(
    new Promise((resolve) => {
      probe.onclose = (ev) => resolve(ev.code);
      probe.send("{not json");
    }),
    "malformed frame close"
  );
  if (closeCode !== 1008) {
    throw new Error(`malformed frame closed with ${closeCode}, expected 1008`);
  }
  console.log(`PASS: ${base} relays frames and rejects malformed frames.`);
  process.exit(0);
} catch (err) {
  console.error(`FAIL: ${err.message}`);
  process.exit(1);
}
