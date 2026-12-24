import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  canonicalStringify,
  computeStateHash,
  createInitialState,
  decodeSaveFile,
  encodeSaveFile,
  GAME_VERSION,
  HexMap,
  loadSimWasm,
  SAVE_FORMAT_VERSION,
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
