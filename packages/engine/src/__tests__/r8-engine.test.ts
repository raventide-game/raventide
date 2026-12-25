import { describe, expect, it } from "vitest";
import {
  adjustDiplomaticTrust,
  applyTurnBatch,
  createInitialState,
  getFoundingSiteBlock,
  hexDistance,
  HexMap,
  isLandPassable,
  resolveEconomyAndSeasonTurn,
  TsBotPlanner,
  TWIN_FJORDS_MAP,
  type AxialCoord,
  type BotPersonality,
  type GameCommand,
  type GameState
} from "../index.js";

const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);

function game(personalities: readonly BotPersonality[], humans: readonly number[] = []): GameState {
  return createInitialState(
    {
      seed: 3,
      mapId: map.id,
      factions: personalities.map((botPersonality, i) => ({
        id: `bot${i}`,
        name: `Bot${i}`,
        isHuman: humans.includes(i),
        botPersonality
      }))
    },
    map
  );
}

function withWarbandAt(state: GameState, id: string, coord: AxialCoord): GameState {
  return { ...state, warbands: state.warbands.map((w) => (w.id === id ? { ...w, coord, embarked: false } : w)) };
}

function rich(state: GameState): GameState {
  return {
    ...state,
    villages: [],
    factions: state.factions.map((f) => ({ ...f, treasury: { timber: 5000, iron: 5000, stone: 5000, silver: 2500 } })),
    settlements: state.settlements.map((s) => ({ ...s, karls: 200, food: 130 }))
  };
}

function landNeighbor(coord: AxialCoord): AxialCoord {
  const tile = map.tiles.find((t) => hexDistance(t, coord) === 1 && isLandPassable(t))!;
  return { q: tile.q, r: tile.r };
}

function atWar(state: GameState, turn: number): GameState {
  return {
    ...state,
    turn,
    diplomaticRelations: state.diplomaticRelations.map((r) => ({
      ...r,
      status: "WAR" as const,
      warStartedTurn: 20,
      lastActionTurn: 20
    }))
  };
}

function besiegedBy(state: GameState, settlementId: string): GameState {
  return {
    ...state,
    sieges: [
      {
        id: "siege-r8",
        settlementId,
        besiegerFactionId: "bot0",
        besiegerWarbandId: "bot0-hird",
        turnsUnderSiege: 1,
        rationing: "FULL",
        coastalBlockaded: false,
        rams: 0,
        towers: 0
      }
    ]
  };
}

describe("bot batches stay valid for the reducer", () => {
  it("plans no founding when a queued pillage drops the food below the settler cost", () => {
    const base = { ...rich(game(["MERCHANT_JARL", "MERCHANT_JARL"], [0])), turn: 2 };
    const hold = base.settlements.find((s) => s.factionId === "bot1")!;
    const site = map.tiles.find((t) => getFoundingSiteBlock(base, map, t) === null)!;
    const state = withWarbandAt(
      withWarbandAt(base, "bot1-hird", { q: site.q, r: site.r }),
      "bot0-hird",
      landNeighbor(hold.coord)
    );
    const queued: GameCommand[] = [
      { type: "PILLAGE_SETTLEMENT", factionId: "bot0", warbandId: "bot0-hird", settlementId: hold.id }
    ];
    const commands = new TsBotPlanner().planAllBotsTurn(state, map, queued);
    expect(commands.filter((c) => c.type === "FOUND_SETTLEMENT")).toEqual([]);
    expect(new TsBotPlanner().planAllBotsTurn(state, map).map((c) => c.type)).toContain("FOUND_SETTLEMENT");
  });
});

describe("bot sieges and field battles", () => {
  const besieging = (turn: number, men: number): GameState => {
    const start = rich(game(["BERSERKER_RAIDER", "MERCHANT_JARL"]));
    const base = {
      ...start,
      warbands: start.warbands.map((w) => ({ ...w, regiments: w.regiments.slice(0, 1).map((r) => ({ ...r, count: men })) }))
    };
    const hold = base.settlements.find((s) => s.factionId === "bot1")!;
    const camp = landNeighbor(hold.coord);
    const prey = map.tiles.find(
      (t) => hexDistance(t, camp) === 1 && hexDistance(t, hold.coord) === 2 && isLandPassable(t)
    )!;
    const state = withWarbandAt(withWarbandAt(base, "bot0-hird", camp), "bot1-hird", { q: prey.q, r: prey.r });
    return besiegedBy(atWar(state, turn), hold.id);
  };

  it("never takes a field battle that ends its own siege", () => {
    for (let turn = 30; turn < 90; turn++) {
      const state = besieging(turn, 1 + (turn % 6));
      const commands = new TsBotPlanner().planAllBotsTurn(state, map);
      const events = applyTurnBatch(state, { turn, commands }, map).events;
      expect(events.filter((e) => e.kind === "SIEGE_LIFTED")).toEqual([]);
    }
  });
});

describe("bot siege strength", () => {
  const camped = (attackers: number, besieging: boolean, rationing: "FULL" | "STARVATION" = "FULL"): GameState => {
    const base = rich(game(["BERSERKER_RAIDER", "MERCHANT_JARL"]));
    const hold = base.settlements.find((s) => s.factionId === "bot1")!;
    const moved = withWarbandAt(base, "bot0-hird", landNeighbor(hold.coord));
    const state = atWar(
      {
        ...moved,
        warbands: moved.warbands
          .filter((w) => w.id !== "bot1-scout")
          .map((w) =>
            w.id === "bot0-hird"
              ? { ...w, regiments: w.regiments.slice(0, 1).map((r) => ({ ...r, count: attackers, maxCount: 500 })) }
              : w
          )
      },
      30
    );
    if (!besieging) return state;
    const sieged = besiegedBy(state, hold.id);
    return { ...sieged, sieges: sieged.sieges.map((sg) => ({ ...sg, rationing })) };
  };
  const planned = (state: GameState) =>
    new TsBotPlanner().planFactionTurn(state, map, "bot0").map((c) => c.type);

  it("starts a siege only with a warband that can storm the hold", () => {
    expect(planned(camped(2, false))).not.toContain("START_SIEGE");
    expect(planned(camped(500, false))).toContain("START_SIEGE");
  });

  it("builds no siege equipment when the besieger can already storm the hold", () => {
    expect(planned(camped(500, true))).not.toContain("BUILD_SIEGE_EQUIPMENT");
  });

  it("judges the need for equipment with the rationing of the real siege", () => {
    const builds = (n: number, rationing: "FULL" | "STARVATION") =>
      planned(camped(n, true, rationing)).includes("BUILD_SIEGE_EQUIPMENT");
    const counts = Array.from({ length: 100 }, (_, i) => (i + 1) * 5);
    expect(counts.some((n) => builds(n, "FULL") && !builds(n, "STARVATION"))).toBe(true);
  });

  it("plans a turn for a siege whose besieger is gone", () => {
    const state = camped(500, true);
    const orphan = { ...state, warbands: state.warbands.filter((w) => w.id !== "bot0-hird") };
    expect(() => planned(orphan)).not.toThrow();
  });
});

describe("treaty proposal cooldown", () => {
  const threeWay = (): GameState => ({
    ...game(["MERCHANT_JARL", "MERCHANT_JARL", "MERCHANT_JARL"]),
    turn: 30
  });
  const proposals = (state: GameState) =>
    new TsBotPlanner()
      .planFactionTurn(state, map, "bot0")
      .flatMap((c) => (c.type === "PROPOSE_TREATY" ? [c] : []));

  it("leaves a faction alone after its rejection while the two have no treaty", () => {
    const base = threeWay();
    const first = proposals(base);
    expect(first.length).toBeGreaterThan(0);
    const offered = applyTurnBatch(base, { turn: base.turn, commands: first }, map).state;
    const answers: GameCommand[] = offered.diplomaticProposals.map((p) => ({
      type: "RESPOND_TREATY",
      factionId: p.toFactionId,
      proposalId: p.id,
      accept: false
    }));
    const rejected = applyTurnBatch(offered, { turn: offered.turn, commands: answers }, map).state;
    const refusers = new Set(first.map((c) => c.targetFactionId));
    expect(proposals(rejected).filter((c) => refusers.has(c.targetFactionId))).toEqual([]);
    const withTreaty = {
      ...rejected,
      diplomaticRelations: rejected.diplomaticRelations.map((r) => ({ ...r, treaties: ["TRADE_PACT" as const] }))
    };
    expect(proposals(withTreaty).length).toBeGreaterThan(0);
  });

  it("does not delay a peace proposal during a war", () => {
    const base = game(["STEADFAST_BUILDER", "BERSERKER_RAIDER"]);
    const state: GameState = {
      ...base,
      turn: 35,
      warbands: base.warbands.map((w) =>
        w.factionId === "bot0" ? { ...w, regiments: w.regiments.slice(0, 1).map((r) => ({ ...r, count: 1 })) } : w
      ),
      diplomaticRelations: base.diplomaticRelations.map((r) => ({
        ...r,
        status: "WAR" as const,
        warStartedTurn: 30,
        lastActionTurn: 30
      }))
    };
    expect(proposals(state).map((c) => c.treaty)).toContain("PEACE_TREATY");
    const refused = {
      ...state,
      diplomaticRelations: state.diplomaticRelations.map((r) => ({ ...r, lastActionTurn: 33 }))
    };
    expect(proposals(refused)).toEqual([]);
  });

  it("does not restart when a third party sours the trust of a pair", () => {
    const relations = game(["MERCHANT_JARL", "MERCHANT_JARL"]).diplomaticRelations;
    const [soured] = adjustDiplomaticTrust(relations, "bot0", "bot1", -10, 30);
    expect(soured!.trust).toBe(relations[0]!.trust - 10);
    expect(soured!.lastActionTurn).toBe(0);
  });
});

describe("hoard upkeep", () => {
  const silverAfterMonth = (silver: number): number => {
    const faction = game(["MERCHANT_JARL", "MERCHANT_JARL"]).factions[0]!;
    const factionMap = new Map([[faction.id, { ...faction, treasury: { ...faction.treasury, silver } }]]);
    resolveEconomyAndSeasonTurn(10, "Summer", 1, "Summer", factionMap, [], [], []);
    return factionMap.get(faction.id)!.treasury.silver;
  };

  it("takes a tenth of the silver above 3000 each month", () => {
    expect(silverAfterMonth(3000)).toBe(3000);
    expect(silverAfterMonth(3009)).toBe(3009);
    expect(silverAfterMonth(3010)).toBe(3009);
    expect(silverAfterMonth(13_000)).toBe(12_000);
  });
});
