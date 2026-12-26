import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BAND_COUNTERS, Icon } from "../ui/icons.js";
import { TopBand } from "../ui/TopBand.js";

const ZERO = { timber: 0, iron: 0, stone: 0, silver: 0 };
const noop = () => undefined;

describe("m12 band icons", () => {
  it("gives every resource and counter its own symbol", () => {
    const keys = Object.keys(BAND_COUNTERS) as (keyof typeof BAND_COUNTERS)[];
    expect(keys).toEqual(["timber", "iron", "stone", "silver", "renown", "victory", "research", "thralls"]);
    const drawings = keys.map((key) => renderToStaticMarkup(createElement(Icon, { name: BAND_COUNTERS[key].icon })));
    expect(new Set(drawings).size).toBe(keys.length);
    for (const drawing of drawings) expect(drawing).toContain('aria-hidden="true"');
  });

  it("renders chips and buttons with accessible names instead of words", () => {
    const html = renderToStaticMarkup(
      createElement(TopBand, {
        turnLabel: "Turn 1",
        seasonEffect: "Harvest",
        resources: { ...ZERO, timber: 140 },
        thralls: 0,
        getDeltas: () => ({ net: ZERO, production: ZERO, other: ZERO }),
        incomeKey: "0:p1",
        incomeBeforeTribute: false,
        renown: 5,
        renownTarget: 3000,
        victoryRows: [],
        research: 7,
        researchPerTurn: 4,
        undo: { disabled: true, tooltip: "Nothing to undo this turn", onClick: noop },
        advance: { label: "End turn", disabled: false, onClick: noop },
        army: { label: "Army", disabled: false, onClick: noop },
        holds: { label: "Holds", disabled: false, onClick: noop },
        progression: { label: "Progression", status: "8 ready", disabled: false, onClick: noop },
        religion: { label: "Faith", name: "Faith: Cult of Odin", disabled: false, onClick: noop },
        diplomacy: { label: "Diplomacy", disabled: false, onClick: noop },
        saveMenu: null,
        settingsMenu: null
      })
    );
    for (const name of [
      "Timber 140",
      "Iron 0",
      "Renown 5",
      "Victory progress",
      "Research 7, +4 per turn",
      "Undo",
      "End turn",
      "Save / Load",
      "Progression, 8 ready",
      "Faith: Cult of Odin",
      "Diplomacy",
      "Settings"
    ]) {
      expect(html).toContain(`aria-label="${name}"`);
    }
    expect(html).toContain('<span class="band-btn-label">Progression</span>');
    expect(html).toContain('<span class="band-btn-label">Faith</span>');
    expect(html).not.toContain("140 Timber");
  });
});
