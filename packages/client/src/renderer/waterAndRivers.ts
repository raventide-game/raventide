import * as THREE from "three";
import {
  computeRiverEdgePolylines,
  WATER_LEVEL,
  type HexGridMode,
  type TerrainField
} from "./terrainMath";
import { FOG_OF_WAR_GLSL, HEX_GRID_GLSL, hexGridModeToUniform } from "./terrainMesh";

export interface WaterAndRiversBundle {
  readonly group: THREE.Group;
  readonly waterMesh: THREE.Mesh;
  setHexGridMode(mode: HexGridMode): void;
  setFogEnabled(enabled: boolean): void;
  update(elapsedSeconds: number, reducedMotion: boolean): void;
  dispose(): void;
}

const WATER_VERTEX_SHADER = /* glsl */ `
attribute float aDepth;

uniform float uTime;

varying vec3 vWorldPos;
varying float vDepth;
varying float vFogDepth;

void main() {
  vDepth = aDepth;
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  float swell =
    sin(worldPosition.x * 1.3 + worldPosition.z * 0.7 + uTime * 1.1) +
    sin(worldPosition.z * 1.7 - worldPosition.x * 0.5 - uTime * 0.8);
  worldPosition.y += swell * 0.018 * smoothstep(0.04, 0.3, aDepth);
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
${FOG_OF_WAR_GLSL}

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

  // Depth-tinted Nordic fjord palette in linear space (calibrated for ACES Filmic + sRGB)
  vec3 shallowCol = vec3(0.032, 0.22, 0.31);
  vec3 midCol = vec3(0.015, 0.095, 0.205);
  vec3 deepCol = vec3(0.008, 0.032, 0.082);

  float tShallow = smoothstep(0.02, 0.26, depth);
  float tDeep = smoothstep(0.24, 0.62, depth);
  vec3 waterCol = mix(shallowCol, midCol, tShallow);
  waterCol = mix(waterCol, deepCol, tDeep);

  // Stylized painterly wave crests (soft cel bands, subtle movement)
  float waveA = wavePattern(wp * 0.95, uTime);
  float waveB = wavePattern(wp * 2.15 + vec2(3.7, -2.1), uTime * 0.8);
  float waveMask = smoothstep(0.66, 0.82, waveA * 0.65 + waveB * 0.35);
  waterCol = mix(waterCol, waterCol + vec3(0.025, 0.058, 0.088), waveMask * 0.62);

  // Subtle dark painted wave troughs for comic/illustrated depth
  float troughMask = 1.0 - smoothstep(0.16, 0.32, waveA);
  waterCol *= mix(1.0, 0.78, troughMask * 0.55);

  // Hand-drawn stylized shoreline foam rings where terrain meets water
  float shorePhase = sin(depth * 36.0 - uTime * 1.6 + waveB * 2.4);
  float lap = sin(uTime * 1.3 + wp.x * 2.6 + wp.y * 1.9) * sin(wp.x * 5.3 - wp.y * 4.1 - uTime * 0.7);
  float foamEdge = 0.08 + lap * 0.035;
  float primaryFoam = (1.0 - smoothstep(foamEdge * 0.6, foamEdge, depth)) * 0.9;
  float secondaryFoam =
    (1.0 - smoothstep(0.04, 0.21, depth)) * smoothstep(0.55, 0.85, shorePhase) * 0.52;
  float foam = clamp(primaryFoam + secondaryFoam, 0.0, 1.0);
  waterCol = mix(waterCol, vec3(0.68, 0.83, 0.92), foam);

  // Subtle dark ink shoreline contour right at the shallow edge
  float shoreInk = (1.0 - smoothstep(0.0, 0.032, depth)) * 0.36;
  waterCol = mix(waterCol, vec3(0.004, 0.008, 0.014), shoreInk);

  // 3-Tier GPU Fog of War on fjord & sea water (shared warp & isotropic 3-hex sampling)
  float fogVis = sampleFogVisibility(wp);
  waterCol = applyThreeTierFog(waterCol, fogVis, waveA);

  // Consistent analytical hex grid across map water tiles
  vec4 hexGrid = computeHexGridMask(wp);
  if (hexGrid.w > 0.5) {
    float gridVisScale = mix(0.22, 1.0, smoothstep(0.05, 0.45, fogVis)) * 0.45;
    waterCol = mix(waterCol, waterCol + vec3(0.012, 0.024, 0.036), hexGrid.y * 0.85 * gridVisScale);
    waterCol = mix(waterCol, vec3(0.01, 0.03, 0.05), hexGrid.x * 0.9 * gridVisScale);
  }

  float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
  waterCol = mix(waterCol, uFogColor, clamp(fogFactor, 0.0, 1.0));

  // Translucent right at the shoreline, richly opaque in deeper fjord water and shroud
  float alpha = mix(0.76, 0.96, smoothstep(0.0, 0.24, depth));
  alpha = max(alpha, foam * 0.92);
  if (uFogEnabled > 0.5) {
    float shroudAlpha = (1.0 - smoothstep(0.08, 0.44, fogVis)) * 0.96;
    alpha = max(alpha, shroudAlpha);
  }
  if (hexGrid.w > 0.5) {
    alpha = max(alpha, hexGrid.x * 0.45 * mix(0.22, 1.0, smoothstep(0.05, 0.45, fogVis)));
  }

  gl_FragColor = vec4(waterCol, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const RIVER_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorldPos;
varying float vFogDepth;

void main() {
  vUv = uv;
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPosition.xyz;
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
uniform vec2 uAxialMin;
uniform float uHexRadius;
${FOG_OF_WAR_GLSL}

varying vec2 vUv;
varying vec3 vWorldPos;
varying float vFogDepth;

void main() {
  // vUv.y in [0, 1] across river width; 0.5 is center channel
  float across = abs(vUv.y - 0.5) * 2.0;

  // Stylized flowing river water with bright center current & dark ink riverbanks (linear space)
  vec3 bankInk = vec3(0.008, 0.013, 0.019);
  vec3 bankSand = vec3(0.175, 0.145, 0.092);
  vec3 riverEdge = vec3(0.022, 0.175, 0.315);
  vec3 riverMid = vec3(0.068, 0.415, 0.625);

  float flow = sin(vUv.x * 16.0 - uTime * 2.8 + sin(vUv.y * 9.0) * 0.8) * 0.5 + 0.5;
  float streak = smoothstep(0.68, 0.92, flow) * (1.0 - smoothstep(0.25, 0.68, across));

  vec3 col = mix(riverMid, riverEdge, smoothstep(0.2, 0.72, across));
  col = mix(col, vec3(0.58, 0.84, 0.96), streak * 0.5);

  // Subtle muddy/rocky bank rim + restrained ink outline at river edge
  float bankBand = smoothstep(0.72, 0.88, across);
  col = mix(col, bankSand, bankBand * 0.6);
  float inkBand = smoothstep(0.84, 0.96, across);
  col = mix(col, bankInk, inkBand * 0.78);

  float fogVis = sampleFogVisibility(vWorldPos.xz);
  col = applyThreeTierFog(col, fogVis, 0.5);

  float alpha = (1.0 - smoothstep(0.92, 1.0, across)) * smoothstep(0.06, 0.35, fogVis);

  float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
  col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

  gl_FragColor = vec4(col, alpha * 0.95);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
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
  const cellSize = Math.max(0.42, Math.hypot(spanX, spanZ) / 160);
  const innerSegX = Math.max(24, Math.round(spanX / cellSize));
  const innerSegZ = Math.max(18, Math.round(spanZ / cellSize));

  // Add a 1-ring outer skirt extending far into the horizon so sea is seamless in 1 draw call
  const cols = innerSegX + 3;
  const rows = innerSegZ + 3;
  const vertCount = cols * rows;

  const positions = new Float32Array(vertCount * 3);
  const depths = new Float32Array(vertCount);
  const skirtFar = Math.max(115, spanX * 0.5 + 80, spanZ * 0.5 + 80);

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

  const baseHalfWidth = 0.165 * field.hexRadius;
  const capExtend = 0.065 * field.hexRadius;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (const poly of polylines) {
    const pts = poly.points;
    if (pts.length < 2) continue;

    // Build extended centerline with tapered start and end caps for smooth rounded tips
    const pStart = pts[0]!;
    const pSecond = pts[1]!;
    const startDx = pSecond.x - pStart.x;
    const startDz = pSecond.z - pStart.z;
    const startLen = Math.hypot(startDx, startDz) || 1;
    const startCapX = pStart.x - (startDx / startLen) * capExtend;
    const startCapZ = pStart.z - (startDz / startLen) * capExtend;
    const startCapY = Math.max(WATER_LEVEL + 0.025, field.sampleHeight(startCapX, startCapZ) + 0.032);

    const pEnd = pts[pts.length - 1]!;
    const pPrevEnd = pts[pts.length - 2]!;
    const endDx = pEnd.x - pPrevEnd.x;
    const endDz = pEnd.z - pPrevEnd.z;
    const endLen = Math.hypot(endDx, endDz) || 1;
    const endCapX = pEnd.x + (endDx / endLen) * capExtend;
    const endCapZ = pEnd.z + (endDz / endLen) * capExtend;
    const endCapY = Math.max(WATER_LEVEL + 0.025, field.sampleHeight(endCapX, endCapZ) + 0.032);

    const extPts: Array<{ x: number; y: number; z: number; widthScale: number }> = [
      { x: startCapX, y: startCapY, z: startCapZ, widthScale: 0.18 }
    ];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]!;
      // Taper gently from narrow mountain/spring source toward full channel width
      const tChain = i / (pts.length - 1);
      const sourceTaper = i === 0 ? 0.62 : i === 1 ? 0.84 : 1.0;
      const mouthTaper = i === pts.length - 1 ? 0.88 : 1.0;
      const downstreamGrowth = 0.86 + 0.22 * tChain;
      extPts.push({
        x: p.x,
        y: p.y,
        z: p.z,
        widthScale: sourceTaper * mouthTaper * downstreamGrowth
      });
    }
    extPts.push({ x: endCapX, y: endCapY, z: endCapZ, widthScale: 0.22 });

    const baseVertex = positions.length / 3;
    let accumLen = 0;

    for (let i = 0; i < extPts.length; i++) {
      const cur = extPts[i]!;
      if (i > 0) {
        const prev = extPts[i - 1]!;
        accumLen += Math.hypot(cur.x - prev.x, cur.z - prev.z);
      }

      // Compute mitered normal at interior vertices to eliminate pinched corners
      let nx = 0;
      let nz = 1;
      let miterScale = 1.0;

      if (i === 0) {
        const next = extPts[1]!;
        const tx = next.x - cur.x;
        const tz = next.z - cur.z;
        const len = Math.hypot(tx, tz) || 1;
        nx = -tz / len;
        nz = tx / len;
      } else if (i === extPts.length - 1) {
        const prev = extPts[i - 1]!;
        const tx = cur.x - prev.x;
        const tz = cur.z - prev.z;
        const len = Math.hypot(tx, tz) || 1;
        nx = -tz / len;
        nz = tx / len;
      } else {
        const prev = extPts[i - 1]!;
        const next = extPts[i + 1]!;
        const inX = cur.x - prev.x;
        const inZ = cur.z - prev.z;
        const inLen = Math.hypot(inX, inZ) || 1;
        const nInX = -inZ / inLen;
        const nInZ = inX / inLen;

        const outX = next.x - cur.x;
        const outZ = next.z - cur.z;
        const outLen = Math.hypot(outX, outZ) || 1;
        const nOutX = -outZ / outLen;
        const nOutZ = outX / outLen;

        const mx = nInX + nOutX;
        const mz = nInZ + nOutZ;
        const mLen = Math.hypot(mx, mz);
        if (mLen > 1e-4) {
          nx = mx / mLen;
          nz = mz / mLen;
          const dot = nx * nInX + nz * nInZ;
          miterScale = Math.min(1.55, 1 / Math.max(0.55, dot));
        } else {
          nx = nInX;
          nz = nInZ;
        }
      }

      const w = baseHalfWidth * cur.widthScale * miterScale;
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
  fogTex: THREE.DataTexture,
  initialGridMode: HexGridMode = "subtle"
): WaterAndRiversBundle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose(): void }> = [];
  const fogTexSize = new THREE.Vector2(
    field.axialBounds.widthQ + 2,
    field.axialBounds.heightR + 2
  );

  const waterGeom = buildWaterGeometry(field);
  disposables.push(waterGeom);

  const mapDiag = Math.hypot(
    field.bounds.maxX - field.bounds.minX,
    field.bounds.maxZ - field.bounds.minZ
  );
  const fogDensity = 0.0085 * Math.min(1, 52 / Math.max(52, mapDiag));

  const waterMat = new THREE.ShaderMaterial({
    vertexShader: WATER_VERTEX_SHADER,
    fragmentShader: WATER_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uFogColor: { value: new THREE.Color(0x162738) },
      uFogDensity: { value: fogDensity },
      uTileDataTex: { value: tileDataTex },
      uFogTex: { value: fogTex },
      uFogTexSize: { value: fogTexSize },
      uFogEnabled: { value: 0.0 },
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
        uFogDensity: { value: fogDensity },
        uFogTex: { value: fogTex },
        uFogTexSize: { value: fogTexSize },
        uFogEnabled: { value: 0.0 },
        uAxialMin: { value: new THREE.Vector2(field.axialBounds.minQ, field.axialBounds.minR) },
        uHexRadius: { value: field.hexRadius }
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
    setFogEnabled(enabled: boolean): void {
      const val = enabled ? 1.0 : 0.0;
      waterMat.uniforms.uFogEnabled!.value = val;
      if (riverMat) {
        riverMat.uniforms.uFogEnabled!.value = val;
      }
    },
    update(elapsedSeconds: number, reducedMotion: boolean): void {
      const time = reducedMotion ? 0 : elapsedSeconds;
      waterMat.uniforms.uTime!.value = time;
      if (riverMat) {
        riverMat.uniforms.uTime!.value = time;
      }
    },
    dispose(): void {
      for (const d of disposables) {
        d.dispose();
      }
    }
  };
}
