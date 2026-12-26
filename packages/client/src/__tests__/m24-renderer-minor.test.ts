import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { HexMap, TWIN_FJORDS_MAP, VISIBILITY_VISIBLE, type Settlement, type Village, type Warband } from "@raventide/engine";
import { createTerrainField } from "../renderer/terrainMath";
import { BIRD_ALTITUDE, birdFlight, createAtmosphere, SMOKE_PUFFS } from "../renderer/atmosphere";
import { createWarbandRenderer, factionPalette } from "../renderer/warbandRenderer";
import { unitTokenScale } from "../renderer/warbandLayout";
import type { TerrainPatternSet } from "../renderer/terrainPatterns";
import { FOG_OF_WAR_GLSL, FOG_WOBBLE } from "../renderer/terrainMesh";
import { createVillageMarkers, knownLand } from "../renderer/villageMarkers";
import { createMinimap } from "../renderer/minimap";
import { seatsVisibleTo } from "../renderer/territory";
import { MENU_PAN_REACH, menuPanOffset } from "../renderer/cameraLimits";

const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
const field = createTerrainField(hexMap);
const coordOf = (i: number) => ({ q: hexMap.tiles[i]!.q, r: hexMap.tiles[i]!.r });
const hall = (id: string, factionId: string, tile: number): Settlement =>
  ({ id, factionId, name: id, coord: coordOf(tile), isCapital: false, hallTier: 1 }) as unknown as Settlement;
const village = (tile: number, tributaryOf?: string, lastRaidedTurn = 0): Village =>
  ({ id: `v${tile}`, coord: coordOf(tile), tributaryOf, lastRaidedTurn }) as unknown as Village;

function warbandMatrices(embarked: boolean, elapsed: number, still: boolean, scale = 1): number[] {
  const bundle = createWarbandRenderer(field, { toonGradient: new THREE.Texture() } as unknown as TerrainPatternSet);
  const warband = {
    id: "w",
    factionId: "clan-bjorn",
    coord: coordOf(0),
    regiments: [{ kind: "WARRIORS", count: 20 }],
    embarked,
    remainingMp: 1
  } as unknown as Warband;
  bundle.syncWarbands([warband], "clan-bjorn", null, "w");
  bundle.setTokenScale(scale);
  bundle.update(elapsed, still);
  const out: number[] = [];
  bundle.group.traverse((o) => {
    if (o instanceof THREE.InstancedMesh) out.push(...o.instanceMatrix.array.slice(0, o.count * 16));
  });
  bundle.dispose();
  return out;
}

describe("reduced motion", () => {
  it.each([false, true])("keeps a selected warband static (embarked %s)", (embarked) => {
    expect(warbandMatrices(embarked, 0.3, true)).toEqual(warbandMatrices(embarked, 1.7, true));
    expect(warbandMatrices(embarked, 0.3, false)).not.toEqual(warbandMatrices(embarked, 1.7, false));
  });
});

describe("unit token scale", () => {
  it("enlarges tokens at phone widths and leaves desktop widths alone", () => {
    expect(unitTokenScale(1280)).toBe(1);
    expect(unitTokenScale(720)).toBe(1);
    expect(unitTokenScale(390)).toBeGreaterThanOrEqual(1.3);
    expect(unitTokenScale(280)).toBe(unitTokenScale(390));
    expect(warbandMatrices(false, 0, true, 1.35)).not.toEqual(warbandMatrices(false, 0, true));
  });
});

describe("smoke draw order", () => {
  it("re-sorts back to front when the camera moves", () => {
    const atmosphere = createAtmosphere(field);
    const last = hexMap.tiles.length - 1;
    atmosphere.sync([hall("a", "clan-bjorn", 0), hall("b", "clan-bjorn", last)], "clan-bjorn", null);
    const smoke = (atmosphere.group.getObjectByName("smoke") as THREE.Points).geometry;
    const first = () => [smoke.getAttribute("position").getX(0), smoke.getAttribute("position").getZ(0)];
    const at = (i: number) => [field.tileCenters[i * 3]!, field.tileCenters[i * 3 + 2]!] as const;
    const phaseOf = (slot: number) => smoke.getAttribute("aPhase").getX(slot * SMOKE_PUFFS);
    atmosphere.update(1, 0, 0, false, ...at(0));
    expect(first()).toEqual([...at(last)]);
    const phaseOfLast = phaseOf(0);
    atmosphere.update(1, 0, 0, false, ...at(last));
    expect(first()).toEqual([...at(0)]);
    expect(phaseOf(1)).toBe(phaseOfLast);
    atmosphere.dispose();
  });
});

describe("bird constants", () => {
  it("gives the shader and the CPU the same flight", () => {
    const atmosphere = createAtmosphere(field);
    const material = (atmosphere.group.getObjectByName("birds") as THREE.Mesh).material as THREE.ShaderMaterial;
    const altitude = /min\(([\d.]+), cameraPosition\.y \* ([\d.]+)\)/.exec(material.vertexShader)!;
    const size = /clamp\(cameraPosition\.y \/ ([\d.]+), ([\d.]+), ([\d.]+)\)/.exec(material.vertexShader)!;
    expect(Number(altitude[1])).toBe(BIRD_ALTITUDE);
    for (const height of [3, 9, 30]) {
      expect(birdFlight(height)).toEqual({
        altitude: Math.min(Number(altitude[1]), height * Number(altitude[2])),
        scale: THREE.MathUtils.clamp(height / Number(size[1]), Number(size[2]), Number(size[3]))
      });
    }
    atmosphere.dispose();
  });
});

describe("fog edge wobble", () => {
  it("stays within 0.15 hex", () => {
    const { warp, lobe, lobeMean } = FOG_WOBBLE;
    const bound = Math.SQRT2 * (warp + lobe * Math.max(lobeMean, 1 - lobeMean));
    expect(bound).toBeLessThanOrEqual(0.15);
    expect(FOG_OF_WAR_GLSL).toContain(`(${warp} * uHexRadius)`);
    expect(FOG_OF_WAR_GLSL).toContain(`(${lobe} * uHexRadius)`);
    expect(FOG_OF_WAR_GLSL).toContain(`- ${lobeMean};`);
  });
});

describe("smoke rebuild throttle", () => {
  it("uploads only when the chosen halls or their draw order change", () => {
    const atmosphere = createAtmosphere(field);
    const last = hexMap.tiles.length - 1;
    atmosphere.sync([hall("a", "clan-bjorn", 0), hall("b", "clan-bjorn", last)], "clan-bjorn", null);
    const smoke = (atmosphere.group.getObjectByName("smoke") as THREE.Points).geometry;
    const version = () => (smoke.getAttribute("position") as THREE.BufferAttribute).version;
    const at = (i: number) => [field.tileCenters[i * 3]!, field.tileCenters[i * 3 + 2]!] as const;
    atmosphere.update(1, 0, 0, false, ...at(0));
    const before = version();
    const [x, z] = at(0);
    for (let step = 1; step <= 60; step++) atmosphere.update(1, 0, 0, false, x + step * 0.01, z);
    atmosphere.setVisibility(null);
    expect(version()).toBe(before);
    atmosphere.update(1, 0, 0, false, ...at(last));
    expect(version()).toBe(before + 1);
    atmosphere.dispose();
  });
});

describe("villages on fogged tiles", () => {
  const tiers = new Uint8Array(hexMap.tiles.length).fill(1);
  tiers[2] = VISIBILITY_VISIBLE;
  const villages = [village(0, "clan-astrid", 3), village(1, "clan-bjorn", 3), village(2, "clan-astrid", 3)];

  it("shows live state only for own or visible villages and hides razing", () => {
    const land = knownLand(hexMap, villages, [coordOf(3)], "clan-bjorn", tiers);
    expect(land.villages.map((v) => [v.tributaryOf, v.lastRaidedTurn])).toEqual([
      [undefined, 0],
      ["clan-bjorn", 3],
      ["clan-astrid", 3],
      [undefined, 0]
    ]);
    expect(land.ruins).toEqual([]);
    expect(knownLand(hexMap, villages, [coordOf(3)], "clan-bjorn", null)).toEqual({ villages, ruins: [coordOf(3)] });
  });

  it("applies the rule to the map markers", () => {
    const markers = createVillageMarkers(field);
    markers.sync(villages, [], 4);
    const tributeRings = () =>
      markers.group.children
        .filter((m) => (m as THREE.InstancedMesh).geometry.type === "TorusGeometry")
        .reduce((n, m) => n + (m as THREE.InstancedMesh).count, 0);
    expect(tributeRings()).toBe(3);
    markers.setVisibility(tiers, "clan-bjorn");
    expect(tributeRings()).toBe(2);
    markers.dispose();
  });
});

describe("minimap drawing", () => {
  afterEach(() => vi.unstubAllGlobals());

  function fills() {
    const drawn: string[] = [];
    const element = () => {
      const ctx = new Proxy({ fillStyle: "" } as Record<string, unknown>, {
        get: (target, key: string) =>
          key === "fillStyle"
            ? target[key]
            : key === "fillRect"
              ? () => drawn.push(target["fillStyle"] as string)
              : () => undefined
      });
      return {
        getContext: () => ctx,
        setAttribute: () => undefined,
        addEventListener: () => undefined,
        append: () => undefined,
        classList: { toggle: () => undefined },
        dataset: {}
      };
    };
    vi.stubGlobal("document", { createElement: element });
    const minimap = createMinimap(field, { appendChild: () => undefined } as unknown as HTMLElement, () => undefined);
    return { minimap, drawn };
  }

  const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;

  it("draws only the seats seatsVisibleTo returns, in the faction accent", () => {
    const tiers = new Uint8Array(hexMap.tiles.length).fill(1);
    const seats = [hall("own", "clan-bjorn", 0), hall("foe", "clan-astrid", 5)];
    expect(seatsVisibleTo(hexMap, seats, "clan-bjorn", tiers).map((s) => s.id)).toEqual(["own"]);
    const { minimap, drawn } = fills();
    minimap.update(seats, tiers, [], "clan-bjorn");
    expect(drawn).toContain(hex(factionPalette("clan-bjorn").accent));
    expect(drawn).not.toContain(hex(factionPalette("clan-astrid").accent));
  });

  it("keeps a razed village's dot until its tile is visible", () => {
    const tiers = new Uint8Array(hexMap.tiles.length).fill(1);
    const { minimap, drawn } = fills();
    minimap.update([], tiers, [], "clan-bjorn", [coordOf(0)]);
    expect(drawn.length).toBe(hexMap.tiles.length + 1);
  });
});

describe("menu pan", () => {
  it("starts at the current view and stays close to it", () => {
    expect(menuPanOffset(0)).toEqual({ x: 0, z: 0 });
    for (let t = 0; t < 400; t += 3) {
      const { x, z } = menuPanOffset(t);
      expect(Math.hypot(x, z)).toBeLessThanOrEqual(MENU_PAN_REACH);
    }
    expect(menuPanOffset(10).x).not.toBe(0);
  });
});
