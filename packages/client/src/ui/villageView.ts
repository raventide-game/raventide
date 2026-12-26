import { VILLAGE_CONSTANTS, type Village, type VillageActionPreview } from "@raventide/engine";

export interface VillageSummary {
  readonly name: string;
  readonly population: number;
  readonly militia: number;
  readonly raidReadyInTurns: number;
  readonly faith?: string;
}

export function formatVillageFaith(village: Village): string | null {
  if (village.faith !== "CHRISTIAN") return null;
  return village.realm === undefined ? "Christian" : `Christian, ${village.realm}`;
}

export function buildVillageSummary(village: Village, turn: number): VillageSummary {
  const sinceRaid = village.lastRaidedTurn > 0 ? turn - village.lastRaidedTurn : Infinity;
  const faith = formatVillageFaith(village);
  return {
    ...(faith !== null ? { faith } : {}),
    name: village.name,
    population: village.population,
    militia: village.militia,
    raidReadyInTurns: Math.max(0, VILLAGE_CONSTANTS.raidCooldownTurns - sinceRaid)
  };
}

export function isVillageRaided(village: Pick<Village, "lastRaidedTurn">, turn: number): boolean {
  return village.lastRaidedTurn > 0 && turn - village.lastRaidedTurn < VILLAGE_CONSTANTS.raidCooldownTurns;
}

export function formatVillagePreview(preview: VillageActionPreview): string {
  if (preview.block !== null) return preview.block;
  const signed = (value: number): string => (value < 0 ? `\u2212${Math.abs(value)}` : `+${value}`);
  const parts: string[] = [];
  if (preview.silver !== 0) parts.push(`Silver ${signed(preview.silver)}`);
  if (preview.food !== 0) parts.push(`food ${signed(preview.food)}`);
  if (preview.thralls !== 0) parts.push(`thralls ${signed(preview.thralls)}`);
  if (preview.renown !== 0) parts.push(`renown ${signed(preview.renown)}`);
  if (preview.menLost !== 0) parts.push(`men lost ${preview.menLost}`);
  if (preview.karls !== 0) parts.push(`karls ${signed(preview.karls)}`);
  return parts.join(", ");
}
