import * as THREE from "three";
import {
  axialToWorld,
  type AxialCoord,
  type HexMap,
  type MapTile
} from "@raventide/engine";
import {
  createTerrainField,
  cycleHexGridMode,
  HEX_RADIUS,
  WATER_LEVEL,
  type HexGridMode,
  type TerrainField
} from "./terrainMath";
import { createTerrainMesh } from "./terrainMesh";
import { createTerrainPatternSet } from "./terrainPatterns";
import { createWaterAndRivers } from "./waterAndRivers";
import { createWorldProps } from "./worldProps";

export type { HexGridMode } from "./terrainMath";

export interface CameraViewState {
  readonly targetX: number;
  readonly targetZ: number;
  readonly distance: number;
  readonly yaw: number;
}

export interface RenderStats {
  readonly initMs: number;
  readonly drawCalls: number;
  readonly triangles: number;
}

export interface WorldSceneCallbacks {
  onSelectHex?: (tile: MapTile | null, shiftKey: boolean) => void;
  onHoverHex?: (tile: MapTile | null) => void;
  onCameraChange?: (state: CameraViewState) => void;
  onGridModeChange?: (mode: HexGridMode) => void;
}

export interface WorldSceneHandle {
  selectHex(coord: AxialCoord | null): void;
  setPathPreview(path: readonly AxialCoord[]): void;
  setHexGridMode(mode: HexGridMode): void;
  getHexGridMode(): HexGridMode;
  panBy(dx: number, dz: number): void;
  zoomBy(delta: number): void;
  rotateBy(deltaYaw: number): void;
  resetView(): void;
  focusHex(coord: AxialCoord): void;
  getCameraState(): CameraViewState;
  getRenderStats(): RenderStats;
  getTileScreenPosition(coord: AxialCoord): { x: number; y: number } | null;
  dispose(): void;
}

/**
 * Creates a reusable terrain-conforming hex highlight ring (12 segments per hex,
 * 24 triangles) whose vertices conform dynamically to the sculpted terrain heightfield.
 */
function createConformingHexRing(color: number, opacity: number, renderOrder: number): {
  mesh: THREE.Mesh;
  geometry: THREE.BufferGeometry;
  material: THREE.MeshBasicMaterial;
  updateForCoord: (coord: AxialCoord | null, field: TerrainField) => void;
} {
  const segsPerSide = 2;
  const ringPoints = 6 * segsPerSide;
  const innerR = HEX_RADIUS * 0.8;
  const outerR = HEX_RADIUS * 0.985;

  const positions = new Float32Array(ringPoints * 2 * 3);
  const indices: number[] = [];
  for (let i = 0; i < ringPoints; i++) {
    const next = (i + 1) % ringPoints;
    const i0 = i * 2;
    const i1 = i * 2 + 1;
    const n0 = next * 2;
    const n1 = next * 2 + 1;
    indices.push(i0, i1, n0, n0, i1, n1);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(indices);

  const material = new THREE.MeshBasicMaterial({
    color,
    side: THREE.DoubleSide,
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.visible = false;
  mesh.renderOrder = renderOrder;

  const updateForCoord = (coord: AxialCoord | null, field: TerrainField): void => {
    if (!coord) {
      mesh.visible = false;
      return;
    }
    const tile = field.hexMap.getTile(coord);
    if (!tile) {
      mesh.visible = false;
      return;
    }

    const center = axialToWorld(coord, field.hexRadius);
    const posAttr = geometry.getAttribute("position") as THREE.BufferAttribute;

    let ptIdx = 0;
    for (let side = 0; side < 6; side++) {
      const a0 = Math.PI / 6 + (side * Math.PI) / 3;
      const a1 = Math.PI / 6 + ((side + 1) * Math.PI) / 3;
      const c0x = Math.cos(a0);
      const c0z = Math.sin(a0);
      const c1x = Math.cos(a1);
      const c1z = Math.sin(a1);

      for (let s = 0; s < segsPerSide; s++) {
        const t = s / segsPerSide;
        const dx = c0x + (c1x - c0x) * t;
        const dz = c0z + (c1z - c0z) * t;

        const ix = center.x + dx * innerR;
        const iz = center.z + dz * innerR;
        const iy = Math.max(WATER_LEVEL + 0.035, field.sampleHeight(ix, iz) + 0.055);

        const ox = center.x + dx * outerR;
        const oz = center.z + dz * outerR;
        const oy = Math.max(WATER_LEVEL + 0.035, field.sampleHeight(ox, oz) + 0.055);

        posAttr.setXYZ(ptIdx * 2, ix, iy, iz);
        posAttr.setXYZ(ptIdx * 2 + 1, ox, oy, oz);
        ptIdx += 1;
      }
    }

    posAttr.needsUpdate = true;
    geometry.computeBoundingSphere();
    mesh.visible = true;
  };

  return { mesh, geometry, material, updateForCoord };
}

export function mountWorldScene(
  container: HTMLElement,
  hexMap: HexMap,
  callbacks: WorldSceneCallbacks = {}
): WorldSceneHandle {
  const initStart = performance.now();
  const width = Math.max(1, container.clientWidth || window.innerWidth);
  const height = Math.max(1, container.clientHeight || window.innerHeight);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x162738);
  scene.fog = new THREE.FogExp2(0x162738, 0.0085);

  const camera = new THREE.PerspectiveCamera(40, width / height, 0.2, 240);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "default" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(width, height);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  container.appendChild(renderer.domElement);

  // Nordic warm-sun + cool-sky lighting for Toon/Stylized props
  const hemi = new THREE.HemisphereLight(0xbcd6f2, 0x263442, 0.95);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffebd0, 1.5);
  sun.position.set(22, 34, 17);
  scene.add(sun);

  const rim = new THREE.DirectionalLight(0x74a9d8, 0.42);
  rim.position.set(-22, 16, -20);
  scene.add(rim);

  const disposables: Array<{ dispose(): void }> = [];
  const track = <T extends { dispose(): void }>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  let gridMode: HexGridMode = "bold";

  // 1. Build continuous sculpted terrain field, repeatable painterly patterns & stylized terrain mesh
  const field = createTerrainField(hexMap, HEX_RADIUS);
  const patterns = track(createTerrainPatternSet());
  const terrainBundle = track(createTerrainMesh(field, patterns, gridMode));
  scene.add(terrainBundle.mesh);

  // 2. Stylized depth-tinted fjord water & organic carved rivers
  const waterBundle = track(createWaterAndRivers(field, terrainBundle.tileDataTex, gridMode));
  scene.add(waterBundle.group);

  // 3. Modular stylized Nordic props with subtle comic silhouette outlines
  const propsBundle = track(createWorldProps(field, patterns));
  scene.add(propsBundle.group);

  // 4. Terrain-conforming Selection & Hover Hex Rings
  const selectedRing = createConformingHexRing(0xf7c966, 0.94, 4);
  track(selectedRing.geometry);
  track(selectedRing.material);
  scene.add(selectedRing.mesh);

  const hoverRing = createConformingHexRing(0xd8ecff, 0.56, 3);
  track(hoverRing.geometry);
  track(hoverRing.material);
  scene.add(hoverRing.mesh);

  // 5. Stylized Path Preview Group
  const pathGroup = new THREE.Group();
  scene.add(pathGroup);
  const pathNodeGeom = track(new THREE.SphereGeometry(0.15, 8, 8));
  const pathNodeOutlineGeom = track(new THREE.SphereGeometry(0.185, 8, 8));
  const pathNodeMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xffd36b
    })
  );
  const pathOutlineMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x161b22,
      side: THREE.BackSide
    })
  );
  const pathLineMat = track(new THREE.LineBasicMaterial({ color: 0xffe08a }));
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
  const defaultTargetX = field.bounds.centerX;
  const defaultTargetZ = field.bounds.centerZ;
  const defaultDistance = 28;
  const defaultYaw = 0;
  const PITCH = 0.86;

  let targetX = defaultTargetX;
  let targetZ = defaultTargetZ;
  let distance = defaultDistance;
  let yaw = defaultYaw;

  const minDistance = 9;
  const maxDistance = 44;

  const clampCamera = (): void => {
    targetX = Math.max(field.bounds.minX - 2, Math.min(field.bounds.maxX + 2, targetX));
    targetZ = Math.max(field.bounds.minZ - 2, Math.min(field.bounds.maxZ + 2, targetZ));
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

  const applyGridMode = (nextMode: HexGridMode): void => {
    gridMode = nextMode;
    terrainBundle.setHexGridMode(nextMode);
    waterBundle.setHexGridMode(nextMode);
    callbacks.onGridModeChange?.(nextMode);
  };

  applyCamera();
  emitCameraChange();

  // Picking against continuous sculpted terrain + fjord water surface
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const pickTargets: THREE.Object3D[] = [terrainBundle.mesh, waterBundle.waterMesh];

  const pickTileAtClientPoint = (clientX: number, clientY: number): MapTile | null => {
    const rect = renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      return null;
    }
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObjects(pickTargets, false);
    if (hits.length > 0) {
      const hitPoint = hits[0]!.point;
      return field.pickTileFromWorldPoint(hitPoint.x, hitPoint.z);
    }
    return null;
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
  const dom = renderer.domElement;

  const panInViewSpace = (rightDelta: number, forwardDelta: number): void => {
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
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
        hoverRing.updateForCoord(null, field);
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
      hoverRing.updateForCoord(tile, field);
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
          selectedRing.updateForCoord(tile, field);
        }
        callbacks.onSelectHex?.(tile, isPathClick);
      } else if (!isPathClick) {
        selectedRing.updateForCoord(null, field);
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
    } else if (k === "g") {
      applyGridMode(cycleHexGridMode(gridMode));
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
  const startTime = lastTime;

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

    waterBundle.update((now - startTime) / 1000);
    renderer.render(scene, camera);
    frameId = requestAnimationFrame(renderLoop);
  };

  renderer.render(scene, camera);
  const initMs = Math.round((performance.now() - initStart) * 100) / 100;
  frameId = requestAnimationFrame(renderLoop);

  return {
    selectHex(coord: AxialCoord | null): void {
      selectedRing.updateForCoord(coord, field);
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
        const px = field.tileCenters[idx * 3]!;
        const py = Math.max(WATER_LEVEL + 0.12, field.tileCenters[idx * 3 + 1]! + 0.24);
        const pz = field.tileCenters[idx * 3 + 2]!;
        const p = new THREE.Vector3(px, py, pz);
        points.push(p);

        const marker = new THREE.Mesh(pathNodeGeom, pathNodeMat);
        marker.position.copy(p);
        marker.renderOrder = 6;
        pathGroup.add(marker);

        const markerOutline = new THREE.Mesh(pathNodeOutlineGeom, pathOutlineMat);
        markerOutline.position.copy(p);
        markerOutline.renderOrder = 5;
        pathGroup.add(markerOutline);
      }
      if (points.length >= 2) {
        activePathLineGeom = new THREE.BufferGeometry().setFromPoints(points);
        const line = new THREE.Line(activePathLineGeom, pathLineMat);
        line.renderOrder = 5;
        pathGroup.add(line);
      }
    },
    setHexGridMode(mode: HexGridMode): void {
      applyGridMode(mode);
    },
    getHexGridMode(): HexGridMode {
      return gridMode;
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
      targetX = field.tileCenters[idx * 3]!;
      targetZ = field.tileCenters[idx * 3 + 2]!;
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
    getRenderStats(): RenderStats {
      return {
        initMs,
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles
      };
    },
    getTileScreenPosition(coord: AxialCoord): { x: number; y: number } | null {
      const idx = hexMap.getTileIndex(coord.q, coord.r);
      if (idx === -1) return null;
      const v = new THREE.Vector3(
        field.tileCenters[idx * 3]!,
        Math.max(WATER_LEVEL, field.tileCenters[idx * 3 + 1]!),
        field.tileCenters[idx * 3 + 2]!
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
