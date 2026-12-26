import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  createInitialState,
  HexMap,
  TWIN_FJORDS_MAP,
  VISIBILITY_FOG,
  VISIBILITY_VISIBLE,
  type FactionVisibility
} from "@raventide/engine";
import {
  minimapTileOwners,
  minimapUnexploredColor,
  minimapWarbandMarkers
} from "../renderer/minimap.js";
import { FirstTurnGuide } from "../ui/FirstTurnGuide.js";
import { deferIncome, IncomeFigure, ResourceTip, resourceName } from "../ui/TopBand.js";
import { ProgressionModal } from "../ui/ProgressionModal.js";
import { buildSettlementSummary } from "../ui/summaries.js";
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

  const visibility = (tier: number): FactionVisibility => ({
    tiers: new Uint8Array(hexMap.tiles.length).fill(tier),
    stealthDetected: new Uint8Array(hexMap.tiles.length),
    exploredIndices: []
  });

  it("marks own warbands always and others only on visible tiles", () => {
    const open = state.warbands.map((w) => ({ ...w, embarked: true }));
    const own = open.filter((w) => w.factionId === "p1").map(() => "p1");
    expect(minimapWarbandMarkers(open, hexMap, visibility(VISIBILITY_FOG), "p1").map((m) => m.factionId)).toEqual(own);
    expect(minimapWarbandMarkers(open, hexMap, visibility(VISIBILITY_VISIBLE), "p1")).toHaveLength(open.length);
    expect(minimapWarbandMarkers(open, hexMap, null, "p1")).toHaveLength(open.length);
  });

  it("gives a stealthed enemy in Dense Forest no marker", () => {
    const forest = hexMap.tiles.find((t) => t.terrain === "DENSE_FOREST")!;
    const hidden = {
      ...state.warbands.find((w) => w.factionId === "p2")!,
      coord: { q: forest.q, r: forest.r },
      embarked: false
    };
    const seen = visibility(VISIBILITY_VISIBLE);
    expect(minimapWarbandMarkers([hidden], hexMap, seen, "p1")).toEqual([]);
    seen.stealthDetected.fill(1);
    expect(minimapWarbandMarkers([hidden], hexMap, seen, "p1")).toHaveLength(1);
  });

  it("shows no owner or settlement colour on explored but fogged tiles", () => {
    const enemy = state.settlements.find((s) => s.factionId === "p2")!;
    const fogged = new Uint8Array(hexMap.tiles.length).fill(VISIBILITY_FOG);
    const seen = new Uint8Array(hexMap.tiles.length).fill(VISIBILITY_VISIBLE);
    expect(minimapTileOwners(hexMap, [enemy], fogged, "p1").every((o) => o === null)).toBe(true);
    expect(minimapTileOwners(hexMap, [enemy], seen, "p1")).toContain("p2");
    expect(minimapTileOwners(hexMap, [enemy], null, "p1")).toContain("p2");
  });

  it("tints territory like the main map: own holds under fog, nothing on unexplored tiles", () => {
    const own = state.settlements.find((s) => s.factionId === "p1")!;
    const fogged = new Uint8Array(hexMap.tiles.length).fill(VISIBILITY_FOG);
    expect(minimapTileOwners(hexMap, [own], fogged, "p1")).toContain("p1");
    expect(minimapTileOwners(hexMap, [own], new Uint8Array(hexMap.tiles.length), "p1").every((o) => o === null)).toBe(true);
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


  it("shows the signed net income and hides a zero", () => {
    const html = (value: number) => renderToStaticMarkup(createElement(IncomeFigure, { resource: "timber", value }));
    expect(html(12)).toContain('data-testid="band-income-timber">+12<');
    expect(html(-3)).toContain("\u22123<");
    expect(html(0)).toBe("");
  });

  it("names the income in the resource accessible name", () => {
    expect(resourceName("Timber", 140, 12)).toBe("Timber 140, +12 per turn");
    expect(resourceName("Iron", 4, -3)).toBe("Iron 4, \u22123 per turn");
    expect(resourceName("Stone", 0, 0)).toBe("Stone 0");
    expect(resourceName("Stone", 0, undefined)).toBe("Stone 0");
    expect(resourceName("Silver", 90, 7, true)).toBe("Silver 90, +7 per turn, before tribute");
  });

  it("publishes the income only after a deferred computation that can be cancelled", () => {
    vi.useFakeTimers();
    const getDeltas = vi.fn(() => ({ net: { ...ZERO, timber: 12 }, production: ZERO, other: ZERO }));
    const publish = vi.fn();
    deferIncome(getDeltas, publish);
    expect(getDeltas).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(publish).toHaveBeenCalledWith({ ...ZERO, timber: 12 });
    deferIncome(getDeltas, publish)();
    vi.runAllTimers();
    expect(getDeltas).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it("publishes null instead of keeping a stale income when the projection throws", () => {
    vi.useFakeTimers();
    const publish = vi.fn();
    deferIncome(() => {
      throw new Error("bad state");
    }, publish);
    expect(() => vi.runAllTimers()).toThrow("bad state");
    expect(publish).toHaveBeenCalledWith(null);
    vi.useRealTimers();
  });

  it("renders the resource tip without numbers when the projection throws", () => {
    const html = renderToStaticMarkup(
      createElement(ResourceTip, {
        resourceKey: "silver",
        getDeltas: () => {
          throw new Error("bad state");
        },
        beforeTribute: false
      })
    );
    expect(html).toContain("band-tip-title");
    expect(html).not.toContain("Net per turn");
  });
});

describe("progression cards", () => {
  it("renders a 6-tree (102-node) vertical top-to-bottom layout with 3 lane headers, 7 tier rails, and Apex capstone", () => {
    const p1 = state.factions.find((f) => f.id === "p1")!;
    const html = renderToStaticMarkup(
      createElement(ProgressionModal, {
        faction: { ...p1, unlockedTraditions: ["RAID_SHIELD_DRILL"] },
        settlements: state.settlements,
        monthInSeason: 1,
        onUnlockTradition: () => {},
        onUnlockScience: () => {},
        onClose: () => {}
      })
    );
    expect(html).toContain("6 Trees (102 Nodes)");
    expect(html.match(/class="tree-selector-btn/g)).toHaveLength(3);
    expect(html.match(/class="tree-lane-header/g)).toHaveLength(3);
    expect(html.match(/class="tree-tier-rail-label/g)).toHaveLength(7);
    expect(html).toContain("apex-capstone");
    expect(html).toContain("SUPREME APEX");
    const cards = html.match(/<div[^>]*class="tree-node-card[^>]*>/g)!;
    expect(cards).toHaveLength(17);
    for (const card of cards) expect(card).not.toMatch(/tabindex|role=|aria-label/i);
    expect(html).toContain(">Unlocked<");
    expect(html).not.toContain("Owned");
  });

  it("lets keyboard users scroll the tree and names why a card is locked (including Any-N prereqs)", () => {
    const p1 = state.factions.find((f) => f.id === "p1")!;
    const html = renderToStaticMarkup(
      createElement(ProgressionModal, {
        faction: p1,
        settlements: state.settlements,
        monthInSeason: 1,
        onUnlockTradition: () => {},
        onUnlockScience: () => {},
        onClose: () => {}
      })
    );
    expect(html).toMatch(/<div class="tree-canvas-scroll"[^>]*tabindex="0"/);
    const locked = [...html.matchAll(/<button[^>]*aria-disabled="true"[^>]*>/g)].map((m) => m[0]);
    for (const button of locked) expect(button).not.toMatch(/\stitle=|\sdisabled=""/);
    const describedBy = locked.map((button) => button.match(/aria-describedby="([^"]+)"/)![1]!);
    expect(describedBy.length).toBeGreaterThan(0);
    for (const id of describedBy) expect(html).toMatch(new RegExp(`id="${id}"[^>]*>Requires `));
    expect(html).toContain("Requires any 2 of");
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

  it("subtracts casualties from the garrison on the card and in the stats", () => {
    const hold = { ...state.settlements.find((s) => s.factionId === "p1")!, garrisonCasualties: 0 };
    const view = { viewerFactionId: "p1", visible: true, owner: "Clan One", religiousUnrestTurns: 0 };
    const full = buildSettlementSummary(hold, view)!.garrison!;
    for (const [casualties, left] of [[7, full - 7], [full + 50, 0]] as const) {
      const hurt = { ...hold, garrisonCasualties: casualties };
      expect(buildSettlementSummary(hurt, view)!.garrison).toBe(left);
      const html = renderToStaticMarkup(createElement(HoldCard, { settlement: hurt, disabled: false, onOpen: () => {} }));
      expect(html).toContain(`Garrison </span>${left}</span>`);
    }
  });
});
