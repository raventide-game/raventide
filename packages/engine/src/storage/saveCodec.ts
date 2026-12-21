import { canonicalStringify, computeStateHash } from "../hash.js";
import { compareAxial, hexDistance, type AxialCoord } from "../hex/coords.js";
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
  type BuildingKind,
  type Settlement,
  type SettlementBuilding
} from "../systems/economy.js";
import {
  getRegimentRank,
  isWorkshopBuilding,
  MAX_WORKSHOP_MASTERY_XP
} from "../systems/experience.js";
import {
  SCIENCE_SPECS,
  SHIP_CLASS_RANK,
  TRADITION_SPECS,
  type ScienceId,
  type TraditionId
} from "../systems/progression.js";
import { canBuildFaithBuilding, isValidReligionState } from "../systems/religion.js";
import {
  RATIONING_SPECS,
  SIEGE_EQUIPMENT_SPECS,
  type SiegeState
} from "../systems/siege.js";
import {
  verifyTurnHashChain,
  type TurnHashChainEntry
} from "../net/types.js";
import {
  MAX_REGIMENTS_PER_WARBAND,
  MAX_REGIMENT_XP,
  REGIMENT_SPECS,
  type Regiment,
  type Warband
} from "../systems/warbands.js";

export const SAVE_FORMAT_VERSION = 1;
export const GAME_VERSION = "0.3.0";

export const MAX_HEADER_BYTES = 64 * 1024;
export const MAX_PAYLOAD_BYTES = 16 * 1024 * 1024;
export const MAX_SAVE_BYTES = 8 * 1024 * 1024;

export interface SaveFileHeader {
  readonly formatVersion: 1;
  readonly gameVersion: string;
  readonly turn: number;
  readonly year: number;
  readonly season: Season;
  readonly mapId: string;
  readonly stateHash: string;
  readonly mode: "sp" | "mp";
  readonly turnHashChain?: readonly TurnHashChainEntry[];
}

export interface EncodeSaveOptions {
  readonly mode?: "sp" | "mp";
  readonly turnHashChain?: readonly TurnHashChainEntry[];
  readonly salt?: Uint8Array;
  readonly nonce?: Uint8Array;
}

const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder("utf-8", { fatal: true });
const HEX_64_RE = /^[0-9a-f]{64}$/;
const FORBIDDEN_KEYS = ["__proto__", "constructor", "prototype"] as const;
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

function hasForbiddenKeys(value: unknown): boolean {
  if (value === null || typeof value !== "object") {
    return false;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      if (hasForbiddenKeys(value[i])) {
        return true;
      }
    }
    return false;
  }
  for (const key of FORBIDDEN_KEYS) {
    if (Object.prototype.hasOwnProperty.call(value, key)) {
      return true;
    }
  }
  for (const key of Object.keys(value)) {
    if (hasForbiddenKeys((value as Record<string, unknown>)[key])) {
      return true;
    }
  }
  return false;
}

function isValidCoord(value: unknown): boolean {
  return isPlainObject(value) && isSafeInt(value.q) && isSafeInt(value.r);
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
  if (header.turnHashChain !== undefined) {
    if (header.mode !== "mp") return false;
    if (!Array.isArray(header.turnHashChain)) return false;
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
  maxSlots: number
): boolean {
  if (value === null) return true;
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
    return value.targetTier === 1 && !buildingTiers.has(kind) && buildingTiers.size < maxSlots;
  }

  const existingTier = buildingTiers.get(kind);
  return existingTier !== undefined && value.targetTier === existingTier + 1;
}

function isValidSettlement(value: unknown): boolean {
  if (!isPlainObject(value)) return false;
  if (!isNonEmptyString(value.id) || !isNonEmptyString(value.factionId) || !isNonEmptyString(value.name)) {
    return false;
  }
  if (!isValidCoord(value.coord)) return false;
  if (typeof value.isCapital !== "boolean" || typeof value.hasHarbor !== "boolean") return false;
  if (!isSafeInt(value.hallTier) || value.hallTier < 1 || value.hallTier > 5) return false;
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

  const cap = computeSettlementCapacity(value as unknown as Settlement);
  if (value.buildings.length > cap.maxSlots) return false;

  if (!isValidActiveConstruction(value.activeConstruction, value.hallTier, buildingTiers, cap.maxSlots)) {
    return false;
  }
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
  return (
    isNonEmptyString(value.id) &&
    typeof value.name === "string" &&
    isSafeInt(value.bonusMp) &&
    value.bonusMp >= MIN_COMMANDER_BONUS_MP &&
    value.bonusMp <= MAX_COMMANDER_BONUS_MP &&
    isSafeInt(value.bonusVision) &&
    value.bonusVision >= MIN_COMMANDER_BONUS_VISION &&
    value.bonusVision <= MAX_COMMANDER_BONUS_VISION
  );
}

function isValidWarband(value: unknown): boolean {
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
  if (value.fieldDrill && value.remainingMp !== 0) return false;
  return true;
}

function isValidSiege(value: unknown): boolean {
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
  if (!isSafeInt(value.rams) || value.rams < 0 || value.rams > SIEGE_EQUIPMENT_SPECS.RAM.maxCount) {
    return false;
  }
  if (
    !isSafeInt(value.towers) ||
    value.towers < 0 ||
    value.towers > SIEGE_EQUIPMENT_SPECS.TOWER.maxCount
  ) {
    return false;
  }
  return true;
}

export function isValidGameState(state: unknown): state is GameState {
  if (!isPlainObject(state)) return false;
  if (state.schemaVersion !== 1) return false;
  if (!isSafeInt(state.seed) || state.seed < 0) return false;
  if (!isNonEmptyString(state.mapId)) return false;
  if (!isSafeInt(state.turn) || state.turn < 1) return false;
  if (!isSafeInt(state.year)) return false;
  if (!isSafeInt(state.seasonIndex) || state.seasonIndex < 0 || state.seasonIndex >= SEASONS.length) {
    return false;
  }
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
      for (const prereq of TRADITION_SPECS[tid as TraditionId].prereqs) {
        if (!tradSet.has(prereq)) return false;
      }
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
      for (const prereq of SCIENCE_SPECS[sid as ScienceId].prereqs) {
        if (!sciSet.has(prereq)) return false;
      }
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
    factionIds.add(faction.id);
    factionById.set(faction.id, faction as unknown as FactionState);
  }

  if (!Array.isArray(state.settlements) || !state.settlements.every(isValidSettlement)) {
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
      s.activeConstruction?.buildingKind &&
      !canBuildFaithBuilding(
        owner.religion,
        s.activeConstruction.buildingKind,
        s.activeConstruction.targetTier
      ).allowed
    ) {
      return false;
    }
    if (
      s.lastAssaultedTurn > state.turn ||
      s.lastSalliedTurn > state.turn ||
      s.lastPillagedTurn > state.turn ||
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

  if (!Array.isArray(state.warbands) || !state.warbands.every(isValidWarband)) {
    return false;
  }
  const warbandById = new Map<string, Warband>();
  const seenRegimentIds = new Set<string>();
  for (const w of state.warbands as Warband[]) {
    const owner = factionById.get(w.factionId);
    if (!owner) return false;
    if (w.fleetMode === "naval_ocean" && owner.unlockedShipClass !== "DRAKKAR") return false;
    if (w.fieldDrill && w.embarked) return false;
    if (warbandById.has(w.id)) return false;
    warbandById.set(w.id, w);
    for (const r of w.regiments) {
      if (r.gearTier > owner.unlockedGearTier) return false;
      if (seenRegimentIds.has(r.id)) return false;
      seenRegimentIds.add(r.id);
    }
  }

  if (!Array.isArray(state.sieges) || !state.sieges.every(isValidSiege)) {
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
    if (hexDistance(besiegerWarband.coord, targetSettlement.coord) !== 1) return false;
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

  return true;
}

export function encodeSaveFile(
  sim: ISimEngine,
  state: GameState,
  options: EncodeSaveOptions = {}
): Uint8Array {
  const mode = options.mode ?? "sp";
  const stateHash = computeStateHash(state);

  if (options.turnHashChain !== undefined) {
    if (mode !== "mp") {
      throw new Error("turnHashChain is only supported for multiplayer ('mp') saves");
    }
    const chainCheck = verifyTurnHashChain(options.turnHashChain, stateHash, state.turn);
    if (!chainCheck.valid) {
      throw new Error(
        `Invalid turnHashChain for MP save: ${chainCheck.error ?? "verification failed"}`
      );
    }
  }

  const header: SaveFileHeader =
    options.turnHashChain !== undefined
      ? {
          formatVersion: SAVE_FORMAT_VERSION,
          gameVersion: GAME_VERSION,
          turn: state.turn,
          year: state.year,
          season: state.season,
          mapId: state.mapId,
          stateHash,
          mode,
          turnHashChain: options.turnHashChain
        }
      : {
          formatVersion: SAVE_FORMAT_VERSION,
          gameVersion: GAME_VERSION,
          turn: state.turn,
          year: state.year,
          season: state.season,
          mapId: state.mapId,
          stateHash,
          mode
        };

  const headerBytes = utf8Encoder.encode(canonicalStringify(header));
  const payloadBytes = utf8Encoder.encode(canonicalStringify(state));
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
  saveBytes: Uint8Array
): { readonly header: SaveFileHeader; readonly state: GameState } {
  const { headerBytes, payloadBytes } = sim.decryptSave(saveBytes);

  let parsedHeader: unknown;
  let parsedState: unknown;
  try {
    parsedHeader = JSON.parse(utf8Decoder.decode(headerBytes));
    parsedState = JSON.parse(utf8Decoder.decode(payloadBytes));
  } catch {
    throw new Error("Save file corrupted or tampered: invalid UTF-8 or JSON structure");
  }

  if (hasForbiddenKeys(parsedHeader) || hasForbiddenKeys(parsedState)) {
    throw new Error("Save file corrupted or tampered: forbidden prototype key detected");
  }

  if (!isValidSaveHeader(parsedHeader)) {
    throw new Error("Save file corrupted or tampered: unsupported save header");
  }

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

  if (parsedHeader.turnHashChain !== undefined) {
    if (parsedHeader.mode !== "mp") {
      throw new Error("Save file corrupted or tampered: turnHashChain present in non-MP save");
    }
    const chainCheck = verifyTurnHashChain(
      parsedHeader.turnHashChain,
      computedHash,
      parsedState.turn
    );
    if (!chainCheck.valid) {
      throw new Error(
        `Save file corrupted or tampered: invalid MP turn hash chain (${chainCheck.error ?? "verification failed"})`
      );
    }
  }

  return { header: parsedHeader, state: parsedState };
}
