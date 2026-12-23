import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  computeStateHash,
  computeStepCost,
  createInitialState,
  decodeSaveFile,
  encodeSaveFile,
  getBuiltinMap,
  HexMap,
  isWaterTerrain,
  listBuiltinMaps,
  loadSimWasm,
  MAP_SCHEMA_VERSION,
  parseMapJson,
  serializeMapJson,
  TsPathfinder,
  type AxialCoord,
  type MapDefinition,
  type MapTile,
  type TerrainType
} from "../index.js";

const engineRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const wasmPath = path.join(engineRoot, "wasm", "raventide_sim_wasm.wasm");

const GLYPHS: Record<string, TerrainType> = {
  S: "SETTLEMENT",
  F: "FARMLAND",
  W: "DEEP_SEA",
  M: "MOUNTAINS",
  D: "DENSE_FOREST"
};

function mapFrom(rows: readonly string[], extra: Partial<MapTile> = {}): MapDefinition {
  const tiles: MapTile[] = rows.flatMap((row, r) =>
    [...row].map((glyph, q) => {
      const terrain = GLYPHS[glyph]!;
      const elevation = terrain === "DEEP_SEA" ? 0 : terrain === "MOUNTAINS" ? 3 : 1;
      return { q, r, terrain, elevation, riverEdges: 0, ...extra } as MapTile;
    })
  );
  return {
    schemaVersion: MAP_SCHEMA_VERSION,
    id: "roads-test",
    name: "Roads Test",
    description: "roads",
    minPlayers: 2,
    maxPlayers: 2,
    tiles,
    starts: []
  };
}

const roadKeys = (map: HexMap): string[] =>
  map.tiles.filter((t) => t.hasRoad).map((t) => `${t.q},${t.r}`);

const LINE = ["SFFFFFS", "FFFFFFF"];

describe("M12 road generation", () => {
  it("is deterministic regardless of tile order", () => {
    for (const def of listBuiltinMaps()) {
      const a = HexMap.fromDefinition(def);
      const b = HexMap.fromDefinition({ ...def, tiles: [...def.tiles].reverse() });
      expect(a.roadSegments.length).toBeGreaterThan(0);
      expect(b.roadSegments).toEqual(a.roadSegments);
      expect(roadKeys(b)).toEqual(roadKeys(a));
    }
  });

  it("joins settlements with a contiguous path", () => {
    const map = HexMap.fromDefinition(mapFrom(LINE));
    expect(roadKeys(map)).toEqual(["0,0", "1,0", "2,0", "3,0", "4,0", "5,0", "6,0"]);
    expect(map.roadSegments).toHaveLength(6);
  });

  it("builds one spanning tree over all reachable settlements", () => {
    const map = HexMap.fromDefinition(mapFrom(["SFFFFFS", "FFFFFFF", "FFFFFFF", "FFFSFFF"]));
    const parent = map.tiles.map((_, i) => i);
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)));
    for (const [a, b] of map.roadSegments) {
      expect(find(a), "no cycles").not.toBe(find(b));
      parent[find(a)] = find(b);
    }
    const roots = new Set(
      map.tiles.flatMap((t, i) => (t.terrain === "SETTLEMENT" ? [find(i)] : []))
    );
    expect(roots.size).toBe(1);
  });

  it("never runs over water or mountains, passes included", () => {
    for (const def of listBuiltinMaps()) {
      const map = HexMap.fromDefinition(def);
      for (const tile of map.tiles) {
        if (!tile.hasRoad) continue;
        expect(isWaterTerrain(tile.terrain)).toBe(false);
        expect(tile.terrain).not.toBe("MOUNTAINS");
      }
    }
    const walled = HexMap.fromDefinition(mapFrom(["SFMFS", "FFMFF"], {}));
    expect(walled.roadSegments).toEqual([]);
    const pass = HexMap.fromDefinition(mapFrom(["SFMFS"], { isPass: true }));
    expect(pass.roadSegments).toEqual([]);
  });

  it("crosses rivers", () => {
    const def = mapFrom(["SFS"]);
    const tiles = def.tiles.map((t) => (t.q === 1 ? { ...t, riverEdges: 0b111111 } : t));
    expect(roadKeys(HexMap.fromDefinition({ ...def, tiles }))).toEqual(["0,0", "1,0", "2,0"]);
  });

  it("derives roads itself and ignores road flags supplied by map data", () => {
    const forged = HexMap.fromDefinition(mapFrom(["FFF"], { hasRoad: true }));
    expect(roadKeys(forged)).toEqual([]);
    const starts = [0, 6].map((q, slot) => ({ slot, q, r: 0, name: `Seat ${slot}` }));
    const parsed = parseMapJson(
      serializeMapJson({ ...mapFrom(["SFFFFFS"], { hasRoad: true }), starts })
    );
    expect(parsed.tiles.some((t) => "hasRoad" in t)).toBe(false);
  });
});

describe("M12 road movement", () => {
  const map = HexMap.fromDefinition(mapFrom(LINE));
  const tile = (q: number, r: number): MapTile => map.getTileAt(q, r)!;

  it("halves the cost of a road to road step only", () => {
    expect(computeStepCost(tile(1, 0), tile(2, 0), 0, "land")).toBe(5);
    expect(computeStepCost(tile(1, 0), tile(1, 1), 1, "land")).toBe(10);
    expect(computeStepCost(tile(1, 1), tile(1, 0), 4, "land")).toBe(10);
    expect(computeStepCost(tile(1, 0), tile(2, 0), 0, "amphibious")).toBe(5);
  });

  it("rounds odd halves up", () => {
    const from = { ...tile(1, 0) };
    const to = { ...tile(2, 0), terrain: "LIGHT_FOREST" as const };
    expect(computeStepCost(from, to, 0, "land")).toBe(8);
  });

  it("extends movement range along the road", () => {
    const pathfinder = new TsPathfinder();
    const coords = pathfinder
      .findReachable(map, { q: 0, r: 0 }, 30, "land")
      .map((e) => e.coord);
    expect(coords).toContainEqual({ q: 6, r: 0 });
    const offRoad = HexMap.fromDefinition(mapFrom(["FFFFFFF", "FFFFFFF"]));
    expect(
      pathfinder.findReachable(offRoad, { q: 0, r: 0 }, 30, "land").map((e) => e.coord)
    ).not.toContainEqual({ q: 6, r: 0 });
  });

  it("A* prefers a longer road detour over a shorter off-road route", () => {
    const detour = HexMap.fromDefinition(
      mapFrom(["SFFFFFFFFS", "FFFFFFFFFF"])
    );
    const pathfinder = new TsPathfinder();
    const starts: AxialCoord[] = [{ q: 0, r: 1 }, { q: 0, r: 0 }];
    for (const start of starts) {
      const goal = { q: 9, r: 0 };
      const cheapest = pathfinder
        .findReachable(detour, start, 1000, "land")
        .find((e) => e.coord.q === goal.q && e.coord.r === goal.r)!.cost;
      expect(pathfinder.findPath(detour, start, goal, "land").totalCost).toBe(cheapest);
    }
  });
});

describe("M12 roads in saves", () => {
  it("round trips to identical roads without storing them", async () => {
    const def = getBuiltinMap("twin-fjords")!;
    const state = createInitialState(
      {
        seed: 7,
        mapId: def.id,
        factions: [
          { id: "a", name: "A", isHuman: true },
          { id: "b", name: "B", isHuman: false }
        ]
      },
      HexMap.fromDefinition(def)
    );
    const sim = await loadSimWasm(readFileSync(wasmPath));
    const decoded = decodeSaveFile(sim, encodeSaveFile(sim, state));
    expect(computeStateHash(decoded.state)).toBe(computeStateHash(state));
    expect(JSON.stringify(decoded.state)).not.toContain("road");
    expect(HexMap.fromDefinition(getBuiltinMap(decoded.state.mapId)!).roadSegments).toEqual(
      HexMap.fromDefinition(def).roadSegments
    );
  });
});
