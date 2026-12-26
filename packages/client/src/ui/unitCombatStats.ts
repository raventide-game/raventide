import type { RecruitableRegimentKind } from "@raventide/engine";

export interface UnitCombatStats {
  readonly meleeAttack: number;
  readonly rangedAttack: number;
  readonly defense: number;
  readonly armor: number;
  readonly pierce: number;
  readonly charge: number;
  readonly antiMounted: number;
  readonly morale: number;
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
    pierce: 22,
    charge: 0,
    antiMounted: 0,
    morale: 76,
    role: "Core Norse infantry",
    strengths: "Fast to muster at any Hold; balanced stats; 0 upkeep",
    weaknesses: "Outclassed by evolved heavy infantry"
  },
  SPEARMEN: {
    meleeAttack: 42,
    rangedAttack: 0,
    defense: 58,
    armor: 36,
    pierce: 24,
    charge: 0,
    antiMounted: 35,
    morale: 79,
    role: "Cheap anti-cavalry shield line",
    strengths: "Bonus vs. Mounted (+35%); negates cavalry charges when braced",
    weaknesses: "Low attack; no ranged attack"
  },
  SHIELDMAIDENS: {
    meleeAttack: 56,
    rangedAttack: 0,
    defense: 68,
    armor: 44,
    pierce: 30,
    charge: 8,
    antiMounted: 35,
    morale: 86,
    role: "Agile defensive shieldwall",
    strengths: "Strong defense, morale, anti-cavalry brace (+35%), and swift march",
    weaknesses: "Costs iron and silver upkeep; no ranged attack"
  },
  VALKYRIE_GUARD: {
    meleeAttack: 66,
    rangedAttack: 0,
    defense: 80,
    armor: 58,
    pierce: 42,
    charge: 12,
    antiMounted: 40,
    morale: 94,
    role: "Apex anti-large shield anvil",
    strengths: "Highest defense (80) and anti-cavalry (+40%); unyielding morale",
    weaknesses: "High silver upkeep and 2.5-turn muster time"
  },
  AXEMEN: {
    meleeAttack: 64,
    rangedAttack: 0,
    defense: 44,
    armor: 38,
    pierce: 48,
    charge: 12,
    antiMounted: 0,
    morale: 81,
    role: "Armor-piercing shock infantry",
    strengths: "High armor pierce (48) cuts through Huskarls and heavy shields",
    weaknesses: "Moderate defense; vulnerable to arrows"
  },
  HUSKARLS: {
    meleeAttack: 80,
    rangedAttack: 0,
    defense: 68,
    armor: 72,
    pierce: 52,
    charge: 10,
    antiMounted: 10,
    morale: 92,
    role: "Elite heavy anti-infantry juggernaut",
    strengths: "Heaviest armor (72), crushing attack (80) & pierce (52), stalwart morale",
    weaknesses: "Slower march than light infantry; high silver upkeep"
  },
  BERSERKERS: {
    meleeAttack: 88,
    rangedAttack: 0,
    defense: 44,
    armor: 28,
    pierce: 58,
    charge: 30,
    antiMounted: 0,
    morale: 96,
    role: "Frenzied armor-shredding shock troop",
    strengths: "Frenzy (+15% melee atk & 20% melee ward while >50% morale); highest pierce",
    weaknesses: "Light armor; vulnerable to focused archery"
  },
  ARCHERS: {
    meleeAttack: 20,
    rangedAttack: 52,
    defense: 18,
    armor: 12,
    pierce: 48,
    charge: 0,
    antiMounted: 0,
    morale: 70,
    role: "Ranged support",
    strengths: "Long range; arrows pierce armor; quick to muster; 0 upkeep",
    weaknesses: "Very weak in melee; limited arrows"
  },
  HUNTERS: {
    meleeAttack: 28,
    rangedAttack: 68,
    defense: 26,
    armor: 22,
    pierce: 44,
    charge: 0,
    antiMounted: 0,
    morale: 78,
    role: "Elite longbow marksmen",
    strengths: "Longest range (8 cells), 20 arrows, high ranged power, +1 vision",
    weaknesses: "Vulnerable if caught by cavalry or ambushers"
  },
  OUTRIDERS: {
    meleeAttack: 46,
    rangedAttack: 42,
    defense: 38,
    armor: 26,
    pierce: 28,
    charge: 18,
    antiMounted: 0,
    morale: 76,
    role: "Mounted skirmish cavalry",
    strengths: "Very fast campaign & battle speed; bows plus mounted charge",
    weaknesses: "Light armor; vulnerable to braced spears"
  },
  HEAVY_CAVALRY: {
    meleeAttack: 72,
    rangedAttack: 0,
    defense: 58,
    armor: 56,
    pierce: 46,
    charge: 32,
    antiMounted: 0,
    morale: 86,
    role: "Armored shock cavalry",
    strengths: "Crushing cycle-charge (+32%), fast flanking, heavy mail armor",
    weaknesses: "Countered by braced Spearmen and Shieldmaidens; high upkeep"
  },
  SLEIPNIR_RIDERS: {
    meleeAttack: 86,
    rangedAttack: 0,
    defense: 66,
    armor: 64,
    pierce: 56,
    charge: 42,
    antiMounted: 0,
    morale: 93,
    role: "Apex heavy shock lancers",
    strengths: "Fastest shock unit; devastating cycle-charge (+42%) and armor pierce",
    weaknesses: "3-turn muster; highest cost and upkeep; fear braced spears"
  },
  SCOUTS: {
    meleeAttack: 30,
    rangedAttack: 30,
    defense: 28,
    armor: 16,
    pierce: 30,
    charge: 0,
    antiMounted: 0,
    morale: 72,
    role: "Scouting and skirmishing",
    strengths: "Fastest muster (0.25t); +2 vision; detects hidden ambushers; 0 upkeep",
    weaknesses: "Weak armor; small regiment"
  },
  SHIP_CREW: {
    meleeAttack: 52,
    rangedAttack: 0,
    defense: 48,
    armor: 34,
    pierce: 26,
    charge: 5,
    antiMounted: 0,
    morale: 79,
    role: "Voyage crew and coastal infantry",
    strengths: "No river-crossing penalty; +15% Coast combat; lowers voyage loss risk",
    weaknesses: "No ranged attack; smaller regiment"
  },
  DRAKKAR_MARINES: {
    meleeAttack: 68,
    rangedAttack: 0,
    defense: 58,
    armor: 48,
    pierce: 42,
    charge: 15,
    antiMounted: 0,
    morale: 88,
    role: "Elite sea-raiders and amphibious veterans",
    strengths: "No river penalty; +15% Coast combat; doubles voyage safety bonus",
    weaknesses: "Requires Great Longship Yard; no ranged attack"
  }
};
