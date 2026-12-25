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
      const result = applyTurnBatch(state, { turn: 1, commands: [founding, pillage] }, map, { skipInvalidCommands });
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
