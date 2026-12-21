import * as THREE from "three";
import {
  axialToWorld,
  hasRiverOnEdge,
  TERRAIN_SPECS,
  type AxialCoord,
  type HexDirection,
  type HexMap,
  type MapTile,
  type TerrainType
} from "@ravenswake/engine";

export interface CameraViewState {
  readonly targetX: number;
  readonly targetZ: number;
  readonly distance: number;
  readonly yaw: number;
}

export interface WorldSceneCallbacks {
  onSelectHex?: (tile: MapTile | null, shiftKey: boolean) => void;
  onHoverHex?: (tile: MapTile | null) => void;
  onCameraChange?: (state: CameraViewState) => void;
}

export interface WorldSceneHandle {
  selectHex(coord: AxialCoord | null): void;
  setPathPreview(path: readonly AxialCoord[]): void;
  panBy(dx: number, dz: number): void;
  zoomBy(delta: number): void;
  rotateBy(deltaYaw: number): void;
  resetView(): void;
  focusHex(coord: AxialCoord): void;
  getCameraState(): CameraViewState;
  getTileScreenPosition(coord: AxialCoord): { x: number; y: number } | null;
  dispose(): void;
}

const HEX_RADIUS = 1.0;
const SQRT3 = Math.sqrt(3);

function hashCoords(q: number, r: number): number {
  let h = (Math.imul(q, 374761393) + Math.imul(r, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 0xffffffff;
}

function tileHeight(tile: MapTile): number {
  switch (tile.terrain) {
    case "DEEP_SEA":
      return 0.22;
    case "COAST":
      return 0.28;
    case "FARMLAND":
      return 0.62;
    case "LIGHT_FOREST":
      return 0.66;
    case "DENSE_FOREST":
      return 0.7;
    case "TUNDRA":
      return 0.68;
    case "SETTLEMENT":
      return 0.66;
    case "HILLS":
      return 1.22;
    case "MOUNTAINS":
      return tile.isPass ? 1.68 : 2.08;
  }
}

const BASE_TERRAIN_COLORS: Readonly<Record<TerrainType, number>> = {
  DEEP_SEA: 0x153959,
  COAST: 0x26698e,
  FARMLAND: 0x6b8f48,
  LIGHT_FOREST: 0x4b7444,
  DENSE_FOREST: 0x2c4e36,
  HILLS: 0x6f755d,
  MOUNTAINS: 0x6b747e,
  TUNDRA: 0x7d8a81,
  SETTLEMENT: 0x8e7652
};

function createBeveledHexGeometry(radius: number): THREE.BufferGeometry {
  const innerRadius = radius * 0.91;
  const shape = new THREE.Shape();
  for (let i = 0; i < 6; i++) {
    const angle = Math.PI / 6 + (i * Math.PI) / 3;
    const x = Math.cos(angle) * innerRadius;
    const y = Math.sin(angle) * innerRadius;
    if (i === 0) {
      shape.moveTo(x, y);
    } else {
      shape.lineTo(x, y);
    }
  }
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.88,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.065,
    bevelSegments: 1,
    curveSegments: 1
  });
  // Rotate so extrusion lies along +Y with base at y = 0 and top at y = 1.0
  geom.rotateX(-Math.PI / 2);
  geom.translate(0, 0.06, 0);
  geom.computeVertexNormals();
  return geom;
}

function createHexRingGeometry(innerR: number, outerR: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 6; i++) {
    const angle = Math.PI / 6 + (i * Math.PI) / 3;
    const x = Math.cos(angle) * outerR;
    const y = Math.sin(angle) * outerR;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const hole = new THREE.Path();
  for (let i = 0; i < 6; i++) {
    const angle = Math.PI / 6 + (i * Math.PI) / 3;
    const x = Math.cos(angle) * innerR;
    const y = Math.sin(angle) * innerR;
    if (i === 0) hole.moveTo(x, y);
    else hole.lineTo(x, y);
  }
  hole.closePath();
  shape.holes.push(hole);

  const geom = new THREE.ShapeGeometry(shape);
  geom.rotateX(-Math.PI / 2);
  return geom;
}

export function mountWorldScene(
  container: HTMLElement,
  hexMap: HexMap,
  callbacks: WorldSceneCallbacks = {}
): WorldSceneHandle {
  const width = Math.max(1, container.clientWidth || window.innerWidth);
  const height = Math.max(1, container.clientHeight || window.innerHeight);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0c1926);
  scene.fog = new THREE.FogExp2(0x0c1926, 0.0085);

  const camera = new THREE.PerspectiveCamera(40, width / height, 0.2, 220);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "default" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(width, height);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  container.appendChild(renderer.domElement);

  // Lighting: cool Nordic sky hemisphere + warm golden sun + soft rim light
  const hemi = new THREE.HemisphereLight(0xb9d6f2, 0x1e2c3a, 0.85);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffe2b4, 1.45);
  sun.position.set(22, 36, 18);
  scene.add(sun);

  const rim = new THREE.DirectionalLight(0x6ea8dc, 0.45);
  rim.position.set(-24, 16, -20);
  scene.add(rim);

  const disposables: Array<{ dispose(): void }> = [];
  const track = <T extends { dispose(): void }>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  // Compute world bounds for camera clamping & framing
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  const worldPositions = new Float32Array(hexMap.tiles.length * 3);

  for (let i = 0; i < hexMap.tiles.length; i++) {
    const tile = hexMap.tiles[i]!;
    const { x, z } = axialToWorld(tile, HEX_RADIUS);
    const y = tileHeight(tile);
    worldPositions[i * 3] = x;
    worldPositions[i * 3 + 1] = y;
    worldPositions[i * 3 + 2] = z;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }

  const centerX = (minX + maxX) / 2;
  const centerZ = (minZ + maxZ) / 2;

  // Vast surrounding sea backdrop plane
  const seaPlaneGeom = track(new THREE.PlaneGeometry(240, 240));
  seaPlaneGeom.rotateX(-Math.PI / 2);
  const seaPlaneMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0f2a44,
      roughness: 0.72,
      metalness: 0.18
    })
  );
  const seaPlane = new THREE.Mesh(seaPlaneGeom, seaPlaneMat);
  seaPlane.position.set(centerX, 0.14, centerZ);
  scene.add(seaPlane);

  // 1. Primary Instanced Beveled Hex Mesh
  const hexGeom = track(createBeveledHexGeometry(HEX_RADIUS));
  const hexMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      flatShading: true,
      roughness: 0.84,
      metalness: 0.06
    })
  );
  const hexMesh = track(new THREE.InstancedMesh(hexGeom, hexMat, hexMap.tiles.length));
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  // Pre-count prop instances
  let treeCount = 0;
  let peakCount = 0;
  let passRockCount = 0;
  let hillCapCount = 0;
  let settlementCount = 0;
  let harborCount = 0;
  let riverEdgeCount = 0;

  for (let i = 0; i < hexMap.tiles.length; i++) {
    const tile = hexMap.tiles[i]!;
    const x = worldPositions[i * 3]!;
    const h = worldPositions[i * 3 + 1]!;
    const z = worldPositions[i * 3 + 2]!;

    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, h, 1);
    dummy.updateMatrix();
    hexMesh.setMatrixAt(i, dummy.matrix);

    const baseHex = BASE_TERRAIN_COLORS[tile.terrain];
    color.setHex(baseHex);
    const jitter = (hashCoords(tile.q, tile.r) - 0.5) * 0.06;
    color.offsetHSL(jitter * 0.3, jitter * 0.5, jitter);
    if (tile.terrain === "MOUNTAINS" && tile.isPass) {
      color.setHex(0x88847a);
    }
    hexMesh.setColorAt(i, color);

    if (tile.terrain === "LIGHT_FOREST") treeCount += 3;
    else if (tile.terrain === "DENSE_FOREST") treeCount += 6;
    else if (tile.terrain === "MOUNTAINS") {
      if (tile.isPass) passRockCount += 2;
      else peakCount += 1;
    } else if (tile.terrain === "HILLS") hillCapCount += 1;
    else if (tile.terrain === "SETTLEMENT") {
      settlementCount += 1;
      if (tile.hasHarbor) harborCount += 1;
    }

    // Count canonical river edges (only directions 0, 1, 2 to avoid double-drawing)
    for (let d = 0; d < 3; d++) {
      if (hasRiverOnEdge(tile.riverEdges, d as HexDirection)) {
        riverEdgeCount += 1;
      }
    }
  }
  hexMesh.instanceMatrix.needsUpdate = true;
  if (hexMesh.instanceColor) {
    hexMesh.instanceColor.needsUpdate = true;
  }
  scene.add(hexMesh);

  // 2. Instanced Low-Poly Spruce Trees (trunks + double foliage cones)
  if (treeCount > 0) {
    const trunkGeom = track(new THREE.CylinderGeometry(0.035, 0.05, 0.24, 5));
    const trunkMat = track(new THREE.MeshStandardMaterial({ color: 0x4b3624, flatShading: true }));
    const foliageGeom = track(new THREE.ConeGeometry(0.2, 0.56, 6));
    const foliageMat = track(
      new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 0.9 })
    );
    const trunkMesh = track(new THREE.InstancedMesh(trunkGeom, trunkMat, treeCount));
    const foliageMesh = track(new THREE.InstancedMesh(foliageGeom, foliageMat, treeCount));

    let tIdx = 0;
    for (let i = 0; i < hexMap.tiles.length; i++) {
      const tile = hexMap.tiles[i]!;
      if (tile.terrain !== "LIGHT_FOREST" && tile.terrain !== "DENSE_FOREST") continue;
      const count = tile.terrain === "DENSE_FOREST" ? 6 : 3;
      const cx = worldPositions[i * 3]!;
      const topY = worldPositions[i * 3 + 1]!;
      const cz = worldPositions[i * 3 + 2]!;

      for (let k = 0; k < count; k++) {
        const seedA = hashCoords(tile.q * 13 + k, tile.r * 29 - k);
        const seedB = hashCoords(tile.q * 31 - k, tile.r * 17 + k);
        const angle = (k / count) * Math.PI * 2 + seedA * 0.9;
        const dist = count === 6 ? 0.16 + seedB * 0.44 : 0.18 + seedB * 0.36;
        const tx = cx + Math.cos(angle) * dist;
        const tz = cz + Math.sin(angle) * dist;
        const scale = (count === 6 ? 0.85 : 0.72) + seedA * 0.42;

        dummy.position.set(tx, topY + 0.1 * scale, tz);
        dummy.rotation.set(0, seedB * Math.PI, 0);
        dummy.scale.set(scale, scale, scale);
        dummy.updateMatrix();
        trunkMesh.setMatrixAt(tIdx, dummy.matrix);

        dummy.position.set(tx, topY + 0.42 * scale, tz);
        dummy.updateMatrix();
        foliageMesh.setMatrixAt(tIdx, dummy.matrix);

        color.setHex(tile.terrain === "DENSE_FOREST" ? 0x1d3f28 : 0x356137);
        color.offsetHSL((seedA - 0.5) * 0.03, 0, (seedB - 0.5) * 0.06);
        foliageMesh.setColorAt(tIdx, color);
        tIdx += 1;
      }
    }
    trunkMesh.instanceMatrix.needsUpdate = true;
    foliageMesh.instanceMatrix.needsUpdate = true;
    if (foliageMesh.instanceColor) foliageMesh.instanceColor.needsUpdate = true;
    scene.add(trunkMesh, foliageMesh);
  }

  // 3. Instanced Snow-Capped Mountain Peaks & Pass Crags
  if (peakCount > 0) {
    const rockGeom = track(new THREE.ConeGeometry(0.76, 1.35, 6));
    const rockMat = track(
      new THREE.MeshStandardMaterial({ color: 0x5d6772, flatShading: true, roughness: 0.92 })
    );
    const snowGeom = track(new THREE.ConeGeometry(0.36, 0.58, 6));
    const snowMat = track(
      new THREE.MeshStandardMaterial({ color: 0xe6eff7, flatShading: true, roughness: 0.75 })
    );
    const rockMesh = track(new THREE.InstancedMesh(rockGeom, rockMat, peakCount));
    const snowMesh = track(new THREE.InstancedMesh(snowGeom, snowMat, peakCount));

    let pIdx = 0;
    for (let i = 0; i < hexMap.tiles.length; i++) {
      const tile = hexMap.tiles[i]!;
      if (tile.terrain !== "MOUNTAINS" || tile.isPass) continue;
      const cx = worldPositions[i * 3]!;
      const topY = worldPositions[i * 3 + 1]!;
      const cz = worldPositions[i * 3 + 2]!;
      const hVar = 0.85 + hashCoords(tile.q, tile.r) * 0.45;
      const rot = hashCoords(tile.r, tile.q) * Math.PI;

      dummy.position.set(cx, topY + 0.55 * hVar, cz);
      dummy.rotation.set(0, rot, 0);
      dummy.scale.set(1, hVar, 1);
      dummy.updateMatrix();
      rockMesh.setMatrixAt(pIdx, dummy.matrix);

      dummy.position.set(cx, topY + 0.98 * hVar, cz);
      dummy.scale.set(1.02, hVar, 1.02);
      dummy.updateMatrix();
      snowMesh.setMatrixAt(pIdx, dummy.matrix);
      pIdx += 1;
    }
    rockMesh.instanceMatrix.needsUpdate = true;
    snowMesh.instanceMatrix.needsUpdate = true;
    scene.add(rockMesh, snowMesh);
  }

  if (passRockCount > 0) {
    const cragGeom = track(new THREE.ConeGeometry(0.34, 0.65, 5));
    const cragMat = track(
      new THREE.MeshStandardMaterial({ color: 0x7e8386, flatShading: true, roughness: 0.9 })
    );
    const cragMesh = track(new THREE.InstancedMesh(cragGeom, cragMat, passRockCount));
    let idx = 0;
    for (let i = 0; i < hexMap.tiles.length; i++) {
      const tile = hexMap.tiles[i]!;
      if (tile.terrain !== "MOUNTAINS" || !tile.isPass) continue;
      const cx = worldPositions[i * 3]!;
      const topY = worldPositions[i * 3 + 1]!;
      const cz = worldPositions[i * 3 + 2]!;
      // Two flanking saddle crags leaving a clear central pass trail
      for (const side of [-1, 1]) {
        dummy.position.set(cx, topY + 0.28, cz + side * 0.48);
        dummy.rotation.set(0, side * 0.6, 0);
        dummy.scale.set(1, 0.9, 1);
        dummy.updateMatrix();
        cragMesh.setMatrixAt(idx++, dummy.matrix);
      }
    }
    cragMesh.instanceMatrix.needsUpdate = true;
    scene.add(cragMesh);
  }

  // 4. Instanced Rolling Hill Caps
  if (hillCapCount > 0) {
    const hillGeom = track(new THREE.DodecahedronGeometry(0.55, 0));
    const hillMat = track(
      new THREE.MeshStandardMaterial({ color: 0x767c63, flatShading: true, roughness: 0.92 })
    );
    const hillMesh = track(new THREE.InstancedMesh(hillGeom, hillMat, hillCapCount));
    let hIdx = 0;
    for (let i = 0; i < hexMap.tiles.length; i++) {
      const tile = hexMap.tiles[i]!;
      if (tile.terrain !== "HILLS") continue;
      const cx = worldPositions[i * 3]!;
      const topY = worldPositions[i * 3 + 1]!;
      const cz = worldPositions[i * 3 + 2]!;
      const rot = hashCoords(tile.q, tile.r) * Math.PI * 2;

      dummy.position.set(cx, topY - 0.05, cz);
      dummy.rotation.set(0, rot, 0);
      dummy.scale.set(1.15, 0.42, 1.05);
      dummy.updateMatrix();
      hillMesh.setMatrixAt(hIdx++, dummy.matrix);
    }
    hillMesh.instanceMatrix.needsUpdate = true;
    scene.add(hillMesh);
  }

  // 5. Instanced Norse Longhouse Settlements & Harbor Piers
  if (settlementCount > 0) {
    const hallGeom = track(new THREE.BoxGeometry(0.62, 0.28, 0.34));
    const hallMat = track(
      new THREE.MeshStandardMaterial({ color: 0x7c5838, flatShading: true, roughness: 0.85 })
    );
    const roofGeom = track(new THREE.ConeGeometry(0.52, 0.32, 4));
    roofGeom.rotateY(Math.PI / 4);
    const roofMat = track(
      new THREE.MeshStandardMaterial({ color: 0x3b2c22, flatShading: true, roughness: 0.82 })
    );
    const beaconGeom = track(new THREE.CylinderGeometry(0.05, 0.06, 0.65, 6));
    const beaconMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xe6b85c,
        emissive: 0x9c5a14,
        emissiveIntensity: 0.45,
        flatShading: true
      })
    );
    const hallMesh = track(new THREE.InstancedMesh(hallGeom, hallMat, settlementCount));
    const roofMesh = track(new THREE.InstancedMesh(roofGeom, roofMat, settlementCount));
    const beaconMesh = track(new THREE.InstancedMesh(beaconGeom, beaconMat, settlementCount));

    let pierMesh: THREE.InstancedMesh | null = null;
    if (harborCount > 0) {
      const pierGeom = track(new THREE.BoxGeometry(0.45, 0.08, 0.18));
      const pierMat = track(
        new THREE.MeshStandardMaterial({ color: 0x6b4c30, flatShading: true, roughness: 0.9 })
      );
      pierMesh = track(new THREE.InstancedMesh(pierGeom, pierMat, harborCount));
    }

    let sIdx = 0;
    let pIdx = 0;
    for (let i = 0; i < hexMap.tiles.length; i++) {
      const tile = hexMap.tiles[i]!;
      if (tile.terrain !== "SETTLEMENT") continue;
      const cx = worldPositions[i * 3]!;
      const topY = worldPositions[i * 3 + 1]!;
      const cz = worldPositions[i * 3 + 2]!;

      dummy.position.set(cx, topY + 0.14, cz);
      dummy.rotation.set(0, 0.2, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      hallMesh.setMatrixAt(sIdx, dummy.matrix);

      dummy.position.set(cx, topY + 0.42, cz);
      dummy.scale.set(1.1, 0.95, 0.72);
      dummy.updateMatrix();
      roofMesh.setMatrixAt(sIdx, dummy.matrix);

      dummy.position.set(cx + 0.34, topY + 0.34, cz - 0.2);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      beaconMesh.setMatrixAt(sIdx, dummy.matrix);
      sIdx += 1;

      if (tile.hasHarbor && pierMesh) {
        let coastDir = 0;
        for (let d = 0; d < 6; d++) {
          const nIdx = hexMap.getNeighborIndex(i, d as HexDirection);
          if (nIdx !== -1 && hexMap.tiles[nIdx]!.terrain === "COAST") {
            coastDir = d;
            break;
          }
        }
        const angle = (coastDir * Math.PI) / 3;
        dummy.position.set(cx + Math.cos(angle) * 0.78, 0.36, cz + Math.sin(angle) * 0.78);
        dummy.rotation.set(0, -angle, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        pierMesh.setMatrixAt(pIdx++, dummy.matrix);
      }
    }
    hallMesh.instanceMatrix.needsUpdate = true;
    roofMesh.instanceMatrix.needsUpdate = true;
    beaconMesh.instanceMatrix.needsUpdate = true;
    scene.add(hallMesh, roofMesh, beaconMesh);
    if (pierMesh) {
      pierMesh.instanceMatrix.needsUpdate = true;
      scene.add(pierMesh);
    }
  }

  // 6. Instanced Hex-Edge River Ribbons
  if (riverEdgeCount > 0) {
    const riverGeom = track(new THREE.BoxGeometry(0.16, 0.12, HEX_RADIUS * 1.1));
    const riverMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x3ba0d8,
        emissive: 0x124468,
        emissiveIntensity: 0.35,
        roughness: 0.32,
        metalness: 0.2
      })
    );
    const riverMesh = track(new THREE.InstancedMesh(riverGeom, riverMat, riverEdgeCount));
    let rIdx = 0;
    const edgeDist = (HEX_RADIUS * SQRT3) / 2;

    for (let i = 0; i < hexMap.tiles.length; i++) {
      const tile = hexMap.tiles[i]!;
      const cx = worldPositions[i * 3]!;
      const topY = worldPositions[i * 3 + 1]!;
      const cz = worldPositions[i * 3 + 2]!;

      for (let d = 0; d < 3; d++) {
        const dir = d as HexDirection;
        if (!hasRiverOnEdge(tile.riverEdges, dir)) continue;
        const nIdx = hexMap.getNeighborIndex(i, dir);
        const nTopY = nIdx !== -1 ? worldPositions[nIdx * 3 + 1]! : topY;
        const riverY = Math.max(topY, nTopY) + 0.03;

        const normalAngle = (d * Math.PI) / 3;
        const mx = cx + Math.cos(normalAngle) * edgeDist;
        const mz = cz + Math.sin(normalAngle) * edgeDist;

        dummy.position.set(mx, riverY, mz);
        dummy.rotation.set(0, -normalAngle, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        riverMesh.setMatrixAt(rIdx++, dummy.matrix);
      }
    }
    riverMesh.instanceMatrix.needsUpdate = true;
    scene.add(riverMesh);
  }

  // 7. Selection & Hover Hex Rings
  const ringGeom = track(createHexRingGeometry(HEX_RADIUS * 0.78, HEX_RADIUS * 0.96));
  const selectedRingMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xf4c462,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95
    })
  );
  const selectedRing = new THREE.Mesh(ringGeom, selectedRingMat);
  selectedRing.visible = false;
  scene.add(selectedRing);

  const hoverRingMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xc2e2fa,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.55
    })
  );
  const hoverRing = new THREE.Mesh(ringGeom, hoverRingMat);
  hoverRing.visible = false;
  scene.add(hoverRing);

  // 8. Path Preview Group
  const pathGroup = new THREE.Group();
  scene.add(pathGroup);
  const pathNodeGeom = track(new THREE.SphereGeometry(0.16, 8, 8));
  const pathNodeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffd166,
      emissive: 0xc87d1a,
      emissiveIntensity: 0.65
    })
  );
  const pathLineMat = track(new THREE.LineBasicMaterial({ color: 0xffd166 }));
  let activePathLineGeom: THREE.BufferGeometry | null = null;

  const clearPathVisuals = (): void => {
    while (pathGroup.children.length > 0) {
      pathGroup.remove(pathGroup.children[0]!);
    }
    if (activePathLineGeom) {
      activePathLineGeom.dispose();
      activePathLineGeom = null;
    }
  };

  // Isometric Camera Controller State
  const defaultTargetX = centerX;
  const defaultTargetZ = centerZ;
  const defaultDistance = 28;
  const defaultYaw = 0;
  const PITCH = 0.86; // ~49 degrees isometric tilt

  let targetX = defaultTargetX;
  let targetZ = defaultTargetZ;
  let distance = defaultDistance;
  let yaw = defaultYaw;

  const minDistance = 9;
  const maxDistance = 44;

  const clampCamera = (): void => {
    targetX = Math.max(minX - 2, Math.min(maxX + 2, targetX));
    targetZ = Math.max(minZ - 2, Math.min(maxZ + 2, targetZ));
    distance = Math.max(minDistance, Math.min(maxDistance, distance));
  };

  const applyCamera = (): void => {
    clampCamera();
    const horiz = Math.cos(PITCH) * distance;
    const vert = Math.sin(PITCH) * distance;
    camera.position.set(
      targetX + Math.sin(yaw) * horiz,
      vert,
      targetZ + Math.cos(yaw) * horiz
    );
    camera.lookAt(targetX, 0.4, targetZ);
    camera.updateMatrixWorld(true);
  };

  const emitCameraChange = (): void => {
    callbacks.onCameraChange?.({
      targetX: Math.round(targetX * 100) / 100,
      targetZ: Math.round(targetZ * 100) / 100,
      distance: Math.round(distance * 100) / 100,
      yaw: Math.round(yaw * 1000) / 1000
    });
  };

  applyCamera();
  emitCameraChange();

  // Picking helpers
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();

  const pickTileAtClientPoint = (clientX: number, clientY: number): MapTile | null => {
    const rect = renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      return null;
    }
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObject(hexMesh, false);
    if (hits.length > 0) {
      const instanceId = hits[0]!.instanceId;
      if (instanceId !== undefined && instanceId >= 0 && instanceId < hexMap.tiles.length) {
        return hexMap.tiles[instanceId]!;
      }
    }
    return null;
  };

  const placeRingOnTile = (ring: THREE.Mesh, coord: AxialCoord | null): void => {
    if (!coord) {
      ring.visible = false;
      return;
    }
    const idx = hexMap.getTileIndex(coord.q, coord.r);
    if (idx === -1) {
      ring.visible = false;
      return;
    }
    ring.position.set(
      worldPositions[idx * 3]!,
      worldPositions[idx * 3 + 1]! + 0.05,
      worldPositions[idx * 3 + 2]!
    );
    ring.visible = true;
  };

  // Pointer & Keyboard Controls
  let pointerDown = false;
  let pointerButton = 0;
  let dragStartX = 0;
  let dragStartY = 0;
  let lastPointerX = 0;
  let lastPointerY = 0;
  let dragged = false;
  let lastHoveredKey = "";

  const keysHeld = new Set<string>();

  const panInViewSpace = (rightDelta: number, forwardDelta: number): void => {
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    // Screen right is (+cosY, -sinY); screen forward (up) is (-sinY, -cosY)
    targetX += rightDelta * cosY - forwardDelta * sinY;
    targetZ += -rightDelta * sinY - forwardDelta * cosY;
    applyCamera();
    emitCameraChange();
  };

  const onPointerDown = (ev: PointerEvent): void => {
    pointerDown = true;
    pointerButton = ev.button;
    dragStartX = ev.clientX;
    dragStartY = ev.clientY;
    lastPointerX = ev.clientX;
    lastPointerY = ev.clientY;
    dragged = false;
  };

  const onPointerMove = (ev: PointerEvent): void => {
    if (!pointerDown && ev.target !== dom) {
      if (lastHoveredKey !== "") {
        lastHoveredKey = "";
        placeRingOnTile(hoverRing, null);
        callbacks.onHoverHex?.(null);
      }
      return;
    }

    if (pointerDown) {
      const dx = ev.clientX - lastPointerX;
      const dy = ev.clientY - lastPointerY;
      lastPointerX = ev.clientX;
      lastPointerY = ev.clientY;

      if (Math.hypot(ev.clientX - dragStartX, ev.clientY - dragStartY) > 6) {
        dragged = true;
      }

      if (dragged) {
        if (pointerButton === 2) {
          yaw -= dx * 0.008;
          applyCamera();
          emitCameraChange();
        } else {
          const panScale = distance * 0.0018;
          panInViewSpace(-dx * panScale, dy * panScale);
        }
        return;
      }
    }

    const tile = pickTileAtClientPoint(ev.clientX, ev.clientY);
    const key = tile ? `${tile.q},${tile.r}` : "";
    if (key !== lastHoveredKey) {
      lastHoveredKey = key;
      placeRingOnTile(hoverRing, tile);
      callbacks.onHoverHex?.(tile);
    }
  };

  const onPointerUp = (ev: PointerEvent): void => {
    if (!pointerDown) return;
    const wasDragged = dragged;
    const btn = pointerButton;
    pointerDown = false;
    dragged = false;

    if (!wasDragged && (btn === 0 || btn === 2)) {
      const tile = pickTileAtClientPoint(ev.clientX, ev.clientY);
      const isPathClick = btn === 2 || ev.shiftKey;
      if (tile) {
        if (!isPathClick) {
          placeRingOnTile(selectedRing, tile);
        }
        callbacks.onSelectHex?.(tile, isPathClick);
      } else if (!isPathClick) {
        placeRingOnTile(selectedRing, null);
        callbacks.onSelectHex?.(null, false);
      }
    }
  };

  const onWheel = (ev: WheelEvent): void => {
    ev.preventDefault();
    distance += Math.sign(ev.deltaY) * 2.2;
    applyCamera();
    emitCameraChange();
  };

  const onContextMenu = (ev: MouseEvent): void => {
    ev.preventDefault();
  };

  const onKeyDown = (ev: KeyboardEvent): void => {
    if (ev.metaKey || ev.ctrlKey || ev.altKey) {
      return;
    }
    if (ev.target instanceof HTMLInputElement || ev.target instanceof HTMLTextAreaElement) {
      return;
    }
    const k = ev.key.toLowerCase();
    if (["w", "a", "s", "d", "q", "e", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) {
      keysHeld.add(k);
    } else if (k === "+" || k === "=") {
      distance -= 2.5;
      applyCamera();
      emitCameraChange();
    } else if (k === "-" || k === "_") {
      distance += 2.5;
      applyCamera();
      emitCameraChange();
    }
  };

  const onKeyUp = (ev: KeyboardEvent): void => {
    keysHeld.delete(ev.key.toLowerCase());
  };

  const onInteractionReset = (): void => {
    keysHeld.clear();
    pointerDown = false;
    dragged = false;
  };

  const dom = renderer.domElement;
  dom.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onInteractionReset);
  window.addEventListener("blur", onInteractionReset);
  dom.addEventListener("wheel", onWheel, { passive: false });
  dom.addEventListener("contextmenu", onContextMenu);
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);

  const onResize = (): void => {
    const w = Math.max(1, container.clientWidth || window.innerWidth);
    const h = Math.max(1, container.clientHeight || window.innerHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };
  window.addEventListener("resize", onResize);
  const resizeObserver =
    typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => onResize()) : null;
  resizeObserver?.observe(container);

  // Render Loop
  let disposed = false;
  let frameId = 0;
  let lastTime = performance.now();

  const renderLoop = (now: number): void => {
    if (disposed) {
      return;
    }
    const dt = Math.min(Math.max((now - lastTime) / 1000, 0), 0.1);
    lastTime = now;

    if (keysHeld.size > 0) {
      const panSpeed = distance * 0.7 * dt;
      const rotSpeed = 1.4 * dt;
      let right = 0;
      let forward = 0;
      let rot = 0;
      if (keysHeld.has("a") || keysHeld.has("arrowleft")) right -= panSpeed;
      if (keysHeld.has("d") || keysHeld.has("arrowright")) right += panSpeed;
      if (keysHeld.has("w") || keysHeld.has("arrowup")) forward += panSpeed;
      if (keysHeld.has("s") || keysHeld.has("arrowdown")) forward -= panSpeed;
      if (keysHeld.has("q")) rot -= rotSpeed;
      if (keysHeld.has("e")) rot += rotSpeed;

      if (rot !== 0) {
        yaw += rot;
      }
      if (right !== 0 || forward !== 0) {
        panInViewSpace(right, forward);
      } else if (rot !== 0) {
        applyCamera();
        emitCameraChange();
      }
    }

    renderer.render(scene, camera);
    frameId = requestAnimationFrame(renderLoop);
  };
  renderer.render(scene, camera);
  frameId = requestAnimationFrame(renderLoop);

  // Suppress unused import lint if TERRAIN_SPECS is referenced by consumers via engine
  void TERRAIN_SPECS;

  return {
    selectHex(coord: AxialCoord | null): void {
      placeRingOnTile(selectedRing, coord);
    },
    setPathPreview(path: readonly AxialCoord[]): void {
      clearPathVisuals();
      if (path.length < 2) {
        return;
      }
      const points: THREE.Vector3[] = [];
      for (const c of path) {
        const idx = hexMap.getTileIndex(c.q, c.r);
        if (idx === -1) continue;
        const p = new THREE.Vector3(
          worldPositions[idx * 3]!,
          worldPositions[idx * 3 + 1]! + 0.28,
          worldPositions[idx * 3 + 2]!
        );
        points.push(p);
        const marker = new THREE.Mesh(pathNodeGeom, pathNodeMat);
        marker.position.copy(p);
        pathGroup.add(marker);
      }
      if (points.length >= 2) {
        activePathLineGeom = new THREE.BufferGeometry().setFromPoints(points);
        const line = new THREE.Line(activePathLineGeom, pathLineMat);
        pathGroup.add(line);
      }
    },
    panBy(dx: number, dz: number): void {
      panInViewSpace(dx, dz);
    },
    zoomBy(delta: number): void {
      distance += delta;
      applyCamera();
      emitCameraChange();
    },
    rotateBy(deltaYaw: number): void {
      yaw += deltaYaw;
      applyCamera();
      emitCameraChange();
    },
    resetView(): void {
      targetX = defaultTargetX;
      targetZ = defaultTargetZ;
      distance = defaultDistance;
      yaw = defaultYaw;
      applyCamera();
      emitCameraChange();
    },
    focusHex(coord: AxialCoord): void {
      const idx = hexMap.getTileIndex(coord.q, coord.r);
      if (idx === -1) return;
      targetX = worldPositions[idx * 3]!;
      targetZ = worldPositions[idx * 3 + 2]!;
      applyCamera();
      emitCameraChange();
    },
    getCameraState(): CameraViewState {
      return {
        targetX: Math.round(targetX * 100) / 100,
        targetZ: Math.round(targetZ * 100) / 100,
        distance: Math.round(distance * 100) / 100,
        yaw: Math.round(yaw * 1000) / 1000
      };
    },
    getTileScreenPosition(coord: AxialCoord): { x: number; y: number } | null {
      const idx = hexMap.getTileIndex(coord.q, coord.r);
      if (idx === -1) return null;
      const v = new THREE.Vector3(
        worldPositions[idx * 3]!,
        worldPositions[idx * 3 + 1]!,
        worldPositions[idx * 3 + 2]!
      );
      v.project(camera);
      if (v.z < -1 || v.z > 1) return null;
      const rect = renderer.domElement.getBoundingClientRect();
      return {
        x: rect.left + ((v.x + 1) / 2) * rect.width,
        y: rect.top + ((-v.y + 1) / 2) * rect.height
      };
    },
    dispose(): void {
      if (disposed) {
        return;
      }
      disposed = true;
      cancelAnimationFrame(frameId);
      dom.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onInteractionReset);
      window.removeEventListener("blur", onInteractionReset);
      dom.removeEventListener("wheel", onWheel);
      dom.removeEventListener("contextmenu", onContextMenu);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("resize", onResize);
      resizeObserver?.disconnect();
      clearPathVisuals();
      for (const d of disposables) {
        d.dispose();
      }
      renderer.dispose();
      renderer.domElement.remove();
    }
  };
}
