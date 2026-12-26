import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createLord, type Settlement, type Warband } from "@raventide/engine";
import { ArmyBar } from "../ui/ArmyBar.js";
import { ArmyRecruitPanel } from "../ui/ArmyRecruitPanel.js";
import { LordSkillTreeModal } from "../ui/LordSkillTreeModal.js";
import { RecruitLordPanel } from "../ui/RecruitLordPanel.js";
import { buildTurnReportLines } from "../ui/turnReportLines.js";

const HOLD = {
  id: "hold-1",
  factionId: "clan-bjorn",
  name: "Hrafnsvik",
  coord: { q: 1, r: 1 },
  hallTier: 2,
  karls: 140,
  food: 200,
  buildings: [
    { kind: "TRAINING_YARD", tier: 2, masteryXp: 0, idleTurns: 0 },
    { kind: "STABLES", tier: 2, masteryXp: 0, idleTurns: 0 }
  ],
  recruitments: []
} as unknown as Settlement;

const TREASURY = { timber: 200, iron: 200, stone: 100, silver: 600 };

const WARBAND: Warband = {
  id: "clan-bjorn-hird",
  factionId: "clan-bjorn",
  name: "Clan Bjorn Hird",
  coord: { q: 1, r: 1 },
  regiments: [
    { id: "r1", kind: "SHIELDMAIDENS", count: 55, maxCount: 70, xp: 140, gearTier: 1, turnsSinceCombat: 0, peakRank: 2 },
    { id: "r2", kind: "HEAVY_CAVALRY", count: 40, maxCount: 40, xp: 0, gearTier: 0, turnsSinceCombat: 0, peakRank: 1 }
  ],
  commander: createLord("lord-1", "Jarl Sigurd", "WARLORD"),
  maxMp: 40,
  remainingMp: 40,
  embarked: false,
  fleetMode: "naval_shallow",
  fieldDrill: false
};

describe("Total War Army View & Lord Skill Tree UI", () => {
  it("renders Lord portrait, level, skill-point badge, stances, unit cards, and upkeep in ArmyBar", () => {
    const html = renderToStaticMarkup(
      createElement(ArmyBar, {
        warband: WARBAND,
        supplyingSettlements: [HOLD],
        treasury: TREASURY,
        season: "Summer",
        currentTurn: 4,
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

    expect(html).toContain("Jarl Sigurd");
    expect(html).toContain('data-testid="army-lord-sp-badge"');
    expect(html).toContain('data-testid="stance-btn-FORCED_MARCH"');
    expect(html).toContain('data-testid="stance-btn-ENCAMP"');
    expect(html).toContain('data-testid="army-unit-card-r1"');
    expect(html).toContain('data-testid="army-unit-card-r2"');
    expect(html).toContain("6s"); // 2s Shieldmaidens + 4s Heavy Cavalry upkeep
    expect(html).toContain("In Supply: Hrafnsvik");
  });

  it("displays unit families and evolution chains (Shield Line, Heavy Infantry, Mounted, Ranged) in ArmyRecruitPanel", () => {
    const html = renderToStaticMarkup(
      createElement(ArmyRecruitPanel, {
        warband: WARBAND,
        supplyingSettlements: [HOLD],
        treasury: TREASURY,
        onRecruit: () => {},
        onClose: () => {}
      })
    );

    expect(html).toContain("Shield Line");
    expect(html).toContain("Heavy Infantry");
    expect(html).toContain("Mounted");
    expect(html).toContain("Shieldmaidens");
    expect(html).toContain("Valkyrie Chosen");
    expect(html).toContain("Jarl&#x27;s Cataphracts");
    expect(html).toContain("Valkyrie Lancers");
    expect(html).toContain("Requires Royal Riding Hall");
  });

  it("renders the vertical 3-column Blue / Red / Yellow Lord Skill Tree modal", () => {
    const html = renderToStaticMarkup(
      createElement(LordSkillTreeModal, {
        lord: WARBAND.commander!,
        warbandName: WARBAND.name,
        onUnlockSkill: () => {},
        onClose: () => {}
      })
    );

    expect(html).toContain('data-testid="lord-line-BLUE"');
    expect(html).toContain('data-testid="lord-line-RED"');
    expect(html).toContain('data-testid="lord-line-YELLOW"');
    expect(html).toContain("1 Skill Point");
    expect(html).toContain('data-testid="lord-skill-BLUE_ROUTE_MARCHER"');
    expect(html).toContain('data-testid="lord-skill-RED_SHIELDWALL"');
    expect(html).toContain('data-testid="lord-skill-YELLOW_CHAMPION"');
  });

  it("renders all 4 Lord archetypes and nearby-army jump button in RecruitLordPanel", () => {
    const html = renderToStaticMarkup(
      createElement(RecruitLordPanel, {
        settlement: HOLD,
        treasury: TREASURY,
        nearbyArmies: [WARBAND],
        onSelectArchetype: () => {},
        onOpenArmyRecruit: () => {}
      })
    );

    expect(html).toContain('data-testid="jump-army-recruit-clan-bjorn-hird"');
    expect(html).toContain('data-testid="recruit-lord-WARLORD"');
    expect(html).toContain('data-testid="recruit-lord-SHIELDMAIDEN_CAPTAIN"');
    expect(html).toContain('data-testid="recruit-lord-SEIDR_SKALD"');
    expect(html).toContain('data-testid="recruit-lord-RAIDER_CAPTAIN"');
  });

  it("shows replenishment status, Vanguard badge, family filters, active Lord bonuses, and LORD_LEVELED_UP in turn report", () => {
    const barHtml = renderToStaticMarkup(
      createElement(ArmyBar, {
        warband: WARBAND,
        supplyingSettlements: [HOLD],
        treasury: TREASURY,
        season: "Summer",
        currentTurn: 4,
        isBesieging: false,
        recruitOpen: true,
        statusMessage: { kind: "ok", message: "Stance updated" },
        onToggleRecruit: () => {},
        onOpenLordSkills: () => {},
        onRecruit: () => {},
        onCancelRecruitment: () => {},
        onSetStance: () => {},
        onDisbandRegiment: () => {},
        onAppointLord: () => {}
      })
    );
    expect(barHtml).toContain("Replenish +12%/t");
    expect(barHtml).toContain("army-card-vanguard");
    expect(barHtml).toContain('data-testid="army-status-toast"');
    expect(barHtml).toContain('data-testid="recruit-filter-MOUNTED"');
    expect(barHtml).toContain('data-testid="recruit-available-only"');

    // Tier-gate lock message must stay visible even when Lord has 0 unspent skill points
    const zeroSpLord = {
      ...createLord("lord-2", "Ragnar", "RAIDER_CAPTAIN"),
      skillPoints: 0
    };
    const treeHtml = renderToStaticMarkup(
      createElement(LordSkillTreeModal, {
        lord: zeroSpLord,
        warbandName: WARBAND.name,
        onUnlockSkill: () => {},
        onClose: () => {}
      })
    );
    expect(treeHtml).toContain('data-testid="lord-active-bonuses"');
    expect(treeHtml).toContain("Requires 2 pts in Campaign &amp; Logistics (0/2)");

    const lines = buildTurnReportLines(
      { timber: 10, iron: 10, stone: 10, silver: 10 },
      { timber: 10, iron: 10, stone: 10, silver: 10 },
      [
        {
          kind: "LORD_LEVELED_UP",
          factionId: "clan-bjorn",
          message: "Jarl Sigurd reached Level 2 (+1 skill point)"
        }
      ],
      "clan-bjorn"
    );
    expect(lines.some((l) => l.includes("Jarl Sigurd reached Level 2"))).toBe(true);
  });
});
