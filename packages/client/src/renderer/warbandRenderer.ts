import * as THREE from "three";
import {
  axialToWorld,
  isWarbandStealthed,
  isWarbandVisibleToFaction,
  isWaterTerrain,
  type AxialCoord,
  type FactionId,
  type FactionVisibility,
  type ReachableTile,
  type Warband
} from "@raventide/engine";
import { WATER_LEVEL, type TerrainField } from "./terrainMath";
import type { TerrainPatternSet } from "./terrainPatterns";
import { samplePath, trimPathToDestination, type PathPoint } from "./pathAnimation";
import { layoutWarband, type WarbandLayout } from "./warbandLayout";
import { EMBLEM_KINDS, type FactionEmblem } from "./factionEmblems";
import { createEmblemGeometry } from "./emblemGeometry";

const FIGURE_SCALE = 1.5;
const PULSE_SECONDS = 1.2;
const SEA_REACHABLE_ALPHA = 0.55;
const SETTLEMENT_STANDOFF = 0.48;

export interface WarbandRendererBundle {
  readonly group: THREE.Group;
  syncWarbands(
    warbands: readonly Warband[],
    viewerFactionId: FactionId,
    visibility: FactionVisibility | null,
    selectedWarbandId: string | null
  ): void;
  setReachableTiles(tiles: readonly ReachableTile[], visibility: FactionVisibility | null): void;
  animateMove(warbandId: string, path: readonly AxialCoord[]): void;
  isAnimating(): boolean;
  getRenderedPosition(warbandId: string): { x: number; z: number } | null;
  update(elapsedSeconds: number, reducedMotion?: boolean): void;
  setTokenScale(scale: number): void;
  dispose(): void;
}

export interface FactionPalette {
  readonly primary: number;
  readonly accent: number;
}

const FACTION_PALETTES: ReadonlyArray<FactionPalette> = [
  { primary: 0x2c6eb5, accent: 0xf0be54 }, // Clan Bjorn: royal fjord blue & gold
  { primary: 0xc4423b, accent: 0xdce4ee }, // Clan Astrid: Nordic crimson & silver
  { primary: 0x2f8a57, accent: 0xe6c86e }, // Emerald & brass
  { primary: 0x824ea8, accent: 0xe8b86d }  // Amethyst & amber
];

export type { FactionEmblem } from "./factionEmblems";
const FACTION_EMBLEMS: ReadonlyArray<FactionEmblem> = ["raven", "wolf", "serpent", "axe"];
export const NEUTRAL_PALETTE: FactionPalette = { primary: 0x8a929c, accent: 0xd5dae0 };

function factionSlot(factionId: FactionId): number {
  if (factionId === "clan-bjorn") return 0;
  if (factionId === "clan-astrid") return 1;
  let hash = 0;
  for (let i = 0; i < factionId.length; i++) {
    hash = (Math.imul(hash, 31) + factionId.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % FACTION_PALETTES.length;
}

export function factionPalette(factionId: FactionId | null | undefined): FactionPalette {
  if (factionId == null) return NEUTRAL_PALETTE;
  return FACTION_PALETTES[factionSlot(factionId)]!;
}

export function factionEmblem(factionId: FactionId | null | undefined): FactionEmblem {
  if (factionId == null) return "neutral";
  return FACTION_EMBLEMS[factionSlot(factionId)]!;
}

export function selectionPulse(elapsedSeconds: number): { scale: number; opacity: number } {
  const t = (elapsedSeconds % PULSE_SECONDS) / PULSE_SECONDS;
  return { scale: 1 + t * 0.55, opacity: 0.9 * (1 - t) };
}

function mergeWarbandGeometries(geoms: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
  const nonIndexed = geoms.map((g) => {
    const out = g.index ? g.toNonIndexed() : g.clone();
    if (!out.getAttribute("normal")) {
      out.computeVertexNormals();
    }
    return out;
  });

  let totalVerts = 0;
  for (const g of nonIndexed) {
    totalVerts += g.getAttribute("position").count;
  }

  const posArr = new Float32Array(totalVerts * 3);
  const normArr = new Float32Array(totalVerts * 3);
  let offset = 0;
  for (const g of nonIndexed) {
    const pos = g.getAttribute("position") as THREE.BufferAttribute;
    const norm = g.getAttribute("normal") as THREE.BufferAttribute;
    posArr.set(pos.array as Float32Array, offset * 3);
    normArr.set(norm.array as Float32Array, offset * 3);
    offset += pos.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(posArr, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normArr, 3));
  merged.computeBoundingSphere();
  return merged;
}

interface WarbandVisual {
  readonly root: THREE.Group;
  readonly stealthRing: THREE.Mesh;
  readonly primary: THREE.Color;
  readonly accent: THREE.Color;
  readonly emblem: FactionEmblem;
  layout: WarbandLayout;
  heading: number;
  baseY: number;
  embarked: boolean;
  isSelected: boolean;
  isExhausted: boolean;
  anim: {
    readonly coords: readonly AxialCoord[];
    readonly points: readonly PathPoint[];
    readonly startMs: number;
  } | null;
}

export function createWarbandRenderer(
  field: TerrainField,
  patterns: TerrainPatternSet
): WarbandRendererBundle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose(): void }> = [];
  const track = <T extends { dispose(): void }>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  const bodyGeom = track(new THREE.CylinderGeometry(0.062, 0.09, 0.2, 6));
  bodyGeom.translate(0, 0.1, 0);
  const bodyOutlineGeom = track(new THREE.CylinderGeometry(0.082, 0.112, 0.24, 6));
  bodyOutlineGeom.translate(0, 0.1, 0);
  const headGeom = track(new THREE.SphereGeometry(0.058, 6, 5));
  headGeom.translate(0, 0.245, 0);
  const shieldGeom = track(new THREE.CylinderGeometry(0.078, 0.078, 0.022, 8));
  shieldGeom.rotateX(Math.PI / 2);
  shieldGeom.translate(0, 0.12, 0.075);
  const spearShaft = new THREE.CylinderGeometry(0.009, 0.009, 0.46, 4);
  spearShaft.translate(0.065, 0.2, 0.02);
  const spearTip = new THREE.ConeGeometry(0.022, 0.07, 4);
  spearTip.translate(0.065, 0.46, 0.02);
  const spearGeom = track(mergeWarbandGeometries([spearShaft, spearTip]));
  spearShaft.dispose();
  spearTip.dispose();
  const bowGeom = track(new THREE.TorusGeometry(0.11, 0.009, 3, 8, Math.PI));
  bowGeom.rotateZ(-Math.PI / 2);
  bowGeom.rotateY(Math.PI / 2);
  bowGeom.translate(0.07, 0.16, 0.035);
  const bannerPoleGeom = track(new THREE.CylinderGeometry(0.018, 0.022, 0.86, 5));
  bannerPoleGeom.translate(0, 0.43, 0);
  const bannerClothGeom = track(new THREE.BoxGeometry(0.34, 0.25, 0.018));
  bannerClothGeom.translate(0.17, -0.125, 0);
  const clothOutlineGeom = track(new THREE.BoxGeometry(0.38, 0.29, 0.014));
  clothOutlineGeom.translate(0.17, -0.125, 0);
  const emblemGeoms = EMBLEM_KINDS.map((emblem) =>
    track(createEmblemGeometry(emblem, 0.11, 0.17, -0.125, 0.011))
  );

  const shipHull = new THREE.BoxGeometry(0.62, 0.13, 0.22);
  shipHull.translate(0, 0.07, 0);
  const shipProw = new THREE.ConeGeometry(0.08, 0.26, 4);
  shipProw.rotateZ(-0.55);
  shipProw.translate(0.34, 0.16, 0);
  const shipStern = new THREE.ConeGeometry(0.07, 0.22, 4);
  shipStern.rotateZ(0.55);
  shipStern.translate(-0.33, 0.14, 0);
  const shipMast = new THREE.CylinderGeometry(0.018, 0.022, 0.56, 5);
  shipMast.translate(0, 0.34, 0);
  const shipWoodGeom = track(mergeWarbandGeometries([shipHull, shipProw, shipStern, shipMast]));
  shipHull.dispose();
  shipProw.dispose();
  shipStern.dispose();
  shipMast.dispose();

  const shipSailGeom = track(new THREE.BoxGeometry(0.025, 0.34, 0.36));
  shipSailGeom.translate(0.02, 0.36, 0);

  const prowShield = new THREE.CylinderGeometry(0.095, 0.095, 0.025, 8);
  prowShield.rotateX(Math.PI / 2);
  prowShield.translate(0.1, 0.12, 0.12);
  const portShield = new THREE.CylinderGeometry(0.095, 0.095, 0.025, 8);
  portShield.rotateX(Math.PI / 2);
  portShield.translate(-0.08, 0.12, 0.12);
  const shipAccentsGeom = track(mergeWarbandGeometries([prowShield, portShield]));
  prowShield.dispose();
  portShield.dispose();

  const baseRingGeom = track(new THREE.RingGeometry(0.38, 0.48, 16));
  baseRingGeom.rotateX(-Math.PI / 2);
  const stealthRingGeom = track(new THREE.RingGeometry(0.49, 0.61, 18));
  stealthRingGeom.rotateX(-Math.PI / 2);
  const baseRingMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  );

  const shadowGeom = track(new THREE.CircleGeometry(0.42, 16));
  shadowGeom.rotateX(-Math.PI / 2);
  shadowGeom.scale(1.15, 1, 0.85);
  shadowGeom.translate(-0.1, 0, -0.08);
  const shadowMat = track(
    new THREE.MeshBasicMaterial({ color: 0x0a0f16, transparent: true, opacity: 0.36, depthWrite: false })
  );
  const pulseMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xffe07a,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  );
  const pulseRing = new THREE.Mesh(baseRingGeom, pulseMat);
  pulseRing.name = "selection-pulse";
  pulseRing.renderOrder = 4;
  pulseRing.visible = false;
  group.add(pulseRing);

  const outlineMat = track(
    new THREE.MeshBasicMaterial({ color: 0x141920, side: THREE.BackSide })
  );
  const ironMat = track(
    new THREE.MeshToonMaterial({ color: 0x8e99a6, gradientMap: patterns.toonGradient })
  );
  const woodMat = track(
    new THREE.MeshToonMaterial({ color: 0x694225, gradientMap: patterns.toonGradient })
  );
  const tintMat = track(
    new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: patterns.toonGradient })
  );
  const stealthMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x4be096,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  );

  interface InstancedPart {
    mesh: THREE.InstancedMesh;
    readonly geom: THREE.BufferGeometry;
    readonly mat: THREE.Material;
    count: number;
    renderOrder: number;
  }
  const parts: InstancedPart[] = [];
  const makePart = (geom: THREE.BufferGeometry, mat: THREE.Material): InstancedPart => {
    const part: InstancedPart = {
      mesh: new THREE.InstancedMesh(geom, mat, 16),
      geom,
      mat,
      count: 0,
      renderOrder: 0
    };
    part.mesh.frustumCulled = false;
    part.mesh.visible = false;
    group.add(part.mesh);
    parts.push(part);
    return part;
  };
  const shadowPart = makePart(shadowGeom, shadowMat);
  shadowPart.renderOrder = 3;
  shadowPart.mesh.renderOrder = 3;
  const bodyPart = makePart(bodyGeom, tintMat);
  const bodyOutlinePart = makePart(bodyOutlineGeom, outlineMat);
  const headPart = makePart(headGeom, ironMat);
  const shieldPart = makePart(shieldGeom, tintMat);
  const spearPart = makePart(spearGeom, woodMat);
  const bowPart = makePart(bowGeom, woodMat);
  const baseRingPart = makePart(baseRingGeom, baseRingMat);
  baseRingPart.renderOrder = 4;
  baseRingPart.mesh.renderOrder = 4;
  const polePart = makePart(bannerPoleGeom, woodMat);
  const clothPart = makePart(bannerClothGeom, tintMat);
  const clothOutlinePart = makePart(clothOutlineGeom, outlineMat);
  const emblemParts = new Map<FactionEmblem, InstancedPart>();
  EMBLEM_KINDS.forEach((emblem, i) => {
    emblemParts.set(emblem, makePart(emblemGeoms[i]!, tintMat));
  });
  const shipWoodPart = makePart(shipWoodGeom, woodMat);
  const shipSailPart = makePart(shipSailGeom, tintMat);
  const shipAccentPart = makePart(shipAccentsGeom, tintMat);

  const ensureCapacity = (part: InstancedPart, needed: number): void => {
    if (needed <= part.mesh.instanceMatrix.count) return;
    group.remove(part.mesh);
    part.mesh.dispose();
    let capacity = part.mesh.instanceMatrix.count;
    while (capacity < needed) capacity *= 2;
    part.mesh = new THREE.InstancedMesh(part.geom, part.mat, capacity);
    part.mesh.frustumCulled = false;
    part.mesh.renderOrder = part.renderOrder;
    group.add(part.mesh);
  };

  // Reachable tiles overlay (explored terrain-conforming mesh + flat unexplored shroud overlay)
  const reachableExploredMat = track(
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
      depthTest: true,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    })
  );
  const reachableUnexploredMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x9aaec2,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
      depthTest: false
    })
  );
  let reachableExploredMesh: THREE.Mesh | null = null;
  let reachableExploredGeom: THREE.BufferGeometry | null = null;
  let reachableUnexploredMesh: THREE.Mesh | null = null;
  let reachableUnexploredGeom: THREE.BufferGeometry | null = null;

  const clearReachable = (): void => {
    if (reachableExploredMesh) {
      group.remove(reachableExploredMesh);
      reachableExploredMesh = null;
    }
    if (reachableExploredGeom) {
      reachableExploredGeom.dispose();
      reachableExploredGeom = null;
    }
    if (reachableUnexploredMesh) {
      group.remove(reachableUnexploredMesh);
      reachableUnexploredMesh = null;
    }
    if (reachableUnexploredGeom) {
      reachableUnexploredGeom.dispose();
      reachableUnexploredGeom = null;
    }
  };

  const setReachableTiles = (
    tiles: readonly ReachableTile[],
    visibility: FactionVisibility | null
  ): void => {
    clearReachable();
    if (tiles.length === 0) return;

    const exploredPositions: number[] = [];
    const exploredColors: number[] = [];
    const exploredIndices: number[] = [];
    const unexploredPositions: number[] = [];
    const unexploredIndices: number[] = [];

    const fillRadius = field.hexRadius * 0.86;
    const landColor = new THREE.Color(0x52e096);
    const seaColor = new THREE.Color(0x3f9fbd);

    for (let i = 0; i < tiles.length; i++) {
      const entry = tiles[i]!;
      if (entry.cost === 0) continue;
      const tileIdx = field.hexMap.getTileIndex(entry.coord.q, entry.coord.r);
      if (tileIdx === -1) continue;
      const tile = field.hexMap.tiles[tileIdx]!;

      const isUnexplored = visibility !== null && (visibility.tiers[tileIdx] ?? 0) === 0;
      const center = axialToWorld(entry.coord, field.hexRadius);

      if (isUnexplored) {
        const baseVert = unexploredPositions.length / 3;
        unexploredPositions.push(center.x, 0.5, center.z);

        for (let side = 0; side < 6; side++) {
          const angle = Math.PI / 6 + (side * Math.PI) / 3;
          const vx = center.x + Math.cos(angle) * fillRadius;
          const vz = center.z + Math.sin(angle) * fillRadius;
          unexploredPositions.push(vx, 0.5, vz);
        }

        for (let side = 0; side < 6; side++) {
          const nextSide = (side + 1) % 6;
          unexploredIndices.push(baseVert, baseVert + 1 + nextSide, baseVert + 1 + side);
        }
      } else {
        const water = isWaterTerrain(tile.terrain);
        const col = water ? seaColor : landColor;
        const alpha = water ? SEA_REACHABLE_ALPHA : 1;
        const baseVert = exploredPositions.length / 3;

        const cy = Math.max(WATER_LEVEL + 0.04, field.sampleHeight(center.x, center.z) + 0.055);
        exploredPositions.push(center.x, cy, center.z);
        exploredColors.push(col.r, col.g, col.b, alpha);

        for (let side = 0; side < 6; side++) {
          const angle = Math.PI / 6 + (side * Math.PI) / 3;
          const vx = center.x + Math.cos(angle) * fillRadius;
          const vz = center.z + Math.sin(angle) * fillRadius;
          const vy = Math.max(WATER_LEVEL + 0.04, field.sampleHeight(vx, vz) + 0.055);
          exploredPositions.push(vx, vy, vz);
          exploredColors.push(col.r, col.g, col.b, alpha);
        }

        for (let side = 0; side < 6; side++) {
          const nextSide = (side + 1) % 6;
          exploredIndices.push(baseVert, baseVert + 1 + nextSide, baseVert + 1 + side);
        }
      }
    }

    if (exploredIndices.length > 0) {
      reachableExploredGeom = new THREE.BufferGeometry();
      reachableExploredGeom.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(exploredPositions, 3)
      );
      reachableExploredGeom.setAttribute(
        "color",
        new THREE.Float32BufferAttribute(exploredColors, 4)
      );
      reachableExploredGeom.setIndex(exploredIndices);
      reachableExploredGeom.computeBoundingSphere();

      reachableExploredMesh = new THREE.Mesh(reachableExploredGeom, reachableExploredMat);
      reachableExploredMesh.renderOrder = 3;
      group.add(reachableExploredMesh);
    }

    if (unexploredIndices.length > 0) {
      reachableUnexploredGeom = new THREE.BufferGeometry();
      reachableUnexploredGeom.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(unexploredPositions, 3)
      );
      reachableUnexploredGeom.setIndex(unexploredIndices);
      reachableUnexploredGeom.computeBoundingSphere();

      reachableUnexploredMesh = new THREE.Mesh(reachableUnexploredGeom, reachableUnexploredMat);
      reachableUnexploredMesh.renderOrder = 3;
      group.add(reachableUnexploredMesh);
    }
  };

  const visuals = new Map<string, WarbandVisual>();

  const buildVisualForWarband = (wb: Warband): WarbandVisual => {
    const palette = factionPalette(wb.factionId);
    const root = new THREE.Group();
    const stealthRing = new THREE.Mesh(stealthRingGeom, stealthMat);
    stealthRing.position.y = 0.035;
    stealthRing.visible = false;
    stealthRing.renderOrder = 4;
    root.add(stealthRing);
    group.add(root);

    return {
      root,
      stealthRing,
      layout: layoutWarband(wb.regiments, wb.embarked),
      primary: new THREE.Color(palette.primary),
      accent: new THREE.Color(palette.accent),
      emblem: factionEmblem(wb.factionId),
      heading: wb.embarked ? Math.PI / 2 : 0,
      baseY: 0,
      embarked: wb.embarked,
      isSelected: false,
      isExhausted: false,
      anim: null
    };
  };

  const anchorOf = (coord: AxialCoord): PathPoint => {
    const pos = axialToWorld(coord, field.hexRadius);
    const idx = field.hexMap.getTileIndex(coord.q, coord.r);
    const onSettlement = idx !== -1 && field.hexMap.tiles[idx]!.terrain === "SETTLEMENT";
    return onSettlement ? { x: pos.x, z: pos.z + field.hexRadius * SETTLEMENT_STANDOFF } : pos;
  };

  const groundYAt = (x: number, z: number, embarked: boolean): number =>
    embarked ? WATER_LEVEL + 0.01 : Math.max(WATER_LEVEL + 0.04, field.sampleHeight(x, z));

  const syncWarbands = (
    warbands: readonly Warband[],
    viewerFactionId: FactionId,
    visibility: FactionVisibility | null,
    selectedWarbandId: string | null
  ): void => {
    const activeIds = new Set<string>();

    for (const wb of warbands) {
      const canSee =
        visibility === null ||
        isWarbandVisibleToFaction(field.hexMap, wb, viewerFactionId, visibility);
      if (!canSee) {
        continue;
      }

      activeIds.add(wb.id);
      let vis = visuals.get(wb.id);
      if (!vis) {
        vis = buildVisualForWarband(wb);
        visuals.set(wb.id, vis);
      }

      const pos = anchorOf(wb.coord);
      vis.baseY = groundYAt(pos.x, pos.z, wb.embarked);
      vis.embarked = wb.embarked;
      vis.layout = layoutWarband(wb.regiments, wb.embarked);
      vis.isSelected = wb.id === selectedWarbandId;
      vis.root.position.set(pos.x, vis.baseY, pos.z);
      if (vis.anim) {
        const trimmed = trimPathToDestination(vis.anim.coords, wb.coord);
        vis.anim =
          trimmed.length < 2
            ? null
            : {
                coords: trimmed,
                points: trimmed.map(anchorOf),
                startMs: vis.anim.startMs
              };
      }

      vis.stealthRing.visible = isWarbandStealthed(field.hexMap, wb);

      vis.isExhausted = wb.factionId === viewerFactionId && wb.remainingMp <= 0;
    }

    for (const [id, vis] of visuals) {
      if (!activeIds.has(id)) {
        group.remove(vis.root);
        visuals.delete(id);
      }
    }

    let figures = 0;
    let ships = 0;
    for (const vis of visuals.values()) {
      if (vis.embarked) ships += vis.layout.ships.length;
      else figures += vis.layout.figures.length;
    }
    for (const part of [bodyPart, bodyOutlinePart, headPart, shieldPart, spearPart, bowPart]) {
      ensureCapacity(part, figures);
    }
    for (const part of [shadowPart, baseRingPart, polePart, clothPart, clothOutlinePart, ...emblemParts.values()]) ensureCapacity(part, visuals.size);
    for (const part of [shipWoodPart, shipSailPart, shipAccentPart]) ensureCapacity(part, ships);
  };

  const animateMove = (warbandId: string, path: readonly AxialCoord[]): void => {
    const vis = visuals.get(warbandId);
    if (!vis || path.length < 2) return;
    vis.anim = {
      coords: path,
      points: path.map(anchorOf),
      startMs: performance.now()
    };
  };

  const rootMatrix = new THREE.Matrix4();
  const localMatrix = new THREE.Matrix4();
  const outMatrix = new THREE.Matrix4();
  const tmpQuat = new THREE.Quaternion();
  const tmpPos = new THREE.Vector3();
  const tmpScale = new THREE.Vector3();
  const yAxis = new THREE.Vector3(0, 1, 0);
  const archerTint = new THREE.Color(0x6b5a3a);
  const ringMatrix = new THREE.Matrix4();
  const selectedRingColor = new THREE.Color(0xffe07a);
  const exhaustedRingColor = new THREE.Color(0x708090);
  const tmpColor = new THREE.Color();

  const writeInstance = (part: InstancedPart, matrix: THREE.Matrix4, color?: THREE.Color): void => {
    part.mesh.setMatrixAt(part.count, matrix);
    if (color) part.mesh.setColorAt(part.count, color);
    part.count += 1;
  };

  const placeLocal = (x: number, y: number, z: number, rotY: number, scale: number): THREE.Matrix4 => {
    tmpQuat.setFromAxisAngle(yAxis, rotY);
    localMatrix.compose(tmpPos.set(x, y, z), tmpQuat, tmpScale.setScalar(scale));
    return outMatrix.multiplyMatrices(rootMatrix, localMatrix);
  };

  let tokenScale = 1;

  const update = (elapsedSeconds: number, reducedMotion = false): void => {
    for (const part of parts) part.count = 0;
    const nowMs = performance.now();
    let idx = 0;
    pulseRing.visible = false;
    for (const vis of visuals.values()) {
      const phase = elapsedSeconds * 2.2 + idx * 1.1;
      idx += 1;

      if (vis.anim) {
        const s = samplePath(vis.anim.points, nowMs - vis.anim.startMs);
        vis.heading = vis.embarked ? s.heading + Math.PI / 2 : s.heading;
        vis.root.position.set(s.x, groundYAt(s.x, s.z, vis.embarked), s.z);
        if (s.done) vis.anim = null;
      } else {
        vis.root.position.y = vis.baseY;
      }
      const groundY = vis.root.position.y;
      const marching = vis.anim !== null;
      if (vis.embarked) {
        if (!reducedMotion) vis.root.position.y += Math.sin(phase * 1.1) * 0.025;
      } else if (vis.isSelected && !marching) {
        vis.root.position.y += (reducedMotion ? 0 : Math.sin(phase * 1.6) * 0.025) + 0.025;
      }

      tmpQuat.setFromAxisAngle(yAxis, 0);
      rootMatrix.compose(vis.root.position, tmpQuat, tmpScale.setScalar(FIGURE_SCALE * tokenScale));

      ringMatrix.makeTranslation(vis.root.position.x, groundY + 0.015, vis.root.position.z);
      writeInstance(shadowPart, ringMatrix.scale(tmpScale.setScalar(tokenScale)));
      if (vis.isSelected) {
        const pulse = selectionPulse(reducedMotion ? 0 : elapsedSeconds);
        pulseRing.visible = true;
        pulseRing.position.set(vis.root.position.x, vis.root.position.y + 0.04, vis.root.position.z);
        pulseRing.scale.setScalar(pulse.scale * tokenScale);
        pulseMat.opacity = pulse.opacity;
      }

      if (vis.embarked) {
        const shipScale = vis.layout.ships.length > 1 ? 0.62 : 0.85;
        for (const slot of vis.layout.ships) {
          const m = placeLocal(slot.x, 0, slot.z, vis.heading - Math.PI / 2, shipScale);
          writeInstance(shipWoodPart, m);
          writeInstance(shipSailPart, m, vis.primary);
          writeInstance(shipAccentPart, m, vis.accent);
        }
        continue;
      }

      const stride = marching ? Math.abs(Math.sin(phase * 5)) * 0.03 : 0;
      for (let i = 0; i < vis.layout.figures.length; i++) {
        const f = vis.layout.figures[i]!;
        const scale = f.kind === "huskarl" ? 1.15 : f.kind === "scout" ? 0.85 : 1;
        const hop = i % 2 === 0 ? stride : 0.03 - stride;
        const m = placeLocal(f.x, marching ? hop : 0, f.z, vis.heading, scale);
        const bodyColor =
          f.kind === "scout"
            ? vis.accent
            : f.kind === "archer"
              ? tmpColor.copy(vis.primary).lerp(archerTint, 0.45)
              : vis.primary;
        writeInstance(bodyPart, m, bodyColor);
        writeInstance(bodyOutlinePart, m);
        writeInstance(headPart, m);
        if (f.kind === "warrior" || f.kind === "huskarl" || f.kind === "spearman") {
          writeInstance(shieldPart, m, vis.accent);
        }
        if (f.kind === "spearman") writeInstance(spearPart, m);
        if (f.kind === "archer") writeInstance(bowPart, m);
      }

      ringMatrix.compose(
        tmpPos.set(vis.root.position.x, vis.root.position.y + 0.03, vis.root.position.z),
        tmpQuat.identity(),
        tmpScale.setScalar(tokenScale)
      );
      writeInstance(
        baseRingPart,
        ringMatrix,
        vis.isSelected ? selectedRingColor : vis.isExhausted ? exhaustedRingColor : vis.primary
      );

      const b = vis.layout.banner;
      writeInstance(polePart, placeLocal(b.x, 0, b.z, 0, 1));
      const clothMatrix = placeLocal(b.x, 0.84, b.z, vis.heading + (reducedMotion ? 0 : Math.sin(phase) * 0.22) + Math.PI, 1);
      writeInstance(clothPart, clothMatrix, vis.primary);
      writeInstance(clothOutlinePart, clothMatrix);
      writeInstance(emblemParts.get(vis.emblem)!, clothMatrix, vis.accent);
    }

    for (const part of parts) {
      part.mesh.count = part.count;
      part.mesh.visible = part.count > 0;
      if (part.count === 0) continue;
      part.mesh.instanceMatrix.needsUpdate = true;
      if (part.mesh.instanceColor) part.mesh.instanceColor.needsUpdate = true;
    }
  };

  return {
    group,
    syncWarbands,
    setReachableTiles,
    animateMove,
    isAnimating(): boolean {
      for (const vis of visuals.values()) if (vis.anim) return true;
      return false;
    },
    getRenderedPosition(warbandId: string): { x: number; z: number } | null {
      const vis = visuals.get(warbandId);
      return vis ? { x: vis.root.position.x, z: vis.root.position.z } : null;
    },
    update,
    setTokenScale(scale: number): void {
      tokenScale = scale;
    },
    dispose(): void {
      clearReachable();
      for (const vis of visuals.values()) {
        group.remove(vis.root);
      }
      visuals.clear();
      for (const part of parts) part.mesh.dispose();
      for (const d of disposables) {
        d.dispose();
      }
    }
  };
}
