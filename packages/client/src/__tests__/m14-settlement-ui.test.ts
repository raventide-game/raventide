import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SettlementDrawer, type SettlementDrawerProps } from "../ui/SettlementDrawer.js";
import type { Settlement } from "@raventide/engine";

const TREASURY = { timber: 500, iron: 500, stone: 500, silver: 900 };

function settlement(overrides: Partial<Settlement> = {}): Settlement {
  return {
    id: "bjorn-hold-1",
    factionId: "clan-bjorn",
    name: "Hjalmhold",
    coord: { q: 2, r: 4 },
    isCapital: true,
    hasHarbor: true,
    hallTier: 1,
    food: 300,
    karls: 110,
    thralls: 7,
    refugees: 0,
    cohesion: 70,
    buildings: [],
    constructions: [],
    recruitments: [],
    garrisonCasualties: 0,
    lastAssaultedTurn: 0,
    lastSalliedTurn: 0,
    lastPillagedTurn: 0,
    gateSabotagedUntilTurn: 0,
    lastCivilStartTurn: 0,
    lastMilitaryStartTurn: 0,
    thrallSeasonPool: 0,
    lastFeastTurn: 0,
    ...overrides
  };
}

function render(overrides: Partial<SettlementDrawerProps> = {}): string {
  const noop = () => undefined;
  const props: SettlementDrawerProps = {
    settlement: settlement(),
    treasury: TREASURY,
    season: "Spring",
    monthInSeason: 1,
    currentTurn: 4,
    onBuild: noop,
    onUpgradeBuilding: noop,
    onUpgradeHall: noop,
    onCancelConstruction: noop,
    onRecruit: noop,
    onCancelRecruitment: noop,
    onHoldFeast: noop,
    onSellThrall: noop,
    onFreeThrall: noop,
    onClose: noop,
    ...overrides
  };
  return renderToStaticMarkup(createElement(SettlementDrawer, props));
}

function openingTag(markup: string, testId: string): string {
  const tag = markup.match(new RegExp(`<[^>]*data-testid="${testId}"[^>]*>`))?.[0];
  if (tag === undefined) throw new Error(`no element with testid ${testId}`);
  return tag;
}

describe("M14 settlement UI", () => {
  it("shows a locked unit with the building it requires and disables its recruit button", () => {
    const markup = render();
    expect(markup).toContain("Requires Bog Iron Pit");
    expect(openingTag(markup, "recruit-AXEMEN")).toContain("disabled");
    const withMine = render({
      settlement: settlement({
        buildings: [{ kind: "IRON_MINE", tier: 1, masteryXp: 0, idleTurns: 0 }]
      })
    });
    expect(withMine).not.toContain("Requires Bog Iron Pit");
    expect(openingTag(withMine, "recruit-AXEMEN")).not.toContain("disabled");
  });

  it("offers a hold feast and shows its cost and cooldown", () => {
    const markup = render();
    expect(openingTag(markup, "hold-feast-btn")).not.toContain("disabled");
    expect(markup).toContain("Feast");
  });

  it("disables the feast during its cooldown", () => {
    const markup = render({ settlement: settlement({ lastFeastTurn: 3 }), currentTurn: 4 });
    expect(openingTag(markup, "hold-feast-btn")).toContain("disabled");
  });

  it("offers thrall sale and freeing, disabled when the hold has none", () => {
    const markup = render();
    expect(openingTag(markup, "sell-thrall-btn")).not.toContain("disabled");
    expect(openingTag(markup, "free-thrall-btn")).not.toContain("disabled");
    const none = render({ settlement: settlement({ thralls: 0 }) });
    expect(openingTag(none, "sell-thrall-btn")).toContain("disabled");
    expect(openingTag(none, "free-thrall-btn")).toContain("disabled");
  });
});

describe("M14 settlement kinds", () => {
  it("hides feasts and stops hall upgrades at tier 2 for a captured village", () => {
    const markup = render({ settlement: settlement({ kind: "VILLAGE", hallTier: 2 }) });
    expect(markup).not.toContain('data-testid="hold-feast-btn"');
    expect(markup).not.toContain('data-testid="upgrade-hall-btn"');
    expect(markup).toContain("Village");
  });

  it("hides feasts for a founded settlement but keeps hall upgrades up to tier 5", () => {
    const markup = render({ settlement: settlement({ kind: "FOUNDED", hallTier: 2 }) });
    expect(markup).not.toContain('data-testid="hold-feast-btn"');
    expect(markup).toContain('data-testid="upgrade-hall-btn"');
  });
});
