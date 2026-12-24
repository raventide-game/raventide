import {
  compareAxial,
  HEX_DIRECTIONS,
  hexDistanceCoords,
  normalizeZero,
  oppositeDirection,
  setRiverOnEdge,
  type HexDirection
} from "../hex/coords.js";
import { isWaterTerrain, TERRAIN_SPECS, type TerrainType } from "../hex/terrain.js";
import { Xoshiro128StarStar } from "../prng.js";
import type { IMapGenerator } from "../state/types.js";
import { HexMap } from "./grid.js";
import {
  MAP_SCHEMA_VERSION,
  type ElevationTier,
  type MapDefinition,
  type MapTile,
  type StartPosition
} from "./schema.js";

export const MAP_SIZE_PRESETS = {
  small: { width: 44, height: 32, minPlayers: 2, maxPlayers: 4 },
  medium: { width: 56, height: 40, minPlayers: 2, maxPlayers: 6 },
  large: { width: 68, height: 48, minPlayers: 2, maxPlayers: 8 },
  huge: { width: 120, height: 84, minPlayers: 2, maxPlayers: 10 }
} as const;

export type MapSizePreset = keyof typeof MAP_SIZE_PRESETS;

export const MAP_CLIMATES = ["fjord", "north_sea", "riverlands"] as const;
export type MapClimate = (typeof MAP_CLIMATES)[number];

export interface ProceduralMapConfig {
  readonly seed: number;
  readonly size: MapSizePreset;
  readonly playerCount?: number;
  readonly climate?: MapClimate;
  readonly id?: string;
  readonly name?: string;
}

export interface StartBalanceEntry {
  readonly slot: number;
  readonly name: string;
  readonly q: number;
  readonly r: number;
  readonly score: number;
  readonly fertileTiles: number;
  readonly resourceTiles: number;
  readonly hasHarbor: boolean;
}

export interface StartBalanceReport {
  readonly starts: readonly StartBalanceEntry[];
  readonly minScore: number;
  readonly maxScore: number;
  readonly scoreRatio: number;
  readonly minPairwiseDistance: number;
  readonly balanced: boolean;
}

const NORSE_HOLD_NAMES: readonly string[] = [
  "Hrafnsvik",
  "Ulfheim",
  "Skagahold",
  "Kaldurstrand",
  "Vestergard",
  "Bjornstead",
  "Eikfjord",
  "Solfjell",
  "Drakkarhavn",
  "Stormvik",
  "Jernborg",
  "Frostheim",
  "Askgard",
  "Ormrstead",
  "Lindholm",
  "Thornvik",
  "Skoldborg",
  "Guldstrand",
  "Norrhavn",
  "Vargfell",
  "Steinmark",
  "Haldorvik",
  "Runestead",
  "Myrhold"
];

const HUGE_EXTRA_HOLD_NAMES: readonly string[] = [
  "Kettilsby",
  "Hvitsand",
  "Orrahaug",
  "Sigtun",
  "Brimnes",
  "Elgstad",
  "Falkenes",
  "Gullvik",
  "Hestholm",
  "Isvatn",
  "Jotunvik",
  "Krokheim",
  "Langfoss",
  "Mjolnstad",
  "Naddodd",
  "Osterby",
  "Raudholm",
  "Silfrberg",
  "Tindholm",
  "Ullarey",
  "Vindheim",
  "Ylvingdal",
  "Arnarfell",
  "Bergsey",
  "Dyrholm",
  "Eldgrim",
  "Grenmark"
];

const CLIMATE_LABELS: Readonly<Record<MapClimate, string>> = {
  fjord: "Fjordlands",
  north_sea: "North Sea Rim",
  riverlands: "Riverlands"
};

const BALANCE_MAX_SCORE_RATIO = 1.6;
const BALANCE_TARGET_SCORE_RATIO = 1.32;
const BALANCE_MIN_PAIRWISE_DIST = 5;

const FORBIDDEN_PROTOTYPE_KEYS = new Set<string>(["__proto__", "constructor", "prototype"]);
const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/;
const MAX_PROCEDURAL_ID_LENGTH = 80;
const MAX_PROCEDURAL_NAME_LENGTH = 120;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function deterministicWave(cycles: number): number {
  const frac = cycles - Math.floor(cycles);
  if (frac < 0.5) {
    const t = frac * 2;
    const s = t * t * (3 - 2 * t);
    return s * 2 - 1;
  }
  const t = (frac - 0.5) * 2;
  const s = t * t * (3 - 2 * t);
  return 1 - s * 2;
}

function rationalFalloff(x: number): number {
  if (x <= 0) return 1;
  const inv = 1 / (1 + 0.5 * x + 0.125 * x * x);
  return inv * inv;
}

function terrainBalanceWeight(terrain: TerrainType, isPass?: boolean): number {
  switch (terrain) {
    case "FARMLAND":
      return 4;
    case "LIGHT_FOREST":
      return 3;
    case "HILLS":
      return 3;
    case "COAST":
      return 2;
    case "DENSE_FOREST":
      return 2;
    case "SETTLEMENT":
      return 2;
    case "TUNDRA":
      return 1;
    case "MOUNTAINS":
      return isPass === true ? 1 : 0;
    case "DEEP_SEA":
      return 0;
  }
}

function isFertileTerrain(terrain: TerrainType): boolean {
  return terrain === "FARMLAND" || terrain === "LIGHT_FOREST";
}

function isResourceTerrain(terrain: TerrainType): boolean {
  return (
    terrain === "HILLS" ||
    terrain === "LIGHT_FOREST" ||
    terrain === "DENSE_FOREST" ||
    terrain === "COAST"
  );
}

function defaultElevationFor(terrain: TerrainType): ElevationTier {
  return TERRAIN_SPECS[terrain].validElevations[0]!;
}

/**
 * Evaluates fairness across all start positions on a map definition:
 * local radius-2 fertility/resource score, harbor bonus, and minimum pairwise spacing.
 */
export function evaluateStartBalance(map: MapDefinition): StartBalanceReport {
  if (map.starts.length === 0 || map.tiles.length === 0) {
    return {
      starts: [],
      minScore: 0,
      maxScore: 0,
      scoreRatio: 1,
      minPairwiseDistance: 0,
      balanced: false
    };
  }

  const hexMap = HexMap.fromDefinition(map);
  const entries: StartBalanceEntry[] = [];

  for (const start of map.starts) {
    const startTile = hexMap.getTileAt(start.q, start.r);
    const hasHarbor = startTile?.hasHarbor === true;
    let score = hasHarbor ? 4 : 0;
    let fertileTiles = 0;
    let resourceTiles = 0;

    for (let dq = -2; dq <= 2; dq++) {
      const rMin = Math.max(-2, -dq - 2);
      const rMax = Math.min(2, -dq + 2);
      for (let dr = rMin; dr <= rMax; dr++) {
        if (dq === 0 && dr === 0) continue;
        const dist = (Math.abs(dq) + Math.abs(dq + dr) + Math.abs(dr)) / 2;
        const neighbor = hexMap.getTileAt(start.q + dq, start.r + dr);
        if (!neighbor) continue;

        const w = terrainBalanceWeight(neighbor.terrain, neighbor.isPass);
        score += dist === 1 ? w * 2 : w;
        if (isFertileTerrain(neighbor.terrain)) {
          fertileTiles += 1;
        }
        if (isResourceTerrain(neighbor.terrain)) {
          resourceTiles += 1;
        }
      }
    }

    entries.push({
      slot: start.slot,
      name: start.name,
      q: start.q,
      r: start.r,
      score,
      fertileTiles,
      resourceTiles,
      hasHarbor
    });
  }

  let minScore = Infinity;
  let maxScore = -Infinity;
  for (const e of entries) {
    if (e.score < minScore) minScore = e.score;
    if (e.score > maxScore) maxScore = e.score;
  }

  let minPairwiseDistance = Infinity;
  for (let i = 0; i < entries.length; i++) {
    const a = entries[i]!;
    for (let j = i + 1; j < entries.length; j++) {
      const b = entries[j]!;
      const d = hexDistanceCoords(a.q, a.r, b.q, b.r);
      if (d < minPairwiseDistance) minPairwiseDistance = d;
    }
  }
  if (entries.length < 2) {
    minPairwiseDistance = 0;
  }

  const scoreRatio =
    entries.length <= 1 ? 1 : minScore <= 0 ? Infinity : maxScore / minScore;

  const allViable = entries.every(
    (e) => e.score > 0 && e.fertileTiles >= 2 && e.resourceTiles >= 1
  );
  const balanced =
    entries.length >= 2 &&
    allViable &&
    minPairwiseDistance >= BALANCE_MIN_PAIRWISE_DIST &&
    scoreRatio <= BALANCE_MAX_SCORE_RATIO;

  return {
    starts: entries,
    minScore: Number.isFinite(minScore) ? minScore : 0,
    maxScore: Number.isFinite(maxScore) ? maxScore : 0,
    scoreRatio,
    minPairwiseDistance,
    balanced
  };
}

// ---------------------------------------------------------------------------
// Deterministic 2D Multi-Octave Value Noise
// ---------------------------------------------------------------------------

export class ValueNoise2D {
  private readonly perm: Uint8Array;
  private readonly values: Float64Array;

  constructor(rng: Xoshiro128StarStar) {
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = rng.nextInt(i + 1);
      const tmp = p[i]!;
      p[i] = p[j]!;
      p[j] = tmp;
    }
    this.perm = new Uint8Array(512);
    for (let i = 0; i < 512; i++) {
      this.perm[i] = p[i & 255]!;
    }
    this.values = new Float64Array(256);
    for (let i = 0; i < 256; i++) {
      this.values[i] = rng.nextU32() / 0x100000000;
    }
  }

  private sampleSingle(x: number, y: number): number {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;

    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
    const v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);

    const x0 = xi & 255;
    const y0 = yi & 255;
    const x1 = (x0 + 1) & 255;
    const y1 = (y0 + 1) & 255;

    const p = this.perm;
    const vals = this.values;

    const v00 = vals[p[p[x0]! + y0]!]!;
    const v10 = vals[p[p[x1]! + y0]!]!;
    const v01 = vals[p[p[x0]! + y1]!]!;
    const v11 = vals[p[p[x1]! + y1]!]!;

    const nx0 = v00 + (v10 - v00) * u;
    const nx1 = v01 + (v11 - v01) * u;
    return nx0 + (nx1 - nx0) * v;
  }

  fbm(x: number, y: number, baseFreq: number): number {
    let total = 0;
    let amp = 0.52;
    let freq = baseFreq;
    let norm = 0;
    for (let o = 0; o < 4; o++) {
      total += this.sampleSingle(x * freq, y * freq) * amp;
      norm += amp;
      freq *= 2.02;
      amp *= 0.48;
    }
    return total / norm;
  }
}

// ---------------------------------------------------------------------------
// Internal Flat Grid Representation
// ---------------------------------------------------------------------------

export interface MutableGrid {
  readonly width: number;
  readonly height: number;
  readonly count: number;
  readonly q: Int32Array;
  readonly r: Int32Array;
  readonly col: Int32Array;
  readonly row: Int32Array;
  readonly neighbors: Int32Array;
  readonly rawHeight: Float64Array;
  readonly moisture: Float64Array;
  readonly terrain: TerrainType[];
  readonly elevation: ElevationTier[];
  readonly riverEdges: Uint8Array;
  readonly isPass: Uint8Array;
  readonly hasHarbor: Uint8Array;
  readonly carvedCoast: Uint8Array;
  readonly settlementName: (string | undefined)[];
}

export function createGrid(width: number, height: number): MutableGrid {
  const count = width * height;
  const q = new Int32Array(count);
  const r = new Int32Array(count);
  const col = new Int32Array(count);
  const row = new Int32Array(count);
  const neighbors = new Int32Array(count * 6);
  neighbors.fill(-1);

  for (let y = 0; y < height; y++) {
    const rowShift = y >> 1;
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      q[idx] = normalizeZero(x - rowShift);
      r[idx] = normalizeZero(y);
      col[idx] = x;
      row[idx] = y;
    }
  }

  for (let idx = 0; idx < count; idx++) {
    const tq = q[idx]!;
    const tr = r[idx]!;
    const base = idx * 6;
    for (let d = 0; d < 6; d++) {
      const dir = HEX_DIRECTIONS[d]!;
      const nq = tq + dir.q;
      const nr = tr + dir.r;
      if (nr >= 0 && nr < height) {
        const ncol = nq + (nr >> 1);
        if (ncol >= 0 && ncol < width) {
          neighbors[base + d] = nr * width + ncol;
        }
      }
    }
  }

  return {
    width,
    height,
    count,
    q,
    r,
    col,
    row,
    neighbors,
    rawHeight: new Float64Array(count),
    moisture: new Float64Array(count),
    terrain: new Array<TerrainType>(count).fill("DEEP_SEA"),
    elevation: new Array<ElevationTier>(count).fill(0),
    riverEdges: new Uint8Array(count),
    isPass: new Uint8Array(count),
    hasHarbor: new Uint8Array(count),
    carvedCoast: new Uint8Array(count),
    settlementName: new Array<string | undefined>(count).fill(undefined)
  };
}

function clearRiverEdgesOnTile(grid: MutableGrid, idx: number): void {
  const mask = grid.riverEdges[idx]!;
  if (mask === 0) return;
  grid.riverEdges[idx] = 0;
  const base = idx * 6;
  for (let d = 0; d < 6; d++) {
    if ((mask & (1 << d)) === 0) continue;
    const n = grid.neighbors[base + d]!;
    if (n !== -1) {
      const oppBit = 1 << oppositeDirection(d as HexDirection);
      grid.riverEdges[n] = grid.riverEdges[n]! & ~oppBit;
    }
  }
}

export function setTileTerrain(grid: MutableGrid, idx: number, terrain: TerrainType, isPass = false): void {
  grid.terrain[idx] = terrain;
  grid.elevation[idx] = defaultElevationFor(terrain);
  grid.isPass[idx] = terrain === "MOUNTAINS" && isPass ? 1 : 0;
  if (terrain !== "SETTLEMENT") {
    grid.hasHarbor[idx] = 0;
    grid.settlementName[idx] = undefined;
  }
  if (isWaterTerrain(terrain)) {
    clearRiverEdgesOnTile(grid, idx);
  }
}

function isAmphibiousPassableIdx(grid: MutableGrid, idx: number): boolean {
  const t = grid.terrain[idx]!;
  if (t === "DEEP_SEA") return false;
  if (t === "MOUNTAINS" && grid.isPass[idx] !== 1) return false;
  return true;
}

function isLandPassableIdx(grid: MutableGrid, idx: number): boolean {
  const t = grid.terrain[idx]!;
  if (t === "DEEP_SEA" || t === "COAST") return false;
  if (t === "MOUNTAINS" && grid.isPass[idx] !== 1) return false;
  return true;
}

export function findDirBetween(grid: MutableGrid, aIdx: number, bIdx: number): HexDirection | -1 {
  const base = aIdx * 6;
  for (let d = 0; d < 6; d++) {
    if (grid.neighbors[base + d] === bIdx) {
      return d as HexDirection;
    }
  }
  return -1;
}

export function addSymmetricRiverEdge(grid: MutableGrid, aIdx: number, bIdx: number): boolean {
  if (isWaterTerrain(grid.terrain[aIdx]!) || isWaterTerrain(grid.terrain[bIdx]!)) {
    return false;
  }
  const dir = findDirBetween(grid, aIdx, bIdx);
  if (dir === -1) return false;
  grid.riverEdges[aIdx] = setRiverOnEdge(grid.riverEdges[aIdx]!, dir);
  grid.riverEdges[bIdx] = setRiverOnEdge(grid.riverEdges[bIdx]!, oppositeDirection(dir));
  return true;
}

function hasRiverBetween(grid: MutableGrid, aIdx: number, bIdx: number): boolean {
  const dir = findDirBetween(grid, aIdx, bIdx);
  if (dir === -1) return false;
  return (grid.riverEdges[aIdx]! & (1 << dir)) !== 0;
}

export function classifyWater(grid: MutableGrid, climate: MapClimate): void {
  const { count, neighbors, terrain, elevation, carvedCoast } = grid;
  for (let i = 0; i < count; i++) {
    if (!isWaterTerrain(terrain[i]!)) continue;
    let isCoast = carvedCoast[i] === 1;
    if (!isCoast) {
      const base = i * 6;
      for (let d = 0; d < 6; d++) {
        const n = neighbors[base + d]!;
        if (n !== -1 && !isWaterTerrain(terrain[n]!)) {
          isCoast = true;
          break;
        }
      }
    }
    terrain[i] = isCoast ? "COAST" : "DEEP_SEA";
    elevation[i] = 0;
  }

  if (climate === "north_sea") {
    const widenList: number[] = [];
    for (let i = 0; i < count; i++) {
      if (terrain[i] !== "DEEP_SEA") continue;
      const base = i * 6;
      let coastNeighbors = 0;
      for (let d = 0; d < 6; d++) {
        const n = neighbors[base + d]!;
        if (n !== -1 && terrain[n] === "COAST") {
          coastNeighbors++;
        }
      }
      if (coastNeighbors >= 2) {
        widenList.push(i);
      }
    }
    for (const idx of widenList) {
      terrain[idx] = "COAST";
      elevation[idx] = 0;
    }
  }
}

export function refreshHarbors(grid: MutableGrid): void {
  const { count, neighbors, terrain, hasHarbor } = grid;
  for (let i = 0; i < count; i++) {
    if (terrain[i] !== "SETTLEMENT") {
      hasHarbor[i] = 0;
      continue;
    }
    let touchesCoast = false;
    const base = i * 6;
    for (let d = 0; d < 6; d++) {
      const n = neighbors[base + d]!;
      if (n !== -1 && terrain[n] === "COAST") {
        touchesCoast = true;
        break;
      }
    }
    hasHarbor[i] = touchesCoast ? 1 : 0;
  }
}

// ---------------------------------------------------------------------------
// Stage 1 & 2: Climate Height & Terrain Generation
// ---------------------------------------------------------------------------

function generateHeightAndTerrain(
  grid: MutableGrid,
  climate: MapClimate,
  size: MapSizePreset,
  rng: Xoshiro128StarStar
): void {
  const heightNoise = new ValueNoise2D(rng);
  const moistureNoise = new ValueNoise2D(rng);

  const offHx = rng.nextU32() / 0x100000000 * 32;
  const offHy = rng.nextU32() / 0x100000000 * 32;
  const offMx = rng.nextU32() / 0x100000000 * 32;
  const offMy = rng.nextU32() / 0x100000000 * 32;

  // Climate-specific deterministic macro features (pure IEEE-754 algebraic math)
  const fjordCount = size === "small" ? 3 : size === "medium" ? 4 : size === "large" ? 5 : 8;
  const fjords: { uCenter: number; topV: number; width: number; amp: number; phase: number }[] = [];
  for (let f = 0; f < fjordCount; f++) {
    const slotCenter = (f + 0.5) / fjordCount;
    const jitter = (rng.nextU32() / 0x100000000 - 0.5) * (0.28 / fjordCount);
    fjords.push({
      uCenter: Math.max(0.14, Math.min(0.86, slotCenter + jitter)),
      topV: 0.24 + (rng.nextU32() / 0x100000000) * 0.16,
      width: 0.055 + (rng.nextU32() / 0x100000000) * 0.025,
      amp: 0.03 + (rng.nextU32() / 0x100000000) * 0.035,
      phase: rng.nextU32() / 0x100000000
    });
  }

  const islandCount = size === "small" ? 2 : size === "medium" ? 3 : 4;
  const islands: { u: number; v: number; radius: number }[] = [];
  for (let k = 0; k < islandCount; k++) {
    const cycles = k / islandCount + (rng.nextU32() / 0x100000000) * 0.13;
    const rad = 0.08 + (rng.nextU32() / 0x100000000) * 0.11;
    const ux = deterministicWave(cycles + 0.25);
    const uy = deterministicWave(cycles);
    const len = Math.sqrt(ux * ux + uy * uy);
    const dirX = len > 0 ? ux / len : 1;
    const dirY = len > 0 ? uy / len : 0;
    islands.push({
      u: 0.5 + dirX * rad,
      v: 0.5 + dirY * rad,
      radius: 0.075 + (rng.nextU32() / 0x100000000) * 0.035
    });
  }

  const bayPhase = rng.nextU32() / 0x100000000;
  const { width, height, count } = grid;

  for (let y = 0; y < height; y++) {
    const v = height > 1 ? y / (height - 1) : 0.5;
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const u = width > 1 ? x / (width - 1) : 0.5;
      const nx = (x + (y & 1) * 0.5) / width;
      const ny = y / height;

      const hBase = heightNoise.fbm(nx + offHx, ny + offHy, 6.4);
      const mBase = moistureNoise.fbm(nx + offMx, ny + offMy, 7.2);
      grid.moisture[idx] = mBase;

      let h = hBase;

      if (climate === "fjord") {
        // Northern highlands & tundra, southern open sea
        if (v < 0.34) {
          h += 0.32 * (1 - v / 0.34);
        }
        if (v > 0.72) {
          h -= 0.62 * ((v - 0.72) / 0.28);
        }
        // Incised fjords cutting northward from southern sea
        for (const fj of fjords) {
          if (v > fj.topV) {
            const meander = fj.uCenter + deterministicWave(v * 1.2 + fj.phase) * fj.amp;
            const du = (u - meander) / fj.width;
            const depthFactor = Math.min(1, (v - fj.topV) / 0.14);
            h -= 0.48 * depthFactor * rationalFalloff(du * du);
          }
        }
      } else if (climate === "north_sea") {
        // Central North Sea basin
        const du = (u - 0.5) / 0.33;
        const dv = (v - 0.5) / 0.33;
        const distSq = du * du + dv * dv;
        h -= 0.54 * rationalFalloff(distSq * 1.15);

        // Encircling coastal rim
        const edgeDist = Math.min(u, 1 - u, v, 1 - v);
        if (edgeDist < 0.24) {
          h += 0.34 * (1 - edgeDist / 0.24);
        }

        // Stepping-stone islands in central basin
        for (const isl of islands) {
          const iu = (u - isl.u) / isl.radius;
          const iv = (v - isl.v) / isl.radius;
          h += 0.44 * rationalFalloff(iu * iu + iv * iv);
        }
      } else {
        // riverlands: Western Baltic coast + expansive forested/farmland landmass + eastern hills
        const coastCurve = 0.17 + deterministicWave(v * 0.95 + bayPhase) * 0.045;
        if (u < coastCurve + 0.07) {
          const t = Math.max(0, 1 - u / (coastCurve + 0.07));
          h -= 0.65 * t;
        } else {
          h += 0.22;
        }
        if (u > 0.78) {
          h += 0.22 * ((u - 0.78) / 0.22);
        }
      }

      grid.rawHeight[idx] = h;
    }
  }

  // Adaptive sea level calibration so land ratio stays well-proportioned across all seeds
  const sorted = Float64Array.from(grid.rawHeight);
  sorted.sort();

  const [minLandFrac, maxLandFrac] =
    climate === "fjord"
      ? [0.58, 0.74]
      : climate === "north_sea"
        ? [0.50, 0.66]
        : [0.68, 0.80];

  let seaLevel = 0.44;
  let landCount = 0;
  for (let i = 0; i < count; i++) {
    if (grid.rawHeight[i]! >= seaLevel) landCount++;
  }
  const curFrac = landCount / count;
  if (curFrac < minLandFrac) {
    const targetWaterIdx = Math.floor(count * (1 - minLandFrac));
    seaLevel = sorted[Math.max(0, Math.min(count - 1, targetWaterIdx))]!;
  } else if (curFrac > maxLandFrac) {
    const targetWaterIdx = Math.floor(count * (1 - maxLandFrac));
    seaLevel = sorted[Math.max(0, Math.min(count - 1, targetWaterIdx))]!;
  }

  let maxLandH = seaLevel + 0.01;
  for (let i = 0; i < count; i++) {
    if (grid.rawHeight[i]! > maxLandH) maxLandH = grid.rawHeight[i]!;
  }
  const hSpan = Math.max(0.01, maxLandH - seaLevel);

  // Assign land vs water and biomes
  for (let i = 0; i < count; i++) {
    const rh = grid.rawHeight[i]!;
    if (rh < seaLevel) {
      setTileTerrain(grid, i, "DEEP_SEA");
      continue;
    }

    const normH = (rh - seaLevel) / hSpan;
    const m = grid.moisture[i]!;
    const v = height > 1 ? grid.row[i]! / (height - 1) : 0.5;

    const mountainThresh = climate === "fjord" ? 0.80 : 0.85;
    const hillThresh = climate === "fjord" ? 0.60 : climate === "riverlands" ? 0.66 : 0.64;
    const tundraBand = climate === "fjord" ? 0.22 : 0.11;

    if (normH >= mountainThresh) {
      setTileTerrain(grid, i, "MOUNTAINS", false);
    } else if (normH >= hillThresh) {
      setTileTerrain(grid, i, "HILLS");
    } else if (v < tundraBand + (m - 0.5) * 0.08) {
      setTileTerrain(grid, i, "TUNDRA");
    } else {
      const denseThresh = climate === "riverlands" ? 0.62 : 0.68;
      const lightThresh = climate === "riverlands" ? 0.40 : 0.46;
      if (m >= denseThresh) {
        setTileTerrain(grid, i, "DENSE_FOREST");
      } else if (m >= lightThresh) {
        setTileTerrain(grid, i, "LIGHT_FOREST");
      } else {
        setTileTerrain(grid, i, "FARMLAND");
      }
    }
  }

  classifyWater(grid, climate);
}

// ---------------------------------------------------------------------------
// Stage 3: Continuous Symmetric Downhill Hex-Edge Rivers
// ---------------------------------------------------------------------------

function computeCoastDistance(grid: MutableGrid): Int32Array {
  const { count, neighbors, terrain } = grid;
  const dist = new Int32Array(count);
  dist.fill(9999);
  const queue = new Int32Array(count);
  let head = 0;
  let tail = 0;

  for (let i = 0; i < count; i++) {
    if (terrain[i] === "COAST") {
      dist[i] = 0;
      queue[tail++] = i;
    }
  }

  while (head < tail) {
    const cur = queue[head++]!;
    const nextDist = dist[cur]! + 1;
    const base = cur * 6;
    for (let d = 0; d < 6; d++) {
      const n = neighbors[base + d]!;
      if (n !== -1 && !isWaterTerrain(terrain[n]!) && dist[n]! > nextDist) {
        dist[n] = nextDist;
        queue[tail++] = n;
      }
    }
  }
  return dist;
}

function vertexKey(a: number, b: number, c: number, stride: number): number {
  let x = a;
  let y = b;
  let z = c;
  if (x > y) {
    const t = x;
    x = y;
    y = t;
  }
  if (y > z) {
    const t = y;
    y = z;
    z = t;
  }
  if (x > y) {
    const t = x;
    x = y;
    y = t;
  }
  return (x * stride + y) * stride + z;
}

function otherCommonNeighbor(
  grid: MutableGrid,
  aIdx: number,
  bIdx: number,
  excludeIdx: number
): number {
  const dir = findDirBetween(grid, aIdx, bIdx);
  if (dir === -1) return -1;
  const base = aIdx * 6;
  const n1 = grid.neighbors[base + ((dir + 1) % 6)]!;
  const n2 = grid.neighbors[base + ((dir + 5) % 6)]!;
  if (n1 === excludeIdx) return n2;
  if (n2 === excludeIdx) return n1;
  return n1 !== -1 ? n1 : n2;
}

function generateRivers(
  grid: MutableGrid,
  climate: MapClimate,
  size: MapSizePreset,
  rng: Xoshiro128StarStar
): void {
  const coastDist = computeCoastDistance(grid);
  const { count, neighbors, terrain, rawHeight } = grid;

  const targetRivers =
    (climate === "riverlands" ? 10 : climate === "fjord" ? 8 : 6) +
    (size === "small" ? 0 : size === "medium" ? 3 : size === "large" ? 6 : 16);

  // Collect high-elevation inland source edges (pair of adjacent land tiles)
  interface SourceCandidate {
    a: number;
    b: number;
    score: number;
  }
  const candidates: SourceCandidate[] = [];
  for (let i = 0; i < count; i++) {
    if (isWaterTerrain(terrain[i]!)) continue;
    const cdA = coastDist[i]!;
    if (cdA < 2 || cdA >= 9999) continue;
    const base = i * 6;
    for (let d = 0; d < 3; d++) {
      const n = neighbors[base + d]!;
      if (n === -1 || isWaterTerrain(terrain[n]!)) continue;
      const cdB = coastDist[n]!;
      if (cdB < 2 || cdB >= 9999) continue;
      const elevBonus =
        (terrain[i] === "MOUNTAINS" || terrain[i] === "HILLS" ? 1.5 : 0) +
        (terrain[n] === "MOUNTAINS" || terrain[n] === "HILLS" ? 1.5 : 0);
      const inlandBonus = Math.min(cdA, cdB) * 0.45;
      const hBonus = (rawHeight[i]! + rawHeight[n]!) * 2.0;
      const jitter = (rng.nextU32() / 0x100000000) * 0.35;
      candidates.push({
        a: i,
        b: n,
        score: elevBonus + inlandBonus + hBonus + jitter
      });
    }
  }
  candidates.sort((x, y) => y.score - x.score);

  const usedSourceTiles: number[] = [];
  let riversPlaced = 0;
  const maxSteps = size === "small" ? 40 : size === "medium" ? 56 : 72;

  const tryTraceRiver = (
    startA: number,
    startB: number,
    minLen: number,
    allowInlandDeadEnd: boolean
  ): boolean => {
    const dir = findDirBetween(grid, startA, startB);
    if (dir === -1) return false;
    const c1 = neighbors[startA * 6 + ((dir + 1) % 6)]!;
    const c2 = neighbors[startA * 6 + ((dir + 5) % 6)]!;

    const scoreVertex = (c: number): number => {
      if (c === -1) return 10000;
      if (isWaterTerrain(terrain[c]!)) return -100;
      return coastDist[c]! * 2.0 + rawHeight[c]! * 2.5;
    };

    let curA = startA;
    let curB = startB;
    let fwdC = scoreVertex(c1) <= scoreVertex(c2) ? c1 : c2;
    if (fwdC === -1 || isWaterTerrain(terrain[fwdC]!)) {
      fwdC = fwdC === c1 ? c2 : c1;
    }

    const edges: [number, number][] = [];
    const visitedVertices = new Set<number>();

    if (hasRiverBetween(grid, curA, curB)) {
      return false;
    }
    edges.push([curA, curB]);

    let reachedWaterOrJoin = false;

    for (let step = 0; step < maxSteps; step++) {
      if (fwdC === -1) break;
      if (isWaterTerrain(terrain[fwdC]!)) {
        reachedWaterOrJoin = true;
        break;
      }

      const vKey = vertexKey(curA, curB, fwdC, count);
      if (visitedVertices.has(vKey)) break;
      visitedVertices.add(vKey);

      // Two outgoing edges from vertex (curA, curB, fwdC):
      // Option 1: (curA, fwdC) -> nextC1
      // Option 2: (curB, fwdC) -> nextC2
      const nextC1 = otherCommonNeighbor(grid, curA, fwdC, curB);
      const nextC2 = otherCommonNeighbor(grid, curB, fwdC, curA);

      const options: { a: number; b: number; nextC: number; cost: number; joins: boolean }[] = [];
      const evalOption = (oa: number, ob: number, nextC: number) => {
        if (isWaterTerrain(terrain[oa]!) || isWaterTerrain(terrain[ob]!)) return;
        const alreadyRiver = hasRiverBetween(grid, oa, ob);
        if (nextC !== -1 && !isWaterTerrain(terrain[nextC]!)) {
          const nk = vertexKey(oa, ob, nextC, count);
          if (visitedVertices.has(nk)) return;
        }
        let cost = 0;
        if (nextC === -1) {
          cost = 500;
        } else if (isWaterTerrain(terrain[nextC]!)) {
          cost = -1000;
        } else {
          const avgCd = (coastDist[oa]! + coastDist[ob]! + coastDist[nextC]!) / 3;
          const avgH = (rawHeight[oa]! + rawHeight[ob]! + rawHeight[nextC]!) / 3;
          const jitter = (rng.nextU32() / 0x100000000) * 0.25;
          cost = avgCd * 2.4 + avgH * 2.0 + jitter;
          if (alreadyRiver) cost -= 3.0;
        }
        options.push({ a: oa, b: ob, nextC, cost, joins: alreadyRiver });
      };

      evalOption(curA, fwdC, nextC1);
      evalOption(curB, fwdC, nextC2);

      if (options.length === 0) break;
      options.sort((x, y) => x.cost - y.cost);
      const best = options[0]!;

      if (best.joins) {
        reachedWaterOrJoin = true;
        break;
      }

      edges.push([best.a, best.b]);
      curA = best.a;
      curB = best.b;
      fwdC = best.nextC;

      if (fwdC !== -1 && isWaterTerrain(terrain[fwdC]!)) {
        reachedWaterOrJoin = true;
        break;
      }
    }

    if (edges.length < minLen) return false;
    if (!reachedWaterOrJoin && !allowInlandDeadEnd) return false;

    for (const [ea, eb] of edges) {
      addSymmetricRiverEdge(grid, ea, eb);
    }
    return true;
  };

  for (const cand of candidates) {
    if (riversPlaced >= targetRivers) break;
    let tooClose = false;
    for (const prev of usedSourceTiles) {
      if (hexDistanceCoords(grid.q[cand.a]!, grid.r[cand.a]!, grid.q[prev]!, grid.r[prev]!) < 5) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    if (tryTraceRiver(cand.a, cand.b, 3, false)) {
      usedSourceTiles.push(cand.a);
      riversPlaced++;
    }
  }

  // Guarantee at least one river even on extreme seeds
  if (riversPlaced === 0) {
    for (const cand of candidates) {
      if (tryTraceRiver(cand.a, cand.b, 2, false)) {
        riversPlaced++;
        break;
      }
    }
  }
  if (riversPlaced === 0) {
    for (const cand of candidates) {
      if (tryTraceRiver(cand.a, cand.b, 2, true)) {
        riversPlaced++;
        break;
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Stage 4: Start Positions, Balancing, Neutral Settlements
// ---------------------------------------------------------------------------

export function getIndicesWithinRadius(grid: MutableGrid, centerIdx: number, maxRadius: number): { idx: number; dist: number }[] {
  const results: { idx: number; dist: number }[] = [];
  const cq = grid.q[centerIdx]!;
  const cr = grid.r[centerIdx]!;
  const { width, height } = grid;

  for (let dq = -maxRadius; dq <= maxRadius; dq++) {
    const rMin = Math.max(-maxRadius, -dq - maxRadius);
    const rMax = Math.min(maxRadius, -dq + maxRadius);
    for (let dr = rMin; dr <= rMax; dr++) {
      if (dq === 0 && dr === 0) continue;
      const nq = cq + dq;
      const nr = cr + dr;
      if (nr < 0 || nr >= height) continue;
      const ncol = nq + (nr >> 1);
      if (ncol < 0 || ncol >= width) continue;
      const dist = (Math.abs(dq) + Math.abs(dq + dr) + Math.abs(dr)) / 2;
      results.push({ idx: nr * width + ncol, dist });
    }
  }
  return results;
}

function pickStartIndices(
  grid: MutableGrid,
  playerCount: number,
  climate: MapClimate,
  rng: Xoshiro128StarStar
): number[] {
  const { width, height, count, terrain, neighbors } = grid;

  // Build candidate land tiles (prefer interior non-mountain land with strong local neighborhood)
  interface StartCandidate {
    idx: number;
    quality: number;
    jitter: number;
  }

  const buildCandidates = (allowBorder: boolean, minLandR1: number): StartCandidate[] => {
    const list: StartCandidate[] = [];
    for (let i = 0; i < count; i++) {
      const t = terrain[i]!;
      if (isWaterTerrain(t) || t === "MOUNTAINS") continue;
      const c = grid.col[i]!;
      const r = grid.row[i]!;
      if (!allowBorder && (c < 1 || c > width - 2 || r < 1 || r > height - 2)) {
        continue;
      }

      let landR1 = 0;
      let coastR1 = 0;
      const base = i * 6;
      for (let d = 0; d < 6; d++) {
        const n = neighbors[base + d]!;
        if (n === -1) continue;
        if (!isWaterTerrain(terrain[n]!)) landR1++;
        else if (terrain[n] === "COAST") coastR1++;
      }
      if (landR1 < minLandR1) continue;

      const r2Tiles = getIndicesWithinRadius(grid, i, 2);
      let landR2 = 0;
      for (const item of r2Tiles) {
        if (!isWaterTerrain(terrain[item.idx]!)) landR2++;
      }
      if (minLandR1 >= 3 && landR2 < 8) continue;

      let quality = landR1 * 2 + landR2 * 0.5;
      if (climate !== "riverlands" && coastR1 > 0 && landR1 >= 3) {
        quality += 4;
      }
      if (t === "FARMLAND" || t === "LIGHT_FOREST") {
        quality += 2;
      }
      list.push({
        idx: i,
        quality,
        jitter: (rng.nextU32() / 0x100000000) * 1.5
      });
    }
    return list;
  };

  let candidates = buildCandidates(false, 4);
  if (candidates.length < playerCount * 3) {
    candidates = buildCandidates(false, 3);
  }
  if (candidates.length < playerCount * 2) {
    candidates = buildCandidates(true, 2);
  }
  if (candidates.length < playerCount) {
    candidates = buildCandidates(true, 0);
  }
  if (candidates.length < playerCount) {
    throw new Error(
      `Unable to place ${playerCount} start positions on map (only ${candidates.length} candidates)`
    );
  }

  // Pick first start deterministically from upper-quality candidates near outer perimeter
  const chosen: number[] = [];
  const cx = (width - 1) / 2;
  const cy = (height - 1) / 2;

  let firstBest = candidates[0]!;
  let firstBestScore = -Infinity;
  for (const cand of candidates) {
    const dx = (grid.col[cand.idx]! - cx) / Math.max(1, cx);
    const dy = (grid.row[cand.idx]! - cy) / Math.max(1, cy);
    const radial = Math.sqrt(dx * dx + dy * dy);
    const s = cand.quality * 0.6 + radial * 6.0 + cand.jitter * 3.0;
    if (s > firstBestScore) {
      firstBestScore = s;
      firstBest = cand;
    }
  }
  chosen.push(firstBest.idx);

  // Greedy max-min distance selection for remaining starts
  const chosenSet = new Set<number>(chosen);
  while (chosen.length < playerCount) {
    let maxMinDist = -1;
    const minDistPerCand = new Int32Array(candidates.length);

    for (let i = 0; i < candidates.length; i++) {
      const idx = candidates[i]!.idx;
      if (chosenSet.has(idx)) {
        minDistPerCand[i] = -1;
        continue;
      }
      const cq = grid.q[idx]!;
      const cr = grid.r[idx]!;
      let minD = 9999;
      for (const prev of chosen) {
        const d = hexDistanceCoords(cq, cr, grid.q[prev]!, grid.r[prev]!);
        if (d < minD) minD = d;
      }
      minDistPerCand[i] = minD;
      if (minD > maxMinDist) maxMinDist = minD;
    }

    // Among candidates within 1 hex of maxMinDist (preserving >= 5 spacing when possible), pick highest quality
    const threshold =
      maxMinDist < BALANCE_MIN_PAIRWISE_DIST
        ? maxMinDist
        : Math.max(BALANCE_MIN_PAIRWISE_DIST, maxMinDist - 1);
    let bestCand: StartCandidate | null = null;
    let bestScore = -Infinity;

    for (let i = 0; i < candidates.length; i++) {
      const minD = minDistPerCand[i]!;
      if (minD < 0) continue;
      if (minD < threshold) continue;
      const cand = candidates[i]!;
      const s = minD * 8.0 + cand.quality + cand.jitter;
      if (s > bestScore) {
        bestScore = s;
        bestCand = cand;
      }
    }

    if (!bestCand) {
      // Fallback: pick strict argmax of minDist
      let fallbackIdx = -1;
      let bestDist = -1;
      for (let i = 0; i < candidates.length; i++) {
        if (minDistPerCand[i]! > bestDist) {
          bestDist = minDistPerCand[i]!;
          fallbackIdx = candidates[i]!.idx;
        }
      }
      if (fallbackIdx === -1) {
        throw new Error(`Unable to place ${playerCount} start positions on map`);
      }
      chosen.push(fallbackIdx);
      chosenSet.add(fallbackIdx);
    } else {
      chosen.push(bestCand.idx);
      chosenSet.add(bestCand.idx);
    }
  }

  return chosen;
}

function computeLocalStartScore(grid: MutableGrid, startIdx: number): {
  score: number;
  fertile: number;
  hillsOrLight: number;
  resources: number;
} {
  let score = grid.hasHarbor[startIdx] === 1 ? 4 : 0;
  let fertile = 0;
  let hillsOrLight = 0;
  let resources = 0;

  const ring = getIndicesWithinRadius(grid, startIdx, 2);
  for (const { idx, dist } of ring) {
    const t = grid.terrain[idx]!;
    const w = terrainBalanceWeight(t, grid.isPass[idx] === 1);
    score += dist === 1 ? w * 2 : w;
    if (isFertileTerrain(t)) fertile++;
    if (t === "HILLS" || t === "LIGHT_FOREST") hillsOrLight++;
    if (isResourceTerrain(t)) resources++;
  }

  return { score, fertile, hillsOrLight, resources };
}

function balanceStartNeighborhoods(
  grid: MutableGrid,
  startIndices: readonly number[],
  climate: MapClimate
): void {
  const startSet = new Set<number>(startIndices);

  // Step 1: Clear adjacent MOUNTAINS, guarantee passable land ring, fertile & resource minimums
  for (const sIdx of startIndices) {
    const ring = getIndicesWithinRadius(grid, sIdx, 2);
    const r1 = ring.filter((x) => x.dist === 1);

    // Clear blocking mountains right next to the start
    for (const item of r1) {
      if (grid.terrain[item.idx] === "MOUNTAINS") {
        setTileTerrain(grid, item.idx, "HILLS");
      }
    }

    // Ensure at least 3 passable land tiles in radius 1 (preserving at least 1 COAST if present)
    let landR1 = r1.filter((x) => isLandPassableIdx(grid, x.idx)).length;
    const coastR1 = r1.filter((x) => grid.terrain[x.idx] === "COAST");
    let preservedCoast = coastR1.length > 0 ? coastR1[0]!.idx : -1;

    if (landR1 < 3) {
      for (const item of r1) {
        if (landR1 >= 3) break;
        if (item.idx === preservedCoast) continue;
        if (isWaterTerrain(grid.terrain[item.idx]!)) {
          setTileTerrain(grid, item.idx, "FARMLAND");
          landR1++;
        }
      }
      // If still < 3 (surrounded by water with 1 preserved coast), convert preservedCoast only if < 2
      if (landR1 < 2 && preservedCoast !== -1) {
        setTileTerrain(grid, preservedCoast, "FARMLAND");
        preservedCoast = -1;
        landR1++;
      }
    }

    // Ensure at least 2 fertile (FARMLAND/LIGHT_FOREST) tiles within radius 2
    let stats = computeLocalStartScore(grid, sIdx);
    const upgradeOrder = [...ring].sort((a, b) => a.dist - b.dist);

    if (stats.fertile < 2) {
      for (const item of upgradeOrder) {
        if (stats.fertile >= 2) break;
        if (startSet.has(item.idx)) continue;
        const t = grid.terrain[item.idx]!;
        if (t === "TUNDRA" || t === "DENSE_FOREST" || t === "HILLS" || t === "MOUNTAINS") {
          setTileTerrain(grid, item.idx, stats.fertile === 0 ? "FARMLAND" : "LIGHT_FOREST");
          stats = computeLocalStartScore(grid, sIdx);
        }
      }
    }

    // Ensure at least 1 HILLS or LIGHT_FOREST within radius 2
    if (stats.hillsOrLight < 1) {
      for (const item of upgradeOrder) {
        if (stats.hillsOrLight >= 1) break;
        if (startSet.has(item.idx)) continue;
        const t = grid.terrain[item.idx]!;
        if (t === "TUNDRA" || t === "DENSE_FOREST" || t === "MOUNTAINS") {
          setTileTerrain(grid, item.idx, "HILLS");
          stats = computeLocalStartScore(grid, sIdx);
        }
      }
      if (stats.hillsOrLight < 1) {
        for (const item of upgradeOrder) {
          if (startSet.has(item.idx)) continue;
          if (grid.terrain[item.idx] === "FARMLAND") {
            setTileTerrain(grid, item.idx, "LIGHT_FOREST");
            stats = computeLocalStartScore(grid, sIdx);
            break;
          }
        }
      }
    }
  }

  classifyWater(grid, climate);
  refreshHarbors(grid);

  // Step 2: Active score equalization across starts so maxScore / minScore <= BALANCE_TARGET_SCORE_RATIO
  for (let iter = 0; iter < 36; iter++) {
    let minIdx = 0;
    let maxIdx = 0;
    let minScore = Infinity;
    let maxScore = -Infinity;

    for (let i = 0; i < startIndices.length; i++) {
      const s = computeLocalStartScore(grid, startIndices[i]!).score;
      if (s < minScore) {
        minScore = s;
        minIdx = i;
      }
      if (s > maxScore) {
        maxScore = s;
        maxIdx = i;
      }
    }

    if (minScore > 0 && maxScore / minScore <= BALANCE_TARGET_SCORE_RATIO) {
      break;
    }

    // Try boosting lowest-scoring start first
    const lowStart = startIndices[minIdx]!;
    const lowRing = getIndicesWithinRadius(grid, lowStart, 2).sort((a, b) => a.dist - b.dist);
    let improved = false;

    for (const item of lowRing) {
      if (startSet.has(item.idx)) continue;
      const t = grid.terrain[item.idx]!;
      if (t === "MOUNTAINS" || t === "TUNDRA" || t === "DENSE_FOREST") {
        setTileTerrain(grid, item.idx, "FARMLAND");
        improved = true;
        break;
      }
    }

    if (!improved) {
      for (const item of lowRing) {
        if (startSet.has(item.idx)) continue;
        const t = grid.terrain[item.idx]!;
        if (t === "LIGHT_FOREST" && computeLocalStartScore(grid, lowStart).hillsOrLight > 1) {
          setTileTerrain(grid, item.idx, "FARMLAND");
          improved = true;
          break;
        }
      }
    }

    if (!improved) {
      // Convert a non-harbor-critical radius-2 water tile into FARMLAND
      const highCoastCheck = (tileIdx: number): boolean => {
        // Ensure we don't remove the last COAST tile adjacent to lowStart
        const base = lowStart * 6;
        let coastCount = 0;
        let isAdj = false;
        for (let d = 0; d < 6; d++) {
          const n = grid.neighbors[base + d]!;
          if (n === tileIdx) isAdj = true;
          if (n !== -1 && grid.terrain[n] === "COAST") coastCount++;
        }
        return !isAdj || coastCount > 1;
      };
      for (const item of lowRing) {
        if (startSet.has(item.idx)) continue;
        if (isWaterTerrain(grid.terrain[item.idx]!) && highCoastCheck(item.idx)) {
          setTileTerrain(grid, item.idx, "FARMLAND");
          improved = true;
          break;
        }
      }
    }

    // If low start couldn't be boosted enough, gently trim excess FARMLAND on highest start
    if (!improved) {
      const highStart = startIndices[maxIdx]!;
      const highStats = computeLocalStartScore(grid, highStart);
      if (highStats.fertile > 3) {
        const highRing = getIndicesWithinRadius(grid, highStart, 2).sort((a, b) => b.dist - a.dist);
        for (const item of highRing) {
          if (startSet.has(item.idx)) continue;
          if (grid.terrain[item.idx] === "FARMLAND") {
            setTileTerrain(grid, item.idx, "TUNDRA");
            improved = true;
            break;
          }
        }
      }
    }

    if (!improved) break;
    classifyWater(grid, climate);
    refreshHarbors(grid);
  }
}

function placeNeutralSettlements(
  grid: MutableGrid,
  startIndices: readonly number[],
  size: MapSizePreset,
  usedNames: Set<string>,
  namePool: readonly string[],
  rng: Xoshiro128StarStar
): number[] {
  const targetNeutrals = size === "small" ? 8 : size === "medium" ? 12 : size === "large" ? 16 : 40;
  const placed: number[] = [];
  const allHolds = [...startIndices];

  const { width, height, count, terrain } = grid;
  const cx = (width - 1) / 2;
  const cy = (height - 1) / 2;

  for (let n = 0; n < targetNeutrals; n++) {
    let bestIdx = -1;
    let bestScore = -Infinity;

    for (let i = 0; i < count; i++) {
      const t = terrain[i]!;
      if (isWaterTerrain(t) || t === "MOUNTAINS" || t === "SETTLEMENT") continue;
      const c = grid.col[i]!;
      const r = grid.row[i]!;
      if (c < 1 || c > width - 2 || r < 1 || r > height - 2) continue;

      let minD = 9999;
      for (const h of allHolds) {
        const d = hexDistanceCoords(grid.q[i]!, grid.r[i]!, grid.q[h]!, grid.r[h]!);
        if (d < minD) minD = d;
      }
      if (minD < 4) continue;

      // Prefer well-spaced central/strategic tiles
      const dx = (c - cx) / Math.max(1, cx);
      const dy = (r - cy) / Math.max(1, cy);
      const centerBonus = Math.max(0, 1.5 - Math.sqrt(dx * dx + dy * dy)) * 3.0;
      const riverBonus = grid.riverEdges[i]! > 0 ? 1.5 : 0;
      const jitter = (rng.nextU32() / 0x100000000) * 1.2;
      const score = Math.min(minD, 8) * 2.5 + centerBonus + riverBonus + jitter;

      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }

    if (bestIdx === -1) break;

    let name = `Outpost ${n + 1}`;
    for (const candidateName of namePool) {
      if (!usedNames.has(candidateName)) {
        name = candidateName;
        usedNames.add(candidateName);
        break;
      }
    }

    setTileTerrain(grid, bestIdx, "SETTLEMENT");
    grid.settlementName[bestIdx] = name;
    placed.push(bestIdx);
    allHolds.push(bestIdx);
  }

  refreshHarbors(grid);
  return placed;
}

// ---------------------------------------------------------------------------
// Stage 5: Guaranteed Amphibious Connectivity Pass
// ---------------------------------------------------------------------------

function markAmphibiousReachable(grid: MutableGrid, originIdx: number, visited: Uint8Array): void {
  visited.fill(0);
  if (!isAmphibiousPassableIdx(grid, originIdx)) return;

  const queue = new Int32Array(grid.count);
  let head = 0;
  let tail = 0;
  visited[originIdx] = 1;
  queue[tail++] = originIdx;

  const neighbors = grid.neighbors;
  while (head < tail) {
    const cur = queue[head++]!;
    const base = cur * 6;
    for (let d = 0; d < 6; d++) {
      const n = neighbors[base + d]!;
      if (n !== -1 && visited[n] === 0 && isAmphibiousPassableIdx(grid, n)) {
        visited[n] = 1;
        queue[tail++] = n;
      }
    }
  }
}

function carveCorridorToComponent(
  grid: MutableGrid,
  reached: Uint8Array,
  targetIdx: number
): void {
  const { count, neighbors, terrain } = grid;
  const dist = new Int32Array(count);
  dist.fill(1_000_000_000);
  const parent = new Int32Array(count);
  parent.fill(-1);
  const closed = new Uint8Array(count);

  // Simple binary min-heap on (cost, idx)
  let heapIdx = new Int32Array(count * 8);
  let heapCost = new Int32Array(count * 8);
  let heapSize = 0;

  const push = (idx: number, cost: number) => {
    if (heapSize >= heapIdx.length) {
      const nextIdx = new Int32Array(heapIdx.length * 2);
      nextIdx.set(heapIdx);
      heapIdx = nextIdx;
      const nextCost = new Int32Array(heapCost.length * 2);
      nextCost.set(heapCost);
      heapCost = nextCost;
    }
    let i = heapSize++;
    heapIdx[i] = idx;
    heapCost[i] = cost;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heapCost[i]! < heapCost[p]!) {
        const ti = heapIdx[i]!;
        const tc = heapCost[i]!;
        heapIdx[i] = heapIdx[p]!;
        heapCost[i] = heapCost[p]!;
        heapIdx[p] = ti;
        heapCost[p] = tc;
        i = p;
      } else {
        break;
      }
    }
  };

  const pop = (): number => {
    const top = heapIdx[0]!;
    heapSize--;
    if (heapSize > 0) {
      heapIdx[0] = heapIdx[heapSize]!;
      heapCost[0] = heapCost[heapSize]!;
      let i = 0;
      while (true) {
        const l = i * 2 + 1;
        if (l >= heapSize) break;
        const r = l + 1;
        let s = l;
        if (r < heapSize && heapCost[r]! < heapCost[l]!) s = r;
        if (heapCost[s]! < heapCost[i]!) {
          const ti = heapIdx[i]!;
          const tc = heapCost[i]!;
          heapIdx[i] = heapIdx[s]!;
          heapCost[i] = heapCost[s]!;
          heapIdx[s] = ti;
          heapCost[s] = tc;
          i = s;
        } else {
          break;
        }
      }
    }
    return top;
  };

  // Seed multi-source Dijkstra with all tiles in the currently reachable component
  for (let i = 0; i < count; i++) {
    if (reached[i] === 1) {
      dist[i] = 0;
      push(i, 0);
    }
  }

  while (heapSize > 0) {
    const cur = pop();
    if (closed[cur] === 1) continue;
    closed[cur] = 1;
    if (cur === targetIdx) break;

    const curD = dist[cur]!;
    const base = cur * 6;
    for (let d = 0; d < 6; d++) {
      const n = neighbors[base + d]!;
      if (n === -1 || closed[n] === 1) continue;
      let step = 1;
      if (!isAmphibiousPassableIdx(grid, n)) {
        step = terrain[n] === "DEEP_SEA" ? 8 : 12;
      }
      const nd = curD + step;
      if (nd < dist[n]!) {
        dist[n] = nd;
        parent[n] = cur;
        push(n, nd);
      }
    }
  }

  // Carve blocking tiles along reconstructed corridor
  let cursor = targetIdx;
  while (cursor !== -1 && reached[cursor] === 0) {
    if (terrain[cursor] === "DEEP_SEA") {
      setTileTerrain(grid, cursor, "COAST");
      grid.carvedCoast[cursor] = 1;
    } else if (terrain[cursor] === "MOUNTAINS") {
      grid.isPass[cursor] = 1;
    }
    cursor = parent[cursor]!;
  }
}

export function ensureConnectivity(grid: MutableGrid, importantIndices: readonly number[]): void {
  if (importantIndices.length < 2) return;
  const anchor = importantIndices[0]!;
  const visited = new Uint8Array(grid.count);

  markAmphibiousReachable(grid, anchor, visited);

  for (let i = 1; i < importantIndices.length; i++) {
    const target = importantIndices[i]!;
    if (visited[target] === 1) continue;
    carveCorridorToComponent(grid, visited, target);
    markAmphibiousReachable(grid, anchor, visited);
  }
}

// ---------------------------------------------------------------------------
// Public Generator Entrypoints
// ---------------------------------------------------------------------------

function shuffleNames(rng: Xoshiro128StarStar, size: MapSizePreset): string[] {
  const pool = size === "huge" ? [...NORSE_HOLD_NAMES, ...HUGE_EXTRA_HOLD_NAMES] : [...NORSE_HOLD_NAMES];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = rng.nextInt(i + 1);
    const tmp = pool[i]!;
    pool[i] = pool[j]!;
    pool[j] = tmp;
  }
  return pool;
}

export function generateProceduralMap(config: ProceduralMapConfig): MapDefinition {
  if (!isPlainObject(config)) {
    throw new TypeError("ProceduralMapConfig must be a plain object");
  }

  if (typeof config.size !== "string" || !Object.hasOwn(MAP_SIZE_PRESETS, config.size)) {
    throw new RangeError(`Unknown map size preset: ${String(config.size)}`);
  }
  const size = config.size as MapSizePreset;
  const preset = MAP_SIZE_PRESETS[size];

  const climateRaw = config.climate === undefined ? "fjord" : config.climate;
  if (typeof climateRaw !== "string" || !Object.hasOwn(CLIMATE_LABELS, climateRaw)) {
    throw new RangeError(`Unknown map climate: ${String(climateRaw)}`);
  }
  const climate = climateRaw as MapClimate;

  if (
    typeof config.seed !== "number" ||
    !Number.isSafeInteger(config.seed) ||
    config.seed < 0 ||
    config.seed > 0xffffffff
  ) {
    throw new RangeError(
      `seed must be an integer in [0, 4294967295], got ${String(config.seed)}`
    );
  }

  const playerCount = config.playerCount ?? preset.maxPlayers;
  if (
    typeof playerCount !== "number" ||
    !Number.isSafeInteger(playerCount) ||
    playerCount < preset.minPlayers ||
    playerCount > preset.maxPlayers
  ) {
    throw new RangeError(
      `playerCount for size "${size}" must be an integer in [${preset.minPlayers}, ${preset.maxPlayers}], got ${String(playerCount)}`
    );
  }

  let validatedId: string | undefined;
  if (config.id !== undefined) {
    if (typeof config.id !== "string") {
      throw new RangeError("ProceduralMapConfig.id must be a string");
    }
    const trimmed = config.id.trim();
    if (
      trimmed.length === 0 ||
      config.id.length > MAX_PROCEDURAL_ID_LENGTH ||
      CONTROL_CHAR_RE.test(config.id) ||
      FORBIDDEN_PROTOTYPE_KEYS.has(trimmed)
    ) {
      throw new RangeError(`Invalid ProceduralMapConfig.id: "${config.id}"`);
    }
    validatedId = trimmed;
  }

  let validatedName: string | undefined;
  if (config.name !== undefined) {
    if (typeof config.name !== "string") {
      throw new RangeError("ProceduralMapConfig.name must be a string");
    }
    const trimmed = config.name.trim();
    if (
      trimmed.length === 0 ||
      config.name.length > MAX_PROCEDURAL_NAME_LENGTH ||
      CONTROL_CHAR_RE.test(config.name)
    ) {
      throw new RangeError(`Invalid ProceduralMapConfig.name: "${config.name}"`);
    }
    validatedName = trimmed;
  }

  const seedU32 = config.seed >>> 0;
  const rng = Xoshiro128StarStar.fromSeed(seedU32);
  const grid = createGrid(preset.width, preset.height);

  // 1. Deterministic height, moisture, climate shaping, and terrain assignment
  generateHeightAndTerrain(grid, climate, size, rng);

  // 2. Continuous symmetric downhill hex-edge rivers
  generateRivers(grid, climate, size, rng);

  // 3. Greedy max-min spaced start positions
  const namePool = shuffleNames(rng, size);
  const usedNames = new Set<string>();
  const startIndices = pickStartIndices(grid, playerCount, climate, rng);

  const starts: StartPosition[] = [];
  for (let slot = 0; slot < startIndices.length; slot++) {
    const idx = startIndices[slot]!;
    const holdName = namePool[slot] ?? `Hold ${slot + 1}`;
    usedNames.add(holdName);

    setTileTerrain(grid, idx, "SETTLEMENT");
    grid.settlementName[idx] = holdName;

    starts.push(
      Object.freeze({
        slot,
        q: grid.q[idx]!,
        r: grid.r[idx]!,
        name: holdName
      })
    );
  }

  // 4. Place neutral settlements spaced away from starts
  const neutralIndices = placeNeutralSettlements(
    grid,
    startIndices,
    size,
    usedNames,
    namePool,
    rng
  );

  // 5. Guarantee amphibious reachability across all starts & neutral settlements before balancing
  const importantIndices = [...startIndices, ...neutralIndices];
  ensureConnectivity(grid, importantIndices);

  // 6. Balance start neighborhoods (fertility, resources, fair score spread) preserving carved straits & north_sea shelves
  balanceStartNeighborhoods(grid, startIndices, climate);

  // 7. Re-verify connectivity (O(V+E) guard) and finalize harbor/water-river invariants
  ensureConnectivity(grid, importantIndices);
  refreshHarbors(grid);
  for (let i = 0; i < grid.count; i++) {
    if (isWaterTerrain(grid.terrain[i]!)) {
      clearRiverEdgesOnTile(grid, i);
    }
  }

  // Build frozen canonical MapTile list
  const tiles: MapTile[] = new Array(grid.count);
  for (let i = 0; i < grid.count; i++) {
    const terrain = grid.terrain[i]!;
    const tile: {
      q: number;
      r: number;
      terrain: TerrainType;
      elevation: ElevationTier;
      riverEdges: number;
      isPass?: boolean;
      settlementName?: string;
      hasHarbor?: boolean;
    } = {
      q: grid.q[i]!,
      r: grid.r[i]!,
      terrain,
      elevation: grid.elevation[i]!,
      riverEdges: grid.riverEdges[i]!
    };
    if (terrain === "MOUNTAINS" && grid.isPass[i] === 1) {
      tile.isPass = true;
    }
    if (terrain === "SETTLEMENT") {
      const sName = grid.settlementName[i];
      if (sName !== undefined) {
        tile.settlementName = sName;
      }
      if (grid.hasHarbor[i] === 1) {
        tile.hasHarbor = true;
      }
    }
    tiles[i] = Object.freeze(tile);
  }

  tiles.sort(compareAxial);

  const id = validatedId ?? `procedural-${climate}-${size}-${seedU32}`;
  const name = validatedName ?? `${CLIMATE_LABELS[climate]} #${seedU32}`;

  return Object.freeze({
    schemaVersion: MAP_SCHEMA_VERSION,
    id,
    name,
    description: `Procedurally generated ${size} ${CLIMATE_LABELS[climate]} realm (${preset.width}x${preset.height}, ${playerCount} holds, seed ${seedU32}).`,
    minPlayers: preset.minPlayers,
    maxPlayers: playerCount,
    tiles: Object.freeze(tiles),
    starts: Object.freeze(starts)
  });
}

export class TsMapGenerator implements IMapGenerator {
  readonly backend = "ts" as const;

  generate(config: ProceduralMapConfig): MapDefinition {
    return generateProceduralMap(config);
  }
}
