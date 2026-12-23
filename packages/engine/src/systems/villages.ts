import { hexDistance, hexNeighbors, type AxialCoord } from "../hex/coords.js";
import { isLandPassable } from "../hex/terrain.js";
import type { HexMap } from "../maps/grid.js";
import { Xoshiro128StarStar } from "../prng.js";
import type { FactionState, GameState } from "../state/types.js";
import { createStartingSettlement, type Settlement } from "./economy.js";
import { computeFactionRaidLootBonusPct } from "./progression.js";
import { applyRegimentLosses } from "./expeditions.js";
import { computeWarbandPower, type Warband } from "./warbands.js";

export const VILLAGE_CONSTANTS = {
  landHexesPerVillage: 60,
  minSpacing: 3,
  minStartDistance: 4,
  populationStart: 60,
  populationMax: 80,
  populationRegrowth: 2,
  militiaMax: 40,
  militiaRegrowth: 3,
  militiaLossPct: 40,
  maxLossPct: 30,
  raidCooldownTurns: 8,
  raidSilver: 25,
  raidFood: 20,
  raidRenown: 3,
  raidPopulationLoss: 20,
  raidThrallChancePct: 50,
  raidThrallsMax: 6,
  razeSilver: 60,
  razeFood: 30,
  razeRenown: 12,
  captureRenown: 5,
  captureMinKarls: 20,
  captureFood: 40,
  captureCohesion: 50
} as const;

export const FOUNDING_CONSTANTS = {
  minSettlementDistance: 4,
  cooldownTurns: 24,
  silver: 300,
  silverStep: 200,
  timber: 150,
  timberStep: 100,
  food: 120,
  foodStep: 60,
  karls: 60,
  sourceMinKarls: 40,
  startKarls: 40,
  startFood: 40,
  startCohesion: 60
} as const;

export interface Village {
  readonly id: string;
  readonly name: string;
  readonly coord: AxialCoord;
  readonly population: number;
  readonly militia: number;
  readonly lastRaidedTurn: number;
}

export type VillageAction = "RAID" | "CAPTURE" | "RAZE";

export interface FoundingCost {
  readonly silver: number;
  readonly timber: number;
  readonly food: number;
  readonly karls: number;
}

const VILLAGE_NAMES = [
  "Askby", "Birkedal", "Dunholm", "Ekeby", "Fiskvik", "Grimsby", "Holmgard", "Kirkvoe",
  "Lundby", "Myrdal", "Naustvik", "Otterdal", "Ravnsby", "Sandvik", "Skogby", "Torsby",
  "Ulfsdal", "Vikby", "Alderfen", "Brackwater", "Coldstead", "Elmsett", "Foxholt", "Heathby"
] as const;

const FOUNDED_NAMES = [
  "Nyby", "Nystad", "Landnam", "Freshford", "Newholm", "Stakkby", "Ashgarth", "Wrenfield"
] as const;

function uniqueName(base: string, used: Set<string>): string {
  let name = base;
  for (let n = 2; used.has(name); n++) name = `${base} ${n}`;
  used.add(name);
  return name;
}

export function placeVillages(
  map: HexMap,
  seed: number,
  starts: readonly AxialCoord[]
): Village[] {
  const rng = Xoshiro128StarStar.fromSeed((seed ^ 0x56494c4c) >>> 0);
  const land = map.tiles.filter((t) => isLandPassable(t) && t.terrain !== "MOUNTAINS");
  const target = Math.floor(land.length / VILLAGE_CONSTANTS.landHexesPerVillage);
  const pool = land.filter((t) =>
    starts.every((s) => hexDistance(t, s) >= VILLAGE_CONSTANTS.minStartDistance)
  );
  for (let i = pool.length - 1; i > 0; i--) {
    const j = rng.nextInt(i + 1);
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }
  pool.sort((a, b) => Number(b.terrain === "SETTLEMENT") - Number(a.terrain === "SETTLEMENT"));

  const used = new Set<string>();
  const offset = rng.nextInt(VILLAGE_NAMES.length);
  const villages: Village[] = [];
  for (const tile of pool) {
    if (villages.length >= target) break;
    if (villages.some((v) => hexDistance(v.coord, tile) < VILLAGE_CONSTANTS.minSpacing)) continue;
    const base =
      tile.settlementName ?? VILLAGE_NAMES[(offset + villages.length) % VILLAGE_NAMES.length]!;
    villages.push({
      id: `village-${tile.q}_${tile.r}`,
      name: uniqueName(base, used),
      coord: { q: tile.q, r: tile.r },
      population: VILLAGE_CONSTANTS.populationStart,
      militia: VILLAGE_CONSTANTS.militiaMax,
      lastRaidedTurn: 0
    });
  }
  return villages.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

export function regrowVillages(villages: readonly Village[]): Village[] {
  return villages.map((v) => ({
    ...v,
    population: Math.min(
      VILLAGE_CONSTANTS.populationMax,
      v.population + VILLAGE_CONSTANTS.populationRegrowth
    ),
    militia: Math.min(VILLAGE_CONSTANTS.militiaMax, v.militia + VILLAGE_CONSTANTS.militiaRegrowth)
  }));
}

/** Returns why the warband cannot act against the village, or null. Also used by the client UI. */
export function getVillageActionBlock(
  state: Pick<GameState, "turn" | "warbands" | "sieges">,
  warband: Warband,
  village: Village,
  action: VillageAction
): string | null {
  if (warband.fieldDrill) return `Disable Field Drill before ${warband.name} attacks`;
  if (warband.embarked || warband.expedition) return `${warband.name} must be on land`;
  if (warband.remainingMp <= 0) return `Warband ${warband.name} has no remaining MP`;
  if (state.sieges.some((s) => s.besiegerWarbandId === warband.id)) {
    return "Besieging warbands cannot attack a village";
  }
  if (hexDistance(warband.coord, village.coord) > 1) {
    return `${warband.name} must be on or next to ${village.name}`;
  }
  if (
    state.warbands.some(
      (w) => w.factionId !== warband.factionId && hexDistance(w.coord, village.coord) === 0
    )
  ) {
    return `Another warband holds ${village.name}`;
  }
  if (computeWarbandPower(warband) <= village.militia) {
    return `The militia of ${village.name} is too strong for ${warband.name}`;
  }
  if (
    action === "RAID" &&
    village.lastRaidedTurn > 0 &&
    state.turn - village.lastRaidedTurn < VILLAGE_CONSTANTS.raidCooldownTurns
  ) {
    return `${village.name} was recently raided`;
  }
  return null;
}

function homeSettlementIndex(settlements: readonly Settlement[], factionId: string): number {
  const capital = settlements.findIndex((s) => s.factionId === factionId && s.isCapital);
  return capital !== -1 ? capital : settlements.findIndex((s) => s.factionId === factionId);
}

function coastal(map: HexMap, coord: AxialCoord): boolean {
  return hexNeighbors(coord).some((n) => map.getTile(n)?.terrain === "COAST");
}

function newSettlement(
  map: HexMap,
  factionId: string,
  name: string,
  coord: AxialCoord,
  settlements: readonly Settlement[],
  patch: Pick<Settlement, "kind" | "karls" | "food" | "cohesion">
): Settlement {
  const tile = map.getTile(coord)!;
  return {
    ...createStartingSettlement(
      factionId,
      name,
      { ...tile, hasHarbor: tile.hasHarbor === true || coastal(map, coord) },
      !settlements.some((s) => s.factionId === factionId)
    ),
    thralls: 0,
    ...patch
  };
}

export function resolveVillageAction(input: {
  readonly state: Pick<GameState, "turn" | "warbands" | "sieges">;
  readonly map: HexMap;
  readonly faction: FactionState;
  readonly warband: Warband;
  readonly village: Village;
  readonly action: VillageAction;
  readonly settlements: readonly Settlement[];
  readonly rng: Xoshiro128StarStar;
}): {
  faction: FactionState;
  warband: Warband;
  settlements: Settlement[];
  village: Village | null;
  message: string;
} {
  const { state, map, faction, village, action, rng } = input;
  const block = getVillageActionBlock(state, input.warband, village, action);
  if (block !== null) throw new Error(block);

  const c = VILLAGE_CONSTANTS;
  const fullLoss = Math.min(
    c.maxLossPct,
    Math.floor((village.militia * c.militiaLossPct) / computeWarbandPower(input.warband))
  );
  const warband: Warband = {
    ...applyRegimentLosses(input.warband, action === "RAID" ? Math.floor(fullLoss / 2) : fullLoss),
    remainingMp: 0
  };
  const settlements = [...input.settlements];

  if (action === "CAPTURE") {
    settlements.push(
      newSettlement(map, faction.id, village.name, village.coord, settlements, {
        kind: "VILLAGE",
        karls: Math.max(c.captureMinKarls, village.population),
        food: c.captureFood,
        cohesion: c.captureCohesion
      })
    );
    return {
      faction: { ...faction, renown: faction.renown + c.captureRenown },
      warband,
      settlements,
      village: null,
      message: `${warband.name} captured ${village.name}`
    };
  }

  const raid = action === "RAID";
  const silver = Math.floor(
    (((raid ? c.raidSilver + Math.floor(village.population / 4) : c.razeSilver + village.population)) *
      (100 + computeFactionRaidLootBonusPct(faction))) /
      100
  );
  const food = raid
    ? c.raidFood + Math.floor(village.population / 4)
    : c.razeFood + Math.floor(village.population / 2);
  const thralls = !raid
    ? Math.floor(village.population / 8)
    : rng.nextInt(100) < c.raidThrallChancePct
      ? 1 + rng.nextInt(c.raidThrallsMax)
      : 0;
  const home = homeSettlementIndex(settlements, faction.id);
  if (home !== -1) {
    const s = settlements[home]!;
    settlements[home] = { ...s, food: s.food + food, thralls: s.thralls + thralls };
  }

  return {
    faction: {
      ...faction,
      renown: faction.renown + (raid ? c.raidRenown : c.razeRenown),
      treasury: { ...faction.treasury, silver: faction.treasury.silver + silver },
      religion: {
        ...faction.religion,
        foreignContactCount: faction.religion.foreignContactCount + 1
      }
    },
    warband,
    settlements,
    village: raid
      ? {
          ...village,
          population: Math.max(0, village.population - c.raidPopulationLoss),
          militia: Math.floor(village.militia / 2),
          lastRaidedTurn: state.turn
        }
      : null,
    message: `${warband.name} ${raid ? "raided" : "razed"} ${village.name} for ${silver} Silver, ${food} food and ${thralls} thralls`
  };
}

export function getFoundingCost(faction: Pick<FactionState, "settlementsFounded">): FoundingCost {
  const n = faction.settlementsFounded;
  const c = FOUNDING_CONSTANTS;
  return {
    silver: c.silver + c.silverStep * n,
    timber: c.timber + c.timberStep * n,
    food: c.food + c.foodStep * n,
    karls: c.karls
  };
}

export function getFoundingSiteBlock(
  state: Pick<GameState, "settlements" | "villages">,
  map: HexMap,
  coord: AxialCoord
): string | null {
  const near = (other: { coord: AxialCoord }): boolean =>
    hexDistance(other.coord, coord) < FOUNDING_CONSTANTS.minSettlementDistance;
  if (state.settlements.some(near) || state.villages.some(near)) {
    return "Site is too close to another settlement or village";
  }
  const tile = map.getTile(coord);
  if (!tile || !isLandPassable(tile) || tile.terrain === "MOUNTAINS" || tile.terrain === "SETTLEMENT") {
    return "Settlements can only be founded on open land";
  }
  return null;
}

/** Returns why the faction cannot found at the warband's hex, or null. Also used by the client UI. */
export function getFoundingBlock(
  state: Pick<GameState, "turn" | "settlements" | "villages" | "sieges">,
  map: HexMap,
  faction: FactionState,
  warband: Warband,
  source: Settlement
): string | null {
  if (source.factionId !== faction.id) return "Settlers must come from your own settlement";
  if (state.sieges.some((s) => s.settlementId === source.id)) {
    return `${source.name} is under siege`;
  }
  if (warband.fieldDrill || warband.embarked || warband.expedition || warband.remainingMp <= 0) {
    return `${warband.name} cannot lead settlers now`;
  }
  if (state.sieges.some((s) => s.besiegerWarbandId === warband.id)) {
    return "Besieging warbands cannot found a settlement";
  }
  if (
    faction.lastFoundedTurn > 0 &&
    state.turn - faction.lastFoundedTurn < FOUNDING_CONSTANTS.cooldownTurns
  ) {
    return `Founding cooldown until turn ${faction.lastFoundedTurn + FOUNDING_CONSTANTS.cooldownTurns}`;
  }
  const cost = getFoundingCost(faction);
  if (faction.treasury.silver < cost.silver || faction.treasury.timber < cost.timber) {
    return `Founding needs ${cost.silver} Silver and ${cost.timber} timber`;
  }
  if (source.food < cost.food) return `${source.name} needs ${cost.food} food for the settlers`;
  if (source.karls - cost.karls < FOUNDING_CONSTANTS.sourceMinKarls) {
    return `${source.name} has too few karls to send settlers`;
  }
  return getFoundingSiteBlock(state, map, warband.coord);
}

export function foundSettlement(input: {
  readonly state: Pick<GameState, "turn" | "settlements" | "villages" | "sieges">;
  readonly map: HexMap;
  readonly faction: FactionState;
  readonly warband: Warband;
  readonly source: Settlement;
}): { faction: FactionState; warband: Warband; settlements: Settlement[]; name: string } {
  const { state, map, faction, warband, source } = input;
  const block = getFoundingBlock(state, map, faction, warband, source);
  if (block !== null) throw new Error(block);

  const cost = getFoundingCost(faction);
  const used = new Set(state.settlements.map((s) => s.name));
  const name = uniqueName(
    FOUNDED_NAMES[(state.turn + state.settlements.length) % FOUNDED_NAMES.length]!,
    used
  );
  const settlements = state.settlements.map((s) =>
    s.id === source.id ? { ...s, food: s.food - cost.food, karls: s.karls - cost.karls } : s
  );
  settlements.push(
    newSettlement(map, faction.id, name, warband.coord, settlements, {
      kind: "FOUNDED",
      karls: FOUNDING_CONSTANTS.startKarls,
      food: FOUNDING_CONSTANTS.startFood,
      cohesion: FOUNDING_CONSTANTS.startCohesion
    })
  );
  return {
    faction: {
      ...faction,
      settlementsFounded: faction.settlementsFounded + 1,
      lastFoundedTurn: state.turn,
      treasury: {
        ...faction.treasury,
        silver: faction.treasury.silver - cost.silver,
        timber: faction.treasury.timber - cost.timber
      }
    },
    warband: { ...warband, remainingMp: 0 },
    settlements,
    name
  };
}
