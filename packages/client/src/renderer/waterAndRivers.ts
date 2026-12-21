import * as THREE from "three";
import {
  computeRiverEdgePolylines,
  WATER_LEVEL,
  type HexGridMode,
  type TerrainField
} from "./terrainMath";
import { HEX_GRID_GLSL, hexGridModeToUniform } from "./terrainMesh";

export interface WaterAndRiversBundle {
  readonly group: THREE.Group;
  readonly waterMesh: THREE.Mesh;
  setHexGridMode(mode: HexGridMode): void;
  update(elapsedSeconds: number): void;
  dispose(): void;
}

const WATER_VERTEX_SHADER = /* glsl */ `
attribute float aDepth;

varying vec3 vWorldPos;
varying float vDepth;
varying float vFogDepth;

void main() {
  vDepth = aDepth;
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPosition.xyz;
  vec4 mvPosition = viewMatrix * worldPosition;
  vFogDepth = -mvPosition.z;
  gl_Position = projectionMatrix * mvPosition;
}
`;

const WATER_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

uniform float uTime;
uniform vec3 uFogColor;
uniform float uFogDensity;

${HEX_GRID_GLSL}

varying vec3 vWorldPos;
varying float vDepth;
varying float vFogDepth;

float wavePattern(vec2 p, float t) {
  float w1 = sin(p.x * 1.45 + p.y * 0.65 + t * 0.85);
  float w2 = sin(p.x * 0.72 - p.y * 1.65 - t * 0.62);
  float w3 = sin((p.x + p.y) * 2.2 + t * 1.15);
  return (w1 * 0.45 + w2 * 0.35 + w3 * 0.2) * 0.5 + 0.5;
}

void main() {
  vec2 wp = vWorldPos.xz;
  float depth = max(vDepth, 0.0);

  // Depth-tinted Nordic fjord palette: emerald-teal shallows -> deep slate-indigo sea
  vec3 shallowCol = vec3(0.18, 0.49, 0.58);
  vec3 midCol = vec3(0.11, 0.32, 0.47);
  vec3 deepCol = vec3(0.065, 0.175, 0.295);

  float tShallow = smoothstep(0.02, 0.26, depth);
  float tDeep = smoothstep(0.24, 0.62, depth);
  vec3 waterCol = mix(shallowCol, midCol, tShallow);
  waterCol = mix(waterCol, deepCol, tDeep);

  // Stylized painterly wave crests (soft cel bands, subtle movement)
  float waveA = wavePattern(wp * 0.95, uTime);
  float waveB = wavePattern(wp * 2.15 + vec2(3.7, -2.1), uTime * 0.8);
  float waveMask = smoothstep(0.66, 0.82, waveA * 0.65 + waveB * 0.35);
  waterCol = mix(waterCol, waterCol + vec3(0.09, 0.14, 0.18), waveMask * 0.55);

  // Subtle dark painted wave troughs for comic/illustrated depth
  float troughMask = 1.0 - smoothstep(0.16, 0.32, waveA);
  waterCol *= mix(1.0, 0.86, troughMask * 0.55);

  // Hand-drawn stylized shoreline foam rings where terrain meets water
  float shorePhase = sin(depth * 36.0 - uTime * 1.6 + waveB * 2.4);
  float primaryFoam = (1.0 - smoothstep(0.0, 0.075, depth)) * 0.88;
  float secondaryFoam =
    (1.0 - smoothstep(0.04, 0.21, depth)) * smoothstep(0.55, 0.85, shorePhase) * 0.52;
  float foam = clamp(primaryFoam + secondaryFoam, 0.0, 1.0);
  waterCol = mix(waterCol, vec3(0.84, 0.92, 0.96), foam);

  // Subtle dark ink shoreline contour right at the shallow edge
  float shoreInk = (1.0 - smoothstep(0.0, 0.032, depth)) * 0.32;
  waterCol = mix(waterCol, vec3(0.06, 0.09, 0.13), shoreInk);

  // Consistent analytical hex grid across map water tiles
  vec4 hexGrid = computeHexGridMask(wp);
  if (hexGrid.w > 0.5) {
    waterCol = mix(waterCol, waterCol + vec3(0.05, 0.08, 0.1), hexGrid.y * 0.8);
    waterCol = mix(waterCol, vec3(0.045, 0.065, 0.095), hexGrid.x * 0.88);
  }

  float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
  waterCol = mix(waterCol, uFogColor, clamp(fogFactor, 0.0, 1.0));

  // Translucent right at the shoreline, richly opaque in deeper fjord water
  float alpha = mix(0.76, 0.96, smoothstep(0.0, 0.24, depth));
  alpha = max(alpha, foam * 0.92);
  if (hexGrid.w > 0.5) {
    alpha = max(alpha, hexGrid.x);
  }

  gl_FragColor = vec4(waterCol, alpha);
}
`;

const RIVER_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;
varying float vFogDepth;

void main() {
  vUv = uv;
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vec4 mvPosition = viewMatrix * worldPosition;
  vFogDepth = -mvPosition.z;
  gl_Position = projectionMatrix * mvPosition;
}
`;

const RIVER_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

uniform float uTime;
uniform vec3 uFogColor;
uniform float uFogDensity;

varying vec2 vUv;
varying float vFogDepth;

void main() {
  // vUv.y in [0, 1] across river width; 0.5 is center channel
  float across = abs(vUv.y - 0.5) * 2.0;

  // Stylized flowing river water with bright center current & dark ink riverbanks
  vec3 bankInk = vec3(0.09, 0.12, 0.15);
  vec3 bankSand = vec3(0.46, 0.42, 0.33);
  vec3 riverEdge = vec3(0.14, 0.43, 0.58);
  vec3 riverMid = vec3(0.28, 0.66, 0.8);

  float flow = sin(vUv.x * 16.0 - uTime * 2.8 + sin(vUv.y * 9.0) * 0.8) * 0.5 + 0.5;
  float streak = smoothstep(0.68, 0.92, flow) * (1.0 - smoothstep(0.25, 0.68, across));

  vec3 col = mix(riverMid, riverEdge, smoothstep(0.2, 0.72, across));
  col = mix(col, vec3(0.78, 0.92, 0.98), streak * 0.45);

  // Subtle muddy/rocky bank rim + restrained ink outline at river edge
  float bankBand = smoothstep(0.72, 0.88, across);
  col = mix(col, bankSand, bankBand * 0.6);
  float inkBand = smoothstep(0.84, 0.96, across);
  col = mix(col, bankInk, inkBand * 0.78);

  float alpha = 1.0 - smoothstep(0.92, 1.0, across);

  float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
  col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

  gl_FragColor = vec4(col, alpha * 0.95);
}
`;

function buildWaterGeometry(field: TerrainField): THREE.BufferGeometry {
  const pad = 3.2;
  const minX = field.bounds.minX - pad;
  const maxX = field.bounds.maxX + pad;
  const minZ = field.bounds.minZ - pad;
  const maxZ = field.bounds.maxZ + pad;

  const spanX = maxX - minX;
  const spanZ = maxZ - minZ;
  const cellSize = 0.42;
  const innerSegX = Math.max(24, Math.round(spanX / cellSize));
  const innerSegZ = Math.max(18, Math.round(spanZ / cellSize));

  // Add a 1-ring outer skirt extending far into the horizon so sea is seamless in 1 draw call
  const cols = innerSegX + 3;
  const rows = innerSegZ + 3;
  const vertCount = cols * rows;

  const positions = new Float32Array(vertCount * 3);
  const depths = new Float32Array(vertCount);
  const skirtFar = 115;

  const xs = new Float32Array(cols);
  xs[0] = field.bounds.centerX - skirtFar;
  for (let ix = 0; ix <= innerSegX; ix++) {
    xs[ix + 1] = minX + (ix / innerSegX) * spanX;
  }
  xs[cols - 1] = field.bounds.centerX + skirtFar;

  const zs = new Float32Array(rows);
  zs[0] = field.bounds.centerZ - skirtFar;
  for (let iz = 0; iz <= innerSegZ; iz++) {
    zs[iz + 1] = minZ + (iz / innerSegZ) * spanZ;
  }
  zs[rows - 1] = field.bounds.centerZ + skirtFar;

  for (let iz = 0; iz < rows; iz++) {
    const z = zs[iz]!;
    const isOuterZ = iz === 0 || iz === rows - 1;
    for (let ix = 0; ix < cols; ix++) {
      const x = xs[ix]!;
      const isOuterX = ix === 0 || ix === cols - 1;
      const idx = iz * cols + ix;

      positions[idx * 3] = x;
      positions[idx * 3 + 1] = WATER_LEVEL;
      positions[idx * 3 + 2] = z;

      depths[idx] = isOuterX || isOuterZ ? 1.0 : WATER_LEVEL - field.sampleHeight(x, z);
    }
  }

  const segX = cols - 1;
  const segZ = rows - 1;
  const indices = new Uint32Array(segX * segZ * 6);
  let ptr = 0;
  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iz * cols + ix;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices[ptr++] = a;
      indices[ptr++] = c;
      indices[ptr++] = b;
      indices[ptr++] = b;
      indices[ptr++] = c;
      indices[ptr++] = d;
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geom.setAttribute("aDepth", new THREE.BufferAttribute(depths, 1));
  geom.setIndex(new THREE.BufferAttribute(indices, 1));
  geom.computeBoundingSphere();
  return geom;
}

function buildRiversGeometry(field: TerrainField): THREE.BufferGeometry | null {
  const polylines = computeRiverEdgePolylines(field.hexMap, field, field.hexRadius);
  if (polylines.length === 0) {
    return null;
  }

  const halfWidth = 0.165;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (const poly of polylines) {
    const pts = poly.points;
    if (pts.length < 2) continue;

    const baseVertex = positions.length / 3;
    let accumLen = 0;

    for (let i = 0; i < pts.length; i++) {
      const cur = pts[i]!;
      const prev = pts[Math.max(0, i - 1)]!;
      const next = pts[Math.min(pts.length - 1, i + 1)]!;

      if (i > 0) {
        accumLen += Math.hypot(cur.x - prev.x, cur.z - prev.z);
      }

      const tx = next.x - prev.x;
      const tz = next.z - prev.z;
      const tLen = Math.hypot(tx, tz) || 1;
      const nx = -tz / tLen;
      const nz = tx / tLen;

      // Slight width flare at endpoints ensures adjacent river edges overlap smoothly
      const w = i === 0 || i === pts.length - 1 ? halfWidth * 1.12 : halfWidth;

      const lx = cur.x - nx * w;
      const lz = cur.z - nz * w;
      const rx = cur.x + nx * w;
      const rz = cur.z + nz * w;
      const ly = Math.max(cur.y, field.sampleHeight(lx, lz) + 0.042, WATER_LEVEL + 0.03);
      const ry = Math.max(cur.y, field.sampleHeight(rx, rz) + 0.042, WATER_LEVEL + 0.03);

      positions.push(lx, ly, lz);
      uvs.push(accumLen, 0);

      positions.push(rx, ry, rz);
      uvs.push(accumLen, 1);

      if (i > 0) {
        const v0 = baseVertex + (i - 1) * 2;
        const v1 = v0 + 1;
        const v2 = v0 + 2;
        const v3 = v0 + 3;
        // Upward (+Y) counter-clockwise winding
        indices.push(v0, v1, v2, v1, v3, v2);
      }
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeBoundingSphere();
  return geom;
}

export function createWaterAndRivers(
  field: TerrainField,
  tileDataTex: THREE.DataTexture,
  initialGridMode: HexGridMode = "bold"
): WaterAndRiversBundle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose(): void }> = [];

  const waterGeom = buildWaterGeometry(field);
  disposables.push(waterGeom);

  const waterMat = new THREE.ShaderMaterial({
    vertexShader: WATER_VERTEX_SHADER,
    fragmentShader: WATER_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uFogColor: { value: new THREE.Color(0x162738) },
      uFogDensity: { value: 0.0085 },
      uTileDataTex: { value: tileDataTex },
      uAxialMin: { value: new THREE.Vector2(field.axialBounds.minQ, field.axialBounds.minR) },
      uAxialSize: { value: new THREE.Vector2(field.axialBounds.widthQ, field.axialBounds.heightR) },
      uHexRadius: { value: field.hexRadius },
      uGridMode: { value: hexGridModeToUniform(initialGridMode) }
    }
  });
  disposables.push(waterMat);

  const waterMesh = new THREE.Mesh(waterGeom, waterMat);
  waterMesh.renderOrder = 1;
  group.add(waterMesh);

  let riverMat: THREE.ShaderMaterial | null = null;
  const riverGeom = buildRiversGeometry(field);
  if (riverGeom) {
    disposables.push(riverGeom);
    riverMat = new THREE.ShaderMaterial({
      vertexShader: RIVER_VERTEX_SHADER,
      fragmentShader: RIVER_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      uniforms: {
        uTime: { value: 0 },
        uFogColor: { value: new THREE.Color(0x162738) },
        uFogDensity: { value: 0.0085 }
      }
    });
    disposables.push(riverMat);

    const riverMesh = new THREE.Mesh(riverGeom, riverMat);
    riverMesh.renderOrder = 2;
    group.add(riverMesh);
  }

  return {
    group,
    waterMesh,
    setHexGridMode(mode: HexGridMode): void {
      waterMat.uniforms.uGridMode!.value = hexGridModeToUniform(mode);
    },
    update(elapsedSeconds: number): void {
      waterMat.uniforms.uTime!.value = elapsedSeconds;
      if (riverMat) {
        riverMat.uniforms.uTime!.value = elapsedSeconds;
      }
    },
    dispose(): void {
      for (const d of disposables) {
        d.dispose();
      }
    }
  };
}
