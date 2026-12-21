import { describe, expect, it } from "vitest";
import {
  HexMap,
  isLandPassable,
  MAP_SCHEMA_VERSION,
  TsPathfinder,
  Xoshiro128StarStar,
  type AxialCoord,
  type MapTile
} from "../index.js";

function buildLargeBenchmarkMap(): HexMap {
  const width = 60;
  const height = 40;
  const rng = Xoshiro128StarStar.fromSeed(424242);
  const tiles: MapTile[] = [];

  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col++) {
      const q = col - Math.floor(row / 2);
      const r = row;
      const roll = rng.nextInt(100);
      let terrain: MapTile["terrain"] = "FARMLAND";
      let elevation: MapTile["elevation"] = 1;
      let isPass: boolean | undefined;

      if (col === 0 || col === width - 1 || row === height - 1) {
        terrain = "DEEP_SEA";
        elevation = 0;
      } else if (col === 1 || col === width - 2 || row === height - 2) {
        terrain = "COAST";
        elevation = 0;
      } else if (roll < 10) {
        terrain = "MOUNTAINS";
        elevation = 3;
        if (roll < 2) {
          isPass = true;
        }
      } else if (roll < 28) {
        terrain = "HILLS";
        elevation = 2;
      } else if (roll < 46) {
        terrain = "DENSE_FOREST";
        elevation = 1;
      } else if (roll < 64) {
        terrain = "LIGHT_FOREST";
        elevation = 1;
      } else if (roll < 74) {
        terrain = "TUNDRA";
        elevation = 1;
      }

      const tile: MapTile = isPass
        ? { q, r, terrain, elevation, riverEdges: 0, isPass }
        : { q, r, terrain, elevation, riverEdges: 0 };
      tiles.push(tile);
    }
  }

  return HexMap.fromDefinition({
    schemaVersion: MAP_SCHEMA_VERSION,
    id: "perf-large-8p",
    name: "Perf Large 8P",
    description: "60x40 (2400-tile) 8-player pathfinding performance guard map",
    minPlayers: 2,
    maxPlayers: 8,
    tiles,
    starts: []
  });
}

describe("M1 Pathfinding Performance Guard (< 15 ms budget)", () => {
  it("resolves a full 16-warband 8-player large-map path batch under 15 ms", () => {
    const largeMap = buildLargeBenchmarkMap();
    const pathfinder = new TsPathfinder();
    const width = 60;
    const height = 40;

    const pairs: Array<readonly [AxialCoord, AxialCoord]> = [];
    for (let i = 0; i < 16; i++) {
      const sRow = 2 + ((i * 2) % (height - 6));
      const gRow = height - 4 - ((i * 2) % (height - 6));
      let sCol = 3 + ((i * 3) % 12);
      let gCol = width - 4 - ((i * 3) % 12);
      while (!isLandPassable(largeMap.getTileAt(sCol - Math.floor(sRow / 2), sRow)!)) {
        sCol += 1;
      }
      while (!isLandPassable(largeMap.getTileAt(gCol - Math.floor(gRow / 2), gRow)!)) {
        gCol -= 1;
      }
      pairs.push([
        { q: sCol - Math.floor(sRow / 2), r: sRow },
        { q: gCol - Math.floor(gRow / 2), r: gRow }
      ]);
    }

    // Warmup JIT & lazy edge-cost cache.
    for (let w = 0; w < 3; w++) {
      for (const [s, g] of pairs) {
        pathfinder.findPath(largeMap, s, g, "land");
      }
    }

    const samplesMs: number[] = [];
    for (let run = 0; run < 7; run++) {
      const t0 = performance.now();
      for (const [s, g] of pairs) {
        const res = pathfinder.findPath(largeMap, s, g, "land");
        expect(res.found).toBe(true);
      }
      samplesMs.push(performance.now() - t0);
    }

    samplesMs.sort((a, b) => a - b);
    const medianMs = samplesMs[Math.floor(samplesMs.length / 2)]!;
    // PLAN.md M1 acceptance gate: < 15 ms per full-map path update on 8-player Large map.
    expect(medianMs).toBeLessThan(15);
  });
});
