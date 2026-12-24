import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  createInitialState,
  DEFAULT_RENOWN_TARGET,
  HexMap,
  TWIN_FJORDS_MAP,
  type GameState,
  type VictoryResult
} from "@raventide/engine";
import { buildVictoryProgressRows, renownTooltipText } from "../ui/victoryProgress.js";
import { VictoryOverlay } from "../ui/VictoryOverlay.js";

const base: GameState = createInitialState(
  {
    seed: 79301,
    mapId: "twin-fjords",
    factions: [
      { id: "p1", name: "Clan One", isHuman: true },
      { id: "p2", name: "Clan Two", isHuman: false, botPersonality: "MERCHANT_JARL" }
    ]
  },
  HexMap.fromDefinition(TWIN_FJORDS_MAP)
);

function rowLabels(state: GameState, factionId: string): string[] {
  return buildVictoryProgressRows(state, factionId).map((row) => row.label);
}

describe("M11b victory progress counts full holds only", () => {
  it("ignores captured villages and founded settlements in the hold count", () => {
    const withoutVillage = buildVictoryProgressRows(base, "p1");
    const owned = base.settlements.find((s) => s.factionId === "p1")!;
    const villageHold = { ...owned, id: "village-capture", kind: "VILLAGE" as const };
    const withVillage: GameState = { ...base, settlements: [...base.settlements, villageHold] };
    expect(buildVictoryProgressRows(withVillage, "p1")).toEqual(withoutVillage);
  });
});

describe("M11b renown tooltip", () => {
  it("names the Saga of Renown target when that path is enabled", () => {
    const text = renownTooltipText(DEFAULT_RENOWN_TARGET);
    expect(text).toContain(`${DEFAULT_RENOWN_TARGET} renown`);
    expect(text).toContain("turn 480");
    expect(text).toContain("must hold a settlement");
  });

  it("does not mention a target when the Saga of Renown path is disabled", () => {
    expect(renownTooltipText(null)).not.toContain("Saga");
  });
});

describe("M11b victory progress rows", () => {
  it("lists only the enabled victory paths", () => {
    expect(rowLabels(base, "p1")).toEqual(["High King", "Faith Hegemony", "Saga of Renown"]);
    const saga = {
      ...base,
      victoryRules: { ...base.victoryRules, highKing: false, faithHegemony: false }
    };
    expect(rowLabels(saga, "p1")).toEqual(["Saga of Renown"]);
  });

  it("shows renown against the target", () => {
    const withRenown = {
      ...base,
      factions: base.factions.map((f) => (f.id === "p1" ? { ...f, renown: 120 } : f))
    };
    const saga = buildVictoryProgressRows(withRenown, "p1").find((r) => r.path === "SAGA_OF_RENOWN");
    expect(saga?.detail).toContain(`120/${base.victoryRules.renownTarget} renown`);
  });

  it("keeps other factions' settlement counts and standing out of the saga progress", () => {
    const rival = {
      ...base,
      factions: base.factions.map((f) =>
        f.id === "p1" ? { ...f, renown: 120 } : { ...f, renown: 900 }
      )
    };
    const saga = buildVictoryProgressRows(rival, "p1").find((r) => r.path === "SAGA_OF_RENOWN");
    expect(saga?.detail).toBe(`120/${base.victoryRules.renownTarget} renown, or the most at turn 480`);
  });

  it("shows only the viewer's holdings in the faith progress", () => {
    const sameFaith = {
      ...base,
      factions: base.factions.map((f) => ({ ...f, religion: { ...f.religion, faithPath: "CHRISTIAN" as const } }))
    };
    const faith = buildVictoryProgressRows(sameFaith, "p1").find((r) => r.path === "FAITH_HEGEMONY");
    expect(faith?.detail).toBe(
      "1/2 settlements held by you and your vassals; your faith needs a majority and you must hold the most"
    );
  });

  it("asks for a chosen faith path before showing faith progress", () => {
    const faith = buildVictoryProgressRows(base, "p1").find((r) => r.path === "FAITH_HEGEMONY");
    expect(faith?.detail).toContain("Choose a faith path");
  });
});

describe("M11b victory overlay", () => {
  const victory: VictoryResult = { factionId: "p1", path: "HIGH_KING", turn: 96 };

  it("shows a win and both actions when the player won", () => {
    const markup = renderToStaticMarkup(
      createElement(VictoryOverlay, {
        victory,
        winnerName: "Clan One",
        playerWon: true,
        onKeepPlaying: vi.fn(),
        onMainMenu: vi.fn()
      })
    );
    expect(markup).toContain('role="dialog"');
    expect(markup).toContain("Victory");
    expect(markup).toContain("Your clan wins the High King at the end of turn 96.");
    expect(markup).toContain("Keep playing");
    expect(markup).toContain("Main Menu");
  });

  it("names the other faction when another faction won", () => {
    const markup = renderToStaticMarkup(
      createElement(VictoryOverlay, {
        victory: { factionId: "p2", path: "SAGA_OF_RENOWN", turn: 480 },
        winnerName: "Clan Two",
        playerWon: false,
        onKeepPlaying: vi.fn(),
        onMainMenu: vi.fn()
      })
    );
    expect(markup).toContain("Defeat");
    expect(markup).toContain("Clan Two wins the Saga of Renown at the end of turn 480.");
  });
});

describe("victory overlay cause and defeat actions", () => {
  it("states the cause of a victory", () => {
    const markup = renderToStaticMarkup(
      createElement(VictoryOverlay, {
        victory: { factionId: "p1", path: "HIGH_KING", turn: 96 },
        winnerName: "Clan One",
        playerWon: true,
        onKeepPlaying: vi.fn(),
        onMainMenu: vi.fn()
      })
    );
    expect(markup).toContain("Cause: held a strict majority of holds, and at least 3 (or all, if fewer exist).");
    expect(markup).toContain("Keep playing");
  });

  it("states how a defeat happened and labels the continue action as spectating", () => {
    const markup = renderToStaticMarkup(
      createElement(VictoryOverlay, {
        victory: { factionId: "p2", path: "FAITH_HEGEMONY", turn: 120 },
        winnerName: "Clan Two",
        playerWon: false,
        capitalLost: true,
        onKeepPlaying: vi.fn(),
        onMainMenu: vi.fn()
      })
    );
    expect(markup).toContain("Your capital fell.");
    expect(markup).toContain("Spectate");
    expect(markup).not.toContain("Keep playing");
  });
});
