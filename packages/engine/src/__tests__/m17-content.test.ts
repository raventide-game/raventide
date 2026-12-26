import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  applyCommand,
  applyTurnBatch,
  createInitialState,
  decodeSaveFile,
  DILEMMA_BY_ID,
  loadSimWasm,
  DILEMMA_CATALOG,
  encodeSaveFile,
  getVillageActionPreview,
  getWinterDisaster,
  getWinterSeverity,
  hexDistance,
  HexMap,
  isLandPassable,
  isSeaIced,
  isValidGameState,
  MP_PROTOCOL_VERSION,
  TWIN_FJORDS_MAP,
  TsBotPlanner,
  VILLAGE_CONSTANTS,
  validateWireMessage,
  WINTER_CONSTANTS,
  type AxialCoord,
  type GameCommand,
  type GameState,
  type VillageInteraction
} from "../index.js";

const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);
const wasmPath = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../wasm/raventide_sim_wasm.wasm"
);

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

function beside(state: GameState, factionId = "a", village = state.villages[0]!): GameState {
  const coord = freeNeighbor(state, village.coord);
  return {
    ...state,
    warbands: state.warbands.map((w) =>
      w.id === `${factionId}-hird` ? { ...w, coord, embarked: false, remainingMp: w.maxMp } : w
    )
  };
}

const COMMAND: Record<VillageInteraction, "RAID_VILLAGE" | "CAPTURE_VILLAGE" | "RAZE_VILLAGE" | "DEMAND_TRIBUTE"> = {
  RAID: "RAID_VILLAGE",
  CAPTURE: "CAPTURE_VILLAGE",
  RAZE: "RAZE_VILLAGE",
  TRIBUTE: "DEMAND_TRIBUTE"
};

function act(state: GameState, action: VillageInteraction, factionId = "a") {
  return applyCommand(
    state,
    { type: COMMAND[action], factionId, warbandId: `${factionId}-hird`, villageId: state.villages[0]!.id },
    map
  );
}

const faction = (s: GameState, id = "a") => s.factions.find((f) => f.id === id)!;
const capital = (s: GameState, id = "a") => s.settlements.find((x) => x.factionId === id && x.isCapital)!;
const advance = (s: GameState, commands: GameCommand[] = []) =>
  applyTurnBatch(s, { turn: s.turn, commands }, map);

describe("village tuning", () => {
  it("pays as much renown for capture as for raze and slows raid farming", () => {
    expect(VILLAGE_CONSTANTS.captureRenown).toBe(12);
    expect(VILLAGE_CONSTANTS.raidCooldownTurns).toBe(12);
  });
});

describe("village action preview", () => {
  for (const action of ["RAID", "CAPTURE", "RAZE", "TRIBUTE"] as const) {
    it(`equals the applied result for ${action}, with faction loot bonus`, () => {
      let state = beside(newGame());
      state = {
        ...state,
        factions: state.factions.map((f) =>
          f.id === "a" ? { ...f, unlockedTraditions: ["RAID_IRON_SPOILS"] } : f
        )
      };
      const village = state.villages[0]!;
      const preview = getVillageActionPreview(state, "a", "a-hird", village.id, action);
      expect(preview.block).toBeNull();
      const next = act(state, action).state;
      const men = (s: GameState) =>
        s.warbands.find((w) => w.id === "a-hird")!.regiments.reduce((n, r) => n + r.count, 0);
      expect(faction(next).treasury.silver - faction(state).treasury.silver).toBe(preview.silver);
      expect(faction(next).renown - faction(state).renown).toBe(preview.renown);
      expect(men(state) - men(next)).toBe(preview.menLost);
      expect(capital(next).food - capital(state).food).toBe(preview.food);
      expect(capital(next).thralls - capital(state).thralls).toBe(preview.thralls);
      if (action === "CAPTURE") {
        expect(next.settlements.find((s) => s.kind === "VILLAGE")!.karls).toBe(preview.karls);
      }
    });
  }

  it("reports the block reason", () => {
    const state = newGame();
    const preview = getVillageActionPreview(state, "a", "a-hird", state.villages[0]!.id, "RAID");
    expect(preview.block).not.toBeNull();
  });
});

describe("village tribute", () => {
  it("makes the village tributary and pays income while it stays a village", () => {
    const state = beside(newGame());
    const next = act(state, "TRIBUTE").state;
    expect(next.villages[0]!.tributaryOf).toBe("a");
    expect(next.villages).toHaveLength(state.villages.length);
    expect(next.settlements).toHaveLength(state.settlements.length);
    const paid = advance(next).state;
    const unpaid = advance({ ...next, villages: state.villages }).state;
    expect(faction(paid).treasury.silver - faction(unpaid).treasury.silver).toBe(VILLAGE_CONSTANTS.tributeSilver);
    expect(capital(paid).food - capital(unpaid).food).toBe(VILLAGE_CONSTANTS.tributeFood);
  });

  it("demands silver from a warband that cannot overawe the militia", () => {
    const state = beside(newGame());
    const weak: GameState = {
      ...state,
      warbands: state.warbands.map((w) =>
        w.id === "a-hird" ? { ...w, regiments: [{ ...w.regiments[0]!, count: 1 }] } : w
      )
    };
    const rich = { ...weak, factions: weak.factions.map((f) => ({ ...f, treasury: { ...f.treasury, silver: 500 } })) };
    const paid = act(rich, "TRIBUTE").state;
    expect(faction(paid).treasury.silver).toBe(500 - VILLAGE_CONSTANTS.tributeCostSilver);
    const poor = { ...weak, factions: weak.factions.map((f) => ({ ...f, treasury: { ...f.treasury, silver: 0 } })) };
    expect(() => act(poor, "TRIBUTE")).toThrow();
  });

  it("refuses a second tribute demand", () => {
    const next = act(beside(newGame()), "TRIBUTE").state;
    expect(() => act(beside(next, "b"), "TRIBUTE", "b")).toThrow();
  });

  it("ends when anyone raids, and costs the patron renown", () => {
    const tributary = act(beside(newGame()), "TRIBUTE").state;
    const byRival = act(beside(tributary, "b"), "RAID", "b").state;
    expect(byRival.villages[0]!.tributaryOf).toBeUndefined();
    const patron = beside(tributary, "a");
    const byPatron = act(patron, "RAID").state;
    expect(byPatron.villages[0]!.tributaryOf).toBeUndefined();
    expect(faction(byPatron).renown - faction(patron).renown).toBe(
      VILLAGE_CONSTANTS.raidRenown - VILLAGE_CONSTANTS.tributeBetrayalRenown
    );
  });

  it("round trips saves, rejects forged patrons and validates the wire command", async () => {
    const next = act(beside(newGame()), "TRIBUTE").state;
    expect(next.schemaVersion).toBe(4);
    const sim = await loadSimWasm(readFileSync(wasmPath));
    const decoded = decodeSaveFile(sim, encodeSaveFile(sim, next));
    expect(decoded.state.villages[0]!.tributaryOf).toBe("a");
    const forged = { ...next, villages: [{ ...next.villages[0]!, tributaryOf: "zz" }, ...next.villages.slice(1)] };
    expect(isValidGameState(forged)).toBe(false);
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
    const command = { type: "DEMAND_TRIBUTE", factionId: "a", warbandId: "a-hird" };
    expect(wire({ ...command, villageId: "village-1_1" })).not.toBeNull();
    expect(wire(command)).toBeNull();
    expect(wire({ ...command, villageId: "village-1_1", x: 1 })).toBeNull();
  });
});

function pending(state: GameState, dilemmaId: string): GameState {
  return {
    ...state,
    factions: state.factions.map((f) =>
      f.id === "a"
        ? {
            ...f,
            pendingDilemmas: [
              {
                instanceId: "x",
                dilemmaId,
                factionId: "a",
                settlementId: capital(state).id,
                createdTurn: state.turn
              }
            ]
          }
        : f
    )
  };
}

const resolve = (state: GameState, optionId: string) =>
  applyCommand(state, { type: "RESOLVE_DILEMMA", factionId: "a", instanceId: "x", optionId }, map).state;

describe("dilemma chains", () => {
  const starters = DILEMMA_CATALOG.filter((d) => d.baseWeight > 0 && d.options.some((o) => o.followUp));

  it("has at least three chains of two or three steps that never roll randomly mid-chain", () => {
    expect(starters.length).toBeGreaterThanOrEqual(3);
    for (const spec of DILEMMA_CATALOG) {
      for (const option of spec.options) {
        if (!option.followUp) continue;
        const next = DILEMMA_BY_ID[option.followUp.dilemmaId]!;
        expect(next).toBeDefined();
        expect(next.baseWeight).toBe(0);
      }
    }
  });

  it("raises the follow-up after the delay", () => {
    const spec = starters[0]!;
    const option = spec.options.find((o) => o.followUp && !o.costSilver)!;
    let state = resolve(pending(newGame(), spec.id), option.id);
    const followUp = option.followUp!;
    expect(isValidGameState(state)).toBe(true);
    for (let i = 0; i < followUp.delayTurns; i++) state = advance(state).state;
    expect(faction(state).pendingDilemmas.map((p) => p.dilemmaId)).toContain(followUp.dilemmaId);
    expect(isValidGameState(state)).toBe(true);
  });
});

describe("exploration discoveries", () => {
  it("reveals map around an unknown site when the choice says so", () => {
    const state = pending(newGame(), "DISCOVERY_RUMOURED_HOLD");
    const next = resolve(state, "FOLLOW_RUMOUR");
    expect(next.exploredByFaction["a"]!.length).toBeGreaterThan(state.exploredByFaction["a"]!.length);
    expect(isValidGameState(next)).toBe(true);
  });
});

describe("winter disasters", () => {
  function firstMonth(seed: number, kind: string): number {
    for (let month = 9; month < 12; month++) {
      if (getWinterDisaster(seed, 800, month) === kind) return month;
    }
    return -1;
  }
  function inWinter(kind: string): GameState {
    for (let seed = 1; seed < 500; seed++) {
      const month = firstMonth(seed, kind);
      if (month !== -1) {
        return { ...newGame(seed), year: 800, monthIndex: month, seasonIndex: 3, season: "Winter" };
      }
    }
    throw new Error(`no seed with ${kind}`);
  }

  it("is deterministic and harsh only some years", () => {
    const severities = new Set<string>();
    for (let y = 800; y < 840; y++) severities.add(getWinterSeverity(7, y));
    expect([...severities].sort()).toEqual(["HARSH", "MILD"]);
    expect(getWinterDisaster(7, 800, 3)).toBeNull();
  });

  it("announces the severity at the start of autumn", () => {
    const state: GameState = { ...newGame(), monthIndex: 5, seasonIndex: 1, season: "Summer" };
    const events = advance(state).events;
    expect(events.filter((e) => e.kind === "WINTER_OMEN")).toHaveLength(1);
  });

  it("kills a share of the men outside own land in a blizzard", () => {
    const state = inWinter("BLIZZARD");
    const far = state.villages.find((v) => hexDistance(v.coord, capital(state).coord) > 6)!;
    const out = beside(state, "a", far);
    const men = (s: GameState, id: string) =>
      s.warbands.find((w) => w.id === id)!.regiments.map((r) => r.count);
    const result = advance(out);
    expect(result.events.some((e) => e.kind === "BLIZZARD")).toBe(true);
    const before = men(out, "a-hird");
    men(result.state, "a-hird").forEach((n, i) => {
      expect(n).toBeLessThanOrEqual(before[i]! - Math.floor((before[i]! * WINTER_CONSTANTS.blizzardLossPct) / 100));
    });
  });

  it("blocks departures while the sea is iced", () => {
    const state = inWinter("SEA_ICE");
    expect(isSeaIced(state)).toBe(true);
    expect(() =>
      applyCommand(state, { type: "START_VOYAGE", factionId: "a", warbandId: "a-hird", destination: "IRISH_MONASTERIES" }, map)
    ).toThrow(/ice/);
    expect(() =>
      applyCommand(state, { type: "START_EXPEDITION", factionId: "a", warbandId: "a-hird", kind: "EXPLORE" }, map)
    ).toThrow(/ice/);
  });

  it("spoils food in a hard frost unless a granary stands", () => {
    const state = inWinter("HARD_FROST");
    const withGranary: GameState = {
      ...state,
      settlements: state.settlements.map((s) =>
        s.factionId === "a" ? { ...s, buildings: [...s.buildings, { kind: "GRANARY", tier: 1, masteryXp: 0, idleTurns: 0 }] } : s
      )
    };
    const bare = advance(state).state;
    const kept = advance(withGranary).state;
    const lost = (s: GameState) => capital(state).food - capital(s).food;
    expect(lost(bare)).toBeGreaterThan(lost(kept));
  });

  it("bot plans never try to sail through ice", () => {
    const state = inWinter("SEA_ICE");
    const bots: GameState = {
      ...state,
      factions: state.factions.map((f) => ({ ...f, isHuman: false, botPersonality: "MERCHANT_JARL" }))
    };
    const commands = new TsBotPlanner().planAllBotsTurn(bots, map);
    expect(commands.filter((c) => c.type === "START_VOYAGE" || c.type === "START_EXPEDITION")).toHaveLength(0);
  });
});

describe("bots and tribute", () => {
  const stage = (personality: "MERCHANT_JARL" | "BERSERKER_RAIDER") => {
    const state = beside(newGame());
    const held = [1, 2].map((n) => ({
      ...capital(state),
      id: `held-${n}`,
      kind: "VILLAGE" as const,
      isCapital: false,
      coord: { q: -20 - n, r: 0 }
    }));
    return {
      ...state,
      settlements: [...state.settlements, ...held],
      factions: state.factions.map((f) =>
        f.id === "a" ? { ...f, isHuman: false, botPersonality: personality } : f
      )
    } satisfies GameState;
  };
  const types = (s: GameState) => new TsBotPlanner().planAllBotsTurn(s, map).map((c) => c.type);

  it("merchant demands tribute, berserker never does", () => {
    expect(types(stage("MERCHANT_JARL"))).toContain("DEMAND_TRIBUTE");
    expect(types(stage("BERSERKER_RAIDER"))).not.toContain("DEMAND_TRIBUTE");
  });
});
