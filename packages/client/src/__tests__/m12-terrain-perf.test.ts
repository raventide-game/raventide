import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { HexMap, TWIN_FJORDS_MAP } from "@raventide/engine";
import { createTerrainField, HEX_RADIUS } from "../renderer/terrainMath";
import { createTerrainMesh } from "../renderer/terrainMesh";
import type { TerrainPatternSet } from "../renderer/terrainPatterns";
import { createWorldProps } from "../renderer/worldProps";

function stubPatterns(): TerrainPatternSet {
  const tex = new THREE.Texture() as unknown as THREE.CanvasTexture;
  return {
    meadow: tex,
    woodland: tex,
    highland: tex,
    cliffStrata: tex,
    earthCoast: tex,
    macroWash: tex,
    toonGradient: new THREE.DataTexture(new Uint8Array([80, 160, 255]), 3, 1, THREE.RedFormat),
    dispose(): void {}
  };
}

function minOfRuns(runs: number, fn: () => void): number {
  let best = Infinity;
  for (let i = 0; i < runs; i++) {
    const t0 = performance.now();
    fn();
    best = Math.min(best, performance.now() - t0);
  }
  return best;
}

describe("M12 terrain and prop build budget", () => {
  const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
  const patterns = stubPatterns();

  it("builds the full Twin Fjords terrain mesh (field, relief, AO, shadows) under 120 ms", () => {
    const ms = minOfRuns(7, () => {
      const field = createTerrainField(hexMap, HEX_RADIUS);
      createTerrainMesh(field, patterns).dispose();
    });
    console.log(`[M12 perf] terrain mesh build: ${ms.toFixed(1)} ms`);
    expect(ms).toBeLessThan(120);
  });

  it("builds all instanced world props under 120 ms", () => {
    const field = createTerrainField(hexMap, HEX_RADIUS);
    const ms = minOfRuns(7, () => {
      createWorldProps(field, patterns).dispose();
    });
    console.log(`[M12 perf] world props build: ${ms.toFixed(1)} ms`);
    expect(ms).toBeLessThan(120);
  });
});
