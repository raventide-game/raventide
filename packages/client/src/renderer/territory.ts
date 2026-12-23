import {
  hexDistance,
  hexSpiral,
  type AxialCoord,
  type FactionId,
  type HexDirection,
  type HexMap,
  VISIBILITY_VISIBLE
} from "@raventide/engine";

export interface TerritorySeat {
  readonly id: string;
  readonly factionId: FactionId | null;
  readonly coord: AxialCoord;
  readonly isCapital: boolean;
}

export interface TerritoryBorderEdge {
  readonly tileIndex: number;
  readonly dir: HexDirection;
  readonly factionId: FactionId;
}

export const TERRITORY_RADIUS = 1;
export const CAPITAL_TERRITORY_RADIUS = 2;

export function computeTerritoryOwners(
  hexMap: HexMap,
  seats: readonly TerritorySeat[]
): Array<FactionId | null> {
  const owners: Array<FactionId | null> = new Array(hexMap.tiles.length).fill(null);
  const bestDistance = new Array<number>(hexMap.tiles.length).fill(Infinity);
  const bestSeatId = new Array<string>(hexMap.tiles.length).fill("");
  for (const seat of seats) {
    if (seat.factionId === null) continue;
    const radius = seat.isCapital ? CAPITAL_TERRITORY_RADIUS : TERRITORY_RADIUS;
    for (const coord of hexSpiral(seat.coord, radius)) {
      const idx = hexMap.getTileIndex(coord.q, coord.r);
      if (idx === -1 || hexMap.tiles[idx]!.terrain === "DEEP_SEA") continue;
      const dist = hexDistance(seat.coord, coord);
      if (dist < bestDistance[idx]! || (dist === bestDistance[idx]! && seat.id < bestSeatId[idx]!)) {
        bestDistance[idx] = dist;
        bestSeatId[idx] = seat.id;
        owners[idx] = seat.factionId;
      }
    }
  }
  return owners;
}

export function computeTerritoryBorderEdges(
  hexMap: HexMap,
  owners: readonly (FactionId | null)[],
  visibilityTiers: Uint8Array | null
): TerritoryBorderEdge[] {
  const edges: TerritoryBorderEdge[] = [];
  for (let i = 0; i < owners.length; i++) {
    const factionId = owners[i];
    if (!factionId) continue;
    if (visibilityTiers !== null && (visibilityTiers[i] ?? 0) === 0) continue;
    for (let d = 0; d < 6; d++) {
      const dir = d as HexDirection;
      const nIdx = hexMap.getNeighborIndex(i, dir);
      if (nIdx !== -1 && owners[nIdx] === factionId) continue;
      if (nIdx !== -1 && visibilityTiers !== null && (visibilityTiers[nIdx] ?? 0) === 0) continue;
      edges.push({ tileIndex: i, dir, factionId });
    }
  }
  return edges;
}

export function isSettlementNameplateVisible(
  tileIndex: number,
  visibilityTiers: Uint8Array | null,
  isOwn: boolean
): boolean {
  if (tileIndex < 0) return false;
  return isOwn || visibilityTiers === null || visibilityTiers[tileIndex] === VISIBILITY_VISIBLE;
}

export function seatsVisibleTo<T extends TerritorySeat>(
  hexMap: HexMap,
  seats: readonly T[],
  viewerFactionId: FactionId,
  visibilityTiers: Uint8Array | null
): T[] {
  return seats.filter((seat) =>
    isSettlementNameplateVisible(
      hexMap.getTileIndex(seat.coord.q, seat.coord.r),
      visibilityTiers,
      seat.factionId === viewerFactionId
    )
  );
}
