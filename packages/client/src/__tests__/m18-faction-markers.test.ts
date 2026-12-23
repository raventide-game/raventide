import { describe, expect, it } from "vitest";
import { HexMap, TWIN_FJORDS_MAP, hexSpiral, type AxialCoord } from "@raventide/engine";
import {
  EMBLEM_OUTLINES,
  emblemPathData,
  type FactionEmblem
} from "../renderer/factionEmblems";
import {
  NEUTRAL_PALETTE,
  factionEmblem,
  factionPalette
} from "../renderer/warbandRenderer";
import { computeTerritoryOwners } from "../renderer/territory";

const EMBLEMS: readonly FactionEmblem[] = ["raven", "wolf", "serpent", "axe", "neutral"];

describe("faction markers", () => {
  it("gives unowned settlements the neutral emblem and grey palette", () => {
    expect(factionEmblem(null)).toBe("neutral");
    expect(factionEmblem(undefined)).toBe("neutral");
    expect(factionPalette(null)).toEqual(NEUTRAL_PALETTE);
    expect(factionPalette(undefined)).toEqual(NEUTRAL_PALETTE);
  });

  it("keeps neutral colours distinct from every faction palette", () => {
    for (let i = 0; i < 16; i++) {
      expect(factionPalette(`clan-test-${i}`).primary).not.toBe(NEUTRAL_PALETTE.primary);
    }
  });

  it("gives every emblem a distinct closed outline inside the 24 unit box", () => {
    const paths = new Set<string>();
    for (const emblem of EMBLEMS) {
      const outline = EMBLEM_OUTLINES[emblem];
      expect(outline.length).toBeGreaterThanOrEqual(3);
      for (const [x, y] of outline) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(24);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(24);
      }
      const path = emblemPathData(emblem);
      expect(path.startsWith("M")).toBe(true);
      expect(path.endsWith("Z")).toBe(true);
      paths.add(path);
    }
    expect(paths.size).toBe(EMBLEMS.length);
  });

  it("uses the same emblem for a faction in every marker", () => {
    expect(factionEmblem("clan-bjorn")).toBe("raven");
    expect(factionEmblem("clan-astrid")).toBe("wolf");
  });
});

describe("territory ownership with neutral seats", () => {
  const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
  const inland = hexMap.tiles.find((t) =>
    hexSpiral(t, 2).every((c) => {
      const idx = hexMap.getTileIndex(c.q, c.r);
      return idx !== -1 && hexMap.tiles[idx]!.terrain !== "DEEP_SEA";
    })
  )!;
  const center: AxialCoord = { q: inland.q, r: inland.r };
  const centerIdx = hexMap.getTileIndex(center.q, center.r);

  it("leaves a neutral settlement without territory", () => {
    const owners = computeTerritoryOwners(hexMap, [
      { id: "village", factionId: null, coord: center, isCapital: false }
    ]);
    expect(owners.every((owner) => owner === null)).toBe(true);
  });

  it("lets an owned settlement claim a hex that a neutral settlement shares", () => {
    const owners = computeTerritoryOwners(hexMap, [
      { id: "village", factionId: null, coord: center, isCapital: false },
      { id: "hold", factionId: "clan-bjorn", coord: center, isCapital: false }
    ]);
    expect(owners[centerIdx]).toBe("clan-bjorn");
  });
});
