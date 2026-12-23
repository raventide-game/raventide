import { describe, expect, it } from "vitest";
import {
  applyCommand,
  applyTurnBatch,
  computeSiegeStarvationTurns,
  createInitialState,
  HexMap,
  monthInSeasonFor,
  SEASONS,
  seasonIndexForMonth,
  TWIN_FJORDS_MAP
} from "../index.js";

describe("R3 siege starvation countdown", () => {
  const twinFjords = HexMap.fromDefinition(TWIN_FJORDS_MAP);

  it("counts the turns until a starving garrison surrenders in every month", () => {
    const baseState = createInitialState(
      {
        seed: 79301,
        mapId: "twin-fjords",
        factions: [
          { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
          { id: "clan-astrid", name: "Clan Astrid", isHuman: false }
        ]
      },
      twinFjords
    );
    const enemy = baseState.settlements.find((s) => s.factionId === "clan-astrid")!;
    const bjornHird = baseState.warbands.find((w) => w.id === "clan-bjorn-hird")!;

    for (let monthIndex = 0; monthIndex < 12; monthIndex++) {
      const staged = {
        ...baseState,
        monthIndex,
        season: SEASONS[seasonIndexForMonth(monthIndex)]!,
        warbands: baseState.warbands.map((w) =>
          w.id === bjornHird.id ? { ...w, coord: { q: enemy.coord.q + 1, r: enemy.coord.r } } : w
        )
      };
      let state = applyCommand(
        staged,
        { type: "START_SIEGE", factionId: "clan-bjorn", warbandId: bjornHird.id, settlementId: enemy.id },
        twinFjords
      ).state;
      state = {
        ...state,
        settlements: state.settlements.map((s) =>
          s.id === enemy.id ? { ...s, food: 0, cohesion: 40 } : s
        )
      };
      const siege = state.sieges[0]!;
      const estimate = computeSiegeStarvationTurns(
        state.settlements.find((s) => s.id === enemy.id)!,
        siege.rationing,
        state.season,
        monthInSeasonFor(state.monthIndex)
      );
      expect(estimate).toBeGreaterThan(0);

      let actual = 0;
      while (
        state.settlements.find((s) => s.id === enemy.id)!.factionId === enemy.factionId &&
        actual < 200
      ) {
        state = applyTurnBatch(state, { turn: state.turn, commands: [] }, twinFjords).state;
        actual++;
      }
      expect(actual, `start month ${monthIndex}`).toBe(estimate);
    }
  });
});
