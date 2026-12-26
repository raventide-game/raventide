import { axialEquals, hexNeighbors, type AxialCoord } from "@raventide/engine";
import type { MarchRoute } from "./marchPlanning.js";

interface NamedPlace {
  readonly id: string;
  readonly name: string;
  readonly coord: AxialCoord;
}

export interface MarchDestination {
  readonly key: string;
  readonly label: string;
  readonly coord: AxialCoord;
  readonly hostile: boolean;
}

export function listMarchDestinations(
  from: AxialCoord,
  ownHolds: readonly NamedPlace[],
  villages: readonly NamedPlace[],
  rivalHolds: readonly NamedPlace[],
  isExplored: (coord: AxialCoord) => boolean
): MarchDestination[] {
  const groups: [readonly NamedPlace[], string, string, boolean][] = [
    [ownHolds, "hold", "hold", false],
    [villages, "village", "village", false],
    [rivalHolds, "rival", "rival hold", true]
  ];
  return groups.flatMap(([places, prefix, kind, hostile]) =>
    places
      .filter((p) => !axialEquals(p.coord, from) && isExplored(p.coord))
      .map((p) => ({ key: `${prefix}:${p.id}`, label: `${p.name} (${kind})`, coord: p.coord, hostile }))
  );
}

export function marchTargetFor(
  dest: MarchDestination,
  routeTo: (to: AxialCoord) => MarchRoute | null
): AxialCoord | null {
  const candidates = dest.hostile ? hexNeighbors(dest.coord) : [dest.coord];
  let best: { coord: AxialCoord; cost: number } | null = null;
  for (const coord of candidates) {
    const route = routeTo(coord);
    if (route && (!best || route.cost < best.cost)) best = { coord, cost: route.cost };
  }
  return best?.coord ?? null;
}
