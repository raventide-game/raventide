import type { AxialCoord } from "../hex/coords.js";
import type { MapTile } from "../maps/schema.js";
import type { FactionId, FactionState, Season, TurnEvent } from "../state/types.js";
import type { Warband } from "./warbands.js";

export interface ResourceBundle {
  readonly timber: number;
  readonly iron: number;
  readonly stone: number;
  readonly silver: number;
}

export type FactionTreasury = ResourceBundle;

export const INITIAL_FACTION_TREASURY: FactionTreasury = {
  timber: 140,
  iron: 45,
  stone: 60,
  silver: 180
};

export type HallTier = 1 | 2 | 3 | 4 | 5;

export interface HallTierSpec {
  readonly tier: HallTier;
  readonly label: string;
  readonly capitalSlots: number;
  readonly colonySlots: number;
  readonly popCap: number;
  readonly granaryCap: number;
  readonly garrisonCap: number;
  readonly defenseBonusPct: number;
  readonly upgradeCost: ResourceBundle;
  readonly buildTurns: number;
}

export const HALL_TIER_SPECS: Readonly<Record<HallTier, HallTierSpec>> = {
  1: {
    tier: 1,
    label: "Longhouse",
    capitalSlots: 4,
    colonySlots: 2,
    popCap: 240,
    granaryCap: 220,
    garrisonCap: 60,
    defenseBonusPct: 20,
    upgradeCost: { timber: 0, iron: 0, stone: 0, silver: 0 },
    buildTurns: 0
  },
  2: {
    tier: 2,
    label: "Palisaded Village",
    capitalSlots: 5,
    colonySlots: 3,
    popCap: 380,
    granaryCap: 340,
    garrisonCap: 120,
    defenseBonusPct: 30,
    upgradeCost: { timber: 90, iron: 15, stone: 30, silver: 110 },
    buildTurns: 2
  },
  3: {
    tier: 3,
    label: "Ringfort",
    capitalSlots: 6,
    colonySlots: 3,
    popCap: 560,
    granaryCap: 500,
    garrisonCap: 200,
    defenseBonusPct: 40,
    upgradeCost: { timber: 140, iron: 35, stone: 80, silver: 200 },
    buildTurns: 2
  },
  4: {
    tier: 4,
    label: "Jarl's Hold",
    capitalSlots: 7,
    colonySlots: 4,
    popCap: 820,
    granaryCap: 700,
    garrisonCap: 300,
    defenseBonusPct: 50,
    upgradeCost: { timber: 200, iron: 65, stone: 140, silver: 320 },
    buildTurns: 3
  },
  5: {
    tier: 5,
    label: "Royal Thingstead",
    capitalSlots: 8,
    colonySlots: 4,
    popCap: 1150,
    granaryCap: 960,
    garrisonCap: 420,
    defenseBonusPct: 60,
    upgradeCost: { timber: 280, iron: 100, stone: 220, silver: 480 },
    buildTurns: 3
  }
};

export const BUILDING_KINDS = [
  "FARMSTEAD",
  "GRANARY",
  "WHARF",
  "LUMBER_CAMP",
  "IRON_MINE",
  "TRADING_POST",
  "TRAINING_YARD",
  "PALISADE",
  "RUNESTONE",
  "SHRINE",
  "THRALL_QUARTERS",
  "THING_ASSEMBLY"
] as const;

export type BuildingKind = (typeof BUILDING_KINDS)[number];

export interface BuildingTierSpec {
  readonly tier: number;
  readonly label: string;
  readonly cost: ResourceBundle;
  readonly buildTurns: number;
  readonly cropFood: number;
  readonly fishingFood: number;
  readonly granaryCapBonus: number;
  readonly timber: number;
  readonly iron: number;
  readonly stone: number;
  readonly silver: number;
  readonly renown: number;
  readonly cohesionBonus: number;
  readonly defenseBonusPct: number;
  readonly thrallOutputBonusPct: number;
  readonly revoltRiskDelta: number;
}

export interface BuildingChainSpec {
  readonly kind: BuildingKind;
  readonly category: "Food" | "Goods" | "Trade" | "Military" | "Culture";
  readonly requiresHarbor: boolean;
  readonly tiers: readonly BuildingTierSpec[];
}

export const BUILDING_SPECS: Readonly<Record<BuildingKind, BuildingChainSpec>> = {
  FARMSTEAD: {
    kind: "FARMSTEAD",
    category: "Food",
    requiresHarbor: false,
    tiers: [
      {
        tier: 1,
        label: "Farmstead",
        cost: { timber: 45, iron: 5, stone: 10, silver: 55 },
        buildTurns: 1,
        cropFood: 42,
        fishingFood: 0,
        granaryCapBonus: 0,
        timber: 0,
        iron: 0,
        stone: 0,
        silver: 6,
        renown: 0,
        cohesionBonus: 2,
        defenseBonusPct: 0,
        thrallOutputBonusPct: 0,
        revoltRiskDelta: 0
      },
      {
        tier: 2,
        label: "Rich Estates",
        cost: { timber: 80, iron: 15, stone: 30, silver: 110 },
        buildTurns: 2,
        cropFood: 78,
        fishingFood: 0,
        granaryCapBonus: 40,
        timber: 0,
        iron: 0,
        stone: 0,
        silver: 14,
        renown: 1,
        cohesionBonus: 4,
        defenseBonusPct: 0,
        thrallOutputBonusPct: 0,
        revoltRiskDelta: 0
      }
    ]
  },
  GRANARY: {
    kind: "GRANARY",
    category: "Food",
    requiresHarbor: false,
    tiers: [
      {
        tier: 1,
        label: "Timber Granary",
        cost: { timber: 50, iron: 0, stone: 15, silver: 45 },
        buildTurns: 1,
        cropFood: 8,
        fishingFood: 0,
        granaryCapBonus: 160,
        timber: 0,
        iron: 0,
        stone: 0,
        silver: 0,
        renown: 0,
        cohesionBonus: 3,
        defenseBonusPct: 0,
        thrallOutputBonusPct: 0,
        revoltRiskDelta: 0
      },
      {
        tier: 2,
        label: "Stone Food Vault",
        cost: { timber: 65, iron: 10, stone: 55, silver: 95 },
        buildTurns: 2,
        cropFood: 16,
        fishingFood: 0,
        granaryCapBonus: 340,
        timber: 0,
        iron: 0,
        stone: 0,
        silver: 0,
        renown: 0,
        cohesionBonus: 6,
        defenseBonusPct: 0,
        thrallOutputBonusPct: 0,
        revoltRiskDelta: 0
      }
    ]
  },
  WHARF: {
    kind: "WHARF",
    category: "Food",
    requiresHarbor: true,
    tiers: [
      {
        tier: 1,
        label: "Fishing Wharf",
        cost: { timber: 55, iron: 5, stone: 10, silver: 60 },
        buildTurns: 1,
        cropFood: 0,
        fishingFood: 28,
        granaryCapBonus: 30,
        timber: 0,
        iron: 0,
        stone: 0,
        silver: 18,
        renown: 0,
        cohesionBonus: 2,
        defenseBonusPct: 0,
        thrallOutputBonusPct: 0,
        revoltRiskDelta: 0
      },
      {
        tier: 2,
        label: "Trade Harbor",
        cost: { timber: 95, iron: 15, stone: 40, silver: 130 },
        buildTurns: 2,
        cropFood: 0,
        fishingFood: 48,
        granaryCapBonus: 60,
        timber: 0,
        iron: 0,
        stone: 0,
        silver: 40,
        renown: 2,
        cohesionBonus: 4,
        defenseBonusPct: 0,
        thrallOutputBonusPct: 0,
        revoltRiskDelta: 0
      }
    ]
  },
  LUMBER_CAMP: {
    kind: "LUMBER_CAMP",
    category: "Goods",
    requiresHarbor: false,
    tiers: [
      {
        tier: 1,
        label: "Lumber Camp",
        cost: { timber: 35, iron: 5, stone: 5, silver: 45 },
        buildTurns: 1,
        cropFood: 0,
        fishingFood: 0,
        granaryCapBonus: 0,
        timber: 26,
        iron: 0,
        stone: 0,
        silver: 4,
        renown: 0,
        cohesionBonus: 0,
        defenseBonusPct: 0,
        thrallOutputBonusPct: 0,
        revoltRiskDelta: 0
      },
      {
        tier: 2,
        label: "Timber Mill",
        cost: { timber: 70, iron: 15, stone: 25, silver: 90 },
        buildTurns: 2,
        cropFood: 0,
        fishingFood: 0,
        granaryCapBonus: 0,
        timber: 48,
        iron: 0,
        stone: 0,
        silver: 10,
        renown: 0,
        cohesionBonus: 0,
        defenseBonusPct: 0,
        thrallOutputBonusPct: 0,
        revoltRiskDelta: 0
      }
    ]
  },
  IRON_MINE: {
    kind: "IRON_MINE",
    category: "Goods",
    requiresHarbor: false,
    tiers: [
      {
        tier: 1,
        label: "Bog Iron Pit",
        cost: { timber: 50, iron: 0, stone: 15, silver: 65 },
        buildTurns: 1,
        cropFood: 0,
        fishingFood: 0,
        granaryCapBonus: 0,
        timber: 0,
        iron: 14,
        stone: 12,
        silver: 6,
        renown: 0,
        cohesionBonus: 0,
        defenseBonusPct: 0,
        thrallOutputBonusPct: 0,
        revoltRiskDelta: 0
      },
      {
        tier: 2,
        label: "Deep Iron Mine",
        cost: { timber: 85, iron: 15, stone: 40, silver: 125 },
        buildTurns: 2,
        cropFood: 0,
        fishingFood: 0,
        granaryCapBonus: 0,
        timber: 0,
        iron: 28,
        stone: 24,
        silver: 14,
        renown: 1,
        cohesionBonus: 0,
        defenseBonusPct: 0,
        thrallOutputBonusPct: 0,
        revoltRiskDelta: 0
      }
    ]
  },
  TRADING_POST: {
    kind: "TRADING_POST",
    category: "Trade",
    requiresHarbor: false,
    tiers: [
      {
        tier: 1,
        label: "Trading Post",
        cost: { timber: 50, iron: 5, stone: 15, silver: 60 },
        buildTurns: 1,
        cropFood: 0,
        fishingFood: 0,
        granaryCapBonus: 0,
        timber: 0,
        iron: 0,
        stone: 0,
        silver: 32,
        renown: 1,
        cohesionBonus: 2,
        defenseBonusPct: 0,
        thrallOutputBonusPct: 0,
        revoltRiskDelta: 0
      },
      {
        tier: 2,
        label: "Merchant Guild",
        cost: { timber: 85, iron: 15, stone: 40, silver: 130 },
        buildTurns: 2,
        cropFood: 0,
        fishingFood: 0,
        granaryCapBonus: 0,
        timber: 0,
        iron: 0,
        stone: 0,
        silver: 64,
        renown: 3,
        cohesionBonus: 4,
        defenseBonusPct: 0,
        thrallOutputBonusPct: 0,
        revoltRiskDelta: 0
      }
    ]
  },
  TRAINING_YARD: {
    kind: "TRAINING_YARD",
    category: "Military",
    requiresHarbor: false,
    tiers: [
      {
        tier: 1,
        label: "Training Yard",
        cost: { timber: 55, iron: 15, stone: 15, silver: 70 },
        buildTurns: 1,
        cropFood: 0,
        fishingFood: 0,
        granaryCapBonus: 0,
        timber: 0,
        iron: 0,
        stone: 0,
        silver: -6,
        renown: 2,
        cohesionBonus: 3,
        defenseBonusPct: 5,
        thrallOutputBonusPct: 0,
        revoltRiskDelta: -3
      },
      {
        tier: 2,
        label: "Huskarl Mead Hall",
        cost: { timber: 95, iron: 30, stone: 45, silver: 145 },
        buildTurns: 2,
        cropFood: 0,
        fishingFood: 0,
        granaryCapBonus: 0,
        timber: 0,
        iron: 0,
        stone: 0,
        silver: -12,
        renown: 5,
        cohesionBonus: 6,
        defenseBonusPct: 12,
        thrallOutputBonusPct: 0,
        revoltRiskDelta: -6
      }
    ]
  },
  PALISADE: {
    kind: "PALISADE",
    category: "Military",
    requiresHarbor: false,
    tiers: [
      {
        tier: 1,
        label: "Timber Palisade",
        cost: { timber: 65, iron: 5, stone: 20, silver: 55 },
        buildTurns: 1,
        cropFood: 0,
        fishingFood: 0,
        granaryCapBonus: 0,
        timber: 0,
        iron: 0,
        stone: 0,
        silver: 0,
        renown: 1,
        cohesionBonus: 4,
        defenseBonusPct: 12,
        thrallOutputBonusPct: 0,
        revoltRiskDelta: -2
      },
      {
        tier: 2,
        label: "Stone Rampart",
        cost: { timber: 75, iron: 20, stone: 85, silver: 130 },
        buildTurns: 2,
        cropFood: 0,
        fishingFood: 0,
        granaryCapBonus: 0,
        timber: 0,
        iron: 0,
        stone: 0,
        silver: 0,
        renown: 3,
        cohesionBonus: 8,
        defenseBonusPct: 26,
        thrallOutputBonusPct: 0,
        revoltRiskDelta: -4
      }
    ]
  },
  RUNESTONE: {
    kind: "RUNESTONE",
    category: "Culture",
    requiresHarbor: false,
    tiers: [
      {
        tier: 1,
        label: "Runestone",
        cost: { timber: 25, iron: 5, stone: 35, silver: 55 },
        buildTurns: 1,
        cropFood: 0,
        fishingFood: 0,
        granaryCapBonus: 0,
        timber: 0,
        iron: 0,
        stone: 0,
        silver: 0,
        renown: 4,
        cohesionBonus: 4,
        defenseBonusPct: 0,
        thrallOutputBonusPct: 0,
        revoltRiskDelta: 0
      },
      {
        tier: 2,
        label: "Skald Hall",
        cost: { timber: 70, iron: 10, stone: 50, silver: 120 },
        buildTurns: 2,
        cropFood: 0,
        fishingFood: 0,
        granaryCapBonus: 0,
        timber: 0,
        iron: 0,
        stone: 0,
        silver: 0,
        renown: 10,
        cohesionBonus: 8,
        defenseBonusPct: 0,
        thrallOutputBonusPct: 0,
        revoltRiskDelta: 0
      }
    ]
  },
  SHRINE: {
    kind: "SHRINE",
    category: "Culture",
    requiresHarbor: false,
    tiers: [
      {
        tier: 1,
        label: "Norse Hof",
        cost: { timber: 55, iron: 5, stone: 30, silver: 65 },
        buildTurns: 1,
        cropFood: 0,
        fishingFood: 0,
        granaryCapBonus: 0,
        timber: 0,
        iron: 0,
        stone: 0,
        silver: 0,
        renown: 3,
        cohesionBonus: 8,
        defenseBonusPct: 0,
        thrallOutputBonusPct: 0,
        revoltRiskDelta: -2
      }
    ]
  },
  THRALL_QUARTERS: {
    kind: "THRALL_QUARTERS",
    category: "Goods",
    requiresHarbor: false,
    tiers: [
      {
        tier: 1,
        label: "Thrall Quarters",
        cost: { timber: 45, iron: 10, stone: 10, silver: 40 },
        buildTurns: 1,
        cropFood: 14,
        fishingFood: 0,
        granaryCapBonus: 0,
        timber: 12,
        iron: 6,
        stone: 6,
        silver: 8,
        renown: 0,
        cohesionBonus: -5,
        defenseBonusPct: 0,
        thrallOutputBonusPct: 25,
        revoltRiskDelta: 8
      }
    ]
  },
  THING_ASSEMBLY: {
    kind: "THING_ASSEMBLY",
    category: "Culture",
    requiresHarbor: false,
    tiers: [
      {
        tier: 1,
        label: "Thing Assembly",
        cost: { timber: 60, iron: 5, stone: 40, silver: 80 },
        buildTurns: 1,
        cropFood: 0,
        fishingFood: 0,
        granaryCapBonus: 0,
        timber: 0,
        iron: 0,
        stone: 0,
        silver: 6,
        renown: 3,
        cohesionBonus: 12,
        defenseBonusPct: 0,
        thrallOutputBonusPct: 0,
        revoltRiskDelta: -5
      }
    ]
  }
};

export interface SettlementBuilding {
  readonly kind: BuildingKind;
  readonly tier: number;
}

export interface ActiveConstruction {
  readonly action: "UPGRADE_HALL" | "BUILD" | "UPGRADE_BUILDING";
  readonly buildingKind?: BuildingKind;
  readonly targetTier: number;
  readonly turnsRemaining: number;
  readonly costPaid: ResourceBundle;
}

export interface Settlement {
  readonly id: string;
  readonly factionId: FactionId;
  readonly name: string;
  readonly coord: AxialCoord;
  readonly isCapital: boolean;
  readonly hasHarbor: boolean;
  readonly hallTier: HallTier;
  readonly food: number;
  readonly karls: number;
  readonly thralls: number;
  readonly refugees: number;
  readonly cohesion: number;
  readonly buildings: readonly SettlementBuilding[];
  readonly activeConstruction: ActiveConstruction | null;
  readonly garrisonCasualties: number;
  readonly lastAssaultedTurn: number;
  readonly lastSalliedTurn: number;
}

export interface SeasonModifier {
  readonly season: Season;
  readonly label: string;
  readonly cropYieldPct: number;
  readonly tradeSilverPct: number;
  readonly foodBurnPct: number;
  readonly mpDelta: number;
  readonly winterAttritionPct: number;
}

export const SEASON_MODIFIERS: Readonly<Record<Season, SeasonModifier>> = {
  Spring: {
    season: "Spring",
    label: "Planting & Thaw",
    cropYieldPct: 100,
    tradeSilverPct: 100,
    foodBurnPct: 100,
    mpDelta: 0,
    winterAttritionPct: 0
  },
  Summer: {
    season: "Summer",
    label: "Raiding & Trade (+1 MP, +30% Silver)",
    cropYieldPct: 105,
    tradeSilverPct: 130,
    foodBurnPct: 100,
    mpDelta: 10,
    winterAttritionPct: 0
  },
  Autumn: {
    season: "Autumn",
    label: "Harvest (+60% Crops)",
    cropYieldPct: 160,
    tradeSilverPct: 105,
    foodBurnPct: 100,
    mpDelta: 0,
    winterAttritionPct: 0
  },
  Winter: {
    season: "Winter",
    label: "Harsh Winter (+50% Food Burn, -1 MP, Attrition)",
    cropYieldPct: 20,
    tradeSilverPct: 75,
    foodBurnPct: 150,
    mpDelta: -10,
    winterAttritionPct: 5
  }
};

export interface SettlementCapacity {
  readonly maxSlots: number;
  readonly popCap: number;
  readonly granaryCap: number;
  readonly garrisonCap: number;
  readonly defenseBonusPct: number;
}

export function computeSettlementCapacity(settlement: Settlement): SettlementCapacity {
  const hall = HALL_TIER_SPECS[settlement.hallTier];
  let granaryCap = hall.granaryCap;
  let defenseBonusPct = hall.defenseBonusPct;

  for (const b of settlement.buildings) {
    const spec = BUILDING_SPECS[b.kind].tiers[b.tier - 1];
    if (!spec) continue;
    granaryCap += spec.granaryCapBonus;
    defenseBonusPct += spec.defenseBonusPct;
  }

  return {
    maxSlots: settlement.isCapital ? hall.capitalSlots : hall.colonySlots,
    popCap: hall.popCap,
    granaryCap,
    garrisonCap: hall.garrisonCap,
    defenseBonusPct
  };
}

export function computeSlaveRevoltRiskPct(settlement: Settlement): number {
  const totalBase = Math.max(1, settlement.karls + settlement.thralls);
  const thrallSharePct = Math.floor((settlement.thralls * 100) / totalBase);
  let buildingDelta = 0;
  for (const b of settlement.buildings) {
    const spec = BUILDING_SPECS[b.kind].tiers[b.tier - 1];
    if (spec) buildingDelta += spec.revoltRiskDelta;
  }
  const excess = Math.max(0, thrallSharePct - 20);
  // Non-linear quadratic escalation above 20% thrall share
  const baseRisk = Math.floor((excess * excess) / 32);
  const lowCohesionPenalty = settlement.cohesion < 40 ? Math.floor((40 - settlement.cohesion) / 2) : 0;
  if (settlement.thralls === 0) {
    return 0;
  }
  return Math.max(0, Math.min(100, baseRisk + lowCohesionPenalty + buildingDelta));
}

export interface SiegeYieldModifier {
  readonly foodDrain: number;
  readonly workerOutputPenaltyPct: number;
}

export interface SettlementYieldPreview {
  readonly foodProduced: number;
  readonly foodConsumed: number;
  readonly netFood: number;
  readonly timber: number;
  readonly iron: number;
  readonly stone: number;
  readonly silver: number;
  readonly renown: number;
  readonly cohesionTarget: number;
  readonly slaveRevoltRiskPct: number;
}

export function computeSettlementYield(
  settlement: Settlement,
  season: Season,
  siegeModifier: SiegeYieldModifier | null = null
): SettlementYieldPreview {
  const mod = SEASON_MODIFIERS[season];
  let cropBase = 24 + Math.floor(settlement.karls / 8);
  let fishBase = settlement.hasHarbor ? 14 : 0;
  let timber = 14 + Math.floor(settlement.karls / 18);
  let iron = 4;
  let stone = 6;
  let silver = 18 + Math.floor(settlement.karls / 6);
  let renown = settlement.hallTier >= 2 ? settlement.hallTier - 1 : 0;
  let cohesionBonus = 0;
  let thrallBonusPct = 100;

  for (const b of settlement.buildings) {
    const spec = BUILDING_SPECS[b.kind].tiers[b.tier - 1];
    if (!spec) continue;
    cropBase += spec.cropFood;
    fishBase += spec.fishingFood;
    timber += spec.timber;
    iron += spec.iron;
    stone += spec.stone;
    silver += spec.silver;
    renown += spec.renown;
    cohesionBonus += spec.cohesionBonus;
    thrallBonusPct += spec.thrallOutputBonusPct;
  }

  // Thralls contribute strong raw food/timber output at low food upkeep
  const thrallCrop = Math.floor((settlement.thralls * 3 * thrallBonusPct) / 1000);
  const thrallTimber = Math.floor((settlement.thralls * 2 * thrallBonusPct) / 1000);

  let foodProduced =
    Math.floor(((cropBase + thrallCrop) * mod.cropYieldPct) / 100) + fishBase;
  const baseBurn =
    Math.ceil(settlement.karls / 10) +
    Math.ceil(settlement.thralls / 20) +
    Math.ceil(settlement.refugees / 10) +
    4;
  let foodConsumed = Math.ceil((baseBurn * mod.foodBurnPct) / 100);
  let netFood = foodProduced - foodConsumed;

  let adjustedSilver = Math.max(0, Math.floor((silver * mod.tradeSilverPct) / 100));
  let adjustedTimber = Math.max(0, timber + thrallTimber);
  let adjustedIron = Math.max(0, iron);
  let adjustedStone = Math.max(0, stone);

  if (siegeModifier) {
    foodProduced = 0;
    foodConsumed = Math.max(0, siegeModifier.foodDrain);
    netFood = -foodConsumed;
    const workerMult = Math.max(0, 100 - Math.min(100, siegeModifier.workerOutputPenaltyPct));
    adjustedTimber = Math.floor((adjustedTimber * workerMult) / 100);
    adjustedIron = Math.floor((adjustedIron * workerMult) / 100);
    adjustedStone = Math.floor((adjustedStone * workerMult) / 100);
    adjustedSilver = Math.floor((adjustedSilver * workerMult) / 100);
  }

  const totalPop = Math.max(1, settlement.karls + settlement.thralls + settlement.refugees);
  const culturalTension = Math.floor((settlement.refugees * 30) / totalPop);
  const slaveRisk = computeSlaveRevoltRiskPct(settlement);
  const cohesionTarget = Math.max(
    0,
    Math.min(100, 68 + cohesionBonus - culturalTension - Math.floor(slaveRisk / 3))
  );

  return {
    foodProduced,
    foodConsumed,
    netFood,
    timber: adjustedTimber,
    iron: adjustedIron,
    stone: adjustedStone,
    silver: adjustedSilver,
    renown: Math.max(0, renown),
    cohesionTarget,
    slaveRevoltRiskPct: slaveRisk
  };
}

export function createStartingSettlement(
  factionId: FactionId,
  name: string,
  tile: MapTile,
  isCapital: boolean
): Settlement {
  return {
    id: `${factionId}-hold-${tile.q}_${tile.r}`,
    factionId,
    name,
    coord: { q: tile.q, r: tile.r },
    isCapital,
    hasHarbor: tile.hasHarbor === true,
    hallTier: 1,
    food: 130,
    karls: 110,
    thralls: 18,
    refugees: 0,
    cohesion: 74,
    buildings: [],
    activeConstruction: null,
    garrisonCasualties: 0,
    lastAssaultedTurn: 0,
    lastSalliedTurn: 0
  };
}

export function canAfford(treasury: FactionTreasury, cost: ResourceBundle): boolean {
  return (
    treasury.timber >= cost.timber &&
    treasury.iron >= cost.iron &&
    treasury.stone >= cost.stone &&
    treasury.silver >= cost.silver
  );
}

export function computeSeasonalWarbandMaxMp(
  warband: Pick<Warband, "maxMp">,
  season: Season
): number {
  return Math.max(20, warband.maxMp + SEASON_MODIFIERS[season].mpDelta);
}

function assertSafeInt(val: number, label: string): number {
  if (!Number.isSafeInteger(val)) {
    throw new RangeError(`${label} overflow: ${val}`);
  }
  return val;
}

function subtractResources(treasury: FactionTreasury, cost: ResourceBundle): FactionTreasury {
  return {
    timber: assertSafeInt(treasury.timber - cost.timber, "treasury.timber"),
    iron: assertSafeInt(treasury.iron - cost.iron, "treasury.iron"),
    stone: assertSafeInt(treasury.stone - cost.stone, "treasury.stone"),
    silver: assertSafeInt(treasury.silver - cost.silver, "treasury.silver")
  };
}

function addResources(treasury: FactionTreasury, delta: ResourceBundle): FactionTreasury {
  return {
    timber: assertSafeInt(treasury.timber + delta.timber, "treasury.timber"),
    iron: assertSafeInt(treasury.iron + delta.iron, "treasury.iron"),
    stone: assertSafeInt(treasury.stone + delta.stone, "treasury.stone"),
    silver: assertSafeInt(treasury.silver + delta.silver, "treasury.silver")
  };
}

export function startSettlementConstruction(
  faction: FactionState,
  settlement: Settlement,
  action: "UPGRADE_HALL" | "BUILD" | "UPGRADE_BUILDING",
  buildingKind?: BuildingKind
): { faction: FactionState; settlement: Settlement; label: string } {
  if (settlement.factionId !== faction.id) {
    throw new Error(`Faction ${faction.id} does not own settlement ${settlement.id}`);
  }
  if (settlement.activeConstruction !== null) {
    throw new Error(`Settlement ${settlement.name} already has active construction`);
  }

  let cost: ResourceBundle;
  let targetTier: number;
  let buildTurns: number;
  let label: string;

  if (action === "UPGRADE_HALL") {
    if (buildingKind !== undefined) {
      throw new Error("buildingKind must not be provided for UPGRADE_HALL");
    }
    if (settlement.hallTier >= 5) {
      throw new Error(`${settlement.name} is already at maximum Hall tier`);
    }
    const nextTier = (settlement.hallTier + 1) as HallTier;
    const spec = HALL_TIER_SPECS[nextTier];
    cost = spec.upgradeCost;
    targetTier = nextTier;
    buildTurns = spec.buildTurns;
    label = spec.label;
  } else if (action === "BUILD" || action === "UPGRADE_BUILDING") {
    if (!buildingKind) {
      throw new Error(`buildingKind is required for ${action}`);
    }
    if (typeof buildingKind !== "string" || !Object.hasOwn(BUILDING_SPECS, buildingKind)) {
      throw new Error(`Unknown buildingKind: ${String(buildingKind)}`);
    }
    const chain = BUILDING_SPECS[buildingKind];
    if (chain.requiresHarbor && !settlement.hasHarbor) {
      throw new Error(`${chain.tiers[0]!.label} requires a coastal harbor`);
    }
    const existing = settlement.buildings.find((b) => b.kind === buildingKind);

    if (action === "BUILD") {
      if (existing) {
        throw new Error(`${settlement.name} already has ${buildingKind}`);
      }
      const cap = computeSettlementCapacity(settlement);
      if (settlement.buildings.length >= cap.maxSlots) {
        throw new Error(`${settlement.name} has no free building slots (${cap.maxSlots}/${cap.maxSlots})`);
      }
      const spec = chain.tiers[0]!;
      cost = spec.cost;
      targetTier = 1;
      buildTurns = spec.buildTurns;
      label = spec.label;
    } else if (action === "UPGRADE_BUILDING") {
      if (!existing) {
        throw new Error(`${settlement.name} has no ${buildingKind} to upgrade`);
      }
      const nextTierSpec = chain.tiers[existing.tier];
      if (!nextTierSpec) {
        throw new Error(`${buildingKind} in ${settlement.name} is already at max tier`);
      }
      cost = nextTierSpec.cost;
      targetTier = nextTierSpec.tier;
      buildTurns = nextTierSpec.buildTurns;
      label = nextTierSpec.label;
    } else {
      throw new Error(`Unknown construction action: ${String(action)}`);
    }
  } else {
    throw new Error(`Unknown construction action: ${String(action)}`);
  }

  if (!canAfford(faction.treasury, cost)) {
    throw new Error(`Insufficient resources to build ${label}`);
  }

  const nextFaction: FactionState = {
    ...faction,
    treasury: subtractResources(faction.treasury, cost)
  };
  const nextSettlement: Settlement = {
    ...settlement,
    activeConstruction: {
      action,
      ...(action !== "UPGRADE_HALL" && buildingKind ? { buildingKind } : {}),
      targetTier,
      turnsRemaining: buildTurns,
      costPaid: cost
    }
  };

  return { faction: nextFaction, settlement: nextSettlement, label };
}

export function cancelSettlementConstruction(
  faction: FactionState,
  settlement: Settlement
): { faction: FactionState; settlement: Settlement } {
  if (settlement.factionId !== faction.id) {
    throw new Error(`Faction ${faction.id} does not own settlement ${settlement.id}`);
  }
  const active = settlement.activeConstruction;
  if (!active) {
    throw new Error(`Settlement ${settlement.name} has no active construction to cancel`);
  }

  const refund: ResourceBundle = {
    timber: Math.floor(active.costPaid.timber / 2),
    iron: Math.floor(active.costPaid.iron / 2),
    stone: Math.floor(active.costPaid.stone / 2),
    silver: Math.floor(active.costPaid.silver / 2)
  };

  return {
    faction: {
      ...faction,
      treasury: addResources(faction.treasury, refund)
    },
    settlement: {
      ...settlement,
      activeConstruction: null
    }
  };
}

export function resolveEconomyAndSeasonTurn(
  turn: number,
  resolvingSeason: Season,
  nextSeason: Season,
  factionMap: Map<string, FactionState>,
  settlements: readonly Settlement[],
  warbands: readonly Warband[],
  events: TurnEvent[],
  siegesBySettlement?: ReadonlyMap<string, SiegeYieldModifier>
): { settlements: Settlement[]; warbands: Warband[] } {
  const nextSettlements: Settlement[] = [];

  for (const s of settlements) {
    const faction = factionMap.get(s.factionId);
    if (!faction) {
      nextSettlements.push(s);
      continue;
    }

    const siegeMod = siegesBySettlement?.get(s.id) ?? null;
    const isBesieged = siegeMod !== null;
    const yieldInfo = computeSettlementYield(s, resolvingSeason, siegeMod);
    let hallTier = s.hallTier;
    let buildings = [...s.buildings];
    let activeConstruction = s.activeConstruction;

    if (activeConstruction) {
      const remaining = activeConstruction.turnsRemaining - 1;
      if (remaining <= 0) {
        if (activeConstruction.action === "UPGRADE_HALL") {
          hallTier = activeConstruction.targetTier as HallTier;
          events.push({
            turn,
            kind: "CONSTRUCTION_COMPLETED",
            message: `${s.name} upgraded to ${HALL_TIER_SPECS[hallTier].label}`
          });
        } else if (activeConstruction.buildingKind) {
          const kind = activeConstruction.buildingKind;
          const idx = buildings.findIndex((b) => b.kind === kind);
          if (idx >= 0) {
            buildings[idx] = { kind, tier: activeConstruction.targetTier };
          } else {
            buildings.push({ kind, tier: activeConstruction.targetTier });
            buildings.sort((a, b) => (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0));
          }
          const spec = BUILDING_SPECS[kind].tiers[activeConstruction.targetTier - 1];
          events.push({
            turn,
            kind: "CONSTRUCTION_COMPLETED",
            message: `${s.name} completed ${spec?.label ?? kind}`
          });
        }
        activeConstruction = null;
      } else {
        activeConstruction = {
          ...activeConstruction,
          turnsRemaining: remaining
        };
      }
    }

    // Recompute capacity after any completed Hall / Granary construction
    const draftAfterBuild: Settlement = {
      ...s,
      hallTier,
      buildings,
      activeConstruction
    };
    const cap = computeSettlementCapacity(draftAfterBuild);

    // Besieged settlements have food & cohesion handled authoritatively by resolveSiegesForTurn
    let nextFood = s.food;
    let nextCohesion = s.cohesion;
    let nextKarls = s.karls;
    let nextThralls = s.thralls;
    let nextRefugees = s.refugees;
    const karlFloor = Math.min(s.karls, 10);

    if (!isBesieged) {
      const rawFood = s.food + yieldInfo.netFood;
      const famine = rawFood < 0;
      nextFood = Math.max(0, Math.min(cap.granaryCap, rawFood));

      if (famine) {
        nextCohesion = Math.max(0, nextCohesion - 10);
        events.push({
          turn,
          kind: "FAMINE",
          message: `${s.name} suffered famine (empty granary)`
        });
      } else if (nextCohesion < yieldInfo.cohesionTarget) {
        nextCohesion = Math.min(yieldInfo.cohesionTarget, nextCohesion + 3);
      } else if (nextCohesion > yieldInfo.cohesionTarget) {
        nextCohesion = Math.max(yieldInfo.cohesionTarget, nextCohesion - 3);
      }

      if (famine) {
        nextKarls = Math.max(karlFloor, nextKarls - Math.max(2, Math.floor(nextKarls / 20)));
        nextThralls = Math.max(0, nextThralls - Math.floor(nextThralls / 15));
      } else if (nextFood > yieldInfo.foodConsumed && nextCohesion >= 45) {
        const freePopSpace = Math.max(0, cap.popCap - (nextKarls + nextThralls + nextRefugees));
        const growth = Math.min(freePopSpace, Math.max(1, Math.floor(nextKarls / 30)));
        nextKarls += growth;
      }

      if (nextRefugees > 0 && nextCohesion >= 50) {
        const assimilated = Math.min(nextRefugees, Math.max(1, Math.floor(nextRefugees / 4)));
        nextRefugees -= assimilated;
        nextKarls += assimilated;
      }
    } else {
      nextFood = Math.max(0, Math.min(cap.granaryCap, s.food));
    }

    // Clamp total population to popCap strictly
    const overflow = nextKarls + nextThralls + nextRefugees - cap.popCap;
    if (overflow > 0) {
      const trimRef = Math.min(nextRefugees, overflow);
      nextRefugees -= trimRef;
      const rem1 = overflow - trimRef;
      const trimThralls = Math.min(nextThralls, rem1);
      nextThralls -= trimThralls;
      const rem2 = rem1 - trimThralls;
      nextKarls = Math.max(karlFloor, nextKarls - rem2);
    }

    const nextRenown = assertSafeInt(faction.renown + yieldInfo.renown, `renown (${faction.id})`);
    factionMap.set(faction.id, {
      ...faction,
      renown: nextRenown,
      treasury: addResources(faction.treasury, {
        timber: yieldInfo.timber,
        iron: yieldInfo.iron,
        stone: yieldInfo.stone,
        silver: yieldInfo.silver
      })
    });

    const nextGarrisonCasualties = isBesieged
      ? s.garrisonCasualties
      : Math.max(0, s.garrisonCasualties - 20);

    nextSettlements.push({
      ...draftAfterBuild,
      food: nextFood,
      karls: nextKarls,
      thralls: nextThralls,
      refugees: nextRefugees,
      cohesion: nextCohesion,
      garrisonCasualties: nextGarrisonCasualties
    });
  }

  // Apply winter attrition to warbands stationed outside friendly settlements & replenish seasonal MP
  const resolvingMod = SEASON_MODIFIERS[resolvingSeason];
  const nextWarbands: Warband[] = [];

  for (const wb of warbands) {
    const sheltered = nextSettlements.some(
      (s) =>
        s.factionId === wb.factionId &&
        s.coord.q === wb.coord.q &&
        s.coord.r === wb.coord.r
    );

    let nextRegiments = wb.regiments;
    if (resolvingMod.winterAttritionPct > 0 && !sheltered) {
      let sufferedLoss = false;
      nextRegiments = wb.regiments.map((reg) => {
        if (reg.count <= 10) return reg;
        const loss = Math.max(1, Math.floor((reg.count * resolvingMod.winterAttritionPct) / 100));
        const nextCount = Math.max(10, reg.count - loss);
        if (nextCount < reg.count) sufferedLoss = true;
        return { ...reg, count: nextCount };
      });
      if (sufferedLoss) {
        events.push({
          turn,
          kind: "WINTER_ATTRITION",
          message: `${wb.name} suffered winter attrition outside friendly shelter`
        });
      }
    }

    const seasonalMp = computeSeasonalWarbandMaxMp(wb, nextSeason);
    nextWarbands.push({
      ...wb,
      regiments: nextRegiments,
      remainingMp: seasonalMp
    });
  }

  return { settlements: nextSettlements, warbands: nextWarbands };
}
