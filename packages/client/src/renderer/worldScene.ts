import * as THREE from "three";
import {
  axialToWorld,
  type AxialCoord,
  type FactionId,
  type FactionVisibility,
  type HexMap,
  type MapTile,
  type ReachableTile,
  type Settlement,
  hexNeighbors,
  type Warband,
  worldToAxial
} from "@raventide/engine";
import {
  createTerrainField,
  cycleHexGridMode,
  HEX_RADIUS,
  raycastTerrain,
  WATER_LEVEL,
  type HexGridMode,
  type TerrainField
} from "./terrainMath";
import { createTerrainMesh } from "./terrainMesh";
import { cameraDistanceLimits, menuPanOffset } from "./cameraLimits";
import { createTerrainPatternSet } from "./terrainPatterns";
import { createRoads } from "./roads";
import { createSettlementOverlay } from "./settlementOverlay";
import type { KnownSite } from "../ui/villageView";
import { createVillageMarkers } from "./villageMarkers";
import { createMinimap } from "./minimap";
import { createWarbandRenderer } from "./warbandRenderer";
import { unitTokenScale } from "./warbandLayout";
import { createWaterAndRivers } from "./waterAndRivers";
import { createWorldProps } from "./worldProps";
import { createAtmosphere, pointScaleFor, seasonGrade } from "./atmosphere";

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
  onSelectHex?: (tile: MapTile | null, isPathClick: boolean, isRightClick?: boolean, isTouch?: boolean) => void;
  onKeyboardCursorChange?: (tile: MapTile | null) => void;
  onHoverHex?: (tile: MapTile | null) => void;
  onCameraChange?: (state: CameraViewState) => void;
  onGridModeChange?: (mode: HexGridMode) => void;
}

const START_VIEW_DISTANCE = 16;
const CURSOR_KEY_DIRECTIONS: Readonly<Record<string, "up" | "down" | "left" | "right">> = {
  arrowup: "up",
  arrowdown: "down",
  arrowleft: "left",
  arrowright: "right"
};
const RIGHT_PANEL_INSET_PX = 336;

export interface WorldSceneOptions extends WorldSceneCallbacks {
  initialGridMode?: HexGridMode;
  initialVisibility?: FactionVisibility | null;
  initialSeasonIndex?: number;
}

export interface WorldSceneHandle {
  selectHex(coord: AxialCoord | null): void;
  setTargetHighlight(coord: AxialCoord | null): void;
  getTargetHighlight(): AxialCoord | null;
  setPathPreview(path: readonly AxialCoord[]): void;
  setKeyboardCursor(coord: AxialCoord | null): void;
  getKeyboardCursor(): AxialCoord | null;
  setVisibility(visibility: FactionVisibility | null): void;
  syncWarbands(
    warbands: readonly Warband[],
    viewerFactionId: FactionId,
    visibility: FactionVisibility | null,
    selectedWarbandId: string | null
  ): void;
  setReachableTiles(tiles: readonly ReachableTile[], visibility: FactionVisibility | null): void;
  syncSettlements(settlements: readonly Settlement[], viewerFactionId: FactionId): void;
  syncVillages(sites: readonly KnownSite[], turn: number): void;
  animateWarbandMove(warbandId: string, path: readonly AxialCoord[]): void;
  getWarbandRenderState(warbandId: string): { coord: AxialCoord; animating: boolean } | null;
  setHexGridMode(mode: HexGridMode): void;
  setSeason(seasonIndex: number): void;
  getHexGridMode(): HexGridMode;
  panBy(dx: number, dz: number): void;
  zoomBy(delta: number): void;
  rotateBy(deltaYaw: number): void;
  resetView(): void;
  focusHex(coord: AxialCoord): void;
  focusStart(coord: AxialCoord): void;
  setMenuPan(active: boolean): void;
  getCameraState(): CameraViewState;
  getRenderStats(): RenderStats;
  getRoadSegmentCount(): number;
  getTileScreenPosition(coord: AxialCoord): { x: number; y: number } | null;
  dispose(): void;
}

/**
 * Creates a reusable terrain-conforming hex highlight ring (12 segments per hex,
 * 24 triangles) whose vertices conform dynamically to the sculpted terrain heightfield.
 */
function createConformingHexRing(
  color: number,
  opacity: number,
  renderOrder: number,
  radiusScale = 1
): {
  mesh: THREE.Mesh;
  geometry: THREE.BufferGeometry;
  material: THREE.MeshBasicMaterial;
  updateForCoord: (coord: AxialCoord | null, field: TerrainField, flattenUnexplored?: boolean) => void;
} {
  const segsPerSide = 2;
  const ringPoints = 6 * segsPerSide;
  const innerR = HEX_RADIUS * 0.8 * radiusScale;
  const outerR = HEX_RADIUS * 0.985 * radiusScale;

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

  const updateForCoord = (
    coord: AxialCoord | null,
    field: TerrainField,
    flattenUnexplored = false
  ): void => {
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
        const iy = flattenUnexplored
          ? 0.5
          : Math.max(WATER_LEVEL + 0.035, field.sampleHeight(ix, iz) + 0.055);

        const ox = center.x + dx * outerR;
        const oz = center.z + dz * outerR;
        const oy = flattenUnexplored
          ? 0.5
          : Math.max(WATER_LEVEL + 0.035, field.sampleHeight(ox, oz) + 0.055);

        posAttr.setXYZ(ptIdx * 2, ix, iy, iz);
        posAttr.setXYZ(ptIdx * 2 + 1, ox, oy, oz);
        ptIdx += 1;
      }
    }

    material.depthTest = !flattenUnexplored;
    posAttr.needsUpdate = true;
    geometry.computeBoundingSphere();
    mesh.visible = true;
  };

  return { mesh, geometry, material, updateForCoord };
}

export function isModalDialogOpen(): boolean {
  return document.getElementById("root")?.querySelector('[aria-modal="true"]') != null;
}

export function ownsActivationKeys(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    target.closest('button, a, select, summary, [contenteditable], [tabindex]:not([tabindex^="-"])') !== null
  );
}

export function mountWorldScene(
  container: HTMLElement,
  hexMap: HexMap,
  options: WorldSceneOptions = {}
): WorldSceneHandle {
  const initStart = performance.now();
  const disposables: Array<{ dispose(): void }> = [];
  const track = <T extends { dispose(): void }>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  let renderer: THREE.WebGLRenderer | null = null;
  let resizeObserver: ResizeObserver | null = null;
  let frameId = 0;
  let throttleTimerId = 0;
  let disposed = false;
  let contextLost = false;
  let removeListeners: (() => void) | null = null;
  let clearPathResources: (() => void) | null = null;

  const disposeAll = (): void => {
    if (disposed) {
      return;
    }
    disposed = true;
    if (throttleTimerId !== 0) {
      window.clearTimeout(throttleTimerId);
      throttleTimerId = 0;
    }
    if (frameId !== 0) {
      cancelAnimationFrame(frameId);
      frameId = 0;
    }
    removeListeners?.();
    removeListeners = null;
    resizeObserver?.disconnect();
    resizeObserver = null;
    clearPathResources?.();
    clearPathResources = null;
    for (const d of disposables) {
      d.dispose();
    }
    disposables.length = 0;
    if (renderer) {
      renderer.dispose();
      if (!contextLost) {
        renderer.forceContextLoss();
      }
      renderer.domElement.remove();
      renderer = null;
    }
  };

  try {
    let viewWidth = Math.max(1, container.clientWidth || window.innerWidth);
    let viewHeight = Math.max(1, container.clientHeight || window.innerHeight);

    const field = createTerrainField(hexMap, HEX_RADIUS);
    const spanX = field.bounds.maxX - field.bounds.minX;
    const spanZ = field.bounds.maxZ - field.bounds.minZ;
    const diag = Math.hypot(spanX, spanZ);
    const cameraFar = Math.max(240, Math.ceil(diag * 4.5));
    const fogDensity = 0.0085 * Math.min(1, 52 / Math.max(52, diag));

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x162738);
    scene.fog = new THREE.FogExp2(0x162738, fogDensity);

    const camera = new THREE.PerspectiveCamera(40, viewWidth / viewHeight, 0.2, cameraFar);

    const isHeadlessAutomation =
      typeof navigator !== "undefined" && navigator.webdriver === true;
    renderer = new THREE.WebGLRenderer({
      antialias: !isHeadlessAutomation,
      powerPreference: "default"
    });
    const gl = renderer.getContext();
    const debugExt = gl.getExtension("WEBGL_debug_renderer_info");
    const rendererInfo = `${String(
      debugExt ? gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL) : ""
    )} ${String(gl.getParameter(gl.RENDERER))}`;
    const isSoftwareWebGL =
      isHeadlessAutomation || /swiftshader|llvmpipe|software/i.test(rendererInfo);
    renderer.setPixelRatio(isSoftwareWebGL ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(viewWidth, viewHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.domElement.setAttribute("role", "img");
    renderer.domElement.setAttribute("aria-label", "Hex map of the realm");
    container.appendChild(renderer.domElement);

    // Nordic warm-sun + cool-sky lighting for Toon/Stylized props
    const hemi = new THREE.HemisphereLight(0xc4d4e2, 0x3a3328, 0.95);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffdfb0, 1.6);
    sun.position.set(22, 34, 17);
    scene.add(sun);

    const rim = new THREE.DirectionalLight(0x74a9d8, 0.42);
    rim.position.set(-22, 16, -20);
    scene.add(rim);

    let gridMode: HexGridMode = options.initialGridMode ?? "subtle";

    // 1. Build repeatable painterly patterns & stylized terrain mesh
    const patterns = track(createTerrainPatternSet());
    const terrainBundle = track(
      createTerrainMesh(field, patterns, gridMode, options.initialSeasonIndex ?? 0)
    );
    scene.add(terrainBundle.mesh);

    // 2. Stylized depth-tinted fjord water & organic carved rivers
    const waterBundle = track(
      createWaterAndRivers(field, terrainBundle.tileDataTex, terrainBundle.fogTex, gridMode)
    );
    scene.add(waterBundle.group);

    const roadsBundle = track(createRoads(field));
    scene.add(roadsBundle.mesh);

    // 3. Modular stylized Nordic props with subtle comic silhouette outlines
    const propsBundle = track(createWorldProps(field, patterns));
    scene.add(propsBundle.group);

    // 3b. Stylized 3D warbands, scouts, embarked longships & reachable hex overlay
    const warbandBundle = track(createWarbandRenderer(field, patterns));
    scene.add(warbandBundle.group);

    const settlementOverlay = track(createSettlementOverlay(field, container, patterns.toonGradient));
    scene.add(settlementOverlay.group);

    const villageMarkers = track(createVillageMarkers(field));
    scene.add(villageMarkers.group);

    const atmosphere = track(createAtmosphere(field));
    scene.add(atmosphere.group);

    const applySeason = (seasonIndex: number): void => {
      const grade = seasonGrade(seasonIndex);
      terrainBundle.setSeason(seasonIndex);
      terrainBundle.setSeasonLight(grade.sun, grade.sky, grade.ground);
      atmosphere.setSeason(seasonIndex);
      sun.color.setHex(grade.sun);
      hemi.color.setHex(grade.sky);
      hemi.groundColor.setHex(grade.ground);
      renderer!.toneMappingExposure = grade.exposure;
    };
    applySeason(options.initialSeasonIndex ?? 0);

    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const updatePointScale = (viewHeight: number): void => {
      atmosphere.setPointScale(pointScaleFor(viewHeight, renderer!.getPixelRatio(), camera.fov));
    };
    updatePointScale(viewHeight);
    warbandBundle.setTokenScale(unitTokenScale(viewWidth));
    let menuPan = false;
    let menuPanOrigin: { x: number; z: number; startedAt: number } | null = null;

    let minimapSettlements: readonly Settlement[] = [];
    let minimapSites: readonly KnownSite[] = [];
    let minimapViewer: FactionId | null = null;
    const minimap = track(
      createMinimap(field, container, (x, z) => {
        targetX = x;
        targetZ = z;
        applyCamera();
        emitCameraChange();
        wakeRenderLoop();
      })
    );

    let currentVisibilityTiers: Uint8Array | null = options.initialVisibility
      ? options.initialVisibility.tiers
      : null;
    if (currentVisibilityTiers !== null) {
      terrainBundle.updateVisibility(currentVisibilityTiers);
      waterBundle.setFogEnabled(true);
      propsBundle.updateVisibility(currentVisibilityTiers);
      roadsBundle.updateVisibility(currentVisibilityTiers);
    }

    minimap.update(minimapSettlements, currentVisibilityTiers, minimapSites, minimapViewer);

    let currentSelectedCoord: AxialCoord | null = null;
    let currentHoveredCoord: AxialCoord | null = null;

    const isCoordUnexplored = (coord: AxialCoord | null): boolean => {
      if (!coord || currentVisibilityTiers === null) return false;
      const idx = hexMap.getTileIndex(coord.q, coord.r);
      return idx === -1 || (currentVisibilityTiers[idx] ?? 0) === 0;
    };

    // 4. Terrain-conforming Selection & Hover Hex Rings
    const selectedRing = createConformingHexRing(0xf7c966, 0.94, 4);
    track(selectedRing.geometry);
    track(selectedRing.material);
    scene.add(selectedRing.mesh);

    const hoverRing = createConformingHexRing(0xd8ecff, 0.56, 3);
    track(hoverRing.geometry);
    track(hoverRing.material);
    scene.add(hoverRing.mesh);

    const cursorOutline = createConformingHexRing(0x05090f, 0.9, 4, 1.14);
    track(cursorOutline.geometry);
    track(cursorOutline.material);
    scene.add(cursorOutline.mesh);
    const cursorRing = createConformingHexRing(0x7fd3ff, 0.95, 5);
    track(cursorRing.geometry);
    track(cursorRing.material);
    scene.add(cursorRing.mesh);
    let keyboardCursor: AxialCoord | null = null;
    const targetRing = createConformingHexRing(0xff5a36, 0.95, 6, 1.1);
    track(targetRing.geometry);
    track(targetRing.material);
    scene.add(targetRing.mesh);
    let targetHighlight: AxialCoord | null = null;
    const setKeyboardCursorState = (coord: AxialCoord | null): void => {
      keyboardCursor = coord ? { q: coord.q, r: coord.r } : null;
      cursorOutline.updateForCoord(keyboardCursor, field, isCoordUnexplored(keyboardCursor));
      cursorRing.updateForCoord(keyboardCursor, field, isCoordUnexplored(keyboardCursor));
      if (keyboardCursor) options.onKeyboardCursorChange?.(hexMap.getTile(keyboardCursor) ?? null);
      wakeRenderLoop();
    };
    const stepKeyboardCursor = (direction: "up" | "down" | "left" | "right"): void => {
      if (keyboardCursor === null) return;
      const from = hexMap.getTileIndex(keyboardCursor.q, keyboardCursor.r);
      if (from === -1) return;
      const fromX = field.tileCenters[from * 3]!;
      const fromZ = field.tileCenters[from * 3 + 2]!;
      const dirX = direction === "left" ? -1 : direction === "right" ? 1 : 0;
      const dirZ = direction === "up" ? -1 : direction === "down" ? 1 : 0;
      let best: AxialCoord | null = null;
      let bestScore = 0.35;
      for (const n of hexNeighbors(keyboardCursor)) {
        const idx = hexMap.getTileIndex(n.q, n.r);
        if (idx === -1) continue;
        const dx = field.tileCenters[idx * 3]! - fromX;
        const dz = field.tileCenters[idx * 3 + 2]! - fromZ;
        const length = Math.hypot(dx, dz);
        if (length === 0) continue;
        const score = (dx * dirX + dz * dirZ) / length;
        if (score > bestScore) {
          bestScore = score;
          best = n;
        }
      }
      if (best) {
        setKeyboardCursorState(best);
        options.onHoverHex?.(hexMap.getTile(best) ?? null);
      }
    };

    // 5. Stylized Path Preview Group (3 draw calls total: instanced nodes, instanced outlines, line)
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
    const pathDummy = new THREE.Object3D();

    let pathCapacity = 64;
    let pathNodesMesh = new THREE.InstancedMesh(pathNodeGeom, pathNodeMat, pathCapacity);
    pathNodesMesh.count = 0;
    pathNodesMesh.visible = false;
    pathNodesMesh.renderOrder = 6;

    let pathOutlinesMesh = new THREE.InstancedMesh(
      pathNodeOutlineGeom,
      pathOutlineMat,
      pathCapacity
    );
    pathOutlinesMesh.count = 0;
    pathOutlinesMesh.visible = false;
    pathOutlinesMesh.renderOrder = 5;

    pathGroup.add(pathOutlinesMesh, pathNodesMesh);

    let activePathLineGeom: THREE.BufferGeometry | null = null;
    let activePathLine: THREE.Line | null = null;

    const ensurePathCapacity = (needed: number): void => {
      if (needed <= pathCapacity) return;
      pathGroup.remove(pathNodesMesh, pathOutlinesMesh);
      pathNodesMesh.dispose();
      pathOutlinesMesh.dispose();

      pathCapacity = Math.max(pathCapacity * 2, needed);
      pathNodesMesh = new THREE.InstancedMesh(pathNodeGeom, pathNodeMat, pathCapacity);
      pathNodesMesh.count = 0;
      pathNodesMesh.visible = false;
      pathNodesMesh.renderOrder = 6;

      pathOutlinesMesh = new THREE.InstancedMesh(
        pathNodeOutlineGeom,
        pathOutlineMat,
        pathCapacity
      );
      pathOutlinesMesh.count = 0;
      pathOutlinesMesh.visible = false;
      pathOutlinesMesh.renderOrder = 5;

      pathGroup.add(pathOutlinesMesh, pathNodesMesh);
    };

    const clearPathVisuals = (): void => {
      pathNodesMesh.count = 0;
      pathNodesMesh.visible = false;
      pathOutlinesMesh.count = 0;
      pathOutlinesMesh.visible = false;
      if (activePathLine) {
        pathGroup.remove(activePathLine);
        activePathLine = null;
      }
      if (activePathLineGeom) {
        activePathLineGeom.dispose();
        activePathLineGeom = null;
      }
    };

    clearPathResources = (): void => {
      clearPathVisuals();
      pathGroup.remove(pathNodesMesh, pathOutlinesMesh);
      pathNodesMesh.dispose();
      pathOutlinesMesh.dispose();
    };

    // Isometric Camera Controller State
    const defaultDistance = 28;
    const defaultYaw = 0;
    const PITCH = 0.86;
    const LEFT_PANEL_INSET_PX = 344;
    const worldPerPixelAt = (dist: number): number => (2 * dist * Math.tan((20 * Math.PI) / 180)) / viewHeight;
    const panelShift = (LEFT_PANEL_INSET_PX / 2) * worldPerPixelAt(defaultDistance);
    const defaultTargetX = field.bounds.centerX - Math.cos(defaultYaw) * panelShift;
    const defaultTargetZ = field.bounds.centerZ + Math.sin(defaultYaw) * panelShift;

    let targetX = defaultTargetX;
    let targetZ = defaultTargetZ;
    let distance = defaultDistance;
    let yaw = defaultYaw;

    const { min: minDistance, max: maxDistance } = cameraDistanceLimits(diag);

    const clampCamera = (): void => {
      targetX = Math.max(field.bounds.minX - 2, Math.min(field.bounds.maxX + 2, targetX));
      targetZ = Math.max(field.bounds.minZ - 2, Math.min(field.bounds.maxZ + 2, targetZ));
      distance = Math.max(minDistance, Math.min(maxDistance, distance));
    };

    const focusTile = (coord: AxialCoord): void => {
      const idx = hexMap.getTileIndex(coord.q, coord.r);
      if (idx === -1) return;
      const panelShift = ((LEFT_PANEL_INSET_PX - RIGHT_PANEL_INSET_PX) / 2) * worldPerPixelAt(distance);
      menuPanOrigin = null;
      targetX = field.tileCenters[idx * 3]! - Math.cos(yaw) * panelShift;
      targetZ = field.tileCenters[idx * 3 + 2]! + Math.sin(yaw) * panelShift;
      applyCamera();
      emitCameraChange();
    };

    const cornerVec = new THREE.Vector3();
    const cornerBuf: Array<{ x: number; z: number }> = [
      { x: 0, z: 0 },
      { x: 0, z: 0 },
      { x: 0, z: 0 },
      { x: 0, z: 0 }
    ];
    const NDC_CORNERS: readonly (readonly [number, number])[] = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1]
    ];
    const viewportGroundCorners = (): Array<{ x: number; z: number }> => {
      for (let i = 0; i < 4; i++) {
        const [ndcX, ndcY] = NDC_CORNERS[i]!;
        cornerVec.set(ndcX, ndcY, 0.5).unproject(camera).sub(camera.position);
        if (cornerVec.y >= 0) return [];
        const t = (0.4 - camera.position.y) / cornerVec.y;
        const out = cornerBuf[i]!;
        out.x = camera.position.x + cornerVec.x * t;
        out.z = camera.position.z + cornerVec.z * t;
      }
      return cornerBuf;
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
      minimap.setViewport(viewportGroundCorners());
    };

    const emitCameraChange = (): void => {
      options.onCameraChange?.({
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
      options.onGridModeChange?.(nextMode);
    };

    applyCamera();
    emitCameraChange();

    // Fast analytical heightfield + water picking alongside instanced mountain peak picking
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const dom = renderer.domElement;

    const pickTileAtClientPoint = (clientX: number, clientY: number): MapTile | null => {
      const rect = dom.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) {
        return null;
      }
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);

      const terrainHit = raycastTerrain(raycaster.ray.origin, raycaster.ray.direction, field);
      let bestDist = terrainHit ? terrainHit.distance : Infinity;
      let pickedTile: MapTile | null = terrainHit
        ? field.pickTileFromWorldPoint(terrainHit.x, terrainHit.z)
        : null;

      if (propsBundle.pickablePeakMesh) {
        const peakHits = raycaster.intersectObject(propsBundle.pickablePeakMesh, false);
        if (peakHits.length > 0) {
          const peakHit = peakHits[0]!;
          if (peakHit.instanceId !== undefined && peakHit.distance < bestDist) {
            const tileIdx = propsBundle.peakTileIndices[peakHit.instanceId];
            if (
              tileIdx !== undefined &&
              tileIdx >= 0 &&
              (currentVisibilityTiers === null || (currentVisibilityTiers[tileIdx] ?? 0) > 0)
            ) {
              bestDist = peakHit.distance;
              pickedTile = hexMap.tiles[tileIdx] ?? pickedTile;
            }
          }
        }
      }

      return pickedTile;
    };

    // Pointer & Keyboard Controls
    let activePointerId: number | null = null;
    let pointerDown = false;
    let pointerButton = 0;
    let dragStartX = 0;
    let dragStartY = 0;
    let lastPointerX = 0;
    let lastPointerY = 0;
    let dragged = false;
    let lastHoveredKey = "";
    let hoverFrameId: number | null = null;
    let pendingHoverX = 0;
    let pendingHoverY = 0;
    const touchPoints = new Map<number, { x: number; y: number }>();
    let pinch: { distance: number; angle: number; midX: number; cameraDistance: number; yaw: number } | null = null;
    let longPressTimer: ReturnType<typeof setTimeout> | null = null;
    const LONG_PRESS_MS = 500;

    const flushHoverPick = (): void => {
      hoverFrameId = null;
      const tile = pickTileAtClientPoint(pendingHoverX, pendingHoverY);
      const key = tile ? `${tile.q},${tile.r}` : "";
      if (key !== lastHoveredKey) {
        lastHoveredKey = key;
        currentHoveredCoord = tile ? { q: tile.q, r: tile.r } : null;
        hoverRing.updateForCoord(currentHoveredCoord, field, isCoordUnexplored(currentHoveredCoord));
        options.onHoverHex?.(tile);
      }
    };

    const cancelHoverPick = (): void => {
      if (hoverFrameId !== null) {
        cancelAnimationFrame(hoverFrameId);
        hoverFrameId = null;
      }
    };

    const keysHeld = new Set<string>();

    const panInViewSpace = (rightDelta: number, forwardDelta: number): void => {
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      targetX += rightDelta * cosY - forwardDelta * sinY;
      targetZ += -rightDelta * sinY - forwardDelta * cosY;
      applyCamera();
      emitCameraChange();
    };

    const pinchGeometry = (): { distance: number; angle: number; midX: number } => {
      const [a, b] = Array.from(touchPoints.values());
      return {
        distance: Math.hypot(b!.x - a!.x, b!.y - a!.y),
        angle: Math.atan2(b!.y - a!.y, b!.x - a!.x),
        midX: (a!.x + b!.x) / 2
      };
    };

    const cancelLongPress = (): void => {
      if (longPressTimer !== null) {
        clearTimeout(longPressTimer);
        longPressTimer = null;
      }
    };

    const onPointerDown = (ev: PointerEvent): void => {
      if (ev.pointerType === "touch") {
        touchPoints.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
        if (touchPoints.size === 2) {
          cancelLongPress();
          pinch = { ...pinchGeometry(), cameraDistance: distance, yaw };
          pointerDown = false;
          activePointerId = null;
          dragged = true;
          return;
        }
        if (touchPoints.size > 2 || pinch !== null) {
          return;
        }
      }
      if (activePointerId !== null) {
        return;
      }
      activePointerId = ev.pointerId;
      pointerDown = true;
      pointerButton = ev.button;
      dragStartX = ev.clientX;
      dragStartY = ev.clientY;
      lastPointerX = ev.clientX;
      lastPointerY = ev.clientY;
      dragged = false;
      if (ev.pointerType === "touch") {
        cancelLongPress();
        longPressTimer = setTimeout(() => {
          longPressTimer = null;
          const tile = pickTileAtClientPoint(dragStartX, dragStartY);
          if (!pointerDown || dragged || !tile) return;
          dragged = true;
          currentSelectedCoord = { q: tile.q, r: tile.r };
          selectedRing.updateForCoord(currentSelectedCoord, field, isCoordUnexplored(currentSelectedCoord));
          options.onSelectHex?.(tile, false, false, true);
        }, LONG_PRESS_MS);
      }
    };

    const onPointerMove = (ev: PointerEvent): void => {
      if (pinch !== null && touchPoints.has(ev.pointerId)) {
        touchPoints.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
        const geometry = pinchGeometry();
        distance = pinch.cameraDistance * (pinch.distance / Math.max(1, geometry.distance));
        yaw = pinch.yaw - (geometry.angle - pinch.angle) - ((geometry.midX - pinch.midX) * 0.008);
        applyCamera();
        emitCameraChange();
        wakeRenderLoop();
        return;
      }
      if (pointerDown && ev.pointerId !== activePointerId) {
        return;
      }
      if (pointerDown && ev.buttons === 0) {
        pointerDown = false;
        activePointerId = null;
        dragged = false;
      }
      if (!pointerDown && ev.target !== dom) {
        cancelHoverPick();
        if (lastHoveredKey !== "") {
          lastHoveredKey = "";
          currentHoveredCoord = null;
          hoverRing.updateForCoord(null, field);
          options.onHoverHex?.(null);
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
          cancelLongPress();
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

      pendingHoverX = ev.clientX;
      pendingHoverY = ev.clientY;
      if (hoverFrameId === null) {
        hoverFrameId = requestAnimationFrame(flushHoverPick);
      }
    };

    const onPointerUp = (ev: PointerEvent): void => {
      if (ev.pointerType === "touch") {
        touchPoints.delete(ev.pointerId);
        cancelLongPress();
        if (pinch !== null) {
          if (touchPoints.size === 0) pinch = null;
          return;
        }
      }
      if (!pointerDown || ev.pointerId !== activePointerId) return;
      const wasDragged = dragged;
      const btn = pointerButton;
      activePointerId = null;
      pointerDown = false;
      dragged = false;

      if (!wasDragged && (btn === 0 || btn === 2)) {
        const tile = pickTileAtClientPoint(ev.clientX, ev.clientY);
        const isRightClick = btn === 2;
        const isPathClick = isRightClick || ev.shiftKey;
        if (tile) {
          if (!isPathClick) {
            currentSelectedCoord = { q: tile.q, r: tile.r };
            selectedRing.updateForCoord(
              currentSelectedCoord,
              field,
              isCoordUnexplored(currentSelectedCoord)
            );
          }
          options.onSelectHex?.(tile, isPathClick, isRightClick, ev.pointerType === "touch");
        } else if (!isPathClick) {
          currentSelectedCoord = null;
          selectedRing.updateForCoord(null, field);
          options.onSelectHex?.(null, false, false);
        }
      }
    };

    const onWheel = (ev: WheelEvent): void => {
      ev.preventDefault();
      distance += Math.sign(ev.deltaY) * 2.2;
      applyCamera();
      emitCameraChange();
      wakeRenderLoop();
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
      if (isModalDialogOpen()) {
        return;
      }
      const k = ev.key.toLowerCase();
      if ((k === "enter" || k === " ") && ownsActivationKeys(ev.target)) {
        return;
      }
      const cursorDirection = CURSOR_KEY_DIRECTIONS[k];
      if (keyboardCursor !== null && cursorDirection !== undefined) {
        ev.preventDefault();
        if (ownsActivationKeys(ev.target)) (ev.target as HTMLElement).blur();
        stepKeyboardCursor(cursorDirection);
        wakeRenderLoop();
      } else if (keyboardCursor !== null && k === "enter") {
        ev.preventDefault();
        const tile = hexMap.getTile(keyboardCursor);
        if (tile) options.onSelectHex?.(tile, true, false);
      } else if (keyboardCursor !== null && k === "escape") {
        ev.preventDefault();
        setKeyboardCursorState(null);
      } else if (["w", "a", "s", "d", "q", "e", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) {
        if (!ev.repeat) {
          const step = distance * 0.12;
          if (k === "a" || k === "arrowleft") panInViewSpace(-step, 0);
          else if (k === "d" || k === "arrowright") panInViewSpace(step, 0);
          else if (k === "w" || k === "arrowup") panInViewSpace(0, step);
          else if (k === "s" || k === "arrowdown") panInViewSpace(0, -step);
        }
        keysHeld.add(k);
        wakeRenderLoop();
      } else if (k === "+" || k === "=") {
        distance -= 2.5;
        applyCamera();
        emitCameraChange();
        wakeRenderLoop();
      } else if (k === "-" || k === "_") {
        distance += 2.5;
        applyCamera();
        emitCameraChange();
        wakeRenderLoop();
      } else if (k === "g") {
        if (!ev.repeat) {
          applyGridMode(cycleHexGridMode(gridMode));
          wakeRenderLoop();
        }
      }
    };

    const onKeyUp = (ev: KeyboardEvent): void => {
      keysHeld.delete(ev.key.toLowerCase());
    };

    const onInteractionReset = (): void => {
      keysHeld.clear();
      activePointerId = null;
      pointerDown = false;
      dragged = false;
      touchPoints.clear();
      pinch = null;
      cancelLongPress();
    };

    const onResize = (): void => {
      if (!renderer || disposed || contextLost) return;
      const w = Math.max(1, container.clientWidth || window.innerWidth);
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      viewWidth = w;
      viewHeight = h;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(isSoftwareWebGL ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.setSize(w, h);
      updatePointScale(h);
      warbandBundle.setTokenScale(unitTokenScale(w));
      wakeRenderLoop();
    };

    let minimapDirty = false;
    const flushMinimapIfDirty = (): void => {
      if (!minimapDirty) return;
      minimapDirty = false;
      minimap.update(minimapSettlements, currentVisibilityTiers, minimapSites, minimapViewer);
    };
    const scheduleMinimapUpdate = (): void => {
      minimapDirty = true;
      wakeRenderLoop();
    };

    let lastTime = performance.now();
    const startTime = lastTime;

    const wakeRenderLoop = (): void => {
      if (disposed || contextLost || document.hidden) return;
      if (throttleTimerId !== 0) {
        window.clearTimeout(throttleTimerId);
        throttleTimerId = 0;
      }
      if (frameId === 0) {
        lastTime = performance.now();
        frameId = requestAnimationFrame(renderLoop);
      }
    };

    const renderLoop = (now: number): void => {
      if (disposed || contextLost || !renderer || document.hidden) {
        frameId = 0;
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

      const elapsed = (now - startTime) / 1000;
      const still = reducedMotion?.matches ?? false;
      if (menuPan && !still) {
        menuPanOrigin ??= { x: targetX, z: targetZ, startedAt: elapsed };
        const offset = menuPanOffset(elapsed - menuPanOrigin.startedAt);
        targetX = menuPanOrigin.x + offset.x;
        targetZ = menuPanOrigin.z + offset.z;
        applyCamera();
      }
      waterBundle.update(elapsed, still);
      warbandBundle.update(elapsed, still);
      atmosphere.update(elapsed, targetX, targetZ, still, camera.position.x, camera.position.z);
      flushMinimapIfDirty();
      renderer.render(scene, camera);
      settlementOverlay.updateLabels(camera, viewWidth, viewHeight);
      frameId = 0;
      if (disposed || contextLost || document.hidden) {
        return;
      }
      if (isSoftwareWebGL && keysHeld.size === 0 && !warbandBundle.isAnimating()) {
        // Yield main-thread headroom on CPU software WebGL (e.g. headless CI SwiftShader)
        throttleTimerId = window.setTimeout(() => {
          throttleTimerId = 0;
          if (!disposed && !contextLost && !document.hidden) {
            frameId = requestAnimationFrame(renderLoop);
          }
        }, 300);
      } else {
        frameId = requestAnimationFrame(renderLoop);
      }
    };

    const onVisibilityChange = (): void => {
      if (document.hidden) {
        onInteractionReset();
        if (throttleTimerId !== 0) {
          window.clearTimeout(throttleTimerId);
          throttleTimerId = 0;
        }
        if (frameId !== 0) {
          cancelAnimationFrame(frameId);
          frameId = 0;
        }
      } else {
        wakeRenderLoop();
      }
    };

    const onContextLost = (ev: Event): void => {
      ev.preventDefault();
      contextLost = true;
      if (throttleTimerId !== 0) {
        window.clearTimeout(throttleTimerId);
        throttleTimerId = 0;
      }
      if (frameId !== 0) {
        cancelAnimationFrame(frameId);
        frameId = 0;
      }
    };

    const onContextRestored = (): void => {
      contextLost = false;
      onResize();
      wakeRenderLoop();
    };

    dom.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onInteractionReset);
    window.addEventListener("blur", onInteractionReset);
    dom.addEventListener("wheel", onWheel, { passive: false });
    dom.addEventListener("contextmenu", onContextMenu);
    dom.addEventListener("webglcontextlost", onContextLost);
    dom.addEventListener("webglcontextrestored", onContextRestored);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("resize", onResize);

    removeListeners = (): void => {
      cancelHoverPick();
      cancelLongPress();
      dom.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onInteractionReset);
      window.removeEventListener("blur", onInteractionReset);
      dom.removeEventListener("wheel", onWheel);
      dom.removeEventListener("contextmenu", onContextMenu);
      dom.removeEventListener("webglcontextlost", onContextLost);
      dom.removeEventListener("webglcontextrestored", onContextRestored);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("resize", onResize);
    };

    resizeObserver =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => onResize()) : null;
    resizeObserver?.observe(container);

    renderer.render(scene, camera);
    const initMs = Math.round((performance.now() - initStart) * 100) / 100;
    if (!document.hidden) {
      frameId = requestAnimationFrame(renderLoop);
    }

    const activeRenderer = renderer;

    return {
      selectHex(coord: AxialCoord | null): void {
        currentSelectedCoord = coord ? { q: coord.q, r: coord.r } : null;
        selectedRing.updateForCoord(
          currentSelectedCoord,
          field,
          isCoordUnexplored(currentSelectedCoord)
        );
      },
      setKeyboardCursor(coord: AxialCoord | null): void {
        setKeyboardCursorState(coord);
      },
      getKeyboardCursor(): AxialCoord | null {
        return keyboardCursor ? { q: keyboardCursor.q, r: keyboardCursor.r } : null;
      },
      setTargetHighlight(coord: AxialCoord | null): void {
        targetHighlight = coord ? { q: coord.q, r: coord.r } : null;
        targetRing.updateForCoord(targetHighlight, field, isCoordUnexplored(targetHighlight));
        wakeRenderLoop();
      },
      getTargetHighlight(): AxialCoord | null {
        return targetHighlight;
      },
      setPathPreview(path: readonly AxialCoord[]): void {
        if (disposed) return;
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
          points.push(new THREE.Vector3(px, py, pz));
        }

        if (points.length >= 2) {
          ensurePathCapacity(points.length);
          pathDummy.rotation.set(0, 0, 0);
          pathDummy.scale.set(1, 1, 1);
          for (let i = 0; i < points.length; i++) {
            pathDummy.position.copy(points[i]!);
            pathDummy.updateMatrix();
            pathNodesMesh.setMatrixAt(i, pathDummy.matrix);
            pathOutlinesMesh.setMatrixAt(i, pathDummy.matrix);
          }
          pathNodesMesh.count = points.length;
          pathNodesMesh.visible = true;
          pathNodesMesh.instanceMatrix.needsUpdate = true;
          pathNodesMesh.computeBoundingSphere();

          pathOutlinesMesh.count = points.length;
          pathOutlinesMesh.visible = true;
          pathOutlinesMesh.instanceMatrix.needsUpdate = true;
          pathOutlinesMesh.computeBoundingSphere();

          activePathLineGeom = new THREE.BufferGeometry().setFromPoints(points);
          activePathLine = new THREE.Line(activePathLineGeom, pathLineMat);
          activePathLine.renderOrder = 5;
          pathGroup.add(activePathLine);
        }
      },
      setVisibility(visibility: FactionVisibility | null): void {
        if (disposed) return;
        const tiers = visibility ? visibility.tiers : null;
        currentVisibilityTiers = tiers;
        terrainBundle.updateVisibility(tiers);
        waterBundle.setFogEnabled(tiers !== null);
        propsBundle.updateVisibility(tiers);
        roadsBundle.updateVisibility(tiers);
        settlementOverlay.setVisibility(tiers);
        villageMarkers.setVisibility(tiers);
        atmosphere.setVisibility(tiers);
        scheduleMinimapUpdate();
        selectedRing.updateForCoord(
          currentSelectedCoord,
          field,
          isCoordUnexplored(currentSelectedCoord)
        );
        hoverRing.updateForCoord(
          currentHoveredCoord,
          field,
          isCoordUnexplored(currentHoveredCoord)
        );
        cursorOutline.updateForCoord(
          keyboardCursor,
          field,
          isCoordUnexplored(keyboardCursor)
        );
        cursorRing.updateForCoord(
          keyboardCursor,
          field,
          isCoordUnexplored(keyboardCursor)
        );
        targetRing.updateForCoord(
          targetHighlight,
          field,
          isCoordUnexplored(targetHighlight)
        );
      },
      syncWarbands(
        warbands: readonly Warband[],
        viewerFactionId: FactionId,
        visibility: FactionVisibility | null,
        selectedWarbandId: string | null
      ): void {
        if (disposed) return;
        warbandBundle.syncWarbands(warbands, viewerFactionId, visibility, selectedWarbandId);
      },
      setReachableTiles(tiles: readonly ReachableTile[], visibility: FactionVisibility | null): void {
        if (disposed) return;
        warbandBundle.setReachableTiles(tiles, visibility);
      },
      syncSettlements(settlements: readonly Settlement[], viewerFactionId: FactionId): void {
        if (disposed) return;
        settlementOverlay.sync(settlements, viewerFactionId, currentVisibilityTiers);
        atmosphere.sync(settlements, viewerFactionId, currentVisibilityTiers);
        minimapSettlements = settlements;
        minimapViewer = viewerFactionId;
        scheduleMinimapUpdate();
      },
      syncVillages(sites: readonly KnownSite[], turn: number): void {
        if (disposed) return;
        villageMarkers.sync(sites, turn);
        minimapSites = sites;
        scheduleMinimapUpdate();
      },
      animateWarbandMove(warbandId: string, path: readonly AxialCoord[]): void {
        if (disposed) return;
        if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
        warbandBundle.animateMove(warbandId, path);
        wakeRenderLoop();
      },
      getWarbandRenderState(warbandId: string): { coord: AxialCoord; animating: boolean } | null {
        const pos = warbandBundle.getRenderedPosition(warbandId);
        if (!pos) return null;
        return {
          coord: worldToAxial(pos.x, pos.z, field.hexRadius),
          animating: warbandBundle.isAnimating()
        };
      },
      setHexGridMode(mode: HexGridMode): void {
        applyGridMode(mode);
      },
      setSeason(seasonIndex: number): void {
        if (disposed) return;
        applySeason(seasonIndex);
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
        menuPanOrigin = null;
        targetX = defaultTargetX;
        targetZ = defaultTargetZ;
        distance = defaultDistance;
        yaw = defaultYaw;
        applyCamera();
        emitCameraChange();
      },
      focusHex(coord: AxialCoord): void {
        focusTile(coord);
      },
      focusStart(coord: AxialCoord): void {
        distance = START_VIEW_DISTANCE;
        focusTile(coord);
      },
      setMenuPan(active: boolean): void {
        menuPan = active;
        if (!active && menuPanOrigin) {
          targetX = menuPanOrigin.x;
          targetZ = menuPanOrigin.z;
          menuPanOrigin = null;
          applyCamera();
        }
        wakeRenderLoop();
      },
      getCameraState(): CameraViewState {
        return {
          targetX: Math.round(targetX * 100) / 100,
          targetZ: Math.round(targetZ * 100) / 100,
          distance: Math.round(distance * 100) / 100,
          yaw: Math.round(yaw * 1000) / 1000
        };
      },
      getRoadSegmentCount(): number {
        return roadsBundle.getDrawnSegmentCount();
      },
      getRenderStats(): RenderStats {
        return {
          initMs,
          drawCalls: activeRenderer.info.render.calls,
          triangles: activeRenderer.info.render.triangles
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
        const rect = dom.getBoundingClientRect();
        return {
          x: rect.left + ((v.x + 1) / 2) * rect.width,
          y: rect.top + ((-v.y + 1) / 2) * rect.height
        };
      },
      dispose(): void {
        disposeAll();
      }
    };
  } catch (err) {
    disposeAll();
    throw err;
  }
}
