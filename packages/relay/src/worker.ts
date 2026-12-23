import {
  checkSignalFrame,
  createRateLimiter,
  isAllowedOrigin,
  MAX_PEERS_PER_ROOM,
  parseRoomPath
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

export class RoomRelay {
  private readonly limiters = new WeakMap<RelaySocket, () => boolean>();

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
    server.serializeAttachment(room);
    this.state.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client } as ResponseInit);
  }

  webSocketMessage(socket: RelaySocket, message: string | ArrayBuffer): void {
    const room = socket.deserializeAttachment();
    if (typeof room !== "string") {
      socket.close(1011, "Socket has no room");
      return;
    }
    let rejection = checkSignalFrame(message, room);
    if (rejection === null && !this.allow(socket)) {
      rejection = { closeCode: 1008, reason: "Rate limit exceeded" };
    }
    if (rejection !== null) {
      socket.close(rejection.closeCode, rejection.reason);
      return;
    }
    for (const peer of this.state.getWebSockets()) {
      if (peer !== socket) {
        peer.send(message);
      }
    }
  }

  private allow(socket: RelaySocket): boolean {
    let limiter = this.limiters.get(socket);
    if (limiter === undefined) {
      limiter = createRateLimiter();
      this.limiters.set(socket, limiter);
    }
    return limiter();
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
