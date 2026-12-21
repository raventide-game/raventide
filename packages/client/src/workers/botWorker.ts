import {
  HexMap,
  TsBotPlanner,
  getBuiltinMap,
  type GameCommand,
  type GameState,
  type MapDefinition
} from "@raventide/engine";

export interface BotWorkerRequest {
  readonly requestId: number;
  readonly state: GameState;
  readonly mapDefinition?: MapDefinition;
  readonly mapVersion?: number;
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
const builtinMapCache = new Map<string, HexMap>();
const MAX_CUSTOM_MAP_CACHE_ENTRIES = 4;
const customMapCache = new Map<string, { readonly version: number; readonly map: HexMap }>();

function getOrBuildMap(
  mapId: string,
  mapDefinition?: MapDefinition,
  mapVersion?: number
): HexMap {
  if (mapDefinition !== undefined) {
    const version = mapVersion ?? -1;
    const existing = customMapCache.get(mapDefinition.id);
    const built =
      existing !== undefined && version >= 0 && existing.version === version
        ? existing.map
        : HexMap.fromDefinition(mapDefinition);
    if (built !== existing?.map) {
      if (customMapCache.has(mapDefinition.id)) {
        customMapCache.delete(mapDefinition.id);
      } else if (customMapCache.size >= MAX_CUSTOM_MAP_CACHE_ENTRIES) {
        const oldestKey = customMapCache.keys().next().value;
        if (oldestKey !== undefined) {
          customMapCache.delete(oldestKey);
        }
      }
      customMapCache.set(mapDefinition.id, { version, map: built });
    }
    if (mapDefinition.id === mapId) {
      return built;
    }
  }

  if (mapVersion !== undefined) {
    const cachedCustom = customMapCache.get(mapId);
    if (cachedCustom !== undefined && cachedCustom.version === mapVersion) {
      customMapCache.delete(mapId);
      customMapCache.set(mapId, cachedCustom);
      return cachedCustom.map;
    }
    throw new Error(`Missing custom map definition: ${mapId} (v${mapVersion})`);
  }

  const builtin = getBuiltinMap(mapId);
  if (builtin !== undefined) {
    const cached = builtinMapCache.get(builtin.id);
    if (cached !== undefined) {
      return cached;
    }
    const built = HexMap.fromDefinition(builtin);
    builtinMapCache.set(builtin.id, built);
    return built;
  }

  throw new Error(`Unknown built-in map: ${mapId}`);
}

const workerScope = self as unknown as BotWorkerScope;

workerScope.onmessage = (event: MessageEvent<BotWorkerRequest>) => {
  const { requestId, state, mapDefinition, mapVersion } = event.data;
  const start = performance.now();
  try {
    const map = getOrBuildMap(state.mapId, mapDefinition, mapVersion);
    const commands = planner.planAllBotsTurn(state, map);
    const elapsedMs = performance.now() - start;
    workerScope.postMessage({ requestId, commands, elapsedMs });
  } catch (err) {
    const elapsedMs = performance.now() - start;
    const error = err instanceof Error ? err.message : String(err);
    workerScope.postMessage({ requestId, commands: [], elapsedMs, error });
  }
};
