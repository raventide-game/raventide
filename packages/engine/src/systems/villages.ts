import { hexDistance, hexNeighbors, type AxialCoord } from "../hex/coords.js";
import { isLandPassable, isWaterTerrain } from "../hex/terrain.js";
import type { HexMap } from "../maps/grid.js";
import type { Faith, MapTile } from "../maps/schema.js";
import { Xoshiro128StarStar } from "../prng.js";
import type { FactionId, FactionState, GameState } from "../state/types.js";
import { computeSettlementCapacity, createStartingSettlement, type Settlement } from "./economy.js";
import {
  computeFactionRaidLootBonusPct,
  computeFactionVillageBonuses,
  hasHitAndRunRaids
} from "./progression.js";
import { computeLordRaidLootBonusPct } from "./lords.js";
import { applyRegimentLosses, pruneDeadRegiments } from "./expeditions.js";
import { computeWarbandPower, getFactionObservers, getWarbandStance, WARBAND_STANCE_SPECS, type Warband } from "./warbands.js";
import { computeFactionVisibility, VISIBILITY_VISIBLE } from "../hex/visibility.js";

export const VILLAGE_CONSTANTS = {
  landHexesPerVillage: 60,
  minSpacing: 3,
  minStartDistance: 4,
  populationStart: 60,
  populationMax: 80,
  populationRegrowth: 2,
  militiaMax: 40,
  christianMilitiaMax: 60,
  christianLootPct: 50,
  militiaRegrowth: 3,
  militiaLossPct: 40,
  maxLossPct: 30,
  raidCooldownTurns: 12,
  raidSilver: 25,
  raidFood: 20,
  raidRenown: 3,
  raidPopulationLoss: 20,
  raidThrallChancePct: 50,
  raidThrallsMax: 6,
  razeSilver: 60,
  razeFood: 30,
  razeRenown: 12,
  captureRenown: 12,
  captureMinKarls: 20,
  captureFood: 40,
  captureCohesion: 50,
  tributeSilver: 4,
  tributeFood: 3,
  tributeCostSilver: 50,
  tributeBetrayalRenown: 10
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
  readonly tributaryOf?: FactionId;
  readonly faith?: Faith;
  readonly realm?: string;
}

export function villageMilitiaMax(village: Pick<Village, "faith">): number {
  return village.faith === "CHRISTIAN" ? VILLAGE_CONSTANTS.christianMilitiaMax : VILLAGE_CONSTANTS.militiaMax;
}

export type VillageAction = "RAID" | "CAPTURE" | "RAZE";
export type VillageInteraction = VillageAction | "TRIBUTE";

/** Changes that a village interaction applies: faction treasury and renown, home settlement stores. */
export interface VillageOutcome {
  readonly silver: number;
  readonly food: number;
  readonly thralls: number;
  readonly renown: number;
  readonly menLost: number;
  readonly karls: number;
}

export interface VillageActionPreview extends VillageOutcome {
  readonly block: string | null;
}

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

function faithLandKeys(map: HexMap, villages: readonly Village[]): Set<string> {
  const seen = new Set<string>();
  const stack: AxialCoord[] = villages.filter((v) => v.faith !== undefined).map((v) => v.coord);
  for (const c of stack) seen.add(`${c.q},${c.r}`);
  while (stack.length > 0) {
    for (const n of hexNeighbors(stack.pop()!)) {
      const key = `${n.q},${n.r}`;
      const tile = map.getTile(n);
      if (seen.has(key) || tile === undefined || isWaterTerrain(tile.terrain)) continue;
      seen.add(key);
      stack.push(n);
    }
  }
  return seen;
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
  const add = (tile: MapTile): void => {
    const base =
      tile.settlementName ?? VILLAGE_NAMES[(offset + villages.length) % VILLAGE_NAMES.length]!;
    villages.push({
      id: `village-${tile.q}_${tile.r}`,
      name: uniqueName(base, used),
      coord: { q: tile.q, r: tile.r },
      population: VILLAGE_CONSTANTS.populationStart,
      militia: villageMilitiaMax(tile),
      lastRaidedTurn: 0,
      ...(tile.faith !== undefined ? { faith: tile.faith } : {}),
      ...(tile.realm !== undefined ? { realm: tile.realm } : {})
    });
  };
  for (const tile of land) {
    if (tile.faith !== undefined && starts.every((s) => hexDistance(tile, s) > 0)) add(tile);
  }
  const faithLand = faithLandKeys(map, villages);
  for (const tile of pool) {
    if (villages.length >= target) break;
    if (tile.faith !== undefined || faithLand.has(`${tile.q},${tile.r}`)) continue;
    if (villages.some((v) => hexDistance(v.coord, tile) < VILLAGE_CONSTANTS.minSpacing)) continue;
    add(tile);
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
    militia: Math.min(villageMilitiaMax(v), v.militia + VILLAGE_CONSTANTS.militiaRegrowth)
  }));
}

/** Returns why the warband cannot act against the village, or null. Also used by the client UI. */
export function getVillageActionBlock(
  state: Pick<GameState, "turn" | "warbands" | "sieges"> & Partial<Pick<GameState, "factions">>,
  warband: Warband,
  village: Village,
  action: VillageInteraction
): string | null {
  if (warband.fieldDrill) return `Disable Field Drill before ${warband.name} attacks`;
  const stance = getWarbandStance(warband);
  if (!WARBAND_STANCE_SPECS[stance].canAttack) {
    return `${warband.name} cannot act on ${village.name} in ${WARBAND_STANCE_SPECS[stance].label} stance`;
  }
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
  if (action === "TRIBUTE") {
    if (village.tributaryOf !== undefined) return `${village.name} already pays tribute`;
    const silver = state.factions?.find((f) => f.id === warband.factionId)?.treasury.silver ?? 0;
    if (computeWarbandPower(warband) <= village.militia && silver < VILLAGE_CONSTANTS.tributeCostSilver) {
      return `${village.name} wants ${VILLAGE_CONSTANTS.tributeCostSilver} Silver from a weak warband`;
    }
  } else if (computeWarbandPower(warband) <= village.militia) {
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

type VillageState = Pick<GameState, "seed" | "turn" | "warbands" | "sieges" | "factions">;

function raidThralls(seed: number, turn: number, villageId: string): number {
  let h = 2166136261;
  for (let i = 0; i < villageId.length; i++) h = Math.imul(h ^ villageId.charCodeAt(i), 16777619);
  const rng = Xoshiro128StarStar.fromSeed((seed ^ h ^ Math.imul(turn, 0x9e3779b1)) >>> 0);
  return rng.nextInt(100) < VILLAGE_CONSTANTS.raidThrallChancePct
    ? 1 + rng.nextInt(VILLAGE_CONSTANTS.raidThrallsMax)
    : 0;
}

function lossPct(
  warband: Warband,
  village: Village,
  action: VillageInteraction,
  militiaLossScalePct = 100
): number {
  if (action === "TRIBUTE") return 0;
  const c = VILLAGE_CONSTANTS;
  const full = Math.min(c.maxLossPct, Math.floor((village.militia * c.militiaLossPct) / computeWarbandPower(warband)));
  const base = action === "RAID" ? Math.floor(full / 2) : full;
  return militiaLossScalePct === 100 ? base : Math.floor((base * militiaLossScalePct) / 100);
}

function countMen(warband: Warband): number {
  return warband.regiments.reduce((sum, r) => sum + r.count, 0);
}

function villageOutcome(
  state: VillageState,
  faction: FactionState,
  warband: Warband,
  village: Village,
  action: VillageInteraction,
  settlements: readonly Settlement[]
): VillageOutcome {
  const c = VILLAGE_CONSTANTS;
  const vBonuses = computeFactionVillageBonuses(faction);
  const menLost =
    countMen(warband) -
    countMen(applyRegimentLosses(warband, lossPct(warband, village, action, vBonuses.militiaLossScalePct)));
  const none = { silver: 0, food: 0, thralls: 0, renown: 0, karls: 0, menLost };
  if (action === "TRIBUTE") {
    return computeWarbandPower(warband) > village.militia ? none : { ...none, silver: -c.tributeCostSilver };
  }
  const betrayal = village.tributaryOf === faction.id && action !== "CAPTURE" ? c.tributeBetrayalRenown : 0;
  if (action === "CAPTURE") {
    return { ...none, renown: c.captureRenown, karls: Math.max(c.captureMinKarls, village.population) };
  }
  const raid = action === "RAID";
  const loot = raid ? c.raidSilver + Math.floor(village.population / 4) : c.razeSilver + village.population;
  const base = village.faith === "CHRISTIAN" ? Math.floor((loot * (100 + c.christianLootPct)) / 100) : loot;
  const hasHome = homeSettlementIndex(settlements, faction.id) !== -1;
  const baseFood = !hasHome
    ? 0
    : raid
      ? c.raidFood + Math.floor(village.population / 4)
      : c.razeFood + Math.floor(village.population / 2);
  const baseThralls = !hasHome
    ? 0
    : raid
      ? raidThralls(state.seed, state.turn, village.id)
      : Math.floor(village.population / 8);
  const goodsMult = 100 + vBonuses.raidGoodsBonusPct;
  return {
    ...none,
    silver: Math.floor(
      (base * (100 + computeFactionRaidLootBonusPct(faction) + computeLordRaidLootBonusPct(warband.commander))) /
        100
    ),
    food: Math.floor((baseFood * goodsMult) / 100),
    thralls:
      baseThralls > 0
        ? vBonuses.raidGoodsBonusPct > 0
          ? Math.max(baseThralls + 1, Math.floor((baseThralls * goodsMult) / 100))
          : baseThralls
        : 0,
    renown: (raid ? c.raidRenown : c.razeRenown) - betrayal
  };
}

/** Exactly what the reducer applies for this interaction. Also used by the client UI. */
export function getVillageActionPreview(
  state: GameState,
  factionId: FactionId,
  warbandId: string,
  villageId: string,
  action: VillageInteraction
): VillageActionPreview {
  const faction = state.factions.find((f) => f.id === factionId);
  const warband = state.warbands.find((w) => w.id === warbandId && w.factionId === factionId);
  const village = state.villages.find((v) => v.id === villageId);
  const zero = { silver: 0, food: 0, thralls: 0, renown: 0, menLost: 0, karls: 0 };
  if (!faction || !warband || !village) return { ...zero, block: "Unknown faction, warband or village" };
  const block = getVillageActionBlock(state, warband, village, action);
  if (block !== null) return { ...zero, block };
  return { ...villageOutcome(state, faction, warband, village, action, state.settlements), block };
}

export function resolveVillageAction(input: {
  readonly state: VillageState;
  readonly map: HexMap;
  readonly faction: FactionState;
  readonly warband: Warband;
  readonly village: Village;
  readonly action: VillageInteraction;
  readonly settlements: readonly Settlement[];
}): {
  faction: FactionState;
  warband: Warband;
  settlements: Settlement[];
  village: Village | null;
  message: string;
} {
  const { state, map, faction, village, action } = input;
  const block = getVillageActionBlock(state, input.warband, village, action);
  if (block !== null) throw new Error(block);

  const settlements = [...input.settlements];
  const vBonuses = computeFactionVillageBonuses(faction);
  const outcome = villageOutcome(state, faction, input.warband, village, action, settlements);
  const triggerHitAndRun =
    (action === "RAID" || action === "RAZE") &&
    hasHitAndRunRaids(faction) &&
    input.warband.lastHitAndRunTurn !== state.turn;
  const postActionMp = triggerHitAndRun ? Math.floor(input.warband.maxMp / 2) : 0;
  const bloodied = pruneDeadRegiments(
    applyRegimentLosses(input.warband, lossPct(input.warband, village, action, vBonuses.militiaLossScalePct))
  );
  const warband: Warband = {
    ...(bloodied ?? { ...input.warband, regiments: [] }),
    remainingMp: postActionMp,
    ...(triggerHitAndRun ? { lastHitAndRunTurn: state.turn } : {})
  };
  const home = homeSettlementIndex(settlements, faction.id);
  if (home !== -1) {
    const s = settlements[home]!;
    settlements[home] = { ...s, food: s.food + outcome.food, thralls: s.thralls + outcome.thralls };
  }
  const looted = action === "RAID" || action === "RAZE";
  const nextFaction: FactionState = {
    ...faction,
    renown: faction.renown + outcome.renown,
    treasury: { ...faction.treasury, silver: faction.treasury.silver + outcome.silver },
    religion: looted
      ? { ...faction.religion, foreignContactCount: faction.religion.foreignContactCount + 1 }
      : faction.religion
  };
  const result = (nextVillage: Village | null, message: string) => ({
    faction: nextFaction,
    warband,
    settlements,
    village: nextVillage,
    message
  });

  if (action === "TRIBUTE") {
    return result({ ...village, tributaryOf: faction.id }, `${village.name} now pays tribute to ${faction.name}`);
  }
  if (action === "CAPTURE") {
    settlements.push(
      newSettlement(map, faction.id, village.name, village.coord, settlements, {
        kind: "VILLAGE",
        karls: outcome.karls,
        food: VILLAGE_CONSTANTS.captureFood,
        cohesion: VILLAGE_CONSTANTS.captureCohesion
      })
    );
    return result(null, `${warband.name} captured ${village.name}`);
  }
  const loot = `${outcome.silver} Silver, ${outcome.food} food and ${outcome.thralls} thralls`;
  if (action === "RAZE") return result(null, `${warband.name} razed ${village.name} for ${loot}`);
  const { tributaryOf: _ended, ...freed } = village;
  return result(
    {
      ...freed,
      population: Math.max(0, village.population - VILLAGE_CONSTANTS.raidPopulationLoss),
      militia: Math.floor(village.militia / 2),
      lastRaidedTurn: state.turn
    },
    `${warband.name} raided ${village.name} for ${loot}`
  );
}

/** Pays each patron at turn end; tribute lapses when the patron holds no settlement. */
export function collectTribute(
  villages: readonly Village[],
  factionMap: Map<FactionId, FactionState>,
  settlements: Settlement[],
  sieges: readonly { readonly settlementId: string }[]
): Village[] {
  return villages.map((v) => {
    if (v.tributaryOf === undefined) return v;
    const faction = factionMap.get(v.tributaryOf);
    const home = homeSettlementIndex(settlements, v.tributaryOf);
    if (!faction || home === -1) {
      const { tributaryOf: _lapsed, ...freed } = v;
      return freed;
    }
    const vBonuses = computeFactionVillageBonuses(faction);
    const tributeMult = 100 + vBonuses.tributeBonusPct;
    const silverGain = Math.floor((VILLAGE_CONSTANTS.tributeSilver * tributeMult) / 100);
    const foodGain =
      vBonuses.tributeBonusPct > 0
        ? Math.max(
            VILLAGE_CONSTANTS.tributeFood + 1,
            Math.floor((VILLAGE_CONSTANTS.tributeFood * tributeMult) / 100)
          )
        : VILLAGE_CONSTANTS.tributeFood;
    factionMap.set(faction.id, {
      ...faction,
      treasury: { ...faction.treasury, silver: faction.treasury.silver + silverGain }
    });
    const s = settlements[home]!;
    if (sieges.some((g) => g.settlementId === s.id)) return v;
    const cap = computeSettlementCapacity(s, faction).granaryCap;
    settlements[home] = { ...s, food: Math.max(s.food, Math.min(cap, s.food + foodGain)) };
    return v;
  });
}

export function computeEffectiveFoundingCooldown(faction?: FactionState): number {
  const reduction = faction ? computeFactionVillageBonuses(faction).foundingCooldownReduction : 0;
  return Math.max(4, FOUNDING_CONSTANTS.cooldownTurns - reduction);
}

export function getFoundingCost(
  faction: Pick<FactionState, "settlementsFounded"> & Partial<Pick<FactionState, "unlockedTraditions" | "unlockedSciences">>
): FoundingCost {
  const n = faction.settlementsFounded;
  const c = FOUNDING_CONSTANTS;
  const discount =
    Array.isArray(faction.unlockedTraditions) && Array.isArray(faction.unlockedSciences)
      ? computeFactionVillageBonuses(faction as FactionState).foundingCostDiscountPct
      : 0;
  const mult = 100 - discount;
  return {
    silver: Math.max(1, Math.floor(((c.silver + c.silverStep * n) * mult) / 100)),
    timber: Math.max(1, Math.floor(((c.timber + c.timberStep * n) * mult) / 100)),
    food: Math.max(1, Math.floor(((c.food + c.foodStep * n) * mult) / 100)),
    karls: c.karls
  };
}

export type FoundingSight = Pick<GameState, "factions" | "warbands" | "ownedSettlements"> &
  Partial<Pick<GameState, "fogOfWar">>;

export function getFoundingSiteBlock(
  state: Pick<GameState, "settlements" | "villages">,
  map: HexMap,
  coord: AxialCoord,
  viewer?: { readonly factionId: FactionId; readonly sight: FoundingSight }
): string | null {
  const tiers =
    viewer === undefined || viewer.sight.fogOfWar === false
      ? null
      : computeFactionVisibility(map, [], getFactionObservers(viewer.sight, map, viewer.factionId)).tiers;
  const near = (other: { coord: AxialCoord }): boolean => {
    const dist = hexDistance(other.coord, coord);
    if (dist >= FOUNDING_CONSTANTS.minSettlementDistance) return false;
    return tiers === null || tiers[map.getTileIndex(other.coord.q, other.coord.r)] === VISIBILITY_VISIBLE;
  };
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
  source: Settlement,
  sight: FoundingSight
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
  const foundCd = computeEffectiveFoundingCooldown(faction);
  if (
    faction.lastFoundedTurn > 0 &&
    state.turn - faction.lastFoundedTurn < foundCd
  ) {
    return `Founding cooldown until turn ${faction.lastFoundedTurn + foundCd}`;
  }
  const cost = getFoundingCost(faction);
  if (faction.treasury.silver < cost.silver || faction.treasury.timber < cost.timber) {
    return `Founding needs ${cost.silver} Silver and ${cost.timber} timber`;
  }
  if (source.food < cost.food) return `${source.name} needs ${cost.food} food for the settlers`;
  if (source.karls - cost.karls < FOUNDING_CONSTANTS.sourceMinKarls) {
    return `${source.name} has too few karls to send settlers`;
  }
  const founderSight = { ...sight, warbands: [...sight.warbands.filter((w) => w.id !== warband.id), warband] };
  return getFoundingSiteBlock(state, map, warband.coord, { factionId: faction.id, sight: founderSight });
}

export function foundSettlement(input: {
  readonly state: Pick<GameState, "turn" | "settlements" | "villages" | "sieges">;
  readonly map: HexMap;
  readonly faction: FactionState;
  readonly warband: Warband;
  readonly source: Settlement;
  readonly sight: FoundingSight;
}): { faction: FactionState; warband: Warband; settlements: Settlement[]; name: string } {
  const { state, map, faction, warband, source, sight } = input;
  const block = getFoundingBlock(state, map, faction, warband, source, sight);
  if (block !== null) throw new Error(block);

  const cost = getFoundingCost(faction);
  const used = new Set(state.settlements.filter((s) => s.factionId === faction.id).map((s) => s.name));
  const name = uniqueName(
    FOUNDED_NAMES[(state.turn + faction.settlementsFounded) % FOUNDED_NAMES.length]!,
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
