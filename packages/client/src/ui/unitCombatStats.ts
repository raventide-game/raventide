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

const HIRD = { meleeAttack: 50, rangedAttack: 0, defense: 46, armor: 32 } as const;

/** Numbers mirror `archetype_stats` in sim-wasm; r10-settlement-ui.test.ts fails on drift. */
export const UNIT_COMBAT_STATS: Readonly<Record<RecruitableRegimentKind, UnitCombatStats>> = {
  SPEARMEN: {
    meleeAttack: 42,
    rangedAttack: 0,
    defense: 58,
    armor: 36,
    role: "Cheap defensive line",
    strengths: "High defense for the price",
    weaknesses: "Low attack; no ranged attack"
  },
  ARCHERS: {
    meleeAttack: 20,
    rangedAttack: 52,
    defense: 18,
    armor: 12,
    role: "Ranged support",
    strengths: "Longest range; fast; arrows pierce armor",
    weaknesses: "Very weak in melee; limited arrows"
  },
  HUSKARLS: {
    meleeAttack: 70,
    rangedAttack: 0,
    defense: 68,
    armor: 62,
    role: "Elite heavy infantry",
    strengths: "Best attack, defense, armor and morale",
    weaknesses: "Slow; expensive; tires quickly"
  },
  SCOUTS: {
    meleeAttack: 30,
    rangedAttack: 30,
    defense: 28,
    armor: 16,
    role: "Scouting and skirmishing",
    strengths: "Fastest unit; sees farther and finds hidden enemies",
    weaknesses: "Weak armor; small regiment"
  },
  AXEMEN: {
    ...HIRD,
    role: "Line infantry",
    strengths: "Balanced attack and defense",
    weaknesses: "No ranged attack"
  },
  SHIP_CREW: {
    ...HIRD,
    role: "Voyage crew and line infantry",
    strengths: "Balanced in battle; lowers voyage loss risk",
    weaknesses: "No ranged attack; small regiment"
  }
};
