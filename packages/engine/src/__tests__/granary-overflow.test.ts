import { describe, expect, it } from "vitest";
import {
  createInitialState,
  HexMap,
  resolveEconomyAndSeasonTurn,
  TWIN_FJORDS_MAP,
  type FactionState,
  type Settlement,
  type TurnEvent
} from "../index.js";

const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);
const base = createInitialState(
  {
    seed: 79301,
    mapId: map.id,
    factions: [{ id: "clan-one", name: "Clan One", isHuman: true }]
  },
  map
);

function siltedSettlement(food: number): Settlement {
  const hold = base.settlements.find((s) => s.factionId === "clan-one")!;
  return { ...hold, food, karls: 120, thralls: 0, refugees: 0, cohesion: 60 };
}

function silverAfterMonth(food: number): number {
  const faction: FactionState = base.factions.find((f) => f.id === "clan-one")!;
  const factionMap = new Map([[faction.id, faction]]);
  const events: TurnEvent[] = [];
  const resolved = resolveEconomyAndSeasonTurn(
    10,
    "Summer",
    1,
    "Summer",
    factionMap,
    [siltedSettlement(food)],
    base.warbands.filter((w) => w.factionId !== "clan-one"),
    events
  );
  expect(resolved.settlements).toHaveLength(1);
  return factionMap.get("clan-one")!.treasury.silver;
}

describe("granary overflow", () => {
  it("pays silver for food that a full granary cannot store", () => {
    expect(silverAfterMonth(220)).toBeGreaterThan(silverAfterMonth(0));
  });
});
