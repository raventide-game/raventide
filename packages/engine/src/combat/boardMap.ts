import { Xoshiro128StarStar } from "../prng.js";
import type { BattleMap, CellFeature, CombatTerrainKind } from "./types.js";

export const MAP_BOARD_W = 24;
export const MAP_BOARD_H = 12;
const BOARD_CELLS = MAP_BOARD_W * MAP_BOARD_H;

export interface BattleMapSpec {
  readonly seed: number;
  readonly terrain: CombatTerrainKind;
  readonly attackerElevation: number;
  readonly defenderElevation: number;
  readonly riverCrossing: boolean;
  readonly fortificationPct: number;
  readonly attackerTerrain?: CombatTerrainKind | undefined;
  readonly hasRoad?: boolean | undefined;
  readonly riverBehindDefender?: boolean | undefined;
}

export interface CellFeatureInfo {
  readonly label: string;
  readonly settlementLabel?: string;
  readonly passable: boolean;
  readonly blocksLos: boolean;
  readonly moveCost: number | null;
  readonly summary: string;
  readonly settlementSummary?: string;
}

export const CELL_FEATURE_INFO: Readonly<Record<CellFeature, CellFeatureInfo>> = {
  OPEN: {
    label: "Open Ground",
    passable: true,
    blocksLos: false,
    moveCost: 100,
    summary: "Clear ground · normal march · no cover"
  },
  ROAD: {
    label: "Road / Bridge",
    passable: true,
    blocksLos: false,
    moveCost: 80,
    summary: "Fast march (-20% step cost) · dry crossing over rivers"
  },
  WOODS: {
    label: "Woods",
    passable: true,
    blocksLos: false,
    moveCost: 125,
    summary: "-25% arrow damage · +10% melee defense · conceals >3 cells · slower march"
  },
  DENSE_WOODS: {
    label: "Dense Woods",
    passable: true,
    blocksLos: true,
    moveCost: 150,
    summary: "-40% arrow damage · blocks line of sight · conceals >2 cells · halves charge"
  },
  HIGH_GROUND: {
    label: "High Ground",
    passable: true,
    blocksLos: false,
    moveCost: 130,
    summary: "+1 bow range · +15% downhill arrows · +12% downhill melee · +2 spot range"
  },
  BOG: {
    label: "Mire / Bog",
    passable: true,
    blocksLos: false,
    moveCost: 155,
    summary: "Slow march · -12% melee defense · negates charge"
  },
  FORD: {
    label: "Shallow Ford",
    passable: true,
    blocksLos: false,
    moveCost: 155,
    summary: "Slow wading · -18% melee attack · -12% melee defense · negates charge"
  },
  DEEP_WATER: {
    label: "Deep Water",
    passable: false,
    blocksLos: false,
    moveCost: null,
    summary: "Impassable river channel · arrows can shoot across"
  },
  OBSTACLE: {
    label: "Rocky Crags",
    settlementLabel: "Longhouse",
    passable: false,
    blocksLos: true,
    moveCost: null,
    summary: "Impassable crags · blocks arrows and line of sight",
    settlementSummary: "Impassable building · blocks arrows and line of sight"
  },
  WALL: {
    label: "Palisade Wall",
    passable: false,
    blocksLos: false,
    moveCost: null,
    summary: "Impassable wall · arrows arc over · -25% arrow damage to defenders behind"
  },
  GATE: {
    label: "Gate / Breach",
    passable: true,
    blocksLos: false,
    moveCost: 110,
    summary: "Passable choke point · -20% arrow damage · defenders hold fortification bonus"
  }
};

export function cellIdx(x: number, y: number): number {
  return y * MAP_BOARD_W + x;
}

export function cellAt(map: BattleMap, x: number, y: number): CellFeature {
  return map.cells[y * map.width + x] ?? "OPEN";
}

export function cellPassable(f: CellFeature): boolean {
  return f !== "DEEP_WATER" && f !== "OBSTACLE" && f !== "WALL";
}

export function cellBlocksLos(f: CellFeature): boolean {
  return f === "DENSE_WOODS" || f === "OBSTACLE";
}

export function describeCellFeature(f: CellFeature, terrain: CombatTerrainKind): {
  readonly label: string;
  readonly summary: string;
} {
  const info = CELL_FEATURE_INFO[f];
  if (terrain === "SETTLEMENT" && info.settlementLabel && info.settlementSummary) {
    return { label: info.settlementLabel, summary: info.settlementSummary };
  }
  if (terrain === "COAST" && f === "FORD") {
    return {
      label: "Coastal Shallows",
      summary: "Shallow coastal tide · slow wading · -18% melee attack · -12% melee defense · negates charge"
    };
  }
  return { label: info.label, summary: info.summary };
}

export function hasBattleLineOfSight(
  map: BattleMap,
  ax: number,
  ay: number,
  bx: number,
  by: number
): boolean {
  let x0 = ax;
  let y0 = ay;
  let x1 = bx;
  let y1 = by;
  if (bx < ax || (bx === ax && by < ay)) {
    x0 = bx;
    y0 = by;
    x1 = ax;
    y1 = ay;
  }
  const sx0 = x0;
  const sy0 = y0;
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const stepX = x0 < x1 ? 1 : -1;
  const stepY = y0 < y1 ? 1 : -1;
  let err = dx + dy;

  for (;;) {
    if ((x0 !== sx0 || y0 !== sy0) && (x0 !== x1 || y0 !== y1)) {
      if (cellBlocksLos(cellAt(map, x0, y0))) {
        return false;
      }
    }
    if (x0 === x1 && y0 === y1) {
      break;
    }
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x0 += stepX;
    }
    if (e2 <= dx) {
      err += dx;
      y0 += stepY;
    }
  }
  return true;
}

function terrainTag(t: CombatTerrainKind): number {
  switch (t) {
    case "FARMLAND":
      return 1;
    case "LIGHT_FOREST":
      return 2;
    case "DENSE_FOREST":
      return 3;
    case "HILLS":
      return 4;
    case "MOUNTAINS":
      return 5;
    case "TUNDRA":
      return 6;
    case "SETTLEMENT":
      return 7;
    case "COAST":
      return 8;
  }
}

function nextRange(rng: Xoshiro128StarStar, lo: number, hi: number): number {
  if (hi <= lo) return lo;
  return (lo + (rng.nextU32() % (hi - lo + 1))) >>> 0;
}

function paintBlob(
  cells: CellFeature[],
  rng: Xoshiro128StarStar,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  feat: CellFeature,
  xLo: number,
  xHi: number,
  yLo: number,
  yHi: number
): void {
  const minX = Math.max(xLo, Math.max(0, cx - rx));
  const maxX = Math.min(xHi, cx + rx);
  const minY = Math.max(yLo, Math.max(0, cy - ry));
  const maxY = Math.min(yHi, cy + ry);
  const rx2 = Math.max(1, rx * rx);
  const ry2 = Math.max(1, ry * ry);
  const lim = rx2 * ry2;

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const dx = Math.abs(x - cx);
      const dy = Math.abs(y - cy);
      const d2 = dx * dx * ry2 + dy * dy * rx2;
      if (d2 <= lim) {
        const jitter = 75 + (rng.nextU32() % 50);
        if (d2 * 100 <= lim * jitter) {
          cells[cellIdx(x, y)] = feat;
        }
      }
    }
  }
}

function paintBiomeZone(
  cells: CellFeature[],
  rng: Xoshiro128StarStar,
  terrain: CombatTerrainKind,
  xLo: number,
  xHi: number
): void {
  const span = Math.max(0, xHi - xLo) + 1;
  const isStrip = span <= 9;
  switch (terrain) {
    case "FARMLAND": {
      const copses = isStrip ? 1 : 2;
      for (let i = 0; i < copses; i++) {
        const cx = isStrip
          ? nextRange(rng, Math.max(xLo, 2), Math.min(xHi, 21))
          : nextRange(rng, Math.max(xLo, 6), Math.min(xHi, 17));
        const cy = (i + (rng.nextU32() % 2)) % 2 === 0 ? nextRange(rng, 0, 2) : nextRange(rng, 9, 11);
        const yLo = cy <= 3 ? 0 : 8;
        const yHi = cy <= 3 ? 3 : 11;
        paintBlob(
          cells,
          rng,
          cx,
          cy,
          2,
          1,
          "WOODS",
          isStrip ? xLo : Math.max(xLo, 5),
          isStrip ? xHi : Math.min(xHi, 18),
          yLo,
          yHi
        );
      }
      if (!isStrip && rng.nextU32() % 2 === 0) {
        const cx = nextRange(rng, Math.max(xLo, 6), Math.min(xHi, 17));
        const top = rng.nextU32() % 2 === 0;
        const cy = top ? nextRange(rng, 1, 2) : nextRange(rng, 9, 10);
        paintBlob(
          cells,
          rng,
          cx,
          cy,
          2,
          1,
          "HIGH_GROUND",
          Math.max(xLo, 5),
          Math.min(xHi, 18),
          top ? 0 : 8,
          top ? 3 : 11
        );
      }
      break;
    }
    case "LIGHT_FOREST": {
      const groves = isStrip ? 2 : 4;
      for (let i = 0; i < groves; i++) {
        const cx = nextRange(rng, xLo, xHi);
        const cy = nextRange(rng, 1, 10);
        const rx = nextRange(rng, 2, 3);
        const ry = nextRange(rng, 2, 3);
        paintBlob(cells, rng, cx, cy, rx, ry, "WOODS", xLo, xHi, 0, 11);
      }
      if (!isStrip) {
        const cx = nextRange(rng, Math.max(xLo, 5), Math.min(xHi, 18));
        const cy = nextRange(rng, 2, 9);
        paintBlob(cells, rng, cx, cy, 2, 1, "DENSE_WOODS", Math.max(xLo, 5), Math.min(xHi, 18), 0, 11);
      }
      break;
    }
    case "DENSE_FOREST": {
      const groves = isStrip ? 3 : 7;
      for (let i = 0; i < groves; i++) {
        const cx = nextRange(rng, xLo, xHi);
        const cy = nextRange(rng, 0, 11);
        const rx = nextRange(rng, 2, 4);
        const ry = nextRange(rng, 2, 3);
        paintBlob(cells, rng, cx, cy, rx, ry, "WOODS", xLo, xHi, 0, 11);
      }
      const cores = isStrip ? 2 : 5;
      for (let i = 0; i < cores; i++) {
        const cx = nextRange(rng, Math.max(xLo, 4), Math.min(xHi, 19));
        const cy = nextRange(rng, 1, 10);
        const rx = nextRange(rng, 2, 3);
        const ry = nextRange(rng, 1, 2);
        paintBlob(cells, rng, cx, cy, rx, ry, "DENSE_WOODS", xLo, xHi, 0, 11);
      }
      break;
    }
    case "HILLS": {
      const ridges = isStrip ? 2 : 4;
      for (let i = 0; i < ridges; i++) {
        const cx = nextRange(rng, xLo, xHi);
        const cy = nextRange(rng, 1, 10);
        const rx = nextRange(rng, 2, 3);
        const ry = nextRange(rng, 2, 3);
        paintBlob(cells, rng, cx, cy, rx, ry, "HIGH_GROUND", xLo, xHi, 0, 11);
      }
      const copses = isStrip ? 1 : 2;
      for (let i = 0; i < copses; i++) {
        const cx = nextRange(rng, xLo, xHi);
        const cy = nextRange(rng, 0, 11);
        paintBlob(cells, rng, cx, cy, 2, 1, "WOODS", xLo, xHi, 0, 11);
      }
      if (!isStrip) {
        for (let i = 0; i < 2; i++) {
          const cx = nextRange(rng, Math.max(xLo, 6), Math.min(xHi, 17));
          const cy = nextRange(rng, 1, 10);
          paintBlob(cells, rng, cx, cy, 1, 1, "OBSTACLE", Math.max(xLo, 6), Math.min(xHi, 17), 0, 11);
        }
      }
      break;
    }
    case "MOUNTAINS": {
      const ridges = isStrip ? 2 : 4;
      for (let i = 0; i < ridges; i++) {
        const cx = nextRange(rng, xLo, xHi);
        const cy = nextRange(rng, 0, 11);
        const rx = nextRange(rng, 2, 4);
        const ry = nextRange(rng, 2, 3);
        paintBlob(cells, rng, cx, cy, rx, ry, "HIGH_GROUND", xLo, xHi, 0, 11);
      }
      const crags = isStrip ? 1 : 3;
      for (let i = 0; i < crags; i++) {
        const cx = nextRange(rng, Math.max(xLo, 6), Math.min(xHi, 17));
        const cy =
          i % 3 === 0 ? nextRange(rng, 0, 3) : i % 3 === 1 ? nextRange(rng, 4, 7) : nextRange(rng, 8, 11);
        paintBlob(cells, rng, cx, cy, 1, 1, "OBSTACLE", Math.max(xLo, 6), Math.min(xHi, 17), 0, 11);
      }
      break;
    }
    case "TUNDRA": {
      const bogs = isStrip ? 1 : 3;
      for (let i = 0; i < bogs; i++) {
        const cx = nextRange(rng, Math.max(xLo, 5), Math.min(xHi, 18));
        const cy = nextRange(rng, 1, 10);
        const rx = nextRange(rng, 2, 3);
        const ry = nextRange(rng, 1, 2);
        paintBlob(cells, rng, cx, cy, rx, ry, "BOG", Math.max(xLo, 5), Math.min(xHi, 18), 0, 11);
      }
      const ridges = isStrip ? 1 : 2;
      for (let i = 0; i < ridges; i++) {
        const cx = nextRange(rng, xLo, xHi);
        const cy = nextRange(rng, 0, 11);
        paintBlob(cells, rng, cx, cy, 2, 1, "HIGH_GROUND", xLo, xHi, 0, 11);
      }
      if (!isStrip) {
        const cx = nextRange(rng, Math.max(xLo, 7), Math.min(xHi, 16));
        const cy = nextRange(rng, 2, 9);
        paintBlob(cells, rng, cx, cy, 1, 1, "OBSTACLE", Math.max(xLo, 7), Math.min(xHi, 16), 0, 11);
      }
      break;
    }
    case "COAST": {
      const topShore = rng.nextU32() % 2 === 0;
      const shoreLo = Math.max(xLo, 5);
      const shoreHi = Math.min(xHi, 18);
      if (shoreLo <= shoreHi) {
        for (let x = shoreLo; x <= shoreHi; x++) {
          const outerY = topShore ? 0 : 11;
          const innerY = topShore ? 1 : 10;
          const roll = rng.nextU32() % 4;
          cells[cellIdx(x, outerY)] = "DEEP_WATER";
          cells[cellIdx(x, innerY)] = roll === 0 ? "DEEP_WATER" : "FORD";
        }
      }
      if (!isStrip) {
        const cx = nextRange(rng, Math.max(xLo, 6), Math.min(xHi, 17));
        const cy = topShore ? nextRange(rng, 7, 10) : nextRange(rng, 1, 4);
        paintBlob(cells, rng, cx, cy, 2, 1, "HIGH_GROUND", xLo, xHi, 0, 11);
        const rx = nextRange(rng, Math.max(xLo, 6), Math.min(xHi, 17));
        const ry = topShore ? nextRange(rng, 2, 4) : nextRange(rng, 7, 9);
        cells[cellIdx(rx, ry)] = "OBSTACLE";
      }
      break;
    }
    case "SETTLEMENT": {
      if (isStrip) {
        const cottages = 1 + (rng.nextU32() % 2);
        for (let i = 0; i < cottages; i++) {
          const bx = nextRange(rng, Math.max(xLo, 4), Math.min(xHi, 7));
          const by = i === 0 ? nextRange(rng, 1, 3) : nextRange(rng, 8, 10);
          if (bx >= xLo && bx <= xHi) {
            cells[cellIdx(bx, by)] = "OBSTACLE";
          }
        }
      } else {
        for (let i = 0; i < 2; i++) {
          const cx = nextRange(rng, Math.max(xLo, 5), Math.min(xHi, 12));
          const cy = i === 0 ? nextRange(rng, 0, 2) : nextRange(rng, 9, 11);
          paintBlob(cells, rng, cx, cy, 2, 1, "WOODS", Math.max(xLo, 4), Math.min(xHi, 13), 0, 11);
        }
        const slots = [
          [10, 13, 1, 2],
          [10, 13, 9, 10],
          [15, 17, 1, 3],
          [15, 17, 8, 10]
        ] as const;
        for (const [sxLo, sxHi, syLo, syHi] of slots) {
          const bx = nextRange(rng, Math.max(sxLo, xLo), Math.min(sxHi, xHi));
          const by = nextRange(rng, syLo, syHi);
          if (bx >= xLo && bx <= xHi) {
            cells[cellIdx(bx, by)] = "OBSTACLE";
          }
        }
      }
      break;
    }
  }
}

function floodFromAttackerFront(cells: CellFeature[]): Uint8Array {
  const visited = new Uint8Array(BOARD_CELLS);
  const queue = new Int32Array(BOARD_CELLS);
  let head = 0;
  let tail = 0;

  for (let y = 0; y < MAP_BOARD_H; y++) {
    const idx = cellIdx(3, y);
    if (cellPassable(cells[idx]!)) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  }

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1]
  ] as const;

  while (head < tail) {
    const cur = queue[head++]!;
    const cx = cur % MAP_BOARD_W;
    const cy = Math.floor(cur / MAP_BOARD_W);
    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= MAP_BOARD_W || ny >= MAP_BOARD_H) continue;
      const nidx = cellIdx(nx, ny);
      if (!visited[nidx] && cellPassable(cells[nidx]!)) {
        visited[nidx] = 1;
        queue[tail++] = nidx;
      }
    }
  }
  return visited;
}

function ensureConnectivity(cells: CellFeature[]): void {
  let visited = floodFromAttackerFront(cells);
  let reachedDef = false;
  for (let y = 0; y < MAP_BOARD_H; y++) {
    if (visited[cellIdx(20, y)]) {
      reachedDef = true;
      break;
    }
  }

  if (!reachedDef) {
    for (let x = 4; x <= 19; x++) {
      const idx = cellIdx(x, 5);
      if (!cellPassable(cells[idx]!)) {
        cells[idx] =
          cells[idx] === "DEEP_WATER" ? "FORD" : cells[idx] === "WALL" ? "GATE" : "OPEN";
      }
    }
    visited = floodFromAttackerFront(cells);
  }

  for (let y = 0; y < MAP_BOARD_H; y++) {
    for (let x = 4; x <= 19; x++) {
      const idx = cellIdx(x, y);
      if (cellPassable(cells[idx]!) && !visited[idx]) {
        cells[idx] = "OBSTACLE";
      }
    }
  }
}

export function generateBattleMap(spec: BattleMapSpec): BattleMap {
  const cells: CellFeature[] = Array(BOARD_CELLS).fill("OPEN");

  const atkTag = spec.attackerTerrain ? terrainTag(spec.attackerTerrain) : 0;
  const flags =
    ((spec.attackerElevation & 0xf) |
      ((spec.defenderElevation & 0xf) << 4) |
      ((spec.riverCrossing ? 1 : 0) << 8) |
      ((spec.fortificationPct > 0 ? 1 : 0) << 9) |
      ((spec.hasRoad ? 1 : 0) << 10)) >>>
    0;
  const mix =
    (Math.imul(terrainTag(spec.terrain), 0x9e3779b9) +
      Math.imul(atkTag, 0x85ebca6b) +
      Math.imul(flags, 0xc2b2ae35)) >>>
    0;
  const mapSeed = (((spec.seed >>> 0) ^ 0x51c04b17) + mix) >>> 0;
  const rng = Xoshiro128StarStar.fromSeed(mapSeed);

  // Stage 1: Biome zones
  const splitAttacker = spec.attackerTerrain !== undefined && spec.attackerTerrain !== spec.terrain;
  if (splitAttacker) {
    paintBiomeZone(cells, rng, spec.attackerTerrain, 0, 7);
    paintBiomeZone(cells, rng, spec.terrain, 7, 23);
  } else {
    paintBiomeZone(cells, rng, spec.terrain, 0, 23);
  }

  // Stage 2: Elevation bias
  if (spec.attackerElevation > spec.defenderElevation) {
    const cy = nextRange(rng, 4, 7);
    paintBlob(cells, rng, 3, cy, 3, 3, "HIGH_GROUND", 1, 6, 1, 10);
  } else if (spec.defenderElevation > spec.attackerElevation) {
    const cy = nextRange(rng, 4, 7);
    paintBlob(cells, rng, 20, cy, 3, 3, "HIGH_GROUND", 17, 22, 1, 10);
  }

  // Stage 3: 4-connected river crossing with 2 carved fords
  let upperFordY = 3;
  let lowerFordY = 8;
  if (spec.riverCrossing) {
    let rx = nextRange(rng, 10, 12);
    for (let y = 0; y < MAP_BOARD_H; y++) {
      cells[cellIdx(rx, y)] = "DEEP_WATER";
      if (y + 1 < MAP_BOARD_H) {
        const roll = rng.nextU32() % 3;
        const nextRx = roll === 0 && rx > 10 ? rx - 1 : roll === 2 && rx < 13 ? rx + 1 : rx;
        if (nextRx !== rx) {
          cells[cellIdx(nextRx, y)] = "DEEP_WATER";
        }
        rx = nextRx;
      }
    }
    upperFordY = nextRange(rng, 2, 3);
    lowerFordY = nextRange(rng, 7, 8);
    for (const fy of [upperFordY, upperFordY + 1, lowerFordY, lowerFordY + 1]) {
      for (let x = 9; x <= 14; x++) {
        if (cells[cellIdx(x, fy)] === "DEEP_WATER") {
          cells[cellIdx(x, fy)] = "FORD";
        }
      }
    }
  }

  // Stage 4: Fortifications (Palisade wall & symmetric gates)
  let upperGateY = 3;
  let lowerGateY = 7;
  if (spec.fortificationPct > 0) {
    for (let y = 0; y < MAP_BOARD_H; y++) {
      cells[cellIdx(19, y)] = "WALL";
    }
    let gateRows: number[];
    if (rng.nextU32() % 2 === 0) {
      upperGateY = 3;
      lowerGateY = 7;
      gateRows = [3, 4, 7, 8];
    } else {
      upperGateY = 3;
      lowerGateY = 8;
      gateRows = [2, 3, 8, 9];
    }
    if (spec.fortificationPct <= 15) {
      gateRows.push(5, 6);
    }
    for (const gy of gateRows) {
      cells[cellIdx(19, gy)] = "GATE";
      if (!cellPassable(cells[cellIdx(18, gy)]!)) {
        cells[cellIdx(18, gy)] = "OPEN";
      }
      if (!cellPassable(cells[cellIdx(20, gy)]!)) {
        cells[cellIdx(20, gy)] = "OPEN";
      }
    }
  }

  // Stage 5: Road & Bridge (with smooth meandering aligned to ford/gate rows)
  if (spec.hasRoad) {
    const upperLane = rng.nextU32() % 2 === 0;
    const fordY = upperLane ? upperFordY : lowerFordY;
    const gateY = upperLane ? upperGateY : lowerGateY;
    let ry = spec.riverCrossing
      ? fordY
      : spec.fortificationPct > 0
        ? gateY
        : nextRange(rng, 4, 7);
    for (let x = 0; x < MAP_BOARD_W; x++) {
      const idx = cellIdx(x, ry);
      if (cells[idx] !== "GATE") {
        cells[idx] = "ROAD";
      }
      let nextRy = ry;
      if (spec.riverCrossing && x >= 5 && x <= 14) {
        if (ry < fordY) nextRy = ry + 1;
        else if (ry > fordY) nextRy = ry - 1;
      } else if (spec.fortificationPct > 0 && x >= 12 && x <= 19) {
        if (ry < gateY) nextRy = ry + 1;
        else if (ry > gateY) nextRy = ry - 1;
      } else if (x >= 2 && x <= 20 && rng.nextU32() % 4 === 0) {
        nextRy = rng.nextU32() % 2 === 0 ? Math.max(2, ry - 1) : Math.min(9, ry + 1);
      }
      if (nextRy !== ry) {
        const bendIdx = cellIdx(x, nextRy);
        if (cells[bendIdx] !== "WALL" && cells[bendIdx] !== "GATE") {
          cells[bendIdx] = "ROAD";
        }
        ry = nextRy;
      }
    }
  }

  // Stage 6: Guaranteed Invariants
  const atkForest = (spec.attackerTerrain ?? spec.terrain) === "DENSE_FOREST";
  const defForest = spec.terrain === "DENSE_FOREST";
  for (let y = 0; y < MAP_BOARD_H; y++) {
    for (const x of [0, 1, 2, 3, 20, 21, 22, 23]) {
      const idx = cellIdx(x, y);
      const f = cells[idx]!;
      if (!cellPassable(f) || f === "FORD" || f === "BOG") {
        cells[idx] = (x <= 3 && atkForest) || (x >= 20 && defForest) ? "WOODS" : "OPEN";
      }
    }
  }

  if (
    spec.terrain === "FARMLAND" &&
    spec.attackerTerrain === undefined &&
    !spec.riverCrossing &&
    spec.fortificationPct === 0 &&
    !spec.hasRoad &&
    spec.attackerElevation === spec.defenderElevation
  ) {
    for (let y = 4; y <= 7; y++) {
      for (let x = 0; x < MAP_BOARD_W; x++) {
        cells[cellIdx(x, y)] = "OPEN";
      }
    }
  }

  ensureConnectivity(cells);

  return {
    width: MAP_BOARD_W,
    height: MAP_BOARD_H,
    cells
  };
}
