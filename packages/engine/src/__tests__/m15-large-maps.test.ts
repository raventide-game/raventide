import { describe, expect, it } from "vitest";
import {
  evaluateStartBalance,
  HexMap,
  listBuiltinMaps,
  MAP_SIZE_PRESETS,
  NORTH_SEA_RIM_MAP,
  RIVERS_OF_THE_RUS_MAP,
  TWIN_FJORDS_MAP,
  validateMap,
  type MapDefinition
} from "../index.js";

function reachable(map: HexMap, from: number): Uint8Array {
  const costs = map.getEdgeCosts("amphibious");
  const seen = new Uint8Array(map.tiles.length);
  const queue = [from];
  seen[from] = 1;
  while (queue.length > 0) {
    const cur = queue.pop()!;
    for (let d = 0; d < 6; d++) {
      const next = map.neighborIndices[cur * 6 + d]!;
      if (next !== -1 && seen[next] === 0 && costs[cur * 6 + d] !== -1) {
        seen[next] = 1;
        queue.push(next);
      }
    }
  }
  return seen;
}

const sites = (def: MapDefinition) => def.tiles.filter((t) => t.settlementName !== undefined);

describe("M15 large built-in maps", () => {
  it.each([
    [TWIN_FJORDS_MAP, 24 * 18, 16],
    [NORTH_SEA_RIM_MAP, 30 * 22, 30],
    [RIVERS_OF_THE_RUS_MAP, 34 * 24, 40]
  ])("$id covers at least four times its former area", (def, formerArea, minSites) => {
    expect(def.tiles.length).toBeGreaterThanOrEqual(formerArea * 4);
    expect(sites(def).length).toBeGreaterThanOrEqual(minSites);
    expect(new Set(sites(def).map((t) => t.settlementName)).size).toBe(sites(def).length);
  });

  it.each(listBuiltinMaps().map((def) => [def.id, def] as const))(
    "%s validates, keeps balanced starts and connects every site",
    (_id, def) => {
      expect(validateMap(def)).toEqual({ valid: true, errors: [] });
      expect(evaluateStartBalance(def).balanced).toBe(true);
      const map = HexMap.fromDefinition(def);
      const first = def.starts[0]!;
      const seen = reachable(map, map.getTileIndex(first.q, first.r));
      for (const site of sites(def)) {
        expect(seen[map.getTileIndex(site.q, site.r)], site.settlementName).toBe(1);
      }
      expect(def.tiles.some((t) => t.riverEdges !== 0)).toBe(true);
    }
  );

  it("scales the procedural presets by the same factor", () => {
    expect(MAP_SIZE_PRESETS.small).toMatchObject({ width: 44, height: 32 });
    expect(MAP_SIZE_PRESETS.medium).toMatchObject({ width: 56, height: 40 });
    expect(MAP_SIZE_PRESETS.large).toMatchObject({ width: 68, height: 48 });
    expect(MAP_SIZE_PRESETS.huge).toMatchObject({ width: 120, height: 84 });
  });
});
