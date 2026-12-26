import { describe, expect, it } from "vitest";
import {
  applyCommand,
  applyTurnBatch,
  createInitialState,
  getRecruitmentLock,
  HexMap,
  RECRUITABLE_REGIMENT_KINDS,
  REGIMENT_RECRUIT_SPECS,
  TWIN_FJORDS_MAP,
  type FactionState,
  type GameState,
  type RecruitableRegimentKind,
  type Settlement
} from "../index.js";

const twinFjords = HexMap.fromDefinition(TWIN_FJORDS_MAP);
const BJORN = "clan-bjorn";

function newState(): GameState {
  return createInitialState(
    {
      seed: 14001,
      mapId: "twin-fjords",
      factions: [
        { id: BJORN, name: "Clan Bjorn", isHuman: true },
        { id: "clan-astrid", name: "Clan Astrid", isHuman: false, botPersonality: "MERCHANT_JARL" }
      ]
    },
    twinFjords
  );
}

function capitalOf(state: GameState): Settlement {
  return state.settlements.find((s) => s.factionId === BJORN && s.isCapital)!;
}

function patchCapital(state: GameState, patch: Partial<Settlement>): GameState {
  const capital = capitalOf(state);
  return {
    ...state,
    settlements: state.settlements.map((s) => (s.id === capital.id ? { ...s, ...patch } : s))
  };
}

function patchFaction(state: GameState, patch: Partial<FactionState>): GameState {
  return {
    ...state,
    factions: state.factions.map((f) => (f.id === BJORN ? { ...f, ...patch } : f))
  };
}

function withBuilding(state: GameState, kind: Settlement["buildings"][number]["kind"], tier: number): GameState {
  const capital = capitalOf(state);
  return patchCapital(state, {
    food: 400,
    buildings: [...capital.buildings, { kind, tier, masteryXp: 0, idleTurns: 0 }]
  });
}

function recruit(state: GameState, regimentType: RecruitableRegimentKind): GameState {
  return applyCommand(
    state,
    {
      type: "RECRUIT_REGIMENT",
      factionId: BJORN,
      warbandId: "clan-bjorn-hird",
      settlementId: capitalOf(state).id,
      regimentType
    },
    twinFjords
  ).state;
}

function advance(state: GameState, count: number): GameState {
  let next = state;
  for (let i = 0; i < count; i++) {
    next = applyTurnBatch(next, { turn: next.turn, commands: [] }, twinFjords).state;
  }
  return next;
}

function completedRegiment(state: GameState, kind: RecruitableRegimentKind) {
  return state.warbands
    .filter((w) => w.factionId === BJORN)
    .flatMap((w) => w.regiments)
    .find((r) => r.kind === kind && r.id.startsWith("rec-"));
}

describe("M14 building-unlocked unit types", () => {
  it("offers Axemen and Ship Crews as recruitable kinds", () => {
    expect(RECRUITABLE_REGIMENT_KINDS).toContain("AXEMEN");
    expect(RECRUITABLE_REGIMENT_KINDS).toContain("SHIP_CREW");
  });

  it("locks Axemen until the hold has an Iron Mine and names the building", () => {
    const state = newState();
    expect(getRecruitmentLock(capitalOf(state), "AXEMEN")).toBe("Bog Iron Pit");
    const withMine = withBuilding(state, "IRON_MINE", 1);
    expect(getRecruitmentLock(capitalOf(withMine), "AXEMEN")).toBeNull();
  });

  it("locks Ship Crews until the hold has a Shipyard", () => {
    const state = newState();
    expect(getRecruitmentLock(capitalOf(state), "SHIP_CREW")).toBe("Shipyard");
    const withYard = withBuilding(state, "SHIPYARD", 1);
    expect(getRecruitmentLock(capitalOf(withYard), "SHIP_CREW")).toBeNull();
  });

  it("rejects an Axemen order at a hold without an Iron Mine", () => {
    const state = newState();
    expect(() => recruit(state, "AXEMEN")).toThrow(/needs a Bog Iron Pit to recruit Dane-Axe Raiders/);
  });

  it("rejects a Ship Crew order at a hold without a Shipyard", () => {
    const state = newState();
    expect(() => recruit(state, "SHIP_CREW")).toThrow(/needs a Shipyard to recruit Ship Crews/);
  });

  it("recruits Axemen at gear tier 0 from a tier 1 Iron Mine", () => {
    const state = patchFaction(withBuilding(newState(), "IRON_MINE", 1), { unlockedGearTier: 1 });
    const after = advance(recruit(state, "AXEMEN"), Math.ceil(REGIMENT_RECRUIT_SPECS.AXEMEN.quarterTurns / 4));
    expect(completedRegiment(after, "AXEMEN")?.gearTier).toBe(0);
  });

  it("gives Axemen from a tier 2 Iron Mine better armour, capped by faction gear", () => {
    const state = patchFaction(withBuilding(newState(), "IRON_MINE", 2), { unlockedGearTier: 1 });
    const after = advance(recruit(state, "AXEMEN"), Math.ceil(REGIMENT_RECRUIT_SPECS.AXEMEN.quarterTurns / 4));
    expect(completedRegiment(after, "AXEMEN")?.gearTier).toBe(1);

    const capped = patchFaction(withBuilding(newState(), "IRON_MINE", 2), { unlockedGearTier: 0 });
    const cappedAfter = advance(recruit(capped, "AXEMEN"), Math.ceil(REGIMENT_RECRUIT_SPECS.AXEMEN.quarterTurns / 4));
    expect(completedRegiment(cappedAfter, "AXEMEN")?.gearTier).toBe(0);
  });

  it("keeps Huskarls at gear tier 0 from the Mead Hall", () => {
    const state = patchFaction(withBuilding(newState(), "TRAINING_YARD", 2), { unlockedGearTier: 1 });
    const after = advance(recruit(state, "HUSKARLS"), Math.ceil(REGIMENT_RECRUIT_SPECS.HUSKARLS.quarterTurns / 4));
    expect(completedRegiment(after, "HUSKARLS")?.gearTier).toBe(0);
  });
});
