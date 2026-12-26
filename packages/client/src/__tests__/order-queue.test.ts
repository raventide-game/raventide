import { describe, expect, it } from "vitest";
import {
  computeFactionVisibility,
  createInitialState,
  getFactionObservers,
  HexMap,
  TWIN_FJORDS_MAP,
  type GameCommand,
  type GameState
} from "@raventide/engine";
import { queuedOrderBlock, viewerState } from "../ui/orderQueue.js";

const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);
const BJORN = "clan-bjorn";
const HIRD = "clan-bjorn-hird";
const HIDDEN = { q: 4, r: 23 };

function withEnemyAt(): GameState {
  const base = createInitialState(
    {
      seed: 4242,
      mapId: "twin-fjords",
      factions: [
        { id: BJORN, name: "Clan Bjorn", isHuman: true },
        { id: "clan-astrid", name: "Clan Astrid", isHuman: false, botPersonality: "BERSERKER_RAIDER" }
      ]
    },
    map
  );
  const enemy = base.warbands.find((w) => w.factionId !== BJORN)!;
  return { ...base, warbands: base.warbands.map((w) => (w.id === enemy.id ? { ...w, coord: HIDDEN } : w)) };
}

const march: GameCommand = {
  type: "MOVE_WARBAND",
  factionId: BJORN,
  warbandId: HIRD,
  path: [
    { q: 3, r: 27 },
    { q: 3, r: 26 },
    { q: 4, r: 25 },
    { q: 4, r: 24 },
    HIDDEN,
    { q: 5, r: 22 }
  ]
};

describe("queued order dry run", () => {
  it("does not reveal an enemy the viewer cannot see", () => {
    const state = withEnemyAt();
    const visibility = computeFactionVisibility(
      map,
      state.exploredByFaction[BJORN] ?? [],
      getFactionObservers(state, map, BJORN)
    );
    const seen = viewerState(state, map, BJORN, visibility);

    expect(queuedOrderBlock(state, [march], map)).toMatch(/enemy warband/);
    expect(seen.warbands.some((w) => w.factionId !== BJORN)).toBe(false);
    expect(queuedOrderBlock(seen, [march], map)).toBeUndefined();
  });
});
