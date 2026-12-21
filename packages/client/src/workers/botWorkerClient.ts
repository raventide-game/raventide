import {
  TsBotPlanner,
  type GameCommand,
  type GameState,
  type HexMap
} from "@raventide/engine";
import type { BotWorkerRequest, BotWorkerResponse } from "./botWorker.js";

const DEFAULT_TIMEOUT_MS = 5000;

export interface BotWorkerResult {
  readonly commands: readonly GameCommand[];
  readonly elapsedMs: number;
  readonly viaWorker: boolean;
}

interface PendingRequest {
  readonly state: GameState;
  readonly fallbackMap: HexMap;
  readonly timer: ReturnType<typeof setTimeout>;
  readonly resolve: (result: BotWorkerResult) => void;
  readonly reject: (reason: Error) => void;
}

export class BotWorkerClient {
  readonly mode: "worker" | "sync";

  private readonly fallbackPlanner = new TsBotPlanner();
  private readonly pending = new Map<number, PendingRequest>();
  private readonly timeoutMs: number;
  private worker: Worker | null = null;
  private nextRequestId = 1;
  private disposed = false;

  constructor(timeoutMs = DEFAULT_TIMEOUT_MS) {
    this.timeoutMs = timeoutMs;
    const worker = this.createWorker();
    if (worker !== null) {
      this.worker = worker;
      this.mode = "worker";
    } else {
      this.mode = "sync";
    }
  }

  planAllBotsTurn(state: GameState, fallbackMap: HexMap): Promise<BotWorkerResult> {
    if (this.disposed) {
      return Promise.reject(new Error("BotWorkerClient has been disposed"));
    }

    const worker = this.worker;
    if (worker === null) {
      return Promise.resolve(this.runSync(state, fallbackMap));
    }

    const requestId = this.nextRequestId++;
    const request: BotWorkerRequest = { requestId, state };

    return new Promise<BotWorkerResult>((resolve, reject) => {
      const timer = globalThis.setTimeout(() => {
        if (!this.pending.has(requestId)) {
          return;
        }
        this.terminateWorker();
        this.fallbackAllPending();
      }, this.timeoutMs);

      this.pending.set(requestId, {
        state,
        fallbackMap,
        timer,
        resolve,
        reject
      });

      try {
        worker.postMessage(request);
      } catch {
        const entry = this.pending.get(requestId);
        if (entry !== undefined) {
          globalThis.clearTimeout(entry.timer);
          this.pending.delete(requestId);
        }
        resolve(this.runSync(state, fallbackMap));
      }
    });
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.terminateWorker();

    const err = new Error("BotWorkerClient disposed");
    for (const entry of this.pending.values()) {
      globalThis.clearTimeout(entry.timer);
      entry.reject(err);
    }
    this.pending.clear();
  }

  private createWorker(): Worker | null {
    if (typeof Worker === "undefined") {
      return null;
    }
    try {
      const worker = new Worker(new URL("./botWorker.ts", import.meta.url), {
        type: "module"
      });
      worker.onmessage = (event: MessageEvent<BotWorkerResponse>) => {
        this.handleMessage(event.data);
      };
      worker.onerror = () => {
        this.terminateWorker();
        this.fallbackAllPending();
      };
      worker.onmessageerror = () => {
        this.terminateWorker();
        this.fallbackAllPending();
      };
      return worker;
    } catch {
      return null;
    }
  }

  private handleMessage(data: BotWorkerResponse): void {
    const entry = this.pending.get(data.requestId);
    if (entry === undefined) {
      return;
    }
    globalThis.clearTimeout(entry.timer);
    this.pending.delete(data.requestId);

    if (data.error !== undefined) {
      this.resolveWithFallback(entry);
      return;
    }

    entry.resolve({
      commands: data.commands,
      elapsedMs: data.elapsedMs,
      viaWorker: true
    });
  }

  private resolveWithFallback(entry: PendingRequest): void {
    try {
      entry.resolve(this.runSync(entry.state, entry.fallbackMap));
    } catch (err) {
      entry.reject(err instanceof Error ? err : new Error(String(err)));
    }
  }

  private fallbackAllPending(): void {
    if (this.pending.size === 0) {
      return;
    }
    const entries = Array.from(this.pending.values());
    this.pending.clear();
    for (const entry of entries) {
      globalThis.clearTimeout(entry.timer);
      this.resolveWithFallback(entry);
    }
  }

  private terminateWorker(): void {
    const worker = this.worker;
    if (worker === null) {
      return;
    }
    worker.onmessage = null;
    worker.onerror = null;
    worker.onmessageerror = null;
    worker.terminate();
    this.worker = null;
  }

  private runSync(state: GameState, fallbackMap: HexMap): BotWorkerResult {
    const start = performance.now();
    const commands = this.fallbackPlanner.planAllBotsTurn(state, fallbackMap);
    return {
      commands,
      elapsedMs: performance.now() - start,
      viaWorker: false
    };
  }
}
