import * as THREE from "three";
import type { AxialCoord, Village } from "@raventide/engine";
import { isVillageRaided } from "../ui/villageView";
import { WATER_LEVEL, type TerrainField } from "./terrainMath";

export interface VillageMarkersBundle {
  readonly group: THREE.Group;
  sync(villages: readonly Village[], ruins: readonly AxialCoord[], turn: number): void;
  setVisibility(tiers: Uint8Array | null): void;
  dispose(): void;
}

const HUT_OFFSETS: readonly (readonly [number, number])[] = [
  [-0.2, 0.1],
  [0.12, -0.12],
  [0.1, 0.18]
];
const WALL_COLOUR = 0x9a9da3;
const ROOF_COLOUR = 0x5f646c;
const RAIDED_ROOF_COLOUR = 0x9c3b32;
const RUIN_COLOUR = 0x4a4540;

export function createVillageMarkers(field: TerrainField): VillageMarkersBundle {
  const group = new THREE.Group();
  const wallGeometry = new THREE.BoxGeometry(0.22, 0.16, 0.22);
  const roofGeometry = new THREE.ConeGeometry(0.19, 0.18, 4);
  const ruinGeometry = new THREE.CylinderGeometry(0.3, 0.34, 0.05, 6);
  const wallMaterial = new THREE.MeshLambertMaterial({ color: WALL_COLOUR });
  const roofMaterial = new THREE.MeshLambertMaterial({ color: ROOF_COLOUR });
  const raidedRoofMaterial = new THREE.MeshLambertMaterial({ color: RAIDED_ROOF_COLOUR });
  const ruinMaterial = new THREE.MeshLambertMaterial({ color: RUIN_COLOUR });
  let entries: { tileIndex: number; object: THREE.Object3D }[] = [];

  const anchor = (coord: AxialCoord): { tileIndex: number; x: number; y: number; z: number } | null => {
    const tileIndex = field.hexMap.getTileIndex(coord.q, coord.r);
    if (tileIndex === -1) return null;
    const x = field.tileCenters[tileIndex * 3]!;
    const z = field.tileCenters[tileIndex * 3 + 2]!;
    return { tileIndex, x, y: Math.max(WATER_LEVEL, field.sampleHeight(x, z)), z };
  };

  const clear = (): void => {
    for (const child of [...group.children]) group.remove(child);
    entries = [];
  };

  return {
    group,
    sync(villages, ruins, turn): void {
      clear();
      for (const village of villages) {
        const at = anchor(village.coord);
        if (!at) continue;
        const hut = new THREE.Group();
        const roof = isVillageRaided(village, turn) ? raidedRoofMaterial : roofMaterial;
        for (const [ox, oz] of HUT_OFFSETS) {
          const wall = new THREE.Mesh(wallGeometry, wallMaterial);
          wall.position.set(ox, 0.08, oz);
          const cap = new THREE.Mesh(roofGeometry, roof);
          cap.position.set(ox, 0.25, oz);
          hut.add(wall, cap);
        }
        hut.position.set(at.x, at.y, at.z);
        group.add(hut);
        entries.push({ tileIndex: at.tileIndex, object: hut });
      }
      for (const coord of ruins) {
        const at = anchor(coord);
        if (!at) continue;
        const ruin = new THREE.Mesh(ruinGeometry, ruinMaterial);
        ruin.position.set(at.x, at.y + 0.03, at.z);
        group.add(ruin);
        entries.push({ tileIndex: at.tileIndex, object: ruin });
      }
    },
    setVisibility(tiers): void {
      for (const entry of entries) {
        entry.object.visible = tiers === null || (tiers[entry.tileIndex] ?? 0) > 0;
      }
    },
    dispose(): void {
      clear();
      for (const geometry of [wallGeometry, roofGeometry, ruinGeometry]) geometry.dispose();
      for (const material of [wallMaterial, roofMaterial, raidedRoofMaterial, ruinMaterial]) {
        material.dispose();
      }
    }
  };
}
