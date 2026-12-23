import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { HexMap, TWIN_FJORDS_MAP } from "@raventide/engine";
import { createTerrainField, HEX_RADIUS } from "../renderer/terrainMath";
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

describe("M12 hamlet houses under fog", () => {
  it("show only when both the settlement hex and the house hex are explored", () => {
    const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
    const props = createWorldProps(createTerrainField(hexMap, HEX_RADIUS), stubPatterns());
    const houseMesh = props.group.children.find(
      (c): c is THREE.InstancedMesh =>
        c instanceof THREE.InstancedMesh &&
        c.geometry instanceof THREE.BoxGeometry &&
        c.geometry.parameters.width === 0.24 &&
        c.geometry.parameters.height === 0.11
    )!;
    const visibleHouses = (tiers: Uint8Array): number => {
      props.updateVisibility(tiers);
      const m = houseMesh.instanceMatrix.array;
      let n = 0;
      for (let i = 0; i < houseMesh.count; i++) if (m[i * 16 + 15] !== 0) n += 1;
      return n;
    };
    const hamletGround = new Set(["FARMLAND", "LIGHT_FOREST", "TUNDRA", "HILLS"]);
    const settlementIdx = hexMap.tiles.findIndex(
      (t, i) =>
        t.terrain === "SETTLEMENT" &&
        [0, 1, 2, 3, 4, 5].some((d) => {
          const n = hexMap.getNeighborIndex(i, d as 0 | 1 | 2 | 3 | 4 | 5);
          return n >= 0 && hamletGround.has(hexMap.tiles[n]!.terrain);
        })
    );
    expect(settlementIdx).toBeGreaterThanOrEqual(0);
    const explored = (): Uint8Array => new Uint8Array(hexMap.tiles.length).fill(2);

    const all = visibleHouses(explored());
    const settlementHidden = explored();
    settlementHidden[settlementIdx] = 0;
    expect(visibleHouses(settlementHidden)).toBeLessThan(all);

    const neighboursHidden = explored();
    for (let d = 0; d < 6; d++) {
      const n = hexMap.getNeighborIndex(settlementIdx, d as 0 | 1 | 2 | 3 | 4 | 5);
      if (n >= 0) neighboursHidden[n] = 0;
    }
    expect(visibleHouses(neighboursHidden)).toBeLessThan(all);
    props.dispose();
  });
});
