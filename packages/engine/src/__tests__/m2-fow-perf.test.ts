import { describe, expect, it } from "vitest";
import {
  computeFactionVisibility,
  HexMap,
  MAP_SCHEMA_VERSION,
  Xoshiro128StarStar,
  type MapTile,
  type ObserverSpec
} from "../index.js";

function buildLargeVisibilityMap(): HexMap {
  const width = 60;
  const height = 40;
  const rng = Xoshiro128StarStar.fromSeed(202602);
  const tiles: MapTile[] = [];

  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col++) {
      const q = col - Math.floor(row / 2);
      const r = row;
      const roll = rng.nextInt(100);
      let terrain: MapTile["terrain"] = "FARMLAND";
      let elevation: MapTile["elevation"] = 1;

      if (col === 0 || col === width - 1 || row === height - 1) {
        terrain = "DEEP_SEA";
        elevation = 0;
      } else if (col === 1 || col === width - 2 || row === height - 2) {
        terrain = "COAST";
        elevation = 0;
      } else if (roll < 10) {
        terrain = "MOUNTAINS";
        elevation = 3;
      } else if (roll < 28) {
        terrain = "HILLS";
        elevation = 2;
      } else if (roll < 48) {
        terrain = "DENSE_FOREST";
        elevation = 1;
      } else if (roll < 66) {
        terrain = "LIGHT_FOREST";
        elevation = 1;
      }

      tiles.push({ q, r, terrain, elevation, riverEdges: 0 });
    }
  }

  return HexMap.fromDefinition({
    schemaVersion: MAP_SCHEMA_VERSION,
    id: "perf-fow-large-8p",
    name: "Perf FoW Large 8P",
    description: "60x40 (2400-tile) 8-player FoW performance guard map",
    minPlayers: 2,
    maxPlayers: 8,
    tiles,
    starts: []
  });
}

describe("M2 3-Tier FoW & LoS Performance Guard (< 15 ms budget)", () => {
  it("recomputes full 3-tier visibility for 24 observers (warbands + scouts + holds) on a 2400-tile map under 15 ms", () => {
    const map = buildLargeVisibilityMap();
    const observers: ObserverSpec[] = [];
    for (let i = 0; i < 24; i++) {
      const tile = map.tiles[120 + i * 90]!;
      const isScout = i % 3 === 0;
      observers.push({
        coord: { q: tile.q, r: tile.r },
        clearRange: isScout ? 4 : 2,
        fogRange: isScout ? 5 : 3,
        detectsStealth: isScout,
        elevation: tile.elevation
      });
    }

    // Warmup JIT
    let explored: readonly number[] = [];
    for (let w = 0; w < 3; w++) {
      explored = computeFactionVisibility(map, explored, observers).exploredIndices;
    }

    const samplesMs: number[] = [];
    for (let run = 0; run < 9; run++) {
      const t0 = performance.now();
      const vis = computeFactionVisibility(map, explored, observers);
      samplesMs.push(performance.now() - t0);
      expect(vis.exploredIndices.length).toBeGreaterThan(200);
    }

    samplesMs.sort((a, b) => a - b);
    const medianMs = samplesMs[Math.floor(samplesMs.length / 2)]!;
    // PLAN.md M2/4.2 acceptance gate: < 15 ms per full-map LoS update on 8-player Large map.
    expect(medianMs).toBeLessThan(15);
  });
});
