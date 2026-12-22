import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  applyTurnBatch,
  canonicalStringify,
  computeStateHash,
  createInitialState,
  loadSimWasm,
  sha256Hex,
  Xoshiro128StarStar
} from "../index.js";
import { readFramedBytes } from "../wasm/simWasmBridge.js";

const engineRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const wasmPath = path.join(engineRoot, "wasm", "raventide_sim_wasm.wasm");

describe("M0 Determinism & Rust/WASM Bridge", () => {
  it("computes standard FIPS 180-4 SHA-256 vectors including multi-block and WHATWG UTF-8", () => {
    expect(sha256Hex("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    expect(sha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
    expect(sha256Hex("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq")).toBe(
      "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1"
    );

    const longInput = "raventide-nordic-".repeat(20);
    expect(sha256Hex(longInput)).toBe(createHash("sha256").update(longInput, "utf8").digest("hex"));

    const emojiInput = "Huginn 🐦‍⬛ Muninn ⚔️🛡️🔥 ÄÅÖ";
    expect(sha256Hex(emojiInput)).toBe(
      createHash("sha256").update(emojiInput, "utf8").digest("hex")
    );

    // Unpaired surrogates must encode to U+FFFD per WHATWG UTF-8.
    const replacementHash = sha256Hex("\uFFFD");
    expect(sha256Hex("\uD800")).toBe(replacementHash);
    expect(sha256Hex("\uDC00")).toBe(replacementHash);
    expect(sha256Hex("a\uD800b")).toBe(sha256Hex("a\uFFFDb"));
  });

  it("canonicalStringify rejects non-plain objects, sparse arrays, and non-finite numbers", () => {
    class CustomThing {
      value = 1;
    }

    expect(() => canonicalStringify(new Map([["a", 1]]))).toThrow();
    expect(() => canonicalStringify(new Set([1, 2]))).toThrow();
    expect(() => canonicalStringify(new Date(0))).toThrow();
    expect(() => canonicalStringify(/abc/)).toThrow();
    expect(() => canonicalStringify(new Uint8Array([1, 2]))).toThrow();
    expect(() => canonicalStringify(new CustomThing())).toThrow();

    // eslint-disable-next-line no-sparse-arrays
    const sparse = [1, , 3];
    expect(() => canonicalStringify(sparse)).toThrow();
    expect(() => canonicalStringify([undefined])).toThrow();

    expect(() => canonicalStringify(Number.NaN)).toThrow();
    expect(() => canonicalStringify(Number.POSITIVE_INFINITY)).toThrow();
    expect(() => canonicalStringify(Number.NEGATIVE_INFINITY)).toThrow();

    const nullProto = Object.create(null) as Record<string, number>;
    nullProto.b = 2;
    nullProto.a = 1;
    expect(canonicalStringify(nullProto)).toBe('{"a":1,"b":2}');
    expect(canonicalStringify(-0)).toBe("0");
  });

  it("validates Xoshiro128StarStar.fromState and nextInt bounds", () => {
    expect(() => Xoshiro128StarStar.fromState([0, 0, 0, 0])).toThrow(RangeError);

    const rng = Xoshiro128StarStar.fromSeed(42);
    expect(() => rng.nextInt(0)).toThrow(RangeError);
    expect(() => rng.nextInt(-1)).toThrow(RangeError);
    expect(() => rng.nextInt(1.5)).toThrow(RangeError);
    expect(() => rng.nextInt(Number.NaN)).toThrow(RangeError);
    expect(() => rng.nextInt(0x100000001)).toThrow(RangeError);

    expect(rng.nextInt(1)).toBe(0);
    const fullRange = rng.nextInt(0x100000000);
    expect(Number.isInteger(fullRange)).toBe(true);
    expect(fullRange).toBeGreaterThanOrEqual(0);
    expect(fullRange).toBeLessThan(0x100000000);
  });

  it("loads sim-wasm in Node and produces bit-identical PRNG sequences to TypeScript", async () => {
    const wasmBytes = readFileSync(wasmPath);
    const sim = await loadSimWasm(wasmBytes);
    expect(sim.abiVersion).toBe(1);

    const seed = 0x51a7beef;
    const wasmSeq = sim.samplePrng(seed, 100);
    const tsRng = Xoshiro128StarStar.fromSeed(seed);
    const tsSeq = new Uint32Array(100);
    for (let i = 0; i < 100; i++) {
      tsSeq[i] = tsRng.nextU32();
    }

    expect(Array.from(wasmSeq)).toEqual(Array.from(tsSeq));

    // Full 64-bit bigint seed (non-zero seed_hi) parity.
    const seed64 = 0xdeadbeefcafebaben;
    const wasmSeq64 = sim.samplePrng(seed64, 64);
    const tsRng64 = Xoshiro128StarStar.fromSeed(seed64);
    const tsSeq64 = new Uint32Array(64);
    for (let i = 0; i < 64; i++) {
      tsSeq64[i] = tsRng64.nextU32();
    }
    expect(Array.from(wasmSeq64)).toEqual(Array.from(tsSeq64));
    expect(Array.from(sim.samplePrng(seed64, 0))).toEqual([]);
  });

  it("validates samplePrng count and safely propagates sim-wasm errors and bounds checks", async () => {
    const wasmBytes = readFileSync(wasmPath);
    const sim = await loadSimWasm(wasmBytes);

    expect(() => sim.samplePrng(1, -1)).toThrow(RangeError);
    expect(() => sim.samplePrng(1, 1.5)).toThrow(RangeError);
    expect(() => sim.samplePrng(1, 65537)).toThrow(RangeError);
    expect(() => sim.samplePrng(1, Number.NaN)).toThrow(RangeError);

    // Direct WASM STATUS_ERR propagation via readFramedBytes.
    const { instance } = await WebAssembly.instantiate(
      wasmBytes as unknown as BufferSource,
      {}
    );
    const rawExports = instance.exports as unknown as {
      readonly memory: WebAssembly.Memory;
      rw_abi_version(): number;
      rw_alloc(len: number): number;
      rw_dealloc(ptr: number, len: number): void;
      rw_prng_sample(seedLo: number, seedHi: number, count: number): number;
    };
    const errPtr = rawExports.rw_prng_sample(1, 0, 70_000);
    expect(() => readFramedBytes(rawExports, errPtr)).toThrow(/sim-wasm error:.*65536/);

    // Mocked FFI boundary safety: null pointer, out-of-bounds header, out-of-bounds payload, dealloc on error.
    const memory = new WebAssembly.Memory({ initial: 1 });
    const deallocCalls: Array<[number, number]> = [];
    const mockExports = {
      memory,
      rw_abi_version: () => 1,
      rw_alloc: () => 0,
      rw_dealloc: (p: number, l: number) => {
        deallocCalls.push([p, l]);
      },
      rw_prng_sample: () => 0
    };

    expect(() => readFramedBytes(mockExports, 0)).toThrow(/null/i);
    expect(() => readFramedBytes(mockExports, memory.buffer.byteLength - 2)).toThrow(/bounds/i);
    expect(deallocCalls).toEqual([]);

    // Out-of-bounds payload length must NOT call rw_dealloc with garbage size.
    const view = new DataView(memory.buffer);
    view.setUint8(16, 0);
    view.setUint32(17, 0x01000000, true);
    expect(() => readFramedBytes(mockExports, 16)).toThrow(/bounds/i);
    expect(deallocCalls).toEqual([]);

    // Valid error frame MUST call rw_dealloc in finally.
    const errMsg = new TextEncoder().encode("boom");
    view.setUint8(64, 1);
    view.setUint32(65, errMsg.length, true);
    new Uint8Array(memory.buffer, 69, errMsg.length).set(errMsg);
    expect(() => readFramedBytes(mockExports, 64)).toThrow("sim-wasm error: boom");
    expect(deallocCalls).toEqual([[64, 5 + errMsg.length]]);
  });

  it("sorts factions by UTF-16 code units independently of locale", () => {
    const state = createInitialState({
      seed: 7,
      mapId: "twin-fjords",
      factions: [
        { id: "a", name: "a", isHuman: false },
        { id: "B", name: "B", isHuman: false },
        { id: "Å", name: "Å", isHuman: false },
        { id: "Ä", name: "Ä", isHuman: false },
        { id: "Ö", name: "Ö", isHuman: false }
      ]
    });
    expect(state.factions.map((f) => f.id)).toEqual(["B", "a", "Ä", "Å", "Ö"]);
  });

  it("tie-breaks multiple commands for the same faction deterministically", () => {
    const base = createInitialState({
      seed: 99,
      mapId: "twin-fjords",
      factions: [{ id: "clan-bjorn", name: "Clan Bjorn", isHuman: true }]
    });

    const cmdsA = [
      { type: "RECORD_DEED", factionId: "clan-bjorn", renownDelta: 20 },
      { type: "RECORD_DEED", factionId: "clan-bjorn", renownDelta: 5 }
    ] as const;
    const cmdsB = [...cmdsA].reverse();

    const resA = applyTurnBatch(base, { turn: 1, commands: cmdsA });
    const resB = applyTurnBatch(base, { turn: 1, commands: cmdsB });

    expect(resA.stateHash).toBe(resB.stateHash);
    expect(resA.events).toEqual(resB.events);
    expect(resA.state.factions[0]?.renown).toBe(25);
  });

  it("rejects duplicate faction IDs, invalid startYear, and safe-integer renown overflow", () => {
    expect(() =>
      createInitialState({
        seed: 1,
        mapId: "twin-fjords",
        factions: [
          { id: "dup", name: "One", isHuman: true },
          { id: "dup", name: "Two", isHuman: false }
        ]
      })
    ).toThrow(/duplicate/i);

    for (const badYear of [793.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1]) {
      expect(() =>
        createInitialState({
          seed: 1,
          mapId: "twin-fjords",
          startYear: badYear,
          factions: [{ id: "p1", name: "Jarl", isHuman: true }]
        })
      ).toThrow();
    }

    const base = createInitialState({
      seed: 1,
      mapId: "twin-fjords",
      factions: [{ id: "p1", name: "Jarl", isHuman: true }]
    });
    const nearMax = applyTurnBatch(base, {
      turn: 1,
      commands: [{ type: "RECORD_DEED", factionId: "p1", renownDelta: Number.MAX_SAFE_INTEGER }]
    }).state;
    expect(() =>
      applyTurnBatch(nearMax, {
        turn: 2,
        commands: [{ type: "RECORD_DEED", factionId: "p1", renownDelta: 1 }]
      })
    ).toThrow();
  });

  it("produces identical SHA-256 stateHash for identical seeded runs regardless of command order", () => {
    const config = {
      seed: 79301,
      mapId: "twin-fjords",
      factions: [
        { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
        { id: "clan-astrid", name: "Clan Astrid", isHuman: false }
      ]
    } as const;

    let stateA = createInitialState(config);
    let stateB = createInitialState({
      ...config,
      factions: [...config.factions].reverse()
    });

    expect(computeStateHash(stateA)).toBe(computeStateHash(stateB));

    const commandsOrderA = [
      { type: "RECORD_DEED", factionId: "clan-bjorn", renownDelta: 15 },
      { type: "RECORD_DEED", factionId: "clan-astrid", renownDelta: 10 }
    ] as const;

    const commandsOrderB = [...commandsOrderA].reverse();

    const resA = applyTurnBatch(stateA, { turn: 1, commands: commandsOrderA });
    const resB = applyTurnBatch(stateB, { turn: 1, commands: commandsOrderB });

    expect(resA.stateHash).toBe(resB.stateHash);
    expect(resA.state.season).toBe("Spring");
    expect(resA.state.monthIndex).toBe(1);
    expect(resA.state.year).toBe(793);

    stateA = resA.state;
    for (let t = 2; t <= 12; t++) {
      stateA = applyTurnBatch(stateA, { turn: t, commands: [] }).state;
    }
    expect(stateA.turn).toBe(13);
    expect(stateA.year).toBe(794);
    expect(stateA.season).toBe("Spring");
  });

  it("diverges stateHash when seed or commands differ", () => {
    const s1 = createInitialState({
      seed: 100,
      mapId: "twin-fjords",
      factions: [{ id: "p1", name: "Jarl", isHuman: true }]
    });
    const s2 = createInitialState({
      seed: 101,
      mapId: "twin-fjords",
      factions: [{ id: "p1", name: "Jarl", isHuman: true }]
    });
    expect(computeStateHash(s1)).not.toBe(computeStateHash(s2));
  });
});
