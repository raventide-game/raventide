import { describe, expect, it } from "vitest";
import {
  createInitialState,
  DILEMMA_MIN_GAP_TURNS,
  HexMap,
  resolveReligionAndDilemmasForTurn,
  TWIN_FJORDS_MAP,
  Xoshiro128StarStar,
  type FactionState,
  type Settlement
} from "../index.js";

const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);
const state = createInitialState(
  { seed: 1, mapId: map.id, factions: [{ id: "a", name: "House a", isHuman: true }] },
  map
);
const faction = state.factions[0]!;
const holds = state.settlements.filter((s) => s.factionId === "a");

function triggersAt(turn: number, lastTriggeredTurn: number, seeds: number): number {
  let count = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const fMap = new Map<string, FactionState>([
      ["a", { ...faction, dilemmaHistory: [{ dilemmaId: "SILVER_HOARD", lastTriggeredTurn }] }]
    ]);
    const settlements: Settlement[] = holds.map((s) => ({ ...s }));
    resolveReligionAndDilemmasForTurn(turn, "Summer", 1, Xoshiro128StarStar.fromSeed(seed), fMap, settlements, []);
    if (fMap.get("a")!.pendingDilemmas.length > 0) count++;
  }
  return count;
}

describe("dilemma pacing", () => {
  it("rolls no random dilemma within the quiet period after the last one", () => {
    for (let gap = 1; gap < DILEMMA_MIN_GAP_TURNS; gap++) {
      expect(triggersAt(30, 30 - gap, 200)).toBe(0);
    }
  });

  it("rolls again once the quiet period has passed", () => {
    expect(DILEMMA_MIN_GAP_TURNS).toBeGreaterThanOrEqual(6);
    expect(triggersAt(30, 30 - DILEMMA_MIN_GAP_TURNS, 200)).toBeGreaterThan(0);
  });
});
