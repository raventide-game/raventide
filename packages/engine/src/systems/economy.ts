import { axialEquals, hexDistance, type AxialCoord } from "../hex/coords.js";
import { isLandPassable } from "../hex/terrain.js";
import type { HexMap } from "../maps/grid.js";
import type { MapTile } from "../maps/schema.js";
import { seasonalShare } from "../state/calendar.js";
import type { FactionId, FactionState, Season, TurnEvent } from "../state/types.js";
import {
  advanceBuildingMastery,
  computeWorkshopMasteryBonusPct,
  degradeBuildingMasteryOnPillage,
  getRegimentRank,
  isWorkshopBuilding
} from "./experience.js";
import {
  computeFactionCombatRenownBonusPct,
  computeFactionConstructionCostDiscountPct,
  computeFactionConstructionTimeReduction,
  computeFactionDefenseBonusPct,
  computeFactionDiplomacyBonuses,
  computeFactionExpeditionBonuses,
  computeFactionExtraBuildingSlots,
  computeFactionFeastBonuses,
  computeFactionFishingBonusPct,
  computeFactionGarrisonRecoveryPerTurn,
  computeFactionGranaryCapBonus,
  computeFactionHoardFreeSilverBonus,
  computeFactionHoldRenownBonus,
  computeFactionIronBonusPct,
  computeFactionPopCapBonus,
  computeFactionPopGrowthBonusPct,
  computeFactionRaidLootBonusPct,
  computeFactionRecruitCostDiscountPct,
  computeFactionRecruitStartXp,
  computeFactionResearchPerTurn,
  computeFactionStoneBonusPct,
  computeFactionThrallBonuses,
  computeFactionThrallRevoltRelief,
  computeFactionTimberBonusPct,
  computeFactionTradeSilverBonusPct,
  computeFactionWarbandMpBonus,
  computeFactionWinterDisasterBonuses,
  computeFactionWorkshopIdleDecayScalePct,
  computeFactionWorkshopIdleGraceBonus,
  computeFactionWorkshopOutputBonusPct,
  getFactionAllYieldBonusPct,
  getFactionCohesionBonus,
  getFactionCropBonusPct,
  getFactionMasteryGainPct,
  getFactionWinterAttritionScalePct,
  getFactionWinterFoodReliefPct,
  hasBesiegedGarrisonRecovery,
  hasFastAssimilation,
  hasGranaryOverflowOneToOne,
  hasHitAndRunRaids,
  hasRoyalArmories,
  ignoresWinterMpPenalty
} from "./progression.js";
import {
  computeFactionDiplomacyTradeBonusPct,
  type DiplomaticRelation
} from "./diplomacy.js";
import { canBuildFaithBuilding, computeReligionThrallOutputBonusPct } from "./religion.js";
import {
  awardLordXp,
  computeLordRaidLootBonusPct,
  computeLordRecruitQuarterTurnBonus,
  computeLordRecruitSilverDiscountPct,
  computeLordReplenishmentBonusPct,
  computeLordWinterAttritionReliefPct,
  LORD_XP_AWARDS,
  type Commander
} from "./lords.js";
import {
  computeWarbandMaxMp,
  computeWarbandUpkeepSilver,
  getWarbandStance,
  MAX_REGIMENTS_PER_WARBAND,
  QUARTER_TURNS_PER_TURN,
  RECRUIT_GEAR_PER_BUILDING_TIER,
  REGIMENT_RECRUIT_SPECS,
  REGIMENT_SPECS,
  WARBAND_STANCE_SPECS,
  type RecruitableRegimentKind,
  type Regiment,
  type RegimentRecruitSpec,
  type Warband,
  type WarbandRecruitmentOrder
} from "./warbands.js";
import type { SiegeState } from "./siege.js";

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

export const GRANARY_OVERFLOW_FOOD_PER_SILVER = 2;
export const HOARD_UPKEEP_FREE_SILVER = 3000;
export const HOARD_UPKEEP_DIVISOR = 10;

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
    capitalSlots: 6,
    colonySlots: 3,
    popCap: 380,
    granaryCap: 340,
    garrisonCap: 120,
    defenseBonusPct: 30,
    upgradeCost: { timber: 90, iron: 15, stone: 30, silver: 110 },
    buildTurns: 6
  },
  3: {
    tier: 3,
    label: "Ringfort",
    capitalSlots: 7,
    colonySlots: 3,
    popCap: 560,
    granaryCap: 500,
    garrisonCap: 200,
    defenseBonusPct: 40,
    upgradeCost: { timber: 140, iron: 35, stone: 80, silver: 200 },
    buildTurns: 6
  },
  4: {
    tier: 4,
    label: "Jarl's Hold",
    capitalSlots: 8,
    colonySlots: 4,
    popCap: 820,
    granaryCap: 700,
    garrisonCap: 300,
    defenseBonusPct: 50,
    upgradeCost: { timber: 200, iron: 65, stone: 140, silver: 320 },
    buildTurns: 9
  },
  5: {
    tier: 5,
    label: "Royal Thingstead",
    capitalSlots: 9,
    colonySlots: 4,
    popCap: 1150,
    granaryCap: 960,
    garrisonCap: 420,
    defenseBonusPct: 60,
    upgradeCost: { timber: 280, iron: 100, stone: 220, silver: 480 },
    buildTurns: 9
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
  "ARCHERY_RANGE",
  "STABLES",
  "SHIPYARD",
  "RUNESTONE",
  "SHRINE",
  "CHURCH",
  "THRALL_QUARTERS",
  "THING_ASSEMBLY",
  "HOUSES"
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
  readonly thrallCap?: number;
  readonly thrallGrowth?: number;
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
        buildTurns: 3,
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
        buildTurns: 6,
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
        buildTurns: 3,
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
        buildTurns: 6,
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
        buildTurns: 3,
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
        buildTurns: 6,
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
        buildTurns: 3,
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
        buildTurns: 6,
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
        buildTurns: 3,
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
        buildTurns: 6,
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
        buildTurns: 3,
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
        buildTurns: 6,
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
        buildTurns: 3,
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
        buildTurns: 6,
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
        buildTurns: 3,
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
        buildTurns: 6,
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
  ARCHERY_RANGE: {
    kind: "ARCHERY_RANGE",
    category: "Military",
    requiresHarbor: false,
    tiers: [
      {
        tier: 1,
        label: "Archery Range",
        cost: { timber: 50, iron: 10, stone: 10, silver: 60 },
        buildTurns: 4,
        cropFood: 0,
        fishingFood: 0,
        granaryCapBonus: 0,
        timber: 0,
        iron: 0,
        stone: 0,
        silver: -4,
        renown: 1,
        cohesionBonus: 2,
        defenseBonusPct: 0,
        thrallOutputBonusPct: 0,
        revoltRiskDelta: 0
      },
      {
        tier: 2,
        label: "Fletcher's Guild",
        cost: { timber: 85, iron: 20, stone: 30, silver: 120 },
        buildTurns: 6,
        cropFood: 0,
        fishingFood: 0,
        granaryCapBonus: 0,
        timber: 0,
        iron: 0,
        stone: 0,
        silver: -8,
        renown: 3,
        cohesionBonus: 4,
        defenseBonusPct: 4,
        thrallOutputBonusPct: 0,
        revoltRiskDelta: 0
      }
    ]
  },
  STABLES: {
    kind: "STABLES",
    category: "Military",
    requiresHarbor: false,
    tiers: [
      {
        tier: 1,
        label: "Paddock & Stables",
        cost: { timber: 60, iron: 10, stone: 10, silver: 75 },
        buildTurns: 4,
        cropFood: 0,
        fishingFood: 0,
        granaryCapBonus: 0,
        timber: 0,
        iron: 0,
        stone: 0,
        silver: -5,
        renown: 1,
        cohesionBonus: 2,
        defenseBonusPct: 0,
        thrallOutputBonusPct: 0,
        revoltRiskDelta: 0
      },
      {
        tier: 2,
        label: "Warhorse Stud",
        cost: { timber: 95, iron: 25, stone: 35, silver: 145 },
        buildTurns: 6,
        cropFood: 0,
        fishingFood: 0,
        granaryCapBonus: 0,
        timber: 0,
        iron: 0,
        stone: 0,
        silver: -10,
        renown: 3,
        cohesionBonus: 4,
        defenseBonusPct: 0,
        thrallOutputBonusPct: 0,
        revoltRiskDelta: 0
      },
      {
        tier: 3,
        label: "Royal Riding Hall",
        cost: { timber: 140, iron: 50, stone: 75, silver: 240 },
        buildTurns: 8,
        cropFood: 0,
        fishingFood: 0,
        granaryCapBonus: 0,
        timber: 0,
        iron: 0,
        stone: 0,
        silver: -16,
        renown: 6,
        cohesionBonus: 6,
        defenseBonusPct: 4,
        thrallOutputBonusPct: 0,
        revoltRiskDelta: 0
      }
    ]
  },
  SHIPYARD: {
    kind: "SHIPYARD",
    category: "Military",
    requiresHarbor: true,
    tiers: [
      {
        tier: 1,
        label: "Shipyard",
        cost: { timber: 80, iron: 15, stone: 20, silver: 90 },
        buildTurns: 6,
        cropFood: 0,
        fishingFood: 0,
        granaryCapBonus: 0,
        timber: 0,
        iron: 0,
        stone: 0,
        silver: -6,
        renown: 2,
        cohesionBonus: 0,
        defenseBonusPct: 0,
        thrallOutputBonusPct: 0,
        revoltRiskDelta: 0
      },
      {
        tier: 2,
        label: "Great Longship Yard",
        cost: { timber: 130, iron: 35, stone: 45, silver: 165 },
        buildTurns: 8,
        cropFood: 0,
        fishingFood: 0,
        granaryCapBonus: 0,
        timber: 0,
        iron: 0,
        stone: 0,
        silver: -12,
        renown: 5,
        cohesionBonus: 2,
        defenseBonusPct: 4,
        thrallOutputBonusPct: 0,
        revoltRiskDelta: 0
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
        buildTurns: 3,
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
        buildTurns: 6,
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
        buildTurns: 3,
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
      },
      {
        tier: 2,
        label: "Great Hof",
        cost: { timber: 95, iron: 15, stone: 65, silver: 140 },
        buildTurns: 6,
        cropFood: 0,
        fishingFood: 0,
        granaryCapBonus: 0,
        timber: 0,
        iron: 0,
        stone: 0,
        silver: 0,
        renown: 8,
        cohesionBonus: 14,
        defenseBonusPct: 4,
        thrallOutputBonusPct: 10,
        revoltRiskDelta: -4
      }
    ]
  },
  CHURCH: {
    kind: "CHURCH",
    category: "Culture",
    requiresHarbor: false,
    tiers: [
      {
        tier: 1,
        label: "Stave Church",
        cost: { timber: 60, iron: 5, stone: 25, silver: 70 },
        buildTurns: 3,
        cropFood: 0,
        fishingFood: 0,
        granaryCapBonus: 0,
        timber: 0,
        iron: 0,
        stone: 0,
        silver: 10,
        renown: 3,
        cohesionBonus: 8,
        defenseBonusPct: 0,
        thrallOutputBonusPct: 0,
        revoltRiskDelta: -3
      },
      {
        tier: 2,
        label: "Monastery Abbey",
        cost: { timber: 80, iron: 10, stone: 85, silver: 155 },
        buildTurns: 6,
        cropFood: 10,
        fishingFood: 0,
        granaryCapBonus: 40,
        timber: 0,
        iron: 0,
        stone: 0,
        silver: 24,
        renown: 7,
        cohesionBonus: 14,
        defenseBonusPct: 0,
        thrallOutputBonusPct: 0,
        revoltRiskDelta: -5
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
        buildTurns: 3,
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
        buildTurns: 3,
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
  },
  HOUSES: {
    kind: "HOUSES",
    category: "Goods",
    requiresHarbor: false,
    tiers: [
      {
        tier: 1,
        label: "Thrall Huts",
        cost: { timber: 40, iron: 0, stone: 0, silver: 35 },
        buildTurns: 2,
        cropFood: 0,
        fishingFood: 0,
        granaryCapBonus: 0,
        timber: 0,
        iron: 0,
        stone: 0,
        silver: 0,
        renown: 0,
        cohesionBonus: 0,
        defenseBonusPct: 0,
        thrallOutputBonusPct: 0,
        revoltRiskDelta: 0,
        thrallCap: 40,
        thrallGrowth: 6
      },
      {
        tier: 2,
        label: "Turf Longhouses",
        cost: { timber: 60, iron: 0, stone: 20, silver: 60 },
        buildTurns: 3,
        cropFood: 0,
        fishingFood: 0,
        granaryCapBonus: 0,
        timber: 0,
        iron: 0,
        stone: 0,
        silver: 0,
        renown: 0,
        cohesionBonus: 0,
        defenseBonusPct: 0,
        thrallOutputBonusPct: 0,
        revoltRiskDelta: 0,
        thrallCap: 65,
        thrallGrowth: 9
      }
    ]
  }
};

export interface SettlementBuilding {
  readonly kind: BuildingKind;
  readonly tier: number;
  readonly masteryXp: number;
  readonly idleTurns: number;
}

export type ConstructionTrack = "CIVIL" | "MILITARY";

export function getBuildingTrack(kind: BuildingKind | undefined): ConstructionTrack {
  return kind !== undefined && Object.hasOwn(BUILDING_SPECS, kind) && BUILDING_SPECS[kind].category === "Military"
    ? "MILITARY"
    : "CIVIL";
}

export interface ActiveConstruction {
  readonly action: "UPGRADE_HALL" | "BUILD" | "UPGRADE_BUILDING";
  readonly buildingKind?: BuildingKind;
  readonly targetTier: number;
  readonly turnsRemaining: number;
  readonly costPaid: ResourceBundle;
  readonly startedTurn: number;
}

export interface RecruitmentCost {
  readonly karls: number;
  readonly food: number;
  readonly silver: number;
  readonly iron: number;
}

export interface RecruitmentOrder {
  readonly id: string;
  readonly regimentKind: RecruitableRegimentKind;
  readonly buildingKind: RegimentRecruitSpec["buildingKind"];
  readonly startedTurn: number;
  readonly halfTurnsLeft: number;
  readonly costPaid: RecruitmentCost;
}

export const SETTLEMENT_KINDS = ["VILLAGE", "FOUNDED"] as const;
export type SettlementKind = (typeof SETTLEMENT_KINDS)[number];

export function getMaxHallTier(settlement: Pick<Settlement, "kind">): HallTier {
  return settlement.kind === "VILLAGE" ? 2 : 5;
}

export interface Settlement {
  readonly id: string;
  readonly factionId: FactionId;
  readonly name: string;
  readonly coord: AxialCoord;
  readonly isCapital: boolean;
  /** Absent for a full hold; only full holds count toward High King and Faith Hegemony. */
  readonly kind?: SettlementKind;
  readonly hasHarbor: boolean;
  readonly hallTier: HallTier;
  readonly food: number;
  readonly karls: number;
  readonly thralls: number;
  readonly refugees: number;
  readonly cohesion: number;
  readonly buildings: readonly SettlementBuilding[];
  readonly constructions: readonly ActiveConstruction[];
  readonly recruitments: readonly RecruitmentOrder[];
  readonly garrisonCasualties: number;
  readonly lastAssaultedTurn: number;
  readonly lastSalliedTurn: number;
  readonly lastPillagedTurn: number;
  readonly gateSabotagedUntilTurn: number;
  readonly lastCivilStartTurn: number;
  readonly lastMilitaryStartTurn: number;
  readonly thrallSeasonPool: number;
  readonly lastFeastTurn: number;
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

export function computeSettlementCapacity(
  settlement: Settlement,
  faction?: FactionState
): SettlementCapacity {
  const hall = HALL_TIER_SPECS[settlement.hallTier];
  let granaryCap =
    hall.granaryCap + (faction ? computeFactionGranaryCapBonus(faction) : 0);
  let defenseBonusPct =
    hall.defenseBonusPct + (faction ? computeFactionDefenseBonusPct(faction) : 0);
  const village = settlement.kind === "VILLAGE";
  const popCap =
    (village ? Math.floor(hall.popCap / 2) : hall.popCap) +
    (faction ? computeFactionPopCapBonus(faction) : 0);

  for (const b of settlement.buildings) {
    const spec = BUILDING_SPECS[b.kind].tiers[b.tier - 1];
    if (!spec) continue;
    granaryCap += spec.granaryCapBonus;
    defenseBonusPct += spec.defenseBonusPct;
  }

  const extraSlots = !village && faction ? computeFactionExtraBuildingSlots(faction) : 0;

  return {
    maxSlots:
      (village
        ? settlement.hallTier
        : settlement.isCapital
          ? hall.capitalSlots
          : hall.colonySlots) + extraSlots,
    popCap,
    granaryCap,
    garrisonCap: hall.garrisonCap,
    defenseBonusPct
  };
}

export function computeThrallCap(settlement: Pick<Settlement, "buildings">): number {
  return settlement.buildings.reduce(
    (cap, b) => cap + (BUILDING_SPECS[b.kind].tiers[b.tier - 1]?.thrallCap ?? 0),
    0
  );
}

function computeThrallGrowth(settlement: Pick<Settlement, "buildings">): number {
  return settlement.buildings.reduce(
    (growth, b) => growth + (BUILDING_SPECS[b.kind].tiers[b.tier - 1]?.thrallGrowth ?? 0),
    0
  );
}

export function computeSlaveRevoltRiskPct(
  settlement: Settlement,
  faction?: FactionState
): number {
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
  const rawRisk = Math.max(0, Math.min(100, baseRisk + lowCohesionPenalty + buildingDelta));
  const traditionRelief = faction ? computeFactionThrallRevoltRelief(faction) : 0;
  return Math.max(0, rawRisk - traditionRelief);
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
  siegeModifier: SiegeYieldModifier | null = null,
  faction?: FactionState,
  diplomaticRelations?: readonly DiplomaticRelation[]
): SettlementYieldPreview {
  const mod = SEASON_MODIFIERS[season];
  let cropBase = 24 + Math.floor(settlement.karls / 8);
  let fishBase = settlement.hasHarbor ? 14 : 0;
  let timber = 14 + Math.floor(settlement.karls / 18);
  let iron = 4;
  let stone = 6;
  let silver = 18 + Math.floor(settlement.karls / 6);
  let renown = settlement.hallTier >= 2 ? settlement.hallTier - 1 : 0;
  let cohesionBonus = faction ? getFactionCohesionBonus(faction) : 0;
  let thrallBonusPct = 100 + (faction ? computeReligionThrallOutputBonusPct(faction.religion) : 0);

  const scalePositive = (val: number, pct: number): number =>
    val > 0 ? Math.floor((val * pct) / 100) : val;

  const workshopExtraPct = faction ? computeFactionWorkshopOutputBonusPct(faction) : 0;
  for (const b of settlement.buildings) {
    const spec = BUILDING_SPECS[b.kind].tiers[b.tier - 1];
    if (!spec) continue;
    const masteryPct = isWorkshopBuilding(b.kind)
      ? 100 + computeWorkshopMasteryBonusPct(b.masteryXp) + workshopExtraPct
      : 100;
    cropBase += scalePositive(spec.cropFood, masteryPct);
    fishBase += scalePositive(spec.fishingFood, masteryPct);
    timber += scalePositive(spec.timber, masteryPct);
    iron += scalePositive(spec.iron, masteryPct);
    stone += scalePositive(spec.stone, masteryPct);
    silver += scalePositive(spec.silver, masteryPct);
    renown += spec.renown;
    cohesionBonus += spec.cohesionBonus;
    thrallBonusPct += spec.thrallOutputBonusPct;
  }

  // Thralls contribute strong raw food/timber output at low food upkeep
  const thrallCrop = Math.floor((settlement.thralls * 3 * thrallBonusPct) / 1000);
  const thrallTimber = Math.floor((settlement.thralls * 2 * thrallBonusPct) / 1000);
  let totalCrop = cropBase + thrallCrop;
  let totalTimber = timber + thrallTimber;

  if (faction) {
    renown += computeFactionHoldRenownBonus(faction, settlement.isCapital);

    const cropBonusPct = getFactionCropBonusPct(faction);
    if (cropBonusPct > 0) {
      totalCrop = Math.floor((totalCrop * (100 + cropBonusPct)) / 100);
    }

    const allYieldPct = getFactionAllYieldBonusPct(faction);
    const fishPct = allYieldPct + computeFactionFishingBonusPct(faction);
    if (fishPct > 0) {
      fishBase = Math.floor((fishBase * (100 + fishPct)) / 100);
    }
    const timberPct = allYieldPct + computeFactionTimberBonusPct(faction);
    if (timberPct > 0 && totalTimber > 0) {
      totalTimber = Math.floor((totalTimber * (100 + timberPct)) / 100);
    }
    const ironPct = allYieldPct + computeFactionIronBonusPct(faction);
    if (ironPct > 0) {
      iron = Math.floor((iron * (100 + ironPct)) / 100);
    }
    const stonePct = allYieldPct + computeFactionStoneBonusPct(faction);
    if (stonePct > 0) {
      stone = Math.floor((stone * (100 + stonePct)) / 100);
    }
    const silverPct =
      allYieldPct +
      computeFactionTradeSilverBonusPct(faction, settlement.hasHarbor) +
      (diplomaticRelations
        ? computeFactionDiplomacyTradeBonusPct(
            diplomaticRelations,
            faction.id,
            undefined,
            computeFactionDiplomacyBonuses(faction)
          )
        : 0);
    if (silverPct > 0 && silver > 0) {
      silver = Math.floor((silver * (100 + silverPct)) / 100);
    }
  }

  const winterCropFloorBonus =
    season === "Winter" && faction
      ? computeFactionWinterDisasterBonuses(faction).winterCropFloorBonusPct
      : 0;
  let foodProduced =
    Math.floor((totalCrop * (mod.cropYieldPct + winterCropFloorBonus)) / 100) + fishBase;
  const baseBurn =
    Math.ceil(settlement.karls / 10) +
    Math.ceil(settlement.thralls / 10) +
    Math.ceil(settlement.refugees / 10) +
    4;
  const winterReliefPct =
    season === "Winter" && faction ? getFactionWinterFoodReliefPct(faction) : 0;
  const effectiveBurnPct =
    season === "Winter"
      ? Math.max(100, Math.floor((mod.foodBurnPct * (100 - winterReliefPct)) / 100))
      : mod.foodBurnPct;
  let foodConsumed = Math.ceil((baseBurn * effectiveBurnPct) / 100);
  let netFood = foodProduced - foodConsumed;

  let adjustedSilver = Math.max(0, Math.floor((silver * mod.tradeSilverPct) / 100));
  let adjustedTimber = Math.max(0, totalTimber);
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
  const slaveRisk = computeSlaveRevoltRiskPct(settlement, faction);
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
    constructions: [],
    recruitments: [],
    garrisonCasualties: 0,
    lastAssaultedTurn: 0,
    lastSalliedTurn: 0,
    lastPillagedTurn: 0,
    gateSabotagedUntilTurn: 0,
    lastCivilStartTurn: 0,
    lastMilitaryStartTurn: 0,
    thrallSeasonPool: 0,
    lastFeastTurn: 0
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
  season: Season,
  faction?: FactionState
): number {
  const rawDelta = SEASON_MODIFIERS[season].mpDelta;
  const mpDelta = rawDelta < 0 && faction && ignoresWinterMpPenalty(faction) ? 0 : rawDelta;
  return Math.max(20, warband.maxMp + mpDelta);
}

export function computeEffectiveBuildingCost(
  cost: ResourceBundle,
  faction?: FactionState
): ResourceBundle {
  const discount = faction ? computeFactionConstructionCostDiscountPct(faction) : 0;
  if (discount <= 0) return cost;
  const mult = 100 - discount;
  const scale = (v: number): number => (v > 0 ? Math.max(1, Math.floor((v * mult) / 100)) : 0);
  return {
    timber: scale(cost.timber),
    iron: scale(cost.iron),
    stone: scale(cost.stone),
    silver: scale(cost.silver)
  };
}

export function computeEffectiveBuildTurns(baseTurns: number, faction?: FactionState): number {
  const reduction = faction ? computeFactionConstructionTimeReduction(faction) : 0;
  return Math.max(1, baseTurns - reduction);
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

export function hasTrackStartedThisTurn(
  settlement: Settlement,
  track: ConstructionTrack,
  turn: number
): boolean {
  return (track === "CIVIL" ? settlement.lastCivilStartTurn : settlement.lastMilitaryStartTurn) === turn;
}

export function countPendingBuilds(settlement: Settlement): number {
  return settlement.constructions.filter((c) => c.action === "BUILD").length;
}

export function startSettlementConstruction(
  faction: FactionState,
  settlement: Settlement,
  action: "UPGRADE_HALL" | "BUILD" | "UPGRADE_BUILDING",
  buildingKind: BuildingKind | undefined,
  turn: number
): { faction: FactionState; settlement: Settlement; label: string } {
  if (settlement.factionId !== faction.id) {
    throw new Error(`Faction ${faction.id} does not own settlement ${settlement.id}`);
  }
  const track = action === "UPGRADE_HALL" ? "CIVIL" : getBuildingTrack(buildingKind);
  if (hasTrackStartedThisTurn(settlement, track, turn)) {
    throw new Error(`${settlement.name} already started a ${track} construction this turn`);
  }
  if (settlement.constructions.some((c) => c.buildingKind === buildingKind)) {
    throw new Error(`${settlement.name} already has ${buildingKind ?? "a Hall upgrade"} under construction`);
  }

  let cost: ResourceBundle;
  let targetTier: number;
  let buildTurns: number;
  let label: string;

  if (action === "UPGRADE_HALL") {
    if (buildingKind !== undefined) {
      throw new Error("buildingKind must not be provided for UPGRADE_HALL");
    }
    if (settlement.hallTier >= getMaxHallTier(settlement)) {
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
      const cap = computeSettlementCapacity(settlement, faction);
      if (settlement.buildings.length + countPendingBuilds(settlement) >= cap.maxSlots) {
        throw new Error(`${settlement.name} has no free building slots (${cap.maxSlots}/${cap.maxSlots})`);
      }
      const faithCheck = canBuildFaithBuilding(faction.religion, buildingKind, 1);
      if (!faithCheck.allowed) {
        throw new Error(faithCheck.reason ?? `Cannot build ${buildingKind} under current faith`);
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
      const faithCheck = canBuildFaithBuilding(faction.religion, buildingKind, nextTierSpec.tier);
      if (!faithCheck.allowed) {
        throw new Error(faithCheck.reason ?? `Cannot upgrade ${buildingKind} under current faith`);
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

  const effectiveCost = computeEffectiveBuildingCost(cost, faction);
  const effectiveBuildTurns = computeEffectiveBuildTurns(buildTurns, faction);

  if (!canAfford(faction.treasury, effectiveCost)) {
    throw new Error(`Insufficient resources to build ${label}`);
  }

  const nextFaction: FactionState = {
    ...faction,
    treasury: subtractResources(faction.treasury, effectiveCost)
  };
  const construction: ActiveConstruction = {
    action,
    ...(action !== "UPGRADE_HALL" && buildingKind ? { buildingKind } : {}),
    targetTier,
    turnsRemaining: effectiveBuildTurns,
    costPaid: effectiveCost,
    startedTurn: turn
  };
  const nextSettlement: Settlement = {
    ...settlement,
    constructions: [...settlement.constructions, construction],
    ...(track === "CIVIL" ? { lastCivilStartTurn: turn } : { lastMilitaryStartTurn: turn })
  };

  return { faction: nextFaction, settlement: nextSettlement, label };
}

export function cancelSettlementConstruction(
  faction: FactionState,
  settlement: Settlement,
  buildingKind: BuildingKind | undefined,
  turn?: number
): { faction: FactionState; settlement: Settlement; fullRefund: boolean } {
  if (settlement.factionId !== faction.id) {
    throw new Error(`Faction ${faction.id} does not own settlement ${settlement.id}`);
  }
  const active = settlement.constructions.find((c) => c.buildingKind === buildingKind);
  if (!active) {
    throw new Error(`Settlement ${settlement.name} has no ${buildingKind ?? "Hall upgrade"} construction to cancel`);
  }

  const fullRefund = turn !== undefined && active.startedTurn === turn;
  const refundShare = (amount: number): number => (fullRefund ? amount : Math.floor(amount / 2));
  const refund: ResourceBundle = {
    timber: refundShare(active.costPaid.timber),
    iron: refundShare(active.costPaid.iron),
    stone: refundShare(active.costPaid.stone),
    silver: refundShare(active.costPaid.silver)
  };
  return {
    faction: {
      ...faction,
      treasury: addResources(faction.treasury, refund)
    },
    settlement: {
      ...settlement,
      constructions: settlement.constructions.filter((c) => c !== active)
    },
    fullRefund
  };
}

export const MAX_RECRUIT_QUEUE = 12;
export const MAX_RECRUIT_BATCH = 5;
export const HALF_TURNS_PER_TURN = 2;

export function getRecruitmentLock(
  settlement: Settlement,
  regimentKind: RecruitableRegimentKind
): string | null {
  const spec = REGIMENT_RECRUIT_SPECS[regimentKind];
  if (spec.buildingKind === null) {
    return null;
  }
  const building = settlement.buildings.find((b) => b.kind === spec.buildingKind);
  if (building && building.tier >= spec.buildingMinTier) {
    return null;
  }
  return BUILDING_SPECS[spec.buildingKind].tiers[spec.buildingMinTier - 1]!.label;
}

export function findSupplyingSettlementsForWarband(
  warband: Pick<Warband, "factionId" | "coord" | "embarked">,
  settlements: readonly Settlement[],
  sieges: readonly SiegeState[] = []
): Settlement[] {
  if (warband.embarked) return [];
  const besieged = new Set(sieges.map((s) => s.settlementId));
  return settlements
    .filter(
      (s) =>
        s.factionId === warband.factionId &&
        !besieged.has(s.id) &&
        hexDistance(warband.coord, s.coord) <= 1
    )
    .sort((a, b) => {
      const distDiff = hexDistance(warband.coord, a.coord) - hexDistance(warband.coord, b.coord);
      if (distDiff !== 0) return distDiff;
      if (b.hallTier !== a.hallTier) return b.hallTier - a.hallTier;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
}

export function computeArmyRecruitCost(
  regimentKind: RecruitableRegimentKind,
  commander?: Commander,
  faction?: FactionState
): RecruitmentCost {
  const spec = REGIMENT_RECRUIT_SPECS[regimentKind];
  const lordSilverPct = computeLordRecruitSilverDiscountPct(commander);
  const factionDiscount = faction
    ? computeFactionRecruitCostDiscountPct(faction)
    : { silverPct: 0, ironPct: 0 };
  const combinedSilverPct = Math.min(65, lordSilverPct + factionDiscount.silverPct);
  const silver =
    spec.silver > 0 && combinedSilverPct > 0
      ? Math.max(1, Math.floor((spec.silver * (100 - combinedSilverPct)) / 100))
      : spec.silver;
  const iron =
    spec.iron > 0 && factionDiscount.ironPct > 0
      ? Math.max(1, Math.floor((spec.iron * (100 - factionDiscount.ironPct)) / 100))
      : spec.iron;
  return {
    karls: spec.karls,
    food: spec.food,
    silver,
    iron
  };
}

export function getWarbandRecruitQuarterTurnsPerTurn(
  warband: Pick<Warband, "commander" | "stance" | "fieldDrill">,
  supplyingSettlement?: Pick<Settlement, "hallTier">
): number {
  const stance = getWarbandStance(warband);
  const hallBonus =
    supplyingSettlement === undefined
      ? 0
      : supplyingSettlement.hallTier >= 5
        ? 2
        : supplyingSettlement.hallTier >= 3
          ? 1
          : 0;
  return (
    QUARTER_TURNS_PER_TURN +
    computeLordRecruitQuarterTurnBonus(warband.commander) +
    WARBAND_STANCE_SPECS[stance].bonusRecruitQuarterTurns +
    hallBonus
  );
}

export function startWarbandRecruitment(
  faction: FactionState,
  warband: Warband,
  settlement: Settlement,
  regimentKind: RecruitableRegimentKind,
  turn: number,
  count = 1,
  sieges: readonly SiegeState[] = []
): { faction: FactionState; warband: Warband; settlement: Settlement; label: string } {
  if (warband.factionId !== faction.id) {
    throw new Error(`Faction ${faction.id} does not own warband ${warband.id}`);
  }
  if (settlement.factionId !== faction.id) {
    throw new Error(`Faction ${faction.id} does not own settlement ${settlement.id}`);
  }
  if (!warband.commander) {
    throw new Error(`${warband.name} must be led by a Lord to recruit units`);
  }
  if (warband.embarked) {
    throw new Error(`Embarked warband ${warband.name} cannot recruit units`);
  }
  if (warband.expedition) {
    throw new Error(`${warband.name} cannot recruit while on an expedition`);
  }
  if (sieges.some((s) => s.besiegerWarbandId === warband.id)) {
    throw new Error(`${warband.name} cannot recruit while maintaining a siege`);
  }
  const stance = getWarbandStance(warband);
  if (!WARBAND_STANCE_SPECS[stance].canRecruit) {
    throw new Error(`${warband.name} cannot recruit in ${WARBAND_STANCE_SPECS[stance].label} stance`);
  }
  if (sieges.some((s) => s.settlementId === settlement.id)) {
    throw new Error(`Cannot recruit from besieged settlement ${settlement.name}`);
  }
  if (hexDistance(warband.coord, settlement.coord) > 1) {
    throw new Error(`${warband.name} must be in or adjacent to ${settlement.name} to recruit`);
  }
  if (!Object.hasOwn(REGIMENT_RECRUIT_SPECS, regimentKind)) {
    throw new Error(`Unknown regiment type: ${regimentKind}`);
  }
  if (!Number.isSafeInteger(count) || count < 1 || count > MAX_RECRUIT_BATCH) {
    throw new RangeError(`Recruit count must be 1 to ${MAX_RECRUIT_BATCH}, got ${count}`);
  }

  const spec = REGIMENT_RECRUIT_SPECS[regimentKind];
  const label = REGIMENT_SPECS[regimentKind].label;
  const requiredBuilding = getRecruitmentLock(settlement, regimentKind);
  if (requiredBuilding !== null) {
    throw new Error(`${settlement.name} needs a ${requiredBuilding} to recruit ${label}`);
  }

  const existingOrders = warband.recruitments ?? [];
  if (warband.regiments.length + existingOrders.length + count > MAX_REGIMENTS_PER_WARBAND) {
    throw new Error(
      `${warband.name} lacks army capacity (${warband.regiments.length + existingOrders.length}/${MAX_REGIMENTS_PER_WARBAND})`
    );
  }
  if (existingOrders.length + count > MAX_RECRUIT_QUEUE) {
    throw new Error(`${warband.name} recruit queue is full (${MAX_RECRUIT_QUEUE})`);
  }

  const unitCost = computeArmyRecruitCost(regimentKind, warband.commander, faction);
  if (settlement.karls < unitCost.karls * count) {
    throw new Error(`Insufficient Karls at ${settlement.name} to recruit ${label}`);
  }
  if (settlement.food < unitCost.food * count) {
    throw new Error(`Insufficient food at ${settlement.name} to recruit ${label}`);
  }
  const treasuryCost: ResourceBundle = {
    timber: 0,
    iron: unitCost.iron * count,
    stone: 0,
    silver: unitCost.silver * count
  };
  if (!canAfford(faction.treasury, treasuryCost)) {
    throw new Error(`Insufficient resources to recruit ${label}`);
  }

  const recruitments: WarbandRecruitmentOrder[] = [...existingOrders];
  let serial = 0;
  for (let i = 0; i < count; i++) {
    let id: string;
    do {
      id = `${regimentKind}-t${turn}-${serial++}`;
    } while (recruitments.some((r) => r.id === id));
    recruitments.push({
      id,
      regimentKind,
      settlementId: settlement.id,
      startedTurn: turn,
      quarterTurnsLeft: spec.quarterTurns,
      totalQuarterTurns: spec.quarterTurns,
      costPaid: unitCost
    });
  }

  return {
    faction: { ...faction, treasury: subtractResources(faction.treasury, treasuryCost) },
    warband: { ...warband, recruitments },
    settlement: {
      ...settlement,
      karls: settlement.karls - unitCost.karls * count,
      food: settlement.food - unitCost.food * count
    },
    label: count === 1 ? label : `${label} ×${count}`
  };
}

export function cancelWarbandRecruitment(
  faction: FactionState,
  warband: Warband,
  settlements: readonly Settlement[],
  orderId: string,
  turn: number
): {
  faction: FactionState;
  warband: Warband;
  settlements: Settlement[];
  label: string;
  fullRefund: boolean;
} {
  if (warband.factionId !== faction.id) {
    throw new Error(`Faction ${faction.id} does not own warband ${warband.id}`);
  }
  const orders = warband.recruitments ?? [];
  const order = orders.find((r) => r.id === orderId);
  if (!order) {
    throw new Error(`${warband.name} has no recruitment order ${orderId}`);
  }
  const fullRefund = order.startedTurn === turn;
  const refundShare = (amount: number): number => (fullRefund ? amount : Math.floor(amount / 2));
  const refund: ResourceBundle = {
    timber: 0,
    iron: refundShare(order.costPaid.iron),
    stone: 0,
    silver: refundShare(order.costPaid.silver)
  };
  const nextSettlements = settlements.map((s) =>
    s.id === order.settlementId && s.factionId === faction.id
      ? {
          ...s,
          karls: s.karls + refundShare(order.costPaid.karls),
          food: s.food + refundShare(order.costPaid.food)
        }
      : s
  );
  const remaining = orders.filter((r) => r !== order);
  const nextWarband: Warband = remaining.length > 0
    ? { ...warband, recruitments: remaining }
    : (() => {
        const { recruitments: _dropped, ...rest } = warband;
        return rest;
      })();

  return {
    faction: { ...faction, treasury: addResources(faction.treasury, refund) },
    warband: nextWarband,
    settlements: nextSettlements,
    label: REGIMENT_SPECS[order.regimentKind].label,
    fullRefund
  };
}

export function refundAllWarbandRecruitments(
  faction: FactionState,
  warband: Warband,
  settlements: Settlement[],
  turn: number,
  events: TurnEvent[]
): FactionState {
  const orders = warband.recruitments ?? [];
  if (orders.length === 0) return faction;
  let nextFaction = faction;
  for (const order of orders) {
    const fullRefund = order.startedTurn === turn;
    const share = (amount: number): number => (fullRefund ? amount : Math.floor(amount / 2));
    nextFaction = {
      ...nextFaction,
      treasury: addResources(nextFaction.treasury, {
        timber: 0,
        iron: share(order.costPaid.iron),
        stone: 0,
        silver: share(order.costPaid.silver)
      })
    };
    const sIdx = settlements.findIndex((s) => s.id === order.settlementId);
    const supply = sIdx >= 0 ? settlements[sIdx] : undefined;
    if (supply && supply.factionId === warband.factionId) {
      settlements[sIdx] = {
        ...supply,
        karls: supply.karls + share(order.costPaid.karls),
        food: supply.food + share(order.costPaid.food)
      };
    }
    events.push({
      turn,
      kind: "RECRUITMENT_CANCELLED",
      factionId: warband.factionId,
      message: `${warband.name} cancelled recruiting ${REGIMENT_SPECS[order.regimentKind].label} (${fullRefund ? "full refund" : "50% refunded"})`
    });
  }
  return nextFaction;
}

export function cancelInvalidWarbandRecruitments(
  faction: FactionState,
  warband: Warband,
  settlements: Settlement[],
  turn: number,
  sieges: readonly SiegeState[],
  events: TurnEvent[]
): { faction: FactionState; warband: Warband } {
  const orders = warband.recruitments ?? [];
  if (orders.length === 0) return { faction, warband };

  const stance = getWarbandStance(warband);
  const warbandBlocked =
    !warband.commander ||
    warband.embarked ||
    warband.expedition !== undefined ||
    !WARBAND_STANCE_SPECS[stance].canRecruit ||
    sieges.some((sg) => sg.besiegerWarbandId === warband.id);

  let nextFaction = faction;
  const kept: WarbandRecruitmentOrder[] = [];
  for (const order of orders) {
    const sIdx = settlements.findIndex((s) => s.id === order.settlementId);
    const supply = sIdx >= 0 ? settlements[sIdx] : undefined;
    const valid =
      !warbandBlocked &&
      supply !== undefined &&
      supply.factionId === warband.factionId &&
      !sieges.some((sg) => sg.settlementId === supply.id) &&
      hexDistance(warband.coord, supply.coord) <= 1 &&
      getRecruitmentLock(supply, order.regimentKind) === null;
    if (valid) {
      kept.push(order);
      continue;
    }
    const fullRefund = order.startedTurn === turn;
    const share = (amount: number): number => (fullRefund ? amount : Math.floor(amount / 2));
    nextFaction = {
      ...nextFaction,
      treasury: addResources(nextFaction.treasury, {
        timber: 0,
        iron: share(order.costPaid.iron),
        stone: 0,
        silver: share(order.costPaid.silver)
      })
    };
    if (supply && supply.factionId === warband.factionId) {
      settlements[sIdx] = {
        ...supply,
        karls: supply.karls + share(order.costPaid.karls),
        food: supply.food + share(order.costPaid.food)
      };
    }
    events.push({
      turn,
      kind: "RECRUITMENT_CANCELLED",
      factionId: warband.factionId,
      message: `${warband.name} cancelled recruiting ${REGIMENT_SPECS[order.regimentKind].label} (${fullRefund ? "full refund" : "50% refunded"})`
    });
  }

  if (kept.length === orders.length) {
    return { faction: nextFaction, warband };
  }
  const nextWarband: Warband = kept.length > 0
    ? { ...warband, recruitments: kept }
    : (() => {
        const { recruitments: _dropped, ...rest } = warband;
        return rest;
      })();
  return { faction: nextFaction, warband: nextWarband };
}

export function computeEffectiveRecruitCost(
  regimentKind: RecruitableRegimentKind,
  faction?: FactionState
): RecruitmentCost {
  const spec = REGIMENT_RECRUIT_SPECS[regimentKind];
  if (!faction) {
    return { karls: spec.karls, food: spec.food, silver: spec.silver, iron: spec.iron };
  }
  const { silverPct, ironPct } = computeFactionRecruitCostDiscountPct(faction);
  const silver =
    spec.silver > 0 && silverPct > 0
      ? Math.max(1, Math.floor((spec.silver * (100 - silverPct)) / 100))
      : spec.silver;
  const iron =
    spec.iron > 0 && ironPct > 0
      ? Math.max(1, Math.floor((spec.iron * (100 - ironPct)) / 100))
      : spec.iron;
  return { karls: spec.karls, food: spec.food, silver, iron };
}

export function startRecruitment(
  faction: FactionState,
  settlement: Settlement,
  regimentKind: RecruitableRegimentKind,
  turn: number,
  count = 1
): { faction: FactionState; settlement: Settlement; label: string } {
  if (settlement.factionId !== faction.id) {
    throw new Error(`Faction ${faction.id} does not own settlement ${settlement.id}`);
  }
  if (!Object.hasOwn(REGIMENT_RECRUIT_SPECS, regimentKind)) {
    throw new Error(`Unknown regiment type: ${regimentKind}`);
  }
  if (!Number.isSafeInteger(count) || count < 1 || count > MAX_RECRUIT_BATCH) {
    throw new RangeError(`Recruit count must be 1 to ${MAX_RECRUIT_BATCH}, got ${count}`);
  }
  const spec = REGIMENT_RECRUIT_SPECS[regimentKind];
  const unitCost = computeEffectiveRecruitCost(regimentKind, faction);
  const label = REGIMENT_SPECS[regimentKind].label;
  const requiredBuilding = getRecruitmentLock(settlement, regimentKind);
  if (requiredBuilding !== null) {
    throw new Error(`${settlement.name} needs a ${requiredBuilding} to recruit ${label}`);
  }
  if (settlement.recruitments.length + count > MAX_RECRUIT_QUEUE) {
    throw new Error(`${settlement.name} recruit queue is full (${MAX_RECRUIT_QUEUE})`);
  }
  if (settlement.karls < unitCost.karls * count) {
    throw new Error(`Insufficient Karls to recruit ${label}`);
  }
  if (settlement.food < unitCost.food * count) {
    throw new Error(`Insufficient food to recruit ${label}`);
  }
  const cost: ResourceBundle = {
    timber: 0,
    iron: unitCost.iron * count,
    stone: 0,
    silver: unitCost.silver * count
  };
  if (!canAfford(faction.treasury, cost)) {
    throw new Error(`Insufficient resources to recruit ${label}`);
  }

  const costPaid: RecruitmentCost = unitCost;
  const recruitments = [...settlement.recruitments];
  let serial = 0;
  for (let i = 0; i < count; i++) {
    let id: string;
    do {
      id = `${regimentKind}-t${turn}-${serial++}`;
    } while (recruitments.some((r) => r.id === id));
    recruitments.push({
      id,
      regimentKind,
      buildingKind: spec.buildingKind,
      startedTurn: turn,
      halfTurnsLeft: spec.halfTurns,
      costPaid
    });
  }
  return {
    faction: { ...faction, treasury: subtractResources(faction.treasury, cost) },
    settlement: {
      ...settlement,
      karls: settlement.karls - spec.karls * count,
      food: settlement.food - spec.food * count,
      recruitments
    },
    label: count === 1 ? label : `${label} ×${count}`
  };
}

export function cancelRecruitment(
  faction: FactionState,
  settlement: Settlement,
  orderId: string,
  turn: number
): { faction: FactionState; settlement: Settlement; label: string; fullRefund: boolean } {
  if (settlement.factionId !== faction.id) {
    throw new Error(`Faction ${faction.id} does not own settlement ${settlement.id}`);
  }
  const order = settlement.recruitments.find((r) => r.id === orderId);
  if (!order) {
    throw new Error(`${settlement.name} has no recruitment order ${orderId}`);
  }
  const fullRefund = order.startedTurn === turn;
  const refundShare = (amount: number): number => (fullRefund ? amount : Math.floor(amount / 2));
  const refund: ResourceBundle = {
    timber: 0,
    iron: refundShare(order.costPaid.iron),
    stone: 0,
    silver: refundShare(order.costPaid.silver)
  };
  return {
    faction: { ...faction, treasury: addResources(faction.treasury, refund) },
    settlement: {
      ...settlement,
      karls: settlement.karls + refundShare(order.costPaid.karls),
      food: settlement.food + refundShare(order.costPaid.food),
      recruitments: settlement.recruitments.filter((r) => r !== order)
    },
    label: REGIMENT_SPECS[order.regimentKind].label,
    fullRefund
  };
}

export const THRALL_CONSTANTS = {
  saleSilver: 20,
  freeRenown: 1
} as const;

export const FEAST_CONSTANTS = {
  foodBase: 20,
  foodPer10Karls: 4,
  silverBase: 30,
  silverPer10Karls: 6,
  renown: 3,
  cohesionGain: 10,
  cooldownTurns: 5
} as const;

export function computeFeastCost(
  karls: number,
  faction?: FactionState
): { food: number; silver: number } {
  const tens = Math.floor(karls / 10);
  const baseFood = FEAST_CONSTANTS.foodBase + tens * FEAST_CONSTANTS.foodPer10Karls;
  const baseSilver = FEAST_CONSTANTS.silverBase + tens * FEAST_CONSTANTS.silverPer10Karls;
  const discount = faction ? computeFactionFeastBonuses(faction).costDiscountPct : 0;
  if (discount <= 0) return { food: baseFood, silver: baseSilver };
  const mult = 100 - discount;
  return {
    food: Math.max(1, Math.floor((baseFood * mult) / 100)),
    silver: Math.max(1, Math.floor((baseSilver * mult) / 100))
  };
}

export function computeEffectiveFeastCooldown(faction?: FactionState): number {
  const reduction = faction ? computeFactionFeastBonuses(faction).cooldownReduction : 0;
  return Math.max(1, FEAST_CONSTANTS.cooldownTurns - reduction);
}

export function computeEffectiveFeastRewards(
  faction?: FactionState
): { readonly renown: number; readonly cohesionGain: number } {
  const bonuses = faction ? computeFactionFeastBonuses(faction) : null;
  return {
    renown: FEAST_CONSTANTS.renown + (bonuses?.renownBonus ?? 0),
    cohesionGain: FEAST_CONSTANTS.cohesionGain + (bonuses?.cohesionBonus ?? 0)
  };
}

export function computeEffectiveThrallSaleSilver(faction?: FactionState): number {
  const bonusPct = faction ? computeFactionThrallBonuses(faction).saleSilverBonusPct : 0;
  return Math.floor((THRALL_CONSTANTS.saleSilver * (100 + bonusPct)) / 100);
}

export function computeEffectiveFreeThrallsRenown(count: number, faction?: FactionState): number {
  const bonusPerFour = faction ? computeFactionThrallBonuses(faction).freeRenownPerFour : 0;
  return count * THRALL_CONSTANTS.freeRenown + Math.floor(count / 4) * bonusPerFour;
}

function assertThrallCount(settlement: Settlement, count: number): void {
  if (!Number.isSafeInteger(count) || count < 1) {
    throw new RangeError(`Thrall count must be a positive integer, got ${count}`);
  }
  if (count > settlement.thralls) {
    throw new Error(`${settlement.name} only holds ${settlement.thralls} thralls`);
  }
}

export function sellThralls(
  faction: FactionState,
  settlement: Settlement,
  count: number
): { faction: FactionState; settlement: Settlement; silverEarned: number } {
  if (settlement.factionId !== faction.id) {
    throw new Error(`Faction ${faction.id} does not own settlement ${settlement.id}`);
  }
  if (faction.religion.faithPath === "CHRISTIAN") {
    throw new Error("Christian doctrine forbids selling thralls");
  }
  assertThrallCount(settlement, count);
  const proceeds = count * computeEffectiveThrallSaleSilver(faction);
  return {
    faction: {
      ...faction,
      treasury: addResources(faction.treasury, { timber: 0, iron: 0, stone: 0, silver: proceeds })
    },
    settlement: { ...settlement, thralls: settlement.thralls - count },
    silverEarned: proceeds
  };
}

export function freeThralls(
  faction: FactionState,
  settlement: Settlement,
  count: number
): { faction: FactionState; settlement: Settlement; renownGained: number } {
  if (settlement.factionId !== faction.id) {
    throw new Error(`Faction ${faction.id} does not own settlement ${settlement.id}`);
  }
  assertThrallCount(settlement, count);
  const renownGained = computeEffectiveFreeThrallsRenown(count, faction);
  return {
    faction: { ...faction, renown: faction.renown + renownGained },
    settlement: {
      ...settlement,
      thralls: settlement.thralls - count,
      karls: settlement.karls + count
    },
    renownGained
  };
}

export function holdFeast(
  faction: FactionState,
  settlement: Settlement,
  turn: number
): { faction: FactionState; settlement: Settlement; renownGained: number; cohesionGained: number } {
  if (settlement.factionId !== faction.id) {
    throw new Error(`Faction ${faction.id} does not own settlement ${settlement.id}`);
  }
  if (settlement.kind) {
    throw new Error(`${settlement.name} is too small to hold a feast`);
  }
  const cooldown = computeEffectiveFeastCooldown(faction);
  if (settlement.lastFeastTurn > 0 && turn - settlement.lastFeastTurn < cooldown) {
    const wait = cooldown - (turn - settlement.lastFeastTurn);
    throw new Error(`${settlement.name} feasted recently; wait ${wait} more turns`);
  }
  const cost = computeFeastCost(settlement.karls, faction);
  if (settlement.food < cost.food) {
    throw new Error(`Insufficient food for a feast at ${settlement.name}`);
  }
  if (!canAfford(faction.treasury, { timber: 0, iron: 0, stone: 0, silver: cost.silver })) {
    throw new Error(`Insufficient silver for a feast at ${settlement.name}`);
  }
  const rewards = computeEffectiveFeastRewards(faction);
  return {
    faction: {
      ...faction,
      renown: faction.renown + rewards.renown,
      treasury: subtractResources(faction.treasury, { timber: 0, iron: 0, stone: 0, silver: cost.silver })
    },
    settlement: {
      ...settlement,
      food: settlement.food - cost.food,
      cohesion: Math.min(100, settlement.cohesion + rewards.cohesionGain),
      lastFeastTurn: turn
    },
    renownGained: rewards.renown,
    cohesionGained: rewards.cohesionGain
  };
}

export function cancelDisallowedFaithConstructions(
  faction: FactionState,
  settlements: Settlement[],
  currentTurn: number,
  events: TurnEvent[]
): FactionState {
  let currentFaction = faction;
  for (let i = 0; i < settlements.length; i++) {
    const s = settlements[i]!;
    if (s.factionId !== currentFaction.id) continue;
    for (const active of s.constructions) {
      if (!active.buildingKind) continue;
      if (!canBuildFaithBuilding(currentFaction.religion, active.buildingKind, active.targetTier).allowed) {
        const cancelled = cancelSettlementConstruction(currentFaction, settlements[i]!, active.buildingKind);
        currentFaction = cancelled.faction;
        settlements[i] = cancelled.settlement;
        events.push({
          turn: currentTurn,
          kind: "CONSTRUCTION_CANCELLED",
          message: `${s.name} cancelled disallowed ${active.buildingKind} construction after faith change (50% refunded)`
        });
      }
    }
  }
  return currentFaction;
}

export function computePillageBaseLoot(settlement: Settlement): number {
  return 20 + settlement.hallTier * 10 + settlement.buildings.length * 6;
}

export function pillageSettlement(
  turn: number,
  faction: FactionState,
  warband: Warband,
  settlement: Settlement,
  map: HexMap | null,
  victimFaction?: FactionState,
  sieges: readonly SiegeState[] = []
): {
  faction: FactionState;
  victimFaction?: FactionState;
  warband: Warband;
  settlement: Settlement;
  silverLooted: number;
} {
  if (warband.factionId !== faction.id) {
    throw new Error(`Warband ${warband.id} not owned by faction ${faction.id}`);
  }
  if (warband.fieldDrill) {
    throw new Error(`Cannot pillage with ${warband.name} while Field Drill is active`);
  }
  if (getWarbandStance(warband) === "FORCED_MARCH" || getWarbandStance(warband) === "ENCAMP") {
    throw new Error(`Cannot pillage with ${warband.name} in its current stance`);
  }
  if (warband.embarked) {
    throw new Error("Embarked warbands cannot pillage a settlement directly");
  }
  if (warband.remainingMp <= 0) {
    throw new Error(`Warband ${warband.name} has no remaining MP to pillage`);
  }
  if (settlement.factionId === faction.id) {
    throw new Error("Cannot pillage your own settlement");
  }
  if (sieges.some((s) => s.settlementId === settlement.id)) {
    throw new Error("Cannot pillage a settlement currently under siege");
  }
  if (sieges.some((s) => s.besiegerWarbandId === warband.id)) {
    throw new Error("Besieging warbands cannot pillage while maintaining a siege");
  }
  const pillageCooldown = Math.max(
    1,
    6 - computeFactionExpeditionBonuses(faction).pillageCooldownReduction
  );
  if (settlement.lastPillagedTurn > 0 && turn - settlement.lastPillagedTurn < pillageCooldown) {
    throw new Error("Settlement was recently pillaged");
  }
  if (hexDistance(warband.coord, settlement.coord) !== 1) {
    throw new Error(
      `Warband ${warband.name} must be adjacent to ${settlement.name} to pillage`
    );
  }
  if (map) {
    const wbTile = map.getTile(warband.coord);
    if (!wbTile || !isLandPassable(wbTile)) {
      throw new Error(`Warband ${warband.name} must stand on passable land to pillage`);
    }
  }
  return applyPillageLoot(turn, faction, warband, settlement, victimFaction);
}

export function applyPillageLoot(
  turn: number,
  faction: FactionState,
  warband: Warband,
  settlement: Settlement,
  victimFaction?: FactionState
): ReturnType<typeof pillageSettlement> {
  const baseLoot = computePillageBaseLoot(settlement);
  const stolenFromTreasury = victimFaction
    ? Math.min(victimFaction.treasury.silver, baseLoot)
    : 0;
  const localPlunder = Math.min(10, settlement.food);
  const lootBonusPct =
    100 + computeFactionRaidLootBonusPct(faction) + computeLordRaidLootBonusPct(warband.commander);
  const silverLooted = Math.floor(((stolenFromTreasury + localPlunder) * lootBonusPct) / 100);
  const combatRenownBonusPct = computeFactionCombatRenownBonusPct(faction);
  const basePillageRenown = 5;
  const renownGain =
    combatRenownBonusPct > 0
      ? Math.max(
          basePillageRenown + 1,
          Math.floor((basePillageRenown * (100 + combatRenownBonusPct)) / 100)
        )
      : basePillageRenown;
  const nextBuildings = degradeBuildingMasteryOnPillage(settlement.buildings, false);

  const nextVictimFaction: FactionState | undefined = victimFaction
    ? {
        ...victimFaction,
        treasury: {
          ...victimFaction.treasury,
          silver: assertSafeInt(
            victimFaction.treasury.silver - stolenFromTreasury,
            "treasury.silver"
          )
        }
      }
    : undefined;

  const nextCommander = warband.commander
    ? awardLordXp(warband.commander, LORD_XP_AWARDS.VILLAGE_OR_PILLAGE).lord
    : undefined;
  const triggerHitAndRun = hasHitAndRunRaids(faction) && warband.lastHitAndRunTurn !== turn;
  return {
    faction: {
      ...faction,
      renown: assertSafeInt(faction.renown + renownGain, `renown (${faction.id})`),
      treasury: {
        ...faction.treasury,
        silver: assertSafeInt(faction.treasury.silver + silverLooted, "treasury.silver")
      },
      religion: {
        ...faction.religion,
        foreignContactCount: assertSafeInt(
          faction.religion.foreignContactCount + 1,
          "foreignContactCount"
        )
      }
    },
    ...(nextVictimFaction ? { victimFaction: nextVictimFaction } : {}),
    warband: {
      ...warband,
      ...(nextCommander ? { commander: nextCommander } : {}),
      remainingMp: triggerHitAndRun ? Math.floor(warband.maxMp / 2) : 0,
      ...(triggerHitAndRun ? { lastHitAndRunTurn: turn } : {})
    },
    settlement: {
      ...settlement,
      cohesion: Math.max(0, settlement.cohesion - 12),
      food: Math.max(0, settlement.food - 15),
      buildings: nextBuildings,
      lastPillagedTurn: turn
    },
    silverLooted
  };
}

export function computeMonthlySettlementYield(
  seasonYield: SettlementYieldPreview,
  monthInSeason: number
): SettlementYieldPreview {
  const foodProduced = seasonalShare(seasonYield.foodProduced, monthInSeason);
  const foodConsumed = seasonalShare(seasonYield.foodConsumed, monthInSeason);
  return {
    foodProduced,
    foodConsumed,
    netFood: foodProduced - foodConsumed,
    timber: seasonalShare(seasonYield.timber, monthInSeason),
    iron: seasonalShare(seasonYield.iron, monthInSeason),
    stone: seasonalShare(seasonYield.stone, monthInSeason),
    silver: seasonalShare(seasonYield.silver, monthInSeason),
    renown: seasonalShare(seasonYield.renown, monthInSeason),
    cohesionTarget: seasonYield.cohesionTarget,
    slaveRevoltRiskPct: seasonYield.slaveRevoltRiskPct
  };
}

function applyCompletedBuilding(buildings: SettlementBuilding[], kind: BuildingKind, tier: number): void {
  const idx = buildings.findIndex((b) => b.kind === kind);
  if (idx >= 0) {
    const existing = buildings[idx]!;
    buildings[idx] = {
      kind,
      tier,
      masteryXp: existing.masteryXp,
      idleTurns: existing.idleTurns
    };
  } else {
    buildings.push({
      kind,
      tier,
      masteryXp: 0,
      idleTurns: 0
    });
    buildings.sort((a, b) => (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0));
  }
}

function placeRecruitedRegiment(
  warbands: readonly Warband[],
  faction: FactionState,
  settlement: Settlement,
  regiment: Regiment,
  season: Season
): Warband[] {
  const mpBonus = computeFactionWarbandMpBonus(faction, false);
  const scouts = REGIMENT_SPECS[regiment.kind].detectsStealth;
  const idx = warbands.findIndex(
    (w) =>
      w.factionId === settlement.factionId &&
      w.regiments.every((r) => REGIMENT_SPECS[r.kind].detectsStealth) === scouts &&
      !w.embarked &&
      w.regiments.length < MAX_REGIMENTS_PER_WARBAND &&
      axialEquals(w.coord, settlement.coord)
  );
  if (idx >= 0) {
    const host = warbands[idx]!;
    const regiments = [...host.regiments, regiment];
    const maxMp = computeWarbandMaxMp(regiments, host.commander, mpBonus);
    const joined: Warband = {
      ...host,
      regiments,
      maxMp,
      remainingMp: Math.min(host.remainingMp, computeSeasonalWarbandMaxMp({ maxMp }, season, faction))
    };
    return warbands.map((w, i) => (i === idx ? joined : w));
  }
  const maxMp = computeWarbandMaxMp([regiment], undefined, mpBonus);
  return [
    ...warbands,
    {
      id: `warband-${regiment.id}`,
      factionId: settlement.factionId,
      name: `${settlement.name} ${scouts ? "Scouts" : "Levy"}`,
      coord: settlement.coord,
      regiments: [regiment],
      maxMp,
      remainingMp: computeSeasonalWarbandMaxMp({ maxMp }, season, faction),
      embarked: false,
      fleetMode: "naval_shallow",
      fieldDrill: false
    }
  ];
}

export function resolveRecruitmentForTurn(
  turn: number,
  factionMap: Map<string, FactionState>,
  settlements: readonly Settlement[],
  warbands: readonly Warband[],
  events: TurnEvent[],
  season: Season,
  sieges: readonly SiegeState[] = []
): { settlements: Settlement[]; warbands: Warband[] } {
  const nextSettlements: Settlement[] = [...settlements];
  let nextWarbands: Warband[] = [];

  for (const wb of warbands) {
    const faction = factionMap.get(wb.factionId);
    const orders = wb.recruitments ?? [];
    if (!faction || orders.length === 0) {
      nextWarbands.push(wb);
      continue;
    }

    const cleaned = cancelInvalidWarbandRecruitments(
      faction,
      wb,
      nextSettlements,
      turn,
      sieges,
      events
    );
    factionMap.set(faction.id, cleaned.faction);
    const activeOrders = cleaned.warband.recruitments ?? [];
    if (activeOrders.length === 0) {
      nextWarbands.push(cleaned.warband);
      continue;
    }

    let usedQuarterTurns = 0;
    const remainingOrders: WarbandRecruitmentOrder[] = [];
    const regiments = [...cleaned.warband.regiments];

    for (const order of activeOrders) {
      const supply = nextSettlements.find((s) => s.id === order.settlementId);
      const orderCap = getWarbandRecruitQuarterTurnsPerTurn(cleaned.warband, supply);
      const budget = Math.max(0, orderCap - usedQuarterTurns);
      if (budget <= 0 || regiments.length >= MAX_REGIMENTS_PER_WARBAND) {
        remainingOrders.push(order);
        continue;
      }
      const spent = Math.min(budget, order.quarterTurnsLeft);
      usedQuarterTurns += spent;
      if (order.quarterTurnsLeft > spent) {
        remainingOrders.push({ ...order, quarterTurnsLeft: order.quarterTurnsLeft - spent });
        continue;
      }
      const spec = REGIMENT_RECRUIT_SPECS[order.regimentKind];
      const regSpec = REGIMENT_SPECS[order.regimentKind];
      const trainedAt =
        supply?.buildings.find((b) => b.kind === spec.buildingKind)?.tier ?? spec.buildingMinTier;
      const startXp = computeFactionRecruitStartXp(cleaned.faction);
      const gearTier = hasRoyalArmories(cleaned.faction)
        ? cleaned.faction.unlockedGearTier
        : Math.min(
            cleaned.faction.unlockedGearTier,
            Math.max(0, (trainedAt - spec.buildingMinTier) * RECRUIT_GEAR_PER_BUILDING_TIER)
          );
      const regiment: Regiment = {
        id: `rec-${wb.id}-${order.id}`,
        kind: order.regimentKind,
        count: regSpec.maxCount,
        maxCount: regSpec.maxCount,
        xp: startXp,
        gearTier,
        turnsSinceCombat: 0,
        peakRank: getRegimentRank(startXp)
      };
      regiments.push(regiment);
      events.push({
        turn,
        kind: "RECRUITMENT_COMPLETED",
        factionId: wb.factionId,
        message: `${wb.name} recruited ${regSpec.label}${supply ? ` from ${supply.name}` : ""}`
      });
    }

    const mpBonus = computeFactionWarbandMpBonus(cleaned.faction, cleaned.warband.embarked);
    const maxMp = computeWarbandMaxMp(regiments, cleaned.warband.commander, mpBonus);
    const stance = getWarbandStance(cleaned.warband);
    const baseSeasonalMp = computeSeasonalWarbandMaxMp({ maxMp }, season, cleaned.faction);
    const stanceCap =
      stance === "FIELD_DRILL"
        ? 0
        : Math.floor((baseSeasonalMp * WARBAND_STANCE_SPECS[stance].mpMultPct) / 100);
    const { recruitments: _prev, ...baseWb } = cleaned.warband;
    nextWarbands.push({
      ...baseWb,
      regiments,
      maxMp,
      remainingMp: Math.min(cleaned.warband.remainingMp, stanceCap),
      ...(remainingOrders.length > 0 ? { recruitments: remainingOrders } : {})
    });
  }

  // Legacy settlement recruitments (always empty for new games, kept safe for any synthetic tests)
  for (let si = 0; si < nextSettlements.length; si++) {
    const s = nextSettlements[si]!;
    const faction = factionMap.get(s.factionId);
    if (!faction || s.recruitments.length === 0) continue;

    const remainingOrders: RecruitmentOrder[] = [];
    const laneBudget = new Map<RecruitmentOrder["buildingKind"], number>();
    for (const order of s.recruitments) {
      const budget = laneBudget.get(order.buildingKind) ?? HALF_TURNS_PER_TURN;
      const spent = Math.min(budget, order.halfTurnsLeft);
      laneBudget.set(order.buildingKind, budget - spent);
      if (order.halfTurnsLeft > spent) {
        remainingOrders.push(spent === 0 ? order : { ...order, halfTurnsLeft: order.halfTurnsLeft - spent });
        continue;
      }
      const regSpec = REGIMENT_SPECS[order.regimentKind];
      const spec = REGIMENT_RECRUIT_SPECS[order.regimentKind];
      const trainedAt = s.buildings.find((b) => b.kind === spec.buildingKind)?.tier ?? spec.buildingMinTier;
      const startXp = computeFactionRecruitStartXp(faction);
      const gearTier = hasRoyalArmories(faction)
        ? faction.unlockedGearTier
        : Math.min(
            faction.unlockedGearTier,
            (trainedAt - spec.buildingMinTier) * RECRUIT_GEAR_PER_BUILDING_TIER
          );
      const regiment: Regiment = {
        id: `rec-${s.id}-${order.id}`,
        kind: order.regimentKind,
        count: regSpec.maxCount,
        maxCount: regSpec.maxCount,
        xp: startXp,
        gearTier,
        turnsSinceCombat: 0,
        peakRank: getRegimentRank(startXp)
      };
      nextWarbands = placeRecruitedRegiment(nextWarbands, faction, s, regiment, season);
      events.push({
        turn,
        kind: "RECRUITMENT_COMPLETED",
        factionId: s.factionId,
        message: `${s.name} recruited ${regSpec.label}`
      });
    }
    nextSettlements[si] = { ...s, recruitments: remainingOrders };
  }

  return { settlements: nextSettlements, warbands: nextWarbands };
}

export function resolveEconomyAndSeasonTurn(
  turn: number,
  resolvingSeason: Season,
  resolvingMonthInSeason: number,
  nextSeason: Season,
  factionMap: Map<string, FactionState>,
  settlements: readonly Settlement[],
  warbands: readonly Warband[],
  events: TurnEvent[],
  siegesBySettlement?: ReadonlyMap<string, SiegeYieldModifier>,
  diplomaticRelations?: readonly DiplomaticRelation[]
): { settlements: Settlement[]; warbands: Warband[] } {
  const nextSettlements: Settlement[] = [];

  for (const s of settlements) {
    let currentFaction = factionMap.get(s.factionId);
    if (!currentFaction) {
      nextSettlements.push(s);
      continue;
    }

    const siegeMod = siegesBySettlement?.get(s.id) ?? null;
    const isBesieged = siegeMod !== null;
    const yieldInfo = computeMonthlySettlementYield(
      computeSettlementYield(
        s,
        resolvingSeason,
        siegeMod,
        currentFaction,
        diplomaticRelations
      ),
      resolvingMonthInSeason
    );
    let hallTier = s.hallTier;
    const masteryGainPct = getFactionMasteryGainPct(currentFaction);
    const idleGraceBonus = computeFactionWorkshopIdleGraceBonus(currentFaction);
    const idleDecayScalePct = computeFactionWorkshopIdleDecayScalePct(currentFaction);
    const activeProduction = !isBesieged && s.karls + s.thralls > 0;
    let buildings: SettlementBuilding[] = s.buildings.map((b) =>
      advanceBuildingMastery(
        b,
        activeProduction,
        masteryGainPct,
        resolvingMonthInSeason,
        idleGraceBonus,
        idleDecayScalePct
      )
    );
    const constructions: ActiveConstruction[] = [];
    for (const construction of s.constructions) {
      const remaining = construction.turnsRemaining - 1;
      if (remaining > 0) {
        constructions.push({ ...construction, turnsRemaining: remaining });
        continue;
      }
      if (construction.action === "UPGRADE_HALL") {
        hallTier = construction.targetTier as HallTier;
        events.push({
          turn,
          kind: "CONSTRUCTION_COMPLETED",
          factionId: currentFaction.id,
          message: `${s.name} upgraded to ${HALL_TIER_SPECS[hallTier].label}`
        });
      } else if (construction.buildingKind) {
        const kind = construction.buildingKind;
        if (!canBuildFaithBuilding(currentFaction.religion, kind, construction.targetTier).allowed) {
          const cancelled = cancelSettlementConstruction(currentFaction, s, kind);
          currentFaction = cancelled.faction;
          factionMap.set(currentFaction.id, currentFaction);
          events.push({
            turn,
            kind: "CONSTRUCTION_CANCELLED",
            factionId: currentFaction.id,
            message: `${s.name} cancelled disallowed ${kind} construction (50% refunded)`
          });
        } else {
          applyCompletedBuilding(buildings, kind, construction.targetTier);
          const spec = BUILDING_SPECS[kind].tiers[construction.targetTier - 1];
          events.push({
            turn,
            kind: "CONSTRUCTION_COMPLETED",
            factionId: currentFaction.id,
            message: `${s.name} completed ${spec?.label ?? kind}`
          });
        }
      }
    }

    // Recompute capacity after any completed Hall / Granary construction
    const draftAfterBuild: Settlement = {
      ...s,
      hallTier,
      buildings,
      constructions
    };
    const cap = computeSettlementCapacity(draftAfterBuild, currentFaction);
    const effectiveGranaryCap = cap.granaryCap;

    // Besieged settlements have food & cohesion handled authoritatively by resolveSiegesForTurn
    let nextFood = s.food;
    let granaryOverflowSilver = 0;
    let nextCohesion = s.cohesion;
    let nextKarls = s.karls;
    let nextThralls = s.thralls;
    let nextRefugees = s.refugees;
    const karlFloor = Math.min(s.karls, 10);

    if (!isBesieged) {
      const rawFood = s.food + yieldInfo.netFood;
      const famine = rawFood < 0;
      nextFood = Math.max(0, Math.min(effectiveGranaryCap, rawFood));
      const overflowDivisor = hasGranaryOverflowOneToOne(currentFaction)
        ? 1
        : GRANARY_OVERFLOW_FOOD_PER_SILVER;
      granaryOverflowSilver = Math.floor(
        Math.max(0, rawFood - effectiveGranaryCap) / overflowDivisor
      );

      if (famine) {
        nextCohesion = Math.max(0, nextCohesion - seasonalShare(10, resolvingMonthInSeason));
        events.push({
          turn,
          kind: "FAMINE",
          factionId: currentFaction.id,
          message: `${s.name} suffered famine (empty granary)`
        });
      } else if (nextCohesion < yieldInfo.cohesionTarget) {
        nextCohesion = Math.min(
          yieldInfo.cohesionTarget,
          nextCohesion + seasonalShare(3, resolvingMonthInSeason)
        );
      } else if (nextCohesion > yieldInfo.cohesionTarget) {
        nextCohesion = Math.max(
          yieldInfo.cohesionTarget,
          nextCohesion - seasonalShare(3, resolvingMonthInSeason)
        );
      }

      if (famine) {
        nextKarls = Math.max(
          karlFloor,
          nextKarls -
            seasonalShare(Math.max(2, Math.floor(nextKarls / 20)), resolvingMonthInSeason)
        );
        nextThralls = Math.max(
          0,
          nextThralls - seasonalShare(Math.floor(nextThralls / 15), resolvingMonthInSeason)
        );
      } else if (nextFood > yieldInfo.foodConsumed && nextCohesion >= 45) {
        const freePopSpace = Math.max(0, cap.popCap - (nextKarls + nextThralls + nextRefugees));
        const popGrowthBonusPct = computeFactionPopGrowthBonusPct(currentFaction);
        const growth = Math.min(
          freePopSpace,
          seasonalShare(
            Math.max(1, Math.floor((nextKarls * (100 + popGrowthBonusPct)) / 3000)),
            resolvingMonthInSeason
          )
        );
        nextKarls += growth;
        if (currentFaction.religion.faithPath !== "CHRISTIAN") {
          const thrallRoom = Math.max(
            0,
            Math.min(
              computeThrallCap(draftAfterBuild) - nextThralls,
              cap.popCap - (nextKarls + nextThralls + nextRefugees)
            )
          );
          nextThralls += Math.min(
            thrallRoom,
            seasonalShare(computeThrallGrowth(draftAfterBuild), resolvingMonthInSeason)
          );
        }
      }

      if (nextRefugees > 0 && nextCohesion >= 50) {
        const assimDiv = hasFastAssimilation(currentFaction) ? 2 : 4;
        const assimilated = Math.min(
          nextRefugees,
          seasonalShare(Math.max(1, Math.floor(nextRefugees / assimDiv)), resolvingMonthInSeason)
        );
        nextRefugees -= assimilated;
        nextKarls += assimilated;
      }
    } else {
      nextFood = Math.max(0, Math.min(effectiveGranaryCap, s.food));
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

    const nextRenown = assertSafeInt(
      currentFaction.renown + yieldInfo.renown,
      `renown (${currentFaction.id})`
    );
    factionMap.set(currentFaction.id, {
      ...currentFaction,
      renown: nextRenown,
      treasury: addResources(currentFaction.treasury, {
        timber: yieldInfo.timber,
        iron: yieldInfo.iron,
        stone: yieldInfo.stone,
        silver: yieldInfo.silver + granaryOverflowSilver
      })
    });

    const recoveryPerTurn = seasonalShare(
      computeFactionGarrisonRecoveryPerTurn(currentFaction),
      resolvingMonthInSeason
    );
    const besiegedRecovery =
      isBesieged && nextFood > 0 && hasBesiegedGarrisonRecovery(currentFaction)
        ? Math.floor(recoveryPerTurn / 2)
        : 0;
    const nextGarrisonCasualties = isBesieged
      ? Math.max(0, s.garrisonCasualties - besiegedRecovery)
      : Math.max(0, s.garrisonCasualties - recoveryPerTurn);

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

  // Accumulate Scholar research points per faction
  for (const [fId, fState] of factionMap.entries()) {
    const resGain = seasonalShare(
      computeFactionResearchPerTurn(fState, nextSettlements),
      resolvingMonthInSeason
    );
    if (resGain > 0) {
      factionMap.set(fId, {
        ...fState,
        research: assertSafeInt(fState.research + resGain, `research (${fId})`)
      });
    }
  }

  for (const [fId, fState] of factionMap.entries()) {
    const freeSilver = HOARD_UPKEEP_FREE_SILVER + computeFactionHoardFreeSilverBonus(fState);
    const upkeep = Math.floor(Math.max(0, fState.treasury.silver - freeSilver) / HOARD_UPKEEP_DIVISOR);
    if (upkeep > 0) {
      factionMap.set(fId, { ...fState, treasury: { ...fState.treasury, silver: fState.treasury.silver - upkeep } });
    }
  }

  // Deduct army upkeep for evolved/elite regiments (Tier I levies have 0 upkeep)
  const bankruptFactions = new Set<FactionId>();
  for (const wb of warbands) {
    const wbFaction = factionMap.get(wb.factionId);
    if (!wbFaction) continue;
    const upkeep = computeWarbandUpkeepSilver(wb);
    if (upkeep > 0) {
      if (wbFaction.treasury.silver < upkeep) {
        bankruptFactions.add(wbFaction.id);
      }
      factionMap.set(wbFaction.id, {
        ...wbFaction,
        treasury: {
          ...wbFaction.treasury,
          silver: Math.max(0, wbFaction.treasury.silver - upkeep)
        }
      });
    }
  }
  for (const fId of bankruptFactions) {
    const f = factionMap.get(fId);
    if (f) {
      events.push({
        turn,
        kind: "TRAINING_HALTED",
        factionId: fId,
        message: `${f.name} ran out of silver for elite army upkeep — replenishment halted and unpaid elites suffer desertion`
      });
    }
  }

  // Apply winter attrition, casualty replenishment, Lord passive XP, and stance-aware seasonal MP
  const resolvingMod = SEASON_MODIFIERS[resolvingSeason];
  const nextWarbands: Warband[] = [];
  const winterLosses = new Map<string, { men: number; warbands: number }>();

  for (const wb of warbands) {
    const wbFaction = factionMap.get(wb.factionId);
    const isBankrupt = bankruptFactions.has(wb.factionId);
    const stance = getWarbandStance(wb);
    const stanceSpec = WARBAND_STANCE_SPECS[stance];
    const standingOnBesiegedHold = nextSettlements.some(
      (s) =>
        (siegesBySettlement?.has(s.id) ?? false) &&
        s.coord.q === wb.coord.q &&
        s.coord.r === wb.coord.r
    );
    const nearbyFriendlyHold = nextSettlements.find(
      (s) =>
        s.factionId === wb.factionId &&
        !(siegesBySettlement?.has(s.id) ?? false) &&
        hexDistance(s.coord, wb.coord) <= 1
    );
    const shelterRadius = wbFaction
      ? computeFactionWinterDisasterBonuses(wbFaction).winterAttritionShelterRadius
      : 0;
    const sheltered =
      stanceSpec.winterAttritionImmune ||
      nextSettlements.some(
        (s) =>
          s.factionId === wb.factionId &&
          hexDistance(s.coord, wb.coord) <= shelterRadius
      );

    const factionAttritionScale = wbFaction ? getFactionWinterAttritionScalePct(wbFaction) : 100;
    const lordReliefPct = computeLordWinterAttritionReliefPct(wb.commander);
    const effectiveAttritionScale = Math.floor((factionAttritionScale * (100 - lordReliefPct)) / 100);
    const scaledBp = seasonalShare(
      resolvingMod.winterAttritionPct * effectiveAttritionScale,
      resolvingMonthInSeason
    );

    let nextRegiments = wb.regiments;
    if (scaledBp > 0 && !sheltered) {
      let lost = 0;
      nextRegiments = wb.regiments.map((reg) => {
        if (reg.count <= 10) return reg;
        const loss = Math.max(1, Math.floor((reg.count * scaledBp) / 10_000));
        const nextCount = Math.max(10, reg.count - loss);
        lost += reg.count - nextCount;
        return { ...reg, count: nextCount };
      });
      if (lost > 0) {
        const total = winterLosses.get(wb.factionId) ?? { men: 0, warbands: 0 };
        winterLosses.set(wb.factionId, { men: total.men + lost, warbands: total.warbands + 1 });
      }
    }

    if (isBankrupt) {
      nextRegiments = nextRegiments.map((reg) => {
        if (REGIMENT_SPECS[reg.kind].upkeepSilver <= 0 || reg.count <= 10) return reg;
        const desertion = Math.max(1, Math.floor((reg.count * 5) / 100));
        return { ...reg, count: Math.max(10, reg.count - desertion) };
      });
    }

    // Casualty replenishment when near a friendly unbesieged hold (not exposed in winter!) or in ENCAMP stance (never when besieged or bankrupt)
    const canReplenish =
      !isBankrupt &&
      !wb.embarked &&
      !standingOnBesiegedHold &&
      stance !== "FORCED_MARCH" &&
      (stance === "ENCAMP" ||
        (nearbyFriendlyHold !== undefined &&
          nearbyFriendlyHold.food > 0 &&
          (resolvingSeason !== "Winter" || sheltered)));
    if (canReplenish) {
      const baseReplenishPct =
        (nearbyFriendlyHold !== undefined ? 12 : 0) +
        stanceSpec.encampReplenishPct +
        computeLordReplenishmentBonusPct(wb.commander);
      if (baseReplenishPct > 0) {
        nextRegiments = nextRegiments.map((reg) => {
          if (reg.count >= reg.maxCount) return reg;
          const healed = Math.max(1, Math.floor((reg.maxCount * baseReplenishPct) / 100));
          return { ...reg, count: Math.min(reg.maxCount, reg.count + healed) };
        });
      }
    }

    // Passive turn XP for Lords
    let nextCommander = wb.commander;
    if (nextCommander) {
      const awarded = awardLordXp(nextCommander, LORD_XP_AWARDS.PASSIVE_TURN);
      nextCommander = awarded.lord;
      if (awarded.levelsGained > 0) {
        events.push({
          turn,
          kind: "LORD_LEVELED_UP",
          factionId: wb.factionId,
          message: `${nextCommander.name} reached Level ${nextCommander.level} (+${awarded.levelsGained} skill ${awarded.levelsGained === 1 ? "point" : "points"})`
        });
      }
    }

    const factionMpBonus = wbFaction ? computeFactionWarbandMpBonus(wbFaction, wb.embarked) : 0;
    const recomputedMaxMp = computeWarbandMaxMp(nextRegiments, nextCommander, factionMpBonus);
    const baseSeasonalMp = computeSeasonalWarbandMaxMp(
      { maxMp: recomputedMaxMp },
      nextSeason,
      wbFaction
    );
    const stanceSeasonalMp =
      stance === "FIELD_DRILL"
        ? baseSeasonalMp
        : Math.floor((baseSeasonalMp * stanceSpec.mpMultPct) / 100);
    nextWarbands.push({
      ...wb,
      ...(nextCommander ? { commander: nextCommander } : {}),
      maxMp: recomputedMaxMp,
      regiments: nextRegiments,
      remainingMp: stanceSeasonalMp
    });
  }

  for (const [factionId, faction] of factionMap) {
    const loss = winterLosses.get(factionId);
    if (!loss) continue;
    events.push({
      turn,
      kind: "WINTER_ATTRITION",
      factionId,
      message: `${faction.name} lost ${loss.men} men to winter attrition (${loss.warbands} ${loss.warbands === 1 ? "warband" : "warbands"})`
    });
  }

  return { settlements: nextSettlements, warbands: nextWarbands };
}
