import * as THREE from "three";
import {
  axialToWorld,
  isScoutWarband,
  isWarbandStealthed,
  isWarbandVisibleToFaction,
  isWaterTerrain,
  type FactionId,
  type FactionVisibility,
  type ReachableTile,
  type Warband
} from "@raventide/engine";
import { HEX_RADIUS, WATER_LEVEL, type TerrainField } from "./terrainMath";
import type { TerrainPatternSet } from "./terrainPatterns";

export interface WarbandRendererBundle {
  readonly group: THREE.Group;
  syncWarbands(
    warbands: readonly Warband[],
    viewerFactionId: FactionId,
    visibility: FactionVisibility | null,
    selectedWarbandId: string | null
  ): void;
  setReachableTiles(tiles: readonly ReachableTile[]): void;
  update(elapsedSeconds: number): void;
  dispose(): void;
}

interface FactionPalette {
  readonly primary: number;
  readonly accent: number;
}

const FACTION_PALETTES: ReadonlyArray<FactionPalette> = [
  { primary: 0x2c6eb5, accent: 0xf0be54 }, // Clan Bjorn: royal fjord blue & gold
  { primary: 0xc4423b, accent: 0xdce4ee }, // Clan Astrid: Nordic crimson & silver
  { primary: 0x2f8a57, accent: 0xe6c86e }, // Emerald & brass
  { primary: 0x824ea8, accent: 0xe8b86d }  // Amethyst & amber
];

function factionPalette(factionId: FactionId): FactionPalette {
  if (factionId === "clan-bjorn") return FACTION_PALETTES[0]!;
  if (factionId === "clan-astrid") return FACTION_PALETTES[1]!;
  let hash = 0;
  for (let i = 0; i < factionId.length; i++) {
    hash = (Math.imul(hash, 31) + factionId.charCodeAt(i)) | 0;
  }
  return FACTION_PALETTES[Math.abs(hash) % FACTION_PALETTES.length]!;
}

interface WarbandVisual {
  readonly root: THREE.Group;
  readonly landGroup: THREE.Group;
  readonly shipGroup: THREE.Group;
  readonly bannerPivot: THREE.Object3D;
  readonly baseRingMat: THREE.MeshBasicMaterial;
  readonly stealthRing: THREE.Mesh;
  readonly ownedMaterials: THREE.Material[];
  baseY: number;
  embarked: boolean;
  isSelected: boolean;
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

  // Shared unit geometries (low-poly stylized Norse silhouettes + subtle comic outlines)
  const plinthGeom = track(new THREE.CylinderGeometry(0.32, 0.36, 0.08, 8));
  plinthGeom.translate(0, 0.04, 0);
  const plinthOutlineGeom = track(new THREE.CylinderGeometry(0.35, 0.39, 0.1, 8));
  plinthOutlineGeom.translate(0, 0.04, 0);

  const warriorBodyGeom = track(new THREE.CylinderGeometry(0.065, 0.085, 0.24, 6));
  warriorBodyGeom.translate(0, 0.19, 0);
  const warriorHeadGeom = track(new THREE.SphereGeometry(0.058, 6, 6));
  warriorHeadGeom.translate(0, 0.34, 0);
  const shieldGeom = track(new THREE.CylinderGeometry(0.095, 0.095, 0.025, 8));
  shieldGeom.rotateX(Math.PI / 2);

  const poleGeom = track(new THREE.CylinderGeometry(0.015, 0.018, 0.88, 5));
  poleGeom.translate(0, 0.44, 0);
  const bannerGeom = track(new THREE.BoxGeometry(0.32, 0.22, 0.022));
  bannerGeom.translate(0.16, 0, 0);
  const scoutPennantGeom = track(new THREE.ConeGeometry(0.12, 0.34, 4));
  scoutPennantGeom.rotateZ(-Math.PI / 2);
  scoutPennantGeom.translate(0.17, 0, 0);

  // Embarked longship geometries
  const shipHullGeom = track(new THREE.BoxGeometry(0.62, 0.13, 0.22));
  shipHullGeom.translate(0, 0.07, 0);
  const shipProwGeom = track(new THREE.ConeGeometry(0.08, 0.26, 4));
  shipProwGeom.rotateZ(-0.55);
  shipProwGeom.translate(0.34, 0.16, 0);
  const shipSternGeom = track(new THREE.ConeGeometry(0.07, 0.22, 4));
  shipSternGeom.rotateZ(0.55);
  shipSternGeom.translate(-0.33, 0.14, 0);
  const shipMastGeom = track(new THREE.CylinderGeometry(0.018, 0.022, 0.56, 5));
  shipMastGeom.translate(0, 0.34, 0);
  const shipSailGeom = track(new THREE.BoxGeometry(0.025, 0.34, 0.36));
  shipSailGeom.translate(0.02, 0.36, 0);

  const baseRingGeom = track(new THREE.RingGeometry(0.38, 0.48, 16));
  baseRingGeom.rotateX(-Math.PI / 2);
  const stealthRingGeom = track(new THREE.RingGeometry(0.49, 0.61, 18));
  stealthRingGeom.rotateX(-Math.PI / 2);

  // Shared materials
  const outlineMat = track(
    new THREE.MeshBasicMaterial({ color: 0x141920, side: THREE.BackSide })
  );
  const plinthMat = track(
    new THREE.MeshToonMaterial({ color: 0x4d3a27, gradientMap: patterns.toonGradient })
  );
  const ironMat = track(
    new THREE.MeshToonMaterial({ color: 0x8e99a6, gradientMap: patterns.toonGradient })
  );
  const woodMat = track(
    new THREE.MeshToonMaterial({ color: 0x694225, gradientMap: patterns.toonGradient })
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

  // Reachable tiles overlay (1 single merged mesh & 1 draw call)
  const reachableMat = track(
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    })
  );
  let reachableMesh: THREE.Mesh | null = null;
  let reachableGeom: THREE.BufferGeometry | null = null;

  const clearReachable = (): void => {
    if (reachableMesh) {
      group.remove(reachableMesh);
      reachableMesh = null;
    }
    if (reachableGeom) {
      reachableGeom.dispose();
      reachableGeom = null;
    }
  };

  const setReachableTiles = (tiles: readonly ReachableTile[]): void => {
    clearReachable();
    if (tiles.length === 0) return;

    const positions: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const fillRadius = field.hexRadius * 0.86;
    const landColor = new THREE.Color(0x52e096);
    const seaColor = new THREE.Color(0x4bc8f0);

    for (let i = 0; i < tiles.length; i++) {
      const entry = tiles[i]!;
      if (entry.cost === 0) continue;
      const tile = field.hexMap.getTile(entry.coord);
      if (!tile) continue;

      const center = axialToWorld(entry.coord, field.hexRadius);
      const col = isWaterTerrain(tile.terrain) ? seaColor : landColor;
      const baseVert = positions.length / 3;

      const cy = Math.max(WATER_LEVEL + 0.04, field.sampleHeight(center.x, center.z) + 0.055);
      positions.push(center.x, cy, center.z);
      colors.push(col.r, col.g, col.b);

      for (let side = 0; side < 6; side++) {
        const angle = Math.PI / 6 + (side * Math.PI) / 3;
        const vx = center.x + Math.cos(angle) * fillRadius;
        const vz = center.z + Math.sin(angle) * fillRadius;
        const vy = Math.max(WATER_LEVEL + 0.04, field.sampleHeight(vx, vz) + 0.055);
        positions.push(vx, vy, vz);
        colors.push(col.r, col.g, col.b);
      }

      for (let side = 0; side < 6; side++) {
        const nextSide = (side + 1) % 6;
        indices.push(baseVert, baseVert + 1 + nextSide, baseVert + 1 + side);
      }
    }

    if (indices.length === 0) return;

    reachableGeom = new THREE.BufferGeometry();
    reachableGeom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    reachableGeom.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    reachableGeom.setIndex(indices);
    reachableGeom.computeBoundingSphere();

    reachableMesh = new THREE.Mesh(reachableGeom, reachableMat);
    reachableMesh.renderOrder = 3;
    group.add(reachableMesh);
  };

  // Warband instances map
  const visuals = new Map<string, WarbandVisual>();

  const buildVisualForWarband = (wb: Warband): WarbandVisual => {
    const palette = factionPalette(wb.factionId);
    const scout = isScoutWarband(wb);
    const ownedMaterials: THREE.Material[] = [];

    const primaryMat = new THREE.MeshToonMaterial({
      color: palette.primary,
      gradientMap: patterns.toonGradient
    });
    const accentMat = new THREE.MeshToonMaterial({
      color: palette.accent,
      gradientMap: patterns.toonGradient
    });
    const baseRingMat = new THREE.MeshBasicMaterial({
      color: palette.accent,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    ownedMaterials.push(primaryMat, accentMat, baseRingMat);

    const root = new THREE.Group();

    const baseRing = new THREE.Mesh(baseRingGeom, baseRingMat);
    baseRing.position.y = 0.03;
    baseRing.renderOrder = 4;
    root.add(baseRing);

    const stealthRing = new THREE.Mesh(stealthRingGeom, stealthMat);
    stealthRing.position.y = 0.035;
    stealthRing.visible = false;
    stealthRing.renderOrder = 4;
    root.add(stealthRing);

    // Land figure cluster
    const landGroup = new THREE.Group();
    const plinth = new THREE.Mesh(plinthGeom, plinthMat);
    const plinthOut = new THREE.Mesh(plinthOutlineGeom, outlineMat);
    landGroup.add(plinth, plinthOut);

    const offsets: ReadonlyArray<[number, number]> = scout
      ? [
          [-0.09, 0.04],
          [0.09, -0.05]
        ]
      : [
          [0, 0.08],
          [-0.14, -0.08],
          [0.14, -0.08]
        ];

    for (const [ox, oz] of offsets) {
      const fig = new THREE.Group();
      fig.position.set(ox, 0, oz);

      const body = new THREE.Mesh(warriorBodyGeom, scout ? accentMat : primaryMat);
      const head = new THREE.Mesh(warriorHeadGeom, ironMat);
      fig.add(body, head);

      if (!scout) {
        const shield = new THREE.Mesh(shieldGeom, accentMat);
        shield.position.set(0, 0.2, 0.09);
        fig.add(shield);
      }
      landGroup.add(fig);
    }

    const pole = new THREE.Mesh(poleGeom, woodMat);
    pole.position.set(scout ? 0.02 : -0.18, 0.04, scout ? -0.02 : 0.14);
    landGroup.add(pole);

    const bannerPivot = new THREE.Group();
    bannerPivot.position.set(pole.position.x, 0.78, pole.position.z);
    const banner = new THREE.Mesh(scout ? scoutPennantGeom : bannerGeom, primaryMat);
    const bannerOutline = new THREE.Mesh(scout ? scoutPennantGeom : bannerGeom, outlineMat);
    bannerOutline.scale.set(1.06, 1.12, 1.35);
    bannerPivot.add(banner, bannerOutline);
    landGroup.add(bannerPivot);

    root.add(landGroup);

    // Embarked Viking Longship visual
    const shipGroup = new THREE.Group();
    const hull = new THREE.Mesh(shipHullGeom, woodMat);
    const prow = new THREE.Mesh(shipProwGeom, woodMat);
    const stern = new THREE.Mesh(shipSternGeom, woodMat);
    const mast = new THREE.Mesh(shipMastGeom, woodMat);
    const sail = new THREE.Mesh(shipSailGeom, primaryMat);
    const sailOutline = new THREE.Mesh(shipSailGeom, outlineMat);
    sailOutline.scale.set(1.5, 1.07, 1.07);
    const prowAccent = new THREE.Mesh(shieldGeom, accentMat);
    prowAccent.position.set(0.1, 0.12, 0.12);
    const portAccent = new THREE.Mesh(shieldGeom, accentMat);
    portAccent.position.set(-0.08, 0.12, 0.12);
    shipGroup.add(hull, prow, stern, mast, sail, sailOutline, prowAccent, portAccent);
    shipGroup.visible = false;
    root.add(shipGroup);

    group.add(root);

    return {
      root,
      landGroup,
      shipGroup,
      bannerPivot,
      baseRingMat,
      stealthRing,
      ownedMaterials,
      baseY: 0,
      embarked: wb.embarked,
      isSelected: false
    };
  };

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

      const pos = axialToWorld(wb.coord, field.hexRadius);
      const groundY = field.sampleHeight(pos.x, pos.z);
      const y = wb.embarked ? WATER_LEVEL + 0.01 : Math.max(WATER_LEVEL + 0.04, groundY);

      vis.baseY = y;
      vis.embarked = wb.embarked;
      vis.isSelected = wb.id === selectedWarbandId;
      vis.root.position.set(pos.x, y, pos.z);
      vis.landGroup.visible = !wb.embarked;
      vis.shipGroup.visible = wb.embarked;

      const stealthed = isWarbandStealthed(field.hexMap, wb);
      vis.stealthRing.visible = stealthed;

      const palette = factionPalette(wb.factionId);
      if (vis.isSelected) {
        vis.baseRingMat.color.setHex(0xffe07a);
        vis.baseRingMat.opacity = 0.98;
      } else if (wb.factionId === viewerFactionId && wb.remainingMp <= 0) {
        vis.baseRingMat.color.setHex(0x708090);
        vis.baseRingMat.opacity = 0.55;
      } else {
        vis.baseRingMat.color.setHex(palette.accent);
        vis.baseRingMat.opacity = 0.85;
      }
    }

    for (const [id, vis] of visuals) {
      if (!activeIds.has(id)) {
        group.remove(vis.root);
        for (const mat of vis.ownedMaterials) {
          mat.dispose();
        }
        visuals.delete(id);
      }
    }
  };

  const update = (elapsedSeconds: number): void => {
    let idx = 0;
    for (const vis of visuals.values()) {
      const phase = elapsedSeconds * 2.2 + idx * 1.1;
      vis.bannerPivot.rotation.y = Math.sin(phase) * 0.22;
      if (vis.embarked) {
        vis.root.position.y = vis.baseY + Math.sin(phase * 1.1) * 0.025;
        vis.shipGroup.rotation.z = Math.sin(phase * 0.9) * 0.045;
      } else {
        vis.root.position.y = vis.baseY + (vis.isSelected ? Math.sin(phase * 1.6) * 0.025 + 0.025 : 0);
      }
      idx += 1;
    }
  };

  return {
    group,
    syncWarbands,
    setReachableTiles,
    update,
    dispose(): void {
      clearReachable();
      for (const vis of visuals.values()) {
        group.remove(vis.root);
        for (const mat of vis.ownedMaterials) {
          mat.dispose();
        }
      }
      visuals.clear();
      for (const d of disposables) {
        d.dispose();
      }
    }
  };
}
