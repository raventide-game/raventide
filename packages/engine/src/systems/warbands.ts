import {
  axialEquals,
  HEX_DIRECTIONS,
  hexRing,
  type AxialCoord,
  type HexDirection
} from "../hex/coords.js";
import {
  computeStepCost,
  isLandPassable,
  isWaterTerrain,
  MIN_STEP_COST,
  TERRAIN_SPECS,
  type MovementMode
} from "../hex/terrain.js";
import type { HexMap } from "../maps/grid.js";
import type { MapTile } from "../maps/schema.js";
import type { ObserverSpec } from "../hex/visibility.js";
import type { FactionId, GameState } from "../state/types.js";
import type { BuildingKind } from "./economy.js";
import {
  computeLordCombatBonuses,
  computeLordUpkeepDiscountPct,
  type Commander
} from "./lords.js";
import { computeFactionVisionBonus } from "./progression.js";

export type { Commander } from "./lords.js";

export const WARBAND_STANCES = [
  "MARCH",
  "FORCED_MARCH",
  "ENCAMP",
  "FIELD_DRILL",
  "AMBUSH"
] as const;

export type WarbandStance = (typeof WARBAND_STANCES)[number];

export interface WarbandStanceSpec {
  readonly id: WarbandStance;
  readonly label: string;
  readonly shortLabel: string;
  readonly summary: string;
  readonly mpMultPct: number;
  readonly canAttack: boolean;
  readonly canRecruit: boolean;
  readonly bonusRecruitQuarterTurns: number;
  readonly winterAttritionImmune: boolean;
  readonly encampReplenishPct: number;
}

export const WARBAND_STANCE_SPECS: Readonly<Record<WarbandStance, WarbandStanceSpec>> = {
  MARCH: {
    id: "MARCH",
    label: "Standard March",
    shortLabel: "March",
    summary: "Full movement, attacks, sieges, and normal replenishment near holds.",
    mpMultPct: 100,
    canAttack: true,
    canRecruit: true,
    bonusRecruitQuarterTurns: 0,
    winterAttritionImmune: false,
    encampReplenishPct: 0
  },
  FORCED_MARCH: {
    id: "FORCED_MARCH",
    label: "Forced March",
    shortLabel: "Forced",
    summary: "+35% movement range. Cannot attack, siege, raid, recruit, or replenish. Exhausted in battle (-50% stamina, -1500 morale, 2x pursuit losses).",
    mpMultPct: 135,
    canAttack: false,
    canRecruit: false,
    bonusRecruitQuarterTurns: 0,
    winterAttritionImmune: false,
    encampReplenishPct: 0
  },
  ENCAMP: {
    id: "ENCAMP",
    label: "Encamp & Muster",
    shortLabel: "Encamp",
    summary: "50% MP cap. +15% field fort, immune to ambush & winter attrition, +10% replenishment, +0.25t/turn recruitment speed. Cannot attack.",
    mpMultPct: 50,
    canAttack: false,
    canRecruit: true,
    bonusRecruitQuarterTurns: 1,
    winterAttritionImmune: true,
    encampReplenishPct: 10
  },
  FIELD_DRILL: {
    id: "FIELD_DRILL",
    label: "Field Drill",
    shortLabel: "Drill",
    summary: "Locks movement (0 MP). Trains regiment XP up to Rank 2 and halts XP decay.",
    mpMultPct: 0,
    canAttack: false,
    canRecruit: true,
    bonusRecruitQuarterTurns: 0,
    winterAttritionImmune: false,
    encampReplenishPct: 0
  },
  AMBUSH: {
    id: "AMBUSH",
    label: "Ambush Stance",
    shortLabel: "Ambush",
    summary: "75% MP cap. Hides in forests & hills; attacking triggers Forest Ambush surprise in woods & hills. Cannot recruit.",
    mpMultPct: 75,
    canAttack: true,
    canRecruit: false,
    bonusRecruitQuarterTurns: 0,
    winterAttritionImmune: false,
    encampReplenishPct: 0
  }
};

export const MAX_REGIMENTS_PER_WARBAND = 12;
export const MAX_REGIMENT_XP = 850;
export const QUARTER_TURNS_PER_TURN = 4;

export const REGIMENT_FAMILIES = [
  "SHIELD_LINE",
  "HEAVY_INFANTRY",
  "RANGED",
  "MOUNTED",
  "RECON",
  "SEAFARERS"
] as const;

export type RegimentFamily = (typeof REGIMENT_FAMILIES)[number];

export const REGIMENT_FAMILY_LABELS: Readonly<Record<RegimentFamily, string>> = {
  SHIELD_LINE: "Shield Line",
  HEAVY_INFANTRY: "Heavy Infantry",
  RANGED: "Ranged",
  MOUNTED: "Mounted",
  RECON: "Recon",
  SEAFARERS: "Seafarers"
};

export type RegimentKind =
  | "HIRD_WARRIORS"
  | "SPEARMEN"
  | "SHIELDMAIDENS"
  | "VALKYRIE_GUARD"
  | "AXEMEN"
  | "HUSKARLS"
  | "BERSERKERS"
  | "ARCHERS"
  | "HUNTERS"
  | "OUTRIDERS"
  | "HEAVY_CAVALRY"
  | "SLEIPNIR_RIDERS"
  | "SCOUTS"
  | "SHIP_CREW"
  | "DRAKKAR_MARINES";

export interface RegimentSpec {
  readonly kind: RegimentKind;
  readonly label: string;
  readonly family: RegimentFamily;
  readonly evolutionTier: 1 | 2 | 3;
  readonly baseMp: number;
  readonly maxCount: number;
  readonly visionBonus: number;
  readonly detectsStealth: boolean;
  readonly mounted: boolean;
  readonly upkeepSilver: number;
  readonly powerWeight: number;
}

export const REGIMENT_SPECS: Readonly<Record<RegimentKind, RegimentSpec>> = {
  HIRD_WARRIORS: {
    kind: "HIRD_WARRIORS",
    label: "Hird Warriors",
    family: "HEAVY_INFANTRY",
    evolutionTier: 1,
    baseMp: 40,
    maxCount: 80,
    visionBonus: 0,
    detectsStealth: false,
    mounted: false,
    upkeepSilver: 0,
    powerWeight: 100
  },
  SPEARMEN: {
    kind: "SPEARMEN",
    label: "Fyrd Spearmen",
    family: "SHIELD_LINE",
    evolutionTier: 1,
    baseMp: 35,
    maxCount: 80,
    visionBonus: 0,
    detectsStealth: false,
    mounted: false,
    upkeepSilver: 0,
    powerWeight: 100
  },
  SHIELDMAIDENS: {
    kind: "SHIELDMAIDENS",
    label: "Shieldmaidens",
    family: "SHIELD_LINE",
    evolutionTier: 2,
    baseMp: 40,
    maxCount: 70,
    visionBonus: 0,
    detectsStealth: false,
    mounted: false,
    upkeepSilver: 2,
    powerWeight: 135
  },
  VALKYRIE_GUARD: {
    kind: "VALKYRIE_GUARD",
    label: "Valkyrie Chosen",
    family: "SHIELD_LINE",
    evolutionTier: 3,
    baseMp: 42,
    maxCount: 60,
    visionBonus: 0,
    detectsStealth: false,
    mounted: false,
    upkeepSilver: 5,
    powerWeight: 190
  },
  AXEMEN: {
    kind: "AXEMEN",
    label: "Dane-Axe Raiders",
    family: "HEAVY_INFANTRY",
    evolutionTier: 2,
    baseMp: 36,
    maxCount: 70,
    visionBonus: 0,
    detectsStealth: false,
    mounted: false,
    upkeepSilver: 2,
    powerWeight: 130
  },
  HUSKARLS: {
    kind: "HUSKARLS",
    label: "Royal Huskarls",
    family: "HEAVY_INFANTRY",
    evolutionTier: 3,
    baseMp: 36,
    maxCount: 60,
    visionBonus: 0,
    detectsStealth: false,
    mounted: false,
    upkeepSilver: 5,
    powerWeight: 195
  },
  BERSERKERS: {
    kind: "BERSERKERS",
    label: "Ulfhednar Berserkers",
    family: "HEAVY_INFANTRY",
    evolutionTier: 3,
    baseMp: 42,
    maxCount: 60,
    visionBonus: 0,
    detectsStealth: false,
    mounted: false,
    upkeepSilver: 4,
    powerWeight: 185
  },
  ARCHERS: {
    kind: "ARCHERS",
    label: "Norse Archers",
    family: "RANGED",
    evolutionTier: 1,
    baseMp: 45,
    maxCount: 60,
    visionBonus: 0,
    detectsStealth: false,
    mounted: false,
    upkeepSilver: 0,
    powerWeight: 100
  },
  HUNTERS: {
    kind: "HUNTERS",
    label: "Fjord Longbowmen",
    family: "RANGED",
    evolutionTier: 2,
    baseMp: 46,
    maxCount: 60,
    visionBonus: 1,
    detectsStealth: false,
    mounted: false,
    upkeepSilver: 3,
    powerWeight: 145
  },
  OUTRIDERS: {
    kind: "OUTRIDERS",
    label: "Steppe Outriders",
    family: "MOUNTED",
    evolutionTier: 1,
    baseMp: 60,
    maxCount: 45,
    visionBonus: 1,
    detectsStealth: false,
    mounted: true,
    upkeepSilver: 2,
    powerWeight: 130
  },
  HEAVY_CAVALRY: {
    kind: "HEAVY_CAVALRY",
    label: "Jarl's Cataphracts",
    family: "MOUNTED",
    evolutionTier: 2,
    baseMp: 55,
    maxCount: 40,
    visionBonus: 0,
    detectsStealth: false,
    mounted: true,
    upkeepSilver: 4,
    powerWeight: 190
  },
  SLEIPNIR_RIDERS: {
    kind: "SLEIPNIR_RIDERS",
    label: "Valkyrie Lancers",
    family: "MOUNTED",
    evolutionTier: 3,
    baseMp: 62,
    maxCount: 36,
    visionBonus: 1,
    detectsStealth: false,
    mounted: true,
    upkeepSilver: 6,
    powerWeight: 250
  },
  SCOUTS: {
    kind: "SCOUTS",
    label: "Raven Scouts",
    family: "RECON",
    evolutionTier: 1,
    baseMp: 60,
    maxCount: 30,
    visionBonus: 2,
    detectsStealth: true,
    mounted: false,
    upkeepSilver: 0,
    powerWeight: 100
  },
  SHIP_CREW: {
    kind: "SHIP_CREW",
    label: "Ship Crews",
    family: "SEAFARERS",
    evolutionTier: 1,
    baseMp: 40,
    maxCount: 50,
    visionBonus: 0,
    detectsStealth: false,
    mounted: false,
    upkeepSilver: 0,
    powerWeight: 105
  },
  DRAKKAR_MARINES: {
    kind: "DRAKKAR_MARINES",
    label: "Drakkar Reavers",
    family: "SEAFARERS",
    evolutionTier: 2,
    baseMp: 44,
    maxCount: 55,
    visionBonus: 0,
    detectsStealth: false,
    mounted: false,
    upkeepSilver: 3,
    powerWeight: 155
  }
};

export const RECRUITABLE_REGIMENT_KINDS = [
  "SPEARMEN",
  "SHIELDMAIDENS",
  "VALKYRIE_GUARD",
  "HIRD_WARRIORS",
  "AXEMEN",
  "HUSKARLS",
  "BERSERKERS",
  "ARCHERS",
  "HUNTERS",
  "OUTRIDERS",
  "HEAVY_CAVALRY",
  "SLEIPNIR_RIDERS",
  "SCOUTS",
  "SHIP_CREW",
  "DRAKKAR_MARINES"
] as const;

export type RecruitableRegimentKind = (typeof RECRUITABLE_REGIMENT_KINDS)[number];

export const RECRUIT_GEAR_PER_BUILDING_TIER = 1;

export interface RegimentRecruitSpec {
  readonly regiment: RecruitableRegimentKind;
  readonly buildingKind: BuildingKind | null;
  readonly buildingMinTier: number;
  readonly karls: number;
  readonly food: number;
  readonly silver: number;
  readonly iron: number;
  /** Duration in quarter-turns (4 quarter-turns = 1 full turn; max 12 = 3 turns). */
  readonly quarterTurns: number;
  /** Legacy alias kept in sync during transition (= ceil(quarterTurns/2)). */
  readonly halfTurns: number;
}

export const REGIMENT_RECRUIT_SPECS: Readonly<Record<RecruitableRegimentKind, RegimentRecruitSpec>> = {
  SPEARMEN: {
    regiment: "SPEARMEN",
    buildingKind: "TRAINING_YARD",
    buildingMinTier: 1,
    karls: 20,
    food: 20,
    silver: 35,
    iron: 0,
    quarterTurns: 2,
    halfTurns: 1
  },
  SHIELDMAIDENS: {
    regiment: "SHIELDMAIDENS",
    buildingKind: "TRAINING_YARD",
    buildingMinTier: 1,
    karls: 20,
    food: 30,
    silver: 65,
    iron: 10,
    quarterTurns: 4,
    halfTurns: 2
  },
  VALKYRIE_GUARD: {
    regiment: "VALKYRIE_GUARD",
    buildingKind: "TRAINING_YARD",
    buildingMinTier: 2,
    karls: 18,
    food: 45,
    silver: 140,
    iron: 30,
    quarterTurns: 10,
    halfTurns: 5
  },
  HIRD_WARRIORS: {
    regiment: "HIRD_WARRIORS",
    buildingKind: null,
    buildingMinTier: 0,
    karls: 20,
    food: 25,
    silver: 45,
    iron: 5,
    quarterTurns: 2,
    halfTurns: 1
  },
  AXEMEN: {
    regiment: "AXEMEN",
    buildingKind: "IRON_MINE",
    buildingMinTier: 1,
    karls: 18,
    food: 30,
    silver: 70,
    iron: 20,
    quarterTurns: 5,
    halfTurns: 3
  },
  HUSKARLS: {
    regiment: "HUSKARLS",
    buildingKind: "TRAINING_YARD",
    buildingMinTier: 2,
    karls: 16,
    food: 45,
    silver: 135,
    iron: 35,
    quarterTurns: 10,
    halfTurns: 5
  },
  BERSERKERS: {
    regiment: "BERSERKERS",
    buildingKind: "TRAINING_YARD",
    buildingMinTier: 2,
    karls: 15,
    food: 40,
    silver: 125,
    iron: 25,
    quarterTurns: 8,
    halfTurns: 4
  },
  ARCHERS: {
    regiment: "ARCHERS",
    buildingKind: "ARCHERY_RANGE",
    buildingMinTier: 1,
    karls: 15,
    food: 20,
    silver: 50,
    iron: 5,
    quarterTurns: 3,
    halfTurns: 2
  },
  HUNTERS: {
    regiment: "HUNTERS",
    buildingKind: "ARCHERY_RANGE",
    buildingMinTier: 2,
    karls: 15,
    food: 30,
    silver: 95,
    iron: 15,
    quarterTurns: 6,
    halfTurns: 3
  },
  OUTRIDERS: {
    regiment: "OUTRIDERS",
    buildingKind: "STABLES",
    buildingMinTier: 1,
    karls: 15,
    food: 30,
    silver: 65,
    iron: 10,
    quarterTurns: 3,
    halfTurns: 2
  },
  HEAVY_CAVALRY: {
    regiment: "HEAVY_CAVALRY",
    buildingKind: "STABLES",
    buildingMinTier: 2,
    karls: 15,
    food: 45,
    silver: 135,
    iron: 30,
    quarterTurns: 8,
    halfTurns: 4
  },
  SLEIPNIR_RIDERS: {
    regiment: "SLEIPNIR_RIDERS",
    buildingKind: "STABLES",
    buildingMinTier: 3,
    karls: 14,
    food: 55,
    silver: 180,
    iron: 45,
    quarterTurns: 12,
    halfTurns: 6
  },
  SCOUTS: {
    regiment: "SCOUTS",
    buildingKind: null,
    buildingMinTier: 0,
    karls: 10,
    food: 10,
    silver: 25,
    iron: 0,
    quarterTurns: 1,
    halfTurns: 1
  },
  SHIP_CREW: {
    regiment: "SHIP_CREW",
    buildingKind: "SHIPYARD",
    buildingMinTier: 1,
    karls: 18,
    food: 25,
    silver: 55,
    iron: 5,
    quarterTurns: 3,
    halfTurns: 2
  },
  DRAKKAR_MARINES: {
    regiment: "DRAKKAR_MARINES",
    buildingKind: "SHIPYARD",
    buildingMinTier: 2,
    karls: 18,
    food: 35,
    silver: 110,
    iron: 25,
    quarterTurns: 7,
    halfTurns: 4
  }
};

export interface Regiment {
  readonly id: string;
  readonly kind: RegimentKind;
  readonly count: number;
  readonly maxCount: number;
  readonly xp: number;
  readonly gearTier: number;
  readonly turnsSinceCombat: number;
  readonly peakRank: 1 | 2 | 3 | 4 | 5;
}

export interface WarbandRecruitmentCost {
  readonly karls: number;
  readonly food: number;
  readonly silver: number;
  readonly iron: number;
}

export interface WarbandRecruitmentOrder {
  readonly id: string;
  readonly regimentKind: RecruitableRegimentKind;
  readonly settlementId: string;
  readonly startedTurn: number;
  readonly quarterTurnsLeft: number;
  readonly totalQuarterTurns: number;
  readonly costPaid: WarbandRecruitmentCost;
}

export interface Warband {
  readonly id: string;
  readonly factionId: FactionId;
  readonly name: string;
  readonly coord: AxialCoord;
  readonly regiments: readonly Regiment[];
  readonly commander?: Commander;
  readonly maxMp: number;
  readonly remainingMp: number;
  readonly embarked: boolean;
  readonly fleetMode: "naval_shallow" | "naval_ocean";
  readonly fieldDrill: boolean;
  readonly stance?: WarbandStance;
  readonly recruitments?: readonly WarbandRecruitmentOrder[];
  readonly expedition?: WarbandExpedition;
  readonly lastHitAndRunTurn?: number;
}

export function getWarbandStance(warband: Pick<Warband, "stance" | "fieldDrill">): WarbandStance {
  if (warband.stance) return warband.stance;
  return warband.fieldDrill ? "FIELD_DRILL" : "MARCH";
}

export function computeWarbandUpkeepSilver(
  warband: Pick<Warband, "regiments" | "commander">
): number {
  let raw = 0;
  for (const r of warband.regiments) {
    raw += REGIMENT_SPECS[r.kind].upkeepSilver;
  }
  if (raw === 0) return 0;
  const discountPct = computeLordUpkeepDiscountPct(warband.commander);
  return Math.max(0, Math.floor((raw * (100 - discountPct)) / 100));
}

export type ExpeditionKind = "RAID" | "EXPLORE";

export interface WarbandExpedition {
  readonly kind: ExpeditionKind;
  readonly startedTurn: number;
  readonly targetSettlementId?: string;
}

export function computeWarbandPower(warband: {
  readonly regiments: readonly (Pick<Regiment, "count" | "gearTier"> & {
    readonly kind?: RegimentKind;
    readonly attackBonusPct?: number;
    readonly defenseBonusPct?: number;
    readonly rangedBonusPct?: number;
  })[];
  readonly commander?: Commander;
}): number {
  let power = 0;
  for (let i = 0; i < warband.regiments.length; i++) {
    const r = warband.regiments[i]!;
    const kindWeight = r.kind ? REGIMENT_SPECS[r.kind].powerWeight : 100;
    let atkBonus = r.attackBonusPct ?? 0;
    let defBonus = r.defenseBonusPct ?? 0;
    let rngBonus = r.rangedBonusPct ?? 0;
    if (warband.commander && r.kind && atkBonus === 0 && defBonus === 0 && rngBonus === 0) {
      const lordBonus = computeLordCombatBonuses(warband.commander, r.kind, i === 0);
      atkBonus = lordBonus.attackBonusPct;
      defBonus = lordBonus.defenseBonusPct;
      rngBonus = lordBonus.rangedBonusPct;
    }
    const bonusPct = Math.floor((atkBonus + defBonus + rngBonus) / 2);
    power += Math.floor((r.count * kindWeight * (100 + r.gearTier * 15) * (100 + bonusPct)) / 10_000);
  }
  return Math.floor(power / 100);
}

export function computeWarbandMaxMp(
  regiments: readonly Regiment[],
  commander?: Commander,
  factionBonusMp: number = 0
): number {
  if (regiments.length < 1 || regiments.length > MAX_REGIMENTS_PER_WARBAND) {
    throw new RangeError(
      `Warband must contain 1..${MAX_REGIMENTS_PER_WARBAND} regiments, got ${regiments.length}`
    );
  }
  let slowest = Number.POSITIVE_INFINITY;
  for (const reg of regiments) {
    const mp = REGIMENT_SPECS[reg.kind].baseMp;
    if (mp < slowest) {
      slowest = mp;
    }
  }
  const bonus = (commander ? commander.bonusMp : 0) + factionBonusMp;
  return Math.max(MIN_STEP_COST, slowest + bonus);
}

export function isScoutWarband(warband: Warband): boolean {
  return warband.regiments.some((r) => REGIMENT_SPECS[r.kind].detectsStealth);
}

export function getWarbandMovementMode(warband: Warband): MovementMode {
  return warband.fleetMode === "naval_ocean" ? "amphibious_ocean" : "amphibious";
}

export function isWarbandStealthed(map: HexMap, warband: Warband): boolean {
  if (warband.embarked) {
    return false;
  }
  const tile = map.getTile(warband.coord);
  if (!tile) return false;
  if (TERRAIN_SPECS[tile.terrain].hidesUnits) return true;
  if (
    getWarbandStance(warband) === "AMBUSH" &&
    (tile.terrain === "LIGHT_FOREST" || tile.terrain === "HILLS")
  ) {
    return true;
  }
  return false;
}

export function computeWarbandObserver(
  map: HexMap,
  warband: Warband,
  factionVisionBonus = 0
): ObserverSpec | null {
  const tile = map.getTile(warband.coord);
  if (!tile) {
    return null;
  }
  let regimentVisionBonus = 0;
  let detectsStealth = false;
  for (const reg of warband.regiments) {
    const spec = REGIMENT_SPECS[reg.kind];
    if (spec.visionBonus > regimentVisionBonus) {
      regimentVisionBonus = spec.visionBonus;
    }
    if (spec.detectsStealth) {
      detectsStealth = true;
    }
  }
  const terrainSpec = TERRAIN_SPECS[tile.terrain];
  const commanderBonus = warband.commander ? warband.commander.bonusVision : 0;
  // Standard warband: 1 clear + 1 fog; Hills/Watchtower: +1; Scout: +2 + stealth detection
  const clearRange =
    1 + regimentVisionBonus + terrainSpec.visionBonus + commanderBonus + factionVisionBonus;
  const fogRange = clearRange + 1;
  return {
    coord: warband.coord,
    clearRange,
    fogRange,
    detectsStealth,
    elevation: tile.elevation
  };
}

export function getFactionObservers(
  state: Pick<GameState, "factions" | "warbands" | "ownedSettlements">,
  map: HexMap,
  factionId: FactionId
): ObserverSpec[] {
  const observers: ObserverSpec[] = [];
  const faction = state.factions.find((f) => f.id === factionId);
  const factionVisionBonus = faction ? computeFactionVisionBonus(faction) : 0;

  for (const wb of state.warbands) {
    if (wb.factionId !== factionId) continue;
    const obs = computeWarbandObserver(map, wb, factionVisionBonus);
    if (obs) observers.push(obs);
  }

  const settlements = Object.hasOwn(state.ownedSettlements, factionId)
    ? state.ownedSettlements[factionId]!
    : [];
  for (const coord of settlements) {
    const tile = map.getTile(coord);
    if (!tile) continue;
    // Settlement watchtower: 2 clear + 1 fog + detects hidden units in adjacent Dense Forest
    observers.push({
      coord,
      clearRange: 2,
      fogRange: 3,
      detectsStealth: true,
      elevation: tile.elevation
    });
  }

  return observers;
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

export interface ValidatedMove {
  readonly totalCost: number;
  readonly destination: MapTile;
  readonly embarked: boolean;
}

export interface ResolvedBatchMove extends ValidatedMove {
  readonly stepsTaken: number;
  readonly landStepsCost: number;
  readonly blocked: boolean;
  readonly blockedAt?: AxialCoord;
}

export interface SettlementBlocker {
  readonly id: string;
  readonly factionId: FactionId;
  readonly coord: AxialCoord;
}

export function resolveWarbandMove(
  warbands: readonly Warband[],
  map: HexMap,
  warband: Warband,
  path: readonly AxialCoord[],
  allowOccupancyHalt: boolean,
  settlements: readonly SettlementBlocker[] = [],
  seasonalLandMaxMp?: number
): ResolvedBatchMove {
  if (path.length < 2) {
    throw new Error("MOVE_WARBAND path must contain at least start and destination tiles");
  }
  if (!axialEquals(path[0]!, warband.coord)) {
    throw new Error(
      `MOVE_WARBAND path must start at warband coord (${warband.coord.q}, ${warband.coord.r})`
    );
  }

  const mode = getWarbandMovementMode(warband);
  let totalCost = 0;
  let landStepsCost = 0;
  let currentTile = map.getTile(path[0]!);
  if (!currentTile) {
    throw new Error(`Invalid starting tile (${path[0]!.q}, ${path[0]!.r})`);
  }

  const prefixTiles: MapTile[] = [currentTile];
  const prefixCosts: number[] = [0];
  const prefixLandCosts: number[] = [0];
  let firstConflictIdx = -1;

  for (let i = 1; i < path.length; i++) {
    const nextCoord = path[i]!;
    const dir = findNeighborDirection(currentTile, nextCoord);
    if (dir === null) {
      throw new Error(
        `Non-adjacent step in MOVE_WARBAND path from (${currentTile.q}, ${currentTile.r}) to (${nextCoord.q}, ${nextCoord.r})`
      );
    }
    const nextTile = map.getTile(nextCoord);
    if (!nextTile) {
      throw new Error(`Out-of-map tile (${nextCoord.q}, ${nextCoord.r}) in MOVE_WARBAND path`);
    }

    const stepCost = computeStepCost(currentTile, nextTile, dir, mode);
    if (stepCost === null) {
      throw new Error(
        `Impassable step from (${currentTile.q}, ${currentTile.r}) to (${nextTile.q}, ${nextTile.r})`
      );
    }

    totalCost += stepCost;
    if (totalCost > warband.remainingMp) {
      throw new Error(
        `Insufficient MP for warband ${warband.id}: need ${totalCost}, have ${warband.remainingMp}`
      );
    }
    if (isLandPassable(nextTile)) {
      landStepsCost += stepCost;
      if (seasonalLandMaxMp !== undefined && landStepsCost > seasonalLandMaxMp) {
        throw new Error(
          `Insufficient land MP for warband ${warband.id}: need ${landStepsCost}, max ${seasonalLandMaxMp}`
        );
      }
    }

    const isDestination = i === path.length - 1;
    const blockingSettlement = settlements.find(
      (s) => s.factionId !== warband.factionId && axialEquals(s.coord, nextCoord)
    );
    if (blockingSettlement) {
      if (!allowOccupancyHalt) {
        throw new Error(
          `Route blocked at (${nextCoord.q}, ${nextCoord.r}) by hostile settlement ${blockingSettlement.id}`
        );
      }
      if (firstConflictIdx === -1) {
        firstConflictIdx = i;
      }
    }

    let blockingWarband: Warband | undefined;
    for (const other of warbands) {
      if (other.id === warband.id || !axialEquals(other.coord, nextCoord)) {
        continue;
      }
      if (other.factionId !== warband.factionId || isDestination) {
        blockingWarband = other;
        break;
      }
    }

    if (blockingWarband) {
      if (!allowOccupancyHalt) {
        if (blockingWarband.factionId !== warband.factionId && !isDestination) {
          throw new Error(
            `Route blocked at (${nextCoord.q}, ${nextCoord.r}) by enemy warband ${blockingWarband.id}`
          );
        }
        throw new Error(
          `Destination (${nextCoord.q}, ${nextCoord.r}) is occupied by warband ${blockingWarband.id}`
        );
      }
      if (firstConflictIdx === -1) {
        firstConflictIdx = i;
      }
    }

    prefixTiles.push(nextTile);
    prefixCosts.push(totalCost);
    prefixLandCosts.push(landStepsCost);
    currentTile = nextTile;
  }

  if (firstConflictIdx !== -1) {
    let haltIdx = firstConflictIdx - 1;
    while (haltIdx > 0) {
      const candidate = prefixTiles[haltIdx]!;
      const occupied =
        warbands.some((other) => other.id !== warband.id && axialEquals(other.coord, candidate)) ||
        settlements.some(
          (s) => s.factionId !== warband.factionId && axialEquals(s.coord, candidate)
        );
      if (!occupied) {
        break;
      }
      haltIdx -= 1;
    }

    const haltTile = prefixTiles[haltIdx]!;
    return {
      totalCost: prefixCosts[haltIdx]!,
      destination: haltTile,
      embarked:
        haltIdx === 0
          ? warband.embarked
          : !isLandPassable(haltTile) && isWaterTerrain(haltTile.terrain),
      stepsTaken: haltIdx,
      landStepsCost: prefixLandCosts[haltIdx]!,
      blocked: true,
      blockedAt: path[firstConflictIdx]!
    };
  }

  return {
    totalCost,
    destination: currentTile,
    embarked: !isLandPassable(currentTile) && isWaterTerrain(currentTile.terrain),
    stepsTaken: path.length - 1,
    landStepsCost,
    blocked: false
  };
}

export function validateWarbandMove(
  warbands: readonly Warband[],
  map: HexMap,
  warband: Warband,
  path: readonly AxialCoord[],
  settlements: readonly SettlementBlocker[] = [],
  seasonalLandMaxMp?: number
): ValidatedMove {
  const resolved = resolveWarbandMove(
    warbands,
    map,
    warband,
    path,
    false,
    settlements,
    seasonalLandMaxMp
  );
  return {
    totalCost: resolved.totalCost,
    destination: resolved.destination,
    embarked: resolved.embarked
  };
}

export interface SpawnLocation {
  readonly coord: AxialCoord;
  readonly embarked: boolean;
}

export function findAdjacentSpawnTile(
  map: HexMap,
  origin: AxialCoord,
  occupied: readonly AxialCoord[]
): SpawnLocation {
  const isOccupied = (c: AxialCoord): boolean => occupied.some((o) => axialEquals(o, c));
  const maxRadius = Math.max(1, map.spanQ + map.spanR);
  let coastalFallback: AxialCoord | null = null;

  for (let radius = 1; radius <= maxRadius; radius++) {
    const ring = hexRing(origin, radius);
    let preferredLand: AxialCoord | null = null;
    let fallbackLand: AxialCoord | null = null;

    for (let i = 0; i < ring.length; i++) {
      const coord = ring[i]!;
      const tile = map.getTile(coord);
      if (!tile || isOccupied(tile)) continue;

      if (isLandPassable(tile)) {
        if (
          preferredLand === null &&
          (tile.terrain === "FARMLAND" || tile.terrain === "LIGHT_FOREST")
        ) {
          preferredLand = { q: tile.q, r: tile.r };
        }
        if (fallbackLand === null) {
          fallbackLand = { q: tile.q, r: tile.r };
        }
      } else if (coastalFallback === null && tile.terrain === "COAST") {
        coastalFallback = { q: tile.q, r: tile.r };
      }
    }

    if (preferredLand !== null) {
      return { coord: preferredLand, embarked: false };
    }
    if (fallbackLand !== null) {
      return { coord: fallbackLand, embarked: false };
    }
    if (radius === 1 && coastalFallback !== null) {
      return { coord: coastalFallback, embarked: true };
    }
  }

  if (coastalFallback !== null) {
    return { coord: coastalFallback, embarked: true };
  }

  throw new Error(
    `No unoccupied spawn tile available on map '${map.id}' from origin (${origin.q}, ${origin.r})`
  );
}
