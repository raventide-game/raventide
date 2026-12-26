import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  createInitialState,
  getFoundingBlock,
  getFoundingCost,
  getVillageActionBlock,
  HexMap,
  TWIN_FJORDS_MAP,
  type GameState,
  type Warband
} from "@raventide/engine";
import { VillageActions } from "../ui/VillageActions.js";
import { FoundSettlementModal } from "../ui/FoundSettlementModal.js";

const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);

function stateWithWarbandOnVillage(): { state: GameState; warband: Warband } {
  const base = createInitialState(
    {
      seed: 11,
      mapId: map.id,
      factions: [
        { id: "p1", name: "Clan One", isHuman: true },
        { id: "p2", name: "Clan Two", isHuman: false, botPersonality: "MERCHANT_JARL" }
      ]
    },
    map
  );
  const village = base.villages[0]!;
  const own = base.warbands.find((w) => w.factionId === "p1")!;
  const warband: Warband = { ...own, coord: { ...village.coord }, remainingMp: 0 };
  return {
    state: { ...base, warbands: base.warbands.map((w) => (w.id === own.id ? warband : w)) },
    warband
  };
}

describe("village action controls", () => {
  it("shows each village action with its preview and the engine's disabled reason", () => {
    const { state, warband } = stateWithWarbandOnVillage();
    const village = state.villages[0]!;
    const markup = renderToStaticMarkup(
      createElement(VillageActions, { state, warband, village, busy: false, onAction: () => undefined })
    );
    for (const action of ["RAID", "CAPTURE", "RAZE"] as const) {
      const reason = getVillageActionBlock(state, warband, village, action);
      expect(reason).toContain("no remaining MP");
      expect(markup).toContain(reason!);
      expect(markup).toMatch(new RegExp(`data-testid="village-${action.toLowerCase()}-btn"[^>]*disabled`));
    }
  });

  it("shows the block reason once per action", () => {
    const { state, warband } = stateWithWarbandOnVillage();
    const village = state.villages[0]!;
    const markup = renderToStaticMarkup(
      createElement(VillageActions, { state, warband, village, busy: false, onAction: () => undefined })
    );
    expect(markup.split("has no remaining MP")).toHaveLength(5);
  });

  it("says a weak warband pays for tribute and the village pays each turn", () => {
    const { state, warband: stranded } = stateWithWarbandOnVillage();
    const warband = { ...stranded, remainingMp: 4 };
    const village = { ...state.villages[0]!, militia: 100_000 };
    const withStrongVillage = {
      ...state,
      villages: [village],
      warbands: state.warbands.map((w) => (w.id === warband.id ? warband : w))
    };
    const markup = renderToStaticMarkup(
      createElement(VillageActions, {
        state: withStrongVillage,
        warband,
        village,
        busy: false,
        onAction: () => undefined
      })
    );
    expect(markup).toContain("You pay");
    expect(markup).toContain("The village then pays you +4 Silver");
    expect(markup).toContain("each turn.");
    expect(markup).not.toContain("each month");
  });

  it("states the Silver shortfall of a weak warband once", () => {
    const { state, warband: stranded } = stateWithWarbandOnVillage();
    const warband = { ...stranded, remainingMp: 4 };
    const village = { ...state.villages[0]!, militia: 100_000 };
    const poor = {
      ...state,
      villages: [village],
      warbands: state.warbands.map((w) => (w.id === warband.id ? warband : w)),
      factions: state.factions.map((f) => (f.id === "p1" ? { ...f, treasury: { ...f.treasury, silver: 10 } } : f))
    };
    expect(getVillageActionBlock(poor, warband, village, "TRIBUTE")).toContain("from a weak warband");
    const markup = renderToStaticMarkup(
      createElement(VillageActions, { state: poor, warband, village, busy: false, onAction: () => undefined })
    );
    expect(markup).not.toContain("from a weak warband");
    expect(markup).toContain("not enough: need 50, have 10");
    expect(markup).toContain('id="village-tribute-reason"');
    expect(markup).toMatch(/data-testid="village-tribute-btn"[^>]*aria-describedby="village-tribute-reason"/);
  });

  it("shows the founding cost with its resource icons and the disabled reason", () => {
    const { state, warband: stranded } = stateWithWarbandOnVillage();
    const warband = { ...stranded, remainingMp: 4 };
    const p1 = { ...state.factions.find((f) => f.id === "p1")!, treasury: { timber: 0, iron: 0, stone: 0, silver: 0 } };
    const source = state.settlements.find((s) => s.factionId === "p1")!;
    const markup = renderToStaticMarkup(
      createElement(FoundSettlementModal, {
        state,
        map,
        faction: p1,
        warband,
        sources: [source],
        sourceId: source.id,
        busy: false,
        onSourceChange: () => undefined,
        onFound: () => undefined,
        onClose: () => undefined
      })
    );
    const cost = getFoundingCost(p1);
    expect(markup).toContain(`not enough: need ${cost.silver}, have 0`);
    expect(markup).toContain('data-testid="found-settlement-btn"');
    const reason = getFoundingBlock(state, map, p1, warband, source, state);
    expect(reason).toContain("Founding needs");
    expect(markup).toContain("Founding needs");
    expect(markup).toMatch(/data-testid="found-settlement-btn"[^>]*disabled/);
  });
});
