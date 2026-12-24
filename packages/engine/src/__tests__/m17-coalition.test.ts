import { describe, expect, it } from "vitest";
import {
  applyTurnBatch,
  createInitialState,
  getCoalitionLeader,
  HexMap,
  TsBotPlanner,
  TWIN_FJORDS_MAP,
  type GameState
} from "../index.js";

const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);
const game = (ids: string[]): GameState =>
  createInitialState(
    { seed: 7, mapId: map.id, factions: ids.map((id) => ({ id, name: id, isHuman: false, botPersonality: "MERCHANT_JARL" as const })) },
    map
  );

const rich = (state: GameState, id: string, renown: number): GameState => ({
  ...state,
  factions: state.factions.map((f) => (f.id === id ? { ...f, renown } : f))
});

describe("M17 coalition", () => {
  it("has no leader at an even start", () => {
    expect(getCoalitionLeader(game(["a", "b", "c", "d"]))).toBeNull();
  });

  it("names a faction with 70% of the renown target", () => {
    expect(getCoalitionLeader(rich(game(["a", "b", "c"]), "b", 1400))).toBe("b");
    expect(getCoalitionLeader(rich(game(["a", "b", "c"]), "b", 1399))).toBeNull();
  });

  it("names a faction with 40% of the full holds", () => {
    const state = game(["a", "b", "c", "d"]);
    const taken = {
      ...state,
      settlements: state.settlements.map((s) => (s.factionId === "c" ? { ...s, factionId: "a" } : s))
    };
    expect(getCoalitionLeader(taken)).toBe("a");
  });

  it("stays off with two factions", () => {
    expect(getCoalitionLeader(rich(game(["a", "b"]), "a", 3000))).toBeNull();
  });

  it("announces when the coalition forms and when it dissolves", () => {
    const state = game(["a", "b", "c"]);
    const turn = (s: GameState) => applyTurnBatch(s, { turn: s.turn, commands: [] }, map);
    const forming = applyTurnBatch(
      rich(state, "a", 1399),
      { turn: state.turn, commands: [{ type: "RECORD_DEED", factionId: "a", renownDelta: 5 }] },
      map
    );
    expect(forming.events).toContainEqual(expect.objectContaining({ kind: "COALITION_FORMED", factionId: "a" }));
    expect(turn(forming.state).events.some((e) => e.kind === "COALITION_FORMED")).toBe(false);
    const fallen = applyTurnBatch(
      forming.state,
      { turn: forming.state.turn, commands: [{ type: "RECORD_DEED", factionId: "a", renownDelta: -500 }] },
      map
    );
    expect(fallen.events).toContainEqual(expect.objectContaining({ kind: "COALITION_DISSOLVED", factionId: "a" }));
  });

  it("makes even a Merchant declare war on the leader", () => {
    const state = { ...rich(game(["a", "b", "c"]), "b", 3000), turn: 30 };
    const declares = (s: GameState) =>
      Array.from({ length: 12 }, (_, i) => ({ ...s, turn: 30 + i })).some((at) =>
        new TsBotPlanner()
          .planFactionTurn(at, map, "a")
          .some((c) => c.type === "DECLARE_WAR" && c.targetFactionId === "b")
      );
    expect(declares(state)).toBe(true);
    expect(declares(rich(state, "b", 0))).toBe(false);
  });
});
