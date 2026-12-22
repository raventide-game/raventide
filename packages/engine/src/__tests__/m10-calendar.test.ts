import { describe, expect, it } from "vitest";
import {
  applyTurnBatch,
  computeFactionDecayGraceTurns,
  createInitialState,
  formatCalendarLabel,
  HexMap,
  isValidGameState,
  MONTHS_PER_YEAR,
  SEASONS,
  seasonalShare,
  TWIN_FJORDS_MAP,
  type GameState
} from "../index.js";

const twinFjords = HexMap.fromDefinition(TWIN_FJORDS_MAP);

function newState(): GameState {
  return createInitialState(
    {
      seed: 79301,
      mapId: "twin-fjords",
      factions: [
        { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
        { id: "clan-astrid", name: "Clan Astrid", isHuman: false }
      ]
    },
    twinFjords
  );
}

function advance(state: GameState, count: number): GameState {
  let next = state;
  for (let i = 0; i < count; i++) {
    next = applyTurnBatch(next, { turn: next.turn, commands: [] }, twinFjords).state;
  }
  return next;
}

describe("M10 monthly calendar", () => {
  it("has 12 turns per year with 3 turns per season", () => {
    expect(MONTHS_PER_YEAR).toBe(12);
    expect(SEASONS).toHaveLength(4);
  });

  it("cycles months through the four seasons, three months each", () => {
    const start = newState();
    expect(start.monthIndex).toBe(0);
    expect(start.season).toBe("Spring");

    const expectedSeasons = [
      "Spring", "Spring", "Spring",
      "Summer", "Summer", "Summer",
      "Autumn", "Autumn", "Autumn",
      "Winter", "Winter", "Winter"
    ] as const;

    let state = start;
    for (let month = 1; month <= 12; month++) {
      state = advance(state, 1);
      expect(state.monthIndex).toBe(month % MONTHS_PER_YEAR);
      expect(state.season).toBe(expectedSeasons[month % MONTHS_PER_YEAR]);
      expect(state.seasonIndex).toBe(SEASONS.indexOf(state.season));
    }
  });

  it("increments the year every 12 turns and not before", () => {
    const start = newState();
    const after11 = advance(start, 11);
    expect(after11.year).toBe(start.year);
    expect(after11.monthIndex).toBe(11);

    const after12 = advance(after11, 1);
    expect(after12.year).toBe(start.year + 1);
    expect(after12.monthIndex).toBe(0);
    expect(after12.season).toBe("Spring");

    expect(advance(start, 24).year).toBe(start.year + 2);
  });

  it("labels months as Early, Mid, or Late within a season", () => {
    expect(formatCalendarLabel("Spring", 0, 793)).toBe("Early Spring, Year 793");
    expect(formatCalendarLabel("Summer", 1, 793)).toBe("Mid Summer, Year 793");
    expect(formatCalendarLabel("Winter", 2, 800)).toBe("Late Winter, Year 800");
  });

  it("reports the new month label when a turn resolves", () => {
    const result = applyTurnBatch(newState(), { turn: 1, commands: [] }, twinFjords);
    const advanced = result.events.filter((e) => e.kind === "SEASON_ADVANCED");
    expect(advanced).toHaveLength(1);
    expect(advanced[0]!.message).toBe(formatCalendarLabel("Spring", 1, newState().year));
  });

  it("splits a seasonal amount into three monthly shares that sum exactly to the total", () => {
    for (const total of [0, 1, 2, 3, 7, 8, 9, 20, 25, 35, 500]) {
      const shares = [0, 1, 2].map((m) => seasonalShare(total, m));
      expect(shares.reduce((a, b) => a + b, 0)).toBe(total);
      for (const share of shares) {
        expect(share).toBeGreaterThanOrEqual(Math.floor(total / 3));
        expect(share).toBeLessThanOrEqual(Math.ceil(total / 3));
      }
    }
    expect([0, 1, 2].map((m) => seasonalShare(-2, m)).reduce((a, b) => a + b, 0)).toBe(-2);
  });

  it("keeps the per-year economy within tolerance of the 4-turn baseline", () => {
    const start = newState();
    const end = advance(start, MONTHS_PER_YEAR);
    const expectedPerYear = { silver: 147, timber: 92, iron: 16, stone: 24, research: 48 };
    const bjornStart = start.factions.find((f) => f.id === "clan-bjorn")!;
    const bjornEnd = end.factions.find((f) => f.id === "clan-bjorn")!;
    const delta = {
      silver: bjornEnd.treasury.silver - bjornStart.treasury.silver,
      timber: bjornEnd.treasury.timber - bjornStart.treasury.timber,
      iron: bjornEnd.treasury.iron - bjornStart.treasury.iron,
      stone: bjornEnd.treasury.stone - bjornStart.treasury.stone,
      research: bjornEnd.research - bjornStart.research
    };
    for (const key of Object.keys(expectedPerYear) as (keyof typeof expectedPerYear)[]) {
      const expected = expectedPerYear[key];
      expect(Math.abs(delta[key] - expected), `${key}: ${delta[key]} vs ${expected}`).toBeLessThanOrEqual(
        Math.max(2, Math.round(expected * 0.05))
      );
    }
    expect(bjornEnd.renown - bjornStart.renown).toBe(0);
  });

  it("keeps XP decay grace at 24 turns (2 years)", () => {
    const bjorn = newState().factions.find((f) => f.id === "clan-bjorn")!;
    expect(computeFactionDecayGraceTurns(bjorn)).toBe(24);
  });

  it("validates month and season consistency in saved states", () => {
    const state = newState();
    expect(isValidGameState(state)).toBe(true);
    expect(isValidGameState({ ...state, monthIndex: 4 })).toBe(false);
    expect(isValidGameState({ ...state, monthIndex: 12 })).toBe(false);
    expect(isValidGameState({ ...state, monthIndex: -1 })).toBe(false);
    expect(isValidGameState({ ...state, monthIndex: 3, seasonIndex: 0, season: "Spring" })).toBe(false);
    expect(isValidGameState({ ...state, monthIndex: 3, seasonIndex: 1, season: "Summer" })).toBe(true);
    expect(isValidGameState({ ...state, monthIndex: 3, seasonIndex: 1, season: "Spring" })).toBe(false);
  });
});
