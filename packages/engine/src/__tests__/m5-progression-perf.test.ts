import { describe, expect, it } from "vitest";
import {
  applyCommand,
  applyTurnBatch,
  computeStateHash,
  createInitialState,
  HexMap,
  TWIN_FJORDS_MAP,
  type GameState
} from "../index.js";

function buildM5PerfState(map: HexMap): GameState {
  const base = createInitialState(
    {
      seed: 50599,
      mapId: "twin-fjords",
      factions: [
        { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
        { id: "clan-astrid", name: "Clan Astrid", isHuman: false }
      ]
    },
    map
  );

  // Give both factions rich resources/renown/research, active workshops, and 4 warbands covering
  // Field Drill, Mead Hall, Training Yard, and idle veteran decay paths.
  let state: GameState = {
    ...base,
    factions: base.factions.map((f) => ({
      ...f,
      renown: 500,
      research: 500,
      treasury: { ...f.treasury, silver: 2000 }
    })),
    settlements: base.settlements.map((s) =>
      s.factionId === "clan-bjorn"
        ? {
            ...s,
            hallTier: 5,
            buildings: [
              { kind: "FARMSTEAD", tier: 2, masteryXp: 0, idleTurns: 0 },
              { kind: "LUMBER_CAMP", tier: 2, masteryXp: 0, idleTurns: 0 },
              { kind: "RUNESTONE", tier: 2, masteryXp: 0, idleTurns: 0 },
              { kind: "TRAINING_YARD", tier: 2, masteryXp: 0, idleTurns: 0 }
            ]
          }
        : {
            ...s,
            hallTier: 5,
            buildings: [
              { kind: "IRON_MINE", tier: 2, masteryXp: 0, idleTurns: 0 },
              { kind: "TRADING_POST", tier: 2, masteryXp: 0, idleTurns: 0 },
              { kind: "TRAINING_YARD", tier: 1, masteryXp: 0, idleTurns: 0 },
              { kind: "WHARF", tier: 1, masteryXp: 0, idleTurns: 0 }
            ]
          }
    ),
    warbands: base.warbands.map((w) =>
      w.id === "clan-astrid-scout"
        ? {
            ...w,
            regiments: w.regiments.map((r) => ({
              ...r,
              xp: 500,
              peakRank: 4 as const,
              turnsSinceCombat: 6
            }))
          }
        : w
    )
  };

  // Unlock traditions and sciences across both factions
  state = applyCommand(
    state,
    { type: "UNLOCK_TRADITION", factionId: "clan-bjorn", nodeId: "AXE_1" },
    map
  ).state;
  state = applyCommand(
    state,
    { type: "UNLOCK_TRADITION", factionId: "clan-bjorn", nodeId: "AXE_2" },
    map
  ).state;
  state = applyCommand(
    state,
    { type: "UNLOCK_TRADITION", factionId: "clan-bjorn", nodeId: "HEARTH_1" },
    map
  ).state;
  state = applyCommand(
    state,
    { type: "UNLOCK_TRADITION", factionId: "clan-bjorn", nodeId: "HEARTH_2" },
    map
  ).state;
  state = applyCommand(
    state,
    { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "METAL_BOG_IRON" },
    map
  ).state;
  state = applyCommand(
    state,
    { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "SHIP_KARVE" },
    map
  ).state;
  state = applyCommand(
    state,
    { type: "UNLOCK_SCIENCE", factionId: "clan-astrid", nodeId: "METAL_BOG_IRON" },
    map
  ).state;

  // Put clan-bjorn-scout on Field Drill; keep bjorn-hird in Mead Hall, astrid-hird in Yard, astrid-scout idle
  state = applyCommand(
    state,
    {
      type: "SET_WARBAND_DRILL",
      factionId: "clan-bjorn",
      warbandId: "clan-bjorn-scout",
      enabled: true
    },
    map
  ).state;

  return state;
}

function run50Turns(initial: GameState, map: HexMap): GameState {
  let state = initial;
  for (let t = 0; t < 50; t++) {
    state = applyTurnBatch(state, { turn: state.turn, commands: [] }, map).state;
  }
  return state;
}

describe("M5 Progression, Training & Workshop Mastery Performance Guard", () => {
  it("runs 50 consecutive turns with 2 factions, 4 mixed warbands, workshops & unlocks under 200 ms with deterministic parity", () => {
    const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);
    const initial = buildM5PerfState(map);

    // Warm up JIT paths
    run50Turns(initial, map);

    const t0 = performance.now();
    const run1 = run50Turns(initial, map);
    const elapsedMs = performance.now() - t0;

    const run2 = run50Turns(initial, map);

    expect(run1.turn).toBe(51);
    expect(elapsedMs).toBeLessThan(200);
    expect(computeStateHash(run2)).toBe(computeStateHash(run1));
  });
});
