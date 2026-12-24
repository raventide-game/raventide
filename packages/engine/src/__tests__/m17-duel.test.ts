import { describe, expect, it } from "vitest";
import {
  applyTurnBatch,
  createInitialState,
  declareWar,
  HexMap,
  hexDistance,
  TsBotPlanner,
  TWIN_FJORDS_MAP,
  type BotPersonality,
  type GameState
} from "../index.js";

const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);

function game(ids: string[], personality: BotPersonality, turn: number): GameState {
  const state = createInitialState(
    { seed: 7, mapId: map.id, factions: ids.map((id) => ({ id, name: id, isHuman: false, botPersonality: personality })) },
    map
  );
  return { ...state, turn };
}

const plan = (state: GameState) => new TsBotPlanner().planFactionTurn(state, map, "a");

describe("M17 two faction games", () => {
  const declares = (ids: string[], turn: number) =>
    plan(game(ids, "BERSERKER_RAIDER", turn)).some((c) => c.type === "DECLARE_WAR");

  it("holds the first war until turn 42", () => {
    expect(declares(["a", "b"], 41)).toBe(false);
    expect(declares(["a", "b"], 42)).toBe(true);
    expect(declares(["a", "b", "c"], 12)).toBe(true);
  });

  it("never accepts vassalage from its only rival", () => {
    const accepts = (ids: string[]) => {
      const state = game(ids, "MERCHANT_JARL", 20);
      const weak: GameState = {
        ...state,
        warbands: state.warbands.filter((w) => w.factionId !== "a"),
        settlements: state.settlements.map((s) => (s.factionId === "a" ? { ...s, karls: 0 } : s)),
        diplomaticProposals: [
          { id: "p", fromFactionId: "b", toFactionId: "a", treaty: "VASSALAGE", createdTurn: 19, expiresTurn: 25 }
        ]
      };
      return plan(weak).some((c) => c.type === "RESPOND_TREATY" && c.accept);
    };
    expect(accepts(["a", "b"])).toBe(false);
    expect(accepts(["a", "b", "c"])).toBe(true);
  });

  it("marches a defensive jarl on its only rival", () => {
    const state = game(["a", "b"], "STEADFAST_BUILDER", 50);
    const war = declareWar(state.diplomaticRelations, [], "a", "b", state.turn, { push: () => 0 });
    const atWar = { ...state, diplomaticRelations: war.relations };
    const target = atWar.settlements.find((s) => s.factionId === "b")!.coord;
    const start = atWar.warbands.find((w) => w.id === "a-hird")!.coord;
    let current: GameState = atWar;
    for (let i = 0; i < 4; i++) {
      current = applyTurnBatch(current, { turn: current.turn, commands: plan(current) }, map, {
        skipInvalidCommands: true
      }).state;
    }
    const end = current.warbands.find((w) => w.id === "a-hird")!.coord;
    expect(hexDistance(end, target)).toBeLessThan(hexDistance(start, target));
  });
});
