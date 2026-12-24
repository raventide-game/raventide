import { hexDistanceCoords } from "../hex/coords.js";
import { DeterministicMinHeap } from "../hex/pathfinder.js";
import { isWaterTerrain, type TerrainType } from "../hex/terrain.js";
import { Xoshiro128StarStar } from "../prng.js";
import {
  addSymmetricRiverEdge,
  classifyWater,
  createGrid,
  ensureConnectivity,
  getIndicesWithinRadius,
  refreshHarbors,
  setTileTerrain,
  ValueNoise2D,
  type MutableGrid
} from "./proceduralGen.js";
import { MAP_SCHEMA_VERSION, type Faith, type MapDefinition, type MapTile, type StartPosition } from "./schema.js";

/** Offset (odd-r) column and row. */
export type Offset = readonly [number, number];

export interface Site {
  readonly name: string;
  readonly at: Offset;
  readonly harbor?: boolean;
  readonly faith?: Faith;
  readonly realm?: string;
}

export interface ScaledMapSpec {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly minPlayers: number;
  readonly maxPlayers: number;
  /**
   * Source layout, one char per hex: ~ deep sea, c coast, . farmland, f light forest,
   * F dense forest, h hills, M mountains, P mountain pass, t tundra, S settlement.
   */
  readonly rows: readonly string[];
  readonly width: number;
  readonly height: number;
  readonly seed: number;
  /** Noise warp of the source sampling in source hexes; narrow straits and peninsulas need less than the default 4. */
  readonly warp?: number;
  /** Set to false to keep open sea free of generated islets. */
  readonly islets?: boolean;
  /** Waypoints in target offset coordinates; each river runs along hex edges through them. */
  readonly rivers: ReadonlyArray<readonly Offset[]>;
  /** Start holds in slot order, then neutral holds. Coordinates are targets to snap from. */
  readonly starts: readonly Site[];
  readonly holds: readonly Site[];
  /**
   * Mirrors the western half onto the eastern half: column c maps to `mirrorColumn - c - (row & 1)`.
   * Sites and rivers then list the western half and the axis only.
   */
  readonly mirror?: {
    readonly column: number;
    readonly names: Readonly<Record<string, string>>;
    readonly startOrder: readonly string[];
  };
}

const ROW_HEIGHT = Math.sqrt(3) / 2;
const MIN_SITE_SPACING = 4;

const TERRAIN_BY_CHAR: Readonly<Record<string, TerrainType>> = {
  "~": "DEEP_SEA",
  c: "COAST",
  ".": "FARMLAND",
  f: "LIGHT_FOREST",
  F: "DENSE_FOREST",
  h: "HILLS",
  M: "MOUNTAINS",
  P: "MOUNTAINS",
  t: "TUNDRA",
  S: "FARMLAND"
};

/** Land terrain of each start's two rings, so that no seat begins on richer ground. */
const START_RING_ONE: readonly TerrainType[] = ["FARMLAND", "LIGHT_FOREST", "FARMLAND", "HILLS"];
const START_RING_TWO: readonly TerrainType[] = ["FARMLAND", "LIGHT_FOREST", "HILLS", "DENSE_FOREST"];

function centerOf(col: number, row: number): [number, number] {
  return [col + 0.5 * (row & 1), row * ROW_HEIGHT];
}

function sourceCharAt(rows: readonly string[], x: number, y: number): string {
  const height = rows.length;
  const width = rows[0]!.length;
  const base = Math.floor(y / ROW_HEIGHT);
  let best = "~";
  let bestDist = Infinity;
  for (let candidate = base; candidate <= base + 1; candidate++) {
    const row = Math.max(0, Math.min(height - 1, candidate));
    const col = Math.max(0, Math.min(width - 1, Math.round(x - 0.5 * (row & 1))));
    const [cx, cy] = centerOf(col, row);
    const dist = (cx - x) * (cx - x) + (cy - y) * (cy - y);
    if (dist < bestDist) {
      bestDist = dist;
      best = rows[row]![col]!;
    }
  }
  return best;
}

function detailed(terrain: TerrainType, forest: number, relief: number): TerrainType {
  switch (terrain) {
    case "FARMLAND":
      return relief > 0.66 ? "HILLS" : forest > 0.6 ? "LIGHT_FOREST" : terrain;
    case "LIGHT_FOREST":
      return forest > 0.62 ? "DENSE_FOREST" : forest < 0.4 ? "FARMLAND" : terrain;
    case "DENSE_FOREST":
      return forest < 0.42 ? "LIGHT_FOREST" : terrain;
    case "HILLS":
      return forest < 0.38 ? "LIGHT_FOREST" : terrain;
    case "TUNDRA":
      return relief > 0.66 ? "HILLS" : terrain;
    case "MOUNTAINS":
      return relief < 0.36 ? "HILLS" : terrain;
    default:
      return terrain;
  }
}

/** Samples the source layout through a noise warp, so coasts and borders stay ragged. */
function paintTerrain(grid: MutableGrid, spec: ScaledMapSpec): void {
  const rng = Xoshiro128StarStar.fromSeed(spec.seed);
  const warpX = new ValueNoise2D(rng);
  const warpY = new ValueNoise2D(rng);
  const forest = new ValueNoise2D(rng);
  const relief = new ValueNoise2D(rng);
  const isles = new ValueNoise2D(rng);
  const scaleX = spec.rows[0]!.length / spec.width;
  const scaleY = spec.rows.length / spec.height;

  const passes: [number, number][] = [];
  spec.rows.forEach((line, row) => {
    for (let col = 0; col < line.length; col++) {
      if (line[col] === "P") passes.push(centerOf(col, row));
    }
  });

  for (let i = 0; i < grid.count; i++) {
    const [x, y] = centerOf(grid.col[i]!, grid.row[i]!);
    const sx = x * scaleX;
    const sy = y * scaleY;
    const keepShape = passes.some(([px, py]) => (px - sx) * (px - sx) + (py - sy) * (py - sy) < 4);
    const amplitude = keepShape ? 0 : (spec.warp ?? 4);
    const char = sourceCharAt(
      spec.rows,
      sx + (warpX.fbm(x, y, 0.13) - 0.5) * amplitude,
      sy + (warpY.fbm(x, y, 0.13) - 0.5) * amplitude
    );
    const base = TERRAIN_BY_CHAR[char];
    if (base === undefined) throw new Error(`Unknown ${spec.id} terrain char "${char}"`);
    const terrain = keepShape ? base : detailed(base, forest.fbm(x, y, 0.22), relief.fbm(x, y, 0.27));
    setTileTerrain(grid, i, terrain, char === "P");
    grid.carvedCoast[i] = terrain === "COAST" ? 1 : 0;
  }

  const islands: number[] = [];
  for (let i = 0; spec.islets !== false && i < grid.count; i++) {
    const [x, y] = centerOf(grid.col[i]!, grid.row[i]!);
    if (grid.terrain[i] !== "DEEP_SEA" || isles.fbm(x, y, 0.3) < 0.7) continue;
    if (getIndicesWithinRadius(grid, i, 2).every((n) => isWaterTerrain(grid.terrain[n.idx]!))) {
      islands.push(i);
    }
  }
  for (const i of islands) {
    setTileTerrain(grid, i, i % 3 === 0 ? "HILLS" : "LIGHT_FOREST");
    grid.carvedCoast[i] = 0;
  }
  classifyWater(grid, "fjord");
}

function mirrorIndex(grid: MutableGrid, mirrorColumn: number, idx: number): number {
  const col = mirrorColumn - grid.col[idx]! - (grid.row[idx]! & 1);
  return col >= 0 && col < grid.width ? grid.row[idx]! * grid.width + col : -1;
}

function mirrorEast(grid: MutableGrid, mirrorColumn: number): void {
  for (let i = 0; i < grid.count; i++) {
    const west = mirrorIndex(grid, mirrorColumn, i);
    if (west === -1 || grid.col[west]! >= grid.col[i]!) continue;
    grid.terrain[i] = grid.terrain[west]!;
    grid.elevation[i] = grid.elevation[west]!;
    grid.isPass[i] = grid.isPass[west]!;
    grid.carvedCoast[i] = grid.carvedCoast[west]!;
  }
}

function indexOf(grid: MutableGrid, [col, row]: Offset): number {
  if (col < 0 || col >= grid.width || row < 0 || row >= grid.height) {
    throw new RangeError(`Offset (${col}, ${row}) lies outside the map`);
  }
  return row * grid.width + col;
}

function distanceBetween(grid: MutableGrid, a: number, b: number): number {
  return hexDistanceCoords(grid.q[a]!, grid.r[a]!, grid.q[b]!, grid.r[b]!);
}

function touchesCoast(grid: MutableGrid, idx: number): boolean {
  for (let d = 0; d < 6; d++) {
    const n = grid.neighbors[idx * 6 + d]!;
    if (n !== -1 && grid.terrain[n] === "COAST") return true;
  }
  return false;
}

/** Nearest free land tile to the wanted spot that fits the hold. */
function snapSite(grid: MutableGrid, site: Site, taken: readonly number[]): number {
  const wanted = indexOf(grid, site.at);
  let best = -1;
  let bestDist = Infinity;
  for (let i = 0; i < grid.count; i++) {
    const dist = distanceBetween(grid, i, wanted);
    if (dist >= bestDist) continue;
    const terrain = grid.terrain[i]!;
    if (isWaterTerrain(terrain) || terrain === "MOUNTAINS") continue;
    const col = grid.col[i]!;
    const row = grid.row[i]!;
    if (col < 1 || col > grid.width - 2 || row < 1 || row > grid.height - 2) continue;
    if (site.harbor === true && !touchesCoast(grid, i)) continue;
    if (taken.some((t) => distanceBetween(grid, i, t) < MIN_SITE_SPACING)) continue;
    best = i;
    bestDist = dist;
  }
  if (best === -1) throw new Error(`No tile for hold ${site.name}`);
  return best;
}

function levelStart(grid: MutableGrid, start: number): void {
  const ring = getIndicesWithinRadius(grid, start, 2);
  for (const [dist, pattern] of [
    [1, START_RING_ONE],
    [2, START_RING_TWO]
  ] as const) {
    let next = 0;
    for (const tile of ring) {
      if (tile.dist !== dist || isWaterTerrain(grid.terrain[tile.idx]!)) continue;
      if (grid.terrain[tile.idx] === "SETTLEMENT") continue;
      setTileTerrain(grid, tile.idx, pattern[next++ % pattern.length]!);
    }
  }
}

interface Vertex {
  readonly tiles: readonly [number, number, number];
  readonly links: { to: number; a: number; b: number }[];
}

/** Hex corners, linked where two corners share a hex edge. */
function buildVertexGraph(grid: MutableGrid): Vertex[] {
  const vertices: Vertex[] = [];
  const seen = new Set<string>();
  const byEdge = new Map<number, number>();
  for (let i = 0; i < grid.count; i++) {
    for (let d = 0; d < 6; d++) {
      const a = grid.neighbors[i * 6 + d]!;
      const b = grid.neighbors[i * 6 + ((d + 1) % 6)]!;
      if (a === -1 || b === -1) continue;
      const tiles = [i, a, b].sort((x, y) => x - y) as [number, number, number];
      const key = tiles.join(",");
      if (seen.has(key)) continue;
      seen.add(key);
      const id = vertices.length;
      vertices.push({ tiles, links: [] });
      for (const [x, y] of [
        [tiles[0], tiles[1]],
        [tiles[0], tiles[2]],
        [tiles[1], tiles[2]]
      ] as const) {
        const edge = x * grid.count + y;
        const other = byEdge.get(edge);
        if (other === undefined) {
          byEdge.set(edge, id);
        } else {
          vertices[id]!.links.push({ to: other, a: x, b: y });
          vertices[other]!.links.push({ to: id, a: x, b: y });
        }
      }
    }
  }
  return vertices;
}

function traceRiver(
  grid: MutableGrid,
  vertices: readonly Vertex[],
  waypoints: readonly Offset[],
  noise: ValueNoise2D
): [number, number][] {
  const vertexNear = (at: Offset): number => {
    const tile = indexOf(grid, at);
    let best = -1;
    let bestScore = Infinity;
    vertices.forEach((v, id) => {
      if (!v.links.some((l) => !isWaterTerrain(grid.terrain[l.a]!) && !isWaterTerrain(grid.terrain[l.b]!))) return;
      const score = v.tiles.reduce((sum, t) => sum + distanceBetween(grid, t, tile), 0);
      if (score < bestScore) {
        bestScore = score;
        best = id;
      }
    });
    return best;
  };

  const edges: [number, number][] = [];
  let from = vertexNear(waypoints[0]!);
  for (const waypoint of waypoints.slice(1)) {
    const goal = vertexNear(waypoint);
    const cost = new Float64Array(vertices.length).fill(Infinity);
    const previous: ({ from: number; a: number; b: number } | undefined)[] = [];
    const heap = new DeterministicMinHeap();
    cost[from] = 0;
    heap.push(from, 0, 0, 0, from);
    while (heap.size > 0) {
      const current = heap.popNode();
      if (current === goal) break;
      for (const link of vertices[current]!.links) {
        if (isWaterTerrain(grid.terrain[link.a]!) || isWaterTerrain(grid.terrain[link.b]!)) continue;
        const wander = noise.fbm(grid.col[link.a]!, grid.row[link.b]!, 0.31);
        const next = cost[current]! + 1 + wander * 4;
        if (next < cost[link.to]!) {
          cost[link.to] = next;
          previous[link.to] = { from: current, a: link.a, b: link.b };
          heap.push(link.to, next, 0, 0, link.to);
        }
      }
    }
    for (let v = goal; v !== from; v = previous[v]!.from) {
      const step = previous[v];
      if (step === undefined) break;
      edges.push([step.a, step.b]);
    }
    if (cost[goal] !== Infinity) from = goal;
    else from = vertexNear(waypoint);
  }
  return edges;
}

export function buildScaledMap(spec: ScaledMapSpec): MapDefinition {
  const grid = createGrid(spec.width, spec.height);
  const { mirror } = spec;
  paintTerrain(grid, spec);
  if (mirror) {
    mirrorEast(grid, mirror.column);
    for (let i = 0; i < grid.count; i++) {
      if (mirrorIndex(grid, mirror.column, i) === -1) setTileTerrain(grid, i, "DEEP_SEA");
    }
    classifyWater(grid, "fjord");
  }

  const taken: number[] = [];
  const startIndex = new Map<string, number>();
  const siteAt = new Map<number, Site>();
  for (const [sites, isStart] of [
    [spec.starts, true],
    [spec.holds, false]
  ] as const) {
    for (const site of sites) {
      const idx = snapSite(grid, site, taken);
      setTileTerrain(grid, idx, "SETTLEMENT");
      grid.settlementName[idx] = site.name;
      taken.push(idx);
      siteAt.set(idx, site);
      if (isStart) startIndex.set(site.name, idx);
      if (!mirror) continue;
      const twin = mirrorIndex(grid, mirror.column, idx);
      const twinName = mirror.names[site.name];
      if (twinName === undefined) continue;
      setTileTerrain(grid, twin, "SETTLEMENT");
      grid.settlementName[twin] = twinName;
      taken.push(twin);
      siteAt.set(twin, site);
      if (isStart) startIndex.set(twinName, twin);
    }
  }

  const startNames = mirror ? mirror.startOrder : spec.starts.map((s) => s.name);
  for (const name of startNames) levelStart(grid, startIndex.get(name)!);
  if (mirror) mirrorEast(grid, mirror.column);
  ensureConnectivity(grid, taken);
  if (mirror) mirrorEast(grid, mirror.column);
  classifyWater(grid, "fjord");
  if (mirror) mirrorEast(grid, mirror.column);

  const vertices = buildVertexGraph(grid);
  const noise = new ValueNoise2D(Xoshiro128StarStar.fromSeed(spec.seed ^ 0x52495652));
  for (const river of spec.rivers) {
    for (const [a, b] of traceRiver(grid, vertices, river, noise)) {
      addSymmetricRiverEdge(grid, a, b);
      if (!mirror) continue;
      const ma = mirrorIndex(grid, mirror.column, a);
      const mb = mirrorIndex(grid, mirror.column, b);
      if (ma !== -1 && mb !== -1) addSymmetricRiverEdge(grid, ma, mb);
    }
  }
  refreshHarbors(grid);
  const harborSites = new Set(
    [...spec.starts, ...spec.holds].flatMap((s) =>
      s.harbor === true ? [s.name, ...(mirror?.names[s.name] ? [mirror.names[s.name]!] : [])] : []
    )
  );

  const tiles: MapTile[] = [];
  for (let i = 0; i < grid.count; i++) {
    const terrain = grid.terrain[i]!;
    const settlementName = terrain === "SETTLEMENT" ? grid.settlementName[i] : undefined;
    const { faith, realm } = (settlementName !== undefined ? siteAt.get(i) : undefined) ?? {};
    tiles.push(
      Object.freeze({
        q: grid.q[i]!,
        r: grid.r[i]!,
        terrain,
        elevation: grid.elevation[i]!,
        riverEdges: grid.riverEdges[i]!,
        ...(grid.isPass[i] === 1 ? { isPass: true } : {}),
        ...(settlementName !== undefined ? { settlementName } : {}),
        ...(grid.hasHarbor[i] === 1 && harborSites.has(settlementName!) ? { hasHarbor: true } : {}),
        ...(faith !== undefined ? { faith } : {}),
        ...(realm !== undefined ? { realm } : {})
      })
    );
  }

  const starts: StartPosition[] = startNames.map((name, slot) => {
    const idx = startIndex.get(name)!;
    return Object.freeze({ slot, q: grid.q[idx]!, r: grid.r[idx]!, name });
  });

  return Object.freeze({
    schemaVersion: MAP_SCHEMA_VERSION,
    id: spec.id,
    name: spec.name,
    description: spec.description,
    minPlayers: spec.minPlayers,
    maxPlayers: spec.maxPlayers,
    tiles: Object.freeze(tiles),
    starts: Object.freeze(starts)
  });
}
