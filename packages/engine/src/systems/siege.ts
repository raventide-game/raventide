import {
  hasRiverOnEdge,
  hexDistance,
  hexNeighbor,
  oppositeDirection,
  type AxialCoord,
  type HexDirection
} from "../hex/coords.js";
import { isLandPassable } from "../hex/terrain.js";
import type { HexMap } from "../maps/grid.js";
import type {
  BattleDoctrine,
  CombatRegimentInput,
  CombatTerrainKind,
  GroupOrder,
  LandBattleInput,
  LandBattleResult,
  RegimentOutcome
} from "../combat/types.js";
import type { FactionId, FactionState, GameState, Season, TurnEvent } from "../state/types.js";
import {
  canAfford,
  computeSettlementCapacity,
  SEASON_MODIFIERS,
  type ResourceBundle,
  type Settlement,
  type SiegeYieldModifier
} from "./economy.js";
import { computeWarbandMaxMp, type Regiment, type Warband } from "./warbands.js";

const MAX_COMBAT_REGIMENTS_PER_SIDE = 12;
const MAX_REGIMENT_XP = 850;

export const RATIONING_POLICIES = ["FULL", "HALF", "STARVATION"] as const;
export type RationingPolicy = (typeof RATIONING_POLICIES)[number];

export interface RationingSpec {
  readonly policy: RationingPolicy;
  readonly label: string;
  readonly foodBurnPct: number;
  readonly garrisonCombatPenaltyPct: number;
  readonly workerOutputPenaltyPct: number;
  readonly cohesionDeltaPerTurn: number;
  readonly starvationAttritionPct: number;
}

export const RATIONING_SPECS: Readonly<Record<RationingPolicy, RationingSpec>> = {
  FULL: {
    policy: "FULL",
    label: "Full Rations",
    foodBurnPct: 100,
    garrisonCombatPenaltyPct: 0,
    workerOutputPenaltyPct: 0,
    cohesionDeltaPerTurn: -2,
    starvationAttritionPct: 0
  },
  HALF: {
    policy: "HALF",
    label: "Half Rations",
    foodBurnPct: 55,
    garrisonCombatPenaltyPct: 20,
    workerOutputPenaltyPct: 25,
    cohesionDeltaPerTurn: -6,
    starvationAttritionPct: 0
  },
  STARVATION: {
    policy: "STARVATION",
    label: "Starvation Rations",
    foodBurnPct: 25,
    garrisonCombatPenaltyPct: 45,
    workerOutputPenaltyPct: 55,
    cohesionDeltaPerTurn: -14,
    starvationAttritionPct: 8
  }
};

export type SiegeEquipmentKind = "RAM" | "TOWER";

export const SIEGE_EQUIPMENT_SPECS: Readonly<
  Record<
    SiegeEquipmentKind,
    {
      readonly kind: SiegeEquipmentKind;
      readonly label: string;
      readonly cost: ResourceBundle;
      readonly fortReductionPct: number;
      readonly maxCount: number;
    }
  >
> = {
  RAM: {
    kind: "RAM",
    label: "Battering Ram",
    cost: { timber: 35, iron: 10, stone: 0, silver: 25 },
    fortReductionPct: 12,
    maxCount: 3
  },
  TOWER: {
    kind: "TOWER",
    label: "Siege Tower",
    cost: { timber: 55, iron: 15, stone: 0, silver: 45 },
    fortReductionPct: 20,
    maxCount: 2
  }
};

export interface SiegeState {
  readonly id: string;
  readonly settlementId: string;
  readonly besiegerFactionId: FactionId;
  readonly besiegerWarbandId: string;
  readonly turnsUnderSiege: number;
  readonly rationing: RationingPolicy;
  readonly coastalBlockaded: boolean;
  readonly rams: number;
  readonly towers: number;
}

export function isSettlementCoastalBlockaded(
  map: HexMap,
  settlement: Settlement,
  besiegerFactionId: FactionId,
  warbands: readonly Warband[]
): boolean {
  if (!settlement.hasHarbor) {
    return true;
  }
  const sIdx = map.getTileIndex(settlement.coord.q, settlement.coord.r);
  if (sIdx === -1) return true;

  for (let d = 0; d < 6; d++) {
    const nIdx = map.getNeighborIndex(sIdx, d as HexDirection);
    if (nIdx === -1) continue;
    const neighbor = map.tiles[nIdx]!;
    if (neighbor.terrain !== "COAST") continue;
    const hasBlockader = warbands.some(
      (w) =>
        w.factionId === besiegerFactionId &&
        w.embarked &&
        w.coord.q === neighbor.q &&
        w.coord.r === neighbor.r
    );
    if (hasBlockader) {
      return true;
    }
  }
  return false;
}

export function computeSiegeFoodDrain(
  settlement: Settlement,
  policy: RationingPolicy,
  coastalBlockaded: boolean,
  season: Season
): number {
  const ration = RATIONING_SPECS[policy];
  const seasonMod = SEASON_MODIFIERS[season];
  const baseBurn =
    Math.ceil(settlement.karls / 10) +
    Math.ceil(settlement.thralls / 20) +
    Math.ceil(settlement.refugees / 10) +
    10;
  const grossDrain = Math.max(
    1,
    Math.ceil((baseBurn * seasonMod.foodBurnPct * ration.foodBurnPct) / 10_000)
  );
  // Unblockaded coastal harbors smuggle partial fish/provisions proportionally each turn
  const smugglingRelief =
    settlement.hasHarbor && !coastalBlockaded ? Math.floor((grossDrain * 35) / 100) : 0;
  return Math.max(1, grossDrain - smugglingRelief);
}

export function getSiegeYieldModifier(
  settlement: Settlement,
  siege: SiegeState,
  season: Season
): SiegeYieldModifier {
  return {
    foodDrain: computeSiegeFoodDrain(settlement, siege.rationing, siege.coastalBlockaded, season),
    workerOutputPenaltyPct: RATIONING_SPECS[siege.rationing].workerOutputPenaltyPct
  };
}

export function computeSiegeSurvivalTurns(
  settlement: Settlement,
  policy: RationingPolicy,
  coastalBlockaded: boolean,
  season: Season
): number {
  if (settlement.food <= 0) {
    return 0;
  }
  const drainPerTurn = computeSiegeFoodDrain(settlement, policy, coastalBlockaded, season);
  return Math.ceil(settlement.food / drainPerTurn);
}

export function startSiege(
  state: GameState,
  map: HexMap,
  factionId: FactionId,
  warbandId: string,
  settlementId: string
): SiegeState {
  const warband = state.warbands.find((w) => w.id === warbandId);
  if (!warband || warband.factionId !== factionId) {
    throw new Error(`Warband ${warbandId} not owned by faction ${factionId}`);
  }
  if (warband.embarked) {
    throw new Error("Embarked warbands cannot initiate a land siege");
  }
  const settlement = state.settlements.find((s) => s.id === settlementId);
  if (!settlement) {
    throw new Error(`Unknown settlement ${settlementId}`);
  }
  if (settlement.factionId === factionId) {
    throw new Error("Cannot besiege your own settlement");
  }
  if (hexDistance(warband.coord, settlement.coord) !== 1) {
    throw new Error(`Warband ${warband.name} must be adjacent to ${settlement.name} to lay siege`);
  }
  if (state.sieges.some((s) => s.settlementId === settlementId)) {
    throw new Error(`${settlement.name} is already under siege`);
  }
  if (state.sieges.some((s) => s.besiegerWarbandId === warbandId)) {
    throw new Error(`Warband ${warband.name} is already besieging another settlement`);
  }

  const coastalBlockaded = isSettlementCoastalBlockaded(
    map,
    settlement,
    factionId,
    state.warbands
  );

  return {
    id: `siege-${settlement.id}-t${state.turn}`,
    settlementId: settlement.id,
    besiegerFactionId: factionId,
    besiegerWarbandId: warband.id,
    turnsUnderSiege: 0,
    rationing: "FULL",
    coastalBlockaded,
    rams: 0,
    towers: 0
  };
}

export function setSiegeRations(
  settlements: readonly Settlement[],
  sieges: readonly SiegeState[],
  factionId: FactionId,
  settlementId: string,
  policy: RationingPolicy
): SiegeState[] {
  if (!Object.hasOwn(RATIONING_SPECS, policy)) {
    throw new Error(`Invalid rationing policy: ${String(policy)}`);
  }
  const settlement = settlements.find((s) => s.id === settlementId);
  if (!settlement || settlement.factionId !== factionId) {
    throw new Error(`Faction ${factionId} does not own settlement ${settlementId}`);
  }
  const idx = sieges.findIndex((s) => s.settlementId === settlementId);
  if (idx === -1) {
    throw new Error(`Settlement ${settlement.name} is not under siege`);
  }
  const next = [...sieges];
  next[idx] = { ...sieges[idx]!, rationing: policy };
  return next;
}

export function buildSiegeEquipment(
  faction: FactionState,
  siege: SiegeState,
  equipment: SiegeEquipmentKind
): { faction: FactionState; siege: SiegeState } {
  if (siege.besiegerFactionId !== faction.id) {
    throw new Error(`Faction ${faction.id} is not the besieger of ${siege.id}`);
  }
  if (!Object.hasOwn(SIEGE_EQUIPMENT_SPECS, equipment)) {
    throw new Error(`Unknown siege equipment: ${String(equipment)}`);
  }
  const spec = SIEGE_EQUIPMENT_SPECS[equipment];
  const current = equipment === "RAM" ? siege.rams : siege.towers;
  if (current >= spec.maxCount) {
    throw new Error(`Maximum ${spec.label} count (${spec.maxCount}) already built`);
  }
  if (!canAfford(faction.treasury, spec.cost)) {
    throw new Error(`Insufficient resources to build ${spec.label}`);
  }

  return {
    faction: {
      ...faction,
      treasury: {
        timber: faction.treasury.timber - spec.cost.timber,
        iron: faction.treasury.iron - spec.cost.iron,
        stone: faction.treasury.stone - spec.cost.stone,
        silver: faction.treasury.silver - spec.cost.silver
      }
    },
    siege: {
      ...siege,
      rams: equipment === "RAM" ? siege.rams + 1 : siege.rams,
      towers: equipment === "TOWER" ? siege.towers + 1 : siege.towers
    }
  };
}

function hashString32(value: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function hasRiverBetween(map: HexMap, from: AxialCoord, to: AxialCoord): boolean {
  const fromTile = map.getTile(from);
  const toTile = map.getTile(to);
  if (!fromTile || !toTile) return false;
  for (let d = 0; d < 6; d++) {
    const dir = d as HexDirection;
    const n = hexNeighbor(from, dir);
    if (n.q === to.q && n.r === to.r) {
      return (
        hasRiverOnEdge(fromTile.riverEdges, dir) ||
        hasRiverOnEdge(toTile.riverEdges, oppositeDirection(dir))
      );
    }
  }
  return false;
}

function makeUniqueRegimentId(baseId: string, usedIds: Set<string>): string {
  let candidate = baseId;
  let suffix = 2;
  while (usedIds.has(candidate)) {
    candidate = `${baseId}-${suffix}`;
    suffix += 1;
  }
  usedIds.add(candidate);
  return candidate;
}

function collectSiegeDefenderRegiments(
  state: GameState,
  settlement: Settlement,
  order: GroupOrder,
  usedIds: Set<string>
): CombatRegimentInput[] {
  const cap = computeSettlementCapacity(settlement);
  const defenders: CombatRegimentInput[] = [];

  const stationedWarbands = state.warbands.filter(
    (w) =>
      w.factionId === settlement.factionId &&
      !w.embarked &&
      w.coord.q === settlement.coord.q &&
      w.coord.r === settlement.coord.r
  );

  for (const wb of stationedWarbands) {
    for (const r of wb.regiments) {
      if (r.count <= 0) continue;
      if (defenders.length >= MAX_COMBAT_REGIMENTS_PER_SIDE) break;
      defenders.push({
        id: makeUniqueRegimentId(r.id, usedIds),
        kind: r.kind,
        count: Math.min(r.count, r.maxCount),
        maxCount: r.maxCount,
        xp: r.xp,
        gearTier: 0,
        order
      });
    }
  }

  let levyRemaining = Math.max(20, Math.floor(cap.garrisonCap / 2));
  let levyIndex = 1;
  while (levyRemaining > 0 && defenders.length < MAX_COMBAT_REGIMENTS_PER_SIDE) {
    const kind = levyIndex % 2 === 1 ? "SPEARMEN" : "ARCHERS";
    const maxPerReg = kind === "SPEARMEN" ? 80 : 60;
    const count = Math.min(levyRemaining, maxPerReg);
    defenders.push({
      id: makeUniqueRegimentId(`${settlement.id}-garrison-${levyIndex}`, usedIds),
      kind,
      count,
      maxCount: maxPerReg,
      xp: 0,
      gearTier: 0,
      order
    });
    levyRemaining -= count;
    levyIndex += 1;
  }

  return defenders;
}

export function buildSiegeAssaultInput(
  state: GameState,
  siege: SiegeState,
  map: HexMap,
  attackerDoctrine: BattleDoctrine,
  defenderDoctrine: BattleDoctrine,
  attackerOrder: GroupOrder = "FLANK"
): LandBattleInput {
  const besieger = state.warbands.find((w) => w.id === siege.besiegerWarbandId);
  const settlement = state.settlements.find((s) => s.id === siege.settlementId);
  if (!besieger || !settlement) {
    throw new Error(`Invalid siege references for ${siege.id}`);
  }

  const cap = computeSettlementCapacity(settlement);
  const equipmentReduction =
    siege.rams * SIEGE_EQUIPMENT_SPECS.RAM.fortReductionPct +
    siege.towers * SIEGE_EQUIPMENT_SPECS.TOWER.fortReductionPct;
  const effectiveFortPct = Math.max(0, cap.defenseBonusPct - equipmentReduction);

  const rationSpec = RATIONING_SPECS[siege.rationing];
  const starvationExtra = settlement.food <= 0 ? 15 : 0;
  const rationPenaltyPct = Math.min(70, rationSpec.garrisonCombatPenaltyPct + starvationExtra);

  const usedIds = new Set<string>();
  const attackers: CombatRegimentInput[] = [];
  for (const r of besieger.regiments) {
    if (r.count <= 0) continue;
    if (attackers.length >= MAX_COMBAT_REGIMENTS_PER_SIDE) break;
    attackers.push({
      id: makeUniqueRegimentId(r.id, usedIds),
      kind: r.kind,
      count: Math.min(r.count, r.maxCount),
      maxCount: r.maxCount,
      xp: r.xp,
      gearTier: 0,
      order: attackerOrder
    });
  }
  if (attackers.length === 0) {
    throw new Error(`Besieger warband ${besieger.name} has no active regiments remaining`);
  }

  const defenders = collectSiegeDefenderRegiments(state, settlement, "HOLD", usedIds);

  const atkTile = map.getTile(besieger.coord);
  const defTile = map.getTile(settlement.coord);
  const battleSeed =
    ((state.seed >>> 0) ^
      Math.imul(state.turn >>> 0, 2654435761) ^
      hashString32(`${siege.id}:${settlement.id}`)) >>>
    0;

  return {
    seed: battleSeed,
    terrain: "SETTLEMENT",
    season: state.season,
    attackerElevation: atkTile?.elevation ?? 1,
    defenderElevation: defTile?.elevation ?? 1,
    riverCrossing: hasRiverBetween(map, besieger.coord, settlement.coord),
    fortificationPct: effectiveFortPct,
    defenderRationPenaltyPct: rationPenaltyPct,
    attackerDoctrine,
    defenderDoctrine,
    attackers,
    defenders
  };
}

export function buildSiegeSallyOutInput(
  state: GameState,
  siege: SiegeState,
  map: HexMap,
  sallyDoctrine: BattleDoctrine,
  besiegerDoctrine: BattleDoctrine,
  sallyOrder: GroupOrder = "FLANK"
): LandBattleInput {
  const besieger = state.warbands.find((w) => w.id === siege.besiegerWarbandId);
  const settlement = state.settlements.find((s) => s.id === siege.settlementId);
  if (!besieger || !settlement) {
    throw new Error(`Invalid siege references for ${siege.id}`);
  }

  const usedIds = new Set<string>();
  const attackers = collectSiegeDefenderRegiments(state, settlement, sallyOrder, usedIds);
  if (attackers.length === 0) {
    throw new Error(`Settlement ${settlement.name} has no active garrison to sally out`);
  }

  const defenders: CombatRegimentInput[] = [];
  for (const r of besieger.regiments) {
    if (r.count <= 0) continue;
    if (defenders.length >= MAX_COMBAT_REGIMENTS_PER_SIDE) break;
    defenders.push({
      id: makeUniqueRegimentId(r.id, usedIds),
      kind: r.kind,
      count: Math.min(r.count, r.maxCount),
      maxCount: r.maxCount,
      xp: r.xp,
      gearTier: 0,
      order: "HOLD"
    });
  }
  if (defenders.length === 0) {
    throw new Error(`Besieger warband ${besieger.name} has no active regiments remaining`);
  }

  const settleTile = map.getTile(settlement.coord);
  const besiegerTile = map.getTile(besieger.coord);
  const terrain: CombatTerrainKind =
    besiegerTile && besiegerTile.terrain !== "DEEP_SEA" ? besiegerTile.terrain : "FARMLAND";
  const battleSeed =
    ((state.seed >>> 0) ^
      Math.imul(state.turn >>> 0, 2654435761) ^
      hashString32(`sally:${siege.id}:${settlement.id}`)) >>>
    0;

  return {
    seed: battleSeed,
    terrain,
    season: state.season,
    attackerElevation: settleTile?.elevation ?? 1,
    defenderElevation: besiegerTile?.elevation ?? 1,
    riverCrossing: hasRiverBetween(map, settlement.coord, besieger.coord),
    fortificationPct: 0,
    defenderRationPenaltyPct: 0,
    attackerDoctrine: sallyDoctrine,
    defenderDoctrine: besiegerDoctrine,
    attackers,
    defenders
  };
}

function applyOutcomesToWarband(
  wb: Warband,
  outcomeById: ReadonlyMap<string, RegimentOutcome>
): Warband | null {
  const updatedRegs: Regiment[] = [];
  for (const reg of wb.regiments) {
    const out = outcomeById.get(reg.id);
    if (!out) {
      if (reg.count > 0) updatedRegs.push(reg);
      continue;
    }
    const nextCount = Math.max(0, Math.min(reg.maxCount, Math.floor(out.remainingCount)));
    if (nextCount <= 0) continue;
    const nextXp = Math.min(MAX_REGIMENT_XP, reg.xp + Math.max(0, Math.floor(out.xpGained)));
    updatedRegs.push({ ...reg, count: nextCount, xp: nextXp });
  }
  if (updatedRegs.length === 0) {
    return null;
  }
  const maxMp = computeWarbandMaxMp(updatedRegs, wb.commander);
  return {
    ...wb,
    regiments: updatedRegs,
    maxMp,
    remainingMp: Math.min(wb.remainingMp, maxMp)
  };
}

function findRetreatTile(
  map: HexMap | null,
  from: AxialCoord,
  warbands: readonly Warband[]
): AxialCoord | null {
  if (!map) return null;
  const idx = map.getTileIndex(from.q, from.r);
  if (idx === -1) return null;
  for (let d = 0; d < 6; d++) {
    const nIdx = map.getNeighborIndex(idx, d as HexDirection);
    if (nIdx === -1) continue;
    const tile = map.tiles[nIdx]!;
    if (!isLandPassable(tile)) continue;
    const occupied = warbands.some((w) => w.coord.q === tile.q && w.coord.r === tile.r);
    if (!occupied) {
      return { q: tile.q, r: tile.r };
    }
  }
  return null;
}

export function applySiegeAssaultOutcome(
  turn: number,
  settlements: Settlement[],
  warbands: Warband[],
  sieges: SiegeState[],
  map: HexMap | null,
  factionId: FactionId,
  siegeId: string,
  result: LandBattleResult,
  isSallyOut: boolean,
  events: TurnEvent[]
): { ownershipChanged: boolean } {
  const siegeIdx = sieges.findIndex((s) => s.id === siegeId);
  if (siegeIdx === -1) {
    throw new Error(`Unknown siegeId: ${siegeId}`);
  }
  const siege = sieges[siegeIdx]!;
  const sIdx = settlements.findIndex((s) => s.id === siege.settlementId);
  if (sIdx === -1) {
    throw new Error(`Unknown settlement ${siege.settlementId} for siege ${siegeId}`);
  }
  const settlement = settlements[sIdx]!;
  if (isSallyOut) {
    if (settlement.factionId !== factionId) {
      throw new Error(`Faction ${factionId} does not own besieged settlement ${settlement.id}`);
    }
  } else if (siege.besiegerFactionId !== factionId) {
    throw new Error(`Faction ${factionId} does not control siege ${siegeId}`);
  }

  const outcomeById = new Map<string, RegimentOutcome>();
  for (const r of result.attackers) outcomeById.set(r.id, r);
  for (const r of result.defenders) outcomeById.set(r.id, r);

  const nextWarbands: Warband[] = [];
  for (const wb of warbands) {
    const isBesieger = wb.id === siege.besiegerWarbandId;
    const isStationedDefender =
      wb.factionId === settlement.factionId &&
      !wb.embarked &&
      wb.coord.q === settlement.coord.q &&
      wb.coord.r === settlement.coord.r;

    if (!isBesieger && !isStationedDefender) {
      nextWarbands.push(wb);
      continue;
    }
    const updated = applyOutcomesToWarband(wb, outcomeById);
    if (updated) {
      nextWarbands.push(updated);
    }
  }
  warbands.length = 0;
  warbands.push(...nextWarbands);

  let ownershipChanged = false;
  const besiegerAlive = warbands.some((w) => w.id === siege.besiegerWarbandId);

  if (!isSallyOut && result.winner === "ATTACKER") {
    const victorHasCapital = settlements.some(
      (other) => other.id !== settlement.id && other.factionId === siege.besiegerFactionId && other.isCapital
    );
    settlements[sIdx] = {
      ...settlement,
      factionId: siege.besiegerFactionId,
      isCapital: victorHasCapital ? false : settlement.isCapital,
      activeConstruction: null,
      cohesion: Math.max(25, Math.floor(settlement.cohesion / 2))
    };
    ownershipChanged = true;

    // Displace or eliminate any surviving defeated defender warbands still on the captured hex
    for (let i = warbands.length - 1; i >= 0; i--) {
      const wb = warbands[i]!;
      if (
        wb.factionId !== siege.besiegerFactionId &&
        wb.coord.q === settlement.coord.q &&
        wb.coord.r === settlement.coord.r
      ) {
        const retreat = findRetreatTile(map, settlement.coord, warbands);
        if (retreat) {
          warbands[i] = { ...wb, coord: retreat };
        } else {
          warbands.splice(i, 1);
        }
      }
    }

    sieges.splice(siegeIdx, 1);
    events.push({
      turn,
      kind: "SETTLEMENT_CAPTURED",
      message: `${settlement.name} fell to ${siege.besiegerFactionId} by storm!`
    });
  } else if (isSallyOut && result.winner === "ATTACKER") {
    sieges.splice(siegeIdx, 1);
    events.push({
      turn,
      kind: "SIEGE_LIFTED",
      message: `Garrison of ${settlement.name} sallied out and broke the siege!`
    });
  } else if (!besiegerAlive) {
    sieges.splice(siegeIdx, 1);
    events.push({
      turn,
      kind: "SIEGE_LIFTED",
      message: `Siege of ${settlement.name} ended after the besieging warband was destroyed`
    });
  } else {
    events.push({
      turn,
      kind: "BATTLE_RESOLVED",
      message: isSallyOut
        ? `Sally from ${settlement.name} repulsed; siege continues`
        : `Assault on ${settlement.name} repulsed; siege continues`
    });
  }

  // Prune any remaining sieges whose besieger was destroyed and refresh blockades
  for (let i = sieges.length - 1; i >= 0; i--) {
    const sg = sieges[i]!;
    const wb = warbands.find((w) => w.id === sg.besiegerWarbandId);
    const target = settlements.find((s) => s.id === sg.settlementId);
    if (!wb || !target || target.factionId === sg.besiegerFactionId) {
      sieges.splice(i, 1);
      continue;
    }
    if (map) {
      sieges[i] = {
        ...sg,
        coastalBlockaded: isSettlementCoastalBlockaded(map, target, sg.besiegerFactionId, warbands)
      };
    }
  }

  return { ownershipChanged };
}

export function applyWarbandBattleOutcome(
  turn: number,
  settlements: readonly Settlement[],
  warbands: Warband[],
  sieges: SiegeState[],
  map: HexMap | null,
  factionId: FactionId,
  attackerWarbandId: string,
  defenderWarbandId: string,
  result: LandBattleResult,
  events: TurnEvent[]
): void {
  const atk = warbands.find((w) => w.id === attackerWarbandId);
  const def = warbands.find((w) => w.id === defenderWarbandId);
  if (!atk || !def) {
    throw new Error(`Invalid warband IDs in battle: ${attackerWarbandId} vs ${defenderWarbandId}`);
  }
  if (atk.factionId !== factionId) {
    throw new Error(`Faction ${factionId} does not own attacking warband ${attackerWarbandId}`);
  }
  if (atk.factionId === def.factionId) {
    throw new Error("Cannot resolve battle between friendly warbands");
  }

  const outcomeById = new Map<string, RegimentOutcome>();
  for (const r of result.attackers) outcomeById.set(r.id, r);
  for (const r of result.defenders) outcomeById.set(r.id, r);

  const nextWarbands: Warband[] = [];
  for (const wb of warbands) {
    if (wb.id !== attackerWarbandId && wb.id !== defenderWarbandId) {
      nextWarbands.push(wb);
      continue;
    }
    const updated = applyOutcomesToWarband(wb, outcomeById);
    if (updated) nextWarbands.push(updated);
  }
  warbands.length = 0;
  warbands.push(...nextWarbands);

  for (let i = sieges.length - 1; i >= 0; i--) {
    const sg = sieges[i]!;
    const besieger = warbands.find((w) => w.id === sg.besiegerWarbandId);
    const target = settlements.find((s) => s.id === sg.settlementId);
    if (!besieger || !target) {
      sieges.splice(i, 1);
      events.push({
        turn,
        kind: "SIEGE_LIFTED",
        message: `Siege of ${target?.name ?? sg.settlementId} lifted after battle`
      });
      continue;
    }
    if (map) {
      sieges[i] = {
        ...sg,
        coastalBlockaded: isSettlementCoastalBlockaded(map, target, sg.besiegerFactionId, warbands)
      };
    }
  }

  events.push({
    turn,
    kind: "BATTLE_RESOLVED",
    message: `${atk.name} vs ${def.name}: ${result.winner} victory`
  });
}

export function resolveSiegesForTurn(
  turn: number,
  season: Season,
  map: HexMap | null,
  settlements: Settlement[],
  warbands: Warband[],
  sieges: readonly SiegeState[],
  events: TurnEvent[]
): {
  settlements: Settlement[];
  warbands: Warband[];
  sieges: SiegeState[];
  ownershipChanged: boolean;
} {
  if (sieges.length === 0) {
    return { settlements, warbands, sieges: [], ownershipChanged: false };
  }

  const nextSettlements = settlements.map((s) => ({ ...s }));
  let nextWarbands = warbands.map((w) => ({ ...w }));
  const activeSieges: SiegeState[] = [];
  let ownershipChanged = false;

  for (const siege of sieges) {
    const sIdx = nextSettlements.findIndex((s) => s.id === siege.settlementId);
    const besieger = nextWarbands.find((w) => w.id === siege.besiegerWarbandId);
    if (sIdx === -1 || !besieger) {
      continue;
    }
    const settlement = nextSettlements[sIdx]!;
    if (settlement.factionId === siege.besiegerFactionId) {
      continue;
    }
    if (hexDistance(besieger.coord, settlement.coord) !== 1 || besieger.embarked) {
      events.push({
        turn,
        kind: "SIEGE_LIFTED",
        message: `Siege of ${settlement.name} lifted`
      });
      continue;
    }

    const coastalBlockaded = map
      ? isSettlementCoastalBlockaded(map, settlement, siege.besiegerFactionId, nextWarbands)
      : siege.coastalBlockaded;

    const drain = computeSiegeFoodDrain(settlement, siege.rationing, coastalBlockaded, season);
    const rationSpec = RATIONING_SPECS[siege.rationing];
    const nextFood = Math.max(0, settlement.food - drain);
    const nextCohesion = Math.max(
      0,
      Math.min(100, settlement.cohesion + rationSpec.cohesionDeltaPerTurn - (nextFood === 0 ? 10 : 0))
    );

    // Starve-out surrender when granary is empty AND cohesion collapses to 0
    if (nextFood === 0 && nextCohesion === 0) {
      const victorHasCapital = nextSettlements.some(
        (other) =>
          other.id !== settlement.id &&
          other.factionId === siege.besiegerFactionId &&
          other.isCapital
      );
      nextSettlements[sIdx] = {
        ...settlement,
        factionId: siege.besiegerFactionId,
        isCapital: victorHasCapital ? false : settlement.isCapital,
        food: 0,
        cohesion: 25,
        activeConstruction: null
      };
      nextWarbands = nextWarbands.filter(
        (wb) =>
          !(
            wb.factionId === settlement.factionId &&
            wb.coord.q === settlement.coord.q &&
            wb.coord.r === settlement.coord.r
          )
      );
      ownershipChanged = true;
      events.push({
        turn,
        kind: "SIEGE_SURRENDER",
        message: `Starving garrison of ${settlement.name} surrendered to ${siege.besiegerFactionId}!`
      });
      continue;
    }

    nextSettlements[sIdx] = {
      ...settlement,
      food: nextFood,
      cohesion: nextCohesion
    };

    // Apply starvation/ration attrition to any garrison warband inside the besieged settlement
    const attritionPct = rationSpec.starvationAttritionPct + (nextFood === 0 ? 10 : 0);
    if (attritionPct > 0) {
      for (let wi = 0; wi < nextWarbands.length; wi++) {
        const wb = nextWarbands[wi]!;
        if (
          wb.factionId === settlement.factionId &&
          wb.coord.q === settlement.coord.q &&
          wb.coord.r === settlement.coord.r
        ) {
          nextWarbands[wi] = {
            ...wb,
            regiments: wb.regiments.map((reg) => {
              if (reg.count <= 10) return reg;
              const loss = Math.max(1, Math.floor((reg.count * attritionPct) / 100));
              return { ...reg, count: Math.max(10, reg.count - loss) };
            })
          };
        }
      }
    }

    activeSieges.push({
      ...siege,
      turnsUnderSiege: siege.turnsUnderSiege + 1,
      coastalBlockaded
    });

    events.push({
      turn,
      kind: "SIEGE_TICK",
      message: `${settlement.name} under siege (Turn ${siege.turnsUnderSiege + 1}, ${nextFood} food left, ${rationSpec.label})`
    });
  }

  return { settlements: nextSettlements, warbands: nextWarbands, sieges: activeSieges, ownershipChanged };
}
