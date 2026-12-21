import {
  HexMap,
  TsBotPlanner,
  getBuiltinMap,
  type GameCommand,
  type GameState
} from "@raventide/engine";

export interface BotWorkerRequest {
  readonly requestId: number;
  readonly state: GameState;
}

export interface BotWorkerResponse {
  readonly requestId: number;
  readonly commands: readonly GameCommand[];
  readonly elapsedMs: number;
  readonly error?: string;
}

interface BotWorkerScope {
  onmessage: ((event: MessageEvent<BotWorkerRequest>) => void) | null;
  postMessage(message: BotWorkerResponse): void;
}

const planner = new TsBotPlanner();
const mapCache = new Map<string, HexMap>();

function getOrBuildMap(mapId: string): HexMap {
  const definition = getBuiltinMap(mapId);
  if (definition === undefined) {
    throw new Error(`Unknown built-in map: ${mapId}`);
  }
  const cached = mapCache.get(definition.id);
  if (cached !== undefined) {
    return cached;
  }
  const built = HexMap.fromDefinition(definition);
  mapCache.set(definition.id, built);
  return built;
}

const workerScope = self as unknown as BotWorkerScope;

workerScope.onmessage = (event: MessageEvent<BotWorkerRequest>) => {
  const { requestId, state } = event.data;
  const start = performance.now();
  try {
    const map = getOrBuildMap(state.mapId);
    const commands = planner.planAllBotsTurn(state, map);
    const elapsedMs = performance.now() - start;
    workerScope.postMessage({ requestId, commands, elapsedMs });
  } catch (err) {
    const elapsedMs = performance.now() - start;
    const error = err instanceof Error ? err.message : String(err);
    workerScope.postMessage({ requestId, commands: [], elapsedMs, error });
  }
};
