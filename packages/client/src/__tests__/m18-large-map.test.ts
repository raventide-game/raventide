import { describe, expect, it } from "vitest";
import { cameraDistanceLimits } from "../renderer/cameraLimits";
import { terrainCellSize } from "../renderer/terrainMesh";

describe("large map terrain resolution", () => {
  it("keeps the fine cell size on the current map sizes", () => {
    expect(terrainCellSize(48)).toBe(0.2);
    expect(terrainCellSize(67.5)).toBeLessThanOrEqual(0.25);
  });

  it("caps the cell size on 4x maps so the terrain triangle count stays bounded", () => {
    expect(terrainCellSize(136.5)).toBeLessThanOrEqual(0.34);
  });
});

describe("camera zoom limits", () => {
  it("keeps the close zoom and the original range on current maps", () => {
    expect(cameraDistanceLimits(48)).toEqual({ min: 9, max: 44 });
    expect(cameraDistanceLimits(67.5)).toEqual({ min: 9, max: 57 });
  });

  it("lets the zoom-out range grow with a 4x map", () => {
    expect(cameraDistanceLimits(136.5).max).toBeGreaterThanOrEqual(110);
  });
});
