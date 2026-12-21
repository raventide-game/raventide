import { canonicalStringify, computeStateHash } from "../hash.js";
import type { GameState, ISimEngine, Season } from "../state/types.js";

export const SAVE_FORMAT_VERSION = 1;
export const GAME_VERSION = "0.3.0";

export interface SaveFileHeader {
  readonly formatVersion: 1;
  readonly gameVersion: string;
  readonly turn: number;
  readonly year: number;
  readonly season: Season;
  readonly mapId: string;
  readonly stateHash: string;
  readonly mode: "sp" | "mp";
}

export interface EncodeSaveOptions {
  readonly mode?: "sp" | "mp";
  readonly salt?: Uint8Array;
  readonly nonce?: Uint8Array;
}

const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder();

function getRandomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  if (typeof globalThis.crypto !== "undefined" && typeof globalThis.crypto.getRandomValues === "function") {
    globalThis.crypto.getRandomValues(bytes);
    return bytes;
  }
  throw new Error("CSPRNG (crypto.getRandomValues) is required to generate save salt/nonce");
}

export function encodeSaveFile(
  sim: ISimEngine,
  state: GameState,
  options: EncodeSaveOptions = {}
): Uint8Array {
  const stateHash = computeStateHash(state);
  const header: SaveFileHeader = {
    formatVersion: SAVE_FORMAT_VERSION,
    gameVersion: GAME_VERSION,
    turn: state.turn,
    year: state.year,
    season: state.season,
    mapId: state.mapId,
    stateHash,
    mode: options.mode ?? "sp"
  };

  const headerBytes = utf8Encoder.encode(canonicalStringify(header));
  const payloadBytes = utf8Encoder.encode(canonicalStringify(state));
  const salt = options.salt ?? getRandomBytes(16);
  const nonce = options.nonce ?? getRandomBytes(12);

  if (salt.byteLength !== 16) {
    throw new RangeError(`Save salt must be 16 bytes, got ${salt.byteLength}`);
  }
  if (nonce.byteLength !== 12) {
    throw new RangeError(`Save nonce must be 12 bytes, got ${nonce.byteLength}`);
  }

  return sim.encryptSave(headerBytes, payloadBytes, salt, nonce);
}

export function decodeSaveFile(
  sim: ISimEngine,
  saveBytes: Uint8Array
): { readonly header: SaveFileHeader; readonly state: GameState } {
  const { headerBytes, payloadBytes } = sim.decryptSave(saveBytes);

  let header: SaveFileHeader;
  let state: GameState;
  try {
    header = JSON.parse(utf8Decoder.decode(headerBytes)) as SaveFileHeader;
    state = JSON.parse(utf8Decoder.decode(payloadBytes)) as GameState;
  } catch {
    throw new Error("Save file corrupted or tampered: invalid JSON structure");
  }

  if (
    !header ||
    typeof header !== "object" ||
    header.formatVersion !== SAVE_FORMAT_VERSION ||
    typeof header.stateHash !== "string"
  ) {
    throw new Error("Save file corrupted or tampered: unsupported save header");
  }

  if (!state || typeof state !== "object" || state.schemaVersion !== 1) {
    throw new Error("Save file corrupted or tampered: unsupported game state schema");
  }

  const computedHash = computeStateHash(state);
  if (computedHash !== header.stateHash) {
    throw new Error("Save file corrupted or tampered: state hash verification mismatch");
  }

  return { header, state };
}
