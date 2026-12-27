import {
  VILLAGE_CONSTANTS,
  type AxialCoord,
  type FactionId,
  type HexMap,
  type SavedSightMemory,
  type Settlement,
  type Village,
  type VillageActionPreview
} from "@raventide/engine";
import { isSettlementNameplateVisible } from "../renderer/territory";

export type KnownVillage = Pick<Village, "id" | "name" | "coord" | "tributaryOf" | "lastRaidedTurn" | "faith" | "realm"> &
  Partial<Pick<Village, "population" | "militia">>;

export interface KnownSite {
  readonly coord: AxialCoord;
  readonly village: KnownVillage | null;
}

export type LandMemory = Map<number, KnownSite>;

export interface FogMemory {
  readonly byFaction: Map<FactionId, LandMemory>;
  readonly holdsByFaction: Map<FactionId, Map<number, Settlement>>;
}

export function saveFogMemory(fog: FogMemory): SavedSightMemory[] {
  const viewers = new Set([...fog.byFaction.keys(), ...fog.holdsByFaction.keys()]);
  return [...viewers].map((factionId) => ({
    factionId,
    holds: [...(fog.holdsByFaction.get(factionId)?.values() ?? [])],
    sites: [...(fog.byFaction.get(factionId)?.values() ?? [])]
  }));
}

export function restoreFogMemory(fog: FogMemory, hexMap: HexMap, saved: readonly SavedSightMemory[]): void {
  const byTile = <T extends { readonly coord: AxialCoord }>(items: readonly T[]) =>
    new Map(
      items.flatMap((item): [number, T][] => {
        const tile = hexMap.getTileIndex(item.coord.q, item.coord.r);
        return tile === -1 ? [] : [[tile, item]];
      })
    );
  for (const { factionId, holds, sites } of saved) {
    fog.holdsByFaction.set(factionId, byTile(holds));
    fog.byFaction.set(factionId, byTile(sites));
  }
}

export function observeLand(
  memory: LandMemory,
  hexMap: HexMap,
  villages: readonly Village[],
  ruins: readonly AxialCoord[],
  viewerFactionId: FactionId,
  tiers: Uint8Array | null
): KnownSite[] {
  const tileOf = (coord: AxialCoord): number => hexMap.getTileIndex(coord.q, coord.r);
  const villageAt = new Map(villages.map((v) => [tileOf(v.coord), v]));
  const ruinAt = new Map(ruins.map((r) => [tileOf(r), r]));
  const sites: KnownSite[] = [];
  for (const tile of new Set([...memory.keys(), ...villageAt.keys(), ...ruinAt.keys()])) {
    if (tile === -1) continue;
    const village = villageAt.get(tile);
    const ruin = ruinAt.get(tile);
    let site = memory.get(tile);
    if (isSettlementNameplateVisible(tile, tiers, village?.tributaryOf === viewerFactionId)) {
      site = village ? { coord: village.coord, village } : ruin ? { coord: ruin, village: null } : undefined;
    } else if ((tiers?.[tile] ?? 0) === 0) {
      continue;
    } else if (!site) {
      const coord = village?.coord ?? ruin;
      if (coord) {
        site = { coord, village: { id: `site-${coord.q},${coord.r}`, name: "Village", coord, lastRaidedTurn: 0 } };
      }
    } else if (site.village?.tributaryOf === viewerFactionId) {
      const { tributaryOf: _lost, ...kept } = site.village;
      site = { coord: site.coord, village: kept };
    }
    if (!site) {
      memory.delete(tile);
      continue;
    }
    memory.set(tile, site);
    sites.push(site);
  }
  return sites;
}

export interface VillageSummary {
  readonly name: string;
  readonly population?: number;
  readonly militia?: number;
  readonly raidReadyInTurns?: number;
  readonly faith?: string;
}

export function formatVillageFaith(village: Pick<Village, "name" | "faith" | "realm">): string | null {
  if (village.faith !== "CHRISTIAN") return null;
  return village.realm === undefined ? "Christian" : `Christian, ${village.realm}`;
}

export function buildVillageSummary(village: KnownVillage, turn: number): VillageSummary {
  const sinceRaid = village.lastRaidedTurn > 0 ? turn - village.lastRaidedTurn : Infinity;
  const faith = formatVillageFaith(village);
  return {
    ...(faith !== null ? { faith } : {}),
    name: village.name,
    ...(village.population !== undefined && village.militia !== undefined
      ? {
          population: village.population,
          militia: village.militia,
          raidReadyInTurns: Math.max(0, VILLAGE_CONSTANTS.raidCooldownTurns - sinceRaid)
        }
      : {})
  };
}

export function isVillageRaided(village: Pick<Village, "lastRaidedTurn">, turn: number): boolean {
  return village.lastRaidedTurn > 0 && turn - village.lastRaidedTurn < VILLAGE_CONSTANTS.raidCooldownTurns;
}

export function formatVillagePreview(preview: VillageActionPreview): string {
  if (preview.block !== null) return preview.block;
  const signed = (value: number): string => (value < 0 ? `\u2212${Math.abs(value)}` : `+${value}`);
  const parts: string[] = [];
  if (preview.silver > 0) parts.push(`Silver ${signed(preview.silver)}`);
  if (preview.silver < 0) parts.push(`you pay ${-preview.silver} Silver`);
  if (preview.food !== 0) parts.push(`food ${signed(preview.food)}`);
  if (preview.thralls !== 0) parts.push(`thralls ${signed(preview.thralls)}`);
  if (preview.renown !== 0) parts.push(`renown ${signed(preview.renown)}`);
  if (preview.menLost !== 0) parts.push(`men lost ${preview.menLost}`);
  if (preview.karls !== 0) parts.push(`karls ${signed(preview.karls)}`);
  return parts.join(", ");
}
