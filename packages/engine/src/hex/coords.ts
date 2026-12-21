export interface AxialCoord {
  readonly q: number;
  readonly r: number;
}

export type HexDirection = 0 | 1 | 2 | 3 | 4 | 5;

/**
 * Canonical pointy-top axial neighbor offsets:
 * 0: East, 1: Southeast, 2: Southwest, 3: West, 4: Northwest, 5: Northeast
 */
export const HEX_DIRECTIONS: readonly AxialCoord[] = [
  { q: 1, r: 0 },
  { q: 0, r: 1 },
  { q: -1, r: 1 },
  { q: -1, r: 0 },
  { q: 0, r: -1 },
  { q: 1, r: -1 }
] as const;

export const MAX_ABS_COORD = 16_384;

const SQRT3 = Math.sqrt(3);

export function normalizeZero(n: number): number {
  return n === 0 ? 0 : n;
}

export function axialKey(coord: AxialCoord): string {
  return `${normalizeZero(coord.q)},${normalizeZero(coord.r)}`;
}

export function axialEquals(a: AxialCoord, b: AxialCoord): boolean {
  return a.q === b.q && a.r === b.r;
}

export function compareAxial(a: AxialCoord, b: AxialCoord): number {
  if (a.r !== b.r) {
    return a.r - b.r;
  }
  return a.q - b.q;
}

export function hexDistance(a: AxialCoord, b: AxialCoord): number {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dq + dr) + Math.abs(dr)) / 2;
}

export function hexDistanceCoords(aq: number, ar: number, bq: number, br: number): number {
  const dq = aq - bq;
  const dr = ar - br;
  return (Math.abs(dq) + Math.abs(dq + dr) + Math.abs(dr)) / 2;
}

export function oppositeDirection(dir: HexDirection): HexDirection {
  return ((dir + 3) % 6) as HexDirection;
}

export function hexNeighbor(coord: AxialCoord, dir: HexDirection): AxialCoord {
  const d = HEX_DIRECTIONS[dir]!;
  return {
    q: normalizeZero(coord.q + d.q),
    r: normalizeZero(coord.r + d.r)
  };
}

export function hexNeighbors(coord: AxialCoord): AxialCoord[] {
  return HEX_DIRECTIONS.map((d) => ({
    q: normalizeZero(coord.q + d.q),
    r: normalizeZero(coord.r + d.r)
  }));
}

function assertHexDirection(dir: HexDirection): void {
  if (!Number.isInteger(dir) || dir < 0 || dir > 5) {
    throw new RangeError(`HexDirection must be an integer in [0, 5], got ${String(dir)}`);
  }
}

export function hasRiverOnEdge(riverEdges: number, dir: HexDirection): boolean {
  assertHexDirection(dir);
  return (riverEdges & (1 << dir)) !== 0;
}

export function setRiverOnEdge(riverEdges: number, dir: HexDirection): number {
  assertHexDirection(dir);
  return (riverEdges | (1 << dir)) & 0x3f;
}

export function hexRing(center: AxialCoord, radius: number): AxialCoord[] {
  if (!Number.isSafeInteger(radius) || radius < 0) {
    throw new RangeError(`hexRing radius must be a non-negative integer, got ${radius}`);
  }
  if (radius === 0) {
    return [{ q: normalizeZero(center.q), r: normalizeZero(center.r) }];
  }
  const results: AxialCoord[] = [];
  const startDir = HEX_DIRECTIONS[4]!;
  let curQ = center.q + startDir.q * radius;
  let curR = center.r + startDir.r * radius;

  for (let side = 0; side < 6; side++) {
    const step = HEX_DIRECTIONS[side]!;
    for (let i = 0; i < radius; i++) {
      results.push({ q: normalizeZero(curQ), r: normalizeZero(curR) });
      curQ += step.q;
      curR += step.r;
    }
  }
  return results;
}

export function hexSpiral(center: AxialCoord, maxRadius: number): AxialCoord[] {
  if (!Number.isSafeInteger(maxRadius) || maxRadius < 0) {
    throw new RangeError(`hexSpiral maxRadius must be a non-negative integer, got ${maxRadius}`);
  }
  const results: AxialCoord[] = [];
  for (let r = 0; r <= maxRadius; r++) {
    for (const coord of hexRing(center, r)) {
      results.push(coord);
    }
  }
  return results;
}

function assertPositiveHexRadius(hexRadius: number): void {
  if (!Number.isFinite(hexRadius) || hexRadius <= 0) {
    throw new RangeError(`hexRadius must be a finite positive number, got ${hexRadius}`);
  }
}

/**
 * Converts pointy-top axial (q, r) to 3D horizontal plane (x, z).
 * Not used inside deterministic simulation math; intended for rendering and picking.
 */
export function axialToWorld(coord: AxialCoord, hexRadius: number): { x: number; z: number } {
  assertPositiveHexRadius(hexRadius);
  const x = hexRadius * SQRT3 * (coord.q + coord.r / 2);
  const z = hexRadius * 1.5 * coord.r;
  return { x, z };
}

/**
 * Converts 3D horizontal plane (x, z) back to the nearest pointy-top axial (q, r).
 */
export function worldToAxial(x: number, z: number, hexRadius: number): AxialCoord {
  assertPositiveHexRadius(hexRadius);
  const qf = ((SQRT3 / 3) * x - (1 / 3) * z) / hexRadius;
  const rf = ((2 / 3) * z) / hexRadius;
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

  return { q: normalizeZero(rq), r: normalizeZero(rr) };
}
