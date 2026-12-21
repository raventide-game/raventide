import { describe, expect, it } from "vitest";
import {
  axialToWorld,
  HexMap,
  MAP_SCHEMA_VERSION,
  setRiverOnEdge,
  TWIN_FJORDS_MAP,
  type MapDefinition,
  type MapTile,
  type TerrainType
} from "@raventide/engine";
import {
  computeRiverEdgePolylines,
  createTerrainField,
  HEX_RADIUS,
  raycastTerrain
} from "../renderer/terrainMath";

function buildLargeMap(cols: number, rows: number): HexMap {
  const tiles: MapTile[] = [];
  const riverMasks = new Map<string, number>();

  const addRiver = (q: number, r: number, dir: 0 | 1 | 2): void => {
    const key = `${q},${r}`;
    riverMasks.set(key, setRiverOnEdge(riverMasks.get(key) ?? 0, dir));
    const dq = dir === 0 ? 1 : dir === 1 ? 0 : -1;
    const dr = dir === 0 ? 0 : 1;
    const opp = ((dir + 3) % 6) as 3 | 4 | 5;
    const nKey = `${q + dq},${r + dr}`;
    riverMasks.set(nKey, setRiverOnEdge(riverMasks.get(nKey) ?? 0, opp));
  };

  for (let row = 0; row < rows; row++) {
    const qOffset = -Math.floor(row / 2);
    for (let col = 0; col < cols; col++) {
      const q = col + qOffset;
      const r = row;
      if (col === 20 && row > 5 && row < rows - 5) {
        addRiver(q, r, 1);
        addRiver(q, r, 2);
      }
      if (col === 40 && row > 6 && row < rows - 6) {
        addRiver(q, r, 0);
        addRiver(q, r, 1);
      }
    }
  }

  for (let row = 0; row < rows; row++) {
    const qOffset = -Math.floor(row / 2);
    for (let col = 0; col < cols; col++) {
      const q = col + qOffset;
      const r = row;
      let terrain: TerrainType = "FARMLAND";
      let elevation: 0 | 1 | 2 | 3 = 1;
      if (col <= 1 || col >= cols - 2 || row <= 1 || row >= rows - 2) {
        terrain = "DEEP_SEA";
        elevation = 0;
      } else if (col === 2 || col === cols - 3 || row === 2 || row === rows - 3) {
        terrain = "COAST";
        elevation = 0;
      } else if (row >= 15 && row <= 22 && col >= 25 && col <= 34) {
        terrain = "MOUNTAINS";
        elevation = 3;
      } else if ((col + row) % 7 === 0) {
        terrain = "HILLS";
        elevation = 2;
      } else if ((col * 3 + row) % 5 === 0) {
        terrain = "DENSE_FOREST";
        elevation = 1;
      } else if ((col + row * 2) % 4 === 0) {
        terrain = "LIGHT_FOREST";
        elevation = 1;
      }

      tiles.push({
        q,
        r,
        terrain,
        elevation,
        riverEdges: riverMasks.get(`${q},${r}`) ?? 0
      });
    }
  }

  const def: MapDefinition = {
    schemaVersion: MAP_SCHEMA_VERSION,
    id: "perf-60x40",
    name: "Perf 60x40",
    description: "Synthetic 2400-tile benchmark map",
    minPlayers: 2,
    maxPlayers: 2,
    tiles,
    starts: []
  };
  return HexMap.fromDefinition(def);
}

function benchmarkRaycasts(hexMap: HexMap, field: ReturnType<typeof createTerrainField>, count: number): number {
  const originY = 24;
  const t0 = performance.now();
  let hits = 0;
  for (let i = 0; i < count; i++) {
    const tile = hexMap.tiles[(i * 17) % hexMap.tiles.length]!;
    const target = axialToWorld(tile, HEX_RADIUS);
    const ox = target.x + 8;
    const oz = target.z + 14;
    const hit = raycastTerrain(
      { x: ox, y: originY, z: oz },
      { x: target.x - ox, y: 0.4 - originY, z: target.z - oz },
      field
    );
    if (hit) hits += 1;
  }
  const elapsed = performance.now() - t0;
  expect(hits).toBe(count);
  return elapsed;
}

describe("M1.5 Terrain Build & Picking Performance Guard", () => {
  it("builds Twin Fjords terrain field, vertex grid, chained rivers, and 200 raycast picks within CI-safe budgets", () => {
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
    computeRiverEdgePolylines(hexMap, field, HEX_RADIUS);
    benchmarkRaycasts(hexMap, field, 32);

    const buildSamplesMs: number[] = [];
    const pickSamplesMs: number[] = [];

    for (let run = 0; run < 3; run++) {
      const t0 = performance.now();
      const f = createTerrainField(hexMap, HEX_RADIUS);
      for (let iz = 0; iz < rows; iz++) {
        const z = minZ + iz * stepZ;
        for (let ix = 0; ix < cols; ix++) {
          f.sampleVertexInto(minX + ix * stepX, z, heights, biome0, biome1, extra, iz * cols + ix);
        }
      }
      const rivers = computeRiverEdgePolylines(hexMap, f, HEX_RADIUS);
      expect(rivers.length).toBeGreaterThan(0);
      buildSamplesMs.push(performance.now() - t0);

      pickSamplesMs.push(benchmarkRaycasts(hexMap, f, 200));
    }

    buildSamplesMs.sort((a, b) => a - b);
    pickSamplesMs.sort((a, b) => a - b);
    const medianBuildMs = buildSamplesMs[1]!;
    const medianPickMs = pickSamplesMs[1]!;

    expect(medianBuildMs).toBeLessThan(120);
    expect(medianPickMs).toBeLessThan(20);
  });

  it("scales cleanly to a 60x40 (2400-tile) map for terrain generation, river chaining, and 200 raycast picks", () => {
    const largeMap = buildLargeMap(60, 40);
    expect(largeMap.tiles.length).toBe(2400);

    const t0 = performance.now();
    const field = createTerrainField(largeMap, HEX_RADIUS);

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

    for (let iz = 0; iz < rows; iz++) {
      const z = minZ + iz * stepZ;
      for (let ix = 0; ix < cols; ix++) {
        field.sampleVertexInto(minX + ix * stepX, z, heights, biome0, biome1, extra, iz * cols + ix);
      }
    }

    const rivers = computeRiverEdgePolylines(largeMap, field, HEX_RADIUS);
    const buildMs = performance.now() - t0;

    expect(rivers.length).toBeGreaterThan(0);
    expect(buildMs).toBeLessThan(650);

    const pickMs = benchmarkRaycasts(largeMap, field, 200);
    expect(pickMs).toBeLessThan(30);
  });
});
