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
import { WATER_LEVEL, type TerrainField } from "./terrainMath";
import type { TerrainPatternSet } from "./terrainPatterns";

export interface WarbandRendererBundle {
  readonly group: THREE.Group;
  syncWarbands(
    warbands: readonly Warband[],
    viewerFactionId: FactionId,
    visibility: FactionVisibility | null,
    selectedWarbandId: string | null
  ): void;
  setReachableTiles(tiles: readonly ReachableTile[], visibility: FactionVisibility | null): void;
  update(elapsedSeconds: number): void;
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

export function factionPalette(factionId: FactionId): FactionPalette {
  if (factionId === "clan-bjorn") return FACTION_PALETTES[0]!;
  if (factionId === "clan-astrid") return FACTION_PALETTES[1]!;
  let hash = 0;
  for (let i = 0; i < factionId.length; i++) {
    hash = (Math.imul(hash, 31) + factionId.charCodeAt(i)) | 0;
  }
  return FACTION_PALETTES[Math.abs(hash) % FACTION_PALETTES.length]!;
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
  readonly landGroup: THREE.Group;
  readonly shipGroup: THREE.Group;
  readonly bannerPivot: THREE.Object3D;
  readonly baseRingMat: THREE.MeshBasicMaterial;
  readonly stealthRing: THREE.Mesh;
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

  // Pre-merged static per-material geometries for standard & scout warbands (~4-5 draw calls each)
  const buildMergedLandGeoms = (
    offsets: ReadonlyArray<[number, number]>,
    polePos: [number, number, number],
    includeShields: boolean
  ) => {
    const plinth = new THREE.CylinderGeometry(0.32, 0.36, 0.08, 8);
    plinth.translate(0, 0.04, 0);
    const pole = new THREE.CylinderGeometry(0.015, 0.018, 0.88, 5);
    pole.translate(polePos[0], polePos[1] + 0.44, polePos[2]);
    const timberGeom = track(mergeWarbandGeometries([plinth, pole]));
    plinth.dispose();
    pole.dispose();

    const bodyParts: THREE.BufferGeometry[] = [];
    const headParts: THREE.BufferGeometry[] = [];
    const shieldParts: THREE.BufferGeometry[] = [];
    for (const [ox, oz] of offsets) {
      const body = new THREE.CylinderGeometry(0.065, 0.085, 0.24, 6);
      body.translate(ox, 0.19, oz);
      bodyParts.push(body);

      const head = new THREE.SphereGeometry(0.058, 6, 6);
      head.translate(ox, 0.34, oz);
      headParts.push(head);

      if (includeShields) {
        const shield = new THREE.CylinderGeometry(0.095, 0.095, 0.025, 8);
        shield.rotateX(Math.PI / 2);
        shield.translate(ox, 0.2, oz + 0.09);
        shieldParts.push(shield);
      }
    }

    const bodiesGeom = track(mergeWarbandGeometries(bodyParts));
    const headsGeom = track(mergeWarbandGeometries(headParts));
    const shieldsGeom = includeShields ? track(mergeWarbandGeometries(shieldParts)) : null;
    for (const g of bodyParts) g.dispose();
    for (const g of headParts) g.dispose();
    for (const g of shieldParts) g.dispose();

    return { timberGeom, bodiesGeom, headsGeom, shieldsGeom };
  };

  const standardGeoms = buildMergedLandGeoms(
    [
      [0, 0.08],
      [-0.14, -0.08],
      [0.14, -0.08]
    ],
    [-0.18, 0.04, 0.14],
    true
  );
  const scoutGeoms = buildMergedLandGeoms(
    [
      [-0.09, 0.04],
      [0.09, -0.05]
    ],
    [0.02, 0.04, -0.02],
    false
  );

  const bannerGeom = track(new THREE.BoxGeometry(0.32, 0.22, 0.022));
  bannerGeom.translate(0.16, 0, 0);
  const scoutPennantGeom = track(new THREE.ConeGeometry(0.12, 0.34, 4));
  scoutPennantGeom.rotateZ(-Math.PI / 2);
  scoutPennantGeom.translate(0.17, 0, 0);

  // Pre-merged embarked longship geometries (wood hull+prow+stern+mast, sail, merged shields)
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

  // Shared materials + per-faction material cache (disposed on dispose())
  const outlineMat = track(
    new THREE.MeshBasicMaterial({ color: 0x141920, side: THREE.BackSide })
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

  const factionMaterialCache = new Map<
    FactionId,
    { readonly primaryMat: THREE.MeshToonMaterial; readonly accentMat: THREE.MeshToonMaterial }
  >();
  const getFactionMaterials = (factionId: FactionId) => {
    let cached = factionMaterialCache.get(factionId);
    if (!cached) {
      const palette = factionPalette(factionId);
      cached = {
        primaryMat: track(
          new THREE.MeshToonMaterial({
            color: palette.primary,
            gradientMap: patterns.toonGradient
          })
        ),
        accentMat: track(
          new THREE.MeshToonMaterial({
            color: palette.accent,
            gradientMap: patterns.toonGradient
          })
        )
      };
      factionMaterialCache.set(factionId, cached);
    }
    return cached;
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
    const seaColor = new THREE.Color(0x4bc8f0);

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
        const col = isWaterTerrain(tile.terrain) ? seaColor : landColor;
        const baseVert = exploredPositions.length / 3;

        const cy = Math.max(WATER_LEVEL + 0.04, field.sampleHeight(center.x, center.z) + 0.055);
        exploredPositions.push(center.x, cy, center.z);
        exploredColors.push(col.r, col.g, col.b);

        for (let side = 0; side < 6; side++) {
          const angle = Math.PI / 6 + (side * Math.PI) / 3;
          const vx = center.x + Math.cos(angle) * fillRadius;
          const vz = center.z + Math.sin(angle) * fillRadius;
          const vy = Math.max(WATER_LEVEL + 0.04, field.sampleHeight(vx, vz) + 0.055);
          exploredPositions.push(vx, vy, vz);
          exploredColors.push(col.r, col.g, col.b);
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
        new THREE.Float32BufferAttribute(exploredColors, 3)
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

  // Warband instances map
  const visuals = new Map<string, WarbandVisual>();

  const buildVisualForWarband = (wb: Warband): WarbandVisual => {
    const palette = factionPalette(wb.factionId);
    const scout = isScoutWarband(wb);
    const { primaryMat, accentMat } = getFactionMaterials(wb.factionId);

    const baseRingMat = new THREE.MeshBasicMaterial({
      color: palette.accent,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false
    });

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

    // Merged static land figure cluster (4-5 draw calls total)
    const landGroup = new THREE.Group();
    const geoms = scout ? scoutGeoms : standardGeoms;
    const timberMesh = new THREE.Mesh(geoms.timberGeom, woodMat);
    const bodiesMesh = new THREE.Mesh(geoms.bodiesGeom, scout ? accentMat : primaryMat);
    const headsMesh = new THREE.Mesh(geoms.headsGeom, ironMat);
    landGroup.add(timberMesh, bodiesMesh, headsMesh);
    if (geoms.shieldsGeom) {
      const shieldsMesh = new THREE.Mesh(geoms.shieldsGeom, accentMat);
      landGroup.add(shieldsMesh);
    }

    const bannerPivot = new THREE.Group();
    bannerPivot.position.set(scout ? 0.02 : -0.18, 0.78, scout ? -0.02 : 0.14);
    const banner = new THREE.Mesh(scout ? scoutPennantGeom : bannerGeom, primaryMat);
    bannerPivot.add(banner);
    landGroup.add(bannerPivot);

    root.add(landGroup);

    // Merged embarked Viking Longship visual (4 draw calls total)
    const shipGroup = new THREE.Group();
    const shipWood = new THREE.Mesh(shipWoodGeom, woodMat);
    const sail = new THREE.Mesh(shipSailGeom, primaryMat);
    const sailOutline = new THREE.Mesh(shipSailGeom, outlineMat);
    sailOutline.scale.set(1.5, 1.07, 1.07);
    const shipAccents = new THREE.Mesh(shipAccentsGeom, accentMat);
    shipGroup.add(shipWood, sail, sailOutline, shipAccents);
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
        vis.baseRingMat.dispose();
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
        vis.baseRingMat.dispose();
      }
      visuals.clear();
      factionMaterialCache.clear();
      for (const d of disposables) {
        d.dispose();
      }
    }
  };
}
