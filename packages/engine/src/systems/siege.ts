import { hashString32 } from "../hash.js";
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
import {
  MONTHS_PER_SEASON,
  MONTHS_PER_YEAR,
  monthInSeasonFor,
  seasonalShare,
  seasonIndexForMonth
} from "../state/calendar.js";
import type {
  BattleDoctrine,
  CombatRegimentInput,
  CombatTerrainKind,
  GroupOrder,
  LandBattleInput,
  LandBattleResult,
  RegimentOutcome
} from "../combat/types.js";
import {
  SEASONS,
  type FactionId,
  type FactionState,
  type GameState,
  type Season,
  type TurnEvent
} from "../state/types.js";
import { GATE_SABOTAGE_FORT_PENALTY_PCT } from "./covert.js";
import { isHostileActionBlockedByTreaty, type DiplomaticRelation } from "./diplomacy.js";
import {
  canAfford,
  cancelInvalidWarbandRecruitments,
  computeSeasonalWarbandMaxMp,
  computeSettlementCapacity,
  SEASON_MODIFIERS,
  type ResourceBundle,
  type Settlement,
  type SiegeYieldModifier
} from "./economy.js";
import {
  degradeBuildingMasteryOnPillage,
  getRegimentRank,
  type RegimentRank
} from "./experience.js";
import {
  computeFactionCaptureRenownBonus,
  computeFactionCombatRenownBonusPct,
  computeFactionPostBattleXpBonusPct,
  computeFactionSiegeBonuses,
  computeFactionSiegeRamBonus,
  computeFactionWarbandMpBonus,
  getFactionWinterFoodReliefPct
} from "./progression.js";
import { canBuildFaithBuilding } from "./religion.js";
import {
  awardLordXp,
  computeLordBattleXpBonusPct,
  computeLordCombatBonuses,
  computeLordFortReductionPct,
  LORD_XP_AWARDS
} from "./lords.js";
import {
  computeWarbandMaxMp,
  getWarbandStance,
  MAX_REGIMENT_XP,
  WARBAND_STANCE_SPECS,
  type Regiment,
  type Warband
} from "./warbands.js";
import { withDefaultOrders } from "../combat/deployment.js";

function assertSafeInt(val: number, label: string): number {
  if (!Number.isSafeInteger(val)) {
    throw new RangeError(`${label} overflow: ${val}`);
  }
  return val;
}

const MAX_COMBAT_REGIMENTS_PER_SIDE = 12;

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
  season: Season,
  defenderFaction?: FactionState
): number {
  const ration = RATIONING_SPECS[policy];
  const seasonMod = SEASON_MODIFIERS[season];
  const baseBurn =
    Math.ceil(settlement.karls / 10) +
    Math.ceil(settlement.thralls / 10) +
    Math.ceil(settlement.refugees / 10) +
    10;
  const winterReliefPct =
    season === "Winter" && defenderFaction ? getFactionWinterFoodReliefPct(defenderFaction) : 0;
  const effectiveBurnPct =
    season === "Winter"
      ? Math.max(100, Math.floor((seasonMod.foodBurnPct * (100 - winterReliefPct)) / 100))
      : seasonMod.foodBurnPct;
  const siegeBonuses = defenderFaction ? computeFactionSiegeBonuses(defenderFaction) : null;
  const baseGrossDrain = Math.max(
    1,
    Math.ceil((baseBurn * effectiveBurnPct * ration.foodBurnPct) / 10_000)
  );
  const grossDrain =
    siegeBonuses && siegeBonuses.siegeFoodDrainScalePct !== 100
      ? Math.max(1, Math.floor((baseGrossDrain * siegeBonuses.siegeFoodDrainScalePct) / 100))
      : baseGrossDrain;
  // Unblockaded coastal harbors smuggle partial fish/provisions proportionally each turn
  const smugglingPct = Math.min(80, 35 + (siegeBonuses?.smugglingReliefBonusPct ?? 0));
  const smugglingRelief =
    settlement.hasHarbor && !coastalBlockaded ? Math.floor((grossDrain * smugglingPct) / 100) : 0;
  return Math.max(1, grossDrain - smugglingRelief);
}

export function getSiegeYieldModifier(
  settlement: Settlement,
  siege: SiegeState,
  season: Season,
  defenderFaction?: FactionState
): SiegeYieldModifier {
  return {
    foodDrain: computeSiegeFoodDrain(
      settlement,
      siege.rationing,
      siege.coastalBlockaded,
      season,
      defenderFaction
    ),
    workerOutputPenaltyPct: RATIONING_SPECS[siege.rationing].workerOutputPenaltyPct
  };
}

export function computeSiegeSurvivalTurns(
  settlement: Settlement,
  policy: RationingPolicy,
  coastalBlockaded: boolean,
  season: Season,
  monthInSeason: number,
  defenderFaction?: FactionState
): number {
  if (settlement.food <= 0) {
    return 0;
  }
  const startMonth = SEASONS.indexOf(season) * MONTHS_PER_SEASON + monthInSeason;
  let food = settlement.food;
  for (let turns = 1; turns <= MONTHS_PER_YEAR * 40; turns++) {
    const month = (startMonth + turns - 1) % MONTHS_PER_YEAR;
    const monthSeason = SEASONS[seasonIndexForMonth(month)]!;
    food -= seasonalShare(
      computeSiegeFoodDrain(settlement, policy, coastalBlockaded, monthSeason, defenderFaction),
      monthInSeasonFor(month)
    );
    if (food <= 0) {
      return turns;
    }
  }
  return MONTHS_PER_YEAR * 40;
}

export function computeSiegeStarvationTurns(
  settlement: Settlement,
  policy: RationingPolicy,
  season: Season,
  monthInSeason: number
): number {
  if (settlement.food > 0) {
    return 0;
  }
  const startMonth = SEASONS.indexOf(season) * MONTHS_PER_SEASON + monthInSeason;
  const spec = RATIONING_SPECS[policy];
  let cohesion = settlement.cohesion;
  for (let turns = 1; turns <= MONTHS_PER_YEAR * 40; turns++) {
    const monthInTurn = monthInSeasonFor((startMonth + turns - 1) % MONTHS_PER_YEAR);
    cohesion = Math.max(
      0,
      Math.min(
        100,
        cohesion +
          seasonalShare(spec.cohesionDeltaPerTurn, monthInTurn) -
          seasonalShare(10, monthInTurn)
      )
    );
    if (cohesion === 0) {
      return turns;
    }
  }
  return MONTHS_PER_YEAR * 40;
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
  if (warband.fieldDrill) {
    throw new Error(`Cannot lay siege with ${warband.name} while Field Drill is active`);
  }
  if (getWarbandStance(warband) === "FORCED_MARCH" || getWarbandStance(warband) === "ENCAMP") {
    throw new Error(`Cannot lay siege with ${warband.name} in its current stance`);
  }
  if (warband.embarked) {
    throw new Error("Embarked warbands cannot initiate a land siege");
  }
  if (warband.remainingMp <= 0) {
    throw new Error(`Warband ${warband.name} has no remaining MP to lay siege`);
  }
  const wbTile = map.getTile(warband.coord);
  if (!wbTile || !isLandPassable(wbTile)) {
    throw new Error(`Warband ${warband.name} must stand on passable land to lay siege`);
  }
  const settlement = state.settlements.find((s) => s.id === settlementId);
  if (!settlement) {
    throw new Error(`Unknown settlement ${settlementId}`);
  }
  if (settlement.factionId === factionId) {
    throw new Error("Cannot besiege your own settlement");
  }
  const treatyBlock = isHostileActionBlockedByTreaty(
    state.diplomaticRelations,
    factionId,
    settlement.factionId,
    state.turn
  );
  if (treatyBlock.blocked) {
    throw new Error(treatyBlock.reason ?? "Cannot lay siege due to active treaty");
  }
  if (settlement.lastPillagedTurn === state.turn) {
    throw new Error(`Cannot lay siege to ${settlement.name} on the same turn it was pillaged`);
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

export function computeEffectiveSiegeEquipmentCost(
  equipment: SiegeEquipmentKind,
  faction?: FactionState
): ResourceBundle {
  const base = SIEGE_EQUIPMENT_SPECS[equipment].cost;
  const discount = faction ? computeFactionSiegeBonuses(faction).equipmentCostDiscountPct : 0;
  if (discount <= 0) return base;
  const mult = 100 - discount;
  const scale = (v: number): number => (v > 0 ? Math.max(1, Math.floor((v * mult) / 100)) : 0);
  return {
    timber: scale(base.timber),
    iron: scale(base.iron),
    stone: scale(base.stone),
    silver: scale(base.silver)
  };
}

export function getEffectiveSiegeEquipmentMaxCount(
  equipment: SiegeEquipmentKind,
  faction?: FactionState
): number {
  const extra = faction ? computeFactionSiegeBonuses(faction).extraEquipmentCap : 0;
  return SIEGE_EQUIPMENT_SPECS[equipment].maxCount + extra;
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
  const maxCount = getEffectiveSiegeEquipmentMaxCount(equipment, faction);
  const current = equipment === "RAM" ? siege.rams : siege.towers;
  if (current >= maxCount) {
    throw new Error(`Maximum ${spec.label} count (${maxCount}) already built`);
  }
  const cost = computeEffectiveSiegeEquipmentCost(equipment, faction);
  if (!canAfford(faction.treasury, cost)) {
    throw new Error(`Insufficient resources to build ${spec.label}`);
  }

  return {
    faction: {
      ...faction,
      treasury: {
        timber: faction.treasury.timber - cost.timber,
        iron: faction.treasury.iron - cost.iron,
        stone: faction.treasury.stone - cost.stone,
        silver: faction.treasury.silver - cost.silver
      }
    },
    siege: {
      ...siege,
      rams: equipment === "RAM" ? siege.rams + 1 : siege.rams,
      towers: equipment === "TOWER" ? siege.towers + 1 : siege.towers
    }
  };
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

function assertUniqueRegimentId(id: string, usedIds: Set<string>): string {
  if (usedIds.has(id)) {
    throw new Error(`Duplicate combat regiment id detected: ${id}`);
  }
  usedIds.add(id);
  return id;
}

export function computeIntrinsicGarrisonBase(settlement: Settlement): number {
  const cap = computeSettlementCapacity(settlement);
  return Math.max(20, Math.floor(cap.garrisonCap / 2));
}

interface GarrisonPlan {
  readonly stationed: readonly CombatRegimentInput[];
  readonly intrinsic: readonly CombatRegimentInput[];
}

function collectSiegeGarrisonPlan(
  settlement: Settlement,
  warbands: readonly Warband[],
  order: GroupOrder,
  usedIds: Set<string>
): GarrisonPlan {
  const stationed: CombatRegimentInput[] = [];
  const intrinsic: CombatRegimentInput[] = [];

  const stationedWarbands = warbands.filter(
    (w) =>
      w.factionId === settlement.factionId &&
      !w.embarked &&
      w.coord.q === settlement.coord.q &&
      w.coord.r === settlement.coord.r
  );

  for (const wb of stationedWarbands) {
    let idx = 0;
    for (const r of wb.regiments) {
      if (r.count <= 0) continue;
      if (stationed.length >= MAX_COMBAT_REGIMENTS_PER_SIDE) break;
      const bonuses = computeLordCombatBonuses(wb.commander, r.kind, idx === 0, r.xp);
      idx += 1;
      stationed.push({
        id: assertUniqueRegimentId(r.id, usedIds),
        kind: r.kind,
        count: Math.min(r.count, r.maxCount),
        maxCount: r.maxCount,
        xp: r.xp,
        gearTier: r.gearTier,
        order,
        ...bonuses
      });
    }
  }

  let levyRemaining = Math.max(
    0,
    computeIntrinsicGarrisonBase(settlement) - settlement.garrisonCasualties
  );
  let levyIndex = 1;
  while (levyRemaining > 0 && stationed.length + intrinsic.length < MAX_COMBAT_REGIMENTS_PER_SIDE) {
    const kind = levyIndex % 2 === 1 ? "SPEARMEN" : "ARCHERS";
    const maxPerReg = kind === "SPEARMEN" ? 80 : 60;
    const count = Math.min(levyRemaining, maxPerReg);
    intrinsic.push({
      id: assertUniqueRegimentId(`${settlement.id}::garrison-${levyIndex}`, usedIds),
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

  return { stationed, intrinsic };
}

function collectSiegeDefenderRegiments(
  state: GameState,
  settlement: Settlement,
  order: GroupOrder,
  usedIds: Set<string>
): CombatRegimentInput[] {
  const plan = collectSiegeGarrisonPlan(settlement, state.warbands, order, usedIds);
  return [...plan.stationed, ...plan.intrinsic];
}

function hasSettlementDefenders(settlement: Settlement, warbands: readonly Warband[]): boolean {
  const plan = collectSiegeGarrisonPlan(settlement, warbands, "HOLD", new Set<string>());
  return plan.stationed.length + plan.intrinsic.length > 0;
}

export function hasSiegeDefenders(state: GameState, siege: SiegeState): boolean {
  const settlement = state.settlements.find((s) => s.id === siege.settlementId);
  if (!settlement) return false;
  return hasSettlementDefenders(settlement, state.warbands);
}

export function previewSiegeAssaultOutcome(
  state: GameState,
  map: HexMap,
  factionId: FactionId,
  siegeId: string,
  result: LandBattleResult,
  isSallyOut: boolean
): { readonly captured: boolean; readonly liftedSiegeIds: ReadonlySet<string> } {
  const settlements = [...state.settlements];
  const sieges = [...state.sieges];
  const settlementId = sieges.find((sg) => sg.id === siegeId)?.settlementId;
  const owner = settlements.find((s) => s.id === settlementId)?.factionId;
  applySiegeAssaultOutcome(state.turn, settlements, [...state.warbands], sieges, map, factionId, siegeId, result, isSallyOut, []);
  return {
    captured: settlements.find((s) => s.id === settlementId)?.factionId !== owner,
    liftedSiegeIds: new Set(state.sieges.filter((sg) => !sieges.some((left) => left.id === sg.id)).map((sg) => sg.id))
  };
}

export function previewWarbandBattleOutcome(
  state: GameState,
  map: HexMap,
  factionId: FactionId,
  attackerWarbandId: string,
  defenderWarbandId: string,
  result: LandBattleResult
): ReadonlySet<string> {
  const sieges = [...state.sieges];
  applyWarbandBattleOutcome(state.turn, state.settlements, [...state.warbands], sieges, map, factionId, attackerWarbandId, defenderWarbandId, result, []);
  return new Set(state.sieges.filter((sg) => !sieges.some((left) => left.id === sg.id)).map((sg) => sg.id));
}

export function buildSiegeAssaultInput(
  state: GameState,
  siege: SiegeState,
  map: HexMap,
  attackerDoctrine: BattleDoctrine,
  defenderDoctrine: BattleDoctrine,
  attackerOrder?: GroupOrder
): LandBattleInput {
  const besieger = state.warbands.find((w) => w.id === siege.besiegerWarbandId);
  const settlement = state.settlements.find((s) => s.id === siege.settlementId);
  if (!besieger || !settlement) {
    throw new Error(`Invalid siege references for ${siege.id}`);
  }
  if (settlement.lastAssaultedTurn === state.turn) {
    throw new Error(`Settlement ${settlement.name} has already been assaulted this turn`);
  }
  if (besieger.fieldDrill) {
    throw new Error(`Cannot assault with ${besieger.name} while Field Drill is active`);
  }
  if (besieger.remainingMp <= 0) {
    throw new Error(`Besieger warband ${besieger.name} has no remaining MP to launch an assault`);
  }

  const defenderFaction = state.factions.find((f) => f.id === settlement.factionId);
  const besiegerFaction = state.factions.find((f) => f.id === siege.besiegerFactionId);
  const cap = computeSettlementCapacity(settlement, defenderFaction);
  const siegeCraftBonus = besiegerFaction ? computeFactionSiegeRamBonus(besiegerFaction) : 0;
  const equipmentReduction =
    siege.rams * (SIEGE_EQUIPMENT_SPECS.RAM.fortReductionPct + siegeCraftBonus) +
    siege.towers * (SIEGE_EQUIPMENT_SPECS.TOWER.fortReductionPct + siegeCraftBonus);
  const gateSabotagePenalty =
    state.turn < settlement.gateSabotagedUntilTurn ? GATE_SABOTAGE_FORT_PENALTY_PCT : 0;
  const lordFortReduction = computeLordFortReductionPct(besieger.commander);
  const effectiveFortPct = Math.max(
    0,
    cap.defenseBonusPct - equipmentReduction - gateSabotagePenalty - lordFortReduction
  );

  const rationSpec = RATIONING_SPECS[siege.rationing];
  const starvationExtra = settlement.food <= 0 ? 15 : 0;
  const rationPenaltyPct = Math.min(70, rationSpec.garrisonCombatPenaltyPct + starvationExtra);

  const usedIds = new Set<string>();
  const attackers: CombatRegimentInput[] = [];
  let atkIdx = 0;
  for (const r of besieger.regiments) {
    if (r.count <= 0) continue;
    if (attackers.length >= MAX_COMBAT_REGIMENTS_PER_SIDE) break;
    const bonuses = computeLordCombatBonuses(besieger.commander, r.kind, atkIdx === 0, r.xp);
    atkIdx += 1;
    attackers.push({
      id: assertUniqueRegimentId(r.id, usedIds),
      kind: r.kind,
      count: Math.min(r.count, r.maxCount),
      maxCount: r.maxCount,
      xp: r.xp,
      gearTier: r.gearTier,
      order: "HOLD",
      ...bonuses
    });
  }
  if (attackers.length === 0) {
    throw new Error(`Besieger warband ${besieger.name} has no active regiments remaining`);
  }

  const defenders = collectSiegeDefenderRegiments(state, settlement, "HOLD", usedIds);
  if (defenders.length === 0) {
    throw new Error(`Settlement ${settlement.name} has no active defenders remaining`);
  }

  const atkTile = map.getTile(besieger.coord);
  const defTile = map.getTile(settlement.coord);
  const riverCrossing = hasRiverBetween(map, besieger.coord, settlement.coord);
  const attackerTerrain: CombatTerrainKind | undefined =
    atkTile && atkTile.terrain !== "DEEP_SEA" ? atkTile.terrain : undefined;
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
    riverCrossing,
    fortificationPct: effectiveFortPct,
    defenderRationPenaltyPct: rationPenaltyPct,
    attackerDoctrine,
    defenderDoctrine,
    attackers: withDefaultOrders(attackers, attackerOrder),
    defenders,
    ...(attackerTerrain ? { attackerTerrain } : {}),
    hasRoad: Boolean(atkTile?.hasRoad || defTile?.hasRoad),
    riverBehindDefender: !riverCrossing && Boolean(defTile?.riverEdges)
  };
}

export function buildSiegeSallyOutInput(
  state: GameState,
  siege: SiegeState,
  map: HexMap,
  sallyDoctrine: BattleDoctrine,
  besiegerDoctrine: BattleDoctrine,
  sallyOrder?: GroupOrder
): LandBattleInput {
  const besieger = state.warbands.find((w) => w.id === siege.besiegerWarbandId);
  const settlement = state.settlements.find((s) => s.id === siege.settlementId);
  if (!besieger || !settlement) {
    throw new Error(`Invalid siege references for ${siege.id}`);
  }
  if (settlement.lastSalliedTurn === state.turn) {
    throw new Error(`Garrison of ${settlement.name} has already sallied out this turn`);
  }
  const blockedGarrison = state.warbands.find(
    (w) =>
      w.factionId === settlement.factionId &&
      !w.embarked &&
      w.coord.q === settlement.coord.q &&
      w.coord.r === settlement.coord.r &&
      !WARBAND_STANCE_SPECS[getWarbandStance(w)].canAttack
  );
  if (blockedGarrison) {
    const st = getWarbandStance(blockedGarrison);
    throw new Error(
      st === "FIELD_DRILL"
        ? `Cannot sally out with ${blockedGarrison.name} while Field Drill is active`
        : `Cannot sally out with ${blockedGarrison.name} in ${WARBAND_STANCE_SPECS[st].label} stance`
    );
  }

  const usedIds = new Set<string>();
  const attackers = collectSiegeDefenderRegiments(state, settlement, "HOLD", usedIds);
  if (attackers.length === 0) {
    throw new Error(`Settlement ${settlement.name} has no active garrison to sally out`);
  }

  const defenders: CombatRegimentInput[] = [];
  let defIdx = 0;
  for (const r of besieger.regiments) {
    if (r.count <= 0) continue;
    if (defenders.length >= MAX_COMBAT_REGIMENTS_PER_SIDE) break;
    const bonuses = computeLordCombatBonuses(besieger.commander, r.kind, defIdx === 0, r.xp);
    defIdx += 1;
    defenders.push({
      id: assertUniqueRegimentId(r.id, usedIds),
      kind: r.kind,
      count: Math.min(r.count, r.maxCount),
      maxCount: r.maxCount,
      xp: r.xp,
      gearTier: r.gearTier,
      order: "HOLD",
      ...bonuses
    });
  }
  if (defenders.length === 0) {
    throw new Error(`Besieger warband ${besieger.name} has no active regiments remaining`);
  }

  const settleTile = map.getTile(settlement.coord);
  const besiegerTile = map.getTile(besieger.coord);
  const terrain: CombatTerrainKind =
    besiegerTile && besiegerTile.terrain !== "DEEP_SEA" ? besiegerTile.terrain : "FARMLAND";
  const riverCrossing = hasRiverBetween(map, settlement.coord, besieger.coord);
  const attackerTerrain: CombatTerrainKind | undefined =
    settleTile && settleTile.terrain !== "DEEP_SEA" ? settleTile.terrain : undefined;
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
    riverCrossing,
    fortificationPct: 0,
    defenderRationPenaltyPct: 0,
    attackerDoctrine: sallyDoctrine,
    defenderDoctrine: besiegerDoctrine,
    attackers: withDefaultOrders(attackers, sallyOrder),
    defenders,
    ...(attackerTerrain ? { attackerTerrain } : {}),
    hasRoad: Boolean(settleTile?.hasRoad || besiegerTile?.hasRoad),
    riverBehindDefender: !riverCrossing && Boolean(besiegerTile?.riverEdges)
  };
}

export function buildWarbandBattleInput(
  state: GameState,
  attackerWarbandId: string,
  defenderWarbandId: string,
  map: HexMap
): LandBattleInput {
  const attacker = state.warbands.find((w) => w.id === attackerWarbandId);
  const defender = state.warbands.find((w) => w.id === defenderWarbandId);
  if (!attacker || !defender) {
    throw new Error(`Invalid warband IDs in battle: ${attackerWarbandId} vs ${defenderWarbandId}`);
  }
  const atkStance = getWarbandStance(attacker);
  if (!WARBAND_STANCE_SPECS[atkStance].canAttack) {
    throw new Error(
      atkStance === "FIELD_DRILL"
        ? `Cannot attack with ${attacker.name} while Field Drill is active`
        : `${attacker.name} cannot attack in ${WARBAND_STANCE_SPECS[atkStance].label} stance`
    );
  }
  const defStance = getWarbandStance(defender);
  const usedIds = new Set<string>();
  const toCombat = (warband: Warband, order: GroupOrder): CombatRegimentInput[] =>
    warband.regiments
      .filter((r) => r.count > 0)
      .slice(0, MAX_COMBAT_REGIMENTS_PER_SIDE)
      .map((r, idx) => ({
        id: assertUniqueRegimentId(r.id, usedIds),
        kind: r.kind,
        count: Math.min(r.count, r.maxCount),
        maxCount: r.maxCount,
        xp: r.xp,
        gearTier: r.gearTier,
        order,
        ...computeLordCombatBonuses(warband.commander, r.kind, idx === 0, r.xp)
      }));
  const attackerTile = map.getTile(attacker.coord);
  const defenderTile = map.getTile(defender.coord);
  const ambushFromStance = atkStance === "AMBUSH" && defStance !== "ENCAMP";
  const riverCrossing = hasRiverBetween(map, attacker.coord, defender.coord);
  const attackerTerrain: CombatTerrainKind | undefined =
    attackerTile && attackerTile.terrain !== "DEEP_SEA" ? attackerTile.terrain : undefined;
  return {
    seed:
      ((state.seed >>> 0) ^
        Math.imul(state.turn >>> 0, 2654435761) ^
        hashString32(`field:${attacker.id}:${defender.id}`)) >>>
      0,
    terrain:
      defenderTile && defenderTile.terrain !== "DEEP_SEA" ? defenderTile.terrain : "FARMLAND",
    season: state.season,
    attackerElevation: attackerTile?.elevation ?? 1,
    defenderElevation: defenderTile?.elevation ?? 1,
    riverCrossing,
    fortificationPct: defStance === "ENCAMP" ? 15 : 0,
    defenderRationPenaltyPct: 0,
    attackerDoctrine: ambushFromStance ? "FOREST_AMBUSH" : "SHIELD_WALL",
    defenderDoctrine: "SHIELD_WALL",
    attackers: withDefaultOrders(toCombat(attacker, "HOLD")),
    defenders: toCombat(defender, "HOLD"),
    defenderExhausted: defStance === "FORCED_MARCH",
    attackerAmbushStance: ambushFromStance,
    ...(attackerTerrain ? { attackerTerrain } : {}),
    hasRoad: Boolean(attackerTile?.hasRoad || defenderTile?.hasRoad),
    riverBehindDefender: !riverCrossing && Boolean(defenderTile?.riverEdges)
  };
}

function validateOutcomeSide(
  sideLabel: "attackers" | "defenders",
  outcomes: readonly RegimentOutcome[],
  expected: readonly { readonly id: string; readonly count: number }[],
  globalSeenIds: Set<string>
): Map<string, RegimentOutcome> {
  if (!Array.isArray(outcomes)) {
    throw new Error(`Invalid battle result: ${sideLabel} must be an array`);
  }
  const expectedById = new Map<string, number>();
  for (const exp of expected) {
    expectedById.set(exp.id, exp.count);
  }
  const outcomeById = new Map<string, RegimentOutcome>();
  for (const entry of outcomes) {
    if (!entry || typeof entry !== "object") {
      throw new Error(`Invalid ${sideLabel} outcome entry`);
    }
    if (typeof entry.id !== "string" || entry.id.length === 0) {
      throw new Error(`Invalid regiment id in ${sideLabel} outcome`);
    }
    if (globalSeenIds.has(entry.id)) {
      throw new Error(`Duplicate regiment id '${entry.id}' in battle result`);
    }
    globalSeenIds.add(entry.id);

    const startingCount = expectedById.get(entry.id);
    if (startingCount === undefined) {
      throw new Error(`Unexpected regiment id '${entry.id}' in ${sideLabel} outcomes`);
    }
    if (!Number.isSafeInteger(entry.remainingCount) || entry.remainingCount < 0) {
      throw new Error(
        `Invalid remainingCount (${String(entry.remainingCount)}) for regiment '${entry.id}'`
      );
    }
    if (entry.remainingCount > startingCount) {
      throw new Error(
        `Regiment '${entry.id}' remainingCount (${entry.remainingCount}) exceeds starting count (${startingCount})`
      );
    }
    if (
      !Number.isSafeInteger(entry.xpGained) ||
      entry.xpGained < 0 ||
      entry.xpGained > MAX_REGIMENT_XP
    ) {
      throw new Error(`Invalid xpGained (${String(entry.xpGained)}) for regiment '${entry.id}'`);
    }
    outcomeById.set(entry.id, entry);
  }

  for (const exp of expected) {
    if (!outcomeById.has(exp.id)) {
      throw new Error(`Missing battle outcome for ${sideLabel} regiment '${exp.id}'`);
    }
  }

  return outcomeById;
}

function validateLandBattleResult(
  result: LandBattleResult,
  expectedAttackers: readonly { readonly id: string; readonly count: number }[],
  expectedDefenders: readonly { readonly id: string; readonly count: number }[]
): {
  readonly attackerOutcomes: ReadonlyMap<string, RegimentOutcome>;
  readonly defenderOutcomes: ReadonlyMap<string, RegimentOutcome>;
} {
  if (!result || typeof result !== "object") {
    throw new Error("Invalid battle result payload");
  }
  if (result.winner !== "ATTACKER" && result.winner !== "DEFENDER" && result.winner !== "DRAW") {
    throw new Error(`Invalid battle result winner: ${String(result.winner)}`);
  }
  const globalSeenIds = new Set<string>();
  const attackerOutcomes = validateOutcomeSide(
    "attackers",
    result.attackers,
    expectedAttackers,
    globalSeenIds
  );
  const defenderOutcomes = validateOutcomeSide(
    "defenders",
    result.defenders,
    expectedDefenders,
    globalSeenIds
  );

  let attackerSurvivors = 0;
  for (const out of attackerOutcomes.values()) {
    attackerSurvivors += out.remainingCount;
  }
  let defenderSurvivors = 0;
  for (const out of defenderOutcomes.values()) {
    defenderSurvivors += out.remainingCount;
  }
  if (result.winner === "ATTACKER" && attackerSurvivors <= 0) {
    throw new Error("Invalid battle result: ATTACKER cannot win with 0 surviving troops");
  }
  if (result.winner === "DEFENDER" && defenderSurvivors <= 0) {
    throw new Error("Invalid battle result: DEFENDER cannot win with 0 surviving troops");
  }

  return { attackerOutcomes, defenderOutcomes };
}

function applyOutcomesToWarband(
  wb: Warband,
  outcomeById: ReadonlyMap<string, RegimentOutcome>,
  consumeRemainingMp = false,
  wbFaction?: FactionState,
  season: Season = "Spring",
  lordXpAward = 0,
  turn?: number,
  events?: TurnEvent[]
): Warband | null {
  const battleXpBonusPct = computeLordBattleXpBonusPct(wb.commander);
  const updatedRegs: Regiment[] = [];
  for (const reg of wb.regiments) {
    const out = outcomeById.get(reg.id);
    if (!out) {
      if (reg.count > 0) updatedRegs.push(reg);
      continue;
    }
    if (out.remainingCount <= 0) continue;
    const nextCount = Math.min(reg.count, reg.maxCount, out.remainingCount);
    if (nextCount <= 0) continue;
    const factionXpBonusPct = wbFaction ? computeFactionPostBattleXpBonusPct(wbFaction) : 0;
    const totalXpBonusPct = battleXpBonusPct + factionXpBonusPct;
    const scaledXp =
      totalXpBonusPct > 0
        ? Math.floor((out.xpGained * (100 + totalXpBonusPct)) / 100)
        : out.xpGained;
    const nextXp = Math.min(MAX_REGIMENT_XP, reg.xp + scaledXp);
    const nextPeakRank = Math.max(reg.peakRank, getRegimentRank(nextXp)) as RegimentRank;
    updatedRegs.push({
      ...reg,
      count: nextCount,
      xp: nextXp,
      turnsSinceCombat: 0,
      peakRank: nextPeakRank
    });
  }
  if (updatedRegs.length === 0) {
    return null;
  }
  let nextCommander = wb.commander;
  if (nextCommander && lordXpAward > 0) {
    const awarded = awardLordXp(nextCommander, lordXpAward);
    nextCommander = awarded.lord;
    if (awarded.levelsGained > 0 && events && turn !== undefined) {
      events.push({
        turn,
        kind: "LORD_LEVELED_UP",
        factionId: wb.factionId,
        message: `${nextCommander.name} reached Level ${nextCommander.level} (+${awarded.levelsGained} skill ${awarded.levelsGained === 1 ? "point" : "points"})`
      });
    }
  }
  const factionBonusMp = wbFaction ? computeFactionWarbandMpBonus(wbFaction, wb.embarked) : 0;
  const maxMp = computeWarbandMaxMp(updatedRegs, nextCommander, factionBonusMp);
  const seasonalMaxMp = computeSeasonalWarbandMaxMp({ maxMp }, season, wbFaction);
  return {
    ...wb,
    ...(nextCommander ? { commander: nextCommander } : {}),
    regiments: updatedRegs,
    maxMp,
    remainingMp: consumeRemainingMp ? 0 : Math.min(wb.remainingMp, seasonalMaxMp)
  };
}

function transferSettlementOwnership(
  settlement: Settlement,
  victorFactionId: FactionId,
  allSettlements: readonly Settlement[],
  mode: "storm" | "starve",
  victorFaction?: FactionState
): Settlement {
  const victorHasCapital = allSettlements.some(
    (other) => other.id !== settlement.id && other.factionId === victorFactionId && other.isCapital
  );
  const nextIsCapital = victorHasCapital ? false : settlement.isCapital;
  const maxSlots = computeSettlementCapacity(
    { ...settlement, isCapital: nextIsCapital },
    victorFaction
  ).maxSlots;
  const faithSanitized = victorFaction
    ? settlement.buildings.flatMap((b) => {
        if (!canBuildFaithBuilding(victorFaction.religion, b.kind, 1).allowed) {
          return [];
        }
        if (b.tier > 1 && !canBuildFaithBuilding(victorFaction.religion, b.kind, b.tier).allowed) {
          return [{ ...b, tier: 1 }];
        }
        return [b];
      })
    : settlement.buildings;
  const trimmedBuildings =
    faithSanitized.length > maxSlots
      ? faithSanitized.slice(0, maxSlots)
      : faithSanitized;
  const nextBuildings = degradeBuildingMasteryOnPillage(trimmedBuildings, mode === "storm");

  return {
    ...settlement,
    factionId: victorFactionId,
    isCapital: nextIsCapital,
    buildings: nextBuildings,
    constructions: [],
    recruitments: [],
    food: mode === "starve" ? 0 : settlement.food,
    cohesion: mode === "starve" ? 25 : Math.max(25, Math.floor(settlement.cohesion / 2)),
    garrisonCasualties: 0,
    lastAssaultedTurn: 0,
    lastSalliedTurn: 0,
    lastPillagedTurn: 0,
    gateSabotagedUntilTurn: 0
  };
}

function addFactionRenown(
  factions: Map<FactionId, FactionState> | undefined,
  factionId: FactionId,
  delta: number
): void {
  if (!factions || delta === 0) return;
  const faction = factions.get(factionId);
  if (!faction) return;
  const nextRenown = faction.renown + delta;
  if (!Number.isSafeInteger(nextRenown)) {
    throw new RangeError(`renown overflow for faction ${factionId}: ${faction.renown} + ${delta}`);
  }
  factions.set(factionId, {
    ...faction,
    renown: nextRenown
  });
}

function awardCaptureRenown(
  factions: Map<FactionId, FactionState> | undefined,
  victorFactionId: FactionId
): void {
  if (!factions) return;
  const victor = factions.get(victorFactionId);
  if (!victor) return;
  const delta = 10 + computeFactionCaptureRenownBonus(victor);
  addFactionRenown(factions, victorFactionId, delta);
  const updated = factions.get(victorFactionId);
  if (updated) {
    factions.set(victorFactionId, {
      ...updated,
      religion: {
        ...updated.religion,
        foreignContactCount: assertSafeInt(
          updated.religion.foreignContactCount + 1,
          "foreignContactCount"
        )
      }
    });
  }
}

function awardCombatRenown(
  factions: Map<FactionId, FactionState> | undefined,
  attackerFactionId: FactionId,
  defenderFactionId: FactionId,
  winner: LandBattleResult["winner"]
): void {
  if (!factions) return;
  const scale = (factionId: FactionId, base: number): number => {
    const f = factions.get(factionId);
    const bonusPct = f ? computeFactionCombatRenownBonusPct(f) : 0;
    return bonusPct > 0
      ? Math.max(base + 1, Math.floor((base * (100 + bonusPct)) / 100))
      : base;
  };
  if (winner === "ATTACKER") {
    addFactionRenown(factions, attackerFactionId, scale(attackerFactionId, 8));
  } else if (winner === "DEFENDER") {
    addFactionRenown(factions, defenderFactionId, scale(defenderFactionId, 8));
  } else {
    addFactionRenown(factions, attackerFactionId, scale(attackerFactionId, 4));
    addFactionRenown(factions, defenderFactionId, scale(defenderFactionId, 4));
  }
}

function findRetreatTile(
  map: HexMap | null,
  from: AxialCoord,
  warbands: readonly Warband[],
  settlements: readonly Settlement[],
  warbandFactionId: FactionId
): AxialCoord | null {
  if (!map) return null;
  const idx = map.getTileIndex(from.q, from.r);
  if (idx === -1) return null;
  for (let d = 0; d < 6; d++) {
    const nIdx = map.getNeighborIndex(idx, d as HexDirection);
    if (nIdx === -1) continue;
    const tile = map.tiles[nIdx]!;
    if (!isLandPassable(tile)) continue;
    const occupiedByWarband = warbands.some((w) => w.coord.q === tile.q && w.coord.r === tile.r);
    if (occupiedByWarband) continue;
    const occupiedByHostileSettlement = settlements.some(
      (s) => s.factionId !== warbandFactionId && s.coord.q === tile.q && s.coord.r === tile.r
    );
    if (!occupiedByHostileSettlement) {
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
  events: TurnEvent[],
  factions?: Map<FactionId, FactionState>,
  season: Season = "Spring"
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
  const originalOwnerFactionId = settlement.factionId;
  const besieger = warbands.find((w) => w.id === siege.besiegerWarbandId);
  if (!besieger) {
    throw new Error(`Besieger warband ${siege.besiegerWarbandId} not found for siege ${siegeId}`);
  }
  if (isSallyOut) {
    if (settlement.factionId !== factionId) {
      throw new Error(`Faction ${factionId} does not own besieged settlement ${settlement.id}`);
    }
    if (settlement.lastSalliedTurn === turn) {
      throw new Error(`Garrison of ${settlement.name} has already sallied out this turn`);
    }
    const blockedGarrison = warbands.find(
      (w) =>
        w.factionId === settlement.factionId &&
        !w.embarked &&
        w.coord.q === settlement.coord.q &&
        w.coord.r === settlement.coord.r &&
        !WARBAND_STANCE_SPECS[getWarbandStance(w)].canAttack
    );
    if (blockedGarrison) {
      const st = getWarbandStance(blockedGarrison);
      throw new Error(
        st === "FIELD_DRILL"
          ? `Cannot sally out with ${blockedGarrison.name} while Field Drill is active`
          : `Cannot sally out with ${blockedGarrison.name} in ${WARBAND_STANCE_SPECS[st].label} stance`
      );
    }
  } else {
    if (siege.besiegerFactionId !== factionId) {
      throw new Error(`Faction ${factionId} does not control siege ${siegeId}`);
    }
    if (besieger.fieldDrill) {
      throw new Error(`Cannot assault with ${besieger.name} while Field Drill is active`);
    }
    if (settlement.lastAssaultedTurn === turn) {
      throw new Error(`Settlement ${settlement.name} has already been assaulted this turn`);
    }
    if (besieger.remainingMp <= 0) {
      throw new Error(`Besieger warband ${besieger.name} has no remaining MP to launch an assault`);
    }
  }

  const usedIds = new Set<string>();
  const besiegerExpected: { readonly id: string; readonly count: number }[] = [];
  for (const r of besieger.regiments) {
    if (r.count <= 0) continue;
    if (besiegerExpected.length >= MAX_COMBAT_REGIMENTS_PER_SIDE) break;
    besiegerExpected.push({
      id: assertUniqueRegimentId(r.id, usedIds),
      count: Math.min(r.count, r.maxCount)
    });
  }
  if (besiegerExpected.length === 0) {
    throw new Error(`Besieger warband ${besieger.name} has no active regiments remaining`);
  }

  const garrisonPlan = collectSiegeGarrisonPlan(settlement, warbands, "HOLD", usedIds);
  const garrisonExpected = [
    ...garrisonPlan.stationed.map((r) => ({ id: r.id, count: r.count })),
    ...garrisonPlan.intrinsic.map((r) => ({ id: r.id, count: r.count }))
  ];
  if (isSallyOut && garrisonExpected.length === 0) {
    throw new Error(`Settlement ${settlement.name} has no active garrison to sally out`);
  }

  const expectedAttackers = isSallyOut ? garrisonExpected : besiegerExpected;
  const expectedDefenders = isSallyOut ? besiegerExpected : garrisonExpected;
  const { attackerOutcomes, defenderOutcomes } = validateLandBattleResult(
    result,
    expectedAttackers,
    expectedDefenders
  );

  const besiegerOutcomes = isSallyOut ? defenderOutcomes : attackerOutcomes;
  const garrisonOutcomes = isSallyOut ? attackerOutcomes : defenderOutcomes;

  let intrinsicLossDelta = 0;
  for (const levy of garrisonPlan.intrinsic) {
    const out = garrisonOutcomes.get(levy.id)!;
    intrinsicLossDelta += Math.max(0, levy.count - out.remainingCount);
  }
  const maxIntrinsicLevy = computeIntrinsicGarrisonBase(settlement);
  const nextGarrisonCasualties = Math.min(
    maxIntrinsicLevy,
    settlement.garrisonCasualties + intrinsicLossDelta
  );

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
    const besiegerWon = isSallyOut ? result.winner === "DEFENDER" : result.winner === "ATTACKER";
    const garrisonWon = isSallyOut ? result.winner === "ATTACKER" : result.winner === "DEFENDER";
    const updated = isBesieger
      ? applyOutcomesToWarband(
          wb,
          besiegerOutcomes,
          !isSallyOut,
          factions?.get(wb.factionId),
          season,
          besiegerWon
            ? LORD_XP_AWARDS.BATTLE_WIN + (!isSallyOut ? LORD_XP_AWARDS.SETTLEMENT_CAPTURE : 0)
            : LORD_XP_AWARDS.BATTLE_LOSS_OR_DRAW,
          turn,
          events
        )
      : applyOutcomesToWarband(
          wb,
          garrisonOutcomes,
          false,
          factions?.get(wb.factionId),
          season,
          garrisonWon ? LORD_XP_AWARDS.BATTLE_WIN : LORD_XP_AWARDS.BATTLE_LOSS_OR_DRAW,
          turn,
          events
        );
    if (updated) {
      nextWarbands.push(updated);
    }
  }
  warbands.length = 0;
  warbands.push(...nextWarbands);

  let ownershipChanged = false;
  const besiegerAfter = warbands.find((w) => w.id === siege.besiegerWarbandId) ?? null;
  const besiegerAlive =
    besiegerAfter !== null && besiegerAfter.regiments.some((r) => r.count > 0);
  const hasStationedDefenderAfter = warbands.some(
    (wb) =>
      wb.factionId === settlement.factionId &&
      !wb.embarked &&
      wb.coord.q === settlement.coord.q &&
      wb.coord.r === settlement.coord.r &&
      wb.regiments.some((r) => r.count > 0)
  );
  const remainingIntrinsicAfter = Math.max(0, maxIntrinsicLevy - nextGarrisonCasualties);
  const garrisonAliveAfter = hasStationedDefenderAfter || remainingIntrinsicAfter > 0;
  const besiegerName = factions?.get(siege.besiegerFactionId)?.name ?? siege.besiegerFactionId;

  const updatedSettlementAfterCombat: Settlement = {
    ...settlement,
    garrisonCasualties: nextGarrisonCasualties,
    lastAssaultedTurn: isSallyOut ? settlement.lastAssaultedTurn : turn,
    lastSalliedTurn: isSallyOut ? turn : settlement.lastSalliedTurn
  };

  if (garrisonExpected.length > 0) {
    const attackerFactionId = isSallyOut ? originalOwnerFactionId : siege.besiegerFactionId;
    const defenderFactionId = isSallyOut ? siege.besiegerFactionId : originalOwnerFactionId;
    awardCombatRenown(factions, attackerFactionId, defenderFactionId, result.winner);
  }

  if (besiegerAlive && ((!isSallyOut && result.winner === "ATTACKER") || !garrisonAliveAfter)) {
    settlements[sIdx] = transferSettlementOwnership(
      settlement,
      siege.besiegerFactionId,
      settlements,
      "storm",
      factions?.get(siege.besiegerFactionId)
    );
    awardCaptureRenown(factions, siege.besiegerFactionId);
    ownershipChanged = true;

    // Displace or eliminate any surviving defeated defender warbands still on the captured hex
    for (let i = warbands.length - 1; i >= 0; i--) {
      const wb = warbands[i]!;
      if (
        wb.factionId !== siege.besiegerFactionId &&
        wb.coord.q === settlement.coord.q &&
        wb.coord.r === settlement.coord.r
      ) {
        const retreat = findRetreatTile(map, settlement.coord, warbands, settlements, wb.factionId);
        if (retreat) {
          warbands[i] = { ...wb, coord: retreat };
        } else {
          warbands.splice(i, 1);
        }
      }
    }

    sieges.splice(siegeIdx, 1);

    // Cancel any recruitment orders invalidated by the settlement ownership change or defender retreat
    for (let i = 0; i < warbands.length; i++) {
      const wb = warbands[i]!;
      if (!wb.recruitments || wb.recruitments.length === 0) continue;
      const wbFaction = factions?.get(wb.factionId);
      if (wbFaction) {
        const cleaned = cancelInvalidWarbandRecruitments(
          wbFaction,
          wb,
          settlements,
          turn,
          sieges,
          events
        );
        factions!.set(wb.factionId, cleaned.faction);
        warbands[i] = cleaned.warband;
      } else {
        const { recruitments: _dropped, ...rest } = wb;
        warbands[i] = rest;
      }
    }

    events.push({
      turn,
      kind: "SETTLEMENT_CAPTURED",
      message:
        !isSallyOut && result.winner === "ATTACKER" && garrisonExpected.length > 0
          ? `${settlement.name} fell to ${besiegerName} by storm!`
          : `Undefended ${settlement.name} fell to ${besiegerName}!`
    });
  } else if (isSallyOut && result.winner === "ATTACKER" && garrisonAliveAfter) {
    settlements[sIdx] = updatedSettlementAfterCombat;
    sieges.splice(siegeIdx, 1);

    // Cancel any recruitment orders invalidated by the settlement ownership change or defender retreat
    for (let i = 0; i < warbands.length; i++) {
      const wb = warbands[i]!;
      if (!wb.recruitments || wb.recruitments.length === 0) continue;
      const wbFaction = factions?.get(wb.factionId);
      if (wbFaction) {
        const cleaned = cancelInvalidWarbandRecruitments(
          wbFaction,
          wb,
          settlements,
          turn,
          sieges,
          events
        );
        factions!.set(wb.factionId, cleaned.faction);
        warbands[i] = cleaned.warband;
      } else {
        const { recruitments: _dropped, ...rest } = wb;
        warbands[i] = rest;
      }
    }

    events.push({
      turn,
      kind: "SIEGE_LIFTED",
      message: `Garrison of ${settlement.name} sallied out and broke the siege!`
    });
  } else if (!besiegerAlive) {
    settlements[sIdx] = updatedSettlementAfterCombat;
    sieges.splice(siegeIdx, 1);

    // Cancel any recruitment orders invalidated by the settlement ownership change or defender retreat
    for (let i = 0; i < warbands.length; i++) {
      const wb = warbands[i]!;
      if (!wb.recruitments || wb.recruitments.length === 0) continue;
      const wbFaction = factions?.get(wb.factionId);
      if (wbFaction) {
        const cleaned = cancelInvalidWarbandRecruitments(
          wbFaction,
          wb,
          settlements,
          turn,
          sieges,
          events
        );
        factions!.set(wb.factionId, cleaned.faction);
        warbands[i] = cleaned.warband;
      } else {
        const { recruitments: _dropped, ...rest } = wb;
        warbands[i] = rest;
      }
    }

    events.push({
      turn,
      kind: "SIEGE_LIFTED",
      message: `Siege of ${settlement.name} ended after the besieging warband was destroyed`
    });
  } else {
    settlements[sIdx] = updatedSettlementAfterCombat;
    events.push({
      turn,
      kind: "BATTLE_RESOLVED",
      message: isSallyOut
        ? `Sally from ${settlement.name} repulsed; siege continues`
        : `Assault on ${settlement.name} repulsed; siege continues`
    });
  }

  // Prune any remaining sieges whose invariants were broken (destroyed/displaced/embarked besieger or captured target)
  for (let i = sieges.length - 1; i >= 0; i--) {
    const sg = sieges[i]!;
    const wb = warbands.find((w) => w.id === sg.besiegerWarbandId);
    const target = settlements.find((s) => s.id === sg.settlementId);
    const wbTile = wb && map ? map.getTile(wb.coord) : undefined;
    if (
      !wb ||
      wb.embarked ||
      !target ||
      target.factionId === sg.besiegerFactionId ||
      hexDistance(wb.coord, target.coord) !== 1 ||
      (map !== null && (!wbTile || !isLandPassable(wbTile)))
    ) {
      sieges.splice(i, 1);
      events.push({
        turn,
        kind: "SIEGE_LIFTED",
        message: `Siege of ${target?.name ?? sg.settlementId} lifted`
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
  events: TurnEvent[],
  factionMap?: Map<FactionId, FactionState>,
  season: Season = "Spring",
  diplomaticRelations?: readonly DiplomaticRelation[]
): void {
  const atk = warbands.find((w) => w.id === attackerWarbandId);
  const def = warbands.find((w) => w.id === defenderWarbandId);
  if (!atk || !def) {
    throw new Error(`Invalid warband IDs in battle: ${attackerWarbandId} vs ${defenderWarbandId}`);
  }
  if (atk.factionId !== factionId) {
    throw new Error(`Faction ${factionId} does not own attacking warband ${attackerWarbandId}`);
  }
  if (atk.fieldDrill) {
    throw new Error(`Cannot attack with ${atk.name} while Field Drill is active`);
  }
  if (getWarbandStance(atk) === "FORCED_MARCH" || getWarbandStance(atk) === "ENCAMP") {
    throw new Error(`Cannot attack with ${atk.name} in its current stance`);
  }
  if (atk.factionId === def.factionId) {
    throw new Error("Cannot resolve battle between friendly warbands");
  }
  if (diplomaticRelations) {
    const treatyBlock = isHostileActionBlockedByTreaty(
      diplomaticRelations,
      factionId,
      def.factionId,
      turn
    );
    if (treatyBlock.blocked) {
      throw new Error(treatyBlock.reason ?? "Cannot engage in battle due to active treaty");
    }
  }
  if (atk.remainingMp <= 0) {
    throw new Error(`Attacking warband ${atk.name} has no remaining MP to initiate battle`);
  }
  if (hexDistance(atk.coord, def.coord) > 1) {
    throw new Error(
      `Warbands ${atk.name} and ${def.name} must be adjacent (distance <= 1) to battle`
    );
  }
  if (atk.embarked !== def.embarked) {
    throw new Error(
      `Warbands ${atk.name} and ${def.name} must share the same domain (both land or both embarked)`
    );
  }

  const usedIds = new Set<string>();
  const expectedAttackers: { readonly id: string; readonly count: number }[] = [];
  for (const r of atk.regiments) {
    if (r.count <= 0) continue;
    if (expectedAttackers.length >= MAX_COMBAT_REGIMENTS_PER_SIDE) break;
    expectedAttackers.push({
      id: assertUniqueRegimentId(r.id, usedIds),
      count: Math.min(r.count, r.maxCount)
    });
  }
  if (expectedAttackers.length === 0) {
    throw new Error(`Attacking warband ${atk.name} has no active regiments remaining`);
  }
  const expectedDefenders: { readonly id: string; readonly count: number }[] = [];
  for (const r of def.regiments) {
    if (r.count <= 0) continue;
    if (expectedDefenders.length >= MAX_COMBAT_REGIMENTS_PER_SIDE) break;
    expectedDefenders.push({
      id: assertUniqueRegimentId(r.id, usedIds),
      count: Math.min(r.count, r.maxCount)
    });
  }
  if (expectedDefenders.length === 0) {
    throw new Error(`Defending warband ${def.name} has no active regiments remaining`);
  }
  const { attackerOutcomes, defenderOutcomes } = validateLandBattleResult(
    result,
    expectedAttackers,
    expectedDefenders
  );

  const nextWarbands: Warband[] = [];
  for (const wb of warbands) {
    if (wb.id !== attackerWarbandId && wb.id !== defenderWarbandId) {
      nextWarbands.push(wb);
      continue;
    }
    const updated =
      wb.id === attackerWarbandId
        ? applyOutcomesToWarband(
            wb,
            attackerOutcomes,
            true,
            factionMap?.get(wb.factionId),
            season,
            result.winner === "ATTACKER"
              ? LORD_XP_AWARDS.BATTLE_WIN
              : LORD_XP_AWARDS.BATTLE_LOSS_OR_DRAW,
            turn,
            events
          )
        : applyOutcomesToWarband(
            wb,
            defenderOutcomes,
            false,
            factionMap?.get(wb.factionId),
            season,
            result.winner === "DEFENDER"
              ? LORD_XP_AWARDS.BATTLE_WIN
              : LORD_XP_AWARDS.BATTLE_LOSS_OR_DRAW,
            turn,
            events
          );
    if (updated) nextWarbands.push(updated);
  }
  warbands.length = 0;
  warbands.push(...nextWarbands);

  awardCombatRenown(factionMap, atk.factionId, def.factionId, result.winner);

  for (let i = sieges.length - 1; i >= 0; i--) {
    const sg = sieges[i]!;
    const besieger = warbands.find((w) => w.id === sg.besiegerWarbandId);
    const target = settlements.find((s) => s.id === sg.settlementId);
    const wbTile = besieger && map ? map.getTile(besieger.coord) : undefined;
    if (
      !besieger ||
      besieger.embarked ||
      !target ||
      target.factionId === sg.besiegerFactionId ||
      hexDistance(besieger.coord, target.coord) !== 1 ||
      (map !== null && (!wbTile || !isLandPassable(wbTile)))
    ) {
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
  monthInSeason: number,
  map: HexMap | null,
  settlements: Settlement[],
  warbands: Warband[],
  sieges: readonly SiegeState[],
  events: TurnEvent[],
  factions?: Map<FactionId, FactionState>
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
    if (sIdx === -1) {
      continue;
    }
    const settlement = nextSettlements[sIdx]!;
    if (!besieger) {
      events.push({
        turn,
        kind: "SIEGE_LIFTED",
        message: `Siege of ${settlement.name} lifted`
      });
      continue;
    }
    if (settlement.factionId === siege.besiegerFactionId) {
      continue;
    }
    const besiegerTile = map ? map.getTile(besieger.coord) : undefined;
    if (
      hexDistance(besieger.coord, settlement.coord) !== 1 ||
      besieger.embarked ||
      (map !== null && (!besiegerTile || !isLandPassable(besiegerTile)))
    ) {
      events.push({
        turn,
        kind: "SIEGE_LIFTED",
        message: `Siege of ${settlement.name} lifted`
      });
      continue;
    }

    const besiegerName = factions?.get(siege.besiegerFactionId)?.name ?? siege.besiegerFactionId;

    // Undefended settlement surrenders immediately on turn resolution
    if (!hasSettlementDefenders(settlement, nextWarbands)) {
      nextSettlements[sIdx] = transferSettlementOwnership(
        settlement,
        siege.besiegerFactionId,
        nextSettlements,
        "storm",
        factions?.get(siege.besiegerFactionId)
      );
      awardCaptureRenown(factions, siege.besiegerFactionId);
      const bIdx = nextWarbands.findIndex((w) => w.id === siege.besiegerWarbandId);
      if (bIdx >= 0 && nextWarbands[bIdx]!.commander) {
        const awarded = awardLordXp(nextWarbands[bIdx]!.commander!, LORD_XP_AWARDS.SETTLEMENT_CAPTURE);
        nextWarbands[bIdx] = { ...nextWarbands[bIdx]!, commander: awarded.lord };
        if (awarded.levelsGained > 0) {
          events.push({
            turn,
            kind: "LORD_LEVELED_UP",
            factionId: siege.besiegerFactionId,
            message: `${awarded.lord.name} reached Level ${awarded.lord.level} (+${awarded.levelsGained} skill ${awarded.levelsGained === 1 ? "point" : "points"})`
          });
        }
      }
      ownershipChanged = true;
      events.push({
        turn,
        kind: "SIEGE_SURRENDER",
        message: `Undefended ${settlement.name} surrendered to ${besiegerName}!`
      });
      continue;
    }

    const coastalBlockaded = map
      ? isSettlementCoastalBlockaded(map, settlement, siege.besiegerFactionId, nextWarbands)
      : siege.coastalBlockaded;

    const drain = seasonalShare(
      computeSiegeFoodDrain(
        settlement,
        siege.rationing,
        coastalBlockaded,
        season,
        factions?.get(settlement.factionId)
      ),
      monthInSeason
    );
    const rationSpec = RATIONING_SPECS[siege.rationing];
    const nextFood = Math.max(0, settlement.food - drain);
    const nextCohesion = Math.max(
      0,
      Math.min(
        100,
        settlement.cohesion +
          seasonalShare(rationSpec.cohesionDeltaPerTurn, monthInSeason) -
          (nextFood === 0 ? seasonalShare(10, monthInSeason) : 0)
      )
    );

    // Starve-out surrender when granary is empty AND cohesion collapses to 0
    if (nextFood === 0 && nextCohesion === 0) {
      nextSettlements[sIdx] = transferSettlementOwnership(
        settlement,
        siege.besiegerFactionId,
        nextSettlements,
        "starve",
        factions?.get(siege.besiegerFactionId)
      );
      awardCaptureRenown(factions, siege.besiegerFactionId);
      const bIdx = nextWarbands.findIndex((w) => w.id === siege.besiegerWarbandId);
      if (bIdx >= 0 && nextWarbands[bIdx]!.commander) {
        const awarded = awardLordXp(nextWarbands[bIdx]!.commander!, LORD_XP_AWARDS.SETTLEMENT_CAPTURE);
        nextWarbands[bIdx] = { ...nextWarbands[bIdx]!, commander: awarded.lord };
        if (awarded.levelsGained > 0) {
          events.push({
            turn,
            kind: "LORD_LEVELED_UP",
            factionId: siege.besiegerFactionId,
            message: `${awarded.lord.name} reached Level ${awarded.lord.level} (+${awarded.levelsGained} skill ${awarded.levelsGained === 1 ? "point" : "points"})`
          });
        }
      }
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
        message: `Starving garrison of ${settlement.name} surrendered to ${besiegerName}!`
      });
      continue;
    }

    nextSettlements[sIdx] = {
      ...settlement,
      food: nextFood,
      cohesion: nextCohesion
    };

    // Apply starvation/ration attrition to any garrison warband inside the besieged settlement
    const attritionBp = seasonalShare(
      (rationSpec.starvationAttritionPct + (nextFood === 0 ? 10 : 0)) * 100,
      monthInSeason
    );
    if (attritionBp > 0) {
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
              const loss = Math.max(1, Math.floor((reg.count * attritionBp) / 10_000));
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

  // Final cleanup pass: prune any siege whose besieger warband was deleted (e.g. by another
  // settlement starving out later in the loop) or whose target changed owner to the besieger.
  const prunedSieges: SiegeState[] = [];
  for (const sg of activeSieges) {
    const besieger = nextWarbands.find((w) => w.id === sg.besiegerWarbandId);
    const target = nextSettlements.find((s) => s.id === sg.settlementId);
    const besiegerTile = besieger && map ? map.getTile(besieger.coord) : undefined;
    if (
      !besieger ||
      !target ||
      target.factionId === sg.besiegerFactionId ||
      besieger.embarked ||
      hexDistance(besieger.coord, target.coord) !== 1 ||
      (map !== null && (!besiegerTile || !isLandPassable(besiegerTile)))
    ) {
      events.push({
        turn,
        kind: "SIEGE_LIFTED",
        message: `Siege of ${target?.name ?? sg.settlementId} lifted`
      });
      continue;
    }
    const coastalBlockaded = map
      ? isSettlementCoastalBlockaded(map, target, sg.besiegerFactionId, nextWarbands)
      : sg.coastalBlockaded;
    prunedSieges.push({
      ...sg,
      coastalBlockaded
    });
  }

  return { settlements: nextSettlements, warbands: nextWarbands, sieges: prunedSieges, ownershipChanged };
}
