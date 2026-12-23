import * as THREE from "three";
import type { FactionId, Settlement } from "@raventide/engine";
import { hexEdgeEndpoints, WATER_LEVEL, type TerrainField } from "./terrainMath";
import {
  computeTerritoryBorderEdges,
  computeTerritoryOwners,
  isSettlementNameplateVisible,
  seatsVisibleTo
} from "./territory";
import { factionPalette } from "./warbandRenderer";

export interface SettlementOverlayBundle {
  readonly borderMesh: THREE.Mesh;
  sync(
    settlements: readonly Settlement[],
    viewerFactionId: FactionId,
    visibilityTiers: Uint8Array | null
  ): void;
  setVisibility(visibilityTiers: Uint8Array | null): void;
  updateLabels(camera: THREE.Camera, width: number, height: number): void;
  dispose(): void;
}

const BORDER_OUTER = 0.95;
const BORDER_INNER = 0.8;
const BORDER_LIFT = 0.05;
const BORDER_SEGMENTS = 4;
const NAMEPLATE_LIFT = 1.1;
const OVERLAP_CHECK_MS = 250;

interface Nameplate {
  readonly settlement: Settlement;
  readonly isOwn: boolean;
  readonly tileIndex: number;
  readonly anchor: THREE.Vector3;
  el: HTMLDivElement | null;
  occluded: boolean;
}

function isUnobstructed(container: HTMLElement, x: number, y: number): boolean {
  const hit = document.elementFromPoint(x, y);
  return hit !== null && container.contains(hit);
}

export function createSettlementOverlay(
  field: TerrainField,
  container: HTMLElement
): SettlementOverlayBundle {
  const material = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });
  const borderMesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  borderMesh.renderOrder = 2;
  borderMesh.frustumCulled = false;

  const layer = document.createElement("div");
  layer.className = "settlement-nameplates";
  layer.setAttribute("aria-hidden", "true");
  container.appendChild(layer);

  let settlements: readonly Settlement[] = [];
  let viewer: FactionId | null = null;
  let tiers: Uint8Array | null = null;
  let plates: Nameplate[] = [];
  let lastOverlapCheck = -Infinity;
  const projected = new THREE.Vector3();
  const color = new THREE.Color();

  const heightAt = (x: number, z: number): number =>
    Math.max(WATER_LEVEL, field.sampleHeight(x, z)) + BORDER_LIFT;

  const rebuildBorders = (): void => {
    const seats = viewer === null ? [] : seatsVisibleTo(field.hexMap, settlements, viewer, tiers);
    const owners = computeTerritoryOwners(field.hexMap, seats);
    const edges = computeTerritoryBorderEdges(field.hexMap, owners, tiers);
    const positions = new Float32Array(edges.length * BORDER_SEGMENTS * 6 * 3);
    const colors = new Float32Array(edges.length * BORDER_SEGMENTS * 6 * 4);
    let v = 0;
    const push = (x: number, z: number, alpha: number): void => {
      positions[v * 3] = x;
      positions[v * 3 + 1] = heightAt(x, z);
      positions[v * 3 + 2] = z;
      colors[v * 4] = color.r;
      colors[v * 4 + 1] = color.g;
      colors[v * 4 + 2] = color.b;
      colors[v * 4 + 3] = alpha;
      v += 1;
    };
    for (const edge of edges) {
      color.setHex(factionPalette(edge.factionId).primary).offsetHSL(0, 0.1, 0.08);
      const cx = field.tileCenters[edge.tileIndex * 3]!;
      const cz = field.tileCenters[edge.tileIndex * 3 + 2]!;
      const [ox0, oz0, ox1, oz1] = hexEdgeEndpoints(cx, cz, edge.dir, field.hexRadius * BORDER_OUTER);
      const [ix0, iz0, ix1, iz1] = hexEdgeEndpoints(cx, cz, edge.dir, field.hexRadius * BORDER_INNER);
      for (let s = 0; s < BORDER_SEGMENTS; s++) {
        const a = s / BORDER_SEGMENTS;
        const b = (s + 1) / BORDER_SEGMENTS;
        const oax = ox0 + (ox1 - ox0) * a;
        const oaz = oz0 + (oz1 - oz0) * a;
        const obx = ox0 + (ox1 - ox0) * b;
        const obz = oz0 + (oz1 - oz0) * b;
        const iax = ix0 + (ix1 - ix0) * a;
        const iaz = iz0 + (iz1 - iz0) * a;
        const ibx = ix0 + (ix1 - ix0) * b;
        const ibz = iz0 + (iz1 - iz0) * b;
        push(oax, oaz, 0.95);
        push(obx, obz, 0.95);
        push(iax, iaz, 0.1);
        push(obx, obz, 0.95);
        push(ibx, ibz, 0.1);
        push(iax, iaz, 0.1);
      }
    }
    borderMesh.geometry.dispose();
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 4));
    geometry.setDrawRange(0, v);
    borderMesh.geometry = geometry;
    borderMesh.visible = v > 0;
  };

  const createPlateElement = (s: Settlement): HTMLDivElement => {
    const el = document.createElement("div");
    el.className = s.isCapital ? "settlement-nameplate is-capital" : "settlement-nameplate";
    el.dataset.settlementId = s.id;
    el.style.setProperty(
      "--faction-color",
      `#${factionPalette(s.factionId).primary.toString(16).padStart(6, "0")}`
    );
    el.style.setProperty(
      "--faction-accent",
      `#${factionPalette(s.factionId).accent.toString(16).padStart(6, "0")}`
    );
    const shield = document.createElement("span");
    shield.className = "settlement-nameplate__shield";
    shield.textContent = String(s.hallTier);
    const name = document.createElement("span");
    name.className = "settlement-nameplate__name";
    name.textContent = s.name;
    el.append(shield, name);
    layer.appendChild(el);
    return el;
  };

  const rebuildPlates = (): void => {
    layer.replaceChildren();
    plates = settlements.map((s) => {
      const tileIndex = field.hexMap.getTileIndex(s.coord.q, s.coord.r);
      const anchor =
        tileIndex === -1
          ? new THREE.Vector3()
          : new THREE.Vector3(
              field.tileCenters[tileIndex * 3]!,
              Math.max(WATER_LEVEL, field.tileCenters[tileIndex * 3 + 1]!) + NAMEPLATE_LIFT,
              field.tileCenters[tileIndex * 3 + 2]!
            );
      return { settlement: s, isOwn: s.factionId === viewer, tileIndex, anchor, el: null, occluded: false };
    });
  };

  return {
    borderMesh,
    sync(
      next: readonly Settlement[],
      viewerFactionId: FactionId,
      visibilityTiers: Uint8Array | null
    ): void {
      const platesChanged =
        viewerFactionId !== viewer ||
        next.length !== settlements.length ||
        next.some((s, i) => {
          const prev = settlements[i];
          return (
            !prev ||
            prev.id !== s.id ||
            prev.name !== s.name ||
            prev.factionId !== s.factionId ||
            prev.hallTier !== s.hallTier ||
            prev.isCapital !== s.isCapital
          );
        });
      settlements = next;
      viewer = viewerFactionId;
      tiers = visibilityTiers;
      if (platesChanged) rebuildPlates();
      rebuildBorders();
    },
    setVisibility(visibilityTiers: Uint8Array | null): void {
      tiers = visibilityTiers;
      rebuildBorders();
    },
    updateLabels(camera: THREE.Camera, width: number, height: number): void {
      const now = performance.now();
      const checkOverlap = now - lastOverlapCheck >= OVERLAP_CHECK_MS;
      for (const plate of plates) {
        if (!isSettlementNameplateVisible(plate.tileIndex, tiers, plate.isOwn)) {
          if (plate.el) plate.el.hidden = true;
          continue;
        }
        plate.el ??= createPlateElement(plate.settlement);
        projected.copy(plate.anchor).project(camera);
        const visible = projected.z > -1 && projected.z < 1;
        if (visible) {
          const x = ((projected.x + 1) / 2) * width;
          const y = ((1 - projected.y) / 2) * height;
          plate.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
        }
        plate.el.hidden = !visible || (!checkOverlap && plate.occluded);
      }
      if (!checkOverlap || typeof document.elementFromPoint !== "function") return;
      lastOverlapCheck = now;
      for (const plate of plates) {
        if (!plate.el || plate.el.hidden) continue;
        const rect = plate.el.getBoundingClientRect();
        plate.occluded = !(
          isUnobstructed(container, rect.left, rect.top) &&
          isUnobstructed(container, rect.right - 1, rect.top) &&
          isUnobstructed(container, rect.left, rect.bottom - 1) &&
          isUnobstructed(container, rect.right - 1, rect.bottom - 1)
        );
        plate.el.hidden = plate.occluded;
      }
    },
    dispose(): void {
      layer.remove();
      borderMesh.geometry.dispose();
      material.dispose();
    }
  };
}
