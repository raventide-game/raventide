import { describe, it } from "vitest";
import {
  applyTurnBatch,
  createInitialState,
  HexMap,
  TsBotPlanner,
  TWIN_FJORDS_MAP,
  type BotPersonality
} from "../index.js";

const personalities: readonly BotPersonality[] = [
  "BERSERKER_RAIDER",
  "CUNNING_OPPORTUNIST",
  "MERCHANT_JARL",
  "STEADFAST_BUILDER"
];

describe("M7 bot command validity", () => {
  it.each([17, 22])("applies every bot batch without a truce violation in 4-bot seed %i", (seed) => {
    const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);
    const factions = personalities.map((botPersonality, i) => ({
      id: `bot${i}`,
      name: `Bot${i}`,
      isHuman: false,
      botPersonality
    }));
    let state = createInitialState({ seed, mapId: map.id, factions }, map);
    const planner = new TsBotPlanner();
    for (let t = 0; t < 220; t++) {
      const commands = planner.planAllBotsTurn(state, map);
      state = applyTurnBatch(state, { turn: state.turn, commands }, map).state;
    }
  }, 60_000);
});
