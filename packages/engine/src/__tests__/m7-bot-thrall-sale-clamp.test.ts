import { describe, expect, it } from "vitest";
import {
  applyTurnBatch,
  createInitialState,
  DILEMMA_CATALOG,
  HexMap,
  TsBotPlanner,
  TWIN_FJORDS_MAP,
  type GameState
} from "../index.js";

const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);

function stagedMerchantState(dilemmaId: string, thralls: number): GameState {
  const base = createInitialState(
    {
      seed: 3,
      mapId: map.id,
      factions: [
        { id: "merchant", name: "Merchant", isHuman: false, botPersonality: "MERCHANT_JARL" },
        { id: "rival", name: "Rival", isHuman: false, botPersonality: "BERSERKER_RAIDER" }
      ]
    },
    map
  );
  const home = base.settlements.find((s) => s.factionId === "merchant")!;
  return {
    ...base,
    settlements: base.settlements.map((s) => (s.id === home.id ? { ...s, thralls } : s)),
    factions: base.factions.map((f) =>
      f.id === "merchant"
        ? {
            ...f,
            pendingDilemmas: [
              {
                instanceId: `${dilemmaId}-1`,
                dilemmaId,
                factionId: "merchant",
                settlementId: home.id,
                createdTurn: base.turn
              }
            ]
          }
        : f
    )
  };
}

describe("M7 bot thrall sale clamp", () => {
  const thrallDilemmaIds = DILEMMA_CATALOG.filter((spec) =>
    spec.options.some((opt) => (opt.immediate.thralls ?? 0) < 0)
  ).map((spec) => spec.id);

  it.each(thrallDilemmaIds)(
    "never sells more thralls than the hold has after dilemma %s",
    (dilemmaId) => {
      const state = stagedMerchantState(dilemmaId, 14);
      const commands = new TsBotPlanner().planAllBotsTurn(state, map);
      expect(() => applyTurnBatch(state, { turn: state.turn, commands }, map)).not.toThrow();
    }
  );
});
