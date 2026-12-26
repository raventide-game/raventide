import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { HexMap, TWIN_FJORDS_MAP, type Settlement } from "@raventide/engine";
import { createTerrainField } from "../renderer/terrainMath";
import { territoryStyle } from "../renderer/territory";
import {
  createAtmosphere,
  MAX_SMOKE_SOURCES,
  seasonGrade,
  SMOKE_PUFFS
} from "../renderer/atmosphere";
import { selectionPulse } from "../renderer/warbandRenderer";

const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
const field = createTerrainField(hexMap);

function hall(id: string, factionId: string, tile: { q: number; r: number }): Settlement {
  return { id, factionId, name: id, coord: { q: tile.q, r: tile.r }, isCapital: false, hallTier: 1 } as unknown as Settlement;
}

function child(group: THREE.Group, name: string): THREE.Points {
  return group.getObjectByName(name) as THREE.Points;
}

describe("sea territory style", () => {
  it("draws a thinner, fainter border and tint on water than on land", () => {
    const land = territoryStyle(false);
    const sea = territoryStyle(true);
    expect(sea.tintAlpha).toBeLessThan(land.tintAlpha / 2);
    expect(sea.outer - sea.inner).toBeLessThan((land.outer - land.inner) / 2);
    expect(sea.borderAlpha).toBeLessThan(land.borderAlpha);
    expect(sea.outer - sea.inner).toBeGreaterThanOrEqual(0.07 - 1e-9);
  });
});

describe("atmosphere", () => {
  it("smokes only over halls the viewer can see, capped", () => {
    const atmosphere = createAtmosphere(field);
    const tiles = hexMap.tiles.slice(0, MAX_SMOKE_SOURCES + 10);
    const tiers = new Uint8Array(hexMap.tiles.length);
    atmosphere.sync([hall("own", "clan-bjorn", tiles[0]!), hall("hidden", "clan-astrid", tiles[1]!)], "clan-bjorn", tiers);
    expect(child(atmosphere.group, "smoke").geometry.drawRange.count).toBe(SMOKE_PUFFS);
    atmosphere.sync(tiles.map((t, i) => hall(`s${i}`, "clan-bjorn", t)), "clan-bjorn", null);
    expect(child(atmosphere.group, "smoke").geometry.drawRange.count).toBe(MAX_SMOKE_SOURCES * SMOKE_PUFFS);
    atmosphere.dispose();
  });

  it("snows only in winter and stops snow and birds for reduced motion", () => {
    const atmosphere = createAtmosphere(field);
    atmosphere.update(1, 0, 0, false);
    expect(child(atmosphere.group, "snow").visible).toBe(false);
    atmosphere.setSeason(3);
    atmosphere.update(1, 0, 0, false);
    expect(child(atmosphere.group, "snow").visible).toBe(true);
    atmosphere.update(1, 0, 0, true);
    expect(child(atmosphere.group, "snow").visible).toBe(false);
    expect(child(atmosphere.group, "birds").visible).toBe(false);
    atmosphere.dispose();
  });

  it("grades each season differently", () => {
    const suns = [0, 1, 2, 3].map((s) => seasonGrade(s).sun);
    expect(new Set(suns).size).toBe(4);
    expect(seasonGrade(7)).toEqual(seasonGrade(3));
  });
});

describe("selection pulse", () => {
  it("expands and fades over each cycle", () => {
    const start = selectionPulse(0);
    const later = selectionPulse(0.8);
    expect(later.scale).toBeGreaterThan(start.scale);
    expect(later.opacity).toBeLessThan(start.opacity);
    expect(selectionPulse(1.2).scale).toBeCloseTo(start.scale);
  });
});
