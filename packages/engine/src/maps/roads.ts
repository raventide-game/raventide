import type { HexDirection } from "../hex/coords.js";
import { DeterministicMinHeap } from "../hex/pathfinder.js";
import { computeStepCost } from "../hex/terrain.js";
import type { MapTile } from "./schema.js";

export type RoadSegment = readonly [number, number];

/**
 * Minimum spanning forest over the settlements by land path cost (Mehlhorn): one
 * multi-source Dijkstra, then Kruskal over the edges where two settlement regions
 * meet. O(tiles log tiles) no matter how many settlements a custom map holds.
 * Segments are pairs of indices into `tiles`, which must be in compareAxial order
 * and carry no road flags.
 */
export function computeRoadSegments(
  tiles: readonly MapTile[],
  neighborIndices: Int32Array
): RoadSegment[] {
  const count = tiles.length;
  const dist = new Float64Array(count).fill(Infinity);
  const source = new Int32Array(count).fill(-1);
  const parent = new Int32Array(count).fill(-1);
  const closed = new Uint8Array(count);
  const heap = new DeterministicMinHeap();

  const linkCost = (a: number, b: number, dir: number): number | null => {
    const from = tiles[a]!;
    const to = tiles[b]!;
    if (from.terrain === "MOUNTAINS" || to.terrain === "MOUNTAINS") return null;
    const there = computeStepCost(from, to, dir as HexDirection, "land");
    const back = computeStepCost(to, from, ((dir + 3) % 6) as HexDirection, "land");
    return there === null || back === null ? null : there + back;
  };

  for (let i = 0; i < count; i++) {
    if (tiles[i]!.terrain !== "SETTLEMENT") continue;
    dist[i] = 0;
    source[i] = i;
    heap.push(i, 0, 0, tiles[i]!.r, tiles[i]!.q);
  }

  while (heap.size > 0) {
    const current = heap.popNode();
    if (closed[current] === 1) continue;
    closed[current] = 1;
    for (let d = 0; d < 6; d++) {
      const next = neighborIndices[current * 6 + d]!;
      if (next === -1 || closed[next] === 1) continue;
      const cost = linkCost(current, next, d);
      if (cost === null || dist[current]! + cost >= dist[next]!) continue;
      dist[next] = dist[current]! + cost;
      source[next] = source[current]!;
      parent[next] = current;
      heap.push(next, dist[next]!, 0, tiles[next]!.r, tiles[next]!.q);
    }
  }

  const bridges: { total: number; a: number; b: number }[] = [];
  for (let a = 0; a < count; a++) {
    for (let d = 0; d < 3; d++) {
      const b = neighborIndices[a * 6 + d]!;
      if (b === -1 || source[a] === -1 || source[b] === -1 || source[a] === source[b]) continue;
      const cost = linkCost(a, b, d);
      if (cost !== null) bridges.push({ total: dist[a]! + cost + dist[b]!, a, b });
    }
  }
  bridges.sort((x, y) => x.total - y.total || x.a - y.a || x.b - y.b);

  const group = new Int32Array(count);
  for (let i = 0; i < count; i++) group[i] = i;
  const find = (i: number): number => {
    while (group[i] !== i) {
      group[i] = group[group[i]!]!;
      i = group[i]!;
    }
    return i;
  };

  const segments: RoadSegment[] = [];
  const onTree = new Uint8Array(count);
  const walkHome = (from: number): void => {
    for (let i = from; parent[i] !== -1 && onTree[i] === 0; i = parent[i]!) {
      onTree[i] = 1;
      segments.push([i, parent[i]!]);
    }
  };
  for (const { a, b } of bridges) {
    const rootA = find(source[a]!);
    const rootB = find(source[b]!);
    if (rootA === rootB) continue;
    group[rootA] = rootB;
    segments.push([a, b]);
    walkHome(a);
    walkHome(b);
  }
  return segments;
}
