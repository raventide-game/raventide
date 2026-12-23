import { describe, expect, it } from "vitest";
import { minimapTerrainColor, minimapToWorld, worldToMinimap, type MinimapExtent } from "../renderer/minimap";

const extent: MinimapExtent = { minX: -10, minZ: -4, maxX: 30, maxZ: 16 };

describe("minimap coordinates", () => {
  it("fits the longer map side to the full minimap width and centres the shorter side", () => {
    expect(worldToMinimap(extent, 200, extent.minX, extent.minZ)).toEqual({ x: 0, y: 50 });
    expect(worldToMinimap(extent, 200, extent.maxX, extent.maxZ)).toEqual({ x: 200, y: 150 });
  });

  it("round-trips a minimap pixel to the same world point", () => {
    const world = minimapToWorld(extent, 200, 50, 125);
    const back = worldToMinimap(extent, 200, world.x, world.z);
    expect(back.x).toBeCloseTo(50, 6);
    expect(back.y).toBeCloseTo(125, 6);
  });

  it("uses one scale for both axes so hexes keep their shape", () => {
    const x0 = worldToMinimap(extent, 200, 0, 0).x;
    const x1 = worldToMinimap(extent, 200, 10, 0).x;
    const z1 = worldToMinimap(extent, 200, 0, 10).y;
    const y0 = worldToMinimap(extent, 200, 0, 0).y;
    expect(x1 - x0).toBeCloseTo(z1 - y0, 6);
  });
});

describe("minimap terrain colours", () => {
  it("draws water, land, mountains and settlements in distinct colours", () => {
    const colours = new Set([
      minimapTerrainColor("DEEP_SEA"),
      minimapTerrainColor("FARMLAND"),
      minimapTerrainColor("MOUNTAINS"),
      minimapTerrainColor("SETTLEMENT")
    ]);
    expect(colours.size).toBe(4);
  });

  it("treats coast and deep sea as water", () => {
    expect(minimapTerrainColor("COAST")).toBe(minimapTerrainColor("DEEP_SEA"));
  });
});
