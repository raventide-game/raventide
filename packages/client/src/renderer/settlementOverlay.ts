import * as THREE from "three";
import { isWaterTerrain, type FactionId, type Settlement } from "@raventide/engine";
import { hexEdgeEndpoints, WATER_LEVEL, type TerrainField } from "./terrainMath";
import {
  computeTerritoryBorderEdges,
  computeTerritoryOwners,
  isSettlementNameplateVisible,
  seatsVisibleTo,
  territoryStyle
} from "./territory";
import { factionPalette, factionEmblem } from "./warbandRenderer";
import { EMBLEM_KINDS, emblemPathData, type FactionEmblem } from "./factionEmblems";
import { createEmblemGeometry } from "./emblemGeometry";

export interface SettlementOverlayBundle {
  readonly group: THREE.Group;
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

const BORDER_LIFT = 0.05;
const BORDER_SEGMENTS = 4;
const NAMEPLATE_LIFT = 1.1;
const OVERLAP_CHECK_MS = 250;
const TERRITORY_TINT_RADIUS = 0.9;
const BANNER_OFFSET_X = -0.44;
const BANNER_OFFSET_Z = 0.2;

interface Nameplate {
  readonly settlement: Settlement;
  readonly isOwn: boolean;
  readonly tileIndex: number;
  readonly anchor: THREE.Vector3;
  el: HTMLDivElement | null;
  inFrustum: boolean;
  occluded: boolean;
}

function isUnobstructed(container: HTMLElement, x: number, y: number): boolean {
  const hit = document.elementFromPoint(x, y);
  return hit !== null && container.contains(hit);
}

export function createSettlementOverlay(
  field: TerrainField,
  container: HTMLElement,
  toonGradient?: THREE.Texture | null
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
  const group = new THREE.Group();
  group.add(borderMesh);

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

  const styleAt = (tileIndex: number) =>
    territoryStyle(isWaterTerrain(field.hexMap.tiles[tileIndex]!.terrain));

  const rebuildBorders = (): void => {
    const seats = viewer === null ? [] : seatsVisibleTo(field.hexMap, settlements, viewer, tiers);
    const owners = computeTerritoryOwners(field.hexMap, seats);
    const edges = computeTerritoryBorderEdges(field.hexMap, owners, tiers);
    let ownedTiles = 0;
    for (let i = 0; i < owners.length; i++) {
      if (owners[i] && (tiers === null || (tiers[i] ?? 0) > 0)) ownedTiles += 1;
    }
    const vertexCount = ownedTiles * 18 + edges.length * BORDER_SEGMENTS * 6;
    const positions = new Float32Array(vertexCount * 3);
    const colors = new Float32Array(vertexCount * 4);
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
    for (let i = 0; i < owners.length; i++) {
      const factionId = owners[i];
      if (!factionId) continue;
      if (tiers !== null && (tiers[i] ?? 0) === 0) continue;
      color.setHex(factionPalette(factionId).primary);
      const cx = field.tileCenters[i * 3]!;
      const cz = field.tileCenters[i * 3 + 2]!;
      const { tintAlpha } = styleAt(i);
      for (let side = 0; side < 6; side++) {
        const a0 = Math.PI / 6 + (side * Math.PI) / 3;
        const a1 = Math.PI / 6 + ((side + 1) * Math.PI) / 3;
        const r = field.hexRadius * TERRITORY_TINT_RADIUS;
        push(cx, cz, tintAlpha);
        push(cx + Math.cos(a0) * r, cz + Math.sin(a0) * r, tintAlpha);
        push(cx + Math.cos(a1) * r, cz + Math.sin(a1) * r, tintAlpha);
      }
    }
    for (const edge of edges) {
      color.setHex(factionPalette(edge.factionId).primary).offsetHSL(0, 0.1, 0.08);
      const style = styleAt(edge.tileIndex);
      const cx = field.tileCenters[edge.tileIndex * 3]!;
      const cz = field.tileCenters[edge.tileIndex * 3 + 2]!;
      const [ox0, oz0, ox1, oz1] = hexEdgeEndpoints(cx, cz, edge.dir, field.hexRadius * style.outer);
      const [ix0, iz0, ix1, iz1] = hexEdgeEndpoints(cx, cz, edge.dir, field.hexRadius * style.inner);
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
        push(oax, oaz, style.borderAlpha);
        push(obx, obz, style.borderAlpha);
        push(iax, iaz, style.borderAlpha * 0.1);
        push(obx, obz, style.borderAlpha);
        push(ibx, ibz, style.borderAlpha * 0.1);
        push(iax, iaz, style.borderAlpha * 0.1);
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
    const emblem = document.createElement("span");
    emblem.className = "settlement-nameplate__emblem";
    emblem.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${emblemPathData(factionEmblem(s.factionId))}" fill="currentColor" stroke="#1c1510" stroke-width="1.5" stroke-linejoin="round" /></svg>`;
    el.dataset.emblem = factionEmblem(s.factionId);
    const shield = document.createElement("span");
    shield.className = "settlement-nameplate__shield";
    shield.textContent = String(s.hallTier);
    const name = document.createElement("span");
    name.className = "settlement-nameplate__name";
    name.textContent = s.name;
    el.append(emblem, shield, name);
    layer.appendChild(el);
    return el;
  };

  const bannerPoleGeom = new THREE.CylinderGeometry(0.014, 0.018, 0.62, 5).translate(0, 0.31, 0);
  const bannerClothGeom = new THREE.BoxGeometry(0.26, 0.18, 0.02).translate(0.13, 0.52, 0);
  const bannerEmblemGeoms = new Map<FactionEmblem, THREE.BufferGeometry>(
    EMBLEM_KINDS.map((emblem) => [emblem, createEmblemGeometry(emblem, 0.075, 0.13, 0.52, 0.012)])
  );
  const poleMat = new THREE.MeshToonMaterial({ color: 0x694225, gradientMap: toonGradient ?? null });
  const clothMat = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: toonGradient ?? null });
  const bannerGroup = new THREE.Group();
  group.add(bannerGroup);
  const bannerMatrix = new THREE.Matrix4();
  const bannerPosition = new THREE.Vector3();
  const bannerScale = new THREE.Vector3(1, 1, 1);
  const bannerRotation = new THREE.Quaternion();
  let bannerCapacity = 0;
  let bannerPole: THREE.InstancedMesh | null = null;
  let bannerCloth: THREE.InstancedMesh | null = null;
  let bannerEmblems = new Map<FactionEmblem, THREE.InstancedMesh>();

  const disposeBannerMeshes = (): void => {
    for (const mesh of [bannerPole, bannerCloth, ...bannerEmblems.values()]) {
      if (!mesh) continue;
      bannerGroup.remove(mesh);
      mesh.dispose();
    }
    bannerPole = null;
    bannerCloth = null;
    bannerEmblems = new Map();
  };

  const allocateBanners = (needed: number): void => {
    let capacity = Math.max(8, bannerCapacity);
    while (capacity < needed) capacity *= 2;
    if (capacity === bannerCapacity) return;
    disposeBannerMeshes();
    bannerCapacity = capacity;
    bannerPole = new THREE.InstancedMesh(bannerPoleGeom, poleMat, capacity);
    bannerCloth = new THREE.InstancedMesh(bannerClothGeom, clothMat, capacity);
    bannerGroup.add(bannerPole, bannerCloth);
    for (const emblem of EMBLEM_KINDS) {
      const mesh = new THREE.InstancedMesh(bannerEmblemGeoms.get(emblem)!, clothMat, capacity);
      mesh.count = 0;
      mesh.visible = false;
      bannerEmblems.set(emblem, mesh);
      bannerGroup.add(mesh);
    }
  };

  const rebuildBanners = (): void => {
    const shown = plates.filter(
      (plate) =>
        plate.tileIndex >= 0 && isSettlementNameplateVisible(plate.tileIndex, tiers, plate.isOwn)
    );
    allocateBanners(shown.length);
    const pole = bannerPole;
    const cloth = bannerCloth;
    if (!pole || !cloth) return;
    const emblemCounts = new Map<FactionEmblem, number>(EMBLEM_KINDS.map((e) => [e, 0]));
    shown.forEach((plate, index) => {
      const x = field.tileCenters[plate.tileIndex * 3]! + BANNER_OFFSET_X;
      const z = field.tileCenters[plate.tileIndex * 3 + 2]! + BANNER_OFFSET_Z;
      bannerPosition.set(x, Math.max(WATER_LEVEL, field.sampleHeight(x, z)), z);
      bannerMatrix.compose(bannerPosition, bannerRotation, bannerScale);
      const palette = factionPalette(plate.settlement.factionId);
      color.setHex(palette.primary);
      pole.setMatrixAt(index, bannerMatrix);
      cloth.setMatrixAt(index, bannerMatrix);
      cloth.setColorAt(index, color);
      const emblem = factionEmblem(plate.settlement.factionId);
      const mesh = bannerEmblems.get(emblem)!;
      const slot = emblemCounts.get(emblem)!;
      mesh.setMatrixAt(slot, bannerMatrix);
      mesh.setColorAt(slot, color.setHex(palette.accent));
      emblemCounts.set(emblem, slot + 1);
    });
    pole.count = shown.length;
    cloth.count = shown.length;
    pole.visible = shown.length > 0;
    cloth.visible = shown.length > 0;
    pole.instanceMatrix.needsUpdate = true;
    cloth.instanceMatrix.needsUpdate = true;
    if (cloth.instanceColor) cloth.instanceColor.needsUpdate = true;
    for (const emblem of EMBLEM_KINDS) {
      const mesh = bannerEmblems.get(emblem)!;
      const count = emblemCounts.get(emblem)!;
      mesh.count = count;
      mesh.visible = count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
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
      return {
        settlement: s,
        isOwn: s.factionId === viewer,
        tileIndex,
        anchor,
        el: null,
        inFrustum: true,
        occluded: false
      };
    });
  };

  let platesDirty = true;
  let lastViewWidth = -1;
  let lastViewHeight = -1;
  const lastViewMatrix = new Float32Array(16);
  const lastProjMatrix = new Float32Array(16);

  const matrixChanged = (a: Float32Array, b: readonly number[]): boolean => {
    for (let i = 0; i < 16; i++) {
      if (a[i] !== b[i]) return true;
    }
    return false;
  };

  return {
    group,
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
      platesDirty = true;
      if (platesChanged) rebuildPlates();
      rebuildBorders();
      rebuildBanners();
    },
    setVisibility(visibilityTiers: Uint8Array | null): void {
      tiers = visibilityTiers;
      platesDirty = true;
      rebuildBorders();
      rebuildBanners();
    },
    updateLabels(camera: THREE.Camera, width: number, height: number): void {
      const now = performance.now();
      const checkOverlap = now - lastOverlapCheck >= OVERLAP_CHECK_MS;
      const viewEls = camera.matrixWorldInverse.elements;
      const projEls = camera.projectionMatrix.elements;
      const layoutDirty =
        platesDirty ||
        width !== lastViewWidth ||
        height !== lastViewHeight ||
        matrixChanged(lastViewMatrix, viewEls) ||
        matrixChanged(lastProjMatrix, projEls);
      if (!layoutDirty && !checkOverlap) return;

      if (layoutDirty) {
        platesDirty = false;
        lastViewWidth = width;
        lastViewHeight = height;
        lastViewMatrix.set(viewEls);
        lastProjMatrix.set(projEls);
      }

      for (const plate of plates) {
        if (!isSettlementNameplateVisible(plate.tileIndex, tiers, plate.isOwn)) {
          if (plate.el && !plate.el.hidden) plate.el.hidden = true;
          continue;
        }
        plate.el ??= createPlateElement(plate.settlement);
        if (layoutDirty) {
          projected.copy(plate.anchor).project(camera);
          plate.inFrustum = projected.z > -1 && projected.z < 1;
          if (plate.inFrustum) {
            const x = ((projected.x + 1) / 2) * width;
            const y = ((1 - projected.y) / 2) * height;
            const nextTransform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
            if (plate.el.style.transform !== nextTransform) {
              plate.el.style.transform = nextTransform;
            }
          }
        }
        const nextHidden = !plate.inFrustum || (!checkOverlap && plate.occluded);
        if (plate.el.hidden !== nextHidden) {
          plate.el.hidden = nextHidden;
        }
      }
      if (!checkOverlap || typeof document.elementFromPoint !== "function") return;
      lastOverlapCheck = now;
      // Read phase: compute all occlusion flags before mutating any DOM hidden state (prevents interleaved reflows)
      const measured: Array<{ plate: (typeof plates)[number]; occluded: boolean }> = [];
      for (const plate of plates) {
        if (!plate.el || plate.el.hidden) continue;
        const rect = plate.el.getBoundingClientRect();
        const occluded = !(
          isUnobstructed(container, rect.left, rect.top) &&
          isUnobstructed(container, rect.right - 1, rect.top) &&
          isUnobstructed(container, rect.left, rect.bottom - 1) &&
          isUnobstructed(container, rect.right - 1, rect.bottom - 1)
        );
        measured.push({ plate, occluded });
      }
      // Write phase: apply occlusion changes in a single batch
      for (const { plate, occluded } of measured) {
        plate.occluded = occluded;
        if (plate.el && plate.el.hidden !== occluded) {
          plate.el.hidden = occluded;
        }
      }
    },
    dispose(): void {
      layer.remove();
      borderMesh.geometry.dispose();
      material.dispose();
      disposeBannerMeshes();
      bannerPoleGeom.dispose();
      bannerClothGeom.dispose();
      for (const geom of bannerEmblemGeoms.values()) geom.dispose();
      poleMat.dispose();
      clothMat.dispose();
    }
  };
}
