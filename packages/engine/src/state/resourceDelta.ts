import type { HexMap } from "../maps/grid.js";
import {
  computeMonthlySettlementYield,
  computeSettlementYield,
  type ResourceBundle
} from "../systems/economy.js";
import { monthInSeasonFor } from "./calendar.js";
import { applyTurnBatch, computeSiegeYieldModifiers } from "./reducer.js";
import type { FactionId, FactionState, GameState } from "./types.js";

export interface ResourceDeltas {
  readonly net: ResourceBundle;
  readonly production: ResourceBundle;
  readonly other: ResourceBundle;
}

const ZERO: ResourceBundle = { timber: 0, iron: 0, stone: 0, silver: 0 };

function subtract(a: ResourceBundle, b: ResourceBundle): ResourceBundle {
  return {
    timber: a.timber - b.timber,
    iron: a.iron - b.iron,
    stone: a.stone - b.stone,
    silver: a.silver - b.silver
  };
}

function computeMonthlyProduction(
  state: GameState,
  faction: FactionState,
  hexMap: HexMap
): ResourceBundle {
  const factionMap = new Map(state.factions.map((f) => [f.id, f]));
  const activeFactionIds = new Set(state.settlements.map((s) => s.factionId));
  const relations = state.diplomaticRelations.filter(
    (r) => activeFactionIds.has(r.factionA) && activeFactionIds.has(r.factionB)
  );
  const siegeModifiers = computeSiegeYieldModifiers(
    state.season,
    hexMap,
    state.sieges,
    state.settlements,
    state.warbands,
    factionMap
  );
  const monthInSeason = monthInSeasonFor(state.monthIndex);
  let production = ZERO;
  for (const settlement of state.settlements) {
    if (settlement.factionId !== faction.id) continue;
    const monthly = computeMonthlySettlementYield(
      computeSettlementYield(
        settlement,
        state.season,
        siegeModifiers.get(settlement.id) ?? null,
        faction,
        relations
      ),
      monthInSeason
    );
    production = {
      timber: production.timber + monthly.timber,
      iron: production.iron + monthly.iron,
      stone: production.stone + monthly.stone,
      silver: production.silver + monthly.silver
    };
  }
  return production;
}

export function computeResourceDeltas(
  state: GameState,
  factionId: FactionId,
  hexMap: HexMap
): ResourceDeltas {
  const before = state.factions.find((f) => f.id === factionId);
  if (!before) return { net: ZERO, production: ZERO, other: ZERO };
  const after = applyTurnBatch(state, { turn: state.turn, commands: [] }, hexMap).state.factions.find(
    (f) => f.id === factionId
  );
  const net = subtract(after?.treasury ?? before.treasury, before.treasury);
  const production = computeMonthlyProduction(state, before, hexMap);
  return { net, production, other: subtract(net, production) };
}
