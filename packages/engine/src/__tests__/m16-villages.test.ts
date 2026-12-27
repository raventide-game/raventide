import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  applyCommand,
  applyTurnBatch,
  computeFactionVisibility,
  computeSettlementCapacity,
  computeStateHash,
  createInitialState,
  decodeSaveFile,
  encodeSaveFile,
  evaluateVictory,
  FOUNDING_CONSTANTS,
  getFoundingCost,
  getFactionObservers,
  getFoundingSiteBlock,
  hexDistance,
  HexMap,
  isLandPassable,
  isValidGameState,
  loadSimWasm,
  MP_PROTOCOL_VERSION,
  TWIN_FJORDS_MAP,
  TsBotPlanner,
  VILLAGE_CONSTANTS,
  validateWireMessage,
  VISIBILITY_VISIBLE,
  type AxialCoord,
  type GameState,
  type Settlement,
  type Village
} from "../index.js";
import { turnFactionRank } from "../state/turnOrder.js";

const wasmPath = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../wasm/raventide_sim_wasm.wasm"
);
const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);

function newGame(seed = 7): GameState {
  return createInitialState(
    {
      seed,
      mapId: map.id,
      factions: [
        { id: "a", name: "A", isHuman: true },
        { id: "b", name: "B", isHuman: true }
      ]
    },
    map
  );
}

function freeNeighbor(state: GameState, coord: AxialCoord): AxialCoord {
  const tile = map.tiles.find(
    (t) =>
      hexDistance(t, coord) === 1 &&
      isLandPassable(t) &&
      !state.warbands.some((w) => w.coord.q === t.q && w.coord.r === t.r) &&
      !state.settlements.some((s) => hexDistance(s.coord, t) === 0)
  );
  return { q: tile!.q, r: tile!.r };
}

function withHirdAt(state: GameState, factionId: string, coord: AxialCoord): GameState {
  return {
    ...state,
    warbands: state.warbands.map((w) =>
      w.id === `${factionId}-hird` ? { ...w, coord, embarked: false } : w
    )
  };
}

function besideVillage(state: GameState): { state: GameState; village: Village } {
  const village = state.villages[0]!;
  return { state: withHirdAt(state, "a", freeNeighbor(state, village.coord)), village };
}

const hird = (state: GameState) => state.warbands.find((w) => w.id === "a-hird")!;
const faction = (state: GameState) => state.factions.find((f) => f.id === "a")!;
const capital = (state: GameState) => state.settlements.find((s) => s.factionId === "a" && s.isCapital)!;

function rich(state: GameState): GameState {
  return {
    ...state,
    factions: state.factions.map((f) => ({
      ...f,
      treasury: { timber: 5000, iron: 5000, stone: 5000, silver: 5000 }
    })),
    settlements: state.settlements.map((s) => ({ ...s, karls: 200, food: 200 }))
  };
}

function foundingSite(state: GameState): AxialCoord {
  const tile = map.tiles.find((t) => getFoundingSiteBlock(state, map, t) === null);
  return { q: tile!.q, r: tile!.r };
}

describe("village placement", () => {
  it("is seeded, identical per match and different across seeds", () => {
    expect(newGame().villages).toEqual(newGame().villages);
    expect(computeStateHash(newGame())).toBe(computeStateHash(newGame()));
    expect(newGame(8).villages.map((v) => v.id)).not.toEqual(newGame(9).villages.map((v) => v.id));
  });

  it("scales with land area and keeps spacing", () => {
    const state = newGame();
    const land = map.tiles.filter((t) => isLandPassable(t)).length;
    expect(state.villages.length).toBeGreaterThan(0);
    expect(state.villages.length).toBeLessThanOrEqual(
      Math.floor(land / VILLAGE_CONSTANTS.landHexesPerVillage)
    );
    for (const village of state.villages) {
      const tile = map.getTile(village.coord)!;
      expect(isLandPassable(tile)).toBe(true);
      for (const s of state.settlements) {
        expect(hexDistance(village.coord, s.coord)).toBeGreaterThanOrEqual(
          VILLAGE_CONSTANTS.minStartDistance
        );
      }
      for (const other of state.villages) {
        if (other.id === village.id) continue;
        expect(hexDistance(village.coord, other.coord)).toBeGreaterThanOrEqual(
          VILLAGE_CONSTANTS.minSpacing
        );
      }
    }
  });
});

describe("village actions", () => {
  it("raids for loot, weakens the village and starts a cooldown", () => {
    const { state, village } = besideVillage(newGame());
    const raid = { type: "RAID_VILLAGE", factionId: "a", warbandId: "a-hird", villageId: village.id } as const;
    const next = applyCommand(state, raid, map).state;
    expect(faction(next).treasury.silver).toBeGreaterThan(faction(state).treasury.silver);
    expect(capital(next).food).toBeGreaterThan(capital(state).food);
    expect(faction(next).renown).toBeGreaterThan(faction(state).renown);
    const after = next.villages.find((v) => v.id === village.id)!;
    expect(after.population).toBeLessThan(village.population);
    expect(after.militia).toBeLessThan(village.militia);
    expect(hird(next).remainingMp).toBe(0);
    const rested = withHirdAt(
      { ...next, warbands: next.warbands.map((w) => ({ ...w, remainingMp: w.maxMp })) },
      "a",
      hird(next).coord
    );
    expect(() => applyCommand(rested, raid, map)).toThrow(/recently raided/);
  });

  it("captures a village as a small settlement", () => {
    const { state, village } = besideVillage(newGame());
    const next = applyCommand(
      state,
      { type: "CAPTURE_VILLAGE", factionId: "a", warbandId: "a-hird", villageId: village.id },
      map
    ).state;
    expect(next.villages.some((v) => v.id === village.id)).toBe(false);
    const held = next.settlements.find((s) => hexDistance(s.coord, village.coord) === 0)!;
    expect(held.factionId).toBe("a");
    expect(held.kind).toBe("VILLAGE");
    expect(computeSettlementCapacity(held).maxSlots).toBe(1);
    expect(next.ownedSettlements["a"]).toHaveLength(2);
    expect(isValidGameState(next)).toBe(true);
  });

  it("razes a village for bigger loot and leaves ruins", () => {
    const { state, village } = besideVillage(newGame());
    const command = { factionId: "a", warbandId: "a-hird", villageId: village.id } as const;
    const raided = applyCommand(state, { type: "RAID_VILLAGE", ...command }, map).state;
    const razed = applyCommand(state, { type: "RAZE_VILLAGE", ...command }, map).state;
    expect(faction(razed).treasury.silver).toBeGreaterThan(faction(raided).treasury.silver);
    expect(faction(razed).renown).toBeGreaterThan(faction(raided).renown);
    expect(razed.villages.some((v) => v.id === village.id)).toBe(false);
    expect(razed.ruins).toEqual([village.coord]);
  });

  it("rejects a warband that is too weak or too far", () => {
    const { state, village } = besideVillage(newGame());
    const command = { type: "RAID_VILLAGE", factionId: "a", villageId: village.id } as const;
    expect(() => applyCommand(newGame(), { ...command, warbandId: "a-hird" }, map)).toThrow(/next to/);
    const weak = {
      ...state,
      warbands: state.warbands.map((w) =>
        w.id === "a-hird" ? { ...w, regiments: [{ ...w.regiments[0]!, count: 5 }] } : w
      )
    };
    expect(() => applyCommand(weak, { ...command, warbandId: "a-hird" }, map)).toThrow(/too strong/);
  });

  it("lets the second faction in one batch lose the race without a skipped command", () => {
    const first = besideVillage(newGame());
    const state = withHirdAt(first.state, "b", freeNeighbor(first.state, first.village.coord));
    const result = applyTurnBatch(
      state,
      {
        turn: state.turn,
        commands: ["a", "b"].map((id) => ({
          type: "CAPTURE_VILLAGE" as const,
          factionId: id,
          warbandId: `${id}-hird`,
          villageId: first.village.id
        }))
      },
      map
    );
    expect(result.events.filter((e) => e.kind === "VILLAGE_CAPTURED")).toHaveLength(1);
  });

  it("regrows population and militia over turns", () => {
    const { state, village } = besideVillage(newGame());
    let next = applyCommand(
      state,
      { type: "RAID_VILLAGE", factionId: "a", warbandId: "a-hird", villageId: village.id },
      map
    ).state;
    const raided = next.villages.find((v) => v.id === village.id)!;
    next = applyTurnBatch(next, { turn: next.turn, commands: [] }, map).state;
    const later = next.villages.find((v) => v.id === village.id)!;
    expect(later.population).toBeGreaterThan(raided.population);
    expect(later.militia).toBeGreaterThan(raided.militia);
  });
});

describe("founding", () => {
  function found(state: GameState, site: AxialCoord): GameState {
    return applyCommand(
      withHirdAt(state, "a", site),
      { type: "FOUND_SETTLEMENT", factionId: "a", warbandId: "a-hird", settlementId: capital(state).id },
      map
    ).state;
  }

  it("charges resources and people and starts a tiny settlement", () => {
    const state = rich(newGame());
    const site = foundingSite(state);
    const cost = getFoundingCost(faction(state));
    const next = found(state, site);
    expect(faction(next).treasury.silver).toBe(faction(state).treasury.silver - cost.silver);
    expect(faction(next).treasury.timber).toBe(faction(state).treasury.timber - cost.timber);
    expect(capital(next).food).toBe(capital(state).food - cost.food);
    expect(capital(next).karls).toBe(capital(state).karls - cost.karls);
    const founded = next.settlements.find((s) => hexDistance(s.coord, site) === 0)!;
    expect(founded.kind).toBe("FOUNDED");
    expect(founded.karls).toBeLessThan(cost.karls + 1);
    expect(isValidGameState(next)).toBe(true);
  });

  it("escalates the cost and enforces a cooldown", () => {
    const state = rich(newGame());
    const next = found(state, foundingSite(state));
    expect(getFoundingCost(faction(next)).silver).toBeGreaterThan(getFoundingCost(faction(state)).silver);
    const ready = {
      ...next,
      warbands: next.warbands.map((w) => ({ ...w, remainingMp: w.maxMp }))
    };
    expect(() => found(ready, foundingSite(ready))).toThrow(/cooldown/i);
    expect(FOUNDING_CONSTANTS.cooldownTurns).toBeGreaterThanOrEqual(12);
  });

  it("rejects sites near any settlement or village", () => {
    const state = rich(newGame());
    expect(getFoundingSiteBlock(state, map, state.villages[0]!.coord)).toMatch(/close/);
    expect(getFoundingSiteBlock(state, map, state.settlements[0]!.coord)).toMatch(/close/);
  });

  it("only counts settlements and villages the founder sees now, so the site check is no free probe", () => {
    const state = rich(newGame());
    const village = state.villages[0]!;
    const villageIdx = map.getTileIndex(village.coord.q, village.coord.r);
    const seesVillage = (s: GameState) =>
      computeFactionVisibility(map, [], getFactionObservers(s, map, "a")).tiers[villageIdx] === VISIBILITY_VISIBLE;
    const site = map.tiles.find(
      (t) =>
        hexDistance(t, village.coord) === 2 &&
        getFoundingSiteBlock({ ...state, villages: [] }, map, t) === null &&
        !seesVillage(withHirdAt(state, "a", t))
    )!;
    const atSite = withHirdAt(state, "a", site);
    const watched: GameState = {
      ...atSite,
      warbands: [...atSite.warbands, { ...hird(atSite), id: "a-watch", coord: freeNeighbor(state, village.coord) }]
    };
    const explored: GameState = { ...atSite, exploredByFaction: { ...atSite.exploredByFaction, a: [villageIdx] } };
    expect(getFoundingSiteBlock(atSite, map, site, { factionId: "a", sight: atSite })).toBeNull();
    expect(getFoundingSiteBlock(explored, map, site, { factionId: "a", sight: explored })).toBeNull();
    expect(getFoundingSiteBlock(watched, map, site, { factionId: "a", sight: watched })).toMatch(/close/);
    expect(getFoundingSiteBlock(atSite, map, site, { factionId: "a", sight: { ...atSite, fogOfWar: false } })).toMatch(/close/);
    expect(getFoundingSiteBlock(atSite, map, site)).toMatch(/close/);
    const beside = freeNeighbor(state, village.coord);
    expect(getFoundingSiteBlock(state, map, beside, { factionId: "a", sight: withHirdAt(state, "a", beside) })).toMatch(/close/);

    const next = found(state, site);
    expect(next.settlements.some((s) => s.coord.q === site.q && s.coord.r === site.r)).toBe(true);
    expect(() => found(watched, site)).toThrow(/close/);

    const free = (t: AxialCoord) =>
      isLandPassable(map.getTile(t)!) &&
      hexDistance(t, site) > 1 &&
      !state.warbands.some((w) => hexDistance(w.coord, t) === 0) &&
      !state.settlements.some((x) => hexDistance(x.coord, t) === 0);
    const pairs = map.tiles.flatMap((a) =>
      hexDistance(a, village.coord) === 2 && free(a)
        ? map.tiles
            .filter((n) => hexDistance(n, a) === 1 && hexDistance(n, village.coord) === 1 && free(n))
            .map((n) => ({ away: { q: a.q, r: a.r }, near: { q: n.q, r: n.r } }))
        : []
    );
    const { away, near } = pairs.find(
      (p) => !seesVillage({ ...atSite, warbands: [...atSite.warbands, { ...hird(atSite), id: "a-watch", coord: p.away }] })
    )!;
    const withWatch = (coord: AxialCoord): GameState => ({
      ...atSite,
      warbands: [...atSite.warbands, { ...hird(atSite), id: "a-watch", coord }]
    });
    const foundThenMove = (start: GameState, path: AxialCoord[]) =>
      applyTurnBatch(
        start,
        {
          turn: start.turn,
          commands: [
            { type: "FOUND_SETTLEMENT", factionId: "a", warbandId: "a-hird", settlementId: capital(state).id },
            { type: "MOVE_WARBAND", factionId: "a", warbandId: "a-watch", path }
          ]
        },
        map
      ).state;
    expect(() => foundThenMove(withWatch(near), [near, away])).toThrow(/close/);
    const movedIn = foundThenMove(withWatch(away), [away, near]);
    expect(movedIn.warbands.find((w) => w.id === "a-watch")!.coord).toEqual({ q: near.q, r: near.r });
    expect(movedIn.settlements.some((s) => s.coord.q === site.q && s.coord.r === site.r)).toBe(true);

    const moveThenFoundResult = applyTurnBatch(
      withHirdAt(state, "a", away),
      {
        turn: state.turn,
        commands: [
          { type: "FOUND_SETTLEMENT", factionId: "a", warbandId: "a-hird", settlementId: capital(state).id },
          { type: "MOVE_WARBAND", factionId: "a", warbandId: "a-hird", path: [away, near] }
        ]
      },
      map,
      { skipInvalidCommands: true }
    );
    const moveThenFound = moveThenFoundResult.state;
    expect(JSON.stringify(moveThenFoundResult.events)).toMatch(/too close/);
    expect(hird(moveThenFound).coord).toEqual({ q: near.q, r: near.r });
    expect(moveThenFound.settlements.some((s) => hexDistance(s.coord, near) === 0)).toBe(false);
  });

  it("names a founded settlement from its own holds only, so the name tells nothing about rival holds or vision", () => {
    const state = rich(newGame());
    const site = foundingSite(state);
    const atSite = withHirdAt(state, "a", site);
    const tiers = computeFactionVisibility(map, [], getFactionObservers(atSite, map, "a")).tiers;
    const hidden = state.settlements.find(
      (s) => s.factionId !== "a" && tiers[map.getTileIndex(s.coord.q, s.coord.r)] !== VISIBILITY_VISIBLE
    )!;
    const nameAt = (s: GameState) => found(s, site).settlements.find((x) => hexDistance(x.coord, site) === 0)!.name;
    const base = nameAt(state);
    const renamed = { ...state, settlements: state.settlements.map((s) => (s.id === hidden.id ? { ...s, name: base } : s)) };
    const fewer = { ...state, settlements: state.settlements.filter((s) => s.id !== hidden.id) };
    expect(nameAt(renamed)).toBe(base);
    expect(nameAt(fewer)).toBe(base);
    expect(nameAt({ ...renamed, fogOfWar: false })).toBe(base);
    const ownClash = { ...state, settlements: state.settlements.map((s) => (s.id === capital(state).id ? { ...s, name: base } : s)) };
    expect(nameAt(ownClash)).toBe(`${base} 2`);
  });

  it("is clearly more expensive than capturing an equal village", () => {
    const { state: beside, village } = besideVillage(rich(newGame()));
    const captured = applyCommand(
      beside,
      { type: "CAPTURE_VILLAGE", factionId: "a", warbandId: "a-hird", villageId: village.id },
      map
    ).state;
    const site = foundingSite(rich(newGame()));
    const founded = found(rich(newGame()), site);

    const wealth = (s: GameState) => {
      const t = faction(s).treasury;
      const people = s.settlements.filter((x) => x.factionId === "a").reduce((n, x) => n + x.karls + x.food, 0);
      const men = s.warbands.filter((w) => w.factionId === "a").flatMap((w) => w.regiments).reduce((n, r) => n + r.count, 0);
      return t.silver + t.timber + people + men;
    };
    const captureCost = wealth(beside) - wealth(captured);
    const foundCost = wealth(rich(newGame())) - wealth(founded);
    expect(captureCost).toBeLessThan(0);
    expect(foundCost).toBeGreaterThan(300);

    const size = (s: GameState, at: AxialCoord) =>
      s.settlements.find((x) => hexDistance(x.coord, at) === 0)!.karls;
    expect(size(captured, village.coord)).toBeGreaterThanOrEqual(size(founded, site));
  });
});

describe("minor settlements", () => {
  it("cannot hold feasts, so they do not farm renown", () => {
    const state = rich(newGame());
    const minor = {
      ...state,
      settlements: state.settlements.map((s) => ({ ...s, kind: "VILLAGE" as const }))
    };
    expect(() =>
      applyCommand(minor, { type: "HOLD_FEAST", factionId: "a", settlementId: capital(state).id }, map)
    ).toThrow(/too small/);
  });
});

describe("founding races", () => {
  it("drops founding quietly when a rival besieged the source earlier in the batch", () => {
    const state = rich(newGame());
    const source = capital(state);
    const site = foundingSite(state);
    const besiegerAt = freeNeighbor(state, source.coord);
    const cleared = {
      ...state,
      warbands: state.warbands.filter((w) => w.id !== "a-scout" && w.id !== "b-scout")
    };
    const staged = withHirdAt(withHirdAt(cleared, "a", site), "b", besiegerAt);
    const turn = [1, 2].find(
      (t) => turnFactionRank(["a", "b"], t).get("b")! < turnFactionRank(["a", "b"], t).get("a")!
    )!;
    const result = applyTurnBatch(
      { ...staged, turn },
      {
        turn,
        commands: [
          { type: "START_SIEGE", factionId: "b", warbandId: "b-hird", settlementId: source.id },
          { type: "FOUND_SETTLEMENT", factionId: "a", warbandId: "a-hird", settlementId: source.id }
        ]
      },
      map
    );
    expect(result.state.sieges).toHaveLength(1);
    expect(result.events.some((e) => e.kind === "SETTLEMENT_FOUNDED")).toBe(false);
  });
});

describe("victory and trust boundaries", () => {
  it("does not count villages or founded settlements toward High King", () => {
    const state = newGame();
    const extra = (kind: Settlement["kind"], n: number): Settlement => ({
      ...capital(state),
      id: `x${n}`,
      ...(kind ? { kind } : {}),
      coord: { q: n, r: 0 },
      isCapital: false
    });
    const input = {
      turn: 2,
      rules: state.victoryRules,
      factions: state.factions,
      relations: state.diplomaticRelations
    };
    expect(
      evaluateVictory({ ...input, settlements: [...state.settlements, extra("VILLAGE", 1), extra("FOUNDED", 2)] })
    ).toBeNull();
    expect(
      evaluateVictory({ ...input, settlements: [...state.settlements, extra(undefined, 1), extra(undefined, 2)] })?.path
    ).toBe("HIGH_KING");
  });

  it("round trips saves and rejects forged village data", async () => {
    const state = newGame();
    const sim = await loadSimWasm(readFileSync(wasmPath));
    expect(decodeSaveFile(sim, encodeSaveFile(sim, state)).state.villages).toEqual(state.villages);
    const forge = (patch: Partial<Village>) => ({
      ...state,
      villages: [{ ...state.villages[0]!, ...patch }, ...state.villages.slice(1)]
    });
    expect(isValidGameState(forge({ population: 1_000_000 }))).toBe(false);
    expect(isValidGameState(forge({ militia: -1 }))).toBe(false);
    expect(isValidGameState(forge({ coord: state.settlements[0]!.coord }))).toBe(false);
    expect(isValidGameState({ ...state, ruins: [{ q: 0.5, r: 0 }] })).toBe(false);
    expect(
      isValidGameState({
        ...state,
        settlements: state.settlements.map((s) => ({ ...s, kind: "CITY" }))
      })
    ).toBe(false);
  });

  it("validates the new commands on the wire", () => {
    const wire = (command: object) =>
      validateWireMessage({
        type: "TURN_REVEAL",
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: "room",
        turn: 1,
        peerId: "peer-a",
        factionId: "a",
        nonce: "0".repeat(32),
        commands: [command]
      });
    const base = { factionId: "a", warbandId: "a-hird" };
    for (const type of ["RAID_VILLAGE", "CAPTURE_VILLAGE", "RAZE_VILLAGE"]) {
      expect(wire({ ...base, type, villageId: "village-1_1" })).not.toBeNull();
      expect(wire({ ...base, type })).toBeNull();
    }
    expect(wire({ ...base, type: "FOUND_SETTLEMENT", settlementId: "s" })).not.toBeNull();
    expect(wire({ ...base, type: "FOUND_SETTLEMENT", settlementId: "s", name: "x" })).toBeNull();
  });
});

describe("bots and villages", () => {
  function botGame(seed: number): GameState {
    return createInitialState(
      {
        seed,
        mapId: map.id,
        factions: (["BERSERKER_RAIDER", "STEADFAST_BUILDER"] as const).map((botPersonality, i) => ({
          id: `bot${i}`,
          name: `Bot${i}`,
          isHuman: false,
          botPersonality
        }))
      },
      map
    );
  }

  it("raid and capture villages without invalid commands", () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 4; seed++) {
      let state = botGame(seed);
      const planner = new TsBotPlanner();
      for (let t = 0; t < 80; t++) {
        const commands = planner.planAllBotsTurn(state, map);
        const result = applyTurnBatch(state, { turn: state.turn, commands }, map, {
          skipInvalidCommands: true
        });
        for (const e of result.events) {
          seen.add(e.kind);
          if (e.kind === "COMMAND_SKIPPED") expect(e.message).not.toMatch(/VILLAGE|FOUND/);
        }
        state = result.state;
      }
    }
    expect(seen).toContain("VILLAGE_RAIDED");
    expect(seen).toContain("VILLAGE_CAPTURED");
  });

  it("found only when rich and no village is near", () => {
    const base = botGame(3);
    const site = foundingSite({ ...base, villages: [] });
    const at = (state: GameState): GameState => ({
      ...state,
      warbands: state.warbands.map((w) => (w.id === "bot1-hird" ? { ...w, coord: site } : w))
    });
    const founds = (state: GameState) =>
      new TsBotPlanner()
        .planFactionTurn(state, map, "bot1")
        .some((c) => c.type === "FOUND_SETTLEMENT");
    expect(founds(at({ ...rich(base), villages: [] }))).toBe(true);
    expect(founds(at({ ...base, villages: [] }))).toBe(false);
  });
});
