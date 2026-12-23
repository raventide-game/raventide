import { describe, expect, it } from "vitest";
import {
  applyTurnBatch,
  createInitialState,
  HexMap,
  TsBotPlanner,
  TWIN_FJORDS_MAP,
  type GameCommand
} from "../index.js";

const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);

function deedCommands(commands: readonly GameCommand[]): GameCommand[] {
  return commands.filter((c) => c.type === "RECORD_DEED");
}

describe("M7 bot renown deeds", () => {
  it("records the seasonal deed for every bot faction at the start of a season", () => {
    const state = createInitialState(
      {
        seed: 7,
        mapId: map.id,
        factions: [
          { id: "bot-a", name: "Bot A", isHuman: false, botPersonality: "MERCHANT_JARL" },
          { id: "bot-b", name: "Bot B", isHuman: false, botPersonality: "STEADFAST_BUILDER" }
        ]
      },
      map
    );
    expect(state.monthIndex % 3).toBe(0);
    const deeds = deedCommands(new TsBotPlanner().planAllBotsTurn(state, map));
    expect(deeds.map((c) => c.factionId).sort()).toEqual(["bot-a", "bot-b"]);
    for (const deed of deeds) {
      expect(deed).toMatchObject({ type: "RECORD_DEED", renownDelta: 5 });
    }
  });

  it("does not record a deed in the middle of a season", () => {
    const state = createInitialState(
      {
        seed: 7,
        mapId: map.id,
        factions: [{ id: "bot-a", name: "Bot A", isHuman: false, botPersonality: "MERCHANT_JARL" }]
      },
      map
    );
    const next = applyTurnBatch(state, { turn: state.turn, commands: [] }, map).state;
    expect(next.monthIndex % 3).toBe(1);
    expect(deedCommands(new TsBotPlanner().planAllBotsTurn(next, map))).toHaveLength(0);
  });
});
