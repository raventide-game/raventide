import type { ShipClass } from "../combat/types.js";
import type { FactionState, UnlockedShipClass } from "../state/types.js";
import type { Settlement } from "./economy.js";
import {
  computeReligionCohesionBonus,
  computeReligionCombatRenownBonusPct,
  computeReligionCropBonusPct,
  computeReligionDefenseBonusPct,
  computeReligionNavalMpBonus,
  computeReligionPopCapBonus,
  computeReligionRaidLootBonusPct,
  computeReligionResearchBonusPct,
  computeReligionTradeSilverBonusPct,
  computeReligionTrainingSpeedBonus,
  computeReligionWinterAttritionScalePct
} from "./religion.js";

export const SHIP_CLASS_RANK: Readonly<Record<UnlockedShipClass, number>> = {
  COASTAL: 0,
  KARVE: 1,
  KNARR: 2,
  DRAKKAR: 3
};

export const TRAINING_CAP_FIELD_DRILL = 120;
export const TRAINING_CAP_YARD = 200;
export const TRAINING_CAP_MEAD_HALL = 260;
export const TRAINING_CAP_MEAD_HALL_DOCTRINE = 300;
export const INACTIVITY_GRACE_TURNS = 24;
export const FIELD_DRILL_SILVER_UPKEEP = 5;

export type TraditionBranch = "SEA" | "AXE" | "THING" | "HEARTH";
export type ScienceBranch = "SHIPBUILDING" | "METALLURGY" | "ENGINEERING" | "AGRICULTURE";

export type ProgressionTier = 1 | 2 | 3 | 4 | 5;
export type ProgressionRow = 0 | 1 | 2;

export const TRADITION_IDS = [
  // Way of the Sea (9 nodes)
  "SEA_1",
  "SEA_TIDAL_LORE",
  "SEA_FJORD_TOLLS",
  "SEA_RAIDER_PROWS",
  "SEA_2",
  "SEA_HERRING_FLEETS",
  "SEA_STORM_HELMSMEN",
  "SEA_AMBER_ROUTES",
  "SEA_3",
  // Way of the Axe (9 nodes)
  "AXE_1",
  "AXE_MARCH_CADENCE",
  "AXE_IRON_SPOILS",
  "AXE_SPEAR_WALL_DRILL",
  "AXE_2",
  "AXE_SKALD_BOASTS",
  "AXE_VETERAN_MEMORY",
  "AXE_WERGILD_BOOTY",
  "AXE_3",
  // Way of the Thing (9 nodes)
  "THING_1",
  "THING_OATH_RINGS",
  "THING_FREEMAN_CHARTER",
  "THING_BOND_COURTS",
  "THING_2",
  "THING_THRALL_MANUMISSION",
  "THING_SKALD_CHRONICLES",
  "THING_BORDER_TREATIES",
  "THING_3",
  // Way of the Hearth (9 nodes)
  "HEARTH_1",
  "HEARTH_SALT_CURING",
  "HEARTH_APPRENTICE_BENCH",
  "HEARTH_PEAT_FIRES",
  "HEARTH_2",
  "HEARTH_TIMBER_SEASONING",
  "HEARTH_SNOWSHOE_TRAILS",
  "HEARTH_GUILD_HALLMARKS",
  "HEARTH_3"
] as const;

export type TraditionId = (typeof TRADITION_IDS)[number];

export interface TraditionNodeSpec {
  readonly id: TraditionId;
  readonly branch: TraditionBranch;
  readonly tier: ProgressionTier;
  readonly row: ProgressionRow;
  readonly label: string;
  readonly description: string;
  readonly renownCost: number;
  readonly prereqs: readonly TraditionId[];
  readonly isKeystone: boolean;
}

export interface TraditionTreeSpec {
  readonly id: TraditionBranch;
  readonly label: string;
  readonly subtitle: string;
  readonly nodeIds: readonly TraditionId[];
}

export const TRADITION_SPECS: Readonly<Record<TraditionId, TraditionNodeSpec>> = {
  // === Tree 1: Way of the Sea ===
  SEA_1: {
    id: "SEA_1",
    branch: "SEA",
    tier: 1,
    row: 1,
    label: "Keel & Oar",
    description: "+2 naval MP for embarked warbands",
    renownCost: 5,
    prereqs: [],
    isKeystone: false
  },
  SEA_TIDAL_LORE: {
    id: "SEA_TIDAL_LORE",
    branch: "SEA",
    tier: 2,
    row: 0,
    label: "Tidal Readings",
    description: "+2 naval MP across coastal & open waters",
    renownCost: 8,
    prereqs: ["SEA_1"],
    isKeystone: false
  },
  SEA_FJORD_TOLLS: {
    id: "SEA_FJORD_TOLLS",
    branch: "SEA",
    tier: 2,
    row: 2,
    label: "Fjord Harbor Tolls",
    description: "+3% coastal silver trade across harbor holds",
    renownCost: 8,
    prereqs: ["SEA_1"],
    isKeystone: false
  },
  SEA_RAIDER_PROWS: {
    id: "SEA_RAIDER_PROWS",
    branch: "SEA",
    tier: 3,
    row: 0,
    label: "Dragon-Head Prows",
    description: "+3 naval MP & +5% raid silver plunder",
    renownCost: 14,
    prereqs: ["SEA_TIDAL_LORE"],
    isKeystone: false
  },
  SEA_2: {
    id: "SEA_2",
    branch: "SEA",
    tier: 3,
    row: 1,
    label: "Open-Water Mastery",
    description: "+5 naval MP & +5% coastal silver trade",
    renownCost: 18,
    prereqs: ["SEA_TIDAL_LORE", "SEA_FJORD_TOLLS"],
    isKeystone: true
  },
  SEA_HERRING_FLEETS: {
    id: "SEA_HERRING_FLEETS",
    branch: "SEA",
    tier: 3,
    row: 2,
    label: "Herring Fleets",
    description: "+10% fishing food output across harbor holds",
    renownCost: 14,
    prereqs: ["SEA_FJORD_TOLLS"],
    isKeystone: false
  },
  SEA_STORM_HELMSMEN: {
    id: "SEA_STORM_HELMSMEN",
    branch: "SEA",
    tier: 4,
    row: 0,
    label: "Storm Helmsmen",
    description: "+4 naval MP & +5 renown on settlement captures",
    renownCost: 24,
    prereqs: ["SEA_RAIDER_PROWS", "SEA_2"],
    isKeystone: false
  },
  SEA_AMBER_ROUTES: {
    id: "SEA_AMBER_ROUTES",
    branch: "SEA",
    tier: 4,
    row: 2,
    label: "Amber Sea-Lanes",
    description: "+7% coastal silver trade & +5% fishing food",
    renownCost: 24,
    prereqs: ["SEA_2", "SEA_HERRING_FLEETS"],
    isKeystone: false
  },
  SEA_3: {
    id: "SEA_3",
    branch: "SEA",
    tier: 5,
    row: 1,
    label: "Sea-King's Fury",
    description: "+8 naval MP & +15 renown on settlement captures",
    renownCost: 40,
    prereqs: ["SEA_STORM_HELMSMEN", "SEA_AMBER_ROUTES"],
    isKeystone: true
  },

  // === Tree 2: Way of the Axe ===
  AXE_1: {
    id: "AXE_1",
    branch: "AXE",
    tier: 1,
    row: 1,
    label: "Shield-Brother Drill",
    description: "+3 XP/season training speed for drilling & yard units",
    renownCost: 5,
    prereqs: [],
    isKeystone: false
  },
  AXE_MARCH_CADENCE: {
    id: "AXE_MARCH_CADENCE",
    branch: "AXE",
    tier: 2,
    row: 0,
    label: "Marching Cadence",
    description: "-1 silver Field Drill upkeep & +2 XP/season training speed",
    renownCost: 8,
    prereqs: ["AXE_1"],
    isKeystone: false
  },
  AXE_IRON_SPOILS: {
    id: "AXE_IRON_SPOILS",
    branch: "AXE",
    tier: 2,
    row: 2,
    label: "Spoils of the Raid",
    description: "+5% raid silver plunder when pillaging holds",
    renownCost: 8,
    prereqs: ["AXE_1"],
    isKeystone: false
  },
  AXE_SPEAR_WALL_DRILL: {
    id: "AXE_SPEAR_WALL_DRILL",
    branch: "AXE",
    tier: 3,
    row: 0,
    label: "Spear-Wall Forms",
    description: "+15 Field Drill XP cap (135) & +15 Training Yard cap (215)",
    renownCost: 14,
    prereqs: ["AXE_MARCH_CADENCE"],
    isKeystone: false
  },
  AXE_2: {
    id: "AXE_2",
    branch: "AXE",
    tier: 3,
    row: 1,
    label: "Huskarl Oath",
    description: "Raises Huskarl Mead Hall training cap from 260 to 300 XP (Rank 3)",
    renownCost: 18,
    prereqs: ["AXE_MARCH_CADENCE", "AXE_IRON_SPOILS"],
    isKeystone: true
  },
  AXE_SKALD_BOASTS: {
    id: "AXE_SKALD_BOASTS",
    branch: "AXE",
    tier: 3,
    row: 2,
    label: "Skaldic War-Songs",
    description: "+10% combat renown from battles & raids",
    renownCost: 14,
    prereqs: ["AXE_IRON_SPOILS"],
    isKeystone: false
  },
  AXE_VETERAN_MEMORY: {
    id: "AXE_VETERAN_MEMORY",
    branch: "AXE",
    tier: 4,
    row: 0,
    label: "Veteran Conditioning",
    description: "+6 turns XP decay grace period & -1 silver Field Drill upkeep",
    renownCost: 24,
    prereqs: ["AXE_SPEAR_WALL_DRILL", "AXE_2"],
    isKeystone: false
  },
  AXE_WERGILD_BOOTY: {
    id: "AXE_WERGILD_BOOTY",
    branch: "AXE",
    tier: 4,
    row: 2,
    label: "Warband Plunder Pact",
    description: "+10% raid silver plunder & +5 capture renown",
    renownCost: 24,
    prereqs: ["AXE_2", "AXE_SKALD_BOASTS"],
    isKeystone: false
  },
  AXE_3: {
    id: "AXE_3",
    branch: "AXE",
    tier: 5,
    row: 1,
    label: "Blood & Saga",
    description: "+20% combat renown, +10% raid silver plunder & +3 XP/season training",
    renownCost: 40,
    prereqs: ["AXE_VETERAN_MEMORY", "AXE_WERGILD_BOOTY"],
    isKeystone: true
  },

  // === Tree 3: Way of the Thing ===
  THING_1: {
    id: "THING_1",
    branch: "THING",
    tier: 1,
    row: 1,
    label: "Allthing Custom",
    description: "+3 cohesion target across all owned holds",
    renownCost: 5,
    prereqs: [],
    isKeystone: false
  },
  THING_OATH_RINGS: {
    id: "THING_OATH_RINGS",
    branch: "THING",
    tier: 2,
    row: 0,
    label: "Oath-Rings",
    description: "+3 cohesion target & +1 renown/season in capital hold",
    renownCost: 8,
    prereqs: ["THING_1"],
    isKeystone: false
  },
  THING_FREEMAN_CHARTER: {
    id: "THING_FREEMAN_CHARTER",
    branch: "THING",
    tier: 2,
    row: 2,
    label: "Freeman Charter",
    description: "-3% thrall revolt risk across all owned holds",
    renownCost: 8,
    prereqs: ["THING_1"],
    isKeystone: false
  },
  THING_BOND_COURTS: {
    id: "THING_BOND_COURTS",
    branch: "THING",
    tier: 3,
    row: 0,
    label: "District Law-Courts",
    description: "+4 cohesion target & +5% scholar research output",
    renownCost: 14,
    prereqs: ["THING_OATH_RINGS"],
    isKeystone: false
  },
  THING_2: {
    id: "THING_2",
    branch: "THING",
    tier: 3,
    row: 1,
    label: "Law-Speaker",
    description: "Doubles refugee assimilation speed & +2 renown/season per hold",
    renownCost: 18,
    prereqs: ["THING_OATH_RINGS", "THING_FREEMAN_CHARTER"],
    isKeystone: true
  },
  THING_THRALL_MANUMISSION: {
    id: "THING_THRALL_MANUMISSION",
    branch: "THING",
    tier: 3,
    row: 2,
    label: "Path of Manumission",
    description: "-4% thrall revolt risk & +10 hold population cap",
    renownCost: 14,
    prereqs: ["THING_FREEMAN_CHARTER"],
    isKeystone: false
  },
  THING_SKALD_CHRONICLES: {
    id: "THING_SKALD_CHRONICLES",
    branch: "THING",
    tier: 4,
    row: 0,
    label: "Saga Chronicles",
    description: "+1 renown/season per hold & +10% scholar research output",
    renownCost: 24,
    prereqs: ["THING_BOND_COURTS", "THING_2"],
    isKeystone: false
  },
  THING_BORDER_TREATIES: {
    id: "THING_BORDER_TREATIES",
    branch: "THING",
    tier: 4,
    row: 2,
    label: "Kinship Compacts",
    description: "+5% silver trade & +4 cohesion target",
    renownCost: 24,
    prereqs: ["THING_2", "THING_THRALL_MANUMISSION"],
    isKeystone: false
  },
  THING_3: {
    id: "THING_3",
    branch: "THING",
    tier: 5,
    row: 1,
    label: "High King's Peace",
    description: "+10 cohesion target & -8% thrall revolt risk",
    renownCost: 40,
    prereqs: ["THING_SKALD_CHRONICLES", "THING_BORDER_TREATIES"],
    isKeystone: true
  },

  // === Tree 4: Way of the Hearth ===
  HEARTH_1: {
    id: "HEARTH_1",
    branch: "HEARTH",
    tier: 1,
    row: 1,
    label: "Winter Stores",
    description: "-8% winter food consumption across holds",
    renownCost: 5,
    prereqs: [],
    isKeystone: false
  },
  HEARTH_SALT_CURING: {
    id: "HEARTH_SALT_CURING",
    branch: "HEARTH",
    tier: 2,
    row: 0,
    label: "Salt & Smoke Curing",
    description: "-7% winter food consumption & +20 granary cap per hold",
    renownCost: 8,
    prereqs: ["HEARTH_1"],
    isKeystone: false
  },
  HEARTH_APPRENTICE_BENCH: {
    id: "HEARTH_APPRENTICE_BENCH",
    branch: "HEARTH",
    tier: 2,
    row: 2,
    label: "Apprentice Benches",
    description: "+20% Workshop Craftsman mastery XP gain",
    renownCost: 8,
    prereqs: ["HEARTH_1"],
    isKeystone: false
  },
  HEARTH_PEAT_FIRES: {
    id: "HEARTH_PEAT_FIRES",
    branch: "HEARTH",
    tier: 3,
    row: 0,
    label: "Longhouse Peat Fires",
    description: "-25% winter field attrition & +15 hold population cap",
    renownCost: 14,
    prereqs: ["HEARTH_SALT_CURING"],
    isKeystone: false
  },
  HEARTH_2: {
    id: "HEARTH_2",
    branch: "HEARTH",
    tier: 3,
    row: 1,
    label: "Master Guilds",
    description: "+50% Workshop Craftsman mastery XP gain",
    renownCost: 18,
    prereqs: ["HEARTH_SALT_CURING", "HEARTH_APPRENTICE_BENCH"],
    isKeystone: true
  },
  HEARTH_TIMBER_SEASONING: {
    id: "HEARTH_TIMBER_SEASONING",
    branch: "HEARTH",
    tier: 3,
    row: 2,
    label: "Seasoned Timbercraft",
    description: "+8% timber output across all owned holds",
    renownCost: 14,
    prereqs: ["HEARTH_APPRENTICE_BENCH"],
    isKeystone: false
  },
  HEARTH_SNOWSHOE_TRAILS: {
    id: "HEARTH_SNOWSHOE_TRAILS",
    branch: "HEARTH",
    tier: 4,
    row: 0,
    label: "Winter Fur & Trails",
    description: "-10% winter food consumption & +5% crop food output",
    renownCost: 24,
    prereqs: ["HEARTH_PEAT_FIRES", "HEARTH_2"],
    isKeystone: false
  },
  HEARTH_GUILD_HALLMARKS: {
    id: "HEARTH_GUILD_HALLMARKS",
    branch: "HEARTH",
    tier: 4,
    row: 2,
    label: "Guild Hallmarks",
    description: "+5% silver trade & +20% Workshop Craftsman mastery XP gain",
    renownCost: 24,
    prereqs: ["HEARTH_2", "HEARTH_TIMBER_SEASONING"],
    isKeystone: false
  },
  HEARTH_3: {
    id: "HEARTH_3",
    branch: "HEARTH",
    tier: 5,
    row: 1,
    label: "Heart of the North",
    description: "Halves winter field attrition & +10% all settlement yields",
    renownCost: 40,
    prereqs: ["HEARTH_SNOWSHOE_TRAILS", "HEARTH_GUILD_HALLMARKS"],
    isKeystone: true
  }
};

export const TRADITION_TREES: readonly TraditionTreeSpec[] = [
  {
    id: "SEA",
    label: "Way of the Sea",
    subtitle: "Fleet speed, maritime trade & coastal dominance",
    nodeIds: TRADITION_IDS.filter((id) => TRADITION_SPECS[id].branch === "SEA")
  },
  {
    id: "AXE",
    label: "Way of the Axe",
    subtitle: "Hird discipline, training ceilings & raid plunder",
    nodeIds: TRADITION_IDS.filter((id) => TRADITION_SPECS[id].branch === "AXE")
  },
  {
    id: "THING",
    label: "Way of the Thing",
    subtitle: "Law, cohesion, assimilation & thrall order",
    nodeIds: TRADITION_IDS.filter((id) => TRADITION_SPECS[id].branch === "THING")
  },
  {
    id: "HEARTH",
    label: "Way of the Hearth",
    subtitle: "Winter endurance, craft guilds & hold prosperity",
    nodeIds: TRADITION_IDS.filter((id) => TRADITION_SPECS[id].branch === "HEARTH")
  }
];

export const SCIENCE_IDS = [
  // Shipbuilding (9 nodes)
  "SHIP_CLINKER",
  "SHIP_KARVE",
  "SHIP_HARBOR_CRANES",
  "SHIP_OAR_DRILL",
  "SHIP_KNARR",
  "SHIP_PINE_TAR",
  "SHIP_WOOL_SAILS",
  "SHIP_CARGO_HOLDS",
  "SHIP_DRAKKAR",
  // Metallurgy (9 nodes)
  "METAL_CHARCOAL",
  "METAL_BOG_IRON",
  "METAL_ORE_WASHING",
  "METAL_PATTERN_WELD",
  "METAL_STEEL",
  "METAL_BELLOWS",
  "METAL_RIVETED_BOSSES",
  "METAL_ANVIL_GUILDS",
  "METAL_MAIL_DANE_AXE",
  // Engineering (9 nodes)
  "ENG_EARTHWORKS",
  "ENG_PALISADES",
  "ENG_QUARRY_WEDGES",
  "ENG_GATEHOUSES",
  "ENG_SIEGE_CRAFT",
  "ENG_LIME_MORTAR",
  "ENG_WATCH_BEACONS",
  "ENG_HEAVY_RAMS",
  "ENG_STONE_KEEPS",
  // Agriculture & Lore (9 nodes)
  "AGRI_CROP_ROTATION",
  "AGRI_IRON_PLOW",
  "AGRI_RUNIC_TALLIES",
  "AGRI_WATERMILLS",
  "AGRI_SUNSTONE",
  "AGRI_HERB_GARDENS",
  "AGRI_BARN_CELLARS",
  "AGRI_SKALD_SCRIPTORIA",
  "AGRI_HERBAL_MED"
] as const;

export type ScienceId = (typeof SCIENCE_IDS)[number];

export interface ScienceNodeSpec {
  readonly id: ScienceId;
  readonly branch: ScienceBranch;
  readonly tier: ProgressionTier;
  readonly row: ProgressionRow;
  readonly label: string;
  readonly description: string;
  readonly researchCost: number;
  readonly prereqs: readonly ScienceId[];
  readonly isKeystone: boolean;
  readonly unlocksGearTier?: number;
  readonly unlocksShipClass?: ShipClass;
}

export interface ScienceTreeSpec {
  readonly id: ScienceBranch;
  readonly label: string;
  readonly subtitle: string;
  readonly nodeIds: readonly ScienceId[];
}

export const SCIENCE_SPECS: Readonly<Record<ScienceId, ScienceNodeSpec>> = {
  // === Tree 5: Shipbuilding ===
  SHIP_CLINKER: {
    id: "SHIP_CLINKER",
    branch: "SHIPBUILDING",
    tier: 1,
    row: 1,
    label: "Clinker Planking",
    description: "+2 naval MP for embarked warbands",
    researchCost: 8,
    prereqs: [],
    isKeystone: false
  },
  SHIP_KARVE: {
    id: "SHIP_KARVE",
    branch: "SHIPBUILDING",
    tier: 2,
    row: 0,
    label: "Karve Longboats",
    description: "Unlocks agile Karve raiders (+3 naval MP)",
    researchCost: 16,
    prereqs: ["SHIP_CLINKER"],
    isKeystone: true,
    unlocksShipClass: "KARVE"
  },
  SHIP_HARBOR_CRANES: {
    id: "SHIP_HARBOR_CRANES",
    branch: "SHIPBUILDING",
    tier: 2,
    row: 2,
    label: "Timber Slipways",
    description: "+3% coastal silver trade across harbor holds",
    researchCost: 12,
    prereqs: ["SHIP_CLINKER"],
    isKeystone: false
  },
  SHIP_OAR_DRILL: {
    id: "SHIP_OAR_DRILL",
    branch: "SHIPBUILDING",
    tier: 3,
    row: 0,
    label: "Balanced Oar-Banks",
    description: "+3 naval MP for embarked warbands",
    researchCost: 20,
    prereqs: ["SHIP_KARVE"],
    isKeystone: false
  },
  SHIP_KNARR: {
    id: "SHIP_KNARR",
    branch: "SHIPBUILDING",
    tier: 3,
    row: 1,
    label: "Knarr Hulls",
    description: "Unlocks deep-hull Knarr trade ships (+8% silver trade)",
    researchCost: 26,
    prereqs: ["SHIP_KARVE", "SHIP_HARBOR_CRANES"],
    isKeystone: true,
    unlocksShipClass: "KNARR"
  },
  SHIP_PINE_TAR: {
    id: "SHIP_PINE_TAR",
    branch: "SHIPBUILDING",
    tier: 3,
    row: 2,
    label: "Pine-Tar Caulking",
    description: "+4% coastal silver trade & +5% timber output",
    researchCost: 20,
    prereqs: ["SHIP_HARBOR_CRANES"],
    isKeystone: false
  },
  SHIP_WOOL_SAILS: {
    id: "SHIP_WOOL_SAILS",
    branch: "SHIPBUILDING",
    tier: 4,
    row: 0,
    label: "Square Wool Sails",
    description: "+4 naval MP for embarked warbands",
    researchCost: 32,
    prereqs: ["SHIP_OAR_DRILL", "SHIP_KNARR"],
    isKeystone: false
  },
  SHIP_CARGO_HOLDS: {
    id: "SHIP_CARGO_HOLDS",
    branch: "SHIPBUILDING",
    tier: 4,
    row: 2,
    label: "Reinforced Cargo Holds",
    description: "+6% silver trade & +20 granary cap per hold",
    researchCost: 32,
    prereqs: ["SHIP_KNARR", "SHIP_PINE_TAR"],
    isKeystone: false
  },
  SHIP_DRAKKAR: {
    id: "SHIP_DRAKKAR",
    branch: "SHIPBUILDING",
    tier: 5,
    row: 1,
    label: "Drakkar Warships",
    description: "Upgrades fleets to Ocean-going Drakkars (Deep Sea travel & +7 MP)",
    researchCost: 50,
    prereqs: ["SHIP_WOOL_SAILS", "SHIP_CARGO_HOLDS"],
    isKeystone: true,
    unlocksShipClass: "DRAKKAR"
  },

  // === Tree 6: Metallurgy ===
  METAL_CHARCOAL: {
    id: "METAL_CHARCOAL",
    branch: "METALLURGY",
    tier: 1,
    row: 1,
    label: "Charcoal Kilns",
    description: "+6% iron output across all owned holds",
    researchCost: 8,
    prereqs: [],
    isKeystone: false
  },
  METAL_BOG_IRON: {
    id: "METAL_BOG_IRON",
    branch: "METALLURGY",
    tier: 2,
    row: 0,
    label: "Bog Iron Smelting",
    description: "Upgrades regiments to Gear Tier 1 (Bog Iron weapons & shields)",
    researchCost: 16,
    prereqs: ["METAL_CHARCOAL"],
    isKeystone: true,
    unlocksGearTier: 1
  },
  METAL_ORE_WASHING: {
    id: "METAL_ORE_WASHING",
    branch: "METALLURGY",
    tier: 2,
    row: 2,
    label: "Bog Ore Washing",
    description: "+8% iron output & +5% stone output",
    researchCost: 12,
    prereqs: ["METAL_CHARCOAL"],
    isKeystone: false
  },
  METAL_PATTERN_WELD: {
    id: "METAL_PATTERN_WELD",
    branch: "METALLURGY",
    tier: 3,
    row: 0,
    label: "Pattern Welding",
    description: "+15% Workshop mastery XP gain & +2 XP/season training speed",
    researchCost: 20,
    prereqs: ["METAL_BOG_IRON"],
    isKeystone: false
  },
  METAL_STEEL: {
    id: "METAL_STEEL",
    branch: "METALLURGY",
    tier: 3,
    row: 1,
    label: "Steel Forging",
    description: "Upgrades regiments to Gear Tier 2 (Tempered Steel weapons & shields)",
    researchCost: 26,
    prereqs: ["METAL_BOG_IRON", "METAL_ORE_WASHING"],
    isKeystone: true,
    unlocksGearTier: 2
  },
  METAL_BELLOWS: {
    id: "METAL_BELLOWS",
    branch: "METALLURGY",
    tier: 3,
    row: 2,
    label: "Twin Leather Bellows",
    description: "+10% iron output across all owned holds",
    researchCost: 20,
    prereqs: ["METAL_ORE_WASHING"],
    isKeystone: false
  },
  METAL_RIVETED_BOSSES: {
    id: "METAL_RIVETED_BOSSES",
    branch: "METALLURGY",
    tier: 4,
    row: 0,
    label: "Riveted Shield Bosses",
    description: "+4% settlement defense & +3% all settlement yields",
    researchCost: 32,
    prereqs: ["METAL_PATTERN_WELD", "METAL_STEEL"],
    isKeystone: false
  },
  METAL_ANVIL_GUILDS: {
    id: "METAL_ANVIL_GUILDS",
    branch: "METALLURGY",
    tier: 4,
    row: 2,
    label: "Master Smithies",
    description: "+12% iron output & +20% Workshop mastery XP gain",
    researchCost: 32,
    prereqs: ["METAL_STEEL", "METAL_BELLOWS"],
    isKeystone: false
  },
  METAL_MAIL_DANE_AXE: {
    id: "METAL_MAIL_DANE_AXE",
    branch: "METALLURGY",
    tier: 5,
    row: 1,
    label: "Mail & Dane Axes",
    description: "Upgrades regiments to Gear Tier 3 (Ringmail & Heavy Dane Axes)",
    researchCost: 50,
    prereqs: ["METAL_RIVETED_BOSSES", "METAL_ANVIL_GUILDS"],
    isKeystone: true,
    unlocksGearTier: 3
  },

  // === Tree 7: Engineering ===
  ENG_EARTHWORKS: {
    id: "ENG_EARTHWORKS",
    branch: "ENGINEERING",
    tier: 1,
    row: 1,
    label: "Earthen Berms",
    description: "+3% defensive fortification bonus on owned holds",
    researchCost: 8,
    prereqs: [],
    isKeystone: false
  },
  ENG_PALISADES: {
    id: "ENG_PALISADES",
    branch: "ENGINEERING",
    tier: 2,
    row: 0,
    label: "Reinforced Palisades",
    description: "+5% defensive fortification bonus & +5% timber output",
    researchCost: 16,
    prereqs: ["ENG_EARTHWORKS"],
    isKeystone: true
  },
  ENG_QUARRY_WEDGES: {
    id: "ENG_QUARRY_WEDGES",
    branch: "ENGINEERING",
    tier: 2,
    row: 2,
    label: "Iron Quarry Wedges",
    description: "+10% stone output across all owned holds",
    researchCost: 12,
    prereqs: ["ENG_EARTHWORKS"],
    isKeystone: false
  },
  ENG_GATEHOUSES: {
    id: "ENG_GATEHOUSES",
    branch: "ENGINEERING",
    tier: 3,
    row: 0,
    label: "Timber Gatehouses",
    description: "+4% fortification defense & +20 granary cap per hold",
    researchCost: 20,
    prereqs: ["ENG_PALISADES"],
    isKeystone: false
  },
  ENG_SIEGE_CRAFT: {
    id: "ENG_SIEGE_CRAFT",
    branch: "ENGINEERING",
    tier: 3,
    row: 1,
    label: "Siege Timbercraft",
    description: "+5 assault breach power (stronger battering rams & siege towers)",
    researchCost: 26,
    prereqs: ["ENG_PALISADES", "ENG_QUARRY_WEDGES"],
    isKeystone: true
  },
  ENG_LIME_MORTAR: {
    id: "ENG_LIME_MORTAR",
    branch: "ENGINEERING",
    tier: 3,
    row: 2,
    label: "Lime Kiln Mortar",
    description: "+12% stone output across all owned holds",
    researchCost: 20,
    prereqs: ["ENG_QUARRY_WEDGES"],
    isKeystone: false
  },
  ENG_WATCH_BEACONS: {
    id: "ENG_WATCH_BEACONS",
    branch: "ENGINEERING",
    tier: 4,
    row: 0,
    label: "Signal Beacons",
    description: "+4% fortification defense & +5 garrison recovery/season",
    researchCost: 32,
    prereqs: ["ENG_GATEHOUSES", "ENG_SIEGE_CRAFT"],
    isKeystone: false
  },
  ENG_HEAVY_RAMS: {
    id: "ENG_HEAVY_RAMS",
    branch: "ENGINEERING",
    tier: 4,
    row: 2,
    label: "Iron-Shod Rams",
    description: "+3 additional assault breach power & +5% stone output",
    researchCost: 32,
    prereqs: ["ENG_SIEGE_CRAFT", "ENG_LIME_MORTAR"],
    isKeystone: false
  },
  ENG_STONE_KEEPS: {
    id: "ENG_STONE_KEEPS",
    branch: "ENGINEERING",
    tier: 5,
    row: 1,
    label: "Stone Keep Masonry",
    description: "+10% fortification defense & +60 granary capacity per hold",
    researchCost: 50,
    prereqs: ["ENG_WATCH_BEACONS", "ENG_HEAVY_RAMS"],
    isKeystone: true
  },

  // === Tree 8: Agriculture & Lore ===
  AGRI_CROP_ROTATION: {
    id: "AGRI_CROP_ROTATION",
    branch: "AGRICULTURE",
    tier: 1,
    row: 1,
    label: "Three-Field Rotation",
    description: "+5% crop food output across all settlements",
    researchCost: 8,
    prereqs: [],
    isKeystone: false
  },
  AGRI_IRON_PLOW: {
    id: "AGRI_IRON_PLOW",
    branch: "AGRICULTURE",
    tier: 2,
    row: 0,
    label: "Heavy Iron Plow",
    description: "+12% crop food output across all settlements",
    researchCost: 16,
    prereqs: ["AGRI_CROP_ROTATION"],
    isKeystone: true
  },
  AGRI_RUNIC_TALLIES: {
    id: "AGRI_RUNIC_TALLIES",
    branch: "AGRICULTURE",
    tier: 2,
    row: 2,
    label: "Runic Ledger Staves",
    description: "+10% scholar research output",
    researchCost: 12,
    prereqs: ["AGRI_CROP_ROTATION"],
    isKeystone: false
  },
  AGRI_WATERMILLS: {
    id: "AGRI_WATERMILLS",
    branch: "AGRICULTURE",
    tier: 3,
    row: 0,
    label: "Stream Watermills",
    description: "+8% crop food output & +20 granary cap per hold",
    researchCost: 20,
    prereqs: ["AGRI_IRON_PLOW"],
    isKeystone: false
  },
  AGRI_SUNSTONE: {
    id: "AGRI_SUNSTONE",
    branch: "AGRICULTURE",
    tier: 3,
    row: 1,
    label: "Icelandic Sunstone",
    description: "+10 naval movement range in all seasons",
    researchCost: 26,
    prereqs: ["AGRI_IRON_PLOW", "AGRI_RUNIC_TALLIES"],
    isKeystone: true
  },
  AGRI_HERB_GARDENS: {
    id: "AGRI_HERB_GARDENS",
    branch: "AGRICULTURE",
    tier: 3,
    row: 2,
    label: "Physic Gardens",
    description: "+8 garrison recovery/season & +10% scholar research output",
    researchCost: 20,
    prereqs: ["AGRI_RUNIC_TALLIES"],
    isKeystone: false
  },
  AGRI_BARN_CELLARS: {
    id: "AGRI_BARN_CELLARS",
    branch: "AGRICULTURE",
    tier: 4,
    row: 0,
    label: "Frost-Proof Cellars",
    description: "+30 granary cap & +15 hold population cap",
    researchCost: 32,
    prereqs: ["AGRI_WATERMILLS", "AGRI_SUNSTONE"],
    isKeystone: false
  },
  AGRI_SKALD_SCRIPTORIA: {
    id: "AGRI_SKALD_SCRIPTORIA",
    branch: "AGRICULTURE",
    tier: 4,
    row: 2,
    label: "Lore-Keeper Halls",
    description: "+15% scholar research output & +1 renown/season per hold",
    researchCost: 32,
    prereqs: ["AGRI_SUNSTONE", "AGRI_HERB_GARDENS"],
    isKeystone: false
  },
  AGRI_HERBAL_MED: {
    id: "AGRI_HERBAL_MED",
    branch: "AGRICULTURE",
    tier: 5,
    row: 1,
    label: "Herbal Medicine",
    description: "Halves winter attrition & +20 garrison recovery/season",
    researchCost: 50,
    prereqs: ["AGRI_BARN_CELLARS", "AGRI_SKALD_SCRIPTORIA"],
    isKeystone: true
  }
};

export const SCIENCE_TREES: readonly ScienceTreeSpec[] = [
  {
    id: "SHIPBUILDING",
    label: "Shipbuilding",
    subtitle: "Clinker hulls, Karves, Knarrs & Ocean Drakkars",
    nodeIds: SCIENCE_IDS.filter((id) => SCIENCE_SPECS[id].branch === "SHIPBUILDING")
  },
  {
    id: "METALLURGY",
    label: "Metallurgy",
    subtitle: "Bog iron, tempered steel, ringmail & Dane axes",
    nodeIds: SCIENCE_IDS.filter((id) => SCIENCE_SPECS[id].branch === "METALLURGY")
  },
  {
    id: "ENGINEERING",
    label: "Engineering",
    subtitle: "Palisades, siege engines & stone masonry",
    nodeIds: SCIENCE_IDS.filter((id) => SCIENCE_SPECS[id].branch === "ENGINEERING")
  },
  {
    id: "AGRICULTURE",
    label: "Agriculture & Lore",
    subtitle: "Crop yields, navigation, healing & scholarship",
    nodeIds: SCIENCE_IDS.filter((id) => SCIENCE_SPECS[id].branch === "AGRICULTURE")
  }
];

export const BASE_SCHOLARS_PER_FACTION = 1;
export const RESEARCH_PER_SCHOLAR = 12;

export function hasTradition(faction: FactionState, id: TraditionId): boolean {
  return faction.unlockedTraditions.includes(id);
}

export function hasScience(faction: FactionState, id: ScienceId): boolean {
  return faction.unlockedSciences.includes(id);
}

export function getTraditionPrereqsMet(faction: FactionState, id: TraditionId): boolean {
  const spec = TRADITION_SPECS[id];
  return spec.prereqs.every((prereq) => faction.unlockedTraditions.includes(prereq));
}

export function getSciencePrereqsMet(faction: FactionState, id: ScienceId): boolean {
  const spec = SCIENCE_SPECS[id];
  return spec.prereqs.every((prereq) => faction.unlockedSciences.includes(prereq));
}

export function countUnlockableTraditionsInTree(
  faction: FactionState,
  branch: TraditionBranch
): number {
  const tree = TRADITION_TREES.find((t) => t.id === branch);
  if (!tree) return 0;
  let count = 0;
  for (const id of tree.nodeIds) {
    if (hasTradition(faction, id)) continue;
    const spec = TRADITION_SPECS[id];
    if (getTraditionPrereqsMet(faction, id) && faction.renown >= spec.renownCost) {
      count++;
    }
  }
  return count;
}

export function countUnlockableSciencesInTree(
  faction: FactionState,
  branch: ScienceBranch
): number {
  const tree = SCIENCE_TREES.find((t) => t.id === branch);
  if (!tree) return 0;
  let count = 0;
  for (const id of tree.nodeIds) {
    if (hasScience(faction, id)) continue;
    const spec = SCIENCE_SPECS[id];
    if (getSciencePrereqsMet(faction, id) && faction.research >= spec.researchCost) {
      count++;
    }
  }
  return count;
}

export function computeFactionScholars(
  faction: FactionState,
  settlements: readonly Settlement[]
): number {
  let scholars = BASE_SCHOLARS_PER_FACTION;
  for (const s of settlements) {
    if (s.factionId !== faction.id) continue;
    for (const b of s.buildings) {
      if (b.kind === "RUNESTONE" || b.kind === "CHURCH") {
        scholars += b.tier;
      }
    }
  }
  return scholars;
}

export function computeFactionResearchBonusPct(faction: FactionState): number {
  let pct = 0;
  if (hasTradition(faction, "THING_BOND_COURTS")) pct += 5;
  if (hasTradition(faction, "THING_SKALD_CHRONICLES")) pct += 10;
  if (hasScience(faction, "AGRI_RUNIC_TALLIES")) pct += 10;
  if (hasScience(faction, "AGRI_HERB_GARDENS")) pct += 10;
  if (hasScience(faction, "AGRI_SKALD_SCRIPTORIA")) pct += 15;
  pct += computeReligionResearchBonusPct(faction.religion);
  return pct;
}

export function computeFactionResearchPerTurn(
  faction: FactionState,
  settlements: readonly Settlement[]
): number {
  const scholars = computeFactionScholars(faction, settlements);
  const base = scholars * RESEARCH_PER_SCHOLAR;
  const bonusPct = computeFactionResearchBonusPct(faction);
  return Math.round((base * (100 + bonusPct)) / 100);
}

export function computeFactionNavalMpBonus(faction: FactionState): number {
  let bonus = 0;
  // Tradition: Way of the Sea
  if (hasTradition(faction, "SEA_1")) bonus += 2;
  if (hasTradition(faction, "SEA_TIDAL_LORE")) bonus += 2;
  if (hasTradition(faction, "SEA_RAIDER_PROWS")) bonus += 3;
  if (hasTradition(faction, "SEA_2")) bonus += 5;
  if (hasTradition(faction, "SEA_STORM_HELMSMEN")) bonus += 4;
  if (hasTradition(faction, "SEA_3")) bonus += 8;
  // Science: Shipbuilding + Sunstone
  if (hasScience(faction, "SHIP_CLINKER")) bonus += 2;
  if (hasScience(faction, "SHIP_KARVE")) bonus += 3;
  if (hasScience(faction, "SHIP_OAR_DRILL")) bonus += 3;
  if (hasScience(faction, "SHIP_WOOL_SAILS")) bonus += 4;
  if (hasScience(faction, "SHIP_DRAKKAR")) bonus += 7;
  if (hasScience(faction, "AGRI_SUNSTONE")) bonus += 10;
  bonus += computeReligionNavalMpBonus(faction.religion);
  return bonus;
}

export function computeFactionWarbandMpBonus(faction: FactionState, embarked: boolean): number {
  return embarked ? computeFactionNavalMpBonus(faction) : 0;
}

export function computeFactionTrainingSpeedBonus(faction: FactionState): number {
  let bonus = 0;
  if (hasTradition(faction, "AXE_1")) bonus += 3;
  if (hasTradition(faction, "AXE_MARCH_CADENCE")) bonus += 2;
  if (hasTradition(faction, "AXE_3")) bonus += 3;
  if (hasScience(faction, "METAL_PATTERN_WELD")) bonus += 2;
  bonus += computeReligionTrainingSpeedBonus(faction.religion);
  return bonus;
}

export function computeFactionTrainingCap(
  faction: FactionState,
  source: "FIELD_DRILL" | "TRAINING_YARD" | "MEAD_HALL"
): number {
  if (source === "FIELD_DRILL") {
    return TRAINING_CAP_FIELD_DRILL + (hasTradition(faction, "AXE_SPEAR_WALL_DRILL") ? 15 : 0);
  }
  if (source === "TRAINING_YARD") {
    return TRAINING_CAP_YARD + (hasTradition(faction, "AXE_SPEAR_WALL_DRILL") ? 15 : 0);
  }
  return hasTradition(faction, "AXE_2")
    ? TRAINING_CAP_MEAD_HALL_DOCTRINE
    : TRAINING_CAP_MEAD_HALL;
}

export function computeFactionFieldDrillUpkeep(faction: FactionState): number {
  let upkeep = FIELD_DRILL_SILVER_UPKEEP;
  if (hasTradition(faction, "AXE_MARCH_CADENCE")) upkeep -= 1;
  if (hasTradition(faction, "AXE_VETERAN_MEMORY")) upkeep -= 1;
  return Math.max(2, upkeep);
}

export function computeFactionDecayGraceTurns(faction: FactionState): number {
  return INACTIVITY_GRACE_TURNS + (hasTradition(faction, "AXE_VETERAN_MEMORY") ? 6 : 0);
}

export function computeFactionRaidLootBonusPct(faction: FactionState): number {
  let pct = 0;
  if (hasTradition(faction, "SEA_RAIDER_PROWS")) pct += 5;
  if (hasTradition(faction, "AXE_IRON_SPOILS")) pct += 5;
  if (hasTradition(faction, "AXE_WERGILD_BOOTY")) pct += 10;
  if (hasTradition(faction, "AXE_3")) pct += 10;
  pct += computeReligionRaidLootBonusPct(faction.religion);
  return pct;
}

export function computeFactionCombatRenownBonusPct(faction: FactionState): number {
  let pct = 0;
  if (hasTradition(faction, "AXE_SKALD_BOASTS")) pct += 10;
  if (hasTradition(faction, "AXE_3")) pct += 20;
  pct += computeReligionCombatRenownBonusPct(faction.religion);
  return pct;
}

export function computeFactionCaptureRenownBonus(faction: FactionState): number {
  let bonus = 0;
  if (hasTradition(faction, "SEA_STORM_HELMSMEN")) bonus += 5;
  if (hasTradition(faction, "SEA_3")) bonus += 15;
  if (hasTradition(faction, "AXE_WERGILD_BOOTY")) bonus += 5;
  return bonus;
}

export function getFactionMasteryGainPct(faction: FactionState): number {
  let pct = 100;
  if (hasTradition(faction, "HEARTH_APPRENTICE_BENCH")) pct += 20;
  if (hasTradition(faction, "HEARTH_2")) pct += 50;
  if (hasTradition(faction, "HEARTH_GUILD_HALLMARKS")) pct += 20;
  if (hasScience(faction, "METAL_PATTERN_WELD")) pct += 15;
  if (hasScience(faction, "METAL_ANVIL_GUILDS")) pct += 20;
  return pct;
}

export function getFactionAllYieldBonusPct(faction: FactionState): number {
  let pct = 0;
  if (hasTradition(faction, "HEARTH_3")) pct += 10;
  if (hasScience(faction, "METAL_RIVETED_BOSSES")) pct += 3;
  return pct;
}

export function getFactionCropBonusPct(faction: FactionState): number {
  let pct = getFactionAllYieldBonusPct(faction);
  if (hasTradition(faction, "HEARTH_SNOWSHOE_TRAILS")) pct += 5;
  if (hasScience(faction, "AGRI_CROP_ROTATION")) pct += 5;
  if (hasScience(faction, "AGRI_IRON_PLOW")) pct += 12;
  if (hasScience(faction, "AGRI_WATERMILLS")) pct += 8;
  pct += computeReligionCropBonusPct(faction.religion);
  return pct;
}

export function computeFactionFishingBonusPct(faction: FactionState): number {
  let pct = 0;
  if (hasTradition(faction, "SEA_HERRING_FLEETS")) pct += 10;
  if (hasTradition(faction, "SEA_AMBER_ROUTES")) pct += 5;
  return pct;
}

export function computeFactionTimberBonusPct(faction: FactionState): number {
  let pct = 0;
  if (hasTradition(faction, "HEARTH_TIMBER_SEASONING")) pct += 8;
  if (hasScience(faction, "SHIP_PINE_TAR")) pct += 5;
  if (hasScience(faction, "ENG_PALISADES")) pct += 5;
  return pct;
}

export function computeFactionIronBonusPct(faction: FactionState): number {
  let pct = 0;
  if (hasScience(faction, "METAL_CHARCOAL")) pct += 6;
  if (hasScience(faction, "METAL_ORE_WASHING")) pct += 8;
  if (hasScience(faction, "METAL_BELLOWS")) pct += 10;
  if (hasScience(faction, "METAL_ANVIL_GUILDS")) pct += 12;
  return pct;
}

export function computeFactionStoneBonusPct(faction: FactionState): number {
  let pct = 0;
  if (hasScience(faction, "METAL_ORE_WASHING")) pct += 5;
  if (hasScience(faction, "ENG_QUARRY_WEDGES")) pct += 10;
  if (hasScience(faction, "ENG_LIME_MORTAR")) pct += 12;
  if (hasScience(faction, "ENG_HEAVY_RAMS")) pct += 5;
  return pct;
}

export function computeFactionTradeSilverBonusPct(
  faction: FactionState,
  hasHarbor: boolean
): number {
  let pct = 0;
  if (hasTradition(faction, "THING_BORDER_TREATIES")) pct += 5;
  if (hasTradition(faction, "HEARTH_GUILD_HALLMARKS")) pct += 5;
  if (hasScience(faction, "SHIP_KNARR")) pct += 8;
  if (hasScience(faction, "SHIP_CARGO_HOLDS")) pct += 6;
  if (hasHarbor) {
    if (hasTradition(faction, "SEA_FJORD_TOLLS")) pct += 3;
    if (hasTradition(faction, "SEA_2")) pct += 5;
    if (hasTradition(faction, "SEA_AMBER_ROUTES")) pct += 7;
    if (hasScience(faction, "SHIP_HARBOR_CRANES")) pct += 3;
    if (hasScience(faction, "SHIP_PINE_TAR")) pct += 4;
  }
  pct += computeReligionTradeSilverBonusPct(faction.religion);
  return pct;
}

export function getFactionWinterFoodReliefPct(faction: FactionState): number {
  let pct = 0;
  if (hasTradition(faction, "HEARTH_1")) pct += 8;
  if (hasTradition(faction, "HEARTH_SALT_CURING")) pct += 7;
  if (hasTradition(faction, "HEARTH_SNOWSHOE_TRAILS")) pct += 10;
  return pct;
}

export function getFactionWinterAttritionScalePct(faction: FactionState): number {
  let scale = 100;
  if (hasTradition(faction, "HEARTH_PEAT_FIRES")) scale = Math.floor((scale * 75) / 100);
  if (hasTradition(faction, "HEARTH_3")) scale = Math.floor(scale / 2);
  if (hasScience(faction, "AGRI_HERBAL_MED")) scale = Math.floor(scale / 2);
  const relScale = computeReligionWinterAttritionScalePct(faction.religion);
  if (relScale !== 100) scale = Math.floor((scale * relScale) / 100);
  return scale;
}

export function getFactionCohesionBonus(faction: FactionState): number {
  let bonus = 0;
  if (hasTradition(faction, "THING_1")) bonus += 3;
  if (hasTradition(faction, "THING_OATH_RINGS")) bonus += 3;
  if (hasTradition(faction, "THING_BOND_COURTS")) bonus += 4;
  if (hasTradition(faction, "THING_BORDER_TREATIES")) bonus += 4;
  if (hasTradition(faction, "THING_3")) bonus += 10;
  bonus += computeReligionCohesionBonus(faction.religion);
  return bonus;
}

export function computeFactionHoldRenownBonus(
  faction: FactionState,
  isCapital: boolean
): number {
  let bonus = 0;
  if (isCapital && hasTradition(faction, "THING_OATH_RINGS")) bonus += 1;
  if (hasTradition(faction, "THING_2")) bonus += 2;
  if (hasTradition(faction, "THING_SKALD_CHRONICLES")) bonus += 1;
  if (hasScience(faction, "AGRI_SKALD_SCRIPTORIA")) bonus += 1;
  return bonus;
}

export function computeFactionThrallRevoltRelief(faction: FactionState): number {
  let relief = 0;
  if (hasTradition(faction, "THING_FREEMAN_CHARTER")) relief += 3;
  if (hasTradition(faction, "THING_THRALL_MANUMISSION")) relief += 4;
  if (hasTradition(faction, "THING_3")) relief += 8;
  return relief;
}

export function computeFactionDefenseBonusPct(faction: FactionState): number {
  let pct = 0;
  if (hasScience(faction, "METAL_RIVETED_BOSSES")) pct += 4;
  if (hasScience(faction, "ENG_EARTHWORKS")) pct += 3;
  if (hasScience(faction, "ENG_PALISADES")) pct += 5;
  if (hasScience(faction, "ENG_GATEHOUSES")) pct += 4;
  if (hasScience(faction, "ENG_WATCH_BEACONS")) pct += 4;
  if (hasScience(faction, "ENG_STONE_KEEPS")) pct += 10;
  pct += computeReligionDefenseBonusPct(faction.religion);
  return pct;
}

export function computeFactionGranaryCapBonus(faction: FactionState): number {
  let bonus = 0;
  if (hasTradition(faction, "HEARTH_SALT_CURING")) bonus += 20;
  if (hasScience(faction, "SHIP_CARGO_HOLDS")) bonus += 20;
  if (hasScience(faction, "ENG_GATEHOUSES")) bonus += 20;
  if (hasScience(faction, "ENG_STONE_KEEPS")) bonus += 60;
  if (hasScience(faction, "AGRI_WATERMILLS")) bonus += 20;
  if (hasScience(faction, "AGRI_BARN_CELLARS")) bonus += 30;
  return bonus;
}

export function computeFactionPopCapBonus(faction: FactionState): number {
  let bonus = 0;
  if (hasTradition(faction, "THING_THRALL_MANUMISSION")) bonus += 10;
  if (hasTradition(faction, "HEARTH_PEAT_FIRES")) bonus += 15;
  if (hasScience(faction, "AGRI_BARN_CELLARS")) bonus += 15;
  bonus += computeReligionPopCapBonus(faction.religion);
  return bonus;
}

export function computeFactionSiegeRamBonus(faction: FactionState): number {
  let bonus = 0;
  if (hasScience(faction, "ENG_SIEGE_CRAFT")) bonus += 5;
  if (hasScience(faction, "ENG_HEAVY_RAMS")) bonus += 3;
  return bonus;
}

export function computeFactionGarrisonRecoveryPerTurn(faction: FactionState): number {
  let recovery = 20;
  if (hasScience(faction, "ENG_WATCH_BEACONS")) recovery += 5;
  if (hasScience(faction, "AGRI_HERB_GARDENS")) recovery += 8;
  if (hasScience(faction, "AGRI_HERBAL_MED")) recovery += 20;
  return recovery;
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
  const missingPrereqs = spec.prereqs.filter(
    (prereq) => !faction.unlockedTraditions.includes(prereq)
  );
  if (missingPrereqs.length > 0) {
    const names = missingPrereqs.map((id) => TRADITION_SPECS[id].label).join(", ");
    throw new Error(`Cannot unlock ${spec.label}: missing prerequisite(s) ${names}`);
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
  const missingPrereqs = spec.prereqs.filter(
    (prereq) => !faction.unlockedSciences.includes(prereq)
  );
  if (missingPrereqs.length > 0) {
    const names = missingPrereqs.map((id) => SCIENCE_SPECS[id].label).join(", ");
    throw new Error(`Cannot unlock ${spec.label}: missing prerequisite(s) ${names}`);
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
  const nextShipClass: UnlockedShipClass =
    spec.unlocksShipClass !== undefined &&
    SHIP_CLASS_RANK[spec.unlocksShipClass] > SHIP_CLASS_RANK[faction.unlockedShipClass]
      ? spec.unlocksShipClass
      : faction.unlockedShipClass;

  return {
    ...faction,
    research: faction.research - spec.researchCost,
    unlockedSciences: nextUnlocked,
    unlockedGearTier: nextGearTier,
    unlockedShipClass: nextShipClass
  };
}
