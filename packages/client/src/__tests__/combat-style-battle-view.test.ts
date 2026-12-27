import { describe, expect, it } from "vitest";
import {
  TERRAIN_TYPES,
  UNIT_REACTIONS,
  generateBattleMap,
  inDeployZone,
  type CombatTerrainKind,
  type LandBattleInput
} from "@raventide/engine";
import {
  REACTION_LABELS,
  battleHeadline,
  boardPaletteClass,
  concealHidden,
  frontLines,
  lineGap,
  outcomePreview,
  percent,
  sceneryFor,
  terrainSummaryLine
} from "../ui/battleView";

const plain = { riverCrossing: false, walls: false, elevation: [1, 1] as const };
const terrains = TERRAIN_TYPES.filter((t): t is CombatTerrainKind => t !== "DEEP_SEA");

describe("battle view helpers", () => {
  it("paints deterministic scenery inside the board for every terrain", () => {
    for (const terrain of terrains) {
      const features = sceneryFor(terrain, plain);
      expect(features).toEqual(sceneryFor(terrain, plain));
      for (const f of features) {
        expect(f.x).toBeGreaterThanOrEqual(0);
        expect(f.x).toBeLessThanOrEqual(24);
        expect(f.y).toBeGreaterThanOrEqual(0);
        expect(f.y).toBeLessThanOrEqual(12);
      }
    }
    expect(sceneryFor("DENSE_FOREST", plain).some((f) => f.type === "tree")).toBe(true);
    expect(sceneryFor("HILLS", plain).some((f) => f.type === "hill")).toBe(true);
  });

  it("adds river, walls and high ground only when the battle has them", () => {
    const types = (features: ReturnType<typeof sceneryFor>) => new Set(features.map((f) => f.type));
    expect(types(sceneryFor("FARMLAND", plain)).has("river")).toBe(false);
    expect(types(sceneryFor("FARMLAND", plain)).has("wall")).toBe(false);
    const full = types(sceneryFor("FARMLAND", { riverCrossing: true, walls: true, elevation: [1, 2] }));
    expect([full.has("river"), full.has("wall"), full.has("hill")]).toEqual([true, true, true]);
  });

  it("paints the river of a river tile behind the walls, not between the armies", () => {
    const rivers = (context: { river?: boolean; riverCrossing?: boolean }) =>
      sceneryFor("SETTLEMENT", { ...plain, walls: true, ...context }).filter((f) => f.type === "river");
    const tile = rivers({ river: true });
    expect(tile.length).toBeGreaterThan(0);
    for (const f of tile) expect(f.x).toBeGreaterThan(22);
    for (const f of rivers({ riverCrossing: true })) expect(f.x).toBeLessThan(14);
    expect(rivers({ river: true, riverCrossing: true })).toEqual(rivers({ riverCrossing: true }));
  });

  it("draws hills only on the higher side", () => {
    const sides = (elevation: readonly [number, number]) => {
      const extra = sceneryFor("FARMLAND", { ...plain, elevation }).slice(sceneryFor("FARMLAND", plain).length);
      return [extra.some((f) => f.x < 12), extra.some((f) => f.x > 12)];
    };
    expect(sides([3, 3])).toEqual([false, false]);
    expect(sides([2, 3])).toEqual([false, true]);
    expect(sides([1, 0])).toEqual([true, false]);
  });

  it("keeps front lines on the edge of the engine deploy zones", () => {
    for (const ambush of [false, true]) {
      for (const line of frontLines(ambush, ambush, true)) {
        for (let x = 0; x < 24; x++) {
          expect(inDeployZone(line.side, ambush, x, 0)).toBe(line.side === 0 ? x < line.x : x >= line.x);
        }
      }
    }
  });

  it("drops only the hidden regiments from a report", () => {
    const rows = [{ id: "a" }, { id: "b" }, { id: "c" }];
    expect(concealHidden(rows, new Set(["b", "c"]))).toEqual({ shown: [{ id: "a" }], concealed: true });
    expect(concealHidden(rows, new Set())).toEqual({ shown: rows, concealed: false });
  });

  it("draws front lines at the deploy zone edges and none for a hidden enemy", () => {
    expect(frontLines(false, false, true)).toEqual([{ side: 0, x: 4 }, { side: 1, x: 20 }]);
    expect(frontLines(true, true, true)).toEqual([{ side: 0, x: 20 }, { side: 1, x: 4 }]);
    expect(frontLines(false, true, false)).toEqual([{ side: 0, x: 4 }]);
  });

  it("measures the closest gap between the two sides", () => {
    const at = (side: 0 | 1, x: number, y: number) => ({ side, x, y });
    expect(lineGap([at(0, 3, 5), at(0, 2, 5), at(1, 20, 6)])).toBe(17);
    expect(lineGap([at(0, 3, 5)])).toBeNull();
  });

  it("words the outcome from the attacker's view and keeps shares in range", () => {
    expect(battleHeadline("ATTACKER")).toEqual({ title: "Victory!", tone: "win" });
    expect(battleHeadline("DEFENDER")).toEqual({ title: "Defeat!", tone: "loss" });
    expect(battleHeadline("DRAW")).toEqual({ title: "Stalemate!", tone: "draw" });
    expect([percent(1, 3), percent(5, 0), percent(9, 4)]).toEqual([33, 0, 100]);
  });

  const side = (count: number, xp = 0, gearTier = 0) => [
    { id: `r-${count}`, kind: "SPEARMEN" as const, count, maxCount: 200, xp, gearTier, order: "HOLD" as const }
  ];
  const battle = (own: number, enemy: number, extra: Partial<LandBattleInput> = {}): LandBattleInput => ({
    seed: 1,
    terrain: "FARMLAND",
    season: "Summer",
    attackerElevation: 1,
    defenderElevation: 1,
    riverCrossing: false,
    fortificationPct: 0,
    defenderRationPenaltyPct: 0,
    attackerDoctrine: "WEDGE_CHARGE",
    defenderDoctrine: "SHIELD_WALL",
    attackers: side(own),
    defenders: side(enemy),
    ...extra
  });

  it("forecasts the outcome from the two visible forces", () => {
    expect(outcomePreview(battle(120, 60), false).verdict).toBe("Likely victory");
    expect(outcomePreview(battle(80, 80), false).verdict).toBe("Even fight");
    expect(outcomePreview(battle(60, 120), false).verdict).toBe("Likely defeat");
  });

  it("names the modifiers that shift the forecast", () => {
    const plainWhy = outcomePreview(battle(100, 100), false).why;
    expect(plainWhy).not.toMatch(/walls|river|hunger|high ground/);
    const why = outcomePreview(
      battle(100, 100, { fortificationPct: 20, riverCrossing: true, defenderRationPenaltyPct: 45, defenderElevation: 2 }),
      false
    ).why;
    for (const word of ["walls", "river", "hunger", "high ground"]) expect(why).toContain(word);
  });

  it("ignores experience and gear, which the player cannot scout on the enemy", () => {
    const veteran = battle(80, 80, { defenders: side(80, 500, 3) });
    expect(outcomePreview(veteran, false)).toEqual(outcomePreview(battle(80, 80), false));
  });

  it("counts the player's own experience and gear in the outcome preview", () => {
    const playerVets = battle(80, 80, { attackers: side(80, 700, 3) });
    expect(outcomePreview(playerVets, false).verdict).toBe("Likely victory");
  });

  it("says nothing about a hidden enemy", () => {
    const hidden = outcomePreview(battle(100, 10, { fortificationPct: 20 }), true);
    expect(hidden.verdict).toBe("Unknown");
    expect(hidden).toEqual(outcomePreview(battle(100, 900), true));
  });

  it("provides labels for every unit reaction, terrain cell readouts, and biome/season palettes", () => {
    for (const rx of UNIT_REACTIONS) {
      expect(REACTION_LABELS[rx].name.length).toBeGreaterThan(2);
      expect(REACTION_LABELS[rx].hint.length).toBeGreaterThan(8);
    }
    const map = generateBattleMap({
      seed: 42,
      terrain: "SETTLEMENT",
      attackerElevation: 1,
      defenderElevation: 1,
      riverCrossing: true,
      fortificationPct: 20
    });
    const gateLine = terrainSummaryLine(map, 19, 3, "SETTLEMENT");
    expect(gateLine).toContain("Gate");
    const wallLine = terrainSummaryLine(map, 19, 0, "SETTLEMENT");
    expect(wallLine).toContain("Palisade Wall");
    expect(boardPaletteClass("TUNDRA", "Winter")).toContain("winter");
    expect(boardPaletteClass("DENSE_FOREST", "Autumn")).toContain("autumn");
  });
});
