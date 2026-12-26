import { describe, expect, it } from "vitest";
import {
  applyCommand,
  applyTurnBatch,
  computeSeasonalWarbandMaxMp,
  computeStateHash,
  createInitialState,
  HexMap,
  hexNeighbors,
  isValidGameState,
  isWaterTerrain,
  TWIN_FJORDS_MAP,
  validateWireMessage,
  VOYAGE_DESTINATIONS,
  VOYAGE_PROVISIONS,
  type AxialCoord,
  type GameState,
  type Settlement,
  type TurnEvent,
  type UnlockedShipClass,
  type Voyage
} from "../index.js";

const twinFjords = HexMap.fromDefinition(TWIN_FJORDS_MAP);
const BJORN = "clan-bjorn";
const BJORN_HIRD = "clan-bjorn-hird";
type Destination = (typeof VOYAGE_DESTINATIONS)[number];

function newState(seed = 14003): GameState {
  return createInitialState(
    {
      seed,
      mapId: "twin-fjords",
      factions: [
        { id: BJORN, name: "Clan Bjorn", isHuman: true },
        { id: "clan-astrid", name: "Clan Astrid", isHuman: false, botPersonality: "MERCHANT_JARL" }
      ]
    },
    twinFjords
  );
}

function hold(state: GameState): Settlement {
  return state.settlements.find((s) => s.factionId === BJORN && s.isCapital)!;
}

function harbourTile(state: GameState): AxialCoord {
  const coast = hexNeighbors(hold(state).coord).find((c) => {
    const tile = twinFjords.getTile(c);
    return tile !== undefined && isWaterTerrain(tile.terrain);
  });
  if (!coast) throw new Error("capital has no coast neighbour");
  return coast;
}

/** Puts the Bjorn hird afloat beside the capital, with the hold stocked. */
function embarkedAtHold(state: GameState, ship?: UnlockedShipClass): GameState {
  const coast = harbourTile(state);
  const capital = hold(state);
  return {
    ...state,
    factions: state.factions.map((f) => (f.id === BJORN && ship ? { ...f, unlockedShipClass: ship } : f)),
    settlements: state.settlements.map((s) =>
      s.id === capital.id ? { ...s, food: 200, hasHarbor: true } : s
    ),
    warbands: state.warbands.map((w) =>
      w.id === BJORN_HIRD ? { ...w, coord: coast, embarked: true, remainingMp: w.maxMp } : w
    )
  };
}

function depart(state: GameState, destination: Destination) {
  return applyCommand(
    state,
    { type: "START_VOYAGE", factionId: BJORN, warbandId: BJORN_HIRD, destination },
    twinFjords
  );
}

function advance(state: GameState, count: number): { state: GameState; events: TurnEvent[] } {
  let next = state;
  const events: TurnEvent[] = [];
  for (let i = 0; i < count; i++) {
    const result = applyTurnBatch(next, { turn: next.turn, commands: [] }, twinFjords);
    next = result.state;
    events.push(...result.events);
  }
  return { state: next, events };
}

function voyageOf(state: GameState): Voyage {
  const voyage = state.voyages.find((v) => v.factionId === BJORN);
  if (!voyage) throw new Error("no voyage");
  return voyage;
}

function silverOf(state: GameState): number {
  return state.factions.find((f) => f.id === BJORN)!.treasury.silver;
}

function outcomeEvents(events: readonly TurnEvent[]): TurnEvent[] {
  return events.filter((e) => e.kind === "VOYAGE_RETURNED" || e.kind === "VOYAGE_LOST");
}

/** Sends the hird on a voyage and runs it to its outcome. */
function runVoyage(seed: number, ship: UnlockedShipClass, destination: Destination) {
  const departed = depart(embarkedAtHold(newState(seed), ship), destination).state;
  const voyage = voyageOf(departed);
  return advance(departed, voyage.returnTurn - voyage.departedTurn);
}

describe("M14 off-map voyages: departure", () => {
  it("takes an embarked warband off the map into a voyage", () => {
    const result = depart(embarkedAtHold(newState()), "IRISH_MONASTERIES");
    expect(result.state.warbands.some((w) => w.id === BJORN_HIRD)).toBe(false);
    expect(voyageOf(result.state).warband.id).toBe(BJORN_HIRD);
    expect(voyageOf(result.state).destination).toBe("IRISH_MONASTERIES");
    expect(result.events.some((e) => e.kind === "VOYAGE_DEPARTED")).toBe(true);
  });

  it("pays provisions from the hold food and the faction silver", () => {
    const state = embarkedAtHold(newState());
    const after = depart(state, "IRISH_MONASTERIES").state;
    expect(hold(after).food).toBe(200 - VOYAGE_PROVISIONS.food);
    expect(silverOf(after)).toBe(silverOf(state) - VOYAGE_PROVISIONS.silver);
  });

  it("sets the trip length from destination and ship within 2 to 6 turns", () => {
    for (const destination of VOYAGE_DESTINATIONS) {
      for (const ship of ["COASTAL", "KARVE", "KNARR", "DRAKKAR"] as const) {
        const voyage = voyageOf(depart(embarkedAtHold(newState(), ship), destination).state);
        const turns = voyage.returnTurn - voyage.departedTurn;
        expect(turns).toBeGreaterThanOrEqual(2);
        expect(turns).toBeLessThanOrEqual(6);
      }
    }
    const fast = voyageOf(depart(embarkedAtHold(newState(), "DRAKKAR"), "IRISH_MONASTERIES").state);
    expect(fast.returnTurn - fast.departedTurn).toBe(2);
    const slow = voyageOf(depart(embarkedAtHold(newState(), "COASTAL"), "EASTERN_RIVERS").state);
    expect(slow.returnTurn - slow.departedTurn).toBe(6);
  });

  it("rejects a warband that is not embarked", () => {
    const state = embarkedAtHold(newState());
    const inland = {
      ...state,
      warbands: state.warbands.map((w) => (w.id === BJORN_HIRD ? { ...w, embarked: false } : w))
    };
    expect(() => depart(inland, "IRISH_MONASTERIES")).toThrow(/embark/);
  });

  it("rejects a warband that is not beside a friendly coastal hold", () => {
    const state = embarkedAtHold(newState());
    const farAway = {
      ...state,
      warbands: state.warbands.map((w) => (w.id === BJORN_HIRD ? { ...w, coord: { q: 0, r: 0 } } : w))
    };
    expect(() => depart(farAway, "IRISH_MONASTERIES")).toThrow(/friendly coastal hold/);
  });

  it("rejects provisions the hold cannot pay", () => {
    const state = embarkedAtHold(newState());
    const starving = {
      ...state,
      settlements: state.settlements.map((s) => (s.id === hold(state).id ? { ...s, food: 0 } : s))
    };
    expect(() => depart(starving, "IRISH_MONASTERIES")).toThrow(/provisions/);
  });

  it("keeps voyages in the state hash and the save validator", () => {
    const after = depart(embarkedAtHold(newState()), "FRANKISH_COAST").state;
    expect(isValidGameState(after)).toBe(true);
    expect(computeStateHash(after)).not.toBe(computeStateHash({ ...after, voyages: [] }));
  });
});

describe("M14 off-map voyages: return", () => {
  it("keeps the warband away until the last turn of the trip", () => {
    const departed = depart(embarkedAtHold(newState(), "KARVE"), "IRISH_MONASTERIES").state;
    const voyage = voyageOf(departed);
    const duration = voyage.returnTurn - voyage.departedTurn;
    const away = advance(departed, duration - 1);
    expect(away.state.voyages).toHaveLength(1);
    expect(outcomeEvents(away.events)).toHaveLength(0);
    const back = advance(away.state, 1);
    expect(back.state.voyages).toHaveLength(0);
    expect(outcomeEvents(back.events)).toHaveLength(1);
  });

  it("gives one deterministic outcome for a seed", () => {
    const a = runVoyage(14003, "KNARR", "UNKNOWN_WEST");
    const b = runVoyage(14003, "KNARR", "UNKNOWN_WEST");
    expect(computeStateHash(a.state)).toBe(computeStateHash(b.state));
    expect(outcomeEvents(a.events)).toHaveLength(1);
  });

  it("returns a surviving warband to its harbour with full movement", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const result = runVoyage(seed, "DRAKKAR", "IRISH_MONASTERIES");
      const returned = result.state.warbands.find((w) => w.id === BJORN_HIRD);
      if (!returned) continue;
      expect(returned.coord).toEqual(harbourTile(newState(seed)));
      expect(returned.embarked).toBe(true);
      expect(returned.remainingMp).toBe(returned.maxMp);
      return;
    }
    throw new Error("no seed returned the warband");
  });

  it("pays each reward kind across seeds", () => {
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) {
      const event = outcomeEvents(runVoyage(seed, "KARVE", "UNKNOWN_WEST").events)[0];
      if (event?.kind === "VOYAGE_LOST") kinds.add("lost");
      const match = event?.message.match(/returned with (\w+)/);
      if (match) kinds.add(match[1]!);
    }
    expect(kinds).toEqual(new Set(["treasure", "goods", "thralls", "renown", "losses", "lost"]));
  });

  it("loses fewer voyages with a Drakkar than with a Coastal boat", () => {
    const lost = (ship: UnlockedShipClass) => {
      let count = 0;
      for (let seed = 1; seed <= 60; seed++) {
        if (outcomeEvents(runVoyage(seed, ship, "FRANKISH_COAST").events).some((e) => e.kind === "VOYAGE_LOST")) {
          count++;
        }
      }
      return count;
    };
    expect(lost("DRAKKAR")).toBeLessThan(lost("COASTAL"));
  });

  it("loses a warband whose home hold was taken during the trip", () => {
    const departed = depart(embarkedAtHold(newState(), "KARVE"), "IRISH_MONASTERIES").state;
    const voyage = voyageOf(departed);
    const taken: GameState = {
      ...departed,
      settlements: departed.settlements.map((s) => (s.id === hold(departed).id ? { ...s, factionId: "clan-astrid" } : s))
    };
    const result = advance(taken, voyage.returnTurn - voyage.departedTurn);
    expect(result.state.warbands.some((w) => w.id === BJORN_HIRD)).toBe(false);
    expect(outcomeEvents(result.events).some((e) => e.kind === "VOYAGE_LOST")).toBe(true);
  });
});

describe("M14 off-map voyages: wire and storage safety", () => {
  const reveal = (command: unknown): unknown => ({
    protocolVersion: 6,
    roomId: "ROOM01",
    type: "TURN_REVEAL",
    turn: 1,
    peerId: "peer-alpha",
    factionId: BJORN,
    commands: [command],
    nonce: "nonce-0123456789abcdef"
  });

  it("accepts a well-formed START_VOYAGE and rejects unknown destinations and extra keys", () => {
    expect(
      validateWireMessage(
        reveal({ type: "START_VOYAGE", factionId: BJORN, warbandId: BJORN_HIRD, destination: "IRISH_MONASTERIES" })
      )
    ).not.toBeNull();
    expect(
      validateWireMessage(
        reveal({ type: "START_VOYAGE", factionId: BJORN, warbandId: BJORN_HIRD, destination: "MARS" })
      )
    ).toBeNull();
    expect(
      validateWireMessage(
        reveal({
          type: "START_VOYAGE",
          factionId: BJORN,
          warbandId: BJORN_HIRD,
          destination: "IRISH_MONASTERIES",
          extra: 1
        })
      )
    ).toBeNull();
  });

  it("rejects a saved voyage whose warband is not embarked", () => {
    const after = depart(embarkedAtHold(newState()), "IRISH_MONASTERIES").state;
    const corrupt = {
      ...after,
      voyages: after.voyages.map((v) => ({ ...v, warband: { ...v.warband, embarked: false } }))
    };
    expect(isValidGameState(corrupt)).toBe(false);
  });

  it("rejects a saved voyage with an unknown destination", () => {
    const after = depart(embarkedAtHold(newState()), "IRISH_MONASTERIES").state;
    const corrupt = {
      ...after,
      voyages: after.voyages.map((v) => ({ ...v, destination: "MARS" }))
    };
    expect(isValidGameState(corrupt)).toBe(false);
  });
});

describe("M14 off-map voyages: seasonal movement", () => {
  it("gives a warband that returns in summer the summer movement points", () => {
    for (let seed = 14003; seed < 14053; seed++) {
      const summer = { ...embarkedAtHold(newState(seed), "DRAKKAR"), monthIndex: 3, seasonIndex: 1, season: "Summer" as const };
      const departed = depart(summer, "IRISH_MONASTERIES").state;
      const voyage = voyageOf(departed);
      const result = advance(departed, voyage.returnTurn - voyage.departedTurn);
      const hird = result.state.warbands.find((w) => w.id === BJORN_HIRD);
      if (!hird) continue;
      expect(result.state.season).toBe("Summer");
      expect(hird.remainingMp).toBe(computeSeasonalWarbandMaxMp(hird, "Summer"));
      expect(hird.remainingMp).toBeGreaterThan(hird.maxMp);
      return;
    }
    throw new Error("no voyage returned");
  });
});
