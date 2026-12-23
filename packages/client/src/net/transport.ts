export const MAX_P2P_MESSAGE_BYTES = 2 * 1024 * 1024;
export const MAX_PEERS_PER_ROOM = 16;
export const MAX_PEER_ID_LENGTH = 64;
export const MAX_SIGNAL_FRAME_BYTES = 64 * 1024;
export const HANDSHAKE_TIMEOUT_MS = 15_000;
export const ICE_DISCONNECT_GRACE_MS = 2_000;
export const RTC_DATA_CHANNEL_LABEL = "raventide-p2p-v1";
export const DEFAULT_RELAY_URL = "wss://relay.raventi.de";

const SAFE_ASCII_ID_RE = /^[\x21-\x7e]{1,64}$/;
const BASE64URL_RE = /^[A-Za-z0-9_-]{1,128}$/;
const FORBIDDEN_PEER_IDS = new Set<string>(["__proto__", "constructor", "prototype"]);
const textEncoder = new TextEncoder();

export type TransportStatus = "disconnected" | "connecting" | "connected";

export interface PeerPublicKeyJwk {
  readonly kty: "EC";
  readonly crv: "P-256";
  readonly x: string;
  readonly y: string;
}

export interface PeerSigningIdentity {
  readonly peerId: string;
  readonly publicKeyJwk: PeerPublicKeyJwk;
  readonly fingerprintHex: string;
  readonly keyPair: CryptoKeyPair;
}

export interface PeerTransportEvents {
  onPeerConnected?: (peerId: string) => void;
  onPeerDisconnected?: (peerId: string) => void;
  onMessage?: (fromPeerId: string, payload: unknown) => void;
  onError?: (detail: string) => void;
  onStatusChange?: (status: TransportStatus) => void;
}

export interface ManualSdpOfferResult {
  readonly remotePeerId: string;
  readonly token: string;
}

export interface ManualSdpAnswerResult {
  readonly remotePeerId: string;
  readonly token: string;
}

export interface IPeerTransport {
  readonly localPeerId: string;
  readonly roomId: string;
  getConnectedPeers(): readonly string[];
  connect(events: PeerTransportEvents): Promise<void>;
  sendToPeer(peerId: string, payload: unknown): boolean;
  broadcast(payload: unknown): number;
  disconnect(): void;
  createManualOffer(): Promise<ManualSdpOfferResult>;
  acceptManualOffer(offerToken: string): Promise<ManualSdpAnswerResult>;
  acceptManualAnswer(answerToken: string): Promise<void>;
}

function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 1) {
    out += (bytes[i] ?? 0).toString(16).padStart(2, "0");
  }
  return out;
}

function randomHex(byteCount: number): string {
  const bytes = new Uint8Array(byteCount);
  globalThis.crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

function sanitizePeerPrefix(prefix: string): string {
  const clean = prefix.trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 16) || "peer";
  return clean.endsWith("-pk") ? clean.slice(0, -3) || "peer" : clean;
}

export function isValidPeerId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= MAX_PEER_ID_LENGTH &&
    SAFE_ASCII_ID_RE.test(value) &&
    !FORBIDDEN_PEER_IDS.has(value)
  );
}

export function isValidPublicKeyJwk(value: unknown): value is PeerPublicKeyJwk {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const rec = value as Record<string, unknown>;
  const keys = Object.getOwnPropertyNames(rec);
  for (let i = 0; i < keys.length; i += 1) {
    if (FORBIDDEN_PEER_IDS.has(keys[i]!)) {
      return false;
    }
  }
  return (
    rec.kty === "EC" &&
    rec.crv === "P-256" &&
    typeof rec.x === "string" &&
    BASE64URL_RE.test(rec.x) &&
    typeof rec.y === "string" &&
    BASE64URL_RE.test(rec.y)
  );
}

export function canonicalizePublicKeyJwk(jwk: PeerPublicKeyJwk): string {
  return JSON.stringify({
    crv: jwk.crv,
    kty: jwk.kty,
    x: jwk.x,
    y: jwk.y
  });
}

export async function computePublicKeyFingerprint(jwk: PeerPublicKeyJwk): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error("WebCrypto SubtleCrypto is required to compute peer key fingerprint");
  }
  const canonicalBytes = textEncoder.encode(canonicalizePublicKeyJwk(jwk));
  const digest = await globalThis.crypto.subtle.digest("SHA-256", canonicalBytes);
  return bytesToHex(new Uint8Array(digest)).slice(0, 32);
}

export async function createSignedPeerIdentity(prefix = "peer"): Promise<PeerSigningIdentity> {
  if (!globalThis.crypto?.subtle) {
    throw new Error("WebCrypto SubtleCrypto is required to create a signed peer identity");
  }
  const keyPair = await globalThis.crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign", "verify"]
  );
  const exported = await globalThis.crypto.subtle.exportKey("jwk", keyPair.publicKey);
  if (
    exported.kty !== "EC" ||
    exported.crv !== "P-256" ||
    typeof exported.x !== "string" ||
    typeof exported.y !== "string"
  ) {
    throw new Error("Failed to export ECDSA P-256 public key JWK");
  }
  const publicKeyJwk: PeerPublicKeyJwk = {
    kty: "EC",
    crv: "P-256",
    x: exported.x,
    y: exported.y
  };
  const fingerprintHex = await computePublicKeyFingerprint(publicKeyJwk);
  const cleanPrefix = sanitizePeerPrefix(prefix);
  const peerId = `${cleanPrefix}-pk-${fingerprintHex}`;
  return {
    peerId,
    publicKeyJwk,
    fingerprintHex,
    keyPair
  };
}

export function generatePeerId(prefix = "peer"): string {
  const cleanPrefix = sanitizePeerPrefix(prefix);
  return `${cleanPrefix}-${randomHex(16)}`;
}

export function generateTurnNonce(): string {
  return randomHex(16);
}

export function generateSessionNonce(): string {
  return randomHex(8);
}

export function sanitizeRoomCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "")
    .slice(0, 32);
}

const ROOM_CODE_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const ROOM_CODE_LENGTH = 10;

export function generateRoomCode(): string {
  let code = "";
  while (code.length < ROOM_CODE_LENGTH) {
    const byte = globalThis.crypto.getRandomValues(new Uint8Array(1))[0]!;
    // 252 is the largest multiple of 36 below 256, so the modulo stays unbiased.
    if (byte < 252) {
      code += ROOM_CODE_ALPHABET[byte % ROOM_CODE_ALPHABET.length];
    }
  }
  return code;
}
