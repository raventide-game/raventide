import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DILEMMA_BY_ID, type FactionState } from "@raventide/engine";
import { DilemmaModal } from "../ui/DilemmaModal.js";

function renderDilemma(): string {
  const dilemmaId = Object.keys(DILEMMA_BY_ID)[0]!;
  const faction = {
    id: "clan-bjorn",
    name: "Clan Bjorn",
    treasury: { timber: 0, iron: 0, stone: 0, silver: 999 },
    religion: { faithPath: "NONE" },
    pendingDilemmas: [
      { instanceId: "d-1", dilemmaId, factionId: "clan-bjorn", settlementId: "s-1", createdTurn: 1 }
    ]
  } as unknown as FactionState;
  return renderToStaticMarkup(
    createElement(DilemmaModal, {
      faction,
      settlements: [],
      delayedConsequences: [],
      currentTurn: 2,
      onResolveDilemma: () => undefined,
      onClose: () => undefined
    })
  );
}

describe("dilemma option buttons", () => {
  it("give each option button its own accessible name", () => {
    const spec = DILEMMA_BY_ID[Object.keys(DILEMMA_BY_ID)[0]!]!;
    const markup = renderDilemma();
    const names = [...markup.matchAll(/<button[^>]*aria-label="([^"]*)"/g)].map((m) => m[1]);
    expect(names).toHaveLength(spec.options.length);
    expect(new Set(names).size).toBe(names.length);
    for (const opt of spec.options) {
      expect(names.some((name) => name?.includes(opt.label))).toBe(true);
    }
  });
});
