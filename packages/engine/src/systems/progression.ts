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

export type TraditionBranch = "RAIDER" | "THING" | "HEARTH";
export type ScienceBranch = "SEAFARING" | "WARCRAFT" | "STEWARDSHIP";

export type ProgressionTier = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type ProgressionCol = 0 | 1 | 2;
export type ProgressionNodeRole =
  | "standard"
  | "keystone"
  | "branch_capstone"
  | "apex_capstone";

export type LaneAccent = "crimson" | "amber" | "sky" | "emerald" | "steel" | "violet";

export interface TreeLaneSpec {
  readonly id: string;
  readonly label: string;
  readonly accent: LaneAccent;
}

export const TRADITION_IDS = [
  // Tree 1: Way of the Raider (17 nodes)
  "RAID_SHIELD_DRILL",
  "RAID_MARCH_CADENCE",
  "RAID_IRON_SPOILS",
  "RAID_KEEL_AND_OAR",
  "RAID_SPEAR_WALL",
  "RAID_SKALD_BOASTS",
  "RAID_TIDAL_LORE",
  "RAID_HUSKARL_OATH",
  "RAID_DRAGON_PROWS",
  "RAID_OPEN_WATERS",
  "RAID_VETERAN_MEMORY",
  "RAID_PLUNDER_PACT",
  "RAID_STORM_HELMSMEN",
  "RAID_IMMORTAL_HIRD",
  "RAID_COASTAL_TERROR",
  "RAID_SEA_KING_FURY",
  "RAID_GREAT_HEATHEN_ARMY",
  // Tree 2: Way of the Thing (17 nodes)
  "THING_ALLTHING_CUSTOM",
  "THING_OATH_RINGS",
  "THING_FREEMAN_CHARTER",
  "THING_ENVOY_SAFECONDUCT",
  "THING_LAW_COURTS",
  "THING_MANUMISSION",
  "THING_SHADOW_RUNNERS",
  "THING_LAW_SPEAKER",
  "THING_LANDNAM_CLAIMS",
  "THING_KINSHIP_COMPACTS",
  "THING_SAGA_CHRONICLES",
  "THING_FREEHOLDER_THING",
  "THING_RAVEN_NETWORK",
  "THING_SACRED_LAW",
  "THING_REALM_CHARTER",
  "THING_WEB_OF_OATHS",
  "THING_HIGH_KING_PEACE",
  // Tree 3: Way of the Hearth (17 nodes)
  "HEARTH_WINTER_STORES",
  "HEARTH_SALT_CURING",
  "HEARTH_APPRENTICE_BENCH",
  "HEARTH_FJORD_TOLLS",
  "HEARTH_PEAT_FIRES",
  "HEARTH_TIMBER_SEASONING",
  "HEARTH_HERRING_FLEETS",
  "HEARTH_SNOWSHOE_TRAILS",
  "HEARTH_MASTER_GUILDS",
  "HEARTH_AMBER_ROUTES",
  "HEARTH_WINTER_CROPS",
  "HEARTH_GUILD_HALLMARKS",
  "HEARTH_SILVER_EXCHANGE",
  "HEARTH_HEART_OF_NORTH",
  "HEARTH_GRAND_WORKSHOPS",
  "HEARTH_NORTH_SEA_EMPORIUM",
  "HEARTH_GOLDEN_AGE"
] as const;

export type TraditionId = (typeof TRADITION_IDS)[number];

export interface TraditionNodeSpec {
  readonly id: TraditionId;
  readonly branch: TraditionBranch;
  readonly tier: ProgressionTier;
  readonly col: ProgressionCol;
  readonly label: string;
  readonly description: string;
  readonly renownCost: number;
  readonly prereqs: readonly TraditionId[];
  readonly minPrereqs?: number;
  readonly nodeRole: ProgressionNodeRole;
  readonly isKeystone: boolean;
}

export interface TraditionTreeSpec {
  readonly id: TraditionBranch;
  readonly label: string;
  readonly subtitle: string;
  readonly lanes: readonly [TreeLaneSpec, TreeLaneSpec, TreeLaneSpec];
  readonly nodeIds: readonly TraditionId[];
}

export const TRADITION_SPECS: Readonly<Record<TraditionId, TraditionNodeSpec>> = {
  // === Tree 1: Way of the Raider ===
  RAID_SHIELD_DRILL: {
    id: "RAID_SHIELD_DRILL",
    branch: "RAIDER",
    tier: 1,
    col: 1,
    label: "Shield-Brother Drill",
    description: "+3 XP/season training speed for drilling & yard units",
    renownCost: 5,
    prereqs: [],
    nodeRole: "standard",
    isKeystone: false
  },
  RAID_MARCH_CADENCE: {
    id: "RAID_MARCH_CADENCE",
    branch: "RAIDER",
    tier: 2,
    col: 0,
    label: "Marching Cadence",
    description: "-1 Silver Field Drill upkeep & +2 XP/season training speed",
    renownCost: 8,
    prereqs: ["RAID_SHIELD_DRILL"],
    nodeRole: "standard",
    isKeystone: false
  },
  RAID_IRON_SPOILS: {
    id: "RAID_IRON_SPOILS",
    branch: "RAIDER",
    tier: 2,
    col: 1,
    label: "Spoils of the Raid",
    description: "+10% raid silver plunder from pillaging, villages & raids",
    renownCost: 8,
    prereqs: ["RAID_SHIELD_DRILL"],
    nodeRole: "standard",
    isKeystone: false
  },
  RAID_KEEL_AND_OAR: {
    id: "RAID_KEEL_AND_OAR",
    branch: "RAIDER",
    tier: 2,
    col: 2,
    label: "Keel & Oar",
    description: "+0.5 Naval MP for embarked warbands",
    renownCost: 8,
    prereqs: ["RAID_SHIELD_DRILL"],
    nodeRole: "standard",
    isKeystone: false
  },
  RAID_SPEAR_WALL: {
    id: "RAID_SPEAR_WALL",
    branch: "RAIDER",
    tier: 3,
    col: 0,
    label: "Spear-Wall Forms",
    description: "+20 Field Drill XP cap (140) & +20 Training Yard cap (220)",
    renownCost: 12,
    prereqs: ["RAID_MARCH_CADENCE"],
    nodeRole: "standard",
    isKeystone: false
  },
  RAID_SKALD_BOASTS: {
    id: "RAID_SKALD_BOASTS",
    branch: "RAIDER",
    tier: 3,
    col: 1,
    label: "Skaldic War-Songs",
    description: "+10% combat renown & +15% post-battle regiment XP",
    renownCost: 12,
    prereqs: ["RAID_IRON_SPOILS"],
    nodeRole: "standard",
    isKeystone: false
  },
  RAID_TIDAL_LORE: {
    id: "RAID_TIDAL_LORE",
    branch: "RAIDER",
    tier: 3,
    col: 2,
    label: "Tidal Readings",
    description: "+1 Expedition sea range & +20% village raid food & thralls",
    renownCost: 12,
    prereqs: ["RAID_KEEL_AND_OAR"],
    nodeRole: "standard",
    isKeystone: false
  },
  RAID_HUSKARL_OATH: {
    id: "RAID_HUSKARL_OATH",
    branch: "RAIDER",
    tier: 4,
    col: 0,
    label: "Huskarl Oath",
    description: "Mead Hall cap 260→300 XP & +25 starting XP on new recruits",
    renownCost: 18,
    prereqs: ["RAID_SPEAR_WALL", "RAID_SKALD_BOASTS"],
    minPrereqs: 1,
    nodeRole: "keystone",
    isKeystone: true
  },
  RAID_DRAGON_PROWS: {
    id: "RAID_DRAGON_PROWS",
    branch: "RAIDER",
    tier: 4,
    col: 1,
    label: "Dragon-Head Prows",
    description: "-2 turns pillage cooldown & -20% village militia casualties",
    renownCost: 18,
    prereqs: ["RAID_SPEAR_WALL", "RAID_SKALD_BOASTS", "RAID_TIDAL_LORE"],
    minPrereqs: 1,
    nodeRole: "keystone",
    isKeystone: true
  },
  RAID_OPEN_WATERS: {
    id: "RAID_OPEN_WATERS",
    branch: "RAIDER",
    tier: 4,
    col: 2,
    label: "Open-Water Mastery",
    description: "+0.5 Naval MP & +15% overseas voyage loot",
    renownCost: 18,
    prereqs: ["RAID_SKALD_BOASTS", "RAID_TIDAL_LORE"],
    minPrereqs: 1,
    nodeRole: "keystone",
    isKeystone: true
  },
  RAID_VETERAN_MEMORY: {
    id: "RAID_VETERAN_MEMORY",
    branch: "RAIDER",
    tier: 5,
    col: 0,
    label: "Veteran Conditioning",
    description: "+8 turns XP decay grace, -1 Silver Field Drill upkeep & +0.5 Land MP",
    renownCost: 24,
    prereqs: ["RAID_HUSKARL_OATH"],
    nodeRole: "standard",
    isKeystone: false
  },
  RAID_PLUNDER_PACT: {
    id: "RAID_PLUNDER_PACT",
    branch: "RAIDER",
    tier: 5,
    col: 1,
    label: "Warband Plunder Pact",
    description: "+8 settlement capture renown & -25% expedition raid repel losses",
    renownCost: 24,
    prereqs: ["RAID_DRAGON_PROWS"],
    nodeRole: "standard",
    isKeystone: false
  },
  RAID_STORM_HELMSMEN: {
    id: "RAID_STORM_HELMSMEN",
    branch: "RAIDER",
    tier: 5,
    col: 2,
    label: "Storm Helmsmen",
    description: "+0.5 Naval MP & -25% expedition storm casualties",
    renownCost: 24,
    prereqs: ["RAID_OPEN_WATERS"],
    nodeRole: "standard",
    isKeystone: false
  },
  RAID_IMMORTAL_HIRD: {
    id: "RAID_IMMORTAL_HIRD",
    branch: "RAIDER",
    tier: 6,
    col: 0,
    label: "Oath of the Immortal Hird",
    description: "+20% post-battle XP, -40% idle XP decay & +3 XP/season training",
    renownCost: 36,
    prereqs: ["RAID_VETERAN_MEMORY"],
    nodeRole: "branch_capstone",
    isKeystone: true
  },
  RAID_COASTAL_TERROR: {
    id: "RAID_COASTAL_TERROR",
    branch: "RAIDER",
    tier: 6,
    col: 1,
    label: "Terror of the Coasts",
    description: "+15% combat renown, +15% raid plunder, +12 capture renown & -25% repel losses",
    renownCost: 36,
    prereqs: ["RAID_PLUNDER_PACT"],
    nodeRole: "branch_capstone",
    isKeystone: true
  },
  RAID_SEA_KING_FURY: {
    id: "RAID_SEA_KING_FURY",
    branch: "RAIDER",
    tier: 6,
    col: 2,
    label: "Sea-King's Fury",
    description: "+1 Expedition sea range, +20% voyage loot, +25% village raid food/thralls & +10 capture renown",
    renownCost: 36,
    prereqs: ["RAID_STORM_HELMSMEN"],
    nodeRole: "branch_capstone",
    isKeystone: true
  },
  RAID_GREAT_HEATHEN_ARMY: {
    id: "RAID_GREAT_HEATHEN_ARMY",
    branch: "RAIDER",
    tier: 7,
    col: 1,
    label: "Great Heathen Army",
    description:
      "Pillaging & village raids refund 50% max MP (1/turn per warband), warbands ignore Winter MP penalty, free Field Drill upkeep, +20% combat renown & +15 capture renown",
    renownCost: 55,
    prereqs: ["RAID_IMMORTAL_HIRD", "RAID_COASTAL_TERROR", "RAID_SEA_KING_FURY"],
    minPrereqs: 2,
    nodeRole: "apex_capstone",
    isKeystone: true
  },

  // === Tree 2: Way of the Thing ===
  THING_ALLTHING_CUSTOM: {
    id: "THING_ALLTHING_CUSTOM",
    branch: "THING",
    tier: 1,
    col: 1,
    label: "Allthing Custom",
    description: "+3 cohesion target across all owned holds",
    renownCost: 5,
    prereqs: [],
    nodeRole: "standard",
    isKeystone: false
  },
  THING_OATH_RINGS: {
    id: "THING_OATH_RINGS",
    branch: "THING",
    tier: 2,
    col: 0,
    label: "Oath-Rings",
    description: "+3 cohesion target & +1 renown/season in capital hold",
    renownCost: 8,
    prereqs: ["THING_ALLTHING_CUSTOM"],
    nodeRole: "standard",
    isKeystone: false
  },
  THING_FREEMAN_CHARTER: {
    id: "THING_FREEMAN_CHARTER",
    branch: "THING",
    tier: 2,
    col: 1,
    label: "Freeman Charter",
    description: "-3% thrall revolt risk & +10 hold population cap",
    renownCost: 8,
    prereqs: ["THING_ALLTHING_CUSTOM"],
    nodeRole: "standard",
    isKeystone: false
  },
  THING_ENVOY_SAFECONDUCT: {
    id: "THING_ENVOY_SAFECONDUCT",
    branch: "THING",
    tier: 2,
    col: 2,
    label: "Envoy Safe-Conduct",
    description: "+5% silver trade & +1 seasonal trust gain on active treaties",
    renownCost: 8,
    prereqs: ["THING_ALLTHING_CUSTOM"],
    nodeRole: "standard",
    isKeystone: false
  },
  THING_LAW_COURTS: {
    id: "THING_LAW_COURTS",
    branch: "THING",
    tier: 3,
    col: 0,
    label: "District Law-Courts",
    description: "+4 cohesion target & +5% scholar research output",
    renownCost: 12,
    prereqs: ["THING_OATH_RINGS"],
    nodeRole: "standard",
    isKeystone: false
  },
  THING_MANUMISSION: {
    id: "THING_MANUMISSION",
    branch: "THING",
    tier: 3,
    col: 1,
    label: "Path of Manumission",
    description: "-4% thrall revolt risk, +1 bonus renown per 4 freed thralls & +15% pop growth",
    renownCost: 12,
    prereqs: ["THING_FREEMAN_CHARTER"],
    nodeRole: "standard",
    isKeystone: false
  },
  THING_SHADOW_RUNNERS: {
    id: "THING_SHADOW_RUNNERS",
    branch: "THING",
    tier: 3,
    col: 2,
    label: "Whisper-Skalds",
    description: "+5% covert op success & -15% covert op silver cost",
    renownCost: 12,
    prereqs: ["THING_ENVOY_SAFECONDUCT"],
    nodeRole: "standard",
    isKeystone: false
  },
  THING_LAW_SPEAKER: {
    id: "THING_LAW_SPEAKER",
    branch: "THING",
    tier: 4,
    col: 0,
    label: "Law-Speaker",
    description: "Doubles refugee assimilation speed, +1 renown/season per hold & +8% covert success",
    renownCost: 18,
    prereqs: ["THING_LAW_COURTS", "THING_MANUMISSION"],
    minPrereqs: 1,
    nodeRole: "keystone",
    isKeystone: true
  },
  THING_LANDNAM_CLAIMS: {
    id: "THING_LANDNAM_CLAIMS",
    branch: "THING",
    tier: 4,
    col: 1,
    label: "Landnám Charters",
    description: "-25% founding resource cost (silver/timber/food), -8 turns cooldown & +15 pop cap",
    renownCost: 18,
    prereqs: ["THING_LAW_COURTS", "THING_MANUMISSION", "THING_SHADOW_RUNNERS"],
    minPrereqs: 1,
    nodeRole: "keystone",
    isKeystone: true
  },
  THING_KINSHIP_COMPACTS: {
    id: "THING_KINSHIP_COMPACTS",
    branch: "THING",
    tier: 4,
    col: 2,
    label: "Kinship Compacts",
    description: "+4% Trade Pact & Alliance trade bonus, +5% vassal tribute & -25% feast cost",
    renownCost: 18,
    prereqs: ["THING_MANUMISSION", "THING_SHADOW_RUNNERS"],
    minPrereqs: 1,
    nodeRole: "keystone",
    isKeystone: true
  },
  THING_SAGA_CHRONICLES: {
    id: "THING_SAGA_CHRONICLES",
    branch: "THING",
    tier: 5,
    col: 0,
    label: "Saga Chronicles",
    description: "+10% scholar research output & +5 feast cohesion gain",
    renownCost: 24,
    prereqs: ["THING_LAW_SPEAKER"],
    nodeRole: "standard",
    isKeystone: false
  },
  THING_FREEHOLDER_THING: {
    id: "THING_FREEHOLDER_THING",
    branch: "THING",
    tier: 5,
    col: 1,
    label: "Freeholder Assembly",
    description: "+20% pop growth, +25% village tribute silver & food & -4% thrall revolt risk",
    renownCost: 24,
    prereqs: ["THING_LANDNAM_CLAIMS"],
    nodeRole: "standard",
    isKeystone: false
  },
  THING_RAVEN_NETWORK: {
    id: "THING_RAVEN_NETWORK",
    branch: "THING",
    tier: 5,
    col: 2,
    label: "Raven-Web Spies",
    description: "-25% covert detection risk, -2 turns covert cooldown & +5% silver trade",
    renownCost: 24,
    prereqs: ["THING_KINSHIP_COMPACTS"],
    nodeRole: "standard",
    isKeystone: false
  },
  THING_SACRED_LAW: {
    id: "THING_SACRED_LAW",
    branch: "THING",
    tier: 6,
    col: 0,
    label: "Code of the Sacred Thing",
    description: "+5 cohesion target, +1 renown/season per hold, -2 turns feast cooldown & +2 feast renown",
    renownCost: 36,
    prereqs: ["THING_SAGA_CHRONICLES"],
    nodeRole: "branch_capstone",
    isKeystone: true
  },
  THING_REALM_CHARTER: {
    id: "THING_REALM_CHARTER",
    branch: "THING",
    tier: 6,
    col: 1,
    label: "Charter of the Free North",
    description: "+30 hold population cap, +25% pop growth & -25% founding resource cost",
    renownCost: 36,
    prereqs: ["THING_FREEHOLDER_THING"],
    nodeRole: "branch_capstone",
    isKeystone: true
  },
  THING_WEB_OF_OATHS: {
    id: "THING_WEB_OF_OATHS",
    branch: "THING",
    tier: 6,
    col: 2,
    label: "Web of Oaths & Shadows",
    description: "+8% vassal tribute, +12% covert success, -25% covert cost & -50% treaty-break renown penalty",
    renownCost: 36,
    prereqs: ["THING_RAVEN_NETWORK"],
    nodeRole: "branch_capstone",
    isKeystone: true
  },
  THING_HIGH_KING_PEACE: {
    id: "THING_HIGH_KING_PEACE",
    branch: "THING",
    tier: 7,
    col: 1,
    label: "High King's Peace",
    description:
      "+1 max building slot in full holds, Trade Pact/Alliance caps raised (40%/20%), +1 renown/season per hold, +8% vassal tribute, +5 cohesion & -5% thrall revolt",
    renownCost: 55,
    prereqs: ["THING_SACRED_LAW", "THING_REALM_CHARTER", "THING_WEB_OF_OATHS"],
    minPrereqs: 2,
    nodeRole: "apex_capstone",
    isKeystone: true
  },

  // === Tree 3: Way of the Hearth ===
  HEARTH_WINTER_STORES: {
    id: "HEARTH_WINTER_STORES",
    branch: "HEARTH",
    tier: 1,
    col: 1,
    label: "Winter Stores",
    description: "-10% winter food consumption across holds",
    renownCost: 5,
    prereqs: [],
    nodeRole: "standard",
    isKeystone: false
  },
  HEARTH_SALT_CURING: {
    id: "HEARTH_SALT_CURING",
    branch: "HEARTH",
    tier: 2,
    col: 0,
    label: "Salt & Smoke Curing",
    description: "-10% winter food consumption & +25 granary cap per hold",
    renownCost: 8,
    prereqs: ["HEARTH_WINTER_STORES"],
    nodeRole: "standard",
    isKeystone: false
  },
  HEARTH_APPRENTICE_BENCH: {
    id: "HEARTH_APPRENTICE_BENCH",
    branch: "HEARTH",
    tier: 2,
    col: 1,
    label: "Apprentice Benches",
    description: "+25% Workshop Craftsman mastery XP gain",
    renownCost: 8,
    prereqs: ["HEARTH_WINTER_STORES"],
    nodeRole: "standard",
    isKeystone: false
  },
  HEARTH_FJORD_TOLLS: {
    id: "HEARTH_FJORD_TOLLS",
    branch: "HEARTH",
    tier: 2,
    col: 2,
    label: "Fjord Harbor Tolls",
    description: "+5% coastal silver trade across harbor holds",
    renownCost: 8,
    prereqs: ["HEARTH_WINTER_STORES"],
    nodeRole: "standard",
    isKeystone: false
  },
  HEARTH_PEAT_FIRES: {
    id: "HEARTH_PEAT_FIRES",
    branch: "HEARTH",
    tier: 3,
    col: 0,
    label: "Longhouse Peat Fires",
    description: "-25% winter field attrition & +15 hold population cap",
    renownCost: 12,
    prereqs: ["HEARTH_SALT_CURING"],
    nodeRole: "standard",
    isKeystone: false
  },
  HEARTH_TIMBER_SEASONING: {
    id: "HEARTH_TIMBER_SEASONING",
    branch: "HEARTH",
    tier: 3,
    col: 1,
    label: "Seasoned Timbercraft",
    description: "+10% timber output & -5% building construction costs",
    renownCost: 12,
    prereqs: ["HEARTH_APPRENTICE_BENCH"],
    nodeRole: "standard",
    isKeystone: false
  },
  HEARTH_HERRING_FLEETS: {
    id: "HEARTH_HERRING_FLEETS",
    branch: "HEARTH",
    tier: 3,
    col: 2,
    label: "Herring Fleets",
    description: "+15% fishing food output across harbor holds",
    renownCost: 12,
    prereqs: ["HEARTH_FJORD_TOLLS"],
    nodeRole: "standard",
    isKeystone: false
  },
  HEARTH_SNOWSHOE_TRAILS: {
    id: "HEARTH_SNOWSHOE_TRAILS",
    branch: "HEARTH",
    tier: 4,
    col: 0,
    label: "Winter Fur & Trails",
    description: "-10% winter food burn, +1 blizzard shelter radius & -30% blizzard troop losses",
    renownCost: 18,
    prereqs: ["HEARTH_PEAT_FIRES", "HEARTH_TIMBER_SEASONING"],
    minPrereqs: 1,
    nodeRole: "keystone",
    isKeystone: true
  },
  HEARTH_MASTER_GUILDS: {
    id: "HEARTH_MASTER_GUILDS",
    branch: "HEARTH",
    tier: 4,
    col: 1,
    label: "Master Guilds",
    description: "+50% Workshop mastery XP gain & +12 turns workshop idle grace",
    renownCost: 18,
    prereqs: ["HEARTH_PEAT_FIRES", "HEARTH_TIMBER_SEASONING", "HEARTH_HERRING_FLEETS"],
    minPrereqs: 1,
    nodeRole: "keystone",
    isKeystone: true
  },
  HEARTH_AMBER_ROUTES: {
    id: "HEARTH_AMBER_ROUTES",
    branch: "HEARTH",
    tier: 4,
    col: 2,
    label: "Amber Sea-Lanes",
    description: "+10% coastal silver trade, +10% fishing food & +25% village tribute silver & food",
    renownCost: 18,
    prereqs: ["HEARTH_TIMBER_SEASONING", "HEARTH_HERRING_FLEETS"],
    minPrereqs: 1,
    nodeRole: "keystone",
    isKeystone: true
  },
  HEARTH_WINTER_CROPS: {
    id: "HEARTH_WINTER_CROPS",
    branch: "HEARTH",
    tier: 5,
    col: 0,
    label: "Hardened Winter Rye",
    description: "+10% Winter crop yield floor (20%→30% in Winter) & +35 granary cap",
    renownCost: 24,
    prereqs: ["HEARTH_SNOWSHOE_TRAILS"],
    nodeRole: "standard",
    isKeystone: false
  },
  HEARTH_GUILD_HALLMARKS: {
    id: "HEARTH_GUILD_HALLMARKS",
    branch: "HEARTH",
    tier: 5,
    col: 1,
    label: "Guild Hallmarks",
    description: "+5% silver trade & halves workshop idle mastery decay",
    renownCost: 24,
    prereqs: ["HEARTH_MASTER_GUILDS"],
    nodeRole: "standard",
    isKeystone: false
  },
  HEARTH_SILVER_EXCHANGE: {
    id: "HEARTH_SILVER_EXCHANGE",
    branch: "HEARTH",
    tier: 5,
    col: 2,
    label: "Northern Silver-Marts",
    description: "+5% silver trade, +1500 hoard upkeep threshold & +25% thrall sale silver",
    renownCost: 24,
    prereqs: ["HEARTH_AMBER_ROUTES"],
    nodeRole: "standard",
    isKeystone: false
  },
  HEARTH_HEART_OF_NORTH: {
    id: "HEARTH_HEART_OF_NORTH",
    branch: "HEARTH",
    tier: 6,
    col: 0,
    label: "Heart of the North",
    description: "Halves winter field attrition, -35% blizzard losses & +8% all material yields",
    renownCost: 36,
    prereqs: ["HEARTH_WINTER_CROPS"],
    nodeRole: "branch_capstone",
    isKeystone: true
  },
  HEARTH_GRAND_WORKSHOPS: {
    id: "HEARTH_GRAND_WORKSHOPS",
    branch: "HEARTH",
    tier: 6,
    col: 1,
    label: "Grand Artisan Guilds",
    description: "+10% flat Workshop output (stacks above Rank 5), +12% timber/iron/stone & -5% build cost",
    renownCost: 36,
    prereqs: ["HEARTH_GUILD_HALLMARKS"],
    nodeRole: "branch_capstone",
    isKeystone: true
  },
  HEARTH_NORTH_SEA_EMPORIUM: {
    id: "HEARTH_NORTH_SEA_EMPORIUM",
    branch: "HEARTH",
    tier: 6,
    col: 2,
    label: "North Sea Emporium",
    description: "+10% coastal trade, +15% fishing food & +1500 hoard upkeep threshold",
    renownCost: 36,
    prereqs: ["HEARTH_SILVER_EXCHANGE"],
    nodeRole: "branch_capstone",
    isKeystone: true
  },
  HEARTH_GOLDEN_AGE: {
    id: "HEARTH_GOLDEN_AGE",
    branch: "HEARTH",
    tier: 7,
    col: 1,
    label: "Golden Age of the North",
    description:
      "Granary overflow sells food at 1:1 silver (was 2:1), holds shelter warbands from Winter Attrition & Blizzards within 3 hexes, +12% all material yields & -10% build cost",
    renownCost: 55,
    prereqs: ["HEARTH_HEART_OF_NORTH", "HEARTH_GRAND_WORKSHOPS", "HEARTH_NORTH_SEA_EMPORIUM"],
    minPrereqs: 2,
    nodeRole: "apex_capstone",
    isKeystone: true
  }
};

export const TRADITION_TREES: readonly TraditionTreeSpec[] = [
  {
    id: "RAIDER",
    label: "Way of the Raider",
    subtitle: "Hird discipline, coastal pillaging & Viking sea-raids",
    lanes: [
      { id: "hird", label: "Shield-Wall & Hird", accent: "crimson" },
      { id: "plunder", label: "Vikingr & Plunder", accent: "amber" },
      { id: "reavers", label: "Sea-Wolves & Reavers", accent: "sky" }
    ],
    nodeIds: TRADITION_IDS.filter((id) => TRADITION_SPECS[id].branch === "RAIDER")
  },
  {
    id: "THING",
    label: "Way of the Thing",
    subtitle: "Allthing law, realm charters, vassalage & shadow-skalds",
    lanes: [
      { id: "law", label: "Law & Kinship", accent: "amber" },
      { id: "charter", label: "Charter & Expansion", accent: "emerald" },
      { id: "intrigue", label: "Envoys & Shadow-Skalds", accent: "violet" }
    ],
    nodeIds: TRADITION_IDS.filter((id) => TRADITION_SPECS[id].branch === "THING")
  },
  {
    id: "HEARTH",
    label: "Way of the Hearth",
    subtitle: "Winter endurance, master guilds & northern sea-lanes",
    lanes: [
      { id: "winter", label: "Winter Endurance", accent: "sky" },
      { id: "guilds", label: "Master Guilds & Craft", accent: "amber" },
      { id: "lanes", label: "Harbors & Sea-Lanes", accent: "emerald" }
    ],
    nodeIds: TRADITION_IDS.filter((id) => TRADITION_SPECS[id].branch === "HEARTH")
  }
];

export const TRADITION_TREE_BY_ID: Readonly<Record<TraditionBranch, TraditionTreeSpec>> = {
  RAIDER: TRADITION_TREES[0]!,
  THING: TRADITION_TREES[1]!,
  HEARTH: TRADITION_TREES[2]!
};

export const SCIENCE_IDS = [
  // Tree 4: Seafaring & Navigation (17 nodes)
  "SHIP_CLINKER",
  "SHIP_KARVE",
  "SHIP_HARBOR_CRANES",
  "SHIP_COASTAL_CHARTS",
  "SHIP_OAR_DRILL",
  "SHIP_PINE_TAR",
  "SHIP_PROVISION_CASKS",
  "SHIP_WOOL_SAILS",
  "SHIP_KNARR",
  "SHIP_SUNSTONE",
  "SHIP_STEERING_OARS",
  "SHIP_CARGO_HOLDS",
  "SHIP_STAR_NAVIGATION",
  "SHIP_DRAKKAR",
  "SHIP_TRADE_ARMADA",
  "SHIP_WHALE_ROAD",
  "SHIP_OCEAN_SOVEREIGNS",
  // Tree 5: Smithing & Siegecraft (17 nodes)
  "METAL_CHARCOAL",
  "METAL_BOG_IRON",
  "METAL_ORE_WASHING",
  "ENG_EARTHWORKS",
  "METAL_PATTERN_WELD",
  "METAL_BELLOWS",
  "ENG_PALISADES",
  "METAL_STEEL",
  "ENG_QUARRY_WEDGES",
  "ENG_SIEGE_CRAFT",
  "METAL_RIVETED_BOSSES",
  "METAL_ANVIL_GUILDS",
  "ENG_HEAVY_RAMS",
  "METAL_MAIL_DANE_AXE",
  "METAL_RUNIC_IRONWORKS",
  "ENG_STONE_KEEPS",
  "WAR_IRON_STONE_HEGEMONY",
  // Tree 6: Husbandry & Lore (17 nodes)
  "AGRI_CROP_ROTATION",
  "AGRI_IRON_PLOW",
  "AGRI_HERB_GARDENS",
  "AGRI_RUNIC_TALLIES",
  "AGRI_WATERMILLS",
  "AGRI_SUPPLY_WAGONS",
  "ENG_LIME_MORTAR",
  "AGRI_BARN_CELLARS",
  "AGRI_GREAT_ROADS",
  "AGRI_SKALD_SCRIPTORIA",
  "AGRI_WINTER_FODDER",
  "AGRI_FIELD_CHIRURGERY",
  "AGRI_WATCH_BEACONS",
  "AGRI_NORTHERN_GRANARY",
  "AGRI_HERBAL_MED",
  "AGRI_GRAND_LIBRARY",
  "AGRI_ALLFATHER_WISDOM"
] as const;

export type ScienceId = (typeof SCIENCE_IDS)[number];

export interface ScienceNodeSpec {
  readonly id: ScienceId;
  readonly branch: ScienceBranch;
  readonly tier: ProgressionTier;
  readonly col: ProgressionCol;
  readonly label: string;
  readonly description: string;
  readonly researchCost: number;
  readonly prereqs: readonly ScienceId[];
  readonly minPrereqs?: number;
  readonly nodeRole: ProgressionNodeRole;
  readonly isKeystone: boolean;
  readonly unlocksGearTier?: number;
  readonly unlocksShipClass?: ShipClass;
}

export interface ScienceTreeSpec {
  readonly id: ScienceBranch;
  readonly label: string;
  readonly subtitle: string;
  readonly lanes: readonly [TreeLaneSpec, TreeLaneSpec, TreeLaneSpec];
  readonly nodeIds: readonly ScienceId[];
}

export const SCIENCE_SPECS: Readonly<Record<ScienceId, ScienceNodeSpec>> = {
  // === Tree 4: Seafaring & Navigation ===
  SHIP_CLINKER: {
    id: "SHIP_CLINKER",
    branch: "SEAFARING",
    tier: 1,
    col: 1,
    label: "Clinker Planking",
    description: "+0.5 Naval MP for embarked warbands",
    researchCost: 8,
    prereqs: [],
    nodeRole: "standard",
    isKeystone: false
  },
  SHIP_KARVE: {
    id: "SHIP_KARVE",
    branch: "SEAFARING",
    tier: 2,
    col: 0,
    label: "Karve Longboats",
    description: "Unlocks agile Karve raiders (-15% expedition storm casualties)",
    researchCost: 14,
    prereqs: ["SHIP_CLINKER"],
    nodeRole: "standard",
    isKeystone: false,
    unlocksShipClass: "KARVE"
  },
  SHIP_HARBOR_CRANES: {
    id: "SHIP_HARBOR_CRANES",
    branch: "SEAFARING",
    tier: 2,
    col: 1,
    label: "Timber Slipways",
    description: "+5% coastal silver trade & +5% timber output",
    researchCost: 14,
    prereqs: ["SHIP_CLINKER"],
    nodeRole: "standard",
    isKeystone: false
  },
  SHIP_COASTAL_CHARTS: {
    id: "SHIP_COASTAL_CHARTS",
    branch: "SEAFARING",
    tier: 2,
    col: 2,
    label: "Fjord Soundings",
    description: "+1 Expedition sea range & +15% explore treasure",
    researchCost: 14,
    prereqs: ["SHIP_CLINKER"],
    nodeRole: "standard",
    isKeystone: false
  },
  SHIP_OAR_DRILL: {
    id: "SHIP_OAR_DRILL",
    branch: "SEAFARING",
    tier: 3,
    col: 0,
    label: "Balanced Oar-Banks",
    description: "+0.5 Naval MP for embarked warbands & -15% expedition storm casualties",
    researchCost: 20,
    prereqs: ["SHIP_KARVE"],
    nodeRole: "standard",
    isKeystone: false
  },
  SHIP_PINE_TAR: {
    id: "SHIP_PINE_TAR",
    branch: "SEAFARING",
    tier: 3,
    col: 1,
    label: "Pine-Tar Caulking",
    description: "+5% coastal trade, +8% timber & -20% expedition storm casualties",
    researchCost: 20,
    prereqs: ["SHIP_HARBOR_CRANES"],
    nodeRole: "standard",
    isKeystone: false
  },
  SHIP_PROVISION_CASKS: {
    id: "SHIP_PROVISION_CASKS",
    branch: "SEAFARING",
    tier: 3,
    col: 2,
    label: "Sealed Provision Casks",
    description: "-30% overseas voyage provision cost & -25% lost-at-sea risk",
    researchCost: 20,
    prereqs: ["SHIP_COASTAL_CHARTS"],
    nodeRole: "standard",
    isKeystone: false
  },
  SHIP_WOOL_SAILS: {
    id: "SHIP_WOOL_SAILS",
    branch: "SEAFARING",
    tier: 4,
    col: 0,
    label: "Square Wool Sails",
    description: "+1 Expedition sea range & -15% expedition storm casualties",
    researchCost: 28,
    prereqs: ["SHIP_OAR_DRILL"],
    nodeRole: "keystone",
    isKeystone: true
  },
  SHIP_KNARR: {
    id: "SHIP_KNARR",
    branch: "SEAFARING",
    tier: 4,
    col: 1,
    label: "Knarr Hulls",
    description: "Unlocks deep-hull Knarr trade ships (+8% silver trade & +25 granary cap)",
    researchCost: 28,
    prereqs: ["SHIP_OAR_DRILL", "SHIP_PINE_TAR", "SHIP_PROVISION_CASKS"],
    minPrereqs: 1,
    nodeRole: "keystone",
    isKeystone: true,
    unlocksShipClass: "KNARR"
  },
  SHIP_SUNSTONE: {
    id: "SHIP_SUNSTONE",
    branch: "SEAFARING",
    tier: 4,
    col: 2,
    label: "Icelandic Sunstone",
    description: "+0.5 Naval MP & removes Winter expedition sea-range penalty",
    researchCost: 28,
    prereqs: ["SHIP_PINE_TAR", "SHIP_PROVISION_CASKS"],
    minPrereqs: 1,
    nodeRole: "keystone",
    isKeystone: true
  },
  SHIP_STEERING_OARS: {
    id: "SHIP_STEERING_OARS",
    branch: "SEAFARING",
    tier: 5,
    col: 0,
    label: "Deep-Keel Rudders",
    description: "-25% expedition raid repel losses & +5% raid silver plunder",
    researchCost: 36,
    prereqs: ["SHIP_WOOL_SAILS"],
    nodeRole: "standard",
    isKeystone: false
  },
  SHIP_CARGO_HOLDS: {
    id: "SHIP_CARGO_HOLDS",
    branch: "SEAFARING",
    tier: 5,
    col: 1,
    label: "Reinforced Cargo Holds",
    description: "+7% silver trade, +30 granary cap & +10% coastal siege smuggling relief",
    researchCost: 36,
    prereqs: ["SHIP_KNARR"],
    nodeRole: "standard",
    isKeystone: false
  },
  SHIP_STAR_NAVIGATION: {
    id: "SHIP_STAR_NAVIGATION",
    branch: "SEAFARING",
    tier: 5,
    col: 2,
    label: "Star-Charting & Lodestones",
    description: "-1 turn overseas voyage duration (min 1) & +20% overseas voyage loot",
    researchCost: 36,
    prereqs: ["SHIP_SUNSTONE"],
    nodeRole: "standard",
    isKeystone: false
  },
  SHIP_DRAKKAR: {
    id: "SHIP_DRAKKAR",
    branch: "SEAFARING",
    tier: 6,
    col: 0,
    label: "Drakkar Warships",
    description: "Upgrades fleets to Ocean-going Drakkars (Deep Sea travel) & +10% raid plunder",
    researchCost: 50,
    prereqs: ["SHIP_STEERING_OARS"],
    nodeRole: "branch_capstone",
    isKeystone: true,
    unlocksShipClass: "DRAKKAR"
  },
  SHIP_TRADE_ARMADA: {
    id: "SHIP_TRADE_ARMADA",
    branch: "SEAFARING",
    tier: 6,
    col: 1,
    label: "Northern Trade Armada",
    description: "+10% coastal trade, +45 granary cap & +10% coastal siege smuggling relief",
    researchCost: 50,
    prereqs: ["SHIP_CARGO_HOLDS"],
    nodeRole: "branch_capstone",
    isKeystone: true
  },
  SHIP_WHALE_ROAD: {
    id: "SHIP_WHALE_ROAD",
    branch: "SEAFARING",
    tier: 6,
    col: 2,
    label: "Masters of the Whale-Road",
    description: "-35% storm casualties & lost-at-sea risk, +25% voyage loot & +30% explore treasure",
    researchCost: 50,
    prereqs: ["SHIP_STAR_NAVIGATION"],
    nodeRole: "branch_capstone",
    isKeystone: true
  },
  SHIP_OCEAN_SOVEREIGNS: {
    id: "SHIP_OCEAN_SOVEREIGNS",
    branch: "SEAFARING",
    tier: 7,
    col: 1,
    label: "Sovereigns of the Whale-Road",
    description:
      "Fleets ignore Sea Ice winter lockouts, overseas voyages never suffer losses or Lost-at-Sea, +0.5 Naval MP, +1 Expedition sea range & +20% voyage loot",
    researchCost: 75,
    prereqs: ["SHIP_DRAKKAR", "SHIP_TRADE_ARMADA", "SHIP_WHALE_ROAD"],
    minPrereqs: 2,
    nodeRole: "apex_capstone",
    isKeystone: true
  },

  // === Tree 5: Smithing & Siegecraft ===
  METAL_CHARCOAL: {
    id: "METAL_CHARCOAL",
    branch: "WARCRAFT",
    tier: 1,
    col: 1,
    label: "Charcoal Kilns",
    description: "+8% iron output across all owned holds",
    researchCost: 8,
    prereqs: [],
    nodeRole: "standard",
    isKeystone: false
  },
  METAL_BOG_IRON: {
    id: "METAL_BOG_IRON",
    branch: "WARCRAFT",
    tier: 2,
    col: 0,
    label: "Bog Iron Smelting",
    description: "Upgrades regiments to Gear Tier 1 (Bog Iron weapons & shields)",
    researchCost: 14,
    prereqs: ["METAL_CHARCOAL"],
    nodeRole: "standard",
    isKeystone: false,
    unlocksGearTier: 1
  },
  METAL_ORE_WASHING: {
    id: "METAL_ORE_WASHING",
    branch: "WARCRAFT",
    tier: 2,
    col: 1,
    label: "Bog Ore Washing",
    description: "+10% iron output & +8% stone output",
    researchCost: 14,
    prereqs: ["METAL_CHARCOAL"],
    nodeRole: "standard",
    isKeystone: false
  },
  ENG_EARTHWORKS: {
    id: "ENG_EARTHWORKS",
    branch: "WARCRAFT",
    tier: 2,
    col: 2,
    label: "Earthen Berms",
    description: "+4% fortification defense on owned holds",
    researchCost: 14,
    prereqs: ["METAL_CHARCOAL"],
    nodeRole: "standard",
    isKeystone: false
  },
  METAL_PATTERN_WELD: {
    id: "METAL_PATTERN_WELD",
    branch: "WARCRAFT",
    tier: 3,
    col: 0,
    label: "Pattern Welding",
    description: "+20% Workshop mastery XP gain & +2 XP/season training speed",
    researchCost: 20,
    prereqs: ["METAL_BOG_IRON"],
    nodeRole: "standard",
    isKeystone: false
  },
  METAL_BELLOWS: {
    id: "METAL_BELLOWS",
    branch: "WARCRAFT",
    tier: 3,
    col: 1,
    label: "Twin Leather Bellows",
    description: "+12% iron output & -10% regiment iron recruitment cost",
    researchCost: 20,
    prereqs: ["METAL_ORE_WASHING"],
    nodeRole: "standard",
    isKeystone: false
  },
  ENG_PALISADES: {
    id: "ENG_PALISADES",
    branch: "WARCRAFT",
    tier: 3,
    col: 2,
    label: "Reinforced Palisades",
    description: "+6% fortification defense & +8% timber output",
    researchCost: 20,
    prereqs: ["ENG_EARTHWORKS"],
    nodeRole: "standard",
    isKeystone: false
  },
  METAL_STEEL: {
    id: "METAL_STEEL",
    branch: "WARCRAFT",
    tier: 4,
    col: 0,
    label: "Steel Forging",
    description: "Upgrades regiments to Gear Tier 2 (Tempered Steel weapons & shields)",
    researchCost: 28,
    prereqs: ["METAL_PATTERN_WELD"],
    nodeRole: "keystone",
    isKeystone: true,
    unlocksGearTier: 2
  },
  ENG_QUARRY_WEDGES: {
    id: "ENG_QUARRY_WEDGES",
    branch: "WARCRAFT",
    tier: 4,
    col: 1,
    label: "Iron Quarry Wedges",
    description: "+15% stone output & -10% building construction costs",
    researchCost: 28,
    prereqs: ["METAL_PATTERN_WELD", "METAL_BELLOWS", "ENG_PALISADES"],
    minPrereqs: 1,
    nodeRole: "keystone",
    isKeystone: true
  },
  ENG_SIEGE_CRAFT: {
    id: "ENG_SIEGE_CRAFT",
    branch: "WARCRAFT",
    tier: 4,
    col: 2,
    label: "Siege Timbercraft",
    description: "+4 assault breach power per siege engine & -20% siege equipment cost",
    researchCost: 28,
    prereqs: ["METAL_BELLOWS", "ENG_PALISADES"],
    minPrereqs: 1,
    nodeRole: "keystone",
    isKeystone: true
  },
  METAL_RIVETED_BOSSES: {
    id: "METAL_RIVETED_BOSSES",
    branch: "WARCRAFT",
    tier: 5,
    col: 0,
    label: "Riveted Shield Bosses",
    description: "+4% hold defense & -5% regiment silver recruitment cost",
    researchCost: 36,
    prereqs: ["METAL_STEEL"],
    nodeRole: "standard",
    isKeystone: false
  },
  METAL_ANVIL_GUILDS: {
    id: "METAL_ANVIL_GUILDS",
    branch: "WARCRAFT",
    tier: 5,
    col: 1,
    label: "Master Smithies",
    description: "+15% iron output, +20% Workshop mastery XP & -10% recruit silver & iron cost",
    researchCost: 36,
    prereqs: ["ENG_QUARRY_WEDGES"],
    nodeRole: "standard",
    isKeystone: false
  },
  ENG_HEAVY_RAMS: {
    id: "ENG_HEAVY_RAMS",
    branch: "WARCRAFT",
    tier: 5,
    col: 2,
    label: "Iron-Shod Rams & Gatehouses",
    description: "+3 assault breach power per engine, +25 granary cap & -15% siege engine cost",
    researchCost: 36,
    prereqs: ["ENG_SIEGE_CRAFT"],
    nodeRole: "standard",
    isKeystone: false
  },
  METAL_MAIL_DANE_AXE: {
    id: "METAL_MAIL_DANE_AXE",
    branch: "WARCRAFT",
    tier: 6,
    col: 0,
    label: "Mail & Dane Axes",
    description: "Upgrades regiments to Gear Tier 3 (Ringmail & Heavy Dane Axes) & +25 starting XP on recruits",
    researchCost: 50,
    prereqs: ["METAL_RIVETED_BOSSES"],
    nodeRole: "branch_capstone",
    isKeystone: true,
    unlocksGearTier: 3
  },
  METAL_RUNIC_IRONWORKS: {
    id: "METAL_RUNIC_IRONWORKS",
    branch: "WARCRAFT",
    tier: 6,
    col: 1,
    label: "Runic Ironworks",
    description: "+20% iron & stone output, -10% recruit iron cost & +10% flat Workshop output",
    researchCost: 50,
    prereqs: ["METAL_ANVIL_GUILDS"],
    nodeRole: "branch_capstone",
    isKeystone: true
  },
  ENG_STONE_KEEPS: {
    id: "ENG_STONE_KEEPS",
    branch: "WARCRAFT",
    tier: 6,
    col: 2,
    label: "Stone Keeps & Great Engines",
    description: "+8% hold defense, +3 assault breach power per engine & +60 granary cap",
    researchCost: 50,
    prereqs: ["ENG_HEAVY_RAMS"],
    nodeRole: "branch_capstone",
    isKeystone: true
  },
  WAR_IRON_STONE_HEGEMONY: {
    id: "WAR_IRON_STONE_HEGEMONY",
    branch: "WARCRAFT",
    tier: 7,
    col: 1,
    label: "Iron & Stone Hegemony",
    description:
      "New recruits spawn at full unlocked Gear Tier (bypassing building caps), +1 max Ram & +1 max Siege Tower, +4% hold defense, -10% recruit silver & iron cost & +15% iron & stone",
    researchCost: 75,
    prereqs: ["METAL_MAIL_DANE_AXE", "METAL_RUNIC_IRONWORKS", "ENG_STONE_KEEPS"],
    minPrereqs: 2,
    nodeRole: "apex_capstone",
    isKeystone: true
  },

  // === Tree 6: Husbandry & Lore ===
  AGRI_CROP_ROTATION: {
    id: "AGRI_CROP_ROTATION",
    branch: "STEWARDSHIP",
    tier: 1,
    col: 1,
    label: "Three-Field Rotation",
    description: "+6% crop food output across all settlements",
    researchCost: 8,
    prereqs: [],
    nodeRole: "standard",
    isKeystone: false
  },
  AGRI_IRON_PLOW: {
    id: "AGRI_IRON_PLOW",
    branch: "STEWARDSHIP",
    tier: 2,
    col: 0,
    label: "Heavy Iron Plow",
    description: "+12% crop food output across all settlements",
    researchCost: 14,
    prereqs: ["AGRI_CROP_ROTATION"],
    nodeRole: "standard",
    isKeystone: false
  },
  AGRI_HERB_GARDENS: {
    id: "AGRI_HERB_GARDENS",
    branch: "STEWARDSHIP",
    tier: 2,
    col: 1,
    label: "Physic Gardens",
    description: "+8 garrison recovery/season across owned holds",
    researchCost: 14,
    prereqs: ["AGRI_CROP_ROTATION"],
    nodeRole: "standard",
    isKeystone: false
  },
  AGRI_RUNIC_TALLIES: {
    id: "AGRI_RUNIC_TALLIES",
    branch: "STEWARDSHIP",
    tier: 2,
    col: 2,
    label: "Runic Ledger Staves",
    description: "+10% scholar research output",
    researchCost: 14,
    prereqs: ["AGRI_CROP_ROTATION"],
    nodeRole: "standard",
    isKeystone: false
  },
  AGRI_WATERMILLS: {
    id: "AGRI_WATERMILLS",
    branch: "STEWARDSHIP",
    tier: 3,
    col: 0,
    label: "Stream Watermills",
    description: "+10% crop food output & +25 granary cap per hold",
    researchCost: 20,
    prereqs: ["AGRI_IRON_PLOW"],
    nodeRole: "standard",
    isKeystone: false
  },
  AGRI_SUPPLY_WAGONS: {
    id: "AGRI_SUPPLY_WAGONS",
    branch: "STEWARDSHIP",
    tier: 3,
    col: 1,
    label: "Supply Wagons",
    description: "+20 granary cap & +8 garrison recovery/season",
    researchCost: 20,
    prereqs: ["AGRI_HERB_GARDENS"],
    nodeRole: "standard",
    isKeystone: false
  },
  ENG_LIME_MORTAR: {
    id: "ENG_LIME_MORTAR",
    branch: "STEWARDSHIP",
    tier: 3,
    col: 2,
    label: "Lime Kiln Mortar",
    description: "+12% stone output & -10% building construction costs",
    researchCost: 20,
    prereqs: ["AGRI_RUNIC_TALLIES"],
    nodeRole: "standard",
    isKeystone: false
  },
  AGRI_BARN_CELLARS: {
    id: "AGRI_BARN_CELLARS",
    branch: "STEWARDSHIP",
    tier: 4,
    col: 0,
    label: "Frost-Proof Cellars",
    description: "+40 granary cap & +20 hold population cap",
    researchCost: 28,
    prereqs: ["AGRI_WATERMILLS", "AGRI_SUPPLY_WAGONS"],
    minPrereqs: 1,
    nodeRole: "keystone",
    isKeystone: true
  },
  AGRI_GREAT_ROADS: {
    id: "AGRI_GREAT_ROADS",
    branch: "STEWARDSHIP",
    tier: 4,
    col: 1,
    label: "Paved March-Roads",
    description: "+0.5 Land MP for warbands & +1 warband vision range",
    researchCost: 28,
    prereqs: ["AGRI_WATERMILLS", "AGRI_SUPPLY_WAGONS", "ENG_LIME_MORTAR"],
    minPrereqs: 1,
    nodeRole: "keystone",
    isKeystone: true
  },
  AGRI_SKALD_SCRIPTORIA: {
    id: "AGRI_SKALD_SCRIPTORIA",
    branch: "STEWARDSHIP",
    tier: 4,
    col: 2,
    label: "Lore-Keeper Halls",
    description: "+15% scholar research output & +1 renown/season per hold",
    researchCost: 28,
    prereqs: ["AGRI_SUPPLY_WAGONS", "ENG_LIME_MORTAR"],
    minPrereqs: 1,
    nodeRole: "keystone",
    isKeystone: true
  },
  AGRI_WINTER_FODDER: {
    id: "AGRI_WINTER_FODDER",
    branch: "STEWARDSHIP",
    tier: 5,
    col: 0,
    label: "Winter Fodder Barns",
    description: "+12% crop food output & +15% hold population growth",
    researchCost: 36,
    prereqs: ["AGRI_BARN_CELLARS"],
    nodeRole: "standard",
    isKeystone: false
  },
  AGRI_FIELD_CHIRURGERY: {
    id: "AGRI_FIELD_CHIRURGERY",
    branch: "STEWARDSHIP",
    tier: 5,
    col: 1,
    label: "Battlefield Chirurgery",
    description: "+12 garrison recovery/season & +15 hold population cap",
    researchCost: 36,
    prereqs: ["AGRI_GREAT_ROADS"],
    nodeRole: "standard",
    isKeystone: false
  },
  AGRI_WATCH_BEACONS: {
    id: "AGRI_WATCH_BEACONS",
    branch: "STEWARDSHIP",
    tier: 5,
    col: 2,
    label: "Signal Beacons & Archives",
    description: "+4% hold defense, +8 garrison recovery/season & +5% scholar research",
    researchCost: 36,
    prereqs: ["AGRI_SKALD_SCRIPTORIA"],
    nodeRole: "standard",
    isKeystone: false
  },
  AGRI_NORTHERN_GRANARY: {
    id: "AGRI_NORTHERN_GRANARY",
    branch: "STEWARDSHIP",
    tier: 6,
    col: 0,
    label: "Northern Granary Realm",
    description: "+25% crop output, +65 granary cap, +25 hold pop cap & +25% pop growth",
    researchCost: 50,
    prereqs: ["AGRI_WINTER_FODDER"],
    nodeRole: "branch_capstone",
    isKeystone: true
  },
  AGRI_HERBAL_MED: {
    id: "AGRI_HERBAL_MED",
    branch: "STEWARDSHIP",
    tier: 6,
    col: 1,
    label: "Herbal Medicine & Apothecary",
    description: "+25 garrison recovery/season, +10% crop output & -20% siege food drain",
    researchCost: 50,
    prereqs: ["AGRI_FIELD_CHIRURGERY"],
    nodeRole: "branch_capstone",
    isKeystone: true
  },
  AGRI_GRAND_LIBRARY: {
    id: "AGRI_GRAND_LIBRARY",
    branch: "STEWARDSHIP",
    tier: 6,
    col: 2,
    label: "Grand Runic Academy",
    description: "+15% scholar research, +1 renown/season in capital & -5% construction costs",
    researchCost: 50,
    prereqs: ["AGRI_WATCH_BEACONS"],
    nodeRole: "branch_capstone",
    isKeystone: true
  },
  AGRI_ALLFATHER_WISDOM: {
    id: "AGRI_ALLFATHER_WISDOM",
    branch: "STEWARDSHIP",
    tier: 7,
    col: 1,
    label: "All-Father's Wisdom",
    description:
      "Besieged fed holds recover garrison at 50% normal rate, +1 bonus Scholar, -1 turn build time (min 1), +15% scholar research, +10% crop & timber & +15 garrison recovery",
    researchCost: 75,
    prereqs: ["AGRI_NORTHERN_GRANARY", "AGRI_HERBAL_MED", "AGRI_GRAND_LIBRARY"],
    minPrereqs: 2,
    nodeRole: "apex_capstone",
    isKeystone: true
  }
};

export const SCIENCE_TREES: readonly ScienceTreeSpec[] = [
  {
    id: "SEAFARING",
    label: "Seafaring & Navigation",
    subtitle: "Clinker hulls, Karves, Knarrs, Sunstones & Ocean Drakkars",
    lanes: [
      { id: "warships", label: "Warship Hulls", accent: "crimson" },
      { id: "merchant", label: "Merchant Fleets", accent: "amber" },
      { id: "navigation", label: "Ocean Navigation", accent: "sky" }
    ],
    nodeIds: SCIENCE_IDS.filter((id) => SCIENCE_SPECS[id].branch === "SEAFARING")
  },
  {
    id: "WARCRAFT",
    label: "Smithing & Siegecraft",
    subtitle: "Bog iron, tempered steel, Dane axes, siege rams & stone keeps",
    lanes: [
      { id: "arms", label: "Arms & Armor", accent: "crimson" },
      { id: "forges", label: "Forges & Quarries", accent: "amber" },
      { id: "siege", label: "Fortifications & Siege", accent: "steel" }
    ],
    nodeIds: SCIENCE_IDS.filter((id) => SCIENCE_SPECS[id].branch === "WARCRAFT")
  },
  {
    id: "STEWARDSHIP",
    label: "Husbandry & Lore",
    subtitle: "Crop yields, paved roads, herbal medicine & runic scholarship",
    lanes: [
      { id: "husbandry", label: "Agriculture & Granaries", accent: "emerald" },
      { id: "logistics", label: "Roads & Medicine", accent: "sky" },
      { id: "lore", label: "Masonry & Runic Lore", accent: "violet" }
    ],
    nodeIds: SCIENCE_IDS.filter((id) => SCIENCE_SPECS[id].branch === "STEWARDSHIP")
  }
];

export const SCIENCE_TREE_BY_ID: Readonly<Record<ScienceBranch, ScienceTreeSpec>> = {
  SEAFARING: SCIENCE_TREES[0]!,
  WARCRAFT: SCIENCE_TREES[1]!,
  STEWARDSHIP: SCIENCE_TREES[2]!
};

export const BASE_SCHOLARS_PER_FACTION = 1;
export const RESEARCH_PER_SCHOLAR = 12;

export interface FactionExpeditionBonuses {
  readonly rangeBonus: number;
  readonly ignoreWinterRangePenalty: boolean;
  readonly ignoreSeaIce: boolean;
  readonly stormLossScalePct: number;
  readonly repelLossScalePct: number;
  readonly pillageCooldownReduction: number;
  readonly exploreTreasureBonusPct: number;
}

export interface FactionVoyageBonuses {
  readonly provisionDiscountPct: number;
  readonly durationReduction: number;
  readonly lostRiskScalePct: number;
  readonly lootBonusPct: number;
  readonly noLosses: boolean;
}

export interface FactionVillageBonuses {
  readonly tributeBonusPct: number;
  readonly raidGoodsBonusPct: number;
  readonly militiaLossScalePct: number;
  readonly foundingCostDiscountPct: number;
  readonly foundingCooldownReduction: number;
}

export interface FactionCovertBonuses {
  readonly successBonusPct: number;
  readonly costDiscountPct: number;
  readonly detectionScalePct: number;
  readonly cooldownReduction: number;
}

export interface FactionDiplomacyBonuses {
  readonly tradePactBonusPct: number;
  readonly vassalTributeBonusPct: number;
  readonly treatyTrustGainBonus: number;
  readonly treacheryPenaltyScalePct: number;
  readonly raisedTradeCaps: boolean;
}

export interface FactionFeastBonuses {
  readonly costDiscountPct: number;
  readonly renownBonus: number;
  readonly cohesionBonus: number;
  readonly cooldownReduction: number;
}

export interface FactionThrallBonuses {
  readonly freeRenownPerFour: number;
  readonly saleSilverBonusPct: number;
}

export interface FactionWinterDisasterBonuses {
  readonly blizzardLossScalePct: number;
  readonly shelterRadiusBonus: number;
  readonly winterAttritionShelterRadius: number;
  readonly winterCropFloorBonusPct: number;
}

export interface FactionSiegeBonuses {
  readonly equipmentCostDiscountPct: number;
  readonly smugglingReliefBonusPct: number;
  readonly siegeFoodDrainScalePct: number;
  readonly extraEquipmentCap: number;
}

interface FactionProgressionModifiers {
  readonly bonusScholars: number;
  readonly researchBonusPct: number;
  readonly landMpBonus: number;
  readonly navalMpBonus: number;
  readonly visionBonus: number;
  readonly trainingSpeedBonus: number;
  readonly fieldDrillCapBonus: number;
  readonly trainingYardCapBonus: number;
  readonly meadHallDoctrine: boolean;
  readonly fieldDrillUpkeepDelta: number;
  readonly freeFieldDrill: boolean;
  readonly decayGraceBonus: number;
  readonly xpDecayScalePct: number;
  readonly recruitStartXp: number;
  readonly recruitSilverDiscountPct: number;
  readonly recruitIronDiscountPct: number;
  readonly royalArmories: boolean;
  readonly postBattleXpBonusPct: number;
  readonly raidLootBonusPct: number;
  readonly combatRenownBonusPct: number;
  readonly captureRenownBonus: number;
  readonly hitAndRunRaids: boolean;
  readonly ignoreWinterMpPenalty: boolean;
  readonly masteryGainPctBonus: number;
  readonly workshopOutputBonusPct: number;
  readonly workshopIdleGraceBonus: number;
  readonly workshopIdleDecayScalePct: number;
  readonly allYieldBonusPct: number;
  readonly cropBonusPct: number;
  readonly fishingBonusPct: number;
  readonly timberBonusPct: number;
  readonly ironBonusPct: number;
  readonly stoneBonusPct: number;
  readonly tradeSilverBonusPct: number;
  readonly coastalTradeBonusPct: number;
  readonly winterFoodReliefPct: number;
  readonly winterAttritionScalePct: number;
  readonly cohesionBonus: number;
  readonly capitalRenownBonus: number;
  readonly holdRenownBonus: number;
  readonly thrallRevoltRelief: number;
  readonly defenseBonusPct: number;
  readonly granaryCapBonus: number;
  readonly granaryOverflowOneToOne: boolean;
  readonly popCapBonus: number;
  readonly popGrowthBonusPct: number;
  readonly extraBuildingSlots: number;
  readonly constructionCostDiscountPct: number;
  readonly constructionTimeReduction: number;
  readonly hoardFreeSilverBonus: number;
  readonly siegeRamBonus: number;
  readonly garrisonRecoveryBonus: number;
  readonly besiegedGarrisonRecovery: boolean;
  readonly fastAssimilation: boolean;
  readonly expedition: FactionExpeditionBonuses;
  readonly voyage: FactionVoyageBonuses;
  readonly village: FactionVillageBonuses;
  readonly covert: FactionCovertBonuses;
  readonly diplomacy: FactionDiplomacyBonuses;
  readonly feast: FactionFeastBonuses;
  readonly thrall: FactionThrallBonuses;
  readonly winterDisaster: FactionWinterDisasterBonuses;
  readonly siege: FactionSiegeBonuses;
}

const unlockedSetCache = new WeakMap<readonly string[], ReadonlySet<string>>();
const modifiersCache = new WeakMap<FactionState, FactionProgressionModifiers>();

function getUnlockedSet(arr: readonly string[]): ReadonlySet<string> {
  const cached = unlockedSetCache.get(arr);
  if (cached && cached.size === arr.length) return cached;
  const set = new Set<string>(arr);
  unlockedSetCache.set(arr, set);
  return set;
}

function mulScale(current: number, factorPct: number, floorPct = 20): number {
  return Math.max(floorPct, Math.floor((current * factorPct) / 100));
}

function computeFactionModifiers(faction: FactionState): FactionProgressionModifiers {
  const cached = modifiersCache.get(faction);
  if (cached) return cached;

  let bonusScholars = 0;
  let researchBonusPct = 0;
  let landMpBonus = 0;
  let navalMpBonus = 0;
  let visionBonus = 0;
  let trainingSpeedBonus = 0;
  let fieldDrillCapBonus = 0;
  let trainingYardCapBonus = 0;
  let meadHallDoctrine = false;
  let fieldDrillUpkeepDelta = 0;
  let freeFieldDrill = false;
  let decayGraceBonus = 0;
  let xpDecayScalePct = 100;
  let recruitStartXp = 0;
  let recruitSilverDiscountPct = 0;
  let recruitIronDiscountPct = 0;
  let royalArmories = false;
  let postBattleXpBonusPct = 0;
  let raidLootBonusPct = 0;
  let combatRenownBonusPct = 0;
  let captureRenownBonus = 0;
  let hitAndRunRaids = false;
  let ignoreWinterMpPenalty = false;
  let masteryGainPctBonus = 0;
  let workshopOutputBonusPct = 0;
  let workshopIdleGraceBonus = 0;
  let workshopIdleDecayScalePct = 100;
  let allYieldBonusPct = 0;
  let cropBonusPct = 0;
  let fishingBonusPct = 0;
  let timberBonusPct = 0;
  let ironBonusPct = 0;
  let stoneBonusPct = 0;
  let tradeSilverBonusPct = 0;
  let coastalTradeBonusPct = 0;
  let winterFoodReliefPct = 0;
  let winterAttritionScalePct = 100;
  let cohesionBonus = 0;
  let capitalRenownBonus = 0;
  let holdRenownBonus = 0;
  let thrallRevoltRelief = 0;
  let defenseBonusPct = 0;
  let granaryCapBonus = 0;
  let granaryOverflowOneToOne = false;
  let popCapBonus = 0;
  let popGrowthBonusPct = 0;
  let extraBuildingSlots = 0;
  let constructionCostDiscountPct = 0;
  let constructionTimeReduction = 0;
  let hoardFreeSilverBonus = 0;
  let siegeRamBonus = 0;
  let garrisonRecoveryBonus = 0;
  let besiegedGarrisonRecovery = false;
  let fastAssimilation = false;

  // Sub-system accumulators
  let expRangeBonus = 0;
  let expIgnoreWinterRange = false;
  let expIgnoreSeaIce = false;
  let expStormScale = 100;
  let expRepelScale = 100;
  let expPillageCdRed = 0;
  let expExploreTreasurePct = 0;

  let voyProvDiscount = 0;
  let voyDurationRed = 0;
  let voyLostScale = 100;
  let voyLootPct = 0;
  let voyNoLosses = false;

  let vilTributePct = 0;
  let vilRaidGoodsPct = 0;
  let vilMilitiaScale = 100;
  let vilFoundCostDiscount = 0;
  let vilFoundCdRed = 0;

  let covSuccessPct = 0;
  let covCostDiscount = 0;
  let covDetectScale = 100;
  let covCdRed = 0;

  let dipTradePactBonus = 0;
  let dipVassalTributeBonus = 0;
  let dipTreatyTrustBonus = 0;
  let dipTreacheryScale = 100;
  let dipRaisedCaps = false;

  let feastCostDiscount = 0;
  let feastRenownBonus = 0;
  let feastCohesionBonus = 0;
  let feastCdRed = 0;

  let thrallFreePerFour = 0;
  let thrallSaleSilverPct = 0;

  let winBlizzardScale = 100;
  let winShelterRadiusBonus = 0;
  let winCropFloorBonus = 0;

  let siegeEquipDiscount = 0;
  let siegeSmugglingBonus = 0;
  let siegeFoodDrainScale = 100;
  let siegeExtraCap = 0;
  let goldenAgeShelter = false;

  const sortedTraditions = [...faction.unlockedTraditions].sort();
  for (const id of sortedTraditions) {
    switch (id) {
      // Way of the Raider
      case "RAID_SHIELD_DRILL":
        trainingSpeedBonus += 3;
        break;
      case "RAID_MARCH_CADENCE":
        fieldDrillUpkeepDelta -= 1;
        trainingSpeedBonus += 2;
        break;
      case "RAID_IRON_SPOILS":
        raidLootBonusPct += 10;
        break;
      case "RAID_KEEL_AND_OAR":
        navalMpBonus += 5;
        break;
      case "RAID_SPEAR_WALL":
        fieldDrillCapBonus += 20;
        trainingYardCapBonus += 20;
        break;
      case "RAID_SKALD_BOASTS":
        combatRenownBonusPct += 10;
        postBattleXpBonusPct += 15;
        break;
      case "RAID_TIDAL_LORE":
        expRangeBonus += 1;
        vilRaidGoodsPct += 20;
        break;
      case "RAID_HUSKARL_OATH":
        meadHallDoctrine = true;
        recruitStartXp += 25;
        break;
      case "RAID_DRAGON_PROWS":
        expPillageCdRed += 2;
        vilMilitiaScale = mulScale(vilMilitiaScale, 80);
        break;
      case "RAID_OPEN_WATERS":
        navalMpBonus += 5;
        voyLootPct += 15;
        break;
      case "RAID_VETERAN_MEMORY":
        decayGraceBonus += 8;
        fieldDrillUpkeepDelta -= 1;
        landMpBonus += 5;
        break;
      case "RAID_PLUNDER_PACT":
        captureRenownBonus += 8;
        expRepelScale = mulScale(expRepelScale, 75);
        break;
      case "RAID_STORM_HELMSMEN":
        navalMpBonus += 5;
        expStormScale = mulScale(expStormScale, 75);
        break;
      case "RAID_IMMORTAL_HIRD":
        postBattleXpBonusPct += 20;
        xpDecayScalePct = mulScale(xpDecayScalePct, 60);
        trainingSpeedBonus += 3;
        break;
      case "RAID_COASTAL_TERROR":
        combatRenownBonusPct += 15;
        raidLootBonusPct += 15;
        captureRenownBonus += 12;
        expRepelScale = mulScale(expRepelScale, 75);
        break;
      case "RAID_SEA_KING_FURY":
        expRangeBonus += 1;
        voyLootPct += 20;
        vilRaidGoodsPct += 25;
        captureRenownBonus += 10;
        break;
      case "RAID_GREAT_HEATHEN_ARMY":
        hitAndRunRaids = true;
        ignoreWinterMpPenalty = true;
        freeFieldDrill = true;
        combatRenownBonusPct += 20;
        captureRenownBonus += 15;
        break;

      // Way of the Thing
      case "THING_ALLTHING_CUSTOM":
        cohesionBonus += 3;
        break;
      case "THING_OATH_RINGS":
        cohesionBonus += 3;
        capitalRenownBonus += 1;
        break;
      case "THING_FREEMAN_CHARTER":
        thrallRevoltRelief += 3;
        popCapBonus += 10;
        break;
      case "THING_ENVOY_SAFECONDUCT":
        tradeSilverBonusPct += 5;
        dipTreatyTrustBonus += 1;
        break;
      case "THING_LAW_COURTS":
        cohesionBonus += 4;
        researchBonusPct += 5;
        break;
      case "THING_MANUMISSION":
        thrallRevoltRelief += 4;
        thrallFreePerFour += 1;
        popGrowthBonusPct += 15;
        break;
      case "THING_SHADOW_RUNNERS":
        covSuccessPct += 5;
        covCostDiscount += 15;
        break;
      case "THING_LAW_SPEAKER":
        fastAssimilation = true;
        holdRenownBonus += 1;
        covSuccessPct += 8;
        break;
      case "THING_LANDNAM_CLAIMS":
        vilFoundCostDiscount += 25;
        vilFoundCdRed += 8;
        popCapBonus += 15;
        break;
      case "THING_KINSHIP_COMPACTS":
        dipTradePactBonus += 4;
        dipVassalTributeBonus += 5;
        feastCostDiscount += 25;
        break;
      case "THING_SAGA_CHRONICLES":
        researchBonusPct += 10;
        feastCohesionBonus += 5;
        break;
      case "THING_FREEHOLDER_THING":
        popGrowthBonusPct += 20;
        vilTributePct += 25;
        thrallRevoltRelief += 4;
        break;
      case "THING_RAVEN_NETWORK":
        covDetectScale = mulScale(covDetectScale, 75);
        covCdRed += 2;
        tradeSilverBonusPct += 5;
        break;
      case "THING_SACRED_LAW":
        cohesionBonus += 5;
        holdRenownBonus += 1;
        feastCdRed += 2;
        feastRenownBonus += 2;
        break;
      case "THING_REALM_CHARTER":
        popCapBonus += 30;
        popGrowthBonusPct += 25;
        vilFoundCostDiscount += 25;
        break;
      case "THING_WEB_OF_OATHS":
        dipVassalTributeBonus += 8;
        covSuccessPct += 12;
        covCostDiscount += 25;
        dipTreacheryScale = mulScale(dipTreacheryScale, 50);
        break;
      case "THING_HIGH_KING_PEACE":
        extraBuildingSlots += 1;
        dipRaisedCaps = true;
        holdRenownBonus += 1;
        dipVassalTributeBonus += 8;
        cohesionBonus += 5;
        thrallRevoltRelief += 5;
        break;

      // Way of the Hearth
      case "HEARTH_WINTER_STORES":
        winterFoodReliefPct += 10;
        break;
      case "HEARTH_SALT_CURING":
        winterFoodReliefPct += 10;
        granaryCapBonus += 25;
        break;
      case "HEARTH_APPRENTICE_BENCH":
        masteryGainPctBonus += 25;
        break;
      case "HEARTH_FJORD_TOLLS":
        coastalTradeBonusPct += 5;
        break;
      case "HEARTH_PEAT_FIRES":
        winterAttritionScalePct = Math.floor((winterAttritionScalePct * 75) / 100);
        popCapBonus += 15;
        break;
      case "HEARTH_TIMBER_SEASONING":
        timberBonusPct += 10;
        constructionCostDiscountPct += 5;
        break;
      case "HEARTH_HERRING_FLEETS":
        fishingBonusPct += 15;
        break;
      case "HEARTH_SNOWSHOE_TRAILS":
        winterFoodReliefPct += 10;
        winShelterRadiusBonus += 1;
        winBlizzardScale = mulScale(winBlizzardScale, 70);
        break;
      case "HEARTH_MASTER_GUILDS":
        masteryGainPctBonus += 50;
        workshopIdleGraceBonus += 12;
        break;
      case "HEARTH_AMBER_ROUTES":
        coastalTradeBonusPct += 10;
        fishingBonusPct += 10;
        vilTributePct += 25;
        break;
      case "HEARTH_WINTER_CROPS":
        winCropFloorBonus += 10;
        granaryCapBonus += 35;
        break;
      case "HEARTH_GUILD_HALLMARKS":
        tradeSilverBonusPct += 5;
        workshopIdleDecayScalePct = mulScale(workshopIdleDecayScalePct, 50);
        break;
      case "HEARTH_SILVER_EXCHANGE":
        tradeSilverBonusPct += 5;
        hoardFreeSilverBonus += 1500;
        thrallSaleSilverPct += 25;
        break;
      case "HEARTH_HEART_OF_NORTH":
        winterAttritionScalePct = Math.floor(winterAttritionScalePct / 2);
        winBlizzardScale = mulScale(winBlizzardScale, 65);
        allYieldBonusPct += 8;
        break;
      case "HEARTH_GRAND_WORKSHOPS":
        workshopOutputBonusPct += 10;
        timberBonusPct += 12;
        ironBonusPct += 12;
        stoneBonusPct += 12;
        constructionCostDiscountPct += 5;
        break;
      case "HEARTH_NORTH_SEA_EMPORIUM":
        coastalTradeBonusPct += 10;
        fishingBonusPct += 15;
        hoardFreeSilverBonus += 1500;
        break;
      case "HEARTH_GOLDEN_AGE":
        granaryOverflowOneToOne = true;
        goldenAgeShelter = true;
        allYieldBonusPct += 12;
        constructionCostDiscountPct += 10;
        break;
    }
  }

  const sortedSciences = [...faction.unlockedSciences].sort();
  for (const id of sortedSciences) {
    switch (id) {
      // Seafaring & Navigation
      case "SHIP_CLINKER":
        navalMpBonus += 5;
        break;
      case "SHIP_KARVE":
        expStormScale = mulScale(expStormScale, 85);
        break;
      case "SHIP_HARBOR_CRANES":
        coastalTradeBonusPct += 5;
        timberBonusPct += 5;
        break;
      case "SHIP_COASTAL_CHARTS":
        expRangeBonus += 1;
        expExploreTreasurePct += 15;
        break;
      case "SHIP_OAR_DRILL":
        navalMpBonus += 5;
        expStormScale = mulScale(expStormScale, 85);
        break;
      case "SHIP_PINE_TAR":
        coastalTradeBonusPct += 5;
        timberBonusPct += 8;
        expStormScale = mulScale(expStormScale, 80);
        break;
      case "SHIP_PROVISION_CASKS":
        voyProvDiscount += 30;
        voyLostScale = mulScale(voyLostScale, 75);
        break;
      case "SHIP_WOOL_SAILS":
        expRangeBonus += 1;
        expStormScale = mulScale(expStormScale, 85);
        break;
      case "SHIP_KNARR":
        tradeSilverBonusPct += 8;
        granaryCapBonus += 25;
        break;
      case "SHIP_SUNSTONE":
        navalMpBonus += 5;
        expIgnoreWinterRange = true;
        break;
      case "SHIP_STEERING_OARS":
        expRepelScale = mulScale(expRepelScale, 75);
        raidLootBonusPct += 5;
        break;
      case "SHIP_CARGO_HOLDS":
        tradeSilverBonusPct += 7;
        granaryCapBonus += 30;
        siegeSmugglingBonus += 10;
        break;
      case "SHIP_STAR_NAVIGATION":
        voyDurationRed += 1;
        voyLootPct += 20;
        break;
      case "SHIP_DRAKKAR":
        raidLootBonusPct += 10;
        break;
      case "SHIP_TRADE_ARMADA":
        coastalTradeBonusPct += 10;
        granaryCapBonus += 45;
        siegeSmugglingBonus += 10;
        break;
      case "SHIP_WHALE_ROAD":
        expStormScale = mulScale(expStormScale, 65);
        voyLostScale = mulScale(voyLostScale, 65);
        voyLootPct += 25;
        expExploreTreasurePct += 30;
        break;
      case "SHIP_OCEAN_SOVEREIGNS":
        expIgnoreSeaIce = true;
        voyNoLosses = true;
        navalMpBonus += 5;
        expRangeBonus += 1;
        voyLootPct += 20;
        break;

      // Smithing & Siegecraft
      case "METAL_CHARCOAL":
        ironBonusPct += 8;
        break;
      case "METAL_BOG_IRON":
        break;
      case "METAL_ORE_WASHING":
        ironBonusPct += 10;
        stoneBonusPct += 8;
        break;
      case "ENG_EARTHWORKS":
        defenseBonusPct += 4;
        break;
      case "METAL_PATTERN_WELD":
        masteryGainPctBonus += 20;
        trainingSpeedBonus += 2;
        break;
      case "METAL_BELLOWS":
        ironBonusPct += 12;
        recruitIronDiscountPct += 10;
        break;
      case "ENG_PALISADES":
        defenseBonusPct += 6;
        timberBonusPct += 8;
        break;
      case "METAL_STEEL":
        break;
      case "ENG_QUARRY_WEDGES":
        stoneBonusPct += 15;
        constructionCostDiscountPct += 10;
        break;
      case "ENG_SIEGE_CRAFT":
        siegeRamBonus += 4;
        siegeEquipDiscount += 20;
        break;
      case "METAL_RIVETED_BOSSES":
        defenseBonusPct += 4;
        recruitSilverDiscountPct += 5;
        break;
      case "METAL_ANVIL_GUILDS":
        ironBonusPct += 15;
        masteryGainPctBonus += 20;
        recruitSilverDiscountPct += 10;
        recruitIronDiscountPct += 10;
        break;
      case "ENG_HEAVY_RAMS":
        siegeRamBonus += 3;
        granaryCapBonus += 25;
        siegeEquipDiscount += 15;
        break;
      case "METAL_MAIL_DANE_AXE":
        recruitStartXp += 25;
        break;
      case "METAL_RUNIC_IRONWORKS":
        ironBonusPct += 20;
        stoneBonusPct += 20;
        recruitIronDiscountPct += 10;
        workshopOutputBonusPct += 10;
        break;
      case "ENG_STONE_KEEPS":
        defenseBonusPct += 8;
        siegeRamBonus += 3;
        granaryCapBonus += 60;
        break;
      case "WAR_IRON_STONE_HEGEMONY":
        royalArmories = true;
        siegeExtraCap += 1;
        defenseBonusPct += 4;
        recruitSilverDiscountPct += 10;
        recruitIronDiscountPct += 10;
        ironBonusPct += 15;
        stoneBonusPct += 15;
        break;

      // Husbandry & Lore
      case "AGRI_CROP_ROTATION":
        cropBonusPct += 6;
        break;
      case "AGRI_IRON_PLOW":
        cropBonusPct += 12;
        break;
      case "AGRI_HERB_GARDENS":
        garrisonRecoveryBonus += 8;
        break;
      case "AGRI_RUNIC_TALLIES":
        researchBonusPct += 10;
        break;
      case "AGRI_WATERMILLS":
        cropBonusPct += 10;
        granaryCapBonus += 25;
        break;
      case "AGRI_SUPPLY_WAGONS":
        granaryCapBonus += 20;
        garrisonRecoveryBonus += 8;
        break;
      case "ENG_LIME_MORTAR":
        stoneBonusPct += 12;
        constructionCostDiscountPct += 10;
        break;
      case "AGRI_BARN_CELLARS":
        granaryCapBonus += 40;
        popCapBonus += 20;
        break;
      case "AGRI_GREAT_ROADS":
        landMpBonus += 5;
        visionBonus += 1;
        break;
      case "AGRI_SKALD_SCRIPTORIA":
        researchBonusPct += 15;
        holdRenownBonus += 1;
        break;
      case "AGRI_WINTER_FODDER":
        cropBonusPct += 12;
        popGrowthBonusPct += 15;
        break;
      case "AGRI_FIELD_CHIRURGERY":
        garrisonRecoveryBonus += 12;
        popCapBonus += 15;
        break;
      case "AGRI_WATCH_BEACONS":
        defenseBonusPct += 4;
        garrisonRecoveryBonus += 8;
        researchBonusPct += 5;
        break;
      case "AGRI_NORTHERN_GRANARY":
        cropBonusPct += 25;
        granaryCapBonus += 65;
        popCapBonus += 25;
        popGrowthBonusPct += 25;
        break;
      case "AGRI_HERBAL_MED":
        garrisonRecoveryBonus += 25;
        cropBonusPct += 10;
        siegeFoodDrainScale = mulScale(siegeFoodDrainScale, 80);
        break;
      case "AGRI_GRAND_LIBRARY":
        researchBonusPct += 15;
        capitalRenownBonus += 1;
        constructionCostDiscountPct += 5;
        break;
      case "AGRI_ALLFATHER_WISDOM":
        besiegedGarrisonRecovery = true;
        bonusScholars += 1;
        constructionTimeReduction += 1;
        researchBonusPct += 15;
        cropBonusPct += 10;
        timberBonusPct += 10;
        garrisonRecoveryBonus += 15;
        break;
    }
  }

  // Enforce hard safety caps so no stat can ever overflow into exploits
  const result: FactionProgressionModifiers = {
    bonusScholars,
    researchBonusPct,
    landMpBonus,
    navalMpBonus,
    visionBonus: Math.min(1, visionBonus),
    trainingSpeedBonus,
    fieldDrillCapBonus,
    trainingYardCapBonus,
    meadHallDoctrine,
    fieldDrillUpkeepDelta,
    freeFieldDrill,
    decayGraceBonus,
    xpDecayScalePct,
    recruitStartXp: Math.min(50, recruitStartXp),
    recruitSilverDiscountPct: Math.min(50, recruitSilverDiscountPct),
    recruitIronDiscountPct: Math.min(50, recruitIronDiscountPct),
    royalArmories,
    postBattleXpBonusPct,
    raidLootBonusPct,
    combatRenownBonusPct,
    captureRenownBonus,
    hitAndRunRaids,
    ignoreWinterMpPenalty,
    masteryGainPctBonus,
    workshopOutputBonusPct,
    workshopIdleGraceBonus,
    workshopIdleDecayScalePct,
    allYieldBonusPct: Math.min(20, allYieldBonusPct),
    cropBonusPct,
    fishingBonusPct,
    timberBonusPct,
    ironBonusPct,
    stoneBonusPct,
    tradeSilverBonusPct,
    coastalTradeBonusPct,
    winterFoodReliefPct: Math.min(33, winterFoodReliefPct),
    winterAttritionScalePct,
    cohesionBonus,
    capitalRenownBonus,
    holdRenownBonus,
    thrallRevoltRelief,
    defenseBonusPct,
    granaryCapBonus,
    granaryOverflowOneToOne,
    popCapBonus,
    popGrowthBonusPct,
    extraBuildingSlots,
    constructionCostDiscountPct: Math.min(45, constructionCostDiscountPct),
    constructionTimeReduction,
    hoardFreeSilverBonus,
    siegeRamBonus,
    garrisonRecoveryBonus,
    besiegedGarrisonRecovery,
    fastAssimilation,
    expedition: {
      rangeBonus: expRangeBonus,
      ignoreWinterRangePenalty: expIgnoreWinterRange,
      ignoreSeaIce: expIgnoreSeaIce,
      stormLossScalePct: expStormScale,
      repelLossScalePct: expRepelScale,
      pillageCooldownReduction: expPillageCdRed,
      exploreTreasureBonusPct: expExploreTreasurePct
    },
    voyage: {
      provisionDiscountPct: Math.min(50, voyProvDiscount),
      durationReduction: voyDurationRed,
      lostRiskScalePct: voyNoLosses ? 0 : voyLostScale,
      lootBonusPct: voyLootPct,
      noLosses: voyNoLosses
    },
    village: {
      tributeBonusPct: vilTributePct,
      raidGoodsBonusPct: vilRaidGoodsPct,
      militiaLossScalePct: vilMilitiaScale,
      foundingCostDiscountPct: Math.min(50, vilFoundCostDiscount),
      foundingCooldownReduction: vilFoundCdRed
    },
    covert: {
      successBonusPct: Math.min(25, covSuccessPct),
      costDiscountPct: Math.min(50, covCostDiscount),
      detectionScalePct: covDetectScale,
      cooldownReduction: covCdRed
    },
    diplomacy: {
      tradePactBonusPct: dipTradePactBonus,
      vassalTributeBonusPct: dipVassalTributeBonus,
      treatyTrustGainBonus: dipTreatyTrustBonus,
      treacheryPenaltyScalePct: dipTreacheryScale,
      raisedTradeCaps: dipRaisedCaps
    },
    feast: {
      costDiscountPct: Math.min(50, feastCostDiscount),
      renownBonus: feastRenownBonus,
      cohesionBonus: feastCohesionBonus,
      cooldownReduction: feastCdRed
    },
    thrall: {
      freeRenownPerFour: thrallFreePerFour,
      saleSilverBonusPct: thrallSaleSilverPct
    },
    winterDisaster: {
      blizzardLossScalePct: winBlizzardScale,
      shelterRadiusBonus: goldenAgeShelter ? Math.max(winShelterRadiusBonus, 1) : winShelterRadiusBonus,
      winterAttritionShelterRadius: goldenAgeShelter ? 3 : 0,
      winterCropFloorBonusPct: winCropFloorBonus
    },
    siege: {
      equipmentCostDiscountPct: Math.min(50, siegeEquipDiscount),
      smugglingReliefBonusPct: Math.min(45, siegeSmugglingBonus),
      siegeFoodDrainScalePct: siegeFoodDrainScale,
      extraEquipmentCap: siegeExtraCap
    }
  };

  modifiersCache.set(faction, result);
  return result;
}

export function getRequiredPrereqCount(spec: {
  readonly prereqs: readonly string[];
  readonly minPrereqs?: number;
}): number {
  return spec.minPrereqs ?? spec.prereqs.length;
}

export function getScienceIdForShipClass(shipClass: ShipClass): ScienceId {
  switch (shipClass) {
    case "KARVE":
      return "SHIP_KARVE";
    case "KNARR":
      return "SHIP_KNARR";
    case "DRAKKAR":
      return "SHIP_DRAKKAR";
  }
}

export function hasTradition(faction: FactionState, id: TraditionId): boolean {
  return getUnlockedSet(faction.unlockedTraditions).has(id);
}

export function hasScience(faction: FactionState, id: ScienceId): boolean {
  return getUnlockedSet(faction.unlockedSciences).has(id);
}

export function countMetTraditionPrereqs(faction: FactionState, id: TraditionId): number {
  const spec = TRADITION_SPECS[id];
  const unlocked = getUnlockedSet(faction.unlockedTraditions);
  let met = 0;
  for (const prereq of spec.prereqs) {
    if (unlocked.has(prereq)) met++;
  }
  return met;
}

export function countMetSciencePrereqs(faction: FactionState, id: ScienceId): number {
  const spec = SCIENCE_SPECS[id];
  const unlocked = getUnlockedSet(faction.unlockedSciences);
  let met = 0;
  for (const prereq of spec.prereqs) {
    if (unlocked.has(prereq)) met++;
  }
  return met;
}

export function getTraditionPrereqsMet(faction: FactionState, id: TraditionId): boolean {
  const spec = TRADITION_SPECS[id];
  return countMetTraditionPrereqs(faction, id) >= getRequiredPrereqCount(spec);
}

export function getSciencePrereqsMet(faction: FactionState, id: ScienceId): boolean {
  const spec = SCIENCE_SPECS[id];
  return countMetSciencePrereqs(faction, id) >= getRequiredPrereqCount(spec);
}

export function countUnlockableTraditionsInTree(
  faction: FactionState,
  branch: TraditionBranch
): number {
  const tree = TRADITION_TREE_BY_ID[branch];
  if (!tree) return 0;
  const unlocked = getUnlockedSet(faction.unlockedTraditions);
  let count = 0;
  for (const id of tree.nodeIds) {
    if (unlocked.has(id)) continue;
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
  const tree = SCIENCE_TREE_BY_ID[branch];
  if (!tree) return 0;
  const unlocked = getUnlockedSet(faction.unlockedSciences);
  let count = 0;
  for (const id of tree.nodeIds) {
    if (unlocked.has(id)) continue;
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
  let scholars = BASE_SCHOLARS_PER_FACTION + computeFactionModifiers(faction).bonusScholars;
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
  return (
    computeFactionModifiers(faction).researchBonusPct +
    computeReligionResearchBonusPct(faction.religion)
  );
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

export function computeFactionLandMpBonus(faction: FactionState): number {
  return computeFactionModifiers(faction).landMpBonus;
}

export function computeFactionNavalMpBonus(faction: FactionState): number {
  return (
    computeFactionModifiers(faction).navalMpBonus +
    computeReligionNavalMpBonus(faction.religion)
  );
}

export function computeFactionWarbandMpBonus(faction: FactionState, embarked: boolean): number {
  return embarked ? computeFactionNavalMpBonus(faction) : computeFactionLandMpBonus(faction);
}

export function computeFactionVisionBonus(faction: FactionState): number {
  return computeFactionModifiers(faction).visionBonus;
}

export function computeFactionTrainingSpeedBonus(faction: FactionState): number {
  return (
    computeFactionModifiers(faction).trainingSpeedBonus +
    computeReligionTrainingSpeedBonus(faction.religion)
  );
}

export function computeFactionTrainingCap(
  faction: FactionState,
  source: "FIELD_DRILL" | "TRAINING_YARD" | "MEAD_HALL"
): number {
  const mods = computeFactionModifiers(faction);
  if (source === "FIELD_DRILL") {
    return TRAINING_CAP_FIELD_DRILL + mods.fieldDrillCapBonus;
  }
  if (source === "TRAINING_YARD") {
    return TRAINING_CAP_YARD + mods.trainingYardCapBonus;
  }
  return mods.meadHallDoctrine
    ? TRAINING_CAP_MEAD_HALL_DOCTRINE
    : TRAINING_CAP_MEAD_HALL;
}

export function computeFactionFieldDrillUpkeep(faction: FactionState): number {
  const mods = computeFactionModifiers(faction);
  if (mods.freeFieldDrill) return 0;
  return Math.max(2, FIELD_DRILL_SILVER_UPKEEP + mods.fieldDrillUpkeepDelta);
}

export function computeFactionDecayGraceTurns(faction: FactionState): number {
  return INACTIVITY_GRACE_TURNS + computeFactionModifiers(faction).decayGraceBonus;
}

export function computeFactionXpDecayScalePct(faction: FactionState): number {
  return computeFactionModifiers(faction).xpDecayScalePct;
}

export function computeFactionRecruitStartXp(faction: FactionState): number {
  return computeFactionModifiers(faction).recruitStartXp;
}

export function computeFactionRecruitCostDiscountPct(
  faction: FactionState
): { readonly silverPct: number; readonly ironPct: number } {
  const mods = computeFactionModifiers(faction);
  return {
    silverPct: mods.recruitSilverDiscountPct,
    ironPct: mods.recruitIronDiscountPct
  };
}

export function hasRoyalArmories(faction: FactionState): boolean {
  return computeFactionModifiers(faction).royalArmories;
}

export function computeFactionPostBattleXpBonusPct(faction: FactionState): number {
  return computeFactionModifiers(faction).postBattleXpBonusPct;
}

export function computeFactionRaidLootBonusPct(faction: FactionState): number {
  return (
    computeFactionModifiers(faction).raidLootBonusPct +
    computeReligionRaidLootBonusPct(faction.religion)
  );
}

export function computeFactionCombatRenownBonusPct(faction: FactionState): number {
  return (
    computeFactionModifiers(faction).combatRenownBonusPct +
    computeReligionCombatRenownBonusPct(faction.religion)
  );
}

export function computeFactionCaptureRenownBonus(faction: FactionState): number {
  return computeFactionModifiers(faction).captureRenownBonus;
}

export function hasHitAndRunRaids(faction: FactionState): boolean {
  return computeFactionModifiers(faction).hitAndRunRaids;
}

export function ignoresWinterMpPenalty(faction: FactionState): boolean {
  return computeFactionModifiers(faction).ignoreWinterMpPenalty;
}

export function getFactionMasteryGainPct(faction: FactionState): number {
  return 100 + computeFactionModifiers(faction).masteryGainPctBonus;
}

export function computeFactionWorkshopOutputBonusPct(faction: FactionState): number {
  return computeFactionModifiers(faction).workshopOutputBonusPct;
}

export function computeFactionWorkshopIdleGraceBonus(faction: FactionState): number {
  return computeFactionModifiers(faction).workshopIdleGraceBonus;
}

export function computeFactionWorkshopIdleDecayScalePct(faction: FactionState): number {
  return computeFactionModifiers(faction).workshopIdleDecayScalePct;
}

export function getFactionAllYieldBonusPct(faction: FactionState): number {
  return computeFactionModifiers(faction).allYieldBonusPct;
}

export function getFactionCropBonusPct(faction: FactionState): number {
  const mods = computeFactionModifiers(faction);
  return (
    mods.allYieldBonusPct +
    mods.cropBonusPct +
    computeReligionCropBonusPct(faction.religion)
  );
}

export function computeFactionFishingBonusPct(faction: FactionState): number {
  return computeFactionModifiers(faction).fishingBonusPct;
}

export function computeFactionTimberBonusPct(faction: FactionState): number {
  return computeFactionModifiers(faction).timberBonusPct;
}

export function computeFactionIronBonusPct(faction: FactionState): number {
  return computeFactionModifiers(faction).ironBonusPct;
}

export function computeFactionStoneBonusPct(faction: FactionState): number {
  return computeFactionModifiers(faction).stoneBonusPct;
}

export function computeFactionTradeSilverBonusPct(
  faction: FactionState,
  hasHarbor: boolean
): number {
  const mods = computeFactionModifiers(faction);
  return (
    mods.tradeSilverBonusPct +
    (hasHarbor ? mods.coastalTradeBonusPct : 0) +
    computeReligionTradeSilverBonusPct(faction.religion)
  );
}

export function getFactionWinterFoodReliefPct(faction: FactionState): number {
  return computeFactionModifiers(faction).winterFoodReliefPct;
}

export function getFactionWinterAttritionScalePct(faction: FactionState): number {
  let scale = computeFactionModifiers(faction).winterAttritionScalePct;
  const relScale = computeReligionWinterAttritionScalePct(faction.religion);
  if (relScale !== 100) scale = Math.floor((scale * relScale) / 100);
  return scale;
}

export function getFactionCohesionBonus(faction: FactionState): number {
  return (
    computeFactionModifiers(faction).cohesionBonus +
    computeReligionCohesionBonus(faction.religion)
  );
}

export function computeFactionHoldRenownBonus(
  faction: FactionState,
  isCapital: boolean
): number {
  const mods = computeFactionModifiers(faction);
  return mods.holdRenownBonus + (isCapital ? mods.capitalRenownBonus : 0);
}

export function computeFactionThrallRevoltRelief(faction: FactionState): number {
  return computeFactionModifiers(faction).thrallRevoltRelief;
}

export function computeFactionDefenseBonusPct(faction: FactionState): number {
  return (
    computeFactionModifiers(faction).defenseBonusPct +
    computeReligionDefenseBonusPct(faction.religion)
  );
}

export function computeFactionGranaryCapBonus(faction: FactionState): number {
  return computeFactionModifiers(faction).granaryCapBonus;
}

export function hasGranaryOverflowOneToOne(faction: FactionState): boolean {
  return computeFactionModifiers(faction).granaryOverflowOneToOne;
}

export function computeFactionPopCapBonus(faction: FactionState): number {
  return (
    computeFactionModifiers(faction).popCapBonus +
    computeReligionPopCapBonus(faction.religion)
  );
}

export function computeFactionPopGrowthBonusPct(faction: FactionState): number {
  return computeFactionModifiers(faction).popGrowthBonusPct;
}

export function computeFactionExtraBuildingSlots(faction: FactionState): number {
  return computeFactionModifiers(faction).extraBuildingSlots;
}

export function computeFactionConstructionCostDiscountPct(faction: FactionState): number {
  return computeFactionModifiers(faction).constructionCostDiscountPct;
}

export function computeFactionConstructionTimeReduction(faction: FactionState): number {
  return computeFactionModifiers(faction).constructionTimeReduction;
}

export function computeFactionHoardFreeSilverBonus(faction: FactionState): number {
  return computeFactionModifiers(faction).hoardFreeSilverBonus;
}

export function computeFactionSiegeRamBonus(faction: FactionState): number {
  return computeFactionModifiers(faction).siegeRamBonus;
}

export function computeFactionGarrisonRecoveryPerTurn(faction: FactionState): number {
  return 20 + computeFactionModifiers(faction).garrisonRecoveryBonus;
}

export function hasBesiegedGarrisonRecovery(faction: FactionState): boolean {
  return computeFactionModifiers(faction).besiegedGarrisonRecovery;
}

export function hasFastAssimilation(faction: FactionState): boolean {
  return computeFactionModifiers(faction).fastAssimilation;
}

export function computeFactionExpeditionBonuses(faction: FactionState): FactionExpeditionBonuses {
  return computeFactionModifiers(faction).expedition;
}

export function computeFactionVoyageBonuses(faction: FactionState): FactionVoyageBonuses {
  return computeFactionModifiers(faction).voyage;
}

export function computeFactionVillageBonuses(faction: FactionState): FactionVillageBonuses {
  return computeFactionModifiers(faction).village;
}

export function computeFactionCovertBonuses(faction: FactionState): FactionCovertBonuses {
  return computeFactionModifiers(faction).covert;
}

export function computeFactionDiplomacyBonuses(faction: FactionState): FactionDiplomacyBonuses {
  return computeFactionModifiers(faction).diplomacy;
}

export function computeFactionFeastBonuses(faction: FactionState): FactionFeastBonuses {
  return computeFactionModifiers(faction).feast;
}

export function computeFactionThrallBonuses(faction: FactionState): FactionThrallBonuses {
  return computeFactionModifiers(faction).thrall;
}

export function computeFactionWinterDisasterBonuses(
  faction: FactionState
): FactionWinterDisasterBonuses {
  return computeFactionModifiers(faction).winterDisaster;
}

export function computeFactionSiegeBonuses(faction: FactionState): FactionSiegeBonuses {
  return computeFactionModifiers(faction).siege;
}

export function formatMissingPrereqsReason(
  prereqs: readonly string[],
  minPrereqs: number | undefined,
  unlockedSet: ReadonlySet<string>,
  labelLookup: (id: string) => string
): string | null {
  const required = minPrereqs ?? prereqs.length;
  let met = 0;
  const missingLabels: string[] = [];
  for (const p of prereqs) {
    if (unlockedSet.has(p)) met++;
    else missingLabels.push(labelLookup(p));
  }
  if (met >= required) return null;
  if (required < prereqs.length) {
    const allLabels = prereqs.map(labelLookup).join(", ");
    return required === 1
      ? `Requires any 1 of: ${allLabels}`
      : `Requires any ${required} of: ${allLabels}`;
  }
  return `Requires ${missingLabels.join(" & ")}`;
}

export function unlockTraditionNode(
  faction: FactionState,
  nodeId: TraditionId
): FactionState {
  if (!Object.hasOwn(TRADITION_SPECS, nodeId)) {
    throw new Error(`Unknown tradition node: ${String(nodeId)}`);
  }
  const unlocked = getUnlockedSet(faction.unlockedTraditions);
  if (unlocked.has(nodeId)) {
    throw new Error(`Tradition ${nodeId} is already unlocked`);
  }
  const spec = TRADITION_SPECS[nodeId];
  const prereqError = formatMissingPrereqsReason(
    spec.prereqs,
    spec.minPrereqs,
    unlocked,
    (id) => TRADITION_SPECS[id as TraditionId].label
  );
  if (prereqError !== null) {
    throw new Error(`Cannot unlock ${spec.label}: ${prereqError} (missing prerequisite)`);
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
  const unlocked = getUnlockedSet(faction.unlockedSciences);
  if (unlocked.has(nodeId)) {
    throw new Error(`Science ${nodeId} is already unlocked`);
  }
  const spec = SCIENCE_SPECS[nodeId];
  const prereqError = formatMissingPrereqsReason(
    spec.prereqs,
    spec.minPrereqs,
    unlocked,
    (id) => SCIENCE_SPECS[id as ScienceId].label
  );
  if (prereqError !== null) {
    throw new Error(`Cannot unlock ${spec.label}: ${prereqError} (missing prerequisite)`);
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
