import { describe, expect, it } from "vitest";
import { createInitialState, HexMap, TsBotPlanner, TWIN_FJORDS_MAP } from "../index.js";

const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);

function declaresWarOnTurn(turn: number): boolean {
  const state = createInitialState(
    {
      seed: 7,
      mapId: map.id,
      factions: [
        { id: "a", name: "A", isHuman: false, botPersonality: "BERSERKER_RAIDER" },
        { id: "b", name: "B", isHuman: false, botPersonality: "MERCHANT_JARL" },
        { id: "c", name: "C", isHuman: false, botPersonality: "MERCHANT_JARL" }
      ]
    },
    map
  );
  return new TsBotPlanner()
    .planFactionTurn({ ...state, turn }, map, "a")
    .some((c) => c.type === "DECLARE_WAR");
}

describe("M14 bot war grace", () => {
  it("holds back war declarations before turn 12 with three factions", () => {
    expect(declaresWarOnTurn(11)).toBe(false);
    expect(declaresWarOnTurn(12)).toBe(true);
  });
});
