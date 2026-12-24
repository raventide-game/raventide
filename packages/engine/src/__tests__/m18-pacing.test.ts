import { describe, expect, it } from "vitest";
import {
  applyTurnBatch,
  createInitialState,
  diplomacyPairKey,
  HexMap,
  isValidDiplomaticRelation,
  resolveDiplomacyTurn,
  SEASONS,
  seasonIndexForMonth,
  TsBotPlanner,
  TWIN_FJORDS_MAP,
  type BotPersonality,
  type DiplomaticRelation,
  type GameState
} from "../index.js";

const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);
const sink = { push: () => 0 };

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

const withRelation = (state: GameState, over: Partial<DiplomaticRelation>): GameState => ({
  ...state,
  diplomaticRelations: state.diplomaticRelations.map((r) => ({ ...r, ...over }))
});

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

describe("bot war cooldown after a truce", () => {
  const key = diplomacyPairKey("a", "b");

  it("keeps the truce end turn on the relation after expiry", () => {
    const state = withRelation(game(), { status: "PEACE", peaceUntilTurn: 50 });
    const [rel] = resolveDiplomacyTurn(50, state.diplomaticRelations, [], {}, sink, 0).relations;
    expect(rel).toMatchObject({ pairKey: key, status: "NEUTRAL", peaceUntilTurn: 50 });
    const ids = new Set(["a", "b"]);
    expect(isValidDiplomaticRelation(rel, ids, 50)).toBe(true);
    expect(isValidDiplomaticRelation(rel, ids, 49)).toBe(false);
  });

  const declares = (turn: number) =>
    new TsBotPlanner()
      .planFactionTurn({ ...withRelation(game(), { peaceUntilTurn: 90 }), turn }, map, "a")
      .some((c) => c.type === "DECLARE_WAR");

  it("holds bots back for 20 turns", () => {
    expect(declares(90)).toBe(false);
    expect(declares(109)).toBe(false);
    expect(declares(110)).toBe(true);
  });
});
