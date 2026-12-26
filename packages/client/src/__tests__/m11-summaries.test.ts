import { describe, expect, it } from "vitest";
import {
  BUILDING_SPECS,
  computeRegimentCombatRating,
  computeWarbandPower,
  MOVE_COST_SCALE,
  REGIMENT_RECRUIT_SPECS,
  REGIMENT_SPECS,
  type Regiment,
  type Settlement,
  type Warband
} from "@raventide/engine";
import {
  buildRegimentStats,
  buildRegimentTypeSummary,
  buildSettlementSummary,
  buildWarbandSummary,
  describeBuildingTier
} from "../ui/summaries.js";

const VIEWER = "clan-bjorn";
const ENEMY = "clan-harald";

function regiment(overrides: Partial<Regiment> = {}): Regiment {
  return {
    id: "reg-1",
    kind: "ARCHERS",
    count: 30,
    maxCount: 60,
    xp: 120,
    gearTier: 1,
    turnsSinceCombat: 0,
    peakRank: 2,
    ...overrides
  };
}

function warband(overrides: Partial<Warband> = {}): Warband {
  return {
    id: "wb-1",
    factionId: VIEWER,
    name: "Clan Bjorn Hird",
    coord: { q: 2, r: 3 },
    regiments: [regiment()],
    maxMp: 40 * MOVE_COST_SCALE,
    remainingMp: 25 * MOVE_COST_SCALE,
    embarked: false,
    fleetMode: "naval_shallow",
    fieldDrill: false,
    ...overrides
  };
}

function settlement(overrides: Partial<Settlement> = {}): Settlement {
  return {
    id: "s-1",
    factionId: VIEWER,
    name: "Hjalmhold",
    coord: { q: 4, r: 4 },
    isCapital: true,
    hasHarbor: false,
    hallTier: 2,
    food: 120,
    karls: 40,
    thralls: 10,
    refugees: 5,
    cohesion: 72,
    buildings: [],
    constructions: [
      {
        action: "BUILD",
        buildingKind: "FARMSTEAD",
        targetTier: 1,
        turnsRemaining: 2,
        costPaid: { timber: 45, iron: 5, stone: 10, silver: 55 },
        startedTurn: 1
      }
    ],
    recruitments: [],
    garrisonCasualties: 0,
    lastAssaultedTurn: -99,
    lastSalliedTurn: -99,
    lastPillagedTurn: -99,
    gateSabotagedUntilTurn: 0,
    lastCivilStartTurn: 0,
    lastMilitaryStartTurn: 0,
    thrallSeasonPool: 0,
    lastFeastTurn: 0,
    ...overrides
  };
}

const OWN_VIEW = {
  owner: "Clan Bjorn",
  viewerFactionId: VIEWER,
  visible: false,
  stealthed: false,
  season: "Spring" as const
};
const ENEMY_VIEW = { ...OWN_VIEW, owner: "Clan Harald", visible: true };
const OWN_TOWN = { owner: "Clan Bjorn", viewerFactionId: VIEWER, visible: false, religiousUnrestTurns: 0 };
const ENEMY_TOWN = { ...OWN_TOWN, owner: "Clan Harald", visible: false };

describe("M11 warband summary", () => {
  it("hides a warband of another faction that the viewer cannot see", () => {
    expect(buildWarbandSummary(warband({ factionId: ENEMY }), { ...ENEMY_VIEW, visible: false })).toBeNull();
  });

  it("always shows the viewer's own warband even outside sight", () => {
    expect(buildWarbandSummary(warband(), OWN_VIEW)).not.toBeNull();
  });

  it("shows only owner, name, regiment types and soldier counts of a visible enemy warband", () => {
    const wb = warband({
      factionId: ENEMY,
      regiments: [regiment({ count: 30 }), regiment({ id: "reg-2", kind: "HUSKARLS", count: 10, maxCount: 20, xp: 700 })],
      expedition: { kind: "RAID", startedTurn: 3 }
    });
    expect(buildWarbandSummary(wb, { ...ENEMY_VIEW, stealthed: true })).toEqual({
      id: "wb-1",
      factionId: "clan-harald",
      name: "Clan Bjorn Hird",
      owner: "Clan Harald",
      lordLabel: null,
      soldiers: 40,
      regiments: [
        { id: "reg-1", label: REGIMENT_SPECS.ARCHERS.label, count: 30, maxCount: 60, rank: null, xp: null, gearTier: null, combatRating: null, trait: null },
        { id: "reg-2", label: REGIMENT_SPECS.HUSKARLS.label, count: 10, maxCount: 20, rank: null, xp: null, gearTier: null, combatRating: null, trait: null }
      ],
      power: null,
      remainingMp: null,
      maxMp: null,
      status: null,
      expedition: null
    });
  });

  it("reports total strength and per-regiment rating with the engine formulas", () => {
    const wb = warband({
      regiments: [regiment({ count: 30 }), regiment({ id: "reg-2", kind: "HUSKARLS", count: 10, maxCount: 20, xp: 300, gearTier: 2 })]
    });
    const summary = buildWarbandSummary(wb, OWN_VIEW);
    expect(summary).not.toBeNull();
    expect(summary!.soldiers).toBe(40);
    expect(summary!.power).toBe(computeWarbandPower(wb));
    expect(summary!.regiments[0]).toMatchObject({
      label: REGIMENT_SPECS.ARCHERS.label,
      count: 30,
      maxCount: 60,
      combatRating: computeRegimentCombatRating(wb.regiments[0]!)
    });
    expect(summary!.regiments[1]!.combatRating).toBe(computeRegimentCombatRating(wb.regiments[1]!));
  });

  it("reports movement in MP units and names the embarked state", () => {
    const summary = buildWarbandSummary(warband({ embarked: true, fleetMode: "naval_ocean" }), OWN_VIEW);
    expect(summary).toMatchObject({ remainingMp: 25, maxMp: 40, status: "Embarked (Ocean Ship)" });
  });

  it("names the expedition kind when a warband is on an expedition", () => {
    const summary = buildWarbandSummary(
      warband({ expedition: { kind: "RAID", startedTurn: 3 } }),
      OWN_VIEW
    );
    expect(summary!.expedition).toBe("Raid");
  });
});

describe("M11 settlement summary", () => {
  it("hides a town of another faction that the viewer cannot see", () => {
    expect(buildSettlementSummary(settlement({ factionId: ENEMY }), ENEMY_TOWN)).toBeNull();
  });

  it("sums population and lists active constructions with turns left", () => {
    const summary = buildSettlementSummary(settlement(), OWN_TOWN);
    expect(summary).toMatchObject({
      name: "Hjalmhold",
      hallTier: 2,
      population: 55,
      cohesion: 72,
      constructions: [{ label: "Farmstead (Tier 1)", turnsRemaining: 2 }],
      recruitments: []
    });
    expect(summary!.popCap).toBeGreaterThan(0);
    expect(summary!.garrison).toBeGreaterThan(0);
  });

  it("shows only public facts for a visible town of another faction", () => {
    const summary = buildSettlementSummary(settlement({ factionId: ENEMY }), {
      ...ENEMY_TOWN,
      visible: true,
      religiousUnrestTurns: 3
    });
    expect(summary).toMatchObject({
      name: "Hjalmhold",
      owner: "Clan Harald",
      hallTier: 2,
      population: 55,
      garrison: null,
      religiousUnrestTurns: null,
      constructions: null,
      recruitments: null
    });
  });
});

describe("M11 building and regiment type details", () => {
  it("lists only the non-zero effects of a building tier", () => {
    const effects = describeBuildingTier(BUILDING_SPECS.FARMSTEAD.tiers[0]!);
    expect(effects).toContain("+42 crop food");
    expect(effects).toContain("+2 cohesion");
    expect(effects).toContain("+6 silver");
    expect(effects.some((line) => line.includes("renown"))).toBe(false);
  });

  it("gives the base stats and recruit cost of a regiment type", () => {
    const detail = buildRegimentTypeSummary("ARCHERS");
    expect(detail).toMatchObject({
      label: REGIMENT_SPECS.ARCHERS.label,
      baseMp: REGIMENT_SPECS.ARCHERS.baseMp,
      maxCount: REGIMENT_SPECS.ARCHERS.maxCount,
      turns: REGIMENT_RECRUIT_SPECS.ARCHERS.quarterTurns / 4
    });
  });
});

describe("M11 regiment trait", () => {
  it("names no trait below rank 3", () => {
    expect(buildRegimentStats(regiment({ xp: 120 })).trait).toBeNull();
  });

  it("gives the veteran trait of rank 3 with the rank bonuses as effect text", () => {
    expect(buildRegimentStats(regiment({ xp: 300 })).trait).toEqual({
      name: "Shield-Hardened",
      effect: "Blooded: +16% attack, +16% defense, +12% morale"
    });
  });

  it("gives the Einherjar trait at rank 5", () => {
    expect(buildRegimentStats(regiment({ xp: 700 })).trait).toMatchObject({
      name: "Einherjar Veteran",
      effect: expect.stringContaining("Einherjar:")
    });
  });
});

