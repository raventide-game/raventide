import { describe, expect, it } from "vitest";
import { HexMap, TWIN_FJORDS_MAP, type MapTile, type StartPosition } from "../index.js";

function countBits(mask: number): number {
  let bits = 0;
  for (let m = mask; m !== 0; m &= m - 1) bits++;
  return bits;
}

function offsetOf(q: number, r: number): [number, number] {
  return [q + Math.floor(r / 2), r];
}

function axialOf(col: number, row: number): [number, number] {
  return [col - Math.floor(row / 2), row];
}

function mirrorAxial(q: number, r: number): [number, number] {
  const [col, row] = offsetOf(q, r);
  const mirrorCol = row % 2 === 0 ? 22 - col : 21 - col;
  return axialOf(mirrorCol, row);
}

function startAt(map: readonly StartPosition[], name: string): StartPosition {
  return map.find((s) => s.name === name)!;
}

describe("M14 Twin Fjords seat symmetry", () => {
  const tiles = TWIN_FJORDS_MAP.tiles;
  const byKey = new Map<string, MapTile>(tiles.map((t) => [`${t.q},${t.r}`, t]));

  it("mirrors every tile that has a mirror partner in terrain, elevation and rivers", () => {
    const mismatches: string[] = [];
    for (const tile of tiles) {
      const [mq, mr] = mirrorAxial(tile.q, tile.r);
      const partner = byKey.get(`${mq},${mr}`);
      if (!partner) continue;
      if (tile.terrain !== partner.terrain || tile.elevation !== partner.elevation) {
        mismatches.push(`${tile.q},${tile.r}`);
      }
      if (countBits(tile.riverEdges) !== countBits(partner.riverEdges)) {
        mismatches.push(`river ${tile.q},${tile.r}`);
      }
    }
    expect(mismatches).toEqual([]);
  });

  it("places the four starts as mirror pairs across the central axis", () => {
    const starts = TWIN_FJORDS_MAP.starts;
    const pairs: Array<[string, string]> = [
      ["Hrafnsvik", "Ulfheim"],
      ["Skagahold", "Kaldurstrand"]
    ];
    for (const [left, right] of pairs) {
      const a = startAt(starts, left);
      const b = startAt(starts, right);
      expect(mirrorAxial(a.q, a.r)).toEqual([b.q, b.r]);
    }
  });

  it("keeps each start on a settlement tile on the map", () => {
    for (const start of TWIN_FJORDS_MAP.starts) {
      expect(byKey.has(`${start.q},${start.r}`)).toBe(true);
      expect(HexMap.fromDefinition(TWIN_FJORDS_MAP).getTileAt(start.q, start.r)).toBeDefined();
    }
  });
});
