import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FirstTurnGuide } from "../ui/FirstTurnGuide.js";

describe("first-turn guide", () => {
  it("names the next action at the start hold", () => {
    const markup = renderToStaticMarkup(
      createElement(FirstTurnGuide, { turn: 1, holdName: "Hrafnsvik" })
    );
    expect(markup).toContain("Recruit a warband or pick a building at Hrafnsvik.");
    expect(markup).not.toContain("Select one of your holds");
  });

  it("hides once turn 1 has ended", () => {
    const markup = renderToStaticMarkup(
      createElement(FirstTurnGuide, { turn: 2, holdName: "Hrafnsvik" })
    );
    expect(markup).toBe("");
  });
});
