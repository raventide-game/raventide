import { compareCodeUnits, hashString32 } from "../hash.js";
import { getMaxHallTier, MAX_RECRUIT_QUEUE } from "../systems/economy.js";
import {
  getFoundingBlock,
  getFoundingCost,
  getVillageActionBlock,
  VILLAGE_CONSTANTS,
  type Village,
  type VillageInteraction
} from "../systems/villages.js";
import { isSeaIced } from "../systems/winter.js";
import {
  axialEquals,
  HEX_DIRECTIONS,
  hexDistance,
  hexNeighbor,
  hexNeighbors,
  type AxialCoord,
  type HexDirection
} from "../hex/coords.js";
import { TsPathfinder } from "../hex/pathfinder.js";
import { computeStepCost, isLandPassable, isWaterTerrain } from "../hex/terrain.js";
import type { HexMap } from "../maps/grid.js";
import { Xoshiro128StarStar } from "../prng.js";
import { autoResolveLandBattle, computeBattleStrengths } from "../combat/autoResolve.js";
import { isAggressiveBot } from "../combat/deployment.js";
import type { LandBattleResult } from "../combat/types.js";
import { getCoalitionLeader } from "../systems/victory.js";
import {
  canExplore,
  computeEffectivePillageCooldown,
  listRaidOptions,
  computeSeaReach,
  getExpeditionRange
} from "../systems/expeditions.js";
import { computeVoyageProvisions, type VoyageDestination } from "../systems/voyages.js";
import { monthInSeasonFor } from "../state/calendar.js";
import { applyTurnBatch } from "../state/reducer.js";
import { turnFactionRank } from "../state/turnOrder.js";
import type {
  BotPersonality,
  FactionId,
  FactionState,
  GameCommand,
  GameState,
  IBotPlanner
} from "../state/types.js";
import {
  computeEffectiveCovertCost,
  COVERT_MISSION_SPECS,
  getCovertCooldownReadyTurn,
  type CovertMissionKind
} from "../systems/covert.js";
import {
  DILEMMA_BY_ID,
  type DilemmaEffectBundle,
  type DilemmaOptionSpec
} from "../systems/dilemmaCatalog.js";
import {
  declareWar,
  diplomacyPairKey,
  findRelation,
  hasAnyVassals,
  hasExistingOverlord,
  isHostileActionBlockedByTreaty,
  proposeTreaty,
  respondToTreatyProposal,
  type ActiveTreatyKind,
  type DiplomaticProposal,
  type DiplomaticRelation,
  type ProposalTreatyKind
} from "../systems/diplomacy.js";
import {
  BUILDING_SPECS,
  canAfford,
  computeArmyRecruitCost,
  computeEffectiveBuildingCost,
  computeEffectiveFeastCooldown,
  computeFeastCost,
  computeSeasonalWarbandMaxMp,
  computeSettlementCapacity,
  countPendingBuilds,
  getBuildingTrack,
  getRecruitmentLock,
  HALL_TIER_SPECS,
  type BuildingKind,
  type ConstructionTrack,
  type HallTier,
  type ResourceBundle,
  type Settlement
} from "../systems/economy.js";
import {
  getLordSkillUnlockBlock,
  LORD_RECRUIT_COST,
  type LordArchetype,
  type LordSkillId
} from "../systems/lords.js";
import {
  computeFactionExpeditionBonuses,
  computeFactionTrainingCap,
  computeFactionWarbandMpBonus,
  getRequiredPrereqCount,
  SCIENCE_SPECS,
  SCIENCE_TREE_BY_ID,
  TRADITION_SPECS,
  TRADITION_TREE_BY_ID,
  type ProgressionCol,
  type ScienceBranch,
  type ScienceId,
  type TraditionBranch,
  type TraditionId
} from "../systems/progression.js";
import {
  canBuildFaithBuilding,
  chooseFaithPathState,
  setCultFocusState,
  type ChosenFaithPath,
  type FactionReligionState,
  type FaithPath,
  type NorseCultFocus
} from "../systems/religion.js";
import {
  buildSiegeAssaultInput,
  buildSiegeSallyOutInput,
  computeEffectiveSiegeEquipmentCost,
  getEffectiveSiegeEquipmentMaxCount,
  previewSiegeAssaultOutcome,
  previewWarbandBattleOutcome,
  buildWarbandBattleInput,
  hasSiegeDefenders,
  SIEGE_EQUIPMENT_SPECS,
  type RationingPolicy,
  type SiegeState
} from "../systems/siege.js";
import {
  computeWarbandMaxMp,
  computeWarbandPower,
  getWarbandMovementMode,
  getWarbandStance,
  isScoutWarband,
  isWarbandStealthed,
  MAX_REGIMENTS_PER_WARBAND,
  REGIMENT_RECRUIT_SPECS,
  WARBAND_STANCE_SPECS,
  type RecruitableRegimentKind,
  type Warband,
  validateWarbandMove
} from "../systems/warbands.js";

export interface BotPersonalitySpec {
  readonly id: BotPersonality;
  readonly label: string;
  readonly summary: string;
}

export const BOT_PERSONALITY_SPECS: Readonly<Record<BotPersonality, BotPersonalitySpec>> = {
  BERSERKER_RAIDER: {
    id: "BERSERKER_RAIDER",
    label: "Berserker Raider",
    summary:
      "Aggressive sea-wolf favoring Odin and Thor, early wars, coastal pillaging, active sieges, and Axe/Metallurgy dominance."
  },
  CUNNING_OPPORTUNIST: {
    id: "CUNNING_OPPORTUNIST",
    label: "Cunning Opportunist",
    summary:
      "Scheming jarl devoted to Odin who undermines rivals with frequent covert ops, selective pacts, and opportunistic wars."
  },
  MERCHANT_JARL: {
    id: "MERCHANT_JARL",
    label: "Merchant Jarl",
    summary:
      "Prosperity-focused trader under Freyr who seeks Trade Pacts and Non-Aggression, develops harbors, and fights only defensively."
  },
  STEADFAST_BUILDER: {
    id: "STEADFAST_BUILDER",
    label: "Steadfast Builder",
    summary:
      "Fortress-minded steward prioritizing Hall upgrades, palisades, granaries, Engineering/Hearth trees, and defensive pacts."
  },
  FAITH_ZEALOT: {
    id: "FAITH_ZEALOT",
    label: "Faith Zealot",
    summary:
      "Uncompromising believer taking a fierce Christian or Norse stance, allying co-religionists and waging war on rival faiths."
  }
};

const CONSTRUCTION_TRACKS: readonly ConstructionTrack[] = ["CIVIL", "MILITARY"];
const RECRUIT_FOOD_FLOOR = 80;
const BOT_QUEUE_DEPTH = 2;
const BOT_EXPLORE_PCT = 20;
const BOT_WAR_GRACE_TURNS = 12;
const BOT_DUEL_WAR_GRACE_TURNS = 42;
const BOT_STEADFAST_MARCH_STRENGTH = 420;
const BOT_VOYAGE_PCT = 35;
const BOT_BOARD_PCT = 40;
const BOT_VOYAGE_SILVER_RESERVE = 60;
const BOT_VOYAGE_FOOD_RESERVE = 120;
const BOT_FEAST_FOOD_RESERVE = 150;
const BOT_FEAST_SILVER_RESERVE = 150;
const BOT_THRALL_SELL_KEEP = 10;
const BOT_THRALL_SELL_MAX = 4;
const BOT_VOYAGE_DESTINATION: Readonly<Record<BotPersonality, VoyageDestination>> = {
  BERSERKER_RAIDER: "FRANKISH_COAST",
  CUNNING_OPPORTUNIST: "UNKNOWN_WEST",
  MERCHANT_JARL: "EASTERN_RIVERS",
  STEADFAST_BUILDER: "IRISH_MONASTERIES",
  FAITH_ZEALOT: "IRISH_MONASTERIES"
};

interface PersonalityProfile {
  readonly traditionPriority: readonly TraditionBranch[];
  readonly sciencePriority: readonly ScienceBranch[];
  readonly preferredTraditionLane: ProgressionCol;
  readonly preferredScienceLane: ProgressionCol;
  readonly buildingPriority: readonly BuildingKind[];
  readonly hallUpgradePriority: boolean;
  readonly recruitOrder: readonly RecruitableRegimentKind[];
  readonly lordArchetype: LordArchetype;
  readonly lordSkillPriority: readonly LordSkillId[];
  readonly recruitSilverReserve: number;
  readonly covertMinSilver: number;
  readonly maxSimultaneousWars: number;
  readonly attackRatio: number;
}

const PERSONALITY_PROFILES: Readonly<Record<BotPersonality, PersonalityProfile>> = {
  BERSERKER_RAIDER: {
    traditionPriority: ["RAIDER", "HEARTH", "THING"],
    sciencePriority: ["WARCRAFT", "SEAFARING", "STEWARDSHIP"],
    preferredTraditionLane: 1,
    preferredScienceLane: 0,
    buildingPriority: [
      "TRAINING_YARD",
      "ARCHERY_RANGE",
      "IRON_MINE",
      "LUMBER_CAMP",
      "HOUSES",
      "STABLES",
      "PALISADE",
      "FARMSTEAD",
      "SHRINE",
      "GRANARY",
      "RUNESTONE"
    ],
    hallUpgradePriority: false,
    recruitOrder: [
      "SLEIPNIR_RIDERS",
      "BERSERKERS",
      "HUSKARLS",
      "VALKYRIE_GUARD",
      "HEAVY_CAVALRY",
      "SHIELDMAIDENS",
      "AXEMEN",
      "HUNTERS",
      "OUTRIDERS",
      "ARCHERS",
      "SPEARMEN",
      "HIRD_WARRIORS"
    ],
    lordArchetype: "WARLORD",
    lordSkillPriority: [
      "YELLOW_IRON_SINEW",
      "YELLOW_WAR_CRY",
      "YELLOW_SIEGE_BREAKER",
      "YELLOW_UNDYING_WILL",
      "YELLOW_CHAMPION",
      "RED_SHIELDWALL",
      "RED_HORSE_LORDS",
      "RED_WAR_DRUMS",
      "BLUE_ROUTE_MARCHER",
      "BLUE_MUSTER_MASTER"
    ],
    recruitSilverReserve: 0,
    covertMinSilver: 400,
    maxSimultaneousWars: 1,
    attackRatio: 1.0
  },
  CUNNING_OPPORTUNIST: {
    traditionPriority: ["THING", "RAIDER", "HEARTH"],
    sciencePriority: ["SEAFARING", "STEWARDSHIP", "WARCRAFT"],
    preferredTraditionLane: 2,
    preferredScienceLane: 2,
    buildingPriority: [
      "TRADING_POST",
      "RUNESTONE",
      "FARMSTEAD",
      "PALISADE",
      "STABLES",
      "HOUSES",
      "LUMBER_CAMP",
      "IRON_MINE",
      "GRANARY",
      "TRAINING_YARD",
      "ARCHERY_RANGE",
      "SHIPYARD"
    ],
    hallUpgradePriority: false,
    recruitOrder: [
      "HUNTERS",
      "SLEIPNIR_RIDERS",
      "HEAVY_CAVALRY",
      "OUTRIDERS",
      "SHIELDMAIDENS",
      "ARCHERS",
      "HUSKARLS",
      "SPEARMEN",
      "DRAKKAR_MARINES",
      "SHIP_CREW"
    ],
    lordArchetype: "RAIDER_CAPTAIN",
    lordSkillPriority: [
      "BLUE_ROUTE_MARCHER",
      "BLUE_MUSTER_MASTER",
      "BLUE_QUARTERMASTER",
      "BLUE_FIELD_MEDIC",
      "BLUE_EAGLE_EYES",
      "RED_FLETCHERS",
      "RED_HORSE_LORDS",
      "YELLOW_WAR_CRY"
    ],
    recruitSilverReserve: 60,
    covertMinSilver: 150,
    maxSimultaneousWars: 1,
    attackRatio: 1.3
  },
  MERCHANT_JARL: {
    traditionPriority: ["HEARTH", "THING", "RAIDER"],
    sciencePriority: ["SEAFARING", "STEWARDSHIP", "WARCRAFT"],
    preferredTraditionLane: 2,
    preferredScienceLane: 1,
    buildingPriority: [
      "TRADING_POST",
      "FARMSTEAD",
      "LUMBER_CAMP",
      "GRANARY",
      "THING_ASSEMBLY",
      "HOUSES",
      "PALISADE",
      "IRON_MINE",
      "WHARF",
      "TRAINING_YARD",
      "ARCHERY_RANGE",
      "SHIPYARD"
    ],
    hallUpgradePriority: false,
    recruitOrder: [
      "VALKYRIE_GUARD",
      "SHIELDMAIDENS",
      "DRAKKAR_MARINES",
      "HUNTERS",
      "SPEARMEN",
      "ARCHERS",
      "HUSKARLS",
      "AXEMEN",
      "SHIP_CREW"
    ],
    lordArchetype: "SEIDR_SKALD",
    lordSkillPriority: [
      "BLUE_ROUTE_MARCHER",
      "BLUE_QUARTERMASTER",
      "BLUE_FIELD_MEDIC",
      "BLUE_MUSTER_MASTER",
      "BLUE_EAGLE_EYES",
      "RED_SHIELDWALL",
      "RED_WAR_DRUMS"
    ],
    recruitSilverReserve: 100,
    covertMinSilver: 220,
    maxSimultaneousWars: 1,
    attackRatio: 1.3
  },
  STEADFAST_BUILDER: {
    traditionPriority: ["HEARTH", "THING", "RAIDER"],
    sciencePriority: ["WARCRAFT", "STEWARDSHIP", "SEAFARING"],
    preferredTraditionLane: 0,
    preferredScienceLane: 2,
    buildingPriority: [
      "PALISADE",
      "GRANARY",
      "FARMSTEAD",
      "TRAINING_YARD",
      "HOUSES",
      "ARCHERY_RANGE",
      "STABLES",
      "LUMBER_CAMP",
      "IRON_MINE",
      "RUNESTONE",
      "TRADING_POST"
    ],
    hallUpgradePriority: true,
    recruitOrder: [
      "VALKYRIE_GUARD",
      "HUSKARLS",
      "SHIELDMAIDENS",
      "HUNTERS",
      "HEAVY_CAVALRY",
      "SPEARMEN",
      "ARCHERS",
      "AXEMEN"
    ],
    lordArchetype: "SHIELDMAIDEN_CAPTAIN",
    lordSkillPriority: [
      "RED_SHIELDWALL",
      "RED_FLETCHERS",
      "RED_WAR_DRUMS",
      "RED_VETERAN_DRILL",
      "BLUE_FIELD_MEDIC",
      "BLUE_ROUTE_MARCHER",
      "YELLOW_UNDYING_WILL"
    ],
    recruitSilverReserve: 0,
    covertMinSilver: 220,
    maxSimultaneousWars: 1,
    attackRatio: 1.25
  },
  FAITH_ZEALOT: {
    traditionPriority: ["RAIDER", "THING", "HEARTH"],
    sciencePriority: ["WARCRAFT", "STEWARDSHIP", "SEAFARING"],
    preferredTraditionLane: 0,
    preferredScienceLane: 0,
    buildingPriority: [
      "TRAINING_YARD",
      "PALISADE",
      "FARMSTEAD",
      "GRANARY",
      "ARCHERY_RANGE",
      "HOUSES",
      "STABLES",
      "LUMBER_CAMP",
      "IRON_MINE",
      "SHRINE",
      "CHURCH"
    ],
    hallUpgradePriority: false,
    recruitOrder: [
      "VALKYRIE_GUARD",
      "BERSERKERS",
      "HUSKARLS",
      "SHIELDMAIDENS",
      "HEAVY_CAVALRY",
      "SPEARMEN",
      "ARCHERS"
    ],
    lordArchetype: "WARLORD",
    lordSkillPriority: [
      "YELLOW_IRON_SINEW",
      "YELLOW_WAR_CRY",
      "YELLOW_UNDYING_WILL",
      "YELLOW_CHAMPION",
      "RED_SHIELDWALL",
      "RED_WAR_DRUMS",
      "BLUE_ROUTE_MARCHER"
    ],
    recruitSilverReserve: 80,
    covertMinSilver: 100,
    maxSimultaneousWars: 1,
    attackRatio: 1.2
  }
};

interface MutableTreasury {
  timber: number;
  iron: number;
  stone: number;
  silver: number;
}

interface BatchShadow {
  relations: DiplomaticRelation[];
  proposals: DiplomaticProposal[];
  sieges: SiegeState[];
  readonly initialSiegeIds: ReadonlySet<string>;
  readonly pillagedSettlementIds: Set<string>;
  readonly targetedEnemySettlementIds: Set<string>;
  readonly silverByFaction: Map<FactionId, number>;
  readonly voyagedHoldIds: Set<string>;
  readonly targetedVillageIds: Set<string>;
  readonly engagedWarbandIds: Set<string>;
  readonly orderedWarbandIds: Set<string>;
  readonly fallenSettlementIds: Set<string>;
  readonly warbandCoords: Map<string, AxialCoord>;
  readonly faithByFaction: Map<FactionId, FaithPath>;
  futureWarPairs: Set<string>;
  futurePeacePairs: Set<string>;
  futureTargetedSettlementIds: Set<string>;
  futureLiftedSiegeIds: Set<string>;
}

const MAX_PATH_SEARCH_DISTANCE = 128;
const BOT_WEAK_PEACE_RATIO = 0.8;
const BOT_LEADER_WAR_BONUS_PCT = 30;
const BOT_LEADER_PEACE_RATIO = 0.5;
const BOT_LONG_WAR_AGE = 30;
const BOT_TRUCE_COOLDOWN_TURNS = 20;
const BOT_PROPOSAL_COOLDOWN_TURNS = 20;
const BOT_CUNNING_PEACE_WAR_AGE = 15;
const BOT_ASSAULT_EXTRA_RATIO = 0.2;
const BOT_ASSAULT_MIN_SIEGE_TURNS = 21;
const BOT_ASSAULT_CONTESTED_SIEGE_TURNS = 56;
const COVERT_DETECTION_RENOWN_RESERVE = 4;
const BOT_VILLAGE_MARCH_RADIUS = 9;
const BOT_MINOR_TARGET_PENALTY = 12;
const BOT_FOUNDING_SILVER_RESERVE = 800;
const BOT_FOUNDING_MAX_SETTLEMENTS = 4;

const BOT_TRIBUTE_AFTER_HOLDS = 1;
const BOT_REVEAL_SCORE = 10;
const BOT_CHAIN_SCORE = 5;

const BOT_TRIBUTE_TARGET: Readonly<Record<BotPersonality, number>> = {
  BERSERKER_RAIDER: 0,
  CUNNING_OPPORTUNIST: 3,
  MERCHANT_JARL: 3,
  STEADFAST_BUILDER: 3,
  FAITH_ZEALOT: 3
};

const BOT_VILLAGE_HOLD_TARGET: Readonly<Record<BotPersonality, number>> = {
  BERSERKER_RAIDER: 1,
  CUNNING_OPPORTUNIST: 1,
  MERCHANT_JARL: 3,
  STEADFAST_BUILDER: 4,
  FAITH_ZEALOT: 4
};

function wantsVillageSettlement(personality: BotPersonality, owned: readonly Settlement[]): boolean {
  const held = owned.filter((s) => s.kind === "VILLAGE").length;
  return held < BOT_VILLAGE_HOLD_TARGET[personality];
}

function chooseVillageAction(
  personality: BotPersonality,
  village: Village,
  owned: readonly Settlement[],
  tributaries: number,
  rng: Xoshiro128StarStar
): VillageInteraction {
  if (
    village.tributaryOf === undefined &&
    tributaries < BOT_TRIBUTE_TARGET[personality] &&
    owned.filter((s) => s.kind === "VILLAGE").length >= BOT_TRIBUTE_AFTER_HOLDS
  ) {
    return "TRIBUTE";
  }
  if (wantsVillageSettlement(personality, owned)) return "CAPTURE";
  if (personality === "BERSERKER_RAIDER") {
    return village.population < VILLAGE_CONSTANTS.raidPopulationLoss * 2 || rng.nextInt(100) < 10
      ? "RAZE"
      : "RAID";
  }
  return personality === "FAITH_ZEALOT" ? "RAZE" : "RAID";
}

function createBotTurnRng(seed: number, turn: number, factionId: FactionId): Xoshiro128StarStar {
  const fHash = hashString32(factionId);
  const turnMix = Math.imul(turn >>> 0, 2654435761) >>> 0;
  const combined =
    (BigInt(seed >>> 0) << 32n) ^
    BigInt(turnMix) ^
    (BigInt(fHash) << 16n) ^
    BigInt(fHash ^ 0x9e3779b9);
  return Xoshiro128StarStar.fromSeed(combined);
}

function resolveBotPersonality(faction: FactionState): BotPersonality {
  return faction.botPersonality ?? "STEADFAST_BUILDER";
}

function matchChoiceHash(seed: number, factionId: FactionId): number {
  return hashString32(`${seed}:${factionId}`);
}

function getDesiredFaithPath(personality: BotPersonality, factionId: FactionId, seed: number): ChosenFaithPath {
  switch (personality) {
    case "BERSERKER_RAIDER":
      return "RESIST_NORSE";
    case "CUNNING_OPPORTUNIST":
      return (matchChoiceHash(seed, factionId) & 3) === 0 ? "CHRISTIAN" : "SYNCRETIC";
    case "MERCHANT_JARL":
      return "SYNCRETIC";
    case "STEADFAST_BUILDER":
      return (matchChoiceHash(seed, factionId) & 1) === 0 ? "CHRISTIAN" : "SYNCRETIC";
    case "FAITH_ZEALOT":
      return (matchChoiceHash(seed, factionId) & 1) === 0 ? "CHRISTIAN" : "RESIST_NORSE";
  }
}

function getDesiredCultFocus(
  personality: BotPersonality,
  factionId: FactionId,
  desiredFaith: ChosenFaithPath,
  seed: number
): Exclude<NorseCultFocus, "NONE"> {
  switch (personality) {
    case "BERSERKER_RAIDER":
      return (matchChoiceHash(seed, factionId) & 3) === 0 ? "ODIN" : "THOR";
    case "CUNNING_OPPORTUNIST":
      return "ODIN";
    case "MERCHANT_JARL":
      return "FREYR";
    case "STEADFAST_BUILDER":
      return (matchChoiceHash(seed, factionId) & 1) === 0 ? "THOR" : "FREYR";
    case "FAITH_ZEALOT":
      return desiredFaith === "RESIST_NORSE" ? "THOR" : "ODIN";
  }
}

function createBatchShadow(state: GameState): BatchShadow {
  const silverByFaction = new Map<FactionId, number>();
  const faithByFaction = new Map<FactionId, FaithPath>();
  for (const f of state.factions) {
    silverByFaction.set(f.id, f.treasury.silver);
    faithByFaction.set(f.id, f.religion.faithPath);
  }
  const warbandCoords = new Map<string, AxialCoord>();
  for (const w of state.warbands) {
    warbandCoords.set(w.id, { q: w.coord.q, r: w.coord.r });
  }
  return {
    relations: [...state.diplomaticRelations],
    proposals: [...state.diplomaticProposals],
    sieges: [...state.sieges],
    initialSiegeIds: new Set(state.sieges.map((s) => s.id)),
    pillagedSettlementIds: new Set<string>(),
    targetedEnemySettlementIds: new Set<string>(),
    silverByFaction,
    voyagedHoldIds: new Set<string>(),
    engagedWarbandIds: new Set<string>(),
    orderedWarbandIds: new Set<string>(),
    fallenSettlementIds: new Set<string>(),
    targetedVillageIds: new Set<string>(),
    warbandCoords,
    faithByFaction,
    futureWarPairs: new Set<string>(),
    futurePeacePairs: new Set<string>(),
    futureTargetedSettlementIds: new Set<string>(),
    futureLiftedSiegeIds: new Set<string>()
  };
}

function queuedBattleWarbandIds(state: GameState, cmd: GameCommand): string[] {
  if (cmd.type === "ATTACK_WARBAND") return [cmd.attackerWarbandId, cmd.defenderWarbandId];
  if (cmd.type === "APPLY_WARBAND_BATTLE") {
    const att = state.warbands.find((w) => w.id === cmd.attackerWarbandId);
    const def = state.warbands.find((w) => w.id === cmd.defenderWarbandId);
    return att?.factionId === cmd.factionId && def && def.factionId !== cmd.factionId ? [att.id, def.id] : [];
  }
  if (cmd.type !== "RESOLVE_SIEGE_ASSAULT") return [];
  const siege = state.sieges.find((sg) => sg.id === cmd.siegeId);
  const hold = state.settlements.find((s) => s.id === siege?.settlementId);
  if (!siege || !hold) return [];
  if ((cmd.isSallyOut ? hold.factionId : siege.besiegerFactionId) !== cmd.factionId) return [];
  return [siege.besiegerWarbandId, ...holdGarrison(state, hold).map((w) => w.id)];
}

function applyReplayedOrders(
  shadow: BatchShadow,
  state: GameState,
  map: HexMap,
  commands: readonly GameCommand[]
): void {
  const skipped = new Set<GameCommand>();
  const replay = applyTurnBatch(state, { turn: state.turn, commands }, map, {
    skipInvalidCommands: true,
    commandsOnly: true,
    onCommandSkipped: (cmd) => skipped.add(cmd)
  }).state;
  for (const cmd of commands) {
    if (skipped.has(cmd)) continue;
    if ("warbandId" in cmd) shadow.orderedWarbandIds.add(cmd.warbandId);
    for (const id of queuedBattleWarbandIds(state, cmd)) shadow.engagedWarbandIds.add(id);
  }
  shadow.relations = [...replay.diplomaticRelations];
  shadow.proposals = [...replay.diplomaticProposals];
  shadow.sieges = [...replay.sieges];
  for (const f of replay.factions) {
    shadow.silverByFaction.set(f.id, f.treasury.silver);
    shadow.faithByFaction.set(f.id, f.religion.faithPath);
  }
  for (const w of replay.warbands) shadow.warbandCoords.set(w.id, w.coord);
  for (const sg of replay.sieges) {
    if (!shadow.initialSiegeIds.has(sg.id)) shadow.targetedEnemySettlementIds.add(sg.settlementId);
  }
  for (const s of replay.settlements) {
    if (s.lastPillagedTurn === state.turn) {
      shadow.pillagedSettlementIds.add(s.id);
      shadow.targetedEnemySettlementIds.add(s.id);
    }
    if (state.settlements.some((before) => before.id === s.id && before.factionId !== s.factionId)) {
      shadow.fallenSettlementIds.add(s.id);
      shadow.targetedEnemySettlementIds.add(s.id);
    }
  }
}

function siegeRatio(state: GameState, map: HexMap, siege: SiegeState): number {
  try {
    const strengths = computeBattleStrengths(buildSiegeAssaultInput(state, siege, map, "SHIELD_WALL", "SHIELD_WALL"));
    return strengths.attacker / strengths.defender;
  } catch {
    return hasSiegeDefenders(state, siege) ? 0 : Infinity;
  }
}

function populateFuturePreQueuedConflicts(
  shadow: BatchShadow,
  state: GameState,
  preQueuedCommands: readonly GameCommand[],
  currentFactionId: FactionId,
  factionRank: ReadonlyMap<FactionId, number>
): void {
  shadow.futureWarPairs = new Set<string>();
  shadow.futurePeacePairs = new Set<string>();
  shadow.futureTargetedSettlementIds = new Set<string>();
  shadow.futureLiftedSiegeIds = new Set<string>();

  for (const cmd of preQueuedCommands) {
    if ((factionRank.get(cmd.factionId) ?? 0) <= (factionRank.get(currentFactionId) ?? 0)) continue;
    if (cmd.type === "DECLARE_WAR" && cmd.factionId !== cmd.targetFactionId) {
      shadow.futureWarPairs.add(diplomacyPairKey(cmd.factionId, cmd.targetFactionId));
    } else if (cmd.type === "RESPOND_TREATY" && cmd.accept) {
      const prop = state.diplomaticProposals.find((p) => p.id === cmd.proposalId);
      if (prop && prop.treaty === "PEACE_TREATY") {
        const pairKey = diplomacyPairKey(prop.fromFactionId, prop.toFactionId);
        shadow.futurePeacePairs.add(pairKey);
        for (const sg of shadow.sieges) {
          const target = state.settlements.find((s) => s.id === sg.settlementId);
          if (!target) continue;
          if (
            (sg.besiegerFactionId === prop.fromFactionId &&
              target.factionId === prop.toFactionId) ||
            (sg.besiegerFactionId === prop.toFactionId &&
              target.factionId === prop.fromFactionId)
          ) {
            shadow.futureLiftedSiegeIds.add(sg.id);
          }
        }
      }
    } else if (cmd.type === "START_SIEGE" || cmd.type === "PILLAGE_SETTLEMENT") {
      shadow.futureTargetedSettlementIds.add(cmd.settlementId);
      const target = state.settlements.find((s) => s.id === cmd.settlementId);
      if (target && target.factionId !== cmd.factionId) {
        shadow.futureWarPairs.add(diplomacyPairKey(cmd.factionId, target.factionId));
      }
    } else if (cmd.type === "LIFT_SIEGE") {
      shadow.futureLiftedSiegeIds.add(cmd.siegeId);
    }
  }
}

function holdGarrison(state: GameState, hold: Settlement): readonly Warband[] {
  return state.warbands.filter((w) => w.factionId === hold.factionId && !w.embarked && axialEquals(w.coord, hold.coord));
}

function minSiegeTurns(state: GameState): number {
  const full = state.settlements.filter((s) => s.kind === undefined);
  return new Set(full.map((s) => s.factionId)).size < full.length
    ? BOT_ASSAULT_CONTESTED_SIEGE_TURNS
    : BOT_ASSAULT_MIN_SIEGE_TURNS;
}

function isMilitaryPact(treaty: ProposalTreatyKind): boolean {
  return treaty === "NAP" || treaty === "DEFENSIVE_PACT" || treaty === "ALLIANCE";
}

function isRefusedInDuel(treaty: ProposalTreatyKind): boolean {
  return isMilitaryPact(treaty) || treaty === "VASSALAGE";
}

function computeFactionStrengths(state: GameState): Map<FactionId, number> {
  const strengths = new Map<FactionId, number>();
  for (const f of state.factions) {
    strengths.set(f.id, 0);
  }
  for (const w of state.warbands) {
    strengths.set(w.factionId, (strengths.get(w.factionId) ?? 0) + computeWarbandPower(w));
  }
  for (const s of state.settlements) {
    const holdPower = s.kind ? 0 : 100 + s.hallTier * 30 + s.buildings.length * 10;
    strengths.set(s.factionId, (strengths.get(s.factionId) ?? 0) + holdPower);
  }
  return strengths;
}

function isFaithRival(a: FaithPath, b: FaithPath): boolean {
  if (a === "CHRISTIAN") {
    return b === "RESIST_NORSE" || b === "NORSE_TRADITIONAL";
  }
  if (a === "RESIST_NORSE") {
    return b === "CHRISTIAN" || b === "SYNCRETIC";
  }
  return false;
}

function isSameFaithCamp(a: FaithPath, b: FaithPath): boolean {
  if (a === "CHRISTIAN") return b === "CHRISTIAN";
  if (a === "RESIST_NORSE" || a === "NORSE_TRADITIONAL") {
    return b === "RESIST_NORSE" || b === "NORSE_TRADITIONAL";
  }
  return a === b;
}

function subtractCost(treasury: MutableTreasury, cost: ResourceBundle): void {
  treasury.timber -= cost.timber;
  treasury.iron -= cost.iron;
  treasury.stone -= cost.stone;
  treasury.silver -= cost.silver;
}

function canProposeTreatyNow(
  relations: readonly DiplomaticRelation[],
  proposals: readonly DiplomaticProposal[],
  fromId: FactionId,
  toId: FactionId,
  treaty: ProposalTreatyKind
): boolean {
  if (fromId === toId) return false;
  const rel = findRelation(relations, fromId, toId);
  if (!rel) return false;
  if (
    proposals.some(
      (p) => p.fromFactionId === fromId && p.toFactionId === toId && p.treaty === treaty
    )
  ) {
    return false;
  }
  if (treaty === "PEACE_TREATY") {
    return rel.status === "WAR";
  }
  if (rel.status === "WAR") return false;
  if (treaty === "VASSALAGE") {
    return (
      rel.vassalId === null &&
      !hasExistingOverlord(relations, toId) &&
      !hasExistingOverlord(relations, fromId) &&
      !hasAnyVassals(relations, toId)
    );
  }
  if (rel.treaties.includes(treaty)) return false;
  if ((treaty === "NAP" || treaty === "DEFENSIVE_PACT") && rel.treaties.includes("ALLIANCE")) {
    return false;
  }
  return true;
}

function canAcceptProposalNow(
  relations: readonly DiplomaticRelation[],
  proposal: DiplomaticProposal,
  responderId: FactionId
): boolean {
  const rel = findRelation(relations, proposal.fromFactionId, proposal.toFactionId);
  if (!rel) return false;
  if (proposal.treaty === "PEACE_TREATY") {
    return rel.status === "WAR";
  }
  if (rel.status === "WAR") return false;
  if (proposal.treaty === "VASSALAGE") {
    return (
      rel.vassalId === null &&
      !hasExistingOverlord(relations, responderId) &&
      !hasExistingOverlord(relations, proposal.fromFactionId) &&
      !hasAnyVassals(relations, responderId)
    );
  }
  const activeTreaty: ActiveTreatyKind = proposal.treaty;
  if (rel.treaties.includes(activeTreaty)) return false;
  if (
    (activeTreaty === "NAP" || activeTreaty === "DEFENSIVE_PACT") &&
    rel.treaties.includes("ALLIANCE")
  ) {
    return false;
  }
  return true;
}

function nearestSettlementDistanceBetween(
  settlementsA: readonly Settlement[],
  settlementsB: readonly Settlement[]
): number {
  let best = 999;
  for (const a of settlementsA) {
    for (const b of settlementsB) {
      const d = hexDistance(a.coord, b.coord);
      if (d < best) best = d;
    }
  }
  return best;
}

function scoreDilemmaEffects(
  effects: DilemmaEffectBundle,
  personality: BotPersonality,
  desiredFaith: ChosenFaithPath,
  weightScale: number
): number {
  let score = 0;
  const food = effects.food ?? 0;
  const silver = effects.silver ?? 0;
  const timber = effects.timber ?? 0;
  const iron = effects.iron ?? 0;
  const stone = effects.stone ?? 0;
  const renown = effects.renown ?? 0;
  const research = effects.research ?? 0;
  const karls = effects.karls ?? 0;
  const thralls = effects.thralls ?? 0;
  const refugees = effects.refugees ?? 0;
  const cohesion = effects.cohesion ?? 0;
  const casualties = effects.garrisonCasualties ?? 0;
  const cStanding = effects.christianStanding ?? 0;
  const nStanding = effects.norseStanding ?? 0;

  switch (personality) {
    case "BERSERKER_RAIDER":
      score +=
        renown * 5 +
        iron * 3 +
        silver * 1.5 +
        timber * 1 +
        food * 1 +
        thralls * 1.2 +
        nStanding * 2 +
        cohesion * 1 -
        casualties * 1;
      break;
    case "CUNNING_OPPORTUNIST":
      score +=
        silver * 3 +
        research * 3 +
        renown * 2 +
        iron * 1.5 +
        food * 1.2 +
        cohesion * 2 -
        casualties * 2;
      break;
    case "MERCHANT_JARL":
      score +=
        silver * 3.5 +
        food * 2 +
        cohesion * 3 +
        research * 2 +
        timber * 1.5 +
        karls * 1.5 +
        refugees * 0.8 +
        renown * 1.2 -
        casualties * 4;
      break;
    case "STEADFAST_BUILDER":
      score +=
        timber * 3 +
        stone * 3 +
        food * 2.5 +
        cohesion * 3.5 +
        karls * 2 +
        research * 2 +
        silver * 1.5 +
        renown * 1.5 -
        casualties * 4;
      break;
    case "FAITH_ZEALOT": {
      const standingScore = desiredFaith === "CHRISTIAN" ? cStanding * 5 - nStanding : nStanding * 5 - cStanding;
      const bonusAxis = desiredFaith === "CHRISTIAN" ? research * 3 : iron * 2 + renown * 2;
      score +=
        standingScore +
        bonusAxis +
        renown * 3 +
        cohesion * 2.5 +
        silver * 1.2 +
        food * 1.5 -
        casualties * 2;
      break;
    }
  }
  return score * weightScale;
}

function chooseDilemmaOption(
  dilemmaId: string,
  options: readonly DilemmaOptionSpec[],
  personality: BotPersonality,
  desiredFaith: ChosenFaithPath,
  religion: FactionReligionState,
  remainingSilver: number
): DilemmaOptionSpec | null {
  if (dilemmaId === "CHRISTIAN_ARRIVAL") {
    const targetOptId =
      desiredFaith === "CHRISTIAN"
        ? "CONVERT"
        : desiredFaith === "RESIST_NORSE"
          ? "RESIST"
          : "SYNCRETIC";
    const match = options.find((o) => o.id === targetOptId);
    if (
      match &&
      religion.christianArrivalTriggered &&
      religion.faithPath === "NORSE_TRADITIONAL" &&
      (match.costSilver === undefined || remainingSilver >= match.costSilver)
    ) {
      return match;
    }
  }

  let bestOpt: DilemmaOptionSpec | null = null;
  let bestScore = -Infinity;

  for (const opt of options) {
    if (opt.requiresNonChristian && religion.faithPath === "CHRISTIAN") {
      continue;
    }
    if (opt.costSilver !== undefined && remainingSilver < opt.costSilver) {
      continue;
    }
    if (
      opt.immediate.setFaithPath &&
      (!religion.christianArrivalTriggered || religion.faithPath !== "NORSE_TRADITIONAL")
    ) {
      continue;
    }

    let score = scoreDilemmaEffects(opt.immediate, personality, desiredFaith, 1);
    if (opt.delayed) {
      for (const delayed of opt.delayed) {
        score += scoreDilemmaEffects(delayed.effects, personality, desiredFaith, 0.5);
      }
    }
    if (opt.reveal) score += BOT_REVEAL_SCORE;
    if (opt.followUp) score += BOT_CHAIN_SCORE;
    if (opt.immediate.setFaithPath === desiredFaith) {
      score += 500;
    }
    if (score > bestScore) {
      bestScore = score;
      bestOpt = opt;
    }
  }

  return bestOpt;
}

function findNeighborDirection(from: AxialCoord, to: AxialCoord): HexDirection | null {
  const dq = to.q - from.q;
  const dr = to.r - from.r;
  for (let d = 0; d < 6; d++) {
    const delta = HEX_DIRECTIONS[d]!;
    if (delta.q === dq && delta.r === dr) {
      return d as HexDirection;
    }
  }
  return null;
}

function hasUnchartedSea(state: GameState, map: HexMap, wb: Warband): boolean {
  const faction = state.factions.find((f) => f.id === wb.factionId);
  if (!faction || !canExplore(state, map, wb)) return false;
  const explored = new Set(state.exploredByFaction[wb.factionId] ?? []);
  return computeSeaReach(map, wb.coord, getExpeditionRange(faction, state.season)).some(
    (node) => !explored.has(map.getTileIndex(node.coord.q, node.coord.r))
  );
}

export class TsBotPlanner implements IBotPlanner {
  readonly backend = "ts" as const;
  private readonly pathfinder = new TsPathfinder();

  planFactionTurn(state: GameState, map: HexMap, factionId: FactionId): readonly GameCommand[] {
    const faction = state.factions.find((f) => f.id === factionId);
    if (!faction || faction.isHuman) {
      return [];
    }
    const shadow = createBatchShadow(state);
    const strengths = computeFactionStrengths(state);
    return this.planSingleBotTurn(state, map, faction, shadow, strengths, []);
  }

  planAllBotsTurn(
    state: GameState,
    map: HexMap,
    queuedCommands?: readonly GameCommand[]
  ): readonly GameCommand[] {
    const preQueuedCommands = queuedCommands?.filter((c) => state.factions.some((f) => f.id === c.factionId));
    const botFactions = state.factions
      .filter((f) => !f.isHuman)
      .sort((a, b) => compareCodeUnits(a.id, b.id));
    if (botFactions.length === 0) {
      return [];
    }

    const shadow = createBatchShadow(state);
    const strengths = computeFactionStrengths(state);
    const allCommands: GameCommand[] = [];
    const preQueuedByFaction = new Map<FactionId, GameCommand[]>();
    if (preQueuedCommands && preQueuedCommands.length > 0) {
      for (const cmd of preQueuedCommands) {
        let list = preQueuedByFaction.get(cmd.factionId);
        if (!list) {
          list = [];
          preQueuedByFaction.set(cmd.factionId, list);
        }
        list.push(cmd);
      }
    }

    const botById = new Map<FactionId, FactionState>(botFactions.map((f) => [f.id, f]));
    const factionRank = turnFactionRank(
      state.factions.map((f) => f.id),
      state.turn
    );
    const orderedIds = Array.from(
      new Set<FactionId>([...botById.keys(), ...preQueuedByFaction.keys()])
    ).sort((a, b) => (factionRank.get(a) ?? 0) - (factionRank.get(b) ?? 0));

    const earlierCommands: GameCommand[] = [];
    let queuedEarlier = false;
    for (const fId of orderedIds) {
      const preList = preQueuedByFaction.get(fId);
      if (preList) {
        earlierCommands.push(...preList);
        queuedEarlier = true;
      }
      const botFaction = botById.get(fId);
      if (botFaction) {
        if (queuedEarlier) {
          applyReplayedOrders(shadow, state, map, earlierCommands);
        }
        if (preQueuedCommands && preQueuedCommands.length > 0) {
          populateFuturePreQueuedConflicts(shadow, state, preQueuedCommands, fId, factionRank);
        }
        const rank = factionRank.get(fId) ?? 0;
        const lent = new Set<string>();
        for (const cmd of preQueuedCommands ?? []) {
          if (cmd.type === "ATTACK_WARBAND" || (factionRank.get(cmd.factionId) ?? 0) <= rank) continue;
          for (const id of queuedBattleWarbandIds(state, cmd)) {
            if (!shadow.engagedWarbandIds.has(id)) lent.add(id);
          }
        }
        for (const id of lent) shadow.engagedWarbandIds.add(id);
        const cmds = this.planSingleBotTurn(state, map, botFaction, shadow, strengths, earlierCommands);
        for (const id of lent) shadow.engagedWarbandIds.delete(id);
        for (const cmd of cmds) {
          allCommands.push(cmd);
          earlierCommands.push(cmd);
          if ("warbandId" in cmd) shadow.orderedWarbandIds.add(cmd.warbandId);
        }
      }
    }

    return allCommands;
  }

  private planSingleBotTurn(
    state: GameState,
    map: HexMap,
    faction: FactionState,
    shadow: BatchShadow,
    strengths: ReadonlyMap<FactionId, number>,
    earlierCommands: readonly GameCommand[]
  ): readonly GameCommand[] {
    const factionId = faction.id;
    const personality = resolveBotPersonality(faction);
    const profile = PERSONALITY_PROFILES[personality];
    const rng = createBotTurnRng(state.seed, state.turn, factionId);

    const desiredFaith = getDesiredFaithPath(personality, factionId, state.seed);
    const desiredCult = getDesiredCultFocus(personality, factionId, desiredFaith, state.seed);

    const commands: GameCommand[] = [];
    if (monthInSeasonFor(state.monthIndex) === 0) {
      commands.push({ type: "RECORD_DEED", factionId, renownDelta: 5 });
    }
    const dummyEvents: { push(e: unknown): number } = { push: () => 0 };

    // Shadow budgets reflect starting state + any silver lost to earlier-faction pillages in this batch
    const startingSilver = Math.min(
      faction.treasury.silver,
      shadow.silverByFaction.get(factionId) ?? faction.treasury.silver
    );
    const remainingTreasury: MutableTreasury = {
      timber: faction.treasury.timber,
      iron: faction.treasury.iron,
      stone: faction.treasury.stone,
      silver: startingSilver
    };
    let remainingRenown = faction.renown;
    let remainingResearch = faction.research;
    const thrallLossByHold = new Map<string, number>();
    let shadowReligion: FactionReligionState = { ...faction.religion };
    const unlockedTraditions = new Set<TraditionId>(faction.unlockedTraditions);
    const unlockedSciences = new Set<ScienceId>(faction.unlockedSciences);

    const settlementsByFaction = new Map<FactionId, Settlement[]>();
    for (const f of state.factions) {
      settlementsByFaction.set(f.id, []);
    }
    for (const s of state.settlements) {
      const list = settlementsByFaction.get(s.factionId);
      if (list) list.push(s);
    }

    const ownedSettlements = (settlementsByFaction.get(factionId) ?? [])
      .filter((s) => !shadow.fallenSettlementIds.has(s.id))
      .sort((a, b) => compareCodeUnits(a.id, b.id));
    const homeSettlement = ownedSettlements.find((s) => s.isCapital) ?? ownedSettlements[0];
    const ownedWarbands = state.warbands
      .filter(
        (w) =>
          w.factionId === factionId &&
          !shadow.engagedWarbandIds.has(w.id) &&
          !state.settlements.some(
            (s) => shadow.fallenSettlementIds.has(s.id) && axialEquals(s.coord, w.coord)
          )
      )
      .sort((a, b) => compareCodeUnits(a.id, b.id));
    const otherFactions = state.factions
      .filter((f) => f.id !== factionId)
      .sort((a, b) => compareCodeUnits(a.id, b.id));

    const myStrength = strengths.get(factionId) ?? 0;

    // -----------------------------------------------------------------------
    // PHASE 1A: CHOOSE_FAITH_PATH (only if Christian Arrival triggered without a pending crisis dilemma)
    // -----------------------------------------------------------------------
    const hasPendingChristianCrisis = faction.pendingDilemmas.some(
      (p) => p.dilemmaId === "CHRISTIAN_ARRIVAL"
    );
    if (
      !hasPendingChristianCrisis &&
      shadowReligion.christianArrivalTriggered &&
      shadowReligion.faithPath === "NORSE_TRADITIONAL"
    ) {
      const chosen = chooseFaithPathState(shadowReligion, desiredFaith, state.turn);
      shadowReligion = chosen.religion;
      shadow.faithByFaction.set(factionId, shadowReligion.faithPath);
      commands.push({
        type: "CHOOSE_FAITH_PATH",
        factionId,
        faithPath: desiredFaith
      });
    }

    // Effective faith path after crisis resolution (used for diplomacy alignment)
    const effectiveFaith: FaithPath =
      shadowReligion.faithPath !== "NORSE_TRADITIONAL"
        ? shadowReligion.faithPath
        : hasPendingChristianCrisis && shadowReligion.christianArrivalTriggered
          ? desiredFaith
          : shadowReligion.faithPath;

    // -----------------------------------------------------------------------
    // PHASE 1B: DECLARE_WAR (runs before PROPOSE_TREATY & RESPOND_TREATY in reducer)
    // -----------------------------------------------------------------------
    const getActiveWarIds = (): Set<FactionId> => {
      const ids = new Set<FactionId>();
      for (const rel of shadow.relations) {
        if (rel.status !== "WAR") continue;
        if (rel.factionA === factionId) ids.add(rel.factionB);
        else if (rel.factionB === factionId) ids.add(rel.factionA);
      }
      return ids;
    };

    let activeWarIds = getActiveWarIds();
    const coalitionLeader = getCoalitionLeader(state);
    const threat = coalitionLeader === factionId ? null : coalitionLeader;
    const warLimit =
      threat === null ? profile.maxSimultaneousWars : Math.max(profile.maxSimultaneousWars, 1);

    if (
      state.turn >= (otherFactions.length === 1 ? BOT_DUEL_WAR_GRACE_TURNS : BOT_WAR_GRACE_TURNS) &&
      activeWarIds.size < warLimit &&
      otherFactions.length > 0 &&
      ownedWarbands.some((w) => !isScoutWarband(w))
    ) {
      let bestTarget: FactionId | null = null;
      let bestScore = -Infinity;

      for (const rival of otherFactions) {
        const pairKey = diplomacyPairKey(factionId, rival.id);
        if (shadow.futureWarPairs.has(pairKey) || shadow.futurePeacePairs.has(pairKey)) continue;
        const rel = findRelation(shadow.relations, factionId, rival.id);
        if (!rel || rel.status === "WAR") continue;
        if (rel.peaceUntilTurn > 0 && state.turn < rel.peaceUntilTurn + BOT_TRUCE_COOLDOWN_TURNS) continue;
        if (rel.treaties.includes("ALLIANCE") || rel.vassalId !== null) continue;
        if (
          personality !== "CUNNING_OPPORTUNIST" &&
          personality !== "STEADFAST_BUILDER" &&
          (rel.treaties.includes("NAP") || rel.treaties.includes("DEFENSIVE_PACT"))
        ) {
          continue;
        }

        const rivalSettlements = settlementsByFaction.get(rival.id) ?? [];
        if (rivalSettlements.length === 0) continue;
        if (threat !== null && rival.id !== threat) continue;

        if (rival.id === threat) {
          bestTarget = rival.id;
          continue;
        }

        const rivalStrength = strengths.get(rival.id) ?? 0;
        const dist =
          ownedSettlements.length > 0
            ? nearestSettlementDistanceBetween(ownedSettlements, rivalSettlements)
            : 12;

        if (personality === "BERSERKER_RAIDER") {
          if (myStrength < rivalStrength * 0.65 && state.turn < 18) continue;
          const weaknessScore = Math.max(-50, Math.min(80, Math.floor((myStrength - rivalStrength) / 5)));
          const distScore = Math.max(0, 40 - dist * 2);
          const jitter = rng.nextInt(12);
          const score = 30 + weaknessScore + distScore - Math.floor(rel.trust / 3) + jitter;
          if (score > bestScore) {
            bestScore = score;
            bestTarget = rival.id;
          }
        } else if (personality === "CUNNING_OPPORTUNIST" || personality === "STEADFAST_BUILDER") {
          if (state.turn < (personality === "CUNNING_OPPORTUNIST" ? 12 : 24)) continue;
          const rivalAlreadyAtWar = shadow.relations.some(
            (r) => r.status === "WAR" && (r.factionA === rival.id || r.factionB === rival.id)
          );
          const clearlyWeaker = myStrength >= rivalStrength * 0.9;
          if (!rivalAlreadyAtWar && !clearlyWeaker) continue;
          const score =
            (rivalAlreadyAtWar ? 40 : 0) +
            Math.floor((myStrength - rivalStrength) / 5) +
            Math.max(0, 25 - dist) +
            rng.nextInt(8);
          if (score > bestScore) {
            bestScore = score;
            bestTarget = rival.id;
          }
        } else if (personality === "FAITH_ZEALOT") {
          if (state.turn < 12) continue;
          const rivalFaith = shadow.faithByFaction.get(rival.id) ?? rival.religion.faithPath;
          const faithClash = isFaithRival(effectiveFaith, rivalFaith);
          // Before Christian Arrival, zealots only skirmish if trust is sour; once faith is chosen, crusade against rival faiths
          if (
            otherFactions.length > 1 &&
            !faithClash &&
            !(effectiveFaith !== "NORSE_TRADITIONAL" && rivalFaith !== effectiveFaith)
          ) {
            continue;
          }
          const score =
            (faithClash ? 60 : 25) +
            Math.max(0, 30 - dist * 2) +
            Math.floor((myStrength - rivalStrength) / 8) +
            rng.nextInt(8);
          if (score > bestScore) {
            bestScore = score;
            bestTarget = rival.id;
          }
        }
      }

      if (bestTarget !== null) {
        const shouldDeclare =
          bestTarget === threat
            ? rng.nextInt(100) < BOT_LEADER_WAR_BONUS_PCT
            : personality === "BERSERKER_RAIDER"
            ? activeWarIds.size === 0 || rng.nextInt(100) < 35
            : personality === "FAITH_ZEALOT"
              ? rng.nextInt(100) < 55
              : rng.nextInt(100) < 35;

        if (shouldDeclare) {
          const warRes = declareWar(
            shadow.relations,
            shadow.proposals,
            factionId,
            bestTarget,
            state.turn,
            dummyEvents
          );
          shadow.relations = warRes.relations;
          shadow.proposals = warRes.proposals;
          remainingRenown -= warRes.treacheryRenownPenalty;
          commands.push({
            type: "DECLARE_WAR",
            factionId,
            targetFactionId: bestTarget
          });
          activeWarIds = getActiveWarIds();
        }
      }
    }

    // -----------------------------------------------------------------------
    // PHASE 1C: EXECUTE_COVERT_OP (runs before RESOLVE_DILEMMA & UNLOCK_TRADITION)
    // -----------------------------------------------------------------------
    if (remainingTreasury.silver >= profile.covertMinSilver && otherFactions.length > 0) {
      const covertTarget = this.chooseCovertOperation(
        state,
        factionId,
        personality,
        effectiveFaith,
        remainingTreasury.silver,
        otherFactions,
        settlementsByFaction,
        activeWarIds,
        shadow,
        rng
      );

      if (covertTarget !== null) {
        const covertCost = computeEffectiveCovertCost(covertTarget.mission, faction);
        remainingTreasury.silver -= covertCost;
        remainingRenown -= COVERT_DETECTION_RENOWN_RESERVE;
        commands.push({
          type: "EXECUTE_COVERT_OP",
          factionId,
          targetFactionId: covertTarget.targetFactionId,
          targetSettlementId: covertTarget.targetSettlementId,
          mission: covertTarget.mission,
          ...(covertTarget.thirdFactionId ? { thirdFactionId: covertTarget.thirdFactionId } : {})
        });
      }
    }

    // -----------------------------------------------------------------------
    // PHASE 1D: PROPOSE_TREATY (runs before RESPOND_TREATY in reducer)
    // -----------------------------------------------------------------------
    const incomingProposalsForMe = shadow.proposals
      .filter((p) => p.toFactionId === factionId && state.turn <= p.expiresTurn)
      .sort((a, b) => compareCodeUnits(a.id, b.id));
    const incomingProposers = new Set<FactionId>(
      incomingProposalsForMe.map((p) => p.fromFactionId)
    );

    const plannedProposals = this.planTreatyProposals(
      state,
      factionId,
      personality,
      effectiveFaith,
      myStrength,
      strengths,
      otherFactions,
      settlementsByFaction,
      incomingProposers,
      shadow,
      rng
    );

    for (const prop of plannedProposals) {
      if (
        canProposeTreatyNow(
          shadow.relations,
          shadow.proposals,
          factionId,
          prop.targetFactionId,
          prop.treaty
        )
      ) {
        const propRes = proposeTreaty(
          shadow.relations,
          shadow.proposals,
          factionId,
          prop.targetFactionId,
          prop.treaty,
          state.turn,
          dummyEvents
        );
        shadow.proposals = propRes.proposals;
        commands.push({
          type: "PROPOSE_TREATY",
          factionId,
          targetFactionId: prop.targetFactionId,
          treaty: prop.treaty
        });
      }
    }

    // -----------------------------------------------------------------------
    // PHASE 1E: RESOLVE_DILEMMA (runs before SET_CULT_FOCUS, UNLOCK_SCIENCE, UNLOCK_TRADITION)
    // -----------------------------------------------------------------------
    const sortedPendingDilemmas = [...faction.pendingDilemmas].sort((a, b) =>
      compareCodeUnits(a.instanceId, b.instanceId)
    );
    for (const pending of sortedPendingDilemmas) {
      const spec = Object.hasOwn(DILEMMA_BY_ID, pending.dilemmaId)
        ? DILEMMA_BY_ID[pending.dilemmaId]
        : undefined;
      if (!spec) continue;

      const opt = chooseDilemmaOption(
        spec.id,
        spec.options,
        personality,
        desiredFaith,
        shadowReligion,
        remainingTreasury.silver
      );
      if (!opt) continue;

      const silverSpend = Math.max(opt.costSilver ?? 0, -(opt.immediate.silver ?? 0));
      remainingTreasury.silver = Math.max(0, remainingTreasury.silver - silverSpend);
      if (opt.immediate.timber !== undefined && opt.immediate.timber < 0) {
        remainingTreasury.timber = Math.max(0, remainingTreasury.timber + opt.immediate.timber);
      }
      if (opt.immediate.iron !== undefined && opt.immediate.iron < 0) {
        remainingTreasury.iron = Math.max(0, remainingTreasury.iron + opt.immediate.iron);
      }
      if (opt.immediate.stone !== undefined && opt.immediate.stone < 0) {
        remainingTreasury.stone = Math.max(0, remainingTreasury.stone + opt.immediate.stone);
      }
      if (opt.immediate.renown !== undefined && opt.immediate.renown < 0) {
        remainingRenown += opt.immediate.renown;
      }
      if (opt.immediate.thralls !== undefined && opt.immediate.thralls < 0) {
        thrallLossByHold.set(
          pending.settlementId,
          (thrallLossByHold.get(pending.settlementId) ?? 0) - opt.immediate.thralls
        );
      }
      if (opt.immediate.research !== undefined && opt.immediate.research < 0) {
        remainingResearch = Math.max(0, remainingResearch + opt.immediate.research);
      }
      if (
        opt.immediate.setFaithPath &&
        shadowReligion.christianArrivalTriggered &&
        shadowReligion.faithPath === "NORSE_TRADITIONAL"
      ) {
        const chosen = chooseFaithPathState(shadowReligion, opt.immediate.setFaithPath, state.turn);
        shadowReligion = chosen.religion;
        shadow.faithByFaction.set(factionId, shadowReligion.faithPath);
      }

      commands.push({
        type: "RESOLVE_DILEMMA",
        factionId,
        instanceId: pending.instanceId,
        optionId: opt.id
      });
    }

    // -----------------------------------------------------------------------
    // PHASE 1F: RESPOND_TREATY (at most 1 response per proposer & 1 vassalage to avoid cascade drops)
    // -----------------------------------------------------------------------
    const respondedProposers = new Set<FactionId>();
    let respondedToVassalage = false;

    for (const proposal of incomingProposalsForMe) {
      if (respondedProposers.has(proposal.fromFactionId)) continue;
      if (proposal.treaty === "VASSALAGE" && respondedToVassalage) continue;
      if (!shadow.proposals.some((p) => p.id === proposal.id)) continue;
      const pairKey = diplomacyPairKey(factionId, proposal.fromFactionId);
      if (shadow.futureWarPairs.has(pairKey) || shadow.futurePeacePairs.has(pairKey)) continue;

      const rel = findRelation(shadow.relations, factionId, proposal.fromFactionId);
      if (!rel) continue;

      const proposerStrength = strengths.get(proposal.fromFactionId) ?? 0;
      const proposerFaith =
        shadow.faithByFaction.get(proposal.fromFactionId) ??
        state.factions.find((f) => f.id === proposal.fromFactionId)?.religion.faithPath ??
        "NORSE_TRADITIONAL";

      let accept = this.decideTreatyResponse(
        state.turn,
        personality,
        shadowReligion.faithPath,
        proposerFaith,
        proposal.treaty,
        rel,
        myStrength,
        proposerStrength,
        activeWarIds.size,
        proposal.fromFactionId === getCoalitionLeader(state)
      );

      if (otherFactions.length === 1 && isRefusedInDuel(proposal.treaty)) {
        accept = false;
      }
      if (accept && !canAcceptProposalNow(shadow.relations, proposal, factionId)) {
        accept = false;
      }

      const respRes = respondToTreatyProposal(
        shadow.relations,
        shadow.proposals,
        factionId,
        proposal.id,
        accept,
        state.turn,
        dummyEvents
      );
      shadow.relations = respRes.relations;
      shadow.proposals = respRes.proposals;

      if (respRes.peaceSignedPair) {
        const [pa, pb] = respRes.peaceSignedPair;
        shadow.sieges = shadow.sieges.filter((sg) => {
          const target = state.settlements.find((s) => s.id === sg.settlementId);
          if (!target) return false;
          const involvesPair =
            (sg.besiegerFactionId === pa && target.factionId === pb) ||
            (sg.besiegerFactionId === pb && target.factionId === pa);
          return !involvesPair;
        });
      }

      respondedProposers.add(proposal.fromFactionId);
      if (proposal.treaty === "VASSALAGE") {
        respondedToVassalage = true;
      }

      commands.push({
        type: "RESPOND_TREATY",
        factionId,
        proposalId: proposal.id,
        accept
      });
    }

    activeWarIds = getActiveWarIds();

    // -----------------------------------------------------------------------
    // PHASE 1G: SET_CULT_FOCUS (after faith path & dilemmas)
    // -----------------------------------------------------------------------
    if (
      shadowReligion.faithPath !== "CHRISTIAN" &&
      shadowReligion.cultFocus !== desiredCult &&
      (shadowReligion.cultFocus === "NONE" ||
        state.turn >= shadowReligion.cultSwitchCooldownUntilTurn)
    ) {
      shadowReligion = setCultFocusState(shadowReligion, desiredCult, state.turn);
      commands.push({
        type: "SET_CULT_FOCUS",
        factionId,
        cult: desiredCult
      });
    }

    // -----------------------------------------------------------------------
    // PHASE 1H: UNLOCK_SCIENCE
    // -----------------------------------------------------------------------
    for (let picks = 0; picks < 3; picks++) {
      const nextSci = this.pickNextScience(
        profile.sciencePriority,
        profile.preferredScienceLane,
        unlockedSciences,
        remainingResearch
      );
      if (!nextSci) break;
      remainingResearch -= SCIENCE_SPECS[nextSci].researchCost;
      unlockedSciences.add(nextSci);
      commands.push({
        type: "UNLOCK_SCIENCE",
        factionId,
        nodeId: nextSci
      });
    }

    // -----------------------------------------------------------------------
    // PHASE 1I: UNLOCK_TRADITION
    // -----------------------------------------------------------------------
    for (let picks = 0; picks < 3; picks++) {
      const nextTrad = this.pickNextTradition(
        profile.traditionPriority,
        profile.preferredTraditionLane,
        unlockedTraditions,
        remainingRenown
      );
      if (!nextTrad) break;
      remainingRenown -= TRADITION_SPECS[nextTrad].renownCost;
      unlockedTraditions.add(nextTrad);
      commands.push({
        type: "UNLOCK_TRADITION",
        factionId,
        nodeId: nextTrad
      });
    }

    const shadowFactionProg: FactionState = {
      ...faction,
      religion: shadowReligion,
      unlockedTraditions: [...unlockedTraditions],
      unlockedSciences: [...unlockedSciences]
    };

    // -----------------------------------------------------------------------
    // PHASE 2A: BUILD_SIEGE_EQUIPMENT (only on pre-existing active sieges!)
    // -----------------------------------------------------------------------
    const ramMax = getEffectiveSiegeEquipmentMaxCount("RAM", shadowFactionProg);
    const towerMax = getEffectiveSiegeEquipmentMaxCount("TOWER", shadowFactionProg);
    const ramCost = computeEffectiveSiegeEquipmentCost("RAM", shadowFactionProg);
    const towerCost = computeEffectiveSiegeEquipmentCost("TOWER", shadowFactionProg);
    for (const sg of shadow.sieges) {
      if (sg.besiegerFactionId !== factionId) continue;
      if (!shadow.initialSiegeIds.has(sg.id)) continue;
      if (shadow.futureLiftedSiegeIds.has(sg.id)) continue;
      const sgTarget = state.settlements.find((s) => s.id === sg.settlementId);
      if (
        sgTarget &&
        shadow.futurePeacePairs.has(diplomacyPairKey(factionId, sgTarget.factionId))
      ) {
        continue;
      }
      if (
        sgTarget &&
        siegeRatio(state, map, sg) >=
          profile.attackRatio + BOT_ASSAULT_EXTRA_RATIO
      ) {
        continue;
      }

      if (sg.rams < ramMax && canAfford(remainingTreasury, ramCost)) {
        subtractCost(remainingTreasury, ramCost);
        commands.push({
          type: "BUILD_SIEGE_EQUIPMENT",
          factionId,
          siegeId: sg.id,
          equipment: "RAM"
        });
      } else if (sg.towers < towerMax && canAfford(remainingTreasury, towerCost)) {
        subtractCost(remainingTreasury, towerCost);
        commands.push({
          type: "BUILD_SIEGE_EQUIPMENT",
          factionId,
          siegeId: sg.id,
          equipment: "TOWER"
        });
      }
    }

    // -----------------------------------------------------------------------
    // PHASE 2B: SET_SIEGE_RATIONS (for our besieged holds)
    // -----------------------------------------------------------------------
    for (const s of ownedSettlements) {
      const activeSiege = shadow.sieges.find((sg) => sg.settlementId === s.id);
      if (!activeSiege) continue;
      const halfThreshold = personality === "STEADFAST_BUILDER" ? 110 : 80;
      const desiredPolicy: RationingPolicy =
        s.food < 25 && s.cohesion >= 35
          ? "STARVATION"
          : s.food < halfThreshold
            ? "HALF"
            : "FULL";
      if (activeSiege.rationing !== desiredPolicy) {
        commands.push({
          type: "SET_SIEGE_RATIONS",
          factionId,
          settlementId: s.id,
          policy: desiredPolicy
        });
      }
    }

    // -----------------------------------------------------------------------
    // PHASE 2B.5: Spend unspent Lord skill points according to personality
    // -----------------------------------------------------------------------
    for (const wb of ownedWarbands) {
      let lord = wb.commander;
      if (!lord || lord.skillPoints < 1) continue;
      let points = lord.skillPoints;
      const skills: Record<string, number> = { ...lord.skills };
      while (points > 0) {
        const simLord = { ...lord, skillPoints: points, skills };
        const pick = profile.lordSkillPriority.find(
          (skillId) => getLordSkillUnlockBlock(simLord, skillId) === null
        );
        if (!pick) break;
        skills[pick] = (skills[pick] ?? 0) + 1;
        points -= 1;
        commands.push({
          type: "UNLOCK_LORD_SKILL",
          factionId,
          warbandId: wb.id,
          skillId: pick
        });
      }
    }

    // -----------------------------------------------------------------------
    // PHASE 2C: START_CONSTRUCTION (respecting shadowReligion & remainingTreasury)
    // -----------------------------------------------------------------------
    const shadowFactionForCap: FactionState = {
      ...faction,
      religion: shadowReligion,
      unlockedTraditions: [...unlockedTraditions],
      unlockedSciences: [...unlockedSciences]
    };

    for (const s of ownedSettlements) {
      let occupiedSlots = s.buildings.length + countPendingBuilds(s);
      for (const track of CONSTRUCTION_TRACKS) {
        const buildCmd = this.planSettlementConstruction(
          s,
          shadowFactionForCap,
          personality,
          desiredFaith,
          profile,
          remainingTreasury,
          track,
          occupiedSlots
        );
        if (buildCmd) {
          commands.push(buildCmd);
          if (buildCmd.type === "START_CONSTRUCTION" && buildCmd.action === "BUILD") {
            occupiedSlots += 1;
          }
        }
      }
      const availableThralls = Math.max(0, s.thralls - (thrallLossByHold.get(s.id) ?? 0));
      commands.push(
        ...this.planSettlementHold(
          s,
          shadowFactionForCap,
          personality,
          remainingTreasury,
          state.turn,
          availableThralls
        )
      );
    }

    shadow.silverByFaction.set(factionId, remainingTreasury.silver);

    // -----------------------------------------------------------------------
    // PHASE 0 / 2D / 3: WARBANDS (mutually exclusive: wake drill OR raid/siege OR move OR start drill)
    // -----------------------------------------------------------------------
    const enemySettlementsAtWar = state.settlements
      .filter((s) => s.factionId !== factionId && activeWarIds.has(s.factionId))
      .sort((a, b) => compareCodeUnits(a.id, b.id));

    const myHoldUnderSiege = ownedSettlements.some((s) =>
      shadow.sieges.some((sg) => sg.settlementId === s.id)
    );

    const drillCap = computeFactionTrainingCap(shadowFactionForCap, "FIELD_DRILL");
    const mpClamped =
      shadowReligion.cultFocus !== faction.religion.cultFocus ||
      commands.some((c) => c.type === "CHOOSE_FAITH_PATH");

    for (const wb of ownedWarbands) {
      const battle = this.planBotFieldBattle(state, map, wb, profile, activeWarIds, shadow);
      if (battle) {
        commands.push(battle);
        continue;
      }

      const isBesieging = shadow.sieges.some((sg) => sg.besiegerWarbandId === wb.id);
      if (isBesieging) {
        const siegeAction = this.planBotAssault(state, map, wb, profile, shadow, myHoldUnderSiege);
        if (siegeAction) commands.push(siegeAction);
        continue;
      }

      const scout = isScoutWarband(wb);
      const seasonalMaxMp = computeSeasonalWarbandMaxMp(wb, state.season, shadowFactionForCap);

      // Phase 0: Wake up drilling warbands when needed for war, low silver, or capped XP
      if (wb.fieldDrill) {
        const allAtDrillCap = wb.regiments.every((r) => r.xp >= drillCap);
        const needForWar =
          !scout &&
          activeWarIds.size > 0 &&
          (personality === "BERSERKER_RAIDER" ||
            personality === "FAITH_ZEALOT" ||
            personality === "CUNNING_OPPORTUNIST" ||
            myHoldUnderSiege);
        if (needForWar || remainingTreasury.silver < 40 || allAtDrillCap) {
          commands.push({
            type: "SET_WARBAND_DRILL",
            factionId,
            warbandId: wb.id,
            enabled: false
          });
        }
        continue;
      }

      let effectiveRemainingMp = wb.remainingMp;
      if (mpClamped) {
        const clampedFaction = { ...shadowFactionForCap, religion: shadowReligion };
        const mpBonus = computeFactionWarbandMpBonus(clampedFaction, wb.embarked);
        const maxMp = computeWarbandMaxMp(wb.regiments, wb.commander, mpBonus);
        effectiveRemainingMp = Math.min(
          effectiveRemainingMp,
          computeSeasonalWarbandMaxMp({ maxMp }, state.season, clampedFaction)
        );
      }

      if (effectiveRemainingMp <= 0) {
        continue;
      }

      // If this Lord-led army is already recruiting near a friendly hold, stay in range to finish mustering!
      if (!wb.embarked && wb.commander && (wb.recruitments?.length ?? 0) > 0) {
        continue;
      }

      // Check adjacent hostile settlement for PILLAGE_SETTLEMENT or START_SIEGE (combat warbands only)
      const wbTile = map.getTile(wb.coord);
      if (!scout && !wb.embarked && wbTile && isLandPassable(wbTile)) {
        const adjEnemy = this.findAdjacentAttackableSettlement(
          state,
          factionId,
          wb,
          enemySettlementsAtWar,
          shadow
        );
        if (adjEnemy) {
          const pillageCooldown = computeEffectivePillageCooldown(shadowFactionForCap);
          const canPillage =
            (adjEnemy.lastPillagedTurn === 0 || state.turn - adjEnemy.lastPillagedTurn >= pillageCooldown) &&
            !shadow.pillagedSettlementIds.has(adjEnemy.id) &&
            !shadow.targetedEnemySettlementIds.has(adjEnemy.id) &&
            !shadow.sieges.some((sg) => sg.settlementId === adjEnemy.id);
          const canSiege =
            adjEnemy.lastPillagedTurn !== state.turn &&
            !shadow.pillagedSettlementIds.has(adjEnemy.id) &&
            !shadow.targetedEnemySettlementIds.has(adjEnemy.id) &&
            !shadow.sieges.some((sg) => sg.settlementId === adjEnemy.id) &&
            siegeRatio(state, map, {
              id: `siege-${adjEnemy.id}-t${state.turn}`,
              settlementId: adjEnemy.id,
              besiegerFactionId: factionId,
              besiegerWarbandId: wb.id,
              turnsUnderSiege: 0,
              rationing: "FULL",
              coastalBlockaded: false,
              rams: SIEGE_EQUIPMENT_SPECS.RAM.maxCount,
              towers: SIEGE_EQUIPMENT_SPECS.TOWER.maxCount
            }) >= profile.attackRatio + BOT_ASSAULT_EXTRA_RATIO;

          const preferPillage =
            canPillage &&
            (personality === "CUNNING_OPPORTUNIST" ||
              (personality === "BERSERKER_RAIDER" &&
                (adjEnemy.lastPillagedTurn === 0 || state.turn - adjEnemy.lastPillagedTurn >= 12) &&
                remainingTreasury.silver < 200));

          if (preferPillage) {
            shadow.pillagedSettlementIds.add(adjEnemy.id);
            shadow.targetedEnemySettlementIds.add(adjEnemy.id);
            const victimSilver = shadow.silverByFaction.get(adjEnemy.factionId) ?? 0;
            const baseLoot = 20 + adjEnemy.hallTier * 10 + adjEnemy.buildings.length * 6;
            const stolen = Math.min(victimSilver, baseLoot);
            shadow.silverByFaction.set(adjEnemy.factionId, Math.max(0, victimSilver - stolen));
            commands.push({
              type: "PILLAGE_SETTLEMENT",
              factionId,
              warbandId: wb.id,
              settlementId: adjEnemy.id
            });
            continue;
          }

          if (canSiege) {
            shadow.targetedEnemySettlementIds.add(adjEnemy.id);
            shadow.sieges.push({
              id: `siege-${adjEnemy.id}-t${state.turn}`,
              settlementId: adjEnemy.id,
              besiegerFactionId: factionId,
              besiegerWarbandId: wb.id,
              turnsUnderSiege: 0,
              rationing: "FULL",
              coastalBlockaded: false,
              rams: 0,
              towers: 0
            });
            commands.push({
              type: "START_SIEGE",
              factionId,
              warbandId: wb.id,
              settlementId: adjEnemy.id
            });
            continue;
          }

          if (canPillage) {
            shadow.pillagedSettlementIds.add(adjEnemy.id);
            shadow.targetedEnemySettlementIds.add(adjEnemy.id);
            const victimSilver = shadow.silverByFaction.get(adjEnemy.factionId) ?? 0;
            const baseLoot = 20 + adjEnemy.hallTier * 10 + adjEnemy.buildings.length * 6;
            const stolen = Math.min(victimSilver, baseLoot);
            shadow.silverByFaction.set(adjEnemy.factionId, Math.max(0, victimSilver - stolen));
            commands.push({
              type: "PILLAGE_SETTLEMENT",
              factionId,
              warbandId: wb.id,
              settlementId: adjEnemy.id
            });
            continue;
          }
        }
      }

      if (!scout && !wb.embarked) {
        const founding = commands.some((c) => c.type === "FOUND_SETTLEMENT")
          ? null
          : this.planBotFounding(state, map, faction, wb, ownedSettlements, remainingTreasury, [
              ...earlierCommands,
              ...commands
            ]);
        if (founding) {
          commands.push(founding);
          continue;
        }
        const villageCmd = this.planBotVillageAction(state, wb, personality, ownedSettlements, shadow, rng);
        if (villageCmd) {
          commands.push(villageCmd);
          continue;
        }
      }

      if (wb.embarked && !scout) {
        const expedition = this.planBotExpedition(state, map, wb, personality, rng, shadow);
        if (expedition) {
          commands.push(expedition);
          continue;
        }
      }

      const landRecruitTarget = personality === "MERCHANT_JARL" ? 5 : 7;
      if (
        !wb.embarked &&
        wb.commander &&
        faction.pendingDilemmas.length === 0 &&
        wb.regiments.length < landRecruitTarget &&
        WARBAND_STANCE_SPECS[getWarbandStance(wb)].canRecruit &&
        !shadow.sieges.some((sg) => sg.besiegerWarbandId === wb.id)
      ) {
        const supplyHold = ownedSettlements.find(
          (s) =>
            hexDistance(wb.coord, s.coord) <= 1 &&
            !shadow.sieges.some((sg) => sg.settlementId === s.id)
        );
        if (supplyHold) {
          const needsScoutNow =
            supplyHold.isCapital &&
            !ownedWarbands.some(isScoutWarband) &&
            !ownedWarbands.some((w) => (w.recruitments ?? []).some((r) => r.regimentKind === "SCOUTS"));
          const hasMilitaryBuilding = supplyHold.buildings.some((b) => getBuildingTrack(b.kind) === "MILITARY");
          const seasonalFoodFloor =
            state.season === "Autumn" || state.season === "Winter" ? RECRUIT_FOOD_FLOOR + 35 : RECRUIT_FOOD_FLOOR;
          const canRecruitHere = (kind: RecruitableRegimentKind): boolean => {
            if (getRecruitmentLock(supplyHold, kind) !== null) return false;
            const cost = computeArmyRecruitCost(kind, wb.commander, shadowFactionForCap);
            return (
              supplyHold.karls >= cost.karls &&
              supplyHold.food - cost.food >= seasonalFoodFloor &&
              remainingTreasury.silver - cost.silver >= profile.recruitSilverReserve &&
              remainingTreasury.iron >= cost.iron
            );
          };
          const hasWantedUnit =
            (needsScoutNow && canRecruitHere("SCOUTS")) ||
            profile.recruitOrder.some((kind) => {
              const spec = REGIMENT_RECRUIT_SPECS[kind];
              if (spec.buildingKind === null && (hasMilitaryBuilding || state.turn < 3)) return false;
              return canRecruitHere(kind);
            });
          if (hasWantedUnit) {
            continue;
          }
        }
      }

      if (!wb.embarked && !scout && (wb.regiments.length >= 5 || activeWarIds.size > 0 || state.turn >= 8)) {
        const boarding = this.planBotBoarding(state, map, { ...wb, remainingMp: effectiveRemainingMp }, rng);
        if (boarding) {
          commands.push(boarding);
          continue;
        }
      }

      // Determine warband movement goal
      if (scout) {
        const patrolPath = this.planScoutPatrol(
          state,
          map,
          wb,
          effectiveRemainingMp,
          homeSettlement?.coord ?? wb.coord,
          shadow,
          rng
        );
        if (patrolPath) {
          shadow.warbandCoords.set(wb.id, patrolPath[patrolPath.length - 1]!);
          commands.push({
            type: "MOVE_WARBAND",
            factionId,
            warbandId: wb.id,
            path: patrolPath
          });
        }
        continue;
      }

      // Relief march: if one of our holds is under siege, prioritize marching toward the besieger
      if (myHoldUnderSiege && !wb.embarked) {
        const besiegerCoords = shadow.sieges
          .filter((sg) => ownedSettlements.some((s) => s.id === sg.settlementId))
          .map((sg) => {
            const bwb = state.warbands.find((w) => w.id === sg.besiegerWarbandId);
            return bwb ? (shadow.warbandCoords.get(bwb.id) ?? bwb.coord) : null;
          })
          .filter((c): c is AxialCoord => c !== null)
          .sort((a, b) => hexDistance(wb.coord, a) - hexDistance(wb.coord, b) || a.r - b.r || a.q - b.q);
        const targetBesieger = besiegerCoords[0];
        if (targetBesieger && hexDistance(wb.coord, targetBesieger) > 1) {
          const adjToBesieger = hexNeighbors(targetBesieger)
            .filter((c) => {
              const t = map.getTile(c);
              return t !== undefined && isLandPassable(t);
            })
            .sort((a, b) => hexDistance(wb.coord, a) - hexDistance(wb.coord, b) || a.r - b.r || a.q - b.q);
          for (const goal of adjToBesieger.slice(0, 2)) {
            const reliefPath = this.planPathToCoord(state, map, wb, effectiveRemainingMp, goal, shadow);
            if (reliefPath) {
              shadow.warbandCoords.set(wb.id, reliefPath[reliefPath.length - 1]!);
              commands.push({
                type: "MOVE_WARBAND",
                factionId,
                warbandId: wb.id,
                path: reliefPath
              });
              break;
            }
          }
          if (commands[commands.length - 1]?.type === "MOVE_WARBAND" && (commands[commands.length - 1] as { warbandId?: string }).warbandId === wb.id) {
            continue;
          }
        }
      }

      // Combat warband: offensive march vs defensive posture
      const shouldMarchToWar =
        enemySettlementsAtWar.length > 0 &&
        (otherFactions.length === 1 ||
          personality === "BERSERKER_RAIDER" ||
          personality === "FAITH_ZEALOT" ||
          personality === "CUNNING_OPPORTUNIST" ||
          (personality === "MERCHANT_JARL" && myStrength >= 260) ||
          (personality === "STEADFAST_BUILDER" &&
            (myHoldUnderSiege || myStrength >= BOT_STEADFAST_MARCH_STRENGTH)));

      if (shouldMarchToWar) {
        const marchPath = this.planMarchTowardEnemy(
          state,
          map,
          wb,
          effectiveRemainingMp,
          enemySettlementsAtWar,
          shadow
        );
        if (marchPath) {
          shadow.warbandCoords.set(wb.id, marchPath[marchPath.length - 1]!);
          commands.push({
            type: "MOVE_WARBAND",
            factionId,
            warbandId: wb.id,
            path: marchPath
          });
          continue;
        }
      }

      if (homeSettlement && !wb.embarked && !myHoldUnderSiege) {
        const villagePath = this.planMarchTowardVillage(
          state,
          map,
          wb,
          effectiveRemainingMp,
          homeSettlement.coord,
          personality,
          ownedSettlements,
          shadow
        );
        if (villagePath) {
          shadow.warbandCoords.set(wb.id, villagePath[villagePath.length - 1]!);
          commands.push({ type: "MOVE_WARBAND", factionId, warbandId: wb.id, path: villagePath });
          continue;
        }
      }

      // Defensive / peacetime behavior: disembark coastal fleets blocked by sea ice/war or critically depleted
      if (homeSettlement) {
        const distHome = hexDistance(wb.coord, homeSettlement.coord);
        const shouldDisembark =
          wb.embarked &&
          (isSeaIced(state) || activeWarIds.size > 0 || wb.regiments.length <= 1);
        if (distHome > 1 || shouldDisembark) {
          let returnPath = this.planPathToCoord(
            state,
            map,
            wb,
            effectiveRemainingMp,
            homeSettlement.coord,
            shadow
          );
          if (!returnPath && shouldDisembark) {
            const landNeighbors = hexNeighbors(wb.coord)
              .filter((c) => {
                const t = map.getTile(c);
                return t !== undefined && isLandPassable(t);
              })
              .sort(
                (a, b) =>
                  hexDistance(a, homeSettlement.coord) - hexDistance(b, homeSettlement.coord) ||
                  a.r - b.r ||
                  a.q - b.q
              );
            for (const land of landNeighbors) {
              returnPath = this.planPathToCoord(state, map, wb, effectiveRemainingMp, land, shadow);
              if (returnPath) break;
            }
          }
          if (returnPath) {
            shadow.warbandCoords.set(wb.id, returnPath[returnPath.length - 1]!);
            commands.push({
              type: "MOVE_WARBAND",
              factionId,
              warbandId: wb.id,
              path: returnPath
            });
            continue;
          }
        }
      }

      // Phase 3: Field Drill for stationary, non-embarked combat warbands below XP cap
      const needsTraining = wb.regiments.some((r) => r.xp < drillCap);
      const wantsDrill =
        personality === "STEADFAST_BUILDER" ||
        personality === "MERCHANT_JARL" ||
        activeWarIds.size === 0;
      if (
        wantsDrill &&
        needsTraining &&
        !wb.embarked &&
        wb.remainingMp >= seasonalMaxMp &&
        remainingTreasury.silver >= 65
      ) {
        commands.push({
          type: "SET_WARBAND_DRILL",
          factionId,
          warbandId: wb.id,
          enabled: true
        });
      }
    }

    if (isAggressiveBot(personality) && !commands.some((c) => c.type === "RESOLVE_DILEMMA")) {
      for (const s of ownedSettlements) {
        const sally = this.planBotSally(state, map, s, profile, shadow, commands);
        if (sally) commands.push(sally);
      }
    }

    // -----------------------------------------------------------------------
    // PHASE 4: ARMY RECRUITMENT & LORD MUSTERING (after all movement/voyages/founding)
    // -----------------------------------------------------------------------
    if (faction.pendingDilemmas.length === 0) {
      const wantsScout =
        !ownedWarbands.some(isScoutWarband) &&
        !ownedWarbands.some((w) => (w.recruitments ?? []).some((r) => r.regimentKind === "SCOUTS"));
      const reservedSlotsByWarband = new Map<string, number>();
      let scoutQueuedThisTurn = false;
      let lordCount = ownedWarbands.filter((w) => w.commander !== undefined).length;
      const busyWarbandIds = new Set<string>();
      const settlementFoodUsed = new Map<string, number>();
      const settlementKarlsUsed = new Map<string, number>();
      const moveDestByWarband = new Map<string, AxialCoord>();
      for (const cmd of commands) {
        if (cmd.type === "MOVE_WARBAND" && cmd.path.length > 0) {
          moveDestByWarband.set(cmd.warbandId, cmd.path[cmd.path.length - 1]!);
        }
        if (
          cmd.type === "START_VOYAGE" ||
          cmd.type === "START_EXPEDITION" ||
          cmd.type === "START_SIEGE" ||
          cmd.type === "APPLY_WARBAND_BATTLE" ||
          cmd.type === "FOUND_SETTLEMENT"
        ) {
          if ("warbandId" in cmd) busyWarbandIds.add(cmd.warbandId);
          if (cmd.type === "APPLY_WARBAND_BATTLE") busyWarbandIds.add(cmd.attackerWarbandId);
        }
        if (cmd.type === "HOLD_FEAST") {
          const hold = ownedSettlements.find((s) => s.id === cmd.settlementId);
          if (hold) {
            const fc = computeFeastCost(hold.karls, shadowFactionForCap);
            settlementFoodUsed.set(hold.id, (settlementFoodUsed.get(hold.id) ?? 0) + fc.food);
          }
        }
        if (cmd.type === "FOUND_SETTLEMENT") {
          const fc = getFoundingCost(shadowFactionForCap);
          settlementFoodUsed.set(cmd.settlementId, (settlementFoodUsed.get(cmd.settlementId) ?? 0) + fc.food);
          settlementKarlsUsed.set(cmd.settlementId, (settlementKarlsUsed.get(cmd.settlementId) ?? 0) + fc.karls);
        }
        if (cmd.type === "START_VOYAGE") {
          const wb = ownedWarbands.find((w) => w.id === cmd.warbandId);
          if (wb) {
            const pos = moveDestByWarband.get(wb.id) ?? wb.coord;
            const home = ownedSettlements.find((s) => s.hasHarbor && hexDistance(s.coord, pos) === 1);
            if (home) {
              settlementFoodUsed.set(
                home.id,
                (settlementFoodUsed.get(home.id) ?? 0) + computeVoyageProvisions(shadowFactionForCap).food
              );
            }
          }
        }
      }

      for (const s of ownedSettlements) {
        if (shadow.sieges.some((sg) => sg.settlementId === s.id) || shadow.fallenSettlementIds.has(s.id)) {
          continue;
        }
        const availFood = Math.max(0, s.food - (settlementFoodUsed.get(s.id) ?? 0));
        const availKarls = Math.max(0, s.karls - (settlementKarlsUsed.get(s.id) ?? 0));
        const effectiveHold: Settlement = { ...s, food: availFood, karls: availKarls };

        const nearLordWarbands = ownedWarbands.filter((w) => {
          if (!w.commander || w.expedition) return false;
          if (busyWarbandIds.has(w.id) || shadow.engagedWarbandIds.has(w.id)) return false;
          if (!WARBAND_STANCE_SPECS[getWarbandStance(w)].canRecruit) return false;
          if (shadow.sieges.some((sg) => sg.besiegerWarbandId === w.id)) return false;
          const movedTo = moveDestByWarband.get(w.id);
          if (movedTo === undefined && w.embarked) return false;
          const pos = movedTo ?? w.coord;
          const tile = map.getTile(pos);
          if (!tile || !isLandPassable(tile)) return false;
          return hexDistance(pos, s.coord) <= 1;
        });

        if (nearLordWarbands.length > 0) {
          const targetWb = nearLordWarbands[0]!;
          const recCmds = this.planArmyRecruitment(
            effectiveHold,
            targetWb,
            shadowFactionForCap,
            profile,
            remainingTreasury,
            reservedSlotsByWarband,
            s.isCapital && wantsScout && !scoutQueuedThisTurn,
            state.turn
          );
          if (recCmds.some((c) => c.type === "RECRUIT_REGIMENT" && c.regimentType === "SCOUTS")) {
            scoutQueuedThisTurn = true;
          }
          commands.push(...recCmds);
        } else if (
          (lordCount === 0 ||
            (lordCount < 2 &&
              s.buildings.some((b) => getBuildingTrack(b.kind) === "MILITARY") &&
              remainingTreasury.silver >= LORD_RECRUIT_COST.silver + profile.recruitSilverReserve + 80)) &&
          availKarls >= LORD_RECRUIT_COST.karls + 40 &&
          availFood >= LORD_RECRUIT_COST.food + RECRUIT_FOOD_FLOOR &&
          remainingTreasury.silver >= LORD_RECRUIT_COST.silver + profile.recruitSilverReserve &&
          remainingTreasury.iron >= LORD_RECRUIT_COST.iron
        ) {
          const occupiedAfterMoves = new Set(
            state.warbands.map((w) => {
              const c = moveDestByWarband.get(w.id) ?? shadow.warbandCoords.get(w.id) ?? w.coord;
              return `${c.q},${c.r}`;
            })
          );
          const holdFree =
            !occupiedAfterMoves.has(`${s.coord.q},${s.coord.r}`) ||
            hexNeighbors(s.coord).some((n) => {
              const t = map.getTile(n);
              return t !== undefined && isLandPassable(t) && !occupiedAfterMoves.has(`${n.q},${n.r}`);
            });
          if (holdFree) {
            subtractCost(remainingTreasury, {
              timber: 0,
              iron: LORD_RECRUIT_COST.iron,
              stone: 0,
              silver: LORD_RECRUIT_COST.silver
            });
            lordCount += 1;
            commands.push({
              type: "RECRUIT_LORD",
              factionId: faction.id,
              settlementId: s.id,
              archetype: profile.lordArchetype
            });
          }
        }
      }
    }

    return commands.filter(
      (c) => c.type !== "SET_SIEGE_RATIONS" || shadow.sieges.some((sg) => sg.settlementId === c.settlementId)
    );
  }

  private chooseCovertOperation(
    state: GameState,
    factionId: FactionId,
    personality: BotPersonality,
    effectiveFaith: FaithPath,
    availableSilver: number,
    otherFactions: readonly FactionState[],
    settlementsByFaction: ReadonlyMap<FactionId, Settlement[]>,
    activeWarIds: ReadonlySet<FactionId>,
    shadow: BatchShadow,
    rng: Xoshiro128StarStar
  ): {
    readonly targetFactionId: FactionId;
    readonly targetSettlementId: string;
    readonly mission: CovertMissionKind;
    readonly thirdFactionId?: FactionId;
  } | null {
    const candidates: Array<{
      target: FactionState;
      settlement: Settlement;
      score: number;
      besiegedByMe: boolean;
    }> = [];

    for (const rival of otherFactions) {
      const readyTurn = getCovertCooldownReadyTurn(state.covertCooldowns, factionId, rival.id);
      if (readyTurn > state.turn) continue;

      const rivalHolds = settlementsByFaction.get(rival.id) ?? [];
      if (rivalHolds.length === 0) continue;

      const atWar = activeWarIds.has(rival.id);
      const rivalFaith = shadow.faithByFaction.get(rival.id) ?? rival.religion.faithPath;
      const faithRival = isFaithRival(effectiveFaith, rivalFaith);

      if (personality === "BERSERKER_RAIDER" && !atWar) continue;
      if ((personality === "MERCHANT_JARL" || personality === "STEADFAST_BUILDER") && !atWar) {
        continue;
      }
      if (personality === "FAITH_ZEALOT" && !atWar && !faithRival) continue;

      const besiegedHold = rivalHolds.find((s) =>
        shadow.sieges.some(
          (sg) => sg.settlementId === s.id && sg.besiegerFactionId === factionId
        )
      );
      const targetSettlement = besiegedHold ?? rivalHolds.find((s) => s.isCapital) ?? rivalHolds[0]!;

      let score = rng.nextInt(10);
      if (atWar) score += 50;
      if (besiegedHold) score += 40;
      if (faithRival) score += 30;
      candidates.push({
        target: rival,
        settlement: targetSettlement,
        score,
        besiegedByMe: besiegedHold !== undefined
      });
    }

    if (candidates.length === 0) return null;
    candidates.sort(
      (a, b) => b.score - a.score || compareCodeUnits(a.target.id, b.target.id)
    );
    const chosen = candidates[0]!;

    if (
      (personality === "MERCHANT_JARL" || personality === "STEADFAST_BUILDER") &&
      rng.nextInt(100) >= 30
    ) {
      return null;
    }
    if (personality === "BERSERKER_RAIDER" && !chosen.besiegedByMe && rng.nextInt(100) >= 50) {
      return null;
    }

    let missionOrder: CovertMissionKind[];
    if (personality === "CUNNING_OPPORTUNIST") {
      const cycle: CovertMissionKind[] = [
        "GATHER_INTEL",
        "SOW_DISCORD",
        "INCITE_UNREST",
        "SABOTAGE_STORES"
      ];
      const offset = (state.turn + rng.nextInt(cycle.length)) % cycle.length;
      missionOrder = [...cycle.slice(offset), ...cycle.slice(0, offset)];
    } else if (personality === "BERSERKER_RAIDER") {
      missionOrder = chosen.besiegedByMe
        ? ["BRIBE_GATEKEEPER", "SABOTAGE_STORES", "INCITE_UNREST"]
        : ["SABOTAGE_STORES", "BRIBE_GATEKEEPER", "GATHER_INTEL"];
    } else if (personality === "FAITH_ZEALOT") {
      missionOrder = ["INCITE_UNREST", "SABOTAGE_STORES", "GATHER_INTEL"];
    } else {
      missionOrder = ["GATHER_INTEL", "SABOTAGE_STORES"];
    }

    const actingFaction = state.factions.find((f) => f.id === factionId);
    for (const mission of missionOrder) {
      const effectiveCost = actingFaction
        ? computeEffectiveCovertCost(mission, actingFaction)
        : COVERT_MISSION_SPECS[mission].silverCost;
      if (availableSilver < effectiveCost) continue;
      if (personality === "CUNNING_OPPORTUNIST" && availableSilver - effectiveCost < 20) {
        continue;
      }

      let thirdFactionId: FactionId | undefined;
      if (mission === "SOW_DISCORD") {
        let bestPartner: FactionId | null = null;
        let bestTrust = -Infinity;
        for (const rel of shadow.relations) {
          if (rel.factionA !== chosen.target.id && rel.factionB !== chosen.target.id) continue;
          const other = rel.factionA === chosen.target.id ? rel.factionB : rel.factionA;
          if (other === factionId) continue;
          if (
            rel.trust > bestTrust ||
            (rel.trust === bestTrust && (bestPartner === null || other < bestPartner))
          ) {
            bestTrust = rel.trust;
            bestPartner = other;
          }
        }
        if (bestPartner === null) continue;
        thirdFactionId = bestPartner;
      }

      return {
        targetFactionId: chosen.target.id,
        targetSettlementId: chosen.settlement.id,
        mission,
        ...(thirdFactionId ? { thirdFactionId } : {})
      };
    }

    return null;
  }

  private planBotFieldBattle(
    state: GameState,
    map: HexMap,
    wb: Warband,
    profile: PersonalityProfile,
    activeWarIds: ReadonlySet<FactionId>,
    shadow: BatchShadow
  ): GameCommand | null {
    if (
      isScoutWarband(wb) ||
      wb.embarked ||
      wb.fieldDrill ||
      wb.remainingMp <= 0 ||
      shadow.engagedWarbandIds.has(wb.id)
    ) {
      return null;
    }
    let best: { readonly id: string; readonly ratio: number; readonly result: LandBattleResult } | null = null;
    for (const enemy of state.warbands) {
      if (!activeWarIds.has(enemy.factionId) || enemy.embarked || shadow.engagedWarbandIds.has(enemy.id)) {
        continue;
      }
      if (!axialEquals(shadow.warbandCoords.get(enemy.id) ?? enemy.coord, enemy.coord)) {
        continue;
      }
      if (
        hexDistance(wb.coord, enemy.coord) > 1 ||
        isWarbandStealthed(map, enemy) ||
        state.settlements.some((s) => axialEquals(s.coord, enemy.coord)) ||
        !enemy.regiments.some((r) => r.count > 0)
      ) {
        continue;
      }
      const input = buildWarbandBattleInput(state, wb.id, enemy.id, map);
      const strengths = computeBattleStrengths(input);
      const ratio = strengths.attacker / strengths.defender;
      if (ratio >= profile.attackRatio && (!best || ratio > best.ratio)) {
        best = { id: enemy.id, ratio, result: autoResolveLandBattle(input) };
      }
    }
    if (!best) return null;
    let lifted: ReadonlySet<string>;
    try {
      lifted = previewWarbandBattleOutcome({ ...state, sieges: shadow.sieges }, map, wb.factionId, wb.id, best.id, best.result);
    } catch {
      return null;
    }
    if (shadow.sieges.some((sg) => sg.besiegerWarbandId === wb.id && lifted.has(sg.id))) return null;
    shadow.engagedWarbandIds.add(wb.id).add(best.id);
    shadow.sieges = shadow.sieges.filter(
      (sg) => !lifted.has(sg.id) || (sg.besiegerWarbandId !== wb.id && sg.besiegerWarbandId !== best.id)
    );
    return {
      type: "APPLY_WARBAND_BATTLE",
      factionId: wb.factionId,
      attackerWarbandId: wb.id,
      defenderWarbandId: best.id,
      result: best.result
    };
  }

  private planBotSally(
    state: GameState,
    map: HexMap,
    hold: Settlement,
    profile: PersonalityProfile,
    shadow: BatchShadow,
    ownCommands: readonly GameCommand[]
  ): GameCommand | null {
    const siege = shadow.sieges.find((sg) => sg.settlementId === hold.id);
    const garrison = holdGarrison(state, hold);
    const ordered = (id: string) =>
      shadow.engagedWarbandIds.has(id) ||
      shadow.orderedWarbandIds.has(id) ||
      ownCommands.some((c) => "warbandId" in c && c.warbandId === id);
    const reinforced = ownCommands.some(
      (c) => c.type === "MOVE_WARBAND" && axialEquals(c.path[c.path.length - 1] ?? hold.coord, hold.coord)
    );
    if (
      !siege ||
      !state.sieges.some((sg) => sg.id === siege.id) ||
      shadow.futureLiftedSiegeIds.has(siege.id) ||
      hold.lastSalliedTurn === state.turn ||
      ordered(siege.besiegerWarbandId) ||
      state.settlements.some(
        (s) => s.factionId === hold.factionId && shadow.fallenSettlementIds.has(s.id) && hexDistance(s.coord, hold.coord) === 1
      ) ||
      reinforced ||
      garrison.some((w) => w.fieldDrill || ordered(w.id)) ||
      !hasSiegeDefenders(state, siege)
    ) {
      return null;
    }
    const input = buildSiegeSallyOutInput(state, siege, map, "WEDGE_CHARGE", "SHIELD_WALL");
    const strengths = computeBattleStrengths(input);
    if (strengths.attacker < strengths.defender * profile.attackRatio) {
      return null;
    }
    const result = autoResolveLandBattle(input);
    shadow.engagedWarbandIds.add(siege.besiegerWarbandId);
    for (const w of garrison) shadow.engagedWarbandIds.add(w.id);
    const outcome = previewSiegeAssaultOutcome(state, map, hold.factionId, siege.id, result, true);
    if (outcome.captured) shadow.fallenSettlementIds.add(hold.id);
    shadow.sieges = shadow.sieges.filter((sg) => !outcome.liftedSiegeIds.has(sg.id));
    return {
      type: "RESOLVE_SIEGE_ASSAULT",
      factionId: hold.factionId,
      siegeId: siege.id,
      result,
      isSallyOut: true
    };
  }

  private planBotAssault(
    state: GameState,
    map: HexMap,
    wb: Warband,
    profile: PersonalityProfile,
    shadow: BatchShadow,
    myHoldUnderSiege = false
  ): GameCommand | null {
    const siege = state.sieges.find((sg) => sg.besiegerWarbandId === wb.id);
    if (
      !siege ||
      !shadow.sieges.some((sg) => sg.id === siege.id) ||
      wb.fieldDrill ||
      wb.remainingMp <= 0 ||
      shadow.engagedWarbandIds.has(wb.id) ||
      !hasSiegeDefenders(state, siege)
    ) {
      return null;
    }
    const hold = state.settlements.find((s) => s.id === siege.settlementId)!;
    const input = buildSiegeAssaultInput(state, siege, map, "SHIELD_WALL", "SHIELD_WALL");
    const strengths = computeBattleStrengths(input);

    // Lift a stalled, severely outmatched siege (after >= 6 turns) or lift to defend our own besieged capital
    const hopelessSiege =
      siege.turnsUnderSiege >= 6 &&
      strengths.defender > 0 &&
      strengths.attacker < strengths.defender * 0.5;
    const myCapitalBesieged =
      myHoldUnderSiege &&
      state.settlements.some(
        (s) => s.factionId === wb.factionId && s.isCapital && shadow.sieges.some((sg) => sg.settlementId === s.id)
      );
    if (hopelessSiege || (myCapitalBesieged && strengths.attacker < strengths.defender * profile.attackRatio)) {
      shadow.sieges = shadow.sieges.filter((sg) => sg.id !== siege.id);
      return {
        type: "LIFT_SIEGE",
        factionId: wb.factionId,
        siegeId: siege.id
      };
    }

    if (siege.turnsUnderSiege < minSiegeTurns(state)) {
      return null;
    }
    const garrisonChanged = state.warbands.some(
      (w) =>
        w.factionId === hold.factionId &&
        (axialEquals(w.coord, hold.coord) ||
          axialEquals(shadow.warbandCoords.get(w.id) ?? w.coord, hold.coord)) &&
        (shadow.orderedWarbandIds.has(w.id) || shadow.engagedWarbandIds.has(w.id))
    );
    if (hold.lastAssaultedTurn === state.turn || garrisonChanged) {
      return null;
    }
    if (strengths.attacker < strengths.defender * (profile.attackRatio + BOT_ASSAULT_EXTRA_RATIO)) {
      return null;
    }
    const result = autoResolveLandBattle(input);
    shadow.engagedWarbandIds.add(wb.id);
    for (const w of holdGarrison(state, hold)) shadow.engagedWarbandIds.add(w.id);
    const outcome = previewSiegeAssaultOutcome(state, map, wb.factionId, siege.id, result, false);
    if (outcome.captured) {
      shadow.fallenSettlementIds.add(siege.settlementId);
      shadow.targetedEnemySettlementIds.add(siege.settlementId);
    }
    shadow.sieges = shadow.sieges.filter((sg) => !outcome.liftedSiegeIds.has(sg.id));
    return {
      type: "RESOLVE_SIEGE_ASSAULT",
      factionId: wb.factionId,
      siegeId: siege.id,
      result
    };
  }

  private planTreatyProposals(
    state: GameState,
    factionId: FactionId,
    personality: BotPersonality,
    effectiveFaith: FaithPath,
    myStrength: number,
    strengths: ReadonlyMap<FactionId, number>,
    otherFactions: readonly FactionState[],
    settlementsByFaction: ReadonlyMap<FactionId, Settlement[]>,
    incomingProposers: ReadonlySet<FactionId>,
    shadow: BatchShadow,
    rng: Xoshiro128StarStar
  ): Array<{ readonly targetFactionId: FactionId; readonly treaty: ProposalTreatyKind }> {
    const planned: Array<{ readonly targetFactionId: FactionId; readonly treaty: ProposalTreatyKind }> =
      [];
    const maxProposals = personality === "MERCHANT_JARL" ? 2 : 1;

    // Shuffle scan order deterministically each turn so bots reach all partners over time
    const ordered = [...otherFactions];
    const startIdx = ordered.length > 0 ? (state.turn + rng.nextInt(ordered.length)) % ordered.length : 0;
    const rotated = [...ordered.slice(startIdx), ...ordered.slice(0, startIdx)];

    for (const target of rotated) {
      if (planned.length >= maxProposals) break;
      if (incomingProposers.has(target.id)) continue;
      if ((settlementsByFaction.get(target.id)?.length ?? 0) === 0) continue;
      const pairKey = diplomacyPairKey(factionId, target.id);
      if (shadow.futureWarPairs.has(pairKey) || shadow.futurePeacePairs.has(pairKey)) continue;

      const rel = findRelation(shadow.relations, factionId, target.id);
      if (!rel) continue;
      const cooling = rel.lastActionTurn > 0 && state.turn - rel.lastActionTurn < BOT_PROPOSAL_COOLDOWN_TURNS;
      const freshWar = rel.status === "WAR" && rel.lastActionTurn === rel.warStartedTurn;
      if (cooling && !freshWar && rel.treaties.length === 0) continue;

      const targetStrength = strengths.get(target.id) ?? 0;
      const targetFaith = shadow.faithByFaction.get(target.id) ?? target.religion.faithPath;

      let candidate: ProposalTreatyKind | null = null;

      if (rel.status === "WAR") {
        const warAge = state.turn - rel.warStartedTurn;
        if (target.id === getCoalitionLeader(state)) {
          if (myStrength < targetStrength * BOT_LEADER_PEACE_RATIO) candidate = "PEACE_TREATY";
        } else if (personality === "MERCHANT_JARL" && warAge >= 80) {
          candidate = "PEACE_TREATY";
        } else if (
          personality === "STEADFAST_BUILDER" &&
          (warAge >= 80 || myStrength < targetStrength * 0.7)
        ) {
          candidate = "PEACE_TREATY";
        } else if (
          personality === "CUNNING_OPPORTUNIST" &&
          warAge >= BOT_CUNNING_PEACE_WAR_AGE &&
          myStrength < targetStrength * 0.8
        ) {
          candidate = "PEACE_TREATY";
        } else if (
          personality === "BERSERKER_RAIDER" &&
          warAge >= 15 &&
          myStrength < targetStrength * 0.55
        ) {
          candidate = "PEACE_TREATY";
        } else if (
          personality === "FAITH_ZEALOT" &&
          warAge >= 15 &&
          myStrength < targetStrength * 0.6
        ) {
          candidate = "PEACE_TREATY";
        }
      } else if (personality === "MERCHANT_JARL") {
        if (rel.trust <= -45) continue;
        if (!rel.treaties.includes("TRADE_PACT")) {
          candidate = "TRADE_PACT";
        } else if (!rel.treaties.includes("NAP") && !rel.treaties.includes("ALLIANCE")) {
          candidate = "NAP";
        } else if (
          rel.trust >= 15 &&
          !rel.treaties.includes("DEFENSIVE_PACT") &&
          !rel.treaties.includes("ALLIANCE")
        ) {
          candidate = "DEFENSIVE_PACT";
        }
      } else if (personality === "STEADFAST_BUILDER") {
        if (rel.trust <= -45) continue;
        if (!rel.treaties.includes("DEFENSIVE_PACT") && !rel.treaties.includes("ALLIANCE")) {
          candidate = rel.trust >= 0 ? "DEFENSIVE_PACT" : "NAP";
        } else if (!rel.treaties.includes("NAP") && !rel.treaties.includes("ALLIANCE")) {
          candidate = "NAP";
        } else if (!rel.treaties.includes("TRADE_PACT")) {
          candidate = "TRADE_PACT";
        }
      } else if (personality === "CUNNING_OPPORTUNIST") {
        if (targetStrength >= myStrength * 0.9 && !rel.treaties.includes("TRADE_PACT")) {
          candidate = "TRADE_PACT";
        } else if (
          targetStrength > myStrength * 1.1 &&
          !rel.treaties.includes("NAP") &&
          !rel.treaties.includes("ALLIANCE")
        ) {
          candidate = "NAP";
        }
      } else if (personality === "FAITH_ZEALOT") {
        if (isSameFaithCamp(effectiveFaith, targetFaith) && !isFaithRival(effectiveFaith, targetFaith)) {
          if (rel.trust >= 10 && !rel.treaties.includes("ALLIANCE")) {
            candidate = "ALLIANCE";
          } else if (!rel.treaties.includes("DEFENSIVE_PACT") && !rel.treaties.includes("ALLIANCE")) {
            candidate = "DEFENSIVE_PACT";
          }
        }
      } else if (personality === "BERSERKER_RAIDER") {
        if (
          state.turn >= 12 &&
          myStrength >= targetStrength * 1.35 &&
          rel.vassalId === null &&
          !hasExistingOverlord(shadow.relations, target.id) &&
          !hasExistingOverlord(shadow.relations, factionId) &&
          !hasAnyVassals(shadow.relations, target.id)
        ) {
          candidate = "VASSALAGE";
        }
      }

      if (
        candidate !== null &&
        !(otherFactions.length === 1 && isRefusedInDuel(candidate)) &&
        canProposeTreatyNow(shadow.relations, shadow.proposals, factionId, target.id, candidate)
      ) {
        planned.push({ targetFactionId: target.id, treaty: candidate });
      }
    }

    return planned;
  }

  private decideTreatyResponse(
    currentTurn: number,
    personality: BotPersonality,
    myFaith: FaithPath,
    proposerFaith: FaithPath,
    treaty: ProposalTreatyKind,
    rel: DiplomaticRelation,
    myStrength: number,
    proposerStrength: number,
    activeWarCount: number,
    proposerLeads: boolean
  ): boolean {
    const faithRival = isFaithRival(myFaith, proposerFaith);
    const sameFaith = isSameFaithCamp(myFaith, proposerFaith);

    if (treaty === "PEACE_TREATY") {
      if (proposerLeads) {
        return myStrength < proposerStrength * BOT_LEADER_PEACE_RATIO;
      }
      if (personality === "MERCHANT_JARL" || personality === "STEADFAST_BUILDER") {
        return (
          myStrength < proposerStrength * BOT_WEAK_PEACE_RATIO ||
          currentTurn - rel.warStartedTurn >= BOT_LONG_WAR_AGE
        );
      }
      if (personality === "CUNNING_OPPORTUNIST") {
        return (
          myStrength < proposerStrength * BOT_WEAK_PEACE_RATIO ||
          currentTurn - rel.warStartedTurn >= BOT_CUNNING_PEACE_WAR_AGE
        );
      }
      if (personality === "FAITH_ZEALOT") {
        return !faithRival || myStrength < proposerStrength * 0.8;
      }
      return myStrength < proposerStrength * 0.65 || activeWarCount >= 2;
    }

    if (treaty === "VASSALAGE") {
      if (personality === "BERSERKER_RAIDER" || personality === "FAITH_ZEALOT") {
        return false;
      }
      return myStrength < proposerStrength * 0.45;
    }

    if (treaty === "TRADE_PACT") {
      if (
        personality === "MERCHANT_JARL" ||
        personality === "STEADFAST_BUILDER" ||
        personality === "CUNNING_OPPORTUNIST"
      ) {
        return true;
      }
      if (personality === "FAITH_ZEALOT") {
        return !faithRival;
      }
      return activeWarCount > 0 && myStrength < proposerStrength * 0.7;
    }

    if (treaty === "NAP") {
      if (
        personality === "MERCHANT_JARL" ||
        personality === "STEADFAST_BUILDER" ||
        personality === "CUNNING_OPPORTUNIST"
      ) {
        return true;
      }
      if (personality === "FAITH_ZEALOT") {
        return !faithRival;
      }
      return activeWarCount > 0 && myStrength < proposerStrength * 0.65;
    }

    if (treaty === "DEFENSIVE_PACT" || treaty === "ALLIANCE") {
      if (personality === "STEADFAST_BUILDER" || personality === "MERCHANT_JARL") {
        return rel.trust >= -10;
      }
      if (personality === "FAITH_ZEALOT") {
        return sameFaith && !faithRival;
      }
      if (personality === "CUNNING_OPPORTUNIST") {
        return treaty === "DEFENSIVE_PACT" ? rel.trust >= 0 : rel.trust >= 15;
      }
      return rel.trust >= 25;
    }

    return false;
  }

  private pickNextScience(
    priority: readonly ScienceBranch[],
    preferredLane: ProgressionCol,
    unlocked: ReadonlySet<ScienceId>,
    availableResearch: number
  ): ScienceId | null {
    for (let bi = 0; bi < priority.length; bi++) {
      const branch = priority[bi]!;
      const tree = SCIENCE_TREE_BY_ID[branch];
      if (!tree) continue;

      let bestTarget: ScienceId | null = null;
      let bestTargetScore = -Infinity;
      let bestAffordable: ScienceId | null = null;
      let bestAffordableScore = -Infinity;

      for (const id of tree.nodeIds) {
        if (unlocked.has(id)) continue;
        const spec = SCIENCE_SPECS[id];
        let met = 0;
        for (const p of spec.prereqs) {
          if (unlocked.has(p)) met++;
        }
        if (met < getRequiredPrereqCount(spec)) continue;
        const laneBonus = spec.col === preferredLane ? 25 : 0;
        const roleBonus =
          spec.nodeRole === "apex_capstone"
            ? 200
            : spec.nodeRole === "branch_capstone"
              ? 120
              : spec.nodeRole === "keystone"
                ? 40
                : 0;
        const score = spec.tier * 18 + laneBonus + roleBonus;
        if (score > bestTargetScore) {
          bestTargetScore = score;
          bestTarget = id;
        }
        if (availableResearch >= spec.researchCost && score > bestAffordableScore) {
          bestAffordableScore = score;
          bestAffordable = id;
        }
      }

      if (bestTarget !== null) {
        if (bi === 0) {
          // Save up for our highest-priority lane/capstone/apex target rather than spraying off-lane nodes
          return availableResearch >= SCIENCE_SPECS[bestTarget].researchCost ? bestTarget : null;
        }
        if (bestAffordable !== null) {
          return bestAffordable;
        }
      }
    }

    return null;
  }

  private pickNextTradition(
    priority: readonly TraditionBranch[],
    preferredLane: ProgressionCol,
    unlocked: ReadonlySet<TraditionId>,
    availableRenown: number
  ): TraditionId | null {
    for (let bi = 0; bi < priority.length; bi++) {
      const branch = priority[bi]!;
      const tree = TRADITION_TREE_BY_ID[branch];
      if (!tree) continue;

      let bestTarget: TraditionId | null = null;
      let bestTargetScore = -Infinity;
      let bestAffordable: TraditionId | null = null;
      let bestAffordableScore = -Infinity;

      for (const id of tree.nodeIds) {
        if (unlocked.has(id)) continue;
        const spec = TRADITION_SPECS[id];
        let met = 0;
        for (const p of spec.prereqs) {
          if (unlocked.has(p)) met++;
        }
        if (met < getRequiredPrereqCount(spec)) continue;
        const laneBonus = spec.col === preferredLane ? 25 : 0;
        const roleBonus =
          spec.nodeRole === "apex_capstone"
            ? 200
            : spec.nodeRole === "branch_capstone"
              ? 120
              : spec.nodeRole === "keystone"
                ? 40
                : 0;
        const score = spec.tier * 18 + laneBonus + roleBonus;
        if (score > bestTargetScore) {
          bestTargetScore = score;
          bestTarget = id;
        }
        if (availableRenown >= spec.renownCost && score > bestAffordableScore) {
          bestAffordableScore = score;
          bestAffordable = id;
        }
      }

      if (bestTarget !== null) {
        if (bi === 0) {
          return availableRenown >= TRADITION_SPECS[bestTarget].renownCost ? bestTarget : null;
        }
        if (bestAffordable !== null) {
          return bestAffordable;
        }
      }
    }

    return null;
  }

  private planArmyRecruitment(
    settlement: Settlement,
    warband: Warband,
    faction: FactionState,
    profile: PersonalityProfile,
    treasury: MutableTreasury,
    reservedSlotsByWarband: Map<string, number>,
    wantsScout: boolean,
    stateTurn: number
  ): GameCommand[] {
    const factionId = faction.id;
    const commands: GameCommand[] = [];
    let karls = settlement.karls;
    let food = settlement.food;
    const existingOrders = warband.recruitments ?? [];
    let queued = existingOrders.length + (reservedSlotsByWarband.get(warband.id) ?? 0);
    const totalUsed = (): number => warband.regiments.length + queued;
    const enqueue = (regimentKind: RecruitableRegimentKind): void => {
      const cost = computeArmyRecruitCost(regimentKind, warband.commander, faction);
      subtractCost(treasury, { timber: 0, iron: cost.iron, stone: 0, silver: cost.silver });
      karls -= cost.karls;
      food -= cost.food;
      queued += 1;
      reservedSlotsByWarband.set(warband.id, (reservedSlotsByWarband.get(warband.id) ?? 0) + 1);
      commands.push({
        type: "RECRUIT_REGIMENT",
        factionId,
        warbandId: warband.id,
        settlementId: settlement.id,
        regimentType: regimentKind
      });
    };
    const cap = computeSettlementCapacity(settlement, faction);
    const hallUpgradeReserve =
      warband.regiments.length >= 5 &&
      settlement.hallTier === 1 &&
      settlement.buildings.length + countPendingBuilds(settlement) >= cap.maxSlots &&
      !settlement.constructions.some((c) => c.action === "UPGRADE_HALL")
        ? computeEffectiveBuildingCost(HALL_TIER_SPECS[2].upgradeCost, faction).silver
        : 0;
    const effectiveSilverReserve = Math.max(profile.recruitSilverReserve, hallUpgradeReserve);
    const affordable = (regimentKind: RecruitableRegimentKind): boolean => {
      if (getRecruitmentLock(settlement, regimentKind) !== null) return false;
      const cost = computeArmyRecruitCost(regimentKind, warband.commander, faction);
      return (
        queued < MAX_RECRUIT_QUEUE &&
        queued < BOT_QUEUE_DEPTH &&
        totalUsed() < MAX_REGIMENTS_PER_WARBAND &&
        karls >= cost.karls &&
        food - cost.food >= RECRUIT_FOOD_FLOOR &&
        treasury.silver - cost.silver >= effectiveSilverReserve &&
        treasury.iron >= cost.iron
      );
    };
    const hasMilitaryBuilding = settlement.buildings.some((b) => getBuildingTrack(b.kind) === "MILITARY");
    if (wantsScout && affordable("SCOUTS")) enqueue("SCOUTS");
    for (const regimentKind of profile.recruitOrder) {
      if (queued >= BOT_QUEUE_DEPTH || totalUsed() >= MAX_REGIMENTS_PER_WARBAND) break;
      const spec = REGIMENT_RECRUIT_SPECS[regimentKind];
      if (spec.buildingKind === null && (hasMilitaryBuilding || stateTurn < 3)) continue;
      if (affordable(regimentKind)) {
        enqueue(regimentKind);
        break;
      }
    }
    return commands;
  }

  private planSettlementConstruction(
    settlement: Settlement,
    faction: FactionState,
    personality: BotPersonality,
    desiredFaith: ChosenFaithPath,
    profile: PersonalityProfile,
    treasury: MutableTreasury,
    track: ConstructionTrack,
    occupiedSlots: number
  ): GameCommand | null {
    const cap = computeSettlementCapacity(settlement, faction);
    const hasFreeSlot = occupiedSlots < cap.maxSlots;
    const isCivil = track === "CIVIL";

    // 1. Emergency food security when granary is running low
    if (isCivil && settlement.food < 65 && hasFreeSlot) {
      for (const emergencyKind of ["FARMSTEAD", "GRANARY"] as const) {
        if (settlement.buildings.some((b) => b.kind === emergencyKind)) continue;
        if (settlement.constructions.some((c) => c.buildingKind === emergencyKind)) continue;
        const cost = computeEffectiveBuildingCost(BUILDING_SPECS[emergencyKind].tiers[0]!.cost, faction);
        if (canAfford(treasury, cost)) {
          subtractCost(treasury, cost);
          return {
            type: "START_CONSTRUCTION",
            factionId: faction.id,
            settlementId: settlement.id,
            action: "BUILD",
            buildingKind: emergencyKind
          };
        }
      }
    }

    // 2. Hall tier upgrade (high priority for STEADFAST_BUILDER, or when slots fill up)
    const hallUpgradePending = settlement.constructions.some((c) => c.action === "UPGRADE_HALL");
    const wantsHallUpgrade =
      isCivil &&
      !hallUpgradePending &&
      settlement.hallTier < getMaxHallTier(settlement) &&
      (profile.hallUpgradePriority
        ? settlement.buildings.length >= 2 || !hasFreeSlot
        : !hasFreeSlot || (settlement.hallTier === 1 && settlement.buildings.length >= 3));

    if (wantsHallUpgrade) {
      const nextTier = (settlement.hallTier + 1) as HallTier;
      const upgradeCost = computeEffectiveBuildingCost(HALL_TIER_SPECS[nextTier].upgradeCost, faction);
      if (canAfford(treasury, upgradeCost)) {
        subtractCost(treasury, upgradeCost);
        return {
          type: "START_CONSTRUCTION",
          factionId: faction.id,
          settlementId: settlement.id,
          action: "UPGRADE_HALL"
        };
      }
    }

    // Build personality-aware building priority list (Zealot avoids pre-conversion Shrine if planning Christian)
    const buildOrder: readonly BuildingKind[] =
      personality === "FAITH_ZEALOT"
        ? profile.buildingPriority.filter((k) => k !== (desiredFaith === "CHRISTIAN" ? "SHRINE" : "CHURCH"))
        : profile.buildingPriority;
    const trackBuildOrder = buildOrder.filter((kind) => getBuildingTrack(kind) === track);

    // 3. Construct a new preferred building if slots are available
    if (hasFreeSlot) {
      for (const kind of trackBuildOrder) {
        if (settlement.buildings.some((b) => b.kind === kind)) continue;
        if (settlement.constructions.some((c) => c.buildingKind === kind)) continue;
        const chain = BUILDING_SPECS[kind];
        if (chain.requiresHarbor && !settlement.hasHarbor) continue;
        if (!canBuildFaithBuilding(faction.religion, kind, 1).allowed) continue;
        const tier1Cost = computeEffectiveBuildingCost(chain.tiers[0]!.cost, faction);
        if (!canAfford(treasury, tier1Cost)) continue;
        subtractCost(treasury, tier1Cost);
        return {
          type: "START_CONSTRUCTION",
          factionId: faction.id,
          settlementId: settlement.id,
          action: "BUILD",
          buildingKind: kind
        };
      }
    }

    // 4. Upgrade an existing building in priority order
    for (const kind of trackBuildOrder) {
      const existing = settlement.buildings.find((b) => b.kind === kind);
      if (!existing) continue;
      if (settlement.constructions.some((c) => c.buildingKind === kind)) continue;
      const chain = BUILDING_SPECS[kind];
      if (chain.requiresHarbor && !settlement.hasHarbor) continue;
      const nextTierSpec = chain.tiers[existing.tier];
      if (!nextTierSpec) continue;
      if (!canBuildFaithBuilding(faction.religion, kind, nextTierSpec.tier).allowed) continue;
      const upgradeCost = computeEffectiveBuildingCost(nextTierSpec.cost, faction);
      if (!canAfford(treasury, upgradeCost)) continue;
      subtractCost(treasury, upgradeCost);
      return {
        type: "START_CONSTRUCTION",
        factionId: faction.id,
        settlementId: settlement.id,
        action: "UPGRADE_BUILDING",
        buildingKind: kind
      };
    }

    // 5. Fallback: upgrade Hall if affordable
    if (isCivil && !hallUpgradePending && settlement.hallTier < getMaxHallTier(settlement)) {
      const nextTier = (settlement.hallTier + 1) as HallTier;
      const upgradeCost = computeEffectiveBuildingCost(HALL_TIER_SPECS[nextTier].upgradeCost, faction);
      if (canAfford(treasury, upgradeCost)) {
        subtractCost(treasury, upgradeCost);
        return {
          type: "START_CONSTRUCTION",
          factionId: faction.id,
          settlementId: settlement.id,
          action: "UPGRADE_HALL"
        };
      }
    }

    return null;
  }

  private planBotExpedition(
    state: GameState,
    map: HexMap,
    wb: Warband,
    personality: BotPersonality,
    rng: Xoshiro128StarStar,
    shadow: BatchShadow
  ): GameCommand | undefined {
    const wbFaction = state.factions.find((f) => f.id === wb.factionId);
    if (isSeaIced(state) && (!wbFaction || !computeFactionExpeditionBonuses(wbFaction).ignoreSeaIce)) {
      return undefined;
    }
    const base = { type: "START_EXPEDITION" as const, factionId: wb.factionId, warbandId: wb.id };
    const voyage = (): GameCommand | undefined => this.planBotVoyage(state, wb, personality, rng, shadow);
    if (personality !== "BERSERKER_RAIDER") {
      const sail = voyage();
      if (sail) return sail;
    }
    if (personality === "BERSERKER_RAIDER") {
      const pick = listRaidOptions(state, map, wb)
        .filter(
          (o) =>
            !shadow.pillagedSettlementIds.has(o.settlementId) &&
            !shadow.targetedEnemySettlementIds.has(o.settlementId) &&
            !shadow.sieges.some((sg) => sg.settlementId === o.settlementId) &&
            !isHostileActionBlockedByTreaty(
              shadow.relations,
              wb.factionId,
              state.settlements.find((s) => s.id === o.settlementId)?.factionId ?? wb.factionId,
              state.turn
            ).blocked
        )
        .sort(
          (a, b) =>
            b.lootEstimate - a.lootEstimate ||
            (a.settlementId < b.settlementId ? -1 : a.settlementId > b.settlementId ? 1 : 0)
        )[0];
      if (!pick) return voyage();
      shadow.targetedEnemySettlementIds.add(pick.settlementId);
      return { ...base, kind: "RAID", targetSettlementId: pick.settlementId };
    }
    if (rng.nextInt(100) < BOT_EXPLORE_PCT && hasUnchartedSea(state, map, wb)) {
      return { ...base, kind: "EXPLORE" };
    }
    return undefined;
  }

  private planBotBoarding(
    state: GameState,
    map: HexMap,
    wb: Warband,
    rng: Xoshiro128StarStar
  ): GameCommand | undefined {
    if (wb.fieldDrill || wb.expedition) return undefined;
    const atHarbour = state.settlements.some(
      (s) => s.factionId === wb.factionId && s.hasHarbor && axialEquals(s.coord, wb.coord)
    );
    if (!atHarbour || rng.nextInt(100) >= BOT_BOARD_PCT) return undefined;
    for (const coast of hexNeighbors(wb.coord)) {
      const tile = map.getTile(coast);
      if (!tile || !isWaterTerrain(tile.terrain)) continue;
      const path = [wb.coord, coast];
      try {
        validateWarbandMove(state.warbands, map, wb, path);
      } catch {
        continue;
      }
      return { type: "MOVE_WARBAND", factionId: wb.factionId, warbandId: wb.id, path };
    }
    return undefined;
  }

  private planBotVoyage(
    state: GameState,
    wb: Warband,
    personality: BotPersonality,
    rng: Xoshiro128StarStar,
    shadow: BatchShadow
  ): GameCommand | undefined {
    if (wb.expedition || wb.fieldDrill) return undefined;
    const atWar = shadow.relations.some(
      (r) => r.status === "WAR" && (r.factionA === wb.factionId || r.factionB === wb.factionId)
    );
    if (atWar) return undefined;
    const hold = state.settlements.find(
      (s) =>
        s.factionId === wb.factionId &&
        s.hasHarbor &&
        hexDistance(s.coord, wb.coord) === 1 &&
        !shadow.voyagedHoldIds.has(s.id)
    );
    if (!hold) return undefined;
    const wbFaction = state.factions.find((f) => f.id === wb.factionId);
    const provisions = computeVoyageProvisions(wbFaction);
    const silver = shadow.silverByFaction.get(wb.factionId) ?? 0;
    if (silver < provisions.silver + BOT_VOYAGE_SILVER_RESERVE) return undefined;
    if (hold.food < provisions.food + BOT_VOYAGE_FOOD_RESERVE) return undefined;
    if (rng.nextInt(100) >= BOT_VOYAGE_PCT) return undefined;
    shadow.voyagedHoldIds.add(hold.id);
    shadow.silverByFaction.set(wb.factionId, silver - provisions.silver);
    return {
      type: "START_VOYAGE",
      factionId: wb.factionId,
      warbandId: wb.id,
      destination: BOT_VOYAGE_DESTINATION[personality]
    };
  }

  private planSettlementHold(
    settlement: Settlement,
    faction: FactionState,
    personality: BotPersonality,
    treasury: MutableTreasury,
    turn: number,
    availableThralls: number
  ): GameCommand[] {
    const factionId = faction.id;
    const commands: GameCommand[] = [];
    if (
      personality === "MERCHANT_JARL" &&
      faction.religion.faithPath !== "CHRISTIAN" &&
      availableThralls > BOT_THRALL_SELL_KEEP
    ) {
      commands.push({
        type: "SELL_THRALLS",
        factionId,
        settlementId: settlement.id,
        count: Math.min(BOT_THRALL_SELL_MAX, availableThralls - BOT_THRALL_SELL_KEEP)
      });
    }
    const feastCooldown = computeEffectiveFeastCooldown(faction);
    const cooldownOver =
      settlement.lastFeastTurn === 0 || settlement.lastFeastTurn + feastCooldown <= turn;
    const feast = computeFeastCost(settlement.karls, faction);
    if (
      !settlement.kind &&
      cooldownOver &&
      settlement.food >= feast.food + BOT_FEAST_FOOD_RESERVE &&
      treasury.silver - feast.silver >= BOT_FEAST_SILVER_RESERVE
    ) {
      subtractCost(treasury, { timber: 0, iron: 0, stone: 0, silver: feast.silver });
      commands.push({ type: "HOLD_FEAST", factionId, settlementId: settlement.id });
    }
    return commands;
  }

  private planBotFounding(
    state: GameState,
    map: HexMap,
    faction: FactionState,
    wb: Warband,
    owned: readonly Settlement[],
    treasury: MutableTreasury,
    ordersBefore: readonly GameCommand[]
  ): GameCommand | null {
    const cost = getFoundingCost(faction);
    if (
      treasury.silver < cost.silver + BOT_FOUNDING_SILVER_RESERVE ||
      treasury.timber < cost.timber ||
      owned.length >= BOT_FOUNDING_MAX_SETTLEMENTS ||
      state.villages.some((v) => hexDistance(v.coord, wb.coord) <= BOT_VILLAGE_MARCH_RADIUS)
    ) {
      return null;
    }
    const candidates = owned.filter((s) => getFoundingBlock(state, map, faction, wb, s, state) === null);
    if (candidates.length === 0) return null;
    const replay = applyTurnBatch(state, { turn: state.turn, commands: ordersBefore }, map, {
      skipInvalidCommands: true,
      commandsOnly: true
    }).state;
    const factionThen = replay.factions.find((f) => f.id === faction.id)!;
    const warbandThen = replay.warbands.find((w) => w.id === wb.id);
    if (!warbandThen) return null;
    const source = candidates.find((s) => {
      const then = replay.settlements.find((r) => r.id === s.id);
      return then !== undefined && getFoundingBlock(replay, map, factionThen, warbandThen, then, state) === null;
    });
    if (!source) return null;
    subtractCost(treasury, { timber: cost.timber, iron: 0, stone: 0, silver: cost.silver });
    return { type: "FOUND_SETTLEMENT", factionId: faction.id, warbandId: wb.id, settlementId: source.id };
  }

  private planBotVillageAction(
    state: GameState,
    wb: Warband,
    personality: BotPersonality,
    owned: readonly Settlement[],
    shadow: BatchShadow,
    rng: Xoshiro128StarStar
  ): GameCommand | null {
    const moved = {
      ...state,
      warbands: state.warbands.map((w) => ({ ...w, coord: shadow.warbandCoords.get(w.id) ?? w.coord }))
    };
    for (const village of state.villages) {
      if (shadow.targetedVillageIds.has(village.id)) continue;
      if (hexDistance(wb.coord, village.coord) > 1) continue;
      if (village.tributaryOf === wb.factionId) continue;
      const tributaries = state.villages.filter((v) => v.tributaryOf === wb.factionId).length;
      const action = chooseVillageAction(personality, village, owned, tributaries, rng);
      if (action === "TRIBUTE" && computeWarbandPower(wb) <= village.militia) continue;
      if (getVillageActionBlock(moved, wb, village, action) !== null) continue;
      shadow.targetedVillageIds.add(village.id);
      return {
        type: action === "TRIBUTE" ? "DEMAND_TRIBUTE" : `${action}_VILLAGE`,
        factionId: wb.factionId,
        warbandId: wb.id,
        villageId: village.id
      };
    }
    return null;
  }

  private planMarchTowardVillage(
    state: GameState,
    map: HexMap,
    wb: Warband,
    effectiveRemainingMp: number,
    home: AxialCoord,
    personality: BotPersonality,
    owned: readonly Settlement[],
    shadow: BatchShadow
  ): readonly AxialCoord[] | null {
    const power = computeWarbandPower(wb);
    const onlyRaids = !wantsVillageSettlement(personality, owned);
    const targets = state.villages
      .filter(
        (v) =>
          power > v.militia &&
          v.tributaryOf !== wb.factionId &&
          !shadow.targetedVillageIds.has(v.id) &&
          hexDistance(home, v.coord) <= BOT_VILLAGE_MARCH_RADIUS &&
          !(
            onlyRaids &&
            v.lastRaidedTurn > 0 &&
            state.turn - v.lastRaidedTurn < VILLAGE_CONSTANTS.raidCooldownTurns
          )
      )
      .sort(
        (a, b) =>
          hexDistance(wb.coord, a.coord) - hexDistance(wb.coord, b.coord) ||
          compareCodeUnits(a.id, b.id)
      );
    for (const village of targets.slice(0, 2)) {
      const path = this.planPathToCoord(state, map, wb, effectiveRemainingMp, village.coord, shadow);
      if (path) {
        shadow.targetedVillageIds.add(village.id);
        return path;
      }
    }
    return null;
  }

  private findAdjacentAttackableSettlement(
    state: GameState,
    factionId: FactionId,
    wb: Warband,
    enemySettlements: readonly Settlement[],
    shadow: BatchShadow
  ): Settlement | null {
    for (const s of enemySettlements) {
      if (hexDistance(wb.coord, s.coord) !== 1) continue;
      if (shadow.targetedEnemySettlementIds.has(s.id)) continue;
      if (shadow.futureTargetedSettlementIds.has(s.id)) continue;
      if (shadow.futurePeacePairs.has(diplomacyPairKey(factionId, s.factionId))) continue;
      if (shadow.sieges.some((sg) => sg.settlementId === s.id)) continue;
      const blocked = isHostileActionBlockedByTreaty(
        shadow.relations,
        factionId,
        s.factionId,
        state.turn
      );
      if (blocked.blocked) continue;
      return s;
    }
    return null;
  }

  private buildBlockedTileSet(
    state: GameState,
    map: HexMap,
    factionId: FactionId,
    warbandId: string,
    shadow: BatchShadow
  ): Set<number> {
    const blocked = new Set<number>();
    for (const s of state.settlements) {
      if (s.factionId === factionId) continue;
      const idx = map.getTileIndex(s.coord.q, s.coord.r);
      if (idx >= 0) blocked.add(idx);
    }
    for (const w of state.warbands) {
      if (w.id === warbandId || w.factionId === factionId) continue;
      const pos = shadow.warbandCoords.get(w.id) ?? w.coord;
      const idx = map.getTileIndex(pos.q, pos.r);
      if (idx >= 0) blocked.add(idx);
    }
    return blocked;
  }

  private isTargetedVillage(state: GameState, coord: AxialCoord, shadow: BatchShadow): boolean {
    return state.villages.some((v) => shadow.targetedVillageIds.has(v.id) && axialEquals(v.coord, coord));
  }

  private isOccupiedByAnyOtherWarband(
    state: GameState,
    warbandId: string,
    coord: AxialCoord,
    shadow: BatchShadow
  ): boolean {
    for (const w of state.warbands) {
      if (w.id === warbandId) continue;
      const pos = shadow.warbandCoords.get(w.id) ?? w.coord;
      if (axialEquals(pos, coord)) return true;
    }
    return false;
  }

  private isOccupiedByEnemySettlement(
    state: GameState,
    factionId: FactionId,
    coord: AxialCoord
  ): boolean {
    for (const s of state.settlements) {
      if (s.factionId !== factionId && axialEquals(s.coord, coord)) {
        return true;
      }
    }
    return false;
  }

  private trimPathToValidPrefix(
    state: GameState,
    map: HexMap,
    wb: Warband,
    effectiveRemainingMp: number,
    rawPath: readonly AxialCoord[],
    shadow: BatchShadow
  ): readonly AxialCoord[] | null {
    if (rawPath.length < 2 || !axialEquals(rawPath[0]!, wb.coord)) {
      return null;
    }
    const mode = getWarbandMovementMode(wb);
    const wbFaction = state.factions.find((f) => f.id === wb.factionId);
    const landMaxMp = computeWarbandMaxMp(
      wb.regiments,
      wb.commander,
      wbFaction ? computeFactionWarbandMpBonus(wbFaction, false) : 0
    );
    const seasonalLandMaxMp = computeSeasonalWarbandMaxMp({ maxMp: landMaxMp }, state.season, wbFaction);

    let currentTile = map.getTile(rawPath[0]!);
    if (!currentTile) return null;

    let totalCost = 0;
    let landStepsCost = 0;
    let bestValidEnd = 0;

    for (let i = 1; i < rawPath.length; i++) {
      const nextCoord = rawPath[i]!;
      const dir = findNeighborDirection(currentTile, nextCoord);
      if (dir === null) break;
      const nextTile = map.getTile(nextCoord);
      if (!nextTile) break;

      const stepCost = computeStepCost(currentTile, nextTile, dir, mode);
      if (stepCost === null) break;

      if (totalCost + stepCost > effectiveRemainingMp) break;
      const nextLandCost = isLandPassable(nextTile) ? landStepsCost + stepCost : landStepsCost;
      if (nextLandCost > seasonalLandMaxMp) break;

      if (this.isOccupiedByEnemySettlement(state, wb.factionId, nextCoord)) break;

      // Enemy warbands block transit completely; friendly warbands can be passed through but not ended on
      let blockedByEnemyWarband = false;
      let occupiedByAnyWarband = false;
      for (const other of state.warbands) {
        if (other.id === wb.id) continue;
        const pos = shadow.warbandCoords.get(other.id) ?? other.coord;
        if (!axialEquals(pos, nextCoord)) continue;
        occupiedByAnyWarband = true;
        if (other.factionId !== wb.factionId) {
          blockedByEnemyWarband = true;
          break;
        }
      }
      if (blockedByEnemyWarband) break;

      totalCost += stepCost;
      landStepsCost = nextLandCost;
      currentTile = nextTile;

      if (!occupiedByAnyWarband && !this.isTargetedVillage(state, nextCoord, shadow)) {
        bestValidEnd = i;
      }
    }

    if (bestValidEnd < 1) {
      return null;
    }
    return rawPath.slice(0, bestValidEnd + 1);
  }

  private planMarchTowardEnemy(
    state: GameState,
    map: HexMap,
    wb: Warband,
    effectiveRemainingMp: number,
    enemySettlements: readonly Settlement[],
    shadow: BatchShadow
  ): readonly AxialCoord[] | null {
    const reach = (s: Settlement): number =>
      hexDistance(wb.coord, s.coord) + (s.kind ? BOT_MINOR_TARGET_PENALTY : 0);
    const sortedTargets = [...enemySettlements].sort(
      (a, b) =>
        reach(a) - reach(b) ||
        compareCodeUnits(a.id, b.id)
    );

    const blocked = this.buildBlockedTileSet(state, map, wb.factionId, wb.id, shadow);
    const mode = getWarbandMovementMode(wb);

    const maxTargetsToCheck = Math.min(2, sortedTargets.length);
    for (let ti = 0; ti < maxTargetsToCheck; ti++) {
      const target = sortedTargets[ti]!;
      if (hexDistance(wb.coord, target.coord) > MAX_PATH_SEARCH_DISTANCE) continue;

      // Choose closest passable land tile adjacent to enemy settlement
      const adjCandidates: AxialCoord[] = [];
      for (let d = 0; d < 6; d++) {
        const adj = hexNeighbor(target.coord, d as HexDirection);
        const tile = map.getTile(adj);
        if (!tile || !isLandPassable(tile)) continue;
        const idx = map.getTileIndex(adj.q, adj.r);
        if (idx < 0 || blocked.has(idx)) continue;
        adjCandidates.push(adj);
      }
      adjCandidates.sort(
        (a, b) =>
          hexDistance(wb.coord, a) - hexDistance(wb.coord, b) ||
          a.r - b.r ||
          a.q - b.q
      );

      for (let ai = 0; ai < Math.min(2, adjCandidates.length); ai++) {
        const goal = adjCandidates[ai]!;
        if (axialEquals(wb.coord, goal)) continue;
        const res = this.pathfinder.findPath(map, wb.coord, goal, mode, blocked);
        if (!res.found || res.path.length < 2) continue;
        const prefix = this.trimPathToValidPrefix(
          state,
          map,
          wb,
          effectiveRemainingMp,
          res.path,
          shadow
        );
        if (prefix) return prefix;
      }
    }

    return null;
  }

  private planPathToCoord(
    state: GameState,
    map: HexMap,
    wb: Warband,
    effectiveRemainingMp: number,
    goal: AxialCoord,
    shadow: BatchShadow
  ): readonly AxialCoord[] | null {
    if (axialEquals(wb.coord, goal) || hexDistance(wb.coord, goal) > MAX_PATH_SEARCH_DISTANCE) {
      return null;
    }
    const blocked = this.buildBlockedTileSet(state, map, wb.factionId, wb.id, shadow);
    const goalIdx = map.getTileIndex(goal.q, goal.r);
    if (goalIdx < 0 || blocked.has(goalIdx)) return null;

    const res = this.pathfinder.findPath(map, wb.coord, goal, getWarbandMovementMode(wb), blocked);
    if (!res.found || res.path.length < 2) return null;
    return this.trimPathToValidPrefix(state, map, wb, effectiveRemainingMp, res.path, shadow);
  }

  private planScoutPatrol(
    state: GameState,
    map: HexMap,
    wb: Warband,
    effectiveRemainingMp: number,
    homeCoord: AxialCoord,
    shadow: BatchShadow,
    rng: Xoshiro128StarStar
  ): readonly AxialCoord[] | null {
    const startTile = map.getTile(wb.coord);
    if (!startTile) return null;

    const mode = getWarbandMovementMode(wb);
    const wbFaction = state.factions.find((f) => f.id === wb.factionId);
    const landMaxMp = computeWarbandMaxMp(
      wb.regiments,
      wb.commander,
      wbFaction ? computeFactionWarbandMpBonus(wbFaction, false) : 0
    );
    const seasonalLandMaxMp = computeSeasonalWarbandMaxMp({ maxMp: landMaxMp }, state.season, wbFaction);
    const explored = new Set(state.exploredByFaction[wb.factionId] ?? []);

    const path: AxialCoord[] = [{ q: wb.coord.q, r: wb.coord.r }];
    let curTile = startTile;
    let totalCost = 0;
    let landCost = 0;
    let bestValidEnd = 0;

    // Fast 2-step greedy exploration / border patrol (no A* overhead for scouts)
    for (let step = 0; step < 2; step++) {
      let bestDir: HexDirection | null = null;
      let bestNextTile = curTile;
      let bestStepCost = 0;
      let bestScore = -Infinity;

      for (let d = 0; d < 6; d++) {
        const dir = d as HexDirection;
        const nextCoord = hexNeighbor(curTile, dir);
        const nextTile = map.getTile(nextCoord);
        if (!nextTile) continue;
        if (path.some((p) => axialEquals(p, nextCoord))) continue;

        const stepCost = computeStepCost(curTile, nextTile, dir, mode);
        if (stepCost === null) continue;
        if (totalCost + stepCost > effectiveRemainingMp) continue;
        const nextLand = isLandPassable(nextTile) ? landCost + stepCost : landCost;
        if (nextLand > seasonalLandMaxMp) continue;

        if (this.isOccupiedByEnemySettlement(state, wb.factionId, nextCoord)) continue;
        if (this.isOccupiedByAnyOtherWarband(state, wb.id, nextCoord, shadow)) continue;
        if (this.isTargetedVillage(state, nextCoord, shadow)) continue;

        const distFromHome = hexDistance(nextCoord, homeCoord);
        let score = rng.nextInt(15);
        const idx = map.getTileIndex(nextCoord.q, nextCoord.r);
        if (idx >= 0 && !explored.has(idx)) score += 25;
        if (nextTile.terrain === "HILLS") score += 12;
        if (isLandPassable(nextTile)) score += 6;
        if (distFromHome >= 2 && distFromHome <= 7) score += 10;
        else if (distFromHome > 8) score -= (distFromHome - 8) * 6;

        if (score > bestScore) {
          bestScore = score;
          bestDir = dir;
          bestNextTile = nextTile;
          bestStepCost = stepCost;
        }
      }

      if (bestDir === null) break;
      totalCost += bestStepCost;
      if (isLandPassable(bestNextTile)) {
        landCost += bestStepCost;
      }
      curTile = bestNextTile;
      path.push({ q: curTile.q, r: curTile.r });
      bestValidEnd = path.length - 1;
    }

    return bestValidEnd >= 1 ? path.slice(0, bestValidEnd + 1) : null;
  }
}
