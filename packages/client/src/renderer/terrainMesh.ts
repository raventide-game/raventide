import * as THREE from "three";
import {
  WATER_LEVEL,
  type HexGridMode,
  type TerrainField
} from "./terrainMath";
import type { TerrainPatternSet } from "./terrainPatterns";

export interface TerrainMeshBundle {
  readonly mesh: THREE.Mesh;
  readonly tileDataTex: THREE.DataTexture;
  readonly fogTex: THREE.DataTexture;
  setHexGridMode(mode: HexGridMode): void;
  setSeason(seasonIndex: number): void;
  setSeasonLight(sun: number, sky: number, ground: number): void;
  updateVisibility(tiers: Uint8Array | null): void;
  dispose(): void;
}

export function hexGridModeToUniform(mode: HexGridMode): number {
  switch (mode) {
    case "bold":
      return 2.0;
    case "subtle":
      return 1.0;
    case "off":
      return 0.0;
  }
}

/**
 * Shared GLSL snippet that computes exact pointy-top hex border ink factor
 * aligned with axialToWorld / worldToAxial (HEX_RADIUS = uHexRadius) and masked
 * strictly to valid map cells inside uTileDataTex.
 */
export const HEX_GRID_GLSL = /* glsl */ `
uniform sampler2D uTileDataTex;
uniform vec2 uAxialMin;
uniform vec2 uAxialSize;
uniform float uHexRadius;
uniform float uGridMode;

vec2 worldToAxialRounded(vec2 p, float radius) {
  float sqrt3 = 1.7320508075688772;
  float qf = ((sqrt3 / 3.0) * p.x - (1.0 / 3.0) * p.y) / radius;
  float rf = ((2.0 / 3.0) * p.y) / radius;
  float sf = -qf - rf;

  float rq = floor(qf + 0.5);
  float rr = floor(rf + 0.5);
  float rs = floor(sf + 0.5);

  float qDiff = abs(rq - qf);
  float rDiff = abs(rr - rf);
  float sDiff = abs(rs - sf);

  if (qDiff > rDiff && qDiff > sDiff) {
    rq = -rr - rs;
  } else if (rDiff > sDiff) {
    rr = -rq - rs;
  }
  return vec2(rq, rr);
}

vec4 computeHexGridMask(vec2 worldXZ) {
  float sqrt3 = 1.7320508075688772;
  float halfSqrt3 = 0.8660254037844386;
  float fw = max(length(fwidth(worldXZ)) / (uHexRadius * halfSqrt3), 0.0025);

  if (uGridMode < 0.5) {
    return vec4(0.0);
  }

  vec2 qr = worldToAxialRounded(worldXZ, uHexRadius);
  vec2 cell = qr - uAxialMin;
  if (cell.x < 0.0 || cell.y < 0.0 || cell.x >= uAxialSize.x || cell.y >= uAxialSize.y) {
    return vec4(0.0);
  }
  vec2 uv = (cell + 0.5) / uAxialSize;
  float inMap = texture2D(uTileDataTex, uv).r;
  if (inMap < 0.5) {
    return vec4(0.0);
  }

  vec2 center = vec2(
    uHexRadius * sqrt3 * (qr.x + qr.y * 0.5),
    uHexRadius * 1.5 * qr.y
  );
  vec2 local = worldXZ - center;
  float apothem = uHexRadius * halfSqrt3;

  float d0 = abs(local.x);
  float d1 = abs(0.5 * local.x + halfSqrt3 * local.y);
  float d2 = abs(-0.5 * local.x + halfSqrt3 * local.y);
  float edgeNorm = max(d0, max(d1, d2)) / apothem;
  float distToEdge = max(0.0, 1.0 - edgeNorm);

  float isBold = step(1.5, uGridMode);

  // Bold mode gives a clear, thicker dark charcoal-black hex outline; subtle gives a light ink line
  float lineWidth = mix(0.007, 0.024, isBold);
  float pixelFloor = mix(0.6, 1.4, isBold) * fw;
  float width = max(lineWidth, pixelFloor);

  float lineAlpha = 1.0 - smoothstep(width - fw * 1.15, width + fw * 1.15, distToEdge);
  float innerHighlight = (1.0 - smoothstep(width, width * 2.1 + fw, distToEdge)) * (1.0 - lineAlpha);
  float opacity = mix(0.2, 0.62, isBold);

  return vec4(lineAlpha * opacity, innerHighlight * mix(0.0, 0.05, isBold), edgeNorm, inMap);
}
`;

export const FOG_WOBBLE = { warp: 0.035, lobe: 0.07, lobeMean: 0.64 } as const;

export const FOG_OF_WAR_GLSL = /* glsl */ `
uniform sampler2D uFogTex;
uniform vec2 uFogTexSize;
uniform float uFogEnabled;

float fetchFogHex(vec2 qr) {
  vec2 cell = qr - uAxialMin + 1.0;
  if (cell.x < 0.0 || cell.y < 0.0 || cell.x >= uFogTexSize.x || cell.y >= uFogTexSize.y) {
    return 0.0;
  }
  vec2 uv = (cell + 0.5) / uFogTexSize;
  return texture2D(uFogTex, uv).r;
}

vec2 fetchFogCoverage(vec2 qr) {
  float v = fetchFogHex(qr);
  return vec2(v, step(0.25, v));
}

vec2 computeFogWarp(vec2 wp) {
  float wx = sin(wp.x * 0.43 + wp.y * 0.29) * 0.55 + sin(wp.x * 0.87 - wp.y * 0.61) * 0.45;
  float wz = cos(wp.x * 0.37 - wp.y * 0.49) * 0.55 + cos(wp.x * 0.79 + wp.y * 0.71) * 0.45;
  return vec2(wx, wz) * (${FOG_WOBBLE.warp} * uHexRadius);
}

/**
 * Samples smooth, 6-fold symmetric 3-tier Fog of War visibility using NearestFilter
 * texels and isotropic 3-hex equilateral barycentric interpolation:
 * 0.0 = UNEXPLORED, 0.5 = FOG, 1.0 = VISIBLE.
 */
float sampleFogVisibility(vec2 worldXZ) {
  if (uFogEnabled < 0.5) {
    return 1.0;
  }
  float sqrt3 = 1.7320508075688772;
  vec2 p = worldXZ + computeFogWarp(worldXZ);
  vec2 lobes = vec2(
    abs(sin(worldXZ.x * 3.1 + worldXZ.y * 1.7)),
    abs(sin(worldXZ.y * 3.4 - worldXZ.x * 1.3))
  ) - ${FOG_WOBBLE.lobeMean};
  p += lobes * (${FOG_WOBBLE.lobe} * uHexRadius);
  float qf = ((sqrt3 / 3.0) * p.x - (1.0 / 3.0) * p.y) / uHexRadius;
  float rf = ((2.0 / 3.0) * p.y) / uHexRadius;

  float qi = floor(qf);
  float ri = floor(rf);
  float fq = qf - qi;
  float fr = rf - ri;

  vec2 v10 = fetchFogCoverage(vec2(qi + 1.0, ri));
  vec2 v01 = fetchFogCoverage(vec2(qi, ri + 1.0));
  vec2 mixed;

  if (fq + fr <= 1.0) {
    vec2 v00 = fetchFogCoverage(vec2(qi, ri));
    mixed = v00 * (1.0 - fq - fr) + v10 * fq + v01 * fr;
  } else {
    vec2 v11 = fetchFogCoverage(vec2(qi + 1.0, ri + 1.0));
    mixed = v11 * (fq + fr - 1.0) + v10 * (1.0 - fr) + v01 * (1.0 - fq);
  }
  float explored = mixed.y;
  return 0.5 * explored + (mixed.x - 0.5 * explored) * smoothstep(0.5, 1.0, explored);
}

vec3 applyThreeTierFog(vec3 baseColor, float fogVis, float mistNoise) {
  if (uFogEnabled < 0.5) {
    return baseColor;
  }
  // Tier 1 (FOG ~0.5): cool twilight dimmed terrain; Tier 0 (UNEXPLORED ~0.0): dark Nordic shroud
  float luma = dot(baseColor, vec3(0.2126, 0.7152, 0.0722));
  vec3 dimmedFog = mix(vec3(luma), baseColor, 0.42) * vec3(0.36, 0.44, 0.56) + vec3(0.012, 0.022, 0.036);
  vec3 shroudCol = vec3(0.004, 0.007, 0.013) + vec3(0.004, 0.006, 0.010) * mistNoise;

  float tShroudToFog = smoothstep(0.24, 0.28, fogVis);
  float tFogToVis = smoothstep(0.65, 0.85, fogVis);
  vec3 col = mix(shroudCol, dimmedFog, tShroudToFog);
  float cloudRim = smoothstep(0.06, 0.2, fogVis) * (1.0 - tShroudToFog);
  col = mix(col, vec3(0.19, 0.165, 0.125) * (0.85 + 0.3 * mistNoise), cloudRim);
  float inkLine = smoothstep(0.23, 0.26, fogVis) * (1.0 - smoothstep(0.29, 0.33, fogVis));
  col = mix(col, vec3(0.012, 0.01, 0.008), inkLine * 0.8);
  return mix(col, baseColor, tFogToVis);
}
`;

const TERRAIN_VERTEX_SHADER = /* glsl */ `
attribute vec4 aBiome0;
attribute vec4 aBiome1;
attribute vec2 aExtra;
attribute float aShadowAO;

varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec4 vBiome0;
varying vec4 vBiome1;
varying vec2 vExtra;
varying float vShadowAO;
varying float vFogDepth;

void main() {
  vBiome0 = aBiome0;
  vBiome1 = aBiome1;
  vExtra = aExtra;
  vShadowAO = aShadowAO;

  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPosition.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);

  vec4 mvPosition = viewMatrix * worldPosition;
  vFogDepth = -mvPosition.z;
  gl_Position = projectionMatrix * mvPosition;
}
`;

const TERRAIN_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

uniform sampler2D uMeadowTex;
uniform sampler2D uWoodlandTex;
uniform sampler2D uHighlandTex;
uniform sampler2D uCliffTex;
uniform sampler2D uEarthTex;
uniform sampler2D uMacroTex;

uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyColor;
uniform vec3 uGroundColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uWaterLevel;
uniform float uSeasonIndex;

${HEX_GRID_GLSL}
${FOG_OF_WAR_GLSL}

varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec4 vBiome0;
varying vec4 vBiome1;
varying vec2 vExtra;
varying float vShadowAO;
varying float vFogDepth;

float paintHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float paintNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(paintHash(i), paintHash(i + vec2(1.0, 0.0)), u.x),
    mix(paintHash(i + vec2(0.0, 1.0)), paintHash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

void main() {
  vec3 N = normalize(vNormal);
  vec2 wp = vWorldPos.xz;

  // Combinable repeatable painterly tile patterns at distinct scales + gentle rotation
  vec2 uvMeadow = wp * 0.28;
  vec2 uvWood = mat2(0.866, -0.5, 0.5, 0.866) * wp * 0.31;
  vec2 uvHigh = mat2(0.94, 0.34, -0.34, 0.94) * wp * 0.27;
  vec2 uvEarth = wp * 0.35;
  vec2 uvMacro = wp * 0.055;

  // Horizontal triplanar side blend prevents smearing along NE/SW-facing cliff terraces
  vec3 texCliffX = texture2D(uCliffTex, vec2(wp.x * 0.34, vWorldPos.y * 0.62)).rgb;
  vec3 texCliffZ = texture2D(uCliffTex, vec2(wp.y * 0.34, vWorldPos.y * 0.62)).rgb;
  float nx2 = N.x * N.x;
  float nz2 = N.z * N.z;
  float sideSum = nx2 + nz2;
  float cliffSideBlend = sideSum > 1e-4 ? (nx2 / sideSum) : 0.5;
  vec3 texCliff = mix(texCliffX, texCliffZ, cliffSideBlend);

  vec3 texMeadow = texture2D(uMeadowTex, uvMeadow).rgb;
  vec3 texWood = texture2D(uWoodlandTex, uvWood).rgb;
  vec3 texHigh = texture2D(uHighlandTex, uvHigh).rgb;
  vec3 texEarth = texture2D(uEarthTex, uvEarth).rgb;
  vec3 texMacro = texture2D(uMacroTex, uvMacro).rgb;

  // Biome-tinted repeatable patterns (linear-space multipliers calibrated for ACES Filmic + sRGB)
  vec3 colFarm = texMeadow * vec3(1.06, 1.02, 0.84);
  vec3 colLightForest = mix(texWood, texMeadow, 0.28) * vec3(0.95, 1.04, 0.88);
  vec3 colDenseForest = texWood * vec3(0.74, 0.86, 0.78);
  vec3 colHills = mix(texHigh, texCliff, 0.22) * vec3(1.02, 0.98, 0.88);
  vec3 colMountains = mix(texCliff, texHigh, 0.2) * vec3(0.92, 0.96, 1.04);
  vec3 colTundra = mix(texHigh, texEarth, 0.26) * vec3(0.96, 1.02, 1.06);
  vec3 colSettlement = mix(texEarth, texMeadow, 0.18) * vec3(1.06, 0.94, 0.80);
  vec3 colSeabed = mix(texEarth, texCliff, 0.45) * vec3(0.32, 0.50, 0.62);

  vec2 parcelUv = mat2(0.80, -0.60, 0.60, 0.80) * wp * vec2(1.1, 2.3);
  vec2 parcelId = floor(parcelUv);
  float parcelHash = fract(sin(dot(parcelId, vec2(127.1, 311.7))) * 43758.5453);
  vec3 parcelTint = parcelHash < 0.34 ? vec3(1.22, 1.04, 0.62) : (parcelHash < 0.67 ? vec3(0.86, 1.08, 0.74) : vec3(1.08, 0.92, 0.70));
  vec2 parcelEdge = abs(fract(parcelUv) - 0.5);
  float furrow = 0.92 + 0.08 * sin(parcelUv.y * 18.0 + parcelHash * 6.0);
  float hedge = smoothstep(0.42, 0.49, max(parcelEdge.x, parcelEdge.y));
  colFarm *= mix(parcelTint * furrow, vec3(0.62, 0.78, 0.52), hedge);
  vec3 paint = texture2D(uMacroTex, wp * 0.021 + vec2(0.37, 0.61)).rgb;
  colLightForest *= mix(vec3(0.86, 1.04, 0.76), vec3(1.14, 1.0, 0.82), paint.r);
  colDenseForest *= mix(vec3(0.78, 0.96, 0.92), vec3(1.06, 1.04, 0.80), paint.g);
  colHills *= mix(vec3(0.92, 1.04, 0.80), vec3(1.12, 0.98, 0.80), paint.b);
  colTundra *= mix(vec3(0.90, 0.98, 1.06), vec3(1.08, 1.02, 0.92), paint.r);

  vec3 albedo =
    colFarm * vBiome0.x +
    colLightForest * vBiome0.y +
    colDenseForest * vBiome0.z +
    colHills * vBiome0.w +
    colMountains * vBiome1.x +
    colTundra * vBiome1.y +
    colSettlement * vBiome1.z +
    colSeabed * vBiome1.w;

  float patchA = paintNoise(wp * 0.21 + vec2(3.7, 1.9)) * 0.65 + paintNoise(wp * 0.53 - vec2(8.1, 2.3)) * 0.35;
  float patchB = paintNoise(wp * 0.33 + vec2(-5.2, 7.4));
  vec3 patchTint = mix(vec3(0.70, 0.88, 0.66), vec3(1.04, 1.12, 0.70), smoothstep(0.30, 0.50, patchA));
  patchTint = mix(patchTint, vec3(1.30, 1.04, 0.60), smoothstep(0.56, 0.74, patchA));
  patchTint = mix(patchTint, vec3(0.78, 0.94, 0.74), smoothstep(0.62, 0.86, patchB) * 0.55);
  float patchLand = clamp(vBiome0.x + vBiome0.y + vBiome0.z * 0.45 + vBiome0.w * 0.8 + vBiome1.y * 0.5 + vBiome1.z * 0.6, 0.0, 1.0);
  albedo *= mix(vec3(1.0), patchTint, patchLand);

  // Mountain pass packed-stone trail tint
  if (vExtra.x > 0.02) {
    vec3 passCol = mix(texEarth, texCliff, 0.35) * vec3(0.98, 0.92, 0.82);
    albedo = mix(albedo, passCol, smoothstep(0.08, 0.65, vExtra.x));
  }

  // Humankind-style terraced cliff faces: steep slopes automatically expose stratified basalt rock
  float slope = clamp(1.0 - N.y, 0.0, 1.0);
  float rockiness = clamp(vBiome1.x * 1.2 + vBiome0.w * 0.35 + vBiome1.w, 0.0, 1.0);
  float cliffMask = smoothstep(mix(0.34, 0.16, rockiness), mix(0.52, 0.34, rockiness), slope);
  float strataWarp = paintNoise(wp * 0.9) * 2.4 + texMacro.r * 3.0;
  float strata = 0.72 + 0.28 * smoothstep(-0.35, 0.35, sin(vWorldPos.y * 11.0 + strataWarp));
  strata *= 0.9 + 0.1 * smoothstep(0.2, 0.8, paintNoise(vec2(wp.x + wp.y, vWorldPos.y * 6.0)));
  vec3 cliffRock = texCliff * mix(vec3(0.84, 0.76, 0.66), vec3(0.94, 0.86, 0.74), vBiome1.x) * strata;
  albedo = mix(albedo, cliffRock, cliffMask * 0.92);

  // Coastal shoreline sand/pebble & damp waterline band
  float aboveWater = vWorldPos.y - uWaterLevel;
  float beachBand = (1.0 - smoothstep(0.05, 0.22, abs(aboveWater - 0.08))) * (1.0 - cliffMask * 0.75);
  vec3 beachCol = texEarth * vec3(1.18, 1.04, 0.74);
  albedo = mix(albedo, beachCol, beachBand * 0.78);

  // Wet darkened shoreline rim right at water contact
  float wetRim = 1.0 - smoothstep(0.0, 0.11, abs(aboveWater));
  albedo *= mix(1.0, 0.62, wetRim * 0.78);

  // Alpine snow caps on high ridges & cold peaks (avoiding sheer vertical cliff walls)
  float snowHeight = smoothstep(1.62, 2.08, vWorldPos.y + (texMacro.r - 0.5) * 0.32);
  float snowMask = snowHeight * (1.0 - smoothstep(0.28, 0.56, slope)) * clamp(vExtra.y * 1.4 + 0.25, 0.0, 1.0);
  vec3 snowCol = vec3(0.74, 0.82, 0.92) * (0.92 + texMacro.g * 0.16);
  albedo = mix(albedo, snowCol, snowMask * 0.88);

  // 4-Season visual transition (0=Spring, 1=Summer, 2=Autumn, 3=Winter)
  float isSummer = 1.0 - step(0.5, abs(uSeasonIndex - 1.0));
  float isAutumn = 1.0 - step(0.5, abs(uSeasonIndex - 2.0));
  float isWinter = step(2.5, uSeasonIndex);
  float landMask = smoothstep(0.02, 0.16, aboveWater);
  albedo = mix(albedo, albedo * vec3(1.06, 1.04, 0.92), isSummer * landMask * 0.55);
  float foliageBiome = clamp(vBiome0.x + vBiome0.y + vBiome0.z, 0.0, 1.0);
  albedo = mix(albedo, albedo * vec3(1.24, 0.92, 0.56), isAutumn * landMask * foliageBiome * 0.65);
  float winterSnow = isWinter * landMask * (1.0 - smoothstep(0.26, 0.54, slope)) * (0.68 + texMacro.g * 0.28);
  albedo = mix(albedo, snowCol * vec3(0.96, 0.98, 1.02), clamp(winterSnow, 0.0, 0.86));

  // Subtle large-scale watercolor/parchment wash to unify repeated tile patterns
  albedo *= mix(vec3(0.84, 0.87, 0.91), vec3(1.16, 1.12, 1.05), texMacro);

  // Stylized warm-sun + cool-shadow lighting with subtle 3-band comic cel ramp
  vec3 L = normalize(uSunDir);
  float ndl = max(dot(N, L), 0.0);
  float celSoft =
    smoothstep(0.08, 0.24, ndl) * 0.34 +
    smoothstep(0.42, 0.62, ndl) * 0.38 +
    smoothstep(0.76, 0.92, ndl) * 0.28;
  float litDiff = mix(ndl, celSoft, 0.42) * vShadowAO;

  float hemiFactor = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 ambient = mix(uGroundColor, uSkyColor, hemiFactor) * (0.36 + 0.28 * vShadowAO);

  // Subtle cool rim highlight along ridges & cliff lips (linear space)
  vec3 V = normalize(cameraPosition - vWorldPos);
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * smoothstep(0.25, 0.85, N.y + 0.35);

  vec3 color = albedo * (ambient + uSunColor * litDiff * 1.12) + vec3(0.08, 0.16, 0.27) * rim * 0.16;

  // Restrained comic ink accent at cliff terrace edges / crevices (linear space)
  float creaseEdge = cliffMask * (1.0 - smoothstep(0.5, 0.72, slope));
  float inkCrease = clamp(creaseEdge * 0.24 + (1.0 - vShadowAO) * 0.1, 0.0, 0.36);
  color = mix(color, vec3(0.006, 0.009, 0.014), inkCrease);

  // 3-Tier GPU Fog of War mask (VISIBLE -> dimmed FOG -> dark UNEXPLORED shroud)
  float fogVis = sampleFogVisibility(wp);
  color = applyThreeTierFog(color, fogVis, texMacro.b);

  // Always-available crisp analytical dark hex-grid border (softened inside shroud)
  vec4 hexGrid = computeHexGridMask(wp);
  if (hexGrid.w > 0.5) {
    float gridVisScale = mix(0.22, 1.0, smoothstep(0.05, 0.45, fogVis)) * smoothstep(-0.04, 0.12, aboveWater);
    color = mix(color, color * 1.2 + vec3(0.012), hexGrid.y * gridVisScale);
    color = mix(color, color * vec3(0.22, 0.2, 0.16), hexGrid.x * gridVisScale);
  }

  // Atmospheric Nordic fjord fog
  float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
  color = mix(color, uFogColor, clamp(fogFactor, 0.0, 1.0));

  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function terrainCellSize(mapDiagonal: number): number {
  return Math.max(0.2, mapDiagonal / 420);
}

export function createTerrainMesh(
  field: TerrainField,
  patterns: TerrainPatternSet,
  initialGridMode: HexGridMode = "subtle",
  initialSeasonIndex = 0
): TerrainMeshBundle {
  const pad = 3.2;
  const minX = field.bounds.minX - pad;
  const maxX = field.bounds.maxX + pad;
  const minZ = field.bounds.minZ - pad;
  const maxZ = field.bounds.maxZ + pad;

  const spanX = maxX - minX;
  const spanZ = maxZ - minZ;
  const diag = Math.hypot(spanX, spanZ);
  const cellSize = terrainCellSize(diag);
  const segX = Math.max(32, Math.round(spanX / cellSize));
  const segZ = Math.max(24, Math.round(spanZ / cellSize));

  const cols = segX + 1;
  const rows = segZ + 1;
  const vertCount = cols * rows;

  const positions = new Float32Array(vertCount * 3);
  const heights = new Float32Array(vertCount);
  const normals = new Float32Array(vertCount * 3);
  const biome0 = new Float32Array(vertCount * 4);
  const biome1 = new Float32Array(vertCount * 4);
  const extra = new Float32Array(vertCount * 2);
  const shadowAO = new Float32Array(vertCount);

  const stepX = spanX / segX;
  const stepZ = spanZ / segZ;

  // 1. Sample heights & biome weights in one zero-allocation combined pass
  for (let iz = 0; iz < rows; iz++) {
    const z = minZ + iz * stepZ;
    for (let ix = 0; ix < cols; ix++) {
      const x = minX + ix * stepX;
      const idx = iz * cols + ix;
      const h = field.sampleVertexInto(x, z, heights, biome0, biome1, extra, idx);

      positions[idx * 3] = x;
      positions[idx * 3 + 1] = h;
      positions[idx * 3 + 2] = z;
    }
  }

  // 2. Smooth central-difference normals + fast heightfield sun-shadowing & valley AO
  const sunDir = new THREE.Vector3(0.55, 0.72, 0.42).normalize();
  const sunStepX = sunDir.x / stepX;
  const sunStepZ = sunDir.z / stepZ;

  for (let iz = 0; iz < rows; iz++) {
    const izPrev = Math.max(0, iz - 1);
    const izNext = Math.min(rows - 1, iz + 1);
    for (let ix = 0; ix < cols; ix++) {
      const ixPrev = Math.max(0, ix - 1);
      const ixNext = Math.min(cols - 1, ix + 1);
      const idx = iz * cols + ix;

      const hL = heights[iz * cols + ixPrev]!;
      const hR = heights[iz * cols + ixNext]!;
      const hD = heights[izPrev * cols + ix]!;
      const hU = heights[izNext * cols + ix]!;
      const hC = heights[idx]!;

      const dx = (hR - hL) / ((ixNext - ixPrev) * stepX || stepX);
      const dz = (hU - hD) / ((izNext - izPrev) * stepZ || stepZ);
      const invLen = 1 / Math.hypot(dx, 1, dz);
      normals[idx * 3] = -dx * invLen;
      normals[idx * 3 + 1] = invLen;
      normals[idx * 3 + 2] = -dz * invLen;

      // Valley ambient occlusion from local 4-neighbor concavity
      const avgNeighbor = (hL + hR + hD + hU) * 0.25;
      const concavity = Math.max(0, avgNeighbor - hC);
      const ao = Math.max(0.7, 1.0 - concavity * 1.65);

      // Soft directional hill/mountain shadow (4 short steps along terrain grid toward sun)
      let occ = 0;
      for (let s = 1; s <= 6; s++) {
        const dist = s * 0.65;
        const sx = Math.round(ix + sunStepX * dist);
        const sz = Math.round(iz + sunStepZ * dist);
        if (sx < 0 || sx >= cols || sz < 0 || sz >= rows) break;
        const sampleH = heights[sz * cols + sx]!;
        const rayH = hC + sunDir.y * dist * 0.92;
        if (sampleH > rayH) {
          occ = Math.max(occ, Math.min(1, (sampleH - rayH) * 1.45));
        }
      }

      shadowAO[idx] = ao * (1.0 - occ * 0.5);
    }
  }

  // 3. Build indexed triangle grid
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

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute("aBiome0", new THREE.BufferAttribute(biome0, 4));
  geometry.setAttribute("aBiome1", new THREE.BufferAttribute(biome1, 4));
  geometry.setAttribute("aExtra", new THREE.BufferAttribute(extra, 2));
  geometry.setAttribute("aShadowAO", new THREE.BufferAttribute(shadowAO, 1));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeBoundingSphere();

  const tileDataTex = new THREE.DataTexture(
    field.tileData,
    field.axialBounds.widthQ,
    field.axialBounds.heightR,
    THREE.RGBAFormat
  );
  tileDataTex.minFilter = THREE.NearestFilter;
  tileDataTex.magFilter = THREE.NearestFilter;
  tileDataTex.generateMipmaps = false;
  tileDataTex.needsUpdate = true;

  // Padded (widthQ + 2) x (heightR + 2) nearest-sampled Fog-of-War texture (0=UNEXPLORED, 128=FOG, 255=VISIBLE)
  // Interpolated isotropically in shader across 3-hex equilateral barycentric triangles
  const fogW = field.axialBounds.widthQ + 2;
  const fogH = field.axialBounds.heightR + 2;
  const fogData = new Uint8Array(fogW * fogH * 4);
  for (let i = 0; i < fogW * fogH; i++) {
    fogData[i * 4] = 255;
    fogData[i * 4 + 3] = 255;
  }
  const fogTex = new THREE.DataTexture(fogData, fogW, fogH, THREE.RGBAFormat);
  fogTex.minFilter = THREE.NearestFilter;
  fogTex.magFilter = THREE.NearestFilter;
  fogTex.generateMipmaps = false;
  fogTex.needsUpdate = true;

  const material = new THREE.ShaderMaterial({
    vertexShader: TERRAIN_VERTEX_SHADER,
    fragmentShader: TERRAIN_FRAGMENT_SHADER,
    uniforms: {
      uMeadowTex: { value: patterns.meadow },
      uWoodlandTex: { value: patterns.woodland },
      uHighlandTex: { value: patterns.highland },
      uCliffTex: { value: patterns.cliffStrata },
      uEarthTex: { value: patterns.earthCoast },
      uMacroTex: { value: patterns.macroWash },
      uTileDataTex: { value: tileDataTex },
      uFogTex: { value: fogTex },
      uFogTexSize: { value: new THREE.Vector2(fogW, fogH) },
      uFogEnabled: { value: 0.0 },
      uAxialMin: { value: new THREE.Vector2(field.axialBounds.minQ, field.axialBounds.minR) },
      uAxialSize: { value: new THREE.Vector2(field.axialBounds.widthQ, field.axialBounds.heightR) },
      uHexRadius: { value: field.hexRadius },
      uGridMode: { value: hexGridModeToUniform(initialGridMode) },
      uSunDir: { value: sunDir },
      uSunColor: { value: new THREE.Color(0xffe0b0) },
      uSkyColor: { value: new THREE.Color(0xa9c3d8) },
      uGroundColor: { value: new THREE.Color(0x3a3530) },
      uFogColor: { value: new THREE.Color(0x162738) },
      uFogDensity: {
        value:
          0.0085 *
          Math.min(
            1,
            52 /
              Math.max(
                52,
                Math.hypot(
                  field.bounds.maxX - field.bounds.minX,
                  field.bounds.maxZ - field.bounds.minZ
                )
              )
          )
      },
      uWaterLevel: { value: WATER_LEVEL },
      uSeasonIndex: { value: initialSeasonIndex }
    }
  });

  const mesh = new THREE.Mesh(geometry, material);

  const updateVisibility = (tiers: Uint8Array | null): void => {
    if (!tiers) {
      material.uniforms.uFogEnabled!.value = 0.0;
      return;
    }
    material.uniforms.uFogEnabled!.value = 1.0;
    fogData.fill(0);
    const { minQ, minR } = field.axialBounds;
    const { tiles } = field.hexMap;
    for (let i = 0; i < tiles.length; i++) {
      const t = tiles[i]!;
      const col = t.q - minQ + 1;
      const row = t.r - minR + 1;
      const tier = tiers[i] ?? 0;
      const v = tier >= 2 ? 255 : tier === 1 ? 128 : 0;
      const off = (row * fogW + col) * 4;
      fogData[off] = v;
      fogData[off + 1] = v;
      fogData[off + 2] = v;
      fogData[off + 3] = 255;
    }
    fogTex.needsUpdate = true;
  };

  return {
    mesh,
    tileDataTex,
    fogTex,
    setHexGridMode(mode: HexGridMode): void {
      material.uniforms.uGridMode!.value = hexGridModeToUniform(mode);
    },
    setSeason(seasonIndex: number): void {
      material.uniforms.uSeasonIndex!.value = seasonIndex;
    },
    setSeasonLight(sun: number, sky: number, ground: number): void {
      (material.uniforms.uSunColor!.value as THREE.Color).setHex(sun);
      (material.uniforms.uSkyColor!.value as THREE.Color).setHex(sky);
      (material.uniforms.uGroundColor!.value as THREE.Color).setHex(ground);
    },
    updateVisibility,
    dispose(): void {
      geometry.dispose();
      material.dispose();
      tileDataTex.dispose();
      fogTex.dispose();
    }
  };
}
