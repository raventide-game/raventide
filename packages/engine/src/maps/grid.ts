import {
  compareAxial,
  HEX_DIRECTIONS,
  MAX_ABS_COORD,
  normalizeZero,
  type AxialCoord,
  type HexDirection
} from "../hex/coords.js";
import { computeStepCost, type MovementMode } from "../hex/terrain.js";
import { computeRoadSegments, type RoadSegment } from "./roads.js";
import type { MapDefinition, MapTile, StartPosition } from "./schema.js";

const MAX_GRID_CELLS = 4_000_000;

export class HexMap {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly minPlayers: number;
  readonly maxPlayers: number;
  readonly tiles: readonly MapTile[];
  readonly starts: readonly StartPosition[];
  /** Road links as pairs of adjacent tile indices. */
  readonly roadSegments: readonly RoadSegment[];

  readonly minQ: number;
  readonly maxQ: number;
  readonly minR: number;
  readonly maxR: number;
  readonly spanQ: number;
  readonly spanR: number;

  /** Flat grid mapping (q - minQ) + (r - minR) * spanQ -> tile index or -1. */
  private readonly indexGrid: Int32Array;

  /** Flat array of size tiles.length * 6 storing neighbor tile index or -1. */
  readonly neighborIndices: Int32Array;

  /** Flat typed arrays of coordinates for allocation-free hot pathfinding loops. */
  readonly tileQ: Int32Array;
  readonly tileR: Int32Array;

  /** Lazy per-mode flat edge cost table (tiles.length * 6), -1 if impassable. */
  private readonly edgeCostCache = new Map<MovementMode, Int16Array>();

  private constructor(definition: MapDefinition) {
    if (definition.tiles.length === 0) {
      throw new RangeError("HexMap requires at least one tile");
    }

    let minQ = Infinity;
    let maxQ = -Infinity;
    let minR = Infinity;
    let maxR = -Infinity;

    for (const t of definition.tiles) {
      if (!Number.isSafeInteger(t.q) || !Number.isSafeInteger(t.r)) {
        throw new RangeError(`Tile coordinates must be safe integers, got (${t.q}, ${t.r})`);
      }
      if (Math.abs(t.q) > MAX_ABS_COORD || Math.abs(t.r) > MAX_ABS_COORD) {
        throw new RangeError(
          `Tile coordinates (${t.q}, ${t.r}) exceed MAX_ABS_COORD (${MAX_ABS_COORD})`
        );
      }
      if (t.q < minQ) minQ = t.q;
      if (t.q > maxQ) maxQ = t.q;
      if (t.r < minR) minR = t.r;
      if (t.r > maxR) maxR = t.r;
    }

    for (const s of definition.starts) {
      if (!Number.isSafeInteger(s.q) || !Number.isSafeInteger(s.r)) {
        throw new RangeError(`Start coordinates must be safe integers, got (${s.q}, ${s.r})`);
      }
      if (Math.abs(s.q) > MAX_ABS_COORD || Math.abs(s.r) > MAX_ABS_COORD) {
        throw new RangeError(
          `Start coordinates (${s.q}, ${s.r}) exceed MAX_ABS_COORD (${MAX_ABS_COORD})`
        );
      }
    }

    const spanQ = maxQ - minQ + 1;
    const spanR = maxR - minR + 1;
    if (spanQ * spanR > MAX_GRID_CELLS) {
      throw new RangeError(`Map coordinate bounding box exceeds limit: ${spanQ}x${spanR}`);
    }

    const sortedTiles: MapTile[] = [...definition.tiles]
      .map(({ hasRoad: _suppliedRoad, ...t }) =>
        Object.freeze({
          ...t,
          q: normalizeZero(t.q),
          r: normalizeZero(t.r)
        })
      )
      .sort(compareAxial);

    const indexGrid = new Int32Array(spanQ * spanR);
    indexGrid.fill(-1);

    const tileQ = new Int32Array(sortedTiles.length);
    const tileR = new Int32Array(sortedTiles.length);

    for (let i = 0; i < sortedTiles.length; i++) {
      const tile = sortedTiles[i]!;
      const cell = tile.q - minQ + (tile.r - minR) * spanQ;
      if (indexGrid[cell] !== -1) {
        throw new Error(`Duplicate tile coordinate in HexMap: (${tile.q}, ${tile.r})`);
      }
      indexGrid[cell] = i;
      tileQ[i] = tile.q;
      tileR[i] = tile.r;
    }

    const neighborIndices = new Int32Array(sortedTiles.length * 6);
    neighborIndices.fill(-1);
    for (let i = 0; i < sortedTiles.length; i++) {
      const q = tileQ[i]!;
      const r = tileR[i]!;
      const base = i * 6;
      for (let d = 0; d < 6; d++) {
        const dir = HEX_DIRECTIONS[d]!;
        const nq = q + dir.q;
        const nr = r + dir.r;
        if (nq >= minQ && nq <= maxQ && nr >= minR && nr <= maxR) {
          neighborIndices[base + d] = indexGrid[nq - minQ + (nr - minR) * spanQ]!;
        }
      }
    }

    const roadSegments = computeRoadSegments(sortedTiles, neighborIndices);
    for (const i of roadSegments.flat()) {
      sortedTiles[i] = Object.freeze({ ...sortedTiles[i]!, hasRoad: true });
    }

    this.roadSegments = Object.freeze(roadSegments);
    this.id = definition.id;
    this.name = definition.name;
    this.description = definition.description;
    this.minPlayers = definition.minPlayers;
    this.maxPlayers = definition.maxPlayers;
    this.tiles = Object.freeze(sortedTiles);
    this.starts = Object.freeze(
      [...definition.starts]
        .map((s) =>
          Object.freeze({
            slot: normalizeZero(s.slot),
            q: normalizeZero(s.q),
            r: normalizeZero(s.r),
            name: s.name
          })
        )
        .sort((a, b) => a.slot - b.slot)
    );
    this.minQ = minQ;
    this.maxQ = maxQ;
    this.minR = minR;
    this.maxR = maxR;
    this.spanQ = spanQ;
    this.spanR = spanR;
    this.indexGrid = indexGrid;
    this.neighborIndices = neighborIndices;
    this.tileQ = tileQ;
    this.tileR = tileR;
  }

  static fromDefinition(definition: MapDefinition): HexMap {
    return new HexMap(definition);
  }

  getTileIndex(q: number, r: number): number {
    if (!Number.isInteger(q) || !Number.isInteger(r)) {
      return -1;
    }
    if (q < this.minQ || q > this.maxQ || r < this.minR || r > this.maxR) {
      return -1;
    }
    return this.indexGrid[q - this.minQ + (r - this.minR) * this.spanQ]!;
  }

  getTile(coord: AxialCoord): MapTile | undefined {
    const idx = this.getTileIndex(coord.q, coord.r);
    return idx === -1 ? undefined : this.tiles[idx];
  }

  getTileAt(q: number, r: number): MapTile | undefined {
    const idx = this.getTileIndex(q, r);
    return idx === -1 ? undefined : this.tiles[idx];
  }

  getNeighborIndex(tileIndex: number, dir: HexDirection): number {
    if (
      !Number.isInteger(tileIndex) ||
      tileIndex < 0 ||
      tileIndex >= this.tiles.length ||
      !Number.isInteger(dir) ||
      dir < 0 ||
      dir >= 6
    ) {
      return -1;
    }
    return this.neighborIndices[tileIndex * 6 + dir]!;
  }

  getNeighborTile(coord: AxialCoord, dir: HexDirection): MapTile | undefined {
    const idx = this.getTileIndex(coord.q, coord.r);
    if (idx === -1) {
      return undefined;
    }
    const nIdx = this.getNeighborIndex(idx, dir);
    return nIdx === -1 ? undefined : this.tiles[nIdx];
  }

  /**
   * Returns a cached flat Int16Array of length tiles.length * 6 containing exact
   * step costs for (tileIndex * 6 + dir), or -1 when impassable for `mode`.
   */
  getEdgeCosts(mode: MovementMode): Int16Array {
    let table = this.edgeCostCache.get(mode);
    if (table) {
      return table;
    }
    const count = this.tiles.length;
    table = new Int16Array(count * 6);
    table.fill(-1);
    for (let i = 0; i < count; i++) {
      const from = this.tiles[i]!;
      const base = i * 6;
      for (let d = 0; d < 6; d++) {
        const nIdx = this.neighborIndices[base + d]!;
        if (nIdx === -1) {
          continue;
        }
        const cost = computeStepCost(from, this.tiles[nIdx]!, d as HexDirection, mode);
        if (cost !== null) {
          table[base + d] = cost;
        }
      }
    }
    this.edgeCostCache.set(mode, table);
    return table;
  }
}
