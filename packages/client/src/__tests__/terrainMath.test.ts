import { describe, expect, it } from "vitest";
import {
  axialToWorld,
  HexMap,
  MAP_SCHEMA_VERSION,
  setRiverOnEdge,
  TWIN_FJORDS_MAP,
  type MapDefinition,
  type MapTile
} from "@raventide/engine";
import {
  computeRiverEdgePolylines,
  createTerrainField,
  cycleHexGridMode,
  getTileBaseHeight,
  HEX_RADIUS,
  hexEdgeDistance,
  raycastTerrain,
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

  it("chains deduplicated river edges into continuous downhill polylines along Twin Fjords rivers", () => {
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

    const totalChainedEdges = polylines.reduce((sum, p) => sum + p.edgeCount, 0);
    expect(totalChainedEdges).toBe(expectedCanonicalEdges);
    // Twin Fjords has connected multi-edge rivers, so chains must be fewer than raw edges
    expect(polylines.length).toBeLessThan(expectedCanonicalEdges);

    for (const chain of polylines) {
      expect(chain.edgeCount).toBeGreaterThanOrEqual(1);
      expect(chain.edges.length).toBe(chain.edgeCount);
      expect(chain.points.length).toBeGreaterThanOrEqual(chain.edgeCount * 4 + 1);
      for (let i = 0; i < chain.points.length; i++) {
        const p = chain.points[i]!;
        expect(Number.isFinite(p.x)).toBe(true);
        expect(Number.isFinite(p.y)).toBe(true);
        expect(Number.isFinite(p.z)).toBe(true);
        if (i > 0) {
          const prev = chain.points[i - 1]!;
          const stepDist = Math.hypot(p.x - prev.x, p.z - prev.z);
          expect(stepDist).toBeGreaterThan(0.01);
          expect(stepDist).toBeLessThan(HEX_RADIUS * 0.5);
        }
      }

      // Oriented downhill: start elevation >= end elevation
      const startPt = chain.points[0]!;
      const endPt = chain.points[chain.points.length - 1]!;
      expect(startPt.y).toBeGreaterThanOrEqual(endPt.y - 1e-4);
    }
  });

  it("cycles hex grid display modes deterministically", () => {
    expect(cycleHexGridMode("bold")).toBe("subtle");
    expect(cycleHexGridMode("subtle")).toBe("off");
    expect(cycleHexGridMode("off")).toBe("bold");
  });

  it("matches sampleHeight and sampleBiome exactly when using zero-allocation sampleVertexInto", () => {
    const heights = new Float32Array(24);
    const biome0 = new Float32Array(96);
    const biome1 = new Float32Array(96);
    const extra = new Float32Array(48);

    // Sample near hex boundaries across diverse terrain transitions (where warp divergence shows up)
    let mixedBiomeCount = 0;
    for (let i = 0; i < 24; i++) {
      const tile = hexMap.tiles[(i * 17) % hexMap.tiles.length]!;
      const { x, z } = axialToWorld(tile, HEX_RADIUS);
      const sx = x + 0.84;
      const sz = z + 0.05;
      const hSingle = field.sampleHeight(sx, sz);
      const bSingle = field.sampleBiome(sx, sz);
      const hBatch = field.sampleVertexInto(sx, sz, heights, biome0, biome1, extra, i);

      expect(hBatch).toBeCloseTo(hSingle, 10);
      expect(heights[i]).toBe(Math.fround(hBatch));

      const maxW = Math.max(...bSingle.w0, ...bSingle.w1);
      if (maxW < 0.95) mixedBiomeCount += 1;

      expect(biome0[i * 4]).toBeCloseTo(bSingle.w0[0], 5);
      expect(biome0[i * 4 + 1]).toBeCloseTo(bSingle.w0[1], 5);
      expect(biome0[i * 4 + 2]).toBeCloseTo(bSingle.w0[2], 5);
      expect(biome0[i * 4 + 3]).toBeCloseTo(bSingle.w0[3], 5);
      expect(biome1[i * 4]).toBeCloseTo(bSingle.w1[0], 5);
      expect(biome1[i * 4 + 1]).toBeCloseTo(bSingle.w1[1], 5);
      expect(biome1[i * 4 + 2]).toBeCloseTo(bSingle.w1[2], 5);
      expect(biome1[i * 4 + 3]).toBeCloseTo(bSingle.w1[3], 5);
      expect(extra[i * 2]).toBeCloseTo(bSingle.extra[0], 5);
      expect(extra[i * 2 + 1]).toBeCloseTo(bSingle.extra[1], 5);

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
    expect(mixedBiomeCount).toBeGreaterThan(0);
  });

  it("handles negative q and negative r axial coordinates cleanly for sampling, picking, and GPU tile packing", () => {
    const tiles: MapTile[] = [];
    for (let r = -3; r <= 2; r++) {
      for (let q = -4; q <= 2; q++) {
        const isCoast = r === -3 || q === -4;
        const isMountain = q === 1 && r === 1;
        let riverEdges = 0;
        if (q === -1 && r === -1) {
          riverEdges = setRiverOnEdge(riverEdges, 0);
          riverEdges = setRiverOnEdge(riverEdges, 1);
        }
        if (q === 0 && r === -1) {
          riverEdges = setRiverOnEdge(riverEdges, 3);
        }
        if (q === -1 && r === 0) {
          riverEdges = setRiverOnEdge(riverEdges, 4);
        }
        tiles.push({
          q,
          r,
          terrain: isCoast ? "COAST" : isMountain ? "MOUNTAINS" : "FARMLAND",
          elevation: isCoast ? 0 : isMountain ? 3 : 1,
          riverEdges
        });
      }
    }

    const negDef: MapDefinition = {
      schemaVersion: MAP_SCHEMA_VERSION,
      id: "neg-coords-test",
      name: "Negative Axial Test",
      description: "Verifies negative q and r axial coordinates",
      minPlayers: 2,
      maxPlayers: 2,
      tiles,
      starts: []
    };
    const negMap = HexMap.fromDefinition(negDef);
    const negField = createTerrainField(negMap, HEX_RADIUS);

    expect(negField.axialBounds.minQ).toBe(-4);
    expect(negField.axialBounds.minR).toBe(-3);

    const heights = new Float32Array(1);
    const biome0 = new Float32Array(4);
    const biome1 = new Float32Array(4);
    const extra = new Float32Array(2);

    for (const tile of negMap.tiles) {
      const { x, z } = axialToWorld(tile, HEX_RADIUS);
      const picked = negField.pickTileFromWorldPoint(x, z);
      expect(picked).not.toBeNull();
      expect(picked!.q).toBe(tile.q);
      expect(picked!.r).toBe(tile.r);

      const h = negField.sampleHeight(x, z);
      const b = negField.sampleBiome(x, z);
      const hb = negField.sampleVertexInto(x, z, heights, biome0, biome1, extra, 0);
      expect(hb).toBeCloseTo(h, 10);
      expect(biome0[0]).toBeCloseTo(b.w0[0], 5);
      expect(biome1[0]).toBeCloseTo(b.w1[0], 5);

      const col = tile.q - negField.axialBounds.minQ;
      const row = tile.r - negField.axialBounds.minR;
      expect(negField.tileData[(row * negField.axialBounds.widthQ + col) * 4]).toBe(255);
    }

    const rivers = computeRiverEdgePolylines(negMap, negField, HEX_RADIUS);
    expect(rivers.length).toBe(1);
    expect(rivers[0]!.edgeCount).toBe(2);
  });

  it("picks near-edge points accurately and raycasts both elevated land and fjord water analytically", () => {
    const apothem = (HEX_RADIUS * Math.sqrt(3)) / 2;
    const centerTile = hexMap.tiles.find((t) => t.terrain === "FARMLAND")!;
    const cPos = axialToWorld(centerTile, HEX_RADIUS);

    // Near-edge picking at 94% apothem in all 6 directions must still pick the tile
    for (let d = 0; d < 6; d++) {
      const angle = (d * Math.PI) / 3;
      const px = cPos.x + Math.cos(angle) * apothem * 0.94;
      const pz = cPos.z + Math.sin(angle) * apothem * 0.94;
      const picked = field.pickTileFromWorldPoint(px, pz);
      expect(picked).not.toBeNull();
      expect(picked!.q).toBe(centerTile.q);
      expect(picked!.r).toBe(centerTile.r);
    }

    // Analytical raycast hitting an elevated hill/mountain land tile
    const highTile = hexMap.tiles.find((t) => t.terrain === "HILLS")!;
    const highPos = axialToWorld(highTile, HEX_RADIUS);
    const highY = field.sampleSurfaceY(highTile);
    const landOrigin = { x: highPos.x + 6, y: 20, z: highPos.z + 10 };
    const landDir = {
      x: highPos.x - landOrigin.x,
      y: highY - landOrigin.y,
      z: highPos.z - landOrigin.z
    };
    const landHit = raycastTerrain(landOrigin, landDir, field);
    expect(landHit).not.toBeNull();
    expect(landHit!.surface).toBe("terrain");
    expect(landHit!.y).toBeGreaterThan(WATER_LEVEL);
    const landPicked = field.pickTileFromWorldPoint(landHit!.x, landHit!.z);
    expect(landPicked?.q).toBe(highTile.q);
    expect(landPicked?.r).toBe(highTile.r);

    // Analytical raycast hitting fjord water
    const waterTile = hexMap.tiles.find((t) => t.terrain === "DEEP_SEA")!;
    const waterPos = axialToWorld(waterTile, HEX_RADIUS);
    const waterOrigin = { x: waterPos.x + 4, y: 18, z: waterPos.z + 7 };
    const waterDir = {
      x: waterPos.x - waterOrigin.x,
      y: WATER_LEVEL - waterOrigin.y,
      z: waterPos.z - waterOrigin.z
    };
    const waterHit = raycastTerrain(waterOrigin, waterDir, field);
    expect(waterHit).not.toBeNull();
    expect(waterHit!.surface).toBe("water");
    expect(waterHit!.y).toBeCloseTo(WATER_LEVEL, 5);
    const waterPicked = field.pickTileFromWorldPoint(waterHit!.x, waterHit!.z);
    expect(waterPicked?.q).toBe(waterTile.q);
    expect(waterPicked?.r).toBe(waterTile.r);

    // Ray pointing skyward away from the map returns null
    const missHit = raycastTerrain({ x: 0, y: 20, z: 0 }, { x: 0, y: 1, z: 0 }, field);
    expect(missHit).toBeNull();
  });

  it("avoids abrupt height discontinuities across land/water and mountain tile boundaries", () => {
    const mountain = hexMap.tiles.find((t) => t.terrain === "MOUNTAINS" && !t.isPass)!;
    const mPos = axialToWorld(mountain, HEX_RADIUS);
    const apothem = (HEX_RADIUS * Math.sqrt(3)) / 2;
    // Straddle exact hex boundary at apothem with tiny 0.002 step — must have no cliff-step discontinuity
    const hInside = field.sampleHeight(mPos.x + apothem - 0.001, mPos.z);
    const hOutside = field.sampleHeight(mPos.x + apothem + 0.001, mPos.z);
    expect(Math.abs(hOutside - hInside)).toBeLessThan(0.03);

    // Also straddle a COAST / land boundary
    const coastNextToLand = hexMap.tiles.find((t, idx) => {
      if (t.terrain !== "COAST") return false;
      const east = hexMap.getNeighborIndex(idx, 0);
      return east !== -1 && hexMap.tiles[east]!.terrain !== "COAST" && hexMap.tiles[east]!.terrain !== "DEEP_SEA";
    });
    if (coastNextToLand) {
      const cPos = axialToWorld(coastNextToLand, HEX_RADIUS);
      const cIn = field.sampleHeight(cPos.x + apothem - 0.001, cPos.z);
      const cOut = field.sampleHeight(cPos.x + apothem + 0.001, cPos.z);
      expect(Math.abs(cOut - cIn)).toBeLessThan(0.03);
    }
  });
});
