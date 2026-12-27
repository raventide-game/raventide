import { createHash } from "node:crypto";
import { createServer, type IncomingMessage, type Server, type Socket } from "node:http";
import {
  checkSignalFrame,
  createRateLimiter,
  isAllowedOrigin,
  MAX_PEERS_PER_ROOM,
  MAX_SIGNAL_FRAME_BYTES,
  parseRoomPath
} from "./protocol.js";
import {
  encodeServerFrame,
  parseClientFrame,
  WS_OPCODE_BINARY,
  WS_OPCODE_CLOSE,
  WS_OPCODE_CONTINUATION,
  WS_OPCODE_PING,
  WS_OPCODE_PONG,
  WS_OPCODE_TEXT
} from "./wsFrames.js";

const WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const HOST = "127.0.0.1";
const DEFAULT_PORT = 8787;
const utf8Decoder = new TextDecoder("utf-8", { fatal: true });
const utf8Encoder = new TextEncoder();

interface Peer {
  readonly socket: Socket;
  readonly room: string;
  readonly allow: () => boolean;
  peerId: string | undefined;
  buffer: Uint8Array;
  open: boolean;
}

const rooms = new Map<string, Set<Peer>>();

function header(req: IncomingMessage, name: string): string | undefined {
  const value = req.headers[name];
  return Array.isArray(value) ? value[0] : value;
}

function concat(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

function leave(peer: Peer): void {
  peer.open = false;
  const members = rooms.get(peer.room);
  if (members) {
    members.delete(peer);
    if (members.size === 0) {
      rooms.delete(peer.room);
    }
  }
}

function closePeer(peer: Peer, code: number, reason: string): void {
  if (!peer.open) {
    return;
  }
  const reasonBytes = utf8Encoder.encode(reason);
  const payload = new Uint8Array(2 + reasonBytes.length);
  payload[0] = code >> 8;
  payload[1] = code & 0xff;
  payload.set(reasonBytes, 2);
  peer.socket.write(encodeServerFrame(WS_OPCODE_CLOSE, payload));
  peer.socket.end();
  leave(peer);
}

function handleFrame(peer: Peer, opcode: number, fin: boolean, payload: Uint8Array): void {
  if (opcode === WS_OPCODE_TEXT) {
    if (!fin) {
      closePeer(peer, 1003, "Fragmented frames are not supported");
      return;
    }
    let text: string;
    try {
      text = utf8Decoder.decode(payload);
    } catch {
      closePeer(peer, 1007, "Frame is not valid UTF-8");
      return;
    }
    let rejection = checkSignalFrame(text, peer.room);
    let fromPeerId: string | undefined;
    let toPeerId: string | undefined;
    if (rejection === null) {
      const parsed = JSON.parse(text) as { from?: string; to?: string };
      fromPeerId = parsed.from;
      toPeerId = typeof parsed.to === "string" ? parsed.to : undefined;
      if (peer.peerId !== undefined && peer.peerId !== fromPeerId) {
        rejection = { closeCode: 1008, reason: "Peer identity mismatch" };
      } else if (peer.peerId === undefined && fromPeerId !== undefined) {
        for (const other of rooms.get(peer.room) ?? []) {
          if (other !== peer && other.peerId === fromPeerId) {
            rejection = { closeCode: 1008, reason: "Peer ID already connected" };
            break;
          }
        }
      }
    }
    if (rejection === null && !peer.allow()) {
      rejection = { closeCode: 1008, reason: "Rate limit exceeded" };
    }
    if (rejection !== null) {
      closePeer(peer, rejection.closeCode, rejection.reason);
      return;
    }
    if (peer.peerId === undefined && fromPeerId !== undefined) {
      peer.peerId = fromPeerId;
    }
    const frame = encodeServerFrame(WS_OPCODE_TEXT, payload);
    for (const other of rooms.get(peer.room) ?? []) {
      if (other === peer || !other.open || other.socket.writable === false) continue;
      if (toPeerId !== undefined && other.peerId !== toPeerId) continue;
      try {
        other.socket.write(frame);
      } catch {
        leave(other);
      }
    }
    return;
  }
  if (opcode === WS_OPCODE_BINARY || opcode === WS_OPCODE_CONTINUATION) {
    closePeer(peer, 1003, "Only text frames are accepted");
    return;
  }
  if (opcode === WS_OPCODE_CLOSE) {
    closePeer(peer, 1000, "");
    return;
  }
  if (opcode === WS_OPCODE_PING) {
    peer.socket.write(encodeServerFrame(WS_OPCODE_PONG, payload));
    return;
  }
  if (opcode !== WS_OPCODE_PONG) {
    closePeer(peer, 1002, "Unknown opcode");
  }
}

function drain(peer: Peer): void {
  while (peer.open) {
    const result = parseClientFrame(peer.buffer, MAX_SIGNAL_FRAME_BYTES);
    if (result.status === "incomplete") {
      return;
    }
    if (result.status === "error") {
      closePeer(peer, result.closeCode, result.reason);
      return;
    }
    peer.buffer = result.rest;
    handleFrame(peer, result.frame.opcode, result.frame.fin, result.frame.payload);
  }
}

function rejectUpgrade(socket: Socket, status: number, message: string): void {
  socket.write(
    `HTTP/1.1 ${status} ${message}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`
  );
  socket.end();
}

function handleUpgrade(req: IncomingMessage, socket: Socket, head: Uint8Array): void {
  if (!isAllowedOrigin(header(req, "origin") ?? null)) {
    rejectUpgrade(socket, 403, "Forbidden");
    return;
  }
  let pathname: string;
  try {
    pathname = new URL(req.url ?? "/", "http://localhost").pathname;
  } catch {
    rejectUpgrade(socket, 400, "Bad Request");
    return;
  }
  const room = parseRoomPath(pathname);
  const key = header(req, "sec-websocket-key");
  if (header(req, "upgrade")?.toLowerCase() !== "websocket" || key === undefined) {
    rejectUpgrade(socket, 426, "Upgrade Required");
    return;
  }
  if (room === null) {
    rejectUpgrade(socket, 400, "Bad Request");
    return;
  }
  const members = rooms.get(room) ?? new Set<Peer>();
  if (members.size >= MAX_PEERS_PER_ROOM) {
    rejectUpgrade(socket, 409, "Conflict");
    return;
  }
  const accept = createHash("sha1").update(key + WS_GUID).digest("base64");
  socket.write(
    `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`
  );
  const peer: Peer = {
    socket,
    room,
    allow: createRateLimiter(),
    peerId: undefined,
    buffer: head,
    open: true
  };
  members.add(peer);
  rooms.set(room, members);
  socket.on("data", (chunk: Uint8Array) => {
    peer.buffer = concat(peer.buffer, chunk);
    drain(peer);
  });
  socket.on("close", () => leave(peer));
  socket.on("error", () => leave(peer));
  drain(peer);
}

function createRelayServer(): Server {
  const server = createServer((_req, res) => {
    res.writeHead(426, { Upgrade: "websocket", "Content-Type": "text/plain" });
    res.end("Expected a WebSocket upgrade");
  });
  server.on("upgrade", handleUpgrade);
  return server;
}

function portFromArgs(argv: readonly string[]): number {
  const index = argv.indexOf("--port");
  const raw = index === -1 ? undefined : argv[index + 1];
  return raw === undefined ? DEFAULT_PORT : Number(raw);
}

createRelayServer().listen(portFromArgs(process.argv), HOST, () => {
  console.log(`Raventide relay dev server on ws://${HOST}:${portFromArgs(process.argv)}`);
});
