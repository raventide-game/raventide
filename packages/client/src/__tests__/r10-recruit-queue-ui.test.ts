import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { REGIMENT_RECRUIT_SPECS, type RecruitmentOrder, type Settlement } from "@raventide/engine";
import { RecruitTab } from "../ui/RecruitTab.js";

const order = (id: string, kind: "SPEARMEN" | "SCOUTS", halfTurnsLeft: number): RecruitmentOrder => ({
  id,
  regimentKind: kind,
  buildingKind: REGIMENT_RECRUIT_SPECS[kind].buildingKind,
  startedTurn: 1,
  halfTurnsLeft,
  costPaid: REGIMENT_RECRUIT_SPECS[kind]
});

const render = (recruitments: readonly RecruitmentOrder[], silver = 500, currentTurn = 2) =>
  renderToStaticMarkup(
    createElement(RecruitTab, {
      settlement: { karls: 110, food: 130, buildings: [], recruitments } as unknown as Settlement,
      treasury: { timber: 0, iron: 0, stone: 0, silver },
      currentTurn,
      onRecruit: () => {},
      onCancelRecruitment: () => {}
    })
  );

describe("R10 recruit queue", () => {
  it("counts turns left along each training lane and shows progress", () => {
    const markup = render([order("a", "SPEARMEN", 1), order("b", "SCOUTS", 1), order("c", "SPEARMEN", 4)]);
    const turns = [...markup.matchAll(/([\d.]+) turns? left/g)].map((m) => m[1]);
    expect(turns).toEqual(["0.5", "0.5", "2.5"]);
    expect(markup).toContain('<progress max="4" value="3"');
  });

  it("promises a full refund only in the order turn", () => {
    const queue = [order("a", "SPEARMEN", 3), order("b", "SPEARMEN", 4)];
    expect(render(queue, 500, 1).match(/Full Refund/g)).toHaveLength(2);
    expect(render(queue, 500, 2)).not.toContain("Full Refund");
  });

  it("offers quick scout hire and a quantity of 1 to 5 per unit", () => {
    const markup = render([]);
    expect(markup).toContain('data-testid="hire-scouts-3"');
    const select = markup.split('data-testid="recruit-qty-SCOUTS"')[1]!.split("</select>")[0]!;
    expect(select.match(/<option/g)).toHaveLength(5);
    expect(markup).not.toContain('data-testid="recruit-queue"');
  });

  it("shows the cost of a quick hire and marks what is short", () => {
    const button = render([], 30).split('data-testid="hire-scouts-3"')[1]!.split("</button>")[0]!;
    const cost = REGIMENT_RECRUIT_SPECS.SCOUTS.silver * 3;
    expect(button).toContain(`not enough: need ${cost}, have 30`);
    expect(button).toContain('data-resource="karls"');
  });

  it("disables a quick hire the player cannot pay", () => {
    const markup = render([], 30);
    expect(markup).toMatch(/data-testid="hire-scouts-3"[^>]*disabled/);
    expect(markup).not.toMatch(/data-testid="hire-scouts-1"[^>]*disabled/);
  });
});
