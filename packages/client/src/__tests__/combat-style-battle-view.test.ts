import { describe, expect, it } from "vitest";
import { TERRAIN_TYPES, inDeployZone, type CombatTerrainKind } from "@raventide/engine";
import { battleHeadline, concealHidden, frontLines, lineGap, percent, sceneryFor } from "../ui/battleView";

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

  it("paints the river of a river tile without a river crossing", () => {
    const tile = sceneryFor("SETTLEMENT", { ...plain, walls: true, river: true });
    const crossing = sceneryFor("SETTLEMENT", { ...plain, walls: true, riverCrossing: true });
    expect(tile).toEqual(crossing);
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
});
