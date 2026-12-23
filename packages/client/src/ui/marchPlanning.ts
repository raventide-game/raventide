import type { AxialCoord } from "@raventide/engine";

export interface MarchRoute {
  readonly path: readonly AxialCoord[];
  readonly cost: number;
}

export type MarchRouteFinder = (from: AxialCoord, to: AxialCoord) => MarchRoute | null;

export interface MarchTurnPlan {
  readonly turns: number;
  readonly stops: readonly AxialCoord[];
}

const MAX_MARCH_TURNS = 64;

export function furthestStop(
  path: readonly AxialCoord[],
  from: AxialCoord,
  remainingMp: number,
  findRoute: MarchRouteFinder
): AxialCoord | null {
  for (let i = path.length - 1; i >= 1; i--) {
    const leg = findRoute(from, path[i]!);
    if (leg && leg.cost <= remainingMp) return path[i]!;
  }
  return null;
}

export function planMarchTurns(
  start: AxialCoord,
  destination: AxialCoord,
  remainingMp: number,
  maxMp: number,
  findRoute: MarchRouteFinder
): MarchTurnPlan | null {
  const sameHex = (a: AxialCoord, b: AxialCoord) => a.q === b.q && a.r === b.r;
  let from = start;
  let mp = remainingMp;
  let turns = 1;
  const stops: AxialCoord[] = [];
  while (!sameHex(from, destination)) {
    if (turns > MAX_MARCH_TURNS) return null;
    const route = findRoute(from, destination);
    if (!route || route.path.length < 2) return null;
    const stop = furthestStop(route.path, from, mp, findRoute);
    if (stop === null) {
      if (mp === maxMp) return null;
      turns += 1;
      mp = maxMp;
      continue;
    }
    mp -= findRoute(from, stop)?.cost ?? 0;
    from = stop;
    stops.push(stop);
  }
  return { turns, stops };
}
