import { describe, expect, it } from "vitest";
import {
  applyCommand,
  applyTurnBatch,
  computeFeastCost,
  createInitialState,
  FEAST_CONSTANTS,
  HexMap,
  THRALL_CONSTANTS,
  TWIN_FJORDS_MAP,
  type GameState,
  type Settlement
} from "../index.js";

const twinFjords = HexMap.fromDefinition(TWIN_FJORDS_MAP);
const BJORN = "clan-bjorn";

function newState(): GameState {
  return createInitialState(
    {
      seed: 14002,
      mapId: "twin-fjords",
      factions: [
        { id: BJORN, name: "Clan Bjorn", isHuman: true },
        { id: "clan-astrid", name: "Clan Astrid", isHuman: false, botPersonality: "MERCHANT_JARL" }
      ]
    },
    twinFjords
  );
}

function capitalOf(state: GameState): Settlement {
  return state.settlements.find((s) => s.factionId === BJORN && s.isCapital)!;
}

function patchCapital(state: GameState, patch: Partial<Settlement>): GameState {
  const capital = capitalOf(state);
  return {
    ...state,
    settlements: state.settlements.map((s) => (s.id === capital.id ? { ...s, ...patch } : s))
  };
}

function apply(state: GameState, cmd: Parameters<typeof applyCommand>[1]): GameState {
  return applyCommand(state, cmd, twinFjords).state;
}

function advance(state: GameState, count: number): GameState {
  let next = state;
  for (let i = 0; i < count; i++) {
    next = applyTurnBatch(next, { turn: next.turn, commands: [] }, twinFjords).state;
  }
  return next;
}

function renownOf(state: GameState): number {
  return state.factions.find((f) => f.id === BJORN)!.renown;
}

function silverOf(state: GameState): number {
  return state.factions.find((f) => f.id === BJORN)!.treasury.silver;
}

describe("M14 thralls", () => {
  it("sells thralls from a hold for silver at the listed rate", () => {
    const state = patchCapital(newState(), { thralls: 5 });
    const before = silverOf(state);
    const after = apply(state, {
      type: "SELL_THRALLS",
      factionId: BJORN,
      settlementId: capitalOf(state).id,
      count: 3
    });
    expect(capitalOf(after).thralls).toBe(2);
    expect(silverOf(after)).toBe(before + 3 * THRALL_CONSTANTS.saleSilver);
  });

  it("frees thralls into karls for renown", () => {
    const state = patchCapital(newState(), { thralls: 5 });
    const karls = capitalOf(state).karls;
    const before = renownOf(state);
    const after = apply(state, {
      type: "FREE_THRALLS",
      factionId: BJORN,
      settlementId: capitalOf(state).id,
      count: 2
    });
    expect(capitalOf(after).thralls).toBe(3);
    expect(capitalOf(after).karls).toBe(karls + 2);
    expect(renownOf(after)).toBe(before + 2 * THRALL_CONSTANTS.freeRenown);
  });

  it("rejects selling or freeing more thralls than the hold has", () => {
    const state = patchCapital(newState(), { thralls: 2 });
    const settlementId = capitalOf(state).id;
    expect(() =>
      apply(state, { type: "SELL_THRALLS", factionId: BJORN, settlementId, count: 3 })
    ).toThrow(/only holds 2 thralls/);
    expect(() =>
      apply(state, { type: "FREE_THRALLS", factionId: BJORN, settlementId, count: 3 })
    ).toThrow(/only holds 2 thralls/);
  });

  it("rejects a thrall count below one", () => {
    const state = patchCapital(newState(), { thralls: 2 });
    expect(() =>
      apply(state, { type: "SELL_THRALLS", factionId: BJORN, settlementId: capitalOf(state).id, count: 0 })
    ).toThrow(/positive integer/);
  });
});

describe("M14 feasts", () => {
  it("spends food and silver scaled by karls and gives renown and cohesion", () => {
    const state = patchCapital(newState(), { food: 300, karls: 40, cohesion: 50 });
    const { karls } = capitalOf(state);
    const { food: feastFood, silver: feastSilver } = computeFeastCost(karls);
    const beforeSilver = silverOf(state);
    const beforeRenown = renownOf(state);
    const after = apply(state, { type: "HOLD_FEAST", factionId: BJORN, settlementId: capitalOf(state).id });
    expect(capitalOf(after).food).toBe(300 - feastFood);
    expect(silverOf(after)).toBe(beforeSilver - feastSilver);
    expect(renownOf(after)).toBe(beforeRenown + FEAST_CONSTANTS.renown);
    expect(capitalOf(after).cohesion).toBe(50 + FEAST_CONSTANTS.cohesionGain);
    expect(capitalOf(after).lastFeastTurn).toBe(state.turn);
  });

  it("caps cohesion at 100", () => {
    const state = patchCapital(newState(), { food: 300, cohesion: 98 });
    const after = apply(state, { type: "HOLD_FEAST", factionId: BJORN, settlementId: capitalOf(state).id });
    expect(capitalOf(after).cohesion).toBe(100);
  });

  it("rejects a second feast inside the cooldown and allows one after it", () => {
    const state = patchCapital(newState(), { food: 400 });
    const settlementId = capitalOf(state).id;
    const feasted = apply(state, { type: "HOLD_FEAST", factionId: BJORN, settlementId });
    expect(() => apply(feasted, { type: "HOLD_FEAST", factionId: BJORN, settlementId })).toThrow(
      /feasted recently/
    );
    const later = advance(feasted, FEAST_CONSTANTS.cooldownTurns);
    expect(() => apply(later, { type: "HOLD_FEAST", factionId: BJORN, settlementId })).not.toThrow();
  });

  it("keeps a hold from feasting again for five turns", () => {
    const state = patchCapital(newState(), { food: 400 });
    const settlementId = capitalOf(state).id;
    const feasted = apply(state, { type: "HOLD_FEAST", factionId: BJORN, settlementId });
    expect(() => apply(advance(feasted, 4), { type: "HOLD_FEAST", factionId: BJORN, settlementId })).toThrow(
      /feasted recently/
    );
    expect(() => apply(advance(feasted, 5), { type: "HOLD_FEAST", factionId: BJORN, settlementId })).not.toThrow();
  });

  it("rejects a feast when the hold lacks food", () => {
    const state = patchCapital(newState(), { food: 0 });
    expect(() =>
      apply(state, { type: "HOLD_FEAST", factionId: BJORN, settlementId: capitalOf(state).id })
    ).toThrow(/Insufficient food for a feast/);
  });
});
