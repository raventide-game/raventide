import { describe, expect, it } from "vitest";
import { HexMap, hexSpiral, TWIN_FJORDS_MAP, type AxialCoord } from "@raventide/engine";
import {
  computeTerritoryBorderEdges,
  computeTerritoryOwners,
  isSettlementNameplateVisible,
  seatsVisibleTo
} from "../renderer/territory";

const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);

function findInlandCenter(radius: number): AxialCoord {
  const tile = hexMap.tiles.find((t) =>
    hexSpiral(t, radius).every((c) => {
      const idx = hexMap.getTileIndex(c.q, c.r);
      return idx !== -1 && hexMap.tiles[idx]!.terrain !== "DEEP_SEA";
    })
  );
  if (!tile) throw new Error("no inland tile");
  return { q: tile.q, r: tile.r };
}

describe("M12 territory borders", () => {
  it("claims radius 1 for a hold and radius 2 for a capital", () => {
    const center = findInlandCenter(2);
    const hold = computeTerritoryOwners(hexMap, [
      { id: "s1", factionId: "clan-bjorn", coord: center, isCapital: false }
    ]);
    const capital = computeTerritoryOwners(hexMap, [
      { id: "s1", factionId: "clan-bjorn", coord: center, isCapital: true }
    ]);
    expect(hold.filter((o) => o === "clan-bjorn")).toHaveLength(7);
    expect(capital.filter((o) => o === "clan-bjorn")).toHaveLength(19);
  });

  it("draws only the outer ring edges of a claimed area", () => {
    const center = findInlandCenter(2);
    const owners = computeTerritoryOwners(hexMap, [
      { id: "s1", factionId: "clan-bjorn", coord: center, isCapital: false }
    ]);
    const edges = computeTerritoryBorderEdges(hexMap, owners, null);
    expect(edges).toHaveLength(18);
    const centerIdx = hexMap.getTileIndex(center.q, center.r);
    expect(edges.some((e) => e.tileIndex === centerIdx)).toBe(false);
  });

  it("splits contested hexes by distance, then by settlement id", () => {
    const center = findInlandCenter(2);
    const east = { q: center.q + 1, r: center.r };
    const owners = computeTerritoryOwners(hexMap, [
      { id: "b", factionId: "clan-astrid", coord: east, isCapital: false },
      { id: "a", factionId: "clan-bjorn", coord: center, isCapital: false }
    ]);
    expect(owners[hexMap.getTileIndex(center.q, center.r)]).toBe("clan-bjorn");
    expect(owners[hexMap.getTileIndex(east.q, east.r)]).toBe("clan-astrid");
    const shared = { q: center.q + 1, r: center.r - 1 };
    expect(owners[hexMap.getTileIndex(shared.q, shared.r)]).toBe("clan-bjorn");

    const edges = computeTerritoryBorderEdges(hexMap, owners, null);
    const centerIdx = hexMap.getTileIndex(center.q, center.r);
    const eastIdx = hexMap.getTileIndex(east.q, east.r);
    expect(edges).toContainEqual({ tileIndex: centerIdx, dir: 0, factionId: "clan-bjorn" });
    expect(edges).toContainEqual({ tileIndex: eastIdx, dir: 3, factionId: "clan-astrid" });
  });

  it("hides borders on unexplored hexes", () => {
    const center = findInlandCenter(2);
    const owners = computeTerritoryOwners(hexMap, [
      { id: "s1", factionId: "clan-bjorn", coord: center, isCapital: false }
    ]);
    const tiers = new Uint8Array(hexMap.tiles.length);
    expect(computeTerritoryBorderEdges(hexMap, owners, tiers)).toHaveLength(0);

    for (const c of hexSpiral(center, 1)) tiers[hexMap.getTileIndex(c.q, c.r)] = 1;
    expect(computeTerritoryBorderEdges(hexMap, owners, tiers)).toHaveLength(0);
    for (const c of hexSpiral(center, 2)) tiers[hexMap.getTileIndex(c.q, c.r)] = 1;
    expect(computeTerritoryBorderEdges(hexMap, owners, tiers)).toHaveLength(18);
  });

  it("claims territory only from own settlements and enemy settlements on visible hexes", () => {
    const center = findInlandCenter(2);
    const centerIdx = hexMap.getTileIndex(center.q, center.r);
    const own = { id: "own", factionId: "clan-bjorn", coord: center, isCapital: false };
    const enemy = { id: "enemy", factionId: "clan-astrid", coord: center, isCapital: true };
    const tiers = new Uint8Array(hexMap.tiles.length);
    for (const c of hexSpiral(center, 3)) tiers[hexMap.getTileIndex(c.q, c.r)] = 1;
    tiers[centerIdx] = 0;

    const seats = seatsVisibleTo(hexMap, [own, enemy], "clan-bjorn", tiers);
    expect(seats).toEqual([own]);
    expect(seatsVisibleTo(hexMap, [enemy], "clan-bjorn", tiers)).toEqual([]);
    const owners = computeTerritoryOwners(hexMap, seatsVisibleTo(hexMap, [enemy], "clan-bjorn", tiers));
    expect(computeTerritoryBorderEdges(hexMap, owners, tiers)).toHaveLength(0);

    tiers[centerIdx] = 2;
    expect(seatsVisibleTo(hexMap, [enemy], "clan-bjorn", tiers)).toEqual([enemy]);
    expect(seatsVisibleTo(hexMap, [enemy], "clan-bjorn", null)).toEqual([enemy]);
  });

  it("shows own nameplates always and enemy nameplates only while their hex is visible", () => {
    const center = findInlandCenter(2);
    const centerIdx = hexMap.getTileIndex(center.q, center.r);
    const tiers = new Uint8Array(hexMap.tiles.length);
    expect(isSettlementNameplateVisible(centerIdx, tiers, true)).toBe(true);
    expect(isSettlementNameplateVisible(centerIdx, tiers, false)).toBe(false);
    tiers[centerIdx] = 1;
    expect(isSettlementNameplateVisible(centerIdx, tiers, false)).toBe(false);
    tiers[centerIdx] = 2;
    expect(isSettlementNameplateVisible(centerIdx, tiers, false)).toBe(true);
    expect(isSettlementNameplateVisible(centerIdx, null, false)).toBe(true);
    expect(isSettlementNameplateVisible(-1, null, true)).toBe(false);
  });

  it("never claims deep sea", () => {
    const sea = hexMap.tiles.findIndex((t) => t.terrain === "DEEP_SEA");
    const tile = hexMap.tiles[sea]!;
    const owners = computeTerritoryOwners(hexMap, [
      { id: "s1", factionId: "clan-bjorn", coord: { q: tile.q, r: tile.r }, isCapital: true }
    ]);
    expect(owners[sea]).toBeNull();
  });
});
