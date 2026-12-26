import * as THREE from "three";
import type { FactionId, Settlement } from "@raventide/engine";
import { WATER_LEVEL, type TerrainField } from "./terrainMath";
import { seatsVisibleTo } from "./territory";

export const MAX_SMOKE_SOURCES = 48;
export const SMOKE_PUFFS = 6;
export const SNOW_FLAKES = 500;
const BIRD_COUNT = 7;
const BIRD_CYCLE_SECONDS = 40;
const BIRD_FLIGHT_SECONDS = 18;
const SNOW_BOX = 28;
const SNOW_HEIGHT = 9;
const SMOKE_BASE_LIFT = 0.55;
const SMOKE_RESORT_DISTANCE = 1;
const WINTER = 3;
const SNOW_SIZE = 0.055;
const SNOW_MAX_SIZE_SHARE = 0.025;
const SMOKE_MAX_SIZE_SHARE = 0.1;
const NEAR_FADE_START = 1.2;
const NEAR_FADE_END = 2.2;
export const BIRD_ALTITUDE = 4.6;
const BIRD_ALTITUDE_PER_CAMERA_HEIGHT = 0.4;
const BIRD_FULL_SCALE_HEIGHT = 14;
const BIRD_MIN_SCALE = 0.5;
const BIRD_FADE_SECONDS = 2;
export const BIRD_WING_SPAN = 0.48;

export function pointScaleFor(viewHeight: number, pixelRatio: number, fovDegrees: number): number {
  return (viewHeight * pixelRatio) / (2 * Math.tan((fovDegrees * Math.PI) / 360));
}

export function snowPointSize(pointScale: number, depth: number): number {
  return Math.min(pointScale * SNOW_MAX_SIZE_SHARE, Math.max(1.5, (SNOW_SIZE * pointScale) / depth));
}

export function nearFade(depth: number): number {
  return THREE.MathUtils.smoothstep(depth, NEAR_FADE_START, NEAR_FADE_END);
}

export function birdFlight(cameraHeight: number): { altitude: number; scale: number } {
  return {
    altitude: Math.min(BIRD_ALTITUDE, cameraHeight * BIRD_ALTITUDE_PER_CAMERA_HEIGHT),
    scale: THREE.MathUtils.clamp(cameraHeight / BIRD_FULL_SCALE_HEIGHT, BIRD_MIN_SCALE, 1)
  };
}

export function birdFade(elapsedSeconds: number): number {
  const t = elapsedSeconds % BIRD_CYCLE_SECONDS;
  return (
    THREE.MathUtils.smoothstep(t, 0, BIRD_FADE_SECONDS) *
    (1 - THREE.MathUtils.smoothstep(t, BIRD_FLIGHT_SECONDS - BIRD_FADE_SECONDS, BIRD_FLIGHT_SECONDS))
  );
}

const NEAR_FADE_GLSL = `smoothstep(${NEAR_FADE_START.toFixed(2)}, ${NEAR_FADE_END.toFixed(2)}, -mv.z)`;

export interface SeasonGrade {
  readonly sun: number;
  readonly sky: number;
  readonly ground: number;
  readonly exposure: number;
}

const SEASON_GRADES: readonly SeasonGrade[] = [
  { sun: 0xffe0b0, sky: 0xaecbd8, ground: 0x3a3a2e, exposure: 1.1 },
  { sun: 0xffd994, sky: 0xa9c3d8, ground: 0x40372a, exposure: 1.14 },
  { sun: 0xffbe80, sky: 0xb4b4c4, ground: 0x44301f, exposure: 1.06 },
  { sun: 0xdce6ff, sky: 0xb4c8e8, ground: 0x383c48, exposure: 1.04 }
];

export function seasonGrade(seasonIndex: number): SeasonGrade {
  return SEASON_GRADES[Math.max(0, Math.min(SEASON_GRADES.length - 1, seasonIndex))]!;
}

export interface AtmosphereBundle {
  readonly group: THREE.Group;
  sync(settlements: readonly Settlement[], viewerFactionId: FactionId, visibilityTiers: Uint8Array | null): void;
  setVisibility(visibilityTiers: Uint8Array | null): void;
  setSeason(seasonIndex: number): void;
  setPointScale(pixels: number): void;
  update(
    elapsedSeconds: number,
    targetX: number,
    targetZ: number,
    reducedMotion: boolean,
    cameraX?: number,
    cameraZ?: number
  ): void;
  dispose(): void;
}

const PUFF_FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uColor;
varying float vAlpha;

void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float alpha = vAlpha * (1.0 - smoothstep(0.7, 1.0, d));
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(uColor, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const SMOKE_VERTEX_SHADER = /* glsl */ `
attribute float aPhase;
uniform float uTime;
uniform float uPointScale;
varying float vAlpha;

void main() {
  float life = fract(uTime * 0.12 + aPhase);
  vec3 p = position;
  p.y += life * 1.15;
  p.x += life * life * 0.55 + sin(uTime * 0.7 + aPhase * 17.0) * 0.06 * life;
  vAlpha = smoothstep(0.0, 0.15, life) * (1.0 - life) * 0.95;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vAlpha *= ${NEAR_FADE_GLSL};
  gl_PointSize = min(uPointScale * ${SMOKE_MAX_SIZE_SHARE}, (0.22 + life * 0.42) * uPointScale / -mv.z);
  gl_Position = projectionMatrix * mv;
}
`;

const SNOW_VERTEX_SHADER = /* glsl */ `
uniform float uTime;
uniform float uPointScale;
uniform vec3 uCenter;
varying float vAlpha;

void main() {
  vec3 p = position;
  p.y = mod(position.y - uTime * (0.55 + fract(position.x * 7.3) * 0.35), ${SNOW_HEIGHT.toFixed(1)});
  p.x = mod(position.x + sin(uTime * 0.6 + position.z) * 0.3 - uCenter.x, ${SNOW_BOX.toFixed(1)}) - ${(SNOW_BOX / 2).toFixed(1)} + uCenter.x;
  p.z = mod(position.z - uCenter.z, ${SNOW_BOX.toFixed(1)}) - ${(SNOW_BOX / 2).toFixed(1)} + uCenter.z;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vAlpha = 0.75 * ${NEAR_FADE_GLSL};
  gl_PointSize = min(uPointScale * ${SNOW_MAX_SIZE_SHARE}, max(1.5, ${SNOW_SIZE} * uPointScale / -mv.z));
  gl_Position = projectionMatrix * mv;
}
`;

const BIRD_VERTEX_SHADER = /* glsl */ `
attribute vec2 aBird;
uniform float uTime;
uniform vec3 uCenter;

void main() {
  float angle = uTime * 0.28 + aBird.x * 0.19;
  float radius = 5.0 + mod(aBird.x, 3.0) * 0.5;
  float altitude = min(${BIRD_ALTITUDE}, cameraPosition.y * ${BIRD_ALTITUDE_PER_CAMERA_HEIGHT});
  float size = clamp(cameraPosition.y / ${BIRD_FULL_SCALE_HEIGHT.toFixed(1)}, ${BIRD_MIN_SCALE}, 1.0);
  vec3 flockPos = uCenter + vec3(cos(angle) * radius, altitude + sin(aBird.x * 2.3) * 0.4, sin(angle) * radius * 0.7);
  vec3 forward = normalize(vec3(-sin(angle), 0.0, cos(angle) * 0.7));
  vec3 side = vec3(-forward.z, 0.0, forward.x);
  vec3 p = flockPos + (side * position.x + forward * position.z) * size;
  p.y += aBird.y * sin(uTime * 8.0 + aBird.x * 1.7) * 0.09;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;

const BIRD_FRAGMENT_SHADER = /* glsl */ `
uniform float uFade;

void main() {
  gl_FragColor = vec4(0.012, 0.012, 0.018, 0.85 * uFade);
  #include <colorspace_fragment>
}
`;

function hash01(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function buildSnowGeometry(): THREE.BufferGeometry {
  const positions = new Float32Array(SNOW_FLAKES * 3);
  for (let i = 0; i < SNOW_FLAKES; i++) {
    positions[i * 3] = hash01(i) * SNOW_BOX;
    positions[i * 3 + 1] = hash01(i + 0.37) * SNOW_HEIGHT;
    positions[i * 3 + 2] = hash01(i + 0.71) * SNOW_BOX;
  }
  return new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(positions, 3));
}

function buildBirdGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const birds: number[] = [];
  for (let i = 0; i < BIRD_COUNT; i++) {
    for (const wing of [-1, 1]) {
      const corners = [
        [0, 0.07, 0],
        [(wing * BIRD_WING_SPAN) / 2, -0.04, 1],
        [0, -0.05, 0]
      ] as const;
      for (const [x, z, flap] of corners) {
        positions.push(x, 0, z);
        birds.push(i, flap);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("aBird", new THREE.Float32BufferAttribute(birds, 2));
  return geometry;
}

export function createAtmosphere(field: TerrainField): AtmosphereBundle {
  const group = new THREE.Group();
  const time = { value: 0 };
  const pointScale = { value: 800 };
  const center = { value: new THREE.Vector3() };
  const birdOpacity = { value: 0 };

  const puffMaterial = (vertexShader: string, color: number): THREE.ShaderMaterial =>
    new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader: PUFF_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: time, uPointScale: pointScale, uCenter: center, uColor: { value: new THREE.Color(color) } }
    });

  const smokePositions = new THREE.BufferAttribute(new Float32Array(MAX_SMOKE_SOURCES * SMOKE_PUFFS * 3), 3);
  const smokePhases = new THREE.BufferAttribute(new Float32Array(MAX_SMOKE_SOURCES * SMOKE_PUFFS), 1);
  const smokeGeometry = new THREE.BufferGeometry();
  smokeGeometry.setAttribute("position", smokePositions);
  smokeGeometry.setAttribute("aPhase", smokePhases);
  smokeGeometry.setDrawRange(0, 0);
  const smoke = new THREE.Points(smokeGeometry, puffMaterial(SMOKE_VERTEX_SHADER, 0x6f6a64));
  smoke.name = "smoke";

  const snow = new THREE.Points(buildSnowGeometry(), puffMaterial(SNOW_VERTEX_SHADER, 0xf4f8ff));
  snow.name = "snow";
  snow.visible = false;

  const birds = new THREE.Mesh(
    buildBirdGeometry(),
    new THREE.ShaderMaterial({
      vertexShader: BIRD_VERTEX_SHADER,
      fragmentShader: BIRD_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uTime: time, uCenter: center, uFade: birdOpacity }
    })
  );
  birds.name = "birds";
  birds.visible = false;

  for (const object of [smoke, snow, birds]) {
    object.frustumCulled = false;
    object.renderOrder = 7;
    group.add(object);
  }

  let settlements: readonly Settlement[] = [];
  let viewer: FactionId | null = null;
  let season = 0;
  let tiers: Uint8Array | null = null;
  const camera = { x: 0, z: 0 };
  const sortedFrom = { x: 0, z: 0, cameraX: 0, cameraZ: 0 };
  let uploaded = "";

  const rebuildSmoke = (): void => {
    sortedFrom.x = center.value.x;
    sortedFrom.z = center.value.z;
    sortedFrom.cameraX = camera.x;
    sortedFrom.cameraZ = camera.z;
    const seats = viewer === null ? [] : seatsVisibleTo(field.hexMap, settlements, viewer, tiers);
    const distanceToTarget = (seat: Settlement): number => {
      const tile = field.hexMap.getTileIndex(seat.coord.q, seat.coord.r);
      return Math.hypot(
        field.tileCenters[tile * 3]! - center.value.x,
        field.tileCenters[tile * 3 + 2]! - center.value.z
      );
    };
    seats.sort(
      (a, b) =>
        Number(b.factionId === viewer) - Number(a.factionId === viewer) || distanceToTarget(a) - distanceToTarget(b)
    );
    const distanceToCamera = (tile: number): number =>
      Math.hypot(field.tileCenters[tile * 3]! - camera.x, field.tileCenters[tile * 3 + 2]! - camera.z);
    const chosen = seats
      .map((seat) => field.hexMap.getTileIndex(seat.coord.q, seat.coord.r))
      .filter((tile) => tile !== -1)
      .slice(0, MAX_SMOKE_SOURCES)
      .sort((a, b) => distanceToCamera(b) - distanceToCamera(a));
    const next = chosen.join();
    if (next === uploaded) return;
    uploaded = next;
    chosen.forEach((tile, source) => {
      const x = field.tileCenters[tile * 3]!;
      const z = field.tileCenters[tile * 3 + 2]!;
      const y = Math.max(WATER_LEVEL, field.tileCenters[tile * 3 + 1]!) + SMOKE_BASE_LIFT;
      for (let puff = 0; puff < SMOKE_PUFFS; puff++) {
        smokePositions.setXYZ(source * SMOKE_PUFFS + puff, x, y, z);
        smokePhases.setX(source * SMOKE_PUFFS + puff, puff / SMOKE_PUFFS + hash01(tile));
      }
    });
    smokeGeometry.setDrawRange(0, chosen.length * SMOKE_PUFFS);
    smoke.visible = chosen.length > 0;
    smokePositions.needsUpdate = true;
    smokePhases.needsUpdate = true;
  };

  return {
    group,
    sync(next, viewerFactionId, visibilityTiers): void {
      settlements = next;
      viewer = viewerFactionId;
      tiers = visibilityTiers;
      rebuildSmoke();
    },
    setVisibility(visibilityTiers): void {
      tiers = visibilityTiers;
      rebuildSmoke();
    },
    setSeason(seasonIndex: number): void {
      season = seasonIndex;
    },
    setPointScale(pixels: number): void {
      pointScale.value = pixels;
    },
    update(elapsedSeconds, targetX, targetZ, reducedMotion, cameraX = targetX, cameraZ = targetZ): void {
      time.value = reducedMotion ? 0 : elapsedSeconds;
      center.value.set(targetX, 0, targetZ);
      camera.x = cameraX;
      camera.z = cameraZ;
      if (
        Math.abs(targetX - sortedFrom.x) > SMOKE_RESORT_DISTANCE ||
        Math.abs(targetZ - sortedFrom.z) > SMOKE_RESORT_DISTANCE ||
        Math.abs(cameraX - sortedFrom.cameraX) > SMOKE_RESORT_DISTANCE ||
        Math.abs(cameraZ - sortedFrom.cameraZ) > SMOKE_RESORT_DISTANCE
      ) {
        rebuildSmoke();
      }
      snow.visible = season === WINTER && !reducedMotion;
      birdOpacity.value = birdFade(elapsedSeconds);
      birds.visible = !reducedMotion && season !== WINTER && birdOpacity.value > 0;
    },
    dispose(): void {
      for (const object of [smoke, snow, birds]) {
        object.geometry.dispose();
        (object.material as THREE.Material).dispose();
      }
    }
  };
}
