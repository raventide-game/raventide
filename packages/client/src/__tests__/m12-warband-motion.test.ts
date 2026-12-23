import { describe, expect, it } from "vitest";
import {
  MOVE_STEP_MS,
  pathAnimationDurationMs,
  samplePath,
  trimPathToDestination
} from "../renderer/pathAnimation";
import {
  figuresForRegiment,
  layoutWarband,
  WARBAND_MAX_FIGURES,
  WARBAND_MAX_SHIPS
} from "../renderer/warbandLayout";

const reg = (kind: "HIRD_WARRIORS" | "SPEARMEN" | "ARCHERS" | "SCOUTS" | "HUSKARLS", count: number, maxCount = 80) => ({
  kind,
  count,
  maxCount
});

describe("M12 warband layout", () => {
  it("scales figures per regiment from strength and hides wiped regiments", () => {
    expect(figuresForRegiment({ count: 80, maxCount: 80 })).toBe(2);
    expect(figuresForRegiment({ count: 40, maxCount: 80 })).toBe(2);
    expect(figuresForRegiment({ count: 39, maxCount: 80 })).toBe(1);
    expect(figuresForRegiment({ count: 0, maxCount: 80 })).toBe(0);
  });

  it("shapes figures by unit type with melee in front and archers behind", () => {
    const layout = layoutWarband([reg("ARCHERS", 60, 60), reg("HIRD_WARRIORS", 80), reg("HIRD_WARRIORS", 80)], false);
    expect(layout.figures.map((f) => f.kind)).toEqual([
      "warrior",
      "warrior",
      "warrior",
      "warrior",
      "archer",
      "archer"
    ]);
    const warriorZ = Math.min(...layout.figures.filter((f) => f.kind === "warrior").map((f) => f.z));
    const archerZ = Math.max(...layout.figures.filter((f) => f.kind === "archer").map((f) => f.z));
    expect(archerZ).toBeLessThanOrEqual(warriorZ);
    expect(layout.figures[layout.figures.length - 1]!.z).toBeLessThan(layout.figures[0]!.z);
    expect(layout.ships).toHaveLength(0);
  });

  it("caps figures and keeps every figure inside the hex", () => {
    const layout = layoutWarband(
      Array.from({ length: 8 }, () => reg("SPEARMEN", 80)),
      false
    );
    expect(layout.figures).toHaveLength(WARBAND_MAX_FIGURES);
    for (const f of [...layout.figures, layout.banner]) {
      expect(Math.hypot(f.x, f.z)).toBeLessThan(0.5);
    }
    const keys = new Set(layout.figures.map((f) => `${f.x.toFixed(3)},${f.z.toFixed(3)}`));
    expect(keys.size).toBe(layout.figures.length);
  });

  it("puts embarked warbands in one to three ships", () => {
    expect(layoutWarband([reg("SCOUTS", 30, 30)], true).ships).toHaveLength(1);
    expect(layoutWarband([reg("HIRD_WARRIORS", 80), reg("ARCHERS", 60, 60)], true).ships).toHaveLength(2);
    expect(
      layoutWarband(Array.from({ length: 8 }, () => reg("HUSKARLS", 60, 60)), true).ships
    ).toHaveLength(WARBAND_MAX_SHIPS);
  });
});

describe("M12 path animation", () => {
  const points = [
    { x: 0, z: 0 },
    { x: 1, z: 0 },
    { x: 1, z: 2 }
  ];

  it("spends at most 150 ms per hex", () => {
    expect(MOVE_STEP_MS).toBeLessThanOrEqual(150);
    expect(pathAnimationDurationMs(points)).toBe(2 * MOVE_STEP_MS);
    expect(pathAnimationDurationMs(points.slice(0, 1))).toBe(0);
  });

  it("moves hex by hex and ends exactly on the target", () => {
    expect(samplePath(points, 0)).toMatchObject({ x: 0, z: 0, done: false });
    expect(samplePath(points, MOVE_STEP_MS)).toMatchObject({ x: 1, z: 0, done: false });
    const mid = samplePath(points, MOVE_STEP_MS * 1.5);
    expect(mid.x).toBe(1);
    expect(mid.z).toBeCloseTo(1, 6);
    expect(samplePath(points, pathAnimationDurationMs(points))).toMatchObject({ x: 1, z: 2, done: true });
    expect(samplePath(points, 1e9)).toMatchObject({ x: 1, z: 2, done: true });
  });

  it("stays on the segment between consecutive hexes", () => {
    for (let ms = 0; ms < MOVE_STEP_MS; ms += 7) {
      const s = samplePath(points, ms);
      expect(s.z).toBe(0);
      expect(s.x).toBeGreaterThanOrEqual(0);
      expect(s.x).toBeLessThanOrEqual(1);
    }
  });

  it("is pure: same input gives same output", () => {
    expect(samplePath(points, 77)).toEqual(samplePath(points, 77));
  });

  it("trims a path to the destination the engine accepted", () => {
    const path = [
      { q: 0, r: 0 },
      { q: 1, r: 0 },
      { q: 2, r: 0 }
    ];
    expect(trimPathToDestination(path, { q: 1, r: 0 })).toEqual(path.slice(0, 2));
    expect(trimPathToDestination(path, { q: 2, r: 0 })).toEqual(path);
    expect(trimPathToDestination(path, { q: 5, r: 5 })).toEqual([]);
  });
});
