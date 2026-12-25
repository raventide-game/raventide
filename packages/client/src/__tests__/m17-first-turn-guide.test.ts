import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createInitialState, HexMap, TWIN_FJORDS_MAP, type GameState } from "@raventide/engine";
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
      createElement(FirstTurnGuide, { turn: 1, step: 1, holdName: "Hrafnsvik", renownTarget: 5000 })
    );
    expect(markup).toContain("Recruit a warband or pick a building at Hrafnsvik.");
    expect(markup).not.toContain("Select one of your holds");
  });

  it("describes march input without right-click or Enter as the only path", () => {
    const markup = renderToStaticMarkup(
      createElement(FirstTurnGuide, { turn: 1, step: 1, holdName: "Hrafnsvik", renownTarget: 5000 })
    );
    expect(markup).not.toContain("right-click");
    expect(markup).not.toContain("press Enter");
    expect(markup).toContain("tap or click a highlighted hex to preview the march, then press Confirm");
  });

  it("shows the game's renown target and the end-turn step", () => {
    const markup = renderToStaticMarkup(
      createElement(FirstTurnGuide, { turn: 1, step: 1, holdName: "Hrafnsvik", renownTarget: 1500 })
    );
    expect(markup).toContain("Saga of Renown (1500 renown");
    expect(markup).toContain("Press End turn to finish the turn.");
    expect(markup).not.toContain("Advance");
  });

  it("marks only the current step and keeps its number", () => {
    const markup = renderToStaticMarkup(
      createElement(FirstTurnGuide, { turn: 1, step: 2, holdName: "Hrafnsvik", renownTarget: 5000 })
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

  it("counts a march from the spent movement points, not from the order list", () => {
    expect(factionHasMarched(start, "p1")).toBe(false);
    const own = start.warbands.find((w) => w.factionId === "p1")!;
    const marched: GameState = {
      ...start,
      warbands: start.warbands.map((w) => (w.id === own.id ? { ...w, remainingMp: w.remainingMp - 1 } : w))
    };
    expect(factionHasMarched(marched, "p1")).toBe(true);
    expect(factionHasMarched(marched, "p2")).toBe(false);
  });

  it("does not count Field Drill as a march", () => {
    const drilled: GameState = {
      ...start,
      warbands: start.warbands.map((w) => (w.factionId === "p1" ? { ...w, fieldDrill: true, remainingMp: 0 } : w))
    };
    expect(factionHasMarched(drilled, "p1")).toBe(false);
  });

  it("hides once turn 1 has ended", () => {
    const markup = renderToStaticMarkup(
      createElement(FirstTurnGuide, { turn: 2, step: 1, holdName: "Hrafnsvik", renownTarget: 5000 })
    );
    expect(markup).toBe("");
  });
});
