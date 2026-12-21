import { describe, expect, it } from "vitest";
import { HexMap, TWIN_FJORDS_MAP } from "@raventide/engine";
import { createTerrainField, HEX_RADIUS } from "../renderer/terrainMath";

describe("M1.5 Terrain Build Performance Guard", () => {
  it("builds Twin Fjords terrain field and samples all terrain mesh vertices under 40 ms", () => {
    const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
    const field = createTerrainField(hexMap, HEX_RADIUS);

    const pad = 3.2;
    const minX = field.bounds.minX - pad;
    const maxX = field.bounds.maxX + pad;
    const minZ = field.bounds.minZ - pad;
    const maxZ = field.bounds.maxZ + pad;
    const spanX = maxX - minX;
    const spanZ = maxZ - minZ;
    const segX = Math.max(32, Math.round(spanX / 0.26));
    const segZ = Math.max(24, Math.round(spanZ / 0.26));
    const cols = segX + 1;
    const rows = segZ + 1;
    const vertCount = cols * rows;
    const stepX = spanX / segX;
    const stepZ = spanZ / segZ;

    const heights = new Float32Array(vertCount);
    const biome0 = new Float32Array(vertCount * 4);
    const biome1 = new Float32Array(vertCount * 4);
    const extra = new Float32Array(vertCount * 2);

    // Warmup JIT
    for (let i = 0; i < 256; i++) {
      field.sampleVertexInto(minX + i * 0.1, minZ + i * 0.1, heights, biome0, biome1, extra, i);
    }

    const samplesMs: number[] = [];
    for (let run = 0; run < 5; run++) {
      const t0 = performance.now();
      const f = createTerrainField(hexMap, HEX_RADIUS);
      for (let iz = 0; iz < rows; iz++) {
        const z = minZ + iz * stepZ;
        for (let ix = 0; ix < cols; ix++) {
          f.sampleVertexInto(minX + ix * stepX, z, heights, biome0, biome1, extra, iz * cols + ix);
        }
      }
      samplesMs.push(performance.now() - t0);
    }

    samplesMs.sort((a, b) => a - b);
    const medianMs = samplesMs[Math.floor(samplesMs.length / 2)]!;
    expect(medianMs).toBeLessThan(40);
  });
});
