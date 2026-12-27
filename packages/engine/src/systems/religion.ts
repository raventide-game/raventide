export const NORSE_CULTS = ["NONE", "ODIN", "THOR", "FREYR"] as const;
export type NorseCultFocus = (typeof NORSE_CULTS)[number];

export const FAITH_PATHS = [
  "NORSE_TRADITIONAL",
  "CHRISTIAN",
  "RESIST_NORSE",
  "SYNCRETIC"
] as const;
export type FaithPath = (typeof FAITH_PATHS)[number];
export type ChosenFaithPath = Exclude<FaithPath, "NORSE_TRADITIONAL">;

export const CULT_SWITCH_COOLDOWN_TURNS = 12;
export const CHRISTIAN_ARRIVAL_TURN = 36;
export const CHRISTIAN_EARLY_CONTACT_TURN = 18;
export const CONVERSION_UNREST_TURNS = 12;
export const CONVERSION_COHESION_SHOCK = 10;
export const CONVERSION_UNREST_COHESION_PENALTY = 8;

export interface FactionReligionState {
  readonly cultFocus: NorseCultFocus;
  readonly cultSwitchCooldownUntilTurn: number;
  readonly christianArrivalTriggered: boolean;
  readonly christianArrivalTurn: number;
  readonly foreignContactCount: number;
  readonly faithPath: FaithPath;
  readonly faithChosenTurn: number;
  readonly religiousUnrestTurns: number;
  readonly christianStanding: number;
  readonly norseStanding: number;
}

export interface HasReligion {
  readonly religion: FactionReligionState;
}

export interface CultSpec {
  readonly id: NorseCultFocus;
  readonly label: string;
  readonly title: string;
  readonly description: string;
  readonly bonuses: readonly string[];
}

export interface FaithPathSpec {
  readonly id: FaithPath;
  readonly label: string;
  readonly subtitle: string;
  readonly description: string;
  readonly pros: readonly string[];
  readonly cons: readonly string[];
}

export interface FaithBuildingCheckResult {
  readonly allowed: boolean;
  readonly reason?: string;
}

export interface ChooseFaithPathResult {
  readonly religion: FactionReligionState;
  readonly cohesionShock: number;
}

export const CULT_SPECS: Readonly<Record<NorseCultFocus, CultSpec>> = {
  NONE: {
    id: "NONE",
    label: "Uncommitted",
    title: "No Patron Cult",
    description: "No patron god has been elevated above the ancestral hearth rites.",
    bonuses: []
  },
  ODIN: {
    id: "ODIN",
    label: "Cult of Odin",
    title: "The Allfather",
    description: "Runelore, battle-skaldic fame, and whispered raven-intelligence guide the realm.",
    bonuses: [
      "+10% scholar research",
      "+10% combat renown",
      "+2 XP/season training speed",
      "+15% espionage effectiveness"
    ]
  },
  THOR: {
    id: "THOR",
    label: "Cult of Thor",
    title: "The Thunderer",
    description: "Oak-fast palisades, fierce sea-crossings, and endurance against bitter frost.",
    bonuses: [
      "+8% hold fortification defense",
      "+4 naval movement points",
      "-20% winter field attrition"
    ]
  },
  FREYR: {
    id: "FREYR",
    label: "Cult of Freyr",
    title: "Lord of Harvest",
    description: "Abundant barley fields, thriving silver markets, and growing homesteads.",
    bonuses: [
      "+10% crop food output",
      "+8% silver trade",
      "+10 hold population cap"
    ]
  }
};

export const FAITH_PATH_SPECS: Readonly<Record<FaithPath, FaithPathSpec>> = {
  NORSE_TRADITIONAL: {
    id: "NORSE_TRADITIONAL",
    label: "Old Ways",
    subtitle: "Ancestral Norse Tradition",
    description: "The realm follows the traditional Norse gods while distant rumors of the White Christ remain unaddressed.",
    pros: [
      "Access to Norse patron cults (Odin, Thor, Freyr)",
      "Tier 1 Shrines and traditional Thrall economy available"
    ],
    cons: [
      "No Christian churches or abbey scholarship",
      "Tier 2 Great Hof remains locked until the realm takes a stand"
    ]
  },
  CHRISTIAN: {
    id: "CHRISTIAN",
    label: "Convert to Christianity",
    subtitle: "Cross & Cloister",
    description: "Accept baptism, welcome Latin clergy, and reshape the realm's laws and scholarship around the Church.",
    pros: [
      "Unlocks Stave Church & Monastery Abbey (CHURCH T1/T2, +1 Scholar per tier)",
      "+20% scholar research and +12% silver trade",
      "+25 Christian standing"
    ],
    cons: [
      "Forbids Norse cults, Shrines, new thralls, and Thrall Quarters",
      "Emancipates 20% of thralls per season into Karls; mid-season conversion frees only the remaining months of that season",
      "-10 immediate cohesion shock, 12 turns of -8 cohesion unrest, and -20 Norse standing"
    ]
  },
  RESIST_NORSE: {
    id: "RESIST_NORSE",
    label: "Resist & Fight Christianity",
    subtitle: "Defend the Old Gods",
    description: "Defy foreign missionaries, raise the Great Hof, and rally warriors and raiders under the ancestral banners.",
    pros: [
      "Unlocks Great Hof (SHRINE T2) while keeping Norse patron cults",
      "+15% combat renown, +15% raid silver plunder, and +5 XP/season training speed",
      "+10% thrall output bonus and +20 Norse standing"
    ],
    cons: [
      "Blocks Christian Churches",
      "-25 Christian standing and invites hostile Christian pressure"
    ]
  },
  SYNCRETIC: {
    id: "SYNCRETIC",
    label: "Freedom of Faith",
    subtitle: "Hammer & Cross Side by Side",
    description: "Permit both traditional blót rites and Christian chapels to coexist under the Thing's peace.",
    pros: [
      "Permits both Shrine (T1) and Stave Church (T1) alongside Norse cults",
      "+6 cohesion target with no conversion shock",
      "+6% silver trade, +10% scholar research, +8 Christian standing, and +8 Norse standing"
    ],
    cons: [
      "Blocks Tier 2 zealot edifices (Great Hof and Monastery Abbey)",
      "Lower military and scholarly peaks than single-faith paths"
    ]
  }
};

const CHOSEN_FAITH_PATHS: readonly ChosenFaithPath[] = [
  "CHRISTIAN",
  "RESIST_NORSE",
  "SYNCRETIC"
];

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isSafeInt(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value);
}

export function createInitialReligionState(): FactionReligionState {
  return {
    cultFocus: "NONE",
    cultSwitchCooldownUntilTurn: 0,
    christianArrivalTriggered: false,
    christianArrivalTurn: 0,
    foreignContactCount: 0,
    faithPath: "NORSE_TRADITIONAL",
    faithChosenTurn: 0,
    religiousUnrestTurns: 0,
    christianStanding: 0,
    norseStanding: 0
  };
}

export function clampStanding(val: number): number {
  return Math.max(-100, Math.min(100, val));
}

export function setCultFocusState(
  religion: FactionReligionState,
  cult: NorseCultFocus,
  currentTurn: number
): FactionReligionState {
  if (typeof cult !== "string" || !(NORSE_CULTS as readonly string[]).includes(cult)) {
    throw new Error(`Invalid Norse cult focus: ${String(cult)}`);
  }
  if (cult === "NONE") {
    throw new Error("Cult focus cannot be set to NONE; select ODIN, THOR, or FREYR");
  }
  if (religion.faithPath === "CHRISTIAN") {
    throw new Error("Christian realms cannot adopt a Norse cult focus");
  }
  if (religion.cultFocus === cult) {
    throw new Error(`Already devoted to ${CULT_SPECS[cult].label}`);
  }
  if (religion.cultFocus !== "NONE" && currentTurn < religion.cultSwitchCooldownUntilTurn) {
    const remaining = religion.cultSwitchCooldownUntilTurn - currentTurn;
    throw new Error(
      `Cult switch is on cooldown (${remaining} ${remaining === 1 ? "turn" : "turns"} remaining)`
    );
  }

  return {
    ...religion,
    cultFocus: cult,
    cultSwitchCooldownUntilTurn: currentTurn + CULT_SWITCH_COOLDOWN_TURNS
  };
}

export function chooseFaithPathState(
  religion: FactionReligionState,
  path: ChosenFaithPath,
  currentTurn: number
): ChooseFaithPathResult {
  if (typeof path !== "string" || !(CHOSEN_FAITH_PATHS as readonly string[]).includes(path)) {
    throw new Error(`Invalid faith path: ${String(path)}`);
  }
  if (!religion.christianArrivalTriggered) {
    throw new Error("Christian Arrival has not yet reached your realm");
  }
  if (religion.faithPath !== "NORSE_TRADITIONAL") {
    throw new Error("Faith path has already been chosen");
  }

  if (path === "CHRISTIAN") {
    return {
      religion: {
        ...religion,
        cultFocus: "NONE",
        cultSwitchCooldownUntilTurn: 0,
        faithPath: "CHRISTIAN",
        faithChosenTurn: currentTurn,
        religiousUnrestTurns: CONVERSION_UNREST_TURNS,
        christianStanding: clampStanding(religion.christianStanding + 25),
        norseStanding: clampStanding(religion.norseStanding - 20)
      },
      cohesionShock: CONVERSION_COHESION_SHOCK
    };
  }

  if (path === "RESIST_NORSE") {
    return {
      religion: {
        ...religion,
        faithPath: "RESIST_NORSE",
        faithChosenTurn: currentTurn,
        christianStanding: clampStanding(religion.christianStanding - 25),
        norseStanding: clampStanding(religion.norseStanding + 20)
      },
      cohesionShock: 0
    };
  }

  return {
    religion: {
      ...religion,
      faithPath: "SYNCRETIC",
      faithChosenTurn: currentTurn,
      christianStanding: clampStanding(religion.christianStanding + 8),
      norseStanding: clampStanding(religion.norseStanding + 8)
    },
    cohesionShock: 0
  };
}

export function canBuildFaithBuilding(
  religion: FactionReligionState,
  kind: string,
  targetTier: number
): FaithBuildingCheckResult {
  if (kind === "CHURCH") {
    if (religion.faithPath === "CHRISTIAN") {
      return { allowed: true };
    }
    if (religion.faithPath === "SYNCRETIC") {
      if (targetTier > 1) {
        return {
          allowed: false,
          reason:
            "Freedom of Faith permits Tier 1 Stave Churches only; Monastery Abbeys require full conversion to Christianity"
        };
      }
      return { allowed: true };
    }
    if (religion.faithPath === "RESIST_NORSE") {
      return {
        allowed: false,
        reason: "Realms resisting Christianity cannot construct Christian churches"
      };
    }
    return {
      allowed: false,
      reason: "Constructing a church requires converting to Christianity or adopting Freedom of Faith"
    };
  }

  if (kind === "SHRINE") {
    if (religion.faithPath === "CHRISTIAN") {
      return {
        allowed: false,
        reason: "Christian realms cannot construct Norse shrines"
      };
    }
    if (religion.faithPath === "RESIST_NORSE") {
      return { allowed: true };
    }
    if (targetTier > 1) {
      if (religion.faithPath === "SYNCRETIC") {
        return {
          allowed: false,
          reason:
            "Freedom of Faith permits Tier 1 Shrines only; the Great Hof requires resisting Christianity"
        };
      }
      return {
        allowed: false,
        reason: "The Great Hof (Tier 2 Shrine) requires choosing to Resist & Fight Christianity"
      };
    }
    return { allowed: true };
  }

  if (kind === "THRALL_QUARTERS" || kind === "HOUSES") {
    if (religion.faithPath === "CHRISTIAN") {
      return {
        allowed: false,
        reason:
          kind === "HOUSES"
            ? "Christian doctrine forbids new Thrall Huts"
            : "Christian doctrine forbids new Thrall Quarters"
      };
    }
    return { allowed: true };
  }

  return { allowed: true };
}

export function shouldTriggerChristianArrival(
  religion: FactionReligionState,
  nextTurn: number
): boolean {
  return (
    !religion.christianArrivalTriggered &&
    (nextTurn >= CHRISTIAN_ARRIVAL_TURN ||
      (nextTurn >= CHRISTIAN_EARLY_CONTACT_TURN && religion.foreignContactCount >= 1))
  );
}

export function computeThrallEmancipationCount(
  religion: FactionReligionState,
  thralls: number
): number {
  if (religion.faithPath !== "CHRISTIAN" || thralls <= 0) {
    return 0;
  }
  return Math.floor((thralls * 20) / 100);
}

export function computeReligionResearchBonusPct(religion: FactionReligionState): number {
  let bonus = 0;
  if (religion.cultFocus === "ODIN") bonus += 10;
  if (religion.faithPath === "CHRISTIAN") bonus += 20;
  else if (religion.faithPath === "SYNCRETIC") bonus += 10;
  return bonus;
}

export function computeReligionNavalMpBonus(religion: FactionReligionState): number {
  return religion.cultFocus === "THOR" ? 4 : 0;
}

export function computeReligionTrainingSpeedBonus(religion: FactionReligionState): number {
  let bonus = 0;
  if (religion.cultFocus === "ODIN") bonus += 2;
  if (religion.faithPath === "RESIST_NORSE") bonus += 5;
  return bonus;
}

export function computeReligionCombatRenownBonusPct(religion: FactionReligionState): number {
  let bonus = 0;
  if (religion.cultFocus === "ODIN") bonus += 10;
  if (religion.faithPath === "RESIST_NORSE") bonus += 15;
  return bonus;
}

export function computeReligionRaidLootBonusPct(religion: FactionReligionState): number {
  return religion.faithPath === "RESIST_NORSE" ? 15 : 0;
}

export function computeReligionDefenseBonusPct(religion: FactionReligionState): number {
  return religion.cultFocus === "THOR" ? 8 : 0;
}

export function computeReligionCropBonusPct(religion: FactionReligionState): number {
  return religion.cultFocus === "FREYR" ? 10 : 0;
}

export function computeReligionTradeSilverBonusPct(religion: FactionReligionState): number {
  let bonus = 0;
  if (religion.cultFocus === "FREYR") bonus += 8;
  if (religion.faithPath === "CHRISTIAN") bonus += 12;
  else if (religion.faithPath === "SYNCRETIC") bonus += 6;
  return bonus;
}

export function computeReligionPopCapBonus(religion: FactionReligionState): number {
  return religion.cultFocus === "FREYR" ? 10 : 0;
}

export function computeReligionThrallOutputBonusPct(religion: FactionReligionState): number {
  return religion.faithPath === "RESIST_NORSE" ? 10 : 0;
}

export function computeReligionCohesionBonus(religion: FactionReligionState): number {
  let bonus = religion.faithPath === "SYNCRETIC" ? 6 : 0;
  if (religion.religiousUnrestTurns > 0) {
    bonus -= CONVERSION_UNREST_COHESION_PENALTY;
  }
  return bonus;
}

export function computeReligionWinterAttritionScalePct(religion: FactionReligionState): number {
  return religion.cultFocus === "THOR" ? 80 : 100;
}

export function computeReligionSpyBonusPct(religion: FactionReligionState): number {
  return religion.cultFocus === "ODIN" ? 15 : 0;
}

export function isValidReligionState(
  value: unknown,
  currentTurn: number
): value is FactionReligionState {
  if (!isSafeInt(currentTurn) || currentTurn < 0) return false;
  if (!isPlainObject(value)) return false;

  const {
    cultFocus,
    cultSwitchCooldownUntilTurn,
    christianArrivalTriggered,
    christianArrivalTurn,
    foreignContactCount,
    faithPath,
    faithChosenTurn,
    religiousUnrestTurns,
    christianStanding,
    norseStanding
  } = value;

  if (typeof cultFocus !== "string" || !(NORSE_CULTS as readonly string[]).includes(cultFocus)) {
    return false;
  }
  if (!isSafeInt(cultSwitchCooldownUntilTurn) || cultSwitchCooldownUntilTurn < 0) {
    return false;
  }
  if (typeof christianArrivalTriggered !== "boolean") {
    return false;
  }
  if (!isSafeInt(christianArrivalTurn) || christianArrivalTurn < 0) {
    return false;
  }
  if (!isSafeInt(foreignContactCount) || foreignContactCount < 0) {
    return false;
  }
  if (typeof faithPath !== "string" || !(FAITH_PATHS as readonly string[]).includes(faithPath)) {
    return false;
  }
  if (!isSafeInt(faithChosenTurn) || faithChosenTurn < 0) {
    return false;
  }
  if (
    !isSafeInt(religiousUnrestTurns) ||
    religiousUnrestTurns < 0 ||
    religiousUnrestTurns > CONVERSION_UNREST_TURNS
  ) {
    return false;
  }
  if (!isSafeInt(christianStanding) || christianStanding < -100 || christianStanding > 100) {
    return false;
  }
  if (!isSafeInt(norseStanding) || norseStanding < -100 || norseStanding > 100) {
    return false;
  }

  if (!christianArrivalTriggered) {
    if (christianArrivalTurn !== 0 || faithPath !== "NORSE_TRADITIONAL") {
      return false;
    }
  } else if (christianArrivalTurn < 1 || christianArrivalTurn > currentTurn) {
    return false;
  }

  if (faithPath === "NORSE_TRADITIONAL") {
    if (faithChosenTurn !== 0) {
      return false;
    }
  } else if (
    faithChosenTurn <= 0 ||
    faithChosenTurn > currentTurn ||
    faithChosenTurn < christianArrivalTurn
  ) {
    return false;
  }

  if (faithPath === "CHRISTIAN" && cultFocus !== "NONE") {
    return false;
  }

  if (faithPath !== "CHRISTIAN" && religiousUnrestTurns !== 0) {
    return false;
  }

  if (cultFocus === "NONE") {
    if (cultSwitchCooldownUntilTurn !== 0) {
      return false;
    }
  } else if (
    cultSwitchCooldownUntilTurn < 1 ||
    cultSwitchCooldownUntilTurn > currentTurn + CULT_SWITCH_COOLDOWN_TURNS
  ) {
    return false;
  }

  return true;
}
