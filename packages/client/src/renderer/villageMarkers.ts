import * as THREE from "three";
import type { AxialCoord, FactionId, HexMap, Village } from "@raventide/engine";
import { isVillageRaided } from "../ui/villageView";
import { isSettlementNameplateVisible } from "./territory";
import { WATER_LEVEL, type TerrainField } from "./terrainMath";
import { factionPalette } from "./warbandRenderer";

export interface VillageMarkersBundle {
  readonly group: THREE.Group;
  sync(villages: readonly Village[], ruins: readonly AxialCoord[], turn: number): void;
  setVisibility(tiers: Uint8Array | null, viewerFactionId: FactionId | null): void;
  dispose(): void;
}

export type KnownVillage = Pick<Village, "coord" | "tributaryOf" | "lastRaidedTurn">;

export function knownLand(
  hexMap: HexMap,
  villages: readonly Village[],
  ruins: readonly AxialCoord[],
  viewerFactionId: FactionId | null,
  tiers: Uint8Array | null
): { villages: KnownVillage[]; ruins: AxialCoord[] } {
  const isLive = (coord: AxialCoord, isOwn: boolean): boolean =>
    isSettlementNameplateVisible(hexMap.getTileIndex(coord.q, coord.r), tiers, isOwn);
  const asRemembered = (coord: AxialCoord): KnownVillage => ({ coord, lastRaidedTurn: 0 });
  return {
    villages: [
      ...villages.map((v) =>
        isLive(v.coord, viewerFactionId !== null && v.tributaryOf === viewerFactionId) ? v : asRemembered(v.coord)
      ),
      ...ruins.filter((r) => !isLive(r, false)).map(asRemembered)
    ],
    ruins: ruins.filter((r) => isLive(r, false))
  };
}

interface Piece {
  readonly tileIndex: number;
  readonly position: THREE.Vector3;
  readonly colour: THREE.Color | null;
}

interface PieceMesh {
  readonly mesh: THREE.InstancedMesh;
  readonly pieces: readonly Piece[];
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
  const tributeGeometry = new THREE.TorusGeometry(0.34, 0.035, 4, 16).rotateX(Math.PI / 2);
  const wallMaterial = new THREE.MeshLambertMaterial({ color: WALL_COLOUR });
  const roofMaterial = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const ruinMaterial = new THREE.MeshLambertMaterial({ color: RUIN_COLOUR });
  const tributeMaterial = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const identity = new THREE.Quaternion();
  const unit = new THREE.Vector3(1, 1, 1);
  const hidden = new THREE.Vector3(0, 0, 0);
  const matrix = new THREE.Matrix4();
  let pieceMeshes: PieceMesh[] = [];
  let tilesVisible: Uint8Array | null = null;
  let viewer: FactionId | null = null;
  let latest: { villages: readonly Village[]; ruins: readonly AxialCoord[]; turn: number } = {
    villages: [],
    ruins: [],
    turn: 0
  };

  const anchor = (coord: AxialCoord): { tileIndex: number; position: THREE.Vector3 } | null => {
    const tileIndex = field.hexMap.getTileIndex(coord.q, coord.r);
    if (tileIndex === -1) return null;
    const x = field.tileCenters[tileIndex * 3]!;
    const z = field.tileCenters[tileIndex * 3 + 2]!;
    return { tileIndex, position: new THREE.Vector3(x, Math.max(WATER_LEVEL, field.sampleHeight(x, z)), z) };
  };

  const offset = (base: THREE.Vector3, dx: number, dy: number, dz: number): THREE.Vector3 =>
    new THREE.Vector3(base.x + dx, base.y + dy, base.z + dz);

  const isShown = (tileIndex: number): boolean => tilesVisible === null || (tilesVisible[tileIndex] ?? 0) > 0;

  const writeMatrices = (entry: PieceMesh): void => {
    entry.pieces.forEach((piece, i) => {
      matrix.compose(piece.position, identity, isShown(piece.tileIndex) ? unit : hidden);
      entry.mesh.setMatrixAt(i, matrix);
    });
    entry.mesh.instanceMatrix.needsUpdate = true;
  };

  const clear = (): void => {
    for (const entry of pieceMeshes) {
      group.remove(entry.mesh);
      entry.mesh.dispose();
    }
    pieceMeshes = [];
  };

  const addPieces = (geometry: THREE.BufferGeometry, material: THREE.Material, pieces: readonly Piece[]): void => {
    if (pieces.length === 0) return;
    const mesh = new THREE.InstancedMesh(geometry, material, pieces.length);
    pieces.forEach((piece, i) => {
      if (piece.colour) mesh.setColorAt(i, piece.colour);
    });
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    group.add(mesh);
    const entry: PieceMesh = { mesh, pieces };
    pieceMeshes.push(entry);
    writeMatrices(entry);
  };

  const rebuild = (): void => {
    const { villages, ruins } = knownLand(field.hexMap, latest.villages, latest.ruins, viewer, tilesVisible);
    const { turn } = latest;
    clear();
    const walls: Piece[] = [];
    const roofs: Piece[] = [];
    const stones: Piece[] = [];
    const tribute: Piece[] = [];
    for (const village of villages) {
      const at = anchor(village.coord);
      if (!at) continue;
      const roofColour = new THREE.Color(isVillageRaided(village, turn) ? RAIDED_ROOF_COLOUR : ROOF_COLOUR);
      for (const [ox, oz] of HUT_OFFSETS) {
        walls.push({ tileIndex: at.tileIndex, position: offset(at.position, ox, 0.08, oz), colour: null });
        roofs.push({ tileIndex: at.tileIndex, position: offset(at.position, ox, 0.25, oz), colour: roofColour });
      }
      if (village.tributaryOf) {
        const overlord = new THREE.Color(factionPalette(village.tributaryOf).primary);
        tribute.push({ tileIndex: at.tileIndex, position: offset(at.position, 0, 0.02, 0), colour: overlord });
      }
    }
    for (const coord of ruins) {
      const at = anchor(coord);
      if (!at) continue;
      stones.push({ tileIndex: at.tileIndex, position: offset(at.position, 0, 0.03, 0), colour: null });
    }
    addPieces(wallGeometry, wallMaterial, walls);
    addPieces(roofGeometry, roofMaterial, roofs);
    addPieces(ruinGeometry, ruinMaterial, stones);
    addPieces(tributeGeometry, tributeMaterial, tribute);
  };

  return {
    group,
    sync(villages, ruins, turn): void {
      latest = { villages, ruins, turn };
      rebuild();
    },
    setVisibility(tiers, viewerFactionId): void {
      tilesVisible = tiers;
      viewer = viewerFactionId;
      rebuild();
    },
    dispose(): void {
      clear();
      for (const geometry of [wallGeometry, roofGeometry, ruinGeometry, tributeGeometry]) geometry.dispose();
      for (const material of [wallMaterial, roofMaterial, ruinMaterial, tributeMaterial]) material.dispose();
    }
  };
}
