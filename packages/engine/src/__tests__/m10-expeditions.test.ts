import { describe, expect, it } from "vitest";
import {
  applyCommand,
  applyTurnBatch,
  createInitialState,
  EXPEDITION_RANGE_BY_SHIP,
  getExpeditionRange,
  hexDistance,
  hexNeighbors,
  HexMap,
  isValidGameState,
  isWaterTerrain,
  nextExpeditionShipClass,
  listRaidOptions,
  TsBotPlanner,
  isSeaIced,
  TWIN_FJORDS_MAP,
  validateWireMessage,
  type AxialCoord,
  type GameCommand,
  type GameState,
  type Settlement,
  type Warband,
  type WarbandExpedition
} from "../index.js";

const twinFjords = HexMap.fromDefinition(TWIN_FJORDS_MAP);
const BJORN = "clan-bjorn";
const ASTRID = "clan-astrid";
const BJORN_HIRD = "clan-bjorn-hird";
const ASTRID_HIRD = "clan-astrid-hird";

function stateFor(
  seed: number,
  personality: "BERSERKER_RAIDER" | "CUNNING_OPPORTUNIST" = "BERSERKER_RAIDER"
): GameState {
  return createInitialState(
    {
      seed,
      mapId: "twin-fjords",
      factions: [
        { id: BJORN, name: "Clan Bjorn", isHuman: true },
        { id: ASTRID, name: "Clan Astrid", isHuman: false, botPersonality: personality }
      ]
    },
    twinFjords
  );
}

function waterAdjacent(coord: AxialCoord): AxialCoord | undefined {
  return hexNeighbors(coord).find((c) => {
    const tile = twinFjords.getTile(c);
    return tile !== undefined && isWaterTerrain(tile.terrain);
  });
}

function coastalSettlementOf(state: GameState, ownerId: string): { settlement: Settlement; landing: AxialCoord } {
  for (const settlement of state.settlements) {
    if (settlement.factionId !== ownerId) continue;
    const landing = waterAdjacent(settlement.coord);
    if (landing) return { settlement, landing };
  }
  throw new Error(`No coastal settlement for ${ownerId}`);
}

function patchWarband(state: GameState, warbandId: string, patch: Partial<Warband>): GameState {
  return {
    ...state,
    warbands: state.warbands.map((w) => (w.id === warbandId ? { ...w, ...patch } : w))
  };
}

function patchSettlement(state: GameState, settlementId: string, patch: Partial<Settlement>): GameState {
  return {
    ...state,
    settlements: state.settlements.map((s) => (s.id === settlementId ? { ...s, ...patch } : s))
  };
}

function warbandOf(state: GameState, warbandId: string): Warband {
  return state.warbands.find((w) => w.id === warbandId)!;
}

function bjornStrength(state: GameState): number {
  return warbandOf(state, BJORN_HIRD).regiments.reduce((sum, r) => sum + r.count, 0);
}

const STRONG_REGIMENTS = (w: Warband): Warband["regiments"] =>
  w.regiments.map((r) => ({ ...r, count: 300, maxCount: 300 }));

/** Embarks the Bjorn hird next to a coastal Astrid settlement with a strong raider. */
function raidSetup(seed = 79301): { state: GameState; targetId: string; landing: AxialCoord } {
  const base = stateFor(seed);
  const { settlement, landing } = coastalSettlementOf(base, ASTRID);
  let state = patchSettlement(base, settlement.id, { hasHarbor: true });
  const raider = warbandOf(state, BJORN_HIRD);
  state = patchWarband(state, BJORN_HIRD, {
    coord: landing,
    embarked: true,
    fleetMode: "naval_shallow",
    regiments: STRONG_REGIMENTS(raider)
  });
  return { state, targetId: settlement.id, landing };
}

function startRaid(state: GameState, targetSettlementId: string): GameState {
  return applyCommand(
    state,
    {
      type: "START_EXPEDITION",
      factionId: BJORN,
      warbandId: BJORN_HIRD,
      kind: "RAID",
      targetSettlementId
    },
    twinFjords
  ).state;
}

function startExplore(state: GameState): GameState {
  return applyCommand(
    state,
    { type: "START_EXPEDITION", factionId: BJORN, warbandId: BJORN_HIRD, kind: "EXPLORE" },
    twinFjords
  ).state;
}

function resolveTurn(state: GameState) {
  return applyTurnBatch(state, { turn: state.turn, commands: [] }, twinFjords);
}

function winter(state: GameState): GameState {
  return { ...state, season: "Winter", seasonIndex: 3, monthIndex: 9 };
}

function totalRegimentCount(warband: Warband): number {
  return warband.regiments.reduce((sum, r) => sum + r.count, 0);
}

describe("M10 naval expeditions: legality", () => {
  it("rejects a warband that is not embarked", () => {
    const base = raidSetup().state;
    const onLand = patchWarband(base, BJORN_HIRD, { embarked: false });
    expect(() => startExplore(onLand)).toThrow(/embark/i);
  });

  it("rejects a RAID without a target settlement", () => {
    const { state } = raidSetup();
    expect(() =>
      applyCommand(
        state,
        { type: "START_EXPEDITION", factionId: BJORN, warbandId: BJORN_HIRD, kind: "RAID" },
        twinFjords
      )
    ).toThrow(/target/i);
  });

  it("rejects a settlement without a harbor as raid target", () => {
    const { state, targetId } = raidSetup();
    const inland = patchSettlement(state, targetId, { hasHarbor: false });
    expect(() => startRaid(inland, targetId)).toThrow(/coastal|harbor/i);
  });

  it("rejects a raid target protected by an active peace truce", () => {
    const { state, targetId } = raidSetup();
    const truce: GameState = {
      ...state,
      diplomaticRelations: [
        {
          pairKey: `${ASTRID}::${BJORN}`,
          factionA: ASTRID,
          factionB: BJORN,
          status: "PEACE",
          trust: 0,
          treaties: [],
          vassalId: null,
          overlordId: null,
          peaceUntilTurn: state.turn + 10,
          warStartedTurn: 0,
          lastActionTurn: 0
        }
      ]
    };
    expect(() => startRaid(truce, targetId)).toThrow(/truce/i);
  });

  it("rejects a settlement pillaged within the cooldown", () => {
    const { state, targetId } = raidSetup();
    const later = { ...state, turn: 10 };
    const recent = patchSettlement(later, targetId, { lastPillagedTurn: 8 });
    expect(() => startRaid(recent, targetId)).toThrow(/recently pillaged/i);
  });

  it("rejects a raid target outside the expedition range over water", () => {
    const { state, targetId } = raidSetup();
    const target = state.settlements.find((s) => s.id === targetId)!;
    const farWater = twinFjords.tiles
      .filter((t) => isWaterTerrain(t.terrain))
      .map((t) => ({ q: t.q, r: t.r }))
      .find((c) => hexDistance(c, target.coord) >= 8);
    expect(farWater).toBeDefined();
    const far = patchWarband(state, BJORN_HIRD, { coord: farWater! });
    expect(() => startRaid(far, targetId)).toThrow(/range/i);
  });

  it("rejects a second expedition on the same warband", () => {
    const { state, targetId } = raidSetup();
    const started = startRaid(state, targetId);
    expect(() => startExplore(started)).toThrow(/already/i);
  });

  it("rejects a move while an expedition is set", () => {
    const { state } = raidSetup();
    const started = startExplore(state);
    const neighbor = waterAdjacent(warbandOf(started, BJORN_HIRD).coord)!;
    expect(() =>
      applyCommand(
        started,
        {
          type: "MOVE_WARBAND",
          factionId: BJORN,
          warbandId: BJORN_HIRD,
          path: [warbandOf(started, BJORN_HIRD).coord, neighbor]
        },
        twinFjords
      )
    ).toThrow(/expedition/i);
  });

  it("cancels a pending expedition without outcome and rejects cancel when none is set", () => {
    const { state, targetId } = raidSetup();
    const started = startRaid(state, targetId);
    const cancelled = applyCommand(
      started,
      { type: "CANCEL_EXPEDITION", factionId: BJORN, warbandId: BJORN_HIRD },
      twinFjords
    ).state;
    expect(warbandOf(cancelled, BJORN_HIRD).expedition).toBeUndefined();
    const resolved = resolveTurn(cancelled).state;
    expect(resolved.settlements.find((s) => s.id === targetId)!.lastPillagedTurn).toBe(0);
    expect(() =>
      applyCommand(
        cancelled,
        { type: "CANCEL_EXPEDITION", factionId: BJORN, warbandId: BJORN_HIRD },
        twinFjords
      )
    ).toThrow(/no expedition/i);
  });

  it("lists only legal raid options for an embarked warband", () => {
    const { state, targetId } = raidSetup();
    const options = listRaidOptions(state, twinFjords, warbandOf(state, BJORN_HIRD));
    expect(options.map((o) => o.settlementId)).toContain(targetId);
    const later = { ...state, turn: 10 };
    const safe = patchSettlement(later, targetId, { lastPillagedTurn: 8 });
    expect(
      listRaidOptions(safe, twinFjords, warbandOf(safe, BJORN_HIRD)).map((o) => o.settlementId)
    ).not.toContain(targetId);
  });
});

describe("M10 naval expeditions: range", () => {
  it("grows with the best unlocked ship class and shrinks in winter", () => {
    const faction = stateFor(1).factions.find((f) => f.id === BJORN)!;
    const ships = ["COASTAL", "KARVE", "KNARR", "DRAKKAR"] as const;
    const summer = ships.map((ship) =>
      getExpeditionRange({ ...faction, unlockedShipClass: ship }, "Summer")
    );
    for (let i = 1; i < summer.length; i++) {
      expect(summer[i]!).toBeGreaterThan(summer[i - 1]!);
    }
    for (const ship of ships) {
      const summerRange = getExpeditionRange({ ...faction, unlockedShipClass: ship }, "Summer");
      const winterRange = getExpeditionRange({ ...faction, unlockedShipClass: ship }, "Winter");
      expect(winterRange).toBeLessThan(summerRange);
      expect(winterRange).toBeGreaterThanOrEqual(1);
      expect(summerRange).toBe(EXPEDITION_RANGE_BY_SHIP[ship]);
    }
  });
});

describe("M10 naval expeditions: raids", () => {
  it("pays loot and thralls, sets the pillage cooldown, and keeps the raider at sea", () => {
    const { state, targetId, landing } = raidSetup();
    const before = state.settlements.find((s) => s.id === targetId)!;
    const capital = state.settlements.find((s) => s.factionId === BJORN && s.isCapital)!;
    const silverBefore = state.factions.find((f) => f.id === BJORN)!.treasury.silver;
    const started = startRaid(state, targetId);
    expect(warbandOf(started, BJORN_HIRD).expedition).toEqual({
      kind: "RAID",
      startedTurn: state.turn,
      targetSettlementId: targetId
    });

    const result = resolveTurn(started);
    const after = result.state.settlements.find((s) => s.id === targetId)!;
    const nextCapital = result.state.settlements.find((s) => s.id === capital.id)!;
    const raider = warbandOf(result.state, BJORN_HIRD);

    expect(after.lastPillagedTurn).toBe(state.turn);
    expect(after.buildings.length).toBeLessThanOrEqual(before.buildings.length);
    const silverAfter = result.state.factions.find((f) => f.id === BJORN)!.treasury.silver;
    expect(silverAfter).toBeGreaterThan(silverBefore);
    expect(nextCapital.thralls - capital.thralls).toBeGreaterThanOrEqual(1);
    expect(nextCapital.thralls - capital.thralls).toBeLessThanOrEqual(3);
    expect(raider.expedition).toBeUndefined();
    expect(raider.embarked).toBe(true);
    expect(raider.coord).toEqual(landing);
    expect(result.events.map((e) => e.kind)).toContain("EXPEDITION_RESOLVED");
  });

  it("reports no thralls when the raider's faction has no capital to receive them", () => {
    const { state, targetId } = raidSetup();
    const capital = state.settlements.find((s) => s.factionId === BJORN && s.isCapital)!;
    const noCapital = patchSettlement(state, capital.id, { isCapital: false });
    const result = resolveTurn(startRaid(noCapital, targetId));
    const raided = result.events.find((e) => e.kind === "EXPEDITION_RESOLVED" && e.message.includes("raided"));
    expect(raided?.message).toMatch(/ and 0 thralls$/);
    expect(result.state.settlements.find((s) => s.id === capital.id)!.thralls).toBe(capital.thralls);
  });

  it("repels a raid against a strong garrison with losses for the raider", () => {
    let repelled = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const { state, targetId } = raidSetup(seed);
      const target = state.settlements.find((s) => s.id === targetId)!;
      const garrison: Warband = {
        ...warbandOf(state, ASTRID_HIRD),
        id: "astrid-garrison",
        coord: target.coord,
        embarked: false,
        regiments: warbandOf(state, ASTRID_HIRD).regiments.map((r) => ({ ...r, count: 800, maxCount: 800 }))
      };
      const fortified: GameState = { ...state, warbands: [...state.warbands, garrison] };
      const started = startRaid(fortified, targetId);
      const before = bjornStrength(started);
      const result = resolveTurn(started);
      const text = result.events.map((e) => e.message).join(" | ");
      if (/repelled/i.test(text)) {
        repelled++;
        expect(bjornStrength(result.state)).toBeLessThan(before);
        expect(result.state.settlements.find((s) => s.id === targetId)!.lastPillagedTurn).toBe(0);
      }
    }
    expect(repelled).toBeGreaterThanOrEqual(5);
  });

  it("produces the same state hash for the same seed and different hashes across seeds", () => {
    const hashes = new Set<string>();
    for (const seed of [11, 12, 13, 14]) {
      const { state, targetId } = raidSetup(seed);
      const first = resolveTurn(startRaid(state, targetId)).stateHash;
      const second = resolveTurn(startRaid(state, targetId)).stateHash;
      expect(first).toBe(second);
      hashes.add(first);
    }
    expect(hashes.size).toBeGreaterThan(1);
  });
});

describe("M10 naval expeditions: explore", () => {
  it("reveals new hexes along the sea path and moves the warband within range", () => {
    const { state } = raidSetup();
    const origin = warbandOf(state, BJORN_HIRD).coord;
    const explored = state.exploredByFaction[BJORN]?.length ?? 0;
    const result = resolveTurn(startExplore(state));
    expect(result.state.exploredByFaction[BJORN]!.length).toBeGreaterThan(explored);
    const moved = warbandOf(result.state, BJORN_HIRD);
    expect(moved.embarked).toBe(true);
    expect(hexDistance(moved.coord, origin)).toBeLessThanOrEqual(
      getExpeditionRange(state.factions.find((f) => f.id === BJORN)!, state.season)
    );
    expect(moved.expedition).toBeUndefined();
  });

  it("rolls varied outcomes across seeds", () => {
    const labels = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const { state } = raidSetup(seed);
      const result = resolveTurn(startExplore(state));
      const text = result.events.map((e) => e.message).join(" | ");
      if (/treasure/i.test(text)) labels.add("treasure");
      if (/storm/i.test(text)) labels.add("storm");
      if (/nothing/i.test(text)) labels.add("nothing");
      if (result.events.some((e) => e.kind === "EXPEDITION_DISCOVERY")) labels.add("discovery");
    }
    expect(labels.size).toBeGreaterThanOrEqual(3);
  });

  it("makes storms more likely in winter than in summer", () => {
    const stormsIn = (season: "Summer" | "Winter"): number => {
      let storms = 0;
      for (let seed = 1; seed <= 200; seed++) {
        const base = raidSetup(seed).state;
        const state = season === "Winter" ? winter(base) : base;
        if (isSeaIced(state)) continue;
        const before = totalRegimentCount(warbandOf(state, BJORN_HIRD));
        const after = totalRegimentCount(warbandOf(resolveTurn(startExplore(state)).state, BJORN_HIRD));
        if (after < before) storms++;
      }
      return storms;
    };
    expect(stormsIn("Winter")).toBeGreaterThan(stormsIn("Summer"));
  });

  it("is deterministic per seed", () => {
    const { state } = raidSetup(42);
    const first = resolveTurn(startExplore(state)).stateHash;
    const second = resolveTurn(startExplore(state)).stateHash;
    expect(first).toBe(second);
  });
});

describe("M10 naval expeditions: bots", () => {
  it("starts a raid for a berserker bot with a legal target in range", () => {
    const base = stateFor(79301);
    const { settlement, landing } = coastalSettlementOf(base, BJORN);
    let state = patchSettlement(base, settlement.id, { hasHarbor: true });
    state = patchWarband(state, ASTRID_HIRD, { coord: landing, embarked: true, fleetMode: "naval_shallow" });
    const commands: readonly GameCommand[] = new TsBotPlanner().planFactionTurn(state, twinFjords, ASTRID);
    expect(commands).toContainEqual(
      expect.objectContaining({
        type: "START_EXPEDITION",
        warbandId: ASTRID_HIRD,
        kind: "RAID",
        targetSettlementId: settlement.id
      })
    );
  });

  it("lets a non-raider bot explore occasionally", () => {
    let explores = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const base = stateFor(seed, "CUNNING_OPPORTUNIST");
      const { landing } = coastalSettlementOf(base, ASTRID);
      const state = {
        ...patchWarband(base, ASTRID_HIRD, { coord: landing, embarked: true, fleetMode: "naval_shallow" }),
        exploredByFaction: { ...base.exploredByFaction, [ASTRID]: [] }
      };
      const commands = new TsBotPlanner().planFactionTurn(state, twinFjords, ASTRID);
      if (commands.some((c) => c.type === "START_EXPEDITION" && c.kind === "EXPLORE")) explores++;
    }
    expect(explores).toBeGreaterThan(0);
  });

  it("stops a bot from exploring waters it has already charted", () => {
    const everyTile = TWIN_FJORDS_MAP.tiles.map((_, index) => index);
    for (let seed = 1; seed <= 30; seed++) {
      const base = stateFor(seed, "CUNNING_OPPORTUNIST");
      const { landing } = coastalSettlementOf(base, ASTRID);
      const state = {
        ...patchWarband(base, ASTRID_HIRD, { coord: landing, embarked: true, fleetMode: "naval_shallow" }),
        exploredByFaction: { ...base.exploredByFaction, [ASTRID]: everyTile }
      };
      const commands = new TsBotPlanner().planFactionTurn(state, twinFjords, ASTRID);
      expect(commands.some((c) => c.type === "START_EXPEDITION" && c.kind === "EXPLORE")).toBe(false);
    }
  });
});

describe("M10 naval expeditions: saves and multiplayer", () => {
  it("validates expedition state in saves", () => {
    const { state, targetId } = raidSetup();
    const started = startRaid(state, targetId);
    expect(isValidGameState(started)).toBe(true);
    expect(
      isValidGameState(
        patchWarband(started, BJORN_HIRD, {
          expedition: { kind: "PILLAGE", startedTurn: 0 } as unknown as WarbandExpedition
        })
      )
    ).toBe(false);
    expect(
      isValidGameState(
        patchWarband(started, BJORN_HIRD, {
          expedition: { kind: "RAID", startedTurn: 0 } as WarbandExpedition
        })
      )
    ).toBe(false);
  });

  it("accepts expedition commands on the wire and rejects malformed ones", () => {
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
    expect(
      validateWireMessage(
        reveal({ type: "START_EXPEDITION", factionId: BJORN, warbandId: BJORN_HIRD, kind: "EXPLORE" })
      )
    ).not.toBeNull();
    expect(
      validateWireMessage(
        reveal({
          type: "START_EXPEDITION",
          factionId: BJORN,
          warbandId: BJORN_HIRD,
          kind: "RAID",
          targetSettlementId: "clan-astrid-hold-1_1"
        })
      )
    ).not.toBeNull();
    expect(
      validateWireMessage(
        reveal({ type: "CANCEL_EXPEDITION", factionId: BJORN, warbandId: BJORN_HIRD })
      )
    ).not.toBeNull();
    expect(
      validateWireMessage(
        reveal({ type: "START_EXPEDITION", factionId: BJORN, warbandId: BJORN_HIRD, kind: "SAIL" })
      )
    ).toBeNull();
    expect(
      validateWireMessage(
        reveal({
          type: "START_EXPEDITION",
          factionId: BJORN,
          warbandId: BJORN_HIRD,
          kind: "EXPLORE",
          extra: 1
        })
      )
    ).toBeNull();
  });
});

describe("M10 expedition reach hints", () => {
  it("names the next ship class that extends the sea raid range", () => {
    expect(nextExpeditionShipClass("COASTAL")).toBe("KARVE");
    expect(nextExpeditionShipClass("KARVE")).toBe("KNARR");
    expect(nextExpeditionShipClass("KNARR")).toBe("DRAKKAR");
    expect(nextExpeditionShipClass("DRAKKAR")).toBeNull();
  });
});

describe("R10 raid options: hidden information", () => {
  it("omits holds on unexplored tiles when tiers are given", () => {
    const { state, targetId } = raidSetup();
    const raider = warbandOf(state, BJORN_HIRD);
    const target = state.settlements.find((s) => s.id === targetId)!;
    const tiers = new Uint8Array(twinFjords.tiles.length).fill(1);
    tiers[twinFjords.getTileIndex(target.coord.q, target.coord.r)] = 0;
    expect(listRaidOptions(state, twinFjords, raider, tiers).map((o) => o.settlementId)).not.toContain(targetId);
    tiers.fill(1);
    expect(listRaidOptions(state, twinFjords, raider, tiers).map((o) => o.settlementId)).toContain(targetId);
  });

  it("gives a loot cap that does not depend on the victim treasury", () => {
    const { state, targetId } = raidSetup();
    const capOf = (silver: number) => {
      const s = {
        ...state,
        factions: state.factions.map((f) => (f.id === ASTRID ? { ...f, treasury: { ...f.treasury, silver } } : f))
      };
      return listRaidOptions(s, twinFjords, warbandOf(s, BJORN_HIRD)).find((o) => o.settlementId === targetId)!
        .lootCap;
    };
    expect(capOf(0)).toBeGreaterThan(0);
    expect(capOf(0)).toBe(capOf(5000));
  });
});
