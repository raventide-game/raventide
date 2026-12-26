import type { BattleMapSpec } from "../combat/boardMap.js";
import type {
  BattleMap,
  LandBattleInput,
  LandBattleResult,
  NavalBattleInput,
  NavalBattleResult
} from "../combat/types.js";
import type { ISimEngine } from "../state/types.js";
import { MAX_HEADER_BYTES, MAX_PAYLOAD_BYTES, MAX_SAVE_BYTES } from "../storage/saveCodec.js";

const FRAME_HEADER_LEN = 5;
const STATUS_OK = 0;
const MAX_PRNG_SAMPLE_COUNT = 65_536;
const MAX_COMBAT_REQ_BYTES = 256 * 1024;
const SALT_LEN = 16;
const NONCE_LEN = 12;
const MASK_64 = (1n << 64n) - 1n;
const utf8Decoder = new TextDecoder("utf-8", { fatal: true });
const utf8Encoder = new TextEncoder();

export interface RawWasmExports {
  readonly memory: WebAssembly.Memory;
  rw_abi_version(): number;
  rw_alloc(len: number): number;
  rw_dealloc(ptr: number, len: number): void;
  rw_prng_sample(seedLo: number, seedHi: number, count: number): number;
  rw_save_encrypt?: (
    headerPtr: number,
    headerLen: number,
    payloadPtr: number,
    payloadLen: number,
    saltPtr: number,
    noncePtr: number
  ) => number;
  rw_save_decrypt?: (savePtr: number, saveLen: number) => number;
  rw_combat_generate_map?: (reqPtr: number, reqLen: number) => number;
  rw_combat_simulate_land?: (reqPtr: number, reqLen: number) => number;
  rw_combat_simulate_naval?: (reqPtr: number, reqLen: number) => number;
}

export function readFramedBytes(exports: RawWasmExports, ptr: number): Uint8Array {
  const addr = ptr >>> 0;
  if (addr === 0) {
    throw new Error("sim-wasm allocation failed (null pointer)");
  }
  const buffer = exports.memory.buffer;
  if (addr + FRAME_HEADER_LEN > buffer.byteLength) {
    throw new Error(
      `sim-wasm frame header out of bounds (addr=${addr}, memSize=${buffer.byteLength})`
    );
  }
  const mem = new Uint8Array(buffer);
  const status = mem[addr]!;
  const view = new DataView(buffer, addr + 1, 4);
  const payloadLen = view.getUint32(0, true);
  const totalLen = FRAME_HEADER_LEN + payloadLen;
  const payloadInBounds = addr + totalLen <= buffer.byteLength;
  try {
    if (!payloadInBounds) {
      throw new Error(
        `sim-wasm frame payload out of bounds (addr=${addr}, totalLen=${totalLen}, memSize=${buffer.byteLength})`
      );
    }
    const payload = mem.slice(addr + FRAME_HEADER_LEN, addr + totalLen);
    if (status !== STATUS_OK) {
      const msg = utf8Decoder.decode(payload);
      throw new Error(`sim-wasm error: ${msg}`);
    }
    return payload;
  } finally {
    if (payloadInBounds) {
      exports.rw_dealloc(addr, totalLen);
    }
  }
}

function allocAndWrite(exports: RawWasmExports, bytes: Uint8Array): number {
  const ptr = exports.rw_alloc(bytes.byteLength) >>> 0;
  if (ptr === 0) {
    throw new Error(`sim-wasm allocation failed for ${bytes.byteLength} bytes`);
  }
  try {
    const mem = new Uint8Array(exports.memory.buffer);
    mem.set(bytes, ptr);
  } catch (err) {
    exports.rw_dealloc(ptr, bytes.byteLength);
    throw err;
  }
  return ptr;
}

export async function loadSimWasm(wasmBytes: ArrayBuffer | Uint8Array): Promise<ISimEngine> {
  const source: BufferSource =
    wasmBytes instanceof ArrayBuffer
      ? wasmBytes
      : wasmBytes.buffer instanceof ArrayBuffer
        ? (wasmBytes as Uint8Array<ArrayBuffer>)
        : wasmBytes.slice();
  const { instance } = await WebAssembly.instantiate(source, {});
  const exports = instance.exports as unknown as RawWasmExports;
  const abiVersion = exports.rw_abi_version();

  if (abiVersion !== 1) {
    throw new Error(`Unsupported sim-wasm ABI version: ${abiVersion}`);
  }

  return {
    abiVersion,
    samplePrng(seed: number | bigint, count: number): Uint32Array {
      if (!Number.isInteger(count) || count < 0 || count > MAX_PRNG_SAMPLE_COUNT) {
        throw new RangeError(
          `count must be an integer in [0, ${MAX_PRNG_SAMPLE_COUNT}], got ${count}`
        );
      }
      let seedLo: number;
      let seedHi: number;
      if (typeof seed === "bigint") {
        const seed64 = seed & MASK_64;
        seedLo = Number(seed64 & 0xffffffffn) >>> 0;
        seedHi = Number((seed64 >> 32n) & 0xffffffffn) >>> 0;
      } else {
        seedLo = seed >>> 0;
        seedHi = 0;
      }
      const ptr = exports.rw_prng_sample(seedLo, seedHi, count);
      const raw = readFramedBytes(exports, ptr);
      if (raw.byteLength % 4 !== 0) {
        throw new Error(
          `sim-wasm PRNG payload byte length must be a multiple of 4, got ${raw.byteLength}`
        );
      }
      const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
      const out = new Uint32Array(raw.byteLength / 4);
      for (let i = 0; i < out.length; i++) {
        out[i] = view.getUint32(i * 4, true);
      }
      return out;
    },

    encryptSave(
      headerBytes: Uint8Array,
      payloadBytes: Uint8Array,
      salt: Uint8Array,
      nonce: Uint8Array
    ): Uint8Array {
      if (!exports.rw_save_encrypt) {
        throw new Error("sim-wasm export rw_save_encrypt is unavailable");
      }
      if (salt.byteLength !== SALT_LEN) {
        throw new RangeError(`salt must be ${SALT_LEN} bytes, got ${salt.byteLength}`);
      }
      if (nonce.byteLength !== NONCE_LEN) {
        throw new RangeError(`nonce must be ${NONCE_LEN} bytes, got ${nonce.byteLength}`);
      }
      if (headerBytes.byteLength === 0 || payloadBytes.byteLength === 0) {
        throw new RangeError("headerBytes and payloadBytes must be non-empty");
      }
      if (headerBytes.byteLength > MAX_HEADER_BYTES) {
        throw new RangeError(
          `headerBytes exceeds maximum allowed size (${headerBytes.byteLength} > ${MAX_HEADER_BYTES})`
        );
      }
      if (payloadBytes.byteLength > MAX_PAYLOAD_BYTES) {
        throw new RangeError(
          `payloadBytes exceeds maximum allowed size (${payloadBytes.byteLength} > ${MAX_PAYLOAD_BYTES})`
        );
      }

      let headerPtr = 0;
      let payloadPtr = 0;
      let saltPtr = 0;
      let noncePtr = 0;
      try {
        headerPtr = allocAndWrite(exports, headerBytes);
        payloadPtr = allocAndWrite(exports, payloadBytes);
        saltPtr = allocAndWrite(exports, salt);
        noncePtr = allocAndWrite(exports, nonce);
        const outPtr = exports.rw_save_encrypt(
          headerPtr,
          headerBytes.byteLength,
          payloadPtr,
          payloadBytes.byteLength,
          saltPtr,
          noncePtr
        );
        return readFramedBytes(exports, outPtr);
      } finally {
        if (noncePtr !== 0) exports.rw_dealloc(noncePtr, nonce.byteLength);
        if (saltPtr !== 0) exports.rw_dealloc(saltPtr, salt.byteLength);
        if (payloadPtr !== 0) exports.rw_dealloc(payloadPtr, payloadBytes.byteLength);
        if (headerPtr !== 0) exports.rw_dealloc(headerPtr, headerBytes.byteLength);
      }
    },

    decryptSave(saveBytes: Uint8Array): { readonly headerBytes: Uint8Array; readonly payloadBytes: Uint8Array } {
      if (!exports.rw_save_decrypt) {
        throw new Error("sim-wasm export rw_save_decrypt is unavailable");
      }
      if (saveBytes.byteLength === 0) {
        throw new Error("Save file corrupted or tampered: empty file");
      }
      if (saveBytes.byteLength > MAX_SAVE_BYTES) {
        throw new RangeError(
          `Save file exceeds maximum allowed size (${saveBytes.byteLength} > ${MAX_SAVE_BYTES})`
        );
      }
      let savePtr = 0;
      try {
        savePtr = allocAndWrite(exports, saveBytes);
        const outPtr = exports.rw_save_decrypt(savePtr, saveBytes.byteLength);
        const combined = readFramedBytes(exports, outPtr);
        if (combined.byteLength < 4) {
          throw new Error("Save file corrupted or tampered: malformed decrypted frame");
        }
        const view = new DataView(combined.buffer, combined.byteOffset, 4);
        const headerLen = view.getUint32(0, true);
        if (4 + headerLen > combined.byteLength) {
          throw new Error("Save file corrupted or tampered: decrypted header length out of bounds");
        }
        return {
          headerBytes: combined.slice(4, 4 + headerLen),
          payloadBytes: combined.slice(4 + headerLen)
        };
      } finally {
        if (savePtr !== 0) exports.rw_dealloc(savePtr, saveBytes.byteLength);
      }
    },

    generateBattleMap(spec: BattleMapSpec): BattleMap {
      if (!exports.rw_combat_generate_map) {
        throw new Error("sim-wasm export rw_combat_generate_map is unavailable");
      }
      const reqBytes = utf8Encoder.encode(JSON.stringify(spec));
      if (reqBytes.byteLength === 0 || reqBytes.byteLength > MAX_COMBAT_REQ_BYTES) {
        throw new RangeError(
          `Battle map payload size out of bounds (${reqBytes.byteLength}, max ${MAX_COMBAT_REQ_BYTES})`
        );
      }
      let reqPtr = 0;
      try {
        reqPtr = allocAndWrite(exports, reqBytes);
        const outPtr = exports.rw_combat_generate_map(reqPtr, reqBytes.byteLength);
        const resBytes = readFramedBytes(exports, outPtr);
        return JSON.parse(utf8Decoder.decode(resBytes)) as BattleMap;
      } finally {
        if (reqPtr !== 0) exports.rw_dealloc(reqPtr, reqBytes.byteLength);
      }
    },

    simulateLandBattle(input: LandBattleInput): LandBattleResult {
      if (!exports.rw_combat_simulate_land) {
        throw new Error("sim-wasm export rw_combat_simulate_land is unavailable");
      }
      const reqBytes = utf8Encoder.encode(JSON.stringify(input));
      if (reqBytes.byteLength === 0 || reqBytes.byteLength > MAX_COMBAT_REQ_BYTES) {
        throw new RangeError(
          `Land battle payload size out of bounds (${reqBytes.byteLength}, max ${MAX_COMBAT_REQ_BYTES})`
        );
      }
      let reqPtr = 0;
      try {
        reqPtr = allocAndWrite(exports, reqBytes);
        const outPtr = exports.rw_combat_simulate_land(reqPtr, reqBytes.byteLength);
        const resBytes = readFramedBytes(exports, outPtr);
        return JSON.parse(utf8Decoder.decode(resBytes)) as LandBattleResult;
      } finally {
        if (reqPtr !== 0) exports.rw_dealloc(reqPtr, reqBytes.byteLength);
      }
    },

    simulateNavalBattle(input: NavalBattleInput): NavalBattleResult {
      if (!exports.rw_combat_simulate_naval) {
        throw new Error("sim-wasm export rw_combat_simulate_naval is unavailable");
      }
      const reqBytes = utf8Encoder.encode(JSON.stringify(input));
      if (reqBytes.byteLength === 0 || reqBytes.byteLength > MAX_COMBAT_REQ_BYTES) {
        throw new RangeError(
          `Naval battle payload size out of bounds (${reqBytes.byteLength}, max ${MAX_COMBAT_REQ_BYTES})`
        );
      }
      let reqPtr = 0;
      try {
        reqPtr = allocAndWrite(exports, reqBytes);
        const outPtr = exports.rw_combat_simulate_naval(reqPtr, reqBytes.byteLength);
        const resBytes = readFramedBytes(exports, outPtr);
        return JSON.parse(utf8Decoder.decode(resBytes)) as NavalBattleResult;
      } finally {
        if (reqPtr !== 0) exports.rw_dealloc(reqPtr, reqBytes.byteLength);
      }
    }
  };
}
