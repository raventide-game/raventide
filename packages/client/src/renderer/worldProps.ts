import * as THREE from "three";
import { hasRiverOnEdge, type HexDirection, type TerrainType } from "@raventide/engine";
import { hashCoords, WATER_LEVEL, type TerrainField } from "./terrainMath";
import type { TerrainPatternSet } from "./terrainPatterns";

export interface WorldPropsBundle {
  readonly group: THREE.Group;
  readonly pickablePeakMesh: THREE.InstancedMesh | null;
  readonly peakTileIndices: Int32Array;
  updateVisibility(tiers: Uint8Array | null): void;
  dispose(): void;
}

interface DimmablePropMesh {
  readonly mesh: THREE.InstancedMesh;
  readonly baseColors: Float32Array;
}

interface TrackedPropSet {
  readonly tileIndices: Int32Array;
  readonly pairIndices: Int32Array;
  readonly meshes: readonly THREE.InstancedMesh[];
  readonly baseMatrices: readonly Float32Array[];
  readonly dimmableMeshes: readonly DimmablePropMesh[];
  readonly minTier: number;
}

function minDistanceToTileRivers(
  riverEdges: number,
  cx: number,
  cz: number,
  px: number,
  pz: number,
  hexRadius: number
): number {
  if (riverEdges === 0) {
    return Infinity;
  }
  let minDistSq = Infinity;
  for (let d = 0; d < 6; d++) {
    if (!hasRiverOnEdge(riverEdges, d as HexDirection)) continue;
    const a0 = (d * Math.PI) / 3 - Math.PI / 6;
    const a1 = (d * Math.PI) / 3 + Math.PI / 6;
    const ax = cx + Math.cos(a0) * hexRadius;
    const az = cz + Math.sin(a0) * hexRadius;
    const bx = cx + Math.cos(a1) * hexRadius;
    const bz = cz + Math.sin(a1) * hexRadius;
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz;
    const t =
      lenSq > 1e-8
        ? Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lenSq))
        : 0;
    const dx = px - (ax + abx * t);
    const dz = pz - (az + abz * t);
    const dSq = dx * dx + dz * dz;
    if (dSq < minDistSq) minDistSq = dSq;
  }
  return Math.sqrt(minDistSq);
}

function findSafePropPosition(
  field: TerrainField,
  riverEdges: number,
  cx: number,
  cz: number,
  angle: number,
  dist: number
): { x: number; y: number; z: number } | null {
  const minRiverClearance = 0.28 * field.hexRadius;
  const minLandY = WATER_LEVEL + 0.14;

  // Try initial offset, then gently nudged inward / opposite side away from river & water
  const candidates: ReadonlyArray<[number, number]> = [
    [cx + Math.cos(angle) * dist, cz + Math.sin(angle) * dist],
    [cx + Math.cos(angle) * (dist * 0.55), cz + Math.sin(angle) * (dist * 0.55)],
    [cx - Math.cos(angle) * (dist * 0.5), cz - Math.sin(angle) * (dist * 0.5)]
  ];

  for (let i = 0; i < candidates.length; i++) {
    const [px, pz] = candidates[i]!;
    if (minDistanceToTileRivers(riverEdges, cx, cz, px, pz, field.hexRadius) < minRiverClearance) {
      continue;
    }
    const py = field.sampleHeight(px, pz);
    if (py < minLandY) {
      continue;
    }
    return { x: px, y: py, z: pz };
  }
  return null;
}

/**
 * Merges a small array of non-indexed BufferGeometries (position + normal) into one geometry.
 * Keeps instanced prop draw calls minimal without pulling extra Three.js example utils.
 */
function mergeSimpleGeometries(geoms: THREE.BufferGeometry[]): THREE.BufferGeometry {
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

/**
 * Builds a subtle dark charcoal inverted-hull outline geometry extruded slightly along vertex normals.
 * Gives hero silhouettes (trees, mountains, settlements) restrained comic crispness without thick black clutter.
 */
function createSubtleOutlineGeometry(source: THREE.BufferGeometry, thickness: number): THREE.BufferGeometry {
  const geom = source.clone();
  const pos = geom.getAttribute("position") as THREE.BufferAttribute;
  const norm = geom.getAttribute("normal") as THREE.BufferAttribute;

  // Average normals at shared vertices so faceted low-poly silhouettes expand smoothly without gaps
  const accum = new Map<string, [number, number, number]>();
  for (let i = 0; i < pos.count; i++) {
    const key = `${Math.round(pos.getX(i) * 1000)},${Math.round(pos.getY(i) * 1000)},${Math.round(pos.getZ(i) * 1000)}`;
    const prev = accum.get(key);
    const nx = norm.getX(i);
    const ny = norm.getY(i);
    const nz = norm.getZ(i);
    if (prev) {
      prev[0] += nx;
      prev[1] += ny;
      prev[2] += nz;
    } else {
      accum.set(key, [nx, ny, nz]);
    }
  }

  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const key = `${Math.round(px * 1000)},${Math.round(py * 1000)},${Math.round(pz * 1000)}`;
    const avg = accum.get(key)!;
    const len = Math.hypot(avg[0], avg[1], avg[2]) || 1;
    pos.setXYZ(
      i,
      px + (avg[0] / len) * thickness,
      py + (avg[1] / len) * thickness,
      pz + (avg[2] / len) * thickness
    );
  }

  pos.needsUpdate = true;
  geom.computeBoundingSphere();
  return geom;
}

function buildMultiTierPineFoliage(): THREE.BufferGeometry {
  const low = new THREE.ConeGeometry(0.24, 0.34, 6);
  low.translate(0, 0.34, 0);

  const mid = new THREE.ConeGeometry(0.19, 0.32, 6);
  mid.rotateY(0.5);
  mid.translate(0, 0.54, 0);

  const top = new THREE.ConeGeometry(0.12, 0.28, 5);
  top.rotateY(1.0);
  top.translate(0, 0.72, 0);

  const merged = mergeSimpleGeometries([low, mid, top]);
  low.dispose();
  mid.dispose();
  top.dispose();
  return merged;
}

const MASSIF_LUMPS: ReadonlyArray<readonly [number, number, number, number]> = [
  [0, 0, 0.78, 1.05],
  [0.52, 0.2, 0.5, 0.66],
  [-0.46, -0.28, 0.5, 0.58],
  [0.1, -0.56, 0.4, 0.42],
  [-0.2, 0.5, 0.38, 0.4]
];

function buildMassifRock(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const rock = new THREE.Color();
  for (let l = 0; l < MASSIF_LUMPS.length; l++) {
    const [lx, lz, radius, height] = MASSIF_LUMPS[l]!;
    const ico = new THREE.IcosahedronGeometry(1, 1);
    const pos = ico.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const ux = pos.getX(i);
      const uy = pos.getY(i);
      const uz = pos.getZ(i);
      const jitter =
        0.7 +
        hashCoords(Math.round(ux * 997) + l * 131, Math.round(uz * 991) + Math.round(uy * 983) * 7) * 0.6;
      const up = Math.max(0, uy);
      const taper = 1 - up * 0.62;
      const y = uy > 0 ? up * height * (0.75 + jitter * 0.35) : uy * 0.25;
      positions.push(
        lx + ux * radius * jitter * taper + up * 0.14 * radius,
        y,
        lz + uz * radius * jitter * taper
      );
    }
    ico.dispose();
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  const pos = geom.getAttribute("position") as THREE.BufferAttribute;
  const norm = geom.getAttribute("normal") as THREE.BufferAttribute;
  for (let t = 0; t < pos.count; t += 3) {
    const cy = (pos.getY(t) + pos.getY(t + 1) + pos.getY(t + 2)) / 3;
    const ny = norm.getY(t);
    if (cy > 0.78 && ny > 0.25) {
      rock.setRGB(0.92, 0.95, 1.0);
    } else {
      const band = Math.sin(cy * 16 + pos.getX(t) * 2.3) > 0.1 ? 1 : 0.78;
      const moss = cy < 0.22 && ny > 0.5 ? 1 : 0;
      rock.setRGB(
        (0.58 - moss * 0.12) * band,
        (0.53 + moss * 0.03) * band,
        (0.48 - moss * 0.14) * band
      );
    }
    for (let k = 0; k < 3; k++) colors.push(rock.r, rock.g, rock.b);
  }
  geom.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geom.computeBoundingSphere();
  return geom;
}

function buildLonghouseWalls(): THREE.BufferGeometry {
  // Main Mead Hall + flanking side cottage
  const hall = new THREE.BoxGeometry(0.56, 0.24, 0.3);
  hall.translate(0, 0.12, 0);

  const cottageA = new THREE.BoxGeometry(0.24, 0.15, 0.18);
  cottageA.rotateY(0.45);
  cottageA.translate(-0.36, 0.075, 0.24);

  const cottageB = new THREE.BoxGeometry(0.22, 0.14, 0.16);
  cottageB.rotateY(-0.55);
  cottageB.translate(0.34, 0.07, 0.22);

  const merged = mergeSimpleGeometries([hall, cottageA, cottageB]);
  hall.dispose();
  cottageA.dispose();
  cottageB.dispose();
  return merged;
}

function buildLonghouseRoofs(): THREE.BufferGeometry {
  // Steep pitched Norse roof prism using a 3-sided cylinder laid horizontally
  const hallRoof = new THREE.CylinderGeometry(0.23, 0.23, 0.64, 3);
  hallRoof.rotateZ(Math.PI / 2);
  hallRoof.rotateX(Math.PI / 6);
  hallRoof.scale(1.0, 0.88, 1.05);
  hallRoof.translate(0, 0.31, 0);

  const roofA = new THREE.ConeGeometry(0.19, 0.17, 4);
  roofA.rotateY(Math.PI / 4 + 0.45);
  roofA.translate(-0.36, 0.21, 0.24);

  const roofB = new THREE.ConeGeometry(0.17, 0.15, 4);
  roofB.rotateY(Math.PI / 4 - 0.55);
  roofB.translate(0.34, 0.195, 0.22);

  const merged = mergeSimpleGeometries([hallRoof, roofA, roofB]);
  hallRoof.dispose();
  roofA.dispose();
  roofB.dispose();
  return merged;
}

function buildPalisadeRing(): THREE.BufferGeometry {
  const posts: THREE.BufferGeometry[] = [];
  const count = 12;
  const radius = 0.62;
  for (let i = 0; i < count; i++) {
    // Leave an open gate on the south-east side
    if (i === 2 || i === 3) continue;
    const angle = (i / count) * Math.PI * 2;
    const seg = new THREE.BoxGeometry(0.22, 0.15, 0.045);
    seg.rotateY(-angle + Math.PI / 2);
    seg.translate(Math.cos(angle) * radius, 0.075, Math.sin(angle) * radius);
    posts.push(seg);
  }
  const merged = mergeSimpleGeometries(posts);
  for (const p of posts) p.dispose();
  return merged;
}

function buildLongshipHull(): THREE.BufferGeometry {
  const hull = new THREE.BoxGeometry(0.46, 0.09, 0.15);
  hull.translate(0, 0.05, 0);

  const prow = new THREE.ConeGeometry(0.06, 0.18, 4);
  prow.rotateZ(-0.55);
  prow.translate(0.25, 0.11, 0);

  const stern = new THREE.ConeGeometry(0.055, 0.16, 4);
  stern.rotateZ(0.55);
  stern.translate(-0.24, 0.1, 0);

  const mast = new THREE.CylinderGeometry(0.015, 0.018, 0.34, 5);
  mast.translate(0, 0.22, 0);

  const merged = mergeSimpleGeometries([hull, prow, stern, mast]);
  hull.dispose();
  prow.dispose();
  stern.dispose();
  mast.dispose();
  return merged;
}

const LIGHT_FOREST_TREES = 8;
const DENSE_FOREST_TREES = 13;
const FARM_BARN_THRESHOLD = 0.6;
const HAMLET_HOUSES_PER_NEIGHBOR = 2;
const LONE_TREE_THRESHOLD = 0.55;
const GRASS_TUFTS_PER_TILE = 7;
const PEBBLES_PER_TILE = 2;

function loneTreeCount(tile: { q: number; r: number; terrain: TerrainType }): number {
  if (tile.terrain !== "FARMLAND" && tile.terrain !== "TUNDRA" && tile.terrain !== "HILLS") return 0;
  const h = hashCoords(tile.q * 43 + 5, tile.r * 37 - 11);
  if (h < LONE_TREE_THRESHOLD) return 0;
  return h > 0.88 ? 2 : 1;
}

function hasGroundClutter(terrain: TerrainType): boolean {
  return terrain === "FARMLAND" || terrain === "TUNDRA" || terrain === "HILLS" || terrain === "LIGHT_FOREST";
}

function buildGrassTuft(): THREE.BufferGeometry {
  const blades: THREE.BufferGeometry[] = [];
  for (let b = 0; b < 4; b++) {
    const blade = new THREE.ConeGeometry(0.03, 0.15 - b * 0.018, 3);
    blade.translate(0, 0.07, 0);
    blade.rotateZ(0.32);
    blade.rotateY((b / 4) * Math.PI * 2 + b * 0.4);
    blades.push(blade);
  }
  const merged = mergeSimpleGeometries(blades);
  for (const blade of blades) blade.dispose();
  return merged;
}
const HAMLET_GROUND: ReadonlySet<TerrainType> = new Set<TerrainType>(["FARMLAND", "LIGHT_FOREST", "TUNDRA", "HILLS"]);

export function createWorldProps(
  field: TerrainField,
  patterns: TerrainPatternSet
): WorldPropsBundle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose(): void }> = [];
  const trackedSets: TrackedPropSet[] = [];
  const initWhite = new THREE.Color(1, 1, 1);
  const registerTrackedSet = (
    tileIndices: Int32Array,
    count: number,
    meshes: readonly THREE.InstancedMesh[],
    dimmableTargets: readonly THREE.InstancedMesh[] = [],
    minTier = 1,
    pairIndices = tileIndices
  ): void => {
    if (count <= 0) return;
    const trimmed = tileIndices.subarray(0, count);
    const trimmedPairs = pairIndices.subarray(0, count);
    const baseMatrices = meshes.map((m) =>
      new Float32Array((m.instanceMatrix.array as Float32Array).subarray(0, count * 16))
    );
    const dimmableMeshes: DimmablePropMesh[] = dimmableTargets.map((m) => {
      if (m.instanceColor === null) {
        for (let i = 0; i < count; i++) {
          m.setColorAt(i, initWhite);
        }
      }
      const instColor = m.instanceColor!;
      instColor.needsUpdate = true;
      const baseColors = new Float32Array(
        (instColor.array as Float32Array).subarray(0, count * 3)
      );
      return { mesh: m, baseColors };
    });
    trackedSets.push({ tileIndices: trimmed, pairIndices: trimmedPairs, meshes, baseMatrices, dimmableMeshes, minTier });
  };
  const track = <T extends { dispose(): void }>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  const outlineMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x161b22,
      side: THREE.BackSide
    })
  );

  const shadowDiscGeom = track(new THREE.CircleGeometry(0.36, 10));
  shadowDiscGeom.rotateX(-Math.PI / 2);
  const shadowDiscMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x0e151d,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    })
  );

  const { hexMap } = field;

  // Pre-count instances
  let treeCount = 0;
  let peakCount = 0;
  let passCragCount = 0;
  let boulderCount = 0;
  let farmAccentCount = 0;
  let settlementCount = 0;
  let harborCount = 0;
  let clutterTileCount = 0;

  for (let i = 0; i < hexMap.tiles.length; i++) {
    const tile = hexMap.tiles[i]!;
    treeCount += loneTreeCount(tile);
    if (hasGroundClutter(tile.terrain)) clutterTileCount += 1;
    if (tile.terrain === "LIGHT_FOREST") treeCount += LIGHT_FOREST_TREES;
    else if (tile.terrain === "DENSE_FOREST") treeCount += DENSE_FOREST_TREES;
    else if (tile.terrain === "MOUNTAINS") {
      if (tile.isPass) passCragCount += 2;
      else peakCount += 1;
    } else if (tile.terrain === "HILLS") {
      boulderCount += 3;
    } else if (tile.terrain === "TUNDRA") {
      boulderCount += 2;
    } else if (tile.terrain === "FARMLAND") {
      if (hashCoords(tile.q * 11, tile.r * 19) > FARM_BARN_THRESHOLD) {
        farmAccentCount += 1;
      }
    } else if (tile.terrain === "SETTLEMENT") {
      settlementCount += 1;
      farmAccentCount += HAMLET_HOUSES_PER_NEIGHBOR * 6;
      if (tile.hasHarbor) harborCount += 1;
    }
  }

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  // 1. Multi-Tier Nordic Spruce & Pine Clusters (with subtle comic silhouette outline)
  if (treeCount > 0) {
    const trunkGeom = track(new THREE.CylinderGeometry(0.032, 0.052, 0.24, 5));
    trunkGeom.translate(0, 0.12, 0);
    const trunkMat = track(
      new THREE.MeshToonMaterial({
        color: 0x563d28,
        gradientMap: patterns.toonGradient
      })
    );

    const foliageGeom = track(buildMultiTierPineFoliage());
    const foliageOutlineGeom = track(createSubtleOutlineGeometry(foliageGeom, 0.022));
    const foliageMat = track(
      new THREE.MeshToonMaterial({
        color: 0xffffff,
        gradientMap: patterns.toonGradient
      })
    );

    const trunkMesh = track(new THREE.InstancedMesh(trunkGeom, trunkMat, treeCount));
    const foliageMesh = track(new THREE.InstancedMesh(foliageGeom, foliageMat, treeCount));
    const foliageOutline = track(new THREE.InstancedMesh(foliageOutlineGeom, outlineMat, treeCount));
    const treeShadows = track(new THREE.InstancedMesh(shadowDiscGeom, shadowDiscMat, treeCount));
    const treeTileIndices = new Int32Array(treeCount);

    let tIdx = 0;
    for (let i = 0; i < hexMap.tiles.length; i++) {
      const tile = hexMap.tiles[i]!;
      const lone = loneTreeCount(tile);
      if (tile.terrain !== "LIGHT_FOREST" && tile.terrain !== "DENSE_FOREST" && lone === 0) continue;

      const isDense = tile.terrain === "DENSE_FOREST";
      const count = lone > 0 ? lone : isDense ? DENSE_FOREST_TREES : LIGHT_FOREST_TREES;
      const cx = field.tileCenters[i * 3]!;
      const cz = field.tileCenters[i * 3 + 2]!;

      for (let k = 0; k < count; k++) {
        const seedA = hashCoords(tile.q * 17 + k * 3, tile.r * 31 - k);
        const seedB = hashCoords(tile.q * 29 - k, tile.r * 13 + k * 5);
        const angle = (k / count) * Math.PI * 2 + seedA * 0.85;
        const dist =
          (lone > 0 ? 0.45 + seedB * 0.35 : isDense ? 0.08 + seedB * 0.64 : 0.12 + seedB * 0.56) *
          field.hexRadius;
        const pos = findSafePropPosition(field, tile.riverEdges, cx, cz, angle, dist);
        if (!pos) continue;
        const { x: tx, y: ty, z: tz } = pos;
        const scale = (isDense ? 0.7 : 0.6) + seedA * 0.42;
        const leanX = (seedB - 0.5) * 0.08;
        const leanZ = (seedA - 0.5) * 0.08;

        dummy.position.set(tx, ty - 0.02, tz);
        dummy.rotation.set(leanX, seedB * Math.PI * 2, leanZ);
        dummy.scale.set(scale, scale * (0.9 + seedB * 0.25), scale);
        dummy.updateMatrix();
        trunkMesh.setMatrixAt(tIdx, dummy.matrix);
        foliageMesh.setMatrixAt(tIdx, dummy.matrix);
        foliageOutline.setMatrixAt(tIdx, dummy.matrix);

        dummy.position.set(tx, ty + 0.015, tz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(scale * 0.72, 1, scale * 0.72);
        dummy.updateMatrix();
        treeShadows.setMatrixAt(tIdx, dummy.matrix);

        // Rich Nordic spruce palette (deep pine, mossy cedar, blue-spruce hints)
        const baseColor =
          lone > 0
            ? 0x55803f
            : tile.terrain === "DENSE_FOREST"
            ? seedA > 0.65
              ? 0x1f4030
              : 0x264b34
            : seedA > 0.6
              ? 0x3b693c
              : 0x4b7742;
        color.setHex(baseColor);
        color.offsetHSL((seedA - 0.5) * 0.035, (seedB - 0.5) * 0.06, (seedB - 0.5) * 0.06);
        foliageMesh.setColorAt(tIdx, color);
        treeTileIndices[tIdx] = i;
        tIdx += 1;
      }
    }

    trunkMesh.count = tIdx;
    foliageMesh.count = tIdx;
    foliageOutline.count = tIdx;
    treeShadows.count = tIdx;
    trunkMesh.instanceMatrix.needsUpdate = true;
    foliageMesh.instanceMatrix.needsUpdate = true;
    foliageOutline.instanceMatrix.needsUpdate = true;
    treeShadows.instanceMatrix.needsUpdate = true;
    if (foliageMesh.instanceColor) foliageMesh.instanceColor.needsUpdate = true;
    if (tIdx > 0) {
      registerTrackedSet(
        treeTileIndices,
        tIdx,
        [treeShadows, trunkMesh, foliageMesh, foliageOutline],
        [trunkMesh, foliageMesh]
      );
      group.add(treeShadows, trunkMesh, foliageMesh, foliageOutline);
    }
  }

  // 1b. Ground clutter: grass tufts and pebbles on open land
  if (clutterTileCount > 0) {
    const tuftCapacity = clutterTileCount * GRASS_TUFTS_PER_TILE;
    const pebbleCapacity = clutterTileCount * PEBBLES_PER_TILE;
    const tuftGeom = track(buildGrassTuft());
    const pebbleGeom = track(new THREE.DodecahedronGeometry(0.06, 0));
    const tuftMat = track(
      new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: patterns.toonGradient })
    );
    const pebbleMat = track(
      new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: patterns.toonGradient })
    );
    const tuftMesh = track(new THREE.InstancedMesh(tuftGeom, tuftMat, tuftCapacity));
    const pebbleMesh = track(new THREE.InstancedMesh(pebbleGeom, pebbleMat, pebbleCapacity));
    const tuftTileIndices = new Int32Array(tuftCapacity);
    const pebbleTileIndices = new Int32Array(pebbleCapacity);

    let gIdx = 0;
    let rIdx = 0;
    for (let i = 0; i < hexMap.tiles.length; i++) {
      const tile = hexMap.tiles[i]!;
      if (!hasGroundClutter(tile.terrain)) continue;
      const cx = field.tileCenters[i * 3]!;
      const cz = field.tileCenters[i * 3 + 2]!;
      const total = GRASS_TUFTS_PER_TILE + PEBBLES_PER_TILE;
      for (let k = 0; k < total; k++) {
        const sA = hashCoords(tile.q * 53 + k * 7, tile.r * 61 - k * 3);
        const sB = hashCoords(tile.q * 67 - k * 5, tile.r * 71 + k * 11);
        const angle = sA * Math.PI * 2;
        const dist = (0.2 + Math.sqrt(sB) * 0.72) * field.hexRadius;
        const pos = findSafePropPosition(field, tile.riverEdges, cx, cz, angle, dist);
        if (!pos) continue;
        dummy.position.set(pos.x, pos.y - 0.01, pos.z);
        dummy.rotation.set((sB - 0.5) * 0.3, sA * 9.1, (sA - 0.5) * 0.3);
        const s = 0.75 + sB * 0.6;
        if (k < GRASS_TUFTS_PER_TILE) {
          dummy.scale.set(s, s * (0.8 + sA * 0.5), s);
          dummy.updateMatrix();
          tuftMesh.setMatrixAt(gIdx, dummy.matrix);
          color.setHex(tile.terrain === "TUNDRA" ? 0x8c9a6a : sA > 0.5 ? 0x7f9a3a : 0x9aa548);
          color.offsetHSL((sB - 0.5) * 0.04, 0, (sA - 0.5) * 0.08);
          tuftMesh.setColorAt(gIdx, color);
          tuftTileIndices[gIdx] = i;
          gIdx += 1;
        } else {
          dummy.scale.set(s, s * 0.6, s * 0.85);
          dummy.updateMatrix();
          pebbleMesh.setMatrixAt(rIdx, dummy.matrix);
          color.setHex(0x8a8678);
          color.offsetHSL(0, 0, (sA - 0.5) * 0.14);
          pebbleMesh.setColorAt(rIdx, color);
          pebbleTileIndices[rIdx] = i;
          rIdx += 1;
        }
      }
    }
    tuftMesh.count = gIdx;
    pebbleMesh.count = rIdx;
    tuftMesh.instanceMatrix.needsUpdate = true;
    pebbleMesh.instanceMatrix.needsUpdate = true;
    if (tuftMesh.instanceColor) tuftMesh.instanceColor.needsUpdate = true;
    if (pebbleMesh.instanceColor) pebbleMesh.instanceColor.needsUpdate = true;
    if (gIdx > 0) {
      registerTrackedSet(tuftTileIndices, gIdx, [tuftMesh], [tuftMesh]);
      group.add(tuftMesh);
    }
    if (rIdx > 0) {
      registerTrackedSet(pebbleTileIndices, rIdx, [pebbleMesh], [pebbleMesh]);
      group.add(pebbleMesh);
    }
  }

  // 2. Craggy Mountain Massifs
  let pickablePeakMesh: THREE.InstancedMesh | null = null;
  let peakTileIndices = new Int32Array(0);
  if (peakCount > 0) {
    const rockGeom = track(buildMassifRock());
    const rockOutlineGeom = track(createSubtleOutlineGeometry(rockGeom, 0.03));

    const rockMat = track(
      new THREE.MeshToonMaterial({
        color: 0xffffff,
        vertexColors: true,
        gradientMap: patterns.toonGradient
      })
    );

    const rockMesh = track(new THREE.InstancedMesh(rockGeom, rockMat, peakCount));
    const rockOutline = track(new THREE.InstancedMesh(rockOutlineGeom, outlineMat, peakCount));
    peakTileIndices = new Int32Array(peakCount);

    let pIdx = 0;
    for (let i = 0; i < hexMap.tiles.length; i++) {
      const tile = hexMap.tiles[i]!;
      if (tile.terrain !== "MOUNTAINS" || tile.isPass) continue;

      const cx = field.tileCenters[i * 3]!;
      const cy = field.tileCenters[i * 3 + 1]!;
      const cz = field.tileCenters[i * 3 + 2]!;
      const hVar = 0.85 + hashCoords(tile.q, tile.r) * 0.45;
      const wVar = 0.95 + hashCoords(tile.q * 3, tile.r * 11) * 0.3;
      const rot = hashCoords(tile.r * 5, tile.q * 7) * Math.PI * 2;

      dummy.position.set(cx, cy - 0.3, cz);
      dummy.rotation.set(0, rot, 0);
      dummy.scale.set(wVar, hVar, wVar);
      dummy.updateMatrix();
      rockMesh.setMatrixAt(pIdx, dummy.matrix);
      rockOutline.setMatrixAt(pIdx, dummy.matrix);
      peakTileIndices[pIdx] = i;
      pIdx += 1;
    }

    rockMesh.instanceMatrix.needsUpdate = true;
    rockMesh.computeBoundingSphere();
    rockOutline.instanceMatrix.needsUpdate = true;
    pickablePeakMesh = rockMesh;
    registerTrackedSet(peakTileIndices, pIdx, [rockMesh, rockOutline], [rockMesh]);
    group.add(rockMesh, rockOutline);
  }

  // 3. Mountain Pass Flanking Gorge Crags
  if (passCragCount > 0) {
    const cragGeom = track(new THREE.DodecahedronGeometry(0.32, 0));
    const cragOutlineGeom = track(createSubtleOutlineGeometry(cragGeom, 0.022));
    const cragMat = track(
      new THREE.MeshToonMaterial({
        color: 0x767d84,
        gradientMap: patterns.toonGradient
      })
    );
    const cragMesh = track(new THREE.InstancedMesh(cragGeom, cragMat, passCragCount));
    const cragOutline = track(new THREE.InstancedMesh(cragOutlineGeom, outlineMat, passCragCount));
    const cragTileIndices = new Int32Array(passCragCount);

    let cIdx = 0;
    for (let i = 0; i < hexMap.tiles.length; i++) {
      const tile = hexMap.tiles[i]!;
      if (tile.terrain !== "MOUNTAINS" || !tile.isPass) continue;

      const cx = field.tileCenters[i * 3]!;
      const cz = field.tileCenters[i * 3 + 2]!;
      for (const side of [-1, 1]) {
        const px = cx + side * 0.14;
        const pz = cz + side * 0.52;
        const py = field.sampleHeight(px, pz);
        dummy.position.set(px, py + 0.14, pz);
        dummy.rotation.set(0.2 * side, side * 0.8, 0.15);
        dummy.scale.set(1.1, 1.45, 0.9);
        dummy.updateMatrix();
        cragMesh.setMatrixAt(cIdx, dummy.matrix);
        cragOutline.setMatrixAt(cIdx, dummy.matrix);
        cragTileIndices[cIdx] = i;
        cIdx += 1;
      }
    }
    cragMesh.instanceMatrix.needsUpdate = true;
    cragOutline.instanceMatrix.needsUpdate = true;
    registerTrackedSet(cragTileIndices, cIdx, [cragMesh, cragOutline], [cragMesh]);
    group.add(cragMesh, cragOutline);
  }

  // 4. Highland Tors, Mossy Boulders & Tundra Outcrops
  if (boulderCount > 0) {
    const boulderGeom = track(new THREE.DodecahedronGeometry(0.18, 0));
    const boulderMat = track(
      new THREE.MeshToonMaterial({
        color: 0xffffff,
        gradientMap: patterns.toonGradient
      })
    );
    const boulderMesh = track(new THREE.InstancedMesh(boulderGeom, boulderMat, boulderCount));
    const boulderTileIndices = new Int32Array(boulderCount);

    let bIdx = 0;
    for (let i = 0; i < hexMap.tiles.length; i++) {
      const tile = hexMap.tiles[i]!;
      if (tile.terrain !== "HILLS" && tile.terrain !== "TUNDRA") continue;
      const count = tile.terrain === "HILLS" ? 3 : 2;
      const cx = field.tileCenters[i * 3]!;
      const cz = field.tileCenters[i * 3 + 2]!;

      for (let k = 0; k < count; k++) {
        const sA = hashCoords(tile.q * 19 + k, tile.r * 23 - k);
        const sB = hashCoords(tile.q * 7 - k, tile.r * 41 + k);
        const angle = (k / count) * Math.PI * 2 + sA * 1.4;
        const dist = (0.22 + sB * 0.42) * field.hexRadius;
        const pos = findSafePropPosition(field, tile.riverEdges, cx, cz, angle, dist);
        if (!pos) continue;
        const { x: bx, y: by, z: bz } = pos;

        // Make occasional highland rocks taller like ancient standing stones
        const isStandingStone = tile.terrain === "HILLS" && k === 0 && sA > 0.72;
        dummy.position.set(bx, by + (isStandingStone ? 0.12 : 0.02), bz);
        dummy.rotation.set(sA * 0.5, sB * Math.PI * 2, sB * 0.4);
        dummy.scale.set(
          isStandingStone ? 0.45 : 0.8 + sA * 0.85,
          isStandingStone ? 1.75 : 0.45 + sB * 0.5,
          isStandingStone ? 0.35 : 0.7 + sB * 0.7
        );
        dummy.updateMatrix();
        boulderMesh.setMatrixAt(bIdx, dummy.matrix);

        color.setHex(tile.terrain === "TUNDRA" ? 0x8e9998 : 0x7a8070);
        color.offsetHSL(0, 0, (sA - 0.5) * 0.12);
        boulderMesh.setColorAt(bIdx, color);
        boulderTileIndices[bIdx] = i;
        bIdx += 1;
      }
    }

    boulderMesh.count = bIdx;
    boulderMesh.instanceMatrix.needsUpdate = true;
    if (boulderMesh.instanceColor) boulderMesh.instanceColor.needsUpdate = true;
    if (bIdx > 0) {
      registerTrackedSet(boulderTileIndices, bIdx, [boulderMesh], [boulderMesh]);
      group.add(boulderMesh);
    }
  }

  // 5. Subtle Farmland Accents (Sparse Rustic Norse Timber Barns)
  if (farmAccentCount > 0) {
    const barnWallGeom = track(new THREE.BoxGeometry(0.24, 0.11, 0.14));
    barnWallGeom.translate(0, 0.055, 0);
    const barnRoofGeom = track(new THREE.CylinderGeometry(0.11, 0.11, 0.28, 3));
    barnRoofGeom.rotateZ(Math.PI / 2);
    barnRoofGeom.rotateX(Math.PI / 6);
    barnRoofGeom.scale(1.0, 0.9, 1.05);
    barnRoofGeom.translate(0, 0.15, 0);
    const barnOutlineGeom = track(createSubtleOutlineGeometry(barnRoofGeom, 0.015));

    const barnWallMat = track(
      new THREE.MeshToonMaterial({
        color: 0x9b774f,
        gradientMap: patterns.toonGradient
      })
    );
    const barnRoofMat = track(
      new THREE.MeshToonMaterial({
        color: 0x6b5239,
        gradientMap: patterns.toonGradient
      })
    );
    const barnWallMesh = track(new THREE.InstancedMesh(barnWallGeom, barnWallMat, farmAccentCount));
    const barnRoofMesh = track(new THREE.InstancedMesh(barnRoofGeom, barnRoofMat, farmAccentCount));
    const barnOutlineMesh = track(new THREE.InstancedMesh(barnOutlineGeom, outlineMat, farmAccentCount));
    const barnTileIndices = new Int32Array(farmAccentCount);
    const barnPairIndices = new Int32Array(farmAccentCount);
    let fIdx = 0;

    for (let i = 0; i < hexMap.tiles.length; i++) {
      const tile = hexMap.tiles[i]!;
      if (tile.terrain !== "FARMLAND") continue;
      if (hashCoords(tile.q * 11, tile.r * 19) <= FARM_BARN_THRESHOLD) continue;

      const cx = field.tileCenters[i * 3]!;
      const cz = field.tileCenters[i * 3 + 2]!;
      const sA = hashCoords(tile.q * 13, tile.r * 29);
      const angle = sA * Math.PI * 2;
      const dist = (0.18 + sA * 0.22) * field.hexRadius;
      const pos = findSafePropPosition(field, tile.riverEdges, cx, cz, angle, dist);
      if (!pos) continue;
      const { x: hx, y: hy, z: hz } = pos;

      dummy.position.set(hx, hy - 0.01, hz);
      dummy.rotation.set(0, sA * Math.PI, 0);
      dummy.scale.set(1.0, 1.0, 1.0);
      dummy.updateMatrix();
      barnWallMesh.setMatrixAt(fIdx, dummy.matrix);
      barnRoofMesh.setMatrixAt(fIdx, dummy.matrix);
      barnOutlineMesh.setMatrixAt(fIdx, dummy.matrix);
      barnTileIndices[fIdx] = i;
      barnPairIndices[fIdx] = i;
      fIdx += 1;
    }

    for (let i = 0; i < hexMap.tiles.length; i++) {
      const tile = hexMap.tiles[i]!;
      if (tile.terrain !== "SETTLEMENT") continue;
      const sx = field.tileCenters[i * 3]!;
      const sz = field.tileCenters[i * 3 + 2]!;
      for (let d = 0; d < 6; d++) {
        const nIdx = hexMap.getNeighborIndex(i, d as 0 | 1 | 2 | 3 | 4 | 5);
        if (nIdx < 0) continue;
        const neighbor = hexMap.tiles[nIdx]!;
        if (!HAMLET_GROUND.has(neighbor.terrain)) continue;
        const nx = field.tileCenters[nIdx * 3]!;
        const nz = field.tileCenters[nIdx * 3 + 2]!;
        const towardAngle = Math.atan2(sz - nz, sx - nx);
        for (let k = 0; k < HAMLET_HOUSES_PER_NEIGHBOR; k++) {
          const sA = hashCoords(neighbor.q * 23 + k * 7, neighbor.r * 37 - k * 3);
          const angle = towardAngle + (k === 0 ? -0.55 : 0.55) + (sA - 0.5) * 0.5;
          const dist = (0.42 + sA * 0.2) * field.hexRadius;
          const pos = findSafePropPosition(field, neighbor.riverEdges, nx, nz, angle, dist);
          if (!pos) continue;
          dummy.position.set(pos.x, pos.y - 0.01, pos.z);
          dummy.rotation.set(0, -towardAngle + (sA - 0.5) * 0.6, 0);
          const houseScale = 0.82 + sA * 0.3;
          dummy.scale.set(houseScale, houseScale, houseScale);
          dummy.updateMatrix();
          barnWallMesh.setMatrixAt(fIdx, dummy.matrix);
          barnRoofMesh.setMatrixAt(fIdx, dummy.matrix);
          barnOutlineMesh.setMatrixAt(fIdx, dummy.matrix);
          barnTileIndices[fIdx] = nIdx;
          barnPairIndices[fIdx] = i;
          fIdx += 1;
        }
      }
    }

    barnWallMesh.count = fIdx;
    barnRoofMesh.count = fIdx;
    barnOutlineMesh.count = fIdx;
    barnWallMesh.instanceMatrix.needsUpdate = true;
    barnRoofMesh.instanceMatrix.needsUpdate = true;
    barnOutlineMesh.instanceMatrix.needsUpdate = true;
    if (fIdx > 0) {
      registerTrackedSet(
        barnTileIndices,
        fIdx,
        [barnWallMesh, barnRoofMesh, barnOutlineMesh],
        [barnWallMesh, barnRoofMesh],
        1,
        barnPairIndices
      );
      group.add(barnWallMesh, barnRoofMesh, barnOutlineMesh);
    }
  }

  // 6. Norse Settlements (Mead Hall, Cottages, Timber Palisade, Beacon, Pier & Moored Longship)
  if (settlementCount > 0) {
    const wallsGeom = track(buildLonghouseWalls());
    const wallsOutlineGeom = track(createSubtleOutlineGeometry(wallsGeom, 0.02));
    const roofsGeom = track(buildLonghouseRoofs());
    const roofsOutlineGeom = track(createSubtleOutlineGeometry(roofsGeom, 0.02));
    const palisadeGeom = track(buildPalisadeRing());
    const beaconGeom = track(new THREE.CylinderGeometry(0.035, 0.055, 0.52, 6));
    beaconGeom.translate(0, 0.26, 0);
    const flameGeom = track(new THREE.OctahedronGeometry(0.085, 0));

    const wallsMat = track(
      new THREE.MeshToonMaterial({
        color: 0xb58654,
        gradientMap: patterns.toonGradient
      })
    );
    const roofsMat = track(
      new THREE.MeshToonMaterial({
        color: 0x73462c,
        gradientMap: patterns.toonGradient
      })
    );
    const palisadeMat = track(
      new THREE.MeshToonMaterial({
        color: 0x8a6440,
        gradientMap: patterns.toonGradient
      })
    );
    const beaconMat = track(
      new THREE.MeshToonMaterial({
        color: 0x5c4632,
        gradientMap: patterns.toonGradient
      })
    );
    const flameMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xffd773
      })
    );

    const wallsMesh = track(new THREE.InstancedMesh(wallsGeom, wallsMat, settlementCount));
    const wallsOutline = track(new THREE.InstancedMesh(wallsOutlineGeom, outlineMat, settlementCount));
    const roofsMesh = track(new THREE.InstancedMesh(roofsGeom, roofsMat, settlementCount));
    const roofsOutline = track(new THREE.InstancedMesh(roofsOutlineGeom, outlineMat, settlementCount));
    const palisadeMesh = track(new THREE.InstancedMesh(palisadeGeom, palisadeMat, settlementCount));
    const beaconMesh = track(new THREE.InstancedMesh(beaconGeom, beaconMat, settlementCount));
    const flameMesh = track(new THREE.InstancedMesh(flameGeom, flameMat, settlementCount));

    let pierMesh: THREE.InstancedMesh | null = null;
    let shipMesh: THREE.InstancedMesh | null = null;
    let shipOutline: THREE.InstancedMesh | null = null;
    let sailMesh: THREE.InstancedMesh | null = null;

    if (harborCount > 0) {
      const pierGeom = track(new THREE.BoxGeometry(0.52, 0.07, 0.18));
      const pierMat = track(
        new THREE.MeshToonMaterial({
          color: 0x6f5034,
          gradientMap: patterns.toonGradient
        })
      );
      pierMesh = track(new THREE.InstancedMesh(pierGeom, pierMat, harborCount));

      const shipGeom = track(buildLongshipHull());
      const shipOutlineGeom = track(createSubtleOutlineGeometry(shipGeom, 0.015));
      const shipMat = track(
        new THREE.MeshToonMaterial({
          color: 0x633c22,
          gradientMap: patterns.toonGradient
        })
      );
      shipMesh = track(new THREE.InstancedMesh(shipGeom, shipMat, harborCount));
      shipOutline = track(new THREE.InstancedMesh(shipOutlineGeom, outlineMat, harborCount));

      const sailGeom = track(new THREE.PlaneGeometry(0.18, 0.19));
      const sailMat = track(
        new THREE.MeshToonMaterial({
          color: 0xd9483b,
          side: THREE.DoubleSide,
          gradientMap: patterns.toonGradient
        })
      );
      sailMesh = track(new THREE.InstancedMesh(sailGeom, sailMat, harborCount));
    }

    let sIdx = 0;
    let hIdx = 0;
    const settlementTileIndices = new Int32Array(settlementCount);
    const harborTileIndices = new Int32Array(harborCount);

    for (let i = 0; i < hexMap.tiles.length; i++) {
      const tile = hexMap.tiles[i]!;
      if (tile.terrain !== "SETTLEMENT") continue;

      const cx = field.tileCenters[i * 3]!;
      const cy = field.tileCenters[i * 3 + 1]!;
      const cz = field.tileCenters[i * 3 + 2]!;
      const rot = (hashCoords(tile.q, tile.r) - 0.5) * 0.5;

      dummy.position.set(cx, cy - 0.02, cz);
      dummy.rotation.set(0, rot, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      wallsMesh.setMatrixAt(sIdx, dummy.matrix);
      wallsOutline.setMatrixAt(sIdx, dummy.matrix);
      roofsMesh.setMatrixAt(sIdx, dummy.matrix);
      roofsOutline.setMatrixAt(sIdx, dummy.matrix);
      palisadeMesh.setMatrixAt(sIdx, dummy.matrix);

      dummy.position.set(cx + 0.34, cy - 0.01, cz - 0.24);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      beaconMesh.setMatrixAt(sIdx, dummy.matrix);

      dummy.position.set(cx + 0.34, cy + 0.54, cz - 0.24);
      dummy.updateMatrix();
      flameMesh.setMatrixAt(sIdx, dummy.matrix);
      settlementTileIndices[sIdx] = i;
      sIdx += 1;

      if (tile.hasHarbor && pierMesh && shipMesh && shipOutline && sailMesh) {
        let coastDir = 0;
        for (let d = 0; d < 6; d++) {
          const nIdx = hexMap.getNeighborIndex(i, d as HexDirection);
          if (nIdx !== -1 && hexMap.tiles[nIdx]!.terrain === "COAST") {
            coastDir = d;
            break;
          }
        }
        const angle = (coastDir * Math.PI) / 3;
        const dirX = Math.cos(angle);
        const dirZ = Math.sin(angle);

        dummy.position.set(cx + dirX * 0.86, WATER_LEVEL + 0.08, cz + dirZ * 0.86);
        dummy.rotation.set(0, -angle, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        pierMesh.setMatrixAt(hIdx, dummy.matrix);

        // Moored Viking longship floating right beside the pier
        const shipX = cx + dirX * 1.18 - dirZ * 0.26;
        const shipZ = cz + dirZ * 1.18 + dirX * 0.26;
        dummy.position.set(shipX, WATER_LEVEL - 0.01, shipZ);
        dummy.rotation.set(0, -angle + Math.PI / 2, 0);
        dummy.scale.set(0.92, 0.92, 0.92);
        dummy.updateMatrix();
        shipMesh.setMatrixAt(hIdx, dummy.matrix);
        shipOutline.setMatrixAt(hIdx, dummy.matrix);

        dummy.position.set(shipX, WATER_LEVEL + 0.22, shipZ);
        dummy.rotation.set(0, -angle, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        sailMesh.setMatrixAt(hIdx, dummy.matrix);
        harborTileIndices[hIdx] = i;
        hIdx += 1;
      }
    }

    wallsMesh.instanceMatrix.needsUpdate = true;
    wallsOutline.instanceMatrix.needsUpdate = true;
    roofsMesh.instanceMatrix.needsUpdate = true;
    roofsOutline.instanceMatrix.needsUpdate = true;
    palisadeMesh.instanceMatrix.needsUpdate = true;
    beaconMesh.instanceMatrix.needsUpdate = true;
    flameMesh.instanceMatrix.needsUpdate = true;
    registerTrackedSet(
      settlementTileIndices,
      sIdx,
      [palisadeMesh, wallsMesh, wallsOutline, roofsMesh, roofsOutline, beaconMesh],
      [palisadeMesh, wallsMesh, roofsMesh, beaconMesh],
      1
    );
    // Live watchfire flames glow only in VISIBLE (tier >= 2) tiles, not in FOG or UNEXPLORED
    registerTrackedSet(settlementTileIndices, sIdx, [flameMesh], [], 2);
    group.add(
      palisadeMesh,
      wallsMesh,
      wallsOutline,
      roofsMesh,
      roofsOutline,
      beaconMesh,
      flameMesh
    );

    if (pierMesh && shipMesh && shipOutline && sailMesh) {
      pierMesh.instanceMatrix.needsUpdate = true;
      shipMesh.instanceMatrix.needsUpdate = true;
      shipOutline.instanceMatrix.needsUpdate = true;
      sailMesh.instanceMatrix.needsUpdate = true;
      registerTrackedSet(
        harborTileIndices,
        hIdx,
        [pierMesh, shipMesh, shipOutline, sailMesh],
        [pierMesh, shipMesh, sailMesh],
        1
      );
      group.add(pierMesh, shipMesh, shipOutline, sailMesh);
    }
  }

  const updateVisibility = (tiers: Uint8Array | null): void => {
    for (let s = 0; s < trackedSets.length; s++) {
      const set = trackedSets[s]!;
      const { tileIndices, pairIndices, meshes, baseMatrices, dimmableMeshes, minTier } = set;
      const count = tileIndices.length;

      for (let m = 0; m < meshes.length; m++) {
        const mesh = meshes[m]!;
        const dst = mesh.instanceMatrix.array as Float32Array;
        const src = baseMatrices[m]!;
        for (let i = 0; i < count; i++) {
          const tier =
            tiers === null
              ? 2
              : Math.min(tiers[tileIndices[i]!] ?? 0, tiers[pairIndices[i]!] ?? 0);
          const visible = tier >= minTier;
          const off = i * 16;
          if (visible) {
            for (let k = 0; k < 16; k++) {
              dst[off + k] = src[off + k]!;
            }
          } else {
            for (let k = 0; k < 16; k++) {
              dst[off + k] = 0;
            }
          }
        }
        mesh.instanceMatrix.needsUpdate = true;
      }

      for (let d = 0; d < dimmableMeshes.length; d++) {
        const { mesh, baseColors } = dimmableMeshes[d]!;
        if (!mesh.instanceColor) continue;
        const dstCol = mesh.instanceColor.array as Float32Array;
        for (let i = 0; i < count; i++) {
          const tier =
            tiers === null
              ? 2
              : Math.min(tiers[tileIndices[i]!] ?? 0, tiers[pairIndices[i]!] ?? 0);
          const off3 = i * 3;
          if (tier >= 2) {
            dstCol[off3] = baseColors[off3]!;
            dstCol[off3 + 1] = baseColors[off3 + 1]!;
            dstCol[off3 + 2] = baseColors[off3 + 2]!;
          } else {
            dstCol[off3] = baseColors[off3]! * 0.42;
            dstCol[off3 + 1] = baseColors[off3 + 1]! * 0.48;
            dstCol[off3 + 2] = baseColors[off3 + 2]! * 0.58;
          }
        }
        mesh.instanceColor.needsUpdate = true;
      }
    }
  };

  return {
    group,
    pickablePeakMesh,
    peakTileIndices,
    updateVisibility,
    dispose(): void {
      for (const d of disposables) {
        d.dispose();
      }
    }
  };
}
