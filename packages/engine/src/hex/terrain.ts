import { hasRiverOnEdge, oppositeDirection, type HexDirection } from "./coords.js";
import type { ElevationTier, MapTile } from "../maps/schema.js";

export const TERRAIN_TYPES = [
  "DEEP_SEA",
  "COAST",
  "FARMLAND",
  "LIGHT_FOREST",
  "DENSE_FOREST",
  "HILLS",
  "MOUNTAINS",
  "TUNDRA",
  "SETTLEMENT"
] as const;

export type TerrainType = (typeof TERRAIN_TYPES)[number];

export type VisibilityEffect =
  | "clear"
  | "normal"
  | "blocks_los_and_hides"
  | "vision_plus_1"
  | "blocks_los"
  | "clear_watchtower";

export type MovementMode =
  | "land"
  | "naval_shallow"
  | "naval_ocean"
  | "amphibious"
  | "amphibious_ocean";

/** Fixed-point movement cost scale: 1.0 MP = 10 integer units. */
export const MOVE_COST_SCALE = 10;
export const MIN_STEP_COST = 10;
export const RIVER_CROSSING_COST = 10;
export const ELEVATION_CLIMB_COST = 5;
export const EMBARK_COST = 10;

export interface TerrainSpec {
  readonly id: TerrainType;
  readonly label: string;
  readonly landMoveCost: number | null;
  readonly navalMoveCost: number | null;
  readonly oceanOnly: boolean;
  readonly requiresPass: boolean;
  readonly defenseBonusPct: number;
  readonly visibilityEffect: VisibilityEffect;
  readonly blocksLos: boolean;
  readonly hidesUnits: boolean;
  readonly visionBonus: number;
  readonly primaryYield: readonly string[];
  readonly validElevations: readonly ElevationTier[];
}

export const TERRAIN_SPECS: Readonly<Record<TerrainType, TerrainSpec>> = {
  DEEP_SEA: {
    id: "DEEP_SEA",
    label: "Deep Sea",
    landMoveCost: null,
    navalMoveCost: 10,
    oceanOnly: true,
    requiresPass: false,
    defenseBonusPct: 0,
    visibilityEffect: "clear",
    blocksLos: false,
    hidesUnits: false,
    visionBonus: 0,
    primaryYield: ["Fish", "Trade Lane"],
    validElevations: [0]
  },
  COAST: {
    id: "COAST",
    label: "Coast / Fjord",
    landMoveCost: null,
    navalMoveCost: 10,
    oceanOnly: false,
    requiresPass: false,
    defenseBonusPct: -10,
    visibilityEffect: "clear",
    blocksLos: false,
    hidesUnits: false,
    visionBonus: 0,
    primaryYield: ["Fish", "Harbor"],
    validElevations: [0]
  },
  FARMLAND: {
    id: "FARMLAND",
    label: "Farmland / Meadow",
    landMoveCost: 10,
    navalMoveCost: null,
    oceanOnly: false,
    requiresPass: false,
    defenseBonusPct: 0,
    visibilityEffect: "clear",
    blocksLos: false,
    hidesUnits: false,
    visionBonus: 0,
    primaryYield: ["Food (Grain/Livestock)"],
    validElevations: [1]
  },
  LIGHT_FOREST: {
    id: "LIGHT_FOREST",
    label: "Light Forest",
    landMoveCost: 15,
    navalMoveCost: null,
    oceanOnly: false,
    requiresPass: false,
    defenseBonusPct: 15,
    visibilityEffect: "normal",
    blocksLos: false,
    hidesUnits: false,
    visionBonus: 0,
    primaryYield: ["Timber", "Game"],
    validElevations: [1]
  },
  DENSE_FOREST: {
    id: "DENSE_FOREST",
    label: "Dense Forest",
    landMoveCost: 20,
    navalMoveCost: null,
    oceanOnly: false,
    requiresPass: false,
    defenseBonusPct: 25,
    visibilityEffect: "blocks_los_and_hides",
    blocksLos: true,
    hidesUnits: true,
    visionBonus: 0,
    primaryYield: ["Timber", "Furs"],
    validElevations: [1]
  },
  HILLS: {
    id: "HILLS",
    label: "Hills",
    landMoveCost: 20,
    navalMoveCost: null,
    oceanOnly: false,
    requiresPass: false,
    defenseBonusPct: 25,
    visibilityEffect: "vision_plus_1",
    blocksLos: false,
    hidesUnits: false,
    visionBonus: 1,
    primaryYield: ["Ore", "Stone"],
    validElevations: [2]
  },
  MOUNTAINS: {
    id: "MOUNTAINS",
    label: "Mountains",
    landMoveCost: 30,
    navalMoveCost: null,
    oceanOnly: false,
    requiresPass: true,
    defenseBonusPct: 40,
    visibilityEffect: "blocks_los",
    blocksLos: true,
    hidesUnits: false,
    visionBonus: 0,
    primaryYield: ["Iron", "Silver"],
    validElevations: [3]
  },
  TUNDRA: {
    id: "TUNDRA",
    label: "Tundra / Bog",
    landMoveCost: 20,
    navalMoveCost: null,
    oceanOnly: false,
    requiresPass: false,
    defenseBonusPct: 10,
    visibilityEffect: "normal",
    blocksLos: false,
    hidesUnits: false,
    visionBonus: 0,
    primaryYield: ["Peat", "Furs"],
    validElevations: [1]
  },
  SETTLEMENT: {
    id: "SETTLEMENT",
    label: "Settlement / Hold",
    landMoveCost: 10,
    navalMoveCost: null,
    oceanOnly: false,
    requiresPass: false,
    defenseBonusPct: 20,
    visibilityEffect: "clear_watchtower",
    blocksLos: false,
    hidesUnits: false,
    visionBonus: 1,
    primaryYield: ["Hub"],
    validElevations: [1]
  }
};

export function roadStepCost(cost: number): number {
  return Math.ceil(cost / 2);
}

export function isLandPassable(tile: MapTile): boolean {
  const spec = TERRAIN_SPECS[tile.terrain];
  if (spec.landMoveCost === null) {
    return false;
  }
  if (spec.requiresPass && tile.isPass !== true) {
    return false;
  }
  return true;
}

export function isWaterTerrain(terrain: TerrainType): boolean {
  return terrain === "DEEP_SEA" || terrain === "COAST";
}

export function isTileValidForMode(tile: MapTile, mode: MovementMode): boolean {
  switch (mode) {
    case "land":
      return isLandPassable(tile);
    case "naval_shallow":
      return tile.terrain === "COAST" || (tile.terrain === "SETTLEMENT" && tile.hasHarbor === true);
    case "naval_ocean":
      return (
        tile.terrain === "DEEP_SEA" ||
        tile.terrain === "COAST" ||
        (tile.terrain === "SETTLEMENT" && tile.hasHarbor === true)
      );
    case "amphibious":
      return isLandPassable(tile) || tile.terrain === "COAST";
    case "amphibious_ocean":
      return isLandPassable(tile) || tile.terrain === "COAST" || tile.terrain === "DEEP_SEA";
  }
}

export function computeStepCost(
  from: MapTile,
  to: MapTile,
  dir: HexDirection,
  mode: MovementMode
): number | null {
  switch (mode) {
    case "land": {
      if (!isLandPassable(from) || !isLandPassable(to)) {
        return null;
      }
      const spec = TERRAIN_SPECS[to.terrain];
      let cost = spec.landMoveCost!;
      if (
        hasRiverOnEdge(from.riverEdges, dir) ||
        hasRiverOnEdge(to.riverEdges, oppositeDirection(dir))
      ) {
        cost += RIVER_CROSSING_COST;
      }
      if (to.elevation > from.elevation) {
        cost += (to.elevation - from.elevation) * ELEVATION_CLIMB_COST;
      }
      return from.hasRoad === true && to.hasRoad === true ? roadStepCost(cost) : cost;
    }

    case "naval_shallow": {
      if (!isTileValidForMode(from, mode) || !isTileValidForMode(to, mode)) {
        return null;
      }
      if (from.terrain === "SETTLEMENT" && to.terrain === "SETTLEMENT") {
        return null;
      }
      return TERRAIN_SPECS.COAST.navalMoveCost!;
    }

    case "naval_ocean": {
      if (!isTileValidForMode(from, mode) || !isTileValidForMode(to, mode)) {
        return null;
      }
      if (from.terrain === "SETTLEMENT" && to.terrain === "SETTLEMENT") {
        return null;
      }
      const spec = TERRAIN_SPECS[to.terrain];
      return spec.navalMoveCost ?? TERRAIN_SPECS.COAST.navalMoveCost!;
    }

    case "amphibious": {
      const fromLand = isLandPassable(from);
      const toLand = isLandPassable(to);
      if (fromLand && toLand) {
        return computeStepCost(from, to, dir, "land");
      }
      if (from.terrain === "COAST" && to.terrain === "COAST") {
        return TERRAIN_SPECS.COAST.navalMoveCost!;
      }
      if (fromLand && to.terrain === "COAST") {
        return EMBARK_COST;
      }
      if (from.terrain === "COAST" && toLand) {
        const toSpec = TERRAIN_SPECS[to.terrain];
        return toSpec.landMoveCost! + Math.max(0, to.elevation - 1) * ELEVATION_CLIMB_COST;
      }
      return null;
    }

    case "amphibious_ocean": {
      const fromLand = isLandPassable(from);
      const toLand = isLandPassable(to);
      if (fromLand && toLand) {
        return computeStepCost(from, to, dir, "land");
      }
      if (isWaterTerrain(from.terrain) && isWaterTerrain(to.terrain)) {
        return TERRAIN_SPECS[to.terrain].navalMoveCost!;
      }
      if (fromLand && to.terrain === "COAST") {
        return EMBARK_COST;
      }
      if (from.terrain === "COAST" && toLand) {
        const toSpec = TERRAIN_SPECS[to.terrain];
        return toSpec.landMoveCost! + Math.max(0, to.elevation - 1) * ELEVATION_CLIMB_COST;
      }
      return null;
    }
  }
}
