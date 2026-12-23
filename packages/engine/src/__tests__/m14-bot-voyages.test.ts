import { describe, expect, it } from "vitest";
import {
  applyTurnBatch,
  createInitialState,
  HexMap,
  TsBotPlanner,
  TWIN_FJORDS_MAP,
  type GameState,
  type TurnEvent
} from "../index.js";

const twinFjords = HexMap.fromDefinition(TWIN_FJORDS_MAP);
const PERSONALITIES = ["BERSERKER_RAIDER", "CUNNING_OPPORTUNIST", "MERCHANT_JARL", "STEADFAST_BUILDER"] as const;

function soak(seed: number, turns: number): { state: GameState; events: TurnEvent[] } {
  const factions = PERSONALITIES.map((botPersonality, i) => ({
    id: `bot${i}`,
    name: `Bot ${i}`,
    isHuman: false,
    botPersonality
  }));
  let state = createInitialState({ seed, mapId: twinFjords.id, factions }, twinFjords);
  const planner = new TsBotPlanner();
  const events: TurnEvent[] = [];
  for (let t = 0; t < turns && state.victory === null; t++) {
    const commands = planner.planAllBotsTurn(state, twinFjords);
    const result = applyTurnBatch(state, { turn: state.turn, commands }, twinFjords);
    events.push(...result.events);
    state = result.state;
  }
  return { state, events };
}

describe("M14 bots use voyages, feasts, and thrall sales", () => {
  it("sends voyages and holds feasts while every batch applies without skipped commands", () => {
    const events: TurnEvent[] = [];
    for (let seed = 1; seed <= 4; seed++) {
      events.push(...soak(seed, 60).events);
    }
    expect(events.filter((e) => e.kind === "COMMAND_SKIPPED")).toEqual([]);
    expect(events.some((e) => e.kind === "VOYAGE_DEPARTED")).toBe(true);
    expect(events.some((e) => e.kind === "FEAST_HELD")).toBe(true);
  });
});
