import { describe, expect, it } from "vitest";
import {
  applyCommand,
  applyTurnBatch,
  createInitialState,
  DEFAULT_RENOWN_TARGET,
  HexMap,
  TsBotPlanner,
  TWIN_FJORDS_MAP
} from "../index.js";

const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);
const newGame = () =>
  createInitialState(
    {
      seed: 3,
      mapId: map.id,
      factions: [
        { id: "a", name: "A", isHuman: false, botPersonality: "BERSERKER_RAIDER" },
        { id: "b", name: "B", isHuman: false, botPersonality: "FAITH_ZEALOT" }
      ]
    },
    map
  );

describe("M17 renown sources", () => {
  it("targets 3500 renown by default", () => {
    expect(DEFAULT_RENOWN_TARGET).toBe(3500);
  });

  it("logs a single command gain with its source", () => {
    const res = applyCommand(newGame(), { type: "RECORD_DEED", factionId: "a", renownDelta: 5 }, map);
    expect(res.events.filter((e) => e.kind === "RENOWN_GAINED")).toEqual([
      expect.objectContaining({ factionId: "a", amount: 5, sources: { DEEDS: 5 } })
    ]);
  });

  it("accounts for every renown gain of a bot game, at most one event per faction per turn", () => {
    let state = newGame();
    const planner = new TsBotPlanner();
    for (let i = 0; i < 80; i++) {
      const before = new Map(state.factions.map((f) => [f.id, f.renown]));
      const res = applyTurnBatch(state, { turn: state.turn, commands: planner.planAllBotsTurn(state, map) }, map);
      for (const f of res.state.factions) {
        const events = res.events.filter((e) => e.kind === "RENOWN_GAINED" && e.factionId === f.id);
        expect(events.length).toBeLessThanOrEqual(1);
        expect(events[0]?.amount ?? 0).toBeGreaterThanOrEqual(f.renown - before.get(f.id)!);
        expect(Object.values(events[0]?.sources ?? {}).reduce((a, b) => a + b, 0)).toBe(events[0]?.amount ?? 0);
      }
      state = res.state;
    }
  });
});
