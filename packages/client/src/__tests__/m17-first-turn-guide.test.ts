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

  it("describes march input without right-click or Enter as the only path", () => {
    const markup = renderToStaticMarkup(
      createElement(FirstTurnGuide, { turn: 1, holdName: "Hrafnsvik" })
    );
    expect(markup).not.toContain("right-click");
    expect(markup).not.toContain("press Enter");
    expect(markup).toContain("tap or click a highlighted hex to preview the march, then press Confirm");
  });

  it("hides once turn 1 has ended", () => {
    const markup = renderToStaticMarkup(
      createElement(FirstTurnGuide, { turn: 2, holdName: "Hrafnsvik" })
    );
    expect(markup).toBe("");
  });
});
