import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { HexMap, TWIN_FJORDS_MAP, type Settlement, type Warband } from "@raventide/engine";
import { createTerrainField } from "../renderer/terrainMath";
import { territoryStyle } from "../renderer/territory";
import {
  BIRD_WING_SPAN,
  birdFade,
  birdFlight,
  createAtmosphere,
  MAX_SMOKE_SOURCES,
  nearFade,
  pointScaleFor,
  snowPointSize,
  seasonGrade,
  SMOKE_PUFFS
} from "../renderer/atmosphere";
import { createWarbandRenderer, selectionPulse } from "../renderer/warbandRenderer";
import type { TerrainPatternSet } from "../renderer/terrainPatterns";
import { createWaterAndRivers } from "../renderer/waterAndRivers";
import { MIN_CAMERA_DISTANCE } from "../renderer/cameraLimits";

const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
const field = createTerrainField(hexMap);

function hall(id: string, factionId: string, tile: { q: number; r: number }): Settlement {
  return { id, factionId, name: id, coord: { q: tile.q, r: tile.r }, isCapital: false, hallTier: 1 } as unknown as Settlement;
}

function child(group: THREE.Group, name: string): THREE.Points {
  return group.getObjectByName(name) as THREE.Points;
}

function selectedWarband(): ReturnType<typeof createWarbandRenderer> {
  const warbands = createWarbandRenderer(field, { toonGradient: new THREE.Texture() } as unknown as TerrainPatternSet);
  const tile = hexMap.tiles[0]!;
  const warband = {
    id: "w",
    factionId: "clan-bjorn",
    coord: { q: tile.q, r: tile.r },
    regiments: [],
    embarked: false,
    remainingMp: 1
  } as unknown as Warband;
  warbands.syncWarbands([warband], "clan-bjorn", null, "w");
  return warbands;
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
    atmosphere.dispose();
  });

  it("shows birds outside winter and hides them for reduced motion", () => {
    const atmosphere = createAtmosphere(field);
    atmosphere.setSeason(1);
    atmosphere.update(5, 0, 0, false);
    expect(child(atmosphere.group, "birds").visible).toBe(true);
    atmosphere.update(5, 0, 0, true);
    expect(child(atmosphere.group, "birds").visible).toBe(false);
    atmosphere.dispose();
  });

  it("fades birds in and out instead of popping", () => {
    expect(birdFade(0)).toBe(0);
    expect(birdFade(1)).toBeGreaterThan(0);
    expect(birdFade(1)).toBeLessThan(1);
    expect(birdFade(9)).toBe(1);
    expect(birdFade(17)).toBeLessThan(1);
    expect(birdFade(30)).toBe(0);
    expect(birdFade(41)).toBeCloseTo(birdFade(1));
  });

  it("keeps birds small and away from the camera at closest zoom", () => {
    const camY = Math.sin(0.86) * MIN_CAMERA_DISTANCE;
    const camZ = Math.cos(0.86) * MIN_CAMERA_DISTANCE;
    const { altitude, scale } = birdFlight(camY);
    let nearest = Infinity;
    for (let a = 0; a < Math.PI * 2; a += 0.05) {
      for (const radius of [5, 6]) {
        const d = Math.hypot(Math.cos(a) * radius, camY - altitude - 0.4, camZ - Math.sin(a) * radius * 0.7);
        nearest = Math.min(nearest, d);
      }
    }
    expect((BIRD_WING_SPAN * scale * pointScaleFor(800, 1, 40)) / nearest).toBeLessThan(80);
    expect(birdFlight(40).altitude).toBeCloseTo(4.6);
  });

  it("caps snow size near the camera and fades it out", () => {
    const scale = pointScaleFor(800, 1, 40);
    expect(snowPointSize(scale, 0.2)).toBeLessThanOrEqual(32);
    expect(snowPointSize(scale, 8)).toBeCloseTo((0.055 * scale) / 8);
    expect(nearFade(0.5)).toBe(0);
    expect(nearFade(1.5)).toBeLessThan(1);
    expect(nearFade(5)).toBe(1);
  });

  it("derives the point scale from the camera field of view", () => {
    expect(pointScaleFor(800, 2, 40)).toBeCloseTo(1600 / (2 * Math.tan((20 * Math.PI) / 180)));
    expect(pointScaleFor(800, 1, 60)).toBeLessThan(pointScaleFor(800, 1, 40));
  });

  it("smokes over an enemy hall only while its tile is visible, also after a visibility change", () => {
    const atmosphere = createAtmosphere(field);
    const tile = hexMap.tiles[1]!;
    const index = hexMap.getTileIndex(tile.q, tile.r);
    const tiers = new Uint8Array(hexMap.tiles.length);
    const smoke = child(atmosphere.group, "smoke");
    tiers[index] = 1;
    atmosphere.sync([hall("enemy", "clan-astrid", tile)], "clan-bjorn", tiers);
    expect(smoke.geometry.drawRange.count).toBe(0);
    tiers[index] = 2;
    atmosphere.setVisibility(tiers);
    expect(smoke.geometry.drawRange.count).toBe(SMOKE_PUFFS);
    expect(smoke.visible).toBe(true);
    tiers[index] = 1;
    atmosphere.setVisibility(tiers);
    expect(smoke.visible).toBe(false);
    atmosphere.dispose();
  });

  it("spends the smoke cap on own halls first, then on halls near the camera", () => {
    const atmosphere = createAtmosphere(field);
    const center = (t: { q: number; r: number }): [number, number] => {
      const i = hexMap.getTileIndex(t.q, t.r);
      return [field.tileCenters[i * 3]!, field.tileCenters[i * 3 + 2]!];
    };
    const tiles = hexMap.tiles.slice(0, MAX_SMOKE_SOURCES + 10);
    const target = center(tiles[0]!);
    const distance = (t: { q: number; r: number }): number =>
      Math.hypot(center(t)[0] - target[0], center(t)[1] - target[1]);
    const byDistance = [...tiles].sort((a, b) => distance(a) - distance(b));
    const own = byDistance[byDistance.length - 1]!;
    atmosphere.update(1, ...target, false);
    atmosphere.sync(
      tiles.map((t) => hall(`s${t.q},${t.r}`, t === own ? "clan-bjorn" : "clan-astrid", t)),
      "clan-bjorn",
      null
    );
    const positions = child(atmosphere.group, "smoke").geometry.getAttribute("position");
    const key = (x: number, z: number): string => `${x.toFixed(3)},${z.toFixed(3)}`;
    const smoked = Array.from({ length: MAX_SMOKE_SOURCES }, (_, n) =>
      key(positions.getX(n * SMOKE_PUFFS), positions.getZ(n * SMOKE_PUFFS))
    );
    const expected = [own, ...byDistance.slice(0, MAX_SMOKE_SOURCES - 1)].map((t) => key(...center(t)));
    expect([...smoked].sort()).toEqual(expected.sort());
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

describe("reduced motion", () => {
  it("freezes the water on a static frame", () => {
    const water = createWaterAndRivers(field, new THREE.DataTexture(), new THREE.DataTexture());
    const uniforms = (water.waterMesh.material as THREE.ShaderMaterial).uniforms;
    water.update(5, false);
    expect(uniforms.uTime!.value).toBe(5);
    water.update(6, true);
    expect(uniforms.uTime!.value).toBe(0);
    water.dispose();
  });

  it("freezes the selection pulse ring", () => {
    const warbands = selectedWarband();
    const ring = warbands.group.getObjectByName("selection-pulse") as THREE.Mesh;
    warbands.update(0.6, true);
    expect(ring.scale.x).toBeCloseTo(selectionPulse(0).scale);
    warbands.update(0.6, false);
    expect(ring.scale.x).toBeCloseTo(selectionPulse(0.6).scale);
    warbands.dispose();
  });
});

describe("blob shadow", () => {
  it("stays on the ground while the selected warband bobs", () => {
    const warbands = selectedWarband();
    const shadow = warbands.group.children.find(
      (o): o is THREE.InstancedMesh =>
        o instanceof THREE.InstancedMesh && (o.material as THREE.MeshBasicMaterial).color?.getHex() === 0x0a0f16
    )!;
    const matrix = new THREE.Matrix4();
    const heights = [0, 0.4, 0.9].map((t) => {
      warbands.update(t);
      shadow.getMatrixAt(0, matrix);
      return matrix.elements[13]!;
    });
    expect(new Set(heights).size).toBe(1);
    warbands.dispose();
  });
});
