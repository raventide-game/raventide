import { describe, expect, it } from "vitest";
import {
  applyTurnBatch,
  computeResourceDeltas,
  createInitialState,
  HexMap,
  TWIN_FJORDS_MAP,
  type FactionId,
  type GameState,
  type ResourceBundle
} from "../index.js";

const RESOURCE_KEYS = ["timber", "iron", "stone", "silver"] as const;
const HUMAN: FactionId = "clan-bjorn";
const SEEDS = [79301, 4242, 991];
const MONTHS_TO_CHECK = 14;
const twinFjords = HexMap.fromDefinition(TWIN_FJORDS_MAP);

function newState(seed: number): GameState {
  return createInitialState(
    {
      seed,
      mapId: "twin-fjords",
      factions: [
        { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
        { id: "clan-astrid", name: "Clan Astrid", isHuman: false }
      ]
    },
    twinFjords
  );
}

function endTurn(state: GameState): GameState {
  return applyTurnBatch(state, { turn: state.turn, commands: [] }, twinFjords).state;
}

function treasuryOf(state: GameState, factionId: FactionId): ResourceBundle {
  const faction = state.factions.find((f) => f.id === factionId);
  if (!faction) throw new Error(`missing faction ${factionId}`);
  return faction.treasury;
}

describe("M11 per-turn resource delta", () => {
  it("predicts the treasury change of an End Turn with no other commands", () => {
    let sawNonZeroDelta = false;
    for (const seed of SEEDS) {
      let state = newState(seed);
      for (let month = 0; month < MONTHS_TO_CHECK; month++) {
        const predicted = computeResourceDeltas(state, HUMAN, twinFjords);
        const before = treasuryOf(state, HUMAN);
        const next = endTurn(state);
        const after = treasuryOf(next, HUMAN);
        for (const key of RESOURCE_KEYS) {
          expect(after[key] - before[key], `${key} seed ${seed} month ${month}`).toBe(
            predicted.net[key]
          );
          if (predicted.net[key] !== 0) sawNonZeroDelta = true;
        }
        state = next;
      }
    }
    expect(sawNonZeroDelta).toBe(true);
  });

  it("crosses season boundaries while checking the prediction", () => {
    const start = newState(SEEDS[0]!);
    const seasons = new Set<string>();
    let state = start;
    for (let month = 0; month < MONTHS_TO_CHECK; month++) {
      seasons.add(state.season);
      state = endTurn(state);
    }
    expect(seasons.size).toBeGreaterThanOrEqual(4);
  });

  it("splits the net delta into production and other that sum to net", () => {
    for (const seed of SEEDS) {
      let state = newState(seed);
      for (let month = 0; month < MONTHS_TO_CHECK; month++) {
        const delta = computeResourceDeltas(state, HUMAN, twinFjords);
        for (const key of RESOURCE_KEYS) {
          expect(delta.production[key] + delta.other[key]).toBe(delta.net[key]);
          expect(delta.production[key]).toBeGreaterThanOrEqual(0);
        }
        state = endTurn(state);
      }
    }
  });

  it("reports production from settlement yields", () => {
    const state = newState(SEEDS[0]!);
    const delta = computeResourceDeltas(state, HUMAN, twinFjords);
    const producedAny = RESOURCE_KEYS.some((key) => delta.production[key] > 0);
    expect(producedAny).toBe(true);
  });

  it("does not mutate the input state", () => {
    const state = newState(SEEDS[1]!);
    const snapshot = JSON.stringify(state);
    computeResourceDeltas(state, HUMAN, twinFjords);
    expect(JSON.stringify(state)).toBe(snapshot);
  });

  it("returns zero deltas for a faction that does not exist", () => {
    const delta = computeResourceDeltas(newState(SEEDS[2]!), "clan-missing", twinFjords);
    for (const key of RESOURCE_KEYS) {
      expect(delta.net[key]).toBe(0);
      expect(delta.production[key]).toBe(0);
      expect(delta.other[key]).toBe(0);
    }
  });
});
