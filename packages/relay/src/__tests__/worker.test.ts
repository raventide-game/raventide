import { describe, expect, it } from "vitest";
import { MAX_PEERS_PER_ROOM, RATE_MAX_MESSAGES } from "../protocol.js";
import worker, { RoomRelay, type RelaySocket, type RelayState } from "../worker.js";

class FakeSocket implements RelaySocket {
  readonly sent: (string | ArrayBuffer)[] = [];
  closed: { readonly code: number | undefined; readonly reason: string | undefined } | null = null;
  private attachment: unknown = null;

  send(message: string | ArrayBuffer): void {
    this.sent.push(message);
  }

  close(code?: number, reason?: string): void {
    this.closed = { code, reason };
  }

  serializeAttachment(value: unknown): void {
    this.attachment = value;
  }

  deserializeAttachment(): unknown {
    return this.attachment;
  }
}

class FakeState implements RelayState {
  readonly sockets: FakeSocket[] = [];

  acceptWebSocket(socket: RelaySocket): void {
    this.sockets.push(socket as FakeSocket);
  }

  getWebSockets(): RelaySocket[] {
    return [...this.sockets];
  }
}

function joinedRoom(room: string, count: number): { state: FakeState; sockets: FakeSocket[] } {
  const state = new FakeState();
  const sockets = Array.from({ length: count }, () => {
    const socket = new FakeSocket();
    socket.serializeAttachment({ room });
    state.sockets.push(socket);
    return socket;
  });
  return { state, sockets };
}

function frame(room: string, from: string): string {
  return JSON.stringify({ roomId: room, kind: "PRESENCE", from });
}

describe("RoomRelay", () => {
  it("broadcasts a valid frame to every other socket in the room", () => {
    const { state, sockets } = joinedRoom("ROOM-A", 3);
    const relay = new RoomRelay(state);
    const text = frame("ROOM-A", "jarl-pk-1");

    relay.webSocketMessage(sockets[0]!, text);

    expect(sockets[0]!.sent).toEqual([]);
    expect(sockets[1]!.sent).toEqual([text]);
    expect(sockets[2]!.sent).toEqual([text]);
    expect(sockets[0]!.closed).toBeNull();
  });

  it("keeps delivering to the other peers when one peer send throws", () => {
    const { state, sockets } = joinedRoom("ROOM-A", 3);
    sockets[1]!.send = () => {
      throw new Error("socket is closing");
    };
    const text = frame("ROOM-A", "jarl-pk-1");

    new RoomRelay(state).webSocketMessage(sockets[0]!, text);

    expect(sockets[2]!.sent).toEqual([text]);
  });

  it("closes the sender with 1008 on a malformed envelope and forwards nothing", () => {
    const { state, sockets } = joinedRoom("ROOM-A", 2);
    new RoomRelay(state).webSocketMessage(sockets[0]!, "{not json");

    expect(sockets[0]!.closed?.code).toBe(1008);
    expect(sockets[1]!.sent).toEqual([]);
  });

  it("closes the sender with 1003 on a binary frame", () => {
    const { state, sockets } = joinedRoom("ROOM-A", 2);
    new RoomRelay(state).webSocketMessage(sockets[0]!, new ArrayBuffer(8));

    expect(sockets[0]!.closed?.code).toBe(1003);
    expect(sockets[1]!.sent).toEqual([]);
  });

  it("closes the sender with 1008 once it exceeds the per-socket message rate", () => {
    const { state, sockets } = joinedRoom("ROOM-A", 2);
    const relay = new RoomRelay(state);
    const text = frame("ROOM-A", "jarl-pk-1");

    for (let i = 0; i < RATE_MAX_MESSAGES; i += 1) {
      relay.webSocketMessage(sockets[0]!, text);
    }
    expect(sockets[0]!.closed).toBeNull();

    relay.webSocketMessage(sockets[0]!, text);
    expect(sockets[0]!.closed?.code).toBe(1008);
  });

  it("keeps the message budget when the room object restarts and loses its memory", () => {
    const { state, sockets } = joinedRoom("ROOM-A", 2);
    const text = frame("ROOM-A", "jarl-pk-1");

    for (let i = 0; i < RATE_MAX_MESSAGES; i += 1) {
      new RoomRelay(state).webSocketMessage(sockets[0]!, text);
    }
    expect(sockets[0]!.closed).toBeNull();

    new RoomRelay(state).webSocketMessage(sockets[0]!, text);
    expect(sockets[0]!.closed?.code).toBe(1008);
  });

  it("answers 409 to a join when the room already holds MAX_PEERS_PER_ROOM sockets", async () => {
    const { state } = joinedRoom("ROOM-A", MAX_PEERS_PER_ROOM);
    const response = await new RoomRelay(state).fetch(
      new Request("http://relay.test/ROOM-A", { headers: { Upgrade: "websocket" } })
    );

    expect(response.status).toBe(409);
  });

  it("answers 400 to a join with an invalid room code", async () => {
    const response = await new RoomRelay(new FakeState()).fetch(
      new Request("http://relay.test/room-a", { headers: { Upgrade: "websocket" } })
    );

    expect(response.status).toBe(400);
  });

  it("binds a socket to its first announced from peerId and rejects spoofing or duplicate claims", () => {
    const { state, sockets } = joinedRoom("ROOM-A", 3);
    const relay = new RoomRelay(state);

    relay.webSocketMessage(sockets[0]!, frame("ROOM-A", "peer-alpha"));
    expect(sockets[0]!.closed).toBeNull();

    // Same socket attempting to impersonate another peerId is closed with 1008
    relay.webSocketMessage(sockets[0]!, frame("ROOM-A", "peer-beta"));
    expect(sockets[0]!.closed?.code).toBe(1008);

    // Another socket attempting to claim peer-alpha while sockets[0] still holds it is rejected
    relay.webSocketMessage(sockets[1]!, frame("ROOM-A", "peer-alpha"));
    expect(sockets[1]!.closed?.code).toBe(1008);
  });

  it("routes unicast envelopes with a `to` field only to the matching peer socket", () => {
    const { state, sockets } = joinedRoom("ROOM-A", 3);
    const relay = new RoomRelay(state);

    // Register peer IDs via PRESENCE
    relay.webSocketMessage(sockets[0]!, frame("ROOM-A", "peer-a"));
    relay.webSocketMessage(sockets[1]!, frame("ROOM-A", "peer-b"));
    relay.webSocketMessage(sockets[2]!, frame("ROOM-A", "peer-c"));
    for (const s of sockets) s.sent.length = 0;

    const unicast = JSON.stringify({
      roomId: "ROOM-A",
      kind: "ICE",
      from: "peer-a",
      to: "peer-b",
      candidate: { candidate: "candidate:1 1 UDP 1 192.0.2.1 5000 typ host" }
    });
    relay.webSocketMessage(sockets[0]!, unicast);

    expect(sockets[0]!.sent).toEqual([]);
    expect(sockets[1]!.sent).toEqual([unicast]);
    expect(sockets[2]!.sent).toEqual([]);
  });
});

describe("Worker fetch origin gate", () => {
  const env = {
    ROOMS: {
      idFromName: (name: string) => name,
      get: () => ({ fetch: async () => new Response("joined", { status: 200 }) })
    }
  };

  function join(origin?: string): Request {
    const headers: Record<string, string> = { Upgrade: "websocket" };
    if (origin !== undefined) {
      headers.Origin = origin;
    }
    return new Request("https://relay.raventi.de/ROOM-A", { headers });
  }

  it.each([
    undefined,
    "https://raventi.de",
    "http://localhost:4173",
    "http://127.0.0.1:5173",
    "http://[::1]:5173"
  ])("routes a join with Origin %s to the room", async (origin) => {
    const response = await worker.fetch(join(origin), env);

    expect(response.status).toBe(200);
  });

  it.each([
    "https://evil.example",
    "http://raventi.de",
    "https://localhost.evil.example",
    "http://localhost@evil.example",
    "null",
    ""
  ])("answers 403 to a join with Origin %j", async (origin) => {
    const response = await worker.fetch(join(origin), env);

    expect(response.status).toBe(403);
  });
});
