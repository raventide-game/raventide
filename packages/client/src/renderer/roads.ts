import * as THREE from "three";
import { VISIBILITY_VISIBLE } from "@raventide/engine";
import { valueNoise2D, WATER_LEVEL, type TerrainField } from "./terrainMath";

const SAMPLES = 10;
const LANES = [
  { offset: -1, alpha: 0, shade: 0.8 },
  { offset: -0.62, alpha: 0.92, shade: 0.82 },
  { offset: 0, alpha: 0.95, shade: 1.12 },
  { offset: 0.62, alpha: 0.92, shade: 0.82 },
  { offset: 1, alpha: 0, shade: 0.8 }
] as const;
const VERTS_PER_SEGMENT = (SAMPLES + 1) * LANES.length;
const INDICES_PER_SEGMENT = SAMPLES * (LANES.length - 1) * 6;
const HALF_WIDTH = 0.13;
const DIRT = new THREE.Color(0x9a7b4f);
const FOG_DIM = 0.42;

export interface RoadsBundle {
  readonly mesh: THREE.Mesh;
  updateVisibility(tiers: Uint8Array | null): void;
  getDrawnSegmentCount(): number;
  dispose(): void;
}

export function createRoads(field: TerrainField): RoadsBundle {
  const { hexMap, hexRadius, tileCenters } = field;
  const segments = hexMap.roadSegments;
  const positions = new Float32Array(segments.length * VERTS_PER_SEGMENT * 3);
  const baseColors = new Float32Array(segments.length * VERTS_PER_SEGMENT * 4);
  const halfWidth = HALF_WIDTH * hexRadius;

  segments.forEach(([a, b], s) => {
    const ax = tileCenters[a * 3]!;
    const az = tileCenters[a * 3 + 2]!;
    const bx = tileCenters[b * 3]!;
    const bz = tileCenters[b * 3 + 2]!;
    const length = Math.hypot(bx - ax, bz - az);
    const ux = (bx - ax) / length;
    const uz = (bz - az) / length;
    const bend = (valueNoise2D((ax + bx) * 1.7, (az + bz) * 1.7) - 0.5) * 0.28 * hexRadius;

    for (let i = 0; i <= SAMPLES; i++) {
      const t = i / SAMPLES;
      const along = t * (length + halfWidth) - halfWidth / 2;
      const sway = Math.sin(Math.PI * t) * bend;
      LANES.forEach((lane, l) => {
        const v = s * VERTS_PER_SEGMENT + i * LANES.length + l;
        const side = lane.offset * halfWidth + sway;
        const x = ax + ux * along - uz * side;
        const z = az + uz * along + ux * side;
        positions[v * 3] = x;
        positions[v * 3 + 1] = Math.max(WATER_LEVEL + 0.04, field.sampleHeight(x, z) + 0.05);
        positions[v * 3 + 2] = z;

        const mottle = lane.shade * (0.82 + valueNoise2D(x * 5.3, z * 5.3) * 0.36);
        baseColors[v * 4] = DIRT.r * mottle;
        baseColors[v * 4 + 1] = DIRT.g * mottle;
        baseColors[v * 4 + 2] = DIRT.b * mottle;
        baseColors[v * 4 + 3] = lane.alpha;
      });
    }
  });

  const indices = new Uint32Array(segments.length * INDICES_PER_SEGMENT);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(baseColors.slice(), 4));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));

  const material = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 2;
  mesh.frustumCulled = false;

  let drawn = 0;
  const updateVisibility = (tiers: Uint8Array | null): void => {
    const color = geometry.getAttribute("color") as THREE.BufferAttribute;
    const out = color.array as Float32Array;
    drawn = 0;
    segments.forEach(([a, b], s) => {
      const tierA = tiers === null ? VISIBILITY_VISIBLE : (tiers[a] ?? 0);
      const tierB = tiers === null ? VISIBILITY_VISIBLE : (tiers[b] ?? 0);
      if (tierA === 0 || tierB === 0) return;
      const first = s * VERTS_PER_SEGMENT;
      for (let i = 0; i <= SAMPLES; i++) {
        const tier = i <= SAMPLES / 2 ? tierA : tierB;
        const dim = tier === VISIBILITY_VISIBLE ? 1 : FOG_DIM;
        for (let l = 0; l < LANES.length; l++) {
          const c = (first + i * LANES.length + l) * 4;
          out[c] = baseColors[c]! * dim;
          out[c + 1] = baseColors[c + 1]! * dim;
          out[c + 2] = baseColors[c + 2]! * dim;
        }
      }
      let at = drawn * INDICES_PER_SEGMENT;
      for (let i = 0; i < SAMPLES; i++) {
        for (let l = 0; l < LANES.length - 1; l++) {
          const v0 = first + i * LANES.length + l;
          const v1 = v0 + 1;
          const v2 = v0 + LANES.length;
          const v3 = v2 + 1;
          indices.set([v0, v1, v2, v1, v3, v2], at);
          at += 6;
        }
      }
      drawn += 1;
    });
    color.needsUpdate = true;
    geometry.index!.needsUpdate = true;
    geometry.setDrawRange(0, drawn * INDICES_PER_SEGMENT);
    mesh.visible = drawn > 0;
  };
  updateVisibility(null);

  return {
    mesh,
    updateVisibility,
    getDrawnSegmentCount: () => drawn,
    dispose(): void {
      geometry.dispose();
      material.dispose();
    }
  };
}
