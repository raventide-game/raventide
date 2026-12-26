import { compareCodeUnits } from "../hash.js";
import type { Xoshiro128StarStar } from "../prng.js";
import type { FactionId, FactionState } from "../state/types.js";
import { computeFactionCovertBonuses } from "./progression.js";
import { computeReligionSpyBonusPct, type FactionReligionState } from "./religion.js";

export const COVERT_MISSIONS = [
  "GATHER_INTEL",
  "SABOTAGE_STORES",
  "SOW_DISCORD",
  "INCITE_UNREST",
  "BRIBE_GATEKEEPER"
] as const;
export type CovertMissionKind = (typeof COVERT_MISSIONS)[number];

export const COVERT_COOLDOWN_TURNS = 6;
export const GATE_SABOTAGE_DURATION_TURNS = 6;
export const GATE_SABOTAGE_FORT_PENALTY_PCT = 20;
export const MAX_COVERT_LOG_ENTRIES = 24;

export interface CovertMissionSpec {
  readonly kind: CovertMissionKind;
  readonly label: string;
  readonly description: string;
  readonly silverCost: number;
  readonly baseSuccessPct: number;
  readonly detectionOnSuccessPct: number;
  readonly detectionOnFailPct: number;
}

export const COVERT_MISSION_SPECS: Readonly<Record<CovertMissionKind, CovertMissionSpec>> = {
  GATHER_INTEL: {
    kind: "GATHER_INTEL",
    label: "Gather Intel",
    description:
      "Reveals target hold's garrison, granary provisions, buildings, and silver reserves.",
    silverCost: 25,
    baseSuccessPct: 78,
    detectionOnSuccessPct: 15,
    detectionOnFailPct: 55
  },
  SABOTAGE_STORES: {
    kind: "SABOTAGE_STORES",
    label: "Sabotage Stores",
    description:
      "Burns 35% of target hold's food stores (min 25, max 80) — devastating against besieged holds.",
    silverCost: 45,
    baseSuccessPct: 65,
    detectionOnSuccessPct: 25,
    detectionOnFailPct: 70
  },
  SOW_DISCORD: {
    kind: "SOW_DISCORD",
    label: "Sow Discord",
    description:
      "Plants forged letters lowering trust (-20) between target clan and a rival partner.",
    silverCost: 40,
    baseSuccessPct: 68,
    detectionOnSuccessPct: 20,
    detectionOnFailPct: 65
  },
  INCITE_UNREST: {
    kind: "INCITE_UNREST",
    label: "Incite Unrest",
    description:
      "Drops hold cohesion (-16, or -22 if high thrall share >= 25% or religious unrest active).",
    silverCost: 45,
    baseSuccessPct: 62,
    detectionOnSuccessPct: 25,
    detectionOnFailPct: 70
  },
  BRIBE_GATEKEEPER: {
    kind: "BRIBE_GATEKEEPER",
    label: "Bribe Gatekeeper",
    description:
      "Bribes gate watchmen (-20% fortification defense for 6 turns during siege assaults).",
    silverCost: 60,
    baseSuccessPct: 55,
    detectionOnSuccessPct: 30,
    detectionOnFailPct: 75
  }
};

export interface CovertCooldownEntry {
  readonly actorFactionId: FactionId;
  readonly targetFactionId: FactionId;
  readonly readyTurn: number;
}

export interface CovertIntelSnapshot {
  readonly food: number;
  readonly cohesion: number;
  readonly karls: number;
  readonly thralls: number;
  readonly buildingCount: number;
  readonly treasurySilver: number;
}

export interface CovertOpReport {
  readonly id: string;
  readonly turn: number;
  readonly actorFactionId: FactionId;
  readonly targetFactionId: FactionId;
  readonly targetSettlementId: string;
  readonly mission: CovertMissionKind;
  readonly succeeded: boolean;
  readonly detected: boolean;
  readonly summary: string;
  readonly intel?: CovertIntelSnapshot | undefined;
}

export interface CovertOutcome {
  readonly succeeded: boolean;
  readonly detected: boolean;
}

function compareCovertCooldowns(a: CovertCooldownEntry, b: CovertCooldownEntry): number {
  return (
    compareCodeUnits(a.actorFactionId, b.actorFactionId) ||
    compareCodeUnits(a.targetFactionId, b.targetFactionId)
  );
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

const COOLDOWN_KEYS = new Set(["actorFactionId", "targetFactionId", "readyTurn"]);
const INTEL_KEYS = new Set([
  "food",
  "cohesion",
  "karls",
  "thralls",
  "buildingCount",
  "treasurySilver"
]);
const REPORT_KEYS = new Set([
  "id",
  "turn",
  "actorFactionId",
  "targetFactionId",
  "targetSettlementId",
  "mission",
  "succeeded",
  "detected",
  "summary",
  "intel"
]);

export function computeEffectiveCovertCost(
  mission: CovertMissionKind,
  faction?: FactionState
): number {
  const base = COVERT_MISSION_SPECS[mission].silverCost;
  const discount = faction ? computeFactionCovertBonuses(faction).costDiscountPct : 0;
  return discount > 0 ? Math.max(1, Math.floor((base * (100 - discount)) / 100)) : base;
}

export function computeEffectiveCovertCooldown(faction?: FactionState): number {
  const reduction = faction ? computeFactionCovertBonuses(faction).cooldownReduction : 0;
  return Math.max(1, COVERT_COOLDOWN_TURNS - reduction);
}

export function computeCovertSuccessPct(
  mission: CovertMissionKind,
  actorReligion: FactionReligionState,
  lawSpeakerOrBonusPct: boolean | number,
  targetCohesion: number
): number {
  const spec = COVERT_MISSION_SPECS[mission];
  const clampedCohesion = Math.max(0, Math.min(100, targetCohesion));
  const traditionBonus =
    typeof lawSpeakerOrBonusPct === "number"
      ? lawSpeakerOrBonusPct
      : lawSpeakerOrBonusPct
        ? 5
        : 0;
  const raw =
    spec.baseSuccessPct +
    computeReligionSpyBonusPct(actorReligion) +
    traditionBonus -
    Math.floor(clampedCohesion / 10);
  return Math.max(15, Math.min(95, raw));
}

export function getCovertCooldownReadyTurn(
  cooldowns: readonly CovertCooldownEntry[],
  actorId: FactionId,
  targetId: FactionId
): number {
  let readyTurn = 0;
  for (const entry of cooldowns) {
    if (entry.actorFactionId === actorId && entry.targetFactionId === targetId) {
      if (entry.readyTurn > readyTurn) {
        readyTurn = entry.readyTurn;
      }
    }
  }
  return readyTurn;
}

export function computeSabotageFoodBurn(currentFood: number): number {
  if (currentFood <= 0) {
    return 0;
  }
  return Math.min(currentFood, Math.min(80, Math.max(25, Math.floor((currentFood * 35) / 100))));
}

export function computeInciteUnrestCohesionLoss(
  karls: number,
  thralls: number,
  religiousUnrestTurns: number
): number {
  const thrallSharePct = Math.floor((thralls * 100) / Math.max(1, karls + thralls));
  return thrallSharePct >= 25 || religiousUnrestTurns > 0 ? 22 : 16;
}

export function rollCovertOutcome(
  rng: Xoshiro128StarStar,
  spec: CovertMissionSpec,
  successPct: number,
  detectionScalePct = 100
): CovertOutcome {
  const succeeded = rng.nextInt(100) < successPct;
  const baseDetect = succeeded ? spec.detectionOnSuccessPct : spec.detectionOnFailPct;
  const detectChance =
    detectionScalePct === 100 ? baseDetect : Math.max(1, Math.floor((baseDetect * detectionScalePct) / 100));
  const detected = rng.nextInt(100) < detectChance;
  return { succeeded, detected };
}

export function upsertCovertCooldown(
  cooldowns: readonly CovertCooldownEntry[],
  actorId: FactionId,
  targetId: FactionId,
  readyTurn: number
): CovertCooldownEntry[] {
  const next = cooldowns.filter(
    (entry) => !(entry.actorFactionId === actorId && entry.targetFactionId === targetId)
  );
  next.push({
    actorFactionId: actorId,
    targetFactionId: targetId,
    readyTurn
  });
  next.sort(compareCovertCooldowns);
  return next;
}

export function pruneExpiredCovertCooldowns(
  cooldowns: readonly CovertCooldownEntry[],
  currentTurn: number
): CovertCooldownEntry[] {
  return cooldowns.filter((entry) => entry.readyTurn > currentTurn).sort(compareCovertCooldowns);
}

export function appendCovertReport(
  log: readonly CovertOpReport[],
  report: CovertOpReport
): CovertOpReport[] {
  const next = [...log, report];
  return next.length > MAX_COVERT_LOG_ENTRIES
    ? next.slice(next.length - MAX_COVERT_LOG_ENTRIES)
    : next;
}

export function isValidCovertCooldown(
  value: unknown,
  factionIds: ReadonlySet<string>,
  currentTurn?: number
): value is CovertCooldownEntry {
  if (!isPlainObject(value)) return false;
  for (const key of Object.keys(value)) {
    if (!COOLDOWN_KEYS.has(key)) return false;
  }
  const { actorFactionId, targetFactionId, readyTurn } = value;
  if (!isNonEmptyString(actorFactionId) || !factionIds.has(actorFactionId)) return false;
  if (!isNonEmptyString(targetFactionId) || !factionIds.has(targetFactionId)) return false;
  if (actorFactionId === targetFactionId) return false;
  if (!isSafeInt(readyTurn) || readyTurn < 1) return false;
  if (currentTurn !== undefined) {
    if (!isSafeInt(currentTurn) || currentTurn < 0) return false;
    if (readyTurn <= currentTurn || readyTurn > currentTurn + COVERT_COOLDOWN_TURNS) {
      return false;
    }
  }
  return true;
}

function isValidCovertIntel(value: unknown): value is CovertIntelSnapshot {
  if (!isPlainObject(value)) return false;
  for (const key of Object.keys(value)) {
    if (!INTEL_KEYS.has(key)) return false;
  }
  const { food, cohesion, karls, thralls, buildingCount, treasurySilver } = value;
  if (!isSafeInt(food) || food < 0) return false;
  if (!isSafeInt(cohesion) || cohesion < 0 || cohesion > 100) return false;
  if (!isSafeInt(karls) || karls < 0) return false;
  if (!isSafeInt(thralls) || thralls < 0) return false;
  if (!isSafeInt(buildingCount) || buildingCount < 0) return false;
  if (!isSafeInt(treasurySilver) || treasurySilver < 0) return false;
  return true;
}

export function isValidCovertReport(
  value: unknown,
  factionIds: ReadonlySet<string>,
  settlementIds: ReadonlySet<string>,
  currentTurn: number
): value is CovertOpReport {
  if (!isSafeInt(currentTurn) || currentTurn < 0) return false;
  if (!isPlainObject(value)) return false;
  for (const key of Object.keys(value)) {
    if (!REPORT_KEYS.has(key)) return false;
  }
  const {
    id,
    turn,
    actorFactionId,
    targetFactionId,
    targetSettlementId,
    mission,
    succeeded,
    detected,
    summary,
    intel
  } = value;

  if (!isNonEmptyString(id)) return false;
  if (!isSafeInt(turn) || turn < 1 || turn > currentTurn) return false;
  if (!isNonEmptyString(actorFactionId) || !factionIds.has(actorFactionId)) return false;
  if (!isNonEmptyString(targetFactionId) || !factionIds.has(targetFactionId)) return false;
  if (actorFactionId === targetFactionId) return false;
  if (!isNonEmptyString(targetSettlementId) || !settlementIds.has(targetSettlementId)) {
    return false;
  }
  if (typeof mission !== "string" || !Object.hasOwn(COVERT_MISSION_SPECS, mission)) {
    return false;
  }
  if (typeof succeeded !== "boolean") return false;
  if (typeof detected !== "boolean") return false;
  if (!isNonEmptyString(summary)) return false;
  if (intel !== undefined) {
    if (mission !== "GATHER_INTEL" || succeeded !== true) return false;
    if (!isValidCovertIntel(intel)) return false;
  }
  return true;
}
