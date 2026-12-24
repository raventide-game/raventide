import { describe, expect, it } from "vitest";
import {
  computeSiegeStarvationTurns,
  createInitialState,
  DILEMMA_DEADLINE_TURNS,
  HexMap,
  monthInSeasonFor,
  TWIN_FJORDS_MAP,
  type GameState,
  type SiegeState
} from "@raventide/engine";
import {
  buildNextHint,
  buildProvisionLines,
  buildTurnReportLines
} from "../ui/turnReportLines.js";

const before = { timber: 100, iron: 20, stone: 40, silver: 300 };
const after = { timber: 112, iron: 20, stone: 35, silver: 296 };

describe("turn report lines", () => {
  it("lists signed resource changes for the turn", () => {
    const lines = buildTurnReportLines(before, after, []);
    expect(lines).toEqual(["Resources: +12 timber, +0 iron, -5 stone, -4 silver"]);
  });

  it("reports village raids, captures, razes and founded settlements", () => {
    const lines = buildTurnReportLines(before, after, [
      { kind: "VILLAGE_RAIDED", message: "Ulf raided Askby for 25 Silver" },
      { kind: "VILLAGE_CAPTURED", message: "Ulf captured Askby" },
      { kind: "VILLAGE_RAZED", message: "Ulf razed Askby" },
      { kind: "SETTLEMENT_FOUNDED", message: "Nyby founded at (3, 4)" }
    ]);
    expect(lines).toEqual([
      "Resources: +12 timber, +0 iron, -5 stone, -4 silver",
      "Ulf raided Askby for 25 Silver",
      "Ulf captured Askby",
      "Ulf razed Askby",
      "Nyby founded at (3, 4)"
    ]);
  });

  it("adds only the events that change the player's situation", () => {
    const lines = buildTurnReportLines(before, after, [
      { kind: "MONTH_ADVANCED", message: "Mid Summer" },
      { kind: "CONSTRUCTION_COMPLETED", message: "Hrafnsvik completed Farmstead" },
      { kind: "RECRUITMENT_COMPLETED", message: "Hird regiment recruited" },
      { kind: "SETTLEMENT_PILLAGED", message: "Ulfheim pillaged for 84 Silver" },
      { kind: "WAR_DECLARED", message: "bot1 declared war on bot0" },
      { kind: "XP_DECAY", message: "Regiment lost XP" }
    ]);
    expect(lines).toEqual([
      "Resources: +12 timber, +0 iron, -5 stone, -4 silver",
      "Hrafnsvik completed Farmstead",
      "Hird regiment recruited",
      "Ulfheim pillaged for 84 Silver",
      "bot1 declared war on bot0"
    ]);
  });
});

describe("turn report siege, deadline, and next-step lines", () => {
  const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);
  const base = createInitialState(
    {
      seed: 6401,
      mapId: "twin-fjords",
      factions: [
        { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
        { id: "clan-astrid", name: "Clan Astrid", isHuman: false }
      ]
    },
    map
  );
  const enemy = base.settlements.find((s) => s.factionId === "clan-astrid")!;
  const siege: SiegeState = {
    id: "siege-1",
    settlementId: enemy.id,
    besiegerFactionId: "clan-bjorn",
    besiegerWarbandId: "clan-bjorn-hird",
    turnsUnderSiege: 1,
    rationing: "FULL",
    coastalBlockaded: false,
    rams: 0,
    towers: 0
  };
  const withSiege = (food: number): GameState => ({
    ...base,
    sieges: [siege],
    settlements: base.settlements.map((s) => (s.id === enemy.id ? { ...s, food } : s))
  });

  it("reports sieges and lapsed dilemmas in the event list", () => {
    const lines = buildTurnReportLines(before, after, [
      { kind: "SIEGE_STARTED", message: "Clan Bjorn laid siege to Ulfheim" },
      { kind: "DILEMMA_EXPIRED", message: "Clan Astrid let 'Refugee Boats' lapse unanswered" }
    ]);
    expect(lines).toEqual([
      "Resources: +12 timber, +0 iron, -5 stone, -4 silver",
      "Clan Bjorn laid siege to Ulfheim",
      "Clan Astrid let 'Refugee Boats' lapse unanswered"
    ]);
  });

  it("warns when a besieged hold has less than one season of provisions", () => {
    const warning = buildProvisionLines(withSiege(2), "clan-astrid");
    expect(warning).toHaveLength(1);
    expect(warning[0]).toContain(enemy.name);
    expect(warning[0]).toContain("of provisions left");
    expect(buildProvisionLines(withSiege(500), "clan-astrid")).toEqual([]);
    expect(buildProvisionLines(withSiege(2), "clan-bjorn")).toEqual([]);
  });

  it("counts down to the surrender when the garrison has no food left", () => {
    const state = withSiege(0);
    const hold = state.settlements.find((s) => s.id === enemy.id)!;
    const turns = computeSiegeStarvationTurns(hold, "FULL", state.season, monthInSeasonFor(state.monthIndex));
    expect(turns).toBeGreaterThan(0);
    expect(buildProvisionLines(state, "clan-astrid")).toEqual([
      `${enemy.name} starving: falls when cohesion reaches 0 (${turns} ${turns === 1 ? "turn" : "turns"}).`
    ]);
  });

  it("names the pending dilemma with its deadline as the next step", () => {
    const state = withSiege(500);
    const withDilemma: GameState = {
      ...state,
      factions: state.factions.map((f) =>
        f.id === "clan-astrid"
          ? {
              ...f,
              pendingDilemmas: [
                {
                  instanceId: "d-1-clan-astrid-REFUGEE_BOATS",
                  dilemmaId: "REFUGEE_BOATS",
                  factionId: "clan-astrid",
                  settlementId: enemy.id,
                  createdTurn: state.turn
                }
              ]
            }
          : f
      )
    };
    expect(buildNextHint(withDilemma, "clan-astrid")).toBe(
      `Next: Resolve 'Refugee Boats on the Fjord', expires in ${DILEMMA_DEADLINE_TURNS} turns.`
    );
  });

  it("suggests a free build slot once a hold has sat idle for three turns", () => {
    const hold = base.settlements.find((s) => s.factionId === "clan-bjorn" && s.isCapital)!;
    const idle = (turn: number): GameState => ({
      ...base,
      turn,
      settlements: base.settlements.map((s) =>
        s.id === hold.id ? { ...s, lastCivilStartTurn: base.turn, lastMilitaryStartTurn: base.turn } : s
      )
    });
    expect(buildNextHint(idle(base.turn + 2), "clan-bjorn")).toBe("Next: Move a warband or end the turn.");
    expect(buildNextHint(idle(base.turn + 3), "clan-bjorn")).toBe(`Next: Start a building at ${hold.name}.`);
  });

  it("does not repeat the build suggestion while the hold has a construction queued", () => {
    const hold = base.settlements.find((s) => s.factionId === "clan-bjorn" && s.isCapital)!;
    const queued: GameState = {
      ...base,
      turn: 10,
      settlements: base.settlements.map((s) =>
        s.id === hold.id
          ? {
              ...s,
              constructions: [
                {
                  action: "BUILD",
                  targetTier: 1,
                  turnsRemaining: 2,
                  costPaid: { timber: 0, iron: 0, stone: 0, silver: 0 },
                  startedTurn: 9
                }
              ]
            }
          : s
      )
    };
    expect(buildNextHint(queued, "clan-bjorn")).not.toContain("Start a building");
  });

  it("does not suggest a build when every construction track already started this turn", () => {
    const locked: GameState = {
      ...base,
      settlements: base.settlements.map((s) =>
        s.factionId === "clan-bjorn"
          ? { ...s, lastCivilStartTurn: base.turn, lastMilitaryStartTurn: base.turn }
          : s
      )
    };
    expect(buildNextHint(locked, "clan-bjorn")).toBe("Next: Move a warband or end the turn.");
  });

  it("gives no next step after the game has ended", () => {
    const ended = {
      ...base,
      victory: { path: "HIGH_KING", factionId: "clan-astrid", turn: base.turn }
    } as unknown as GameState;
    expect(buildNextHint(ended, "clan-bjorn")).toBe("");
  });
});
