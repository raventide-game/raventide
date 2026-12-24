import { describe, expect, it } from "vitest";
import {
  createInitialState,
  generateProceduralMap,
  getVillageActionPreview,
  HexMap,
  isValidGameState,
  MAP_SCHEMA_VERSION,
  MAP_SIZE_PRESETS,
  MAX_MAP_JSON_BYTES,
  MAX_MAP_TILES,
  MAX_FAITH_HOLDS,
  NORTHERN_EUROPE_MAP,
  parseMapJson,
  placeVillages,
  regrowVillages,
  serializeMapJson,
  validateMap,
  VILLAGE_CONSTANTS,
  getBuiltinMap,
  type GameState,
  type MapDefinition,
  type MapTile
} from "../index.js";

const offsetOf = (t: { q: number; r: number }) => ({ col: t.q + Math.floor(t.r / 2), row: t.r });

const inBritishIsles = (t: { q: number; r: number }) => {
  const { col, row } = offsetOf(t);
  return col <= 33 && row >= 38 && row <= 86;
};

const plainMap = (patch: (i: number) => Partial<MapTile>): MapDefinition => ({
  schemaVersion: MAP_SCHEMA_VERSION,
  id: "faith-test",
  name: "Faith Test",
  description: "",
  minPlayers: 2,
  maxPlayers: 2,
  tiles: Array.from({ length: 100 }, (_, i) => ({
    q: (i % 10) - Math.floor(Math.floor(i / 10) / 2),
    r: Math.floor(i / 10),
    terrain: "FARMLAND",
    elevation: 1,
    riverEdges: 0,
    ...patch(i)
  })),
  starts: [
    { slot: 0, q: 0, r: 0, name: "A" },
    { slot: 1, q: 5, r: 9, name: "B" }
  ]
});

const hold = (extra: Partial<MapTile>): Partial<MapTile> => ({
  terrain: "SETTLEMENT",
  settlementName: "Hold",
  ...extra
});

const christianMap = plainMap((i) =>
  i === 1 || i === 2 ? hold({ settlementName: `Abbey ${i}`, faith: "CHRISTIAN", realm: "Mercia" }) : {}
);

const newGame = (def: MapDefinition): GameState =>
  createInitialState(
    {
      seed: 5,
      mapId: def.id,
      factions: [
        { id: "a", name: "A", isHuman: true },
        { id: "b", name: "B", isHuman: true }
      ]
    },
    HexMap.fromDefinition(def)
  );

describe("huge procedural preset", () => {
  it("is at least three times the large preset", () => {
    const { large, huge } = MAP_SIZE_PRESETS;
    expect(huge.width * huge.height).toBeGreaterThanOrEqual(large.width * large.height * 3);
    expect(huge.width * huge.height).toBeLessThanOrEqual(MAX_MAP_TILES);
  });

  it.each([1, 424242])("generates a valid map with all starts for seed %i", (seed) => {
    const def = generateProceduralMap({ seed, size: "huge", playerCount: MAP_SIZE_PRESETS.huge.maxPlayers });
    expect(def.tiles.length).toBe(MAP_SIZE_PRESETS.huge.width * MAP_SIZE_PRESETS.huge.height);
    expect(def.starts.length).toBe(MAP_SIZE_PRESETS.huge.maxPlayers);
    expect(validateMap(def)).toEqual({ valid: true, errors: [] });
    expect(def.tiles.some((t) => t.settlementName?.startsWith("Outpost "))).toBe(false);
    expect(new TextEncoder().encode(serializeMapJson(def)).byteLength).toBeLessThan(MAX_MAP_JSON_BYTES);
  });
});

describe("Christian holds", () => {
  it("survive serialisation", () => {
    const parsed = parseMapJson(serializeMapJson(christianMap));
    expect(parsed.tiles.filter((t) => t.faith === "CHRISTIAN" && t.realm === "Mercia")).toHaveLength(2);
  });

  it.each<[string, Partial<MapTile>]>([
    ["faith on open land", { faith: "CHRISTIAN" }],
    ["realm on open land", { realm: "Mercia" }],
    ["unknown faith", hold({ faith: "PAGAN" as "CHRISTIAN" })],
    ["empty realm", hold({ realm: "  " })],
    ["overlong realm", hold({ realm: "x".repeat(97) })],
    ["control characters in realm", hold({ realm: "Mer\u0007cia" })],
    ["realm without faith", hold({ realm: "Mercia" })],
    ["a C1 control character in realm", hold({ faith: "CHRISTIAN", realm: "Mer\u0085cia" })],
    ["a bidi override in realm", hold({ faith: "CHRISTIAN", realm: "Mer\u202ecia" })],
    ["a line separator in realm", hold({ faith: "CHRISTIAN", realm: "Mer\u2028cia" })]
  ])("are rejected with %s", (_label, patch) => {
    expect(validateMap(plainMap((i) => (i === 1 ? patch : {}))).valid).toBe(false);
  });

  it("are rejected on a start tile", () => {
    const result = validateMap(plainMap((i) => (i === 0 ? hold({ faith: "CHRISTIAN" }) : {})));
    expect(result.errors.some((e) => e.includes("cannot be a faith hold"))).toBe(true);
  });

  it("are capped so a map cannot flood the game state with villages", () => {
    const side = 20;
    const crowded: MapDefinition = {
      ...plainMap(() => ({})),
      tiles: Array.from({ length: side * side }, (_, i) => {
        const r = Math.floor(i / side);
        const q = (i % side) - Math.floor(r / 2);
        const isStart = (q === 0 && r === 0) || (q === 5 && r === 9);
        return {
          q,
          r,
          terrain: "SETTLEMENT" as const,
          elevation: 1 as const,
          riverEdges: 0,
          settlementName: `Hold ${i}`,
          ...(isStart ? {} : { faith: "CHRISTIAN" as const })
        };
      })
    };
    const result = validateMap(crowded);
    expect(result.errors.some((e) => e.includes(`maximum is ${MAX_FAITH_HOLDS}`))).toBe(true);
  });

  it("always become villages, next to each other and next to a start", () => {
    const map = HexMap.fromDefinition(christianMap);
    const villages = placeVillages(map, 5, christianMap.starts);
    const christian = villages.filter((v) => v.faith === "CHRISTIAN");
    expect(christian.map((v) => v.name).sort()).toEqual(["Abbey 1", "Abbey 2"]);
    expect(christian.every((v) => v.realm === "Mercia" && v.militia === VILLAGE_CONSTANTS.christianMilitiaMax)).toBe(true);
    expect(regrowVillages(christian)[0]!.militia).toBe(VILLAGE_CONSTANTS.christianMilitiaMax);
  });

  it("have a stronger militia and richer raids than other villages", () => {
    expect(VILLAGE_CONSTANTS.christianMilitiaMax).toBeGreaterThan(VILLAGE_CONSTANTS.militiaMax);
    const state = newGame(christianMap);
    const abbey = state.villages.find((v) => v.faith === "CHRISTIAN")!;
    const { faith: _f, realm: _r, ...secular } = abbey;
    const warband = { ...state.warbands[0]!, coord: abbey.coord };
    const silver = (village: typeof abbey) =>
      getVillageActionPreview(
        {
          ...state,
          warbands: [
            { ...warband, regiments: warband.regiments.map((r) => ({ ...r, count: r.count * 20 })) }
          ],
          villages: [village]
        },
        "a",
        warband.id,
        village.id,
        "RAID"
      ).silver;
    expect(silver(abbey)).toBeGreaterThan(silver(secular));
  });

  it("round-trip through the game state validator", () => {
    const state = newGame(christianMap);
    expect(isValidGameState(state)).toBe(true);
    const forge = (patch: object) => ({
      ...state,
      villages: state.villages.map((v) => (v.faith === "CHRISTIAN" ? { ...v, ...patch } : v))
    });
    expect(isValidGameState(forge({ militia: VILLAGE_CONSTANTS.christianMilitiaMax + 1 }))).toBe(false);
    expect(isValidGameState(forge({ faith: "PAGAN" }))).toBe(false);
    expect(isValidGameState(forge({ realm: "x".repeat(97) }))).toBe(false);
  });
});

describe("Northern Europe map", () => {
  const def = NORTHERN_EUROPE_MAP;
  const holds = def.tiles.filter((t) => t.settlementName !== undefined);
  const startKeys = new Set(def.starts.map((s) => `${s.q},${s.r}`));

  it("is a built-in map that validates and needs the raised tile limit", () => {
    expect(getBuiltinMap("northern-europe")).toBe(def);
    expect(validateMap(def)).toEqual({ valid: true, errors: [] });
    expect(def.tiles.length).toBeGreaterThan(4096);
    expect(new TextEncoder().encode(serializeMapJson(def)).byteLength).toBeLessThan(MAX_MAP_JSON_BYTES);
    expect(new Set(holds.map((t) => t.settlementName)).size).toBe(holds.length);
  });

  it("starts no faction in Britain or Ireland", () => {
    expect(def.starts).toHaveLength(def.maxPlayers);
    expect(def.starts.filter(inBritishIsles)).toEqual([]);
  });

  it("makes every British and Irish hold a Christian village of a realm", () => {
    const british = holds.filter(inBritishIsles);
    expect(british.length).toBeGreaterThanOrEqual(20);
    expect(british.filter((t) => t.faith !== "CHRISTIAN" || !t.realm)).toEqual([]);
    expect(holds.filter((t) => t.faith !== undefined && !inBritishIsles(t))).toEqual([]);
    expect(british.some((t) => startKeys.has(`${t.q},${t.r}`))).toBe(false);

    const state = createInitialState(
      {
        seed: 11,
        mapId: def.id,
        factions: def.starts.map((s) => ({ id: `f${s.slot}`, name: s.name, isHuman: true }))
      },
      HexMap.fromDefinition(def)
    );
    const villages = new Map(state.villages.map((v) => [`${v.coord.q},${v.coord.r}`, v]));
    for (const t of british) {
      expect(villages.get(`${t.q},${t.r}`), t.settlementName).toMatchObject({
        name: t.settlementName,
        faith: "CHRISTIAN",
        realm: t.realm
      });
    }
    expect(isValidGameState(state)).toBe(true);
  });

  it.each([
    [1, 8],
    [5, 8],
    [1, 2],
    [777, 2]
  ])("places no secular village in Britain or Ireland (seed %i, %i players)", (seed, players) => {
    const state = createInitialState(
      {
        seed,
        mapId: def.id,
        factions: def.starts.slice(0, players).map((s) => ({ id: `f${s.slot}`, name: s.name, isHuman: true }))
      },
      HexMap.fromDefinition(def)
    );
    expect(state.villages.filter((v) => inBritishIsles(v.coord) && v.faith !== "CHRISTIAN")).toEqual([]);
    expect(state.villages.filter((v) => !inBritishIsles(v.coord)).length).toBeGreaterThan(0);
  });
});
