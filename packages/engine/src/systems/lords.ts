import type { RegimentKind } from "./regimentSpecs.js";
import { REGIMENT_SPECS } from "./regimentSpecs.js";

export const LORD_ARCHETYPES = [
  "WARLORD",
  "SHIELDMAIDEN_CAPTAIN",
  "SEIDR_SKALD",
  "RAIDER_CAPTAIN"
] as const;

export type LordArchetype = (typeof LORD_ARCHETYPES)[number];

export const LORD_SKILL_LINES = ["BLUE", "RED", "YELLOW"] as const;
export type LordSkillLine = (typeof LORD_SKILL_LINES)[number];

export const LORD_SKILL_LINE_META: Readonly<
  Record<LordSkillLine, { readonly label: string; readonly subtitle: string }>
> = {
  BLUE: {
    label: "Campaign & Logistics",
    subtitle: "March speed, muster capacity, upkeep, and replenishment"
  },
  RED: {
    label: "Army Mastery",
    subtitle: "Direct combat strength for shield lines, bows, cavalry, and veterans"
  },
  YELLOW: {
    label: "Martial & Command",
    subtitle: "Lord aura, war cries, wall-breaking, and unyielding leadership"
  }
};

export const LORD_SKILL_IDS = [
  // Blue line (Campaign & Logistics)
  "BLUE_ROUTE_MARCHER",
  "BLUE_MUSTER_MASTER",
  "BLUE_QUARTERMASTER",
  "BLUE_FIELD_MEDIC",
  "BLUE_EAGLE_EYES",
  // Red line (Army Buffs)
  "RED_SHIELDWALL",
  "RED_FLETCHERS",
  "RED_HORSE_LORDS",
  "RED_WAR_DRUMS",
  "RED_VETERAN_DRILL",
  // Yellow line (Martial & Command)
  "YELLOW_IRON_SINEW",
  "YELLOW_WAR_CRY",
  "YELLOW_SIEGE_BREAKER",
  "YELLOW_UNDYING_WILL",
  "YELLOW_CHAMPION"
] as const;

export type LordSkillId = (typeof LORD_SKILL_IDS)[number];

export interface LordSkillSpec {
  readonly id: LordSkillId;
  readonly line: LordSkillLine;
  readonly tier: 1 | 2 | 3;
  readonly maxRank: 1 | 2 | 3;
  readonly requiredLinePoints: number;
  readonly label: string;
  readonly summary: string;
  readonly perRankDescription: string;
}

export const LORD_SKILL_SPECS: Readonly<Record<LordSkillId, LordSkillSpec>> = {
  // === BLUE LINE ===
  BLUE_ROUTE_MARCHER: {
    id: "BLUE_ROUTE_MARCHER",
    line: "BLUE",
    tier: 1,
    maxRank: 3,
    requiredLinePoints: 0,
    label: "Route Marcher",
    summary: "Swift marches across fjords and highlands",
    perRankDescription: "+0.5 campaign MP per rank (+1.5 max)"
  },
  BLUE_MUSTER_MASTER: {
    id: "BLUE_MUSTER_MASTER",
    line: "BLUE",
    tier: 1,
    maxRank: 2,
    requiredLinePoints: 0,
    label: "Muster Master",
    summary: "Faster army recruitment near friendly holds",
    perRankDescription: "+0.25 turn recruitment speed per rank (+0.5t/turn max)"
  },
  BLUE_QUARTERMASTER: {
    id: "BLUE_QUARTERMASTER",
    line: "BLUE",
    tier: 2,
    maxRank: 3,
    requiredLinePoints: 2,
    label: "Quartermaster",
    summary: "Lean supply lines and cheaper levies",
    perRankDescription: "-10% army upkeep & -6% silver recruit cost per rank"
  },
  BLUE_FIELD_MEDIC: {
    id: "BLUE_FIELD_MEDIC",
    line: "BLUE",
    tier: 2,
    maxRank: 3,
    requiredLinePoints: 2,
    label: "Healer's Mead",
    summary: "Rapid recovery and hardened winter camps",
    perRankDescription: "+6% casualty replenishment & -25% winter attrition per rank"
  },
  BLUE_EAGLE_EYES: {
    id: "BLUE_EAGLE_EYES",
    line: "BLUE",
    tier: 3,
    maxRank: 2,
    requiredLinePoints: 4,
    label: "Raven's Sight",
    summary: "Capstone: campaign dominance, lean logistics, and rich plunder",
    perRankDescription: "+1 vision, +20% raid/voyage loot, -10% upkeep & +5% replenishment per rank"
  },

  // === RED LINE ===
  RED_SHIELDWALL: {
    id: "RED_SHIELDWALL",
    line: "RED",
    tier: 1,
    maxRank: 3,
    requiredLinePoints: 0,
    label: "Shield-Wall Masters",
    summary: "Disciplined infantry & seafarer formations",
    perRankDescription: "+6% melee defense & +4% attack for Shield Line, Heavy Infantry & Seafarers per rank"
  },
  RED_FLETCHERS: {
    id: "RED_FLETCHERS",
    line: "RED",
    tier: 1,
    maxRank: 3,
    requiredLinePoints: 0,
    label: "Eagle-Eyed Archers",
    summary: "Deadlier volleys from bows, scouts, and outriders",
    perRankDescription: "+8% ranged attack for Archers, Longbowmen, Scouts & Outriders per rank"
  },
  RED_HORSE_LORDS: {
    id: "RED_HORSE_LORDS",
    line: "RED",
    tier: 1,
    maxRank: 3,
    requiredLinePoints: 0,
    label: "Thunder of Hooves",
    summary: "Devastating mounted charges and speed",
    perRankDescription: "+8% melee attack, +6% charge & +5% battle speed for Mounted units per rank"
  },
  RED_WAR_DRUMS: {
    id: "RED_WAR_DRUMS",
    line: "RED",
    tier: 2,
    maxRank: 3,
    requiredLinePoints: 2,
    label: "War Drums of Valhalla",
    summary: "Inspiring cadence for every warrior in the host",
    perRankDescription: "+5% melee attack & +400 morale for all regiments per rank"
  },
  RED_VETERAN_DRILL: {
    id: "RED_VETERAN_DRILL",
    line: "RED",
    tier: 3,
    maxRank: 2,
    requiredLinePoints: 4,
    label: "Master of the Hird",
    summary: "Capstone: passive campaign drills & veteran combat mastery",
    perRankDescription: "+10 passive XP/turn, +10% battle XP & +8% MA/MD/Ranged for Rank 3+ Veterans per rank"
  },

  // === YELLOW LINE ===
  YELLOW_IRON_SINEW: {
    id: "YELLOW_IRON_SINEW",
    line: "YELLOW",
    tier: 1,
    maxRank: 3,
    requiredLinePoints: 0,
    label: "Iron Sinew",
    summary: "The Lord fights at the vanguard and grows swiftly in renown",
    perRankDescription: "+8% attack & +8% defense for the Lord's vanguard regiment & +10% Lord XP per rank"
  },
  YELLOW_WAR_CRY: {
    id: "YELLOW_WAR_CRY",
    line: "YELLOW",
    tier: 1,
    maxRank: 3,
    requiredLinePoints: 0,
    label: "Fierce War Cry",
    summary: "Shattering opening clash",
    perRankDescription: "+6% charge impact & +3% melee attack for all regiments per rank"
  },
  YELLOW_SIEGE_BREAKER: {
    id: "YELLOW_SIEGE_BREAKER",
    line: "YELLOW",
    tier: 2,
    maxRank: 2,
    requiredLinePoints: 2,
    label: "Wall-Breaker",
    summary: "Ruthless siege assaults and hold plunder",
    perRankDescription: "-10% enemy fortification bonus in assaults & +15% raid loot per rank"
  },
  YELLOW_UNDYING_WILL: {
    id: "YELLOW_UNDYING_WILL",
    line: "YELLOW",
    tier: 2,
    maxRank: 2,
    requiredLinePoints: 2,
    label: "Undying Will",
    summary: "Steadfast host that refuses to break",
    perRankDescription: "+500 morale & -3% casualties taken for all regiments per rank"
  },
  YELLOW_CHAMPION: {
    id: "YELLOW_CHAMPION",
    line: "YELLOW",
    tier: 3,
    maxRank: 1,
    requiredLinePoints: 4,
    label: "Chosen of Tyr",
    summary: "Capstone: mythic personal prowess and inspiring command aura",
    perRankDescription: "+6% attack, +6% defense & +600 morale army-wide, plus +15% attack/defense for Vanguard"
  }
};

export interface LordArchetypeSpec {
  readonly id: LordArchetype;
  readonly title: string;
  readonly role: string;
  readonly traitName: string;
  readonly traitSummary: string;
  readonly baseMpBonus: number;
  readonly baseVisionBonus: number;
  readonly retinueKind: RegimentKind;
  readonly defaultNames: readonly string[];
}

export const LORD_ARCHETYPE_SPECS: Readonly<Record<LordArchetype, LordArchetypeSpec>> = {
  WARLORD: {
    id: "WARLORD",
    title: "Jarl Warlord",
    role: "Frontline Commander",
    traitName: "Born Commander",
    traitSummary: "+6% army melee attack & +4% melee defense",
    baseMpBonus: 0,
    baseVisionBonus: 0,
    retinueKind: "HIRD_WARRIORS",
    defaultNames: ["Jarl Halfdan", "Jarl Sigurd", "Jarl Gunnar", "Jarl Harald", "Jarl Ulf"]
  },
  SHIELDMAIDEN_CAPTAIN: {
    id: "SHIELDMAIDEN_CAPTAIN",
    title: "Shield-Valkyrie",
    role: "Defensive Tactician",
    traitName: "Oath-Shield",
    traitSummary: "+8% army melee defense & +6% casualty replenishment",
    baseMpBonus: 0,
    baseVisionBonus: 0,
    retinueKind: "SPEARMEN",
    defaultNames: ["Lagertha", "Brynhild", "Astrid Shield-Bearer", "Freydis", "Sigrun"]
  },
  SEIDR_SKALD: {
    id: "SEIDR_SKALD",
    title: "Seidr-Skald",
    role: "Lore & Morale Master",
    traitName: "Runic Inspiration",
    traitSummary: "+800 army morale, +20% Lord XP & +10 unit training XP",
    baseMpBonus: 0,
    baseVisionBonus: 0,
    retinueKind: "HIRD_WARRIORS",
    defaultNames: ["Volva Thora", "Skald Egil", "Runemaster Hrafn", "Yrsa the Seer", "Bragi"]
  },
  RAIDER_CAPTAIN: {
    id: "RAIDER_CAPTAIN",
    title: "Sea-King Outrider",
    role: "Raiding & Mobility Master",
    traitName: "Swift Longships",
    traitSummary: "+0.5 campaign MP, +1 vision & +15% raid/voyage loot",
    baseMpBonus: 5,
    baseVisionBonus: 1,
    retinueKind: "SHIP_CREW",
    defaultNames: ["Ragnar Swift-Oar", "Ivar Storm-Crow", "Leif Far-Farer", "Torstein Red", "Sven"]
  }
};

export const MAX_LORD_LEVEL = 15;
export const LORD_RECRUIT_COST = {
  karls: 20,
  food: 30,
  silver: 120,
  iron: 10
} as const;

export const LORD_APPOINT_COST_SILVER = 80;

export const LORD_XP_AWARDS = {
  PASSIVE_TURN: 10,
  BATTLE_WIN: 80,
  BATTLE_LOSS_OR_DRAW: 40,
  SETTLEMENT_CAPTURE: 120,
  VILLAGE_OR_PILLAGE: 50,
  EXPEDITION_OR_VOYAGE: 60
} as const;

/** Cumulative XP needed to reach each level (index 0 = level 1). */
export const LORD_LEVEL_XP_THRESHOLDS: readonly number[] = [
  0,     // Lvl 1
  100,   // Lvl 2
  220,   // Lvl 3
  360,   // Lvl 4
  520,   // Lvl 5
  710,   // Lvl 6
  930,   // Lvl 7
  1180,  // Lvl 8
  1460,  // Lvl 9
  1780,  // Lvl 10
  2140,  // Lvl 11
  2540,  // Lvl 12
  2980,  // Lvl 13
  3460,  // Lvl 14
  4000   // Lvl 15
];

export const MAX_LORD_XP = 9_999;

export interface Commander {
  readonly id: string;
  readonly name: string;
  readonly archetype: LordArchetype;
  readonly level: number;
  readonly xp: number;
  readonly skillPoints: number;
  readonly skills: Readonly<Partial<Record<LordSkillId, number>>>;
  readonly bonusMp: number;
  readonly bonusVision: number;
}

export function getLordSkillRank(lord: Pick<Commander, "skills"> | undefined, skillId: LordSkillId): number {
  if (!lord?.skills) return 0;
  return lord.skills[skillId] ?? 0;
}

export function getLordLinePoints(lord: Pick<Commander, "skills">, line: LordSkillLine): number {
  let total = 0;
  for (const id of LORD_SKILL_IDS) {
    if (LORD_SKILL_SPECS[id].line === line) {
      total += lord.skills[id] ?? 0;
    }
  }
  return total;
}

export function getLordTotalSpentPoints(lord: Pick<Commander, "skills">): number {
  let total = 0;
  for (const id of LORD_SKILL_IDS) {
    total += lord.skills[id] ?? 0;
  }
  return total;
}

export function computeLordDerivedStats(
  archetype: LordArchetype,
  skills: Readonly<Partial<Record<LordSkillId, number>>>
): { readonly bonusMp: number; readonly bonusVision: number } {
  const arch = LORD_ARCHETYPE_SPECS[archetype];
  const bonusMp = arch.baseMpBonus + (skills.BLUE_ROUTE_MARCHER ?? 0) * 5;
  const bonusVision = arch.baseVisionBonus + (skills.BLUE_EAGLE_EYES ?? 0);
  return { bonusMp, bonusVision };
}

export function createLord(
  id: string,
  name: string,
  archetype: LordArchetype = "WARLORD"
): Commander {
  const derived = computeLordDerivedStats(archetype, {});
  return {
    id,
    name,
    archetype,
    level: 1,
    xp: 0,
    skillPoints: 1,
    skills: {},
    bonusMp: derived.bonusMp,
    bonusVision: derived.bonusVision
  };
}

export function getLordLevelForXp(xp: number): number {
  let level = 1;
  for (let i = 1; i < LORD_LEVEL_XP_THRESHOLDS.length; i++) {
    if (xp >= LORD_LEVEL_XP_THRESHOLDS[i]!) {
      level = i + 1;
    }
  }
  return Math.min(MAX_LORD_LEVEL, level);
}

export function describeLordXpProgress(lord: Pick<Commander, "level" | "xp">): {
  readonly level: number;
  readonly current: number;
  readonly needed: number;
  readonly atMax: boolean;
} {
  if (lord.level >= MAX_LORD_LEVEL) {
    return { level: MAX_LORD_LEVEL, current: 0, needed: 0, atMax: true };
  }
  const floor = LORD_LEVEL_XP_THRESHOLDS[lord.level - 1] ?? 0;
  const next = LORD_LEVEL_XP_THRESHOLDS[lord.level] ?? floor + 100;
  return {
    level: lord.level,
    current: Math.max(0, lord.xp - floor),
    needed: Math.max(1, next - floor),
    atMax: false
  };
}

export function awardLordXp(
  lord: Commander,
  rawXp: number
): { readonly lord: Commander; readonly levelsGained: number } {
  if (rawXp <= 0) return { lord, levelsGained: 0 };
  const xpBonusPct =
    (lord.archetype === "SEIDR_SKALD" ? 20 : 0) +
    getLordSkillRank(lord, "YELLOW_IRON_SINEW") * 10;
  const scaled = Math.max(1, Math.floor((rawXp * (100 + xpBonusPct)) / 100));
  const nextXp = Math.min(MAX_LORD_XP, lord.xp + scaled);
  const nextLevel = Math.max(lord.level, getLordLevelForXp(nextXp));
  const levelsGained = nextLevel - lord.level;
  return {
    lord: {
      ...lord,
      xp: nextXp,
      level: nextLevel,
      skillPoints: lord.skillPoints + levelsGained
    },
    levelsGained
  };
}

export function getLordSkillUnlockBlock(lord: Commander, skillId: LordSkillId): string | null {
  if (!Object.hasOwn(LORD_SKILL_SPECS, skillId)) {
    return `Unknown Lord skill: ${String(skillId)}`;
  }
  const spec = LORD_SKILL_SPECS[skillId];
  const currentRank = getLordSkillRank(lord, skillId);
  if (currentRank >= spec.maxRank) {
    return `${spec.label} is already at max rank (${spec.maxRank}/${spec.maxRank})`;
  }
  if (lord.skillPoints < 1) {
    return `${lord.name} has no unspent skill points`;
  }
  const linePts = getLordLinePoints(lord, spec.line);
  if (linePts < spec.requiredLinePoints) {
    return `${spec.label} requires ${spec.requiredLinePoints} points in ${LORD_SKILL_LINE_META[spec.line].label}`;
  }
  return null;
}

export function unlockLordSkill(lord: Commander, skillId: LordSkillId): Commander {
  const block = getLordSkillUnlockBlock(lord, skillId);
  if (block !== null) {
    throw new Error(block);
  }
  const nextSkills: Record<string, number> = { ...lord.skills };
  nextSkills[skillId] = (lord.skills[skillId] ?? 0) + 1;
  const derived = computeLordDerivedStats(lord.archetype, nextSkills);
  return {
    ...lord,
    skillPoints: lord.skillPoints - 1,
    skills: nextSkills as Readonly<Partial<Record<LordSkillId, number>>>,
    bonusMp: derived.bonusMp,
    bonusVision: derived.bonusVision
  };
}

// --- Derived Campaign & Combat Effects ---

export function computeLordRecruitQuarterTurnBonus(lord: Commander | undefined): number {
  return getLordSkillRank(lord, "BLUE_MUSTER_MASTER");
}

export function computeLordUpkeepDiscountPct(lord: Commander | undefined): number {
  return Math.min(
    50,
    getLordSkillRank(lord, "BLUE_QUARTERMASTER") * 10 + getLordSkillRank(lord, "BLUE_EAGLE_EYES") * 10
  );
}

export function computeLordRecruitSilverDiscountPct(lord: Commander | undefined): number {
  return Math.min(25, getLordSkillRank(lord, "BLUE_QUARTERMASTER") * 6);
}

export function computeLordReplenishmentBonusPct(lord: Commander | undefined): number {
  if (!lord) return 0;
  return (
    (lord.archetype === "SHIELDMAIDEN_CAPTAIN" ? 6 : 0) +
    getLordSkillRank(lord, "BLUE_FIELD_MEDIC") * 6 +
    getLordSkillRank(lord, "BLUE_EAGLE_EYES") * 5
  );
}

export function computeLordWinterAttritionReliefPct(lord: Commander | undefined): number {
  return Math.min(75, getLordSkillRank(lord, "BLUE_FIELD_MEDIC") * 25);
}

export function computeLordRaidLootBonusPct(lord: Commander | undefined): number {
  if (!lord) return 0;
  return (
    (lord.archetype === "RAIDER_CAPTAIN" ? 15 : 0) +
    getLordSkillRank(lord, "BLUE_EAGLE_EYES") * 20 +
    getLordSkillRank(lord, "YELLOW_SIEGE_BREAKER") * 15
  );
}

export function computeLordFortReductionPct(lord: Commander | undefined): number {
  return getLordSkillRank(lord, "YELLOW_SIEGE_BREAKER") * 10;
}

export function computeLordTrainingXpBonus(lord: Commander | undefined): number {
  if (!lord) return 0;
  return (
    (lord.archetype === "SEIDR_SKALD" ? 10 : 0) +
    getLordSkillRank(lord, "RED_VETERAN_DRILL") * 15
  );
}

/** Passive XP granted each turn to every regiment on campaign (even outside Training Yard / Field Drill). */
export function computeLordPassiveCampaignXp(lord: Commander | undefined): number {
  if (!lord) return 0;
  return (
    (lord.archetype === "SEIDR_SKALD" ? 10 : 0) +
    getLordSkillRank(lord, "RED_VETERAN_DRILL") * 10
  );
}

export function computeLordBattleXpBonusPct(lord: Commander | undefined): number {
  return getLordSkillRank(lord, "RED_VETERAN_DRILL") * 10;
}

export interface LordCombatBonusBundle {
  readonly attackBonusPct: number;
  readonly defenseBonusPct: number;
  readonly rangedBonusPct: number;
  readonly moraleBonusBp: number;
  readonly speedBonusPct: number;
  readonly chargeBonusPct: number;
  readonly casualtyReductionPct: number;
}

export function computeLordCombatBonuses(
  lord: Commander | undefined,
  kind: RegimentKind,
  isVanguard: boolean,
  regimentXp = 0
): LordCombatBonusBundle {
  if (!lord) {
    return {
      attackBonusPct: 0,
      defenseBonusPct: 0,
      rangedBonusPct: 0,
      moraleBonusBp: 0,
      speedBonusPct: 0,
      chargeBonusPct: 0,
      casualtyReductionPct: 0
    };
  }
  const spec = REGIMENT_SPECS[kind];
  let attackBonusPct = lord.archetype === "WARLORD" ? 6 : 0;
  let defenseBonusPct =
    (lord.archetype === "WARLORD" ? 4 : 0) +
    (lord.archetype === "SHIELDMAIDEN_CAPTAIN" ? 8 : 0);
  let rangedBonusPct = 0;
  let moraleBonusBp = lord.archetype === "SEIDR_SKALD" ? 800 : 0;
  let speedBonusPct = 0;
  let chargeBonusPct = 0;
  let casualtyReductionPct = 0;

  // Red line
  const shieldwallRank = getLordSkillRank(lord, "RED_SHIELDWALL");
  if (
    shieldwallRank > 0 &&
    (spec.family === "SHIELD_LINE" || spec.family === "HEAVY_INFANTRY" || spec.family === "SEAFARERS")
  ) {
    defenseBonusPct += shieldwallRank * 6;
    attackBonusPct += shieldwallRank * 4;
  }

  const fletchersRank = getLordSkillRank(lord, "RED_FLETCHERS");
  if (fletchersRank > 0 && (spec.family === "RANGED" || spec.family === "RECON" || kind === "OUTRIDERS")) {
    rangedBonusPct += fletchersRank * 8;
  }

  const horseRank = getLordSkillRank(lord, "RED_HORSE_LORDS");
  if (horseRank > 0 && spec.mounted) {
    attackBonusPct += horseRank * 8;
    chargeBonusPct += horseRank * 6;
    speedBonusPct += horseRank * 5;
  }

  const drumsRank = getLordSkillRank(lord, "RED_WAR_DRUMS");
  if (drumsRank > 0) {
    attackBonusPct += drumsRank * 5;
    moraleBonusBp += drumsRank * 400;
  }

  // Red capstone: Rank 3+ Veterans (xp >= 250) get +8% MA/MD/Ranged per rank
  const vetDrillRank = getLordSkillRank(lord, "RED_VETERAN_DRILL");
  if (vetDrillRank > 0 && regimentXp >= 250) {
    attackBonusPct += vetDrillRank * 8;
    defenseBonusPct += vetDrillRank * 8;
    rangedBonusPct += vetDrillRank * 8;
  }

  // Yellow line
  const sinewRank = getLordSkillRank(lord, "YELLOW_IRON_SINEW");
  if (sinewRank > 0 && isVanguard) {
    attackBonusPct += sinewRank * 8;
    defenseBonusPct += sinewRank * 8;
  }

  const warCryRank = getLordSkillRank(lord, "YELLOW_WAR_CRY");
  if (warCryRank > 0) {
    chargeBonusPct += warCryRank * 6;
    attackBonusPct += warCryRank * 3;
  }

  const willRank = getLordSkillRank(lord, "YELLOW_UNDYING_WILL");
  if (willRank > 0) {
    moraleBonusBp += willRank * 500;
    casualtyReductionPct += willRank * 3;
  }

  if (getLordSkillRank(lord, "YELLOW_CHAMPION") > 0) {
    attackBonusPct += 6;
    defenseBonusPct += 6;
    moraleBonusBp += 600;
    if (isVanguard) {
      attackBonusPct += 15;
      defenseBonusPct += 15;
    }
  }

  return {
    attackBonusPct: Math.min(100, attackBonusPct),
    defenseBonusPct: Math.min(100, defenseBonusPct),
    rangedBonusPct: Math.min(100, rangedBonusPct),
    moraleBonusBp: Math.min(4_000, moraleBonusBp),
    speedBonusPct: Math.min(60, speedBonusPct),
    chargeBonusPct: Math.min(60, chargeBonusPct),
    casualtyReductionPct: Math.min(30, casualtyReductionPct)
  };
}

export function pickLordDefaultName(archetype: LordArchetype, existingNames: ReadonlySet<string>): string {
  const pool = LORD_ARCHETYPE_SPECS[archetype].defaultNames;
  for (const name of pool) {
    if (!existingNames.has(name)) return name;
  }
  let n = 2;
  const base = pool[0]!;
  while (existingNames.has(`${base} ${n}`)) n += 1;
  return `${base} ${n}`;
}
