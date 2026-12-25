import { describe, expect, it } from "vitest";
import {
  applyTurnBatch,
  createInitialState,
  getFoundingCost,
  getFoundingSiteBlock,
  hexDistance,
  HexMap,
  isLandPassable,
  isWaterTerrain,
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

function neighbor(coord: AxialCoord, fits: (t: (typeof map.tiles)[number]) => boolean): AxialCoord {
  const tile = map.tiles.find((t) => hexDistance(t, coord) === 1 && fits(t))!;
  return { q: tile.q, r: tile.r };
}

describe("founding that collides with a rival order in the same batch", () => {
  const collision = (food: number) => {
    const start = game(["MERCHANT_JARL", "BERSERKER_RAIDER"], [0, 1]);
    const base: GameState = {
      ...start,
      turn: 1,
      villages: [],
      factions: start.factions.map((f) => ({ ...f, treasury: { timber: 5000, iron: 5000, stone: 5000, silver: 5000 } })),
      settlements: start.settlements.map((s) => ({ ...s, karls: 200, food }))
    };
    const source = base.settlements.find((s) => s.factionId === "bot0")!;
    const site = map.tiles.find((t) => getFoundingSiteBlock(base, map, t) === null)!;
    const state = withWarbandAt(
      withWarbandAt(base, "bot0-hird", { q: site.q, r: site.r }),
      "bot1-hird",
      neighbor(source.coord, isLandPassable)
    );
    const pillage: GameCommand = { type: "PILLAGE_SETTLEMENT", factionId: "bot1", warbandId: "bot1-hird", settlementId: source.id };
    const founding: GameCommand = { type: "FOUND_SETTLEMENT", factionId: "bot0", warbandId: "bot0-hird", settlementId: source.id };
    return { state, source, pillage, founding };
  };
  const cost = getFoundingCost({ settlementsFounded: 0 }).food;

  it("skips the founding with an event when a pillage takes the food of the settlers", () => {
    const { state, source, pillage, founding } = collision(cost + 5);
    const alone = applyTurnBatch(state, { turn: 1, commands: [founding] }, map);
    expect(alone.events.map((e) => e.kind)).toContain("SETTLEMENT_FOUNDED");

    for (const skipInvalidCommands of [false, true]) {
      const reported: GameCommand[] = [];
      const result = applyTurnBatch(state, { turn: 1, commands: [founding, pillage] }, map, {
        skipInvalidCommands,
        onCommandSkipped: (cmd) => reported.push(cmd)
      });
      expect(reported).toEqual([founding]);
      expect(result.events.map((e) => e.kind)).toContain("SETTLEMENT_PILLAGED");
      expect(result.events.filter((e) => e.kind === "COMMAND_SKIPPED").map((e) => e.message)).toEqual([
        `Skipped invalid command FOUND_SETTLEMENT for bot0: ${source.name} needs ${cost} food for the settlers`
      ]);
      expect(result.state.settlements).toHaveLength(state.settlements.length);
      expect(result.state.factions.find((f) => f.id === "bot0")!.settlementsFounded).toBe(0);
    }
  });

  it("still rejects a founding that was never valid", () => {
    const { state, pillage, founding } = collision(cost - 1);
    expect(() => applyTurnBatch(state, { turn: 1, commands: [founding, pillage] }, map)).toThrow(/food for the settlers/);
  });
});

describe("bot marches in the month of a faith choice", () => {
  const overCap = (embarked: boolean): GameState[] => {
    const base = game(["STEADFAST_BUILDER", "MERCHANT_JARL", "MERCHANT_JARL", "FAITH_ZEALOT"]);
    const home = base.settlements.find((s) => s.factionId === "bot0")!;
    const starts = map.tiles.filter(
      (t) =>
        (embarked ? isWaterTerrain(t.terrain) : isLandPassable(t)) &&
        hexDistance(t, home.coord) >= 6 &&
        hexDistance(t, home.coord) <= 9 &&
        base.settlements.every((s) => hexDistance(t, s.coord) > 2)
    );
    return starts.map((start) => ({
      ...base,
      villages: [],
      turn: 36,
      monthIndex: 9,
      seasonIndex: 3,
      season: "Winter",
      factions: base.factions.map((f) =>
        f.id === "bot0"
          ? {
              ...f,
              religion: { ...f.religion, cultFocus: "THOR", christianArrivalTriggered: true, christianArrivalTurn: 36 }
            }
          : f
      ),
      warbands: base.warbands.map((w) =>
        w.id === "bot0-hird"
          ? { ...w, coord: { q: start.q, r: start.r }, embarked, remainingMp: w.maxMp }
          : w
      )
    }));
  };

  it("plans no march beyond the winter movement points", () => {
    for (const embarked of [false, true]) {
      let marches = 0;
      const skipped: string[] = [];
      for (const state of overCap(embarked)) {
        const commands = new TsBotPlanner().planAllBotsTurn(state, map);
        if (commands.some((c) => c.type === "MOVE_WARBAND" && c.warbandId === "bot0-hird")) marches++;
        const { events } = applyTurnBatch(state, { turn: state.turn, commands }, map, { skipInvalidCommands: true });
        skipped.push(...events.filter((e) => e.kind === "COMMAND_SKIPPED").map((e) => e.message));
      }
      expect(marches).toBeGreaterThan(10);
      expect(skipped).toEqual([]);
    }
  });
});

describe("personality profiles", () => {
  it("lets a Berserker capture one village and raid the next", () => {
    const base = game(["BERSERKER_RAIDER", "MERCHANT_JARL"]);
    const village = base.villages[0]!;
    const beside = withWarbandAt(
      base,
      "bot0-hird",
      neighbor(village.coord, (t) => isLandPassable(t) && base.settlements.every((s) => hexDistance(s.coord, t) > 0))
    );
    const strong = {
      ...beside,
      warbands: beside.warbands.map((w) => ({ ...w, regiments: w.regiments.map((r) => ({ ...r, count: 60, maxCount: 60 })) }))
    };
    const villageOrders = (state: GameState) =>
      new TsBotPlanner().planFactionTurn(state, map, "bot0").filter((c) => c.type.endsWith("_VILLAGE")).map((c) => c.type);
    expect(villageOrders(strong)).toEqual(["CAPTURE_VILLAGE"]);

    const hold = strong.settlements.find((s) => s.factionId === "bot0")!;
    const held = { ...strong, settlements: [...strong.settlements, { ...hold, id: "held", kind: "VILLAGE" as const, isCapital: false, coord: { q: 0, r: 0 } }] };
    expect(villageOrders(held)).not.toContain("CAPTURE_VILLAGE");
    expect(villageOrders(held)).toHaveLength(1);
  });

  it("lets a Merchant build a Thing Assembly and no Runestone", () => {
    const base = game(["MERCHANT_JARL", "BERSERKER_RAIDER"]);
    let state: GameState = {
      ...base,
      factions: base.factions.map((f) => ({ ...f, treasury: { timber: 9000, iron: 9000, stone: 9000, silver: 9000 } })),
      settlements: base.settlements.map((s) => ({ ...s, hallTier: 4 as const, food: 400 }))
    };
    const kinds = new Set<string>();
    for (let t = 0; t < 40; t++) {
      const commands = new TsBotPlanner().planFactionTurn(state, map, "bot0").filter((c) => c.type === "START_CONSTRUCTION");
      for (const c of commands) if (c.buildingKind) kinds.add(c.buildingKind);
      state = applyTurnBatch(state, { turn: state.turn, commands }, map).state;
    }
    expect(kinds).toContain("THING_ASSEMBLY");
    expect(kinds).not.toContain("RUNESTONE");
  });
});

describe("skipped command reports in bot games", () => {
  it("reports a command as skipped without a COMMAND_SKIPPED event only for stale siege orders", () => {
    let state = game(["BERSERKER_RAIDER", "CUNNING_OPPORTUNIST", "MERCHANT_JARL", "STEADFAST_BUILDER", "FAITH_ZEALOT"]);
    const planner = new TsBotPlanner();
    const silent = new Set<string>();
    let executed = 0;
    for (let t = 0; t < 150; t++) {
      const reported: GameCommand[] = [];
      const commands = planner.planAllBotsTurn(state, map);
      const result = applyTurnBatch(state, { turn: state.turn, commands }, map, {
        skipInvalidCommands: true,
        onCommandSkipped: (cmd) => reported.push(cmd)
      });
      const logged = result.events
        .filter((e) => e.kind === "COMMAND_SKIPPED")
        .map((e) => /Skipped invalid command (\w+)/.exec(e.message)![1]!);
      for (const cmd of reported) {
        const i = logged.indexOf(cmd.type);
        if (i >= 0) logged.splice(i, 1);
        else silent.add(cmd.type);
      }
      executed += commands.length - reported.length;
      state = result.state;
    }
    expect(executed).toBeGreaterThan(300);
    expect([...silent].filter((type) => type !== "SET_SIEGE_RATIONS" && type !== "BUILD_SIEGE_EQUIPMENT")).toEqual([]);
  }, 60_000);
});
