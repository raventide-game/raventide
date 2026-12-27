import { describe, expect, it, vi, afterEach } from "vitest";
import { createInitialState, HexMap, TWIN_FJORDS_MAP } from "@raventide/engine";
import { WebRtcMeshTransport, type WebSocketLike } from "../net/webrtcMesh.js";
import { BotWorkerClient } from "../workers/botWorkerClient.js";

const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);
const state = createInitialState(
  {
    seed: 95001,
    mapId: "twin-fjords",
    factions: [
      { id: "p1", name: "Clan One", isHuman: true },
      { id: "bot1", name: "Clan Bot", isHuman: false, botPersonality: "MERCHANT_JARL" }
    ]
  },
  map
);

describe("R11 infrastructure resilience", () => {
  const originalWorker = globalThis.Worker;

  afterEach(() => {
    globalThis.Worker = originalWorker;
    vi.restoreAllMocks();
  });

  it("BotWorkerClient lazily respawns a worker after a transient timeout instead of permanently degrading to sync", async () => {
    let created = 0;
    class FakeWorker {
      onmessage: ((ev: MessageEvent) => void) | null = null;
      onerror: ((ev: Event) => void) | null = null;
      onmessageerror: ((ev: MessageEvent) => void) | null = null;
      private readonly instanceId: number;
      constructor() {
        created += 1;
        this.instanceId = created;
      }
      postMessage(req: { requestId: number }): void {
        if (this.instanceId === 1) {
          // First worker hangs and triggers timeout
          return;
        }
        // Second (respawned) worker responds promptly
        queueMicrotask(() => {
          this.onmessage?.({
            data: { requestId: req.requestId, commands: [], elapsedMs: 1 }
          } as MessageEvent);
        });
      }
      terminate(): void {}
    }

    globalThis.Worker = FakeWorker as unknown as typeof Worker;
    const client = new BotWorkerClient(20);
    try {
      const first = await client.planAllBotsTurn(state, map);
      expect(first.viaWorker).toBe(false);

      // Next turn should respawn the worker and run viaWorker = true
      const second = await client.planAllBotsTurn(state, map);
      expect(created).toBe(2);
      expect(second.viaWorker).toBe(true);
    } finally {
      client.dispose();
    }
  });

  it("WebRtcMeshTransport retries transient relay drops with backoff and stops on fatal close codes (1008)", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const sockets: Array<{
        readyState: number;
        onopen: (() => void) | null;
        onmessage: ((ev: { data: unknown }) => void) | null;
        onerror: ((ev: unknown) => void) | null;
        onclose: ((ev?: { code?: number }) => void) | null;
        send: () => void;
        close: () => void;
      }> = [];
      const transport = new WebRtcMeshTransport({
        roomId: "FJORD9",
        localPeerId: "jarl-alpha",
        relayUrl: "wss://relay.example.test",
        createWebSocket: () => {
          const ws = {
            readyState: 0,
            onopen: null as (() => void) | null,
            onmessage: null as ((ev: { data: unknown }) => void) | null,
            onerror: null as ((ev: unknown) => void) | null,
            onclose: null as ((ev?: { code?: number }) => void) | null,
            send: () => undefined,
            close: () => {
              ws.readyState = 3;
            }
          };
          sockets.push(ws);
          return ws as unknown as WebSocketLike;
        }
      });

      const connectPromise = transport.connect({});
      await vi.waitFor(() => expect(sockets).toHaveLength(1));
      sockets[0]!.readyState = 1;
      sockets[0]!.onopen?.();
      await connectPromise;

      // Transient abnormal drop (1006) should schedule reconnect #1
      sockets[0]!.readyState = 3;
      sockets[0]!.onclose?.({ code: 1006 });
      vi.advanceTimersByTime(1100);
      expect(sockets).toHaveLength(2);

      // Fatal policy violation (1008) must NOT schedule further reconnects
      sockets[1]!.readyState = 3;
      sockets[1]!.onclose?.({ code: 1008 });
      vi.advanceTimersByTime(60_000);
      expect(sockets).toHaveLength(2);

      transport.disconnect();
    } finally {
      vi.useRealTimers();
    }
  });
});
