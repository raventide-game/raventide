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

export const MAX_REGIMENTS_PER_WARBAND = 8;
export const MAX_REGIMENT_XP = 850;

export type RegimentKind =
  | "HIRD_WARRIORS"
  | "SPEARMEN"
  | "ARCHERS"
  | "SCOUTS"
  | "HUSKARLS"
  | "AXEMEN"
  | "SHIP_CREW";

export interface RegimentSpec {
  readonly kind: RegimentKind;
  readonly label: string;
  readonly baseMp: number;
  readonly maxCount: number;
  readonly visionBonus: number;
  readonly detectsStealth: boolean;
}

export const REGIMENT_SPECS: Readonly<Record<RegimentKind, RegimentSpec>> = {
  HIRD_WARRIORS: {
    kind: "HIRD_WARRIORS",
    label: "Hird Warriors",
    baseMp: 40,
    maxCount: 80,
    visionBonus: 0,
    detectsStealth: false
  },
  SPEARMEN: {
    kind: "SPEARMEN",
    label: "Fyrd Spearmen",
    baseMp: 35,
    maxCount: 80,
    visionBonus: 0,
    detectsStealth: false
  },
  ARCHERS: {
    kind: "ARCHERS",
    label: "Norse Archers",
    baseMp: 45,
    maxCount: 60,
    visionBonus: 0,
    detectsStealth: false
  },
  SCOUTS: {
    kind: "SCOUTS",
    label: "Raven Scouts",
    baseMp: 60,
    maxCount: 30,
    visionBonus: 2,
    detectsStealth: true
  },
  HUSKARLS: {
    kind: "HUSKARLS",
    label: "Huskarls",
    baseMp: 35,
    maxCount: 60,
    visionBonus: 0,
    detectsStealth: false
  },
  AXEMEN: {
    kind: "AXEMEN",
    label: "Axemen",
    baseMp: 35,
    maxCount: 70,
    visionBonus: 0,
    detectsStealth: false
  },
  SHIP_CREW: {
    kind: "SHIP_CREW",
    label: "Ship Crews",
    baseMp: 40,
    maxCount: 40,
    visionBonus: 0,
    detectsStealth: false
  }
};

export const RECRUITABLE_REGIMENT_KINDS = [
  "SPEARMEN",
  "ARCHERS",
  "HUSKARLS",
  "AXEMEN",
  "SHIP_CREW",
  "SCOUTS"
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
  readonly halfTurns: number;
}

export const REGIMENT_RECRUIT_SPECS: Readonly<Record<RecruitableRegimentKind, RegimentRecruitSpec>> = {
  SPEARMEN: {
    regiment: "SPEARMEN",
    buildingKind: "TRAINING_YARD",
    buildingMinTier: 1,
    karls: 20,
    food: 30,
    silver: 40,
    iron: 0,
    halfTurns: 4
  },
  ARCHERS: {
    regiment: "ARCHERS",
    buildingKind: "ARCHERY_RANGE",
    buildingMinTier: 1,
    karls: 15,
    food: 25,
    silver: 60,
    iron: 10,
    halfTurns: 5
  },
  HUSKARLS: {
    regiment: "HUSKARLS",
    buildingKind: "TRAINING_YARD",
    buildingMinTier: 2,
    karls: 15,
    food: 40,
    silver: 120,
    iron: 30,
    halfTurns: 8
  },
  AXEMEN: {
    regiment: "AXEMEN",
    buildingKind: "IRON_MINE",
    buildingMinTier: 1,
    karls: 15,
    food: 25,
    silver: 50,
    iron: 20,
    halfTurns: 5
  },
  SHIP_CREW: {
    regiment: "SHIP_CREW",
    buildingKind: "SHIPYARD",
    buildingMinTier: 1,
    karls: 20,
    food: 30,
    silver: 60,
    iron: 5,
    halfTurns: 5
  },
  SCOUTS: {
    regiment: "SCOUTS",
    buildingKind: null,
    buildingMinTier: 0,
    karls: 10,
    food: 10,
    silver: 25,
    iron: 0,
    halfTurns: 1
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

export interface Commander {
  readonly id: string;
  readonly name: string;
  readonly bonusMp: number;
  readonly bonusVision: number;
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
  readonly expedition?: WarbandExpedition;
}

export type ExpeditionKind = "RAID" | "EXPLORE";

export interface WarbandExpedition {
  readonly kind: ExpeditionKind;
  readonly startedTurn: number;
  readonly targetSettlementId?: string;
}

export function computeWarbandPower(warband: {
  readonly regiments: readonly Pick<Regiment, "count" | "gearTier">[];
}): number {
  let power = 0;
  for (const r of warband.regiments) {
    power += r.count * (100 + r.gearTier * 15);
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
  return tile !== undefined && TERRAIN_SPECS[tile.terrain].hidesUnits;
}

export function computeWarbandObserver(map: HexMap, warband: Warband): ObserverSpec | null {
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
  const clearRange = 1 + regimentVisionBonus + terrainSpec.visionBonus + commanderBonus;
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
  state: GameState,
  map: HexMap,
  factionId: FactionId
): ObserverSpec[] {
  const observers: ObserverSpec[] = [];

  for (const wb of state.warbands) {
    if (wb.factionId !== factionId) continue;
    const obs = computeWarbandObserver(map, wb);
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
