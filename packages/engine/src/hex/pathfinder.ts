import { hexDistanceCoords, type AxialCoord } from "./coords.js";
import {
  isTileValidForMode,
  MIN_STEP_COST,
  roadStepCost,
  type MovementMode
} from "./terrain.js";
import type { HexMap } from "../maps/grid.js";

export const MAX_PATH_COST = 1_000_000_000;

export interface PathResult {
  readonly found: boolean;
  readonly path: readonly AxialCoord[];
  readonly totalCost: number;
  readonly nodesExplored: number;
}

export interface ReachableTile {
  readonly coord: AxialCoord;
  readonly cost: number;
}

/** Swappable hot-path interface for hex pathfinding & 3-tier LoS (M1/M2). */
export interface IPathfinder {
  readonly backend: "ts" | "wasm";
  findPath(
    map: HexMap,
    start: AxialCoord,
    goal: AxialCoord,
    mode: MovementMode,
    blockedTiles?: ReadonlySet<number>
  ): PathResult;
  findReachable(
    map: HexMap,
    start: AxialCoord,
    maxCost: number,
    mode: MovementMode,
    blockedTiles?: ReadonlySet<number>
  ): readonly ReachableTile[];
}

/**
 * Deterministic binary min-heap backed by flat Int32Arrays.
 * Strict total ordering: (fScore, hScore, r, q).
 */
export class DeterministicMinHeap {
  private nodeIdx: Int32Array;
  private fScore: Int32Array;
  private hScore: Int32Array;
  private rCoord: Int32Array;
  private qCoord: Int32Array;
  size = 0;

  constructor(initialCapacity = 256) {
    this.nodeIdx = new Int32Array(initialCapacity);
    this.fScore = new Int32Array(initialCapacity);
    this.hScore = new Int32Array(initialCapacity);
    this.rCoord = new Int32Array(initialCapacity);
    this.qCoord = new Int32Array(initialCapacity);
  }

  clear(): void {
    this.size = 0;
  }

  private ensureCapacity(required: number): void {
    if (required <= this.nodeIdx.length) {
      return;
    }
    let nextCap = this.nodeIdx.length * 2;
    while (nextCap < required) {
      nextCap *= 2;
    }
    const grow = (src: Int32Array): Int32Array => {
      const dst = new Int32Array(nextCap);
      dst.set(src);
      return dst;
    };
    this.nodeIdx = grow(this.nodeIdx);
    this.fScore = grow(this.fScore);
    this.hScore = grow(this.hScore);
    this.rCoord = grow(this.rCoord);
    this.qCoord = grow(this.qCoord);
  }

  private less(i: number, j: number): boolean {
    const fi = this.fScore[i]!;
    const fj = this.fScore[j]!;
    if (fi !== fj) return fi < fj;
    const hi = this.hScore[i]!;
    const hj = this.hScore[j]!;
    if (hi !== hj) return hi < hj;
    const ri = this.rCoord[i]!;
    const rj = this.rCoord[j]!;
    if (ri !== rj) return ri < rj;
    return this.qCoord[i]! < this.qCoord[j]!;
  }

  private swap(i: number, j: number): void {
    const tn = this.nodeIdx[i]!;
    const tf = this.fScore[i]!;
    const th = this.hScore[i]!;
    const tr = this.rCoord[i]!;
    const tq = this.qCoord[i]!;

    this.nodeIdx[i] = this.nodeIdx[j]!;
    this.fScore[i] = this.fScore[j]!;
    this.hScore[i] = this.hScore[j]!;
    this.rCoord[i] = this.rCoord[j]!;
    this.qCoord[i] = this.qCoord[j]!;

    this.nodeIdx[j] = tn;
    this.fScore[j] = tf;
    this.hScore[j] = th;
    this.rCoord[j] = tr;
    this.qCoord[j] = tq;
  }

  push(node: number, f: number, h: number, r: number, q: number): void {
    const idx = this.size;
    this.ensureCapacity(idx + 1);
    this.nodeIdx[idx] = node;
    this.fScore[idx] = f;
    this.hScore[idx] = h;
    this.rCoord[idx] = r;
    this.qCoord[idx] = q;
    this.size = idx + 1;

    let i = idx;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.less(i, parent)) {
        this.swap(i, parent);
        i = parent;
      } else {
        break;
      }
    }
  }

  popNode(): number {
    const top = this.nodeIdx[0]!;
    const last = this.size - 1;
    this.size = last;
    if (last > 0) {
      this.nodeIdx[0] = this.nodeIdx[last]!;
      this.fScore[0] = this.fScore[last]!;
      this.hScore[0] = this.hScore[last]!;
      this.rCoord[0] = this.rCoord[last]!;
      this.qCoord[0] = this.qCoord[last]!;

      let i = 0;
      while (true) {
        const left = i * 2 + 1;
        if (left >= last) {
          break;
        }
        const right = left + 1;
        let smallest = left;
        if (right < last && this.less(right, left)) {
          smallest = right;
        }
        if (this.less(smallest, i)) {
          this.swap(i, smallest);
          i = smallest;
        } else {
          break;
        }
      }
    }
    return top;
  }
}

export class TsPathfinder implements IPathfinder {
  readonly backend = "ts" as const;

  private readonly heap = new DeterministicMinHeap(512);
  private gScore = new Int32Array(0);
  private gStamp = new Uint32Array(0);
  private closedStamp = new Uint32Array(0);
  private parent = new Int32Array(0);
  private stamp = 0;

  private prepareScratch(tileCount: number): number {
    if (this.gScore.length < tileCount) {
      const size = Math.max(tileCount, 256);
      this.gScore = new Int32Array(size);
      this.gStamp = new Uint32Array(size);
      this.closedStamp = new Uint32Array(size);
      this.parent = new Int32Array(size);
      this.stamp = 0;
    }
    if (this.stamp === 0xffffffff) {
      this.gStamp.fill(0);
      this.closedStamp.fill(0);
      this.stamp = 1;
    } else {
      this.stamp += 1;
    }
    this.heap.clear();
    return this.stamp;
  }

  findPath(
    map: HexMap,
    start: AxialCoord,
    goal: AxialCoord,
    mode: MovementMode,
    blockedTiles?: ReadonlySet<number>
  ): PathResult {
    const startIdx = map.getTileIndex(start.q, start.r);
    const goalIdx = map.getTileIndex(goal.q, goal.r);
    if (startIdx === -1 || goalIdx === -1) {
      return { found: false, path: [], totalCost: 0, nodesExplored: 0 };
    }

    const startTile = map.tiles[startIdx]!;
    const goalTile = map.tiles[goalIdx]!;
    if (!isTileValidForMode(startTile, mode) || !isTileValidForMode(goalTile, mode)) {
      return { found: false, path: [], totalCost: 0, nodesExplored: 0 };
    }

    if (startIdx === goalIdx) {
      return {
        found: true,
        path: [{ q: startTile.q, r: startTile.r }],
        totalCost: 0,
        nodesExplored: 1
      };
    }

    if (blockedTiles !== undefined && blockedTiles.has(goalIdx)) {
      return { found: false, path: [], totalCost: 0, nodesExplored: 0 };
    }

    const tileCount = map.tiles.length;
    const stamp = this.prepareScratch(tileCount);
    const gScore = this.gScore;
    const gStamp = this.gStamp;
    const closedStamp = this.closedStamp;
    const parent = this.parent;
    const heap = this.heap;
    const neighbors = map.neighborIndices;
    const edgeCosts = map.getEdgeCosts(mode);
    const tileQ = map.tileQ;
    const tileR = map.tileR;

    const goalQ = goalTile.q;
    const goalR = goalTile.r;
    const minStepCost = map.roadSegments.length > 0 ? roadStepCost(MIN_STEP_COST) : MIN_STEP_COST;
    const startH = hexDistanceCoords(startTile.q, startTile.r, goalQ, goalR) * minStepCost;

    gScore[startIdx] = 0;
    gStamp[startIdx] = stamp;
    parent[startIdx] = -1;
    heap.push(startIdx, startH, startH, startTile.r, startTile.q);

    let nodesExplored = 0;

    while (heap.size > 0) {
      const current = heap.popNode();
      if (closedStamp[current] === stamp) {
        continue;
      }
      closedStamp[current] = stamp;
      nodesExplored += 1;

      if (current === goalIdx) {
        const revPath: AxialCoord[] = [];
        let cursor = goalIdx;
        while (cursor !== -1) {
          revPath.push({ q: tileQ[cursor]!, r: tileR[cursor]! });
          cursor = parent[cursor]!;
        }
        revPath.reverse();
        return {
          found: true,
          path: revPath,
          totalCost: gScore[goalIdx]!,
          nodesExplored
        };
      }

      const currentG = gScore[current]!;
      const nBase = current * 6;

      for (let d = 0; d < 6; d++) {
        const stepCost = edgeCosts[nBase + d]!;
        if (stepCost < 0) {
          continue;
        }
        const nextIdx = neighbors[nBase + d]!;
        if (closedStamp[nextIdx] === stamp) {
          continue;
        }
        if (blockedTiles !== undefined && blockedTiles.has(nextIdx)) {
          continue;
        }
        const tentativeG = currentG + stepCost;
        if (tentativeG > MAX_PATH_COST) {
          continue;
        }
        if (gStamp[nextIdx] !== stamp || tentativeG < gScore[nextIdx]!) {
          gScore[nextIdx] = tentativeG;
          gStamp[nextIdx] = stamp;
          parent[nextIdx] = current;
          const nq = tileQ[nextIdx]!;
          const nr = tileR[nextIdx]!;
          const h = hexDistanceCoords(nq, nr, goalQ, goalR) * minStepCost;
          heap.push(nextIdx, tentativeG + h, h, nr, nq);
        }
      }
    }

    return { found: false, path: [], totalCost: 0, nodesExplored };
  }

  findReachable(
    map: HexMap,
    start: AxialCoord,
    maxCost: number,
    mode: MovementMode,
    blockedTiles?: ReadonlySet<number>
  ): readonly ReachableTile[] {
    if (!Number.isSafeInteger(maxCost) || maxCost < 0 || maxCost > MAX_PATH_COST) {
      throw new RangeError(
        `maxCost must be a safe integer in [0, ${MAX_PATH_COST}], got ${maxCost}`
      );
    }
    const startIdx = map.getTileIndex(start.q, start.r);
    if (startIdx === -1) {
      return [];
    }
    const startTile = map.tiles[startIdx]!;
    if (!isTileValidForMode(startTile, mode)) {
      return [];
    }

    const tileCount = map.tiles.length;
    const stamp = this.prepareScratch(tileCount);
    const gScore = this.gScore;
    const gStamp = this.gStamp;
    const closedStamp = this.closedStamp;
    const heap = this.heap;
    const neighbors = map.neighborIndices;
    const edgeCosts = map.getEdgeCosts(mode);
    const tileQ = map.tileQ;
    const tileR = map.tileR;

    gScore[startIdx] = 0;
    gStamp[startIdx] = stamp;
    heap.push(startIdx, 0, 0, startTile.r, startTile.q);

    const results: ReachableTile[] = [];

    while (heap.size > 0) {
      const current = heap.popNode();
      if (closedStamp[current] === stamp) {
        continue;
      }
      closedStamp[current] = stamp;

      const currentG = gScore[current]!;
      results.push({
        coord: { q: tileQ[current]!, r: tileR[current]! },
        cost: currentG
      });

      const nBase = current * 6;
      for (let d = 0; d < 6; d++) {
        const stepCost = edgeCosts[nBase + d]!;
        if (stepCost < 0) {
          continue;
        }
        const nextIdx = neighbors[nBase + d]!;
        if (closedStamp[nextIdx] === stamp) {
          continue;
        }
        if (blockedTiles !== undefined && blockedTiles.has(nextIdx)) {
          continue;
        }
        const tentativeG = currentG + stepCost;
        if (tentativeG > maxCost) {
          continue;
        }
        if (gStamp[nextIdx] !== stamp || tentativeG < gScore[nextIdx]!) {
          gScore[nextIdx] = tentativeG;
          gStamp[nextIdx] = stamp;
          heap.push(nextIdx, tentativeG, 0, tileR[nextIdx]!, tileQ[nextIdx]!);
        }
      }
    }

    return results;
  }
}
