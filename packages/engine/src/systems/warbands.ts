import {
  axialEquals,
  HEX_DIRECTIONS,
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

export const MAX_REGIMENTS_PER_WARBAND = 8;

export type RegimentKind =
  | "HIRD_WARRIORS"
  | "SPEARMEN"
  | "ARCHERS"
  | "SCOUTS"
  | "HUSKARLS";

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
  }
};

export interface Regiment {
  readonly id: string;
  readonly kind: RegimentKind;
  readonly count: number;
  readonly maxCount: number;
  readonly xp: number;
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
}

export function computeWarbandMaxMp(
  regiments: readonly Regiment[],
  commander?: Commander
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
  const bonus = commander ? commander.bonusMp : 0;
  return Math.max(MIN_STEP_COST, slowest + bonus);
}

export function isScoutWarband(warband: Warband): boolean {
  return warband.regiments.some((r) => REGIMENT_SPECS[r.kind].detectsStealth);
}

export function getWarbandMovementMode(warband: Warband): MovementMode {
  return warband.fleetMode === "naval_ocean" ? "amphibious" : "amphibious";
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

  const settlements = state.ownedSettlements[factionId] ?? [];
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

export function validateWarbandMove(
  warbands: readonly Warband[],
  map: HexMap,
  warband: Warband,
  path: readonly AxialCoord[]
): ValidatedMove {
  if (path.length < 2) {
    throw new Error("MOVE_WARBAND path must contain at least start and destination tiles");
  }
  if (!axialEquals(path[0]!, warband.coord)) {
    throw new Error(
      `MOVE_WARBAND path must start at warband coord (${warband.coord.q}, ${warband.coord.r})`
    );
  }

  const destCoord = path[path.length - 1]!;
  for (const other of warbands) {
    if (other.id !== warband.id && axialEquals(other.coord, destCoord)) {
      throw new Error(
        `Destination (${destCoord.q}, ${destCoord.r}) is occupied by warband ${other.id}`
      );
    }
  }

  const mode = getWarbandMovementMode(warband);
  let totalCost = 0;
  let currentTile = map.getTile(path[0]!);
  if (!currentTile) {
    throw new Error(`Invalid starting tile (${path[0]!.q}, ${path[0]!.r})`);
  }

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

    let stepCost = computeStepCost(currentTile, nextTile, dir, mode);
    // Allow ocean-capable fleets to traverse Deep Sea
    if (
      stepCost === null &&
      warband.fleetMode === "naval_ocean" &&
      isWaterTerrain(currentTile.terrain) &&
      isWaterTerrain(nextTile.terrain)
    ) {
      stepCost = TERRAIN_SPECS[nextTile.terrain].navalMoveCost;
    }

    if (stepCost === null) {
      throw new Error(
        `Impassable step from (${currentTile.q}, ${currentTile.r}) to (${nextTile.q}, ${nextTile.r})`
      );
    }

    totalCost += stepCost;
    currentTile = nextTile;
  }

  if (totalCost > warband.remainingMp) {
    throw new Error(
      `Insufficient MP for warband ${warband.id}: need ${totalCost}, have ${warband.remainingMp}`
    );
  }

  return {
    totalCost,
    destination: currentTile,
    embarked: !isLandPassable(currentTile) && isWaterTerrain(currentTile.terrain)
  };
}

export function findAdjacentSpawnTile(
  map: HexMap,
  origin: AxialCoord,
  occupied: readonly AxialCoord[]
): AxialCoord {
  const isOccupied = (c: AxialCoord): boolean => occupied.some((o) => axialEquals(o, c));

  // Prefer clear lowland terrain first, then any passable land tile
  const originIdx = map.getTileIndex(origin.q, origin.r);
  if (originIdx !== -1) {
    for (let pass = 0; pass < 2; pass++) {
      for (let d = 0; d < 6; d++) {
        const nIdx = map.getNeighborIndex(originIdx, d as HexDirection);
        if (nIdx === -1) continue;
        const tile = map.tiles[nIdx]!;
        if (!isLandPassable(tile) || isOccupied(tile)) continue;
        if (pass === 0 && tile.terrain !== "FARMLAND" && tile.terrain !== "LIGHT_FOREST") {
          continue;
        }
        return { q: tile.q, r: tile.r };
      }
    }
  }
  return { q: origin.q, r: origin.r };
}
