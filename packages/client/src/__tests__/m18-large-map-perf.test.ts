import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createTerrainField, HEX_RADIUS } from "../renderer/terrainMath";
import { createTerrainMesh } from "../renderer/terrainMesh";
import type { TerrainPatternSet } from "../renderer/terrainPatterns";
import { createWorldProps } from "../renderer/worldProps";
import { buildSyntheticMap } from "./syntheticMap";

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

describe("large map build budget", () => {
  const largeMap = buildSyntheticMap(68, 48);
  const patterns = stubPatterns();

  it("builds a 68x48 terrain mesh under 200 ms with a bounded triangle count", () => {
    expect(largeMap.tiles.length).toBe(3264);
    const field = createTerrainField(largeMap, HEX_RADIUS);
    let triangles = 0;
    const ms = minOfRuns(5, () => {
      const bundle = createTerrainMesh(field, patterns);
      triangles = bundle.mesh.geometry.index!.count / 3;
      bundle.dispose();
    });
    console.log(`[M18 perf] 68x48 terrain mesh: ${ms.toFixed(1)} ms, ${triangles} triangles`);
    expect(ms).toBeLessThan(200);
    expect(triangles).toBeLessThan(220_000);
  });

  it("builds instanced world props for a 68x48 map under 300 ms", () => {
    const field = createTerrainField(largeMap, HEX_RADIUS);
    const ms = minOfRuns(5, () => {
      createWorldProps(field, patterns).dispose();
    });
    console.log(`[M18 perf] 68x48 world props: ${ms.toFixed(1)} ms`);
    expect(ms).toBeLessThan(300);
  });
});
