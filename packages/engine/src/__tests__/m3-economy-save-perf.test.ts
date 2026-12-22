import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  applyTurnBatch,
  createInitialState,
  decodeSaveFile,
  encodeSaveFile,
  HexMap,
  loadSimWasm,
  TWIN_FJORDS_MAP
} from "../index.js";

const engineRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const wasmPath = path.join(engineRoot, "wasm", "raventide_sim_wasm.wasm");

describe("M3 Economy Simulation & Rust/WASM Save Codec Performance Guard", () => {
  it("runs a 20-turn 4-faction economy sim under 80 ms and AES-256-GCM save roundtrip under 20 ms", async () => {
    const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);
    const sim = await loadSimWasm(readFileSync(wasmPath));
    const salt = new Uint8Array(16).fill(0x42);
    const nonce = new Uint8Array(12).fill(0x77);

    let state = createInitialState(
      {
        seed: 79301,
        mapId: "twin-fjords",
        factions: [
          { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
          { id: "clan-astrid", name: "Clan Astrid", isHuman: false },
          { id: "clan-sigurd", name: "Clan Sigurd", isHuman: false },
          { id: "clan-freya", name: "Clan Freya", isHuman: false }
        ]
      },
      map
    );

    // Warmup JIT & WASM codec
    const warmSave = encodeSaveFile(sim, state, { mode: "sp", salt, nonce });
    decodeSaveFile(sim, warmSave);

    const initialState = state;
    let sim20TurnsMs = Infinity;
    for (let run = 0; run < 3; run++) {
      state = initialState;
      const tSim0 = performance.now();
      for (let t = 0; t < 20; t++) {
        state = applyTurnBatch(state, { turn: state.turn, commands: [] }, map).state;
      }
      sim20TurnsMs = Math.min(sim20TurnsMs, performance.now() - tSim0);
    }

    const codecSamples: number[] = [];
    for (let run = 0; run < 5; run++) {
      const t0 = performance.now();
      const sealed = encodeSaveFile(sim, state, { mode: "sp", salt, nonce });
      const opened = decodeSaveFile(sim, sealed);
      codecSamples.push(performance.now() - t0);
      expect(opened.state.turn).toBe(21);
    }
    const bestCodecMs = Math.min(...codecSamples);

    expect(sim20TurnsMs).toBeLessThan(80);
    expect(bestCodecMs).toBeLessThan(20);
  });
});
