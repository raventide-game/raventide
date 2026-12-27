import { canonicalStringify, computeStateHash } from "../hash.js";
import { compareAxial, hexDistance, type AxialCoord } from "../hex/coords.js";
import { MONTHS_PER_YEAR, seasonIndexForMonth } from "../state/calendar.js";
import {
  BOT_PERSONALITIES,
  SEASONS,
  type BotPersonality,
  type FactionState,
  type GameState,
  type ISimEngine,
  type Season,
  type UnlockedShipClass
} from "../state/types.js";
import {
  GATE_SABOTAGE_DURATION_TURNS,
  isValidCovertCooldown,
  isValidCovertReport,
  MAX_COVERT_LOG_ENTRIES
} from "../systems/covert.js";
import {
  diplomacyPairKey,
  isHostileActionBlockedByTreaty,
  isValidDiplomaticProposal,
  isValidDiplomaticRelation,
  type DiplomaticRelation
} from "../systems/diplomacy.js";
import {
  DILEMMA_BY_ID
} from "../systems/dilemmaCatalog.js";
import {
  isValidDilemmaEffectBundle
} from "../systems/dilemmas.js";
import {
  BUILDING_SPECS,
  computeSettlementCapacity,
  getBuildingTrack,
  getRecruitmentLock,
  type BuildingKind,
  type Settlement,
  type SettlementBuilding,
  MAX_RECRUIT_QUEUE
} from "../systems/economy.js";
import {
  getRegimentRank,
  isWorkshopBuilding,
  MAX_WORKSHOP_MASTERY_XP
} from "../systems/experience.js";
import {
  getRequiredPrereqCount,
  SCIENCE_SPECS,
  SHIP_CLASS_RANK,
  TRADITION_SPECS,
  type ScienceId,
  type TraditionId
} from "../systems/progression.js";
import { canBuildFaithBuilding, isValidReligionState } from "../systems/religion.js";
import type { VictoryRules } from "../systems/victory.js";
import {
  VOYAGE_DESTINATIONS,
  VOYAGE_MAX_TURNS,
  type Voyage
} from "../systems/voyages.js";
import {
  getEffectiveSiegeEquipmentMaxCount,
  RATIONING_SPECS,
  type SiegeState
} from "../systems/siege.js";
import {
  verifyTurnHashChain,
  type TurnHashChainEntry
} from "../net/types.js";
import {
  computeLordDerivedStats,
  getLordLevelForXp,
  getLordTotalSpentPoints,
  LORD_ARCHETYPE_SPECS,
  LORD_SKILL_SPECS,
  MAX_LORD_LEVEL,
  MAX_LORD_XP,
  type LordArchetype,
  type LordSkillId
} from "../systems/lords.js";
import {
  MAX_REGIMENTS_PER_WARBAND,
  MAX_REGIMENT_XP,
  REGIMENT_RECRUIT_SPECS,
  REGIMENT_SPECS,
  WARBAND_STANCE_SPECS,
  type RecruitableRegimentKind,
  type Regiment,
  type Warband
} from "../systems/warbands.js";

import type { Faith } from "../maps/schema.js";
import { isFaith, isRealmName } from "../maps/validator.js";
import { VILLAGE_CONSTANTS, villageMilitiaMax, type Village } from "../systems/villages.js";
import { getMaxHallTier, SETTLEMENT_KINDS, type SettlementKind } from "../systems/economy.js";

export const SAVE_FORMAT_VERSION = 4;
export const GAME_VERSION = "0.3.0";

export const MAX_HEADER_BYTES = 64 * 1024;
export const MAX_PAYLOAD_BYTES = 16 * 1024 * 1024;
export const MAX_SAVE_BYTES = 8 * 1024 * 1024;

export interface SaveFileHeader {
  readonly formatVersion: 4;
  readonly gameVersion: string;
  readonly turn: number;
  readonly year: number;
  readonly season: Season;
  readonly mapId: string;
  readonly stateHash: string;
  readonly mode: "sp" | "mp";
  readonly genesisChainHash?: string;
  readonly finalChainHash?: string;
  readonly chainLength?: number;
}

export interface SavedMarchOrder {
  readonly warbandId: string;
  readonly destination: AxialCoord;
  readonly turn: number;
}

export type SavedKnownVillage = Pick<Village, "id" | "name" | "coord" | "lastRaidedTurn"> &
  Partial<Pick<Village, "tributaryOf" | "faith" | "realm" | "population" | "militia">>;

export interface SavedSightMemory {
  readonly factionId: string;
  readonly holds: readonly Settlement[];
  readonly sites: readonly { readonly coord: AxialCoord; readonly village: SavedKnownVillage | null }[];
}

export interface EncodeSaveOptions {
  readonly mode?: "sp" | "mp";
  readonly marchOrder?: SavedMarchOrder;
  readonly sightMemory?: readonly SavedSightMemory[];
  readonly turnHashChain?: readonly TurnHashChainEntry[];
  readonly salt?: Uint8Array;
  readonly nonce?: Uint8Array;
}

export interface DecodeSaveOptions {
  readonly expectedMode?: "sp" | "mp";
  readonly expectedGenesisChainHash?: string;
}

export interface DecodedSaveFile {
  readonly header: SaveFileHeader;
  readonly state: GameState;
  readonly turnHashChain?: readonly TurnHashChainEntry[];
  readonly marchOrder?: SavedMarchOrder;
  readonly sightMemory?: readonly SavedSightMemory[];
}

const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder("utf-8", { fatal: true });
const HEX_64_RE = /^[0-9a-f]{64}$/;
const FORBIDDEN_KEYS = ["__proto__", "constructor", "prototype"] as const;
const MAX_SAVE_JSON_DEPTH = 64;
const SP_HEADER_KEYS = new Set<string>([
  "formatVersion",
  "gameVersion",
  "turn",
  "year",
  "season",
  "mapId",
  "stateHash",
  "mode"
]);
const MP_HEADER_KEYS = new Set<string>([
  ...SP_HEADER_KEYS,
  "genesisChainHash",
  "finalChainHash",
  "chainLength"
]);
const SP_PAYLOAD_KEYS = new Set<string>(["state", "marchOrder", "sightMemory"]);
const SIGHT_MEMORY_KEYS = new Set<string>(["factionId", "holds", "sites"]);
const KNOWN_SITE_KEYS = new Set<string>(["coord", "village"]);
const MP_PAYLOAD_KEYS = new Set<string>(["state", "turnHashChain", "marchOrder"]);
const MARCH_ORDER_KEYS = new Set<string>(["warbandId", "destination", "turn"]);
const COORD_KEYS = new Set<string>(["q", "r"]);
const VICTORY_RULE_KEYS = new Set<string>(["highKing", "faithHegemony", "sagaOfRenown", "renownTarget"]);
const VICTORY_RESULT_KEYS = new Set<string>(["factionId", "path", "turn"]);
const MIN_COMMANDER_BONUS_MP = -100;
const MAX_COMMANDER_BONUS_MP = 200;
const MIN_COMMANDER_BONUS_VISION = 0;
const MAX_COMMANDER_BONUS_VISION = 8;

function getRandomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  if (typeof globalThis.crypto !== "undefined" && typeof globalThis.crypto.getRandomValues === "function") {
    globalThis.crypto.getRandomValues(bytes);
    return bytes;
  }
  throw new Error("CSPRNG (crypto.getRandomValues) is required to generate save salt/nonce");
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isSafeInt(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function hasForbiddenKeys(value: unknown, maxDepth = MAX_SAVE_JSON_DEPTH): boolean {
  if (value === null || typeof value !== "object") {
    return false;
  }
  const stack: Array<{ readonly node: unknown; readonly depth: number }> = [
    { node: value, depth: 0 }
  ];
  while (stack.length > 0) {
    const current = stack.pop()!;
    const node = current.node;
    if (node === null || typeof node !== "object") {
      continue;
    }
    if (current.depth > maxDepth) {
      return true;
    }
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) {
        const child = node[i];
        if (child !== null && typeof child === "object") {
          if (current.depth + 1 > maxDepth) return true;
          stack.push({ node: child, depth: current.depth + 1 });
        }
      }
    } else {
      for (const key of FORBIDDEN_KEYS) {
        if (Object.prototype.hasOwnProperty.call(node, key)) {
          return true;
        }
      }
      const rec = node as Record<string, unknown>;
      for (const key of Object.keys(rec)) {
        const child = rec[key];
        if (child !== null && typeof child === "object") {
          if (current.depth + 1 > maxDepth) return true;
          stack.push({ node: child, depth: current.depth + 1 });
        }
      }
    }
  }
  return false;
}

function hasOnlyAllowedKeys(obj: Record<string, unknown>, allowed: ReadonlySet<string>): boolean {
  for (const key of Object.keys(obj)) {
    if (!allowed.has(key)) return false;
  }
  return true;
}

function isValidCoord(value: unknown): boolean {
  return isPlainObject(value) && isSafeInt(value.q) && isSafeInt(value.r);
}

function isValidMarchOrder(value: unknown, state: GameState): value is SavedMarchOrder {
  return (
    isPlainObject(value) &&
    hasOnlyAllowedKeys(value, MARCH_ORDER_KEYS) &&
    typeof value.warbandId === "string" &&
    state.warbands.some((w) => w.id === value.warbandId) &&
    isValidCoord(value.destination) &&
    hasOnlyAllowedKeys(value.destination as Record<string, unknown>, COORD_KEYS) &&
    isSafeInt(value.turn) &&
    value.turn >= 1 &&
    value.turn <= state.turn
  );
}

function isValidResourceBundle(value: unknown): boolean {
  return (
    isPlainObject(value) &&
    isSafeInt(value.timber) &&
    value.timber >= 0 &&
    isSafeInt(value.iron) &&
    value.iron >= 0 &&
    isSafeInt(value.stone) &&
    value.stone >= 0 &&
    isSafeInt(value.silver) &&
    value.silver >= 0
  );
}

function isValidSaveHeader(header: unknown): header is SaveFileHeader {
  if (!isPlainObject(header)) return false;
  if (header.formatVersion !== SAVE_FORMAT_VERSION) return false;
  if (!isNonEmptyString(header.gameVersion)) return false;
  if (!isSafeInt(header.turn) || header.turn < 1) return false;
  if (!isSafeInt(header.year)) return false;
  if (typeof header.season !== "string" || !(SEASONS as readonly string[]).includes(header.season)) {
    return false;
  }
  if (!isNonEmptyString(header.mapId)) return false;
  if (typeof header.stateHash !== "string" || !HEX_64_RE.test(header.stateHash)) return false;
  if (header.mode !== "sp" && header.mode !== "mp") return false;
  if (header.mode === "sp") {
    if (!hasOnlyAllowedKeys(header, SP_HEADER_KEYS)) return false;
    if (
      header.genesisChainHash !== undefined ||
      header.finalChainHash !== undefined ||
      header.chainLength !== undefined
    ) {
      return false;
    }
  } else {
    if (!hasOnlyAllowedKeys(header, MP_HEADER_KEYS)) return false;
    if (typeof header.genesisChainHash !== "string" || !HEX_64_RE.test(header.genesisChainHash)) {
      return false;
    }
    if (typeof header.finalChainHash !== "string" || !HEX_64_RE.test(header.finalChainHash)) {
      return false;
    }
    if (!isSafeInt(header.chainLength) || header.chainLength < 1) {
      return false;
    }
  }
  return true;
}

function isValidBuildingEntry(value: unknown): value is SettlementBuilding {
  if (!isPlainObject(value)) return false;
  if (typeof value.kind !== "string" || !Object.hasOwn(BUILDING_SPECS, value.kind)) {
    return false;
  }
  const spec = BUILDING_SPECS[value.kind as BuildingKind];
  if (!isSafeInt(value.tier) || value.tier < 1 || value.tier > spec.tiers.length) {
    return false;
  }
  if (
    !isSafeInt(value.masteryXp) ||
    value.masteryXp < 0 ||
    value.masteryXp > MAX_WORKSHOP_MASTERY_XP
  ) {
    return false;
  }
  if (!isSafeInt(value.idleTurns) || value.idleTurns < 0) {
    return false;
  }
  if (!isWorkshopBuilding(value.kind as BuildingKind) && (value.masteryXp !== 0 || value.idleTurns !== 0)) {
    return false;
  }
  return true;
}

function isValidActiveConstruction(
  value: unknown,
  hallTier: number,
  buildingTiers: ReadonlyMap<BuildingKind, number>,
  turn: number
): boolean {
  if (!isPlainObject(value)) return false;
  if (
    value.action !== "UPGRADE_HALL" &&
    value.action !== "BUILD" &&
    value.action !== "UPGRADE_BUILDING"
  ) {
    return false;
  }
  if (!isSafeInt(value.turnsRemaining) || value.turnsRemaining < 1) return false;
  if (!isValidResourceBundle(value.costPaid)) return false;
  if (!isSafeInt(value.startedTurn) || value.startedTurn < 0 || value.startedTurn > turn) return false;

  if (value.action === "UPGRADE_HALL") {
    if (value.buildingKind !== undefined) return false;
    return isSafeInt(value.targetTier) && value.targetTier === hallTier + 1 && value.targetTier <= 5;
  }

  if (typeof value.buildingKind !== "string" || !Object.hasOwn(BUILDING_SPECS, value.buildingKind)) {
    return false;
  }
  const kind = value.buildingKind as BuildingKind;
  const chain = BUILDING_SPECS[kind];
  if (!isSafeInt(value.targetTier) || value.targetTier < 1 || value.targetTier > chain.tiers.length) {
    return false;
  }

  if (value.action === "BUILD") {
    return value.targetTier === 1 && !buildingTiers.has(kind);
  }

  const existingTier = buildingTiers.get(kind);
  return existingTier !== undefined && value.targetTier === existingTier + 1;
}

function isValidConstructions(
  value: unknown,
  hallTier: number,
  buildingTiers: ReadonlyMap<BuildingKind, number>,
  maxSlots: number,
  turn: number
): boolean {
  if (!Array.isArray(value)) return false;
  const kinds = new Set<BuildingKind | undefined>();
  const trackStarts = new Set<string>();
  let pendingBuilds = 0;
  for (const entry of value) {
    if (!isValidActiveConstruction(entry, hallTier, buildingTiers, turn)) return false;
    const kind = entry.buildingKind as BuildingKind | undefined;
    if (kinds.has(kind)) return false;
    kinds.add(kind);
    const trackStart = `${getBuildingTrack(kind)}:${entry.startedTurn}`;
    if (trackStarts.has(trackStart)) return false;
    trackStarts.add(trackStart);
    if (entry.action === "BUILD") pendingBuilds += 1;
  }
  return buildingTiers.size + pendingBuilds <= maxSlots;
}

function isValidRecruitments(
  value: unknown,
  buildingTiers: ReadonlyMap<BuildingKind, number>,
  turn: number
): boolean {
  if (!Array.isArray(value) || value.length > MAX_RECRUIT_QUEUE) return false;
  const ids = new Set<string>();
  const lanes = new Set<BuildingKind | null>();
  for (const entry of value) {
    if (!isPlainObject(entry)) return false;
    if (typeof entry.regimentKind !== "string" || !Object.hasOwn(REGIMENT_RECRUIT_SPECS, entry.regimentKind)) {
      return false;
    }
    const spec = REGIMENT_RECRUIT_SPECS[entry.regimentKind as RecruitableRegimentKind];
    if (!isNonEmptyString(entry.id) || entry.id.length > 64 || ids.has(entry.id)) return false;
    ids.add(entry.id);
    if (entry.buildingKind !== spec.buildingKind) return false;
    if (spec.buildingKind !== null) {
      const tier = buildingTiers.get(spec.buildingKind);
      if (tier === undefined || tier < spec.buildingMinTier) return false;
    }
    if (!isSafeInt(entry.startedTurn) || entry.startedTurn < 0 || entry.startedTurn > turn) return false;
    const minLeft = lanes.has(spec.buildingKind) ? spec.halfTurns : 1;
    lanes.add(spec.buildingKind);
    if (!isSafeInt(entry.halfTurnsLeft) || entry.halfTurnsLeft < minLeft || entry.halfTurnsLeft > spec.halfTurns) {
      return false;
    }
    if (entry.halfTurnsLeft < spec.halfTurns && entry.startedTurn === turn) return false;
    const paid = entry.costPaid;
    if (
      !isPlainObject(paid) ||
      paid.karls !== spec.karls ||
      paid.food !== spec.food ||
      !isSafeInt(paid.silver) ||
      paid.silver < 0 ||
      paid.silver > spec.silver ||
      !isSafeInt(paid.iron) ||
      paid.iron < 0 ||
      paid.iron > spec.iron
    ) {
      return false;
    }
  }
  return true;
}

function isValidSettlement(
  value: unknown,
  turn: number,
  factionById?: ReadonlyMap<string, FactionState>
): boolean {
  if (!isPlainObject(value)) return false;
  if (!isNonEmptyString(value.id) || !isNonEmptyString(value.factionId) || !isNonEmptyString(value.name)) {
    return false;
  }
  if (!isValidCoord(value.coord)) return false;
  if (typeof value.isCapital !== "boolean" || typeof value.hasHarbor !== "boolean") return false;
  if (value.kind !== undefined && !SETTLEMENT_KINDS.includes(value.kind as SettlementKind)) {
    return false;
  }
  if (
    !isSafeInt(value.hallTier) ||
    value.hallTier < 1 ||
    value.hallTier > getMaxHallTier(value as unknown as Settlement)
  ) {
    return false;
  }
  if (!isSafeInt(value.food) || value.food < 0) return false;
  if (!isSafeInt(value.karls) || value.karls < 0) return false;
  if (!isSafeInt(value.thralls) || value.thralls < 0) return false;
  if (!isSafeInt(value.refugees) || value.refugees < 0) return false;
  if (!isSafeInt(value.cohesion) || value.cohesion < 0 || value.cohesion > 100) return false;
  if (!Array.isArray(value.buildings)) return false;

  const buildingTiers = new Map<BuildingKind, number>();
  for (const entry of value.buildings) {
    if (!isValidBuildingEntry(entry)) return false;
    if (buildingTiers.has(entry.kind)) return false;
    buildingTiers.set(entry.kind, entry.tier);
  }

  const ownerFaction =
    factionById && typeof value.factionId === "string"
      ? factionById.get(value.factionId)
      : undefined;
  const cap = computeSettlementCapacity(value as unknown as Settlement, ownerFaction);
  if (value.buildings.length > cap.maxSlots) return false;

  if (!isValidConstructions(value.constructions, value.hallTier, buildingTiers, cap.maxSlots, turn)) return false;
  if (!isValidRecruitments(value.recruitments, buildingTiers, turn)) return false;
  const maxIntrinsicGarrison = Math.max(20, Math.floor(cap.garrisonCap / 2));
  if (
    !isSafeInt(value.garrisonCasualties) ||
    value.garrisonCasualties < 0 ||
    value.garrisonCasualties > maxIntrinsicGarrison ||
    value.garrisonCasualties > 10_000
  ) {
    return false;
  }
  if (!isSafeInt(value.lastAssaultedTurn) || value.lastAssaultedTurn < 0) return false;
  if (!isSafeInt(value.lastSalliedTurn) || value.lastSalliedTurn < 0) return false;
  if (!isSafeInt(value.lastPillagedTurn) || value.lastPillagedTurn < 0) return false;
  if (!isSafeInt(value.gateSabotagedUntilTurn) || value.gateSabotagedUntilTurn < 0) return false;
  if (!isSafeInt(value.lastCivilStartTurn) || value.lastCivilStartTurn < 0) return false;
  if (!isSafeInt(value.lastMilitaryStartTurn) || value.lastMilitaryStartTurn < 0) return false;
  if (!isSafeInt(value.thrallSeasonPool) || value.thrallSeasonPool < 0) return false;
  if (!isSafeInt(value.lastFeastTurn) || value.lastFeastTurn < 0) return false;
  return true;
}

const MAX_REGIMENT_COUNT = 10_000;

function isValidRegiment(value: unknown): boolean {
  if (!isPlainObject(value)) return false;
  if (!isNonEmptyString(value.id)) return false;
  if (typeof value.kind !== "string" || !Object.hasOwn(REGIMENT_SPECS, value.kind)) return false;
  if (!isSafeInt(value.maxCount) || value.maxCount < 1 || value.maxCount > MAX_REGIMENT_COUNT) {
    return false;
  }
  if (!isSafeInt(value.count) || value.count < 0 || value.count > value.maxCount) return false;
  if (!isSafeInt(value.xp) || value.xp < 0 || value.xp > MAX_REGIMENT_XP) return false;
  if (!isSafeInt(value.gearTier) || value.gearTier < 0 || value.gearTier > 3) return false;
  if (!isSafeInt(value.turnsSinceCombat) || value.turnsSinceCombat < 0) return false;
  if (!isSafeInt(value.peakRank) || value.peakRank < 1 || value.peakRank > 5) return false;
  if (value.peakRank < getRegimentRank(value.xp)) return false;
  return true;
}

function isValidCommander(value: unknown): boolean {
  if (value === undefined) return true;
  if (!isPlainObject(value)) return false;
  if (!isNonEmptyString(value.id) || typeof value.name !== "string") return false;
  if (
    !isSafeInt(value.bonusMp) ||
    value.bonusMp < MIN_COMMANDER_BONUS_MP ||
    value.bonusMp > MAX_COMMANDER_BONUS_MP
  ) {
    return false;
  }
  if (
    !isSafeInt(value.bonusVision) ||
    value.bonusVision < MIN_COMMANDER_BONUS_VISION ||
    value.bonusVision > MAX_COMMANDER_BONUS_VISION
  ) {
    return false;
  }
  if (typeof value.archetype !== "string" || !Object.hasOwn(LORD_ARCHETYPE_SPECS, value.archetype)) {
    return false;
  }
  if (!isSafeInt(value.level) || value.level < 1 || value.level > MAX_LORD_LEVEL) return false;
  if (!isSafeInt(value.xp) || value.xp < 0 || value.xp > MAX_LORD_XP) return false;
  if (value.level !== getLordLevelForXp(value.xp)) return false;
  if (!isSafeInt(value.skillPoints) || value.skillPoints < 0 || value.skillPoints > MAX_LORD_LEVEL) {
    return false;
  }
  if (!isPlainObject(value.skills)) return false;
  const skills = value.skills as Record<string, unknown>;
  for (const [k, v] of Object.entries(skills)) {
    if (!Object.hasOwn(LORD_SKILL_SPECS, k)) return false;
    const spec = LORD_SKILL_SPECS[k as LordSkillId];
    if (!isSafeInt(v) || v < 1 || v > spec.maxRank) return false;
  }
  const typedSkills = skills as Readonly<Partial<Record<LordSkillId, number>>>;
  const spent = getLordTotalSpentPoints({ skills: typedSkills });
  if (spent + value.skillPoints !== value.level) return false;
  for (const [k, v] of Object.entries(typedSkills)) {
    if (!v) continue;
    const spec = LORD_SKILL_SPECS[k as LordSkillId];
    if (spec.requiredLinePoints > 0) {
      let lowerTierPoints = 0;
      for (const [ok, ov] of Object.entries(typedSkills)) {
        if (!ov) continue;
        const otherSpec = LORD_SKILL_SPECS[ok as LordSkillId];
        if (otherSpec.line === spec.line && otherSpec.tier < spec.tier) {
          lowerTierPoints += ov;
        }
      }
      if (lowerTierPoints < spec.requiredLinePoints) {
        return false;
      }
    }
  }
  const expected = computeLordDerivedStats(value.archetype as LordArchetype, typedSkills);
  if (value.bonusMp !== expected.bonusMp || value.bonusVision !== expected.bonusVision) {
    return false;
  }
  return true;
}

function isValidWarbandRecruitments(value: unknown, currentCount: number, turn: number): boolean {
  if (value === undefined) return true;
  if (!Array.isArray(value) || value.length > MAX_RECRUIT_QUEUE) return false;
  if (currentCount + value.length > MAX_REGIMENTS_PER_WARBAND) return false;
  const ids = new Set<string>();
  for (const entry of value) {
    if (!isPlainObject(entry)) return false;
    if (!isNonEmptyString(entry.id) || entry.id.length > 64 || ids.has(entry.id)) return false;
    ids.add(entry.id);
    if (typeof entry.regimentKind !== "string" || !Object.hasOwn(REGIMENT_RECRUIT_SPECS, entry.regimentKind)) {
      return false;
    }
    const spec = REGIMENT_RECRUIT_SPECS[entry.regimentKind as RecruitableRegimentKind];
    if (!isNonEmptyString(entry.settlementId)) return false;
    if (!isSafeInt(entry.startedTurn) || entry.startedTurn < 0 || entry.startedTurn > turn) return false;
    if (entry.totalQuarterTurns !== spec.quarterTurns) return false;
    if (
      !isSafeInt(entry.quarterTurnsLeft) ||
      entry.quarterTurnsLeft < 1 ||
      entry.quarterTurnsLeft > spec.quarterTurns
    ) {
      return false;
    }
    if (entry.quarterTurnsLeft < spec.quarterTurns && entry.startedTurn === turn) return false;
    const paid = entry.costPaid;
    if (
      !isPlainObject(paid) ||
      paid.karls !== spec.karls ||
      paid.food !== spec.food ||
      !isSafeInt(paid.iron) ||
      paid.iron < 0 ||
      paid.iron > spec.iron ||
      !isSafeInt(paid.silver) ||
      paid.silver < 0 ||
      paid.silver > spec.silver
    ) {
      return false;
    }
  }
  return true;
}
function isValidWarband(value: unknown, turn?: number): boolean {
  if (!isPlainObject(value)) return false;
  if (!isNonEmptyString(value.id) || !isNonEmptyString(value.factionId) || !isNonEmptyString(value.name)) {
    return false;
  }
  if (!isValidCoord(value.coord)) return false;
  if (
    !Array.isArray(value.regiments) ||
    value.regiments.length < 1 ||
    value.regiments.length > MAX_REGIMENTS_PER_WARBAND ||
    !value.regiments.every(isValidRegiment) ||
    !(value.regiments as Regiment[]).some((r) => r.count > 0)
  ) {
    return false;
  }
  if (!isValidCommander(value.commander)) return false;
  if (!isSafeInt(value.maxMp) || value.maxMp < 1) return false;
  if (!isSafeInt(value.remainingMp) || value.remainingMp < 0) return false;
  if (typeof value.embarked !== "boolean") return false;
  if (value.fleetMode !== "naval_shallow" && value.fleetMode !== "naval_ocean") return false;
  if (typeof value.fieldDrill !== "boolean") return false;
  if (value.stance !== undefined && (typeof value.stance !== "string" || !Object.hasOwn(WARBAND_STANCE_SPECS, value.stance))) {
    return false;
  }
  const effectiveStance = (value.stance as Warband["stance"] | undefined) ?? (value.fieldDrill ? "FIELD_DRILL" : "MARCH");
  if (value.fieldDrill !== (effectiveStance === "FIELD_DRILL")) return false;
  if (effectiveStance === "FIELD_DRILL" && value.remainingMp !== 0) return false;
  if (value.embarked && effectiveStance !== "MARCH") return false;
  if (!isValidWarbandRecruitments(value.recruitments, (value.regiments as Regiment[]).length, turn ?? Number.MAX_SAFE_INTEGER)) {
    return false;
  }
  if (value.expedition !== undefined && !isValidExpedition(value.expedition)) return false;
  if (
    value.lastHitAndRunTurn !== undefined &&
    (!isSafeInt(value.lastHitAndRunTurn) ||
      value.lastHitAndRunTurn < 1 ||
      (turn !== undefined && value.lastHitAndRunTurn > turn))
  ) {
    return false;
  }
  return true;
}

function isValidVoyage(value: unknown, turn?: number): boolean {
  if (!isPlainObject(value)) return false;
  if (!isNonEmptyString(value.id) || !isNonEmptyString(value.factionId)) return false;
  if (!isNonEmptyString(value.homeSettlementId)) return false;
  if (!(VOYAGE_DESTINATIONS as readonly unknown[]).includes(value.destination)) return false;
  if (!isSafeInt(value.departedTurn) || value.departedTurn < 1) return false;
  if (!isSafeInt(value.returnTurn)) return false;
  const duration = value.returnTurn - value.departedTurn;
  if (duration < 1 || duration > VOYAGE_MAX_TURNS) return false;
  if (!isValidWarband(value.warband, turn)) return false;
  const warband = value.warband as Warband;
  return (
    warband.embarked &&
    warband.expedition === undefined &&
    !warband.fieldDrill &&
    (warband.stance === undefined || warband.stance === "MARCH") &&
    (warband.recruitments === undefined || warband.recruitments.length === 0)
  );
}

function isValidExpedition(value: unknown): boolean {
  if (!isPlainObject(value) || !isSafeInt(value.startedTurn) || value.startedTurn < 0) return false;
  if (value.kind === "EXPLORE") return value.targetSettlementId === undefined;
  if (value.kind === "RAID") return isNonEmptyString(value.targetSettlementId);
  return false;
}

function isValidSiege(
  value: unknown,
  factionById?: ReadonlyMap<string, FactionState>
): boolean {
  if (!isPlainObject(value)) return false;
  if (
    !isNonEmptyString(value.id) ||
    !isNonEmptyString(value.settlementId) ||
    !isNonEmptyString(value.besiegerFactionId) ||
    !isNonEmptyString(value.besiegerWarbandId)
  ) {
    return false;
  }
  if (!isSafeInt(value.turnsUnderSiege) || value.turnsUnderSiege < 0) return false;
  if (typeof value.rationing !== "string" || !Object.hasOwn(RATIONING_SPECS, value.rationing)) {
    return false;
  }
  if (typeof value.coastalBlockaded !== "boolean") return false;
  const besiegerFaction =
    factionById && typeof value.besiegerFactionId === "string"
      ? factionById.get(value.besiegerFactionId)
      : undefined;
  const maxRams = getEffectiveSiegeEquipmentMaxCount("RAM", besiegerFaction);
  const maxTowers = getEffectiveSiegeEquipmentMaxCount("TOWER", besiegerFaction);
  if (!isSafeInt(value.rams) || value.rams < 0 || value.rams > maxRams) {
    return false;
  }
  if (!isSafeInt(value.towers) || value.towers < 0 || value.towers > maxTowers) {
    return false;
  }
  return true;
}

function isValidVictoryRules(value: unknown): value is VictoryRules {
  if (!isPlainObject(value) || !hasOnlyAllowedKeys(value, VICTORY_RULE_KEYS)) return false;
  if (
    typeof value.highKing !== "boolean" ||
    typeof value.faithHegemony !== "boolean" ||
    typeof value.sagaOfRenown !== "boolean"
  ) {
    return false;
  }
  if (!isSafeInt(value.renownTarget) || value.renownTarget < 1) return false;
  return value.highKing || value.faithHegemony || value.sagaOfRenown;
}

function isValidVictoryResult(
  value: unknown,
  factionIds: ReadonlySet<string>,
  rules: VictoryRules,
  currentTurn: number
): boolean {
  if (!isPlainObject(value) || !hasOnlyAllowedKeys(value, VICTORY_RESULT_KEYS)) return false;
  if (!isNonEmptyString(value.factionId) || !factionIds.has(value.factionId)) return false;
  if (!isSafeInt(value.turn) || value.turn < 1 || value.turn > currentTurn) return false;
  switch (value.path) {
    case "HIGH_KING":
      return rules.highKing;
    case "FAITH_HEGEMONY":
      return rules.faithHegemony;
    case "SAGA_OF_RENOWN":
      return rules.sagaOfRenown;
    default:
      return false;
  }
}

function isBoundedInt(value: unknown, max: number): boolean {
  return isSafeInt(value) && value >= 0 && value <= max;
}

function isValidIntCoord(value: unknown): value is AxialCoord {
  return isPlainObject(value) && isSafeInt(value.q) && isSafeInt(value.r);
}

const MAX_LAND_ENTRIES = 10_000;

function isValidLand(
  villages: unknown,
  ruins: unknown,
  settlementCoordKeys: ReadonlySet<string>,
  turn: number,
  factionIds: ReadonlySet<string>
): boolean {
  if (!Array.isArray(villages) || villages.length > MAX_LAND_ENTRIES) return false;
  if (!Array.isArray(ruins) || ruins.length > MAX_LAND_ENTRIES) return false;
  const ids = new Set<string>();
  const coords = new Set<string>(settlementCoordKeys);
  const claim = (coord: AxialCoord): boolean => {
    const key = `${coord.q},${coord.r}`;
    if (coords.has(key)) return false;
    coords.add(key);
    return true;
  };
  for (const v of villages) {
    if (!isValidVillage(v, turn, factionIds, false)) return false;
    if (ids.has(v.id)) return false;
    ids.add(v.id);
    if (!claim(v.coord as AxialCoord)) return false;
  }
  return ruins.every((r) => isValidIntCoord(r) && claim(r));
}

function isValidVillage(
  v: unknown,
  turn: number,
  factionIds: ReadonlySet<string>,
  remembered: boolean
): v is Record<string, unknown> & { id: string } {
  if (!isPlainObject(v) || !isNonEmptyString(v.id) || !isNonEmptyString(v.name)) return false;
  if (!isValidIntCoord(v.coord)) return false;
  const optional = (value: unknown) => remembered && value === undefined;
  if (!optional(v.population) && !isBoundedInt(v.population, VILLAGE_CONSTANTS.populationMax)) return false;
  if (v.faith !== undefined && !isFaith(v.faith)) return false;
  if (v.realm !== undefined && !isRealmName(v.realm)) return false;
  if (!optional(v.militia) && !isBoundedInt(v.militia, villageMilitiaMax(v as { faith?: Faith }))) return false;
  if (!isBoundedInt(v.lastRaidedTurn, turn)) return false;
  return v.tributaryOf === undefined || (typeof v.tributaryOf === "string" && factionIds.has(v.tributaryOf));
}

function isValidSightMemory(value: unknown, state: GameState): value is readonly SavedSightMemory[] {
  const factionById = new Map(state.factions.map((f) => [f.id, f]));
  const factionIds = new Set(factionById.keys());
  if (!Array.isArray(value) || value.length > factionIds.size) return false;
  const viewers = new Set<string>();
  for (const entry of value) {
    if (!isPlainObject(entry) || !hasOnlyAllowedKeys(entry, SIGHT_MEMORY_KEYS)) return false;
    const viewer = entry.factionId;
    if (typeof viewer !== "string" || !factionIds.has(viewer) || viewers.has(viewer)) return false;
    viewers.add(viewer);
    const { holds, sites } = entry;
    if (!Array.isArray(holds) || holds.length > MAX_LAND_ENTRIES) return false;
    if (!Array.isArray(sites) || sites.length > MAX_LAND_ENTRIES) return false;
    const holdsValid = holds.every(
      (h) =>
        isValidSettlement(h, state.turn, factionById) &&
        (h as Settlement).factionId !== viewer &&
        factionIds.has((h as Settlement).factionId)
    );
    if (!holdsValid) return false;
    const sitesValid = sites.every(
      (site) =>
        isPlainObject(site) &&
        hasOnlyAllowedKeys(site, KNOWN_SITE_KEYS) &&
        isValidIntCoord(site.coord) &&
        (site.village === null ||
          (isValidVillage(site.village, state.turn, factionIds, true) &&
            compareAxial(site.village.coord as AxialCoord, site.coord) === 0))
    );
    if (!sitesValid) return false;
  }
  return true;
}

export function isValidGameState(state: unknown): state is GameState {
  if (!isPlainObject(state)) return false;
  if (state.schemaVersion !== 4) return false;
  if (!isSafeInt(state.seed) || state.seed < 0) return false;
  if (!isNonEmptyString(state.mapId)) return false;
  if (!isSafeInt(state.turn) || state.turn < 1) return false;
  if (!isSafeInt(state.year)) return false;
  if (
    !isSafeInt(state.monthIndex) ||
    state.monthIndex < 0 ||
    state.monthIndex >= MONTHS_PER_YEAR
  ) {
    return false;
  }
  if (!isSafeInt(state.seasonIndex) || state.seasonIndex < 0 || state.seasonIndex >= SEASONS.length) {
    return false;
  }
  if (state.seasonIndex !== seasonIndexForMonth(state.monthIndex)) return false;
  if (state.season !== SEASONS[state.seasonIndex]) return false;

  if (
    !Array.isArray(state.prngState) ||
    state.prngState.length !== 4 ||
    !state.prngState.every((n) => isSafeInt(n) && n >= 0 && n <= 0xffffffff) ||
    !state.prngState.some((n) => n !== 0)
  ) {
    return false;
  }

  if (!Array.isArray(state.factions)) return false;
  const factionIds = new Set<string>();
  const factionById = new Map<string, FactionState>();
  for (const faction of state.factions) {
    if (!isPlainObject(faction)) return false;
    if (!isNonEmptyString(faction.id) || typeof faction.name !== "string") return false;
    if (typeof faction.isHuman !== "boolean") return false;
    if (faction.isHuman) {
      if (faction.botPersonality !== null) return false;
    } else if (
      typeof faction.botPersonality !== "string" ||
      !BOT_PERSONALITIES.includes(faction.botPersonality as BotPersonality)
    ) {
      return false;
    }
    if (!isSafeInt(faction.renown)) return false;
    if (!isSafeInt(faction.research) || faction.research < 0) return false;
    if (!isValidResourceBundle(faction.treasury)) return false;
    if (!Array.isArray(faction.unlockedTraditions)) return false;
    const tradSet = new Set<string>();
    for (const tid of faction.unlockedTraditions) {
      if (typeof tid !== "string" || !Object.hasOwn(TRADITION_SPECS, tid) || tradSet.has(tid)) {
        return false;
      }
      tradSet.add(tid);
    }
    for (const tid of tradSet) {
      const spec = TRADITION_SPECS[tid as TraditionId];
      let met = 0;
      for (const prereq of spec.prereqs) {
        if (tradSet.has(prereq)) met++;
      }
      if (met < getRequiredPrereqCount(spec)) return false;
    }
    if (!Array.isArray(faction.unlockedSciences)) return false;
    const sciSet = new Set<string>();
    let expectedGearTier = 0;
    let expectedShip: UnlockedShipClass = "COASTAL";
    for (const sid of faction.unlockedSciences) {
      if (typeof sid !== "string" || !Object.hasOwn(SCIENCE_SPECS, sid) || sciSet.has(sid)) {
        return false;
      }
      sciSet.add(sid);
      const spec = SCIENCE_SPECS[sid as ScienceId];
      if (spec.unlocksGearTier !== undefined && spec.unlocksGearTier > expectedGearTier) {
        expectedGearTier = spec.unlocksGearTier;
      }
      if (
        spec.unlocksShipClass !== undefined &&
        SHIP_CLASS_RANK[spec.unlocksShipClass] > SHIP_CLASS_RANK[expectedShip]
      ) {
        expectedShip = spec.unlocksShipClass;
      }
    }
    for (const sid of sciSet) {
      const spec = SCIENCE_SPECS[sid as ScienceId];
      let met = 0;
      for (const prereq of spec.prereqs) {
        if (sciSet.has(prereq)) met++;
      }
      if (met < getRequiredPrereqCount(spec)) return false;
    }
    if (
      !isSafeInt(faction.unlockedGearTier) ||
      faction.unlockedGearTier < 0 ||
      faction.unlockedGearTier > 3 ||
      faction.unlockedGearTier !== expectedGearTier
    ) {
      return false;
    }
    if (faction.unlockedShipClass !== expectedShip) return false;
    if (!isValidReligionState(faction.religion, state.turn)) return false;
    if (!Array.isArray(faction.pendingDilemmas)) return false;
    const pendingInstanceIds = new Set<string>();
    const pendingDilemmaIds = new Set<string>();
    for (const pd of faction.pendingDilemmas) {
      if (!isPlainObject(pd)) return false;
      if (!isNonEmptyString(pd.instanceId) || pendingInstanceIds.has(pd.instanceId)) return false;
      if (!isNonEmptyString(pd.dilemmaId) || !Object.hasOwn(DILEMMA_BY_ID, pd.dilemmaId)) {
        return false;
      }
      if (pendingDilemmaIds.has(pd.dilemmaId)) return false;
      if (
        pd.dilemmaId === "CHRISTIAN_ARRIVAL" &&
        (!faction.religion.christianArrivalTriggered ||
          faction.religion.faithPath !== "NORSE_TRADITIONAL")
      ) {
        return false;
      }
      if (pd.factionId !== faction.id) return false;
      if (!isNonEmptyString(pd.settlementId)) return false;
      if (!isSafeInt(pd.createdTurn) || pd.createdTurn < 1 || pd.createdTurn > state.turn) {
        return false;
      }
      pendingInstanceIds.add(pd.instanceId);
      pendingDilemmaIds.add(pd.dilemmaId);
    }
    if (!Array.isArray(faction.dilemmaHistory)) return false;
    const histIds = new Set<string>();
    for (const h of faction.dilemmaHistory) {
      if (!isPlainObject(h)) return false;
      if (!isNonEmptyString(h.dilemmaId) || !Object.hasOwn(DILEMMA_BY_ID, h.dilemmaId)) {
        return false;
      }
      if (histIds.has(h.dilemmaId)) return false;
      if (
        !isSafeInt(h.lastTriggeredTurn) ||
        h.lastTriggeredTurn < 1 ||
        h.lastTriggeredTurn > state.turn
      ) {
        return false;
      }
      histIds.add(h.dilemmaId);
    }
    if (factionIds.has(faction.id)) return false;
    if (!isBoundedInt(faction.settlementsFounded, MAX_LAND_ENTRIES)) return false;
    if (!isBoundedInt(faction.lastFoundedTurn, state.turn)) return false;
    factionIds.add(faction.id);
    factionById.set(faction.id, faction as unknown as FactionState);
  }

  if (
    !Array.isArray(state.settlements) ||
    !state.settlements.every((s) => isValidSettlement(s, state.turn as number, factionById))
  ) {
    return false;
  }
  const settlementById = new Map<string, Settlement>();
  const settlementCoordKeys = new Set<string>();
  const expectedOwnedByFaction = new Map<string, AxialCoord[]>();
  for (const factionId of factionIds) {
    expectedOwnedByFaction.set(factionId, []);
  }
  for (const s of state.settlements as Settlement[]) {
    const owner = factionById.get(s.factionId);
    if (!owner) return false;
    if (
      s.constructions.some(
        (c) => c.buildingKind !== undefined && !canBuildFaithBuilding(owner.religion, c.buildingKind, c.targetTier).allowed
      )
    ) {
      return false;
    }
    if (
      s.lastAssaultedTurn > state.turn ||
      s.lastSalliedTurn > state.turn ||
      s.lastPillagedTurn > state.turn ||
      s.lastCivilStartTurn > state.turn ||
      s.lastMilitaryStartTurn > state.turn ||
      (s.gateSabotagedUntilTurn !== 0 &&
        s.gateSabotagedUntilTurn > state.turn + GATE_SABOTAGE_DURATION_TURNS)
    ) {
      return false;
    }
    if (settlementById.has(s.id)) return false;
    settlementById.set(s.id, s);
    const coordKey = `${s.coord.q},${s.coord.r}`;
    if (settlementCoordKeys.has(coordKey)) return false;
    settlementCoordKeys.add(coordKey);
    expectedOwnedByFaction.get(s.factionId)!.push({ q: s.coord.q, r: s.coord.r });
  }

  for (const faction of factionById.values()) {
    for (const pd of faction.pendingDilemmas) {
      if (!settlementById.has(pd.settlementId)) return false;
    }
  }

  if (!Array.isArray(state.delayedConsequences)) return false;
  const seenDelayedIds = new Set<string>();
  for (const dc of state.delayedConsequences) {
    if (!isPlainObject(dc)) return false;
    if (!isNonEmptyString(dc.id) || seenDelayedIds.has(dc.id)) return false;
    if (!isNonEmptyString(dc.factionId) || !factionIds.has(dc.factionId)) return false;
    if (!isNonEmptyString(dc.settlementId) || !settlementById.has(dc.settlementId)) return false;
    if (
      !isNonEmptyString(dc.sourceDilemmaId) ||
      !Object.hasOwn(DILEMMA_BY_ID, dc.sourceDilemmaId)
    ) {
      return false;
    }
    if (!isSafeInt(dc.triggerTurn) || dc.triggerTurn <= state.turn) return false;
    if (!isNonEmptyString(dc.headline)) return false;
    if (
      dc.followUpDilemmaId !== undefined &&
      !(isNonEmptyString(dc.followUpDilemmaId) && Object.hasOwn(DILEMMA_BY_ID, dc.followUpDilemmaId))
    ) {
      return false;
    }
    if (!isValidDilemmaEffectBundle(dc.effects, { allowSetFaithPath: false })) return false;
    seenDelayedIds.add(dc.id);
  }

  if (!Array.isArray(state.diplomaticRelations)) return false;
  const seenPairKeys = new Set<string>();
  const relationByPairKey = new Map<string, DiplomaticRelation>();
  const vassalSet = new Set<string>();
  const overlordSet = new Set<string>();
  for (const rel of state.diplomaticRelations) {
    if (!isValidDiplomaticRelation(rel, factionIds, state.turn)) return false;
    if (seenPairKeys.has(rel.pairKey)) return false;
    seenPairKeys.add(rel.pairKey);
    relationByPairKey.set(rel.pairKey, rel);
    if (rel.vassalId !== null && rel.overlordId !== null) {
      if (vassalSet.has(rel.vassalId)) return false;
      vassalSet.add(rel.vassalId);
      overlordSet.add(rel.overlordId);
    }
  }
  const expectedPairCount = (factionIds.size * (factionIds.size - 1)) / 2;
  if (seenPairKeys.size !== expectedPairCount) return false;
  for (const vassalId of vassalSet) {
    if (overlordSet.has(vassalId)) return false;
  }

  if (!Array.isArray(state.diplomaticProposals)) return false;
  const seenProposalIds = new Set<string>();
  const seenProposalTriples = new Set<string>();
  for (const prop of state.diplomaticProposals) {
    if (!isValidDiplomaticProposal(prop, factionIds, state.turn)) return false;
    if (seenProposalIds.has(prop.id)) return false;
    seenProposalIds.add(prop.id);

    const tripleKey = `${prop.fromFactionId}::${prop.toFactionId}::${prop.treaty}`;
    if (seenProposalTriples.has(tripleKey)) return false;
    seenProposalTriples.add(tripleKey);

    const rel = relationByPairKey.get(diplomacyPairKey(prop.fromFactionId, prop.toFactionId));
    if (!rel) return false;
    if (prop.treaty === "PEACE_TREATY") {
      if (rel.status !== "WAR") return false;
    } else {
      if (rel.status === "WAR") return false;
      if (prop.treaty === "VASSALAGE") {
        if (rel.vassalId !== null) return false;
        if (vassalSet.has(prop.toFactionId)) return false;
        if (vassalSet.has(prop.fromFactionId)) return false;
        if (overlordSet.has(prop.toFactionId)) return false;
      } else {
        if (rel.treaties.includes(prop.treaty)) return false;
        if (
          (prop.treaty === "NAP" || prop.treaty === "DEFENSIVE_PACT") &&
          rel.treaties.includes("ALLIANCE")
        ) {
          return false;
        }
      }
    }
  }

  if (!Array.isArray(state.covertCooldowns)) return false;
  const seenCooldownPairs = new Set<string>();
  for (const cd of state.covertCooldowns) {
    if (!isValidCovertCooldown(cd, factionIds, state.turn)) return false;
    const key = `${cd.actorFactionId}::${cd.targetFactionId}`;
    if (seenCooldownPairs.has(key)) return false;
    seenCooldownPairs.add(key);
  }

  if (!Array.isArray(state.covertLog) || state.covertLog.length > MAX_COVERT_LOG_ENTRIES) {
    return false;
  }
  const settlementIdSet = new Set(settlementById.keys());
  const seenReportIds = new Set<string>();
  for (const rep of state.covertLog) {
    if (!isValidCovertReport(rep, factionIds, settlementIdSet, state.turn)) return false;
    if (seenReportIds.has(rep.id)) return false;
    seenReportIds.add(rep.id);
  }

  if (!Array.isArray(state.warbands) || !state.warbands.every((w) => isValidWarband(w, state.turn as number))) {
    return false;
  }
  const warbandById = new Map<string, Warband>();
  const seenRegimentIds = new Set<string>();
  for (const w of state.warbands as Warband[]) {
    const owner = factionById.get(w.factionId);
    if (!owner) return false;
    if (w.fleetMode === "naval_ocean" && owner.unlockedShipClass !== "DRAKKAR") return false;
    if (w.fieldDrill && w.embarked) return false;
    if (w.expedition !== undefined) {
      if (!w.embarked) return false;
      const target = w.expedition.targetSettlementId;
      if (target !== undefined && !settlementById.has(target)) return false;
    }
    if (w.recruitments && w.recruitments.length > 0) {
      const wStance = w.stance ?? (w.fieldDrill ? "FIELD_DRILL" : "MARCH");
      if (!w.commander || w.embarked || w.expedition !== undefined || !WARBAND_STANCE_SPECS[wStance].canRecruit) {
        return false;
      }
      for (const order of w.recruitments) {
        const supply = settlementById.get(order.settlementId);
        if (!supply || supply.factionId !== w.factionId) return false;
        if (hexDistance(w.coord, supply.coord) > 1) return false;
        if (getRecruitmentLock(supply, order.regimentKind) !== null) return false;
      }
    }
    if (warbandById.has(w.id)) return false;
    warbandById.set(w.id, w);
    for (const r of w.regiments) {
      if (r.gearTier > owner.unlockedGearTier) return false;
      if (seenRegimentIds.has(r.id)) return false;
      seenRegimentIds.add(r.id);
    }
  }

  if (!Array.isArray(state.voyages) || !state.voyages.every((v) => isValidVoyage(v, state.turn as number))) {
    return false;
  }
  const voyageIds = new Set<string>();
  for (const v of state.voyages as Voyage[]) {
    const owner = factionById.get(v.factionId);
    if (!owner || v.warband.factionId !== v.factionId) return false;
    if (!settlementById.has(v.homeSettlementId)) return false;
    if (voyageIds.has(v.id) || warbandById.has(v.warband.id)) return false;
    voyageIds.add(v.id);
    for (const r of v.warband.regiments) {
      if (r.gearTier > owner.unlockedGearTier) return false;
      if (seenRegimentIds.has(r.id)) return false;
      seenRegimentIds.add(r.id);
    }
  }

  if (
    !Array.isArray(state.sieges) ||
    !state.sieges.every((g) => isValidSiege(g, factionById))
  ) {
    return false;
  }
  const siegeIds = new Set<string>();
  const besiegedSettlementIds = new Set<string>();
  const besiegingWarbandIds = new Set<string>();
  for (const siege of state.sieges as SiegeState[]) {
    if (siegeIds.has(siege.id)) return false;
    siegeIds.add(siege.id);
    if (besiegedSettlementIds.has(siege.settlementId)) return false;
    besiegedSettlementIds.add(siege.settlementId);
    if (besiegingWarbandIds.has(siege.besiegerWarbandId)) return false;
    besiegingWarbandIds.add(siege.besiegerWarbandId);

    const targetSettlement = settlementById.get(siege.settlementId);
    if (!targetSettlement) return false;
    if (targetSettlement.lastPillagedTurn === state.turn) return false;
    if (!factionIds.has(siege.besiegerFactionId)) return false;
    if (siege.besiegerFactionId === targetSettlement.factionId) return false;
    if (
      isHostileActionBlockedByTreaty(
        state.diplomaticRelations as DiplomaticRelation[],
        siege.besiegerFactionId,
        targetSettlement.factionId,
        state.turn
      ).blocked
    ) {
      return false;
    }

    const besiegerWarband = warbandById.get(siege.besiegerWarbandId);
    if (!besiegerWarband) return false;
    if (besiegerWarband.factionId !== siege.besiegerFactionId) return false;
    if (besiegerWarband.embarked) return false;
    if (besiegerWarband.fieldDrill) return false;
    const besiegerStance = besiegerWarband.stance ?? "MARCH";
    if (!WARBAND_STANCE_SPECS[besiegerStance].canAttack) return false;
    if (besiegerWarband.recruitments && besiegerWarband.recruitments.length > 0) return false;
    if (hexDistance(besiegerWarband.coord, targetSettlement.coord) !== 1) return false;
  }
  for (const w of state.warbands as Warband[]) {
    if (!w.recruitments || w.recruitments.length === 0) continue;
    if (besiegingWarbandIds.has(w.id)) return false;
    for (const order of w.recruitments) {
      if (besiegedSettlementIds.has(order.settlementId)) return false;
    }
  }

  if (!isPlainObject(state.ownedSettlements)) return false;
  const ownedKeys = Object.keys(state.ownedSettlements);
  if (ownedKeys.length !== factionIds.size) return false;
  for (const key of ownedKeys) {
    if (!factionIds.has(key)) return false;
  }
  for (const factionId of factionIds) {
    if (!Object.prototype.hasOwnProperty.call(state.ownedSettlements, factionId)) return false;
    const actualCoords = state.ownedSettlements[factionId];
    if (!Array.isArray(actualCoords) || !actualCoords.every(isValidCoord)) {
      return false;
    }
    const expectedCoords = expectedOwnedByFaction.get(factionId)!;
    if (actualCoords.length !== expectedCoords.length) return false;
    const sortedExpected = [...expectedCoords].sort(compareAxial);
    const sortedActual = [...(actualCoords as AxialCoord[])].sort(compareAxial);
    for (let i = 0; i < sortedExpected.length; i++) {
      if (
        sortedActual[i]!.q !== sortedExpected[i]!.q ||
        sortedActual[i]!.r !== sortedExpected[i]!.r
      ) {
        return false;
      }
    }
  }

  if (!isPlainObject(state.exploredByFaction)) return false;
  for (const [key, indices] of Object.entries(state.exploredByFaction)) {
    if (!factionIds.has(key)) return false;
    if (!Array.isArray(indices) || !indices.every((n) => isSafeInt(n) && n >= 0)) {
      return false;
    }
  }

  if (!isValidLand(state.villages, state.ruins, settlementCoordKeys, state.turn, factionIds)) return false;

  if (!isValidVictoryRules(state.victoryRules)) return false;
  if (state.fogOfWar !== undefined && typeof state.fogOfWar !== "boolean") return false;
  if (
    state.victory !== null &&
    !isValidVictoryResult(state.victory, factionIds, state.victoryRules, state.turn)
  ) {
    return false;
  }

  return true;
}

export function encodeSaveFile(
  sim: ISimEngine,
  state: GameState,
  options: EncodeSaveOptions = {}
): Uint8Array {
  const mode = options.mode ?? "sp";
  if (mode !== "sp" && mode !== "mp") {
    throw new Error(`Invalid save mode '${String(mode)}': expected 'sp' or 'mp'`);
  }
  if (options.marchOrder !== undefined && !isValidMarchOrder(options.marchOrder, state)) {
    throw new Error("Invalid march order: unknown warband, bad destination, or future turn");
  }
  if (options.sightMemory !== undefined && (mode === "mp" || !isValidSightMemory(options.sightMemory, state))) {
    throw new Error("Invalid fog memory: only single-player saves carry valid remembered holds and sites");
  }
  const stateHash = computeStateHash(state);
  const marchOrder = options.marchOrder;
  const sightMemory = options.sightMemory;

  let header: SaveFileHeader;
  let payloadJson: string;

  if (mode === "mp") {
    if (options.turnHashChain === undefined) {
      throw new Error("Multiplayer ('mp') saves require a valid turnHashChain");
    }
    const chainCheck = verifyTurnHashChain(options.turnHashChain, stateHash, state.turn);
    if (!chainCheck.valid) {
      throw new Error(
        `Invalid turnHashChain for MP save: ${chainCheck.error ?? "verification failed"}`
      );
    }
    header = {
      formatVersion: SAVE_FORMAT_VERSION,
      gameVersion: GAME_VERSION,
      turn: state.turn,
      year: state.year,
      season: state.season,
      mapId: state.mapId,
      stateHash,
      mode,
      genesisChainHash: options.turnHashChain[0]!.chainHash,
      finalChainHash: options.turnHashChain[options.turnHashChain.length - 1]!.chainHash,
      chainLength: options.turnHashChain.length
    };
    payloadJson = canonicalStringify({
      state,
      turnHashChain: options.turnHashChain,
      ...(marchOrder ? { marchOrder } : {})
    });
  } else {
    if (options.turnHashChain !== undefined) {
      throw new Error("turnHashChain is only supported for multiplayer ('mp') saves");
    }
    header = {
      formatVersion: SAVE_FORMAT_VERSION,
      gameVersion: GAME_VERSION,
      turn: state.turn,
      year: state.year,
      season: state.season,
      mapId: state.mapId,
      stateHash,
      mode
    };
    payloadJson = canonicalStringify({
      state,
      ...(marchOrder ? { marchOrder } : {}),
      ...(sightMemory ? { sightMemory } : {})
    });
  }

  const headerBytes = utf8Encoder.encode(canonicalStringify(header));
  const payloadBytes = utf8Encoder.encode(payloadJson);
  const salt = options.salt ?? getRandomBytes(16);
  const nonce = options.nonce ?? getRandomBytes(12);

  if (salt.byteLength !== 16) {
    throw new RangeError(`Save salt must be 16 bytes, got ${salt.byteLength}`);
  }
  if (nonce.byteLength !== 12) {
    throw new RangeError(`Save nonce must be 12 bytes, got ${nonce.byteLength}`);
  }

  return sim.encryptSave(headerBytes, payloadBytes, salt, nonce);
}

export function decodeSaveFile(
  sim: ISimEngine,
  saveBytes: Uint8Array,
  options?: DecodeSaveOptions
): DecodedSaveFile {
  const { headerBytes, payloadBytes } = sim.decryptSave(saveBytes);

  let parsedHeader: unknown;
  let parsedPayload: unknown;
  try {
    parsedHeader = JSON.parse(utf8Decoder.decode(headerBytes));
    parsedPayload = JSON.parse(utf8Decoder.decode(payloadBytes));
  } catch {
    throw new Error("Save file corrupted or tampered: invalid UTF-8 or JSON structure");
  }

  if (hasForbiddenKeys(parsedHeader) || hasForbiddenKeys(parsedPayload)) {
    throw new Error("Save file corrupted or tampered: forbidden prototype key detected");
  }

  if (!isValidSaveHeader(parsedHeader)) {
    throw new Error("Save file corrupted or tampered: unsupported save header");
  }

  if (options?.expectedMode !== undefined && parsedHeader.mode !== options.expectedMode) {
    throw new Error(
      `Save file mode mismatch: expected '${options.expectedMode}', got '${parsedHeader.mode}'`
    );
  }

  if (parsedHeader.mode === "mp") {
    if (!isPlainObject(parsedPayload) || !hasOnlyAllowedKeys(parsedPayload, MP_PAYLOAD_KEYS)) {
      throw new Error("Save file corrupted or tampered: invalid MP payload envelope");
    }
    const parsedState = parsedPayload.state;
    const rawChain = parsedPayload.turnHashChain;

    if (!isValidGameState(parsedState)) {
      throw new Error("Save file corrupted or tampered: unsupported game state schema");
    }

    if (
      parsedHeader.turn !== parsedState.turn ||
      parsedHeader.year !== parsedState.year ||
      parsedHeader.season !== parsedState.season ||
      parsedHeader.mapId !== parsedState.mapId
    ) {
      throw new Error("Save file corrupted or tampered: header metadata mismatch");
    }

    const computedHash = computeStateHash(parsedState);
    if (computedHash !== parsedHeader.stateHash) {
      throw new Error("Save file corrupted or tampered: state hash verification mismatch");
    }

    if (!Array.isArray(rawChain)) {
      throw new Error("Save file corrupted or tampered: missing MP turnHashChain");
    }
    const chain = rawChain as readonly TurnHashChainEntry[];
    const chainCheck = verifyTurnHashChain(chain, computedHash, parsedState.turn);
    if (!chainCheck.valid) {
      throw new Error(
        `Save file corrupted or tampered: invalid MP turn hash chain (${chainCheck.error ?? "verification failed"})`
      );
    }

    if (
      chain.length !== parsedHeader.chainLength ||
      chain[0]!.chainHash !== parsedHeader.genesisChainHash ||
      chain[chain.length - 1]!.chainHash !== parsedHeader.finalChainHash
    ) {
      throw new Error(
        "Save file corrupted or tampered: MP header chain commitments do not match payload turnHashChain"
      );
    }

    if (
      options?.expectedGenesisChainHash !== undefined &&
      parsedHeader.genesisChainHash !== options.expectedGenesisChainHash
    ) {
      throw new Error(
        `Save file corrupted or tampered: genesisChainHash mismatch (expected '${options.expectedGenesisChainHash}', got '${parsedHeader.genesisChainHash}')`
      );
    }

    const mpMarchOrder = parsedPayload.marchOrder;
    if (mpMarchOrder !== undefined && !isValidMarchOrder(mpMarchOrder, parsedState)) {
      throw new Error("Save file corrupted or tampered: invalid march order");
    }

    return {
      header: parsedHeader,
      state: parsedState,
      turnHashChain: chain,
      ...(mpMarchOrder !== undefined ? { marchOrder: mpMarchOrder } : {})
    };
  }

  if (options?.expectedGenesisChainHash !== undefined) {
    throw new Error(
      "Save file mode mismatch: expectedGenesisChainHash requires a multiplayer ('mp') save"
    );
  }

  if (!isPlainObject(parsedPayload) || !hasOnlyAllowedKeys(parsedPayload, SP_PAYLOAD_KEYS)) {
    throw new Error("Save file corrupted or tampered: invalid SP payload envelope");
  }
  const spState = parsedPayload.state;
  if (!isValidGameState(spState)) {
    throw new Error("Save file corrupted or tampered: unsupported game state schema");
  }

  if (
    parsedHeader.turn !== spState.turn ||
    parsedHeader.year !== spState.year ||
    parsedHeader.season !== spState.season ||
    parsedHeader.mapId !== spState.mapId
  ) {
    throw new Error("Save file corrupted or tampered: header metadata mismatch");
  }

  const computedHash = computeStateHash(spState);
  if (computedHash !== parsedHeader.stateHash) {
    throw new Error("Save file corrupted or tampered: state hash verification mismatch");
  }

  const spMarchOrder = parsedPayload.marchOrder;
  if (spMarchOrder !== undefined && !isValidMarchOrder(spMarchOrder, spState)) {
    throw new Error("Save file corrupted or tampered: invalid march order");
  }
  const spSightMemory = parsedPayload.sightMemory;
  if (spSightMemory !== undefined && !isValidSightMemory(spSightMemory, spState)) {
    throw new Error("Save file corrupted or tampered: invalid fog memory");
  }

  return {
    header: parsedHeader,
    state: spState,
    ...(spMarchOrder !== undefined ? { marchOrder: spMarchOrder } : {}),
    ...(spSightMemory !== undefined ? { sightMemory: spSightMemory } : {})
  };
}
