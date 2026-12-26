import { describe, expect, it } from "vitest";
import {
  BOARD_UNIT_STATS,
  BUILDING_KINDS,
  BUILDING_SPECS,
  computeRegimentCombatRating,
  getBuildingTrack,
  QUARTER_TURNS_PER_TURN,
  RECRUITABLE_REGIMENT_KINDS,
  REGIMENT_FAMILIES,
  REGIMENT_RECRUIT_SPECS,
  REGIMENT_SPECS,
  type Regiment,
  type RegimentKind
} from "../index.js";

function fullRegiment(kind: RegimentKind): Regiment {
  const spec = REGIMENT_SPECS[kind];
  return {
    id: `test-${kind}`,
    kind,
    count: spec.maxCount,
    maxCount: spec.maxCount,
    xp: 0,
    gearTier: 0,
    turnsSinceCombat: 0,
    peakRank: 1
  };
}

describe("Expanded unit roster, evolutions, and military buildings", () => {
  it("defines distinct unit families including shieldmaidens, heavy infantry, and mounted units", () => {
    expect(REGIMENT_FAMILIES).toContain("SHIELD_LINE");
    expect(REGIMENT_FAMILIES).toContain("HEAVY_INFANTRY");
    expect(REGIMENT_FAMILIES).toContain("RANGED");
    expect(REGIMENT_FAMILIES).toContain("MOUNTED");
    expect(REGIMENT_FAMILIES).toContain("RECON");
    expect(REGIMENT_FAMILIES).toContain("SEAFARERS");

    for (const kind of [
      "SPEARMEN",
      "SHIELDMAIDENS",
      "VALKYRIE_GUARD",
      "HIRD_WARRIORS",
      "AXEMEN",
      "HUSKARLS",
      "BERSERKERS",
      "ARCHERS",
      "HUNTERS",
      "OUTRIDERS",
      "HEAVY_CAVALRY",
      "SLEIPNIR_RIDERS",
      "SCOUTS",
      "SHIP_CREW",
      "DRAKKAR_MARINES"
    ] as const) {
      expect(REGIMENT_SPECS[kind]).toBeDefined();
      expect(BOARD_UNIT_STATS[kind]).toBeDefined();
      expect(RECRUITABLE_REGIMENT_KINDS).toContain(kind);
    }
  });

  it("enforces fast fractional recruitment (many < 1 turn) and caps max recruit time at 3 turns", () => {
    expect(QUARTER_TURNS_PER_TURN).toBe(4);
    let fractionalCount = 0;
    for (const kind of RECRUITABLE_REGIMENT_KINDS) {
      const spec = REGIMENT_RECRUIT_SPECS[kind];
      const turns = spec.quarterTurns / QUARTER_TURNS_PER_TURN;
      expect(turns).toBeGreaterThan(0);
      expect(turns).toBeLessThanOrEqual(3);
      if (turns < 1) fractionalCount += 1;
    }
    expect(fractionalCount).toBeGreaterThanOrEqual(5);
  });

  it("scales cost, training time, and combat power monotonically along each evolution line", () => {
    const chains: readonly (readonly RegimentKind[])[] = [
      ["SPEARMEN", "SHIELDMAIDENS", "VALKYRIE_GUARD"],
      ["HIRD_WARRIORS", "AXEMEN", "HUSKARLS"],
      ["ARCHERS", "HUNTERS"],
      ["OUTRIDERS", "HEAVY_CAVALRY", "SLEIPNIR_RIDERS"],
      ["SHIP_CREW", "DRAKKAR_MARINES"]
    ];

    for (const chain of chains) {
      for (let i = 1; i < chain.length; i++) {
        const prev = chain[i - 1]!;
        const next = chain[i]!;
        expect(REGIMENT_SPECS[next].evolutionTier).toBeGreaterThan(REGIMENT_SPECS[prev].evolutionTier);
        expect(REGIMENT_RECRUIT_SPECS[next].silver).toBeGreaterThan(REGIMENT_RECRUIT_SPECS[prev].silver);
        expect(REGIMENT_RECRUIT_SPECS[next].quarterTurns).toBeGreaterThan(
          REGIMENT_RECRUIT_SPECS[prev].quarterTurns
        );
        expect(computeRegimentCombatRating(fullRegiment(next))).toBeGreaterThan(
          computeRegimentCombatRating(fullRegiment(prev))
        );
      }
    }
  });

  it("adds Stables (3 tiers) and upgrades Archery Range & Shipyard to 2 tiers on the Military track", () => {
    expect(BUILDING_KINDS).toContain("STABLES");
    expect(getBuildingTrack("STABLES")).toBe("MILITARY");
    expect(BUILDING_SPECS.STABLES.tiers).toHaveLength(3);
    expect(BUILDING_SPECS.ARCHERY_RANGE.tiers).toHaveLength(2);
    expect(BUILDING_SPECS.SHIPYARD.tiers).toHaveLength(2);
  });
});
