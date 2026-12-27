import {
  checkSignalFrame,
  consumeRateBudget,
  isAllowedOrigin,
  MAX_PEERS_PER_ROOM,
  parseRoomPath,
  type RateState
} from "./protocol.js";

declare const WebSocketPair: new () => Record<0 | 1, RelaySocket>;

export interface RelaySocket {
  send(message: string | ArrayBuffer): void;
  close(code?: number, reason?: string): void;
  serializeAttachment(value: unknown): void;
  deserializeAttachment(): unknown;
}

export interface RelayState {
  acceptWebSocket(socket: RelaySocket): void;
  getWebSockets(): RelaySocket[];
}

export interface Env {
  readonly ROOMS: {
    idFromName(name: string): unknown;
    get(id: unknown): { fetch(request: Request): Promise<Response> };
  };
}

interface SocketAttachment {
  readonly room: string;
  readonly peerId?: string;
  readonly rate?: RateState;
}

export class RoomRelay {
  constructor(private readonly state: RelayState) {}

  async fetch(request: Request): Promise<Response> {
    const room = parseRoomPath(new URL(request.url).pathname);
    if (room === null) {
      return new Response("Invalid room code", { status: 400 });
    }
    if (this.state.getWebSockets().length >= MAX_PEERS_PER_ROOM) {
      return new Response("Room is full", { status: 409 });
    }
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.state.acceptWebSocket(server);
    server.serializeAttachment({ room } satisfies SocketAttachment);
    return new Response(null, { status: 101, webSocket: client } as ResponseInit);
  }

  webSocketMessage(socket: RelaySocket, message: string | ArrayBuffer): void {
    const attachment = socket.deserializeAttachment() as SocketAttachment | null;
    if (typeof attachment?.room !== "string") {
      socket.close(1011, "Socket has no room");
      return;
    }
    let rejection = checkSignalFrame(message, attachment.room);
    let fromPeerId: string | undefined;
    let toPeerId: string | undefined;
    if (rejection === null && typeof message === "string") {
      const parsed = JSON.parse(message) as { from?: string; to?: string };
      fromPeerId = parsed.from;
      toPeerId = typeof parsed.to === "string" ? parsed.to : undefined;
      if (attachment.peerId !== undefined && attachment.peerId !== fromPeerId) {
        rejection = { closeCode: 1008, reason: "Peer identity mismatch" };
      } else if (attachment.peerId === undefined && fromPeerId !== undefined) {
        for (const other of this.state.getWebSockets()) {
          if (other === socket) continue;
          const otherAtt = other.deserializeAttachment() as SocketAttachment | null;
          if (otherAtt?.peerId === fromPeerId) {
            rejection = { closeCode: 1008, reason: "Peer ID already connected" };
            break;
          }
        }
      }
    }
    if (rejection === null) {
      const budget = consumeRateBudget(attachment.rate, Date.now());
      const boundPeerId = attachment.peerId ?? fromPeerId;
      socket.serializeAttachment({
        ...attachment,
        ...(boundPeerId !== undefined ? { peerId: boundPeerId } : {}),
        rate: budget.state
      } satisfies SocketAttachment);
      if (!budget.allowed) {
        rejection = { closeCode: 1008, reason: "Rate limit exceeded" };
      }
    }
    if (rejection !== null) {
      socket.close(rejection.closeCode, rejection.reason);
      return;
    }
    for (const peer of this.state.getWebSockets()) {
      if (peer === socket) continue;
      if (toPeerId !== undefined) {
        const peerAtt = peer.deserializeAttachment() as SocketAttachment | null;
        if (peerAtt?.peerId !== toPeerId) continue;
      }
      try {
        peer.send(message);
      } catch {}
    }
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (!isAllowedOrigin(request.headers.get("Origin"))) {
      return new Response("Origin is not allowed", { status: 403 });
    }
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("Expected a WebSocket upgrade", {
        status: 426,
        headers: { Upgrade: "websocket" }
      });
    }
    const room = parseRoomPath(new URL(request.url).pathname);
    if (room === null) {
      return new Response("Invalid room code", { status: 400 });
    }
    return env.ROOMS.get(env.ROOMS.idFromName(room)).fetch(request);
  }
};
