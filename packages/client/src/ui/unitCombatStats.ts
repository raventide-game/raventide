import type { RecruitableRegimentKind } from "@raventide/engine";

export interface UnitCombatStats {
  readonly meleeAttack: number;
  readonly rangedAttack: number;
  readonly defense: number;
  readonly armor: number;
  readonly role: string;
  readonly strengths: string;
  readonly weaknesses: string;
}

/** Numbers mirror `archetype_stats` in sim-wasm; r10-settlement-ui.test.ts fails on drift. */
export const UNIT_COMBAT_STATS: Readonly<Record<RecruitableRegimentKind, UnitCombatStats>> = {
  HIRD_WARRIORS: {
    meleeAttack: 50,
    rangedAttack: 0,
    defense: 46,
    armor: 32,
    role: "Core Norse infantry",
    strengths: "Fast to muster at any Hold; balanced stats",
    weaknesses: "Outclassed by evolved heavy infantry"
  },
  SPEARMEN: {
    meleeAttack: 42,
    rangedAttack: 0,
    defense: 58,
    armor: 36,
    role: "Cheap anti-cavalry shield line",
    strengths: "High defense; braces strongly against mounted charges",
    weaknesses: "Low attack; no ranged attack"
  },
  SHIELDMAIDENS: {
    meleeAttack: 56,
    rangedAttack: 0,
    defense: 68,
    armor: 44,
    role: "Agile defensive shieldwall",
    strengths: "Strong defense, morale, anti-cavalry brace, and swift march",
    weaknesses: "Costs iron and silver upkeep; no ranged attack"
  },
  VALKYRIE_GUARD: {
    meleeAttack: 72,
    rangedAttack: 0,
    defense: 80,
    armor: 58,
    role: "Apex elite shield-and-spear vanguard",
    strengths: "Highest defense and anti-cavalry; unyielding morale",
    weaknesses: "High silver upkeep and 2.5-turn muster time"
  },
  AXEMEN: {
    meleeAttack: 64,
    rangedAttack: 0,
    defense: 44,
    armor: 38,
    role: "Armor-piercing shock infantry",
    strengths: "High armor pierce cuts through Huskarls and heavy shields",
    weaknesses: "Moderate defense; vulnerable to arrows"
  },
  HUSKARLS: {
    meleeAttack: 74,
    rangedAttack: 0,
    defense: 72,
    armor: 66,
    role: "Elite heavy infantry",
    strengths: "Heaviest armor, high attack/defense, stalwart morale",
    weaknesses: "Slow march and battle speed; tires quickly"
  },
  BERSERKERS: {
    meleeAttack: 88,
    rangedAttack: 0,
    defense: 36,
    armor: 24,
    role: "Ferocious armor-shredding shock troop",
    strengths: "Highest melee attack, huge pierce, devastating charge, fearless",
    weaknesses: "Light armor and low defense; vulnerable to archers"
  },
  ARCHERS: {
    meleeAttack: 20,
    rangedAttack: 52,
    defense: 18,
    armor: 12,
    role: "Ranged support",
    strengths: "Long range; arrows pierce armor; quick to muster",
    weaknesses: "Very weak in melee; limited arrows"
  },
  HUNTERS: {
    meleeAttack: 28,
    rangedAttack: 68,
    defense: 26,
    armor: 22,
    role: "Elite longbow marksmen",
    strengths: "Longest range (8 cells), high armor-piercing volleys, +1 vision",
    weaknesses: "Vulnerable if caught by cavalry or ambushers"
  },
  OUTRIDERS: {
    meleeAttack: 46,
    rangedAttack: 34,
    defense: 38,
    armor: 26,
    role: "Mounted skirmish cavalry",
    strengths: "Very fast campaign & battle speed; bows plus mounted charge",
    weaknesses: "Light armor; vulnerable to braced spears"
  },
  HEAVY_CAVALRY: {
    meleeAttack: 72,
    rangedAttack: 0,
    defense: 58,
    armor: 56,
    role: "Armored shock cavalry",
    strengths: "Crushing mounted charge, fast flanking, heavy mail armor",
    weaknesses: "Countered by Spearmen and Shieldmaidens; high upkeep"
  },
  SLEIPNIR_RIDERS: {
    meleeAttack: 86,
    rangedAttack: 0,
    defense: 66,
    armor: 64,
    role: "Apex heavy shock lancers",
    strengths: "Fastest shock unit; devastating charge and armor penetration",
    weaknesses: "3-turn muster; highest cost and upkeep; fear braced spears"
  },
  SCOUTS: {
    meleeAttack: 30,
    rangedAttack: 30,
    defense: 28,
    armor: 16,
    role: "Scouting and skirmishing",
    strengths: "Fastest muster (0.25t); +2 vision; detects hidden ambushers",
    weaknesses: "Weak armor; small regiment"
  },
  SHIP_CREW: {
    meleeAttack: 52,
    rangedAttack: 0,
    defense: 48,
    armor: 34,
    role: "Voyage crew and coastal infantry",
    strengths: "Solid line fighter; lowers overseas voyage loss risk",
    weaknesses: "No ranged attack; smaller regiment"
  },
  DRAKKAR_MARINES: {
    meleeAttack: 68,
    rangedAttack: 0,
    defense: 58,
    armor: 48,
    role: "Elite sea-raiders and boarding veterans",
    strengths: "Strong melee shock & armor; doubles voyage safety bonus",
    weaknesses: "Requires Great Longship Yard; no ranged attack"
  }
};
