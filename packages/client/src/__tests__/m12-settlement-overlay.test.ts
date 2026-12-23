import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { HexMap, hexSpiral, TWIN_FJORDS_MAP, type AxialCoord, type Settlement } from "@raventide/engine";
import { createSettlementOverlay } from "../renderer/settlementOverlay";
import { createTerrainField } from "../renderer/terrainMath";

class FakeElement {
  children: FakeElement[] = [];
  parent: FakeElement | null = null;
  hidden = false;
  className = "";
  textContent = "";
  dataset: Record<string, string> = {};
  style = { transform: "", setProperty: (): void => undefined };
  setAttribute(): void {}
  appendChild(child: FakeElement): FakeElement {
    child.parent = this;
    this.children.push(child);
    return child;
  }
  append(...children: FakeElement[]): void {
    children.forEach((c) => this.appendChild(c));
  }
  replaceChildren(): void {
    this.children = [];
  }
  remove(): void {}
  contains(other: FakeElement | null): boolean {
    for (let el = other; el; el = el.parent) if (el === this) return true;
    return false;
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, right: 10, bottom: 10 };
  }
}

const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
const field = createTerrainField(hexMap);
const inland = hexMap.tiles.find((t) =>
  hexSpiral(t, 2).every((c) => {
    const idx = hexMap.getTileIndex(c.q, c.r);
    return idx !== -1 && hexMap.tiles[idx]!.terrain !== "DEEP_SEA";
  })
)!;
const center: AxialCoord = { q: inland.q, r: inland.r };
const centerIdx = hexMap.getTileIndex(center.q, center.r);

function settlement(id: string, factionId: string, coord: AxialCoord = center): Settlement {
  return { id, factionId, name: id, coord, isCapital: false, hallTier: 1 } as unknown as Settlement;
}

function cameraOver(coord: AxialCoord): THREE.PerspectiveCamera {
  const idx = hexMap.getTileIndex(coord.q, coord.r);
  const x = field.tileCenters[idx * 3]!;
  const z = field.tileCenters[idx * 3 + 2]!;
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
  camera.position.set(x, 20, z + 10);
  camera.lookAt(x, 0, z);
  camera.updateMatrixWorld();
  return camera;
}

let container: FakeElement;
let hit: FakeElement | null;
let now: number;
const elementFromPoint = vi.fn(() => hit);

beforeEach(() => {
  container = new FakeElement();
  hit = container;
  now = 1000;
  elementFromPoint.mockClear();
  vi.stubGlobal("document", { createElement: () => new FakeElement(), elementFromPoint });
  vi.spyOn(performance, "now").mockImplementation(() => now);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function overlay() {
  return createSettlementOverlay(field, container as unknown as HTMLElement);
}

describe("M12 settlement overlay", () => {
  it("frees the old border geometry when settlements change", () => {
    const bundle = overlay();
    bundle.sync([settlement("a", "clan-bjorn")], "clan-bjorn", null);
    const first = bundle.borderMesh.geometry;
    const disposed = vi.fn();
    first.addEventListener("dispose", disposed);
    bundle.sync([settlement("b", "clan-bjorn")], "clan-bjorn", null);
    expect(disposed).toHaveBeenCalledTimes(1);
    expect(bundle.borderMesh.geometry).not.toBe(first);
    expect(bundle.borderMesh.visible).toBe(true);

    const last = vi.fn();
    bundle.borderMesh.geometry.addEventListener("dispose", last);
    bundle.dispose();
    expect(last).toHaveBeenCalledTimes(1);
  });

  it("creates an enemy nameplate only once its hex is visible", () => {
    const bundle = overlay();
    const camera = cameraOver(center);
    const tiers = new Uint8Array(hexMap.tiles.length);
    tiers[centerIdx] = 1;
    bundle.sync([settlement("enemy", "clan-astrid")], "clan-bjorn", tiers);
    bundle.updateLabels(camera, 800, 800);
    const layer = container.children[0]!;
    expect(layer.children).toHaveLength(0);

    tiers[centerIdx] = 2;
    bundle.setVisibility(tiers);
    bundle.updateLabels(camera, 800, 800);
    expect(layer.children).toHaveLength(1);
    expect(layer.children[0]!.hidden).toBe(false);
  });

  it("checks HUD overlap at most every 250 ms and picks up a new panel within that time", () => {
    const bundle = overlay();
    const camera = cameraOver(center);
    bundle.sync([settlement("own", "clan-bjorn")], "clan-bjorn", null);
    bundle.updateLabels(camera, 800, 800);
    const plate = container.children[0]!.children[0]!;
    expect(plate.hidden).toBe(false);
    expect(elementFromPoint).toHaveBeenCalledTimes(4);

    hit = new FakeElement();
    for (let i = 0; i < 10; i++) {
      now += 20;
      bundle.updateLabels(camera, 800, 800);
    }
    expect(elementFromPoint).toHaveBeenCalledTimes(4);
    expect(plate.hidden).toBe(false);

    now += 50;
    bundle.updateLabels(camera, 800, 800);
    expect(elementFromPoint.mock.calls.length).toBeGreaterThan(4);
    expect(plate.hidden).toBe(true);
    now += 20;
    bundle.updateLabels(camera, 800, 800);
    expect(plate.hidden).toBe(true);
  });
});
