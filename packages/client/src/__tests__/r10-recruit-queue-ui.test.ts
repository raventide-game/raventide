import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  createLord,
  REGIMENT_RECRUIT_SPECS,
  type Settlement,
  type Warband,
  type WarbandRecruitmentOrder
} from "@raventide/engine";
import { ArmyBar } from "../ui/ArmyBar.js";
import { ArmyRecruitPanel } from "../ui/ArmyRecruitPanel.js";

const HOLD = {
  id: "hold-1",
  factionId: "clan-bjorn",
  name: "Hrafnsvik",
  coord: { q: 1, r: 1 },
  hallTier: 1,
  karls: 110,
  food: 130,
  buildings: [{ kind: "TRAINING_YARD", tier: 1, masteryXp: 0, idleTurns: 0 }],
  recruitments: []
} as unknown as Settlement;

const makeOrder = (
  id: string,
  kind: "SHIELDMAIDENS" | "SCOUTS",
  quarterTurnsLeft: number
): WarbandRecruitmentOrder => ({
  id,
  regimentKind: kind,
  settlementId: HOLD.id,
  startedTurn: 1,
  quarterTurnsLeft,
  totalQuarterTurns: REGIMENT_RECRUIT_SPECS[kind].quarterTurns,
  costPaid: REGIMENT_RECRUIT_SPECS[kind]
});

const makeWarband = (recruitments: readonly WarbandRecruitmentOrder[]): Warband => ({
  id: "clan-bjorn-hird",
  factionId: "clan-bjorn",
  name: "Clan Bjorn Hird",
  coord: { q: 1, r: 1 },
  regiments: [
    { id: "r1", kind: "HIRD_WARRIORS", count: 80, maxCount: 80, xp: 0, gearTier: 0, turnsSinceCombat: 0, peakRank: 1 }
  ],
  commander: createLord("lord-1", "Jarl of Hrafnsvik", "WARLORD"),
  maxMp: 40,
  remainingMp: 40,
  embarked: false,
  fleetMode: "naval_shallow",
  fieldDrill: false,
  ...(recruitments.length > 0 ? { recruitments } : {})
});

const renderBar = (recruitments: readonly WarbandRecruitmentOrder[], silver = 500, currentTurn = 2) =>
  renderToStaticMarkup(
    createElement(ArmyBar, {
      warband: makeWarband(recruitments),
      supplyingSettlements: [HOLD],
      treasury: { timber: 0, iron: 50, stone: 0, silver },
      season: "Spring",
      currentTurn,
      isBesieging: false,
      recruitOpen: false,
      onToggleRecruit: () => {},
      onOpenLordSkills: () => {},
      onRecruit: () => {},
      onCancelRecruitment: () => {},
      onSetStance: () => {},
      onDisbandRegiment: () => {},
      onAppointLord: () => {}
    })
  );

const renderPanel = (silver = 500) =>
  renderToStaticMarkup(
    createElement(ArmyRecruitPanel, {
      warband: makeWarband([]),
      supplyingSettlements: [HOLD],
      treasury: { timber: 0, iron: 50, stone: 0, silver },
      onRecruit: () => {},
      onClose: () => {}
    })
  );

describe("R10 army recruit queue", () => {
  it("counts fractional turns left across queued units and shows progress", () => {
    const markup = renderBar([
      makeOrder("a", "SHIELDMAIDENS", 1),
      makeOrder("b", "SCOUTS", 1),
      makeOrder("c", "SHIELDMAIDENS", 4)
    ]);
    const turns = [...markup.matchAll(/([\d.]+) turns? left/g)].map((m) => m[1]);
    expect(turns).toEqual(["0.25", "0.5", "1.5"]);
    expect(markup).toContain('<progress class="army-card-progress" max="4" value="3"');
  });

  it("promises a full refund only in the order turn", () => {
    const queue = [makeOrder("a", "SHIELDMAIDENS", 3), makeOrder("b", "SHIELDMAIDENS", 4)];
    expect(renderBar(queue, 500, 1).match(/Full Refund/g)).toHaveLength(2);
    expect(renderBar(queue, 500, 2)).not.toContain("Full Refund");
  });

  it("offers quick scout hire and a quantity of 1 to 5 per unit", () => {
    const markup = renderPanel();
    expect(markup).toContain('data-testid="hire-scouts-3"');
    const select = markup.split('data-testid="recruit-qty-SCOUTS"')[1]!.split("</select>")[0]!;
    expect(select.match(/<option/g)).toHaveLength(5);
  });

  it("shows the cost of a quick hire and marks what is short", () => {
    const button = renderPanel(30).split('data-testid="hire-scouts-3"')[1]!.split("</button>")[0]!;
    const cost = REGIMENT_RECRUIT_SPECS.SCOUTS.silver * 3;
    expect(button).toContain(`not enough: need ${cost}, have 30`);
    expect(button).toContain('data-resource="karls"');
  });

  it("disables a quick hire the player cannot pay", () => {
    const markup = renderPanel(30);
    expect(markup).toMatch(/data-testid="hire-scouts-3"[^>]*disabled/);
    expect(markup).not.toMatch(/data-testid="hire-scouts-1"[^>]*disabled/);
  });
});
