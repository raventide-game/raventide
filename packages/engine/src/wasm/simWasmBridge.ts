import type { ISimEngine } from "../state/types.js";

const FRAME_HEADER_LEN = 5;
const STATUS_OK = 0;
const MAX_PRNG_SAMPLE_COUNT = 65_536;
const MASK_64 = (1n << 64n) - 1n;
const utf8Decoder = new TextDecoder();

export interface RawWasmExports {
  readonly memory: WebAssembly.Memory;
  rw_abi_version(): number;
  rw_alloc(len: number): number;
  rw_dealloc(ptr: number, len: number): void;
  rw_prng_sample(seedLo: number, seedHi: number, count: number): number;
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
    }
  };
}
