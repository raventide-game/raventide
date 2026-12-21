import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  applyTurnBatch,
  createInitialState,
  HexMap,
  isWaterTerrain,
  parseMapJson,
  serializeMapJson,
  sha256Hex,
  TsBotPlanner,
  TsPathfinder,
  validateMap,
  type BotPersonality,
  type IMapGenerator
} from "../index.js";
import {
  evaluateStartBalance,
  generateProceduralMap,
  MAP_CLIMATES,
  MAP_SIZE_PRESETS,
  TsMapGenerator,
  type MapClimate,
  type MapSizePreset,
  type ProceduralMapConfig
} from "../maps/proceduralGen.js";

interface SeedMatrixCase {
  readonly seed: number;
  readonly size: MapSizePreset;
  readonly climate: MapClimate;
  readonly playerCount: number;
}

const SEED_MATRIX: readonly SeedMatrixCase[] = [
  // Small (22x16, 2-4 players) - 9 distinct seeds
  { seed: 1001, size: "small", climate: "fjord", playerCount: 2 },
  { seed: 1002, size: "small", climate: "fjord", playerCount: 4 },
  { seed: 1003, size: "small", climate: "fjord", playerCount: 3 },
  { seed: 2001, size: "small", climate: "north_sea", playerCount: 2 },
  { seed: 2002, size: "small", climate: "north_sea", playerCount: 4 },
  { seed: 2003, size: "small", climate: "north_sea", playerCount: 4 },
  { seed: 3001, size: "small", climate: "riverlands", playerCount: 2 },
  { seed: 3002, size: "small", climate: "riverlands", playerCount: 4 },
  { seed: 3003, size: "small", climate: "riverlands", playerCount: 3 },
  // Medium (28x20, 2-6 players) - 9 distinct seeds
  { seed: 4001, size: "medium", climate: "fjord", playerCount: 4 },
  { seed: 4002, size: "medium", climate: "fjord", playerCount: 6 },
  { seed: 4003, size: "medium", climate: "fjord", playerCount: 5 },
  { seed: 5001, size: "medium", climate: "north_sea", playerCount: 4 },
  { seed: 5002, size: "medium", climate: "north_sea", playerCount: 6 },
  { seed: 5003, size: "medium", climate: "north_sea", playerCount: 6 },
  { seed: 6001, size: "medium", climate: "riverlands", playerCount: 4 },
  { seed: 6002, size: "medium", climate: "riverlands", playerCount: 6 },
  { seed: 6003, size: "medium", climate: "riverlands", playerCount: 5 },
  // Large (34x24, 2-8 players) - 9 distinct seeds
  { seed: 7001, size: "large", climate: "fjord", playerCount: 6 },
  { seed: 7002, size: "large", climate: "fjord", playerCount: 8 },
  { seed: 7003, size: "large", climate: "fjord", playerCount: 8 },
  { seed: 8001, size: "large", climate: "north_sea", playerCount: 6 },
  { seed: 8002, size: "large", climate: "north_sea", playerCount: 8 },
  { seed: 8003, size: "large", climate: "north_sea", playerCount: 8 },
  { seed: 9001, size: "large", climate: "riverlands", playerCount: 6 },
  { seed: 9002, size: "large", climate: "riverlands", playerCount: 8 },
  { seed: 9003, size: "large", climate: "riverlands", playerCount: 8 }
];

describe("M8 Seeded Procedural Map Generator", () => {
  it("exposes expected size presets, climates, and IMapGenerator implementation", () => {
    expect(MAP_SIZE_PRESETS.small).toEqual({
      width: 22,
      height: 16,
      minPlayers: 2,
      maxPlayers: 4
    });
    expect(MAP_SIZE_PRESETS.medium).toEqual({
      width: 28,
      height: 20,
      minPlayers: 2,
      maxPlayers: 6
    });
    expect(MAP_SIZE_PRESETS.large).toEqual({
      width: 34,
      height: 24,
      minPlayers: 2,
      maxPlayers: 8
    });
    expect(MAP_CLIMATES).toEqual(["fjord", "north_sea", "riverlands"]);

    const gen: IMapGenerator = new TsMapGenerator();
    expect(gen.backend).toBe("ts");

    const cfg: ProceduralMapConfig = {
      seed: 4242,
      size: "small",
      climate: "fjord",
      playerCount: 4,
      id: "custom-fjord-4242",
      name: "Custom Fjordlands"
    };
    const fromClass = gen.generate(cfg);
    const fromHelper = generateProceduralMap(cfg);

    expect(fromClass.id).toBe("custom-fjord-4242");
    expect(fromClass.name).toBe("Custom Fjordlands");
    expect(serializeMapJson(fromClass)).toBe(serializeMapJson(fromHelper));

    // Defaults when climate & playerCount are omitted, plus edge seeds
    for (const edgeSeed of [0, 0xffffffff]) {
      const def = gen.generate({ seed: edgeSeed, size: "small" });
      expect(validateMap(def)).toEqual({ valid: true, errors: [] });
      expect(def.starts.length).toBe(MAP_SIZE_PRESETS.small.maxPlayers);
      expect(def.id).toContain("fjord");
    }
  });

  it("rejects invalid player counts, seeds, prototype keys, and malformed config cleanly", () => {
    const gen = new TsMapGenerator();
    expect(() => gen.generate({ seed: 1, size: "small", playerCount: 1 })).toThrow(RangeError);
    expect(() => gen.generate({ seed: 1, size: "small", playerCount: 5 })).toThrow(RangeError);
    expect(() => gen.generate({ seed: 1, size: "medium", playerCount: 7 })).toThrow(RangeError);
    expect(() => gen.generate({ seed: 1, size: "large", playerCount: 9 })).toThrow(RangeError);
    expect(() => gen.generate({ seed: 1, size: "small", playerCount: 2.5 })).toThrow(RangeError);

    // Non-plain-object config
    expect(() => gen.generate(null as unknown as ProceduralMapConfig)).toThrow();
    expect(() => gen.generate([] as unknown as ProceduralMapConfig)).toThrow();
    expect(() => gen.generate("bad" as unknown as ProceduralMapConfig)).toThrow();

    // Prototype keys as size or climate
    for (const protoKey of ["constructor", "toString", "__proto__", "prototype"]) {
      expect(() =>
        gen.generate({ seed: 1, size: protoKey as unknown as MapSizePreset })
      ).toThrow(RangeError);
      expect(() =>
        gen.generate({ seed: 1, size: "small", climate: protoKey as unknown as MapClimate })
      ).toThrow(RangeError);
    }

    // Invalid seeds must throw RangeError
    for (const badSeed of [
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      -1,
      1.5,
      0x100000000,
      "42" as unknown as number,
      null as unknown as number
    ]) {
      expect(() => gen.generate({ seed: badSeed, size: "small" })).toThrow(RangeError);
    }

    // Invalid optional id and name
    expect(() => gen.generate({ seed: 1, size: "small", id: "" })).toThrow(RangeError);
    expect(() => gen.generate({ seed: 1, size: "small", id: "   " })).toThrow(RangeError);
    expect(() => gen.generate({ seed: 1, size: "small", id: "x".repeat(81) })).toThrow(RangeError);
    expect(() => gen.generate({ seed: 1, size: "small", id: "bad\nid" })).toThrow(RangeError);
    expect(() => gen.generate({ seed: 1, size: "small", id: "__proto__" })).toThrow(RangeError);
    expect(() => gen.generate({ seed: 1, size: "small", id: "constructor" })).toThrow(RangeError);
    expect(() => gen.generate({ seed: 1, size: "small", id: "prototype" })).toThrow(RangeError);
    expect(() =>
      gen.generate({ seed: 1, size: "small", id: 123 as unknown as string })
    ).toThrow(RangeError);

    expect(() => gen.generate({ seed: 1, size: "small", name: "" })).toThrow(RangeError);
    expect(() => gen.generate({ seed: 1, size: "small", name: "   " })).toThrow(RangeError);
    expect(() => gen.generate({ seed: 1, size: "small", name: "n".repeat(121) })).toThrow(
      RangeError
    );
    expect(() => gen.generate({ seed: 1, size: "small", name: "bad\x00name" })).toThrow(
      RangeError
    );
    expect(() =>
      gen.generate({ seed: 1, size: "small", name: 456 as unknown as string })
    ).toThrow(RangeError);
  });

  it("uses zero libm transcendental Math functions in proceduralGen.ts for cross-platform determinism", () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const source = new TextDecoder("utf-8", { fatal: true }).decode(
      readFileSync(path.resolve(here, "../maps/proceduralGen.ts"))
    );
    const forbidden = /\bMath\.(sin|cos|tan|exp|pow|log)\b/g;
    const matches = source.match(forbidden) ?? [];
    expect(matches).toEqual([]);
  });

  it("generates 27 distinct valid, connected, balanced maps across all sizes and climates", () => {
    const gen = new TsMapGenerator();
    const pathfinder = new TsPathfinder();

    for (const tc of SEED_MATRIX) {
      const mapDef = gen.generate(tc);
      const preset = MAP_SIZE_PRESETS[tc.size];

      // 1. Schema & validator check
      const validation = validateMap(mapDef);
      expect(
        validation,
        `seed=${tc.seed} size=${tc.size} climate=${tc.climate} p=${tc.playerCount}: ${validation.errors.join("; ")}`
      ).toEqual({ valid: true, errors: [] });

      // 2. Grid dimensions & starts
      expect(mapDef.tiles.length).toBe(preset.width * preset.height);
      expect(mapDef.starts.length).toBe(tc.playerCount);
      expect(mapDef.minPlayers).toBe(preset.minPlayers);
      expect(mapDef.maxPlayers).toBe(tc.playerCount);

      const startNames = new Set(mapDef.starts.map((s) => s.name));
      expect(startNames.size).toBe(tc.playerCount);

      // 3. Neutral settlements (2-4 beyond player starts)
      const settlementTiles = mapDef.tiles.filter((t) => t.terrain === "SETTLEMENT");
      const neutralCount = settlementTiles.length - tc.playerCount;
      expect(neutralCount).toBeGreaterThanOrEqual(2);
      expect(neutralCount).toBeLessThanOrEqual(4);

      // 4. Amphibious reachability from start 0 to all other starts
      const hexMap = HexMap.fromDefinition(mapDef);
      const anchor = mapDef.starts[0]!;
      for (let i = 1; i < mapDef.starts.length; i++) {
        const target = mapDef.starts[i]!;
        const path = pathfinder.findPath(hexMap, anchor, target, "amphibious");
        expect(
          path.found,
          `Start ${i} unreachable from start 0 for seed=${tc.seed} (${tc.size}/${tc.climate})`
        ).toBe(true);
      }

      // 5. Start balance fairness
      const balance = evaluateStartBalance(mapDef);
      expect(balance.starts.length).toBe(tc.playerCount);
      expect(
        balance.minPairwiseDistance,
        `minPairwiseDistance too small for seed=${tc.seed} (${tc.size}/${tc.climate})`
      ).toBeGreaterThanOrEqual(5);
      expect(
        balance.scoreRatio,
        `scoreRatio ${balance.scoreRatio} too wide for seed=${tc.seed} (${tc.size}/${tc.climate})`
      ).toBeLessThanOrEqual(1.6);
      expect(balance.balanced).toBe(true);

      for (const entry of balance.starts) {
        expect(entry.fertileTiles).toBeGreaterThanOrEqual(2);
        expect(entry.resourceTiles).toBeGreaterThanOrEqual(1);
        expect(entry.score).toBeGreaterThan(0);
      }

      // 6. Rivers present and valid, and 0 land-adjacent DEEP_SEA tiles
      const riverTileCount = mapDef.tiles.filter((t) => t.riverEdges > 0).length;
      expect(riverTileCount).toBeGreaterThan(0);

      let landAdjDeepSea = 0;
      for (let i = 0; i < hexMap.tiles.length; i++) {
        if (hexMap.tiles[i]!.terrain !== "DEEP_SEA") continue;
        for (let d = 0; d < 6; d++) {
          const nIdx = hexMap.getNeighborIndex(i, d as 0 | 1 | 2 | 3 | 4 | 5);
          if (nIdx !== -1 && !isWaterTerrain(hexMap.tiles[nIdx]!.terrain)) {
            landAdjDeepSea++;
            break;
          }
        }
      }
      expect(
        landAdjDeepSea,
        `seed=${tc.seed} (${tc.size}/${tc.climate}) has land-adjacent DEEP_SEA`
      ).toBe(0);

      // 7. JSON serialization round-trip
      const json = serializeMapJson(mapDef);
      const parsed = parseMapJson(json);
      expect(serializeMapJson(parsed)).toBe(json);
    }
  });

  it("is strictly deterministic for identical inputs and sensitive to seed & climate", () => {
    const gen = new TsMapGenerator();

    const cfg: ProceduralMapConfig = {
      seed: 13379001,
      size: "medium",
      climate: "north_sea",
      playerCount: 6
    };
    const mapA = gen.generate(cfg);
    const mapB = gen.generate(cfg);

    const jsonA = serializeMapJson(mapA);
    const jsonB = serializeMapJson(mapB);
    expect(jsonA).toBe(jsonB);
    expect(sha256Hex(jsonA)).toBe(sha256Hex(jsonB));

    const mapDiffSeed = gen.generate({ ...cfg, seed: 13379002 });
    expect(sha256Hex(serializeMapJson(mapDiffSeed))).not.toBe(sha256Hex(jsonA));

    const mapDiffClimate = gen.generate({ ...cfg, climate: "riverlands" });
    expect(sha256Hex(serializeMapJson(mapDiffClimate))).not.toBe(sha256Hex(jsonA));
  });

  it("produces distinct geographic signatures per climate", () => {
    const gen = new TsMapGenerator();

    const fjord = gen.generate({ seed: 555, size: "medium", climate: "fjord", playerCount: 4 });
    const northSea = gen.generate({
      seed: 555,
      size: "medium",
      climate: "north_sea",
      playerCount: 4
    });
    const riverlands = gen.generate({
      seed: 555,
      size: "medium",
      climate: "riverlands",
      playerCount: 4
    });

    const isWater = (t: string) => t === "DEEP_SEA" || t === "COAST";
    const landCount = (m: typeof fjord) => m.tiles.filter((t) => !isWater(t.terrain)).length;

    // Riverlands should be more continental than North Sea
    expect(landCount(riverlands)).toBeGreaterThan(landCount(northSea));

    // Fjord has northern tundra/highlands and southern water
    const fjordNorthTundraOrHigh = fjord.tiles.filter(
      (t) => t.r <= 4 && (t.terrain === "TUNDRA" || t.terrain === "HILLS" || t.terrain === "MOUNTAINS")
    ).length;
    const fjordSouthWater = fjord.tiles.filter((t) => t.r >= 16 && isWater(t.terrain)).length;
    expect(fjordNorthTundraOrHigh).toBeGreaterThan(10);
    expect(fjordSouthWater).toBeGreaterThan(10);

    // North Sea has water in the central basin
    const northSeaCenterWater = northSea.tiles.filter((t) => {
      const col = t.q + Math.floor(t.r / 2);
      return t.r >= 6 && t.r <= 13 && col >= 9 && col <= 18 && isWater(t.terrain);
    }).length;
    expect(northSeaCenterWater).toBeGreaterThan(15);

    // Riverlands has western coast water and substantial rivers
    const riverlandsWestWater = riverlands.tiles.filter((t) => {
      const col = t.q + Math.floor(t.r / 2);
      return col <= 4 && isWater(t.terrain);
    }).length;
    const riverlandsRiverTiles = riverlands.tiles.filter((t) => t.riverEdges > 0).length;
    expect(riverlandsWestWater).toBeGreaterThan(10);
    expect(riverlandsRiverTiles).toBeGreaterThanOrEqual(10);
  });

  it("supports full 3-turn simulation cleanly on 4p Small, 6p Medium, and 8p Large maps", () => {
    const gen = new TsMapGenerator();
    const planner = new TsBotPlanner();
    const personalities: readonly BotPersonality[] = [
      "BERSERKER_RAIDER",
      "CUNNING_OPPORTUNIST",
      "MERCHANT_JARL",
      "STEADFAST_BUILDER",
      "FAITH_ZEALOT",
      "BERSERKER_RAIDER",
      "MERCHANT_JARL",
      "STEADFAST_BUILDER"
    ];

    const scenarios: readonly ProceduralMapConfig[] = [
      { seed: 8101, size: "small", climate: "fjord", playerCount: 4 },
      { seed: 8202, size: "medium", climate: "north_sea", playerCount: 6 },
      { seed: 8303, size: "large", climate: "riverlands", playerCount: 8 }
    ];

    for (const cfg of scenarios) {
      const def = gen.generate(cfg);
      const hexMap = HexMap.fromDefinition(def);
      const count = cfg.playerCount!;

      const runSim = () => {
        let state = createInitialState(
          {
            seed: cfg.seed,
            mapId: def.id,
            factions: Array.from({ length: count }, (_, idx) =>
              idx === 0
                ? {
                    id: `clan-${idx + 1}`,
                    name: `Clan ${idx + 1}`,
                    isHuman: true
                  }
                : {
                    id: `clan-${idx + 1}`,
                    name: `Clan ${idx + 1}`,
                    isHuman: false,
                    botPersonality: personalities[idx % personalities.length]!
                  }
            )
          },
          hexMap
        );

        expect(state.factions.length).toBe(count);
        expect(state.settlements.length).toBe(count);
        expect(state.warbands.length).toBe(count * 2);

        let lastHash = "";
        for (let t = 0; t < 3; t++) {
          const botCmds = planner.planAllBotsTurn(state, hexMap);
          const humanCmd = { type: "NOOP" as const, factionId: "clan-1" };
          const res = applyTurnBatch(
            state,
            { turn: state.turn, commands: [humanCmd, ...botCmds] },
            hexMap
          );
          state = res.state;
          lastHash = res.stateHash;
        }
        return { state, lastHash };
      };

      const run1 = runSim();
      const run2 = runSim();

      expect(run1.state.turn).toBe(4);
      expect(run1.lastHash).toBe(run2.lastHash);
    }
  });
});
