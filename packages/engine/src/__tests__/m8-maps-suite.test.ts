import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  BOT_PERSONALITIES,
  HexMap,
  NORTH_SEA_RIM_MAP,
  RIVERS_OF_THE_RUS_MAP,
  TWIN_FJORDS_MAP,
  TsBotPlanner,
  TsPathfinder,
  applyTurnBatch,
  computeStateHash,
  createInitialState,
  evaluateStartBalance,
  getBuiltinMap,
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
  it("lists all 3 handcrafted built-in maps in the registry", () => {
    const maps = listBuiltinMaps();
    expect(maps.map((m) => m.id)).toEqual([
      "twin-fjords",
      "north-sea-rim",
      "rivers-of-the-rus"
    ]);
    expect(getBuiltinMap("twin-fjords")).toBe(TWIN_FJORDS_MAP);
    expect(getBuiltinMap("north-sea-rim")).toBe(NORTH_SEA_RIM_MAP);
    expect(getBuiltinMap("rivers-of-the-rus")).toBe(RIVERS_OF_THE_RUS_MAP);
  });

  it("validates all 3 handcrafted maps and verifies disk JSON parity", () => {
    const expectedFiles: ReadonlyArray<readonly [MapDefinition, string, number, number]> = [
      [TWIN_FJORDS_MAP, "twin-fjords.json", 4, 432],
      [NORTH_SEA_RIM_MAP, "north-sea-rim.json", 6, 660],
      [RIVERS_OF_THE_RUS_MAP, "rivers-of-the-rus.json", 8, 816]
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
      expect(balance.minPairwiseDistance).toBeGreaterThanOrEqual(6);
      for (const entry of balance.starts) {
        expect(entry.score).toBeGreaterThan(0);
      }

      const rawJson = readUtf8(path.resolve(MAPS_DATA_DIR, filename));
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
});
