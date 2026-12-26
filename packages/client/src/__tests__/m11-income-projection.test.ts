import { describe, expect, it } from "vitest";
import {
  computeFactionVisibility,
  computeResourceDeltas,
  createInitialState,
  getFactionObservers,
  HexMap,
  TWIN_FJORDS_MAP,
  type GameState
} from "@raventide/engine";
import { excludesTribute, incomeProjectionState } from "../ui/TopBandIncome.js";

const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);
const state = createInitialState(
  {
    seed: 4242,
    mapId: "twin-fjords",
    factions: [
      { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
      { id: "clan-astrid", name: "Clan Astrid", isHuman: false }
    ]
  },
  map
);
const visibility = computeFactionVisibility(map, [], getFactionObservers(state, map, "clan-bjorn"));

function withRivalSilver(silver: number): GameState {
  return {
    ...state,
    factions: state.factions.map((f) =>
      f.id === "clan-astrid" ? { ...f, treasury: { ...f.treasury, silver } } : f
    )
  };
}

describe("income projection state", () => {
  it("drops rival warbands the viewer cannot see and keeps its own", () => {
    const projected = incomeProjectionState(state, "clan-bjorn", map, visibility);
    expect(state.warbands.some((w) => w.factionId === "clan-astrid")).toBe(true);
    expect(projected.warbands).toEqual(state.warbands.filter((w) => w.factionId === "clan-bjorn"));
    expect(incomeProjectionState(state, "clan-bjorn", map, null).warbands).toEqual(state.warbands);
  });

  it("does not let a rival treasury change the projected income", () => {
    const tributary: GameState["diplomaticRelations"] = state.diplomaticRelations.map((r) => ({
      ...r,
      status: "PEACE",
      overlordId: "clan-bjorn",
      vassalId: "clan-astrid"
    }));
    expect(tributary.length).toBeGreaterThan(0);
    const deltas = [0, 5000].map((silver) =>
      computeResourceDeltas(
        incomeProjectionState(
          { ...withRivalSilver(silver), monthIndex: 2, diplomaticRelations: tributary },
          "clan-bjorn",
          map,
          visibility
        ),
        "clan-bjorn",
        map
      )
    );
    expect(deltas[0]).toEqual(deltas[1]);
  });

  it("leaves the viewer's own faction untouched", () => {
    const projected = incomeProjectionState(state, "clan-bjorn", map, visibility);
    expect(projected.factions.find((f) => f.id === "clan-bjorn")).toBe(
      state.factions.find((f) => f.id === "clan-bjorn")
    );
  });
});

describe("income before tribute", () => {
  const relation = (status: "PEACE" | "WAR", overlordId: string, vassalId: string) => ({
    ...state,
    diplomaticRelations: state.diplomaticRelations.map((r) => ({ ...r, status, overlordId, vassalId }))
  });

  it("marks only an overlord whose vassal is not at war, whatever the vassal holds", () => {
    expect(excludesTribute(state, "clan-bjorn")).toBe(false);
    expect(excludesTribute(relation("PEACE", "clan-bjorn", "clan-astrid"), "clan-bjorn")).toBe(true);
    expect(excludesTribute(relation("WAR", "clan-bjorn", "clan-astrid"), "clan-bjorn")).toBe(false);
    expect(excludesTribute(relation("PEACE", "clan-astrid", "clan-bjorn"), "clan-bjorn")).toBe(false);
  });
});
