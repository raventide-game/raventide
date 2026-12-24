import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  BOT_PERSONALITIES,
  HexMap,
  MAP_SCHEMA_VERSION,
  MAX_MAP_JSON_BYTES,
  MAX_MAP_PLAYERS,
  MAX_MAP_TILES,
  NORTH_SEA_RIM_MAP,
  RIVERS_OF_THE_RUS_MAP,
  NORTHERN_EUROPE_MAP,
  TWIN_FJORDS_MAP,
  TsBotPlanner,
  TsPathfinder,
  applyTurnBatch,
  compareAxial,
  computeStateHash,
  createInitialState,
  evaluateStartBalance,
  getBuiltinMap,
  isWaterTerrain,
  listBuiltinMaps,
  parseMapJson,
  serializeMapJson,
  validateMap,
  type MapDefinition,
  type NewGameConfig
} from "../index.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MAPS_DATA_DIR = path.resolve(HERE, "../maps/data");
const utf8Decoder = new TextDecoder("utf-8", { fatal: true });

function readUtf8(filePath: string): string {
  return utf8Decoder.decode(readFileSync(filePath));
}

describe("M8 Full Handcrafted Map Suite & Validator", () => {
  it("lists all 4 handcrafted built-in maps in the registry", () => {
    const maps = listBuiltinMaps();
    expect(maps.map((m) => m.id)).toEqual([
      "twin-fjords",
      "north-sea-rim",
      "rivers-of-the-rus",
      "northern-europe"
    ]);
    expect(getBuiltinMap("twin-fjords")).toBe(TWIN_FJORDS_MAP);
    expect(getBuiltinMap("north-sea-rim")).toBe(NORTH_SEA_RIM_MAP);
    expect(getBuiltinMap("rivers-of-the-rus")).toBe(RIVERS_OF_THE_RUS_MAP);
    expect(getBuiltinMap("northern-europe")).toBe(NORTHERN_EUROPE_MAP);
  });

  it("validates all 4 handcrafted maps and verifies disk JSON parity", () => {
    const expectedFiles: ReadonlyArray<readonly [MapDefinition, string, number, number]> = [
      [TWIN_FJORDS_MAP, "twin-fjords.json", 4, 1728],
      [NORTH_SEA_RIM_MAP, "north-sea-rim.json", 6, 2640],
      [RIVERS_OF_THE_RUS_MAP, "rivers-of-the-rus.json", 8, 3264],
      [NORTHERN_EUROPE_MAP, "northern-europe.json", 8, 9984]
    ];

    const pathfinder = new TsPathfinder();

    for (const [mapDef, filename, expectedStarts, expectedTiles] of expectedFiles) {
      const validation = validateMap(mapDef);
      expect(validation, `Map ${mapDef.id} errors: ${validation.errors.join("; ")}`).toEqual({
        valid: true,
        errors: []
      });

      expect(mapDef.starts.length).toBe(expectedStarts);
      expect(mapDef.maxPlayers).toBe(expectedStarts);
      expect(mapDef.tiles.length).toBe(expectedTiles);

      const hexMap = HexMap.fromDefinition(mapDef);
      for (let i = 1; i < mapDef.starts.length; i++) {
        const res = pathfinder.findPath(hexMap, mapDef.starts[0]!, mapDef.starts[i]!, "amphibious");
        expect(res.found, `${mapDef.id}: start 0 -> ${i} unreachable`).toBe(true);
      }

      const balance = evaluateStartBalance(mapDef);
      expect(
        balance.balanced,
        `${mapDef.id} unbalanced: ratio=${balance.scoreRatio.toFixed(3)}, min=${balance.minScore}, max=${balance.maxScore}, minDist=${balance.minPairwiseDistance}`
      ).toBe(true);
      expect(balance.scoreRatio).toBeLessThanOrEqual(1.6);
      expect(balance.minPairwiseDistance).toBeGreaterThanOrEqual(7);
      for (const entry of balance.starts) {
        expect(entry.score).toBeGreaterThan(0);
      }

      // Every DEEP_SEA tile must be buffered by COAST and never directly border land.
      let landAdjacentDeepSea = 0;
      for (let i = 0; i < hexMap.tiles.length; i++) {
        const tile = hexMap.tiles[i]!;
        if (tile.terrain !== "DEEP_SEA") continue;
        for (let d = 0; d < 6; d++) {
          const nIdx = hexMap.getNeighborIndex(i, d as 0 | 1 | 2 | 3 | 4 | 5);
          if (nIdx !== -1 && !isWaterTerrain(hexMap.tiles[nIdx]!.terrain)) {
            landAdjacentDeepSea++;
            break;
          }
        }
      }
      expect(landAdjacentDeepSea, `${mapDef.id} has land-adjacent DEEP_SEA tiles`).toBe(0);

      const rawJson = readUtf8(path.resolve(MAPS_DATA_DIR, filename));
      expect(rawJson.startsWith("{\n"), `${filename} must be pretty-printed JSON`).toBe(true);
      expect(rawJson.endsWith("\n"), `${filename} must end with trailing newline`).toBe(true);
      const parsed = parseMapJson(rawJson);
      expect(serializeMapJson(parsed)).toBe(serializeMapJson(mapDef));
    }
  });

  it("plays a deterministic 6-faction match on The North Sea Rim", () => {
    const hexMap = HexMap.fromDefinition(NORTH_SEA_RIM_MAP);
    const planner = new TsBotPlanner();
    const config: NewGameConfig = {
      seed: 80801,
      mapId: NORTH_SEA_RIM_MAP.id,
      factions: NORTH_SEA_RIM_MAP.starts.map((start, idx) =>
        idx === 0
          ? { id: `north-clan-${idx}`, name: `Clan ${start.name}`, isHuman: true }
          : {
              id: `north-clan-${idx}`,
              name: `Clan ${start.name}`,
              isHuman: false,
              botPersonality: BOT_PERSONALITIES[(idx - 1) % BOT_PERSONALITIES.length]!
            }
      )
    };

    const runMatch = () => {
      let state = createInitialState(config, hexMap);
      expect(state.settlements.length).toBe(6);
      expect(state.warbands.length).toBe(12);
      for (let t = 0; t < 4; t++) {
        const botCmds = planner.planAllBotsTurn(state, hexMap);
        const res = applyTurnBatch(
          state,
          {
            turn: state.turn,
            commands: botCmds
          },
          hexMap
        );
        state = res.state;
      }
      return computeStateHash(state);
    };

    expect(runMatch()).toBe(runMatch());
  });

  it("plays a deterministic 8-faction match on Rivers of the Rus & Baltic", () => {
    const hexMap = HexMap.fromDefinition(RIVERS_OF_THE_RUS_MAP);
    const planner = new TsBotPlanner();
    const config: NewGameConfig = {
      seed: 80802,
      mapId: RIVERS_OF_THE_RUS_MAP.id,
      factions: RIVERS_OF_THE_RUS_MAP.starts.map((start, idx) =>
        idx === 0
          ? { id: `rus-clan-${idx}`, name: `Clan ${start.name}`, isHuman: true }
          : {
              id: `rus-clan-${idx}`,
              name: `Clan ${start.name}`,
              isHuman: false,
              botPersonality: BOT_PERSONALITIES[(idx - 1) % BOT_PERSONALITIES.length]!
            }
      )
    };

    const runMatch = () => {
      let state = createInitialState(config, hexMap);
      expect(state.settlements.length).toBe(8);
      expect(state.warbands.length).toBe(16);
      for (let t = 0; t < 4; t++) {
        const botCmds = planner.planAllBotsTurn(state, hexMap);
        const res = applyTurnBatch(
          state,
          {
            turn: state.turn,
            commands: botCmds
          },
          hexMap
        );
        state = res.state;
      }
      return computeStateHash(state);
    };

    expect(runMatch()).toBe(runMatch());
  });

  it("rejects tampered or invalid custom map JSON via parseMapJson", () => {
    const badRiver = JSON.parse(serializeMapJson(TWIN_FJORDS_MAP)) as {
      tiles: Array<{ riverEdges: number; terrain: string }>;
    };
    const landTile = badRiver.tiles.find((t) => t.terrain === "FARMLAND" && t.riverEdges === 0);
    expect(landTile).toBeDefined();
    landTile!.riverEdges = 1;
    expect(() => parseMapJson(JSON.stringify(badRiver))).toThrow(/Asymmetric river edge/);

    const badHarbor = JSON.parse(serializeMapJson(TWIN_FJORDS_MAP)) as {
      tiles: Array<{ hasHarbor?: boolean; settlementName?: string }>;
    };
    const inland = badHarbor.tiles.find((t) => t.settlementName === "Midgard Crossing");
    expect(inland).toBeDefined();
    inland!.hasHarbor = true;
    expect(() => parseMapJson(JSON.stringify(badHarbor))).toThrow(/no adjacent COAST/);
  });

  it("enforces DoS bounds (MAX_MAP_JSON_BYTES, MAX_MAP_TILES, MAX_MAP_PLAYERS)", () => {
    expect(MAX_MAP_JSON_BYTES).toBe(2 * 1024 * 1024);
    expect(MAX_MAP_TILES).toBe(16384);
    expect(MAX_MAP_PLAYERS).toBe(16);

    // Non-string input to parseMapJson
    expect(() => parseMapJson(null as unknown as string)).toThrow(/must be a string/i);
    expect(() => parseMapJson(12345 as unknown as string)).toThrow(/must be a string/i);

    // Oversized JSON payload rejected before JSON.parse (ASCII and multi-byte UTF-8)
    const hugeAscii = " ".repeat(MAX_MAP_JSON_BYTES + 1);
    expect(() => parseMapJson(hugeAscii)).toThrow(/exceeds/i);
    const hugeUtf8 = "\u2603".repeat(Math.floor(MAX_MAP_JSON_BYTES / 3) + 1);
    expect(hugeUtf8.length).toBeLessThan(MAX_MAP_JSON_BYTES);
    expect(() => parseMapJson(hugeUtf8)).toThrow(/exceeds/i);

    // Oversized tile array rejected by validateMap
    const tooManyTiles = Array.from({ length: MAX_MAP_TILES + 1 }, (_, i) => ({
      q: i,
      r: 0,
      terrain: "FARMLAND",
      elevation: 1,
      riverEdges: 0
    }));
    const tileBoundRes = validateMap({
      schemaVersion: MAP_SCHEMA_VERSION,
      id: "too-many-tiles",
      name: "Too Many Tiles",
      description: "Exceeds MAX_MAP_TILES",
      minPlayers: 2,
      maxPlayers: 2,
      tiles: tooManyTiles,
      starts: [
        { slot: 0, q: 0, r: 0, name: "A" },
        { slot: 1, q: 1, r: 0, name: "B" }
      ]
    });
    expect(tileBoundRes.valid).toBe(false);
    expect(tileBoundRes.errors.some((e) => /MAX_MAP_TILES/i.test(e))).toBe(true);

    // Oversized player / start counts rejected by validateMap
    const tooManyStarts = Array.from({ length: MAX_MAP_PLAYERS + 1 }, (_, i) => ({
      slot: i,
      q: i,
      r: 0,
      name: `Hold ${i}`
    }));
    const playerBoundRes = validateMap({
      schemaVersion: MAP_SCHEMA_VERSION,
      id: "too-many-players",
      name: "Too Many Players",
      description: "Exceeds MAX_MAP_PLAYERS",
      minPlayers: MAX_MAP_PLAYERS + 1,
      maxPlayers: MAX_MAP_PLAYERS + 1,
      tiles: Array.from({ length: MAX_MAP_PLAYERS + 1 }, (_, i) => ({
        q: i,
        r: 0,
        terrain: "SETTLEMENT",
        elevation: 1,
        riverEdges: 0,
        settlementName: `Hold ${i}`
      })),
      starts: tooManyStarts
    });
    expect(playerBoundRes.valid).toBe(false);
    expect(playerBoundRes.errors.some((e) => /MAX_MAP_PLAYERS/i.test(e))).toBe(true);
  });

  it("enforces strict metadata, prototype-key, control-char, and flag validation", () => {
    const baseValid = {
      schemaVersion: MAP_SCHEMA_VERSION,
      id: "valid-id",
      name: "Valid Name",
      description: "Valid description",
      minPlayers: 2,
      maxPlayers: 2,
      tiles: [
        { q: 0, r: 0, terrain: "SETTLEMENT", elevation: 1, riverEdges: 0, settlementName: "Alpha" },
        { q: 1, r: 0, terrain: "SETTLEMENT", elevation: 1, riverEdges: 0, settlementName: "Beta" }
      ],
      starts: [
        { slot: 0, q: 0, r: 0, name: "Alpha" },
        { slot: 1, q: 1, r: 0, name: "Beta" }
      ]
    };

    // Forbidden prototype keys in id
    for (const badId of ["__proto__", "constructor", "prototype", "  __proto__  "]) {
      const res = validateMap({ ...baseValid, id: badId });
      expect(res.valid, `id=${badId} should fail`).toBe(false);
    }

    // Forbidden own property on parsed root object
    const rootProtoJson = `{"__proto__":{"polluted":true},${JSON.stringify(baseValid).slice(1)}`;
    expect(() => parseMapJson(rootProtoJson)).toThrow(/forbidden/i);

    // Control characters in id, name, settlementName, start.name
    expect(validateMap({ ...baseValid, id: "bad\nid" }).valid).toBe(false);
    expect(validateMap({ ...baseValid, name: "bad\x00name" }).valid).toBe(false);
    expect(
      validateMap({
        ...baseValid,
        tiles: [
          { ...baseValid.tiles[0]!, settlementName: "Bad\tHold" },
          baseValid.tiles[1]!
        ]
      }).valid
    ).toBe(false);
    expect(
      validateMap({
        ...baseValid,
        starts: [{ ...baseValid.starts[0]!, name: "Bad\x7fStart" }, baseValid.starts[1]!]
      }).valid
    ).toBe(false);

    // Max length bounds
    expect(validateMap({ ...baseValid, id: "a".repeat(129) }).valid).toBe(false);
    expect(validateMap({ ...baseValid, name: "n".repeat(129) }).valid).toBe(false);
    expect(validateMap({ ...baseValid, description: "d".repeat(1025) }).valid).toBe(false);
    expect(
      validateMap({
        ...baseValid,
        tiles: [
          { ...baseValid.tiles[0]!, settlementName: "s".repeat(97) },
          baseValid.tiles[1]!
        ]
      }).valid
    ).toBe(false);
    expect(
      validateMap({
        ...baseValid,
        starts: [{ ...baseValid.starts[0]!, name: "p".repeat(97) }, baseValid.starts[1]!]
      }).valid
    ).toBe(false);

    // Reject isPass: false on non-MOUNTAINS and hasHarbor: false on non-SETTLEMENT
    expect(
      validateMap({
        ...baseValid,
        tiles: [
          ...baseValid.tiles,
          { q: 0, r: 1, terrain: "FARMLAND", elevation: 1, riverEdges: 0, isPass: false }
        ]
      }).valid
    ).toBe(false);
    expect(
      validateMap({
        ...baseValid,
        tiles: [
          ...baseValid.tiles,
          { q: 0, r: 1, terrain: "COAST", elevation: 0, riverEdges: 0, hasHarbor: false }
        ]
      }).valid
    ).toBe(false);
  });

  it("canonicalizes, trims, sorts, strips false flags, and freezes parseMapJson output", () => {
    const unsortedJson = JSON.stringify({
      schemaVersion: MAP_SCHEMA_VERSION,
      id: "  canonical-test  ",
      name: "  Canonical Map  ",
      description: "  Trimmed description  ",
      minPlayers: 2,
      maxPlayers: 2,
      tiles: [
        {
          q: 1,
          r: 1,
          terrain: "MOUNTAINS",
          elevation: 3,
          riverEdges: 0,
          isPass: false
        },
        {
          q: 1,
          r: 0,
          terrain: "SETTLEMENT",
          elevation: 1,
          riverEdges: 0,
          settlementName: "  Beta Hold  ",
          hasHarbor: false
        },
        {
          q: 0,
          r: 0,
          terrain: "SETTLEMENT",
          elevation: 1,
          riverEdges: 0,
          settlementName: "  Alpha Hold  ",
          hasHarbor: true
        },
        {
          q: 0,
          r: 1,
          terrain: "COAST",
          elevation: 0,
          riverEdges: 0
        }
      ],
      starts: [
        { slot: 1, q: 1, r: 0, name: "  Beta Hold  " },
        { slot: 0, q: 0, r: 0, name: "  Alpha Hold  " }
      ]
    });

    const parsed = parseMapJson(unsortedJson);
    expect(parsed.id).toBe("canonical-test");
    expect(parsed.name).toBe("Canonical Map");
    expect(parsed.description).toBe("Trimmed description");

    // Tiles sorted by compareAxial
    const expectedOrder = [...parsed.tiles].sort(compareAxial);
    expect(parsed.tiles).toEqual(expectedOrder);

    // Starts sorted by slot and trimmed
    expect(parsed.starts).toEqual([
      { slot: 0, q: 0, r: 0, name: "Alpha Hold" },
      { slot: 1, q: 1, r: 0, name: "Beta Hold" }
    ]);

    // False optional flags stripped; true flags kept; settlementName trimmed
    const alpha = parsed.tiles.find((t) => t.q === 0 && t.r === 0)!;
    const beta = parsed.tiles.find((t) => t.q === 1 && t.r === 0)!;
    const peak = parsed.tiles.find((t) => t.q === 1 && t.r === 1)!;
    expect(alpha.settlementName).toBe("Alpha Hold");
    expect(alpha.hasHarbor).toBe(true);
    expect(beta.settlementName).toBe("Beta Hold");
    expect(Object.hasOwn(beta, "hasHarbor")).toBe(false);
    expect(Object.hasOwn(peak, "isPass")).toBe(false);

    // Deeply frozen
    expect(Object.isFrozen(parsed)).toBe(true);
    expect(Object.isFrozen(parsed.tiles)).toBe(true);
    expect(Object.isFrozen(parsed.starts)).toBe(true);
    for (const tile of parsed.tiles) {
      expect(Object.isFrozen(tile)).toBe(true);
    }
    for (const start of parsed.starts) {
      expect(Object.isFrozen(start)).toBe(true);
    }
  });
});
