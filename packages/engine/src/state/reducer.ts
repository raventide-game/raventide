import { createRenownLedger, type RenownSource } from "./renownLedger.js";
import { canonicalStringify, computeStateHash, compareCodeUnits } from "../hash.js";
import { axialEquals, compareAxial, hexDistance, hexNeighbors, type AxialCoord, type HexDirection } from "../hex/coords.js";
import { computeStepCost, isLandPassable, isWaterTerrain } from "../hex/terrain.js";
import { computeFactionVisibility, type ObserverSpec } from "../hex/visibility.js";
import { autoResolveLandBattle } from "../combat/autoResolve.js";
import { HexMap } from "../maps/grid.js";
import { getBuiltinMap } from "../maps/registry.js";
import { Xoshiro128StarStar } from "../prng.js";
import { turnFactionRank } from "./turnOrder.js";
import {
  appendCovertReport,
  computeCovertSuccessPct,
  computeEffectiveCovertCooldown,
  computeEffectiveCovertCost,
  computeInciteUnrestCohesionLoss,
  computeSabotageFoodBurn,
  COVERT_MISSION_SPECS,
  GATE_SABOTAGE_DURATION_TURNS,
  getCovertCooldownReadyTurn,
  pruneExpiredCovertCooldowns,
  rollCovertOutcome,
  upsertCovertCooldown,
  type CovertCooldownEntry,
  type CovertOpReport
} from "../systems/covert.js";
import {
  adjustDiplomaticTrust,
  areAtWar,
  breakTreaty,
  createInitialDiplomaticRelations,
  declareWar,
  diplomacyPairKey,
  findRelation,
  hasAnyVassals,
  hasExistingOverlord,
  isHostileActionBlockedByTreaty,
  proposeTreaty,
  resolveDiplomacyTurn,
  respondToTreatyProposal,
  type ActiveTreatyKind,
  type BreakableTreatyKind,
  type DiplomaticProposal,
  type DiplomaticRelation
} from "../systems/diplomacy.js";
import { DILEMMA_BY_ID } from "../systems/dilemmaCatalog.js";
import {
  resolveDelayedConsequencesForTurn,
  resolveDilemmaChoice,
  revealUnexploredSite,
  resolveReligionAndDilemmasForTurn,
  type ScheduledConsequence
} from "../systems/dilemmas.js";
import {
  BUILDING_SPECS,
  cancelDisallowedFaithConstructions,
  cancelInvalidWarbandRecruitments,
  cancelSettlementConstruction,
  cancelWarbandRecruitment,
  computeArmyRecruitCost,
  computeEffectiveBuildingCost,
  computeSeasonalWarbandMaxMp,
  computeSettlementCapacity,
  countPendingBuilds,
  createStartingSettlement,
  getMaxHallTier,
  freeThralls,
  getBuildingTrack,
  hasTrackStartedThisTurn,
  HALL_TIER_SPECS,
  holdFeast,
  INITIAL_FACTION_TREASURY,
  pillageSettlement,
  refundAllWarbandRecruitments,
  resolveEconomyAndSeasonTurn,
  resolveRecruitmentForTurn,
  sellThralls,
  startSettlementConstruction,
  startWarbandRecruitment,
  type BuildingKind,
  type HallTier,
  type ResourceBundle,
  type Settlement,
  type SiegeYieldModifier
} from "../systems/economy.js";
import { resolveWarbandExperienceTurn } from "../systems/experience.js";
import {
  beginExpedition,
  resolveExpeditionsForTurn,
  withoutExpedition,
  type ExpeditionView
} from "../systems/expeditions.js";
import {
  computeFactionCovertBonuses,
  computeFactionDiplomacyBonuses,
  computeFactionExpeditionBonuses,
  computeFactionVisionBonus,
  computeFactionWarbandMpBonus,
  SCIENCE_SPECS,
  TRADITION_SPECS,
  unlockScienceNode,
  unlockTraditionNode
} from "../systems/progression.js";
import {
  canBuildFaithBuilding,
  chooseFaithPathState,
  createInitialReligionState,
  CULT_SPECS,
  FAITH_PATH_SPECS,
  setCultFocusState
} from "../systems/religion.js";
import {
  applySiegeAssaultOutcome,
  applyWarbandBattleOutcome,
  buildWarbandBattleInput,
  buildSiegeEquipment,
  computeEffectiveSiegeEquipmentCost,
  getEffectiveSiegeEquipmentMaxCount,
  getSiegeYieldModifier,
  isSettlementCoastalBlockaded,
  resolveSiegesForTurn,
  setSiegeRations,
  SIEGE_EQUIPMENT_SPECS,
  startSiege,
  type SiegeState
} from "../systems/siege.js";
import {
  evaluateVictory,
  getCoalitionLeader,
  resolveVictoryRules,
  VICTORY_PATH_LABELS
} from "../systems/victory.js";
import {
  beginVoyage,
  resolveVoyagesForTurn,
  VOYAGE_DESTINATION_SPECS,
  type Voyage
} from "../systems/voyages.js";
import {
  awardLordXp,
  createLord,
  LORD_APPOINT_COST_SILVER,
  LORD_ARCHETYPE_SPECS,
  LORD_RECRUIT_COST,
  LORD_SKILL_SPECS,
  LORD_XP_AWARDS,
  pickLordDefaultName,
  unlockLordSkill
} from "../systems/lords.js";
import {
  computeWarbandMaxMp,
  computeWarbandObserver,
  findAdjacentSpawnTile,
  getFactionObservers,
  getWarbandStance,
  MAX_REGIMENTS_PER_WARBAND,
  REGIMENT_RECRUIT_SPECS,
  REGIMENT_SPECS,
  resolveWarbandMove,
  WARBAND_STANCE_SPECS,
  type Regiment,
  type Warband
} from "../systems/warbands.js";
import {
  formatCalendarLabel,
  MONTHS_PER_YEAR,
  monthInSeasonFor,
  seasonIndexForMonth
} from "./calendar.js";
import {
  BOT_PERSONALITIES,
  SEASONS,
  type FactionId,
  type FactionState,
  type GameCommand,
  type GameState,
  type NewGameConfig,
  type Season,
  type TurnBatch,
  type TurnEvent,
  type TurnResult
} from "./types.js";
import {
  foundSettlement,
  placeVillages,
  regrowVillages,
  collectTribute,
  resolveVillageAction,
  type FoundingSight,
  type Village
} from "../systems/villages.js";
import { announceWinter, applyWinterDisaster, isSeaIced } from "../systems/winter.js";

const DEFAULT_START_YEAR = 793;

interface LandContext {
  villages: Village[];
  ruins: AxialCoord[];
}

const builtinMapCache = new Map<string, HexMap>();

function resolveMap(mapId: string, provided?: HexMap): HexMap | null {
  if (provided) {
    return provided;
  }
  const cached = builtinMapCache.get(mapId);
  if (cached) {
    return cached;
  }
  const def = getBuiltinMap(mapId);
  if (!def) {
    return null;
  }
  const built = HexMap.fromDefinition(def);
  builtinMapCache.set(mapId, built);
  return built;
}

function assertSafeInt(val: number, label: string): number {
  if (!Number.isSafeInteger(val)) {
    throw new RangeError(`${label} overflow: ${val}`);
  }
  return val;
}

function makeStartingRegiment(id: string, kind: Regiment["kind"]): Regiment {
  const spec = REGIMENT_SPECS[kind];
  return {
    id,
    kind,
    count: spec.maxCount,
    maxCount: spec.maxCount,
    xp: 0,
    gearTier: 0,
    turnsSinceCombat: 0,
    peakRank: 1
  };
}

export function createInitialState(config: NewGameConfig, customMap?: HexMap): GameState {
  const startYear = config.startYear ?? DEFAULT_START_YEAR;
  if (!Number.isSafeInteger(startYear)) {
    throw new RangeError(`startYear must be a safe integer, got ${startYear}`);
  }
  const victoryRules = resolveVictoryRules(config.victory, config.factions.length);

  const seenIds = new Set<string>();
  for (const f of config.factions) {
    if (seenIds.has(f.id)) {
      throw new Error(`Duplicate faction id: ${f.id}`);
    }
    seenIds.add(f.id);
  }

  const seed = config.seed >>> 0;
  const rng = Xoshiro128StarStar.fromSeed(seed);
  const factions: FactionState[] = [...config.factions]
    .sort((a, b) => compareCodeUnits(a.id, b.id))
    .map((f, idx) => ({
      id: f.id,
      name: f.name,
      isHuman: f.isHuman,
      botPersonality: f.isHuman
        ? null
        : (f.botPersonality ?? BOT_PERSONALITIES[idx % BOT_PERSONALITIES.length]!),
      renown: 0,
      research: 0,
      treasury: { ...INITIAL_FACTION_TREASURY },
      unlockedTraditions: [],
      unlockedSciences: [],
      unlockedGearTier: 0,
      unlockedShipClass: "COASTAL" as const,
      religion: createInitialReligionState(),
      pendingDilemmas: [],
      dilemmaHistory: [],
      settlementsFounded: 0,
      lastFoundedTurn: 0
    }));

  const map = resolveMap(config.mapId, customMap);
  const warbands: Warband[] = [];
  const settlements: Settlement[] = [];
  const ownedSettlements: Record<FactionId, readonly AxialCoord[]> = {};
  const exploredByFaction: Record<FactionId, readonly number[]> = {};
  const occupied: AxialCoord[] = [];

  // Assign start slots deterministically (human factions first, then canonical ID order)
  const startOrder = [...factions].sort((a, b) => {
    if (a.isHuman !== b.isHuman) {
      return a.isHuman ? -1 : 1;
    }
    return compareCodeUnits(a.id, b.id);
  });

  if (map) {
    for (let i = 0; i < startOrder.length && i < map.starts.length; i++) {
      const start = map.starts[i]!;
      occupied.push({ q: start.q, r: start.r });
    }
  }

  const startCount = occupied.length;

  for (let i = 0; i < startOrder.length; i++) {
    const faction = startOrder[i]!;
    const start = map && i < map.starts.length ? map.starts[i] : undefined;

    if (map && start) {
      const holdCoord: AxialCoord = { q: start.q, r: start.r };
      ownedSettlements[faction.id] = [holdCoord];
      const startTile = map.getTile(holdCoord);
      if (startTile) {
        settlements.push(createStartingSettlement(faction.id, start.name, startTile, true));
      }

      const hirdRegs: Regiment[] = [
        makeStartingRegiment(`${faction.id}-hird-r1`, "HIRD_WARRIORS"),
        makeStartingRegiment(`${faction.id}-hird-r2`, "HIRD_WARRIORS"),
        makeStartingRegiment(`${faction.id}-hird-r3`, "ARCHERS")
      ];
      const hirdLord = createLord(`${faction.id}-jarl`, `Jarl of ${start.name}`, "WARLORD");
      const hirdMaxMp = computeWarbandMaxMp(hirdRegs, hirdLord);
      warbands.push({
        id: `${faction.id}-hird`,
        factionId: faction.id,
        name: `${faction.name} Hird`,
        coord: holdCoord,
        regiments: hirdRegs,
        commander: hirdLord,
        maxMp: hirdMaxMp,
        remainingMp: hirdMaxMp,
        embarked: false,
        fleetMode: "naval_shallow",
        fieldDrill: false
      });

      const scoutSpawn = findAdjacentSpawnTile(map, holdCoord, occupied);
      occupied.push(scoutSpawn.coord);
      const scoutRegs: Regiment[] = [
        makeStartingRegiment(`${faction.id}-scout-r1`, "SCOUTS")
      ];
      const scoutMaxMp = computeWarbandMaxMp(scoutRegs);
      warbands.push({
        id: `${faction.id}-scout`,
        factionId: faction.id,
        name: `${faction.name} Scouts`,
        coord: scoutSpawn.coord,
        regiments: scoutRegs,
        maxMp: scoutMaxMp,
        remainingMp: scoutMaxMp,
        embarked: scoutSpawn.embarked,
        fleetMode: "naval_shallow",
        fieldDrill: false
      });
    } else {
      ownedSettlements[faction.id] = [];
    }
    exploredByFaction[faction.id] = [];
  }

  warbands.sort((a, b) => compareCodeUnits(a.id, b.id));
  settlements.sort((a, b) => compareCodeUnits(a.id, b.id));

  const draftState: GameState = {
    schemaVersion: 4,
    seed,
    mapId: config.mapId,
    turn: 1,
    year: startYear,
    monthIndex: 0,
    seasonIndex: 0,
    season: SEASONS[0],
    prngState: rng.state(),
    factions,
    settlements,
    villages: map ? placeVillages(map, seed, occupied.slice(0, startCount)) : [],
    ruins: [],
    warbands,
    sieges: [],
    voyages: [],
    delayedConsequences: [],
    diplomaticRelations: createInitialDiplomaticRelations(factions.map((f) => f.id)),
    diplomaticProposals: [],
    covertCooldowns: [],
    covertLog: [],
    ownedSettlements,
    exploredByFaction,
    victoryRules,
    victory: null,
    ...(config.fogOfWar === false ? { fogOfWar: false } : {})
  };

  if (!map) {
    return draftState;
  }

  const initialExplored: Record<FactionId, readonly number[]> = {};
  for (const faction of factions) {
    const observers = getFactionObservers(draftState, map, faction.id);
    const vis = computeFactionVisibility(map, [], observers);
    initialExplored[faction.id] = vis.exploredIndices;
  }

  return {
    ...draftState,
    exploredByFaction: initialExplored
  };
}

const VILLAGE_COMMAND_ACTION = {
  RAID_VILLAGE: "RAID",
  CAPTURE_VILLAGE: "CAPTURE",
  RAZE_VILLAGE: "RAZE",
  DEMAND_TRIBUTE: "TRIBUTE"
} as const;

const VILLAGE_EVENT_KIND = {
  RAID: "VILLAGE_RAIDED",
  CAPTURE: "VILLAGE_CAPTURED",
  RAZE: "VILLAGE_RAZED",
  TRIBUTE: "VILLAGE_TRIBUTARY"
} as const;

function renownSourceOf(cmd: GameCommand): RenownSource {
  switch (cmd.type) {
    case "RECORD_DEED":
      return "DEEDS";
    case "APPLY_WARBAND_BATTLE":
    case "ATTACK_WARBAND":
      return "BATTLE";
    case "RESOLVE_SIEGE_ASSAULT":
      return "CONQUEST";
    case "RAID_VILLAGE":
    case "CAPTURE_VILLAGE":
    case "RAZE_VILLAGE":
    case "DEMAND_TRIBUTE":
      return "VILLAGES";
    case "HOLD_FEAST":
      return "FEAST";
    case "FREE_THRALLS":
      return "THRALLS";
    case "RESOLVE_DILEMMA":
      return "DILEMMA";
    default:
      return "OTHER";
  }
}

export function commandPhase(cmd: GameCommand): number {
  if (cmd.type === "SPLIT_WARBAND" || cmd.type === "TRANSFER_REGIMENTS" || cmd.type === "MERGE_WARBANDS") {
    return 1;
  }
  if (cmd.type === "SET_WARBAND_DRILL") {
    return cmd.enabled ? 4 : 0;
  }
  if (cmd.type === "SET_WARBAND_STANCE") {
    if (cmd.stance === "MARCH") return 0;
    if (cmd.stance === "ENCAMP") return 3;
    if (cmd.stance === "FIELD_DRILL") return 4;
    return 1;
  }
  if (cmd.type === "RECRUIT_REGIMENT" || cmd.type === "CANCEL_RECRUITMENT") {
    return 4;
  }
  if (
    cmd.type === "APPOINT_LORD" ||
    cmd.type === "RAID_VILLAGE" ||
    cmd.type === "CAPTURE_VILLAGE" ||
    cmd.type === "RAZE_VILLAGE" ||
    cmd.type === "DEMAND_TRIBUTE" ||
    cmd.type === "FOUND_SETTLEMENT" ||
    cmd.type === "ATTACK_WARBAND"
  ) {
    return 3;
  }
  if (
    cmd.type === "RECRUIT_LORD" ||
    cmd.type === "UNLOCK_TRADITION" ||
    cmd.type === "UNLOCK_SCIENCE" ||
    cmd.type === "UNLOCK_LORD_SKILL" ||
    cmd.type === "SET_CULT_FOCUS" ||
    cmd.type === "CHOOSE_FAITH_PATH" ||
    cmd.type === "RESOLVE_DILEMMA" ||
    cmd.type === "DECLARE_WAR" ||
    cmd.type === "BREAK_TREATY" ||
    cmd.type === "PROPOSE_TREATY" ||
    cmd.type === "RESPOND_TREATY" ||
    cmd.type === "EXECUTE_COVERT_OP"
  ) {
    return 1;
  }
  return 2;
}

function commandUnlockTier(cmd: GameCommand): number {
  if (cmd.type === "UNLOCK_TRADITION") {
    return Object.hasOwn(TRADITION_SPECS, cmd.nodeId) ? TRADITION_SPECS[cmd.nodeId].tier : 99;
  }
  if (cmd.type === "UNLOCK_SCIENCE") {
    return Object.hasOwn(SCIENCE_SPECS, cmd.nodeId) ? SCIENCE_SPECS[cmd.nodeId].tier : 99;
  }
  if (cmd.type === "UNLOCK_LORD_SKILL") {
    return Object.hasOwn(LORD_SKILL_SPECS, cmd.skillId) ? LORD_SKILL_SPECS[cmd.skillId].tier : 99;
  }
  return 0;
}

function compareCommands(a: GameCommand, b: GameCommand, factionRank: ReadonlyMap<string, number>): number {
  const byFaction = (factionRank.get(a.factionId) ?? 0) - (factionRank.get(b.factionId) ?? 0);
  if (byFaction !== 0) {
    return byFaction;
  }
  const byPhase = commandPhase(a) - commandPhase(b);
  if (byPhase !== 0) {
    return byPhase;
  }
  const byType = compareCodeUnits(a.type, b.type);
  if (byType !== 0) {
    return byType;
  }
  if (a.type === "MOVE_WARBAND" && b.type === "MOVE_WARBAND") {
    const byWarband = compareCodeUnits(a.warbandId, b.warbandId);
    if (byWarband !== 0) {
      return byWarband;
    }
  }
  const byTier = commandUnlockTier(a) - commandUnlockTier(b);
  if (byTier !== 0) {
    return byTier;
  }
  return compareCodeUnits(canonicalStringify(a), canonicalStringify(b));
}

function rebuildOwnedSettlements(
  factions: readonly FactionState[],
  settlements: readonly Settlement[]
): Record<FactionId, readonly AxialCoord[]> {
  const owned: Record<FactionId, AxialCoord[]> = {};
  for (const f of factions) {
    owned[f.id] = [];
  }
  for (const s of settlements) {
    if (!Object.hasOwn(owned, s.factionId)) {
      owned[s.factionId] = [];
    }
    owned[s.factionId]!.push({ q: s.coord.q, r: s.coord.r });
  }
  for (const coords of Object.values(owned)) {
    coords.sort(compareAxial);
  }
  return owned;
}

interface M7MutableContext {
  relations: DiplomaticRelation[];
  proposals: DiplomaticProposal[];
  covertCooldowns: CovertCooldownEntry[];
  covertLog: CovertOpReport[];
  rng: Xoshiro128StarStar;
}

interface BatchConflictTracker {
  readonly warDeclaredByPair: Map<string, FactionId>;
  readonly peaceSignedByPair: Map<string, FactionId>;
  readonly prunedProposals: Map<string, FactionId>;
  readonly acceptedTreatiesByPair: Map<string, Map<ActiveTreatyKind, FactionId>>;
  readonly vassalageChangedByFaction: Map<FactionId, FactionId>;
  readonly vassalageAcceptedByPair: Map<string, FactionId>;
  readonly brokenTreatiesByPair: Map<string, Map<BreakableTreatyKind, FactionId>>;
  readonly liftedSiegesById: Map<string, FactionId>;
  readonly liftedSiegesBySettlement: Map<string, FactionId>;
  readonly siegedSettlements: Map<string, FactionId>;
  readonly pillagedSettlements: Map<string, FactionId>;
  readonly capturedSettlements: Map<string, FactionId>;
  readonly silverPillagedByVictim: Map<FactionId, number>;
  readonly villagesTakenBy: Map<string, FactionId>;
}

function createBatchConflictTracker(): BatchConflictTracker {
  return {
    warDeclaredByPair: new Map<string, FactionId>(),
    peaceSignedByPair: new Map<string, FactionId>(),
    prunedProposals: new Map<string, FactionId>(),
    acceptedTreatiesByPair: new Map<string, Map<ActiveTreatyKind, FactionId>>(),
    vassalageChangedByFaction: new Map<FactionId, FactionId>(),
    vassalageAcceptedByPair: new Map<string, FactionId>(),
    brokenTreatiesByPair: new Map<string, Map<BreakableTreatyKind, FactionId>>(),
    liftedSiegesById: new Map<string, FactionId>(),
    liftedSiegesBySettlement: new Map<string, FactionId>(),
    siegedSettlements: new Map<string, FactionId>(),
    pillagedSettlements: new Map<string, FactionId>(),
    capturedSettlements: new Map<string, FactionId>(),
    silverPillagedByVictim: new Map<FactionId, number>(),
    villagesTakenBy: new Map<string, FactionId>()
  };
}

function cloneBatchConflictTracker(tracker: BatchConflictTracker): BatchConflictTracker {
  const acceptedTreatiesByPair = new Map<string, Map<ActiveTreatyKind, FactionId>>();
  for (const [k, inner] of tracker.acceptedTreatiesByPair.entries()) {
    acceptedTreatiesByPair.set(k, new Map(inner));
  }
  const brokenTreatiesByPair = new Map<string, Map<BreakableTreatyKind, FactionId>>();
  for (const [k, inner] of tracker.brokenTreatiesByPair.entries()) {
    brokenTreatiesByPair.set(k, new Map(inner));
  }
  return {
    warDeclaredByPair: new Map(tracker.warDeclaredByPair),
    peaceSignedByPair: new Map(tracker.peaceSignedByPair),
    prunedProposals: new Map(tracker.prunedProposals),
    acceptedTreatiesByPair,
    vassalageChangedByFaction: new Map(tracker.vassalageChangedByFaction),
    vassalageAcceptedByPair: new Map(tracker.vassalageAcceptedByPair),
    brokenTreatiesByPair,
    liftedSiegesById: new Map(tracker.liftedSiegesById),
    liftedSiegesBySettlement: new Map(tracker.liftedSiegesBySettlement),
    siegedSettlements: new Map(tracker.siegedSettlements),
    pillagedSettlements: new Map(tracker.pillagedSettlements),
    capturedSettlements: new Map(tracker.capturedSettlements),
    silverPillagedByVictim: new Map(tracker.silverPillagedByVictim),
    villagesTakenBy: new Map(tracker.villagesTakenBy)
  };
}

function recordProposalPrunes(
  tracker: BatchConflictTracker | undefined,
  before: readonly DiplomaticProposal[],
  after: readonly DiplomaticProposal[],
  actorId: FactionId
): void {
  if (!tracker) return;
  const afterIds = new Set(after.map((p) => p.id));
  for (const p of before) {
    if (!afterIds.has(p.id) && !tracker.prunedProposals.has(p.id)) {
      tracker.prunedProposals.set(p.id, actorId);
    }
  }
}

function recordRemovedSieges(
  tracker: BatchConflictTracker | undefined,
  before: readonly SiegeState[],
  after: readonly SiegeState[],
  actorId: FactionId
): void {
  if (!tracker) return;
  const afterIds = new Set(after.map((s) => s.id));
  for (const s of before) {
    if (!afterIds.has(s.id)) {
      if (!tracker.liftedSiegesById.has(s.id)) {
        tracker.liftedSiegesById.set(s.id, actorId);
      }
      if (!tracker.liftedSiegesBySettlement.has(s.settlementId)) {
        tracker.liftedSiegesBySettlement.set(s.settlementId, actorId);
      }
    }
  }
}

function hasOtherFactionHostileBlock(
  tracker: BatchConflictTracker,
  actorId: FactionId,
  targetFactionId: FactionId
): boolean {
  if (actorId === targetFactionId) return false;
  const pairKey = diplomacyPairKey(actorId, targetFactionId);
  const peaceBy = tracker.peaceSignedByPair.get(pairKey);
  if (peaceBy !== undefined && peaceBy !== actorId) return true;

  const accepted = tracker.acceptedTreatiesByPair.get(pairKey);
  if (accepted) {
    const napBy = accepted.get("NAP");
    if (napBy !== undefined && napBy !== actorId) return true;
    const allyBy = accepted.get("ALLIANCE");
    if (allyBy !== undefined && allyBy !== actorId) return true;
  }

  const vassalBy = tracker.vassalageAcceptedByPair.get(pairKey);
  if (vassalBy !== undefined && vassalBy !== actorId) return true;

  return false;
}

function getValidConstructionCost(
  faction: FactionState,
  settlement: Settlement,
  action: "UPGRADE_HALL" | "BUILD" | "UPGRADE_BUILDING",
  buildingKind: BuildingKind | undefined,
  turn: number
): ResourceBundle | null {
  if (settlement.factionId !== faction.id) {
    return null;
  }
  const track = action === "UPGRADE_HALL" ? "CIVIL" : getBuildingTrack(buildingKind);
  if (hasTrackStartedThisTurn(settlement, track, turn)) {
    return null;
  }
  if (settlement.constructions.some((c) => c.buildingKind === buildingKind)) {
    return null;
  }
  if (action === "UPGRADE_HALL") {
    if (buildingKind !== undefined || settlement.hallTier >= getMaxHallTier(settlement)) return null;
    return computeEffectiveBuildingCost(
      HALL_TIER_SPECS[(settlement.hallTier + 1) as HallTier].upgradeCost,
      faction
    );
  }
  if (action !== "BUILD" && action !== "UPGRADE_BUILDING") return null;
  if (!buildingKind || typeof buildingKind !== "string" || !Object.hasOwn(BUILDING_SPECS, buildingKind)) {
    return null;
  }
  const chain = BUILDING_SPECS[buildingKind];
  if (chain.requiresHarbor && !settlement.hasHarbor) return null;
  const existing = settlement.buildings.find((b) => b.kind === buildingKind);
  if (action === "BUILD") {
    if (existing) return null;
    const cap = computeSettlementCapacity(settlement, faction);
    if (settlement.buildings.length + countPendingBuilds(settlement) >= cap.maxSlots) return null;
    if (!canBuildFaithBuilding(faction.religion, buildingKind, 1).allowed) return null;
    return computeEffectiveBuildingCost(chain.tiers[0]!.cost, faction);
  }
  if (!existing) return null;
  const nextTierSpec = chain.tiers[existing.tier];
  if (!nextTierSpec) return null;
  if (!canBuildFaithBuilding(faction.religion, buildingKind, nextTierSpec.tier).allowed) return null;
  return computeEffectiveBuildingCost(nextTierSpec.cost, faction);
}

function autoDeclareWarIfNeeded(
  m7: M7MutableContext,
  factionMap: Map<string, FactionState>,
  actorId: FactionId,
  targetFactionId: FactionId,
  turn: number,
  events: TurnEvent[],
  batchTracker: BatchConflictTracker | undefined
): void {
  if (actorId === targetFactionId || areAtWar(m7.relations, actorId, targetFactionId)) {
    return;
  }
  const prevProposals = m7.proposals;
  const actorFaction = factionMap.get(actorId);
  const treacheryScale = actorFaction
    ? computeFactionDiplomacyBonuses(actorFaction).treacheryPenaltyScalePct
    : 100;
  const warRes = declareWar(
    m7.relations,
    m7.proposals,
    actorId,
    targetFactionId,
    turn,
    events,
    treacheryScale
  );
  m7.relations = warRes.relations;
  m7.proposals = warRes.proposals;
  if (warRes.treacheryRenownPenalty > 0) {
    const actor = factionMap.get(actorId);
    if (actor) {
      factionMap.set(actorId, {
        ...actor,
        renown: assertSafeInt(actor.renown - warRes.treacheryRenownPenalty, "renown")
      });
    }
  }
  if (batchTracker) {
    const primaryKey = diplomacyPairKey(actorId, targetFactionId);
    if (!batchTracker.warDeclaredByPair.has(primaryKey)) {
      batchTracker.warDeclaredByPair.set(primaryKey, actorId);
    }
    for (const allyId of warRes.alliesCalledToWar) {
      const allyKey = diplomacyPairKey(actorId, allyId);
      if (!batchTracker.warDeclaredByPair.has(allyKey)) {
        batchTracker.warDeclaredByPair.set(allyKey, actorId);
      }
    }
    recordProposalPrunes(batchTracker, prevProposals, m7.proposals, actorId);
  }
}

function executeCommandInPlace(
  state: GameState,
  factionMap: Map<string, FactionState>,
  settlementList: Settlement[],
  warbandList: Warband[],
  voyageList: Voyage[],
  siegeList: SiegeState[],
  delayedList: ScheduledConsequence[],
  land: LandContext,
  m7: M7MutableContext,
  exploredMap: Record<FactionId, readonly number[]>,
  cmd: GameCommand,
  map: HexMap | null,
  events: TurnEvent[],
  allowOccupancyHalt: boolean,
  batchTracker?: BatchConflictTracker,
  foundingSight: FoundingSight = state
): boolean {
  const faction = factionMap.get(cmd.factionId);
  if (!faction) {
    throw new Error(`Unknown factionId in command: ${cmd.factionId}`);
  }

  if (cmd.type === "RECORD_DEED") {
    if (!Number.isSafeInteger(cmd.renownDelta)) {
      throw new RangeError(`renownDelta must be a safe integer, got ${cmd.renownDelta}`);
    }
    const nextRenown = faction.renown + cmd.renownDelta;
    if (!Number.isSafeInteger(nextRenown)) {
      throw new RangeError(
        `renown overflow for faction ${cmd.factionId}: ${faction.renown} + ${cmd.renownDelta}`
      );
    }
    factionMap.set(cmd.factionId, {
      ...faction,
      renown: nextRenown
    });
    events.push({
      turn: state.turn,
      kind: "DEED_RECORDED",
      message: `${faction.name} gained ${cmd.renownDelta} renown`
    });
    return false;
  }

  if (cmd.type === "START_CONSTRUCTION") {
    const sIdx = settlementList.findIndex((s) => s.id === cmd.settlementId);
    if (sIdx === -1) {
      throw new Error(`Unknown settlementId in START_CONSTRUCTION: ${cmd.settlementId}`);
    }
    const settlement = settlementList[sIdx]!;
    if (settlement.factionId !== cmd.factionId) {
      const capturedBy = batchTracker?.capturedSettlements.get(cmd.settlementId);
      if (capturedBy !== undefined && capturedBy !== cmd.factionId) {
        return false;
      }
    }
    const lostSilver = batchTracker?.silverPillagedByVictim.get(cmd.factionId) ?? 0;
    if (lostSilver > 0) {
      const cost = getValidConstructionCost(faction, settlement, cmd.action, cmd.buildingKind, state.turn);
      if (
        cost &&
        faction.treasury.timber >= cost.timber &&
        faction.treasury.iron >= cost.iron &&
        faction.treasury.stone >= cost.stone &&
        faction.treasury.silver < cost.silver &&
        faction.treasury.silver + lostSilver >= cost.silver
      ) {
        return false;
      }
    }
    const result = startSettlementConstruction(
      faction,
      settlement,
      cmd.action,
      cmd.buildingKind,
      state.turn
    );
    factionMap.set(cmd.factionId, result.faction);
    settlementList[sIdx] = result.settlement;
    events.push({
      turn: state.turn,
      kind: "CONSTRUCTION_STARTED",
      message: `${result.settlement.name} began building ${result.label}`
    });
    return false;
  }

  if (cmd.type === "CANCEL_CONSTRUCTION") {
    const sIdx = settlementList.findIndex((s) => s.id === cmd.settlementId);
    if (sIdx === -1) {
      throw new Error(`Unknown settlementId in CANCEL_CONSTRUCTION: ${cmd.settlementId}`);
    }
    const settlement = settlementList[sIdx]!;
    if (settlement.factionId !== cmd.factionId) {
      const capturedBy = batchTracker?.capturedSettlements.get(cmd.settlementId);
      if (capturedBy !== undefined && capturedBy !== cmd.factionId) {
        return false;
      }
    }
    const result = cancelSettlementConstruction(faction, settlement, cmd.buildingKind, state.turn);
    factionMap.set(cmd.factionId, result.faction);
    settlementList[sIdx] = result.settlement;
    events.push({
      turn: state.turn,
      kind: "CONSTRUCTION_CANCELLED",
      message: `${result.settlement.name} cancelled construction (${result.fullRefund ? "full refund" : "50% refunded"})`
    });
    return false;
  }

  if (cmd.type === "RECRUIT_REGIMENT") {
    const wbIdx = findOwnWarbandIndex(warbandList, cmd.warbandId, cmd.factionId);
    const sIdx = settlementList.findIndex((s) => s.id === cmd.settlementId);
    if (sIdx === -1) {
      throw new Error(`Unknown settlementId in RECRUIT_REGIMENT: ${cmd.settlementId}`);
    }
    const settlement = settlementList[sIdx]!;
    if (batchTracker) {
      const capturedBy = batchTracker.capturedSettlements.get(cmd.settlementId);
      if (settlement.factionId !== cmd.factionId && capturedBy !== undefined && capturedBy !== cmd.factionId) {
        return false;
      }
      const siegedBy = batchTracker.siegedSettlements.get(cmd.settlementId);
      if (siegedBy !== undefined && siegedBy !== cmd.factionId && siegeList.some((sg) => sg.settlementId === cmd.settlementId)) {
        return false;
      }
      const lostSilver = batchTracker.silverPillagedByVictim.get(cmd.factionId) ?? 0;
      if (lostSilver > 0 && Object.hasOwn(REGIMENT_RECRUIT_SPECS, cmd.regimentType)) {
        const unitCost = computeArmyRecruitCost(cmd.regimentType, warbandList[wbIdx]!.commander, faction);
        const totalSilver = unitCost.silver * (cmd.count ?? 1);
        if (faction.treasury.silver < totalSilver && faction.treasury.silver + lostSilver >= totalSilver) {
          return false;
        }
      }
    }
    const result = startWarbandRecruitment(
      faction,
      warbandList[wbIdx]!,
      settlement,
      cmd.regimentType,
      state.turn,
      cmd.count,
      siegeList
    );
    factionMap.set(cmd.factionId, result.faction);
    warbandList[wbIdx] = result.warband;
    settlementList[sIdx] = result.settlement;
    events.push({
      turn: state.turn,
      kind: "RECRUITMENT_STARTED",
      factionId: cmd.factionId,
      message: `${result.warband.name} began recruiting ${result.label} from ${result.settlement.name}`
    });
    return false;
  }

  if (cmd.type === "CANCEL_RECRUITMENT") {
    const wbIdx = findOwnWarbandIndex(warbandList, cmd.warbandId, cmd.factionId);
    const result = cancelWarbandRecruitment(
      faction,
      warbandList[wbIdx]!,
      settlementList,
      cmd.orderId,
      state.turn
    );
    factionMap.set(cmd.factionId, result.faction);
    warbandList[wbIdx] = result.warband;
    settlementList.splice(0, settlementList.length, ...result.settlements);
    events.push({
      turn: state.turn,
      kind: "RECRUITMENT_CANCELLED",
      factionId: cmd.factionId,
      message: `${result.warband.name} cancelled recruiting ${result.label} (${result.fullRefund ? "full refund" : "50% refunded"})`
    });
    return false;
  }

  if (cmd.type === "SELL_THRALLS" || cmd.type === "FREE_THRALLS") {
    const sIdx = settlementList.findIndex((s) => s.id === cmd.settlementId);
    if (sIdx === -1) {
      throw new Error(`Unknown settlementId in ${cmd.type}: ${cmd.settlementId}`);
    }
    const settlement = settlementList[sIdx]!;
    const result =
      cmd.type === "SELL_THRALLS"
        ? sellThralls(faction, settlement, cmd.count)
        : freeThralls(faction, settlement, cmd.count);
    factionMap.set(cmd.factionId, result.faction);
    settlementList[sIdx] = result.settlement;
    events.push(
      cmd.type === "SELL_THRALLS"
        ? {
            turn: state.turn,
            kind: "THRALLS_SOLD",
            factionId: cmd.factionId,
            message: `${settlement.name} sold ${cmd.count} thralls for ${(result as ReturnType<typeof sellThralls>).silverEarned} Silver`
          }
        : {
            turn: state.turn,
            kind: "THRALLS_EMANCIPATED",
            factionId: cmd.factionId,
            message: `${settlement.name} freed ${cmd.count} thralls into freemen for ${(result as ReturnType<typeof freeThralls>).renownGained} renown`
          }
    );
    return false;
  }

  if (cmd.type === "HOLD_FEAST") {
    const sIdx = settlementList.findIndex((s) => s.id === cmd.settlementId);
    if (sIdx === -1) {
      throw new Error(`Unknown settlementId in HOLD_FEAST: ${cmd.settlementId}`);
    }
    const settlement = settlementList[sIdx]!;
    const result = holdFeast(faction, settlement, state.turn);
    factionMap.set(cmd.factionId, result.faction);
    settlementList[sIdx] = result.settlement;
    events.push({
      turn: state.turn,
      kind: "FEAST_HELD",
      factionId: cmd.factionId,
      message: `${settlement.name} held a feast: +${result.renownGained} renown and +${result.cohesionGained} cohesion`
    });
    return false;
  }

  if (
    cmd.type === "RAID_VILLAGE" ||
    cmd.type === "CAPTURE_VILLAGE" ||
    cmd.type === "RAZE_VILLAGE" ||
    cmd.type === "DEMAND_TRIBUTE"
  ) {
    if (!map) {
      throw new Error(`Map '${state.mapId}' is required to execute ${cmd.type}`);
    }
    const takenBy = batchTracker?.villagesTakenBy.get(cmd.villageId);
    if (takenBy !== undefined && takenBy !== cmd.factionId) {
      return false;
    }
    const vIdx = land.villages.findIndex((v) => v.id === cmd.villageId);
    if (vIdx === -1) {
      throw new Error(`Unknown villageId in ${cmd.type}: ${cmd.villageId}`);
    }
    const wbIdx = warbandList.findIndex((w) => w.id === cmd.warbandId && w.factionId === cmd.factionId);
    if (wbIdx === -1) {
      throw new Error(`Faction ${cmd.factionId} has no warband ${cmd.warbandId}`);
    }
    const village = land.villages[vIdx]!;
    const actingWb = warbandList[wbIdx]!;
    if (getWarbandStance(actingWb) === "FORCED_MARCH" || getWarbandStance(actingWb) === "ENCAMP") {
      throw new Error(`Cannot act on ${village.name} while ${actingWb.name} is in its current stance`);
    }
    const action = VILLAGE_COMMAND_ACTION[cmd.type];
    const result = resolveVillageAction({
      state: {
        seed: state.seed,
        turn: state.turn,
        warbands: warbandList,
        sieges: siegeList,
        factions: [...factionMap.values()]
      },
      map,
      faction,
      warband: actingWb,
      village,
      action,
      settlements: settlementList
    });
    let updatedVillageWb = result.warband;
    if (updatedVillageWb.regiments.length === 0) {
      factionMap.set(cmd.factionId, result.faction);
      warbandList.splice(wbIdx, 1);
    } else {
      if (updatedVillageWb.commander) {
        const awarded = awardLordXp(updatedVillageWb.commander, LORD_XP_AWARDS.VILLAGE_OR_PILLAGE);
        updatedVillageWb = { ...updatedVillageWb, commander: awarded.lord };
        if (awarded.levelsGained > 0) {
          events.push({
            turn: state.turn,
            kind: "LORD_LEVELED_UP",
            factionId: cmd.factionId,
            message: `${awarded.lord.name} reached Level ${awarded.lord.level} (+${awarded.levelsGained} skill ${awarded.levelsGained === 1 ? "point" : "points"})`
          });
        }
      }
      factionMap.set(cmd.factionId, result.faction);
      warbandList[wbIdx] = updatedVillageWb;
    }
    settlementList.splice(0, settlementList.length, ...result.settlements);
    if (result.village) {
      land.villages[vIdx] = result.village;
    } else {
      land.villages.splice(vIdx, 1);
    }
    if (action === "RAZE") {
      land.ruins.push({ q: village.coord.q, r: village.coord.r });
      land.ruins.sort(compareAxial);
    }
    batchTracker?.villagesTakenBy.set(cmd.villageId, cmd.factionId);
    events.push({
      turn: state.turn,
      kind: VILLAGE_EVENT_KIND[action],
      message: result.message
    });
    return action === "CAPTURE";
  }

  if (cmd.type === "FOUND_SETTLEMENT") {
    if (!map) {
      throw new Error(`Map '${state.mapId}' is required to execute FOUND_SETTLEMENT`);
    }
    const wbIdx = warbandList.findIndex((w) => w.id === cmd.warbandId && w.factionId === cmd.factionId);
    if (wbIdx === -1) {
      throw new Error(`Faction ${cmd.factionId} has no warband ${cmd.warbandId}`);
    }
    const warband = warbandList[wbIdx]!;
    const source = settlementList.find((s) => s.id === cmd.settlementId);
    if (!source) {
      throw new Error(`Unknown settlementId in FOUND_SETTLEMENT: ${cmd.settlementId}`);
    }
    const result = foundSettlement({
      state: { turn: state.turn, settlements: settlementList, villages: land.villages, sieges: siegeList },
      map,
      faction,
      warband,
      source,
      sight: foundingSight
    });
    factionMap.set(cmd.factionId, result.faction);
    warbandList[wbIdx] = result.warband;
    settlementList.splice(0, settlementList.length, ...result.settlements);
    land.ruins = land.ruins.filter((r) => hexDistance(r, warband.coord) !== 0);
    events.push({
      turn: state.turn,
      kind: "SETTLEMENT_FOUNDED",
      message: `${faction.name} founded ${result.name}`
    });
    return true;
  }

  if (
    (cmd.type === "START_EXPEDITION" || cmd.type === "START_VOYAGE") &&
    isSeaIced(state) &&
    !computeFactionExpeditionBonuses(faction).ignoreSeaIce
  ) {
    throw new Error("Sea ice blocks every departure this month");
  }

  if (cmd.type === "START_EXPEDITION") {
    if (!map) {
      throw new Error(`Map '${state.mapId}' is required to execute START_EXPEDITION`);
    }
    const wbIdx = warbandList.findIndex((w) => w.id === cmd.warbandId);
    if (wbIdx === -1) {
      throw new Error(`Unknown warbandId in START_EXPEDITION: ${cmd.warbandId}`);
    }
    const warband = warbandList[wbIdx]!;
    if (warband.factionId !== cmd.factionId) {
      throw new Error(
        `Faction ${cmd.factionId} does not own warband ${cmd.warbandId} (owned by ${warband.factionId})`
      );
    }
    const view: ExpeditionView = {
      turn: state.turn,
      season: state.season,
      map,
      factionMap,
      settlements: settlementList,
      warbands: warbandList,
      sieges: siegeList,
      relations: m7.relations
    };
    const expedition = beginExpedition(view, warband, cmd.kind, cmd.targetSettlementId);
    warbandList[wbIdx] = { ...warband, expedition };
    events.push({
      turn: state.turn,
      kind: "EXPEDITION_STARTED",
      message: `${warband.name} set sail to ${cmd.kind === "RAID" ? "raid" : "explore"}`
    });
    return false;
  }

  if (cmd.type === "START_VOYAGE") {
    const wbIdx = warbandList.findIndex((w) => w.id === cmd.warbandId);
    if (wbIdx === -1) {
      throw new Error(`Unknown warbandId in START_VOYAGE: ${cmd.warbandId}`);
    }
    const warband = warbandList[wbIdx]!;
    if (warband.factionId !== cmd.factionId) {
      throw new Error(
        `Faction ${cmd.factionId} does not own warband ${cmd.warbandId} (owned by ${warband.factionId})`
      );
    }
    const result = beginVoyage({
      faction,
      settlements: settlementList,
      warband,
      destination: cmd.destination,
      turn: state.turn
    });
    const homeIdx = settlementList.findIndex((s) => s.id === result.settlement.id);
    factionMap.set(cmd.factionId, result.faction);
    settlementList[homeIdx] = result.settlement;
    warbandList.splice(wbIdx, 1);
    voyageList.push(result.voyage);
    events.push({
      turn: state.turn,
      kind: "VOYAGE_DEPARTED",
      message: `${warband.name} sailed for ${VOYAGE_DESTINATION_SPECS[cmd.destination].label}, back in ${result.voyage.returnTurn - state.turn} turns`
    });
    return false;
  }

  if (cmd.type === "CANCEL_EXPEDITION") {
    const wbIdx = warbandList.findIndex((w) => w.id === cmd.warbandId);
    if (wbIdx === -1) {
      throw new Error(`Unknown warbandId in CANCEL_EXPEDITION: ${cmd.warbandId}`);
    }
    const warband = warbandList[wbIdx]!;
    if (warband.factionId !== cmd.factionId) {
      throw new Error(
        `Faction ${cmd.factionId} does not own warband ${cmd.warbandId} (owned by ${warband.factionId})`
      );
    }
    if (!warband.expedition) {
      throw new Error(`Warband ${warband.name} has no expedition to cancel`);
    }
    warbandList[wbIdx] = withoutExpedition(warband);
    events.push({
      turn: state.turn,
      kind: "EXPEDITION_CANCELLED",
      message: `${warband.name} cancelled its expedition`
    });
    return false;
  }

  if (cmd.type === "START_SIEGE") {
    if (!map) {
      throw new Error(`Map '${state.mapId}' is required to execute START_SIEGE`);
    }
    const targetSettlement = settlementList.find((s) => s.id === cmd.settlementId);
    const attackerWb = warbandList.find((w) => w.id === cmd.warbandId);
    if (
      batchTracker &&
      targetSettlement &&
      attackerWb &&
      attackerWb.factionId === cmd.factionId &&
      !attackerWb.fieldDrill &&
      !attackerWb.embarked &&
      attackerWb.remainingMp > 0 &&
      hexDistance(attackerWb.coord, targetSettlement.coord) === 1
    ) {
      const capturedBy = batchTracker.capturedSettlements.get(cmd.settlementId);
      if (capturedBy !== undefined && capturedBy !== cmd.factionId) {
        return false;
      }
      if (targetSettlement.factionId !== cmd.factionId) {
        if (
          isHostileActionBlockedByTreaty(
            m7.relations,
            cmd.factionId,
            targetSettlement.factionId,
            state.turn
          ).blocked &&
          hasOtherFactionHostileBlock(batchTracker, cmd.factionId, targetSettlement.factionId)
        ) {
          return false;
        }
        const siegedBy = batchTracker.siegedSettlements.get(cmd.settlementId);
        if (
          siegedBy !== undefined &&
          siegedBy !== cmd.factionId &&
          siegeList.some((s) => s.settlementId === cmd.settlementId)
        ) {
          return false;
        }
        const pillagedBy = batchTracker.pillagedSettlements.get(cmd.settlementId);
        if (
          pillagedBy !== undefined &&
          pillagedBy !== cmd.factionId &&
          targetSettlement.lastPillagedTurn === state.turn
        ) {
          return false;
        }
      }
    }
    const viewState: GameState = {
      ...state,
      settlements: settlementList,
      warbands: warbandList,
      sieges: siegeList,
      diplomaticRelations: m7.relations
    };
    const siege = startSiege(viewState, map, cmd.factionId, cmd.warbandId, cmd.settlementId);
    if (targetSettlement) {
      autoDeclareWarIfNeeded(
        m7,
        factionMap,
        cmd.factionId,
        targetSettlement.factionId,
        state.turn,
        events,
        batchTracker
      );
    }
    siegeList.push(siege);
    // Cancel any recruitment orders on the besieger or from the newly besieged settlement
    for (let i = 0; i < warbandList.length; i++) {
      const w = warbandList[i]!;
      if (!w.recruitments || w.recruitments.length === 0) continue;
      if (w.id === cmd.warbandId || w.recruitments.some((o) => o.settlementId === cmd.settlementId)) {
        const owner = factionMap.get(w.factionId);
        if (owner) {
          const cleaned = cancelInvalidWarbandRecruitments(
            owner,
            w,
            settlementList,
            state.turn,
            siegeList,
            events
          );
          factionMap.set(w.factionId, cleaned.faction);
          warbandList[i] = cleaned.warband;
        }
      }
    }
    if (batchTracker && !batchTracker.siegedSettlements.has(cmd.settlementId)) {
      batchTracker.siegedSettlements.set(cmd.settlementId, cmd.factionId);
    }
    events.push({
      turn: state.turn,
      kind: "SIEGE_STARTED",
      message: `${faction.name} laid siege to ${targetSettlement?.name ?? cmd.settlementId}`
    });
    return false;
  }

  if (cmd.type === "SET_SIEGE_RATIONS") {
    if (batchTracker && !siegeList.some((s) => s.settlementId === cmd.settlementId)) {
      const liftedBy = batchTracker.liftedSiegesBySettlement.get(cmd.settlementId);
      if (liftedBy !== undefined && liftedBy !== cmd.factionId) {
        return false;
      }
    }
    const updated = setSiegeRations(
      settlementList,
      siegeList,
      cmd.factionId,
      cmd.settlementId,
      cmd.policy
    );
    siegeList.length = 0;
    siegeList.push(...updated);
    events.push({
      turn: state.turn,
      kind: "SIEGE_RATIONS_CHANGED",
      message: `${faction.name} set siege rations to ${cmd.policy}`
    });
    return false;
  }

  if (cmd.type === "BUILD_SIEGE_EQUIPMENT") {
    const idx = siegeList.findIndex((s) => s.id === cmd.siegeId);
    if (idx === -1) {
      if (batchTracker) {
        const liftedBy = batchTracker.liftedSiegesById.get(cmd.siegeId);
        if (liftedBy !== undefined && liftedBy !== cmd.factionId) {
          return false;
        }
      }
      throw new Error(`Unknown siegeId: ${cmd.siegeId}`);
    }
    const siege = siegeList[idx]!;
    const lostSilver = batchTracker?.silverPillagedByVictim.get(cmd.factionId) ?? 0;
    if (
      lostSilver > 0 &&
      siege.besiegerFactionId === cmd.factionId &&
      Object.hasOwn(SIEGE_EQUIPMENT_SPECS, cmd.equipment)
    ) {
      const effectiveCost = computeEffectiveSiegeEquipmentCost(cmd.equipment, faction);
      const maxCount = getEffectiveSiegeEquipmentMaxCount(cmd.equipment, faction);
      const currentCount = cmd.equipment === "RAM" ? siege.rams : siege.towers;
      if (
        currentCount < maxCount &&
        faction.treasury.timber >= effectiveCost.timber &&
        faction.treasury.iron >= effectiveCost.iron &&
        faction.treasury.stone >= effectiveCost.stone &&
        faction.treasury.silver < effectiveCost.silver &&
        faction.treasury.silver + lostSilver >= effectiveCost.silver
      ) {
        return false;
      }
    }
    const built = buildSiegeEquipment(faction, siege, cmd.equipment);
    factionMap.set(cmd.factionId, built.faction);
    siegeList[idx] = built.siege;
    events.push({
      turn: state.turn,
      kind: "SIEGE_EQUIPMENT_BUILT",
      message: `${faction.name} built siege ${cmd.equipment}`
    });
    return false;
  }

  if (cmd.type === "LIFT_SIEGE") {
    const idx = siegeList.findIndex((s) => s.id === cmd.siegeId);
    if (idx === -1) {
      if (batchTracker) {
        const liftedBy = batchTracker.liftedSiegesById.get(cmd.siegeId);
        if (liftedBy !== undefined && liftedBy !== cmd.factionId) {
          return false;
        }
      }
      throw new Error(`Unknown siegeId: ${cmd.siegeId}`);
    }
    const siege = siegeList[idx]!;
    if (siege.besiegerFactionId !== cmd.factionId) {
      throw new Error(`Faction ${cmd.factionId} does not control siege ${cmd.siegeId}`);
    }
    const targetSettlement = settlementList.find((s) => s.id === siege.settlementId);
    const prevSieges = [...siegeList];
    siegeList.splice(idx, 1);
    recordRemovedSieges(batchTracker, prevSieges, siegeList, cmd.factionId);
    events.push({
      turn: state.turn,
      kind: "SIEGE_LIFTED",
      message: `${faction.name} lifted siege of ${targetSettlement?.name ?? siege.settlementId}`
    });
    return false;
  }

  if (cmd.type === "RESOLVE_SIEGE_ASSAULT") {
    const targetSiege = siegeList.find((s) => s.id === cmd.siegeId);
    if (!targetSiege && batchTracker) {
      const liftedBy = batchTracker.liftedSiegesById.get(cmd.siegeId);
      if (liftedBy !== undefined && liftedBy !== cmd.factionId) {
        return false;
      }
    }
    const prevSieges = [...siegeList];
    const outcome = applySiegeAssaultOutcome(
      state.turn,
      settlementList,
      warbandList,
      siegeList,
      map,
      cmd.factionId,
      cmd.siegeId,
      cmd.result,
      cmd.isSallyOut === true,
      events,
      factionMap,
      state.season
    );
    recordRemovedSieges(batchTracker, prevSieges, siegeList, cmd.factionId);
    if (outcome.ownershipChanged && targetSiege && batchTracker) {
      batchTracker.capturedSettlements.set(targetSiege.settlementId, cmd.factionId);
    }
    return outcome.ownershipChanged;
  }

  if (cmd.type === "ATTACK_WARBAND") {
    if (!map) {
      throw new Error("ATTACK_WARBAND needs a map");
    }
    const defWb = warbandList.find((w) => w.id === cmd.defenderWarbandId);
    if (!defWb) {
      throw new Error(`Unknown defender warband: ${cmd.defenderWarbandId}`);
    }
    if (settlementList.some((s) => axialEquals(s.coord, defWb.coord))) {
      throw new Error("Warbands inside a hold are taken by siege, not by field attack");
    }
    const live = { ...state, warbands: warbandList };
    const result = autoResolveLandBattle(
      buildWarbandBattleInput(live, cmd.attackerWarbandId, cmd.defenderWarbandId, map)
    );
    return executeCommandInPlace(
      state,
      factionMap,
      settlementList,
      warbandList,
      voyageList,
      siegeList,
      delayedList,
      land,
      m7,
      exploredMap,
      { ...cmd, type: "APPLY_WARBAND_BATTLE", result },
      map,
      events,
      allowOccupancyHalt,
      batchTracker,
      foundingSight
    );
  }

  if (cmd.type === "APPLY_WARBAND_BATTLE") {
    const atkWb = warbandList.find((w) => w.id === cmd.attackerWarbandId);
    const defWb = warbandList.find((w) => w.id === cmd.defenderWarbandId);
    if (atkWb && defWb && atkWb.factionId === cmd.factionId && atkWb.factionId !== defWb.factionId) {
      const treatyBlock = isHostileActionBlockedByTreaty(
        m7.relations,
        cmd.factionId,
        defWb.factionId,
        state.turn
      );
      if (treatyBlock.blocked) {
        if (
          batchTracker &&
          hasOtherFactionHostileBlock(batchTracker, cmd.factionId, defWb.factionId)
        ) {
          return false;
        }
        throw new Error(treatyBlock.reason ?? "Cannot engage in battle due to active treaty");
      }
    }
    const prevSieges = [...siegeList];
    applyWarbandBattleOutcome(
      state.turn,
      settlementList,
      warbandList,
      siegeList,
      map,
      cmd.factionId,
      cmd.attackerWarbandId,
      cmd.defenderWarbandId,
      cmd.result,
      events,
      factionMap,
      state.season,
      m7.relations
    );
    recordRemovedSieges(batchTracker, prevSieges, siegeList, cmd.factionId);
    if (atkWb && defWb && atkWb.factionId === cmd.factionId && atkWb.factionId !== defWb.factionId) {
      autoDeclareWarIfNeeded(
        m7,
        factionMap,
        cmd.factionId,
        defWb.factionId,
        state.turn,
        events,
        batchTracker
      );
    }
    return false;
  }

  if (cmd.type === "UNLOCK_TRADITION") {
    const nextFaction = unlockTraditionNode(faction, cmd.nodeId);
    factionMap.set(cmd.factionId, nextFaction);
    const prevVision = computeFactionVisionBonus(faction);
    const nextVision = computeFactionVisionBonus(nextFaction);
    for (let wi = 0; wi < warbandList.length; wi++) {
      const wb = warbandList[wi]!;
      if (wb.factionId !== cmd.factionId) continue;
      const prevSeasonalCap = computeSeasonalWarbandMaxMp({ maxMp: wb.maxMp }, state.season, faction);
      const mpBonus = computeFactionWarbandMpBonus(nextFaction, wb.embarked);
      const nextMaxMp = computeWarbandMaxMp(wb.regiments, wb.commander, mpBonus);
      const nextSeasonalCap = computeSeasonalWarbandMaxMp({ maxMp: nextMaxMp }, state.season, nextFaction);
      const seasonalDelta = Math.max(0, nextSeasonalCap - prevSeasonalCap);
      warbandList[wi] = {
        ...wb,
        maxMp: nextMaxMp,
        remainingMp: wb.fieldDrill
          ? wb.remainingMp
          : Math.min(nextSeasonalCap, wb.remainingMp + seasonalDelta)
      };
    }
    if (map && nextVision > prevVision) {
      const obs: ObserverSpec[] = [];
      for (const wb of warbandList) {
        if (wb.factionId !== cmd.factionId) continue;
        const o = computeWarbandObserver(map, wb, nextVision);
        if (o) obs.push(o);
      }
      if (obs.length > 0) {
        const prevExp = Object.hasOwn(exploredMap, cmd.factionId) ? exploredMap[cmd.factionId]! : [];
        exploredMap[cmd.factionId] = computeFactionVisibility(map, prevExp, obs).exploredIndices;
      }
    }
    events.push({
      turn: state.turn,
      kind: "TRADITION_UNLOCKED",
      message: `${faction.name} adopted ${TRADITION_SPECS[cmd.nodeId].label}`
    });
    return false;
  }

  if (cmd.type === "UNLOCK_SCIENCE") {
    const nextFaction = unlockScienceNode(faction, cmd.nodeId);
    factionMap.set(cmd.factionId, nextFaction);
    const prevVision = computeFactionVisionBonus(faction);
    const nextVision = computeFactionVisionBonus(nextFaction);
    const enableOcean = nextFaction.unlockedShipClass === "DRAKKAR";
    for (let wi = 0; wi < warbandList.length; wi++) {
      const wb = warbandList[wi]!;
      if (wb.factionId !== cmd.factionId) continue;
      const upgradedRegs = wb.regiments.map((r) =>
        r.gearTier < nextFaction.unlockedGearTier
          ? { ...r, gearTier: nextFaction.unlockedGearTier }
          : r
      );
      const prevSeasonalCap = computeSeasonalWarbandMaxMp({ maxMp: wb.maxMp }, state.season, faction);
      const mpBonus = computeFactionWarbandMpBonus(nextFaction, wb.embarked);
      const nextMaxMp = computeWarbandMaxMp(upgradedRegs, wb.commander, mpBonus);
      const nextSeasonalCap = computeSeasonalWarbandMaxMp({ maxMp: nextMaxMp }, state.season, nextFaction);
      const seasonalDelta = Math.max(0, nextSeasonalCap - prevSeasonalCap);
      warbandList[wi] = {
        ...wb,
        regiments: upgradedRegs,
        fleetMode: enableOcean ? "naval_ocean" : wb.fleetMode,
        maxMp: nextMaxMp,
        remainingMp: wb.fieldDrill
          ? wb.remainingMp
          : Math.min(nextSeasonalCap, wb.remainingMp + seasonalDelta)
      };
    }
    if (map && nextVision > prevVision) {
      const obs: ObserverSpec[] = [];
      for (const wb of warbandList) {
        if (wb.factionId !== cmd.factionId) continue;
        const o = computeWarbandObserver(map, wb, nextVision);
        if (o) obs.push(o);
      }
      if (obs.length > 0) {
        const prevExp = Object.hasOwn(exploredMap, cmd.factionId) ? exploredMap[cmd.factionId]! : [];
        exploredMap[cmd.factionId] = computeFactionVisibility(map, prevExp, obs).exploredIndices;
      }
    }
    events.push({
      turn: state.turn,
      kind: "SCIENCE_UNLOCKED",
      message: `${faction.name} mastered ${SCIENCE_SPECS[cmd.nodeId].label}`
    });
    return false;
  }

  if (cmd.type === "SET_CULT_FOCUS") {
    const nextReligion = setCultFocusState(faction.religion, cmd.cult, state.turn);
    const nextFaction: FactionState = {
      ...faction,
      religion: nextReligion
    };
    factionMap.set(cmd.factionId, nextFaction);
    for (let wi = 0; wi < warbandList.length; wi++) {
      const wb = warbandList[wi]!;
      if (wb.factionId !== cmd.factionId) continue;
      const mpBonus = computeFactionWarbandMpBonus(nextFaction, wb.embarked);
      const nextMaxMp = computeWarbandMaxMp(wb.regiments, wb.commander, mpBonus);
      const mpDelta = nextMaxMp - wb.maxMp;
      const nextSeasonalCap = computeSeasonalWarbandMaxMp({ maxMp: nextMaxMp }, state.season, nextFaction);
      warbandList[wi] = {
        ...wb,
        maxMp: nextMaxMp,
        remainingMp: wb.fieldDrill
          ? wb.remainingMp
          : Math.max(0, Math.min(nextSeasonalCap, wb.remainingMp + Math.max(0, mpDelta)))
      };
    }
    events.push({
      turn: state.turn,
      kind: "CULT_FOCUS_CHANGED",
      message: `${faction.name} devoted its fjords to ${CULT_SPECS[cmd.cult].label}`
    });
    return false;
  }

  if (cmd.type === "CHOOSE_FAITH_PATH") {
    const chosen = chooseFaithPathState(faction.religion, cmd.faithPath, state.turn);
    let nextFaction: FactionState = {
      ...faction,
      religion: chosen.religion,
      pendingDilemmas: faction.pendingDilemmas.filter((p) => p.dilemmaId !== "CHRISTIAN_ARRIVAL")
    };
    if (chosen.cohesionShock > 0) {
      for (let i = 0; i < settlementList.length; i++) {
        const s = settlementList[i]!;
        if (s.factionId !== cmd.factionId) continue;
        settlementList[i] = {
          ...s,
          cohesion: Math.max(0, s.cohesion - chosen.cohesionShock)
        };
      }
    }
    nextFaction = cancelDisallowedFaithConstructions(
      nextFaction,
      settlementList,
      state.turn,
      events
    );
    factionMap.set(cmd.factionId, nextFaction);
    // Refresh embarked warbands' naval MP in case THOR cult focus was cleared on Christian conversion
    for (let wi = 0; wi < warbandList.length; wi++) {
      const wb = warbandList[wi]!;
      if (wb.factionId !== cmd.factionId) continue;
      const mpBonus = computeFactionWarbandMpBonus(nextFaction, wb.embarked);
      const nextMaxMp = computeWarbandMaxMp(wb.regiments, wb.commander, mpBonus);
      const nextSeasonalCap = computeSeasonalWarbandMaxMp({ maxMp: nextMaxMp }, state.season, nextFaction);
      warbandList[wi] = {
        ...wb,
        maxMp: nextMaxMp,
        remainingMp: wb.fieldDrill ? wb.remainingMp : Math.min(wb.remainingMp, nextSeasonalCap)
      };
    }
    events.push({
      turn: state.turn,
      kind: "FAITH_PATH_CHOSEN",
      message: `${faction.name} embraced ${FAITH_PATH_SPECS[cmd.faithPath].label}`
    });
    return false;
  }

  if (cmd.type === "RESOLVE_DILEMMA") {
    const lostSilver = batchTracker?.silverPillagedByVictim.get(cmd.factionId) ?? 0;
    if (lostSilver > 0) {
      const pending = faction.pendingDilemmas.find((p) => p.instanceId === cmd.instanceId);
      const spec =
        pending && Object.hasOwn(DILEMMA_BY_ID, pending.dilemmaId)
          ? DILEMMA_BY_ID[pending.dilemmaId]
          : undefined;
      const option = spec?.options.find((o) => o.id === cmd.optionId);
      if (
        option &&
        !(option.requiresNonChristian && faction.religion.faithPath === "CHRISTIAN") &&
        !(
          option.immediate.setFaithPath &&
          (!faction.religion.christianArrivalTriggered ||
            faction.religion.faithPath !== "NORSE_TRADITIONAL")
        ) &&
        option.costSilver !== undefined &&
        faction.treasury.silver < option.costSilver &&
        faction.treasury.silver + lostSilver >= option.costSilver
      ) {
        return false;
      }
    }
    const nextFaction = resolveDilemmaChoice(
      faction,
      settlementList,
      delayedList,
      cmd.instanceId,
      cmd.optionId,
      state.turn,
      events
    );
    factionMap.set(cmd.factionId, nextFaction);
    const chosen = faction.pendingDilemmas.find((p) => p.instanceId === cmd.instanceId)!;
    const reveals = DILEMMA_BY_ID[chosen.dilemmaId]?.options.find((o) => o.id === cmd.optionId)?.reveal;
    const origin = settlementList.find((s) => s.id === chosen.settlementId);
    if (reveals && map && origin) {
      exploredMap[cmd.factionId] = revealUnexploredSite(
        map,
        exploredMap[cmd.factionId] ?? [],
        origin.coord,
        [...land.villages, ...settlementList.filter((s) => s.factionId !== cmd.factionId)].map((s) => s.coord)
      );
    }
    if (nextFaction.religion.cultFocus !== faction.religion.cultFocus) {
      for (let wi = 0; wi < warbandList.length; wi++) {
        const wb = warbandList[wi]!;
        if (wb.factionId !== cmd.factionId) continue;
        const mpBonus = computeFactionWarbandMpBonus(nextFaction, wb.embarked);
        const nextMaxMp = computeWarbandMaxMp(wb.regiments, wb.commander, mpBonus);
        const nextSeasonalCap = computeSeasonalWarbandMaxMp({ maxMp: nextMaxMp }, state.season, nextFaction);
        warbandList[wi] = {
          ...wb,
          maxMp: nextMaxMp,
          remainingMp: wb.fieldDrill ? wb.remainingMp : Math.min(wb.remainingMp, nextSeasonalCap)
        };
      }
    }
    return false;
  }

  if (cmd.type === "SET_WARBAND_DRILL") {
    const wbIdx = warbandList.findIndex((w) => w.id === cmd.warbandId);
    if (wbIdx === -1) {
      throw new Error(`Unknown warbandId in SET_WARBAND_DRILL: ${cmd.warbandId}`);
    }
    const wb = warbandList[wbIdx]!;
    if (wb.factionId !== cmd.factionId) {
      throw new Error(`Faction ${cmd.factionId} does not own warband ${cmd.warbandId}`);
    }
    if (typeof cmd.enabled !== "boolean") {
      throw new Error("enabled must be a boolean");
    }
    const seasonalMaxMp = computeSeasonalWarbandMaxMp(wb, state.season, faction);
    if (cmd.enabled) {
      if (wb.fieldDrill) {
        throw new Error(`Warband ${wb.name} is already performing Field Drill`);
      }
      if (wb.embarked) {
        throw new Error("Embarked warbands cannot perform Field Drill");
      }
      if (siegeList.some((s) => s.besiegerWarbandId === wb.id)) {
        throw new Error("Besieging warbands cannot perform Field Drill");
      }
      const currentStance = getWarbandStance(wb);
      const forcedBonus = currentStance === "FORCED_MARCH" ? Math.floor((seasonalMaxMp * 35) / 100) : 0;
      const effectiveBaseMp = wb.remainingMp - forcedBonus;
      if (effectiveBaseMp < seasonalMaxMp) {
        throw new Error("Warband must have full movement points to begin Field Drill");
      }
      warbandList[wbIdx] = {
        ...wb,
        fieldDrill: true,
        stance: "FIELD_DRILL",
        remainingMp: 0
      };
    } else {
      if (!wb.fieldDrill) {
        throw new Error(`Field Drill is already disabled for ${wb.name}`);
      }
      warbandList[wbIdx] = {
        ...wb,
        fieldDrill: false,
        stance: "MARCH",
        remainingMp: seasonalMaxMp
      };
    }
    events.push({
      turn: state.turn,
      kind: "WARBAND_DRILL_CHANGED",
      message: `${wb.name} ${cmd.enabled ? "began" : "ended"} Field Drill`
    });
    return false;
  }

  if (cmd.type === "SET_WARBAND_STANCE") {
    const wbIdx = findOwnWarbandIndex(warbandList, cmd.warbandId, cmd.factionId);
    const wb = warbandList[wbIdx]!;
    if (!Object.hasOwn(WARBAND_STANCE_SPECS, cmd.stance)) {
      throw new Error(`Unknown warband stance: ${String(cmd.stance)}`);
    }
    if (wb.embarked) {
      throw new Error("Embarked warbands cannot change land stance");
    }
    if (wb.expedition) {
      throw new Error("Warbands on an expedition cannot change stance");
    }
    if (siegeList.some((s) => s.besiegerWarbandId === wb.id)) {
      throw new Error("Besieging warbands cannot change stance");
    }
    const currentStance = getWarbandStance(wb);
    if (currentStance === cmd.stance) {
      return false;
    }
    const baseSeasonalMp = computeSeasonalWarbandMaxMp(wb, state.season, faction);
    const nextSpec = WARBAND_STANCE_SPECS[cmd.stance];
    const forcedBonus = Math.floor((baseSeasonalMp * 35) / 100);
    const forcedCap = Math.floor((baseSeasonalMp * 135) / 100);
    const encampCap = Math.floor((baseSeasonalMp * 50) / 100);
    const ambushCap = Math.floor((baseSeasonalMp * 75) / 100);
    const ambushMin = Math.floor((baseSeasonalMp * 25) / 100);

    if (currentStance === "FORCED_MARCH" && wb.remainingMp < forcedBonus) {
      throw new Error(
        `${wb.name} already spent its Forced March bonus movement and cannot leave Forced March this turn`
      );
    }
    const effectiveBaseMp =
      currentStance === "FORCED_MARCH" ? wb.remainingMp - forcedBonus : wb.remainingMp;

    let nextRemainingMp = effectiveBaseMp;
    if (cmd.stance === "FIELD_DRILL") {
      if (effectiveBaseMp < baseSeasonalMp) {
        throw new Error("Warband must have full movement points to begin Field Drill");
      }
      nextRemainingMp = 0;
    } else if (currentStance === "FIELD_DRILL") {
      nextRemainingMp = Math.floor((baseSeasonalMp * nextSpec.mpMultPct) / 100);
    } else if (cmd.stance === "FORCED_MARCH") {
      if (effectiveBaseMp <= 0) {
        throw new Error(`${wb.name} needs remaining movement points to enter Forced March`);
      }
      nextRemainingMp = Math.min(forcedCap, effectiveBaseMp + forcedBonus);
    } else if (cmd.stance === "ENCAMP") {
      if (effectiveBaseMp < encampCap) {
        throw new Error(`${wb.name} needs at least 50% movement points to Encamp`);
      }
      nextRemainingMp = Math.min(effectiveBaseMp, encampCap);
    } else if (cmd.stance === "AMBUSH") {
      if (effectiveBaseMp < ambushMin) {
        throw new Error(`${wb.name} needs at least 25% movement points to enter Ambush stance`);
      }
      nextRemainingMp = Math.min(effectiveBaseMp, ambushCap);
    } else {
      // Returning to MARCH
      nextRemainingMp = Math.min(Math.max(0, effectiveBaseMp), baseSeasonalMp);
    }

    const stanceUpdatedWb: Warband = {
      ...wb,
      stance: cmd.stance,
      fieldDrill: cmd.stance === "FIELD_DRILL",
      remainingMp: nextRemainingMp
    };
    const cleanedRec = cancelInvalidWarbandRecruitments(
      faction,
      stanceUpdatedWb,
      settlementList,
      state.turn,
      siegeList,
      events
    );
    factionMap.set(cmd.factionId, cleanedRec.faction);
    warbandList[wbIdx] = cleanedRec.warband;
    events.push({
      turn: state.turn,
      kind: "WARBAND_STANCE_CHANGED",
      factionId: cmd.factionId,
      message: `${wb.name} adopted ${nextSpec.label} stance`
    });
    return false;
  }

  if (cmd.type === "RECRUIT_LORD") {
    const sIdx = settlementList.findIndex((s) => s.id === cmd.settlementId);
    if (sIdx === -1) {
      throw new Error(`Unknown settlementId in RECRUIT_LORD: ${cmd.settlementId}`);
    }
    const settlement = settlementList[sIdx]!;
    if (batchTracker) {
      const capturedBy = batchTracker.capturedSettlements.get(cmd.settlementId);
      if (settlement.factionId !== cmd.factionId && capturedBy !== undefined && capturedBy !== cmd.factionId) {
        return false;
      }
      const siegedBy = batchTracker.siegedSettlements.get(cmd.settlementId);
      if (siegedBy !== undefined && siegedBy !== cmd.factionId && siegeList.some((sg) => sg.settlementId === cmd.settlementId)) {
        return false;
      }
      const lostSilver = batchTracker.silverPillagedByVictim.get(cmd.factionId) ?? 0;
      if (
        lostSilver > 0 &&
        faction.treasury.silver < LORD_RECRUIT_COST.silver &&
        faction.treasury.silver + lostSilver >= LORD_RECRUIT_COST.silver
      ) {
        return false;
      }
    }
    if (settlement.factionId !== cmd.factionId) {
      throw new Error(`Faction ${cmd.factionId} does not own settlement ${settlement.id}`);
    }
    if (siegeList.some((s) => s.settlementId === settlement.id)) {
      throw new Error(`Cannot recruit a Lord at besieged settlement ${settlement.name}`);
    }
    if (!Object.hasOwn(LORD_ARCHETYPE_SPECS, cmd.archetype)) {
      throw new Error(`Unknown Lord archetype: ${String(cmd.archetype)}`);
    }
    if (settlement.karls < LORD_RECRUIT_COST.karls) {
      throw new Error(`Insufficient Karls at ${settlement.name} to raise a Lord's retinue`);
    }
    if (settlement.food < LORD_RECRUIT_COST.food) {
      throw new Error(`Insufficient food at ${settlement.name} to provision a Lord`);
    }
    if (
      faction.treasury.silver < LORD_RECRUIT_COST.silver ||
      faction.treasury.iron < LORD_RECRUIT_COST.iron
    ) {
      throw new Error("Insufficient treasury resources to recruit a Lord");
    }

    const occupiedCoords = warbandList.map((w) => w.coord);
    const holdOccupied = occupiedCoords.some((c) => axialEquals(c, settlement.coord));
    let spawnCoord: AxialCoord = settlement.coord;
    let spawnEmbarked = false;
    if (holdOccupied) {
      if (!map) {
        throw new Error(`Settlement ${settlement.name} is occupied and no map is available to spawn adjacent`);
      }
      const adj = findAdjacentSpawnTile(map, settlement.coord, occupiedCoords);
      spawnCoord = adj.coord;
      spawnEmbarked = adj.embarked;
    }

    const existingNames = new Set(
      warbandList.map((w) => w.commander?.name).filter((n): n is string => typeof n === "string")
    );
    const rawName = cmd.name?.trim();
    const lordName =
      rawName && rawName.length > 0 && rawName.length <= 48
        ? rawName
        : pickLordDefaultName(cmd.archetype, existingNames);
    const usedWbIds = new Set<string>();
    const usedRegIds = new Set<string>();
    const usedCmdIds = new Set<string>();
    for (const w of warbandList) {
      usedWbIds.add(w.id);
      if (w.commander) usedCmdIds.add(w.commander.id);
      for (const r of w.regiments) usedRegIds.add(r.id);
    }
    for (const v of voyageList) {
      usedWbIds.add(v.warband.id);
      if (v.warband.commander) usedCmdIds.add(v.warband.commander.id);
      for (const r of v.warband.regiments) usedRegIds.add(r.id);
    }
    let serial = 1;
    let wbId = `${cmd.factionId}-host-t${state.turn}-${serial}`;
    while (
      usedWbIds.has(wbId) ||
      usedRegIds.has(`${wbId}-r1`) ||
      usedCmdIds.has(`${wbId}-lord`)
    ) {
      serial += 1;
      wbId = `${cmd.factionId}-host-t${state.turn}-${serial}`;
    }
    const lord = createLord(`${wbId}-lord`, lordName, cmd.archetype);
    const retinueKind = LORD_ARCHETYPE_SPECS[cmd.archetype].retinueKind;
    const retinueSpec = REGIMENT_SPECS[retinueKind];
    const retinue: Regiment = {
      id: `${wbId}-r1`,
      kind: retinueKind,
      count: retinueSpec.maxCount,
      maxCount: retinueSpec.maxCount,
      xp: 0,
      gearTier: faction.unlockedGearTier,
      turnsSinceCombat: 0,
      peakRank: 1
    };
    const mpBonus = computeFactionWarbandMpBonus(faction, spawnEmbarked);
    const maxMp = computeWarbandMaxMp([retinue], lord, mpBonus);
    const created: Warband = {
      id: wbId,
      factionId: cmd.factionId,
      name: `${lordName}'s Host`,
      coord: spawnCoord,
      regiments: [retinue],
      commander: lord,
      maxMp,
      remainingMp: computeSeasonalWarbandMaxMp({ maxMp }, state.season, faction),
      embarked: spawnEmbarked,
      fleetMode: faction.unlockedShipClass === "DRAKKAR" ? "naval_ocean" : "naval_shallow",
      fieldDrill: false,
      stance: "MARCH"
    };

    factionMap.set(cmd.factionId, {
      ...faction,
      treasury: {
        ...faction.treasury,
        silver: faction.treasury.silver - LORD_RECRUIT_COST.silver,
        iron: faction.treasury.iron - LORD_RECRUIT_COST.iron
      }
    });
    settlementList[sIdx] = {
      ...settlement,
      karls: settlement.karls - LORD_RECRUIT_COST.karls,
      food: settlement.food - LORD_RECRUIT_COST.food
    };
    warbandList.push(created);

    if (map) {
      const obs = computeWarbandObserver(map, created, computeFactionVisionBonus(faction));
      if (obs) {
        exploredMap[cmd.factionId] = computeFactionVisibility(
          map,
          Object.hasOwn(exploredMap, cmd.factionId) ? exploredMap[cmd.factionId]! : [],
          [obs]
        ).exploredIndices;
      }
    }
    events.push({
      turn: state.turn,
      kind: "LORD_RECRUITED",
      factionId: cmd.factionId,
      message: `${lordName} (${LORD_ARCHETYPE_SPECS[cmd.archetype].title}) raised a warband at ${settlement.name}`
    });
    return false;
  }

  if (cmd.type === "APPOINT_LORD") {
    const wbIdx = findOwnWarbandIndex(warbandList, cmd.warbandId, cmd.factionId);
    const wb = warbandList[wbIdx]!;
    if (wb.commander) {
      throw new Error(`${wb.name} is already led by ${wb.commander.name}`);
    }
    if (wb.embarked) {
      throw new Error("Cannot appoint a Lord while embarked at sea");
    }
    const settlement = settlementList.find((s) => s.id === cmd.settlementId);
    if (batchTracker && settlement) {
      const capturedBy = batchTracker.capturedSettlements.get(cmd.settlementId);
      if (settlement.factionId !== cmd.factionId && capturedBy !== undefined && capturedBy !== cmd.factionId) {
        return false;
      }
      const siegedBy = batchTracker.siegedSettlements.get(cmd.settlementId);
      if (siegedBy !== undefined && siegedBy !== cmd.factionId && siegeList.some((sg) => sg.settlementId === cmd.settlementId)) {
        return false;
      }
      const lostSilver = batchTracker.silverPillagedByVictim.get(cmd.factionId) ?? 0;
      if (
        lostSilver > 0 &&
        faction.treasury.silver < LORD_APPOINT_COST_SILVER &&
        faction.treasury.silver + lostSilver >= LORD_APPOINT_COST_SILVER
      ) {
        return false;
      }
    }
    if (!settlement || settlement.factionId !== cmd.factionId) {
      throw new Error(`Faction ${cmd.factionId} does not own settlement ${cmd.settlementId}`);
    }
    if (siegeList.some((s) => s.settlementId === settlement.id)) {
      throw new Error(`Cannot appoint a Lord from besieged settlement ${settlement.name}`);
    }
    if (hexDistance(wb.coord, settlement.coord) > 1) {
      throw new Error(`${wb.name} must be in or adjacent to ${settlement.name} to appoint a Lord`);
    }
    if (!Object.hasOwn(LORD_ARCHETYPE_SPECS, cmd.archetype)) {
      throw new Error(`Unknown Lord archetype: ${String(cmd.archetype)}`);
    }
    if (faction.treasury.silver < LORD_APPOINT_COST_SILVER) {
      throw new Error(`Insufficient silver to appoint a Lord (need ${LORD_APPOINT_COST_SILVER})`);
    }
    const existingNames = new Set(
      warbandList.map((w) => w.commander?.name).filter((n): n is string => typeof n === "string")
    );
    const rawName = cmd.name?.trim();
    const lordName =
      rawName && rawName.length > 0 && rawName.length <= 48
        ? rawName
        : pickLordDefaultName(cmd.archetype, existingNames);
    const lord = createLord(`${wb.id}-lord-t${state.turn}`, lordName, cmd.archetype);
    const mpBonus = computeFactionWarbandMpBonus(faction, wb.embarked);
    const nextMaxMp = computeWarbandMaxMp(wb.regiments, lord, mpBonus);
    const mpDelta = Math.max(0, nextMaxMp - wb.maxMp);
    const wbStance = getWarbandStance(wb);
    const stanceMpCap =
      wbStance === "FIELD_DRILL"
        ? 0
        : Math.floor(
            (computeSeasonalWarbandMaxMp({ maxMp: nextMaxMp }, state.season, faction) *
              WARBAND_STANCE_SPECS[wbStance].mpMultPct) /
              100
          );
    factionMap.set(cmd.factionId, {
      ...faction,
      treasury: { ...faction.treasury, silver: faction.treasury.silver - LORD_APPOINT_COST_SILVER }
    });
    const updatedWb: Warband = {
      ...wb,
      commander: lord,
      maxMp: nextMaxMp,
      remainingMp: wbStance === "FIELD_DRILL" ? 0 : Math.min(stanceMpCap, wb.remainingMp + mpDelta)
    };
    warbandList[wbIdx] = updatedWb;
    if (map) {
      const obs = computeWarbandObserver(map, updatedWb, computeFactionVisionBonus(faction));
      if (obs) {
        exploredMap[cmd.factionId] = computeFactionVisibility(
          map,
          Object.hasOwn(exploredMap, cmd.factionId) ? exploredMap[cmd.factionId]! : [],
          [obs]
        ).exploredIndices;
      }
    }
    events.push({
      turn: state.turn,
      kind: "LORD_APPOINTED",
      factionId: cmd.factionId,
      message: `${lordName} took command of ${wb.name}`
    });
    return false;
  }

  if (cmd.type === "UNLOCK_LORD_SKILL") {
    const wbIdx = findOwnWarbandIndex(warbandList, cmd.warbandId, cmd.factionId);
    const wb = warbandList[wbIdx]!;
    if (!wb.commander) {
      throw new Error(`${wb.name} has no Lord to train skills`);
    }
    const nextLord = unlockLordSkill(wb.commander, cmd.skillId);
    const mpBonus = computeFactionWarbandMpBonus(faction, wb.embarked);
    const nextMaxMp = computeWarbandMaxMp(wb.regiments, nextLord, mpBonus);
    const mpDelta = Math.max(0, nextMaxMp - wb.maxMp);
    const wbStance = getWarbandStance(wb);
    const stanceMpCap =
      wbStance === "FIELD_DRILL"
        ? 0
        : Math.floor(
            (computeSeasonalWarbandMaxMp({ maxMp: nextMaxMp }, state.season, faction) *
              WARBAND_STANCE_SPECS[wbStance].mpMultPct) /
              100
          );
    const updatedWb: Warband = {
      ...wb,
      commander: nextLord,
      maxMp: nextMaxMp,
      remainingMp: wbStance === "FIELD_DRILL" ? 0 : Math.min(stanceMpCap, wb.remainingMp + mpDelta)
    };
    warbandList[wbIdx] = updatedWb;
    if (map && nextLord.bonusVision > wb.commander.bonusVision) {
      const obs = computeWarbandObserver(map, updatedWb, computeFactionVisionBonus(faction));
      if (obs) {
        exploredMap[cmd.factionId] = computeFactionVisibility(
          map,
          Object.hasOwn(exploredMap, cmd.factionId) ? exploredMap[cmd.factionId]! : [],
          [obs]
        ).exploredIndices;
      }
    }
    events.push({
      turn: state.turn,
      kind: "LORD_SKILL_UNLOCKED",
      factionId: cmd.factionId,
      message: `${nextLord.name} learned ${LORD_SKILL_SPECS[cmd.skillId].label} (Rank ${nextLord.skills[cmd.skillId]})`
    });
    return false;
  }

  if (cmd.type === "DISBAND_REGIMENT") {
    const wbIdx = findOwnWarbandIndex(warbandList, cmd.warbandId, cmd.factionId);
    const wb = warbandList[wbIdx]!;
    if (wb.expedition) {
      throw new Error(`Cannot disband regiments while ${wb.name} is on an expedition`);
    }
    if (siegeList.some((s) => s.besiegerWarbandId === wb.id)) {
      throw new Error(`Cannot disband regiments while ${wb.name} is maintaining a siege`);
    }
    const target = wb.regiments.find((r) => r.id === cmd.regimentId);
    if (!target) {
      throw new Error(`${wb.name} has no regiment ${cmd.regimentId}`);
    }
    const remaining = wb.regiments.filter((r) => r.id !== cmd.regimentId);
    const label = REGIMENT_SPECS[target.kind].label;
    if (remaining.length === 0) {
      const refundedFaction = refundAllWarbandRecruitments(
        faction,
        wb,
        settlementList,
        state.turn,
        events
      );
      factionMap.set(cmd.factionId, refundedFaction);
      warbandList.splice(wbIdx, 1);
    } else {
      const mpBonus = computeFactionWarbandMpBonus(faction, wb.embarked);
      const nextMaxMp = computeWarbandMaxMp(remaining, wb.commander, mpBonus);
      const st = getWarbandStance(wb);
      const stCap =
        st === "FIELD_DRILL"
          ? 0
          : Math.floor(
              (computeSeasonalWarbandMaxMp({ maxMp: nextMaxMp }, state.season, faction) *
                WARBAND_STANCE_SPECS[st].mpMultPct) /
                100
            );
      warbandList[wbIdx] = {
        ...wb,
        regiments: remaining,
        maxMp: nextMaxMp,
        remainingMp: Math.min(wb.remainingMp, stCap)
      };
    }
    events.push({
      turn: state.turn,
      kind: "REGIMENT_DISBANDED",
      factionId: cmd.factionId,
      message: `Disbanded ${label} from ${wb.name}`
    });
    return false;
  }

  if (cmd.type === "SPLIT_WARBAND") {
    const wbIdx = findOwnWarbandIndex(warbandList, cmd.warbandId, cmd.factionId);
    const source = warbandList[wbIdx]!;
    assertCanReorganise(source, siegeList);
    const { moved, kept } = partitionRegiments(source, cmd.regimentIds);
    if (kept.length === 0) {
      throw new Error("At least one regiment must stay with the warband");
    }
    if (!map) {
      throw new Error("SPLIT_WARBAND requires a map");
    }
    const spawn = cmd.to;
    const spawnCost = reorganiseStepCost(map, source.coord, spawn);
    if (spawnCost === null) {
      throw new Error(`(${spawn.q}, ${spawn.r}) is not a passable land tile next to ${source.name}`);
    }
    if (spawnCost > source.remainingMp) {
      throw new Error(`${source.name} lacks the movement points to split onto (${spawn.q}, ${spawn.r})`);
    }
    if (settlementList.some((s) => s.factionId !== cmd.factionId && axialEquals(s.coord, spawn))) {
      throw new Error(`Cannot split onto a foreign settlement at (${spawn.q}, ${spawn.r})`);
    }
    const occupant = warbandList.find((w) => axialEquals(w.coord, spawn));
    if (occupant?.factionId === cmd.factionId) {
      throw new Error(`${occupant.name} holds (${spawn.q}, ${spawn.r}); transfer regiments instead`);
    }
    if (occupant) {
      throw new Error(`Blocked by a warband at (${spawn.q}, ${spawn.r})`);
    }
    let n = 1;
    while (
      warbandList.some(
        (w) =>
          w.id === `${cmd.factionId}-band-t${state.turn}-${n}` ||
          voyageList.some((v) => v.warband.id === `${cmd.factionId}-band-t${state.turn}-${n}`) ||
          (w.factionId === cmd.factionId && w.name === `${faction.name} Band ${n}`)
      )
    ) {
      n += 1;
    }
    const mpBonus = computeFactionWarbandMpBonus(faction, false);
    const sourceMaxMp = computeWarbandMaxMp(kept, source.commander, mpBonus);
    const newMaxMp = computeWarbandMaxMp(moved, undefined, mpBonus);
    const sourceStance = getWarbandStance(source);
    const stanceMult = WARBAND_STANCE_SPECS[sourceStance].mpMultPct;
    const newStanceCap = Math.floor(
      (computeSeasonalWarbandMaxMp({ maxMp: newMaxMp }, state.season, faction) * stanceMult) / 100
    );
    const sourceStanceCap = Math.floor(
      (computeSeasonalWarbandMaxMp({ maxMp: sourceMaxMp }, state.season, faction) * stanceMult) / 100
    );
    const created: Warband = {
      id: `${cmd.factionId}-band-t${state.turn}-${n}`,
      factionId: cmd.factionId,
      name: `${faction.name} Band ${n}`,
      coord: { q: spawn.q, r: spawn.r },
      regiments: moved,
      maxMp: newMaxMp,
      remainingMp: Math.min(source.remainingMp - spawnCost, newStanceCap),
      embarked: false,
      fleetMode: source.fleetMode,
      fieldDrill: false,
      ...(source.stance !== undefined ? { stance: source.stance } : {}),
      ...(source.lastHitAndRunTurn !== undefined
        ? { lastHitAndRunTurn: source.lastHitAndRunTurn }
        : {})
    };
    warbandList[wbIdx] = {
      ...source,
      regiments: kept,
      maxMp: sourceMaxMp,
      remainingMp: Math.min(source.remainingMp, sourceStanceCap)
    };
    warbandList.push(created);
    const observer = computeWarbandObserver(map, created, computeFactionVisionBonus(faction));
    if (observer) {
      exploredMap[cmd.factionId] = computeFactionVisibility(
        map,
        Object.hasOwn(exploredMap, cmd.factionId) ? exploredMap[cmd.factionId]! : [],
        [observer]
      ).exploredIndices;
    }
    events.push({
      turn: state.turn,
      kind: "WARBAND_SPLIT",
      message: `${created.name} split off from ${source.name}`
    });
    return false;
  }

  if (cmd.type === "TRANSFER_REGIMENTS" || cmd.type === "MERGE_WARBANDS") {
    if (cmd.fromWarbandId === cmd.toWarbandId) {
      throw new Error("Cannot transfer regiments to the same warband");
    }
    const fromIdx = findOwnWarbandIndex(warbandList, cmd.fromWarbandId, cmd.factionId);
    const toIdx = findOwnWarbandIndex(warbandList, cmd.toWarbandId, cmd.factionId);
    const from = warbandList[fromIdx]!;
    const to = warbandList[toIdx]!;
    assertCanReorganise(from, siegeList);
    assertCanReorganise(to, siegeList);
    if (getWarbandStance(from) === "FORCED_MARCH" && getWarbandStance(to) !== "FORCED_MARCH") {
      throw new Error(`Cannot transfer regiments from Forced March warband ${from.name} into ${to.name}`);
    }
    if (hexDistance(from.coord, to.coord) > 1) {
      throw new Error(`${from.name} and ${to.name} must stand on the same or adjacent tiles`);
    }
    const stepCost = map ? reorganiseStepCost(map, from.coord, to.coord) : null;
    if (stepCost === null || stepCost > from.remainingMp) {
      throw new Error(`${from.name} lacks the movement points to reach ${to.name}`);
    }
    const { moved, kept } =
      cmd.type === "MERGE_WARBANDS"
        ? { moved: from.regiments, kept: [] }
        : partitionRegiments(from, cmd.regimentIds);
    const regiments = [...to.regiments, ...moved];
    if (regiments.length + (to.recruitments?.length ?? 0) > MAX_REGIMENTS_PER_WARBAND) {
      throw new Error(`${to.name} can hold at most ${MAX_REGIMENTS_PER_WARBAND} regiments (including queued recruitment)`);
    }
    const merged = kept.length === 0;
    if (merged && from.commander && to.commander) {
      throw new Error(
        cmd.type === "MERGE_WARBANDS"
          ? `${from.name} and ${to.name} both have a commander and cannot unite`
          : `Both warbands have a commander; keep one regiment with ${from.name}`
      );
    }
    const mpBonus = computeFactionWarbandMpBonus(faction, false);
    const commander = to.commander ?? (merged ? from.commander : undefined);
    const toMaxMp = computeWarbandMaxMp(regiments, commander, mpBonus);
    const maxHitAndRunTurn = Math.max(to.lastHitAndRunTurn ?? 0, from.lastHitAndRunTurn ?? 0);
    const nextTo: Warband = {
      ...to,
      regiments,
      ...(commander ? { commander } : {}),
      maxMp: toMaxMp,
      remainingMp: Math.min(
        to.remainingMp,
        from.remainingMp - stepCost,
        computeSeasonalWarbandMaxMp({ maxMp: toMaxMp }, state.season, faction)
      ),
      ...(maxHitAndRunTurn > 0 ? { lastHitAndRunTurn: maxHitAndRunTurn } : {})
    };
    warbandList[toIdx] = nextTo;
    if (merged) {
      const refundedFaction = refundAllWarbandRecruitments(
        faction,
        from,
        settlementList,
        state.turn,
        events
      );
      factionMap.set(cmd.factionId, refundedFaction);
      warbandList.splice(fromIdx, 1);
    } else {
      const fromMaxMp = computeWarbandMaxMp(kept, from.commander, mpBonus);
      warbandList[fromIdx] = {
        ...from,
        regiments: kept,
        maxMp: fromMaxMp,
        remainingMp: Math.min(
          from.remainingMp,
          computeSeasonalWarbandMaxMp({ maxMp: fromMaxMp }, state.season, faction)
        )
      };
    }
    events.push({
      turn: state.turn,
      kind: "REGIMENTS_TRANSFERRED",
      message: merged
        ? `${from.name} merged into ${to.name}`
        : `${moved.length} regiment(s) moved from ${from.name} to ${to.name}`
    });
    return false;
  }

  if (cmd.type === "PILLAGE_SETTLEMENT") {
    const wbIdx = warbandList.findIndex((w) => w.id === cmd.warbandId);
    const sIdx = settlementList.findIndex((s) => s.id === cmd.settlementId);
    if (wbIdx === -1) {
      throw new Error(`Unknown warbandId in PILLAGE_SETTLEMENT: ${cmd.warbandId}`);
    }
    if (sIdx === -1) {
      throw new Error(`Unknown settlementId in PILLAGE_SETTLEMENT: ${cmd.settlementId}`);
    }
    const attackerWb = warbandList[wbIdx]!;
    const targetSettlement = settlementList[sIdx]!;
    if (
      batchTracker &&
      attackerWb.factionId === cmd.factionId &&
      !attackerWb.fieldDrill &&
      !attackerWb.embarked &&
      attackerWb.remainingMp > 0 &&
      hexDistance(attackerWb.coord, targetSettlement.coord) === 1
    ) {
      const capturedBy = batchTracker.capturedSettlements.get(cmd.settlementId);
      if (capturedBy !== undefined && capturedBy !== cmd.factionId) {
        return false;
      }
      if (targetSettlement.factionId !== cmd.factionId) {
        if (
          isHostileActionBlockedByTreaty(
            m7.relations,
            cmd.factionId,
            targetSettlement.factionId,
            state.turn
          ).blocked &&
          hasOtherFactionHostileBlock(batchTracker, cmd.factionId, targetSettlement.factionId)
        ) {
          return false;
        }
        const siegedBy = batchTracker.siegedSettlements.get(cmd.settlementId);
        if (
          siegedBy !== undefined &&
          siegedBy !== cmd.factionId &&
          siegeList.some((s) => s.settlementId === cmd.settlementId)
        ) {
          return false;
        }
        const pillagedBy = batchTracker.pillagedSettlements.get(cmd.settlementId);
        if (
          pillagedBy !== undefined &&
          pillagedBy !== cmd.factionId &&
          targetSettlement.lastPillagedTurn === state.turn
        ) {
          return false;
        }
      }
    }
    const treatyBlock = isHostileActionBlockedByTreaty(
      m7.relations,
      cmd.factionId,
      targetSettlement.factionId,
      state.turn
    );
    if (treatyBlock.blocked) {
      throw new Error(treatyBlock.reason ?? "Cannot pillage due to active treaty");
    }
    const prevPillageLordLevel = attackerWb.commander?.level ?? 0;
    const victimFaction = factionMap.get(targetSettlement.factionId);
    const res = pillageSettlement(
      state.turn,
      faction,
      attackerWb,
      targetSettlement,
      map,
      victimFaction,
      siegeList
    );
    if (res.warband.commander && res.warband.commander.level > prevPillageLordLevel) {
      const gained = res.warband.commander.level - prevPillageLordLevel;
      events.push({
        turn: state.turn,
        kind: "LORD_LEVELED_UP",
        factionId: cmd.factionId,
        message: `${res.warband.commander.name} reached Level ${res.warband.commander.level} (+${gained} skill ${gained === 1 ? "point" : "points"})`
      });
    }
    factionMap.set(cmd.factionId, res.faction);
    if (res.victimFaction) {
      factionMap.set(res.victimFaction.id, res.victimFaction);
      if (batchTracker && victimFaction && res.victimFaction.id !== cmd.factionId) {
        const stolenSilver = victimFaction.treasury.silver - res.victimFaction.treasury.silver;
        if (stolenSilver > 0) {
          batchTracker.silverPillagedByVictim.set(
            res.victimFaction.id,
            (batchTracker.silverPillagedByVictim.get(res.victimFaction.id) ?? 0) + stolenSilver
          );
        }
      }
    }
    warbandList[wbIdx] = res.warband;
    settlementList[sIdx] = res.settlement;
    autoDeclareWarIfNeeded(
      m7,
      factionMap,
      cmd.factionId,
      targetSettlement.factionId,
      state.turn,
      events,
      batchTracker
    );
    if (batchTracker && !batchTracker.pillagedSettlements.has(cmd.settlementId)) {
      batchTracker.pillagedSettlements.set(cmd.settlementId, cmd.factionId);
    }
    events.push({
      turn: state.turn,
      kind: "SETTLEMENT_PILLAGED",
      message: `${res.warband.name} pillaged ${res.settlement.name} for ${res.silverLooted} Silver`
    });
    return false;
  }

  if (cmd.type === "MOVE_WARBAND") {
    if (!map) {
      throw new Error(`Map '${state.mapId}' is required to execute MOVE_WARBAND`);
    }
    const wbIdx = warbandList.findIndex((w) => w.id === cmd.warbandId);
    if (wbIdx === -1) {
      throw new Error(`Unknown warbandId in MOVE_WARBAND: ${cmd.warbandId}`);
    }
    const warband = warbandList[wbIdx]!;
    if (warband.factionId !== cmd.factionId) {
      throw new Error(
        `Faction ${cmd.factionId} does not own warband ${cmd.warbandId} (owned by ${warband.factionId})`
      );
    }
    if (warband.fieldDrill) {
      throw new Error(`Cannot march ${warband.name} while Field Drill is active`);
    }
    if (warband.expedition) {
      throw new Error(`Cannot march ${warband.name} while an expedition is set`);
    }

    const landMaxMp = computeWarbandMaxMp(
      warband.regiments,
      warband.commander,
      computeFactionWarbandMpBonus(faction, false)
    );
    const baseSeasonalLandMaxMp = computeSeasonalWarbandMaxMp(
      { maxMp: landMaxMp },
      state.season,
      faction
    );
    const stanceSpec = WARBAND_STANCE_SPECS[getWarbandStance(warband)];
    const seasonalLandMaxMp = Math.floor((baseSeasonalLandMaxMp * Math.max(100, stanceSpec.mpMultPct)) / 100);

    const resolved = resolveWarbandMove(
      warbandList,
      map,
      warband,
      cmd.path,
      allowOccupancyHalt,
      settlementList,
      seasonalLandMaxMp
    );

    // Collect all step observers along tiles actually traversed and compute visibility ONCE
    if (resolved.stepsTaken > 0) {
      const visionBonus = computeFactionVisionBonus(faction);
      const stepObservers: ObserverSpec[] = [];
      for (let step = 1; step <= resolved.stepsTaken; step++) {
        const stepCoord = cmd.path[step]!;
        const stepTile = map.getTile(stepCoord);
        const stepWarband: Warband = {
          ...warband,
          coord: { q: stepCoord.q, r: stepCoord.r },
          embarked:
            stepTile !== undefined && !isLandPassable(stepTile) && isWaterTerrain(stepTile.terrain)
        };
        const stepObserver = computeWarbandObserver(map, stepWarband, visionBonus);
        if (stepObserver) {
          stepObservers.push(stepObserver);
        }
      }
      if (stepObservers.length > 0) {
        const explored = Object.hasOwn(exploredMap, cmd.factionId)
          ? exploredMap[cmd.factionId]!
          : [];
        exploredMap[cmd.factionId] = computeFactionVisibility(
          map,
          explored,
          stepObservers
        ).exploredIndices;
      }
    }

    const nextMaxMp = computeWarbandMaxMp(
      warband.regiments,
      warband.commander,
      computeFactionWarbandMpBonus(faction, resolved.embarked)
    );
    const rawRemainingMp = Math.max(0, warband.remainingMp - resolved.totalCost);
    const navalSeasonalCap = computeSeasonalWarbandMaxMp({ maxMp: nextMaxMp }, state.season, faction);
    const landCappedMp =
      warband.embarked && resolved.landStepsCost > 0
        ? Math.min(rawRemainingMp, Math.max(0, seasonalLandMaxMp - resolved.landStepsCost))
        : rawRemainingMp;
    const nextRemainingMp = resolved.embarked
      ? Math.min(landCappedMp, navalSeasonalCap)
      : landCappedMp;

    const movedWarband: Warband = {
      ...warband,
      coord: { q: resolved.destination.q, r: resolved.destination.r },
      maxMp: nextMaxMp,
      remainingMp: nextRemainingMp,
      embarked: resolved.embarked,
      ...(resolved.embarked ? { stance: "MARCH" as const, fieldDrill: false } : {})
    };
    const cleanedAfterMove = cancelInvalidWarbandRecruitments(
      faction,
      movedWarband,
      settlementList,
      state.turn,
      siegeList,
      events
    );
    factionMap.set(cmd.factionId, cleanedAfterMove.faction);
    warbandList[wbIdx] = cleanedAfterMove.warband;

    // Lift any siege whose besieger moved out of land adjacency or embarked, and refresh live blockades
    const prevSieges = [...siegeList];
    for (let si = siegeList.length - 1; si >= 0; si--) {
      const sg = siegeList[si]!;
      const target = settlementList.find((s) => s.id === sg.settlementId);
      if (!target) {
        siegeList.splice(si, 1);
        continue;
      }
      if (sg.besiegerWarbandId === movedWarband.id) {
        const movedTile = map.getTile(movedWarband.coord);
        if (
          movedWarband.embarked ||
          hexDistance(movedWarband.coord, target.coord) !== 1 ||
          !movedTile ||
          !isLandPassable(movedTile)
        ) {
          siegeList.splice(si, 1);
          events.push({
            turn: state.turn,
            kind: "SIEGE_LIFTED",
            message: `Siege of ${target.name} lifted as ${movedWarband.name} withdrew`
          });
          continue;
        }
      }
      siegeList[si] = {
        ...sg,
        coastalBlockaded: isSettlementCoastalBlockaded(
          map,
          target,
          sg.besiegerFactionId,
          warbandList
        )
      };
    }
    recordRemovedSieges(batchTracker, prevSieges, siegeList, cmd.factionId);

    if (resolved.blocked) {
      events.push({
        turn: state.turn,
        kind: "WARBAND_MOVE_BLOCKED",
        message: `${warband.name} halted at (${resolved.destination.q}, ${resolved.destination.r}) — route blocked`
      });
    } else {
      events.push({
        turn: state.turn,
        kind: "WARBAND_MOVED",
        message: `${warband.name} marched to (${resolved.destination.q}, ${resolved.destination.r})`
      });
    }
    return false;
  }

  if (cmd.type === "PROPOSE_TREATY") {
    if (batchTracker && cmd.factionId !== cmd.targetFactionId) {
      const rel = findRelation(m7.relations, cmd.factionId, cmd.targetFactionId);
      if (rel) {
        const pairKey = diplomacyPairKey(cmd.factionId, cmd.targetFactionId);
        if (cmd.treaty === "PEACE_TREATY" && rel.status !== "WAR") {
          const peaceBy = batchTracker.peaceSignedByPair.get(pairKey);
          if (peaceBy !== undefined && peaceBy !== cmd.factionId) {
            return false;
          }
        } else if (cmd.treaty !== "PEACE_TREATY" && rel.status === "WAR") {
          const warBy = batchTracker.warDeclaredByPair.get(pairKey);
          if (warBy !== undefined && warBy !== cmd.factionId) {
            return false;
          }
        } else if (cmd.treaty === "VASSALAGE") {
          const vcFrom = batchTracker.vassalageChangedByFaction.get(cmd.factionId);
          const vcTo = batchTracker.vassalageChangedByFaction.get(cmd.targetFactionId);
          if (
            ((vcFrom !== undefined && vcFrom !== cmd.factionId) ||
              (vcTo !== undefined && vcTo !== cmd.factionId)) &&
            (rel.vassalId !== null ||
              hasExistingOverlord(m7.relations, cmd.targetFactionId) ||
              hasExistingOverlord(m7.relations, cmd.factionId) ||
              hasAnyVassals(m7.relations, cmd.targetFactionId))
          ) {
            return false;
          }
        } else if (cmd.treaty !== "PEACE_TREATY") {
          const acceptedMap = batchTracker.acceptedTreatiesByPair.get(pairKey);
          if (acceptedMap) {
            const sameBy = acceptedMap.get(cmd.treaty);
            const allyBy =
              cmd.treaty === "NAP" || cmd.treaty === "DEFENSIVE_PACT"
                ? acceptedMap.get("ALLIANCE")
                : undefined;
            if (
              (sameBy !== undefined && sameBy !== cmd.factionId) ||
              (allyBy !== undefined && allyBy !== cmd.factionId)
            ) {
              return false;
            }
          }
        }
      }
    }
    const res = proposeTreaty(
      m7.relations,
      m7.proposals,
      cmd.factionId,
      cmd.targetFactionId,
      cmd.treaty,
      state.turn,
      events
    );
    m7.proposals = res.proposals;
    return false;
  }

  if (cmd.type === "RESPOND_TREATY") {
    const existingProp = m7.proposals.find((p) => p.id === cmd.proposalId);
    if (!existingProp && batchTracker) {
      const pruner = batchTracker.prunedProposals.get(cmd.proposalId);
      if (pruner !== undefined && pruner !== cmd.factionId) {
        return false;
      }
    }
    const prevProposals = m7.proposals;
    const prevSieges = [...siegeList];
    const res = respondToTreatyProposal(
      m7.relations,
      m7.proposals,
      cmd.factionId,
      cmd.proposalId,
      cmd.accept,
      state.turn,
      events
    );
    m7.relations = res.relations;
    m7.proposals = res.proposals;
    recordProposalPrunes(batchTracker, prevProposals, m7.proposals, cmd.factionId);
    if (cmd.accept && existingProp && batchTracker) {
      const pairKey = diplomacyPairKey(existingProp.fromFactionId, existingProp.toFactionId);
      if (existingProp.treaty === "PEACE_TREATY") {
        if (!batchTracker.peaceSignedByPair.has(pairKey)) {
          batchTracker.peaceSignedByPair.set(pairKey, cmd.factionId);
        }
      } else if (existingProp.treaty === "VASSALAGE") {
        batchTracker.vassalageChangedByFaction.set(existingProp.fromFactionId, cmd.factionId);
        batchTracker.vassalageChangedByFaction.set(existingProp.toFactionId, cmd.factionId);
        if (!batchTracker.vassalageAcceptedByPair.has(pairKey)) {
          batchTracker.vassalageAcceptedByPair.set(pairKey, cmd.factionId);
        }
      } else {
        let pairMap = batchTracker.acceptedTreatiesByPair.get(pairKey);
        if (!pairMap) {
          pairMap = new Map<ActiveTreatyKind, FactionId>();
          batchTracker.acceptedTreatiesByPair.set(pairKey, pairMap);
        }
        pairMap.set(existingProp.treaty, cmd.factionId);
      }
    }
    if (res.peaceSignedPair) {
      const [pa, pb] = res.peaceSignedPair;
      for (let i = siegeList.length - 1; i >= 0; i--) {
        const sg = siegeList[i]!;
        const target = settlementList.find((s) => s.id === sg.settlementId);
        if (!target) continue;
        const involvesPair =
          (sg.besiegerFactionId === pa && target.factionId === pb) ||
          (sg.besiegerFactionId === pb && target.factionId === pa);
        if (involvesPair) {
          siegeList.splice(i, 1);
          events.push({
            turn: state.turn,
            kind: "SIEGE_LIFTED",
            message: `Siege of ${target.name} lifted by peace treaty`
          });
        }
      }
      recordRemovedSieges(batchTracker, prevSieges, siegeList, cmd.factionId);
    }
    return false;
  }

  if (cmd.type === "DECLARE_WAR") {
    if (batchTracker && cmd.factionId !== cmd.targetFactionId) {
      const pairKey = diplomacyPairKey(cmd.factionId, cmd.targetFactionId);
      const peaceBy = batchTracker.peaceSignedByPair.get(pairKey);
      if (peaceBy !== undefined && peaceBy !== cmd.factionId) {
        return false;
      }
      if (areAtWar(m7.relations, cmd.factionId, cmd.targetFactionId)) {
        const declarer = batchTracker.warDeclaredByPair.get(pairKey);
        if (declarer !== undefined && declarer !== cmd.factionId) {
          return false;
        }
      }
    }
    const prevProposals = m7.proposals;
    const res = declareWar(
      m7.relations,
      m7.proposals,
      cmd.factionId,
      cmd.targetFactionId,
      state.turn,
      events,
      computeFactionDiplomacyBonuses(faction).treacheryPenaltyScalePct
    );
    m7.relations = res.relations;
    m7.proposals = res.proposals;
    if (res.treacheryRenownPenalty > 0) {
      factionMap.set(cmd.factionId, {
        ...faction,
        renown: assertSafeInt(faction.renown - res.treacheryRenownPenalty, "renown")
      });
    }
    if (batchTracker) {
      const primaryKey = diplomacyPairKey(cmd.factionId, cmd.targetFactionId);
      if (!batchTracker.warDeclaredByPair.has(primaryKey)) {
        batchTracker.warDeclaredByPair.set(primaryKey, cmd.factionId);
      }
      for (const allyId of res.alliesCalledToWar) {
        const allyKey = diplomacyPairKey(cmd.factionId, allyId);
        if (!batchTracker.warDeclaredByPair.has(allyKey)) {
          batchTracker.warDeclaredByPair.set(allyKey, cmd.factionId);
        }
      }
      recordProposalPrunes(batchTracker, prevProposals, m7.proposals, cmd.factionId);
    }
    return false;
  }

  if (cmd.type === "BREAK_TREATY") {
    if (batchTracker && cmd.factionId !== cmd.targetFactionId) {
      const pairKey = diplomacyPairKey(cmd.factionId, cmd.targetFactionId);
      if (areAtWar(m7.relations, cmd.factionId, cmd.targetFactionId)) {
        const declarer = batchTracker.warDeclaredByPair.get(pairKey);
        if (declarer !== undefined && declarer !== cmd.factionId) {
          return false;
        }
      }
      const brokenBy = batchTracker.brokenTreatiesByPair.get(pairKey)?.get(cmd.treaty);
      if (brokenBy !== undefined && brokenBy !== cmd.factionId) {
        return false;
      }
      if (cmd.treaty === "NAP" || cmd.treaty === "DEFENSIVE_PACT") {
        const rel = findRelation(m7.relations, cmd.factionId, cmd.targetFactionId);
        if (rel && !rel.treaties.includes(cmd.treaty)) {
          const allyBy = batchTracker.acceptedTreatiesByPair.get(pairKey)?.get("ALLIANCE");
          if (allyBy !== undefined && allyBy !== cmd.factionId) {
            return false;
          }
        }
      }
    }
    const res = breakTreaty(
      m7.relations,
      cmd.factionId,
      cmd.targetFactionId,
      cmd.treaty,
      state.turn,
      events,
      computeFactionDiplomacyBonuses(faction).treacheryPenaltyScalePct
    );
    m7.relations = res.relations;
    if (res.renownPenalty > 0) {
      factionMap.set(cmd.factionId, {
        ...faction,
        renown: assertSafeInt(faction.renown - res.renownPenalty, "renown")
      });
    }
    if (batchTracker) {
      const pairKey = diplomacyPairKey(cmd.factionId, cmd.targetFactionId);
      let pairMap = batchTracker.brokenTreatiesByPair.get(pairKey);
      if (!pairMap) {
        pairMap = new Map<BreakableTreatyKind, FactionId>();
        batchTracker.brokenTreatiesByPair.set(pairKey, pairMap);
      }
      pairMap.set(cmd.treaty, cmd.factionId);
    }
    return false;
  }

  if (cmd.type === "EXECUTE_COVERT_OP") {
    if (cmd.factionId === cmd.targetFactionId) {
      throw new Error("Cannot target your own faction with a covert operation");
    }
    if (!Object.hasOwn(COVERT_MISSION_SPECS, cmd.mission)) {
      throw new Error(`Unknown covert mission: ${String(cmd.mission)}`);
    }
    const targetFaction = factionMap.get(cmd.targetFactionId);
    if (!targetFaction) {
      throw new Error(`Unknown target faction: ${cmd.targetFactionId}`);
    }
    const sIdx = settlementList.findIndex((s) => s.id === cmd.targetSettlementId);
    const staleTarget = sIdx === -1 || settlementList[sIdx]!.factionId !== cmd.targetFactionId;
    if (sIdx === -1) {
      throw new Error(`Unknown settlement: ${cmd.targetSettlementId}`);
    }
    const readyTurn = getCovertCooldownReadyTurn(
      m7.covertCooldowns,
      cmd.factionId,
      cmd.targetFactionId
    );
    if (readyTurn > state.turn) {
      throw new Error(
        `Covert agents against ${targetFaction.name} are on cooldown until Turn ${readyTurn}`
      );
    }
    const spec = COVERT_MISSION_SPECS[cmd.mission];
    const covertBonuses = computeFactionCovertBonuses(faction);
    const effectiveCovertCost = computeEffectiveCovertCost(cmd.mission, faction);
    if (faction.treasury.silver < effectiveCovertCost) {
      const lostSilver = batchTracker?.silverPillagedByVictim.get(cmd.factionId) ?? 0;
      if (lostSilver > 0 && faction.treasury.silver + lostSilver >= effectiveCovertCost) {
        return false;
      }
      throw new Error(
        `Insufficient silver for ${spec.label}: need ${effectiveCovertCost}, have ${faction.treasury.silver}`
      );
    }

    let sowDiscordTarget: FactionId | undefined;
    if (cmd.mission === "SOW_DISCORD") {
      if (cmd.thirdFactionId !== undefined) {
        if (
          cmd.thirdFactionId === cmd.factionId ||
          cmd.thirdFactionId === cmd.targetFactionId ||
          !factionMap.has(cmd.thirdFactionId)
        ) {
          throw new Error(
            `Invalid thirdFactionId '${cmd.thirdFactionId}' for Sow Discord`
          );
        }
        sowDiscordTarget = cmd.thirdFactionId;
      } else {
        let bestPartner: FactionId | null = null;
        let bestTrust = -Infinity;
        for (const rel of m7.relations) {
          if (rel.factionA !== cmd.targetFactionId && rel.factionB !== cmd.targetFactionId) {
            continue;
          }
          const other = rel.factionA === cmd.targetFactionId ? rel.factionB : rel.factionA;
          if (other === cmd.factionId) continue;
          if (
            rel.trust > bestTrust ||
            (rel.trust === bestTrust && (bestPartner === null || other < bestPartner))
          ) {
            bestTrust = rel.trust;
            bestPartner = other;
          }
        }
        if (bestPartner === null) {
          throw new Error("Sow Discord requires at least one third-party faction");
        }
        sowDiscordTarget = bestPartner;
      }
    }

    const targetSettlement = settlementList[sIdx]!;
    const successPct = computeCovertSuccessPct(
      cmd.mission,
      faction.religion,
      covertBonuses.successBonusPct,
      targetSettlement.cohesion
    );
    const outcome = rollCovertOutcome(
      m7.rng,
      spec,
      staleTarget ? 0 : successPct,
      covertBonuses.detectionScalePct
    );

    let nextActor: FactionState = {
      ...faction,
      treasury: {
        ...faction.treasury,
        silver: faction.treasury.silver - effectiveCovertCost
      }
    };

    let summary = "";
    let intel: CovertOpReport["intel"] = undefined;

    if (outcome.succeeded) {
      if (cmd.mission === "GATHER_INTEL") {
        intel = {
          food: targetSettlement.food,
          cohesion: targetSettlement.cohesion,
          karls: targetSettlement.karls,
          thralls: targetSettlement.thralls,
          buildingCount: targetSettlement.buildings.length,
          treasurySilver: targetFaction.treasury.silver
        };
        if (map) {
          const tileIdx = map.getTileIndex(targetSettlement.coord.q, targetSettlement.coord.r);
          if (tileIdx >= 0) {
            const prev = exploredMap[cmd.factionId] ?? [];
            if (!prev.includes(tileIdx)) {
              exploredMap[cmd.factionId] = [...prev, tileIdx].sort((a, b) => a - b);
            }
          }
        }
        summary = `Agents gathered intel on ${targetSettlement.name} (${targetSettlement.food} Food, ${targetSettlement.cohesion} Cohesion, ${targetFaction.treasury.silver} Silver)`;
      } else if (cmd.mission === "SABOTAGE_STORES") {
        const burned = computeSabotageFoodBurn(targetSettlement.food);
        settlementList[sIdx] = {
          ...targetSettlement,
          food: Math.max(0, targetSettlement.food - burned)
        };
        summary = `Saboteurs burned ${burned} Food in ${targetSettlement.name}'s granaries`;
      } else if (cmd.mission === "SOW_DISCORD") {
        const discordTarget = sowDiscordTarget!;
        m7.relations = adjustDiplomaticTrust(
          m7.relations,
          cmd.targetFactionId,
          discordTarget,
          -20,
          state.turn
        );
        const thirdName = factionMap.get(discordTarget)?.name ?? discordTarget;
        summary = `Forged letters lowered trust (-20) between ${targetFaction.name} and ${thirdName}`;
      } else if (cmd.mission === "INCITE_UNREST") {
        const loss = computeInciteUnrestCohesionLoss(
          targetSettlement.karls,
          targetSettlement.thralls,
          targetFaction.religion.religiousUnrestTurns
        );
        settlementList[sIdx] = {
          ...targetSettlement,
          cohesion: Math.max(0, targetSettlement.cohesion - loss)
        };
        summary = `Agitators stirred unrest in ${targetSettlement.name} (-${loss} Cohesion)`;
      } else if (cmd.mission === "BRIBE_GATEKEEPER") {
        settlementList[sIdx] = {
          ...targetSettlement,
          gateSabotagedUntilTurn: state.turn + GATE_SABOTAGE_DURATION_TURNS
        };
        summary = `Bribed gate watchmen in ${targetSettlement.name} (-20% fortification defense for ${GATE_SABOTAGE_DURATION_TURNS} turns)`;
      }
      events.push({
        turn: state.turn,
        kind: "COVERT_OP_SUCCEEDED",
        message: `${faction.name}: ${summary}`
      });
    } else {
      summary = `${spec.label} against ${targetSettlement.name} failed`;
      events.push({
        turn: state.turn,
        kind: "COVERT_OP_FAILED",
        message: `${faction.name}: ${summary}`
      });
    }

    if (outcome.detected) {
      m7.relations = adjustDiplomaticTrust(
        m7.relations,
        cmd.factionId,
        cmd.targetFactionId,
        -18,
        state.turn
      );
      nextActor = {
        ...nextActor,
        renown: assertSafeInt(nextActor.renown - 4, "renown")
      };
      events.push({
        turn: state.turn,
        kind: "COVERT_OP_DETECTED",
        message: `${targetFaction.name} uncovered ${faction.name}'s agents (-18 Trust, -4 Renown)`
      });
    }

    factionMap.set(cmd.factionId, nextActor);
    m7.covertCooldowns = upsertCovertCooldown(
      m7.covertCooldowns,
      cmd.factionId,
      cmd.targetFactionId,
      state.turn + computeEffectiveCovertCooldown(faction)
    );
    const baseReportId = `cov-${state.turn}-${cmd.factionId}-${cmd.targetFactionId}-${cmd.mission}`;
    let reportId = baseReportId;
    if (m7.covertLog.some((r) => r.id === reportId)) {
      let seq = 2;
      while (m7.covertLog.some((r) => r.id === `${baseReportId}-${seq}`)) {
        seq += 1;
      }
      reportId = `${baseReportId}-${seq}`;
    }
    const report: CovertOpReport = {
      id: reportId,
      turn: state.turn,
      actorFactionId: cmd.factionId,
      targetFactionId: cmd.targetFactionId,
      targetSettlementId: targetSettlement.id,
      mission: cmd.mission,
      succeeded: outcome.succeeded,
      detected: outcome.detected,
      summary,
      ...(intel ? { intel } : {})
    };
    m7.covertLog = appendCovertReport(m7.covertLog, report);
    return false;
  }

  return false;
}

/**
 * Applies a single deterministic command within the current turn without advancing
 * the season (used for live single-player movement, construction & FoW exploration).
 */
function reorganiseStepCost(map: HexMap, from: AxialCoord, to: AxialCoord): number | null {
  const fromTile = map.getTile(from);
  const toTile = map.getTile(to);
  if (!fromTile || !toTile || !isLandPassable(toTile)) {
    return null;
  }
  if (axialEquals(from, to)) {
    return 0;
  }
  const dir = hexNeighbors(from).findIndex((c) => axialEquals(c, to));
  return dir === -1 ? null : computeStepCost(fromTile, toTile, dir as HexDirection, "land");
}

export function orderTurnCommands(commands: readonly GameCommand[]): GameCommand[] {
  return [...commands].sort((a, b) => compareCommands(a, b, new Map()));
}

function findOwnWarbandIndex(warbands: readonly Warband[], warbandId: string, factionId: FactionId): number {
  const idx = warbands.findIndex((w) => w.id === warbandId);
  if (idx === -1) {
    throw new Error(`Unknown warbandId: ${warbandId}`);
  }
  if (warbands[idx]!.factionId !== factionId) {
    throw new Error(`Faction ${factionId} does not own warband ${warbandId}`);
  }
  return idx;
}

function assertCanReorganise(warband: Warband, sieges: readonly SiegeState[]): void {
  if (warband.embarked) {
    throw new Error(`${warband.name} is at sea and cannot reorganise`);
  }
  if (warband.expedition) {
    throw new Error(`${warband.name} is on an expedition and cannot reorganise`);
  }
  if (warband.fieldDrill) {
    throw new Error(`${warband.name} is in Field Drill and cannot reorganise`);
  }
  if (sieges.some((s) => s.besiegerWarbandId === warband.id)) {
    throw new Error(`${warband.name} is besieging and cannot reorganise`);
  }
}

function partitionRegiments(
  warband: Warband,
  regimentIds: readonly string[]
): { moved: Regiment[]; kept: Regiment[] } {
  const ids = new Set(regimentIds);
  if (ids.size === 0 || ids.size !== regimentIds.length) {
    throw new Error("Select at least one regiment, each only once");
  }
  const moved = warband.regiments.filter((r) => ids.has(r.id));
  if (moved.length !== ids.size) {
    throw new Error(`Unknown regiment for warband ${warband.name}`);
  }
  return { moved, kept: warband.regiments.filter((r) => !ids.has(r.id)) };
}

export function applyCommand(
  state: GameState,
  command: GameCommand,
  customMap?: HexMap,
  allowOccupancyHalt = false,
  foundingSight: FoundingSight = state
): TurnResult {
  const map = resolveMap(state.mapId, customMap);
  const events: TurnEvent[] = [];
  const factionMap = new Map<string, FactionState>(
    state.factions.map((f) => [f.id, { ...f, treasury: { ...f.treasury } }])
  );
  const settlementList: Settlement[] = state.settlements.map((s) => ({ ...s }));
  const warbandList: Warband[] = state.warbands.map((w) => ({ ...w }));
  const voyageList: Voyage[] = [...state.voyages];
  const siegeList: SiegeState[] = state.sieges.map((s) => ({ ...s }));
  const delayedList: ScheduledConsequence[] = [...state.delayedConsequences];
  const land: LandContext = { villages: [...state.villages], ruins: [...state.ruins] };
  const m7: M7MutableContext = {
    relations: [...state.diplomaticRelations],
    proposals: [...state.diplomaticProposals],
    covertCooldowns: [...state.covertCooldowns],
    covertLog: [...state.covertLog],
    rng: Xoshiro128StarStar.fromState(state.prngState)
  };
  const exploredMap: Record<FactionId, readonly number[]> = { ...state.exploredByFaction };
  const renown = createRenownLedger(factionMap);

  const ownershipChanged = executeCommandInPlace(
    state,
    factionMap,
    settlementList,
    warbandList,
    voyageList,
    siegeList,
    delayedList,
    land,
    m7,
    exploredMap,
    command,
    map,
    events,
    allowOccupancyHalt,
    undefined,
    foundingSight
  );
  renown.mark(renownSourceOf(command));
  renown.flush(state.turn, events);

  const nextFactions = [...factionMap.values()].sort((a, b) => compareCodeUnits(a.id, b.id));
  settlementList.sort((a, b) => compareCodeUnits(a.id, b.id));
  warbandList.sort((a, b) => compareCodeUnits(a.id, b.id));
  voyageList.sort((a, b) => compareCodeUnits(a.id, b.id));
  siegeList.sort((a, b) => compareCodeUnits(a.id, b.id));
  delayedList.sort((a, b) => a.triggerTurn - b.triggerTurn || compareCodeUnits(a.id, b.id));

  const nextOwned = ownershipChanged
    ? rebuildOwnedSettlements(nextFactions, settlementList)
    : state.ownedSettlements;

  const draftNext: GameState = {
    ...state,
    prngState: m7.rng.state(),
    factions: nextFactions,
    settlements: settlementList,
    warbands: warbandList,
    voyages: voyageList,
    sieges: siegeList,
    villages: land.villages,
    ruins: land.ruins,
    delayedConsequences: delayedList,
    diplomaticRelations: m7.relations,
    diplomaticProposals: m7.proposals,
    covertCooldowns: m7.covertCooldowns,
    covertLog: m7.covertLog,
    ownedSettlements: nextOwned,
    exploredByFaction: exploredMap
  };

  if (ownershipChanged && map) {
    const refreshedExplored: Record<FactionId, readonly number[]> = {};
    for (const faction of nextFactions) {
      const observers = getFactionObservers(draftNext, map, faction.id);
      const prev = Object.hasOwn(exploredMap, faction.id) ? exploredMap[faction.id]! : [];
      refreshedExplored[faction.id] = computeFactionVisibility(map, prev, observers).exploredIndices;
    }
    const nextState: GameState = {
      ...draftNext,
      exploredByFaction: refreshedExplored
    };
    return {
      state: nextState,
      events,
      stateHash: computeStateHash(nextState)
    };
  }

  return {
    state: draftNext,
    events,
    stateHash: computeStateHash(draftNext)
  };
}

export interface ApplyTurnBatchOptions {
  readonly skipInvalidCommands?: boolean;
  readonly commandsOnly?: boolean;
  readonly onCommandSkipped?: (cmd: GameCommand) => void;
}

export function computeSiegeYieldModifiers(
  season: Season,
  map: HexMap | null,
  siegeList: readonly SiegeState[],
  settlementList: readonly Settlement[],
  warbandList: readonly Warband[],
  factionMap: ReadonlyMap<FactionId, FactionState>
): Map<string, SiegeYieldModifier> {
  const siegesBySettlement = new Map<string, SiegeYieldModifier>();
  for (const sg of siegeList) {
    const settlement = settlementList.find((s) => s.id === sg.settlementId);
    const besieger = warbandList.find((w) => w.id === sg.besiegerWarbandId);
    const besiegerTile = besieger && map ? map.getTile(besieger.coord) : undefined;
    if (
      !settlement ||
      !besieger ||
      settlement.factionId === sg.besiegerFactionId ||
      besieger.embarked ||
      hexDistance(besieger.coord, settlement.coord) !== 1 ||
      (map !== null && (!besiegerTile || !isLandPassable(besiegerTile)))
    ) {
      continue;
    }
    const coastalBlockaded = map
      ? isSettlementCoastalBlockaded(map, settlement, sg.besiegerFactionId, warbandList)
      : sg.coastalBlockaded;
    siegesBySettlement.set(
      settlement.id,
      getSiegeYieldModifier(
        settlement,
        { ...sg, coastalBlockaded },
        season,
        factionMap.get(settlement.factionId)
      )
    );
  }
  return siegesBySettlement;
}

function skippedEvent(turn: number, cmd: GameCommand, err: unknown): TurnEvent {
  return {
    turn,
    kind: "COMMAND_SKIPPED",
    message: `Skipped invalid command ${cmd.type} for ${cmd.factionId}: ${
      err instanceof Error ? err.message : String(err)
    }`
  };
}

function isValidWithoutRivals(
  state: GameState,
  cmd: GameCommand,
  commands: readonly GameCommand[],
  customMap: HexMap | undefined
): boolean {
  let valid = true;
  applyTurnBatch(
    state,
    { turn: state.turn, commands: commands.filter((c) => c.factionId === cmd.factionId) },
    customMap,
    {
      skipInvalidCommands: true,
      commandsOnly: true,
      onCommandSkipped: (skipped) => {
        if (skipped === cmd) valid = false;
      }
    }
  );
  return valid;
}

export function applyTurnBatch(
  state: GameState,
  batch: TurnBatch,
  customMap?: HexMap,
  options?: ApplyTurnBatchOptions
): TurnResult {
  if (batch.turn !== state.turn) {
    throw new Error(`Turn mismatch: expected turn ${state.turn}, received ${batch.turn}`);
  }

  const map = resolveMap(state.mapId, customMap);
  const events: TurnEvent[] = [];
  const factionMap = new Map<string, FactionState>(
    state.factions.map((f) => [f.id, { ...f, treasury: { ...f.treasury } }])
  );
  const settlementList: Settlement[] = state.settlements.map((s) => ({ ...s }));
  const warbandList: Warband[] = state.warbands.map((w) => ({ ...w }));
  const voyageList: Voyage[] = [...state.voyages];
  const siegeList: SiegeState[] = state.sieges.map((s) => ({ ...s }));
  const delayedList: ScheduledConsequence[] = [...state.delayedConsequences];
  const land: LandContext = { villages: [...state.villages], ruins: [...state.ruins] };
  const m7: M7MutableContext = {
    relations: [...state.diplomaticRelations],
    proposals: [...state.diplomaticProposals],
    covertCooldowns: [...state.covertCooldowns],
    covertLog: [...state.covertLog],
    rng: Xoshiro128StarStar.fromState(state.prngState)
  };
  const exploredMap: Record<FactionId, readonly number[]> = { ...state.exploredByFaction };

  const factionRank = turnFactionRank(
    state.factions.map((f) => f.id),
    state.turn
  );
  const sortedCommands = [...batch.commands].sort((a, b) => compareCommands(a, b, factionRank));
  let batchTracker = createBatchConflictTracker();
  const skipInvalidCommands = options?.skipInvalidCommands === true;
  let ownershipChanged = false;
  const renown = createRenownLedger(factionMap);
  for (const cmd of sortedCommands) {
    if (!skipInvalidCommands) {
      try {
        if (
          executeCommandInPlace(
            state,
            factionMap,
            settlementList,
            warbandList,
            voyageList,
            siegeList,
            delayedList,
            land,
            m7,
            exploredMap,
            cmd,
            map,
            events,
            true,
            batchTracker
          )
        ) {
          ownershipChanged = true;
        }
      } catch (err) {
        if (cmd.type !== "FOUND_SETTLEMENT" || !isValidWithoutRivals(state, cmd, sortedCommands, customMap)) {
          throw err;
        }
        options?.onCommandSkipped?.(cmd);
        events.push(skippedEvent(state.turn, cmd, err));
      }
      renown.mark(renownSourceOf(cmd));
      continue;
    }

    const snapFactions = new Map(factionMap);
    const snapSettlements = [...settlementList];
    const snapWarbands = [...warbandList];
    const snapVoyages = [...voyageList];
    const snapSieges = [...siegeList];
    const snapDelayed = [...delayedList];
    const snapVillages = [...land.villages];
    const snapRuins = [...land.ruins];
    const snapRelations = [...m7.relations];
    const snapProposals = [...m7.proposals];
    const snapCooldowns = [...m7.covertCooldowns];
    const snapCovertLog = [...m7.covertLog];
    const snapRngState = m7.rng.state();
    const snapExplored = { ...exploredMap };
    const snapEventsLen = events.length;
    const snapBatchTracker = cloneBatchConflictTracker(batchTracker);

    try {
      if (
        executeCommandInPlace(
          state,
          factionMap,
          settlementList,
          warbandList,
          voyageList,
          siegeList,
          delayedList,
          land,
          m7,
          exploredMap,
          cmd,
          map,
          events,
          true,
          batchTracker
        )
      ) {
        ownershipChanged = true;
      }
      if (events.length === snapEventsLen) options?.onCommandSkipped?.(cmd);
      renown.mark(renownSourceOf(cmd));
    } catch (err) {
      factionMap.clear();
      for (const [k, v] of snapFactions.entries()) factionMap.set(k, v);
      settlementList.length = 0;
      settlementList.push(...snapSettlements);
      warbandList.length = 0;
      warbandList.push(...snapWarbands);
      voyageList.length = 0;
      voyageList.push(...snapVoyages);
      siegeList.length = 0;
      siegeList.push(...snapSieges);
      delayedList.length = 0;
      delayedList.push(...snapDelayed);
      land.villages = snapVillages;
      land.ruins = snapRuins;
      m7.relations = snapRelations;
      m7.proposals = snapProposals;
      m7.covertCooldowns = snapCooldowns;
      m7.covertLog = snapCovertLog;
      m7.rng = Xoshiro128StarStar.fromState(snapRngState);
      for (const k of Object.keys(exploredMap)) {
        if (!Object.hasOwn(snapExplored, k)) {
          delete exploredMap[k];
        }
      }
      for (const [k, v] of Object.entries(snapExplored)) {
        exploredMap[k] = v;
      }
      events.length = snapEventsLen;
      batchTracker = snapBatchTracker;
      options?.onCommandSkipped?.(cmd);
      events.push(skippedEvent(state.turn, cmd, err));
    }
  }

  if (options?.commandsOnly === true) {
    const factions = [...factionMap.values()].sort((a, b) => compareCodeUnits(a.id, b.id));
    const commandsState: GameState = {
      ...state,
      prngState: m7.rng.state(),
      factions,
      settlements: settlementList,
      warbands: warbandList,
      voyages: voyageList,
      sieges: siegeList,
      villages: land.villages,
      ruins: land.ruins,
      delayedConsequences: delayedList,
      diplomaticRelations: m7.relations,
      diplomaticProposals: m7.proposals,
      covertCooldowns: m7.covertCooldowns,
      covertLog: m7.covertLog,
      ownedSettlements: ownershipChanged ? rebuildOwnedSettlements(factions, settlementList) : state.ownedSettlements,
      exploredByFaction: exploredMap
    };
    return { state: commandsState, events, stateHash: "" };
  }

  const rng = m7.rng;
  // Advance deterministic turn entropy once per resolved turn.
  rng.nextU32();

  const nextMonthIndex = (state.monthIndex + 1) % MONTHS_PER_YEAR;
  const nextSeasonIndex = seasonIndexForMonth(nextMonthIndex);
  const nextYear = nextMonthIndex === 0 ? state.year + 1 : state.year;
  const nextSeason = SEASONS[nextSeasonIndex]!;
  const resolvingMonthInSeason = monthInSeasonFor(state.monthIndex);
  const nextMonthInSeason = monthInSeasonFor(nextMonthIndex);
  const nextLabel = formatCalendarLabel(nextSeason, nextMonthInSeason, nextYear);

  applyWinterDisaster(state, factionMap, settlementList, warbandList, siegeList, events);

  const siegesBySettlement = computeSiegeYieldModifiers(
    state.season,
    map,
    siegeList,
    settlementList,
    warbandList,
    factionMap
  );

  // Resolve settlements, harvests, construction completions, winter attrition & seasonal MP
  const activeFactionIds = new Set<FactionId>(settlementList.map((s) => s.factionId));
  const activeTradeRelations = m7.relations.filter(
    (r) => activeFactionIds.has(r.factionA) && activeFactionIds.has(r.factionB)
  );
  const econResult = resolveEconomyAndSeasonTurn(
    state.turn,
    state.season,
    resolvingMonthInSeason,
    nextSeason,
    factionMap,
    settlementList,
    warbandList,
    events,
    siegesBySettlement,
    activeTradeRelations
  );

  renown.mark("HOLDINGS");
  const siegeResult = resolveSiegesForTurn(
    state.turn,
    state.season,
    resolvingMonthInSeason,
    map,
    econResult.settlements,
    econResult.warbands,
    siegeList,
    events,
    factionMap
  );
  if (siegeResult.ownershipChanged) {
    ownershipChanged = true;
  }

  renown.mark("CONQUEST");
  const experiencedWarbands = resolveWarbandExperienceTurn(
    state.turn,
    factionMap,
    siegeResult.settlements,
    siegeResult.warbands,
    events,
    resolvingMonthInSeason,
    siegeResult.sieges
  );

  const recruitResult = resolveRecruitmentForTurn(
    state.turn,
    factionMap,
    siegeResult.settlements,
    experiencedWarbands,
    events,
    nextSeason,
    siegeResult.sieges
  );

  const expeditionResult = resolveExpeditionsForTurn({
    turn: state.turn,
    season: state.season,
    map,
    factionMap,
    settlements: recruitResult.settlements,
    warbands: recruitResult.warbands,
    sieges: siegeResult.sieges,
    relations: m7.relations,
    exploredByFaction: exploredMap,
    rng: m7.rng,
    events
  });
  renown.mark("EXPEDITION");
  const voyageResult = resolveVoyagesForTurn({
    turn: state.turn,
    season: state.season,
    nextSeason,
    factionMap,
    settlements: expeditionResult.settlements,
    warbands: expeditionResult.warbands,
    voyages: voyageList,
    rng: m7.rng,
    events
  });
  renown.mark("VOYAGE");
  for (const raid of expeditionResult.raids) {
    autoDeclareWarIfNeeded(
      m7,
      factionMap,
      raid.factionId,
      raid.targetFactionId,
      state.turn,
      events,
      undefined
    );
  }

  const nextTurn = state.turn + 1;
  const mutableSettlements: Settlement[] = [...voyageResult.settlements];
  const remainingDelayed = resolveDelayedConsequencesForTurn(
    nextTurn,
    factionMap,
    mutableSettlements,
    delayedList,
    events
  );
  resolveReligionAndDilemmasForTurn(
    nextTurn,
    nextSeason,
    resolvingMonthInSeason,
    rng,
    factionMap,
    mutableSettlements,
    events
  );

  renown.mark("DILEMMA");
  // Resolve diplomatic turn updates: proposal expiration, truce expiration, trust drift, vassal tribute
  const silverByFaction = new Map<FactionId, number>();
  const dipBonusesByFaction = new Map<
    FactionId,
    ReturnType<typeof computeFactionDiplomacyBonuses>
  >();
  for (const [fId, f] of factionMap.entries()) {
    silverByFaction.set(fId, f.treasury.silver);
    dipBonusesByFaction.set(fId, computeFactionDiplomacyBonuses(f));
  }
  const dipTurn = resolveDiplomacyTurn(
    nextTurn,
    m7.relations,
    m7.proposals,
    silverByFaction,
    events,
    resolvingMonthInSeason,
    dipBonusesByFaction
  );
  m7.relations = dipTurn.relations;
  m7.proposals = dipTurn.proposals;
  for (const transfer of dipTurn.tributeTransfers) {
    const vassal = factionMap.get(transfer.fromId);
    const overlord = factionMap.get(transfer.toId);
    if (!vassal || !overlord || transfer.amount <= 0) continue;
    const paid = Math.min(vassal.treasury.silver, transfer.amount);
    if (paid <= 0) continue;
    factionMap.set(vassal.id, {
      ...vassal,
      treasury: {
        ...vassal.treasury,
        silver: assertSafeInt(vassal.treasury.silver - paid, "treasury.silver")
      }
    });
    factionMap.set(overlord.id, {
      ...overlord,
      treasury: {
        ...overlord.treasury,
        silver: assertSafeInt(overlord.treasury.silver + paid, "treasury.silver")
      }
    });
  }
  const tributeVillages = collectTribute(land.villages, factionMap, mutableSettlements, siegeResult.sieges);
  announceWinter(state.seed, nextYear, nextMonthIndex, nextTurn, events);
  renown.mark("OTHER");
  renown.flush(state.turn, events);
  const nextCovertCooldowns = pruneExpiredCovertCooldowns(m7.covertCooldowns, nextTurn);

  const nextFactions = [...factionMap.values()].sort((a, b) => compareCodeUnits(a.id, b.id));
  const nextSettlements = mutableSettlements.sort((a, b) => compareCodeUnits(a.id, b.id));
  const nextWarbands = voyageResult.warbands.sort((a, b) => compareCodeUnits(a.id, b.id));
  const nextVoyages = voyageResult.voyages.sort((a, b) => compareCodeUnits(a.id, b.id));
  const nextSieges = siegeResult.sieges.sort((a, b) => compareCodeUnits(a.id, b.id));
  const nextOwned = ownershipChanged
    ? rebuildOwnedSettlements(nextFactions, nextSettlements)
    : state.ownedSettlements;

  const leaderBefore = getCoalitionLeader(state);
  const leaderAfter = getCoalitionLeader({
    factions: nextFactions,
    settlements: nextSettlements,
    victoryRules: state.victoryRules
  });
  if (leaderBefore !== leaderAfter) {
    const nameOf = (id: FactionId) => nextFactions.find((f) => f.id === id)?.name ?? id;
    if (leaderBefore !== null) {
      events.push({
        turn: state.turn,
        kind: "COALITION_DISSOLVED",
        message: `The coalition against ${nameOf(leaderBefore)} dissolved`,
        factionId: leaderBefore
      });
    }
    if (leaderAfter !== null) {
      events.push({
        turn: state.turn,
        kind: "COALITION_FORMED",
        message: `A coalition forms against ${nameOf(leaderAfter)}`,
        factionId: leaderAfter
      });
    }
  }

  const victory =
    state.victory ??
    evaluateVictory({
      turn: state.turn,
      rules: state.victoryRules,
      factions: nextFactions,
      settlements: nextSettlements,
      relations: m7.relations
    });
  if (victory !== state.victory && victory !== null) {
    const winner = nextFactions.find((f) => f.id === victory.factionId)!;
    events.push({
      turn: state.turn,
      kind: "VICTORY_ACHIEVED",
      message: `${winner.name} wins the ${VICTORY_PATH_LABELS[victory.path]}`
    });
  }

  const draftNext: GameState = {
    ...state,
    turn: nextTurn,
    year: nextYear,
    monthIndex: nextMonthIndex,
    seasonIndex: nextSeasonIndex,
    season: nextSeason,
    prngState: rng.state(),
    factions: nextFactions,
    settlements: nextSettlements,
    warbands: nextWarbands,
    voyages: nextVoyages,
    sieges: nextSieges,
    villages: regrowVillages(tributeVillages),
    ruins: land.ruins,
    delayedConsequences: remainingDelayed,
    diplomaticRelations: m7.relations,
    diplomaticProposals: m7.proposals,
    covertCooldowns: nextCovertCooldowns,
    covertLog: m7.covertLog,
    ownedSettlements: nextOwned,
    exploredByFaction: exploredMap,
    victory
  };

  if (map) {
    const refreshedExplored: Record<FactionId, readonly number[]> = {};
    for (const faction of nextFactions) {
      const observers = getFactionObservers(draftNext, map, faction.id);
      const prev = Object.hasOwn(exploredMap, faction.id)
        ? exploredMap[faction.id]!
        : [];
      refreshedExplored[faction.id] = computeFactionVisibility(map, prev, observers).exploredIndices;
    }
    const nextState: GameState = {
      ...draftNext,
      exploredByFaction: refreshedExplored
    };
    events.push({
      turn: nextState.turn,
      kind: "MONTH_ADVANCED",
      message: nextLabel
    });
    return {
      state: nextState,
      events,
      stateHash: computeStateHash(nextState)
    };
  }

  events.push({
    turn: draftNext.turn,
    kind: "MONTH_ADVANCED",
    message: nextLabel
  });

  return {
    state: draftNext,
    events,
    stateHash: computeStateHash(draftNext)
  };
}
