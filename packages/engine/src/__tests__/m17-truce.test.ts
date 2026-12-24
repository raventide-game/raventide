import { describe, expect, it } from "vitest";
import {
  applyCommand,
  applyTurnBatch,
  createInitialState,
  declareWar,
  diplomacyPairKey,
  HexMap,
  PEACE_TRUCE_TURNS,
  TsBotPlanner,
  TWIN_FJORDS_MAP,
  type BotPersonality,
  type DiplomaticRelation,
  type GameState
} from "../index.js";

const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);
const sink = { push: () => 0 };

function game(ids: string[], personality: BotPersonality = "BERSERKER_RAIDER"): GameState {
  return createInitialState(
    { seed: 7, mapId: map.id, factions: ids.map((id) => ({ id, name: id, isHuman: false, botPersonality: personality })) },
    map
  );
}

const patch = (
  relations: readonly DiplomaticRelation[],
  pairKey: string,
  over: Partial<DiplomaticRelation>
): DiplomaticRelation[] => relations.map((r) => (r.pairKey === pairKey ? { ...r, ...over } : r));

describe("M17 peace truce", () => {
  it("lasts 45 turns", () => {
    expect(PEACE_TRUCE_TURNS).toBe(45);
  });

  it("forbids war declaration by either side until it ends", () => {
    const state = { ...game(["a", "b"]), turn: 20 };
    const key = state.diplomaticRelations[0]!.pairKey;
    const truce = {
      ...state,
      diplomaticRelations: patch(state.diplomaticRelations, key, { status: "PEACE", peaceUntilTurn: 40 })
    };
    for (const [factionId, targetFactionId] of [["a", "b"], ["b", "a"]] as const) {
      expect(() => applyCommand(truce, { type: "DECLARE_WAR", factionId, targetFactionId }, map)).toThrow(/truce/i);
    }
    expect(() => applyCommand({ ...truce, turn: 40 }, { type: "DECLARE_WAR", factionId: "a", targetFactionId: "b" }, map)).not.toThrow();
  });

  it("does not let a defensive pact drag a truce partner into war", () => {
    const state = game(["a", "b", "c"]);
    let relations = patch(state.diplomaticRelations, diplomacyPairKey("b", "c"), { treaties: ["DEFENSIVE_PACT"] });
    relations = patch(relations, diplomacyPairKey("a", "c"), { status: "PEACE", peaceUntilTurn: 40 });
    const res = declareWar(relations, [], "a", "b", 20, sink);
    expect(res.alliesCalledToWar).toEqual([]);
    expect(res.relations.find((r) => r.pairKey === diplomacyPairKey("a", "c"))!.status).toBe("PEACE");
  });
});

describe("M17 peace acceptance", () => {
  function offered(personality: BotPersonality, warAge: number): boolean {
    const state = { ...game(["a", "b"], personality), turn: 60 };
    const key = state.diplomaticRelations[0]!.pairKey;
    const warStartedTurn = state.turn - warAge;
    const withOffer: GameState = {
      ...state,
      diplomaticRelations: patch(state.diplomaticRelations, key, {
        status: "WAR",
        warStartedTurn,
        lastActionTurn: warStartedTurn
      }),
      diplomaticProposals: [
        { id: "p", fromFactionId: "b", toFactionId: "a", treaty: "PEACE_TREATY", createdTurn: 59, expiresTurn: 65 }
      ]
    };
    return new TsBotPlanner()
      .planFactionTurn(withOffer, map, "a")
      .some((c) => c.type === "RESPOND_TREATY" && c.accept);
  }

  it.each(["MERCHANT_JARL", "STEADFAST_BUILDER"] as const)("%s refuses an early peace at even strength", (p) => {
    expect(offered(p, 10)).toBe(false);
    expect(offered(p, 30)).toBe(true);
  });
});

describe("M17 lone rival", () => {
  const offersPact = (ids: string[]) =>
    new TsBotPlanner()
      .planFactionTurn(game(ids, "STEADFAST_BUILDER"), map, "a")
      .some((c) => c.type === "PROPOSE_TREATY" && c.treaty !== "TRADE_PACT");

  it("never offers its only rival a military pact", () => {
    expect(offersPact(["a", "b"])).toBe(false);
    expect(offersPact(["a", "b", "c"])).toBe(true);
  });

  it("refuses a military pact from its only rival", () => {
    const state: GameState = {
      ...game(["a", "b"], "STEADFAST_BUILDER"),
      turn: 5,
      diplomaticProposals: [
        { id: "p", fromFactionId: "b", toFactionId: "a", treaty: "NAP", createdTurn: 4, expiresTurn: 10 }
      ]
    };
    const cmds = new TsBotPlanner().planFactionTurn(state, map, "a");
    expect(cmds.some((c) => c.type === "RESPOND_TREATY" && c.accept)).toBe(false);
  });

  it("goes to war in a Zealot against Steadfast duel", () => {
    let state = createInitialState(
      {
        seed: 3,
        mapId: map.id,
        factions: [
          { id: "a", name: "a", isHuman: false, botPersonality: "FAITH_ZEALOT" },
          { id: "b", name: "b", isHuman: false, botPersonality: "STEADFAST_BUILDER" }
        ]
      },
      map
    );
    const planner = new TsBotPlanner();
    let wars = 0;
    for (let i = 0; i < 80 && wars === 0; i++) {
      const res = applyTurnBatch(state, { turn: state.turn, commands: planner.planAllBotsTurn(state, map) }, map);
      wars += res.events.filter((e) => e.kind === "WAR_DECLARED").length;
      state = res.state;
    }
    expect(wars).toBeGreaterThan(0);
  });
});
