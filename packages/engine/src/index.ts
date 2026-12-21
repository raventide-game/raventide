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
  GAME_VERSION,
  MAX_HEADER_BYTES,
  MAX_PAYLOAD_BYTES,
  MAX_SAVE_BYTES,
  SAVE_FORMAT_VERSION,
  decodeSaveFile,
  encodeSaveFile,
  type EncodeSaveOptions,
  type SaveFileHeader
} from "./storage/saveCodec.js";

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
  MAX_REGIMENT_XP,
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
  type SettlementBlocker,
  type ValidatedMove,
  type Warband
} from "./systems/warbands.js";
export {
  BUILDING_KINDS,
  BUILDING_SPECS,
  HALL_TIER_SPECS,
  INITIAL_FACTION_TREASURY,
  SEASON_MODIFIERS,
  canAfford,
  cancelSettlementConstruction,
  computeSeasonalWarbandMaxMp,
  computeSettlementCapacity,
  computeSettlementYield,
  computeSlaveRevoltRiskPct,
  createStartingSettlement,
  resolveEconomyAndSeasonTurn,
  startSettlementConstruction,
  type ActiveConstruction,
  type BuildingChainSpec,
  type BuildingKind,
  type BuildingTierSpec,
  type FactionTreasury,
  type HallTier,
  type HallTierSpec,
  type ResourceBundle,
  type SeasonModifier,
  type Settlement,
  type SettlementBuilding,
  type SettlementCapacity,
  type SettlementYieldPreview,
  type SiegeYieldModifier
} from "./systems/economy.js";
export {
  BATTLE_DOCTRINES,
  GROUP_ORDERS,
  NAVAL_TACTICS,
  SHIP_CLASSES,
  type BattleDoctrine,
  type BattleWinner,
  type CombatRegimentInput,
  type CombatTerrainKind,
  type DistanceBand,
  type GroupOrder,
  type LandBattleInput,
  type LandBattleResult,
  type NavalBattleInput,
  type NavalBattleResult,
  type NavalEnvironment,
  type NavalShipInput,
  type NavalShipOutcome,
  type NavalTactic,
  type RegimentOutcome,
  type ReplayFrame,
  type ShipClass
} from "./combat/types.js";
export {
  RATIONING_POLICIES,
  RATIONING_SPECS,
  SIEGE_EQUIPMENT_SPECS,
  applySiegeAssaultOutcome,
  applyWarbandBattleOutcome,
  buildSiegeAssaultInput,
  buildSiegeEquipment,
  buildSiegeSallyOutInput,
  computeSiegeFoodDrain,
  computeSiegeSurvivalTurns,
  getSiegeYieldModifier,
  hasSiegeDefenders,
  isSettlementCoastalBlockaded,
  resolveSiegesForTurn,
  setSiegeRations,
  startSiege,
  type RationingPolicy,
  type RationingSpec,
  type SiegeEquipmentKind,
  type SiegeState
} from "./systems/siege.js";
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
