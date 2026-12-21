export { Xoshiro128StarStar, type PrngState } from "./prng.js";
export { canonicalStringify, computeStateHash, sha256Hex } from "./hash.js";
export {
  SEASONS,
  type Season,
  type FactionId,
  type FactionState,
  type GameState,
  type NewGameConfig,
  type GameCommand,
  type TurnBatch,
  type TurnEvent,
  type TurnResult,
  type ISimEngine,
  type IPathfinder,
  type IVisibilityEngine,
  type IBotPlanner,
  type IMapGenerator
} from "./state/types.js";
export { applyCommand, applyTurnBatch, createInitialState } from "./state/reducer.js";
export { loadSimWasm } from "./wasm/simWasmBridge.js";

export {
  HEX_DIRECTIONS,
  MAX_ABS_COORD,
  axialEquals,
  axialKey,
  axialToWorld,
  compareAxial,
  hasRiverOnEdge,
  hexDistance,
  hexDistanceCoords,
  hexNeighbor,
  hexNeighbors,
  hexRing,
  hexSpiral,
  normalizeZero,
  oppositeDirection,
  setRiverOnEdge,
  worldToAxial,
  type AxialCoord,
  type HexDirection
} from "./hex/coords.js";
export {
  ELEVATION_CLIMB_COST,
  EMBARK_COST,
  MIN_STEP_COST,
  MOVE_COST_SCALE,
  RIVER_CROSSING_COST,
  TERRAIN_SPECS,
  TERRAIN_TYPES,
  computeStepCost,
  isLandPassable,
  isTileValidForMode,
  isWaterTerrain,
  type MovementMode,
  type TerrainSpec,
  type TerrainType,
  type VisibilityEffect
} from "./hex/terrain.js";
export {
  MAX_PATH_COST,
  TsPathfinder,
  type PathResult,
  type ReachableTile
} from "./hex/pathfinder.js";
export {
  VISIBILITY_FOG,
  VISIBILITY_UNEXPLORED,
  VISIBILITY_VISIBLE,
  TsVisibilityEngine,
  computeFactionVisibility,
  hasLineOfSight,
  isWarbandVisibleToFaction,
  visibilityTierLabel,
  type FactionVisibility,
  type ObserverSpec,
  type VisibilityLabel,
  type VisibilityTier
} from "./hex/visibility.js";
export {
  MAX_REGIMENTS_PER_WARBAND,
  REGIMENT_SPECS,
  computeWarbandMaxMp,
  computeWarbandObserver,
  findAdjacentSpawnTile,
  getFactionObservers,
  getWarbandMovementMode,
  isScoutWarband,
  isWarbandStealthed,
  resolveWarbandMove,
  validateWarbandMove,
  type Commander,
  type Regiment,
  type RegimentKind,
  type RegimentSpec,
  type ResolvedBatchMove,
  type SpawnLocation,
  type ValidatedMove,
  type Warband
} from "./systems/warbands.js";
export {
  MAP_SCHEMA_VERSION,
  type ElevationTier,
  type MapDefinition,
  type MapTile,
  type MapValidationResult,
  type StartPosition
} from "./maps/schema.js";
export { HexMap } from "./maps/grid.js";
export { validateMap } from "./maps/validator.js";
export { TWIN_FJORDS_MAP } from "./maps/twinFjords.js";
export {
  getBuiltinMap,
  listBuiltinMaps,
  parseMapJson,
  serializeMapJson
} from "./maps/registry.js";
