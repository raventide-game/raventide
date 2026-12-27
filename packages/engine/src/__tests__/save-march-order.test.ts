import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  BUILDING_KINDS,
  canonicalStringify,
  computeSettlementCapacity,
  computeStateHash,
  createInitialState,
  decodeSaveFile,
  encodeSaveFile,
  GAME_VERSION,
  HexMap,
  loadSimWasm,
  SAVE_FORMAT_VERSION,
  TRADITION_TREES,
  TWIN_FJORDS_MAP,
  type GameState,
  type ISimEngine
} from "../index.js";

const engineRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const wasmPath = path.join(engineRoot, "wasm", "raventide_sim_wasm.wasm");
const enc = new TextEncoder();
const salt = new Uint8Array(16).fill(0x31);
const nonce = new Uint8Array(12).fill(0x41);

function initialState(): GameState {
  return createInitialState(
    {
      seed: 4242,
      mapId: "twin-fjords",
      factions: [
        { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
        { id: "clan-astrid", name: "Clan Astrid", isHuman: false }
      ]
    },
    HexMap.fromDefinition(TWIN_FJORDS_MAP)
  );
}

function sealPayload(sim: ISimEngine, state: GameState, payload: unknown): Uint8Array {
  const header = {
    formatVersion: SAVE_FORMAT_VERSION,
    gameVersion: GAME_VERSION,
    turn: state.turn,
    year: state.year,
    season: state.season,
    mapId: state.mapId,
    stateHash: computeStateHash(state),
    mode: "sp" as const
  };
  return sim.encryptSave(
    enc.encode(canonicalStringify(header)),
    enc.encode(canonicalStringify(payload)),
    salt,
    nonce
  );
}

describe("march order persistence in save files", () => {
  it("round-trips a march order through an SP save and omits it when absent", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));
    const state = initialState();
    const warband = state.warbands.find((w) => w.factionId === "clan-bjorn")!;
    const marchOrder = { warbandId: warband.id, destination: { q: 7, r: -3 }, turn: state.turn };

    const decoded = decodeSaveFile(sim, encodeSaveFile(sim, state, { marchOrder, salt, nonce }));
    expect(decoded.marchOrder).toEqual(marchOrder);
    expect(computeStateHash(decoded.state)).toBe(computeStateHash(state));

    const plain = decodeSaveFile(sim, encodeSaveFile(sim, state, { salt, nonce }));
    expect(plain.marchOrder).toBeUndefined();
  });

  it("rejects march orders for unknown warbands, future turns, bad coords, or extra keys", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));
    const state = initialState();
    const warbandId = state.warbands[0]!.id;
    const valid = { warbandId, destination: { q: 1, r: 2 }, turn: state.turn };

    expect(decodeSaveFile(sim, sealPayload(sim, state, { state, marchOrder: valid })).marchOrder).toEqual(valid);

    const bad: unknown[] = [
      { ...valid, warbandId: "ghost" },
      { ...valid, turn: state.turn + 1 },
      { ...valid, turn: 0 },
      { ...valid, destination: { q: 1.5, r: 2 } },
      { ...valid, destination: { q: 1 } },
      { ...valid, extra: true },
      "north"
    ];
    for (const marchOrder of bad) {
      expect(() => decodeSaveFile(sim, sealPayload(sim, state, { state, marchOrder }))).toThrow(
        /corrupted or tampered/i
      );
    }
    expect(() => decodeSaveFile(sim, sealPayload(sim, state, { state, junk: 1 }))).toThrow(
      /corrupted or tampered/i
    );
    expect(() => decodeSaveFile(sim, sealPayload(sim, state, state))).toThrow(/corrupted or tampered/i);
    expect(() => encodeSaveFile(sim, state, { marchOrder: { ...valid, warbandId: "ghost" } })).toThrow(
      /march order/i
    );
  });
});

describe("fog memory persistence in save files", () => {
  it("round-trips remembered rival holds and land sites through an SP save", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));
    const state = initialState();
    const rivalHold = state.settlements.find((s) => s.factionId === "clan-astrid")!;
    const village = state.villages[0]!;
    const sightMemory = [
      {
        factionId: "clan-bjorn",
        holds: [rivalHold],
        sites: [
          { coord: village.coord, village: { id: village.id, name: village.name, coord: village.coord, lastRaidedTurn: 0 } },
          { coord: { q: 3, r: -1 }, village: null },
          { coord: state.villages[1]!.coord, village: state.villages[1]! },
          { coord: { q: 4, r: -2 }, village: { id: "site-4,-2", name: "Village", coord: { q: 4, r: -2 }, lastRaidedTurn: 0 } }
        ]
      }
    ];
    const decoded = decodeSaveFile(sim, encodeSaveFile(sim, state, { sightMemory, salt, nonce }));
    expect(decoded.sightMemory).toEqual(sightMemory);
    expect(decodeSaveFile(sim, encodeSaveFile(sim, state, { salt, nonce })).sightMemory).toBeUndefined();
  });

  it("keeps a remembered rival hold that uses its owner's extra building slot", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));
    const base = initialState();
    const state: GameState = {
      ...base,
      factions: base.factions.map((f) =>
        f.id === "clan-astrid" ? { ...f, unlockedTraditions: [...TRADITION_TREES[1]!.nodeIds] } : f
      )
    };
    const rival = state.factions.find((f) => f.id === "clan-astrid")!;
    const hold = state.settlements.find((s) => s.factionId === "clan-astrid")!;
    const slots = computeSettlementCapacity(hold, rival).maxSlots;
    expect(slots).toBe(computeSettlementCapacity(hold).maxSlots + 1);
    const full = {
      ...hold,
      buildings: BUILDING_KINDS.slice(0, slots).map((kind) => ({ kind, tier: 1 as const, masteryXp: 0, idleTurns: 0 }))
    };
    const sightMemory = [{ factionId: "clan-bjorn", holds: [full], sites: [] }];
    expect(decodeSaveFile(sim, encodeSaveFile(sim, state, { sightMemory, salt, nonce })).sightMemory).toEqual(sightMemory);
  });

  it("rejects forged fog memory", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));
    const state = initialState();
    const rivalHold = state.settlements.find((s) => s.factionId === "clan-astrid")!;
    const ownHold = state.settlements.find((s) => s.factionId === "clan-bjorn")!;
    const entry = { factionId: "clan-bjorn", holds: [rivalHold], sites: [] };
    expect(decodeSaveFile(sim, sealPayload(sim, state, { state, sightMemory: [entry] })).sightMemory).toEqual([entry]);
    const bad: unknown[] = [
      [{ ...entry, factionId: "ghost" }],
      [entry, entry],
      [{ ...entry, holds: [ownHold] }],
      [{ ...entry, holds: [{ ...rivalHold, name: "" }] }],
      [{ ...entry, sites: [{ coord: { q: 1.5, r: 0 }, village: null }] }],
      [{ ...entry, sites: [{ coord: { q: 1, r: 0 }, village: { id: "v", name: "V", coord: { q: 2, r: 0 }, lastRaidedTurn: 0 } }] }],
      [{ ...entry, sites: [{ coord: { q: 1, r: 0 }, village: { id: "v", name: "V", coord: { q: 1, r: 0 }, lastRaidedTurn: 99 } }] }],
      [{ ...entry, extra: 1 }],
      "fog"
    ];
    for (const sightMemory of bad) {
      expect(() => decodeSaveFile(sim, sealPayload(sim, state, { state, sightMemory }))).toThrow(/corrupted or tampered/i);
    }
  });
});
