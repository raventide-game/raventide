import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { HexMap, TWIN_FJORDS_MAP, VISIBILITY_VISIBLE, type Settlement, type Village, type Warband } from "@raventide/engine";
import { createTerrainField } from "../renderer/terrainMath";
import { BIRD_ALTITUDE, birdFlight, createAtmosphere, SMOKE_PUFFS } from "../renderer/atmosphere";
import { createWarbandRenderer, factionPalette } from "../renderer/warbandRenderer";
import { unitTokenScale } from "../renderer/warbandLayout";
import type { TerrainPatternSet } from "../renderer/terrainPatterns";
import { FOG_OF_WAR_GLSL, FOG_WOBBLE } from "../renderer/terrainMesh";
import { createVillageMarkers } from "../renderer/villageMarkers";
import {
  buildVillageSummary,
  observeLand,
  restoreFogMemory,
  saveFogMemory,
  type FogMemory,
  type KnownSite,
  type LandMemory
} from "../ui/villageView";
import { createMinimap } from "../renderer/minimap";
import { rememberSeats, seatsVisibleTo } from "../renderer/territory";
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

describe("villages on fogged tiles", () => {
  const tiersWith = (visible: number[], tier = 1): Uint8Array => {
    const tiers = new Uint8Array(hexMap.tiles.length).fill(tier);
    for (const i of visible) tiers[i] = VISIBILITY_VISIBLE;
    return tiers;
  };
  const observe = (
    memory: LandMemory,
    villages: Village[],
    ruins: number[],
    tiers: Uint8Array | null
  ): KnownSite[] => observeLand(memory, hexMap, villages, ruins.map(coordOf), "clan-bjorn", tiers);
  const named = (tile: number, extra: Partial<Village> = {}): Village => ({
    ...village(tile),
    name: `n${tile}`,
    population: 40,
    militia: 6,
    ...extra
  });

  it("keeps what the viewer last saw, also after the engine drops the ruin", () => {
    const memory: LandMemory = new Map();
    observe(memory, [named(0)], [1], tiersWith([0, 1]));
    const later = observe(memory, [], [], tiersWith([]));
    expect(later.map((s) => [s.coord, s.village?.name ?? null])).toEqual([
      [coordOf(0), "n0"],
      [coordOf(1), null]
    ]);
    expect(observe(memory, [], [], tiersWith([0, 1]))).toEqual([]);
  });

  it("does not take over changes made out of sight", () => {
    const memory: LandMemory = new Map();
    observe(memory, [named(0)], [], tiersWith([0]));
    const [site] = observe(
      memory,
      [named(0, { population: 5, tributaryOf: "clan-astrid", lastRaidedTurn: 3 })],
      [],
      tiersWith([])
    );
    expect(site!.village).toMatchObject({ population: 40, lastRaidedTurn: 0 });
    expect(site!.village!.tributaryOf).toBeUndefined();
  });

  it("shows a never-seen site the same whether it holds a village or a ruin, even once the ruin is gone", () => {
    const memory: LandMemory = new Map();
    const sites = observe(memory, [named(0, { tributaryOf: "clan-astrid" })], [1], tiersWith([]));
    expect(sites.map((s) => s.village)).toEqual(
      [0, 1].map((i) => ({ id: expect.any(String), name: "Village", coord: coordOf(i), lastRaidedTurn: 0 }))
    );
    expect(observe(memory, [], [], tiersWith([]))).toEqual(sites);
    expect(buildVillageSummary(sites[0]!.village!, 9)).toEqual({ name: "Village" });
  });

  it("stays live for the viewer's tributaries and drops a lost tribute", () => {
    const memory: LandMemory = new Map();
    const own = named(0, { tributaryOf: "clan-bjorn" });
    expect(observe(memory, [own], [], tiersWith([]))[0]!.village).toEqual(own);
    const [lost] = observe(memory, [named(0, { tributaryOf: "clan-astrid" })], [], tiersWith([]));
    expect(lost!.village!.tributaryOf).toBeUndefined();
  });

  it("hides unexplored sites and shows everything without fog", () => {
    expect(observe(new Map(), [named(0)], [1], tiersWith([], 0))).toEqual([]);
    expect(observe(new Map(), [named(0)], [1], null).map((s) => s.village?.name ?? null)).toEqual(["n0", null]);
  });

  it("keeps the marker meshes while nothing visible about them changes", () => {
    const markers = createVillageMarkers(field);
    const sites = observe(new Map(), [named(0)], [1], null);
    markers.sync(sites, 4);
    const meshes = [...markers.group.children];
    markers.setVisibility(tiersWith([0]));
    markers.sync([...sites], 5);
    expect(markers.group.children).toHaveLength(meshes.length);
    markers.group.children.forEach((mesh, i) => expect(mesh).toBe(meshes[i]));
    markers.sync(sites.slice(0, 1), 5);
    expect(markers.group.children).not.toContain(meshes[0]);
    markers.dispose();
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

  it("dots remembered villages but not ruins", () => {
    const { minimap, drawn } = fills();
    const ruin = { coord: coordOf(0), village: null };
    const site = { coord: coordOf(1), village: { id: "v", name: "v", coord: coordOf(1), lastRaidedTurn: 0 } };
    minimap.update([], null, [ruin, site], "clan-bjorn");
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

describe("remembered rival holds", () => {
  it("keeps a seen hold out of sight, never adds unseen ones, and drops a hold seen gone", () => {
    const memory = new Map<number, Settlement>();
    const tiers = new Uint8Array(hexMap.tiles.length).fill(VISIBILITY_VISIBLE);
    const foe = hall("foe", "clan-astrid", 5);
    expect(rememberSeats(memory, hexMap, [foe], "clan-bjorn", tiers).map((s) => s.id)).toEqual(["foe"]);
    tiers.fill(1);
    const founded = hall("new", "clan-astrid", 9);
    expect(rememberSeats(memory, hexMap, [foe, founded], "clan-bjorn", tiers).map((s) => s.id)).toEqual(["foe"]);
    expect(rememberSeats(memory, hexMap, [], "clan-bjorn", tiers).map((s) => s.id)).toEqual(["foe"]);
    tiers[5] = VISIBILITY_VISIBLE;
    expect(rememberSeats(memory, hexMap, [], "clan-bjorn", tiers)).toEqual([]);
  });

  it("shows live holds only when fog is off", () => {
    const memory = new Map<number, Settlement>();
    rememberSeats(memory, hexMap, [hall("foe", "clan-astrid", 5)], "clan-bjorn", null);
    expect(rememberSeats(memory, hexMap, [], "clan-bjorn", null)).toEqual([]);
  });

  it("keeps remembered holds and sites through a save and load", () => {
    const tiers = new Uint8Array(hexMap.tiles.length).fill(VISIBILITY_VISIBLE);
    const fog: FogMemory = { byFaction: new Map([["clan-bjorn", new Map()]]), holdsByFaction: new Map([["clan-bjorn", new Map()]]) };
    rememberSeats(fog.holdsByFaction.get("clan-bjorn")!, hexMap, [hall("foe", "clan-astrid", 5)], "clan-bjorn", tiers);
    observeLand(fog.byFaction.get("clan-bjorn")!, hexMap, [village(7)], [coordOf(8)], "clan-bjorn", tiers);
    const saved = JSON.parse(JSON.stringify(saveFogMemory(fog)));
    tiers.fill(1);
    const loaded: FogMemory = { byFaction: new Map(), holdsByFaction: new Map() };
    restoreFogMemory(loaded, hexMap, saved);
    const holds = rememberSeats(loaded.holdsByFaction.get("clan-bjorn")!, hexMap, [], "clan-bjorn", tiers);
    expect(holds.map((s) => s.id)).toEqual(["foe"]);
    const sites = observeLand(loaded.byFaction.get("clan-bjorn")!, hexMap, [], [], "clan-bjorn", tiers);
    expect(sites.map((s) => s.village?.id ?? null).sort()).toEqual([null, "v7"].sort());
  });
});
