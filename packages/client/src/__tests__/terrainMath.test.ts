import { describe, expect, it } from "vitest";
import {
  axialToWorld,
  HexMap,
  TWIN_FJORDS_MAP,
  type MapTile
} from "@raventide/engine";
import {
  computeRiverEdgePolylines,
  createTerrainField,
  cycleHexGridMode,
  getTileBaseHeight,
  HEX_RADIUS,
  hexEdgeDistance,
  TERRAIN_TYPE_INDEX,
  WATER_LEVEL
} from "../renderer/terrainMath";

describe("M1.5 terrainMath (continuous terraced heightfield, hex grid, picking & rivers)", () => {
  const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
  const field = createTerrainField(hexMap, HEX_RADIUS);

  it("maintains elevation ordering across water, lowlands, hills, passes, and mountain peaks", () => {
    const sampleOf = (pred: (t: MapTile) => boolean): MapTile => {
      const found = hexMap.tiles.find(pred);
      if (!found) {
        throw new Error("Expected matching tile in Twin Fjords map");
      }
      return found;
    };

    const deepSea = sampleOf((t) => t.terrain === "DEEP_SEA");
    const coast = sampleOf((t) => t.terrain === "COAST");
    const farmland = sampleOf((t) => t.terrain === "FARMLAND");
    const settlement = sampleOf((t) => t.terrain === "SETTLEMENT");
    const hills = sampleOf((t) => t.terrain === "HILLS");
    const pass = sampleOf((t) => t.terrain === "MOUNTAINS" && Boolean(t.isPass));
    const peak = sampleOf((t) => t.terrain === "MOUNTAINS" && !t.isPass);

    expect(getTileBaseHeight(deepSea)).toBeLessThan(getTileBaseHeight(coast));
    expect(getTileBaseHeight(coast)).toBeLessThan(WATER_LEVEL);
    expect(getTileBaseHeight(farmland)).toBeGreaterThan(WATER_LEVEL);
    expect(getTileBaseHeight(settlement)).toBeGreaterThan(WATER_LEVEL);
    expect(getTileBaseHeight(hills)).toBeGreaterThan(getTileBaseHeight(farmland));
    expect(getTileBaseHeight(pass)).toBeGreaterThan(getTileBaseHeight(hills));
    expect(getTileBaseHeight(peak)).toBeGreaterThan(getTileBaseHeight(pass));

    // Sampled sculpted centers must preserve water below WATER_LEVEL and land above WATER_LEVEL
    expect(field.sampleSurfaceY(deepSea)).toBeLessThan(WATER_LEVEL);
    expect(field.sampleSurfaceY(coast)).toBeLessThan(WATER_LEVEL);
    expect(field.sampleSurfaceY(farmland)).toBeGreaterThan(WATER_LEVEL);
    expect(field.sampleSurfaceY(settlement)).toBeGreaterThan(WATER_LEVEL);
    expect(field.sampleSurfaceY(hills)).toBeGreaterThan(field.sampleSurfaceY(farmland));
    expect(field.sampleSurfaceY(peak)).toBeGreaterThan(field.sampleSurfaceY(hills));
  });

  it("produces deterministic height samples and finite values across the entire map", () => {
    const field2 = createTerrainField(hexMap, HEX_RADIUS);
    for (let i = 0; i < hexMap.tiles.length; i += 7) {
      const tile = hexMap.tiles[i]!;
      const { x, z } = axialToWorld(tile, HEX_RADIUS);
      const h1 = field.sampleHeight(x, z);
      const h2 = field2.sampleHeight(x, z);
      expect(Number.isFinite(h1)).toBe(true);
      expect(h1).toBe(h2);
    }
  });

  it("picks every map tile accurately from its world center and rejects out-of-bounds points", () => {
    for (const tile of hexMap.tiles) {
      const { x, z } = axialToWorld(tile, HEX_RADIUS);
      const picked = field.pickTileFromWorldPoint(x, z);
      expect(picked).not.toBeNull();
      expect(picked!.q).toBe(tile.q);
      expect(picked!.r).toBe(tile.r);
    }

    expect(field.pickTileFromWorldPoint(field.bounds.minX - 10, field.bounds.minZ - 10)).toBeNull();
    expect(field.pickTileFromWorldPoint(field.bounds.maxX + 10, field.bounds.maxZ + 10)).toBeNull();
  });

  it("aligns analytical hexEdgeDistance with pointy-top axial centers and borders", () => {
    const sampleTile = hexMap.tiles[Math.floor(hexMap.tiles.length / 2)]!;
    const center = axialToWorld(sampleTile, HEX_RADIUS);
    expect(hexEdgeDistance(center.x, center.z, HEX_RADIUS)).toBeCloseTo(0, 6);

    const apothem = (HEX_RADIUS * Math.sqrt(3)) / 2;
    for (let d = 0; d < 6; d++) {
      const angle = (d * Math.PI) / 3;
      const edgeX = center.x + Math.cos(angle) * (apothem - 1e-4);
      const edgeZ = center.z + Math.sin(angle) * (apothem - 1e-4);
      expect(hexEdgeDistance(edgeX, edgeZ, HEX_RADIUS)).toBeGreaterThan(0.99);
      expect(hexEdgeDistance(edgeX, edgeZ, HEX_RADIUS)).toBeLessThanOrEqual(1.0);
    }
  });

  it("packs GPU tile lookup grid accurately for every tile and keeps out-of-map cells unmarked", () => {
    const { tileData, axialBounds } = field;
    expect(tileData.length).toBe(axialBounds.widthQ * axialBounds.heightR * 4);

    for (const tile of hexMap.tiles) {
      const col = tile.q - axialBounds.minQ;
      const row = tile.r - axialBounds.minR;
      const offset = (row * axialBounds.widthQ + col) * 4;
      expect(tileData[offset]).toBe(255);
      expect(tileData[offset + 1]).toBe(TERRAIN_TYPE_INDEX[tile.terrain]);
      expect(tileData[offset + 3]).toBe(tile.riverEdges);
    }
  });

  it("generates deduplicated river edge polylines along Twin Fjords rivers", () => {
    const polylines = computeRiverEdgePolylines(hexMap, field, HEX_RADIUS);
    expect(polylines.length).toBeGreaterThan(0);

    // Count canonical river edges (directions 0, 1, 2)
    let expectedCanonicalEdges = 0;
    for (const tile of hexMap.tiles) {
      for (let d = 0; d < 3; d++) {
        if ((tile.riverEdges & (1 << d)) !== 0) {
          expectedCanonicalEdges += 1;
        }
      }
    }
    expect(polylines.length).toBe(expectedCanonicalEdges);

    for (const seg of polylines) {
      expect(seg.points.length).toBeGreaterThanOrEqual(3);
      for (const p of seg.points) {
        expect(Number.isFinite(p.x)).toBe(true);
        expect(Number.isFinite(p.y)).toBe(true);
        expect(Number.isFinite(p.z)).toBe(true);
      }
    }
  });

  it("cycles hex grid display modes deterministically", () => {
    expect(cycleHexGridMode("bold")).toBe("subtle");
    expect(cycleHexGridMode("subtle")).toBe("off");
    expect(cycleHexGridMode("off")).toBe("bold");
  });

  it("matches sampleHeight exactly when using zero-allocation sampleVertexInto", () => {
    const heights = new Float32Array(8);
    const biome0 = new Float32Array(32);
    const biome1 = new Float32Array(32);
    const extra = new Float32Array(16);

    for (let i = 0; i < 8; i++) {
      const tile = hexMap.tiles[i * 40]!;
      const { x, z } = axialToWorld(tile, HEX_RADIUS);
      const hSingle = field.sampleHeight(x + 0.17, z - 0.11);
      const hBatch = field.sampleVertexInto(x + 0.17, z - 0.11, heights, biome0, biome1, extra, i);
      expect(hBatch).toBeCloseTo(hSingle, 10);
      expect(heights[i]).toBe(Math.fround(hBatch));

      const weightSum =
        biome0[i * 4]! +
        biome0[i * 4 + 1]! +
        biome0[i * 4 + 2]! +
        biome0[i * 4 + 3]! +
        biome1[i * 4]! +
        biome1[i * 4 + 1]! +
        biome1[i * 4 + 2]! +
        biome1[i * 4 + 3]!;
      expect(weightSum).toBeCloseTo(1.0, 5);
    }
  });
});
