import { canonicalStringify, sha256Hex } from "../hash.js";
import type { HexMap } from "../maps/grid.js";
import type { MapDefinition } from "../maps/schema.js";
import type {
  BotPersonality,
  FactionId,
  GameCommand,
  GameState,
  IBotPlanner,
  TurnResult
} from "../state/types.js";

export const MAX_MP_PLAYERS = 16;
export const MIN_MP_PLAYERS = 2;
export const MP_PROTOCOL_VERSION = 5 as const;

export const MAX_PEER_ID_LENGTH = 64;
export const MAX_ROOM_ID_LENGTH = 64;
export const MAX_PLAYER_NAME_LENGTH = 64;
export const MIN_COMMIT_NONCE_LENGTH = 16;
export const MAX_COMMIT_NONCE_LENGTH = 128;
export const MAX_COMMANDS_PER_REVEAL = 512;
export const MAX_VIOLATION_HISTORY = 128;
export const GENESIS_HASH = "0".repeat(64);

const HEX_64_RE = /^[0-9a-f]{64}$/;
const FORBIDDEN_KEYS = new Set<string>(["__proto__", "constructor", "prototype"]);
const CHAIN_ENTRY_ALLOWED_KEYS = new Set<string>([
  "turn",
  "prevHash",
  "commitsHash",
  "stateHash",
  "chainHash"
]);

export type PeerId = string;
export type SlotController = "HUMAN" | "BOT";
export type PeerConnectionState = "CONNECTED" | "DISCONNECTED";
export type TurnSyncPhase = "LOBBY" | "PLANNING" | "REVEALING" | "DESYNCED";

export interface PeerSlot {
  readonly slot: number;
  readonly factionId: FactionId;
  readonly factionName: string;
  readonly controller: SlotController;
  readonly peerId: PeerId | null;
  readonly originalPeerId: PeerId | null;
  readonly connectionState: PeerConnectionState;
  readonly botPersonality: BotPersonality | null;
  readonly evictedAtTurn?: number | null;
}

export interface TurnHashChainEntry {
  readonly turn: number;
  readonly prevHash: string;
  readonly commitsHash: string;
  readonly stateHash: string;
  readonly chainHash: string;
}

export interface TurnHashChainVerification {
  readonly valid: boolean;
  readonly error?: string;
}

export interface LobbyHelloMessage {
  readonly protocolVersion: typeof MP_PROTOCOL_VERSION;
  readonly roomId: string;
  readonly type: "LOBBY_HELLO";
  readonly peerId: PeerId;
  readonly playerName: string;
  readonly joinedOrder?: number;
}

export interface LobbyStartMessage {
  readonly protocolVersion: typeof MP_PROTOCOL_VERSION;
  readonly roomId: string;
  readonly type: "LOBBY_START";
  readonly seed: number;
  readonly mapId: string;
  readonly mapDefinition?: MapDefinition;
  readonly slots: readonly PeerSlot[];
  readonly initialStateHash: string;
  readonly fogOfWar?: boolean;
}

export interface TurnCommitMessage {
  readonly protocolVersion: typeof MP_PROTOCOL_VERSION;
  readonly roomId: string;
  readonly type: "TURN_COMMIT";
  readonly turn: number;
  readonly peerId: PeerId;
  readonly factionId: FactionId;
  readonly commitHash: string;
}

export interface TurnRevealMessage {
  readonly protocolVersion: typeof MP_PROTOCOL_VERSION;
  readonly roomId: string;
  readonly type: "TURN_REVEAL";
  readonly turn: number;
  readonly peerId: PeerId;
  readonly factionId: FactionId;
  readonly commands: readonly GameCommand[];
  readonly nonce: string;
}

export interface StateHashAckMessage {
  readonly protocolVersion: typeof MP_PROTOCOL_VERSION;
  readonly roomId: string;
  readonly type: "STATE_HASH_ACK";
  readonly turn: number;
  readonly peerId: PeerId;
  readonly stateHash: string;
  readonly chainHash: string;
  readonly slotsHash: string;
}

export interface VoteBotTakeoverMessage {
  readonly protocolVersion: typeof MP_PROTOCOL_VERSION;
  readonly roomId: string;
  readonly type: "VOTE_BOT_TAKEOVER";
  readonly turn: number;
  readonly targetFactionId: FactionId;
  readonly voterPeerId: PeerId;
}

export interface ReconnectRequestMessage {
  readonly protocolVersion: typeof MP_PROTOCOL_VERSION;
  readonly roomId: string;
  readonly type: "RECONNECT_REQUEST";
  readonly peerId: PeerId;
  readonly factionId: FactionId;
  readonly lastTurn: number;
  readonly lastChainHash: string;
}

export interface SnapshotSyncMessage {
  readonly protocolVersion: typeof MP_PROTOCOL_VERSION;
  readonly roomId: string;
  readonly type: "SNAPSHOT_SYNC";
  readonly fromCoordinatorId: PeerId;
  readonly targetPeerId: PeerId;
  readonly state: GameState;
  readonly mapDefinition?: MapDefinition;
  readonly slots: readonly PeerSlot[];
  readonly turnHashChain: readonly TurnHashChainEntry[];
  readonly pendingBotTakeoverVotes: Readonly<Record<FactionId, readonly PeerId[]>>;
  readonly pendingCommits?: Readonly<Record<FactionId, string>>;
  readonly pendingReveals?: readonly TurnRevealMessage[];
}

export type P2PWireMessage =
  | LobbyHelloMessage
  | LobbyStartMessage
  | TurnCommitMessage
  | TurnRevealMessage
  | StateHashAckMessage
  | VoteBotTakeoverMessage
  | ReconnectRequestMessage
  | SnapshotSyncMessage;

export type P2PSecurityViolationCode =
  | "UNKNOWN_PEER"
  | "SPOOFED_SENDER"
  | "WRONG_FACTION"
  | "CONFLICTING_COMMIT"
  | "REVEAL_HASH_MISMATCH"
  | "UNAUTHORIZED_COMMAND"
  | "INVALID_MESSAGE"
  | "DESYNC_DETECTED"
  | "INVALID_SNAPSHOT"
  | "STALE_TURN";

export interface P2PSecurityViolation {
  readonly code: P2PSecurityViolationCode;
  readonly fromPeerId: PeerId;
  readonly detail: string;
  readonly turn: number;
}

export interface P2PDesyncInfo {
  readonly turn: number;
  readonly localStateHash: string;
  readonly remoteStateHash: string;
  readonly localChainHash: string;
  readonly remoteChainHash: string;
  readonly peerId: PeerId;
}

export interface P2PStepResult {
  readonly outbound: readonly P2PWireMessage[];
  readonly turnResolved?: TurnResult;
  readonly violation?: P2PSecurityViolation;
  readonly migratedCoordinator?: PeerId | null;
  readonly snapshotApplied?: boolean;
}

export interface P2PSessionSnapshot {
  readonly roomId: string;
  readonly localPeerId: PeerId;
  readonly localFactionId: FactionId;
  readonly phase: TurnSyncPhase;
  readonly coordinatorPeerId: PeerId | null;
  readonly turn: number;
  readonly slots: readonly PeerSlot[];
  readonly committedFactions: readonly FactionId[];
  readonly revealedFactions: readonly FactionId[];
  readonly ackedPeers: readonly PeerId[];
  readonly turnHashChain: readonly TurnHashChainEntry[];
  readonly botTakeoverVotes: Readonly<Record<FactionId, readonly PeerId[]>>;
  readonly desyncInfo: P2PDesyncInfo | null;
  readonly violations: readonly P2PSecurityViolation[];
  readonly state: GameState;
  readonly stateHash: string;
  readonly mapDefinition?: MapDefinition;
}

export interface P2PTurnSyncSessionConfig {
  readonly roomId: string;
  readonly localPeerId: PeerId;
  readonly mapDefinition?: MapDefinition;
  readonly hexMap?: HexMap;
  readonly slots: readonly PeerSlot[];
  readonly initialState: GameState;
  readonly turnHashChain?: readonly TurnHashChainEntry[];
  readonly planner?: IBotPlanner;
}

export function computeChainEntryHash(
  turn: number,
  prevHash: string,
  commitsHash: string,
  stateHash: string
): string {
  return sha256Hex(
    canonicalStringify({
      v: MP_PROTOCOL_VERSION,
      turn,
      prevHash,
      commitsHash,
      stateHash
    })
  );
}

export function verifyTurnHashChain(
  chain: readonly TurnHashChainEntry[],
  expectedFinalStateHash?: string,
  expectedFinalTurn?: number
): TurnHashChainVerification {
  if (!Array.isArray(chain) || chain.length === 0) {
    return { valid: false, error: "Turn hash chain must be a non-empty array" };
  }

  let prevEntry: TurnHashChainEntry | null = null;
  for (let i = 0; i < chain.length; i++) {
    const raw: unknown = chain[i];
    if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
      return { valid: false, error: `Chain entry[${i}] must be a plain object` };
    }
    const proto = Object.getPrototypeOf(raw) as unknown;
    if (proto !== Object.prototype && proto !== null) {
      return { valid: false, error: `Chain entry[${i}] must be a plain object` };
    }
    for (const key of FORBIDDEN_KEYS) {
      if (Object.prototype.hasOwnProperty.call(raw, key)) {
        return { valid: false, error: `Chain entry[${i}] contains forbidden key "${key}"` };
      }
    }
    const ownKeys = Object.keys(raw);
    if (ownKeys.length !== CHAIN_ENTRY_ALLOWED_KEYS.size) {
      return { valid: false, error: `Chain entry[${i}] has unexpected keys` };
    }
    for (const key of ownKeys) {
      if (!CHAIN_ENTRY_ALLOWED_KEYS.has(key)) {
        return { valid: false, error: `Chain entry[${i}] contains unknown key "${key}"` };
      }
    }

    const entry = raw as Record<string, unknown>;
    if (typeof entry.turn !== "number" || !Number.isSafeInteger(entry.turn) || entry.turn < 1) {
      return { valid: false, error: `Chain entry[${i}] has invalid turn ${String(entry.turn)}` };
    }
    if (typeof entry.prevHash !== "string" || !HEX_64_RE.test(entry.prevHash)) {
      return { valid: false, error: `Chain entry[${i}] has invalid prevHash` };
    }
    if (typeof entry.commitsHash !== "string" || !HEX_64_RE.test(entry.commitsHash)) {
      return { valid: false, error: `Chain entry[${i}] has invalid commitsHash` };
    }
    if (typeof entry.stateHash !== "string" || !HEX_64_RE.test(entry.stateHash)) {
      return { valid: false, error: `Chain entry[${i}] has invalid stateHash` };
    }
    if (typeof entry.chainHash !== "string" || !HEX_64_RE.test(entry.chainHash)) {
      return { valid: false, error: `Chain entry[${i}] has invalid chainHash` };
    }

    if (i === 0) {
      if (entry.turn !== 1) {
        return { valid: false, error: `Genesis entry must have turn === 1, got ${entry.turn}` };
      }
      if (entry.prevHash !== GENESIS_HASH) {
        return { valid: false, error: "Genesis entry prevHash must be 64 zero hex chars" };
      }
      if (entry.commitsHash !== GENESIS_HASH) {
        return { valid: false, error: "Genesis entry commitsHash must be 64 zero hex chars" };
      }
    } else {
      if (entry.turn !== prevEntry!.turn + 1) {
        return {
          valid: false,
          error: `Chain entry[${i}] turn ${entry.turn} is not contiguous after ${prevEntry!.turn}`
        };
      }
      if (entry.prevHash !== prevEntry!.chainHash) {
        return {
          valid: false,
          error: `Chain entry[${i}] prevHash does not match previous entry chainHash`
        };
      }
    }

    const expectedChainHash = computeChainEntryHash(
      entry.turn,
      entry.prevHash,
      entry.commitsHash,
      entry.stateHash
    );
    if (entry.chainHash !== expectedChainHash) {
      return {
        valid: false,
        error: `Chain entry[${i}] chainHash mismatch at turn ${entry.turn}`
      };
    }

    prevEntry = entry as unknown as TurnHashChainEntry;
  }

  const last = prevEntry!;
  if (expectedFinalTurn !== undefined && last.turn !== expectedFinalTurn) {
    return {
      valid: false,
      error: `Final chain turn ${last.turn} does not match expected turn ${expectedFinalTurn}`
    };
  }
  if (expectedFinalStateHash !== undefined && last.stateHash !== expectedFinalStateHash) {
    return {
      valid: false,
      error: "Final chain stateHash does not match expected stateHash"
    };
  }

  return { valid: true };
}
