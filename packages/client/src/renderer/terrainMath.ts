import {
  axialToWorld,
  hasRiverOnEdge,
  worldToAxial,
  type AxialCoord,
  type HexDirection,
  type HexMap,
  type MapTile,
  type TerrainType
} from "@raventide/engine";

export const HEX_RADIUS = 1.0;
export const WATER_LEVEL = 0.08;

const SQRT3 = Math.sqrt(3);
const HALF_SQRT3 = SQRT3 * 0.5;
const OUT_OF_MAP_HEIGHT = -0.72;

export type HexGridMode = "bold" | "subtle" | "off";

export function cycleHexGridMode(mode: HexGridMode): HexGridMode {
  switch (mode) {
    case "bold":
      return "subtle";
    case "subtle":
      return "off";
    case "off":
      return "bold";
  }
}

export const TERRAIN_TYPE_INDEX: Readonly<Record<TerrainType, number>> = {
  DEEP_SEA: 0,
  COAST: 1,
  FARMLAND: 2,
  LIGHT_FOREST: 3,
  DENSE_FOREST: 4,
  HILLS: 5,
  MOUNTAINS: 6,
  TUNDRA: 7,
  SETTLEMENT: 8
};

export const TERRAIN_BASE_HEIGHT: Readonly<Record<TerrainType, number>> = {
  DEEP_SEA: -0.64,
  COAST: -0.2,
  FARMLAND: 0.42,
  LIGHT_FOREST: 0.48,
  DENSE_FOREST: 0.54,
  TUNDRA: 0.5,
  SETTLEMENT: 0.46,
  HILLS: 1.12,
  MOUNTAINS: 2.02
};

export function getTileBaseHeight(tile: MapTile): number {
  if (tile.terrain === "MOUNTAINS" && tile.isPass) {
    return 1.48;
  }
  return TERRAIN_BASE_HEIGHT[tile.terrain];
}

export function hashCoords(q: number, r: number): number {
  let h = (Math.imul(q, 374761393) + Math.imul(r, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 0xffffffff;
}

function hashInt2(ix: number, iz: number): number {
  let h = (Math.imul(ix, 1597334677) ^ Math.imul(iz, 3812015801)) | 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  return ((h ^ (h >>> 16)) >>> 0) / 0xffffffff;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function valueNoise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);

  const a = hashInt2(ix, iz);
  const b = hashInt2(ix + 1, iz);
  const c = hashInt2(ix, iz + 1);
  const d = hashInt2(ix + 1, iz + 1);

  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

export function fbm2D(x: number, z: number): number {
  let sum = 0;
  let amp = 0.55;
  let freq = 1.0;
  let norm = 0;
  for (let i = 0; i < 3; i++) {
    sum += (valueNoise2D(x * freq, z * freq) * 2 - 1) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.07;
  }
  return sum / norm;
}

export function hexEdgeDistance(x: number, z: number, hexRadius = HEX_RADIUS): number {
  const coord = worldToAxial(x, z, hexRadius);
  const center = axialToWorld(coord, hexRadius);
  const lx = x - center.x;
  const lz = z - center.z;
  const apothem = hexRadius * HALF_SQRT3;
  const d0 = Math.abs(lx);
  const d1 = Math.abs(0.5 * lx + HALF_SQRT3 * lz);
  const d2 = Math.abs(-0.5 * lx + HALF_SQRT3 * lz);
  return Math.max(d0, d1, d2) / apothem;
}

export interface WorldBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly centerX: number;
  readonly centerZ: number;
}

export interface AxialBounds {
  readonly minQ: number;
  readonly maxQ: number;
  readonly minR: number;
  readonly maxR: number;
  readonly widthQ: number;
  readonly heightR: number;
}

export interface BiomeSample {
  /** Weights: [farmland, lightForest, denseForest, hills] */
  readonly w0: readonly [number, number, number, number];
  /** Weights: [mountains, tundra, settlement, waterCoast] */
  readonly w1: readonly [number, number, number, number];
  /** [passFactor, alpineSnowFactor] */
  readonly extra: readonly [number, number];
}

export interface TerrainField {
  readonly hexMap: HexMap;
  readonly hexRadius: number;
  readonly bounds: WorldBounds;
  readonly axialBounds: AxialBounds;
  readonly tileData: Uint8Array;
  readonly tileCenters: Float32Array;
  sampleHeight(x: number, z: number): number;
  sampleSurfaceY(coord: AxialCoord): number;
  sampleBiome(x: number, z: number): BiomeSample;
  sampleVertexInto(
    x: number,
    z: number,
    heights: Float32Array,
    biome0: Float32Array,
    biome1: Float32Array,
    extra: Float32Array,
    idx: number
  ): number;
  pickTileFromWorldPoint(x: number, z: number): MapTile | null;
}

function tileRoughnessAmp(tile: MapTile): number {
  switch (tile.terrain) {
    case "DEEP_SEA":
      return 0.05;
    case "COAST":
      return 0.04;
    case "SETTLEMENT":
      return 0.025;
    case "FARMLAND":
      return 0.085;
    case "TUNDRA":
      return 0.095;
    case "LIGHT_FOREST":
      return 0.1;
    case "DENSE_FOREST":
      return 0.12;
    case "HILLS":
      return 0.22;
    case "MOUNTAINS":
      return tile.isPass ? 0.13 : 0.34;
  }
}

function pointToSegmentDistSq(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  if (lenSq <= 1e-8) {
    const dx = px - ax;
    const dz = pz - az;
    return dx * dx + dz * dz;
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lenSq));
  const cx = ax + abx * t;
  const cz = az + abz * t;
  const dx = px - cx;
  const dz = pz - cz;
  return dx * dx + dz * dz;
}

const EDGE_COS0 = new Float64Array(6);
const EDGE_SIN0 = new Float64Array(6);
const EDGE_COS1 = new Float64Array(6);
const EDGE_SIN1 = new Float64Array(6);
for (let d = 0; d < 6; d++) {
  const a0 = (d * Math.PI) / 3 - Math.PI / 6;
  const a1 = (d * Math.PI) / 3 + Math.PI / 6;
  EDGE_COS0[d] = Math.cos(a0);
  EDGE_SIN0[d] = Math.sin(a0);
  EDGE_COS1[d] = Math.cos(a1);
  EDGE_SIN1[d] = Math.sin(a1);
}

export function hexEdgeEndpoints(
  cx: number,
  cz: number,
  dir: HexDirection,
  radius: number
): [number, number, number, number] {
  return [
    cx + EDGE_COS0[dir]! * radius,
    cz + EDGE_SIN0[dir]! * radius,
    cx + EDGE_COS1[dir]! * radius,
    cz + EDGE_SIN1[dir]! * radius
  ];
}

export function createTerrainField(hexMap: HexMap, hexRadius = HEX_RADIUS): TerrainField {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  let minQ = Infinity;
  let maxQ = -Infinity;
  let minR = Infinity;
  let maxR = -Infinity;

  const tileCenters = new Float32Array(hexMap.tiles.length * 3);

  for (let i = 0; i < hexMap.tiles.length; i++) {
    const tile = hexMap.tiles[i]!;
    const { x, z } = axialToWorld(tile, hexRadius);
    tileCenters[i * 3] = x;
    tileCenters[i * 3 + 1] = getTileBaseHeight(tile);
    tileCenters[i * 3 + 2] = z;

    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;

    if (tile.q < minQ) minQ = tile.q;
    if (tile.q > maxQ) maxQ = tile.q;
    if (tile.r < minR) minR = tile.r;
    if (tile.r > maxR) maxR = tile.r;
  }

  const widthQ = Math.max(1, maxQ - minQ + 1);
  const heightR = Math.max(1, maxR - minR + 1);
  const tileData = new Uint8Array(widthQ * heightR * 4);
  const tileIndexLookup = new Int32Array(widthQ * heightR).fill(-1);

  for (let i = 0; i < hexMap.tiles.length; i++) {
    const tile = hexMap.tiles[i]!;
    const col = tile.q - minQ;
    const row = tile.r - minR;
    const cell = row * widthQ + col;
    tileIndexLookup[cell] = i;

    const offset = cell * 4;
    tileData[offset] = 255;
    tileData[offset + 1] = TERRAIN_TYPE_INDEX[tile.terrain];
    tileData[offset + 2] = tile.isPass ? 255 : Math.min(254, tile.elevation * 64);
    tileData[offset + 3] = tile.riverEdges & 0x3f;
  }

  const lookupTile = (q: number, r: number): MapTile | null => {
    const col = q - minQ;
    const row = r - minR;
    if (col < 0 || col >= widthQ || row < 0 || row >= heightR) {
      return null;
    }
    const idx = tileIndexLookup[row * widthQ + col]!;
    return idx >= 0 ? hexMap.tiles[idx]! : null;
  };

  const bounds: WorldBounds = {
    minX,
    maxX,
    minZ,
    maxZ,
    centerX: (minX + maxX) * 0.5,
    centerZ: (minZ + maxZ) * 0.5
  };

  const axialBounds: AxialBounds = {
    minQ,
    maxQ,
    minR,
    maxR,
    widthQ,
    heightR
  };

  const invRadius = 1 / hexRadius;
  const sqrt3Over3 = SQRT3 / 3;
  const twoThirds = 2 / 3;
  const oneThird = 1 / 3;

  // Reusable scratch tuple for zero-allocation axial rounding in hot loops
  let outQ = 0;
  let outR = 0;
  const worldToAxialFast = (wx: number, wz: number): void => {
    const qf = (sqrt3Over3 * wx - oneThird * wz) * invRadius;
    const rf = twoThirds * wz * invRadius;
    const sf = -qf - rf;
    let rq = Math.round(qf);
    let rr = Math.round(rf);
    const rs = Math.round(sf);
    const qDiff = Math.abs(rq - qf);
    const rDiff = Math.abs(rr - rf);
    const sDiff = Math.abs(rs - sf);
    if (qDiff > rDiff && qDiff > sDiff) {
      rq = -rr - rs;
    } else if (rDiff > sDiff) {
      rr = -rq - rs;
    }
    outQ = rq;
    outR = rr;
  };

  // Precomputed flat neighbor deltas & per-tile base heights for cache-friendly hot-loop access
  const dirQ = [0, 1, 0, -1, -1, 0, 1];
  const dirR = [0, 0, 1, 1, 0, -1, -1];
  const tileBaseHeights = new Float32Array(hexMap.tiles.length);
  const tileTerrainIds = new Uint8Array(hexMap.tiles.length);
  const tileIsPass = new Uint8Array(hexMap.tiles.length);
  const tileRiverEdges = new Uint8Array(hexMap.tiles.length);
  const nearRiverWidth = widthQ + 2;
  const nearRiverHeight = heightR + 2;
  const nearRiverGrid = new Uint8Array(nearRiverWidth * nearRiverHeight);

  for (let i = 0; i < hexMap.tiles.length; i++) {
    const t = hexMap.tiles[i]!;
    const macroLift =
      t.terrain === "DEEP_SEA" || t.terrain === "COAST" || t.terrain === "MOUNTAINS"
        ? 0
        : fbm2D(tileCenters[i * 3]! * 0.17 + 5.7, tileCenters[i * 3 + 2]! * 0.17 - 9.2) * 0.3 + 0.12;
    tileBaseHeights[i] = getTileBaseHeight(t) + macroLift;
    tileTerrainIds[i] = TERRAIN_TYPE_INDEX[t.terrain];
    tileIsPass[i] = t.isPass ? 1 : 0;
    tileRiverEdges[i] = t.riverEdges;
    if (t.riverEdges !== 0) {
      for (let k = 0; k < 7; k++) {
        const ncol = t.q + dirQ[k]! - minQ + 1;
        const nrow = t.r + dirR[k]! - minR + 1;
        if (ncol >= 0 && ncol < nearRiverWidth && nrow >= 0 && nrow < nearRiverHeight) {
          nearRiverGrid[nrow * nearRiverWidth + ncol] = 1;
        }
      }
    }
  }

  const lookupIndex = (q: number, r: number): number => {
    const col = q - minQ;
    const row = r - minR;
    if (col < 0 || col >= widthQ || row < 0 || row >= heightR) {
      return -1;
    }
    return tileIndexLookup[row * widthQ + col]!;
  };

  const apothem = hexRadius * HALF_SQRT3;
  const invApothem = 1 / apothem;
  const riverCarveRadius = 0.35 * hexRadius;
  const riverCarveRadiusSq = riverCarveRadius * riverCarveRadius;

  const applyTileHeightDetail = (x: number, z: number, baseH: number): number => {
    let h = baseH;
    worldToAxialFast(x, z);
    const exactQ = outQ;
    const exactR = outR;
    const exactIdx = lookupIndex(exactQ, exactR);
    const exactTile = exactIdx >= 0 ? hexMap.tiles[exactIdx]! : null;

    const cx = hexRadius * SQRT3 * (exactQ + exactR * 0.5);
    const cz = hexRadius * 1.5 * exactR;
    const lx = x - cx;
    const lz = z - cz;
    const d0 = Math.abs(lx);
    const d1 = Math.abs(0.5 * lx + HALF_SQRT3 * lz);
    const d2 = Math.abs(-0.5 * lx + HALF_SQRT3 * lz);
    const edgeNorm = Math.max(d0, d1, d2) * invApothem;
    const edgeFade = smoothstep(0.95, 0.38, edgeNorm);

    const detail = fbm2D(x * 0.85, z * 0.85);
    h += detail * 0.05;

    if (exactTile) {
      const amp = tileRoughnessAmp(exactTile);

      if (exactTile.terrain === "DEEP_SEA" || exactTile.terrain === "COAST") {
        h += detail * (amp - 0.05) * edgeFade;
        const maxWaterFloor = exactTile.terrain === "COAST" ? WATER_LEVEL - 0.08 : WATER_LEVEL - 0.32;
        if (h > maxWaterFloor) {
          h += (maxWaterFloor - h) * edgeFade;
        }
      } else {
        const radial = Math.min(1, Math.sqrt(lx * lx + lz * lz) * invRadius);

        if (exactTile.terrain === "MOUNTAINS" && !exactTile.isPass) {
          const peakLift = (1 - radial * radial) * 0.42 * edgeFade;
          const ridge = Math.abs(fbm2D(x * 1.45 + 3.1, z * 1.45 - 2.3)) * 0.26 * edgeFade;
          h += peakLift + ridge + detail * (amp * 0.6 - 0.05) * edgeFade;
        } else if (exactTile.terrain === "MOUNTAINS" && exactTile.isPass) {
          const saddleDip = (1 - radial) * -0.14 * edgeFade;
          h += saddleDip + detail * (amp - 0.05) * edgeFade;
        } else if (exactTile.terrain === "HILLS") {
          const mound = (1 - radial * radial) * 0.26 * edgeFade;
          h += mound + detail * (amp - 0.05) * edgeFade;
        } else {
          h += detail * (amp - 0.05) * edgeFade;
        }

        const landFloor = WATER_LEVEL + 0.12;
        if (h < landFloor) {
          const landFloorFade = smoothstep(0.76, 0.38, edgeNorm);
          h += (landFloor - h) * landFloorFade;
        }
      }
    } else {
      const outFloor = WATER_LEVEL - 0.35;
      if (h > outFloor) {
        h += (outFloor - h) * edgeFade;
      }
    }

    const rCol = exactQ - minQ + 1;
    const rRow = exactR - minR + 1;
    if (
      rCol >= 0 &&
      rCol < nearRiverWidth &&
      rRow >= 0 &&
      rRow < nearRiverHeight &&
      nearRiverGrid[rRow * nearRiverWidth + rCol] === 1
    ) {
      let minRiverDistSq = riverCarveRadiusSq;
      for (let k = 0; k < 7; k++) {
        const nIdx = lookupIndex(exactQ + dirQ[k]!, exactR + dirR[k]!);
        if (nIdx < 0) continue;
        const rMask = tileRiverEdges[nIdx]!;
        if (rMask === 0) continue;
        const ncx = tileCenters[nIdx * 3]!;
        const ncz = tileCenters[nIdx * 3 + 2]!;
        for (let d = 0; d < 6; d++) {
          if ((rMask & (1 << d)) === 0) continue;
          const ax = ncx + EDGE_COS0[d]! * hexRadius;
          const az = ncz + EDGE_SIN0[d]! * hexRadius;
          const bx = ncx + EDGE_COS1[d]! * hexRadius;
          const bz = ncz + EDGE_SIN1[d]! * hexRadius;
          const dSq = pointToSegmentDistSq(x, z, ax, az, bx, bz);
          if (dSq < minRiverDistSq) minRiverDistSq = dSq;
        }
      }
      if (minRiverDistSq < riverCarveRadiusSq) {
        const carve = smoothstep(riverCarveRadius, 0.0, Math.sqrt(minRiverDistSq));
        h -= carve * 0.11;
      }
    }

    return h;
  };

  const sampleHeight = (x: number, z: number): number => {
    const warpX = fbm2D(x * 0.52 + 11.3, z * 0.52 - 4.7) * 0.14 * hexRadius;
    const warpZ = fbm2D(x * 0.52 - 7.1, z * 0.52 + 13.9) * 0.14 * hexRadius;
    const sx = x + warpX;
    const sz = z + warpZ;
    worldToAxialFast(sx, sz);
    const cq = outQ;
    const cr = outR;

    const cIdx = lookupIndex(cq, cr);
    const centerH = cIdx >= 0 ? tileBaseHeights[cIdx]! : OUT_OF_MAP_HEIGHT;

    let weightedH = 0;
    let totalW = 0;

    for (let k = 0; k < 7; k++) {
      const q = cq + dirQ[k]!;
      const r = cr + dirR[k]!;
      const idx = lookupIndex(q, r);
      const h = idx >= 0 ? tileBaseHeights[idx]! : OUT_OF_MAP_HEIGHT;

      const wx = hexRadius * SQRT3 * (q + r * 0.5);
      const wz = hexRadius * 1.5 * r;
      const dx = sx - wx;
      const dz = sz - wz;
      const dist = Math.sqrt(dx * dx + dz * dz) * invRadius;

      const w = smoothstep(1.26, 0.34, dist);
      if (w > 0) {
        weightedH += h * w;
        totalW += w;
      }
    }

    const baseH = totalW > 0 ? weightedH / totalW : centerH;
    return applyTileHeightDetail(x, z, baseH);
  };

  /**
   * Combined zero-allocation height + biome sampler sharing warp noise and the
   * 7-hex neighborhood loop for fast terrain mesh generation.
   */
  const sampleVertexInto = (
    x: number,
    z: number,
    heights: Float32Array,
    biome0: Float32Array,
    biome1: Float32Array,
    extra: Float32Array,
    idx: number
  ): number => {
    const warpX = fbm2D(x * 0.52 + 11.3, z * 0.52 - 4.7) * 0.14 * hexRadius;
    const warpZ = fbm2D(x * 0.52 - 7.1, z * 0.52 + 13.9) * 0.14 * hexRadius;
    const sx = x + warpX;
    const sz = z + warpZ;
    worldToAxialFast(sx, sz);
    const cq = outQ;
    const cr = outR;

    const cIdx = lookupIndex(cq, cr);
    const centerH = cIdx >= 0 ? tileBaseHeights[cIdx]! : OUT_OF_MAP_HEIGHT;

    let weightedH = 0;
    let totalHW = 0;
    let farmland = 0;
    let lightForest = 0;
    let denseForest = 0;
    let hills = 0;
    let mountains = 0;
    let tundra = 0;
    let settlement = 0;
    let waterCoast = 0;
    let passW = 0;
    let snowW = 0;
    let totalBW = 0;

    for (let k = 0; k < 7; k++) {
      const q = cq + dirQ[k]!;
      const r = cr + dirR[k]!;
      const tIdx = lookupIndex(q, r);
      const h = tIdx >= 0 ? tileBaseHeights[tIdx]! : OUT_OF_MAP_HEIGHT;

      const wx = hexRadius * SQRT3 * (q + r * 0.5);
      const wz = hexRadius * 1.5 * r;
      const dx = sx - wx;
      const dz = sz - wz;
      const dist = Math.sqrt(dx * dx + dz * dz) * invRadius;

      const hw = smoothstep(1.26, 0.34, dist);
      if (hw > 0) {
        weightedH += h * hw;
        totalHW += hw;
      }

      const b0 = smoothstep(1.18, 0.36, dist);
      const bw = b0 * b0;
      if (bw > 0) {
        totalBW += bw;
        if (tIdx < 0) {
          waterCoast += bw;
        } else {
          const tid = tileTerrainIds[tIdx]!;
          if (tid === 2) farmland += bw;
          else if (tid === 3) lightForest += bw;
          else if (tid === 4) denseForest += bw;
          else if (tid === 5) hills += bw;
          else if (tid === 6) {
            mountains += bw;
            if (tileIsPass[tIdx] === 1) passW += bw;
            else snowW += bw;
          } else if (tid === 7) {
            tundra += bw;
            snowW += bw * 0.25;
          } else if (tid === 8) {
            settlement += bw;
          } else {
            waterCoast += bw;
          }
        }
      }
    }

    const baseH = totalHW > 0 ? weightedH / totalHW : centerH;
    const h = applyTileHeightDetail(x, z, baseH);

    heights[idx] = h;
    const invBW = totalBW > 0 ? 1 / totalBW : 1;
    const o4 = idx * 4;
    biome0[o4] = farmland * invBW;
    biome0[o4 + 1] = lightForest * invBW;
    biome0[o4 + 2] = denseForest * invBW;
    biome0[o4 + 3] = hills * invBW;
    biome1[o4] = mountains * invBW;
    biome1[o4 + 1] = tundra * invBW;
    biome1[o4 + 2] = settlement * invBW;
    biome1[o4 + 3] = waterCoast * invBW;
    const o2 = idx * 2;
    extra[o2] = passW * invBW;
    extra[o2 + 1] = snowW * invBW;
    return h;
  };

  // Update exact sculpted center surface heights in tileCenters
  for (let i = 0; i < hexMap.tiles.length; i++) {
    const x = tileCenters[i * 3]!;
    const z = tileCenters[i * 3 + 2]!;
    tileCenters[i * 3 + 1] = sampleHeight(x, z);
  }

  const sampleSurfaceY = (coord: AxialCoord): number => {
    const idx = hexMap.getTileIndex(coord.q, coord.r);
    if (idx !== -1) {
      return tileCenters[idx * 3 + 1]!;
    }
    const pos = axialToWorld(coord, hexRadius);
    return sampleHeight(pos.x, pos.z);
  };

  const sampleBiome = (x: number, z: number): BiomeSample => {
    const warpX = fbm2D(x * 0.52 + 11.3, z * 0.52 - 4.7) * 0.14 * hexRadius;
    const warpZ = fbm2D(x * 0.52 - 7.1, z * 0.52 + 13.9) * 0.14 * hexRadius;
    const sx = x + warpX;
    const sz = z + warpZ;
    worldToAxialFast(sx, sz);
    const cq = outQ;
    const cr = outR;

    let farmland = 0;
    let lightForest = 0;
    let denseForest = 0;
    let hills = 0;
    let mountains = 0;
    let tundra = 0;
    let settlement = 0;
    let waterCoast = 0;
    let passW = 0;
    let snowW = 0;
    let totalW = 0;

    for (let k = 0; k < 7; k++) {
      const q = cq + dirQ[k]!;
      const r = cr + dirR[k]!;
      const tIdx = lookupIndex(q, r);
      const wx = hexRadius * SQRT3 * (q + r * 0.5);
      const wz = hexRadius * 1.5 * r;
      const dx = sx - wx;
      const dz = sz - wz;
      const dist = Math.sqrt(dx * dx + dz * dz) * invRadius;
      const w0 = smoothstep(1.18, 0.36, dist);
      const w = w0 * w0;
      if (w <= 0) continue;
      totalW += w;

      if (tIdx < 0) {
        waterCoast += w;
      } else {
        const tid = tileTerrainIds[tIdx]!;
        if (tid === 2) farmland += w;
        else if (tid === 3) lightForest += w;
        else if (tid === 4) denseForest += w;
        else if (tid === 5) hills += w;
        else if (tid === 6) {
          mountains += w;
          if (tileIsPass[tIdx] === 1) passW += w;
          else snowW += w;
        } else if (tid === 7) {
          tundra += w;
          snowW += w * 0.25;
        } else if (tid === 8) {
          settlement += w;
        } else {
          waterCoast += w;
        }
      }
    }

    const inv = totalW > 0 ? 1 / totalW : 1;
    return {
      w0: [farmland * inv, lightForest * inv, denseForest * inv, hills * inv],
      w1: [mountains * inv, tundra * inv, settlement * inv, waterCoast * inv],
      extra: [passW * inv, snowW * inv]
    };
  };

  const pickTileFromWorldPoint = (x: number, z: number): MapTile | null => {
    const coord = worldToAxial(x, z, hexRadius);
    return lookupTile(coord.q, coord.r);
  };

  return {
    hexMap,
    hexRadius,
    bounds,
    axialBounds,
    tileData,
    tileCenters,
    sampleHeight,
    sampleSurfaceY,
    sampleBiome,
    sampleVertexInto,
    pickTileFromWorldPoint
  };
}

export interface Vec3Like {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface TerrainRaycastHit {
  readonly distance: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly surface: "terrain" | "water";
}

export function raycastTerrain(
  rayOrigin: Vec3Like,
  rayDir: Vec3Like,
  field: TerrainField
): TerrainRaycastHit | null {
  const dirLen = Math.hypot(rayDir.x, rayDir.y, rayDir.z);
  if (dirLen <= 1e-8) {
    return null;
  }
  const dx = rayDir.x / dirLen;
  const dy = rayDir.y / dirLen;
  const dz = rayDir.z / dirLen;
  const ox = rayOrigin.x;
  const oy = rayOrigin.y;
  const oz = rayOrigin.z;

  const pad = field.hexRadius * 3.2;
  const minX = field.bounds.minX - pad;
  const maxX = field.bounds.maxX + pad;
  const minZ = field.bounds.minZ - pad;
  const maxZ = field.bounds.maxZ + pad;
  const minY = -1.5;
  const maxY = 4.2;

  let tMin = -Infinity;
  let tMax = Infinity;

  if (Math.abs(dx) < 1e-8) {
    if (ox < minX || ox > maxX) return null;
  } else {
    const inv = 1 / dx;
    let t1 = (minX - ox) * inv;
    let t2 = (maxX - ox) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
  }

  if (Math.abs(dy) < 1e-8) {
    if (oy < minY || oy > maxY) return null;
  } else {
    const inv = 1 / dy;
    let t1 = (minY - oy) * inv;
    let t2 = (maxY - oy) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
  }

  if (Math.abs(dz) < 1e-8) {
    if (oz < minZ || oz > maxZ) return null;
  } else {
    const inv = 1 / dz;
    let t1 = (minZ - oz) * inv;
    let t2 = (maxZ - oz) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
  }

  if (tMax < 0 || tMin > tMax) {
    return null;
  }

  const tStart = Math.max(0, tMin);
  const tEnd = tMax;

  let tWater = Infinity;
  if (Math.abs(dy) > 1e-6) {
    const tw = (WATER_LEVEL - oy) / dy;
    if (tw >= tStart && tw <= tEnd) {
      const wx = ox + dx * tw;
      const wz = oz + dz * tw;
      if (wx >= minX && wx <= maxX && wz >= minZ && wz <= maxZ) {
        tWater = tw;
      }
    }
  }

  const marchEnd = Math.min(tEnd, tWater);
  const baseStep = 0.14 * field.hexRadius;
  const span = marchEnd - tStart;
  const step = Math.max(baseStep, span / 240);

  let prevT = tStart;
  const startX = ox + dx * prevT;
  const startY = oy + dy * prevT;
  const startZ = oz + dz * prevT;
  if (startY <= field.sampleHeight(startX, startZ)) {
    return {
      distance: prevT,
      x: startX,
      y: field.sampleHeight(startX, startZ),
      z: startZ,
      surface: "terrain"
    };
  }

  while (prevT < marchEnd) {
    const currT = Math.min(prevT + step, marchEnd);
    const cx = ox + dx * currT;
    const cy = oy + dy * currT;
    const cz = oz + dz * currT;

    if (cy <= field.sampleHeight(cx, cz)) {
      let lo = prevT;
      let hi = currT;
      for (let b = 0; b < 8; b++) {
        const mid = (lo + hi) * 0.5;
        const mx = ox + dx * mid;
        const my = oy + dy * mid;
        const mz = oz + dz * mid;
        if (my <= field.sampleHeight(mx, mz)) {
          hi = mid;
        } else {
          lo = mid;
        }
      }
      const hitT = (lo + hi) * 0.5;
      const hx = ox + dx * hitT;
      const hz = oz + dz * hitT;
      return {
        distance: hitT,
        x: hx,
        y: field.sampleHeight(hx, hz),
        z: hz,
        surface: "terrain"
      };
    }

    if (currT >= marchEnd) {
      break;
    }
    prevT = currT;
  }

  if (Number.isFinite(tWater)) {
    return {
      distance: tWater,
      x: ox + dx * tWater,
      y: WATER_LEVEL,
      z: oz + dz * tWater,
      surface: "water"
    };
  }

  return null;
}

export interface RiverPoint3D {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface RiverEdgeRef {
  readonly q: number;
  readonly r: number;
  readonly dir: HexDirection;
}

export interface RiverEdgePolyline {
  readonly edgeCount: number;
  readonly edges: readonly RiverEdgeRef[];
  readonly points: readonly RiverPoint3D[];
}

interface RiverGraphVertex {
  readonly key: string;
  readonly x: number;
  readonly z: number;
  readonly edges: number[];
}

interface RiverGraphEdge {
  readonly id: number;
  readonly v0: number;
  readonly v1: number;
  readonly ref: RiverEdgeRef;
}

function catmullRom1D(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

export function computeRiverEdgePolylines(
  hexMap: HexMap,
  field: TerrainField,
  hexRadius = field.hexRadius
): RiverEdgePolyline[] {
  const radius = hexRadius;
  const useFieldCenters = radius === field.hexRadius;
  const invR = 1 / radius;
  const vertexByKey = new Map<string, number>();
  const vertices: RiverGraphVertex[] = [];
  const seenEdgeKeys = new Set<string>();
  const edges: RiverGraphEdge[] = [];

  const getOrCreateVertex = (x: number, z: number): number => {
    const qx = Math.round(x * invR * 10_000);
    const qz = Math.round(z * invR * 10_000);
    const key = `${qx},${qz}`;
    const existing = vertexByKey.get(key);
    if (existing !== undefined) {
      return existing;
    }
    const id = vertices.length;
    vertices.push({ key, x, z, edges: [] });
    vertexByKey.set(key, id);
    return id;
  };

  // Deduplicate all canonical river edges across hexMap tiles
  for (let i = 0; i < hexMap.tiles.length; i++) {
    const tile = hexMap.tiles[i]!;
    if (tile.riverEdges === 0) continue;

    let cx: number;
    let cz: number;
    if (useFieldCenters) {
      cx = field.tileCenters[i * 3]!;
      cz = field.tileCenters[i * 3 + 2]!;
    } else {
      const center = axialToWorld(tile, radius);
      cx = center.x;
      cz = center.z;
    }

    for (let d = 0; d < 6; d++) {
      const dir = d as HexDirection;
      if (!hasRiverOnEdge(tile.riverEdges, dir)) continue;

      const [ax, az, bx, bz] = hexEdgeEndpoints(cx, cz, dir, radius);
      const v0 = getOrCreateVertex(ax, az);
      const v1 = getOrCreateVertex(bx, bz);
      const lo = v0 < v1 ? v0 : v1;
      const hi = v0 < v1 ? v1 : v0;
      const edgeKey = `${lo}|${hi}`;
      if (seenEdgeKeys.has(edgeKey)) continue;
      seenEdgeKeys.add(edgeKey);

      const id = edges.length;
      edges.push({
        id,
        v0,
        v1,
        ref: { q: tile.q, r: tile.r, dir }
      });
      vertices[v0]!.edges.push(id);
      vertices[v1]!.edges.push(id);
    }
  }

  if (edges.length === 0) {
    return [];
  }

  const usedEdge = new Uint8Array(edges.length);
  const rawChains: Array<{ verts: number[]; edgeRefs: RiverEdgeRef[] }> = [];

  const traceChainFrom = (startVertex: number, firstEdgeId: number): void => {
    const verts: number[] = [startVertex];
    const edgeRefs: RiverEdgeRef[] = [];

    let prevV = startVertex;
    let curEdgeId = firstEdgeId;

    while (curEdgeId !== -1) {
      usedEdge[curEdgeId] = 1;
      const edge = edges[curEdgeId]!;
      const nextV = edge.v0 === prevV ? edge.v1 : edge.v0;
      verts.push(nextV);
      edgeRefs.push(edge.ref);

      const candidates = vertices[nextV]!.edges;
      let bestEdgeId = -1;
      let bestDot = -2;

      const pPrev = vertices[prevV]!;
      const pCurr = vertices[nextV]!;
      const inX = pCurr.x - pPrev.x;
      const inZ = pCurr.z - pPrev.z;
      const inLen = Math.hypot(inX, inZ) || 1;
      const uInX = inX / inLen;
      const uInZ = inZ / inLen;

      for (let i = 0; i < candidates.length; i++) {
        const candId = candidates[i]!;
        if (usedEdge[candId] === 1) continue;
        const candEdge = edges[candId]!;
        const candNextV = candEdge.v0 === nextV ? candEdge.v1 : candEdge.v0;
        const pCand = vertices[candNextV]!;
        const outX = pCand.x - pCurr.x;
        const outZ = pCand.z - pCurr.z;
        const outLen = Math.hypot(outX, outZ) || 1;
        const dot = (uInX * outX + uInZ * outZ) / outLen;
        if (dot > bestDot) {
          bestDot = dot;
          bestEdgeId = candId;
        }
      }

      prevV = nextV;
      curEdgeId = bestEdgeId;
    }

    rawChains.push({ verts, edgeRefs });
  };

  // Start from degree-1 leaf endpoints first so main river trunks run continuously through junctions
  for (let v = 0; v < vertices.length; v++) {
    const vEdges = vertices[v]!.edges;
    if (vEdges.length !== 1) continue;
    const eId = vEdges[0]!;
    if (usedEdge[eId] === 0) {
      traceChainFrom(v, eId);
    }
  }

  // Trace remaining branches starting from junctions (degree >= 3)
  for (let v = 0; v < vertices.length; v++) {
    const vEdges = vertices[v]!.edges;
    if (vEdges.length <= 2) continue;
    for (let i = 0; i < vEdges.length; i++) {
      const eId = vEdges[i]!;
      if (usedEdge[eId] === 0) {
        traceChainFrom(v, eId);
      }
    }
  }

  // Handle any closed loops (all remaining vertices have degree 2)
  for (let eId = 0; eId < edges.length; eId++) {
    if (usedEdge[eId] === 0) {
      traceChainFrom(edges[eId]!.v0, eId);
    }
  }

  const subdivisions = 6;
  const result: RiverEdgePolyline[] = [];

  for (const chain of rawChains) {
    const verts = chain.verts;
    const edgeRefs = chain.edgeRefs;

    // Orient chain downhill: higher elevation endpoint -> lower elevation / coast
    const startV = vertices[verts[0]!]!;
    const endV = vertices[verts[verts.length - 1]!]!;
    const startH = field.sampleHeight(startV.x, startV.z);
    const endH = field.sampleHeight(endV.x, endV.z);

    let shouldReverse = false;
    if (Math.abs(startH - endH) > 0.015) {
      shouldReverse = startH < endH;
    } else if (verts.length > 2) {
      const mid = Math.floor(verts.length / 2);
      let firstHalfSum = 0;
      for (let i = 0; i < mid; i++) {
        const vv = vertices[verts[i]!]!;
        firstHalfSum += field.sampleHeight(vv.x, vv.z);
      }
      let secondHalfSum = 0;
      for (let i = verts.length - mid; i < verts.length; i++) {
        const vv = vertices[verts[i]!]!;
        secondHalfSum += field.sampleHeight(vv.x, vv.z);
      }
      shouldReverse = firstHalfSum < secondHalfSum;
    }

    if (shouldReverse) {
      verts.reverse();
      edgeRefs.reverse();
    }

    const points: RiverPoint3D[] = [];
    const edgeCount = edgeRefs.length;

    if (edgeCount === 1) {
      const a = vertices[verts[0]!]!;
      const b = vertices[verts[1]!]!;
      const ref = edgeRefs[0]!;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len;
      const nz = dx / len;
      const wobbleSign = hashCoords(ref.q * 7 + ref.dir, ref.r * 13 - ref.dir) > 0.5 ? 1 : -1;
      const wobbleAmp =
        (0.04 + hashCoords(ref.r * 19 + ref.dir, ref.q * 5) * 0.04) * radius * wobbleSign;

      for (let s = 0; s <= subdivisions; s++) {
        const t = s / subdivisions;
        const offset = Math.sin(t * Math.PI) * wobbleAmp;
        const px = a.x + dx * t + nx * offset;
        const pz = a.z + dz * t + nz * offset;
        const groundY = field.sampleHeight(px, pz);
        const py = Math.max(WATER_LEVEL + 0.025, groundY + 0.042);
        points.push({ x: px, y: py, z: pz });
      }
    } else {
      // Smooth Catmull-Rom spline through chain vertices, preserving exact endpoints
      for (let seg = 0; seg < edgeCount; seg++) {
        const p0 = vertices[verts[Math.max(0, seg - 1)]!]!;
        const p1 = vertices[verts[seg]!]!;
        const p2 = vertices[verts[seg + 1]!]!;
        const p3 = vertices[verts[Math.min(verts.length - 1, seg + 2)]!]!;

        const startSub = seg === 0 ? 0 : 1;
        for (let s = startSub; s <= subdivisions; s++) {
          const t = s / subdivisions;
          const px = catmullRom1D(p0.x, p1.x, p2.x, p3.x, t);
          const pz = catmullRom1D(p0.z, p1.z, p2.z, p3.z, t);
          const groundY = field.sampleHeight(px, pz);
          const py = Math.max(WATER_LEVEL + 0.025, groundY + 0.032);
          points.push({ x: px, y: py, z: pz });
        }
      }
    }

    result.push({
      edgeCount,
      edges: edgeRefs,
      points
    });
  }

  return result;
}
