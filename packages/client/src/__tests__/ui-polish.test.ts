import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createInitialState, HexMap, TWIN_FJORDS_MAP, VISIBILITY_VISIBLE } from "@raventide/engine";
import { minimapUnexploredColor, minimapWarbandMarkers } from "../renderer/minimap.js";
import { FirstTurnGuide } from "../ui/FirstTurnGuide.js";
import { TopBand } from "../ui/TopBand.js";
import { mapThumbnail } from "../ui/mapThumbnail.js";
import { HoldCard } from "../ui/HoldCard.js";

const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
const state = createInitialState(
  {
    seed: 17001,
    mapId: "twin-fjords",
    factions: [
      { id: "p1", name: "Clan One", isHuman: true },
      { id: "p2", name: "Clan Two", isHuman: false, botPersonality: "MERCHANT_JARL" }
    ]
  },
  hexMap
);

describe("minimap fog and warbands", () => {
  it("paints unexplored tiles as light parchment that varies by tile", () => {
    const colours = Array.from({ length: 40 }, (_, i) => minimapUnexploredColor(i));
    expect(new Set(colours).size).toBeGreaterThan(2);
    for (const c of colours) {
      expect(c >> 16).toBeGreaterThan(0x90);
      expect(c >> 16).toBeGreaterThan(c & 0xff);
    }
    expect(minimapUnexploredColor(7)).toBe(minimapUnexploredColor(7));
  });

  it("marks own warbands always and others only on visible tiles", () => {
    const tiers = new Uint8Array(hexMap.tiles.length);
    expect(minimapWarbandMarkers(state.warbands, hexMap, tiers, "p1").map((m) => m.factionId)).toEqual(
      state.warbands.filter((w) => w.factionId === "p1").map(() => "p1")
    );
    tiers.fill(VISIBILITY_VISIBLE);
    expect(minimapWarbandMarkers(state.warbands, hexMap, tiers, "p1")).toHaveLength(state.warbands.length);
    expect(minimapWarbandMarkers(state.warbands, hexMap, null, "p1")).toHaveLength(state.warbands.length);
  });
});

describe("first-turn guide compactness", () => {
  it("shows only the current step until the reader asks for more", () => {
    const markup = renderToStaticMarkup(
      createElement(FirstTurnGuide, { turn: 1, step: 2, holdName: "Hrafnsvik", victoryRules: state.victoryRules })
    );
    expect(markup.match(/<li[^>]*hidden/g)).toHaveLength(2);
    expect(markup).toContain('data-testid="first-turn-more"');
    expect(markup).toContain('aria-expanded="false"');
    expect(markup).toContain("Goal: High King, Faith Hegemony, or Saga of Renown");
  });
});

describe("top band income", () => {
  const ZERO = { timber: 0, iron: 0, stone: 0, silver: 0 };
  const noop = () => undefined;
  const button = { label: "x", disabled: false, onClick: noop };

  it("shows the signed net income beside each resource and hides a zero", () => {
    const html = renderToStaticMarkup(
      createElement(TopBand, {
        turnLabel: "Turn 1",
        seasonEffect: "",
        resources: { ...ZERO, timber: 140 },
        thralls: 0,
        getDeltas: () => ({ net: { ...ZERO, timber: 12, iron: -3 }, production: ZERO, other: ZERO }),
        renown: 0,
        renownTarget: null,
        victoryRows: [],
        research: 0,
        researchPerTurn: 0,
        undo: { disabled: true, tooltip: "", onClick: noop },
        advance: null,
        army: button,
        holds: button,
        progression: button,
        religion: button,
        diplomacy: button,
        saveMenu: null,
        settingsMenu: null
      })
    );
    expect(html).toContain('data-testid="band-income-timber">+12<');
    expect(html).toContain('data-testid="band-income-iron">\u22123<');
    expect(html).not.toContain("band-income-stone");
  });
});

describe("setup and holds", () => {
  it("draws every built-in map tile and start in its thumbnail", () => {
    const thumbnail = mapThumbnail(TWIN_FJORDS_MAP);
    const squares = thumbnail.paths.reduce((sum, p) => sum + p.d.split("M").length - 1, 0);
    expect(squares).toBe(TWIN_FJORDS_MAP.tiles.length);
    expect(thumbnail.starts).toHaveLength(TWIN_FJORDS_MAP.starts.length);
    expect(thumbnail.viewBox.split(" ").every((n) => Number.isFinite(Number(n)))).toBe(true);
  });

  it("shows tier, food, garrison and build queue on a hold card", () => {
    const hold = { ...state.settlements.find((s) => s.factionId === "p1")!, food: 321, constructions: [] };
    const html = renderToStaticMarkup(createElement(HoldCard, { settlement: hold, disabled: false, onOpen: () => {} }));
    expect(html).toContain(`(Hall tier ${hold.hallTier})`);
    for (const label of ["Food", "Garrison", "Build queue"]) expect(html).toContain(label);
    expect(html).toContain("321");
    expect(html).toContain("Idle");
  });
});
