import { hexDistance, type HexDirection } from "../hex/coords.js";
import type { HexMap } from "../maps/grid.js";
import type {
  BattleDoctrine,
  CombatRegimentInput,
  GroupOrder,
  LandBattleInput
} from "../combat/types.js";
import type { FactionId, FactionState, GameState, Season, TurnEvent } from "../state/types.js";
import {
  canAfford,
  computeSettlementCapacity,
  SEASON_MODIFIERS,
  type ResourceBundle,
  type Settlement
} from "./economy.js";
import type { Warband } from "./warbands.js";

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
  // Unblockaded coastal harbors smuggle partial fish/provisions each turn
  const smugglingRelief = settlement.hasHarbor && !coastalBlockaded ? 10 : 0;
  return Math.max(1, grossDrain - smugglingRelief);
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
  if (hexDistance(warband.coord, settlement.coord) > 1) {
    throw new Error(`Warband ${warband.name} must be adjacent to ${settlement.name} to lay siege`);
  }
  if (state.sieges.some((s) => s.settlementId === settlementId)) {
    throw new Error(`${settlement.name} is already under siege`);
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

  const attackers: CombatRegimentInput[] = besieger.regiments.map((r) => ({
    id: r.id,
    kind: r.kind,
    count: r.count,
    maxCount: r.maxCount,
    xp: r.xp,
    gearTier: 0,
    order: attackerOrder
  }));

  // Combine stationed defender warband (if any) + settlement garrison levy
  const garrisonWarband = state.warbands.find(
    (w) =>
      w.factionId === settlement.factionId &&
      w.coord.q === settlement.coord.q &&
      w.coord.r === settlement.coord.r
  );

  const defenders: CombatRegimentInput[] = garrisonWarband
    ? garrisonWarband.regiments.map((r) => ({
        id: r.id,
        kind: r.kind,
        count: r.count,
        maxCount: r.maxCount,
        xp: r.xp,
        gearTier: 0,
        order: "HOLD"
      }))
    : [
        {
          id: `${settlement.id}-garrison`,
          kind: "SPEARMEN",
          count: Math.max(20, Math.min(80, Math.floor(cap.garrisonCap / 2))),
          maxCount: 80,
          xp: 0,
          gearTier: 0,
          order: "HOLD"
        }
      ];

  const atkTile = map.getTile(besieger.coord);
  const defTile = map.getTile(settlement.coord);

  return {
    seed: (state.seed ^ (state.turn * 2654435761)) >>> 0,
    terrain: "SETTLEMENT",
    season: state.season,
    attackerElevation: atkTile?.elevation ?? 1,
    defenderElevation: defTile?.elevation ?? 1,
    riverCrossing: false,
    fortificationPct: effectiveFortPct,
    defenderRationPenaltyPct: rationPenaltyPct,
    attackerDoctrine,
    defenderDoctrine,
    attackers,
    defenders
  };
}

export function resolveSiegesForTurn(
  turn: number,
  season: Season,
  map: HexMap | null,
  settlements: Settlement[],
  warbands: Warband[],
  sieges: readonly SiegeState[],
  events: TurnEvent[]
): { settlements: Settlement[]; warbands: Warband[]; sieges: SiegeState[] } {
  if (sieges.length === 0) {
    return { settlements, warbands, sieges: [] };
  }

  const nextSettlements = settlements.map((s) => ({ ...s }));
  const nextWarbands = warbands.map((w) => ({ ...w }));
  const activeSieges: SiegeState[] = [];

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
    if (hexDistance(besieger.coord, settlement.coord) > 1 || besieger.embarked) {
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

  return { settlements: nextSettlements, warbands: nextWarbands, sieges: activeSieges };
}
