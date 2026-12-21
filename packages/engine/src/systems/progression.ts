import type { ShipClass } from "../combat/types.js";
import type { FactionState } from "../state/types.js";
import type { Settlement } from "./economy.js";

export type TraditionBranch = "SEA" | "AXE" | "THING" | "HEARTH";
export type ScienceBranch = "SHIPBUILDING" | "METALLURGY" | "ENGINEERING" | "AGRICULTURE";

export const TRADITION_IDS = [
  "SEA_1",
  "SEA_2",
  "SEA_3",
  "AXE_1",
  "AXE_2",
  "AXE_3",
  "THING_1",
  "THING_2",
  "THING_3",
  "HEARTH_1",
  "HEARTH_2",
  "HEARTH_3"
] as const;

export type TraditionId = (typeof TRADITION_IDS)[number];

export interface TraditionNodeSpec {
  readonly id: TraditionId;
  readonly branch: TraditionBranch;
  readonly tier: 1 | 2 | 3;
  readonly label: string;
  readonly description: string;
  readonly renownCost: number;
  readonly prereq: TraditionId | null;
}

export const TRADITION_SPECS: Readonly<Record<TraditionId, TraditionNodeSpec>> = {
  SEA_1: {
    id: "SEA_1",
    branch: "SEA",
    tier: 1,
    label: "Keel & Oar",
    description: "+5 MP for embarked warbands across coastal fjords",
    renownCost: 15,
    prereq: null
  },
  SEA_2: {
    id: "SEA_2",
    branch: "SEA",
    tier: 2,
    label: "Open-Water Mastery",
    description: "+5 additional naval MP & +5% coastal silver trade",
    renownCost: 35,
    prereq: "SEA_1"
  },
  SEA_3: {
    id: "SEA_3",
    branch: "SEA",
    tier: 3,
    label: "Sea-King's Fury",
    description: "+10 naval MP & +15 renown on settlement captures",
    renownCost: 65,
    prereq: "SEA_2"
  },
  AXE_1: {
    id: "AXE_1",
    branch: "AXE",
    tier: 1,
    label: "Shield-Brother Drill",
    description: "+5 XP/turn training speed for all drilling & yard units",
    renownCost: 15,
    prereq: null
  },
  AXE_2: {
    id: "AXE_2",
    branch: "AXE",
    tier: 2,
    label: "Huskarl Oath",
    description: "Raises Huskarl Mead Hall training cap from 260 to 300 XP (Rank 3)",
    renownCost: 35,
    prereq: "AXE_1"
  },
  AXE_3: {
    id: "AXE_3",
    branch: "AXE",
    tier: 3,
    label: "Blood & Saga",
    description: "+25% combat renown & +10% raid silver plunder",
    renownCost: 65,
    prereq: "AXE_2"
  },
  THING_1: {
    id: "THING_1",
    branch: "THING",
    tier: 1,
    label: "Allthing Custom",
    description: "+5 cohesion target across all owned holds",
    renownCost: 15,
    prereq: null
  },
  THING_2: {
    id: "THING_2",
    branch: "THING",
    tier: 2,
    label: "Law-Speaker",
    description: "Faster refugee assimilation & +2 renown/turn per hold",
    renownCost: 35,
    prereq: "THING_1"
  },
  THING_3: {
    id: "THING_3",
    branch: "THING",
    tier: 3,
    label: "High King's Peace",
    description: "+10 cohesion target & -8% thrall revolt risk",
    renownCost: 65,
    prereq: "THING_2"
  },
  HEARTH_1: {
    id: "HEARTH_1",
    branch: "HEARTH",
    tier: 1,
    label: "Winter Stores",
    description: "-15% winter food consumption across holds",
    renownCost: 15,
    prereq: null
  },
  HEARTH_2: {
    id: "HEARTH_2",
    branch: "HEARTH",
    tier: 2,
    label: "Master Guilds",
    description: "+50% Workshop Craftsman mastery XP gain",
    renownCost: 35,
    prereq: "HEARTH_1"
  },
  HEARTH_3: {
    id: "HEARTH_3",
    branch: "HEARTH",
    tier: 3,
    label: "Heart of the North",
    description: "-50% winter field attrition & +10% all settlement yields",
    renownCost: 65,
    prereq: "HEARTH_2"
  }
};

export const SCIENCE_IDS = [
  "SHIP_KARVE",
  "SHIP_KNARR",
  "SHIP_DRAKKAR",
  "METAL_BOG_IRON",
  "METAL_STEEL",
  "METAL_MAIL_DANE_AXE",
  "ENG_PALISADES",
  "ENG_SIEGE_CRAFT",
  "ENG_STONE_KEEPS",
  "AGRI_IRON_PLOW",
  "AGRI_SUNSTONE",
  "AGRI_HERBAL_MED"
] as const;

export type ScienceId = (typeof SCIENCE_IDS)[number];

export interface ScienceNodeSpec {
  readonly id: ScienceId;
  readonly branch: ScienceBranch;
  readonly tier: 1 | 2 | 3;
  readonly label: string;
  readonly description: string;
  readonly researchCost: number;
  readonly prereq: ScienceId | null;
  readonly unlocksGearTier?: number;
  readonly unlocksShipClass?: ShipClass;
}

export const SCIENCE_SPECS: Readonly<Record<ScienceId, ScienceNodeSpec>> = {
  SHIP_KARVE: {
    id: "SHIP_KARVE",
    branch: "SHIPBUILDING",
    tier: 1,
    label: "Karve Longboats",
    description: "Unlocks agile Karve raiders (+5 naval MP)",
    researchCost: 20,
    prereq: null,
    unlocksShipClass: "KARVE"
  },
  SHIP_KNARR: {
    id: "SHIP_KNARR",
    branch: "SHIPBUILDING",
    tier: 2,
    label: "Knarr Hulls",
    description: "Unlocks deep-hull Knarr trade ships (+10% silver trade)",
    researchCost: 45,
    prereq: "SHIP_KARVE",
    unlocksShipClass: "KNARR"
  },
  SHIP_DRAKKAR: {
    id: "SHIP_DRAKKAR",
    branch: "SHIPBUILDING",
    tier: 3,
    label: "Drakkar Warships",
    description: "Upgrades fleets to Ocean-going Drakkars (Deep Sea travel & +10 MP)",
    researchCost: 80,
    prereq: "SHIP_KNARR",
    unlocksShipClass: "DRAKKAR"
  },
  METAL_BOG_IRON: {
    id: "METAL_BOG_IRON",
    branch: "METALLURGY",
    tier: 1,
    label: "Bog Iron Smelting",
    description: "Upgrades regiments to Gear Tier 1 (Bog Iron weapons & shields)",
    researchCost: 20,
    prereq: null,
    unlocksGearTier: 1
  },
  METAL_STEEL: {
    id: "METAL_STEEL",
    branch: "METALLURGY",
    tier: 2,
    label: "Steel Forging",
    description: "Upgrades regiments to Gear Tier 2 (Tempered Steel weapons & shields)",
    researchCost: 45,
    prereq: "METAL_BOG_IRON",
    unlocksGearTier: 2
  },
  METAL_MAIL_DANE_AXE: {
    id: "METAL_MAIL_DANE_AXE",
    branch: "METALLURGY",
    tier: 3,
    label: "Mail & Dane Axes",
    description: "Upgrades regiments to Gear Tier 3 (Ringmail & Heavy Dane Axes)",
    researchCost: 80,
    prereq: "METAL_STEEL",
    unlocksGearTier: 3
  },
  ENG_PALISADES: {
    id: "ENG_PALISADES",
    branch: "ENGINEERING",
    tier: 1,
    label: "Reinforced Palisades",
    description: "+5% defensive fortification bonus on all owned holds",
    researchCost: 20,
    prereq: null
  },
  ENG_SIEGE_CRAFT: {
    id: "ENG_SIEGE_CRAFT",
    branch: "ENGINEERING",
    tier: 2,
    label: "Siege Timbercraft",
    description: "Stronger battering rams & siege towers during assaults",
    researchCost: 45,
    prereq: "ENG_PALISADES"
  },
  ENG_STONE_KEEPS: {
    id: "ENG_STONE_KEEPS",
    branch: "ENGINEERING",
    tier: 3,
    label: "Stone Keep Masonry",
    description: "+10% fortification defense & +60 granary capacity per hold",
    researchCost: 80,
    prereq: "ENG_SIEGE_CRAFT"
  },
  AGRI_IRON_PLOW: {
    id: "AGRI_IRON_PLOW",
    branch: "AGRICULTURE",
    tier: 1,
    label: "Heavy Iron Plow",
    description: "+15% crop food output across all settlements",
    researchCost: 20,
    prereq: null
  },
  AGRI_SUNSTONE: {
    id: "AGRI_SUNSTONE",
    branch: "AGRICULTURE",
    tier: 2,
    label: "Icelandic Sunstone",
    description: "+10 naval movement range in all seasons",
    researchCost: 45,
    prereq: "AGRI_IRON_PLOW"
  },
  AGRI_HERBAL_MED: {
    id: "AGRI_HERBAL_MED",
    branch: "AGRICULTURE",
    tier: 3,
    label: "Herbal Medicine",
    description: "Halves winter attrition & doubles garrison recovery",
    researchCost: 80,
    prereq: "AGRI_SUNSTONE"
  }
};

export const BASE_SCHOLARS_PER_FACTION = 1;
export const RESEARCH_PER_SCHOLAR = 12;

export function hasTradition(faction: FactionState, id: TraditionId): boolean {
  return faction.unlockedTraditions.includes(id);
}

export function hasScience(faction: FactionState, id: ScienceId): boolean {
  return faction.unlockedSciences.includes(id);
}

export function computeFactionScholars(
  faction: FactionState,
  settlements: readonly Settlement[]
): number {
  let scholars = BASE_SCHOLARS_PER_FACTION;
  for (const s of settlements) {
    if (s.factionId !== faction.id) continue;
    const runestone = s.buildings.find((b) => b.kind === "RUNESTONE");
    if (runestone) {
      scholars += runestone.tier;
    }
  }
  return scholars;
}

export function computeFactionResearchPerTurn(
  faction: FactionState,
  settlements: readonly Settlement[]
): number {
  const scholars = computeFactionScholars(faction, settlements);
  return scholars * RESEARCH_PER_SCHOLAR;
}

export function computeFactionNavalMpBonus(faction: FactionState): number {
  let bonus = 0;
  if (hasScience(faction, "SHIP_DRAKKAR")) {
    bonus += 10;
  } else if (hasScience(faction, "SHIP_KARVE")) {
    bonus += 5;
  }
  if (hasScience(faction, "AGRI_SUNSTONE")) {
    bonus += 10;
  }
  if (hasTradition(faction, "SEA_1")) bonus += 5;
  if (hasTradition(faction, "SEA_2")) bonus += 5;
  if (hasTradition(faction, "SEA_3")) bonus += 10;
  return bonus;
}

export function computeFactionWarbandMpBonus(faction: FactionState, embarked: boolean): number {
  return embarked ? computeFactionNavalMpBonus(faction) : 0;
}

export function getFactionMasteryGainPct(faction: FactionState): number {
  return hasTradition(faction, "HEARTH_2") ? 150 : 100;
}

export function getFactionCropBonusPct(faction: FactionState): number {
  let pct = 0;
  if (hasScience(faction, "AGRI_IRON_PLOW")) pct += 15;
  if (hasTradition(faction, "HEARTH_3")) pct += 10;
  return pct;
}

export function getFactionWinterFoodReliefPct(faction: FactionState): number {
  return hasTradition(faction, "HEARTH_1") ? 15 : 0;
}

export function getFactionWinterAttritionScalePct(faction: FactionState): number {
  let scale = 100;
  if (hasTradition(faction, "HEARTH_3")) scale = Math.floor(scale / 2);
  if (hasScience(faction, "AGRI_HERBAL_MED")) scale = Math.floor(scale / 2);
  return scale;
}

export function getFactionCohesionBonus(faction: FactionState): number {
  let bonus = 0;
  if (hasTradition(faction, "THING_1")) bonus += 5;
  if (hasTradition(faction, "THING_3")) bonus += 10;
  return bonus;
}

export function unlockTraditionNode(
  faction: FactionState,
  nodeId: TraditionId
): FactionState {
  if (!Object.hasOwn(TRADITION_SPECS, nodeId)) {
    throw new Error(`Unknown tradition node: ${String(nodeId)}`);
  }
  if (faction.unlockedTraditions.includes(nodeId)) {
    throw new Error(`Tradition ${nodeId} is already unlocked`);
  }
  const spec = TRADITION_SPECS[nodeId];
  if (spec.prereq && !faction.unlockedTraditions.includes(spec.prereq)) {
    throw new Error(
      `Cannot unlock ${spec.label}: prerequisite ${TRADITION_SPECS[spec.prereq].label} is not unlocked`
    );
  }
  if (faction.renown < spec.renownCost) {
    throw new Error(
      `Insufficient renown for ${spec.label}: need ${spec.renownCost}, have ${faction.renown}`
    );
  }
  const nextUnlocked = [...faction.unlockedTraditions, nodeId].sort((a, b) =>
    a < b ? -1 : a > b ? 1 : 0
  );
  return {
    ...faction,
    renown: faction.renown - spec.renownCost,
    unlockedTraditions: nextUnlocked
  };
}

export function unlockScienceNode(
  faction: FactionState,
  nodeId: ScienceId
): FactionState {
  if (!Object.hasOwn(SCIENCE_SPECS, nodeId)) {
    throw new Error(`Unknown science node: ${String(nodeId)}`);
  }
  if (faction.unlockedSciences.includes(nodeId)) {
    throw new Error(`Science ${nodeId} is already unlocked`);
  }
  const spec = SCIENCE_SPECS[nodeId];
  if (spec.prereq && !faction.unlockedSciences.includes(spec.prereq)) {
    throw new Error(
      `Cannot unlock ${spec.label}: prerequisite ${SCIENCE_SPECS[spec.prereq].label} is not unlocked`
    );
  }
  if (faction.research < spec.researchCost) {
    throw new Error(
      `Insufficient research for ${spec.label}: need ${spec.researchCost}, have ${faction.research}`
    );
  }
  const nextUnlocked = [...faction.unlockedSciences, nodeId].sort((a, b) =>
    a < b ? -1 : a > b ? 1 : 0
  );
  const nextGearTier =
    spec.unlocksGearTier !== undefined
      ? Math.max(faction.unlockedGearTier, spec.unlocksGearTier)
      : faction.unlockedGearTier;
  const nextShipClass = spec.unlocksShipClass ?? faction.unlockedShipClass;

  return {
    ...faction,
    research: faction.research - spec.researchCost,
    unlockedSciences: nextUnlocked,
    unlockedGearTier: nextGearTier,
    unlockedShipClass: nextShipClass
  };
}
