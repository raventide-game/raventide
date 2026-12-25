import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createInitialState, HexMap, TWIN_FJORDS_MAP, type GameState, type VictoryRules } from "@raventide/engine";
import { FirstTurnGuide, factionHasMarched, firstTurnStep } from "../ui/FirstTurnGuide.js";

const start: GameState = createInitialState(
  {
    seed: 17001,
    mapId: "twin-fjords",
    factions: [
      { id: "p1", name: "Clan One", isHuman: true },
      { id: "p2", name: "Clan Two", isHuman: false, botPersonality: "MERCHANT_JARL" }
    ]
  },
  HexMap.fromDefinition(TWIN_FJORDS_MAP)
);

describe("first-turn guide", () => {
  it("names the next action at the start hold", () => {
    const markup = renderToStaticMarkup(
      createElement(FirstTurnGuide, { turn: 1, step: 1, holdName: "Hrafnsvik", victoryRules: start.victoryRules })
    );
    expect(markup).toContain("Recruit a warband or pick a building at Hrafnsvik.");
    expect(markup).not.toContain("Select one of your holds");
  });

  it("describes march input without right-click or Enter as the only path", () => {
    const markup = renderToStaticMarkup(
      createElement(FirstTurnGuide, { turn: 1, step: 1, holdName: "Hrafnsvik", victoryRules: start.victoryRules })
    );
    expect(markup).not.toContain("right-click");
    expect(markup).not.toContain("press Enter");
    expect(markup).toContain("tap or click a highlighted hex to preview the march, then press Confirm");
  });

  it("shows the game's renown target and the end-turn step", () => {
    const markup = renderToStaticMarkup(
      createElement(FirstTurnGuide, { turn: 1, step: 1, holdName: "Hrafnsvik", victoryRules: { ...start.victoryRules, renownTarget: 1500 } })
    );
    expect(markup).toContain("Saga of Renown (1500 renown");
    expect(markup).toContain("Press End turn to finish the turn.");
    expect(markup).not.toContain("Advance");
  });

  it("marks only the current step and keeps its number", () => {
    const markup = renderToStaticMarkup(
      createElement(FirstTurnGuide, { turn: 1, step: 2, holdName: "Hrafnsvik", victoryRules: start.victoryRules })
    );
    expect(markup.match(/aria-current="step"/g)).toHaveLength(1);
    expect(markup).toMatch(/<li value="2" aria-current="step">Select a warband/);
  });

  it("picks the step from the open hold, the selection and the orders", () => {
    const none = { holdOpen: false, warbandSelected: false, hasOrders: false, hasMarched: false };
    expect(firstTurnStep(none)).toBe(1);
    expect(firstTurnStep({ ...none, hasOrders: true })).toBe(2);
    expect(firstTurnStep({ ...none, warbandSelected: true })).toBe(2);
    expect(firstTurnStep({ ...none, warbandSelected: true, hasOrders: true, hasMarched: true })).toBe(3);
    expect(firstTurnStep({ ...none, holdOpen: true, warbandSelected: true })).toBe(1);
    expect(firstTurnStep({ ...none, holdOpen: true, hasOrders: true })).toBe(2);
    expect(firstTurnStep({ ...none, holdOpen: true, hasOrders: true, hasMarched: true })).toBe(3);
  });

  const own = start.warbands.find((w) => w.factionId === "p1")!;
  const withOwn = (patch: (w: GameState["warbands"][number]) => GameState["warbands"][number]): GameState => ({
    ...start,
    warbands: start.warbands.map((w) => (w.id === own.id ? patch(w) : w))
  });
  const step = { q: own.coord.q + 1, r: own.coord.r };

  it("counts a march when an own warband left its turn-start hex", () => {
    expect(factionHasMarched(start, start, "p1")).toBe(false);
    const marched = withOwn((w) => ({ ...w, coord: step, remainingMp: w.remainingMp - 1 }));
    expect(factionHasMarched(marched, start, "p1")).toBe(true);
    expect(factionHasMarched(marched, start, "p2")).toBe(false);
  });

  it("does not count Field Drill as a march", () => {
    const drilled: GameState = {
      ...start,
      warbands: start.warbands.map((w) => (w.factionId === "p1" ? { ...w, fieldDrill: true, remainingMp: 0 } : w))
    };
    expect(factionHasMarched(drilled, start, "p1")).toBe(false);
  });

  it("does not count a split as a march", () => {
    const kept = withOwn((w) => ({ ...w, regiments: w.regiments.slice(0, 1), maxMp: w.maxMp + 2 }));
    const split: GameState = {
      ...kept,
      warbands: [
        ...kept.warbands,
        { ...own, id: "p1-band-t1-1", coord: step, regiments: own.regiments.slice(1), remainingMp: own.remainingMp - 1 }
      ]
    };
    expect(factionHasMarched(split, start, "p1")).toBe(false);
  });

  it("counts a march next to a drilling warband and one that has not moved", () => {
    const base: GameState = {
      ...start,
      warbands: [...start.warbands, { ...own, id: "p1-second", coord: { q: own.coord.q, r: own.coord.r + 1 } }]
    };
    const drilledAndIdle: GameState = {
      ...base,
      warbands: base.warbands.map((w) => (w.id === own.id ? { ...w, fieldDrill: true, remainingMp: 0 } : w))
    };
    expect(factionHasMarched(drilledAndIdle, base, "p1")).toBe(false);
    const drilledAndMarched: GameState = {
      ...drilledAndIdle,
      warbands: drilledAndIdle.warbands.map((w) =>
        w.id === "p1-second" ? { ...w, coord: { q: w.coord.q + 1, r: w.coord.r }, remainingMp: w.remainingMp - 1 } : w
      )
    };
    expect(factionHasMarched(drilledAndMarched, base, "p1")).toBe(true);
  });

  it("lists only the victory paths that are on", () => {
    const render = (rules: Partial<VictoryRules>) =>
      renderToStaticMarkup(
        createElement(FirstTurnGuide, {
          turn: 1,
          step: 1,
          holdName: "Hrafnsvik",
          victoryRules: { ...start.victoryRules, ...rules }
        })
      );
    const all = render({ highKing: true, faithHegemony: true, sagaOfRenown: true });
    expect(all).toContain("Ways to win: High King");
    expect(all).toContain("Faith Hegemony");
    expect(all).toContain(", or Saga of Renown");
    const sagaOnly = render({ highKing: false, faithHegemony: false, sagaOfRenown: true });
    expect(sagaOnly).toContain("Way to win: Saga of Renown");
    expect(sagaOnly).not.toContain("High King");
    expect(sagaOnly).not.toContain("Faith Hegemony");
    const twoPaths = render({ highKing: true, faithHegemony: false, sagaOfRenown: true });
    expect(twoPaths).not.toContain("Faith Hegemony");
    expect(twoPaths).toMatch(/High King \([^)]*\) or Saga of Renown/);
    const none = render({ highKing: false, faithHegemony: false, sagaOfRenown: false });
    expect(none).toContain("No victory path is on.");
    expect(none).not.toContain("Ways to win");
  });

  it("hides once turn 1 has ended", () => {
    const markup = renderToStaticMarkup(
      createElement(FirstTurnGuide, { turn: 2, step: 1, holdName: "Hrafnsvik", victoryRules: start.victoryRules })
    );
    expect(markup).toBe("");
  });
});
