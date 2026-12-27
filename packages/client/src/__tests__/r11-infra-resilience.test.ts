import { describe, expect, it, vi, afterEach } from "vitest";
import { createInitialState, HexMap, TWIN_FJORDS_MAP } from "@raventide/engine";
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
});
