import {
  axialToWorld,
  hasRiverOnEdge,
  HEX_DIRECTIONS,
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

function hexEdgeEndpoints(
  cx: number,
  cz: number,
  dir: HexDirection,
  radius: number
): [number, number, number, number] {
  const a0 = (dir * Math.PI) / 3 - Math.PI / 6;
  const a1 = (dir * Math.PI) / 3 + Math.PI / 6;
  return [
    cx + Math.cos(a0) * radius,
    cz + Math.sin(a0) * radius,
    cx + Math.cos(a1) * radius,
    cz + Math.sin(a1) * radius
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
  for (let i = 0; i < hexMap.tiles.length; i++) {
    const t = hexMap.tiles[i]!;
    tileBaseHeights[i] = getTileBaseHeight(t);
    tileTerrainIds[i] = TERRAIN_TYPE_INDEX[t.terrain];
    tileIsPass[i] = t.isPass ? 1 : 0;
  }

  const lookupIndex = (q: number, r: number): number => {
    const col = q - minQ;
    const row = r - minR;
    if (col < 0 || col >= widthQ || row < 0 || row >= heightR) {
      return -1;
    }
    return tileIndexLookup[row * widthQ + col]!;
  };

  const sampleHeightCore = (
    x: number,
    z: number,
    sx: number,
    sz: number,
    cq: number,
    cr: number
  ): number => {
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

      const dh = Math.abs(h - centerH);
      const isCliff = dh > 0.42;
      const innerR = isCliff ? 0.58 : 0.34;
      const outerR = isCliff ? 1.06 : 1.24;
      const baseW = smoothstep(outerR, innerR, dist);
      const w = isCliff ? baseW * baseW * baseW : baseW * baseW;

      if (w > 1e-5) {
        weightedH += h * w;
        totalW += w;
      }
    }

    let h = totalW > 1e-5 ? weightedH / totalW : centerH;

    worldToAxialFast(x, z);
    const exactQ = outQ;
    const exactR = outR;
    const exactIdx = lookupIndex(exactQ, exactR);
    const exactTile = exactIdx >= 0 ? hexMap.tiles[exactIdx]! : null;

    if (exactTile) {
      const amp = tileRoughnessAmp(exactTile);
      const detail = fbm2D(x * 0.85, z * 0.85);

      if (exactTile.terrain === "DEEP_SEA" || exactTile.terrain === "COAST") {
        h += detail * amp;
        const maxWaterFloor = exactTile.terrain === "COAST" ? WATER_LEVEL - 0.08 : WATER_LEVEL - 0.32;
        if (h > maxWaterFloor) {
          h = maxWaterFloor;
        }
      } else {
        const cx = hexRadius * SQRT3 * (exactQ + exactR * 0.5);
        const cz = hexRadius * 1.5 * exactR;
        const rdx = x - cx;
        const rdz = z - cz;
        const radial = Math.min(1, Math.sqrt(rdx * rdx + rdz * rdz) * invRadius);

        if (exactTile.terrain === "MOUNTAINS" && !exactTile.isPass) {
          const peakLift = (1 - radial * radial) * 0.42;
          const ridge = Math.abs(fbm2D(x * 1.45 + 3.1, z * 1.45 - 2.3)) * 0.26;
          h += peakLift + ridge + detail * amp * 0.6;
        } else if (exactTile.terrain === "MOUNTAINS" && exactTile.isPass) {
          const saddleDip = (1 - radial) * -0.14;
          h += saddleDip + detail * amp;
        } else if (exactTile.terrain === "HILLS") {
          const mound = (1 - radial * radial) * 0.16;
          h += mound + detail * amp;
        } else {
          h += detail * amp;
        }

        if (exactTile.riverEdges !== 0) {
          let minRiverDistSq = Infinity;
          for (let d = 0; d < 6; d++) {
            if ((exactTile.riverEdges & (1 << d)) === 0) continue;
            const [ax, az, bx, bz] = hexEdgeEndpoints(cx, cz, d as HexDirection, hexRadius);
            const dSq = pointToSegmentDistSq(x, z, ax, az, bx, bz);
            if (dSq < minRiverDistSq) minRiverDistSq = dSq;
          }
          if (minRiverDistSq < 0.12) {
            const carve = smoothstep(0.35, 0.0, Math.sqrt(minRiverDistSq));
            h -= carve * 0.11;
          }
        }

        if (radial < 0.62 && h < WATER_LEVEL + 0.12) {
          h = WATER_LEVEL + 0.12;
        }
      }
    } else {
      h = Math.min(h, WATER_LEVEL - 0.35);
    }

    return h;
  };

  const sampleHeight = (x: number, z: number): number => {
    const warpX = fbm2D(x * 0.52 + 11.3, z * 0.52 - 4.7) * 0.14 * hexRadius;
    const warpZ = fbm2D(x * 0.52 - 7.1, z * 0.52 + 13.9) * 0.14 * hexRadius;
    const sx = x + warpX;
    const sz = z + warpZ;
    worldToAxialFast(sx, sz);
    return sampleHeightCore(x, z, sx, sz, outQ, outR);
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

      const dh = Math.abs(h - centerH);
      const isCliff = dh > 0.42;
      const innerR = isCliff ? 0.58 : 0.34;
      const outerR = isCliff ? 1.06 : 1.24;
      const baseHW = smoothstep(outerR, innerR, dist);
      const hw = isCliff ? baseHW * baseHW * baseHW : baseHW * baseHW;
      if (hw > 1e-5) {
        weightedH += h * hw;
        totalHW += hw;
      }

      const b0 = smoothstep(1.18, 0.36, dist);
      const bw = b0 * b0;
      if (bw > 1e-5) {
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

    let h = totalHW > 1e-5 ? weightedH / totalHW : centerH;
    worldToAxialFast(x, z);
    const exactQ = outQ;
    const exactR = outR;
    const exactIdx = lookupIndex(exactQ, exactR);
    const exactTile = exactIdx >= 0 ? hexMap.tiles[exactIdx]! : null;

    if (exactTile) {
      const amp = tileRoughnessAmp(exactTile);
      const detail = fbm2D(x * 0.85, z * 0.85);

      if (exactTile.terrain === "DEEP_SEA" || exactTile.terrain === "COAST") {
        h += detail * amp;
        const maxWaterFloor = exactTile.terrain === "COAST" ? WATER_LEVEL - 0.08 : WATER_LEVEL - 0.32;
        if (h > maxWaterFloor) h = maxWaterFloor;
      } else {
        const cx = hexRadius * SQRT3 * (exactQ + exactR * 0.5);
        const cz = hexRadius * 1.5 * exactR;
        const rdx = x - cx;
        const rdz = z - cz;
        const radial = Math.min(1, Math.sqrt(rdx * rdx + rdz * rdz) * invRadius);

        if (exactTile.terrain === "MOUNTAINS" && !exactTile.isPass) {
          const peakLift = (1 - radial * radial) * 0.42;
          const ridge = Math.abs(fbm2D(x * 1.45 + 3.1, z * 1.45 - 2.3)) * 0.26;
          h += peakLift + ridge + detail * amp * 0.6;
        } else if (exactTile.terrain === "MOUNTAINS" && exactTile.isPass) {
          h += (1 - radial) * -0.14 + detail * amp;
        } else if (exactTile.terrain === "HILLS") {
          h += (1 - radial * radial) * 0.16 + detail * amp;
        } else {
          h += detail * amp;
        }

        if (exactTile.riverEdges !== 0) {
          let minRiverDistSq = Infinity;
          for (let d = 0; d < 6; d++) {
            if ((exactTile.riverEdges & (1 << d)) === 0) continue;
            const [ax, az, bx, bz] = hexEdgeEndpoints(cx, cz, d as HexDirection, hexRadius);
            const dSq = pointToSegmentDistSq(x, z, ax, az, bx, bz);
            if (dSq < minRiverDistSq) minRiverDistSq = dSq;
          }
          if (minRiverDistSq < 0.12) {
            const carve = smoothstep(0.35, 0.0, Math.sqrt(minRiverDistSq));
            h -= carve * 0.11;
          }
        }

        if (radial < 0.62 && h < WATER_LEVEL + 0.12) {
          h = WATER_LEVEL + 0.12;
        }
      }
    } else {
      h = Math.min(h, WATER_LEVEL - 0.35);
    }

    heights[idx] = h;
    const invBW = totalBW > 1e-5 ? 1 / totalBW : 1;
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
    const warpX = fbm2D(x * 0.72 + 21.7, z * 0.72 - 9.2) * 0.16 * hexRadius;
    const warpZ = fbm2D(x * 0.72 - 14.3, z * 0.72 + 17.5) * 0.16 * hexRadius;
    const sx = x + warpX;
    const sz = z + warpZ;
    const centerCoord = worldToAxial(sx, sz, hexRadius);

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

    for (let k = -1; k < 6; k++) {
      const q = k === -1 ? centerCoord.q : centerCoord.q + HEX_DIRECTIONS[k]!.q;
      const r = k === -1 ? centerCoord.r : centerCoord.r + HEX_DIRECTIONS[k]!.r;
      const tile = lookupTile(q, r);
      const wx = hexRadius * SQRT3 * (q + r * 0.5);
      const wz = hexRadius * 1.5 * r;
      const dist = Math.hypot(sx - wx, sz - wz) / hexRadius;
      const w0 = smoothstep(1.18, 0.36, dist);
      const w = w0 * w0;
      if (w <= 1e-5) continue;
      totalW += w;

      if (!tile) {
        waterCoast += w;
        continue;
      }

      switch (tile.terrain) {
        case "FARMLAND":
          farmland += w;
          break;
        case "LIGHT_FOREST":
          lightForest += w;
          break;
        case "DENSE_FOREST":
          denseForest += w;
          break;
        case "HILLS":
          hills += w;
          break;
        case "MOUNTAINS":
          mountains += w;
          if (tile.isPass) {
            passW += w;
          } else {
            snowW += w;
          }
          break;
        case "TUNDRA":
          tundra += w;
          snowW += w * 0.25;
          break;
        case "SETTLEMENT":
          settlement += w;
          break;
        case "COAST":
        case "DEEP_SEA":
          waterCoast += w;
          break;
      }
    }

    const inv = totalW > 1e-5 ? 1 / totalW : 1;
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

export interface RiverPoint3D {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface RiverEdgePolyline {
  readonly q: number;
  readonly r: number;
  readonly dir: HexDirection;
  readonly points: readonly RiverPoint3D[];
}

export function computeRiverEdgePolylines(
  hexMap: HexMap,
  field: TerrainField,
  hexRadius = HEX_RADIUS
): RiverEdgePolyline[] {
  const result: RiverEdgePolyline[] = [];
  const subdivisions = 4;

  for (let i = 0; i < hexMap.tiles.length; i++) {
    const tile = hexMap.tiles[i]!;
    if (tile.riverEdges === 0) continue;

    const cx = field.tileCenters[i * 3]!;
    const cz = field.tileCenters[i * 3 + 2]!;

    for (let d = 0; d < 3; d++) {
      const dir = d as HexDirection;
      if (!hasRiverOnEdge(tile.riverEdges, dir)) continue;

      const [ax, az, bx, bz] = hexEdgeEndpoints(cx, cz, dir, hexRadius);
      const dx = bx - ax;
      const dz = bz - az;
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len;
      const nz = dx / len;
      const wobbleSign = hashCoords(tile.q * 7 + d, tile.r * 13 - d) > 0.5 ? 1 : -1;
      const wobbleAmp = (0.045 + hashCoords(tile.r * 19 + d, tile.q * 5) * 0.045) * wobbleSign;

      const points: RiverPoint3D[] = [];
      for (let s = 0; s <= subdivisions; s++) {
        const t = s / subdivisions;
        // Sin curve keeps exact endpoints (t=0, t=1) joined cleanly across adjacent river edges
        const offset = Math.sin(t * Math.PI) * wobbleAmp;
        const px = ax + dx * t + nx * offset;
        const pz = az + dz * t + nz * offset;
        const groundY = field.sampleHeight(px, pz);
        const py = Math.max(WATER_LEVEL + 0.025, groundY + 0.032);
        points.push({ x: px, y: py, z: pz });
      }

      result.push({ q: tile.q, r: tile.r, dir, points });
    }
  }

  return result;
}
