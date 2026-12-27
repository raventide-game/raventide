export const MAX_SIGNAL_FRAME_BYTES = 64 * 1024;
export const MAX_PEERS_PER_ROOM = 16;
export const RATE_WINDOW_MS = 10_000;
export const RATE_MAX_MESSAGES = 500;

const ALLOWED_ORIGINS = new Set<string>(["https://raventi.de"]);
const LOOPBACK_HOSTS = new Set<string>(["localhost", "127.0.0.1", "[::1]"]);
const ROOM_PATH_RE = /^\/([A-Z0-9_-]{1,32})$/;
const PEER_ID_RE = /^[\x21-\x7e]{1,64}$/;
const FORBIDDEN_PEER_IDS = new Set<string>(["__proto__", "constructor", "prototype"]);
const SIGNAL_KINDS = new Set<string>(["PRESENCE", "OFFER", "ANSWER", "ICE", "BYE"]);
const textEncoder = new TextEncoder();

export interface FrameRejection {
  readonly closeCode: 1003 | 1008 | 1009;
  readonly reason: string;
}

export function isAllowedOrigin(origin: string | null): boolean {
  if (origin === null || ALLOWED_ORIGINS.has(origin)) {
    return true;
  }
  try {
    const url = new URL(origin);
    return (
      (url.protocol === "http:" || url.protocol === "https:") && LOOPBACK_HOSTS.has(url.hostname)
    );
  } catch {
    return false;
  }
}

export function parseRoomPath(pathname: string): string | null {
  const match = ROOM_PATH_RE.exec(pathname);
  return match ? (match[1] ?? null) : null;
}

function isValidPeerId(value: unknown): value is string {
  return typeof value === "string" && PEER_ID_RE.test(value) && !FORBIDDEN_PEER_IDS.has(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function reject(closeCode: FrameRejection["closeCode"], reason: string): FrameRejection {
  return { closeCode, reason };
}

export type ValidatedSignalFrame =
  | { readonly ok: true; readonly from: string; readonly to?: string }
  | { readonly ok: false; readonly rejection: FrameRejection };

export function validateSignalFrame(
  data: unknown,
  roomId: string,
  boundPeerId?: string,
  otherBoundPeerIds?: Iterable<string | undefined>
): ValidatedSignalFrame {
  if (typeof data !== "string") {
    return { ok: false, rejection: reject(1003, "Only text frames are accepted") };
  }
  if (
    data.length > MAX_SIGNAL_FRAME_BYTES ||
    textEncoder.encode(data).byteLength > MAX_SIGNAL_FRAME_BYTES
  ) {
    return { ok: false, rejection: reject(1009, "Frame exceeds the size limit") };
  }
  let envelope: unknown;
  try {
    envelope = JSON.parse(data);
  } catch {
    return { ok: false, rejection: reject(1008, "Frame is not valid JSON") };
  }
  if (!isRecord(envelope)) {
    return { ok: false, rejection: reject(1008, "Envelope must be a JSON object") };
  }
  if (envelope.roomId !== roomId) {
    return { ok: false, rejection: reject(1008, "Envelope roomId does not match the room") };
  }
  if (typeof envelope.kind !== "string" || !SIGNAL_KINDS.has(envelope.kind)) {
    return { ok: false, rejection: reject(1008, "Envelope kind is unknown") };
  }
  if (!isValidPeerId(envelope.from)) {
    return { ok: false, rejection: reject(1008, "Envelope from is invalid") };
  }
  if (envelope.to !== undefined && !isValidPeerId(envelope.to)) {
    return { ok: false, rejection: reject(1008, "Envelope to is invalid") };
  }
  if (boundPeerId !== undefined && boundPeerId !== envelope.from) {
    return { ok: false, rejection: reject(1008, "Peer identity mismatch") };
  }
  if (boundPeerId === undefined && otherBoundPeerIds) {
    for (const existing of otherBoundPeerIds) {
      if (existing === envelope.from) {
        return { ok: false, rejection: reject(1008, "Peer ID already connected") };
      }
    }
  }
  return {
    ok: true,
    from: envelope.from,
    ...(envelope.to !== undefined ? { to: envelope.to } : {})
  };
}

export function checkSignalFrame(data: unknown, roomId: string): FrameRejection | null {
  const result = validateSignalFrame(data, roomId);
  return result.ok ? null : result.rejection;
}

export interface RateState {
  readonly windowStart: number;
  readonly count: number;
}

export function consumeRateBudget(
  state: RateState | undefined,
  now: number,
  options: { readonly windowMs?: number; readonly maxMessages?: number } = {}
): { readonly allowed: boolean; readonly state: RateState } {
  const windowMs = options.windowMs ?? RATE_WINDOW_MS;
  const maxMessages = options.maxMessages ?? RATE_MAX_MESSAGES;
  const expired = state === undefined || now - state.windowStart >= windowMs;
  const current = expired ? { windowStart: now, count: 0 } : state;
  const count = current.count + 1;
  return { allowed: count <= maxMessages, state: { windowStart: current.windowStart, count } };
}

export function createRateLimiter(
  options: { readonly windowMs?: number; readonly maxMessages?: number; readonly now?: () => number } = {}
): () => boolean {
  const now = options.now ?? Date.now;
  let state: RateState | undefined;
  return () => {
    const result = consumeRateBudget(state, now(), options);
    state = result.state;
    return result.allowed;
  };
}
