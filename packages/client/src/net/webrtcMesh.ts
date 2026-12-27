import { hasForbiddenKeys as hasForbiddenJsonKeys } from "@raventide/engine";
import {
  canonicalizePublicKeyJwk,
  computePublicKeyFingerprint,
  createSignedPeerIdentity,
  generatePeerId,
  generateSessionNonce,
  HANDSHAKE_TIMEOUT_MS,
  ICE_DISCONNECT_GRACE_MS,
  isValidPeerId,
  isValidPublicKeyJwk,
  MAX_P2P_MESSAGE_BYTES,
  MAX_PEERS_PER_ROOM,
  MAX_SIGNAL_FRAME_BYTES,
  RTC_DATA_CHANNEL_LABEL,
  sanitizeRoomCode,
  type IPeerTransport,
  type ManualSdpAnswerResult,
  type ManualSdpOfferResult,
  type PeerPublicKeyJwk,
  type PeerSigningIdentity,
  type PeerTransportEvents,
  type TransportStatus
} from "./transport";

export {
  createSignedPeerIdentity,
  type PeerPublicKeyJwk,
  type PeerSigningIdentity
};

const SIGNAL_CHANNEL_PREFIX = "raventide-signal-v1:";
export const DEFAULT_ICE_SERVERS: readonly RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun.cloudflare.com:3478" }
];
const LOOPBACK_RELAY_HOSTS = new Set<string>(["localhost", "127.0.0.1", "[::1]"]);
const RELAY_UNAVAILABLE_MESSAGE =
  "Signaling relay is unavailable. Manual offer and answer (copy and paste) still work.";
const RELAY_CLOSED_BEFORE_OPEN_MESSAGE =
  "Signaling relay closed before it opened and is unavailable. " +
  "Manual offer and answer (copy and paste) still work.";
const CHUNK_PAYLOAD_CHARS = 16_384;
const MAX_CHUNKS_PER_MESSAGE = 512;
const MAX_INFLIGHT_CHUNKS_PER_PEER = 32;
const CHUNK_REASSEMBLY_TTL_MS = 30_000;
const MAX_BUFFERED_ICE_CANDIDATES = 128;
export const EARLY_ICE_TTL_MS = 15_000;
const DEFAULT_MANUAL_ICE_GATHER_TIMEOUT_MS = 2_000;
const DEFAULT_MANUAL_OFFER_TIMEOUT_MS = 120_000;
const PRESENCE_REANNOUNCE_MS = 120;
const MAX_REMOTE_PEERS = MAX_PEERS_PER_ROOM - 1;
const MAX_PINNED_PEER_KEYS = MAX_PEERS_PER_ROOM * 4;
const MAX_SEEN_SESSION_NONCES_PER_PEER = 64;
const ECDSA_P256_SIG_BYTES = 64;
const MAX_FORBIDDEN_KEY_DEPTH = 16;

export const MAX_PENDING_SIG_VERIFICATIONS = 64;
export const REQUIRED_SELF_CERT_PEER_ID_RE = /^jarl-pk-[0-9a-f]{32}$/;

const FORBIDDEN_KEYS = new Set<string>(["__proto__", "constructor", "prototype"]);
const SELF_CERT_PEER_ID_RE = /^([a-zA-Z0-9_-]+)-pk-([0-9a-f]{32})$/;
const SAFE_PREFIX_RE = /^[a-zA-Z0-9_-]{1,16}$/;
const SESSION_NONCE_RE = /^[0-9a-f]{16}$/;
const ALLOWED_ICE_CANDIDATE_KEYS = new Set<string>([
  "candidate",
  "sdpMid",
  "sdpMLineIndex",
  "usernameFragment"
]);
const VALID_SIGNAL_KINDS = new Set<SignalKind>(["PRESENCE", "OFFER", "ANSWER", "ICE", "BYE"]);

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

const DC_BUFFERED_HIGH_WATER_BYTES = 256 * 1024;
const DC_BUFFERED_LOW_WATER_BYTES = 64 * 1024;
const DC_MAX_PENDING_FRAMES = 512;
const DC_MAX_PENDING_BYTES = 4 * 1024 * 1024;
const RELAY_RECONNECT_BASE_MS = 1000;
const RELAY_RECONNECT_MAX_ATTEMPTS = 5;
const RELAY_HEALTHY_DWELL_MS = 5000;
const RELAY_FATAL_CLOSE_CODES = new Set([1003, 1008, 1009]);

export interface RTCDataChannelLike {
  readonly label: string;
  readonly readyState: RTCDataChannelState;
  readonly bufferedAmount?: number;
  bufferedAmountLowThreshold?: number;
  onbufferedamountlow?: ((this: any, ev: Event) => any) | null;
  onopen: ((this: any, ev: Event) => any) | null;
  onclose: ((this: any, ev: Event) => any) | null;
  onerror: ((this: any, ev: any) => any) | null;
  onmessage: ((this: any, ev: MessageEvent) => any) | null;
  send(data: string): void;
  close(): void;
}

export interface RTCPeerConnectionLike {
  readonly signalingState: RTCSignalingState;
  readonly iceConnectionState: RTCIceConnectionState;
  readonly iceGatheringState: RTCIceGatheringState;
  readonly connectionState?: RTCPeerConnectionState;
  readonly localDescription: RTCSessionDescription | RTCSessionDescriptionInit | null;
  readonly remoteDescription: RTCSessionDescription | RTCSessionDescriptionInit | null;
  onicecandidate: ((this: any, ev: RTCPeerConnectionIceEvent) => any) | null;
  oniceconnectionstatechange: ((this: any, ev: Event) => any) | null;
  onconnectionstatechange?: ((this: any, ev: Event) => any) | null;
  onicegatheringstatechange: ((this: any, ev: Event) => any) | null;
  ondatachannel: ((this: any, ev: RTCDataChannelEvent) => any) | null;
  createDataChannel(label: string, dataChannelDict?: RTCDataChannelInit): RTCDataChannelLike;
  createOffer(): Promise<RTCSessionDescriptionInit>;
  createAnswer(): Promise<RTCSessionDescriptionInit>;
  setLocalDescription(description?: RTCLocalSessionDescriptionInit): Promise<void>;
  setRemoteDescription(description: RTCSessionDescriptionInit): Promise<void>;
  addIceCandidate(candidate?: RTCIceCandidateInit | null): Promise<void>;
  close(): void;
}

export interface BroadcastChannelLike {
  onmessage: ((this: any, ev: MessageEvent) => any) | null;
  postMessage(message: unknown): void;
  close(): void;
}

export interface WebSocketLike {
  readonly readyState: number;
  onopen: ((this: any, ev: Event) => any) | null;
  onmessage: ((this: any, ev: MessageEvent) => any) | null;
  onerror: ((this: any, ev: Event) => any) | null;
  onclose: ((this: any, ev: any) => any) | null;
  send(data: string): void;
  close(): void;
}

export interface WebRtcMeshOptions {
  readonly roomId: string;
  readonly localPeerId?: string;
  readonly identity?: PeerSigningIdentity;
  readonly requireSelfCertifyingPeerIds?: boolean;
  readonly requiredPeerIdPrefix?: string;
  readonly relayUrl?: string;
  readonly iceServers?: readonly RTCIceServer[];
  readonly manualIceGatherTimeoutMs?: number;
  readonly manualOfferTimeoutMs?: number;
  readonly handshakeTimeoutMs?: number;
  readonly iceDisconnectGraceMs?: number;
  readonly createPeerConnection?: (config: RTCConfiguration) => RTCPeerConnectionLike;
  readonly createBroadcastChannel?: ((name: string) => BroadcastChannelLike) | null;
  readonly createWebSocket?: (url: string) => WebSocketLike;
}

export type SignalKind = "PRESENCE" | "OFFER" | "ANSWER" | "ICE" | "BYE";

export interface UnsignedSignalEnvelope {
  readonly roomId: string;
  readonly kind: SignalKind;
  readonly from: string;
  readonly to?: string;
  readonly sessionNonce?: string;
  readonly sdp?: RTCSessionDescriptionInit;
  readonly candidate?: RTCIceCandidateInit | null;
}

export interface SignalEnvelope extends UnsignedSignalEnvelope {
  readonly pubKey?: PeerPublicKeyJwk;
  readonly sig?: string;
}

interface PinnedPeerKey {
  readonly canonical: string;
  readonly cryptoKey: CryptoKey;
}

interface ChunkFrame {
  readonly __rvChunk: true;
  readonly id: string;
  readonly idx: number;
  readonly total: number;
  readonly data: string;
}

interface ChunkAssembly {
  readonly total: number;
  readonly parts: Array<string | undefined>;
  receivedCount: number;
  totalBytes: number;
  createdAtMs: number;
}

interface BufferedIceCandidate {
  readonly candidate: RTCIceCandidateInit;
  readonly sessionNonce: string | null;
  readonly createdAt: number;
}

interface PeerEntry {
  readonly peerId: string;
  readonly pc: RTCPeerConnectionLike;
  dc: RTCDataChannelLike | null;
  initiator: boolean;
  connected: boolean;
  sessionNonce: string | null;
  readonly localSessionNonce: string;
  preSignedBye: SignalEnvelope | null;
  makingOffer: boolean;
  offerInFlight: boolean;
  ignoreOffer: boolean;
  localSignalSent: boolean;
  remoteDescriptionSet: boolean;
  pendingIceCandidates: RTCIceCandidateInit[];
  pendingLocalIce: RTCIceCandidateInit[];
  chunkBuffers: Map<string, ChunkAssembly>;
  chunkBytesInFlight: number;
  pendingSendFrames: string[];
  pendingSendBytes: number;
  handshakeTimer: ReturnType<typeof setTimeout> | null;
  iceDisconnectTimer: ReturnType<typeof setTimeout> | null;
}

interface PendingManualOffer {
  readonly offerId: string;
  readonly pc: RTCPeerConnectionLike;
  readonly dc: RTCDataChannelLike;
  readonly localSessionNonce: string;
  readonly preSignedBye: SignalEnvelope | null;
  timer: ReturnType<typeof setTimeout> | null;
}

export interface UnsignedManualSdpPayload {
  readonly v: 1;
  readonly kind: "offer" | "answer";
  readonly roomId: string;
  readonly from: string;
  readonly to?: string;
  readonly offerId?: string;
  readonly sessionNonce?: string;
  readonly sdp: RTCSessionDescriptionInit;
}

interface ManualSdpPayload extends UnsignedManualSdpPayload {
  readonly pubKey?: PeerPublicKeyJwk;
  readonly sig?: string;
}

export function hasWebCryptoSubtle(): boolean {
  return (
    typeof globalThis.crypto !== "undefined" &&
    typeof globalThis.crypto.subtle !== "undefined" &&
    typeof globalThis.crypto.subtle.generateKey === "function" &&
    typeof globalThis.crypto.subtle.sign === "function" &&
    typeof globalThis.crypto.subtle.verify === "function" &&
    typeof globalThis.crypto.subtle.exportKey === "function" &&
    typeof globalThis.crypto.subtle.digest === "function"
  );
}

function utf8ByteLength(text: string): number {
  return textEncoder.encode(text).byteLength;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isChunkEnvelopeCandidate(value: unknown): boolean {
  return isRecord(value) && value.__rvChunk === true;
}

function isInternalFrameCandidate(value: unknown): boolean {
  return isRecord(value) && (value.__rvChunk === true || value.__rvCtrl !== undefined);
}

export function hasForbiddenKeys(value: unknown): boolean {
  return hasForbiddenJsonKeys(value, MAX_FORBIDDEN_KEY_DEPTH);
}

function measureBoundedSignalValue(
  value: unknown,
  limit: number,
  state: { bytes: number; keysSeen: number },
  depth = 0
): boolean {
  if (depth > 10 || state.bytes > limit || state.keysSeen > 128) {
    return true;
  }
  if (value === null || value === undefined) {
    state.bytes += 4;
    return state.bytes > limit;
  }
  const t = typeof value;
  if (t === "boolean") {
    state.bytes += 5;
    return state.bytes > limit;
  }
  if (t === "number") {
    if (!Number.isFinite(value)) {
      return true;
    }
    state.bytes += 16;
    return state.bytes > limit;
  }
  if (t === "string") {
    const str = value as string;
    if (str.length > limit || state.bytes + str.length > limit) {
      return true;
    }
    state.bytes += utf8ByteLength(str) + 2;
    return state.bytes > limit;
  }
  if (t !== "object") {
    return true;
  }
  if (Array.isArray(value)) {
    if (value.length > 128) {
      return true;
    }
    state.bytes += 2;
    for (let i = 0; i < value.length; i += 1) {
      if (measureBoundedSignalValue(value[i], limit, state, depth + 1)) {
        return true;
      }
    }
    return state.bytes > limit;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.getOwnPropertyNames(obj);
  state.keysSeen += keys.length;
  if (state.keysSeen > 128) {
    return true;
  }
  state.bytes += 2;
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i]!;
    if (FORBIDDEN_KEYS.has(key)) {
      return true;
    }
    if (key.length > limit || state.bytes + key.length > limit) {
      return true;
    }
    state.bytes += utf8ByteLength(key) + 4;
    if (state.bytes > limit) {
      return true;
    }
    if (measureBoundedSignalValue(obj[key], limit, state, depth + 1)) {
      return true;
    }
  }
  return state.bytes > limit;
}

function exceedsSignalLimitOrForbidden(value: unknown, limit: number): boolean {
  return measureBoundedSignalValue(value, limit, { bytes: 0, keysSeen: 0 }, 0);
}

function encodeBytesBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  return globalThis.btoa(binary);
}

function decodeBytesBase64(b64: string): Uint8Array<ArrayBuffer> | null {
  try {
    const binary = globalThis.atob(b64);
    const bytes = new Uint8Array(new ArrayBuffer(binary.length));
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function sanitizeIceCandidateInit(
  raw: unknown
): { readonly valid: true; readonly value: RTCIceCandidateInit | null } | { readonly valid: false } {
  if (raw === null) {
    return { valid: true, value: null };
  }
  if (!isRecord(raw)) {
    return { valid: false };
  }
  const keys = Object.getOwnPropertyNames(raw);
  for (let i = 0; i < keys.length; i += 1) {
    if (!ALLOWED_ICE_CANDIDATE_KEYS.has(keys[i]!)) {
      return { valid: false };
    }
  }
  if (typeof raw.candidate !== "string") {
    return { valid: false };
  }
  if (raw.sdpMid !== undefined && raw.sdpMid !== null && typeof raw.sdpMid !== "string") {
    return { valid: false };
  }
  if (raw.sdpMLineIndex !== undefined && raw.sdpMLineIndex !== null) {
    if (
      typeof raw.sdpMLineIndex !== "number" ||
      !Number.isInteger(raw.sdpMLineIndex) ||
      raw.sdpMLineIndex < 0 ||
      raw.sdpMLineIndex > 65535
    ) {
      return { valid: false };
    }
  }
  if (
    raw.usernameFragment !== undefined &&
    raw.usernameFragment !== null &&
    typeof raw.usernameFragment !== "string"
  ) {
    return { valid: false };
  }

  const sanitized: RTCIceCandidateInit = { candidate: raw.candidate };
  if (raw.sdpMid !== undefined) {
    sanitized.sdpMid = raw.sdpMid;
  }
  if (raw.sdpMLineIndex !== undefined) {
    sanitized.sdpMLineIndex = raw.sdpMLineIndex;
  }
  if (raw.usernameFragment !== undefined) {
    sanitized.usernameFragment = raw.usernameFragment;
  }
  return { valid: true, value: sanitized };
}

function canonicalizeSignalBytes(
  envelope: UnsignedSignalEnvelope,
  pubKey: PeerPublicKeyJwk
): Uint8Array<ArrayBuffer> {
  const signingPayload = {
    v: 1,
    roomId: sanitizeRoomCode(envelope.roomId),
    kind: envelope.kind,
    from: envelope.from,
    to: envelope.to ?? null,
    sessionNonce: envelope.sessionNonce ?? null,
    sdp: envelope.sdp ? { type: envelope.sdp.type, sdp: envelope.sdp.sdp ?? "" } : null,
    candidate:
      envelope.candidate === undefined || envelope.candidate === null
        ? null
        : {
            candidate:
              typeof envelope.candidate.candidate === "string"
                ? envelope.candidate.candidate
                : "",
            sdpMid: envelope.candidate.sdpMid ?? null,
            sdpMLineIndex: envelope.candidate.sdpMLineIndex ?? null,
            usernameFragment: envelope.candidate.usernameFragment ?? null
          },
    pubKey: {
      crv: pubKey.crv,
      kty: pubKey.kty,
      x: pubKey.x,
      y: pubKey.y
    }
  };
  const encoded = textEncoder.encode(JSON.stringify(signingPayload));
  const out = new Uint8Array(new ArrayBuffer(encoded.byteLength));
  out.set(encoded);
  return out;
}

function canonicalizeManualSdpBytes(
  payload: UnsignedManualSdpPayload,
  pubKey: PeerPublicKeyJwk
): Uint8Array<ArrayBuffer> {
  const signingPayload = {
    v: 1,
    kind: payload.kind,
    roomId: sanitizeRoomCode(payload.roomId),
    from: payload.from,
    to: payload.to ?? null,
    offerId: payload.offerId ?? null,
    sessionNonce: payload.sessionNonce ?? null,
    sdp: { type: payload.sdp.type, sdp: payload.sdp.sdp ?? "" },
    pubKey: {
      crv: pubKey.crv,
      kty: pubKey.kty,
      x: pubKey.x,
      y: pubKey.y
    }
  };
  const encoded = textEncoder.encode(JSON.stringify(signingPayload));
  const out = new Uint8Array(new ArrayBuffer(encoded.byteLength));
  out.set(encoded);
  return out;
}

async function signManualSdpPayload(
  identity: PeerSigningIdentity,
  payload: UnsignedManualSdpPayload
): Promise<ManualSdpPayload> {
  if (!hasWebCryptoSubtle()) {
    throw new Error("WebCrypto SubtleCrypto is required to sign manual SDP tokens");
  }
  const bytes = canonicalizeManualSdpBytes(payload, identity.publicKeyJwk);
  const sigBuf = await globalThis.crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    identity.keyPair.privateKey,
    bytes
  );
  return {
    ...payload,
    pubKey: identity.publicKeyJwk,
    sig: encodeBytesBase64(new Uint8Array(sigBuf))
  };
}

export async function signManualSdpToken(
  identity: PeerSigningIdentity,
  payload: UnsignedManualSdpPayload
): Promise<string> {
  const signed = await signManualSdpPayload(identity, payload);
  return encodeBase64Json(signed);
}

export async function signSignalEnvelope(
  identity: PeerSigningIdentity,
  envelope: UnsignedSignalEnvelope
): Promise<SignalEnvelope> {
  if (!hasWebCryptoSubtle()) {
    throw new Error("WebCrypto SubtleCrypto is required to sign signaling envelopes");
  }
  const bytes = canonicalizeSignalBytes(envelope, identity.publicKeyJwk);
  const sigBuf = await globalThis.crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    identity.keyPair.privateKey,
    bytes
  );
  return {
    ...envelope,
    pubKey: identity.publicKeyJwk,
    sig: encodeBytesBase64(new Uint8Array(sigBuf))
  };
}

function serializeDescription(
  desc: RTCSessionDescription | RTCSessionDescriptionInit
): RTCSessionDescriptionInit {
  const out: RTCSessionDescriptionInit = { type: desc.type };
  if (typeof desc.sdp === "string") {
    out.sdp = desc.sdp;
  }
  return out;
}

function serializeIceCandidate(candidate: RTCIceCandidate): RTCIceCandidateInit {
  const source: RTCIceCandidateInit =
    typeof candidate.toJSON === "function" ? candidate.toJSON() : candidate;
  const init: RTCIceCandidateInit = {
    candidate: typeof source.candidate === "string" ? source.candidate : ""
  };
  if (source.sdpMid !== undefined) {
    init.sdpMid = source.sdpMid;
  }
  if (source.sdpMLineIndex !== undefined) {
    init.sdpMLineIndex = source.sdpMLineIndex;
  }
  if (source.usernameFragment !== undefined) {
    init.usernameFragment = source.usernameFragment;
  }
  return init;
}

function encodeBase64Json(payload: unknown): string {
  const bytes = textEncoder.encode(JSON.stringify(payload));
  return encodeBytesBase64(bytes);
}

function decodeBase64Json(token: string): unknown {
  const trimmed = token.trim();
  if (!trimmed) {
    throw new Error("Empty SDP token");
  }
  if (trimmed.length > MAX_SIGNAL_FRAME_BYTES || utf8ByteLength(trimmed) > MAX_SIGNAL_FRAME_BYTES) {
    throw new Error(`SDP token exceeds maximum allowed size (${MAX_SIGNAL_FRAME_BYTES} bytes)`);
  }
  const binary = globalThis.atob(trimmed);
  if (binary.length > MAX_SIGNAL_FRAME_BYTES) {
    throw new Error(`SDP token exceeds maximum allowed size (${MAX_SIGNAL_FRAME_BYTES} bytes)`);
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const parsed: unknown = JSON.parse(textDecoder.decode(bytes));
  if (hasForbiddenKeys(parsed)) {
    throw new Error("SDP token contains forbidden prototype keys");
  }
  return parsed;
}

function parseManualSdpToken(rawToken: string, expectedKind: "offer" | "answer"): ManualSdpPayload {
  let decoded: unknown;
  try {
    decoded = decodeBase64Json(rawToken);
  } catch (err) {
    if (err instanceof Error && /size|forbidden/i.test(err.message)) {
      throw err;
    }
    throw new Error(`Invalid manual SDP ${expectedKind} token`);
  }
  if (!isRecord(decoded) || hasForbiddenKeys(decoded)) {
    throw new Error(`Malformed manual SDP ${expectedKind} payload`);
  }
  if (decoded.v !== 1 || decoded.kind !== expectedKind) {
    throw new Error(`Unexpected manual SDP token kind (expected ${expectedKind})`);
  }
  if (
    typeof decoded.roomId !== "string" ||
    !sanitizeRoomCode(decoded.roomId) ||
    !isValidPeerId(decoded.from)
  ) {
    throw new Error(`Missing or invalid roomId or peer ID in manual SDP ${expectedKind} token`);
  }
  if (decoded.to !== undefined && !isValidPeerId(decoded.to)) {
    throw new Error(`Invalid recipient peer ID in manual SDP ${expectedKind} token`);
  }
  if (decoded.offerId !== undefined && !isValidPeerId(decoded.offerId)) {
    throw new Error(`Invalid offerId in manual SDP ${expectedKind} token`);
  }
  if (
    decoded.sessionNonce !== undefined &&
    (typeof decoded.sessionNonce !== "string" || !SESSION_NONCE_RE.test(decoded.sessionNonce))
  ) {
    throw new Error(`Invalid sessionNonce in manual SDP ${expectedKind} token`);
  }
  if (
    !isRecord(decoded.sdp) ||
    decoded.sdp.type !== expectedKind ||
    typeof decoded.sdp.sdp !== "string"
  ) {
    throw new Error(`Missing or invalid SDP description in manual ${expectedKind} token`);
  }
  if (decoded.pubKey !== undefined && !isValidPublicKeyJwk(decoded.pubKey)) {
    throw new Error(`Invalid public key in manual SDP ${expectedKind} token`);
  }
  if (
    decoded.sig !== undefined &&
    (typeof decoded.sig !== "string" || decoded.sig.length === 0 || decoded.sig.length > 256)
  ) {
    throw new Error(`Invalid signature encoding in manual SDP ${expectedKind} token`);
  }
  const result: ManualSdpPayload = {
    v: 1,
    kind: expectedKind,
    roomId: decoded.roomId,
    from: decoded.from,
    sdp: { type: expectedKind, sdp: decoded.sdp.sdp },
    ...(typeof decoded.to === "string" ? { to: decoded.to } : {}),
    ...(typeof decoded.offerId === "string" ? { offerId: decoded.offerId } : {}),
    ...(typeof decoded.sessionNonce === "string" ? { sessionNonce: decoded.sessionNonce } : {}),
    ...(decoded.pubKey !== undefined ? { pubKey: decoded.pubKey } : {}),
    ...(typeof decoded.sig === "string" ? { sig: decoded.sig } : {})
  };
  return result;
}

function isValidRelayUrl(url: string): boolean {
  if (!/^wss?:\/\/\S+$/i.test(url)) {
    return false;
  }
  try {
    const parsed = new URL(url);
    return (
      parsed.username === "" &&
      parsed.password === "" &&
      (parsed.protocol === "wss:" ||
        (parsed.protocol === "ws:" && LOOPBACK_RELAY_HOSTS.has(parsed.hostname)))
    );
  } catch {
    return false;
  }
}

function relayRoomUrl(relayUrl: string, roomId: string): string {
  const url = new URL(relayUrl);
  url.pathname = `${url.pathname.replace(/\/+$/, "")}/${roomId}`;
  return url.toString();
}

export class WebRtcMeshTransport implements IPeerTransport {
  readonly localPeerId: string;
  readonly roomId: string;

  private readonly providedIdentity: PeerSigningIdentity | undefined;
  private readonly cryptoEnabled: boolean;
  private readonly requireSelfCertifyingPeerIds: boolean;
  private readonly requiredSelfCertPeerIdRe: RegExp;
  private readonly relayUrl: string | undefined;
  private readonly iceServers: readonly RTCIceServer[];
  private readonly manualIceGatherTimeoutMs: number;
  private readonly manualOfferTimeoutMs: number;
  private readonly handshakeTimeoutMs: number;
  private readonly iceDisconnectGraceMs: number;
  private readonly createPeerConnectionFn: (config: RTCConfiguration) => RTCPeerConnectionLike;
  private readonly createBroadcastChannelFn: ((name: string) => BroadcastChannelLike) | null;
  private readonly createWebSocketFn: (url: string) => WebSocketLike;

  private events: PeerTransportEvents = {};
  private status: TransportStatus = "disconnected";
  private disposed = false;
  private connectEpoch = 0;
  private sessionNonce = "";

  private signingIdentity: PeerSigningIdentity | null = null;
  private preSignedByeEnvelope: SignalEnvelope | null = null;
  private outboundSignalChain: Promise<void> = Promise.resolve();
  private readonly pinnedPeerKeys = new Map<string, PinnedPeerKey>();
  private readonly verifyQueues = new Map<string, Promise<void>>();
  private readonly verifyQueueCounts = new Map<string, number>();
  private readonly peerSessionNonces = new Map<string, string>();
  private readonly seenPeerSessionNonces = new Map<string, Set<string>>();
  private readonly revokedPeerSessionNonces = new Map<string, Set<string>>();
  private readonly nonByeDisconnectedPeers = new Map<string, string | null>();

  private broadcastChannel: BroadcastChannelLike | null = null;
  private relaySocket: WebSocketLike | null = null;
  private relayHasEverOpened = false;
  private relayReconnectAttempts = 0;
  private relayReconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private relayHealthyTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly peers = new Map<string, PeerEntry>();
  private readonly earlyIceCandidates = new Map<string, BufferedIceCandidate[]>();
  private readonly pendingManualOffers = new Map<string, PendingManualOffer>();
  private readonly activeTimers = new Set<ReturnType<typeof setTimeout>>();
  private readonly pendingGatherResolvers = new Set<() => void>();

  private nextChunkId = 0;
  private unloadHandler: (() => void) | null = null;

  constructor(options: WebRtcMeshOptions) {
    const cleanRoom = sanitizeRoomCode(options.roomId);
    if (!cleanRoom) {
      throw new Error("WebRtcMeshTransport requires a non-empty roomId");
    }

    const rawPeerId = options.localPeerId?.trim() || options.identity?.peerId || "";
    if (!isValidPeerId(rawPeerId)) {
      throw new Error("WebRtcMeshTransport requires a valid localPeerId");
    }

    if (options.identity) {
      if (!isValidPublicKeyJwk(options.identity.publicKeyJwk)) {
        throw new Error("WebRtcMeshTransport received an invalid signing identity");
      }
      const selfCertMatch = SELF_CERT_PEER_ID_RE.exec(rawPeerId);
      if (selfCertMatch && selfCertMatch[2] !== options.identity.fingerprintHex) {
        throw new Error("localPeerId fingerprint does not match provided signing identity");
      }
    }

    const prefixRaw = options.requiredPeerIdPrefix?.trim() || "jarl";
    if (!SAFE_PREFIX_RE.test(prefixRaw) || prefixRaw.endsWith("-pk")) {
      throw new Error("WebRtcMeshTransport received an invalid requiredPeerIdPrefix");
    }
    this.requiredSelfCertPeerIdRe =
      prefixRaw === "jarl"
        ? REQUIRED_SELF_CERT_PEER_ID_RE
        : new RegExp(`^${prefixRaw}-pk-[0-9a-f]{32}$`);

    const defaultRequireSelfCert =
      options.identity !== undefined && this.requiredSelfCertPeerIdRe.test(rawPeerId);
    this.requireSelfCertifyingPeerIds =
      options.requireSelfCertifyingPeerIds ?? defaultRequireSelfCert;

    this.roomId = cleanRoom;
    this.localPeerId = rawPeerId;
    this.providedIdentity = options.identity;
    this.cryptoEnabled = hasWebCryptoSubtle();
    this.relayUrl = options.relayUrl?.trim() || undefined;
    this.iceServers = options.iceServers ? [...options.iceServers] : [...DEFAULT_ICE_SERVERS];
    this.manualIceGatherTimeoutMs =
      options.manualIceGatherTimeoutMs ?? DEFAULT_MANUAL_ICE_GATHER_TIMEOUT_MS;
    this.manualOfferTimeoutMs =
      options.manualOfferTimeoutMs !== undefined &&
      Number.isFinite(options.manualOfferTimeoutMs) &&
      options.manualOfferTimeoutMs > 0
        ? options.manualOfferTimeoutMs
        : DEFAULT_MANUAL_OFFER_TIMEOUT_MS;
    this.handshakeTimeoutMs =
      options.handshakeTimeoutMs !== undefined &&
      Number.isFinite(options.handshakeTimeoutMs) &&
      options.handshakeTimeoutMs > 0
        ? options.handshakeTimeoutMs
        : HANDSHAKE_TIMEOUT_MS;
    this.iceDisconnectGraceMs =
      options.iceDisconnectGraceMs !== undefined &&
      Number.isFinite(options.iceDisconnectGraceMs) &&
      options.iceDisconnectGraceMs > 0
        ? options.iceDisconnectGraceMs
        : ICE_DISCONNECT_GRACE_MS;

    this.createPeerConnectionFn =
      options.createPeerConnection ??
      ((config) => {
        if (typeof globalThis.RTCPeerConnection !== "function") {
          throw new Error("RTCPeerConnection is not available in this environment");
        }
        return new globalThis.RTCPeerConnection(config);
      });

    if (options.createBroadcastChannel === null) {
      this.createBroadcastChannelFn = null;
    } else if (options.createBroadcastChannel) {
      this.createBroadcastChannelFn = options.createBroadcastChannel;
    } else if (typeof globalThis.BroadcastChannel === "function") {
      this.createBroadcastChannelFn = (name) => new globalThis.BroadcastChannel(name);
    } else {
      this.createBroadcastChannelFn = null;
    }

    this.createWebSocketFn =
      options.createWebSocket ??
      ((url) => {
        if (typeof globalThis.WebSocket !== "function") {
          throw new Error("WebSocket is not available in this environment");
        }
        return new globalThis.WebSocket(url);
      });
  }

  getConnectedPeers(): readonly string[] {
    const result: string[] = [];
    for (const [peerId, peer] of this.peers) {
      if (peer.connected && peer.dc && peer.dc.readyState === "open") {
        result.push(peerId);
      }
    }
    return result;
  }

  async connect(events: PeerTransportEvents): Promise<void> {
    if (this.status !== "disconnected") {
      this.disconnect();
    }

    const epoch = ++this.connectEpoch;
    const sessionNonce = generateSessionNonce();
    this.disposed = false;
    this.sessionNonce = sessionNonce;
    this.events = events;
    this.pinnedPeerKeys.clear();
    this.verifyQueues.clear();
    this.verifyQueueCounts.clear();
    this.peerSessionNonces.clear();
    this.seenPeerSessionNonces.clear();
    this.revokedPeerSessionNonces.clear();
    this.nonByeDisconnectedPeers.clear();
    this.outboundSignalChain = Promise.resolve();
    this.preSignedByeEnvelope = null;
    this.setStatus("connecting");

    if (this.cryptoEnabled) {
      try {
        const identity = await this.initSigningIdentity();
        if (this.disposed || this.connectEpoch !== epoch) {
          return;
        }
        this.signingIdentity = identity;
        this.preSignedByeEnvelope = await signSignalEnvelope(identity, {
          roomId: this.roomId,
          kind: "BYE",
          from: this.localPeerId,
          sessionNonce
        });
        if (this.disposed || this.connectEpoch !== epoch) {
          return;
        }
      } catch (err) {
        if (this.disposed || this.connectEpoch !== epoch) {
          return;
        }
        this.emitError(`Failed to initialize ECDSA signing identity: ${String(err)}`);
        this.setStatus("disconnected");
        throw err;
      }
    }

    this.attachUnloadListeners();

    if (this.createBroadcastChannelFn) {
      try {
        const bc = this.createBroadcastChannelFn(`${SIGNAL_CHANNEL_PREFIX}${this.roomId}`);
        bc.onmessage = (ev: MessageEvent) => {
          this.handleSignalEnvelope(ev.data);
        };
        this.broadcastChannel = bc;
      } catch (err) {
        this.emitError(`Failed to open BroadcastChannel: ${String(err)}`);
      }
    }

    if (this.relayUrl) {
      if (!isValidRelayUrl(this.relayUrl)) {
        this.emitError(
          `Invalid relayUrl (must be wss://, or ws:// on localhost, without credentials): ${this.relayUrl}`
        );
      } else {
        this.openRelaySocket(relayRoomUrl(this.relayUrl, this.roomId));
      }
    }

    this.setStatus("connected");
    this.sendPresence();

    const reannounceTimer = setTimeout(() => {
      this.activeTimers.delete(reannounceTimer);
      if (!this.disposed && this.status === "connected" && this.connectEpoch === epoch) {
        this.sendPresence();
      }
    }, PRESENCE_REANNOUNCE_MS);
    this.activeTimers.add(reannounceTimer);
  }

  sendToPeer(peerId: string, payload: unknown): boolean {
    const peer = this.peers.get(peerId);
    if (!peer || !peer.connected || !peer.dc || peer.dc.readyState !== "open") {
      return false;
    }

    const frames = this.encodeOutgoingFrames(payload);
    if (!frames) {
      return false;
    }

    return this.sendFramesToPeer(peer, frames);
  }

  broadcast(payload: unknown): number {
    const frames = this.encodeOutgoingFrames(payload);
    if (!frames) {
      return 0;
    }

    let sentCount = 0;
    for (const peer of this.peers.values()) {
      if (peer.connected && peer.dc && peer.dc.readyState === "open") {
        if (this.sendFramesToPeer(peer, frames)) {
          sentCount += 1;
        }
      }
    }
    return sentCount;
  }

  disconnect(): void {
    if (this.disposed && this.status === "disconnected") {
      return;
    }
    this.disposed = true;
    this.connectEpoch += 1;
    this.detachUnloadListeners();

    for (const timer of this.activeTimers) {
      clearTimeout(timer);
    }
    this.activeTimers.clear();
    for (const resolveGather of [...this.pendingGatherResolvers]) {
      resolveGather();
    }
    this.pendingGatherResolvers.clear();

    // Notify connected peers in-band over their open DTLS-authenticated RTCDataChannels
    const pendingManualNonces: string[] = [];
    for (const pending of this.pendingManualOffers.values()) {
      if (pending.localSessionNonce) {
        pendingManualNonces.push(pending.localSessionNonce);
      }
    }
    const inBandBye = JSON.stringify(
      pendingManualNonces.length > 0
        ? { __rvCtrl: "BYE", revokedNonces: pendingManualNonces }
        : { __rvCtrl: "BYE" }
    );
    for (const peer of this.peers.values()) {
      if (peer.dc && peer.dc.readyState === "open") {
        try {
          peer.dc.send(inBandBye);
        } catch {
          // Ignore send errors during disposal
        }
      }
    }

    // Transmit pre-signed BYEs synchronously (safe for pagehide/beforeunload)
    const sentByeKeys = new Set<string>();
    const sendByeOnce = (envelope: SignalEnvelope) => {
      const key = `${envelope.to ?? "*"}:${envelope.sessionNonce ?? ""}`;
      if (sentByeKeys.has(key)) {
        return;
      }
      sentByeKeys.add(key);
      this.postSignalEnvelopeNow(envelope);
    };

    for (const pending of this.pendingManualOffers.values()) {
      if (pending.preSignedBye) {
        sendByeOnce(pending.preSignedBye);
      } else if (!this.cryptoEnabled) {
        sendByeOnce({
          roomId: this.roomId,
          kind: "BYE",
          from: this.localPeerId,
          ...(pending.localSessionNonce ? { sessionNonce: pending.localSessionNonce } : {})
        });
      }
    }

    for (const peer of this.peers.values()) {
      if (peer.preSignedBye) {
        sendByeOnce(peer.preSignedBye);
      } else if (!this.cryptoEnabled) {
        sendByeOnce({
          roomId: this.roomId,
          kind: "BYE",
          from: this.localPeerId,
          to: peer.peerId,
          ...(peer.localSessionNonce ? { sessionNonce: peer.localSessionNonce } : {})
        });
      }
    }

    if (this.preSignedByeEnvelope) {
      sendByeOnce(this.preSignedByeEnvelope);
    } else if (!this.cryptoEnabled) {
      sendByeOnce({
        roomId: this.roomId,
        kind: "BYE",
        from: this.localPeerId,
        ...(this.sessionNonce ? { sessionNonce: this.sessionNonce } : {})
      });
    }

    for (const peerId of [...this.peers.keys()]) {
      this.teardownPeer(peerId, false);
    }
    this.earlyIceCandidates.clear();
    this.pinnedPeerKeys.clear();
    this.verifyQueues.clear();
    this.verifyQueueCounts.clear();
    this.peerSessionNonces.clear();
    this.seenPeerSessionNonces.clear();
    this.revokedPeerSessionNonces.clear();
    this.nonByeDisconnectedPeers.clear();
    this.sessionNonce = "";

    for (const pending of this.pendingManualOffers.values()) {
      this.clearPendingManualOfferTimer(pending);
      this.safeCloseChannel(pending.dc);
      this.safeClosePc(pending.pc);
    }
    this.pendingManualOffers.clear();

    if (this.broadcastChannel) {
      this.broadcastChannel.onmessage = null;
      try {
        this.broadcastChannel.close();
      } catch {
        // Ignore close errors during disposal
      }
      this.broadcastChannel = null;
    }

    if (this.relayReconnectTimer !== null) {
      clearTimeout(this.relayReconnectTimer);
      this.activeTimers.delete(this.relayReconnectTimer);
      this.relayReconnectTimer = null;
    }
    if (this.relayHealthyTimer !== null) {
      clearTimeout(this.relayHealthyTimer);
      this.activeTimers.delete(this.relayHealthyTimer);
      this.relayHealthyTimer = null;
    }
    this.relayHasEverOpened = false;
    this.relayReconnectAttempts = 0;
    if (this.relaySocket) {
      this.relaySocket.onopen = null;
      this.relaySocket.onmessage = null;
      this.relaySocket.onerror = null;
      this.relaySocket.onclose = null;
      try {
        this.relaySocket.close();
      } catch {
        // Ignore close errors during disposal
      }
      this.relaySocket = null;
    }

    this.setStatus("disconnected");
  }

  async createManualOffer(): Promise<ManualSdpOfferResult> {
    const epoch = this.connectEpoch;
    if (this.disposed) {
      throw new Error("Transport was disconnected while creating manual SDP offer");
    }
    if (this.peers.size + this.pendingManualOffers.size >= MAX_REMOTE_PEERS) {
      throw new Error(`Room peer limit (${MAX_PEERS_PER_ROOM}) reached`);
    }

    const identity = await this.ensureSigningIdentity(epoch);
    if (this.disposed || this.connectEpoch !== epoch) {
      throw new Error("Transport was disconnected while creating manual SDP offer");
    }
    if (this.peers.size + this.pendingManualOffers.size >= MAX_REMOTE_PEERS) {
      throw new Error(`Room peer limit (${MAX_PEERS_PER_ROOM}) reached`);
    }

    const offerId = generatePeerId("manual");
    const pc = this.createPc();
    const dc = pc.createDataChannel(RTC_DATA_CHANNEL_LABEL, { ordered: true });

    try {
      const offer = await pc.createOffer();
      if (this.disposed || this.connectEpoch !== epoch) {
        throw new Error("Transport was disconnected while creating manual SDP offer");
      }
      await pc.setLocalDescription(offer);
      if (this.disposed || this.connectEpoch !== epoch) {
        throw new Error("Transport was disconnected while creating manual SDP offer");
      }
      await this.waitForIceGatheringComplete(pc);
      if (this.disposed || this.connectEpoch !== epoch) {
        throw new Error("Transport was disconnected while creating manual SDP offer");
      }

      const manualSessionNonce = generateSessionNonce();
      const localDesc = pc.localDescription ?? offer;
      const unsignedPayload: UnsignedManualSdpPayload = {
        v: 1,
        kind: "offer",
        roomId: this.roomId,
        from: this.localPeerId,
        offerId,
        sessionNonce: manualSessionNonce,
        sdp: serializeDescription(localDesc)
      };
      const finalPayload: ManualSdpPayload = identity
        ? await signManualSdpPayload(identity, unsignedPayload)
        : unsignedPayload;
      const preSignedBye: SignalEnvelope | null = identity
        ? await signSignalEnvelope(identity, {
            roomId: this.roomId,
            kind: "BYE",
            from: this.localPeerId,
            sessionNonce: manualSessionNonce
          })
        : null;
      if (this.disposed || this.connectEpoch !== epoch) {
        throw new Error("Transport was disconnected while creating manual SDP offer");
      }
      if (this.peers.size + this.pendingManualOffers.size >= MAX_REMOTE_PEERS) {
        throw new Error(`Room peer limit (${MAX_PEERS_PER_ROOM}) reached`);
      }

      const pendingEntry: PendingManualOffer = {
        offerId,
        pc,
        dc,
        localSessionNonce: manualSessionNonce,
        preSignedBye,
        timer: null
      };
      const expiryTimer = setTimeout(() => {
        this.activeTimers.delete(expiryTimer);
        pendingEntry.timer = null;
        if (this.pendingManualOffers.get(offerId) !== pendingEntry) {
          return;
        }
        this.pendingManualOffers.delete(offerId);
        this.safeCloseChannel(pendingEntry.dc);
        this.safeClosePc(pendingEntry.pc);
        if (!this.disposed && this.connectEpoch === epoch && pendingEntry.preSignedBye) {
          this.postSignalEnvelopeNow(pendingEntry.preSignedBye);
        }
      }, this.manualOfferTimeoutMs);
      pendingEntry.timer = expiryTimer;
      this.activeTimers.add(expiryTimer);
      this.pendingManualOffers.set(offerId, pendingEntry);
      return {
        remotePeerId: offerId,
        token: encodeBase64Json(finalPayload)
      };
    } catch (err) {
      this.safeCloseChannel(dc);
      this.safeClosePc(pc);
      throw err;
    }
  }

  async acceptManualOffer(offerToken: string): Promise<ManualSdpAnswerResult> {
    const epoch = this.connectEpoch;
    if (this.disposed) {
      throw new Error("Transport was disconnected while accepting manual SDP offer");
    }

    const parsed = parseManualSdpToken(offerToken, "offer");
    if (sanitizeRoomCode(parsed.roomId) !== this.roomId) {
      throw new Error(`Manual SDP room mismatch: expected ${this.roomId}`);
    }
    if (parsed.from === this.localPeerId) {
      throw new Error("Cannot accept manual SDP offer from self");
    }
    if (!this.isAcceptedRemotePeerId(parsed.from)) {
      throw new Error("Manual SDP offer peer ID does not satisfy self-certifying prefix requirement");
    }
    if (!this.peers.has(parsed.from) && this.peers.size >= MAX_REMOTE_PEERS) {
      throw new Error(`Room peer limit (${MAX_PEERS_PER_ROOM}) reached`);
    }
    if (parsed.sessionNonce !== undefined) {
      if (this.isSessionNonceRevoked(parsed.from, parsed.sessionNonce)) {
        throw new Error("Manual SDP offer sessionNonce has been revoked");
      }
      if (this.hasSeenSessionNonce(parsed.from, parsed.sessionNonce)) {
        throw new Error("Manual SDP offer sessionNonce has already been used");
      }
    }

    const verifiedKey = await this.verifyManualSdpPayload(parsed, epoch);
    if (this.disposed || this.connectEpoch !== epoch) {
      throw new Error("Transport was disconnected while accepting manual SDP offer");
    }

    const identity = await this.ensureSigningIdentity(epoch);
    if (this.disposed || this.connectEpoch !== epoch) {
      throw new Error("Transport was disconnected while accepting manual SDP offer");
    }
    if (!this.peers.has(parsed.from) && this.peers.size >= MAX_REMOTE_PEERS) {
      throw new Error(`Room peer limit (${MAX_PEERS_PER_ROOM}) reached`);
    }

    const pc = this.createPc();
    let earlyChannel: RTCDataChannelLike | null = null;
    pc.ondatachannel = (ev: RTCDataChannelEvent) => {
      const ch = ev.channel;
      if (!ch || ch.label !== RTC_DATA_CHANNEL_LABEL || earlyChannel !== null) {
        if (ch) {
          this.safeCloseChannel(ch);
        }
        return;
      }
      earlyChannel = ch;
    };
    let finalAnswerPayload: ManualSdpPayload;
    const manualSessionNonce = generateSessionNonce();
    let manualPreSignedBye: SignalEnvelope | null = null;
    try {
      await pc.setRemoteDescription(parsed.sdp);
      if (this.disposed || this.connectEpoch !== epoch) {
        throw new Error("Transport was disconnected while accepting manual SDP offer");
      }
      const answer = await pc.createAnswer();
      if (this.disposed || this.connectEpoch !== epoch) {
        throw new Error("Transport was disconnected while accepting manual SDP offer");
      }
      await pc.setLocalDescription(answer);
      if (this.disposed || this.connectEpoch !== epoch) {
        throw new Error("Transport was disconnected while accepting manual SDP offer");
      }
      await this.waitForIceGatheringComplete(pc);
      if (this.disposed || this.connectEpoch !== epoch) {
        throw new Error("Transport was disconnected while accepting manual SDP offer");
      }
      const localDesc = pc.localDescription ?? answer;
      const unsignedAnswer: UnsignedManualSdpPayload = {
        v: 1,
        kind: "answer",
        roomId: this.roomId,
        from: this.localPeerId,
        to: parsed.from,
        sessionNonce: manualSessionNonce,
        sdp: serializeDescription(localDesc),
        ...(parsed.offerId ? { offerId: parsed.offerId } : {})
      };
      finalAnswerPayload = identity
        ? await signManualSdpPayload(identity, unsignedAnswer)
        : unsignedAnswer;
      manualPreSignedBye = identity
        ? await signSignalEnvelope(identity, {
            roomId: this.roomId,
            kind: "BYE",
            from: this.localPeerId,
            sessionNonce: manualSessionNonce
          })
        : null;
      if (this.disposed || this.connectEpoch !== epoch) {
        throw new Error("Transport was disconnected while accepting manual SDP offer");
      }
      if (!this.peers.has(parsed.from) && this.peers.size >= MAX_REMOTE_PEERS) {
        throw new Error(`Room peer limit (${MAX_PEERS_PER_ROOM}) reached`);
      }
      if (parsed.sessionNonce !== undefined) {
        if (this.isSessionNonceRevoked(parsed.from, parsed.sessionNonce)) {
          throw new Error("Manual SDP offer sessionNonce has been revoked");
        }
        if (this.hasSeenSessionNonce(parsed.from, parsed.sessionNonce)) {
          throw new Error("Manual SDP offer sessionNonce has already been used");
        }
      }
    } catch (err) {
      if (earlyChannel) {
        this.safeCloseChannel(earlyChannel);
      }
      this.safeClosePc(pc);
      throw err;
    }

    if (this.peers.has(parsed.from)) {
      this.teardownPeer(parsed.from, true);
    }
    if (verifiedKey) {
      this.pinPeerKey(parsed.from, verifiedKey.canonical, verifiedKey.cryptoKey);
    }

    const remoteNonce = parsed.sessionNonce ?? null;
    if (remoteNonce !== null) {
      this.setPeerSessionNonce(parsed.from, remoteNonce);
      this.recordSeenSessionNonce(parsed.from, remoteNonce);
    }
    const peer = this.registerPeerEntry(
      parsed.from,
      pc,
      false,
      false,
      true,
      remoteNonce,
      manualSessionNonce,
      manualPreSignedBye
    );
    if (earlyChannel) {
      this.attachDataChannel(peer, earlyChannel);
    }

    return {
      remotePeerId: peer.peerId,
      token: encodeBase64Json(finalAnswerPayload)
    };
  }

  async acceptManualAnswer(answerToken: string): Promise<void> {
    const epoch = this.connectEpoch;
    if (this.disposed) {
      throw new Error("Transport was disconnected while accepting manual SDP answer");
    }

    const parsed = parseManualSdpToken(answerToken, "answer");
    if (sanitizeRoomCode(parsed.roomId) !== this.roomId) {
      throw new Error(`Manual SDP room mismatch: expected ${this.roomId}`);
    }
    if (parsed.from === this.localPeerId) {
      throw new Error("Cannot accept manual SDP answer from self");
    }
    if (parsed.to && parsed.to !== this.localPeerId) {
      throw new Error("Manual SDP answer is addressed to a different peer");
    }
    if (!parsed.offerId) {
      throw new Error("Manual SDP answer is missing required offerId");
    }
    if (!this.isAcceptedRemotePeerId(parsed.from)) {
      throw new Error("Manual SDP answer peer ID does not satisfy self-certifying prefix requirement");
    }

    const pending = this.pendingManualOffers.get(parsed.offerId);
    if (!pending) {
      throw new Error("No matching pending manual offer found");
    }

    if (!this.peers.has(parsed.from) && this.peers.size >= MAX_REMOTE_PEERS) {
      throw new Error(`Room peer limit (${MAX_PEERS_PER_ROOM}) reached`);
    }
    if (parsed.sessionNonce !== undefined) {
      if (this.isSessionNonceRevoked(parsed.from, parsed.sessionNonce)) {
        throw new Error("Manual SDP answer sessionNonce has been revoked");
      }
      if (this.hasSeenSessionNonce(parsed.from, parsed.sessionNonce)) {
        throw new Error("Manual SDP answer sessionNonce has already been used");
      }
    }

    const verifiedKey = await this.verifyManualSdpPayload(parsed, epoch);
    if (this.disposed || this.connectEpoch !== epoch) {
      this.clearPendingManualOfferTimer(pending);
      this.pendingManualOffers.delete(pending.offerId);
      this.safeCloseChannel(pending.dc);
      this.safeClosePc(pending.pc);
      throw new Error("Transport was disconnected while accepting manual SDP answer");
    }
    if (this.pendingManualOffers.get(parsed.offerId) !== pending) {
      throw new Error("Pending manual offer is no longer available");
    }
    if (!this.peers.has(parsed.from) && this.peers.size >= MAX_REMOTE_PEERS) {
      throw new Error(`Room peer limit (${MAX_PEERS_PER_ROOM}) reached`);
    }
    if (parsed.sessionNonce !== undefined) {
      if (this.isSessionNonceRevoked(parsed.from, parsed.sessionNonce)) {
        throw new Error("Manual SDP answer sessionNonce has been revoked");
      }
      if (this.hasSeenSessionNonce(parsed.from, parsed.sessionNonce)) {
        throw new Error("Manual SDP answer sessionNonce has already been used");
      }
    }

    const previousPeer = this.peers.get(parsed.from);

    // Apply remote description BEFORE tearing down any existing peer for parsed.from
    await pending.pc.setRemoteDescription(parsed.sdp);

    if (this.disposed || this.connectEpoch !== epoch) {
      this.clearPendingManualOfferTimer(pending);
      this.pendingManualOffers.delete(pending.offerId);
      this.safeCloseChannel(pending.dc);
      this.safeClosePc(pending.pc);
      throw new Error("Transport was disconnected while accepting manual SDP answer");
    }
    if (this.pendingManualOffers.get(parsed.offerId) !== pending) {
      this.clearPendingManualOfferTimer(pending);
      this.safeCloseChannel(pending.dc);
      this.safeClosePc(pending.pc);
      throw new Error("Pending manual offer was already consumed");
    }
    if (!this.peers.has(parsed.from) && this.peers.size >= MAX_REMOTE_PEERS) {
      this.clearPendingManualOfferTimer(pending);
      this.pendingManualOffers.delete(pending.offerId);
      this.safeCloseChannel(pending.dc);
      this.safeClosePc(pending.pc);
      throw new Error(`Room peer limit (${MAX_PEERS_PER_ROOM}) reached`);
    }
    if (parsed.sessionNonce !== undefined) {
      if (this.isSessionNonceRevoked(parsed.from, parsed.sessionNonce)) {
        this.clearPendingManualOfferTimer(pending);
        this.pendingManualOffers.delete(pending.offerId);
        this.safeCloseChannel(pending.dc);
        this.safeClosePc(pending.pc);
        throw new Error("Manual SDP answer sessionNonce has been revoked");
      }
      if (this.hasSeenSessionNonce(parsed.from, parsed.sessionNonce)) {
        this.clearPendingManualOfferTimer(pending);
        this.pendingManualOffers.delete(pending.offerId);
        this.safeCloseChannel(pending.dc);
        this.safeClosePc(pending.pc);
        throw new Error("Manual SDP answer sessionNonce has already been used");
      }
    }

    this.clearPendingManualOfferTimer(pending);
    this.pendingManualOffers.delete(pending.offerId);

    if (previousPeer && this.peers.get(parsed.from) === previousPeer) {
      this.teardownPeer(parsed.from, true);
    }
    if (verifiedKey) {
      this.pinPeerKey(parsed.from, verifiedKey.canonical, verifiedKey.cryptoKey);
    }

    const remoteNonce = parsed.sessionNonce ?? null;
    if (remoteNonce !== null) {
      this.setPeerSessionNonce(parsed.from, remoteNonce);
      this.recordSeenSessionNonce(parsed.from, remoteNonce);
    }
    const peer = this.registerPeerEntry(
      parsed.from,
      pending.pc,
      false,
      true,
      true,
      remoteNonce,
      pending.localSessionNonce,
      pending.preSignedBye
    );
    this.attachDataChannel(peer, pending.dc);
  }

  private clearPendingManualOfferTimer(pending: PendingManualOffer): void {
    if (pending.timer !== null) {
      clearTimeout(pending.timer);
      this.activeTimers.delete(pending.timer);
      pending.timer = null;
    }
  }

  private isAcceptedRemotePeerId(peerId: string): boolean {
    if (!isValidPeerId(peerId)) {
      return false;
    }
    if (this.requireSelfCertifyingPeerIds && !this.requiredSelfCertPeerIdRe.test(peerId)) {
      return false;
    }
    return true;
  }

  private async ensureSigningIdentity(epoch: number): Promise<PeerSigningIdentity | null> {
    if (!this.cryptoEnabled) {
      return null;
    }
    if (this.signingIdentity) {
      return this.signingIdentity;
    }
    const identity = await this.initSigningIdentity();
    if (this.disposed || this.connectEpoch !== epoch) {
      return null;
    }
    this.signingIdentity = identity;
    return identity;
  }

  private async verifyManualSdpPayload(
    parsed: ManualSdpPayload,
    epoch: number
  ): Promise<PinnedPeerKey | null> {
    if (
      parsed.sessionNonce !== undefined &&
      this.isSessionNonceRevoked(parsed.from, parsed.sessionNonce)
    ) {
      throw new Error(`Manual SDP ${parsed.kind} sessionNonce has been revoked`);
    }
    if (!this.cryptoEnabled) {
      return null;
    }
    if (!parsed.pubKey || !parsed.sig) {
      throw new Error("Manual SDP token is missing required ECDSA signature");
    }
    if (!parsed.sessionNonce || !SESSION_NONCE_RE.test(parsed.sessionNonce)) {
      throw new Error("Manual SDP token is missing required sessionNonce");
    }
    const sigBytes = decodeBytesBase64(parsed.sig);
    if (!sigBytes || sigBytes.byteLength !== ECDSA_P256_SIG_BYTES) {
      throw new Error("Manual SDP token has invalid ECDSA signature length");
    }

    const canonicalPub = canonicalizePublicKeyJwk(parsed.pubKey);
    const selfCertMatch = SELF_CERT_PEER_ID_RE.exec(parsed.from);
    if (selfCertMatch) {
      const fp = await computePublicKeyFingerprint(parsed.pubKey);
      if (this.disposed || this.connectEpoch !== epoch) {
        throw new Error("Transport was disconnected while verifying manual SDP token");
      }
      if (fp !== selfCertMatch[2]) {
        throw new Error("Manual SDP peer ID fingerprint does not match public key");
      }
    }

    const signedBytes = canonicalizeManualSdpBytes(parsed, parsed.pubKey);
    const pinned = this.pinnedPeerKeys.get(parsed.from);
    if (pinned) {
      if (pinned.canonical !== canonicalPub) {
        throw new Error("Manual SDP public key does not match pinned peer key");
      }
      const valid = await globalThis.crypto.subtle.verify(
        { name: "ECDSA", hash: "SHA-256" },
        pinned.cryptoKey,
        sigBytes,
        signedBytes
      );
      if (this.disposed || this.connectEpoch !== epoch) {
        throw new Error("Transport was disconnected while verifying manual SDP token");
      }
      if (!valid) {
        throw new Error("Invalid ECDSA signature on manual SDP token");
      }
      if (this.isSessionNonceRevoked(parsed.from, parsed.sessionNonce)) {
        throw new Error(`Manual SDP ${parsed.kind} sessionNonce has been revoked`);
      }
      return pinned;
    }

    const cryptoKey = await globalThis.crypto.subtle.importKey(
      "jwk",
      { kty: "EC", crv: "P-256", x: parsed.pubKey.x, y: parsed.pubKey.y },
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"]
    );
    const valid = await globalThis.crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      cryptoKey,
      sigBytes,
      signedBytes
    );
    if (this.disposed || this.connectEpoch !== epoch) {
      throw new Error("Transport was disconnected while verifying manual SDP token");
    }
    if (!valid) {
      throw new Error("Invalid ECDSA signature on manual SDP token");
    }
    if (this.isSessionNonceRevoked(parsed.from, parsed.sessionNonce)) {
      throw new Error(`Manual SDP ${parsed.kind} sessionNonce has been revoked`);
    }
    const recheck = this.pinnedPeerKeys.get(parsed.from);
    if (recheck && recheck.canonical !== canonicalPub) {
      throw new Error("Manual SDP public key does not match pinned peer key");
    }
    return { canonical: canonicalPub, cryptoKey };
  }

  private async rotateSessionNonceAndRefreshBye(epoch: number): Promise<void> {
    const nextNonce = generateSessionNonce();
    this.sessionNonce = nextNonce;
    if (!this.cryptoEnabled) {
      this.preSignedByeEnvelope = null;
      return;
    }
    const identity = this.signingIdentity;
    if (!identity) {
      return;
    }
    try {
      const signed = await signSignalEnvelope(identity, {
        roomId: this.roomId,
        kind: "BYE",
        from: this.localPeerId,
        sessionNonce: nextNonce
      });
      if (!this.disposed && this.connectEpoch === epoch && this.sessionNonce === nextNonce) {
        this.preSignedByeEnvelope = signed;
        for (const peer of this.peers.values()) {
          if (peer.localSessionNonce === nextNonce && peer.preSignedBye === null) {
            peer.preSignedBye = signed;
          }
        }
      }
    } catch (err) {
      if (!this.disposed && this.connectEpoch === epoch) {
        this.emitError(`Failed to refresh pre-signed BYE envelope: ${String(err)}`);
      }
    }
  }

  private async signPeerPreSignedBye(peer: PeerEntry, epoch: number): Promise<void> {
    const identity = this.signingIdentity;
    if (!identity || !peer.localSessionNonce) {
      return;
    }
    try {
      const signed = await signSignalEnvelope(identity, {
        roomId: this.roomId,
        kind: "BYE",
        from: this.localPeerId,
        sessionNonce: peer.localSessionNonce
      });
      if (
        !this.disposed &&
        this.connectEpoch === epoch &&
        this.peers.get(peer.peerId) === peer &&
        peer.preSignedBye === null
      ) {
        peer.preSignedBye = signed;
      }
    } catch (err) {
      if (!this.disposed && this.connectEpoch === epoch) {
        this.emitError(`Failed to pre-sign BYE envelope for ${peer.peerId}: ${String(err)}`);
      }
    }
  }

  private async initSigningIdentity(): Promise<PeerSigningIdentity> {
    if (this.providedIdentity) {
      return this.providedIdentity;
    }
    const generated = await createSignedPeerIdentity("ephem");
    return {
      peerId: this.localPeerId,
      publicKeyJwk: generated.publicKeyJwk,
      fingerprintHex: generated.fingerprintHex,
      keyPair: generated.keyPair
    };
  }

  private setStatus(next: TransportStatus): void {
    if (this.status === next) {
      return;
    }
    this.status = next;
    this.events.onStatusChange?.(next);
  }

  private emitError(detail: string): void {
    this.events.onError?.(detail);
  }

  private createPc(): RTCPeerConnectionLike {
    const config: RTCConfiguration = {
      iceServers: [...this.iceServers]
    };
    return this.createPeerConnectionFn(config);
  }

  private openRelaySocket(url: string): void {
    const epoch = this.connectEpoch;
    try {
      const ws = this.createWebSocketFn(url);
      let opened = false;
      ws.onopen = () => {
        opened = true;
        this.relayHasEverOpened = true;
        if (this.relayHealthyTimer !== null) {
          clearTimeout(this.relayHealthyTimer);
          this.activeTimers.delete(this.relayHealthyTimer);
        }
        const dwellTimer = setTimeout(() => {
          this.activeTimers.delete(dwellTimer);
          if (this.relayHealthyTimer === dwellTimer) {
            this.relayHealthyTimer = null;
          }
          if (!this.disposed && this.connectEpoch === epoch && this.relaySocket === ws) {
            this.relayReconnectAttempts = 0;
          }
        }, RELAY_HEALTHY_DWELL_MS);
        this.relayHealthyTimer = dwellTimer;
        this.activeTimers.add(dwellTimer);
        if (!this.disposed && this.connectEpoch === epoch) {
          this.sendPresence();
        }
      };
      ws.onmessage = (ev: MessageEvent) => {
        if (typeof ev.data !== "string") {
          return;
        }
        if (
          ev.data.length > MAX_SIGNAL_FRAME_BYTES ||
          utf8ByteLength(ev.data) > MAX_SIGNAL_FRAME_BYTES
        ) {
          this.emitError(
            `Rejected oversized signaling frame from relay WebSocket (> ${MAX_SIGNAL_FRAME_BYTES} bytes)`
          );
          return;
        }
        try {
          const parsed: unknown = JSON.parse(ev.data);
          this.handleSignalEnvelope(parsed);
        } catch {
          this.emitError("Received malformed JSON from relay WebSocket");
        }
      };
      ws.onerror = () => {
        this.emitError(RELAY_UNAVAILABLE_MESSAGE);
      };
      ws.onclose = (ev?: { readonly code?: number }) => {
        if (this.relaySocket === ws) {
          this.relaySocket = null;
        }
        if (this.relayHealthyTimer !== null) {
          clearTimeout(this.relayHealthyTimer);
          this.activeTimers.delete(this.relayHealthyTimer);
          this.relayHealthyTimer = null;
        }
        this.emitError(opened ? RELAY_UNAVAILABLE_MESSAGE : RELAY_CLOSED_BEFORE_OPEN_MESSAGE);
        const closeCode = typeof ev?.code === "number" ? ev.code : 0;
        if (RELAY_FATAL_CLOSE_CODES.has(closeCode)) {
          return;
        }
        if (
          this.relayHasEverOpened &&
          !this.disposed &&
          this.connectEpoch === epoch &&
          this.relayReconnectTimer === null &&
          this.relayReconnectAttempts < RELAY_RECONNECT_MAX_ATTEMPTS
        ) {
          const delayMs = RELAY_RECONNECT_BASE_MS * Math.pow(2, this.relayReconnectAttempts);
          this.relayReconnectAttempts += 1;
          const timer = setTimeout(() => {
            this.activeTimers.delete(timer);
            if (this.relayReconnectTimer === timer) {
              this.relayReconnectTimer = null;
            }
            if (!this.disposed && this.connectEpoch === epoch && this.relaySocket === null) {
              this.openRelaySocket(url);
            }
          }, delayMs);
          this.relayReconnectTimer = timer;
          this.activeTimers.add(timer);
        }
      };
      this.relaySocket = ws;
    } catch (err) {
      this.emitError(`Failed to connect relay WebSocket: ${String(err)}`);
    }
  }

  private sendPresence(targetPeerId?: string): void {
    this.sendSignal({
      roomId: this.roomId,
      kind: "PRESENCE",
      from: this.localPeerId,
      ...(targetPeerId ? { to: targetPeerId } : {})
    });
  }

  private postSignalEnvelopeNow(envelope: SignalEnvelope): void {
    if (this.broadcastChannel) {
      try {
        this.broadcastChannel.postMessage(envelope);
      } catch (err) {
        this.emitError(`BroadcastChannel postMessage failed: ${String(err)}`);
      }
    }
    if (this.relaySocket && this.relaySocket.readyState === 1) {
      try {
        this.relaySocket.send(JSON.stringify(envelope));
      } catch (err) {
        this.emitError(`Relay WebSocket send failed: ${String(err)}`);
      }
    }
  }

  private sendSignal(envelope: UnsignedSignalEnvelope): void {
    if (this.disposed) {
      return;
    }
    const withNonce: UnsignedSignalEnvelope =
      envelope.sessionNonce !== undefined || !this.sessionNonce
        ? envelope
        : { ...envelope, sessionNonce: this.sessionNonce };
    if (!this.cryptoEnabled || !this.signingIdentity) {
      this.postSignalEnvelopeNow(withNonce);
      return;
    }
    const epoch = this.connectEpoch;
    const identity = this.signingIdentity;
    this.outboundSignalChain = this.outboundSignalChain.then(async () => {
      if (this.disposed || this.connectEpoch !== epoch) {
        return;
      }
      try {
        const signed = await signSignalEnvelope(identity, withNonce);
        if (this.disposed || this.connectEpoch !== epoch) {
          return;
        }
        this.postSignalEnvelopeNow(signed);
      } catch (err) {
        if (!this.disposed && this.connectEpoch === epoch) {
          this.emitError(`Failed to sign signaling envelope: ${String(err)}`);
        }
      }
    });
  }

  private handleSignalEnvelope(raw: unknown): void {
    if (this.disposed || !isRecord(raw)) {
      return;
    }
    if (exceedsSignalLimitOrForbidden(raw, MAX_SIGNAL_FRAME_BYTES)) {
      this.emitError("Rejected oversized or invalid signaling envelope");
      return;
    }
    if (typeof raw.roomId !== "string" || sanitizeRoomCode(raw.roomId) !== this.roomId) {
      return;
    }
    if (!isValidPeerId(raw.from) || raw.from === this.localPeerId) {
      return;
    }
    if (!this.isAcceptedRemotePeerId(raw.from)) {
      return;
    }
    if (raw.to !== undefined && (!isValidPeerId(raw.to) || raw.to !== this.localPeerId)) {
      return;
    }

    const kind = raw.kind as SignalKind;
    if (typeof kind !== "string" || !VALID_SIGNAL_KINDS.has(kind)) {
      return;
    }

    let sessionNonce: string | undefined;
    if (raw.sessionNonce !== undefined) {
      if (typeof raw.sessionNonce !== "string" || !SESSION_NONCE_RE.test(raw.sessionNonce)) {
        return;
      }
      sessionNonce = raw.sessionNonce;
    }
    if (this.cryptoEnabled && sessionNonce === undefined) {
      return;
    }

    const from = raw.from;
    const to = typeof raw.to === "string" ? raw.to : undefined;

    let sdp: RTCSessionDescriptionInit | undefined;
    let candidate: RTCIceCandidateInit | null | undefined;
    if (kind === "OFFER") {
      if (!isRecord(raw.sdp) || raw.sdp.type !== "offer" || typeof raw.sdp.sdp !== "string") {
        return;
      }
      const existing = this.peers.get(from);
      const isGraceReconnect = this.isGraceReconnect(from, existing, sessionNonce);
      if (existing && (existing.connected || existing.dc?.readyState === "open") && !isGraceReconnect) {
        return;
      }
      sdp = { type: "offer", sdp: raw.sdp.sdp };
    } else if (kind === "ANSWER") {
      if (!isRecord(raw.sdp) || raw.sdp.type !== "answer" || typeof raw.sdp.sdp !== "string") {
        return;
      }
      sdp = { type: "answer", sdp: raw.sdp.sdp };
    } else if (kind === "ICE") {
      const sanitizedCand = sanitizeIceCandidateInit(raw.candidate);
      if (!sanitizedCand.valid) {
        return;
      }
      candidate = sanitizedCand.value;
    }

    const unsignedEnvelope: UnsignedSignalEnvelope = {
      roomId: raw.roomId,
      kind,
      from,
      ...(to !== undefined ? { to } : {}),
      ...(sessionNonce !== undefined ? { sessionNonce } : {}),
      ...(sdp !== undefined ? { sdp } : {}),
      ...(candidate !== undefined ? { candidate } : {})
    };

    if (!this.cryptoEnabled) {
      if (kind === "BYE") {
        const existing = this.peers.get(from);
        if (existing && (existing.connected || existing.dc?.readyState === "open")) {
          return;
        }
      }
      this.enqueueSignalVerification(from, unsignedEnvelope);
      return;
    }

    if (!isValidPublicKeyJwk(raw.pubKey) || typeof raw.sig !== "string" || raw.sig.length === 0 || raw.sig.length > 256) {
      return;
    }

    if (
      kind === "BYE" &&
      !this.pinnedPeerKeys.has(from) &&
      !this.verifyQueues.has(from) &&
      !(
        SELF_CERT_PEER_ID_RE.test(from) &&
        typeof sessionNonce === "string" &&
        ((this.hasSeenSessionNonce(from, sessionNonce) &&
          !this.isSessionNonceRevoked(from, sessionNonce)) ||
          this.nonByeDisconnectedPeers.get(from) === sessionNonce)
      )
    ) {
      return;
    }

    this.enqueueSignalVerification(from, unsignedEnvelope, raw.pubKey, raw.sig);
  }

  private enqueueSignalVerification(
    from: string,
    envelope: UnsignedSignalEnvelope,
    pubKey?: PeerPublicKeyJwk,
    sig?: string
  ): void {
    const existingQueue = this.verifyQueues.get(from);
    if (!existingQueue && this.verifyQueues.size >= MAX_PINNED_PEER_KEYS) {
      return;
    }
    const pendingCount = this.verifyQueueCounts.get(from) ?? 0;
    if (pendingCount >= MAX_PENDING_SIG_VERIFICATIONS) {
      return;
    }
    this.verifyQueueCounts.set(from, pendingCount + 1);
    const epoch = this.connectEpoch;
    const pinnedAtEnqueue =
      envelope.kind === "BYE" ? this.pinnedPeerKeys.get(from) : undefined;
    const prev = existingQueue ?? Promise.resolve();
    const next = prev.then(async () => {
      if (this.disposed || this.connectEpoch !== epoch) {
        return;
      }
      try {
        if (!this.cryptoEnabled) {
          if (envelope.kind === "BYE") {
            const existing = this.peers.get(from);
            if (existing && (existing.connected || existing.dc?.readyState === "open")) {
              return;
            }
          }
          await this.dispatchVerifiedSignal(envelope);
          return;
        }
        if (!pubKey || !sig) {
          return;
        }
        await this.verifyAndDispatchSignal(from, envelope, pubKey, sig, epoch, pinnedAtEnqueue);
      } catch (err) {
        if (!this.disposed && this.connectEpoch === epoch) {
          this.emitError(`Failed to process signaling envelope from ${from}: ${String(err)}`);
        }
      }
    });
    const tracked = next.finally(() => {
      if (this.connectEpoch !== epoch) {
        return;
      }
      const currentCount = this.verifyQueueCounts.get(from) ?? 0;
      if (currentCount <= 1) {
        this.verifyQueueCounts.delete(from);
      } else {
        this.verifyQueueCounts.set(from, currentCount - 1);
      }
      if (this.verifyQueues.get(from) === tracked) {
        this.verifyQueues.delete(from);
      }
    });
    this.verifyQueues.set(from, tracked);
  }

  private async verifyAndDispatchSignal(
    from: string,
    envelope: UnsignedSignalEnvelope,
    pubKey: PeerPublicKeyJwk,
    sig: string,
    epoch: number,
    pinnedAtEnqueue?: PinnedPeerKey
  ): Promise<void> {
    const isLateByeForNonByeDrop =
      envelope.kind === "BYE" &&
      typeof envelope.sessionNonce === "string" &&
      this.nonByeDisconnectedPeers.get(from) === envelope.sessionNonce;
    if (
      typeof envelope.sessionNonce === "string" &&
      this.isSessionNonceRevoked(from, envelope.sessionNonce) &&
      !isLateByeForNonByeDrop
    ) {
      return;
    }
    const sigBytes = decodeBytesBase64(sig);
    if (!sigBytes || sigBytes.byteLength !== ECDSA_P256_SIG_BYTES) {
      return;
    }
    if (!this.isAcceptedRemotePeerId(from)) {
      return;
    }

    const canonicalPub = canonicalizePublicKeyJwk(pubKey);
    const selfCertMatch = SELF_CERT_PEER_ID_RE.exec(from);
    if (selfCertMatch) {
      try {
        const fp = await computePublicKeyFingerprint(pubKey);
        if (this.disposed || this.connectEpoch !== epoch) {
          return;
        }
        if (fp !== selfCertMatch[2]) {
          return;
        }
      } catch {
        return;
      }
    }

    const signedBytes = canonicalizeSignalBytes(envelope, pubKey);
    const pinned = this.pinnedPeerKeys.get(from) ?? pinnedAtEnqueue;
    const allowUnpinnedSelfCertBye =
      envelope.kind === "BYE" &&
      selfCertMatch !== null &&
      typeof envelope.sessionNonce === "string" &&
      ((this.hasSeenSessionNonce(from, envelope.sessionNonce) &&
        !this.isSessionNonceRevoked(from, envelope.sessionNonce)) ||
        isLateByeForNonByeDrop);

    if (envelope.kind === "BYE" && !pinned && !allowUnpinnedSelfCertBye) {
      return;
    }

    if (pinned) {
      if (pinned.canonical !== canonicalPub) {
        return;
      }
      try {
        const valid = await globalThis.crypto.subtle.verify(
          { name: "ECDSA", hash: "SHA-256" },
          pinned.cryptoKey,
          sigBytes,
          signedBytes
        );
        if (!valid || this.disposed || this.connectEpoch !== epoch) {
          return;
        }
        if (isLateByeForNonByeDrop) {
          this.nonByeDisconnectedPeers.delete(from);
          return;
        }
      } catch {
        return;
      }
    } else {
      try {
        const cryptoKey = await globalThis.crypto.subtle.importKey(
          "jwk",
          { kty: "EC", crv: "P-256", x: pubKey.x, y: pubKey.y },
          { name: "ECDSA", namedCurve: "P-256" },
          false,
          ["verify"]
        );
        const valid = await globalThis.crypto.subtle.verify(
          { name: "ECDSA", hash: "SHA-256" },
          cryptoKey,
          sigBytes,
          signedBytes
        );
        if (!valid || this.disposed || this.connectEpoch !== epoch) {
          return;
        }
        if (
          typeof envelope.sessionNonce === "string" &&
          this.isSessionNonceRevoked(from, envelope.sessionNonce) &&
          !isLateByeForNonByeDrop
        ) {
          return;
        }
        if (isLateByeForNonByeDrop) {
          this.nonByeDisconnectedPeers.delete(from);
          return;
        }
        const existingPeer = this.peers.get(from);
        const isStaleIce =
          envelope.kind === "ICE" &&
          typeof envelope.sessionNonce === "string" &&
          ((existingPeer === undefined && this.hasSeenSessionNonce(from, envelope.sessionNonce)) ||
            (existingPeer !== undefined &&
              existingPeer.sessionNonce !== null &&
              existingPeer.sessionNonce !== envelope.sessionNonce));
        if (isStaleIce) {
          return;
        }
        const recheck = this.pinnedPeerKeys.get(from);
        if (recheck && recheck.canonical !== canonicalPub) {
          return;
        }
        if (!recheck && envelope.kind !== "BYE") {
          this.pinPeerKey(from, canonicalPub, cryptoKey);
        }
      } catch {
        return;
      }
    }

    await this.dispatchVerifiedSignal(envelope);
  }

  private pinPeerKey(peerId: string, canonical: string, cryptoKey: CryptoKey): void {
    if (this.pinnedPeerKeys.size >= MAX_PINNED_PEER_KEYS) {
      for (const existingId of this.pinnedPeerKeys.keys()) {
        if (!this.peers.has(existingId)) {
          this.pinnedPeerKeys.delete(existingId);
          break;
        }
      }
      if (this.pinnedPeerKeys.size >= MAX_PINNED_PEER_KEYS) {
        return;
      }
    }
    this.pinnedPeerKeys.set(peerId, { canonical, cryptoKey });
  }

  private setPeerSessionNonce(peerId: string, sessionNonce: string): void {
    if (!this.peerSessionNonces.has(peerId) && this.peerSessionNonces.size >= MAX_PINNED_PEER_KEYS) {
      let evictedKey: string | undefined;
      for (const existingId of this.peerSessionNonces.keys()) {
        if (!this.peers.has(existingId)) {
          evictedKey = existingId;
          break;
        }
      }
      if (evictedKey === undefined) {
        return;
      }
      this.peerSessionNonces.delete(evictedKey);
    }
    this.peerSessionNonces.set(peerId, sessionNonce);
  }

  private async dispatchVerifiedSignal(envelope: UnsignedSignalEnvelope): Promise<void> {
    if (this.disposed) {
      return;
    }
    const { from, kind, sessionNonce } = envelope;

    switch (kind) {
      case "PRESENCE":
        this.handlePresence(from, envelope.to, sessionNonce);
        break;
      case "OFFER":
        if (envelope.sdp) {
          await this.handleOffer(from, envelope.sdp, sessionNonce);
        }
        break;
      case "ANSWER":
        if (envelope.sdp) {
          await this.handleAnswer(from, envelope.sdp, sessionNonce);
        }
        break;
      case "ICE":
        if (envelope.candidate !== undefined) {
          await this.handleIceCandidate(from, envelope.candidate, sessionNonce);
        }
        break;
      case "BYE": {
        if (
          typeof sessionNonce === "string" &&
          this.nonByeDisconnectedPeers.get(from) === sessionNonce
        ) {
          this.nonByeDisconnectedPeers.delete(from);
        } else if (!this.cryptoEnabled && sessionNonce === undefined) {
          this.nonByeDisconnectedPeers.delete(from);
        }
        if (typeof sessionNonce === "string" && this.isSessionNonceRevoked(from, sessionNonce)) {
          return;
        }
        const existing = this.peers.get(from);
        if (typeof sessionNonce === "string") {
          this.removeEarlyIceCandidatesByNonce(from, sessionNonce);
        }
        if (existing) {
          if (existing.sessionNonce !== null) {
            if (!sessionNonce || sessionNonce !== existing.sessionNonce) {
              if (typeof sessionNonce === "string") {
                this.revokeSessionNonce(from, sessionNonce);
              }
              return;
            }
          } else if (this.cryptoEnabled) {
            if (typeof sessionNonce === "string") {
              this.revokeSessionNonce(from, sessionNonce);
            }
            return;
          }
        } else {
          const knownNonce = this.peerSessionNonces.get(from);
          if (knownNonce !== undefined && sessionNonce !== knownNonce) {
            if (typeof sessionNonce === "string") {
              this.revokeSessionNonce(from, sessionNonce);
            }
            return;
          }
          if (
            knownNonce === undefined &&
            (typeof sessionNonce !== "string" || !this.hasSeenSessionNonce(from, sessionNonce))
          ) {
            if (typeof sessionNonce === "string") {
              this.revokeSessionNonce(from, sessionNonce);
            }
            if (!this.earlyIceCandidates.has(from)) {
              this.pinnedPeerKeys.delete(from);
            }
            return;
          }
        }
        const targetNonce =
          sessionNonce ?? existing?.sessionNonce ?? this.peerSessionNonces.get(from);
        this.revokeSessionNonce(from, targetNonce);
        this.removeEarlyIceCandidatesByNonce(
          from,
          typeof targetNonce === "string" ? targetNonce : null
        );
        this.peerSessionNonces.delete(from);
        this.teardownPeer(from, true);
        if (!this.peers.has(from) && !this.earlyIceCandidates.has(from)) {
          this.pinnedPeerKeys.delete(from);
        }
        break;
      }
      default:
        break;
    }
  }

  private removeEarlyIceCandidatesByNonce(peerId: string, sessionNonce: string | null): void {
    const queue = this.earlyIceCandidates.get(peerId);
    if (!queue) {
      return;
    }
    const remaining = queue.filter((entry) => entry.sessionNonce !== sessionNonce);
    if (remaining.length === 0) {
      this.earlyIceCandidates.delete(peerId);
    } else if (remaining.length !== queue.length) {
      this.earlyIceCandidates.set(peerId, remaining);
    }
  }

  private hasSeenSessionNonce(peerId: string, sessionNonce: string): boolean {
    return this.seenPeerSessionNonces.get(peerId)?.has(sessionNonce) ?? false;
  }

  private isSessionNonceRevoked(peerId: string, sessionNonce: string): boolean {
    return this.revokedPeerSessionNonces.get(peerId)?.has(sessionNonce) ?? false;
  }

  private addBoundedPeerNonce(
    map: Map<string, Set<string>>,
    peerId: string,
    sessionNonce: string
  ): void {
    let set = map.get(peerId);
    if (!set) {
      if (map.size >= MAX_PINNED_PEER_KEYS) {
        let evictedKey: string | undefined;
        for (const existingId of map.keys()) {
          if (!this.peers.has(existingId)) {
            evictedKey = existingId;
            break;
          }
        }
        if (evictedKey === undefined) {
          evictedKey = map.keys().next().value;
        }
        if (evictedKey !== undefined) {
          map.delete(evictedKey);
        }
      }
      set = new Set<string>();
      map.set(peerId, set);
    }
    if (set.has(sessionNonce)) {
      return;
    }
    if (set.size >= MAX_SEEN_SESSION_NONCES_PER_PEER) {
      const oldest = set.values().next().value;
      if (oldest !== undefined) {
        set.delete(oldest);
      }
    }
    set.add(sessionNonce);
  }

  private recordSeenSessionNonce(peerId: string, sessionNonce: string | null | undefined): void {
    if (!sessionNonce) {
      return;
    }
    const existingSet = this.seenPeerSessionNonces.get(peerId);
    if (existingSet && !existingSet.has(sessionNonce)) {
      for (const priorNonce of existingSet) {
        this.addBoundedPeerNonce(this.revokedPeerSessionNonces, peerId, priorNonce);
      }
    }
    this.addBoundedPeerNonce(this.seenPeerSessionNonces, peerId, sessionNonce);
  }

  private revokeSessionNonce(peerId: string, sessionNonce: string | null | undefined): void {
    if (!sessionNonce) {
      return;
    }
    this.addBoundedPeerNonce(this.seenPeerSessionNonces, peerId, sessionNonce);
    this.addBoundedPeerNonce(this.revokedPeerSessionNonces, peerId, sessionNonce);
  }

  private isGraceReconnect(
    remotePeerId: string,
    existing: PeerEntry | undefined,
    sessionNonce: string | undefined
  ): boolean {
    return (
      existing !== undefined &&
      existing.iceDisconnectTimer !== null &&
      typeof sessionNonce === "string" &&
      sessionNonce !== existing.sessionNonce &&
      !this.hasSeenSessionNonce(remotePeerId, sessionNonce)
    );
  }

  private handlePresence(
    remotePeerId: string,
    targetedTo: string | undefined,
    sessionNonce: string | undefined
  ): void {
    if (targetedTo !== undefined && targetedTo !== this.localPeerId) {
      return;
    }
    const existing = this.peers.get(remotePeerId);
    if (existing) {
      const isDead =
        existing.pc.iceConnectionState === "failed" ||
        existing.pc.iceConnectionState === "closed" ||
        existing.pc.connectionState === "failed" ||
        existing.pc.connectionState === "closed";
      const isGraceReconnect = this.isGraceReconnect(remotePeerId, existing, sessionNonce);
      if (isDead || isGraceReconnect) {
        this.teardownPeer(remotePeerId, true);
        if (!this.disposed) {
          void this.rotateSessionNonceAndRefreshBye(this.connectEpoch);
        }
      } else {
        return;
      }
    }

    if (typeof sessionNonce === "string" && this.isSessionNonceRevoked(remotePeerId, sessionNonce)) {
      return;
    }

    this.nonByeDisconnectedPeers.delete(remotePeerId);

    if (this.peers.size >= MAX_REMOTE_PEERS) {
      this.emitError(`Ignoring peer ${remotePeerId}: room limit (${MAX_PEERS_PER_ROOM}) reached`);
      return;
    }

    if (sessionNonce !== undefined) {
      this.setPeerSessionNonce(remotePeerId, sessionNonce);
    }

    if (this.localPeerId < remotePeerId) {
      void this.initiateConnection(remotePeerId, sessionNonce ?? null);
    } else {
      this.sendPresence(remotePeerId);
    }
  }

  private async initiateConnection(
    remotePeerId: string,
    remoteSessionNonce: string | null
  ): Promise<void> {
    if (this.disposed || this.peers.has(remotePeerId) || this.peers.size >= MAX_REMOTE_PEERS) {
      return;
    }

    let peer: PeerEntry;
    try {
      peer = this.createPeerEntry(remotePeerId, true, true, remoteSessionNonce);
      this.recordSeenSessionNonce(remotePeerId, remoteSessionNonce);
      const dc = peer.pc.createDataChannel(RTC_DATA_CHANNEL_LABEL, { ordered: true });
      this.attachDataChannel(peer, dc);
    } catch (err) {
      this.emitError(`Failed to initiate offer to ${remotePeerId}: ${String(err)}`);
      this.teardownPeer(remotePeerId, true);
      return;
    }

    peer.makingOffer = true;
    try {
      const offer = await peer.pc.createOffer();
      if (this.disposed || this.peers.get(remotePeerId) !== peer) {
        return;
      }
      await peer.pc.setLocalDescription(offer);
      if (this.disposed || this.peers.get(remotePeerId) !== peer) {
        return;
      }
      const desc = peer.pc.localDescription ?? offer;
      this.sendSignal({
        roomId: this.roomId,
        kind: "OFFER",
        from: this.localPeerId,
        to: remotePeerId,
        ...(peer.localSessionNonce ? { sessionNonce: peer.localSessionNonce } : {}),
        sdp: serializeDescription(desc)
      });
      peer.localSignalSent = true;
      this.flushPendingLocalIce(peer);
    } catch (err) {
      this.emitError(`Failed to initiate offer to ${remotePeerId}: ${String(err)}`);
      this.teardownPeer(remotePeerId, true);
    } finally {
      peer.makingOffer = false;
    }
  }

  private async handleOffer(
    remotePeerId: string,
    sdp: RTCSessionDescriptionInit,
    sessionNonce: string | undefined
  ): Promise<void> {
    if (this.disposed) {
      return;
    }

    let peer = this.peers.get(remotePeerId);
    if (peer) {
      if (peer.offerInFlight) {
        return;
      }
      const isGraceReconnect = this.isGraceReconnect(remotePeerId, peer, sessionNonce);
      if (isGraceReconnect) {
        this.teardownPeer(remotePeerId, true);
        if (!this.disposed) {
          void this.rotateSessionNonceAndRefreshBye(this.connectEpoch);
        }
        peer = undefined;
      } else {
        if (
          sessionNonce !== undefined &&
          sessionNonce !== peer.sessionNonce &&
          this.hasSeenSessionNonce(remotePeerId, sessionNonce)
        ) {
          return;
        }
        if (peer.connected || peer.dc?.readyState === "open") {
          return;
        }
        if (
          typeof sessionNonce === "string" &&
          peer.sessionNonce === sessionNonce &&
          peer.remoteDescriptionSet
        ) {
          return;
        }
        if (peer.remoteDescriptionSet && peer.pc.signalingState !== "have-local-offer") {
          return;
        }
      }
    }
    if (!peer) {
      if (typeof sessionNonce === "string" && this.isSessionNonceRevoked(remotePeerId, sessionNonce)) {
        return;
      }
      if (this.peers.size >= MAX_REMOTE_PEERS) {
        this.emitError(`Ignoring offer from ${remotePeerId}: room limit reached`);
        return;
      }
      try {
        peer = this.createPeerEntry(remotePeerId, true, false, sessionNonce ?? null);
      } catch (err) {
        this.emitError(`Failed to handle offer from ${remotePeerId}: ${String(err)}`);
        return;
      }
    }

    const polite = this.localPeerId > remotePeerId;
    const offerCollision = peer.makingOffer || peer.pc.signalingState !== "stable";
    peer.ignoreOffer = !polite && offerCollision;
    if (peer.ignoreOffer) {
      return;
    }

    peer.offerInFlight = true;
    peer.localSignalSent = false;
    try {
      if (offerCollision && peer.pc.signalingState !== "stable") {
        peer.pendingLocalIce.length = 0;
        await peer.pc.setLocalDescription({ type: "rollback" });
        if (peer.initiator && peer.dc && peer.dc.readyState !== "open") {
          this.safeCloseChannel(peer.dc);
          peer.dc = null;
        }
        peer.initiator = false;
      }
      if (this.disposed || this.peers.get(remotePeerId) !== peer) {
        return;
      }
      await peer.pc.setRemoteDescription(sdp);
      if (this.disposed || this.peers.get(remotePeerId) !== peer) {
        return;
      }
      if (sessionNonce !== undefined) {
        peer.sessionNonce = sessionNonce;
        this.setPeerSessionNonce(remotePeerId, sessionNonce);
        this.recordSeenSessionNonce(remotePeerId, sessionNonce);
      }
      peer.remoteDescriptionSet = true;
      await this.flushPendingIceCandidates(peer);

      if (this.disposed || this.peers.get(remotePeerId) !== peer) {
        return;
      }
      const answer = await peer.pc.createAnswer();
      await peer.pc.setLocalDescription(answer);
      if (this.disposed || this.peers.get(remotePeerId) !== peer) {
        return;
      }
      const desc = peer.pc.localDescription ?? answer;
      this.sendSignal({
        roomId: this.roomId,
        kind: "ANSWER",
        from: this.localPeerId,
        to: remotePeerId,
        ...(peer.localSessionNonce ? { sessionNonce: peer.localSessionNonce } : {}),
        sdp: serializeDescription(desc)
      });
      peer.localSignalSent = true;
      this.flushPendingLocalIce(peer);
    } catch (err) {
      this.emitError(`Failed to handle offer from ${remotePeerId}: ${String(err)}`);
      this.teardownPeer(remotePeerId, true);
    } finally {
      peer.offerInFlight = false;
    }
  }

  private async handleAnswer(
    remotePeerId: string,
    sdp: RTCSessionDescriptionInit,
    sessionNonce: string | undefined
  ): Promise<void> {
    const peer = this.peers.get(remotePeerId);
    if (!peer || this.disposed) {
      return;
    }
    if (this.cryptoEnabled && typeof sessionNonce !== "string") {
      return;
    }
    if (typeof sessionNonce === "string" && this.isSessionNonceRevoked(remotePeerId, sessionNonce)) {
      return;
    }
    if (
      typeof sessionNonce === "string" &&
      peer.sessionNonce !== sessionNonce &&
      this.hasSeenSessionNonce(remotePeerId, sessionNonce)
    ) {
      return;
    }
    if (peer.pc.signalingState !== "have-local-offer") {
      return;
    }

    try {
      peer.ignoreOffer = false;
      await peer.pc.setRemoteDescription(sdp);
      if (this.disposed || this.peers.get(remotePeerId) !== peer) {
        return;
      }
      if (sessionNonce !== undefined) {
        peer.sessionNonce = sessionNonce;
        this.setPeerSessionNonce(remotePeerId, sessionNonce);
        this.recordSeenSessionNonce(remotePeerId, sessionNonce);
      }
      peer.remoteDescriptionSet = true;
      await this.flushPendingIceCandidates(peer);
    } catch (err) {
      this.emitError(`Failed to apply answer from ${remotePeerId}: ${String(err)}`);
      this.teardownPeer(remotePeerId, true);
    }
  }

  private async handleIceCandidate(
    remotePeerId: string,
    candidate: RTCIceCandidateInit | null,
    sessionNonce?: string
  ): Promise<void> {
    if (this.disposed || candidate === null) {
      return;
    }
    if (this.cryptoEnabled && typeof sessionNonce !== "string") {
      return;
    }
    if (typeof sessionNonce === "string" && this.isSessionNonceRevoked(remotePeerId, sessionNonce)) {
      return;
    }

    const peer = this.peers.get(remotePeerId);
    if (!peer) {
      if (typeof sessionNonce === "string" && this.hasSeenSessionNonce(remotePeerId, sessionNonce)) {
        return;
      }
      const now = Date.now();
      this.pruneExpiredEarlyIceCandidates(now);
      if (
        !this.earlyIceCandidates.has(remotePeerId) &&
        this.earlyIceCandidates.size >= MAX_REMOTE_PEERS
      ) {
        const oldestPeerId = this.earlyIceCandidates.keys().next().value;
        if (oldestPeerId !== undefined) {
          this.earlyIceCandidates.delete(oldestPeerId);
        }
      }
      let queue = this.earlyIceCandidates.get(remotePeerId);
      if (!queue) {
        queue = [];
        this.earlyIceCandidates.set(remotePeerId, queue);
      }
      if (queue.length < MAX_BUFFERED_ICE_CANDIDATES) {
        queue.push({ candidate, sessionNonce: sessionNonce ?? null, createdAt: now });
      }
      return;
    }

    if (
      peer.sessionNonce !== null &&
      typeof sessionNonce === "string" &&
      sessionNonce !== peer.sessionNonce
    ) {
      return;
    }
    if (
      peer.sessionNonce === null &&
      typeof sessionNonce === "string" &&
      this.hasSeenSessionNonce(remotePeerId, sessionNonce)
    ) {
      return;
    }

    if (!peer.remoteDescriptionSet) {
      if (peer.pendingIceCandidates.length < MAX_BUFFERED_ICE_CANDIDATES) {
        peer.pendingIceCandidates.push(candidate);
      }
      return;
    }

    try {
      await peer.pc.addIceCandidate(candidate);
    } catch (err) {
      if (!peer.ignoreOffer) {
        this.emitError(`Failed to add ICE candidate from ${remotePeerId}: ${String(err)}`);
      }
    }
  }

  private flushPendingLocalIce(peer: PeerEntry): void {
    if (peer.pendingLocalIce.length === 0) {
      return;
    }
    const queuedLocalIce = peer.pendingLocalIce.splice(0, peer.pendingLocalIce.length);
    for (const candidate of queuedLocalIce) {
      this.sendSignal({
        roomId: this.roomId,
        kind: "ICE",
        from: this.localPeerId,
        to: peer.peerId,
        ...(peer.localSessionNonce ? { sessionNonce: peer.localSessionNonce } : {}),
        candidate
      });
    }
  }

  private async flushPendingIceCandidates(peer: PeerEntry): Promise<void> {
    if (peer.pendingIceCandidates.length === 0) {
      return;
    }
    const candidates = peer.pendingIceCandidates.splice(0, peer.pendingIceCandidates.length);
    for (const candidate of candidates) {
      if (this.disposed || this.peers.get(peer.peerId) !== peer) {
        return;
      }
      try {
        await peer.pc.addIceCandidate(candidate);
      } catch (err) {
        if (!peer.ignoreOffer) {
          this.emitError(`Failed to add buffered ICE candidate from ${peer.peerId}: ${String(err)}`);
        }
      }
    }
  }

  private createPeerEntry(
    remotePeerId: string,
    trickleIce: boolean,
    initiator: boolean,
    sessionNonce: string | null
  ): PeerEntry {
    const pc = this.createPc();
    return this.registerPeerEntry(remotePeerId, pc, trickleIce, initiator, false, sessionNonce);
  }

  private pruneExpiredEarlyIceCandidates(nowMs: number): void {
    for (const [peerId, queue] of this.earlyIceCandidates) {
      const fresh = queue.filter((entry) => nowMs - entry.createdAt <= EARLY_ICE_TTL_MS);
      if (fresh.length === 0) {
        this.earlyIceCandidates.delete(peerId);
      } else if (fresh.length !== queue.length) {
        this.earlyIceCandidates.set(peerId, fresh);
      }
    }
  }

  private registerPeerEntry(
    remotePeerId: string,
    pc: RTCPeerConnectionLike,
    trickleIce: boolean,
    initiator: boolean,
    remoteDescriptionSet: boolean,
    sessionNonce: string | null,
    overrideLocalSessionNonce?: string,
    overridePreSignedBye?: SignalEnvelope | null
  ): PeerEntry {
    const now = Date.now();
    const early = this.earlyIceCandidates.get(remotePeerId);
    this.earlyIceCandidates.delete(remotePeerId);
    const matchingEarlyCandidates: RTCIceCandidateInit[] = [];
    if (early) {
      for (const entry of early) {
        if (
          now - entry.createdAt <= EARLY_ICE_TTL_MS &&
          (entry.sessionNonce === null ||
            sessionNonce === null ||
            entry.sessionNonce === sessionNonce)
        ) {
          matchingEarlyCandidates.push(entry.candidate);
        }
      }
    }

    const localSessionNonce = overrideLocalSessionNonce ?? this.sessionNonce;
    const initialPreSignedBye =
      overridePreSignedBye !== undefined
        ? overridePreSignedBye
        : this.preSignedByeEnvelope &&
            this.preSignedByeEnvelope.sessionNonce === localSessionNonce
          ? this.preSignedByeEnvelope
          : null;

    const peer: PeerEntry = {
      peerId: remotePeerId,
      pc,
      dc: null,
      initiator,
      connected: false,
      sessionNonce,
      localSessionNonce,
      preSignedBye: initialPreSignedBye,
      makingOffer: false,
      offerInFlight: false,
      ignoreOffer: false,
      localSignalSent: !trickleIce,
      remoteDescriptionSet,
      pendingIceCandidates: matchingEarlyCandidates,
      pendingLocalIce: [],
      chunkBuffers: new Map(),
      chunkBytesInFlight: 0,
      pendingSendFrames: [],
      pendingSendBytes: 0,
      handshakeTimer: null,
      iceDisconnectTimer: null
    };

    this.peers.set(remotePeerId, peer);
    if (peer.preSignedBye === null && this.cryptoEnabled && localSessionNonce) {
      void this.signPeerPreSignedBye(peer, this.connectEpoch);
    }
    this.wirePeerConnectionEvents(peer, trickleIce);
    this.startHandshakeTimer(peer);
    return peer;
  }

  private startHandshakeTimer(peer: PeerEntry): void {
    this.clearHandshakeTimer(peer);
    const timer = setTimeout(() => {
      this.activeTimers.delete(timer);
      peer.handshakeTimer = null;
      if (this.disposed || this.peers.get(peer.peerId) !== peer || peer.connected) {
        return;
      }
      this.emitError(`WebRTC handshake timed out for peer ${peer.peerId}`);
      this.revokeSessionNonce(peer.peerId, peer.sessionNonce);
      this.teardownPeer(peer.peerId, false);
      if (!this.disposed) {
        void this.rotateSessionNonceAndRefreshBye(this.connectEpoch);
      }
    }, this.handshakeTimeoutMs);
    peer.handshakeTimer = timer;
    this.activeTimers.add(timer);
  }

  private clearHandshakeTimer(peer: PeerEntry): void {
    if (peer.handshakeTimer !== null) {
      clearTimeout(peer.handshakeTimer);
      this.activeTimers.delete(peer.handshakeTimer);
      peer.handshakeTimer = null;
    }
  }

  private clearIceDisconnectTimer(peer: PeerEntry): void {
    if (peer.iceDisconnectTimer !== null) {
      clearTimeout(peer.iceDisconnectTimer);
      this.activeTimers.delete(peer.iceDisconnectTimer);
      peer.iceDisconnectTimer = null;
    }
  }

  private wirePeerConnectionEvents(peer: PeerEntry, trickleIce: boolean): void {
    const { pc, peerId } = peer;

    if (trickleIce) {
      pc.onicecandidate = (ev: RTCPeerConnectionIceEvent) => {
        if (this.disposed || this.peers.get(peerId) !== peer || !ev.candidate) {
          return;
        }
        const candidate = serializeIceCandidate(ev.candidate);
        if (!peer.localSignalSent) {
          if (peer.pendingLocalIce.length < MAX_BUFFERED_ICE_CANDIDATES) {
            peer.pendingLocalIce.push(candidate);
          }
          return;
        }
        this.sendSignal({
          roomId: this.roomId,
          kind: "ICE",
          from: this.localPeerId,
          to: peerId,
          ...(peer.localSessionNonce ? { sessionNonce: peer.localSessionNonce } : {}),
          candidate
        });
      };
    }

    pc.ondatachannel = (ev: RTCDataChannelEvent) => {
      const channel = ev.channel;
      if (
        this.disposed ||
        this.peers.get(peerId) !== peer ||
        !channel ||
        channel.label !== RTC_DATA_CHANNEL_LABEL ||
        peer.initiator ||
        peer.dc !== null
      ) {
        if (channel) {
          this.safeCloseChannel(channel);
        }
        if (!this.disposed && this.peers.get(peerId) === peer) {
          this.emitError(
            `Rejected unexpected RTCDataChannel (label=${channel?.label ?? "unknown"}) from ${peerId}`
          );
        }
        return;
      }
      this.attachDataChannel(peer, channel);
    };

    const handleDisconnectState = () => {
      if (this.peers.get(peerId) !== peer) {
        return;
      }
      const iceState = pc.iceConnectionState;
      const connState = pc.connectionState;
      if (
        iceState === "failed" ||
        iceState === "closed" ||
        connState === "failed" ||
        connState === "closed"
      ) {
        const tornDownNonce = peer.sessionNonce;
        this.clearIceDisconnectTimer(peer);
        this.teardownPeer(peerId, true);
        if (!this.disposed) {
          this.recordNonByeDisconnectedPeer(peerId, tornDownNonce);
          void this.rotateSessionNonceAndRefreshBye(this.connectEpoch);
        }
        return;
      }
      if (iceState === "connected" || iceState === "completed") {
        this.clearIceDisconnectTimer(peer);
        return;
      }
      if (iceState === "disconnected" && peer.iceDisconnectTimer === null) {
        const timer = setTimeout(() => {
          this.activeTimers.delete(timer);
          peer.iceDisconnectTimer = null;
          if (this.disposed || this.peers.get(peerId) !== peer) {
            return;
          }
          if (
            peer.pc.iceConnectionState === "disconnected" ||
            peer.pc.iceConnectionState === "failed" ||
            peer.pc.iceConnectionState === "closed"
          ) {
            this.teardownPeer(peerId, true);
            if (!this.disposed && this.status === "connected") {
              const epoch = this.connectEpoch;
              void this.rotateSessionNonceAndRefreshBye(epoch).then(() => {
                if (!this.disposed && this.status === "connected" && this.connectEpoch === epoch) {
                  this.sendPresence(peerId);
                }
              });
            }
          }
        }, this.iceDisconnectGraceMs);
        peer.iceDisconnectTimer = timer;
        this.activeTimers.add(timer);
      }
    };

    pc.oniceconnectionstatechange = handleDisconnectState;
    pc.onconnectionstatechange = handleDisconnectState;
  }

  private attachDataChannel(peer: PeerEntry, dc: RTCDataChannelLike): void {
    peer.dc = dc;

    const handleOpen = () => {
      if (this.disposed || this.peers.get(peer.peerId) !== peer) {
        return;
      }
      this.clearHandshakeTimer(peer);
      if (!peer.connected) {
        peer.connected = true;
        this.events.onPeerConnected?.(peer.peerId);
      }
    };

    dc.onopen = handleOpen;
    if ("bufferedAmountLowThreshold" in dc) {
      try {
        dc.bufferedAmountLowThreshold = DC_BUFFERED_LOW_WATER_BYTES;
      } catch {
        // Ignore on test doubles / read-only properties
      }
    }
    dc.onbufferedamountlow = () => {
      if (this.disposed || this.peers.get(peer.peerId) !== peer) {
        return;
      }
      this.flushPendingFrames(peer);
    };
    dc.onclose = () => {
      if (this.peers.get(peer.peerId) === peer) {
        const tornDownNonce = peer.sessionNonce;
        this.teardownPeer(peer.peerId, true);
        if (!this.disposed) {
          this.recordNonByeDisconnectedPeer(peer.peerId, tornDownNonce);
          void this.rotateSessionNonceAndRefreshBye(this.connectEpoch);
        }
      }
    };
    dc.onerror = () => {
      if (this.peers.get(peer.peerId) === peer) {
        this.emitError(`RTCDataChannel error on peer ${peer.peerId}`);
      }
    };
    dc.onmessage = (ev: MessageEvent) => {
      if (this.disposed || this.peers.get(peer.peerId) !== peer) {
        return;
      }
      this.handleIncomingRaw(peer, ev.data);
    };

    if (dc.readyState === "open") {
      handleOpen();
    }
  }

  private recordNonByeDisconnectedPeer(peerId: string, sessionNonce: string | null): void {
    if (
      !this.nonByeDisconnectedPeers.has(peerId) &&
      this.nonByeDisconnectedPeers.size >= MAX_PINNED_PEER_KEYS
    ) {
      const oldest = this.nonByeDisconnectedPeers.keys().next().value;
      if (oldest !== undefined) {
        this.nonByeDisconnectedPeers.delete(oldest);
      }
    }
    this.nonByeDisconnectedPeers.set(peerId, sessionNonce);
  }

  private teardownPeer(peerId: string, notifyDisconnect: boolean): void {
    const peer = this.peers.get(peerId);
    if (!peer) {
      return;
    }
    if (peer.sessionNonce !== null) {
      this.revokeSessionNonce(peerId, peer.sessionNonce);
    }
    this.peers.delete(peerId);
    this.clearHandshakeTimer(peer);
    this.clearIceDisconnectTimer(peer);
    if (!this.earlyIceCandidates.has(peerId)) {
      this.pinnedPeerKeys.delete(peerId);
    }
    this.peerSessionNonces.delete(peerId);

    const wasConnected = peer.connected;
    peer.connected = false;
    peer.chunkBuffers.clear();
    peer.chunkBytesInFlight = 0;
    peer.pendingSendFrames.length = 0;
    peer.pendingSendBytes = 0;
    peer.pendingIceCandidates.length = 0;
    peer.pendingLocalIce.length = 0;

    if (peer.dc) {
      this.safeCloseChannel(peer.dc);
      peer.dc = null;
    }
    this.safeClosePc(peer.pc);

    if (notifyDisconnect && wasConnected) {
      this.events.onPeerDisconnected?.(peerId);
    }
  }

  private safeCloseChannel(dc: RTCDataChannelLike): void {
    dc.onopen = null;
    dc.onclose = null;
    dc.onerror = null;
    dc.onmessage = null;
    dc.onbufferedamountlow = null;
    try {
      dc.close();
    } catch {
      // Ignore close errors
    }
  }

  private safeClosePc(pc: RTCPeerConnectionLike): void {
    pc.onicecandidate = null;
    pc.oniceconnectionstatechange = null;
    pc.onconnectionstatechange = null;
    pc.onicegatheringstatechange = null;
    pc.ondatachannel = null;
    try {
      pc.close();
    } catch {
      // Ignore close errors
    }
  }

  private encodeOutgoingFrames(payload: unknown): string[] | null {
    let serialized: string;
    try {
      const encoded = JSON.stringify(payload);
      if (typeof encoded !== "string") {
        this.emitError("Outgoing P2P payload could not be serialized to JSON");
        return null;
      }
      serialized = encoded;
    } catch (err) {
      this.emitError(`Failed to serialize outgoing P2P payload: ${String(err)}`);
      return null;
    }

    if (
      serialized.length > MAX_P2P_MESSAGE_BYTES ||
      utf8ByteLength(serialized) > MAX_P2P_MESSAGE_BYTES
    ) {
      this.emitError(`Outgoing P2P message exceeds MAX_P2P_MESSAGE_BYTES (${MAX_P2P_MESSAGE_BYTES})`);
      return null;
    }

    if (serialized.length <= CHUNK_PAYLOAD_CHARS && !isInternalFrameCandidate(payload)) {
      return [serialized];
    }

    const id = `${++this.nextChunkId}`;
    const total = Math.ceil(serialized.length / CHUNK_PAYLOAD_CHARS);
    if (total > MAX_CHUNKS_PER_MESSAGE) {
      this.emitError("Outgoing P2P message exceeds maximum chunk count");
      return null;
    }

    const frames: string[] = new Array<string>(total);
    for (let idx = 0; idx < total; idx += 1) {
      const start = idx * CHUNK_PAYLOAD_CHARS;
      const chunk: ChunkFrame = {
        __rvChunk: true,
        id,
        idx,
        total,
        data: serialized.slice(start, start + CHUNK_PAYLOAD_CHARS)
      };
      frames[idx] = JSON.stringify(chunk);
    }
    return frames;
  }

  private sendFramesToPeer(peer: PeerEntry, frames: readonly string[]): boolean {
    const dc = peer.dc;
    if (!dc || dc.readyState !== "open") {
      return false;
    }
    let addedBytes = 0;
    for (let i = 0; i < frames.length; i += 1) {
      const frame = frames[i];
      if (frame !== undefined) {
        addedBytes += frame.length;
      }
    }
    if (
      peer.pendingSendFrames.length + frames.length > DC_MAX_PENDING_FRAMES ||
      peer.pendingSendBytes + addedBytes > DC_MAX_PENDING_BYTES
    ) {
      this.emitError(`P2P send queue overflow for ${peer.peerId}; dropping queued message`);
      return false;
    }
    for (let i = 0; i < frames.length; i += 1) {
      const frame = frames[i];
      if (frame !== undefined) {
        peer.pendingSendFrames.push(frame);
        peer.pendingSendBytes += frame.length;
      }
    }
    return this.flushPendingFrames(peer);
  }

  private flushPendingFrames(peer: PeerEntry): boolean {
    const dc = peer.dc;
    if (!dc || dc.readyState !== "open") {
      return false;
    }
    try {
      while (peer.pendingSendFrames.length > 0) {
        const buffered = typeof dc.bufferedAmount === "number" ? dc.bufferedAmount : 0;
        if (buffered > DC_BUFFERED_HIGH_WATER_BYTES) {
          return true;
        }
        const nextFrame = peer.pendingSendFrames[0]!;
        dc.send(nextFrame);
        peer.pendingSendFrames.shift();
        peer.pendingSendBytes = Math.max(0, peer.pendingSendBytes - nextFrame.length);
      }
      return true;
    } catch (err) {
      peer.pendingSendFrames.length = 0;
      peer.pendingSendBytes = 0;
      this.emitError(`Failed to send P2P frame to ${peer.peerId}: ${String(err)}`);
      return false;
    }
  }

  private handleIncomingRaw(peer: PeerEntry, rawData: unknown): void {
    if (typeof rawData !== "string") {
      this.emitError(`Ignoring non-string P2P frame from ${peer.peerId}`);
      return;
    }

    if (
      rawData.length > MAX_P2P_MESSAGE_BYTES ||
      utf8ByteLength(rawData) > MAX_P2P_MESSAGE_BYTES
    ) {
      this.emitError(`Rejected oversized P2P frame from ${peer.peerId}`);
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawData);
    } catch {
      this.emitError(`Rejected malformed JSON P2P frame from ${peer.peerId}`);
      return;
    }

    if (hasForbiddenKeys(parsed)) {
      this.emitError(`Rejected P2P frame with forbidden keys or excessive depth from ${peer.peerId}`);
      return;
    }

    if (isRecord(parsed) && parsed.__rvCtrl === "BYE") {
      this.revokeSessionNonce(peer.peerId, peer.sessionNonce);
      if (Array.isArray(parsed.revokedNonces)) {
        const limit = Math.min(parsed.revokedNonces.length, MAX_PEERS_PER_ROOM);
        for (let i = 0; i < limit; i += 1) {
          const n = parsed.revokedNonces[i];
          if (typeof n === "string" && SESSION_NONCE_RE.test(n)) {
            this.revokeSessionNonce(peer.peerId, n);
          }
        }
      }
      this.teardownPeer(peer.peerId, true);
      return;
    }

    if (isChunkEnvelopeCandidate(parsed)) {
      this.handleIncomingChunk(peer, parsed as Record<string, unknown>);
      return;
    }

    this.events.onMessage?.(peer.peerId, parsed);
  }

  private handleIncomingChunk(peer: PeerEntry, frame: Record<string, unknown>): void {
    const id = frame.id;
    const idx = frame.idx;
    const total = frame.total;
    const data = frame.data;

    if (
      typeof id !== "string" ||
      id.length === 0 ||
      id.length > 64 ||
      typeof idx !== "number" ||
      !Number.isInteger(idx) ||
      idx < 0 ||
      typeof total !== "number" ||
      !Number.isInteger(total) ||
      total < 1 ||
      total > MAX_CHUNKS_PER_MESSAGE ||
      idx >= total ||
      typeof data !== "string"
    ) {
      this.emitError(`Rejected malformed chunk frame from ${peer.peerId}`);
      return;
    }

    const now = Date.now();
    this.pruneExpiredChunks(peer, now);

    let assembly = peer.chunkBuffers.get(id);
    if (!assembly) {
      if (peer.chunkBuffers.size >= MAX_INFLIGHT_CHUNKS_PER_PEER) {
        this.emitError(`Too many in-flight chunked messages from ${peer.peerId}`);
        return;
      }
      assembly = {
        total,
        parts: new Array<string | undefined>(total),
        receivedCount: 0,
        totalBytes: 0,
        createdAtMs: now
      };
      peer.chunkBuffers.set(id, assembly);
    } else if (assembly.total !== total) {
      this.dropChunkAssembly(peer, id, assembly);
      this.emitError(`Inconsistent chunk total for stream ${id} from ${peer.peerId}`);
      return;
    }

    if (assembly.parts[idx] !== undefined) {
      return;
    }

    const chunkBytes = utf8ByteLength(data);
    if (
      assembly.totalBytes + chunkBytes > MAX_P2P_MESSAGE_BYTES ||
      peer.chunkBytesInFlight + chunkBytes > MAX_P2P_MESSAGE_BYTES * 2
    ) {
      this.dropChunkAssembly(peer, id, assembly);
      this.emitError(`Rejected chunked message exceeding MAX_P2P_MESSAGE_BYTES from ${peer.peerId}`);
      return;
    }

    assembly.parts[idx] = data;
    assembly.receivedCount += 1;
    assembly.totalBytes += chunkBytes;
    peer.chunkBytesInFlight += chunkBytes;

    if (assembly.receivedCount === assembly.total) {
      this.dropChunkAssembly(peer, id, assembly);
      const fullSerialized = assembly.parts.join("");
      if (utf8ByteLength(fullSerialized) > MAX_P2P_MESSAGE_BYTES) {
        this.emitError(`Reassembled message exceeded MAX_P2P_MESSAGE_BYTES from ${peer.peerId}`);
        return;
      }
      let payload: unknown;
      try {
        payload = JSON.parse(fullSerialized);
      } catch {
        this.emitError(`Rejected malformed reassembled JSON from ${peer.peerId}`);
        return;
      }
      if (hasForbiddenKeys(payload)) {
        this.emitError(
          `Rejected reassembled P2P payload with forbidden keys or excessive depth from ${peer.peerId}`
        );
        return;
      }
      this.events.onMessage?.(peer.peerId, payload);
    }
  }

  private pruneExpiredChunks(peer: PeerEntry, nowMs: number): void {
    for (const [id, assembly] of peer.chunkBuffers) {
      if (nowMs - assembly.createdAtMs > CHUNK_REASSEMBLY_TTL_MS) {
        this.dropChunkAssembly(peer, id, assembly);
      }
    }
  }

  private dropChunkAssembly(peer: PeerEntry, id: string, assembly: ChunkAssembly): void {
    peer.chunkBuffers.delete(id);
    peer.chunkBytesInFlight = Math.max(0, peer.chunkBytesInFlight - assembly.totalBytes);
  }

  private waitForIceGatheringComplete(pc: RTCPeerConnectionLike): Promise<void> {
    if (pc.iceGatheringState === "complete") {
      return Promise.resolve();
    }

    return new Promise<void>((resolve) => {
      let settled = false;
      const prevGatheringHandler = pc.onicegatheringstatechange;
      const prevCandidateHandler = pc.onicecandidate;

      const finish = () => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(timer);
        this.activeTimers.delete(timer);
        this.pendingGatherResolvers.delete(finish);
        pc.onicegatheringstatechange = prevGatheringHandler;
        pc.onicecandidate = prevCandidateHandler;
        resolve();
      };

      const timer = setTimeout(finish, this.manualIceGatherTimeoutMs);
      this.activeTimers.add(timer);
      this.pendingGatherResolvers.add(finish);

      pc.onicegatheringstatechange = (ev: Event) => {
        prevGatheringHandler?.call(pc, ev);
        if (pc.iceGatheringState === "complete") {
          finish();
        }
      };

      pc.onicecandidate = (ev: RTCPeerConnectionIceEvent) => {
        prevCandidateHandler?.call(pc, ev);
        if (ev.candidate === null) {
          finish();
        }
      };
    });
  }

  private attachUnloadListeners(): void {
    if (typeof window === "undefined" || typeof window.addEventListener !== "function") {
      return;
    }
    this.detachUnloadListeners();
    this.unloadHandler = () => {
      this.disconnect();
    };
    window.addEventListener("pagehide", this.unloadHandler);
    window.addEventListener("beforeunload", this.unloadHandler);
  }

  private detachUnloadListeners(): void {
    if (
      !this.unloadHandler ||
      typeof window === "undefined" ||
      typeof window.removeEventListener !== "function"
    ) {
      return;
    }
    window.removeEventListener("pagehide", this.unloadHandler);
    window.removeEventListener("beforeunload", this.unloadHandler);
    this.unloadHandler = null;
  }
}
