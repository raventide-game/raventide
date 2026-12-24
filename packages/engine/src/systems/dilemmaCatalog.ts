export const DILEMMA_CATEGORIES = [
  "DEMOGRAPHICS",
  "THRALLS",
  "RELIGION",
  "ECONOMY",
  "WARFARE",
  "SEASONAL",
  "CULTURE"
] as const;
export type DilemmaCategory = (typeof DILEMMA_CATEGORIES)[number];

export type DilemmaFaithChoice = "CHRISTIAN" | "RESIST_NORSE" | "SYNCRETIC";

export interface DilemmaEffectBundle {
  readonly food?: number;
  readonly silver?: number;
  readonly timber?: number;
  readonly iron?: number;
  readonly stone?: number;
  readonly renown?: number;
  readonly research?: number;
  readonly karls?: number;
  readonly thralls?: number;
  readonly refugees?: number;
  readonly cohesion?: number;
  readonly garrisonCasualties?: number;
  readonly christianStanding?: number;
  readonly norseStanding?: number;
  readonly foreignContactDelta?: number;
  readonly setFaithPath?: DilemmaFaithChoice;
}

export interface DelayedEffectSpec {
  readonly delayTurns: number; // integer 1..6
  readonly headline: string;
  readonly effects: DilemmaEffectBundle;
}

export interface DilemmaOptionSpec {
  readonly id: string;
  readonly label: string;
  readonly summary: string;
  /**
   * Silver affordability threshold for selecting this option.
   * Whenever set, `immediate.silver` holds the actual delta `-costSilver`
   * so callers check affordability against `costSilver` and apply
   * `immediate.silver` without double-deducting.
   */
  readonly costSilver?: number;
  readonly requiresNonChristian?: boolean;
  readonly immediate: DilemmaEffectBundle;
  readonly delayed?: readonly DelayedEffectSpec[];
  /** Raises this dilemma after `delayTurns`; the chain target has `baseWeight` 0. */
  readonly followUp?: { readonly dilemmaId: string; readonly delayTurns: number };
  /** Reveals the map around the nearest unexplored site. */
  readonly reveal?: boolean;
}

export interface DilemmaPrerequisites {
  readonly minTurn?: number;
  readonly seasons?: readonly ("Spring" | "Summer" | "Autumn" | "Winter")[];
  readonly requiresHarbor?: boolean;
  readonly requiresThralls?: boolean;
  readonly minSlaveRevoltRiskPct?: number;
  readonly maxFoodRatioPct?: number;
  readonly faithPaths?: readonly (
    | "NORSE_TRADITIONAL"
    | "CHRISTIAN"
    | "RESIST_NORSE"
    | "SYNCRETIC"
  )[];
  readonly requireChristianArrival?: boolean;
  readonly forbidChristianArrival?: boolean;
}

export interface DilemmaSpec {
  readonly id: string;
  readonly title: string;
  readonly category: DilemmaCategory;
  readonly prompt: string;
  readonly baseWeight: number; // positive integer; 0 for scripted crisis-only
  readonly cooldownTurns: number; // integer >= 2
  readonly unique?: boolean;
  readonly isCrisis?: boolean;
  readonly prereqs?: DilemmaPrerequisites;
  readonly options: readonly DilemmaOptionSpec[];
}

export const DILEMMA_CATALOG: readonly DilemmaSpec[] = [
  {
    id: "CHRISTIAN_ARRIVAL",
    title: "The Coming of the White Christ",
    category: "RELIGION",
    prompt:
      "Longships from the south return with robed priests carrying gilded gospel books and iron crosses. They request leave to raise a timber chapel above the harbor and baptize your household. The godi and old-blood karls glare across the Thing-field as the settlement awaits your decree.",
    baseWeight: 0,
    cooldownTurns: 36,
    unique: true,
    isCrisis: true,
    prereqs: {
      requireChristianArrival: true,
      faithPaths: ["NORSE_TRADITIONAL"]
    },
    options: [
      {
        id: "CONVERT",
        label: "Accept Baptism",
        summary:
          "Adopt Christian faith; +12 Research. In 6 turns: +15 Research, +20 Silver.",
        immediate: { setFaithPath: "CHRISTIAN", research: 12 },
        delayed: [
          {
            delayTurns: 6,
            headline: "Foreign Bishops Send Illuminated Manuscripts",
            effects: { research: 15, silver: 20 }
          }
        ]
      },
      {
        id: "RESIST",
        label: "Defend the Old Gods",
        summary:
          "Resist as Norse faithful; +12 Renown. In 9 turns: +12 Renown, +5 Cohesion.",
        immediate: { setFaithPath: "RESIST_NORSE", renown: 12 },
        delayed: [
          {
            delayTurns: 9,
            headline: "Skalds Sing of Your Defiance",
            effects: { renown: 12, cohesion: 5 }
          }
        ]
      },
      {
        id: "SYNCRETIC",
        label: "Walk Both Paths",
        summary:
          "Adopt Syncretic faith; +15 Silver, +4 Cohesion. In 9 turns: +25 Silver, +8 Research.",
        immediate: { setFaithPath: "SYNCRETIC", silver: 15, cohesion: 4 },
        delayed: [
          {
            delayTurns: 9,
            headline: "Twin-Faith Market Draws Merchants",
            effects: { silver: 25, research: 8 }
          }
        ]
      }
    ]
  },
  {
    id: "REFUGEE_BOATS",
    title: "Refugee Boats on the Fjord",
    category: "DEMOGRAPHICS",
    prompt:
      "Three low-riding knarrs drift through the fjord mist, packed with gaunt families fleeing a shattered jarldom across the sea. Their elder begs for hearth-ground and dried fish before the next squall breaks.",
    baseWeight: 18,
    cooldownTurns: 24,
    options: [
      {
        id: "WELCOME",
        label: "Grant Hearth & Shelter",
        summary:
          "+22 Refugees, -15 Food, -5 Cohesion, +6 Renown. In 9 turns: +20 Timber, +22 Silver, +4 Cohesion.",
        immediate: { refugees: 22, food: -15, cohesion: -5, renown: 6 },
        delayed: [
          {
            delayTurns: 9,
            headline: "Refugee Craftsmen Enrich the Hold",
            effects: { timber: 20, silver: 22, cohesion: 4 }
          }
        ]
      },
      {
        id: "ENSLAVE",
        label: "Bind Them as Thralls",
        summary:
          "+22 Thralls, +10 Silver, -3 Cohesion, -4 Renown. In 6 turns: -6 Cohesion.",
        requiresNonChristian: true,
        immediate: { thralls: 22, silver: 10, cohesion: -3, renown: -4 },
        delayed: [
          {
            delayTurns: 6,
            headline: "Bitter Captives Whisper in the Quarters",
            effects: { cohesion: -6 }
          }
        ]
      },
      {
        id: "TURN_AWAY",
        label: "Turn the Boats Back",
        summary:
          "-8 Renown, +2 Cohesion. In 9 turns: -18 Food, -15 Silver, 6 Garrison casualties.",
        immediate: { renown: -8, cohesion: 2 },
        delayed: [
          {
            delayTurns: 9,
            headline: "Desperate Exiles Raid Your Outskirts",
            effects: { food: -18, silver: -15, garrisonCasualties: 6 }
          }
        ]
      }
    ]
  },
  {
    id: "THRALL_UPRISING",
    title: "Thrall Uprising!",
    category: "THRALLS",
    prompt:
      "At dusk a torch flares inside the thrall longhouse. Bound laborers have broken the storehouse hinges and armed themselves with scythes and felling axes, shouting demands for freedom across the yard.",
    baseWeight: 26,
    cooldownTurns: 18,
    isCrisis: true,
    prereqs: {
      requiresThralls: true,
      minSlaveRevoltRiskPct: 8
    },
    options: [
      {
        id: "CRACK_DOWN",
        label: "Crush the Revolt",
        summary:
          "-12 Thralls, 8 Garrison casualties, -6 Cohesion, +3 Renown. In 6 turns: +4 Cohesion.",
        immediate: {
          thralls: -12,
          garrisonCasualties: 8,
          cohesion: -6,
          renown: 3
        },
        delayed: [
          {
            delayTurns: 6,
            headline: "Iron Chains Restore Grim Order",
            effects: { cohesion: 4 }
          }
        ]
      },
      {
        id: "GRANT_FREEDOMS",
        label: "Manumit the Ringleaders",
        summary:
          "Cost 25 Silver: -25 Silver, -14 Thralls, +14 Karls, +8 Cohesion, +5 Renown.",
        costSilver: 25,
        immediate: {
          silver: -25,
          thralls: -14,
          karls: 14,
          cohesion: 8,
          renown: 5
        }
      },
      {
        id: "APPEASE_OVERSEERS",
        label: "Bribe Overseers & Ease Rations",
        summary:
          "Cost 20 Silver: -20 Silver, -12 Food, +3 Cohesion. In 9 turns: -15 Food, -4 Cohesion.",
        costSilver: 20,
        immediate: { silver: -20, food: -12, cohesion: 3 },
        delayed: [
          {
            delayTurns: 9,
            headline: "Unsettled Thralls Slow Harvests",
            effects: { food: -15, cohesion: -4 }
          }
        ]
      }
    ]
  },
  {
    id: "WINTER_FAMINE",
    title: "Bitter Winter Famine",
    category: "SEASONAL",
    prompt:
      "Salt-frost seals the cellar doors and grain sacks scrape bare against the floorboards. Gaunt mothers line the timber porch while the hearth fires shrink to pale embers.",
    baseWeight: 24,
    cooldownTurns: 18,
    isCrisis: true,
    prereqs: {
      seasons: ["Winter"]
    },
    options: [
      {
        id: "OPEN_STORES",
        label: "Buy Emergency Grain",
        summary:
          "Cost 30 Silver: -30 Silver, +45 Food, +6 Cohesion, +5 Renown.",
        costSilver: 30,
        immediate: { silver: -30, food: 45, cohesion: 6, renown: 5 }
      },
      {
        id: "STRICT_RATIONS",
        label: "Enforce Half-Rations",
        summary: "+18 Food, -10 Cohesion. In 6 turns: -4 Cohesion.",
        immediate: { food: 18, cohesion: -10 },
        delayed: [
          {
            delayTurns: 6,
            headline: "Spring Thaw Finds Embittered Karls",
            effects: { cohesion: -4 }
          }
        ]
      },
      {
        id: "RAID_NEIGHBORS",
        label: "Snow-Raid Neighboring Barns",
        summary:
          "+35 Food, +4 Renown, +1 Foreign Contact. In 9 turns: -20 Silver, 5 Garrison casualties.",
        immediate: { food: 35, renown: 4, foreignContactDelta: 1 },
        delayed: [
          {
            delayTurns: 9,
            headline: "Rival Clan Retaliates for Winter Plunder",
            effects: { silver: -20, garrisonCasualties: 5 }
          }
        ]
      }
    ]
  },
  {
    id: "TRAVELING_SKALD",
    title: "A Traveling Skald",
    category: "CULTURE",
    prompt:
      "A sharp-eyed Icelandic skald wraps his frost-dusted cloak around a scarred harp and offers to compose a drapa praising your lineage—if your hall pays him his due.",
    baseWeight: 16,
    cooldownTurns: 24,
    options: [
      {
        id: "HOST_FEAST",
        label: "Host a Mead-Hall Feast",
        summary:
          "-16 Food, +10 Renown, +5 Cohesion. In 6 turns: +8 Renown.",
        immediate: { food: -16, renown: 10, cohesion: 5 },
        delayed: [
          {
            delayTurns: 6,
            headline: "Saga Verses Spread Across the Fjord",
            effects: { renown: 8 }
          }
        ]
      },
      {
        id: "COMMISSION_RUNES",
        label: "Commission Chronicle Staves",
        summary:
          "Cost 22 Silver: -22 Silver, +14 Research, +6 Renown. In 9 turns: +10 Research.",
        costSilver: 22,
        immediate: { silver: -22, research: 14, renown: 6 },
        delayed: [
          {
            delayTurns: 9,
            headline: "Recited Genealogies Steady Your Lore",
            effects: { research: 10 }
          }
        ]
      },
      {
        id: "SEND_AWAY",
        label: "Dismiss Him Unpaid",
        summary: "+6 Silver, -5 Renown, -3 Cohesion.",
        immediate: { silver: 6, renown: -5, cohesion: -3 }
      }
    ]
  },
  {
    id: "CHRISTIAN_MISSIONARY",
    title: "Wandering Christian Missionary",
    category: "RELIGION",
    prompt:
      "A lone tonsured brother arrives by mule along the coastal ridge, carrying a wooden cross and letters sealed by southern princes. He asks to preach in the commons before continuing north.",
    baseWeight: 20,
    cooldownTurns: 24,
    prereqs: {
      minTurn: 9,
      forbidChristianArrival: true
    },
    options: [
      {
        id: "HEAR_SERMON",
        label: "Hear His Sermon",
        summary:
          "+10 Research, +6 Christian Standing, +1 Foreign Contact. In 9 turns: +8 Research, +10 Silver.",
        immediate: {
          research: 10,
          christianStanding: 6,
          foreignContactDelta: 1
        },
        delayed: [
          {
            delayTurns: 9,
            headline: "Literate Correspondents Reply from the South",
            effects: { research: 8, silver: 10 }
          }
        ]
      },
      {
        id: "TAX_PASSAGE",
        label: "Levy Safe-Conduct Toll",
        summary: "+22 Silver, +1 Foreign Contact.",
        immediate: { silver: 22, foreignContactDelta: 1 }
      },
      {
        id: "EXPEL_PRIEST",
        label: "Expel Him Beyond the Cairn",
        summary:
          "+6 Renown, +6 Norse Standing, -8 Christian Standing. In 6 turns: +4 Cohesion.",
        immediate: {
          renown: 6,
          norseStanding: 6,
          christianStanding: -8
        },
        delayed: [
          {
            delayTurns: 6,
            headline: "Godi Praise Your Guarded Borders",
            effects: { cohesion: 4 }
          }
        ]
      }
    ]
  },
  {
    id: "RIVAL_BORDER_RAID",
    title: "Rival Border Raid",
    category: "WARFARE",
    prompt:
      "Smoke drifts over the southern pine ridge after a rival jarl's scouts scatter two outlying sheep-folds. Your huskarls buckle their byrnies and demand orders before the raiders slip back across the creek.",
    baseWeight: 18,
    cooldownTurns: 21,
    prereqs: {
      minTurn: 9
    },
    options: [
      {
        id: "COUNTER_RAID",
        label: "Launch a Counter-Raid",
        summary:
          "+26 Silver, +10 Renown, 5 Garrison casualties. In 9 turns: +12 Iron, -4 Cohesion.",
        immediate: { silver: 26, renown: 10, garrisonCasualties: 5 },
        delayed: [
          {
            delayTurns: 9,
            headline: "Captured Forge Gear Reaches Your Hold",
            effects: { iron: 12, cohesion: -4 }
          }
        ]
      },
      {
        id: "PAY_DANEGELD",
        label: "Buy a Seasonal Truce",
        summary:
          "Cost 28 Silver: -28 Silver, +4 Cohesion, -6 Renown.",
        costSilver: 28,
        immediate: { silver: -28, cohesion: 4, renown: -6 }
      },
      {
        id: "FORTIFY_BORDER",
        label: "Raise Ridge Watch-Towers",
        summary:
          "-20 Timber, -12 Stone, +4 Cohesion. In 6 turns: +6 Renown, +4 Cohesion.",
        immediate: { timber: -20, stone: -12, cohesion: 4 },
        delayed: [
          {
            delayTurns: 6,
            headline: "Completed Palings Deter Further Probes",
            effects: { renown: 6, cohesion: 4 }
          }
        ]
      }
    ]
  },
  {
    id: "WHALE_BEACHING",
    title: "Beached Leviathan",
    category: "SEASONAL",
    prompt:
      "Low tide leaves a towering finback stranded across the harbor shingle. Fishermen argue whether to butcher the blubber immediately, render oil for foreign cogs, or sacrifice the first cuts to Njord.",
    baseWeight: 15,
    cooldownTurns: 27,
    prereqs: {
      requiresHarbor: true
    },
    options: [
      {
        id: "SALT_MEAT",
        label: "Salt & Store the Meat",
        summary: "+42 Food, +4 Cohesion.",
        immediate: { food: 42, cohesion: 4 }
      },
      {
        id: "RENDER_OIL",
        label: "Render Lamp Oil for Trade",
        summary:
          "+18 Food, +14 Silver. In 6 turns: +24 Silver.",
        immediate: { food: 18, silver: 14 },
        delayed: [
          {
            delayTurns: 6,
            headline: "Harbor Brokers Sell Whale-Oil Casks",
            effects: { silver: 24 }
          }
        ]
      },
      {
        id: "OFFER_TO_NJORD",
        label: "Make Offering to Njord",
        summary:
          "+26 Food, +6 Renown, +5 Norse Standing.",
        immediate: { food: 26, renown: 6, norseStanding: 5 }
      }
    ]
  },
  {
    id: "BOG_IRON_VEIN",
    title: "Rich Bog Iron Vein",
    category: "ECONOMY",
    prompt:
      "Peat-cutters sink their spades into rust-bright nodules along the upper fen—a seam rich enough to keep your bloomeries roaring through next year's forging.",
    baseWeight: 15,
    cooldownTurns: 30,
    options: [
      {
        id: "HEAVY_EXTRACTION",
        label: "Work the Bog Hard",
        summary:
          "-14 Timber, +26 Iron. In 6 turns: +14 Iron, -4 Cohesion.",
        immediate: { timber: -14, iron: 26 },
        delayed: [
          {
            delayTurns: 6,
            headline: "Second Smelt Clears the Peat Seam",
            effects: { iron: 14, cohesion: -4 }
          }
        ]
      },
      {
        id: "LEASE_SMITHS",
        label: "Lease Rights to Free Smiths",
        summary:
          "+22 Silver, +10 Iron, +3 Cohesion.",
        immediate: { silver: 22, iron: 10, cohesion: 3 }
      },
      {
        id: "CRAFT_STUDY",
        label: "Test Carbon-Steel Tempering",
        summary:
          "Cost 18 Silver: -18 Silver, +12 Research, +8 Iron. In 9 turns: +10 Research, +6 Renown.",
        costSilver: 18,
        immediate: { silver: -18, research: 12, iron: 8 },
        delayed: [
          {
            delayTurns: 9,
            headline: "Renowned Blades Draw Buyers",
            effects: { research: 10, renown: 6 }
          }
        ]
      }
    ]
  },
  {
    id: "STORM_WRECKED_MERCHANT",
    title: "Storm-Wrecked Foreign Cog",
    category: "ECONOMY",
    prompt:
      "An autumn squall breaks a high-sided merchant cog on your outer skerries. Barrels of wine, coiled iron wire, and soaked ledgers bob between the rocks as the bruised captain begs for salvage hands.",
    baseWeight: 16,
    cooldownTurns: 24,
    prereqs: {
      requiresHarbor: true
    },
    options: [
      {
        id: "RESCUE_AND_TRADE",
        label: "Rescue Crew & Share Salvage",
        summary:
          "+18 Silver, +8 Timber, +5 Renown, +1 Foreign Contact. In 9 turns: +22 Silver, +8 Research.",
        immediate: {
          silver: 18,
          timber: 8,
          renown: 5,
          foreignContactDelta: 1
        },
        delayed: [
          {
            delayTurns: 9,
            headline: "Grateful Merchant Opens a Sea Route",
            effects: { silver: 22, research: 8 }
          }
        ]
      },
      {
        id: "CLAIM_WRECK_RIGHTS",
        label: "Seize the Whole Cargo",
        summary:
          "+36 Silver, +12 Iron, -6 Renown, +1 Foreign Contact. In 9 turns: -16 Silver, -3 Cohesion.",
        immediate: {
          silver: 36,
          iron: 12,
          renown: -6,
          foreignContactDelta: 1
        },
        delayed: [
          {
            delayTurns: 9,
            headline: "Guild Merchants Shun Your Docks",
            effects: { silver: -16, cohesion: -3 }
          }
        ]
      },
      {
        id: "SALVAGE_TIMBER",
        label: "Strip Oak Planks for the Yard",
        summary: "+28 Timber, +10 Stone, +2 Cohesion.",
        immediate: { timber: 28, stone: 10, cohesion: 2 }
      }
    ]
  },
  {
    id: "BERSERKER_DUEL",
    title: "Holmgang at the Thing",
    category: "WARFARE",
    prompt:
      "Two proud champions clash tongues over a disputed pasture boundary and throw down hazel rods for a holmgang duel. Stopping the blood risks looking weak; letting it play out may cost a veteran.",
    baseWeight: 14,
    cooldownTurns: 27,
    options: [
      {
        id: "ALLOW_DUEL",
        label: "Sanction the Holmgang",
        summary:
          "+10 Renown, 4 Garrison casualties, -3 Cohesion. In 6 turns: +6 Renown.",
        immediate: { renown: 10, garrisonCasualties: 4, cohesion: -3 },
        delayed: [
          {
            delayTurns: 6,
            headline: "Warband Boasts Harden Resolve",
            effects: { renown: 6 }
          }
        ]
      },
      {
        id: "BROKER_WERGILD",
        label: "Settle with Wergild",
        summary:
          "Cost 20 Silver: -20 Silver, +7 Cohesion, +3 Renown.",
        costSilver: 20,
        immediate: { silver: -20, cohesion: 7, renown: 3 }
      },
      {
        id: "SEND_TO_FRONTIER",
        label: "Bind Both to Scout the Ridge",
        summary:
          "+6 Iron, +4 Research, -2 Cohesion.",
        immediate: { iron: 6, research: 4, cohesion: -2 }
      }
    ]
  },
  {
    id: "RUNESTONE_DISCOVERY",
    title: "Ancient Carved Runestone",
    category: "CULTURE",
    prompt:
      "Quarrymen clearing moss from the northern knoll uncover a leaning slab carved with serpent-bands and older Futhark verses naming a forgotten king.",
    baseWeight: 14,
    cooldownTurns: 30,
    options: [
      {
        id: "STUDY_INSCRIPTION",
        label: "Copy & Study the Runes",
        summary:
          "+12 Research, +4 Renown. In 9 turns: +10 Research, +6 Cohesion.",
        immediate: { research: 12, renown: 4 },
        delayed: [
          {
            delayTurns: 9,
            headline: "Decoded Lineage Inspires the Hold",
            effects: { research: 10, cohesion: 6 }
          }
        ]
      },
      {
        id: "ERECT_AT_HALL",
        label: "Haul It to the Mead-Hall",
        summary:
          "-10 Timber, +10 Renown, +6 Cohesion, +4 Norse Standing.",
        immediate: { timber: -10, renown: 10, cohesion: 6, norseStanding: 4 }
      },
      {
        id: "QUARRY_SLAB",
        label: "Cut the Stone for Walls",
        summary: "+26 Stone, -5 Renown, -4 Norse Standing.",
        immediate: { stone: 26, renown: -5, norseStanding: -4 }
      }
    ]
  },
  {
    id: "MONASTERY_RUMORS",
    title: "Rumors of a Rich Southern Abbey",
    category: "WARFARE",
    prompt:
      "Returning oarsmen whisper of an unguarded island abbey bristling with silver chalices, illuminated vellum, and lightly armed lay brothers. Your captains eye the wind toward the southern sea.",
    baseWeight: 16,
    cooldownTurns: 30,
    prereqs: {
      minTurn: 12,
      faithPaths: ["NORSE_TRADITIONAL", "RESIST_NORSE", "SYNCRETIC"]
    },
    options: [
      {
        id: "FUND_RAID",
        label: "Sponsor a Swift Longship Raid",
        summary:
          "+42 Silver, +10 Renown, 5 Garrison casualties, -6 Christian Standing, +1 Foreign Contact. In 9 turns: +14 Silver, -4 Christian Standing.",
        immediate: {
          silver: 42,
          renown: 10,
          garrisonCasualties: 5,
          christianStanding: -6,
          foreignContactDelta: 1
        },
        delayed: [
          {
            delayTurns: 9,
            headline: "Melt-Down Reliquaries Enter the Treasury",
            effects: { silver: 14, christianStanding: -4 }
          }
        ]
      },
      {
        id: "SEND_MERCHANTS",
        label: "Send Traders to Buy Vellum",
        summary:
          "Cost 24 Silver: -24 Silver, +14 Research, +6 Christian Standing, +1 Foreign Contact.",
        costSilver: 24,
        immediate: {
          silver: -24,
          research: 14,
          christianStanding: 6,
          foreignContactDelta: 1
        }
      },
      {
        id: "HOLD_HOME_GUARD",
        label: "Keep Warriors at Home",
        summary: "+5 Cohesion, +4 Norse Standing.",
        immediate: { cohesion: 5, norseStanding: 4 }
      }
    ]
  },
  {
    id: "GREAT_BLOT",
    title: "Midwinter Great Blót",
    category: "RELIGION",
    prompt:
      "Red torches ring the sacred grove as the godi sharpens the offering knife. Clan elders press you to spare prize livestock for a great blót that will bind the settlement beneath the old gods' gaze.",
    baseWeight: 15,
    cooldownTurns: 24,
    prereqs: {
      faithPaths: ["NORSE_TRADITIONAL", "RESIST_NORSE"]
    },
    options: [
      {
        id: "LAVISH_SACRIFICE",
        label: "Hold the Full Nine-Day Blót",
        summary:
          "-24 Food, +10 Renown, +8 Cohesion, +8 Norse Standing. In 9 turns: +6 Renown, +4 Cohesion.",
        immediate: {
          food: -24,
          renown: 10,
          cohesion: 8,
          norseStanding: 8
        },
        delayed: [
          {
            delayTurns: 9,
            headline: "Favored Clans Rally Behind Your Banner",
            effects: { renown: 6, cohesion: 4 }
          }
        ]
      },
      {
        id: "MODEST_RITE",
        label: "Keep a Modest Hearth Rite",
        summary: "-10 Food, +4 Cohesion, +4 Norse Standing.",
        immediate: { food: -10, cohesion: 4, norseStanding: 4 }
      },
      {
        id: "SILVER_OATH",
        label: "Substitute Oath-Rings for Cattle",
        summary:
          "Cost 18 Silver: -18 Silver, +6 Renown, +5 Research, +3 Norse Standing.",
        costSilver: 18,
        immediate: {
          silver: -18,
          renown: 6,
          research: 5,
          norseStanding: 3
        }
      }
    ]
  },
  {
    id: "ABBEY_SCRIPTORIUM",
    title: "Abbey Scriptorium Charter",
    category: "RELIGION",
    prompt:
      "The abbot presents a parchment charter proposing a stone scriptorium beside the chapel. Skilled brothers promise to preserve annals, farm-rolls, and foreign law codes—for a steep endowment.",
    baseWeight: 16,
    cooldownTurns: 24,
    prereqs: {
      faithPaths: ["CHRISTIAN"]
    },
    options: [
      {
        id: "ENDOW_SCRIPTORIUM",
        label: "Fund the Stone Scriptorium",
        summary:
          "Cost 32 Silver: -32 Silver, -14 Stone, +18 Research, +8 Christian Standing. In 9 turns: +16 Research, +8 Renown.",
        costSilver: 32,
        immediate: {
          silver: -32,
          stone: -14,
          research: 18,
          christianStanding: 8
        },
        delayed: [
          {
            delayTurns: 9,
            headline: "Chroniclers Draw Scholars North",
            effects: { research: 16, renown: 8 }
          }
        ]
      },
      {
        id: "TAX_MONASTIC_LANDS",
        label: "Grant Timber Only & Tax Tithes",
        summary:
          "-16 Timber, +20 Silver, +8 Research, -4 Christian Standing.",
        immediate: {
          timber: -16,
          silver: 20,
          research: 8,
          christianStanding: -4
        }
      },
      {
        id: "DEFER_CHARTER",
        label: "Defer the Charter",
        summary: "+4 Cohesion, -4 Christian Standing.",
        immediate: { cohesion: 4, christianStanding: -4 }
      }
    ]
  },
  {
    id: "PAGAN_BACKLASH",
    title: "Old-Gods Traditionalist Protest",
    category: "RELIGION",
    prompt:
      "Masked carls overturn two boundary crosses at dawn and refuse to attend Sunday mass, swearing their ancestors built these halls by Thor's iron, not Latin parchment.",
    baseWeight: 20,
    cooldownTurns: 21,
    isCrisis: true,
    prereqs: {
      faithPaths: ["CHRISTIAN"]
    },
    options: [
      {
        id: "SUPPRESS_DISCONTENT",
        label: "Arrest the Instigators",
        summary:
          "4 Garrison casualties, -7 Cohesion, +6 Christian Standing, -8 Norse Standing. In 6 turns: +5 Cohesion.",
        immediate: {
          garrisonCasualties: 4,
          cohesion: -7,
          christianStanding: 6,
          norseStanding: -8
        },
        delayed: [
          {
            delayTurns: 6,
            headline: "Firm Law Quiets the Parish",
            effects: { cohesion: 5 }
          }
        ]
      },
      {
        id: "ALLOW_HEARTH_CUSTOMS",
        label: "Tolerate Quiet Hearth Customs",
        summary:
          "+6 Cohesion, +5 Norse Standing, -5 Christian Standing. In 9 turns: +8 Research.",
        immediate: {
          cohesion: 6,
          norseStanding: 5,
          christianStanding: -5
        },
        delayed: [
          {
            delayTurns: 9,
            headline: "Calmed Elders Share Old Lore",
            effects: { research: 8 }
          }
        ]
      },
      {
        id: "DONATE_FEAST",
        label: "Fund a Reconciliation Feast",
        summary:
          "Cost 24 Silver: -24 Silver, -12 Food, +8 Cohesion, +4 Christian Standing, +3 Norse Standing.",
        costSilver: 24,
        immediate: {
          silver: -24,
          food: -12,
          cohesion: 8,
          christianStanding: 4,
          norseStanding: 3
        }
      }
    ]
  },
  {
    id: "NORTHERN_CRUSADERS",
    title: "Envoys of the Southern Bishops",
    category: "RELIGION",
    prompt:
      "Mail-clad envoys ride up the track beneath white banners bearing scarlet crosses. They demand tribute and safe harbor for armed preachers—or threaten to close southern ports to your keels.",
    baseWeight: 20,
    cooldownTurns: 21,
    isCrisis: true,
    prereqs: {
      faithPaths: ["RESIST_NORSE"]
    },
    options: [
      {
        id: "DEFY_ENVOYS",
        label: "Send Them Back With Iron",
        summary:
          "+12 Renown, +8 Norse Standing, -10 Christian Standing, 4 Garrison casualties. In 9 turns: +8 Renown, -16 Silver.",
        immediate: {
          renown: 12,
          norseStanding: 8,
          christianStanding: -10,
          garrisonCasualties: 4
        },
        delayed: [
          {
            delayTurns: 9,
            headline: "Southern Port Embargo Bites Trade",
            effects: { renown: 8, silver: -16 }
          }
        ]
      },
      {
        id: "PAY_TRIBUTE",
        label: "Offer Silver Peace-Gift",
        summary:
          "Cost 34 Silver: -34 Silver, -6 Renown, +4 Christian Standing, -5 Norse Standing.",
        costSilver: 34,
        immediate: {
          silver: -34,
          renown: -6,
          christianStanding: 4,
          norseStanding: -5
        }
      },
      {
        id: "PARLEY_TRADE",
        label: "Out-Argue Them at the Thing",
        summary:
          "+10 Research, +4 Renown, +1 Foreign Contact. In 6 turns: +18 Silver.",
        immediate: { research: 10, renown: 4, foreignContactDelta: 1 },
        delayed: [
          {
            delayTurns: 6,
            headline: "Wary Truce Keeps Merchant Lanes Open",
            effects: { silver: 18 }
          }
        ]
      }
    ]
  },
  {
    id: "SYNCRETIC_FEAST",
    title: "Yule & Christmastide Feast",
    category: "RELIGION",
    prompt:
      "Boughs of spruce flank both the carved boar-head table and the beeswax altar candles. Priests and godi wait side by side to see which toast you raise first.",
    baseWeight: 16,
    cooldownTurns: 24,
    prereqs: {
      faithPaths: ["SYNCRETIC"]
    },
    options: [
      {
        id: "DUAL_TOAST",
        label: "Raise the Horn to Both Traditions",
        summary:
          "-18 Food, +8 Cohesion, +6 Renown, +4 Christian Standing, +4 Norse Standing. In 6 turns: +16 Silver.",
        immediate: {
          food: -18,
          cohesion: 8,
          renown: 6,
          christianStanding: 4,
          norseStanding: 4
        },
        delayed: [
          {
            delayTurns: 6,
            headline: "Unified Hall Attracts Winter Traders",
            effects: { silver: 16 }
          }
        ]
      },
      {
        id: "OPEN_FAIR",
        label: "Turn the Feast into a Market",
        summary:
          "+26 Silver, +6 Research, +3 Cohesion.",
        immediate: { silver: 26, research: 6, cohesion: 3 }
      },
      {
        id: "HOST_SCHOLARS",
        label: "Host a Disputation by Firelight",
        summary:
          "Cost 16 Silver: -16 Silver, +14 Research, +4 Christian Standing, +4 Norse Standing.",
        costSilver: 16,
        immediate: {
          silver: -16,
          research: 14,
          christianStanding: 4,
          norseStanding: 4
        }
      }
    ]
  },
  {
    id: "RUNESTONE_AND_CROSS",
    title: "Hammer & Cross Carvings",
    category: "RELIGION",
    prompt:
      "Your soapstone carver holds up molds bearing Mjölnir on one face and a ringed cross on the other. Foreign clerics frown while local traders foresee brisk sales in both harbors.",
    baseWeight: 15,
    cooldownTurns: 24,
    prereqs: {
      faithPaths: ["SYNCRETIC"]
    },
    options: [
      {
        id: "BACK_ARTISANS",
        label: "Sponsor Twin-Symbol Smithing",
        summary:
          "-10 Iron, +24 Silver, +8 Research. In 9 turns: +18 Silver, +6 Renown.",
        immediate: { iron: -10, silver: 24, research: 8 },
        delayed: [
          {
            delayTurns: 9,
            headline: "Twin Amulets Become Sought-After Wares",
            effects: { silver: 18, renown: 6 }
          }
        ]
      },
      {
        id: "CARVE_STELE",
        label: "Raise a Memorial Stele",
        summary:
          "-14 Stone, +8 Renown, +6 Cohesion, +5 Norse Standing.",
        immediate: { stone: -14, renown: 8, cohesion: 6, norseStanding: 5 }
      },
      {
        id: "GIFT_BISHOP",
        label: "Send Silver Crosses South",
        summary:
          "Cost 18 Silver: -18 Silver, +8 Christian Standing, +10 Research.",
        costSilver: 18,
        immediate: { silver: -18, christianStanding: 8, research: 10 }
      }
    ]
  },
  {
    id: "THRALL_RUNAWAYS",
    title: "Runaway Thralls in the Woods",
    category: "THRALLS",
    prompt:
      "Six thralls slip their collars under heavy fog and vanish into the birch timberland. Hounds bark at the edge of the marsh while overseers wait for your word.",
    baseWeight: 16,
    cooldownTurns: 21,
    prereqs: {
      requiresThralls: true
    },
    options: [
      {
        id: "SEND_TRACKERS",
        label: "Send Hounds & Spears",
        summary:
          "-4 Thralls, 2 Garrison casualties, +3 Renown. In 6 turns: +4 Cohesion.",
        immediate: { thralls: -4, garrisonCasualties: 2, renown: 3 },
        delayed: [
          {
            delayTurns: 6,
            headline: "Swift Pursuit Deters Copycats",
            effects: { cohesion: 4 }
          }
        ]
      },
      {
        id: "OFFER_AMNESTY",
        label: "Offer Freed-Labor Contracts",
        summary:
          "Cost 8 Silver: -8 Silver, -6 Thralls, +6 Karls, +6 Cohesion.",
        costSilver: 8,
        immediate: { silver: -8, thralls: -6, karls: 6, cohesion: 6 }
      },
      {
        id: "LET_GO",
        label: "Write Off the Loss",
        summary: "-6 Thralls, -4 Cohesion, +3 Renown.",
        immediate: { thralls: -6, cohesion: -4, renown: 3 }
      }
    ]
  },
  {
    id: "SPRING_FLOOD",
    title: "Spring Thaw Floodwaters",
    category: "SEASONAL",
    prompt:
      "Warm rain snaps the mountain snowpack, swelling the river past its turf dikes. Low-lying grain pits and the sawmill causeway sit inches from swirling meltwater.",
    baseWeight: 16,
    cooldownTurns: 27,
    prereqs: {
      seasons: ["Spring"]
    },
    options: [
      {
        id: "REINFORCE_DIKES",
        label: "Shore Up Dikes With Timber & Stone",
        summary:
          "-18 Timber, -12 Stone, +5 Cohesion. In 6 turns: +22 Food.",
        immediate: { timber: -18, stone: -12, cohesion: 5 },
        delayed: [
          {
            delayTurns: 6,
            headline: "Silt-Rich Fields Yield Fresh Greens",
            effects: { food: 22 }
          }
        ]
      },
      {
        id: "EVACUATE_STORES",
        label: "Save the Grain First",
        summary: "-14 Food, -10 Timber, +3 Cohesion.",
        immediate: { food: -14, timber: -10, cohesion: 3 }
      },
      {
        id: "RIDE_OUT_TIDE",
        label: "Hold Labor for Spring Sowing",
        summary:
          "-22 Food, -5 Cohesion. In 9 turns: +18 Timber, +12 Stone.",
        immediate: { food: -22, cohesion: -5 },
        delayed: [
          {
            delayTurns: 9,
            headline: "Receding Floods Deposit Driftwood & River Stone",
            effects: { timber: 18, stone: 12 }
          }
        ]
      }
    ]
  },
  {
    id: "AUTUMN_BUMPER_HARVEST",
    title: "Golden Autumn Harvest",
    category: "SEASONAL",
    prompt:
      "Every barley terrace bows heavy under crisp October sun. Granaries groan at half-capacity already, and your bailiffs ask how best to turn surplus into lasting strength.",
    baseWeight: 16,
    cooldownTurns: 27,
    prereqs: {
      seasons: ["Autumn"]
    },
    options: [
      {
        id: "FILL_GRANARIES",
        label: "Salt & Fill Winter Cellars",
        summary: "+46 Food, +5 Cohesion.",
        immediate: { food: 46, cohesion: 5 }
      },
      {
        id: "BREW_AND_SELL",
        label: "Brew Ale & Sell Surplus",
        summary:
          "+20 Food, +24 Silver. In 6 turns: +6 Renown, +4 Cohesion.",
        immediate: { food: 20, silver: 24 },
        delayed: [
          {
            delayTurns: 6,
            headline: "Abundant Mead-Halls Bolster Morale",
            effects: { renown: 6, cohesion: 4 }
          }
        ]
      },
      {
        id: "RECRUIT_WORKERS",
        label: "Attract Free Settlers With Grain",
        summary:
          "+16 Food, +8 Karls, +4 Renown.",
        immediate: { food: 16, karls: 8, renown: 4 }
      }
    ]
  },
  {
    id: "SUMMER_TRADE_FAIR",
    title: "Midsummer Hacksilver Fair",
    category: "ECONOMY",
    prompt:
      "Bright-sailed tents crown the shingle beach beneath the midnight sun as merchants weigh furs, amber, soapstone, and hacksilver on brass scales.",
    baseWeight: 16,
    cooldownTurns: 27,
    prereqs: {
      seasons: ["Summer"]
    },
    options: [
      {
        id: "LEVY_MARKET_TOLLS",
        label: "Collect Standard Stall Tolls",
        summary: "+32 Silver, +3 Cohesion.",
        immediate: { silver: 32, cohesion: 3 }
      },
      {
        id: "BUY_IRON_AND_TOOLS",
        label: "Trade Silver for Foreign Iron",
        summary:
          "Cost 24 Silver: -24 Silver, +22 Iron, +8 Research. In 6 turns: +10 Iron.",
        costSilver: 24,
        immediate: { silver: -24, iron: 22, research: 8 },
        delayed: [
          {
            delayTurns: 6,
            headline: "Final Caravan Delivers Forged Ingots",
            effects: { iron: 10 }
          }
        ]
      },
      {
        id: "HOST_GAMES",
        label: "Sponsor Wrestling & Horse Races",
        summary:
          "-14 Food, +14 Silver, +10 Renown, +6 Cohesion.",
        immediate: { food: -14, silver: 14, renown: 10, cohesion: 6 }
      }
    ]
  },
  {
    id: "LONGHOUSE_FEVER",
    title: "Fever in the Longhouse",
    category: "DEMOGRAPHICS",
    prompt:
      "A wet cough sweeps through the crowded sleeping benches after dusk, leaving weavers and oarsmen shivering under thick wool hides. Elders argue over isolation versus herbal remedies.",
    baseWeight: 14,
    cooldownTurns: 30,
    prereqs: {
      minTurn: 12
    },
    options: [
      {
        id: "HERBAL_REMEDIES",
        label: "Buy Rare Herbs & Cleanse Halls",
        summary:
          "Cost 22 Silver: -22 Silver, -10 Food, +5 Cohesion. In 6 turns: +4 Research.",
        costSilver: 22,
        immediate: { silver: -22, food: -10, cohesion: 5 },
        delayed: [
          {
            delayTurns: 6,
            headline: "Healers Record Effective Poultices",
            effects: { research: 4 }
          }
        ]
      },
      {
        id: "QUARANTINE_OUTPOST",
        label: "Isolate the Sick Beyond the Creek",
        summary:
          "-12 Timber, -6 Cohesion, -4 Karls. In 6 turns: +4 Cohesion.",
        immediate: { timber: -12, cohesion: -6, karls: -4 },
        delayed: [
          {
            delayTurns: 6,
            headline: "Fever Breaks Without Reaching the Garrison",
            effects: { cohesion: 4 }
          }
        ]
      },
      {
        id: "PRAY_AND_ENDURE",
        label: "Rely on Hearth-Prayers & Rest",
        summary:
          "-8 Karls, -5 Cohesion, +4 Norse Standing.",
        immediate: { karls: -8, cohesion: -5, norseStanding: 4 }
      }
    ]
  },
  {
    id: "MASTER_SHIPWRIGHT",
    title: "Wandering Master Shipwright",
    category: "ECONOMY",
    prompt:
      "An elderly builder with crooked adze-scarred hands inspects your slipway and offers to reshape your keel ribs for sharper ocean speed—if you meet his price in silver and seasoned oak.",
    baseWeight: 14,
    cooldownTurns: 30,
    prereqs: {
      requiresHarbor: true,
      minTurn: 9
    },
    options: [
      {
        id: "HIRE_SHIPWRIGHT",
        label: "Retain Him for the Season",
        summary:
          "Cost 26 Silver: -26 Silver, -16 Timber, +14 Research. In 9 turns: +10 Renown, +20 Silver.",
        costSilver: 26,
        immediate: { silver: -26, timber: -16, research: 14 },
        delayed: [
          {
            delayTurns: 9,
            headline: "Swift New Hulls Impress Foreign Buyers",
            effects: { renown: 10, silver: 20 }
          }
        ]
      },
      {
        id: "BUY_PLANS",
        label: "Purchase His Lofting Staves",
        summary:
          "Cost 16 Silver: -16 Silver, +10 Research.",
        costSilver: 16,
        immediate: { silver: -16, research: 10 }
      },
      {
        id: "TURN_OFFER",
        label: "Keep Local Wrights",
        summary: "+4 Cohesion, +8 Timber.",
        immediate: { cohesion: 4, timber: 8 }
      }
    ]
  },
  {
    id: "SILVER_HOARD",
    title: "Plowman Unearths a Silver Hoard",
    category: "CULTURE",
    prompt:
      "A snapped plowshare uncovers a rotted bronze kettle packed with bent arm-rings, cut Arabic dirhams, and a tarnished brooch. Every freeman who watched waits to learn how the law divides it.",
    baseWeight: 12,
    cooldownTurns: 36,
    prereqs: {
      minTurn: 12
    },
    options: [
      {
        id: "CLAIM_ROYAL_SHARE",
        label: "Claim the Whole Hoard",
        summary:
          "+48 Silver, -6 Cohesion, -4 Renown.",
        immediate: { silver: 48, cohesion: -6, renown: -4 }
      },
      {
        id: "SPLIT_BY_LAW",
        label: "Share Half With the Plowman",
        summary:
          "+26 Silver, +6 Cohesion, +6 Renown. In 6 turns: +10 Silver.",
        immediate: { silver: 26, cohesion: 6, renown: 6 },
        delayed: [
          {
            delayTurns: 6,
            headline: "Honest Rule Spurs Reported Finds",
            effects: { silver: 10 }
          }
        ]
      },
      {
        id: "FUND_SCHOLARSHIP",
        label: "Study the Foreign Dirhams",
        summary:
          "+20 Silver, +14 Research, +4 Renown.",
        immediate: { silver: 20, research: 14, renown: 4 }
      }
    ]
  },
  {
    id: "THING_BLOOD_FEUD",
    title: "Kin-Slaying Blood Feud",
    category: "CULTURE",
    prompt:
      "A winter brawl over drifted timber ends with a farmer dead on the ice. Both families crowd the Thing-stones clutching spears, daring your law-speaker to fix the price of blood.",
    baseWeight: 15,
    cooldownTurns: 24,
    options: [
      {
        id: "OUTLAW_KILLER",
        label: "Declare Full Outlawry",
        summary:
          "-4 Karls, +8 Renown, +4 Cohesion. In 9 turns: +12 Silver.",
        immediate: { karls: -4, renown: 8, cohesion: 4 },
        delayed: [
          {
            delayTurns: 9,
            headline: "Confiscated Stead Adds to the Hold",
            effects: { silver: 12 }
          }
        ]
      },
      {
        id: "ENFORCE_WERGILD",
        label: "Broker Measured Wergild",
        summary:
          "Cost 18 Silver: -18 Silver, +8 Cohesion, +4 Research.",
        costSilver: 18,
        immediate: { silver: -18, cohesion: 8, research: 4 }
      },
      {
        id: "LET_KIN_SETTLE",
        label: "Leave Vengeance to Kin",
        summary:
          "-8 Cohesion, -4 Renown. In 6 turns: -3 Karls, 2 Garrison casualties.",
        immediate: { cohesion: -8, renown: -4 },
        delayed: [
          {
            delayTurns: 6,
            headline: "Retaliatory Ambush Splits Two Steads",
            effects: { karls: -3, garrisonCasualties: 2 }
          }
        ]
      }
    ]
  },
  {
    id: "ICEBOUND_FJORD",
    title: "Icebound Fjord Waters",
    category: "SEASONAL",
    prompt:
      "Black plate-ice locks the harbor mouth from headland to headland. Herring boats sit trapped on the rollers while idle oarsmen restlessly sharpen axes around the boathouse stoves.",
    baseWeight: 16,
    cooldownTurns: 27,
    prereqs: {
      seasons: ["Winter"],
      requiresHarbor: true
    },
    options: [
      {
        id: "SAW_ICE_CHANNEL",
        label: "Saw an Open Lead to the Sea",
        summary:
          "-14 Timber, +20 Food, 3 Garrison casualties. In 6 turns: +18 Silver.",
        immediate: { timber: -14, food: 20, garrisonCasualties: 3 },
        delayed: [
          {
            delayTurns: 6,
            headline: "Early Unfrozen Channel Lands Winter Catch",
            effects: { silver: 18 }
          }
        ]
      },
      {
        id: "REPAIR_FLEET",
        label: "Careen & Caulk Trapped Hulls",
        summary:
          "-12 Timber, +10 Research, +4 Cohesion.",
        immediate: { timber: -12, research: 10, cohesion: 4 }
      },
      {
        id: "ICE_QUARRY",
        label: "Sledge Stone Across the Frozen Bay",
        summary:
          "+26 Stone, +8 Timber, -4 Food.",
        immediate: { stone: 26, timber: 8, food: -4 }
      }
    ]
  },
  {
    id: "GREY_STRANGER",
    title: "A Grey Stranger at the Door",
    category: "CULTURE",
    prompt:
      "A one-eyed wanderer in a grey cloak asks for bread and a place by the fire. Your house-folk mutter that two ravens followed him up the fjord.",
    baseWeight: 20,
    cooldownTurns: 48,
    prereqs: { minTurn: 6 },
    options: [
      {
        id: "GIVE_HIGH_SEAT",
        label: "Give him the high seat",
        summary: "-15 Food, +4 Norse Standing. The matter is not finished.",
        followUp: { dilemmaId: "STRANGER_RIDDLE", delayTurns: 4 },
        immediate: { food: -15, norseStanding: 4 }
      },
      {
        id: "GIVE_BENCH",
        label: "Give him a bench by the door",
        summary: "-5 Food. The matter is not finished.",
        followUp: { dilemmaId: "STRANGER_RIDDLE", delayTurns: 4 },
        immediate: { food: -5 }
      },
      {
        id: "BAR_DOOR",
        label: "Bar the door",
        summary: "-3 Cohesion, -3 Renown.",
        immediate: { cohesion: -3, renown: -3 }
      }
    ]
  },
  {
    id: "STRANGER_RIDDLE",
    title: "The Stranger's Riddle",
    category: "CULTURE",
    prompt:
      "Before he leaves, the grey wanderer lays a riddle on the hall: what is given away and grows the richer?",
    baseWeight: 0,
    cooldownTurns: 48,
    options: [
      {
        id: "ANSWER_GIFTS",
        label: "Answer: a jarl's gifts",
        summary: "-20 Silver, +8 Renown. The matter is not finished.",
        followUp: { dilemmaId: "STRANGER_GIFT", delayTurns: 5 },
        immediate: { silver: -20, renown: 8 }
      },
      {
        id: "ANSWER_LORE",
        label: "Answer: a skald's lore",
        summary: "+8 Research. The matter is not finished.",
        followUp: { dilemmaId: "STRANGER_GIFT", delayTurns: 5 },
        immediate: { research: 8 }
      },
      {
        id: "LAUGH_IT_OFF",
        label: "Laugh it off",
        summary: "+3 Cohesion.",
        immediate: { cohesion: 3 }
      }
    ]
  },
  {
    id: "STRANGER_GIFT",
    title: "The Ravens Return",
    category: "CULTURE",
    prompt:
      "Two ravens settle on your ridgepole. Below them, under a flat stone, lies a gift the wanderer left behind.",
    baseWeight: 0,
    cooldownTurns: 48,
    options: [
      {
        id: "RAISE_STONE",
        label: "Raise a runestone to the Grey One",
        summary: "+35 Renown, +10 Norse Standing.",
        immediate: { renown: 35, norseStanding: 10 }
      },
      {
        id: "SHARE_GIFT",
        label: "Share the hoard among the karls",
        summary: "+30 Silver, +10 Cohesion.",
        immediate: { silver: 30, cohesion: 10 }
      },
      {
        id: "KEEP_GIFT",
        label: "Lock the hoard away",
        summary: "+80 Silver, -4 Cohesion.",
        immediate: { silver: 80, cohesion: -4 }
      }
    ]
  },
  {
    id: "BARROW_HOARD",
    title: "The Barrow of the Old King",
    category: "WARFARE",
    prompt:
      "Ploughmen break into a barrow. Gold rings glint beside dry bones, and the air turns cold.",
    baseWeight: 18,
    cooldownTurns: 60,
    prereqs: { minTurn: 9 },
    options: [
      {
        id: "OPEN_BARROW",
        label: "Take the rings",
        summary: "+45 Silver. The matter is not finished.",
        followUp: { dilemmaId: "BARROW_WIGHT", delayTurns: 4 },
        immediate: { silver: 45 }
      },
      {
        id: "OFFER_AND_TAKE",
        label: "Offer meat first, then take",
        summary: "-20 Food, +25 Silver. The matter is not finished.",
        followUp: { dilemmaId: "BARROW_WIGHT", delayTurns: 4 },
        immediate: { food: -20, silver: 25 }
      },
      {
        id: "SEAL_BARROW",
        label: "Seal the mound",
        summary: "+5 Norse Standing, +3 Cohesion.",
        immediate: { norseStanding: 5, cohesion: 3 }
      }
    ]
  },
  {
    id: "BARROW_WIGHT",
    title: "The Wight Walks",
    category: "WARFARE",
    prompt:
      "Cattle lie dead by the mound. The thralls swear the old king walks at night and counts his rings.",
    baseWeight: 0,
    cooldownTurns: 60,
    options: [
      {
        id: "FIGHT_WIGHT",
        label: "Send your best to fight it",
        summary: "4 Garrison casualties, +12 Renown. The matter is not finished.",
        followUp: { dilemmaId: "BARROW_OATH", delayTurns: 5 },
        immediate: { garrisonCasualties: 4, renown: 12 }
      },
      {
        id: "RETURN_RINGS",
        label: "Carry silver back to the mound",
        summary: "Cost 30 Silver: -30 Silver, +4 Cohesion. The matter is not finished.",
        costSilver: 30,
        followUp: { dilemmaId: "BARROW_OATH", delayTurns: 5 },
        immediate: { silver: -30, cohesion: 4 }
      },
      {
        id: "BURN_MOUND",
        label: "Burn the mound",
        summary: "-8 Norse Standing, -4 Cohesion.",
        immediate: { norseStanding: -8, cohesion: -4 }
      }
    ]
  },
  {
    id: "BARROW_OATH",
    title: "The King's Sword",
    category: "WARFARE",
    prompt:
      "The mound falls quiet. In its mouth lies a pattern-welded sword, hilt towards your hall.",
    baseWeight: 0,
    cooldownTurns: 60,
    options: [
      {
        id: "BEAR_SWORD",
        label: "Bear the sword at the Thing",
        summary: "+40 Renown.",
        immediate: { renown: 40 }
      },
      {
        id: "BURY_SWORD",
        label: "Return it with full rites",
        summary: "+10 Norse Standing, +10 Cohesion, +10 Renown.",
        immediate: { norseStanding: 10, cohesion: 10, renown: 10 }
      },
      {
        id: "SELL_SWORD",
        label: "Sell it to a southern lord",
        summary: "+100 Silver, -5 Renown, +1 Foreign Contact.",
        immediate: { silver: 100, renown: -5, foreignContactDelta: 1 }
      }
    ]
  },
  {
    id: "BLOOD_FEUD",
    title: "A Killing at the Ford",
    category: "WARFARE",
    prompt:
      "A karl lies dead at the ford. His kin and the slayer's kin both reach for their axes and wait for your word.",
    baseWeight: 18,
    cooldownTurns: 36,
    prereqs: { minTurn: 6 },
    options: [
      {
        id: "PROMISE_THING",
        label: "Promise judgement at the Thing",
        summary: "-2 Cohesion. The matter is not finished.",
        followUp: { dilemmaId: "FEUD_JUDGEMENT", delayTurns: 3 },
        immediate: { cohesion: -2 }
      },
      {
        id: "PAY_WERGILD",
        label: "Pay the wergild yourself",
        summary: "Cost 30 Silver: -30 Silver, +5 Cohesion, +4 Renown.",
        costSilver: 30,
        immediate: { silver: -30, cohesion: 5, renown: 4 }
      },
      {
        id: "LET_THEM_FIGHT",
        label: "Let the kin settle it",
        summary: "-6 Karls, -6 Cohesion. The matter is not finished.",
        followUp: { dilemmaId: "FEUD_JUDGEMENT", delayTurns: 3 },
        immediate: { karls: -6, cohesion: -6 }
      }
    ]
  },
  {
    id: "FEUD_JUDGEMENT",
    title: "The Judgement at the Thing",
    category: "WARFARE",
    prompt:
      "The whole district gathers at the Thing-field. Your judgement will be remembered.",
    baseWeight: 0,
    cooldownTurns: 36,
    options: [
      {
        id: "OUTLAW_SLAYER",
        label: "Outlaw the slayer",
        summary: "-2 Karls, +10 Renown, +4 Cohesion.",
        immediate: { karls: -2, renown: 10, cohesion: 4 }
      },
      {
        id: "BIND_AS_THRALL",
        label: "Bind the slayer as a thrall",
        summary: "+1 Thralls, -3 Cohesion, +20 Silver.",
        requiresNonChristian: true,
        immediate: { thralls: 1, cohesion: -3, silver: 20 }
      },
      {
        id: "MARRY_THE_KIN",
        label: "Seal peace with a wedding",
        summary: "-20 Food, +12 Cohesion, +6 Renown.",
        immediate: { food: -20, cohesion: 12, renown: 6 }
      }
    ]
  },
  {
    id: "DISCOVERY_RUMOURED_HOLD",
    title: "A Rumoured Hold",
    category: "ECONOMY",
    prompt:
      "Fishermen speak of a rich steading beyond the last headland. Your crew could follow the rumour.",
    baseWeight: 0,
    cooldownTurns: 6,
    options: [
      {
        id: "FOLLOW_RUMOUR",
        label: "Follow the rumour",
        summary: "-10 Food, reveals the map around an unknown site.",
        reveal: true,
        immediate: { food: -10 }
      },
      {
        id: "BUY_CHART",
        label: "Buy the fisherman's chart",
        summary: "Cost 20 Silver: -20 Silver, +4 Renown, reveals the map around an unknown site.",
        costSilver: 20,
        reveal: true,
        immediate: { silver: -20, renown: 4 }
      },
      {
        id: "SAIL_HOME",
        label: "Sail home",
        summary: "+2 Cohesion.",
        immediate: { cohesion: 2 }
      }
    ]
  },
  {
    id: "DISCOVERY_SHIPWRECK",
    title: "Wreck on the Skerries",
    category: "ECONOMY",
    prompt:
      "A broken trader hangs on the skerries. Men cling to the mast, and casks bob in the surf.",
    baseWeight: 0,
    cooldownTurns: 6,
    options: [
      {
        id: "TAKE_THRALLS",
        label: "Take the survivors as thralls",
        summary: "+6 Thralls, +2 Renown.",
        requiresNonChristian: true,
        immediate: { thralls: 6, renown: 2 }
      },
      {
        id: "SAVE_SAILORS",
        label: "Save them and let them go",
        summary: "+10 Renown, +4 Christian Standing.",
        immediate: { renown: 10, christianStanding: 4 }
      },
      {
        id: "TAKE_CARGO",
        label: "Take the cargo",
        summary: "+35 Silver, -3 Renown.",
        immediate: { silver: 35, renown: -3 }
      }
    ]
  },
  {
    id: "DISCOVERY_STORM",
    title: "A Storm Rising",
    category: "SEASONAL",
    prompt:
      "Black cloud piles up in the west. Your crew looks to you: shelter, or run before the wind for the far shore.",
    baseWeight: 0,
    cooldownTurns: 6,
    options: [
      {
        id: "SHELTER",
        label: "Pay for a safe harbour",
        summary: "Cost 15 Silver: -15 Silver, +3 Cohesion.",
        costSilver: 15,
        immediate: { silver: -15, cohesion: 3 }
      },
      {
        id: "RUN_BEFORE_WIND",
        label: "Run before the wind",
        summary: "-5 Karls, +30 Silver, +8 Renown.",
        immediate: { karls: -5, silver: 30, renown: 8 }
      },
      {
        id: "TURN_BACK",
        label: "Turn back empty-handed",
        summary: "-2 Cohesion.",
        immediate: { cohesion: -2 }
      }
    ]
  },
  {
    id: "DISCOVERY_TRADER",
    title: "A Foreign Trader",
    category: "ECONOMY",
    prompt:
      "A broad-beamed ship from the south hails you with a white shield on its mast.",
    baseWeight: 0,
    cooldownTurns: 6,
    options: [
      {
        id: "TRADE_FURS",
        label: "Trade stores for silver",
        summary: "-20 Food, +35 Silver, +1 Foreign Contact.",
        immediate: { food: -20, silver: 35, foreignContactDelta: 1 }
      },
      {
        id: "BUY_CAPTIVES",
        label: "Buy his captives",
        summary: "Cost 30 Silver: -30 Silver, +8 Thralls.",
        costSilver: 30,
        requiresNonChristian: true,
        immediate: { silver: -30, thralls: 8 }
      },
      {
        id: "HEAR_TALES",
        label: "Hear his tales",
        summary: "+6 Renown, +6 Research, +1 Foreign Contact.",
        immediate: { renown: 6, research: 6, foreignContactDelta: 1 }
      }
    ]
  }
];

const _dilemmaById: Record<string, DilemmaSpec> = {};
for (const spec of DILEMMA_CATALOG) {
  _dilemmaById[spec.id] = spec;
}
export const DILEMMA_BY_ID: Readonly<Record<string, DilemmaSpec>> = _dilemmaById;

export const DILEMMA_IDS: readonly string[] = DILEMMA_CATALOG.map(
  (spec) => spec.id
);

export const DISCOVERY_DILEMMA_IDS = [
  "DISCOVERY_RUMOURED_HOLD",
  "DISCOVERY_SHIPWRECK",
  "DISCOVERY_STORM",
  "DISCOVERY_TRADER"
] as const;
