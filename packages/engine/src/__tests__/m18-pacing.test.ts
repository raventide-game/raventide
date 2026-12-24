import { describe, expect, it } from "vitest";
import {
  applyTurnBatch,
  createInitialState,
  HexMap,
  SEASONS,
  seasonIndexForMonth,
  TWIN_FJORDS_MAP,
  type BotPersonality,
  type GameState
} from "../index.js";

const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);

function game(personality: BotPersonality = "BERSERKER_RAIDER"): GameState {
  return createInitialState(
    {
      seed: 7,
      mapId: map.id,
      factions: ["a", "b"].map((id) => ({ id, name: `House ${id}`, isHuman: false, botPersonality: personality }))
    },
    map
  );
}

describe("winter attrition events", () => {
  it("emits one event per faction with total men and warband count", () => {
    const base = game();
    const monthIndex = [...Array(12).keys()].find((m) => SEASONS[seasonIndexForMonth(m)] === "Winter")!;
    const hird = base.warbands.find((w) => w.id === "a-hird")!;
    const far = map.tiles.filter((t) => !base.settlements.some((s) => s.coord.q === t.q && s.coord.r === t.r));
    const state: GameState = {
      ...base,
      monthIndex,
      season: "Winter",
      warbands: [
        { ...hird, coord: { q: far[0]!.q, r: far[0]!.r } },
        { ...hird, id: "a-second", coord: { q: far[1]!.q, r: far[1]!.r } }
      ]
    };
    const res = applyTurnBatch(state, { turn: state.turn, commands: [] }, map);
    const events = res.events.filter((e) => e.kind === "WINTER_ATTRITION");
    const men = (s: GameState) => s.warbands.reduce((n, w) => n + w.regiments.reduce((m, r) => m + r.count, 0), 0);
    expect(events).toHaveLength(1);
    expect(events[0]!.message).toBe(
      `House a lost ${men(state) - men(res.state)} men to winter attrition (2 warbands)`
    );
  });
});
