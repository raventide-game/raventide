import { describe, expect, it } from "vitest";
import { serializeMapJson, sha256Hex, validateMap } from "../index.js";
import {
  MAP_CLIMATES,
  TsMapGenerator,
  type MapClimate
} from "../maps/proceduralGen.js";

describe("M8 Large 8-Player Procedural Map Generation Performance Guard (< 500 ms)", () => {
  it("generates 10 Large (34x24, 8-player) maps across climates with max time strictly < 500 ms", () => {
    const gen = new TsMapGenerator();

    // Warmup JIT
    gen.generate({ seed: 90000, size: "large", climate: "fjord", playerCount: 8 });

    const timingsMs: number[] = [];
    const seeds = [90101, 90102, 90103, 90104, 90105, 90106, 90107, 90108, 90109, 90110];
    const maps = [];

    for (let i = 0; i < seeds.length; i++) {
      const seed = seeds[i]!;
      const climate: MapClimate = MAP_CLIMATES[i % MAP_CLIMATES.length]!;
      const t0 = performance.now();
      const map = gen.generate({
        seed,
        size: "large",
        climate,
        playerCount: 8
      });
      const elapsed = performance.now() - t0;
      timingsMs.push(elapsed);
      maps.push(map);
    }

    const minMs = Math.min(...timingsMs);
    const maxMs = Math.max(...timingsMs);
    const avgMs = timingsMs.reduce((acc, v) => acc + v, 0) / timingsMs.length;

    console.info(
      `[M8 MapGen Perf] Large 8p (n=${seeds.length}): min=${minMs.toFixed(2)}ms avg=${avgMs.toFixed(2)}ms max=${maxMs.toFixed(2)}ms`
    );

    for (const map of maps) {
      const validation = validateMap(map);
      expect(validation).toEqual({ valid: true, errors: [] });
      expect(map.starts.length).toBe(8);
    }

    // Determinism check on first benchmarked seed
    const repeat = gen.generate({
      seed: seeds[0]!,
      size: "large",
      climate: MAP_CLIMATES[0]!,
      playerCount: 8
    });
    expect(sha256Hex(serializeMapJson(repeat))).toBe(sha256Hex(serializeMapJson(maps[0]!)));

    expect(maxMs).toBeLessThan(500);
  });
});
