import { VILLAGE_CONSTANTS, type Village, type VillageAction } from "@raventide/engine";

export interface VillageSummary {
  readonly name: string;
  readonly population: number;
  readonly militia: number;
  readonly raidReadyInTurns: number;
}

export function buildVillageSummary(village: Village, turn: number): VillageSummary {
  const sinceRaid = village.lastRaidedTurn > 0 ? turn - village.lastRaidedTurn : Infinity;
  return {
    name: village.name,
    population: village.population,
    militia: village.militia,
    raidReadyInTurns: Math.max(0, VILLAGE_CONSTANTS.raidCooldownTurns - sinceRaid)
  };
}

export function isVillageRaided(village: Village, turn: number): boolean {
  return village.lastRaidedTurn > 0 && turn - village.lastRaidedTurn < VILLAGE_CONSTANTS.raidCooldownTurns;
}

export function villageActionPreview(action: VillageAction, village: Village): string {
  const c = VILLAGE_CONSTANTS;
  if (action === "RAID") {
    return `About ${c.raidSilver + Math.floor(village.population / 4)} Silver, ${c.raidFood + Math.floor(village.population / 4)} food, ${c.raidRenown} renown, up to ${c.raidThrallsMax} thralls (${c.raidThrallChancePct}% chance). Village keeps ${village.population - c.raidPopulationLoss} people.`;
  }
  if (action === "RAZE") {
    return `About ${c.razeSilver + village.population} Silver, ${c.razeFood + Math.floor(village.population / 2)} food, ${c.razeRenown} renown, ${Math.floor(village.population / 8)} thralls. The village becomes ruins.`;
  }
  return `Holds ${village.name} with at least ${c.captureMinKarls} karls, ${c.captureFood} food and ${c.captureCohesion} cohesion. +${c.captureRenown} renown.`;
}
