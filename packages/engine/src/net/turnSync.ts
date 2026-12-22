import { TsBotPlanner } from "../ai/botPlanner.js";
import { canonicalStringify, computeStateHash, sha256Hex } from "../hash.js";
import { HexMap } from "../maps/grid.js";
import { getBuiltinMap, parseMapJson, serializeMapJson } from "../maps/registry.js";
import { MAP_SCHEMA_VERSION, type MapDefinition } from "../maps/schema.js";
import { validateMap } from "../maps/validator.js";
import { applyTurnBatch, createInitialState } from "../state/reducer.js";
import {
  BOT_PERSONALITIES,
  type BotPersonality,
  type FactionId,
  type GameCommand,
  type GameState,
  type IBotPlanner,
  type TurnResult
} from "../state/types.js";
import { isValidGameState } from "../storage/saveCodec.js";
import {
  computeChainEntryHash,
  GENESIS_HASH,
  MAX_COMMANDS_PER_REVEAL,
  MAX_MP_PLAYERS,
  MAX_PEER_ID_LENGTH,
  MAX_PLAYER_NAME_LENGTH,
  MAX_ROOM_ID_LENGTH,
  MAX_VIOLATION_HISTORY,
  MIN_COMMIT_NONCE_LENGTH,
  MIN_MP_PLAYERS,
  MAX_COMMIT_NONCE_LENGTH,
  MP_PROTOCOL_VERSION,
  verifyTurnHashChain,
  type LobbyStartMessage,
  type P2PDesyncInfo,
  type P2PSecurityViolation,
  type P2PSecurityViolationCode,
  type P2PSessionSnapshot,
  type P2PStepResult,
  type P2PTurnSyncSessionConfig,
  type P2PWireMessage,
  type PeerId,
  type PeerSlot,
  type ReconnectRequestMessage,
  type SnapshotSyncMessage,
  type StateHashAckMessage,
  type TurnCommitMessage,
  type TurnHashChainEntry,
  type TurnRevealMessage,
  type TurnSyncPhase,
  type VoteBotTakeoverMessage
} from "./types.js";

export { verifyTurnHashChain } from "./types.js";

const SAFE_ASCII_ID_RE = /^[\x21-\x7e]{1,64}$/;
const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/;
const HEX_64_RE = /^[0-9a-f]{64}$/;
const FORBIDDEN_KEYS = new Set<string>(["__proto__", "constructor", "prototype"]);
const VALID_BOT_PERSONALITY_SET = new Set<string>(BOT_PERSONALITIES);
const MAX_WIRE_JSON_DEPTH = 32;
const MP_ALLOWED_RECORD_DEED_DELTA = 5;
const MAX_AHEAD_ACKS_PER_PEER = 8;
const MAX_PENDING_RESYNC_TURNS_PER_PEER = 4;

const PEER_SLOT_KEYS = new Set<string>([
  "slot",
  "factionId",
  "factionName",
  "controller",
  "peerId",
  "originalPeerId",
  "connectionState",
  "botPersonality",
  "evictedAtTurn"
]);

const COORD_KEYS = new Set<string>(["q", "r"]);

const GAME_COMMAND_ALLOWED_KEYS: Readonly<Record<string, ReadonlySet<string>>> = {
  NOOP: new Set(["type", "factionId"]),
  RECORD_DEED: new Set(["type", "factionId", "renownDelta"]),
  MOVE_WARBAND: new Set(["type", "factionId", "warbandId", "path"]),
  START_CONSTRUCTION: new Set(["type", "factionId", "settlementId", "action", "buildingKind"]),
  CANCEL_CONSTRUCTION: new Set(["type", "factionId", "settlementId"]),
  START_SIEGE: new Set(["type", "factionId", "warbandId", "settlementId"]),
  SET_SIEGE_RATIONS: new Set(["type", "factionId", "settlementId", "policy"]),
  BUILD_SIEGE_EQUIPMENT: new Set(["type", "factionId", "siegeId", "equipment"]),
  LIFT_SIEGE: new Set(["type", "factionId", "siegeId"]),
  RESOLVE_SIEGE_ASSAULT: new Set(["type", "factionId", "siegeId", "result", "isSallyOut"]),
  APPLY_WARBAND_BATTLE: new Set([
    "type",
    "factionId",
    "attackerWarbandId",
    "defenderWarbandId",
    "result"
  ]),
  UNLOCK_TRADITION: new Set(["type", "factionId", "nodeId"]),
  UNLOCK_SCIENCE: new Set(["type", "factionId", "nodeId"]),
  SET_WARBAND_DRILL: new Set(["type", "factionId", "warbandId", "enabled"]),
  PILLAGE_SETTLEMENT: new Set(["type", "factionId", "warbandId", "settlementId"]),
  SET_CULT_FOCUS: new Set(["type", "factionId", "cult"]),
  CHOOSE_FAITH_PATH: new Set(["type", "factionId", "faithPath"]),
  RESOLVE_DILEMMA: new Set(["type", "factionId", "instanceId", "optionId"]),
  PROPOSE_TREATY: new Set(["type", "factionId", "targetFactionId", "treaty"]),
  RESPOND_TREATY: new Set(["type", "factionId", "proposalId", "accept"]),
  DECLARE_WAR: new Set(["type", "factionId", "targetFactionId"]),
  BREAK_TREATY: new Set(["type", "factionId", "targetFactionId", "treaty"]),
  EXECUTE_COVERT_OP: new Set([
    "type",
    "factionId",
    "targetFactionId",
    "targetSettlementId",
    "mission",
    "thirdFactionId"
  ])
};

const WIRE_MESSAGE_ALLOWED_KEYS: Readonly<Record<string, ReadonlySet<string>>> = {
  LOBBY_HELLO: new Set([
    "protocolVersion",
    "roomId",
    "type",
    "peerId",
    "playerName",
    "joinedOrder"
  ]),
  LOBBY_START: new Set([
    "protocolVersion",
    "roomId",
    "type",
    "seed",
    "mapId",
    "mapDefinition",
    "slots",
    "initialStateHash"
  ]),
  TURN_COMMIT: new Set([
    "protocolVersion",
    "roomId",
    "type",
    "turn",
    "peerId",
    "factionId",
    "commitHash"
  ]),
  TURN_REVEAL: new Set([
    "protocolVersion",
    "roomId",
    "type",
    "turn",
    "peerId",
    "factionId",
    "commands",
    "nonce"
  ]),
  STATE_HASH_ACK: new Set([
    "protocolVersion",
    "roomId",
    "type",
    "turn",
    "peerId",
    "stateHash",
    "chainHash",
    "slotsHash"
  ]),
  VOTE_BOT_TAKEOVER: new Set([
    "protocolVersion",
    "roomId",
    "type",
    "turn",
    "targetFactionId",
    "voterPeerId"
  ]),
  RECONNECT_REQUEST: new Set([
    "protocolVersion",
    "roomId",
    "type",
    "peerId",
    "factionId",
    "lastTurn",
    "lastChainHash"
  ]),
  SNAPSHOT_SYNC: new Set([
    "protocolVersion",
    "roomId",
    "type",
    "fromCoordinatorId",
    "targetPeerId",
    "state",
    "mapDefinition",
    "slots",
    "turnHashChain",
    "pendingBotTakeoverVotes",
    "pendingCommits",
    "pendingReveals"
  ])
};

function compareCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value) as unknown;
  return proto === Object.prototype || proto === null;
}

function hasOnlyAllowedKeys(obj: Record<string, unknown>, allowed: ReadonlySet<string>): boolean {
  for (const key of Object.keys(obj)) {
    if (!allowed.has(key)) return false;
  }
  return true;
}

function hasForbiddenKeys(value: unknown, maxDepth = MAX_WIRE_JSON_DEPTH): boolean {
  if (value === null || typeof value !== "object") {
    return false;
  }
  const stack: Array<{ readonly node: unknown; readonly depth: number }> = [
    { node: value, depth: 0 }
  ];
  while (stack.length > 0) {
    const current = stack.pop()!;
    const node = current.node;
    if (node === null || typeof node !== "object") {
      continue;
    }
    if (current.depth > maxDepth) {
      return true;
    }
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) {
        const child = node[i];
        if (child !== null && typeof child === "object") {
          if (current.depth + 1 > maxDepth) return true;
          stack.push({ node: child, depth: current.depth + 1 });
        }
      }
    } else {
      for (const key of FORBIDDEN_KEYS) {
        if (Object.prototype.hasOwnProperty.call(node, key)) {
          return true;
        }
      }
      const rec = node as Record<string, unknown>;
      for (const key of Object.keys(rec)) {
        const child = rec[key];
        if (child !== null && typeof child === "object") {
          if (current.depth + 1 > maxDepth) return true;
          stack.push({ node: child, depth: current.depth + 1 });
        }
      }
    }
  }
  return false;
}

function isSafeInt(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value);
}

function isValidHex64(value: unknown): value is string {
  return typeof value === "string" && HEX_64_RE.test(value);
}

function isSafeString(value: unknown, maxLen: number): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= maxLen &&
    !CONTROL_CHAR_RE.test(value) &&
    !FORBIDDEN_KEYS.has(value)
  );
}

export function isValidPeerId(value: unknown): value is PeerId {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= MAX_PEER_ID_LENGTH &&
    SAFE_ASCII_ID_RE.test(value) &&
    !FORBIDDEN_KEYS.has(value)
  );
}

export function isValidRoomId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= MAX_ROOM_ID_LENGTH &&
    SAFE_ASCII_ID_RE.test(value) &&
    !FORBIDDEN_KEYS.has(value)
  );
}

function isValidNonce(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length >= MIN_COMMIT_NONCE_LENGTH &&
    value.length <= MAX_COMMIT_NONCE_LENGTH &&
    !CONTROL_CHAR_RE.test(value)
  );
}

export function electLowestPeerId(peerIds: Iterable<PeerId>): PeerId | null {
  let lowest: PeerId | null = null;
  for (const peerId of peerIds) {
    if (!isValidPeerId(peerId)) continue;
    if (lowest === null || compareCodeUnits(peerId, lowest) < 0) {
      lowest = peerId;
    }
  }
  return lowest;
}

export function electCoordinator(
  slots: readonly PeerSlot[],
  connectedPeerIds?: ReadonlySet<PeerId>
): PeerId | null {
  let lowest: PeerId | null = null;
  for (const slot of slots) {
    if (
      slot.controller !== "HUMAN" ||
      slot.connectionState !== "CONNECTED" ||
      slot.peerId === null
    ) {
      continue;
    }
    if (connectedPeerIds && !connectedPeerIds.has(slot.peerId)) {
      continue;
    }
    if (lowest === null || compareCodeUnits(slot.peerId, lowest) < 0) {
      lowest = slot.peerId;
    }
  }
  return lowest;
}

export function electCoordinatorExcluding(
  slots: readonly PeerSlot[],
  excludedPeerId: PeerId
): PeerId | null {
  let lowest: PeerId | null = null;
  for (const slot of slots) {
    if (
      slot.controller !== "HUMAN" ||
      slot.connectionState !== "CONNECTED" ||
      slot.peerId === null ||
      slot.peerId === excludedPeerId
    ) {
      continue;
    }
    if (lowest === null || compareCodeUnits(slot.peerId, lowest) < 0) {
      lowest = slot.peerId;
    }
  }
  return lowest;
}

export function computeTurnCommitHash(
  roomId: string,
  turn: number,
  peerId: PeerId,
  factionId: FactionId,
  commands: readonly GameCommand[],
  nonce: string
): string {
  return sha256Hex(
    canonicalStringify({
      v: MP_PROTOCOL_VERSION,
      roomId,
      turn,
      peerId,
      factionId,
      commands,
      nonce
    })
  );
}

export function computeCommitsRootHash(
  commits: ReadonlyArray<{ readonly factionId: FactionId; readonly commitHash: string }>
): string {
  const sorted = [...commits]
    .sort((a, b) => compareCodeUnits(a.factionId, b.factionId))
    .map((c) => ({ factionId: c.factionId, commitHash: c.commitHash }));
  return sha256Hex(
    canonicalStringify({
      v: MP_PROTOCOL_VERSION,
      commits: sorted
    })
  );
}

export function computeSlotsHash(slots: readonly PeerSlot[]): string {
  const canonical = [...slots]
    .sort((a, b) => a.slot - b.slot)
    .map((s) => ({
      slot: s.slot,
      factionId: s.factionId,
      controller: s.controller,
      peerId: s.peerId,
      originalPeerId: s.originalPeerId,
      botPersonality: s.botPersonality,
      evictedAtTurn: s.evictedAtTurn ?? null
    }));
  return sha256Hex(canonicalStringify(canonical));
}

export function createGenesisHashChainEntry(
  initialState: GameState,
  precomputedStateHash?: string
): TurnHashChainEntry {
  if (initialState.turn !== 1) {
    throw new Error(`Genesis hash chain entry requires turn === 1, got ${initialState.turn}`);
  }
  const stateHash = precomputedStateHash ?? computeStateHash(initialState);
  const chainHash = computeChainEntryHash(1, GENESIS_HASH, GENESIS_HASH, stateHash);
  return {
    turn: 1,
    prevHash: GENESIS_HASH,
    commitsHash: GENESIS_HASH,
    stateHash,
    chainHash
  };
}

export function appendTurnHashChainEntry(
  chain: readonly TurnHashChainEntry[],
  nextState: GameState,
  commitsHash: string,
  precomputedStateHash?: string
): TurnHashChainEntry {
  if (chain.length === 0) {
    throw new Error("Cannot append to an empty turn hash chain");
  }
  if (!isValidHex64(commitsHash)) {
    throw new Error("commitsHash must be a valid 64-character lowercase hex SHA-256 digest");
  }
  const prev = chain[chain.length - 1]!;
  if (nextState.turn !== prev.turn + 1) {
    throw new Error(
      `Expected nextState.turn === ${prev.turn + 1}, got ${nextState.turn}`
    );
  }
  const stateHash = precomputedStateHash ?? computeStateHash(nextState);
  const chainHash = computeChainEntryHash(nextState.turn, prev.chainHash, commitsHash, stateHash);
  return {
    turn: nextState.turn,
    prevHash: prev.chainHash,
    commitsHash,
    stateHash,
    chainHash
  };
}

function isValidPeerSlot(raw: unknown): raw is PeerSlot {
  if (!isPlainObject(raw) || hasForbiddenKeys(raw)) return false;
  if (!hasOnlyAllowedKeys(raw, PEER_SLOT_KEYS)) return false;
  if (!isSafeInt(raw.slot) || raw.slot < 0 || raw.slot >= MAX_MP_PLAYERS) return false;
  if (!isSafeString(raw.factionId, 64)) return false;
  if (!isSafeString(raw.factionName, 96)) return false;
  if (raw.controller !== "HUMAN" && raw.controller !== "BOT") return false;
  if (raw.connectionState !== "CONNECTED" && raw.connectionState !== "DISCONNECTED") return false;

  if (raw.peerId !== null && !isValidPeerId(raw.peerId)) return false;
  if (raw.originalPeerId !== null && !isValidPeerId(raw.originalPeerId)) return false;
  if (raw.controller === "HUMAN") {
    if (raw.peerId === null) return false;
    if (raw.originalPeerId !== raw.peerId) return false;
    if (raw.botPersonality !== null) return false;
  } else {
    if (raw.peerId !== null) return false;
    if (raw.connectionState !== "DISCONNECTED") return false;
    if (raw.botPersonality === null) return false;
    if (
      raw.originalPeerId !== null &&
      raw.botPersonality !== BOT_PERSONALITIES[raw.slot % BOT_PERSONALITIES.length]
    ) {
      return false;
    }
  }

  if (raw.botPersonality !== null) {
    if (typeof raw.botPersonality !== "string" || !VALID_BOT_PERSONALITY_SET.has(raw.botPersonality)) {
      return false;
    }
  }
  if (raw.evictedAtTurn !== undefined && raw.evictedAtTurn !== null) {
    if (!isSafeInt(raw.evictedAtTurn) || raw.evictedAtTurn < 1) return false;
  }
  return true;
}

function validatePeerSlotsArray(raw: unknown): raw is readonly PeerSlot[] {
  if (!Array.isArray(raw)) return false;
  if (raw.length < MIN_MP_PLAYERS || raw.length > MAX_MP_PLAYERS) return false;

  const seenSlots = new Set<number>();
  const seenFactions = new Set<string>();
  const seenPeers = new Set<string>();
  const seenOriginalPeers = new Set<string>();

  for (const entry of raw) {
    if (!isValidPeerSlot(entry)) return false;
    if (entry.slot >= raw.length || seenSlots.has(entry.slot)) return false;
    seenSlots.add(entry.slot);
    if (seenFactions.has(entry.factionId)) return false;
    seenFactions.add(entry.factionId);
    if (entry.peerId !== null) {
      if (seenPeers.has(entry.peerId)) return false;
      seenPeers.add(entry.peerId);
    }
    if (entry.originalPeerId !== null) {
      if (seenOriginalPeers.has(entry.originalPeerId)) return false;
      seenOriginalPeers.add(entry.originalPeerId);
    }
  }
  return true;
}

function validateInitialLobbySlots(raw: unknown): raw is readonly PeerSlot[] {
  if (!validatePeerSlotsArray(raw)) return false;
  let humanCount = 0;
  for (const entry of raw) {
    if (entry.evictedAtTurn !== undefined && entry.evictedAtTurn !== null) return false;
    if (entry.controller === "HUMAN") {
      if (entry.connectionState !== "CONNECTED") return false;
      humanCount++;
    } else {
      if (entry.peerId !== null) return false;
      if (entry.originalPeerId !== null) return false;
      if (entry.connectionState !== "DISCONNECTED") return false;
      const expectedPersonality = BOT_PERSONALITIES[entry.slot % BOT_PERSONALITIES.length]!;
      if (entry.botPersonality !== expectedPersonality) return false;
    }
  }
  return humanCount >= MIN_MP_PLAYERS;
}

function isValidCoord(value: unknown): boolean {
  return (
    isPlainObject(value) &&
    hasOnlyAllowedKeys(value, COORD_KEYS) &&
    isSafeInt(value.q) &&
    isSafeInt(value.r)
  );
}

function isValidGameCommand(raw: unknown): raw is GameCommand {
  if (!isPlainObject(raw) || hasForbiddenKeys(raw)) return false;
  if (typeof raw.type !== "string" || !isSafeString(raw.factionId, 64)) return false;
  const allowedKeys = Object.hasOwn(GAME_COMMAND_ALLOWED_KEYS, raw.type)
    ? GAME_COMMAND_ALLOWED_KEYS[raw.type]
    : undefined;
  if (!allowedKeys || !hasOnlyAllowedKeys(raw, allowedKeys)) return false;

  switch (raw.type) {
    case "NOOP":
      return true;
    case "RECORD_DEED":
      return isSafeInt(raw.renownDelta);
    case "MOVE_WARBAND":
      return (
        isSafeString(raw.warbandId, 128) &&
        Array.isArray(raw.path) &&
        raw.path.length >= 2 &&
        raw.path.length <= 128 &&
        raw.path.every(isValidCoord)
      );
    case "START_CONSTRUCTION":
      return (
        isSafeString(raw.settlementId, 128) &&
        (raw.action === "UPGRADE_HALL" ||
          raw.action === "BUILD" ||
          raw.action === "UPGRADE_BUILDING") &&
        (raw.buildingKind === undefined || isSafeString(raw.buildingKind, 64))
      );
    case "CANCEL_CONSTRUCTION":
      return isSafeString(raw.settlementId, 128);
    case "START_SIEGE":
      return isSafeString(raw.warbandId, 128) && isSafeString(raw.settlementId, 128);
    case "SET_SIEGE_RATIONS":
      return isSafeString(raw.settlementId, 128) && isSafeString(raw.policy, 64);
    case "BUILD_SIEGE_EQUIPMENT":
      return isSafeString(raw.siegeId, 128) && isSafeString(raw.equipment, 64);
    case "LIFT_SIEGE":
      return isSafeString(raw.siegeId, 128);
    case "RESOLVE_SIEGE_ASSAULT":
      return (
        isSafeString(raw.siegeId, 128) &&
        isPlainObject(raw.result) &&
        (raw.isSallyOut === undefined || typeof raw.isSallyOut === "boolean")
      );
    case "APPLY_WARBAND_BATTLE":
      return (
        isSafeString(raw.attackerWarbandId, 128) &&
        isSafeString(raw.defenderWarbandId, 128) &&
        isPlainObject(raw.result)
      );
    case "UNLOCK_TRADITION":
    case "UNLOCK_SCIENCE":
      return isSafeString(raw.nodeId, 64);
    case "SET_WARBAND_DRILL":
      return isSafeString(raw.warbandId, 128) && typeof raw.enabled === "boolean";
    case "PILLAGE_SETTLEMENT":
      return isSafeString(raw.warbandId, 128) && isSafeString(raw.settlementId, 128);
    case "SET_CULT_FOCUS":
      return isSafeString(raw.cult, 64);
    case "CHOOSE_FAITH_PATH":
      return isSafeString(raw.faithPath, 64);
    case "RESOLVE_DILEMMA":
      return isSafeString(raw.instanceId, 128) && isSafeString(raw.optionId, 64);
    case "PROPOSE_TREATY":
      return isSafeString(raw.targetFactionId, 64) && isSafeString(raw.treaty, 64);
    case "RESPOND_TREATY":
      return isSafeString(raw.proposalId, 128) && typeof raw.accept === "boolean";
    case "DECLARE_WAR":
      return isSafeString(raw.targetFactionId, 64);
    case "BREAK_TREATY":
      return isSafeString(raw.targetFactionId, 64) && isSafeString(raw.treaty, 64);
    case "EXECUTE_COVERT_OP":
      return (
        isSafeString(raw.targetFactionId, 64) &&
        isSafeString(raw.targetSettlementId, 128) &&
        isSafeString(raw.mission, 64) &&
        (raw.thirdFactionId === undefined || isSafeString(raw.thirdFactionId, 64))
      );
    default:
      return false;
  }
}

function validateMpRevealCommands(
  commands: readonly GameCommand[],
  expectedFactionId: FactionId
): string | null {
  let recordDeedCount = 0;
  for (const cmd of commands) {
    if (cmd.factionId !== expectedFactionId) {
      return `Command targets faction '${cmd.factionId}' instead of '${expectedFactionId}'`;
    }
    if (cmd.type === "APPLY_WARBAND_BATTLE" || cmd.type === "RESOLVE_SIEGE_ASSAULT") {
      return `Client-authored battle command '${cmd.type}' is not allowed in MP TURN_REVEAL`;
    }
    if (cmd.type === "RECORD_DEED") {
      if (cmd.renownDelta !== MP_ALLOWED_RECORD_DEED_DELTA) {
        return `RECORD_DEED renownDelta must be ${MP_ALLOWED_RECORD_DEED_DELTA} in MP, got ${cmd.renownDelta}`;
      }
      recordDeedCount += 1;
      if (recordDeedCount > 1) {
        return `At most 1 RECORD_DEED command per faction per turn is allowed in MP`;
      }
    }
  }
  return null;
}

function isValidPendingVotesRecord(raw: unknown): raw is Readonly<Record<FactionId, readonly PeerId[]>> {
  if (!isPlainObject(raw)) return false;
  const entries = Object.entries(raw);
  if (entries.length > MAX_MP_PLAYERS) return false;
  for (const [factionId, voters] of entries) {
    if (!isSafeString(factionId, 64)) return false;
    if (!Array.isArray(voters) || voters.length > MAX_MP_PLAYERS) return false;
    const seen = new Set<string>();
    for (const v of voters) {
      if (!isValidPeerId(v) || seen.has(v)) return false;
      seen.add(v);
    }
  }
  return true;
}

function isValidPendingCommitsRecord(raw: unknown): raw is Readonly<Record<FactionId, string>> {
  if (!isPlainObject(raw)) return false;
  const entries = Object.entries(raw);
  if (entries.length > MAX_MP_PLAYERS) return false;
  for (const [factionId, commitHash] of entries) {
    if (!isSafeString(factionId, 64)) return false;
    if (!isValidHex64(commitHash)) return false;
  }
  return true;
}

function isValidPendingRevealsArray(
  raw: unknown,
  expectedRoomId: string
): raw is readonly TurnRevealMessage[] {
  if (!Array.isArray(raw) || raw.length > MAX_MP_PLAYERS) return false;
  const seenFactions = new Set<string>();
  for (const entry of raw) {
    const validated = validateWireMessage(entry);
    if (!validated || validated.type !== "TURN_REVEAL") return false;
    if (validated.roomId !== expectedRoomId) return false;
    if (seenFactions.has(validated.factionId)) return false;
    seenFactions.add(validated.factionId);
  }
  return true;
}

export function validateWireMessage(raw: unknown): P2PWireMessage | null {
  if (!isPlainObject(raw) || hasForbiddenKeys(raw)) {
    return null;
  }
  if (raw.protocolVersion !== MP_PROTOCOL_VERSION) {
    return null;
  }
  if (!isValidRoomId(raw.roomId)) {
    return null;
  }
  if (typeof raw.type !== "string") {
    return null;
  }
  const allowedMsgKeys = Object.hasOwn(WIRE_MESSAGE_ALLOWED_KEYS, raw.type)
    ? WIRE_MESSAGE_ALLOWED_KEYS[raw.type]
    : undefined;
  if (!allowedMsgKeys || !hasOnlyAllowedKeys(raw, allowedMsgKeys)) {
    return null;
  }

  switch (raw.type) {
    case "LOBBY_HELLO": {
      if (!isValidPeerId(raw.peerId)) return null;
      if (!isSafeString(raw.playerName, MAX_PLAYER_NAME_LENGTH)) return null;
      if (raw.joinedOrder !== undefined && (!isSafeInt(raw.joinedOrder) || raw.joinedOrder < 0)) {
        return null;
      }
      return raw as unknown as P2PWireMessage;
    }
    case "LOBBY_START": {
      if (!isSafeInt(raw.seed) || raw.seed < 0 || raw.seed > 0xffffffff) return null;
      if (!isSafeString(raw.mapId, 128)) return null;
      if (!validateInitialLobbySlots(raw.slots)) return null;
      if (!isValidHex64(raw.initialStateHash)) return null;
      if (raw.mapDefinition !== undefined) {
        const mapVal = validateMap(raw.mapDefinition);
        if (!mapVal.valid) return null;
      }
      return raw as unknown as P2PWireMessage;
    }
    case "TURN_COMMIT": {
      if (!isSafeInt(raw.turn) || raw.turn < 1) return null;
      if (!isValidPeerId(raw.peerId)) return null;
      if (!isSafeString(raw.factionId, 64)) return null;
      if (!isValidHex64(raw.commitHash)) return null;
      return raw as unknown as P2PWireMessage;
    }
    case "TURN_REVEAL": {
      if (!isSafeInt(raw.turn) || raw.turn < 1) return null;
      if (!isValidPeerId(raw.peerId)) return null;
      if (!isSafeString(raw.factionId, 64)) return null;
      if (!isValidNonce(raw.nonce)) return null;
      if (
        !Array.isArray(raw.commands) ||
        raw.commands.length > MAX_COMMANDS_PER_REVEAL ||
        !raw.commands.every(isValidGameCommand)
      ) {
        return null;
      }
      return raw as unknown as P2PWireMessage;
    }
    case "STATE_HASH_ACK": {
      if (!isSafeInt(raw.turn) || raw.turn < 1) return null;
      if (!isValidPeerId(raw.peerId)) return null;
      if (!isValidHex64(raw.stateHash)) return null;
      if (!isValidHex64(raw.chainHash)) return null;
      if (!isValidHex64(raw.slotsHash)) return null;
      return raw as unknown as P2PWireMessage;
    }
    case "VOTE_BOT_TAKEOVER": {
      if (!isSafeInt(raw.turn) || raw.turn < 1) return null;
      if (!isSafeString(raw.targetFactionId, 64)) return null;
      if (!isValidPeerId(raw.voterPeerId)) return null;
      return raw as unknown as P2PWireMessage;
    }
    case "RECONNECT_REQUEST": {
      if (!isValidPeerId(raw.peerId)) return null;
      if (!isSafeString(raw.factionId, 64)) return null;
      if (!isSafeInt(raw.lastTurn) || raw.lastTurn < 1) return null;
      if (!isValidHex64(raw.lastChainHash)) return null;
      return raw as unknown as P2PWireMessage;
    }
    case "SNAPSHOT_SYNC": {
      if (!isValidPeerId(raw.fromCoordinatorId)) return null;
      if (!isValidPeerId(raw.targetPeerId)) return null;
      if (!isPlainObject(raw.state)) return null;
      if (!validatePeerSlotsArray(raw.slots)) return null;
      if (
        !Array.isArray(raw.turnHashChain) ||
        raw.turnHashChain.length === 0 ||
        !raw.turnHashChain.every(isPlainObject)
      ) {
        return null;
      }
      if (!isValidPendingVotesRecord(raw.pendingBotTakeoverVotes)) return null;
      if (raw.mapDefinition !== undefined && !isPlainObject(raw.mapDefinition)) return null;
      if (raw.pendingCommits !== undefined && !isValidPendingCommitsRecord(raw.pendingCommits)) {
        return null;
      }
      if (
        raw.pendingReveals !== undefined &&
        !isValidPendingRevealsArray(raw.pendingReveals, raw.roomId)
      ) {
        return null;
      }
      return raw as unknown as P2PWireMessage;
    }
    default:
      return null;
  }
}

function slotsToNewGameFactions(slots: readonly PeerSlot[]): readonly {
  readonly id: FactionId;
  readonly name: string;
  readonly isHuman: boolean;
  readonly botPersonality?: BotPersonality;
}[] {
  return slots.map((s) =>
    s.controller === "BOT" && s.botPersonality !== null
      ? {
          id: s.factionId,
          name: s.factionName,
          isHuman: false,
          botPersonality: s.botPersonality
        }
      : {
          id: s.factionId,
          name: s.factionName,
          isHuman: s.controller === "HUMAN"
        }
  );
}

function buildStepResult(
  outbound: readonly P2PWireMessage[],
  turnResolved?: TurnResult,
  migratedCoordinator?: PeerId | null,
  violation?: P2PSecurityViolation,
  snapshotApplied?: boolean
): P2PStepResult {
  const result: {
    outbound: readonly P2PWireMessage[];
    turnResolved?: TurnResult;
    migratedCoordinator?: PeerId | null;
    violation?: P2PSecurityViolation;
    snapshotApplied?: boolean;
  } = { outbound };
  if (turnResolved !== undefined) {
    result.turnResolved = turnResolved;
  }
  if (migratedCoordinator !== undefined) {
    result.migratedCoordinator = migratedCoordinator;
  }
  if (violation !== undefined) {
    result.violation = violation;
  }
  if (snapshotApplied !== undefined) {
    result.snapshotApplied = snapshotApplied;
  }
  return result;
}

export function buildLobbyStartMessage(params: {
  readonly roomId: string;
  readonly seed: number;
  readonly mapId: string;
  readonly mapDefinition?: MapDefinition;
  readonly slots: readonly PeerSlot[];
  readonly startYear?: number;
}): {
  readonly message: LobbyStartMessage;
  readonly initialState: GameState;
  readonly initialStateHash: string;
  readonly hexMap: HexMap;
  readonly mapDefinition?: MapDefinition;
} {
  if (!isValidRoomId(params.roomId)) {
    throw new Error(`Invalid roomId: ${params.roomId}`);
  }
  if (!isSafeInt(params.seed) || params.seed < 0 || params.seed > 0xffffffff) {
    throw new RangeError(`seed must be a uint32 integer, got ${params.seed}`);
  }
  if (!validateInitialLobbySlots(params.slots)) {
    throw new Error("Invalid peer slots for LOBBY_START");
  }

  let sanitizedMapDef: MapDefinition | undefined;
  let effectiveMapDef: MapDefinition;
  let hexMap: HexMap;
  if (params.mapDefinition !== undefined) {
    sanitizedMapDef = parseMapJson(canonicalStringify(params.mapDefinition));
    if (sanitizedMapDef.id !== params.mapId) {
      throw new Error(
        `mapDefinition.id '${sanitizedMapDef.id}' does not match mapId '${params.mapId}'`
      );
    }
    effectiveMapDef = sanitizedMapDef;
    hexMap = HexMap.fromDefinition(sanitizedMapDef);
  } else {
    const builtin = getBuiltinMap(params.mapId);
    if (!builtin) {
      throw new Error(`Unknown built-in mapId '${params.mapId}' and no mapDefinition provided`);
    }
    effectiveMapDef = builtin;
    hexMap = HexMap.fromDefinition(builtin);
  }

  const maxSupportedSlots = Math.min(effectiveMapDef.maxPlayers, effectiveMapDef.starts.length);
  if (params.slots.length > maxSupportedSlots) {
    throw new Error(
      `Too many slots (${params.slots.length}) for map '${effectiveMapDef.id}' (max ${maxSupportedSlots})`
    );
  }

  const initialState = createInitialState(
    {
      seed: params.seed,
      mapId: params.mapId,
      ...(params.startYear !== undefined ? { startYear: params.startYear } : {}),
      factions: slotsToNewGameFactions(params.slots)
    },
    hexMap
  );
  const initialStateHash = computeStateHash(initialState);

  const message: LobbyStartMessage =
    sanitizedMapDef !== undefined
      ? {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: params.roomId,
          type: "LOBBY_START",
          seed: params.seed >>> 0,
          mapId: params.mapId,
          mapDefinition: sanitizedMapDef,
          slots: params.slots.map((s) => ({ ...s })),
          initialStateHash
        }
      : {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: params.roomId,
          type: "LOBBY_START",
          seed: params.seed >>> 0,
          mapId: params.mapId,
          slots: params.slots.map((s) => ({ ...s })),
          initialStateHash
        };

  return sanitizedMapDef !== undefined
    ? {
        message,
        initialState,
        initialStateHash,
        hexMap,
        mapDefinition: sanitizedMapDef
      }
    : {
        message,
        initialState,
        initialStateHash,
        hexMap
      };
}

export function verifyAndConstructLobbyStart(
  message: LobbyStartMessage
):
  | {
      readonly valid: true;
      readonly initialState: GameState;
      readonly initialStateHash: string;
      readonly hexMap: HexMap;
      readonly mapDefinition?: MapDefinition;
    }
  | { readonly valid: false; readonly error: string } {
  const validated = validateWireMessage(message);
  if (!validated || validated.type !== "LOBBY_START" || !validateInitialLobbySlots(validated.slots)) {
    return { valid: false, error: "Invalid LOBBY_START wire message" };
  }

  let sanitizedMapDef: MapDefinition | undefined;
  let effectiveMapDef: MapDefinition;
  let hexMap: HexMap;
  if (validated.mapDefinition !== undefined) {
    try {
      sanitizedMapDef = parseMapJson(canonicalStringify(validated.mapDefinition));
    } catch (err) {
      return {
        valid: false,
        error: `Invalid mapDefinition in LOBBY_START: ${err instanceof Error ? err.message : String(err)}`
      };
    }
    if (sanitizedMapDef.id !== validated.mapId) {
      return {
        valid: false,
        error: `mapDefinition.id '${sanitizedMapDef.id}' does not match mapId '${validated.mapId}'`
      };
    }
    effectiveMapDef = sanitizedMapDef;
    hexMap = HexMap.fromDefinition(sanitizedMapDef);
  } else {
    const builtin = getBuiltinMap(validated.mapId);
    if (!builtin) {
      return {
        valid: false,
        error: `Unknown built-in map '${validated.mapId}' in LOBBY_START`
      };
    }
    effectiveMapDef = builtin;
    hexMap = HexMap.fromDefinition(builtin);
  }

  const maxSupportedSlots = Math.min(effectiveMapDef.maxPlayers, effectiveMapDef.starts.length);
  if (validated.slots.length > maxSupportedSlots) {
    return {
      valid: false,
      error: `LOBBY_START slots count (${validated.slots.length}) exceeds map '${effectiveMapDef.id}' capacity (${maxSupportedSlots})`
    };
  }

  const initialState = createInitialState(
    {
      seed: validated.seed,
      mapId: validated.mapId,
      factions: slotsToNewGameFactions(validated.slots)
    },
    hexMap
  );
  const computedHash = computeStateHash(initialState);
  if (computedHash !== validated.initialStateHash) {
    return {
      valid: false,
      error: `LOBBY_START initialStateHash mismatch (expected ${validated.initialStateHash}, computed ${computedHash})`
    };
  }

  return sanitizedMapDef !== undefined
    ? {
        valid: true,
        initialState,
        initialStateHash: computedHash,
        hexMap,
        mapDefinition: sanitizedMapDef
      }
    : {
        valid: true,
        initialState,
        initialStateHash: computedHash,
        hexMap
      };
}

function slotsMatchStateFactions(
  slots: readonly PeerSlot[],
  state: GameState,
  referenceFactions?: GameState["factions"]
): boolean {
  if (slots.length !== state.factions.length) return false;
  const factionById = new Map(state.factions.map((f) => [f.id, f]));
  if (factionById.size !== state.factions.length) return false;
  for (const s of slots) {
    const faction = factionById.get(s.factionId);
    if (!faction) return false;
    if (faction.name !== s.factionName) return false;
    if (s.controller === "HUMAN" || s.originalPeerId !== null) {
      if (faction.isHuman !== true || faction.botPersonality !== null) return false;
    } else {
      if (faction.isHuman !== false || faction.botPersonality !== s.botPersonality) return false;
    }
  }
  if (referenceFactions !== undefined) {
    if (state.factions.length !== referenceFactions.length) return false;
    for (let i = 0; i < referenceFactions.length; i++) {
      const ref = referenceFactions[i]!;
      const inc = state.factions[i]!;
      if (
        inc.id !== ref.id ||
        inc.name !== ref.name ||
        inc.isHuman !== ref.isHuman ||
        inc.botPersonality !== ref.botPersonality
      ) {
        return false;
      }
    }
  }
  return true;
}

interface PendingLocalReveal {
  readonly turn: number;
  readonly commitHash: string;
  readonly commands: readonly GameCommand[];
  readonly nonce: string;
}

interface CommittedTurnEntry {
  readonly peerId: PeerId;
  readonly commitHash: string;
}

interface AdvanceProtocolOutcome {
  readonly turnResolved?: TurnResult;
  readonly violation?: P2PSecurityViolation;
  readonly migratedCoordinator?: PeerId | null;
}

export class P2PTurnSyncSession {
  private readonly roomId: string;
  private readonly localPeerId: PeerId;
  private readonly localFactionId: FactionId;
  private readonly planner: IBotPlanner;

  private readonly mapDefinition: MapDefinition | undefined;
  private readonly hexMap: HexMap;
  private readonly mapFingerprint: string;
  private readonly immutableSeed: number;
  private state: GameState;
  private stateHash: string;
  private slots: PeerSlot[];
  private phase: TurnSyncPhase;
  private coordinatorPeerId: PeerId | null;
  private turnHashChain: TurnHashChainEntry[];
  private desyncInfo: P2PDesyncInfo | null = null;
  private readonly mismatchingAckPeers = new Map<PeerId, P2PDesyncInfo>();
  private readonly violations: P2PSecurityViolation[] = [];
  private awaitingReconnectSync = false;
  private awaitingReconnectRequestTurn: number | null = null;
  private lastSupersededReconnectFromTurn: number | null = null;
  private lastSupersededReconnectCoordinator: PeerId | null = null;
  private lastAppliedSnapshot: {
    readonly turn: number;
    readonly coordinator: PeerId;
    readonly stateHash: string;
    readonly chainHash: string;
    readonly slotsHash: string;
  } | null = null;

  private readonly commitsByFaction = new Map<FactionId, CommittedTurnEntry>();
  private readonly revealsByFaction = new Map<FactionId, readonly GameCommand[]>();
  private readonly verifiedRevealsByFaction = new Map<FactionId, TurnRevealMessage>();
  private lastTurnVerifiedReveals = new Map<FactionId, TurnRevealMessage>();
  private lastTurnNumber = 0;
  private lastResolvedTurnReveals: {
    readonly turn: number;
    readonly reveals: readonly TurnRevealMessage[];
  } | null = null;
  private readonly gossipedReveals = new Set<string>();
  private readonly ackedPeersByTurn = new Map<number, Set<PeerId>>();
  private readonly emittedReconnectMajKeys = new Set<string>();
  private readonly supersededSameTurnSlotsHashes = new Set<string>();
  private readonly aheadAckByPeer = new Map<
    PeerId,
    Map<
      number,
      {
        readonly stateHash: string;
        readonly chainHash: string;
        readonly slotsHash: string;
      }
    >
  >();
  private readonly botTakeoverVotes = new Map<FactionId, Set<PeerId>>();
  private readonly localCurrentTurnTakeoverTargets = new Set<FactionId>();
  private readonly nextTurnCommitBuffer = new Map<PeerId, TurnCommitMessage>();
  private readonly nextTurnAckBuffer = new Map<PeerId, StateHashAckMessage>();
  private readonly nextTurnVoteBuffer = new Map<string, VoteBotTakeoverMessage>();
  private readonly desyncEvictedPeers = new Set<PeerId>();
  private readonly currentTurnEvictedPeers = new Set<PeerId>();
  private readonly prevTurnEvictedPeers = new Set<PeerId>();
  private readonly desyncEvictedConnectedPeers = new Set<PeerId>();
  private readonly currentTurnEvictedConnectedPeers = new Set<PeerId>();
  private readonly prevTurnEvictedConnectedPeers = new Set<PeerId>();
  private readonly connectedEvictedPeers = new Set<PeerId>();
  private readonly pendingResyncCommits = new Map<PeerId, Map<number, TurnCommitMessage>>();
  private readonly pendingResyncReveals = new Map<PeerId, Map<number, TurnRevealMessage>>();
  private readonly pendingUnverifiedRelayedReveals = new Map<
    PeerId,
    Map<PeerId, Map<number, TurnRevealMessage>>
  >();
  private readonly pendingResyncVotes = new Map<
    PeerId,
    Map<number, Map<FactionId, VoteBotTakeoverMessage>>
  >();

  private localPendingReveal: PendingLocalReveal | null = null;
  private localRevealEmitted = false;

  constructor(config: P2PTurnSyncSessionConfig) {
    if (!isValidRoomId(config.roomId)) {
      throw new Error(`Invalid roomId: ${config.roomId}`);
    }
    if (!isValidPeerId(config.localPeerId)) {
      throw new Error(`Invalid localPeerId: ${config.localPeerId}`);
    }
    if (!validatePeerSlotsArray(config.slots)) {
      throw new Error("Invalid slots configuration for P2PTurnSyncSession");
    }
    if (!isValidGameState(config.initialState)) {
      throw new Error("Invalid initialState for P2PTurnSyncSession");
    }
    if (!slotsMatchStateFactions(config.slots, config.initialState)) {
      throw new Error("Peer slots do not match initialState.factions");
    }

    const localSlot = config.slots.find(
      (s) => s.peerId === config.localPeerId || s.originalPeerId === config.localPeerId
    );
    if (!localSlot) {
      throw new Error(`localPeerId '${config.localPeerId}' not found in slots`);
    }

    let resolvedHexMap: HexMap;
    let resolvedMapDef: MapDefinition | undefined = config.mapDefinition;
    if (config.hexMap) {
      resolvedHexMap = config.hexMap;
    } else if (config.mapDefinition) {
      const check = validateMap(config.mapDefinition);
      if (!check.valid) {
        throw new Error(`Invalid mapDefinition: ${check.errors.join("; ")}`);
      }
      resolvedHexMap = HexMap.fromDefinition(config.mapDefinition);
    } else {
      const builtin = getBuiltinMap(config.initialState.mapId);
      if (!builtin) {
        throw new Error(
          `Cannot resolve map '${config.initialState.mapId}': provide mapDefinition or hexMap`
        );
      }
      resolvedMapDef = builtin;
      resolvedHexMap = HexMap.fromDefinition(builtin);
    }

    const initialHash = computeStateHash(config.initialState);
    let chain: TurnHashChainEntry[];
    if (config.turnHashChain !== undefined) {
      const verify = verifyTurnHashChain(
        config.turnHashChain,
        initialHash,
        config.initialState.turn
      );
      if (!verify.valid) {
        throw new Error(`Invalid initial turnHashChain: ${verify.error ?? "verification failed"}`);
      }
      chain = config.turnHashChain.map((e) => ({ ...e }));
    } else {
      chain = [createGenesisHashChainEntry(config.initialState, initialHash)];
    }

    const fingerprintSource: MapDefinition = resolvedMapDef ?? {
      schemaVersion: MAP_SCHEMA_VERSION,
      id: resolvedHexMap.id,
      name: resolvedHexMap.name,
      description: resolvedHexMap.description,
      minPlayers: resolvedHexMap.minPlayers,
      maxPlayers: resolvedHexMap.maxPlayers,
      tiles: resolvedHexMap.tiles,
      starts: resolvedHexMap.starts
    };
    const canonicalMapDef = parseMapJson(serializeMapJson(fingerprintSource));

    this.roomId = config.roomId;
    this.localPeerId = config.localPeerId;
    this.localFactionId = localSlot.factionId;
    this.planner = config.planner ?? new TsBotPlanner();
    this.mapDefinition = resolvedMapDef;
    this.hexMap = resolvedHexMap;
    this.mapFingerprint = sha256Hex(serializeMapJson(canonicalMapDef));
    this.immutableSeed = config.initialState.seed;
    this.state = config.initialState;
    this.stateHash = initialHash;
    this.slots = config.slots.map((s) => ({ ...s }));
    this.turnHashChain = chain;
    this.phase = "PLANNING";
    this.coordinatorPeerId = electCoordinator(this.slots);
  }

  getSnapshot(): P2PSessionSnapshot {
    const votesObj: Record<FactionId, readonly PeerId[]> = {};
    for (const [factionId, voters] of this.botTakeoverVotes.entries()) {
      if (voters.size > 0) {
        votesObj[factionId] = [...voters].sort(compareCodeUnits);
      }
    }

    const ackedSet = this.ackedPeersByTurn.get(this.state.turn);
    const baseSnapshot = {
      roomId: this.roomId,
      localPeerId: this.localPeerId,
      localFactionId: this.localFactionId,
      phase: this.phase,
      coordinatorPeerId: this.coordinatorPeerId,
      turn: this.state.turn,
      slots: this.slots.map((s) => ({ ...s })),
      committedFactions: [...this.commitsByFaction.keys()].sort(compareCodeUnits),
      revealedFactions: [...this.revealsByFaction.keys()].sort(compareCodeUnits),
      ackedPeers: ackedSet ? [...ackedSet].sort(compareCodeUnits) : [],
      turnHashChain: this.turnHashChain.map((e) => ({ ...e })),
      botTakeoverVotes: votesObj,
      desyncInfo: this.desyncInfo,
      violations: [...this.violations],
      state: this.state,
      stateHash: this.stateHash
    };
    return this.mapDefinition !== undefined
      ? { ...baseSnapshot, mapDefinition: this.mapDefinition }
      : baseSnapshot;
  }

  getCurrentTurnMessages(): readonly P2PWireMessage[] {
    if (!this.isLocalActiveHuman()) {
      return [];
    }
    const messages: P2PWireMessage[] = [];
    if (this.state.turn >= 1) {
      const latestEntry = this.turnHashChain[this.turnHashChain.length - 1]!;
      messages.push({
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: this.roomId,
        type: "STATE_HASH_ACK",
        turn: this.state.turn,
        peerId: this.localPeerId,
        stateHash: this.stateHash,
        chainHash: latestEntry.chainHash,
        slotsHash: computeSlotsHash(this.slots)
      });
    }
    if (this.phase !== "DESYNCED") {
      const localCommit = this.commitsByFaction.get(this.localFactionId);
      if (localCommit !== undefined && localCommit.peerId === this.localPeerId) {
        messages.push({
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: this.roomId,
          type: "TURN_COMMIT",
          turn: this.state.turn,
          peerId: this.localPeerId,
          factionId: this.localFactionId,
          commitHash: localCommit.commitHash
        });
      }
      const localReveal = this.verifiedRevealsByFaction.get(this.localFactionId);
      if (
        localReveal !== undefined &&
        localReveal.turn === this.state.turn &&
        localReveal.peerId === this.localPeerId
      ) {
        messages.push({
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: this.roomId,
          type: "TURN_REVEAL",
          turn: localReveal.turn,
          peerId: localReveal.peerId,
          factionId: localReveal.factionId,
          commands: [...localReveal.commands],
          nonce: localReveal.nonce
        });
      }
    }
    const localTakeoverTargets = new Set<FactionId>();
    for (const [targetFactionId, voters] of this.botTakeoverVotes.entries()) {
      if (voters.has(this.localPeerId)) {
        localTakeoverTargets.add(targetFactionId);
      }
    }
    for (const slot of this.slots) {
      if (
        slot.controller === "BOT" &&
        slot.evictedAtTurn === this.state.turn &&
        this.localCurrentTurnTakeoverTargets.has(slot.factionId)
      ) {
        localTakeoverTargets.add(slot.factionId);
      }
    }
    for (const targetFactionId of [...localTakeoverTargets].sort(compareCodeUnits)) {
      messages.push({
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: this.roomId,
        type: "VOTE_BOT_TAKEOVER",
        turn: this.state.turn,
        targetFactionId,
        voterPeerId: this.localPeerId
      });
    }
    return messages;
  }

  submitLocalTurn(commands: readonly GameCommand[], nonce: string): P2PStepResult {
    if (this.phase === "DESYNCED") {
      return this.fail(
        "DESYNC_DETECTED",
        this.localPeerId,
        "Cannot submit turn while session is DESYNCED"
      );
    }

    const localSlot = this.slots.find((s) => s.factionId === this.localFactionId);
    if (
      !localSlot ||
      localSlot.controller !== "HUMAN" ||
      localSlot.peerId !== this.localPeerId ||
      localSlot.connectionState !== "CONNECTED"
    ) {
      return this.fail(
        "UNKNOWN_PEER",
        this.localPeerId,
        "Local peer does not currently control an active connected HUMAN slot"
      );
    }

    if (!isValidNonce(nonce)) {
      return this.fail(
        "INVALID_MESSAGE",
        this.localPeerId,
        `Commit nonce must be ${MIN_COMMIT_NONCE_LENGTH}..${MAX_COMMIT_NONCE_LENGTH} printable characters`
      );
    }

    if (commands.length > MAX_COMMANDS_PER_REVEAL) {
      return this.fail(
        "INVALID_MESSAGE",
        this.localPeerId,
        `Too many commands (${commands.length} > ${MAX_COMMANDS_PER_REVEAL})`
      );
    }

    for (const cmd of commands) {
      if (!isValidGameCommand(cmd)) {
        return this.fail("INVALID_MESSAGE", this.localPeerId, "Malformed command in local turn");
      }
    }
    const mpAuthErr = validateMpRevealCommands(commands, this.localFactionId);
    if (mpAuthErr !== null) {
      return this.fail("UNAUTHORIZED_COMMAND", this.localPeerId, mpAuthErr);
    }

    const turn = this.state.turn;
    const commitHash = computeTurnCommitHash(
      this.roomId,
      turn,
      this.localPeerId,
      this.localFactionId,
      commands,
      nonce
    );

    const existingCommit = this.commitsByFaction.get(this.localFactionId);
    if (existingCommit !== undefined) {
      if (existingCommit.commitHash === commitHash) {
        return { outbound: [] };
      }
      return this.fail(
        "CONFLICTING_COMMIT",
        this.localPeerId,
        `Local peer already committed a different hash for turn ${turn}`
      );
    }

    this.commitsByFaction.set(this.localFactionId, {
      peerId: this.localPeerId,
      commitHash
    });
    this.localPendingReveal = {
      turn,
      commitHash,
      commands: [...commands],
      nonce
    };
    this.localRevealEmitted = false;

    const outbound: P2PWireMessage[] = [
      {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: this.roomId,
        type: "TURN_COMMIT",
        turn,
        peerId: this.localPeerId,
        factionId: this.localFactionId,
        commitHash
      }
    ];

    const outcome = this.advanceProtocolState(outbound);
    return buildStepResult(
      outbound,
      outcome.turnResolved,
      outcome.migratedCoordinator,
      outcome.violation
    );
  }

  handleMessage(authenticatedSenderPeerId: PeerId, rawMessage: unknown): P2PStepResult {
    if (!isValidPeerId(authenticatedSenderPeerId)) {
      return this.fail("INVALID_MESSAGE", String(authenticatedSenderPeerId), "Invalid authenticated sender peerId");
    }

    const msg = validateWireMessage(rawMessage);
    if (!msg) {
      return this.fail("INVALID_MESSAGE", authenticatedSenderPeerId, "Malformed P2P wire message");
    }

    if (msg.roomId !== this.roomId) {
      return this.fail(
        "INVALID_MESSAGE",
        authenticatedSenderPeerId,
        `Message roomId '${msg.roomId}' does not match session roomId '${this.roomId}'`
      );
    }

    switch (msg.type) {
      case "TURN_COMMIT":
        return this.handleTurnCommit(authenticatedSenderPeerId, msg);
      case "TURN_REVEAL":
        return this.handleTurnReveal(authenticatedSenderPeerId, msg);
      case "STATE_HASH_ACK":
        return this.handleStateHashAck(authenticatedSenderPeerId, msg);
      case "VOTE_BOT_TAKEOVER":
        return this.handleVoteBotTakeover(authenticatedSenderPeerId, msg);
      case "RECONNECT_REQUEST":
        return this.handleReconnectRequest(authenticatedSenderPeerId, msg);
      case "SNAPSHOT_SYNC":
        return this.handleSnapshotSync(authenticatedSenderPeerId, msg);
      case "LOBBY_HELLO":
      case "LOBBY_START":
        return this.fail(
          "INVALID_MESSAGE",
          authenticatedSenderPeerId,
          `Unexpected lobby message '${msg.type}' in active game session`
        );
    }
  }

  handlePeerDisconnected(peerId: PeerId): P2PStepResult {
    if (!isValidPeerId(peerId)) {
      return this.fail("INVALID_MESSAGE", String(peerId), "Invalid peerId on disconnect");
    }

    this.desyncEvictedConnectedPeers.delete(peerId);
    this.currentTurnEvictedConnectedPeers.delete(peerId);
    this.prevTurnEvictedConnectedPeers.delete(peerId);
    this.connectedEvictedPeers.delete(peerId);

    const slotIdx = this.slots.findIndex((s) => s.peerId === peerId);
    if (slotIdx === -1) {
      return { outbound: [] };
    }

    const prevCoordinator = this.coordinatorPeerId;
    const prevSlot = this.slots[slotIdx]!;
    if (prevSlot.connectionState !== "DISCONNECTED") {
      this.slots[slotIdx] = {
        ...prevSlot,
        connectionState: "DISCONNECTED"
      };
    }

    this.coordinatorPeerId = electCoordinator(this.slots);
    const migratedCoordinator =
      this.coordinatorPeerId !== prevCoordinator ? this.coordinatorPeerId : undefined;

    return buildStepResult([], undefined, migratedCoordinator);
  }

  voteBotTakeover(targetFactionId: FactionId): P2PStepResult {
    const localSlot = this.slots.find(
      (s) =>
        s.controller === "HUMAN" &&
        s.peerId === this.localPeerId &&
        s.connectionState === "CONNECTED"
    );
    if (!localSlot) {
      return this.fail(
        "UNKNOWN_PEER",
        this.localPeerId,
        "Only connected HUMAN peers can vote for bot takeover"
      );
    }

    const targetSlot = this.slots.find((s) => s.factionId === targetFactionId);
    if (!targetSlot) {
      return this.fail(
        "WRONG_FACTION",
        this.localPeerId,
        `Unknown target faction '${targetFactionId}' for bot takeover vote`
      );
    }
    if (targetSlot.controller !== "HUMAN") {
      return this.fail(
        "INVALID_MESSAGE",
        this.localPeerId,
        `Faction '${targetFactionId}' is not a HUMAN slot`
      );
    }
    if (targetSlot.factionId === this.localFactionId) {
      return this.fail(
        "INVALID_MESSAGE",
        this.localPeerId,
        "Cannot vote for bot takeover on own active faction"
      );
    }

    const voteTurn = this.state.turn;
    const prevCoordinator = this.coordinatorPeerId;
    const wasDesynced = this.phase === "DESYNCED";
    this.localCurrentTurnTakeoverTargets.add(targetFactionId);
    this.recordBotTakeoverVote(targetFactionId, this.localPeerId);
    const evicted = this.tryApplyBotTakeover(targetFactionId);
    const desyncAutoCleared = wasDesynced && this.phase !== "DESYNCED";
    this.coordinatorPeerId = electCoordinator(this.slots);
    const migratedCoordinator =
      this.coordinatorPeerId !== prevCoordinator ? this.coordinatorPeerId : undefined;

    const outbound: P2PWireMessage[] = [
      {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: this.roomId,
        type: "VOTE_BOT_TAKEOVER",
        turn: voteTurn,
        targetFactionId,
        voterPeerId: this.localPeerId
      }
    ];

    if (
      desyncAutoCleared &&
      this.localPendingReveal !== null &&
      this.localPendingReveal.turn === this.state.turn &&
      this.isLocalActiveHuman()
    ) {
      outbound.push({
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: this.roomId,
        type: "TURN_COMMIT",
        turn: this.localPendingReveal.turn,
        peerId: this.localPeerId,
        factionId: this.localFactionId,
        commitHash: this.localPendingReveal.commitHash
      });
    }

    let outcome = this.advanceProtocolState(outbound);
    if (this.phase === "DESYNCED") {
      const desyncOutcome = this.tryResolveVerifiedNextTurnFromDesync(outbound);
      if (desyncOutcome !== null) {
        outcome = desyncOutcome;
      }
    }
    if (evicted && !outcome.turnResolved && this.isLocalActiveHuman() && this.state.turn >= 1) {
      const latestEntry = this.turnHashChain[this.turnHashChain.length - 1]!;
      outbound.push({
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: this.roomId,
        type: "STATE_HASH_ACK",
        turn: this.state.turn,
        peerId: this.localPeerId,
        stateHash: this.stateHash,
        chainHash: latestEntry.chainHash,
        slotsHash: computeSlotsHash(this.slots)
      });
    }
    const finalMigrated =
      outcome.migratedCoordinator !== undefined
        ? outcome.migratedCoordinator
        : migratedCoordinator;
    return buildStepResult(outbound, outcome.turnResolved, finalMigrated, outcome.violation);
  }

  private isDivergentHistoricalAck(
    turn: number,
    stateHash: string,
    chainHash: string
  ): boolean {
    if (!isSafeInt(turn) || turn < 1 || turn >= this.state.turn) {
      return false;
    }
    const localEntry = this.turnHashChain[turn - 1];
    if (!localEntry || localEntry.turn !== turn) {
      return false;
    }
    return stateHash !== localEntry.stateHash || chainHash !== localEntry.chainHash;
  }

  private getPeerDivergentHistoricalAckTurn(peerId: PeerId): number | null {
    const peerAckMap = this.aheadAckByPeer.get(peerId);
    if (!peerAckMap) {
      return null;
    }
    let highestDivergentTurn: number | null = null;
    for (const [turn, entry] of peerAckMap.entries()) {
      if (
        turn < this.state.turn &&
        this.isDivergentHistoricalAck(turn, entry.stateHash, entry.chainHash) &&
        (highestDivergentTurn === null || turn > highestDivergentTurn)
      ) {
        highestDivergentTurn = turn;
      }
    }
    return highestDivergentTurn;
  }

  private getMinResyncTurn(allowCurrentTurnArchive = false, peerId?: PeerId): number {
    const baseMin =
      allowCurrentTurnArchive || this.phase === "DESYNCED"
        ? this.state.turn
        : this.state.turn + 1;
    const highestMajTurn = this.getMajorityAheadTurn();
    if (highestMajTurn !== null) {
      return highestMajTurn < this.state.turn ? Math.min(baseMin, highestMajTurn) : baseMin;
    }
    if (
      peerId !== undefined &&
      (this.phase === "DESYNCED" || this.awaitingReconnectSync || allowCurrentTurnArchive)
    ) {
      const peerDivergentTurn = this.getPeerDivergentHistoricalAckTurn(peerId);
      if (peerDivergentTurn !== null) {
        return Math.min(baseMin, peerDivergentTurn);
      }
    }
    return baseMin;
  }

  getMajorityAheadAttestationForTurn(turn: number): {
    readonly turn: number;
    readonly stateHash: string;
    readonly chainHash: string;
    readonly slotsHash: string;
    readonly coordinatorPeerId: PeerId;
    readonly attestors: readonly PeerId[];
  } | null {
    if (!isSafeInt(turn) || turn < 1) {
      return null;
    }
    if (this.phase === "DESYNCED" || turn > this.state.turn) {
      return this.getMajorityAttestationForTurn(turn);
    }
    if (turn === this.state.turn) {
      const localEntry = this.turnHashChain[this.state.turn - 1];
      if (!localEntry || localEntry.turn !== this.state.turn) {
        return null;
      }
      const sameTurnAtt = this.getMajorityAttestationForTurn(this.state.turn);
      if (
        sameTurnAtt !== null &&
        sameTurnAtt.stateHash === localEntry.stateHash &&
        sameTurnAtt.chainHash === localEntry.chainHash &&
        sameTurnAtt.slotsHash !== computeSlotsHash(this.slots) &&
        !this.supersededSameTurnSlotsHashes.has(sameTurnAtt.slotsHash)
      ) {
        return sameTurnAtt;
      }
    }
    return null;
  }

  private getMajorityAttestationForTurn(turn: number): {
    readonly turn: number;
    readonly stateHash: string;
    readonly chainHash: string;
    readonly slotsHash: string;
    readonly coordinatorPeerId: PeerId;
    readonly attestors: readonly PeerId[];
  } | null {
    if (!isSafeInt(turn) || turn < 1) {
      return null;
    }
    const directTrackedPeers = new Set<PeerId>();
    const connectedRemoteHumanPeers = new Set<PeerId>();
    for (const slot of this.getEligibleRemotePeerSlots()) {
      const peerId = slot.controller === "HUMAN" ? slot.peerId! : slot.originalPeerId!;
      directTrackedPeers.add(peerId);
      if (
        (slot.controller === "HUMAN" && slot.connectionState === "CONNECTED") ||
        (slot.controller === "BOT" &&
          (this.desyncEvictedConnectedPeers.has(peerId) ||
            this.currentTurnEvictedConnectedPeers.has(peerId) ||
            this.prevTurnEvictedConnectedPeers.has(peerId) ||
            this.connectedEvictedPeers.has(peerId)))
      ) {
        connectedRemoteHumanPeers.add(peerId);
      }
    }
    const prevTurnEvictedSlotPeers = this.getPrevTurnEvictedSlotPeers(directTrackedPeers);
    for (const peerId of prevTurnEvictedSlotPeers) {
      if (
        this.connectedEvictedPeers.has(peerId) ||
        this.prevTurnEvictedConnectedPeers.has(peerId)
      ) {
        connectedRemoteHumanPeers.add(peerId);
      }
    }
    if (directTrackedPeers.size === 0 && prevTurnEvictedSlotPeers.size === 0) {
      return null;
    }

    const localSlotsHash = computeSlotsHash(this.slots);
    const groups = new Map<
      string,
      {
        readonly stateHash: string;
        readonly chainHash: string;
        readonly slotsHash: string;
        readonly attestors: PeerId[];
      }
    >();
    for (const [peerId, peerMap] of this.aheadAckByPeer.entries()) {
      const isDirect = directTrackedPeers.has(peerId);
      const isPrevTurnEvictedSlot = !isDirect && prevTurnEvictedSlotPeers.has(peerId);
      if (!isDirect && !isPrevTurnEvictedSlot) continue;
      const entry = peerMap.get(turn);
      if (!entry) continue;
      if (isPrevTurnEvictedSlot && entry.slotsHash === localSlotsHash) {
        continue;
      }
      if (
        turn === this.state.turn &&
        this.phase !== "DESYNCED" &&
        this.supersededSameTurnSlotsHashes.has(entry.slotsHash)
      ) {
        continue;
      }
      if (
        turn < this.state.turn &&
        !this.isDivergentHistoricalAck(turn, entry.stateHash, entry.chainHash)
      ) {
        continue;
      }
      const key = `${entry.stateHash}\0${entry.chainHash}\0${entry.slotsHash}`;
      let group = groups.get(key);
      if (!group) {
        group = {
          stateHash: entry.stateHash,
          chainHash: entry.chainHash,
          slotsHash: entry.slotsHash,
          attestors: []
        };
        groups.set(key, group);
      }
      group.attestors.push(peerId);
    }

    const minDirectAttestors = Math.max(2, Math.floor(directTrackedPeers.size / 2) + 1);
    const minRivalSlotsAttestors = Math.max(
      2,
      Math.floor((directTrackedPeers.size + prevTurnEvictedSlotPeers.size) / 2) + 1
    );
    for (const group of groups.values()) {
      const minAttestors =
        group.slotsHash === localSlotsHash ? minDirectAttestors : minRivalSlotsAttestors;
      if (group.attestors.length >= minAttestors) {
        const sortedAttestors = [...group.attestors].sort(compareCodeUnits);
        const connectedAttestors = sortedAttestors.filter((pid) =>
          connectedRemoteHumanPeers.has(pid)
        );
        return {
          turn,
          stateHash: group.stateHash,
          chainHash: group.chainHash,
          slotsHash: group.slotsHash,
          coordinatorPeerId:
            electLowestPeerId(connectedAttestors) ?? electLowestPeerId(sortedAttestors)!,
          attestors: sortedAttestors
        };
      }
    }
    return null;
  }

  getMajorityAheadAttestation(): {
    readonly turn: number;
    readonly stateHash: string;
    readonly chainHash: string;
    readonly slotsHash: string;
    readonly coordinatorPeerId: PeerId;
    readonly attestors: readonly PeerId[];
  } | null {
    const minTurn = this.phase === "DESYNCED" ? 1 : this.state.turn + 1;
    const candidateTurns = new Set<number>();
    for (const [peerId, peerMap] of this.aheadAckByPeer.entries()) {
      if (peerId === this.localPeerId) continue;
      for (const turn of peerMap.keys()) {
        if (turn >= minTurn) {
          candidateTurns.add(turn);
        }
      }
    }
    const sortedDescTurns = [...candidateTurns].sort((a, b) => b - a);
    for (const turn of sortedDescTurns) {
      const attestation = this.getMajorityAheadAttestationForTurn(turn);
      if (attestation !== null) {
        return attestation;
      }
    }
    if (this.phase !== "DESYNCED") {
      return this.getMajorityAheadAttestationForTurn(this.state.turn);
    }
    return null;
  }

  hasMajorityAheadAck(): boolean {
    return this.getMajorityAheadAttestation() !== null;
  }

  getMajorityAheadTurn(): number | null {
    return this.getMajorityAheadAttestation()?.turn ?? null;
  }

  requestReconnect(): P2PStepResult {
    const highestMaj = this.getMajorityAheadAttestation();
    const anchorAtGenesis =
      this.phase === "DESYNCED" ||
      this.prevTurnEvictedPeers.size > 0 ||
      this.currentTurnEvictedPeers.size > 0 ||
      (this.hasPrevTurnEvictedSlots() &&
        highestMaj !== null &&
        highestMaj.slotsHash !== computeSlotsHash(this.slots));
    this.awaitingReconnectSync = true;
    this.awaitingReconnectRequestTurn = anchorAtGenesis ? 1 : this.state.turn;
    this.lastSupersededReconnectFromTurn = null;
    this.lastSupersededReconnectCoordinator = null;
    this.lastAppliedSnapshot = null;
    this.emittedReconnectMajKeys.clear();
    const initialMajKey = this.formatMajorityAttestationKey(highestMaj);
    if (initialMajKey !== null) {
      this.emittedReconnectMajKeys.add(initialMajKey);
    }
    const initialSameTurnKey = this.getSameTurnDiffSlotsMajorityKey();
    if (initialSameTurnKey !== null) {
      this.emittedReconnectMajKeys.add(initialSameTurnKey);
    }
    const anchorEntry = anchorAtGenesis
      ? this.turnHashChain[0]!
      : this.turnHashChain[this.turnHashChain.length - 1]!;
    const req: ReconnectRequestMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: this.roomId,
      type: "RECONNECT_REQUEST",
      peerId: this.localPeerId,
      factionId: this.localFactionId,
      lastTurn: anchorEntry.turn,
      lastChainHash: anchorEntry.chainHash
    };
    return { outbound: [req] };
  }

  handlePeerReconnected(peerId: PeerId): P2PStepResult {
    if (!isValidPeerId(peerId)) {
      return this.fail("INVALID_MESSAGE", String(peerId), "Invalid peerId on reconnect");
    }

    if (peerId === this.localPeerId) {
      return this.requestReconnect();
    }

    const slotIdx = this.slots.findIndex(
      (s) => s.peerId === peerId || s.originalPeerId === peerId
    );
    if (slotIdx === -1) {
      return this.fail("UNKNOWN_PEER", peerId, `Unknown reconnecting peer '${peerId}'`);
    }

    const prevCoordinator = electCoordinatorExcluding(this.slots, peerId);
    const prevActiveCoordinator = this.coordinatorPeerId;
    const slot = this.slots[slotIdx]!;
    if (slot.controller === "HUMAN" && slot.connectionState === "DISCONNECTED") {
      this.restoreDisconnectedHumanSlot(slotIdx, peerId);
    }
    if (slot.controller === "BOT" && slot.originalPeerId === peerId && peerId !== this.localPeerId) {
      this.connectedEvictedPeers.add(peerId);
    }
    if (this.desyncEvictedPeers.has(peerId)) {
      this.desyncEvictedConnectedPeers.add(peerId);
    }
    if (this.currentTurnEvictedPeers.has(peerId)) {
      this.currentTurnEvictedConnectedPeers.add(peerId);
    }
    if (this.prevTurnEvictedPeers.has(peerId)) {
      this.prevTurnEvictedConnectedPeers.add(peerId);
    }
    this.coordinatorPeerId = electCoordinator(this.slots);
    const migratedCoordinator =
      this.coordinatorPeerId !== prevActiveCoordinator ? this.coordinatorPeerId : undefined;

    const outbound: P2PWireMessage[] = [];
    if (prevCoordinator === this.localPeerId) {
      outbound.push(this.buildSnapshotSyncMessage(peerId));
    }

    return {
      outbound,
      ...(migratedCoordinator !== undefined ? { migratedCoordinator } : {})
    };
  }

  markRemotePeerConnected(remotePeerId: PeerId): { readonly migratedCoordinator?: PeerId | null } {
    if (!isValidPeerId(remotePeerId) || remotePeerId === this.localPeerId) {
      return {};
    }

    const slotIdx = this.slots.findIndex(
      (s) => s.peerId === remotePeerId || s.originalPeerId === remotePeerId
    );
    if (slotIdx === -1) {
      return {};
    }

    const prevActiveCoordinator = this.coordinatorPeerId;
    const slot = this.slots[slotIdx]!;
    if (slot.controller === "HUMAN" && slot.connectionState === "DISCONNECTED") {
      this.restoreDisconnectedHumanSlot(slotIdx, remotePeerId);
    }
    if (slot.controller === "BOT" && slot.originalPeerId === remotePeerId) {
      this.connectedEvictedPeers.add(remotePeerId);
    }
    if (this.desyncEvictedPeers.has(remotePeerId)) {
      this.desyncEvictedConnectedPeers.add(remotePeerId);
    }
    if (this.currentTurnEvictedPeers.has(remotePeerId)) {
      this.currentTurnEvictedConnectedPeers.add(remotePeerId);
    }
    if (this.prevTurnEvictedPeers.has(remotePeerId)) {
      this.prevTurnEvictedConnectedPeers.add(remotePeerId);
    }
    this.coordinatorPeerId = electCoordinator(this.slots);
    const migratedCoordinator =
      this.coordinatorPeerId !== prevActiveCoordinator ? this.coordinatorPeerId : undefined;

    return migratedCoordinator !== undefined ? { migratedCoordinator } : {};
  }

  syncConnectedPeers(
    connectedPeerIds: ReadonlySet<PeerId>
  ): { readonly migratedCoordinator?: PeerId | null } {
    const prevActiveCoordinator = this.coordinatorPeerId;
    for (let i = 0; i < this.slots.length; i++) {
      const slot = this.slots[i]!;
      if (
        slot.controller !== "HUMAN" ||
        slot.peerId === null ||
        slot.peerId === this.localPeerId
      ) {
        continue;
      }
      const nextState = connectedPeerIds.has(slot.peerId) ? "CONNECTED" : "DISCONNECTED";
      if (slot.connectionState !== nextState) {
        this.slots[i] = {
          ...slot,
          connectionState: nextState
        };
      }
    }
    this.connectedEvictedPeers.clear();
    for (const slot of this.slots) {
      if (
        slot.controller === "BOT" &&
        slot.originalPeerId !== null &&
        slot.originalPeerId !== this.localPeerId &&
        connectedPeerIds.has(slot.originalPeerId)
      ) {
        this.connectedEvictedPeers.add(slot.originalPeerId);
      }
    }
    for (const peerId of this.desyncEvictedPeers) {
      if (connectedPeerIds.has(peerId)) {
        this.desyncEvictedConnectedPeers.add(peerId);
      } else {
        this.desyncEvictedConnectedPeers.delete(peerId);
      }
    }
    for (const peerId of this.currentTurnEvictedPeers) {
      if (connectedPeerIds.has(peerId)) {
        this.currentTurnEvictedConnectedPeers.add(peerId);
      } else {
        this.currentTurnEvictedConnectedPeers.delete(peerId);
      }
    }
    for (const peerId of this.prevTurnEvictedPeers) {
      if (connectedPeerIds.has(peerId)) {
        this.prevTurnEvictedConnectedPeers.add(peerId);
      } else {
        this.prevTurnEvictedConnectedPeers.delete(peerId);
      }
    }
    this.coordinatorPeerId = electCoordinator(this.slots);
    const migratedCoordinator =
      this.coordinatorPeerId !== prevActiveCoordinator ? this.coordinatorPeerId : undefined;

    return migratedCoordinator !== undefined ? { migratedCoordinator } : {};
  }

  private handleTurnCommit(
    authenticatedSenderPeerId: PeerId,
    msg: TurnCommitMessage
  ): P2PStepResult {
    if (msg.peerId !== authenticatedSenderPeerId) {
      return this.fail(
        "SPOOFED_SENDER",
        authenticatedSenderPeerId,
        `TURN_COMMIT claims peerId '${msg.peerId}' but authenticated sender is '${authenticatedSenderPeerId}'`
      );
    }

    const slot = this.slots.find((s) => s.peerId === authenticatedSenderPeerId);
    if (!slot || slot.controller !== "HUMAN") {
      const evictedSlot = this.slots.find(
        (s) => s.controller === "BOT" && s.originalPeerId === authenticatedSenderPeerId
      );
      if (evictedSlot) {
        if (evictedSlot.factionId !== msg.factionId) {
          return this.fail(
            "WRONG_FACTION",
            authenticatedSenderPeerId,
            `Peer '${authenticatedSenderPeerId}' controlled '${evictedSlot.factionId}', not '${msg.factionId}'`
          );
        }
        const isEligibleEvicted =
          evictedSlot.originalPeerId !== null &&
          (this.currentTurnEvictedPeers.has(evictedSlot.originalPeerId) ||
            this.prevTurnEvictedPeers.has(evictedSlot.originalPeerId) ||
            (this.phase === "DESYNCED" && this.desyncEvictedPeers.has(evictedSlot.originalPeerId)));
        if (
          isEligibleEvicted &&
          authenticatedSenderPeerId !== this.localPeerId &&
          msg.turn >= this.getMinResyncTurn(true, authenticatedSenderPeerId)
        ) {
          const existingCached = this.pendingResyncCommits
            .get(authenticatedSenderPeerId)
            ?.get(msg.turn);
          if (existingCached && existingCached.commitHash !== msg.commitHash) {
            return this.fail(
              "CONFLICTING_COMMIT",
              authenticatedSenderPeerId,
              `Conflicting pending resync TURN_COMMIT from '${msg.peerId}' for turn ${msg.turn}`
            );
          }
          this.recordPendingResyncCommit(msg, true);
          this.promoteUnverifiedRelayedReveals(msg.peerId, msg.factionId, msg.turn, msg.commitHash);
        }
        return { outbound: [] };
      }
      return this.fail(
        "UNKNOWN_PEER",
        authenticatedSenderPeerId,
        `Sender '${authenticatedSenderPeerId}' does not control an active HUMAN slot`
      );
    }

    if (slot.factionId !== msg.factionId) {
      return this.fail(
        "WRONG_FACTION",
        authenticatedSenderPeerId,
        `Peer '${authenticatedSenderPeerId}' controls '${slot.factionId}', not '${msg.factionId}'`
      );
    }

    if (authenticatedSenderPeerId !== this.localPeerId) {
      const existingCached = this.pendingResyncCommits
        .get(authenticatedSenderPeerId)
        ?.get(msg.turn);
      if (existingCached && existingCached.commitHash !== msg.commitHash) {
        return this.fail(
          "CONFLICTING_COMMIT",
          authenticatedSenderPeerId,
          `Conflicting pending resync TURN_COMMIT from '${msg.peerId}' for turn ${msg.turn}`
        );
      }
    }

    const rollbackMinTurn =
      this.phase === "DESYNCED"
        ? this.getMinResyncTurn(false, authenticatedSenderPeerId)
        : this.state.turn + 1;
    if (
      (this.awaitingReconnectSync || this.phase === "DESYNCED") &&
      authenticatedSenderPeerId !== this.localPeerId &&
      (msg.turn >= this.state.turn + 1 ||
        (this.phase === "DESYNCED" &&
          msg.turn >= rollbackMinTurn &&
          msg.turn < this.state.turn))
    ) {
      if (msg.turn === this.state.turn + 1) {
        const buffered = this.nextTurnCommitBuffer.get(msg.peerId);
        if (buffered && buffered.commitHash !== msg.commitHash) {
          return this.fail(
            "CONFLICTING_COMMIT",
            authenticatedSenderPeerId,
            `Conflicting buffered TURN_COMMIT from '${msg.peerId}' for turn ${msg.turn}`
          );
        }
        this.nextTurnCommitBuffer.set(msg.peerId, msg);
      }
      this.recordPendingResyncCommit(msg);
      this.promoteUnverifiedRelayedReveals(msg.peerId, msg.factionId, msg.turn, msg.commitHash);
      return { outbound: [] };
    }

    if (
      this.phase === "DESYNCED" &&
      msg.turn !== this.state.turn &&
      msg.turn !== this.state.turn + 1
    ) {
      return { outbound: [] };
    }

    if (msg.turn === this.state.turn - 1) {
      return { outbound: [] };
    }

    if (msg.turn < this.state.turn || msg.turn > this.state.turn + 1) {
      return this.fail(
        "STALE_TURN",
        authenticatedSenderPeerId,
        `TURN_COMMIT turn ${msg.turn} is out of window for current turn ${this.state.turn}`
      );
    }

    if (msg.turn === this.state.turn + 1) {
      const buffered = this.nextTurnCommitBuffer.get(msg.peerId);
      if (buffered) {
        if (buffered.commitHash === msg.commitHash) {
          return { outbound: [] };
        }
        return this.fail(
          "CONFLICTING_COMMIT",
          authenticatedSenderPeerId,
          `Conflicting buffered TURN_COMMIT from '${msg.peerId}' for turn ${msg.turn}`
        );
      }
      this.nextTurnCommitBuffer.set(msg.peerId, msg);
      this.promoteUnverifiedRelayedReveals(msg.peerId, msg.factionId, msg.turn, msg.commitHash);
      return { outbound: [] };
    }

    const existing = this.commitsByFaction.get(msg.factionId);
    if (existing !== undefined) {
      if (existing.commitHash === msg.commitHash && existing.peerId === msg.peerId) {
        return { outbound: [] };
      }
      return this.fail(
        "CONFLICTING_COMMIT",
        authenticatedSenderPeerId,
        `Conflicting TURN_COMMIT for faction '${msg.factionId}' on turn ${msg.turn}`
      );
    }

    this.commitsByFaction.set(msg.factionId, {
      peerId: msg.peerId,
      commitHash: msg.commitHash
    });
    this.promotePendingResyncRevealForCommit(msg.peerId, msg.factionId, msg.turn, msg.commitHash);
    if (this.phase === "DESYNCED") {
      const outbound: P2PWireMessage[] = [];
      const desyncOutcome = this.tryResolveVerifiedNextTurnFromDesync(outbound);
      if (desyncOutcome !== null) {
        return buildStepResult(
          outbound,
          desyncOutcome.turnResolved,
          desyncOutcome.migratedCoordinator,
          desyncOutcome.violation
        );
      }
      return { outbound: [] };
    }
    const outbound: P2PWireMessage[] = [];
    const outcome = this.advanceProtocolState(outbound);
    return buildStepResult(
      outbound,
      outcome.turnResolved,
      outcome.migratedCoordinator,
      outcome.violation
    );
  }

  private handleTurnReveal(
    authenticatedSenderPeerId: PeerId,
    msg: TurnRevealMessage
  ): P2PStepResult {
    const isRelayed = msg.peerId !== authenticatedSenderPeerId;

    if (!isRelayed) {
      const slot = this.slots.find((s) => s.peerId === authenticatedSenderPeerId);
      if (!slot || slot.controller !== "HUMAN") {
        const evictedSlot = this.slots.find(
          (s) => s.controller === "BOT" && s.originalPeerId === authenticatedSenderPeerId
        );
        if (evictedSlot) {
          if (evictedSlot.factionId !== msg.factionId) {
            return this.fail(
              "WRONG_FACTION",
              authenticatedSenderPeerId,
              `Peer '${authenticatedSenderPeerId}' controlled '${evictedSlot.factionId}', not '${msg.factionId}'`
            );
          }
          const isEligibleEvicted =
            evictedSlot.originalPeerId !== null &&
            (this.currentTurnEvictedPeers.has(evictedSlot.originalPeerId) ||
              this.prevTurnEvictedPeers.has(evictedSlot.originalPeerId) ||
              (this.phase === "DESYNCED" && this.desyncEvictedPeers.has(evictedSlot.originalPeerId)));
          if (
            isEligibleEvicted &&
            authenticatedSenderPeerId !== this.localPeerId &&
            msg.turn >= this.getMinResyncTurn(true, authenticatedSenderPeerId)
          ) {
            const mpAuthErr = validateMpRevealCommands(msg.commands, msg.factionId);
            if (mpAuthErr !== null) {
              return this.fail(
                "UNAUTHORIZED_COMMAND",
                authenticatedSenderPeerId,
                `TURN_REVEAL from '${msg.factionId}' rejected: ${mpAuthErr}`
              );
            }
            this.recordPendingResyncReveal(msg, true);
          }
          return { outbound: [] };
        }
        return this.fail(
          "UNKNOWN_PEER",
          authenticatedSenderPeerId,
          `Sender '${authenticatedSenderPeerId}' does not control an active HUMAN slot`
        );
      }

      if (slot.factionId !== msg.factionId) {
        return this.fail(
          "WRONG_FACTION",
          authenticatedSenderPeerId,
          `Peer '${authenticatedSenderPeerId}' controls '${slot.factionId}', not '${msg.factionId}'`
        );
      }

      const rollbackMinTurn =
        this.phase === "DESYNCED"
          ? this.getMinResyncTurn(false, authenticatedSenderPeerId)
          : this.state.turn + 1;
      if (
        (this.awaitingReconnectSync || this.phase === "DESYNCED") &&
        authenticatedSenderPeerId !== this.localPeerId &&
        (msg.turn >= this.state.turn + 1 ||
          (this.phase === "DESYNCED" &&
            msg.turn >= rollbackMinTurn &&
            msg.turn < this.state.turn))
      ) {
        const mpAuthErr = validateMpRevealCommands(msg.commands, msg.factionId);
        if (mpAuthErr !== null) {
          return this.fail(
            "UNAUTHORIZED_COMMAND",
            authenticatedSenderPeerId,
            `TURN_REVEAL from '${msg.factionId}' rejected: ${mpAuthErr}`
          );
        }
        this.recordPendingResyncReveal(msg);
        return { outbound: [] };
      }

      if (this.phase === "DESYNCED" && msg.turn !== this.state.turn) {
        return { outbound: [] };
      }

      if (msg.turn === this.state.turn - 1) {
        return { outbound: [] };
      }

      if (msg.turn !== this.state.turn) {
        return this.fail(
          "STALE_TURN",
          authenticatedSenderPeerId,
          `TURN_REVEAL turn ${msg.turn} does not match current turn ${this.state.turn}`
        );
      }
    } else {
      const senderSlot = this.slots.find(
        (s) => s.peerId === authenticatedSenderPeerId || s.originalPeerId === authenticatedSenderPeerId
      );
      if (!senderSlot) {
        return this.fail(
          "UNKNOWN_PEER",
          authenticatedSenderPeerId,
          `Relaying sender '${authenticatedSenderPeerId}' is not a known peer in this room`
        );
      }

      const allowEvictedArchive =
        this.isEligibleEvictedPeer(authenticatedSenderPeerId) ||
        this.isEligibleEvictedPeer(msg.peerId);
      const minResyncTurn = Math.min(
        this.getMinResyncTurn(allowEvictedArchive, authenticatedSenderPeerId),
        this.getMinResyncTurn(allowEvictedArchive, msg.peerId)
      );
      if (
        (this.awaitingReconnectSync || this.phase === "DESYNCED" || allowEvictedArchive) &&
        msg.turn >= minResyncTurn
      ) {
        const eligibleSlots = this.getEligibleRemotePeerSlots();
        const senderEligible = eligibleSlots.some(
          (s) => (s.controller === "HUMAN" ? s.peerId : s.originalPeerId) === authenticatedSenderPeerId
        );
        if (!senderEligible) {
          if (
            senderSlot.controller === "BOT" &&
            senderSlot.originalPeerId === authenticatedSenderPeerId
          ) {
            return { outbound: [] };
          }
          return this.fail(
            "UNKNOWN_PEER",
            authenticatedSenderPeerId,
            `Relaying sender '${authenticatedSenderPeerId}' does not control an active HUMAN slot`
          );
        }
        if (msg.peerId === this.localPeerId) {
          if (msg.factionId !== this.localFactionId) {
            return this.fail(
              "WRONG_FACTION",
              authenticatedSenderPeerId,
              `Relayed TURN_REVEAL peer '${msg.peerId}' controls '${this.localFactionId}', not '${msg.factionId}'`
            );
          }
          return { outbound: [] };
        }
        const targetEligibleSlot = eligibleSlots.find(
          (s) => (s.controller === "HUMAN" ? s.peerId : s.originalPeerId) === msg.peerId
        );
        if (!targetEligibleSlot) {
          const evictedTargetSlot = this.slots.find(
            (s) =>
              s.factionId === msg.factionId &&
              s.controller === "BOT" &&
              s.originalPeerId === msg.peerId
          );
          if (evictedTargetSlot) {
            return { outbound: [] };
          }
          return this.fail(
            "SPOOFED_SENDER",
            authenticatedSenderPeerId,
            `Relayed TURN_REVEAL references inactive or unknown peer '${msg.peerId}'`
          );
        }
        if (targetEligibleSlot.factionId !== msg.factionId) {
          return this.fail(
            "WRONG_FACTION",
            authenticatedSenderPeerId,
            `Relayed TURN_REVEAL peer '${msg.peerId}' controls '${targetEligibleSlot.factionId}', not '${msg.factionId}'`
          );
        }
        const mpAuthErr = validateMpRevealCommands(msg.commands, msg.factionId);
        if (mpAuthErr !== null) {
          return this.fail(
            "UNAUTHORIZED_COMMAND",
            authenticatedSenderPeerId,
            `Relayed TURN_REVEAL from '${msg.factionId}' rejected: ${mpAuthErr}`
          );
        }
        const currentTurnCommit =
          msg.turn === this.state.turn ? this.commitsByFaction.get(msg.factionId) : undefined;
        const knownCommit =
          this.pendingResyncCommits.get(msg.peerId)?.get(msg.turn) ??
          (msg.turn === this.state.turn + 1 ? this.nextTurnCommitBuffer.get(msg.peerId) : undefined) ??
          (currentTurnCommit !== undefined && currentTurnCommit.peerId === msg.peerId
            ? currentTurnCommit
            : undefined);
        if (knownCommit !== undefined) {
          const computedHash = computeTurnCommitHash(
            this.roomId,
            msg.turn,
            msg.peerId,
            msg.factionId,
            msg.commands,
            msg.nonce
          );
          if (computedHash !== knownCommit.commitHash) {
            return this.fail(
              "REVEAL_HASH_MISMATCH",
              authenticatedSenderPeerId,
              `Relayed TURN_REVEAL hash mismatch for '${msg.factionId}' on turn ${msg.turn}`
            );
          }
          this.recordPendingResyncReveal(
            msg,
            allowEvictedArchive || msg.turn === this.state.turn,
            authenticatedSenderPeerId
          );
          this.deleteUnverifiedRelayedRevealsFor(msg.peerId, msg.turn);
          if (
            this.phase === "DESYNCED" &&
            msg.turn === this.state.turn &&
            currentTurnCommit !== undefined &&
            currentTurnCommit.peerId === msg.peerId &&
            !this.revealsByFaction.has(msg.factionId)
          ) {
            const verifiedCopy: TurnRevealMessage = {
              protocolVersion: MP_PROTOCOL_VERSION,
              roomId: this.roomId,
              type: "TURN_REVEAL",
              turn: msg.turn,
              peerId: msg.peerId,
              factionId: msg.factionId,
              commands: [...msg.commands],
              nonce: msg.nonce
            };
            this.revealsByFaction.set(msg.factionId, verifiedCopy.commands);
            this.verifiedRevealsByFaction.set(msg.factionId, verifiedCopy);
            const outbound: P2PWireMessage[] = [];
            const desyncOutcome = this.tryResolveVerifiedNextTurnFromDesync(outbound);
            if (desyncOutcome !== null) {
              return buildStepResult(
                outbound,
                desyncOutcome.turnResolved,
                desyncOutcome.migratedCoordinator,
                desyncOutcome.violation
              );
            }
          }
        } else {
          this.recordPendingUnverifiedRelayedReveal(
            authenticatedSenderPeerId,
            msg,
            allowEvictedArchive
          );
        }
        return { outbound: [] };
      }

      if (this.phase === "DESYNCED" && msg.turn !== this.state.turn) {
        return { outbound: [] };
      }

      if (msg.turn === this.state.turn - 1) {
        return { outbound: [] };
      }

      if (senderSlot.controller !== "HUMAN" || senderSlot.peerId !== authenticatedSenderPeerId) {
        if (
          senderSlot.controller === "BOT" &&
          senderSlot.originalPeerId === authenticatedSenderPeerId
        ) {
          return { outbound: [] };
        }
        return this.fail(
          "UNKNOWN_PEER",
          authenticatedSenderPeerId,
          `Relaying sender '${authenticatedSenderPeerId}' does not control an active HUMAN slot`
        );
      }

      if (msg.turn !== this.state.turn) {
        return this.fail(
          "STALE_TURN",
          authenticatedSenderPeerId,
          `Relayed TURN_REVEAL turn ${msg.turn} does not match current turn ${this.state.turn}`
        );
      }

      const targetSlot = this.slots.find((s) => s.peerId === msg.peerId && s.controller === "HUMAN");
      if (!targetSlot) {
        const evictedSlot = this.slots.find(
          (s) =>
            s.factionId === msg.factionId &&
            s.controller === "BOT" &&
            s.originalPeerId === msg.peerId
        );
        if (evictedSlot) {
          return { outbound: [] };
        }
        return this.fail(
          "SPOOFED_SENDER",
          authenticatedSenderPeerId,
          `Relayed TURN_REVEAL references inactive or unknown peer '${msg.peerId}'`
        );
      }
      if (targetSlot.factionId !== msg.factionId) {
        return this.fail(
          "WRONG_FACTION",
          authenticatedSenderPeerId,
          `Relayed TURN_REVEAL peer '${msg.peerId}' controls '${targetSlot.factionId}', not '${msg.factionId}'`
        );
      }
      if (this.revealsByFaction.has(msg.factionId)) {
        return { outbound: [] };
      }
    }

    const committed = this.commitsByFaction.get(msg.factionId);
    if (committed === undefined || committed.peerId !== msg.peerId) {
      if (this.phase === "DESYNCED" || this.awaitingReconnectSync) {
        if (!isRelayed && authenticatedSenderPeerId !== this.localPeerId && msg.turn === this.state.turn) {
          const mpAuthErr = validateMpRevealCommands(msg.commands, msg.factionId);
          if (mpAuthErr !== null) {
            return this.fail(
              "UNAUTHORIZED_COMMAND",
              authenticatedSenderPeerId,
              `TURN_REVEAL from '${msg.factionId}' rejected: ${mpAuthErr}`
            );
          }
          this.recordPendingResyncReveal(msg, true);
        }
        return { outbound: [] };
      }
      return this.fail(
        isRelayed ? "SPOOFED_SENDER" : "REVEAL_HASH_MISMATCH",
        authenticatedSenderPeerId,
        `TURN_REVEAL arrived for '${msg.factionId}' (${msg.peerId}) without a matching TURN_COMMIT`
      );
    }

    const computedHash = computeTurnCommitHash(
      this.roomId,
      msg.turn,
      msg.peerId,
      msg.factionId,
      msg.commands,
      msg.nonce
    );
    if (computedHash !== committed.commitHash) {
      return this.fail(
        "REVEAL_HASH_MISMATCH",
        authenticatedSenderPeerId,
        `TURN_REVEAL hash mismatch for '${msg.factionId}' on turn ${msg.turn}`
      );
    }

    const mpAuthErr = validateMpRevealCommands(msg.commands, msg.factionId);
    if (mpAuthErr !== null) {
      return this.fail(
        "UNAUTHORIZED_COMMAND",
        authenticatedSenderPeerId,
        `TURN_REVEAL from '${msg.factionId}' rejected: ${mpAuthErr}`
      );
    }

    if (this.revealsByFaction.has(msg.factionId)) {
      return { outbound: [] };
    }

    const verifiedReveal: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: this.roomId,
      type: "TURN_REVEAL",
      turn: msg.turn,
      peerId: msg.peerId,
      factionId: msg.factionId,
      commands: [...msg.commands],
      nonce: msg.nonce
    };

    this.revealsByFaction.set(msg.factionId, verifiedReveal.commands);
    this.verifiedRevealsByFaction.set(msg.factionId, verifiedReveal);

    if (this.phase === "DESYNCED") {
      const outbound: P2PWireMessage[] = [];
      const desyncOutcome = this.tryResolveVerifiedNextTurnFromDesync(outbound);
      if (desyncOutcome !== null) {
        return buildStepResult(
          outbound,
          desyncOutcome.turnResolved,
          desyncOutcome.migratedCoordinator,
          desyncOutcome.violation
        );
      }
      return { outbound: [] };
    }

    const outbound: P2PWireMessage[] = [];
    const gossipKey = `${msg.turn}\0${msg.factionId}`;
    if (
      this.isLocalActiveHuman() &&
      this.allHumanSlotsCommitted() &&
      !this.gossipedReveals.has(gossipKey)
    ) {
      this.gossipedReveals.add(gossipKey);
      outbound.push(verifiedReveal);
    }

    const outcome = this.advanceProtocolState(outbound);
    return buildStepResult(
      outbound,
      outcome.turnResolved,
      outcome.migratedCoordinator,
      outcome.violation
    );
  }

  private formatMajorityAttestationKey(
    att: {
      readonly turn: number;
      readonly stateHash: string;
      readonly chainHash: string;
      readonly slotsHash: string;
      readonly coordinatorPeerId: PeerId;
    } | null
  ): string | null {
    return att === null
      ? null
      : `${att.turn}\0${att.stateHash}\0${att.chainHash}\0${att.slotsHash}\0${att.coordinatorPeerId}`;
  }

  private getSameTurnDiffSlotsMajorityKey(): string | null {
    if (this.phase === "DESYNCED") {
      return null;
    }
    const st = this.getMajorityAttestationForTurn(this.state.turn);
    return st !== null && st.slotsHash !== computeSlotsHash(this.slots)
      ? `${st.turn}\0${st.stateHash}\0${st.chainHash}\0${st.slotsHash}\0${st.coordinatorPeerId}`
      : null;
  }

  private handleStateHashAck(
    authenticatedSenderPeerId: PeerId,
    msg: StateHashAckMessage
  ): P2PStepResult {
    const wasAwaitingReconnect = this.awaitingReconnectSync;
    const prevMajKey = this.formatMajorityAttestationKey(this.getMajorityAheadAttestation());
    const prevSameTurnDiffSlotsKey = this.getSameTurnDiffSlotsMajorityKey();

    const result = this.processStateHashAck(authenticatedSenderPeerId, msg);
    if (
      wasAwaitingReconnect &&
      this.awaitingReconnectSync &&
      !result.outbound.some((m) => m.type === "RECONNECT_REQUEST")
    ) {
      const nextMaj = this.getMajorityAheadAttestation();
      const nextMajKey = this.formatMajorityAttestationKey(nextMaj);
      const nextSameTurnDiffSlotsKey = this.getSameTurnDiffSlotsMajorityKey();
      const changedAheadKey =
        nextMajKey !== null &&
        nextMajKey !== prevMajKey &&
        !this.emittedReconnectMajKeys.has(nextMajKey)
          ? nextMajKey
          : null;
      const changedSameTurnKey =
        nextSameTurnDiffSlotsKey !== null &&
        nextSameTurnDiffSlotsKey !== prevSameTurnDiffSlotsKey &&
        !this.emittedReconnectMajKeys.has(nextSameTurnDiffSlotsKey)
          ? nextSameTurnDiffSlotsKey
          : null;
      const emitKey = changedAheadKey ?? changedSameTurnKey;
      if (emitKey !== null && this.emittedReconnectMajKeys.size < MAX_MP_PLAYERS) {
        this.emittedReconnectMajKeys.add(emitKey);
        const anchor =
          this.phase === "DESYNCED" ||
          this.prevTurnEvictedPeers.size > 0 ||
          this.currentTurnEvictedPeers.size > 0 ||
          (nextMaj !== null && nextMaj.turn < this.state.turn) ||
          (this.hasPrevTurnEvictedSlots() &&
            nextMaj !== null &&
            nextMaj.slotsHash !== computeSlotsHash(this.slots))
            ? this.turnHashChain[0]!
            : this.turnHashChain[this.turnHashChain.length - 1]!;
        this.awaitingReconnectRequestTurn = anchor.turn;
        const req: ReconnectRequestMessage = {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: this.roomId,
          type: "RECONNECT_REQUEST",
          peerId: this.localPeerId,
          factionId: this.localFactionId,
          lastTurn: anchor.turn,
          lastChainHash: anchor.chainHash
        };
        return {
          ...result,
          outbound: [...result.outbound, req]
        };
      }
    }
    return result;
  }

  private processStateHashAck(
    authenticatedSenderPeerId: PeerId,
    msg: StateHashAckMessage
  ): P2PStepResult {
    if (msg.peerId !== authenticatedSenderPeerId) {
      return this.fail(
        "SPOOFED_SENDER",
        authenticatedSenderPeerId,
        `STATE_HASH_ACK claims peerId '${msg.peerId}' but authenticated sender is '${authenticatedSenderPeerId}'`
      );
    }

    const isDivergentHistorical = this.isDivergentHistoricalAck(
      msg.turn,
      msg.stateHash,
      msg.chainHash
    );
    const slot = this.slots.find(
      (s) => s.controller === "HUMAN" && s.peerId === authenticatedSenderPeerId
    );
    if (!slot) {
      const evictedSlot = this.slots.find(
        (s) => s.controller === "BOT" && s.originalPeerId === authenticatedSenderPeerId
      );
      if (evictedSlot) {
        const isDirectEvicted =
          this.currentTurnEvictedPeers.has(authenticatedSenderPeerId) ||
          this.prevTurnEvictedPeers.has(authenticatedSenderPeerId);
        const isDesyncOnlyEvicted =
          !isDirectEvicted &&
          this.phase === "DESYNCED" &&
          this.desyncEvictedPeers.has(authenticatedSenderPeerId);
        const isEligibleEvicted =
          isDirectEvicted ||
          (isDesyncOnlyEvicted && msg.slotsHash !== computeSlotsHash(this.slots));
        if (isEligibleEvicted && (msg.turn >= this.state.turn || isDivergentHistorical)) {
          this.recordAheadAck(authenticatedSenderPeerId, msg);
          if (this.phase === "DESYNCED" && msg.turn === this.state.turn + 1) {
            const outbound: P2PWireMessage[] = [];
            const desyncOutcome = this.tryResolveVerifiedNextTurnFromDesync(outbound);
            if (desyncOutcome !== null) {
              return buildStepResult(
                outbound,
                desyncOutcome.turnResolved,
                desyncOutcome.migratedCoordinator,
                desyncOutcome.violation
              );
            }
          }
          if (
            this.phase !== "DESYNCED" &&
            (msg.turn === this.state.turn || isDivergentHistorical)
          ) {
            const localEntry = this.turnHashChain[msg.turn - 1];
            const sameTurnMaj = this.getMajorityAttestationForTurn(msg.turn);
            if (
              localEntry &&
              localEntry.turn === msg.turn &&
              sameTurnMaj !== null &&
              (sameTurnMaj.stateHash !== localEntry.stateHash ||
                sameTurnMaj.chainHash !== localEntry.chainHash)
            ) {
              const outbound: P2PWireMessage[] = [];
              const msgMismatches =
                msg.stateHash !== localEntry.stateHash ||
                msg.chainHash !== localEntry.chainHash;
              const violation = this.enterDesyncedFromMajorityAttestation(
                localEntry,
                sameTurnMaj,
                outbound,
                msgMismatches ? msg.peerId : undefined
              );
              return { outbound, violation };
            }
          }
        } else if (
          evictedSlot.originalPeerId !== null &&
          authenticatedSenderPeerId !== this.localPeerId &&
          evictedSlot.evictedAtTurn === this.state.turn - 1 &&
          msg.turn >= this.state.turn &&
          msg.slotsHash !== computeSlotsHash(this.slots)
        ) {
          this.recordAheadAck(authenticatedSenderPeerId, msg);
          if (this.phase !== "DESYNCED" && msg.turn === this.state.turn) {
            const localEntry = this.turnHashChain[msg.turn - 1];
            const sameTurnMaj = this.getMajorityAttestationForTurn(msg.turn);
            if (
              localEntry &&
              localEntry.turn === msg.turn &&
              sameTurnMaj !== null &&
              (sameTurnMaj.stateHash !== localEntry.stateHash ||
                sameTurnMaj.chainHash !== localEntry.chainHash)
            ) {
              const outbound: P2PWireMessage[] = [];
              const msgMismatches =
                msg.stateHash !== localEntry.stateHash ||
                msg.chainHash !== localEntry.chainHash;
              const violation = this.enterDesyncedFromMajorityAttestation(
                localEntry,
                sameTurnMaj,
                outbound,
                msgMismatches ? msg.peerId : undefined
              );
              return { outbound, violation };
            }
          }
        }
        return { outbound: [] };
      }
      return this.fail(
        "UNKNOWN_PEER",
        authenticatedSenderPeerId,
        `Sender '${authenticatedSenderPeerId}' does not control an active HUMAN slot in STATE_HASH_ACK`
      );
    }

    if (
      msg.turn >= this.state.turn + 1 ||
      (this.phase === "DESYNCED" && (msg.turn === this.state.turn || isDivergentHistorical))
    ) {
      if (authenticatedSenderPeerId !== this.localPeerId) {
        this.recordAheadAck(authenticatedSenderPeerId, msg);
        if (
          this.phase === "DESYNCED" &&
          (msg.turn === this.state.turn || isDivergentHistorical)
        ) {
          const localEntry = this.turnHashChain[msg.turn - 1];
          if (
            localEntry &&
            localEntry.turn === msg.turn &&
            (msg.stateHash !== localEntry.stateHash || msg.chainHash !== localEntry.chainHash)
          ) {
            this.mismatchingAckPeers.set(msg.peerId, {
              turn: msg.turn,
              localStateHash: localEntry.stateHash,
              remoteStateHash: msg.stateHash,
              localChainHash: localEntry.chainHash,
              remoteChainHash: msg.chainHash,
              peerId: msg.peerId
            });
          }
        }
      }
      if (msg.turn === this.state.turn + 1) {
        this.nextTurnAckBuffer.set(msg.peerId, msg);
      }
      if (this.phase === "DESYNCED" && msg.turn === this.state.turn + 1) {
        const outbound: P2PWireMessage[] = [];
        const desyncOutcome = this.tryResolveVerifiedNextTurnFromDesync(outbound);
        if (desyncOutcome !== null) {
          return buildStepResult(
            outbound,
            desyncOutcome.turnResolved,
            desyncOutcome.migratedCoordinator,
            desyncOutcome.violation
          );
        }
      }
      return { outbound: [] };
    }

    if (msg.turn < 1 || (msg.turn < this.state.turn - 1 && !isDivergentHistorical)) {
      return this.fail(
        "STALE_TURN",
        authenticatedSenderPeerId,
        `STATE_HASH_ACK turn ${msg.turn} is outside acceptable local window ${Math.max(1, this.state.turn - 1)}..${this.state.turn}`
      );
    }

    const outbound: P2PWireMessage[] = [];
    const violation = this.verifyAckAgainstChain(msg, outbound);
    if (violation) {
      return { outbound, violation };
    }
    return { outbound };
  }

  private handleVoteBotTakeover(
    authenticatedSenderPeerId: PeerId,
    msg: VoteBotTakeoverMessage
  ): P2PStepResult {
    if (msg.voterPeerId !== authenticatedSenderPeerId) {
      return this.fail(
        "SPOOFED_SENDER",
        authenticatedSenderPeerId,
        `VOTE_BOT_TAKEOVER claims voter '${msg.voterPeerId}' but authenticated sender is '${authenticatedSenderPeerId}'`
      );
    }

    const voterSlot = this.slots.find(
      (s) => s.controller === "HUMAN" && s.peerId === authenticatedSenderPeerId
    );
    if (!voterSlot) {
      const evictedSlot = this.slots.find(
        (s) => s.controller === "BOT" && s.originalPeerId === authenticatedSenderPeerId
      );
      if (evictedSlot) {
        const targetForEvicted = this.slots.find((s) => s.factionId === msg.targetFactionId);
        if (!targetForEvicted) {
          return this.fail(
            "WRONG_FACTION",
            authenticatedSenderPeerId,
            `Unknown target faction '${msg.targetFactionId}' in VOTE_BOT_TAKEOVER`
          );
        }
        if (targetForEvicted.factionId === evictedSlot.factionId) {
          return this.fail(
            "INVALID_MESSAGE",
            authenticatedSenderPeerId,
            "Peer cannot cast bot takeover vote against its own faction"
          );
        }
        const isEligibleEvicted =
          evictedSlot.originalPeerId !== null &&
          (this.currentTurnEvictedPeers.has(evictedSlot.originalPeerId) ||
            this.prevTurnEvictedPeers.has(evictedSlot.originalPeerId) ||
            (this.phase === "DESYNCED" && this.desyncEvictedPeers.has(evictedSlot.originalPeerId)));
        if (
          isEligibleEvicted &&
          authenticatedSenderPeerId !== this.localPeerId &&
          msg.turn >= this.getMinResyncTurn(true, authenticatedSenderPeerId)
        ) {
          this.recordPendingResyncVote(msg, true);
        }
        return { outbound: [] };
      }
      return this.fail(
        "UNKNOWN_PEER",
        authenticatedSenderPeerId,
        `Sender '${authenticatedSenderPeerId}' is not an active HUMAN voter`
      );
    }

    const targetSlot = this.slots.find((s) => s.factionId === msg.targetFactionId);
    if (!targetSlot) {
      return this.fail(
        "WRONG_FACTION",
        authenticatedSenderPeerId,
        `Unknown target faction '${msg.targetFactionId}' in VOTE_BOT_TAKEOVER`
      );
    }

    if (targetSlot.factionId === voterSlot.factionId) {
      return this.fail(
        "INVALID_MESSAGE",
        authenticatedSenderPeerId,
        "Peer cannot cast bot takeover vote against its own faction"
      );
    }

    const rollbackMinTurn =
      this.phase === "DESYNCED"
        ? this.getMinResyncTurn(false, authenticatedSenderPeerId)
        : this.state.turn + 1;
    if (
      (this.awaitingReconnectSync || this.phase === "DESYNCED") &&
      authenticatedSenderPeerId !== this.localPeerId &&
      (msg.turn >= this.state.turn + 1 ||
        (this.phase === "DESYNCED" &&
          msg.turn >= rollbackMinTurn &&
          msg.turn < this.state.turn))
    ) {
      this.recordPendingResyncVote(msg);
      if (msg.turn === this.state.turn + 1) {
        this.nextTurnVoteBuffer.set(`${msg.voterPeerId}\0${msg.targetFactionId}`, msg);
      }
      return { outbound: [] };
    }

    if (msg.turn === this.state.turn + 1) {
      this.nextTurnVoteBuffer.set(`${msg.voterPeerId}\0${msg.targetFactionId}`, msg);
      return { outbound: [] };
    }

    if (msg.turn === this.state.turn - 1) {
      if (
        this.phase !== "DESYNCED" &&
        this.isLocalActiveHuman() &&
        msg.turn === this.lastTurnNumber &&
        this.lastTurnVerifiedReveals.has(msg.targetFactionId)
      ) {
        return {
          outbound: [this.lastTurnVerifiedReveals.get(msg.targetFactionId)!]
        };
      }
      return { outbound: [] };
    }

    if (msg.turn !== this.state.turn) {
      if (this.phase === "DESYNCED") {
        return { outbound: [] };
      }
      return this.fail(
        "STALE_TURN",
        authenticatedSenderPeerId,
        `VOTE_BOT_TAKEOVER turn ${msg.turn} is out of window for current turn ${this.state.turn}`
      );
    }

    if (targetSlot.controller !== "HUMAN") {
      return { outbound: [] };
    }

    const prevCoordinator = this.coordinatorPeerId;
    const wasDesynced = this.phase === "DESYNCED";
    this.recordBotTakeoverVote(msg.targetFactionId, msg.voterPeerId);
    const evicted = this.tryApplyBotTakeover(msg.targetFactionId);
    const desyncAutoCleared = wasDesynced && this.phase !== "DESYNCED";
    this.coordinatorPeerId = electCoordinator(this.slots);
    const migratedCoordinator =
      this.coordinatorPeerId !== prevCoordinator ? this.coordinatorPeerId : undefined;

    const outbound: P2PWireMessage[] = [];
    const updatedTargetSlot = this.slots.find((s) => s.factionId === msg.targetFactionId);
    if (
      this.phase !== "DESYNCED" &&
      this.isLocalActiveHuman() &&
      this.allHumanSlotsCommitted() &&
      updatedTargetSlot &&
      updatedTargetSlot.controller === "HUMAN"
    ) {
      const heldReveal = this.verifiedRevealsByFaction.get(msg.targetFactionId);
      if (heldReveal !== undefined) {
        outbound.push(heldReveal);
      }
    }

    if (
      desyncAutoCleared &&
      this.localPendingReveal !== null &&
      this.localPendingReveal.turn === this.state.turn &&
      this.isLocalActiveHuman()
    ) {
      outbound.push({
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: this.roomId,
        type: "TURN_COMMIT",
        turn: this.localPendingReveal.turn,
        peerId: this.localPeerId,
        factionId: this.localFactionId,
        commitHash: this.localPendingReveal.commitHash
      });
    }

    let outcome = this.advanceProtocolState(outbound);
    if (this.phase === "DESYNCED") {
      const desyncOutcome = this.tryResolveVerifiedNextTurnFromDesync(outbound);
      if (desyncOutcome !== null) {
        outcome = desyncOutcome;
      }
    }
    if (evicted && !outcome.turnResolved && this.isLocalActiveHuman() && this.state.turn >= 1) {
      const latestEntry = this.turnHashChain[this.turnHashChain.length - 1]!;
      outbound.push({
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: this.roomId,
        type: "STATE_HASH_ACK",
        turn: this.state.turn,
        peerId: this.localPeerId,
        stateHash: this.stateHash,
        chainHash: latestEntry.chainHash,
        slotsHash: computeSlotsHash(this.slots)
      });
    }
    const finalMigrated =
      outcome.migratedCoordinator !== undefined
        ? outcome.migratedCoordinator
        : migratedCoordinator;
    return buildStepResult(outbound, outcome.turnResolved, finalMigrated, outcome.violation);
  }

  private handleReconnectRequest(
    authenticatedSenderPeerId: PeerId,
    msg: ReconnectRequestMessage
  ): P2PStepResult {
    if (msg.peerId !== authenticatedSenderPeerId) {
      return this.fail(
        "SPOOFED_SENDER",
        authenticatedSenderPeerId,
        `RECONNECT_REQUEST claims peerId '${msg.peerId}' but authenticated sender is '${authenticatedSenderPeerId}'`
      );
    }

    const slotIdx = this.slots.findIndex(
      (s) => s.peerId === authenticatedSenderPeerId || s.originalPeerId === authenticatedSenderPeerId
    );
    if (slotIdx === -1) {
      return this.fail(
        "UNKNOWN_PEER",
        authenticatedSenderPeerId,
        `Unknown peer '${authenticatedSenderPeerId}' in RECONNECT_REQUEST`
      );
    }

    const slot = this.slots[slotIdx]!;
    if (slot.factionId !== msg.factionId) {
      return this.fail(
        "WRONG_FACTION",
        authenticatedSenderPeerId,
        `Reconnecting peer '${msg.peerId}' belongs to '${slot.factionId}', not '${msg.factionId}'`
      );
    }

    if (msg.lastTurn < 1 || msg.lastTurn > this.turnHashChain.length) {
      return this.fail(
        "STALE_TURN",
        authenticatedSenderPeerId,
        `RECONNECT_REQUEST lastTurn ${msg.lastTurn} is outside local chain range 1..${this.turnHashChain.length}`
      );
    }

    const historyEntry = this.turnHashChain[msg.lastTurn - 1];
    if (!historyEntry || historyEntry.turn !== msg.lastTurn || historyEntry.chainHash !== msg.lastChainHash) {
      const res = this.fail(
        "INVALID_SNAPSHOT",
        authenticatedSenderPeerId,
        `RECONNECT_REQUEST lastChainHash at turn ${msg.lastTurn} does not match local chain history`
      );
      if (
        this.isLocalActiveHuman() &&
        msg.lastTurn >= 2 &&
        msg.lastTurn <= this.state.turn &&
        historyEntry !== undefined &&
        historyEntry.turn === msg.lastTurn
      ) {
        return {
          ...res,
          outbound: [
            {
              protocolVersion: MP_PROTOCOL_VERSION,
              roomId: this.roomId,
              type: "STATE_HASH_ACK",
              turn: historyEntry.turn,
              peerId: this.localPeerId,
              stateHash: historyEntry.stateHash,
              chainHash: historyEntry.chainHash,
              slotsHash: computeSlotsHash(this.slots)
            }
          ]
        };
      }
      return res;
    }

    const connectedResponders = this.slots
      .filter(
        (s): s is PeerSlot & { readonly peerId: PeerId } =>
          s.controller === "HUMAN" &&
          s.connectionState === "CONNECTED" &&
          s.peerId !== null &&
          s.peerId !== msg.peerId
      )
      .map((s) => s.peerId)
      .sort(compareCodeUnits);
    const otherEligibleCount = this.slots.filter(
      (s) =>
        (s.controller === "HUMAN" && s.peerId !== null && s.peerId !== msg.peerId) ||
        (s.controller === "BOT" &&
          s.originalPeerId !== null &&
          s.originalPeerId !== msg.peerId &&
          (this.currentTurnEvictedPeers.has(s.originalPeerId) ||
            this.prevTurnEvictedPeers.has(s.originalPeerId) ||
            (this.phase === "DESYNCED" && this.desyncEvictedPeers.has(s.originalPeerId))))
    ).length;
    const responderCount = Math.floor(otherEligibleCount / 2) + 1;
    const isReconnectResponder = connectedResponders
      .slice(0, responderCount)
      .includes(this.localPeerId);

    const prevActiveCoordinator = this.coordinatorPeerId;
    if (slot.controller === "HUMAN" && slot.connectionState === "DISCONNECTED") {
      this.restoreDisconnectedHumanSlot(slotIdx, msg.peerId);
    }
    if (
      slot.controller === "BOT" &&
      slot.originalPeerId === msg.peerId &&
      msg.peerId !== this.localPeerId
    ) {
      this.connectedEvictedPeers.add(msg.peerId);
    }
    if (this.desyncEvictedPeers.has(msg.peerId)) {
      this.desyncEvictedConnectedPeers.add(msg.peerId);
    }
    if (this.currentTurnEvictedPeers.has(msg.peerId)) {
      this.currentTurnEvictedConnectedPeers.add(msg.peerId);
    }
    if (this.prevTurnEvictedPeers.has(msg.peerId)) {
      this.prevTurnEvictedConnectedPeers.add(msg.peerId);
    }
    this.coordinatorPeerId = electCoordinator(this.slots);
    const migratedCoordinator =
      this.coordinatorPeerId !== prevActiveCoordinator ? this.coordinatorPeerId : undefined;

    const outbound: P2PWireMessage[] = [];
    if (this.isLocalActiveHuman()) {
      outbound.push(...this.getCurrentTurnMessages());
      const peerAlreadyAtCurrentTurn =
        this.commitsByFaction.get(slot.factionId)?.peerId === msg.peerId ||
        this.ackedPeersByTurn.get(this.state.turn)?.has(msg.peerId) === true ||
        this.aheadAckByPeer.get(msg.peerId)?.has(this.state.turn) === true;
      if (
        !peerAlreadyAtCurrentTurn &&
        msg.lastTurn <= this.state.turn - 1 &&
        this.lastResolvedTurnReveals !== null &&
        this.lastResolvedTurnReveals.turn === this.state.turn - 1
      ) {
        for (const rev of this.lastResolvedTurnReveals.reveals) {
          if (rev.peerId === msg.peerId) continue;
          outbound.push({
            protocolVersion: MP_PROTOCOL_VERSION,
            roomId: this.roomId,
            type: "TURN_REVEAL",
            turn: rev.turn,
            peerId: rev.peerId,
            factionId: rev.factionId,
            commands: [...rev.commands],
            nonce: rev.nonce
          });
        }
      }
    }
    if (isReconnectResponder) {
      outbound.push(this.buildSnapshotSyncMessage(msg.peerId));
    }

    return {
      outbound,
      ...(migratedCoordinator !== undefined ? { migratedCoordinator } : {})
    };
  }

  private handleSnapshotSync(
    authenticatedSenderPeerId: PeerId,
    msg: SnapshotSyncMessage
  ): P2PStepResult {
    if (msg.fromCoordinatorId !== authenticatedSenderPeerId) {
      return this.fail(
        "SPOOFED_SENDER",
        authenticatedSenderPeerId,
        `SNAPSHOT_SYNC claims coordinator '${msg.fromCoordinatorId}' but authenticated sender is '${authenticatedSenderPeerId}'`
      );
    }

    if (msg.targetPeerId !== this.localPeerId) {
      return { outbound: [] };
    }

    const incomingStateRec = msg.state as unknown as Record<string, unknown>;
    const incomingTurn = incomingStateRec.turn;
    const expectedCoordinator = electCoordinatorExcluding(this.slots, this.localPeerId);
    const incomingSlotsHash = computeSlotsHash(msg.slots);
    const localSlotsHash = computeSlotsHash(this.slots);
    const eligibleRemotePeers = new Set<PeerId>();
    for (const s of this.getEligibleRemotePeerSlots()) {
      eligibleRemotePeers.add(s.controller === "HUMAN" ? s.peerId! : s.originalPeerId!);
    }
    const remoteHumanCount = eligibleRemotePeers.size;

    if (!this.awaitingReconnectSync) {
      const isPotentialDuplicateAppliedSnapshot =
        this.lastAppliedSnapshot !== null &&
        isSafeInt(incomingTurn) &&
        incomingTurn === this.lastAppliedSnapshot.turn &&
        eligibleRemotePeers.has(msg.fromCoordinatorId);
      const sameTurnMajorityEarly =
        this.phase !== "DESYNCED" &&
        this.lastSupersededReconnectFromTurn !== null &&
        isSafeInt(incomingTurn) &&
        incomingTurn === this.state.turn
          ? this.getMajorityAttestationForTurn(this.state.turn)
          : null;
      const isMajorityAttestedSupersededCoord =
        sameTurnMajorityEarly !== null &&
        incomingSlotsHash !== localSlotsHash &&
        incomingSlotsHash === sameTurnMajorityEarly.slotsHash &&
        (sameTurnMajorityEarly.attestors.includes(msg.fromCoordinatorId) ||
          (msg.fromCoordinatorId === electCoordinatorExcluding(msg.slots, this.localPeerId) &&
            !this.hasLowerIdHumanConnectedInLocalSlots(msg.slots, msg.fromCoordinatorId)));
      const isValidSupersededCoordinator =
        msg.fromCoordinatorId === expectedCoordinator ||
        (this.lastSupersededReconnectCoordinator !== null &&
          msg.fromCoordinatorId === this.lastSupersededReconnectCoordinator) ||
        isMajorityAttestedSupersededCoord;
      const isPotentialSupersededSnapshot =
        this.lastSupersededReconnectFromTurn !== null &&
        isSafeInt(incomingTurn) &&
        incomingTurn >= this.lastSupersededReconnectFromTurn &&
        incomingTurn <= this.state.turn &&
        isValidSupersededCoordinator;
      if (!isPotentialDuplicateAppliedSnapshot && !isPotentialSupersededSnapshot) {
        return this.fail(
          "INVALID_SNAPSHOT",
          authenticatedSenderPeerId,
          "Unsolicited SNAPSHOT_SYNC rejected (no reconnect request pending)"
        );
      }
    } else if (!isSafeInt(incomingTurn) || incomingTurn < 1) {
      return this.fail(
        "INVALID_SNAPSHOT",
        authenticatedSenderPeerId,
        "SNAPSHOT_SYNC contains invalid GameState schema"
      );
    }

    const isExpectedCoordinator = msg.fromCoordinatorId === expectedCoordinator;
    const highestMajority = this.awaitingReconnectSync ? this.getMajorityAheadAttestation() : null;
    if (highestMajority !== null && highestMajority.slotsHash !== localSlotsHash) {
      for (const peerId of this.getPrevTurnEvictedSlotPeers(eligibleRemotePeers)) {
        eligibleRemotePeers.add(peerId);
      }
    }
    const turnMajority =
      this.awaitingReconnectSync && isSafeInt(incomingTurn)
        ? this.getMajorityAheadAttestationForTurn(incomingTurn)
        : null;
    const sameTurnMajority =
      isSafeInt(incomingTurn) && incomingTurn === this.state.turn
        ? this.getMajorityAttestationForTurn(this.state.turn)
        : null;
    if (this.awaitingReconnectSync) {
      if (highestMajority !== null) {
        if ((incomingTurn as number) < highestMajority.turn) {
          return this.fail(
            "INVALID_SNAPSHOT",
            authenticatedSenderPeerId,
            `SNAPSHOT_SYNC turn ${String(incomingTurn)} is stale while strict majority attested turn ${highestMajority.turn}`
          );
        }
        const isKnownRemotePeer = eligibleRemotePeers.has(msg.fromCoordinatorId);
        const senderConnectedInMsgSlots = msg.slots.some(
          (s) =>
            s.controller === "HUMAN" &&
            s.peerId === msg.fromCoordinatorId &&
            s.peerId !== this.localPeerId &&
            s.connectionState === "CONNECTED"
        );
        const isExactMajorityAttestor =
          (incomingTurn as number) === highestMajority.turn &&
          turnMajority !== null &&
          isKnownRemotePeer &&
          senderConnectedInMsgSlots &&
          incomingSlotsHash === highestMajority.slotsHash &&
          turnMajority.attestors.includes(msg.fromCoordinatorId);
        const isMajorityPreAuthorized =
          isExactMajorityAttestor ||
          (turnMajority !== null &&
            isKnownRemotePeer &&
            incomingSlotsHash === turnMajority.slotsHash &&
            msg.fromCoordinatorId === electCoordinatorExcluding(msg.slots, this.localPeerId) &&
            senderConnectedInMsgSlots &&
            (msg.fromCoordinatorId === turnMajority.coordinatorPeerId ||
              !this.hasLowerIdHumanConnectedInLocalSlots(msg.slots, msg.fromCoordinatorId)));
        const rawAnchorEntry: unknown = Array.isArray(msg.turnHashChain)
          ? msg.turnHashChain[highestMajority.turn - 1]
          : undefined;
        const hasMatchingPreAuthAnchor =
          isPlainObject(rawAnchorEntry) &&
          rawAnchorEntry.turn === highestMajority.turn &&
          rawAnchorEntry.stateHash === highestMajority.stateHash &&
          rawAnchorEntry.chainHash === highestMajority.chainHash;
        const msgLocalSlotPre = msg.slots.find((s) => s.factionId === this.localFactionId);
        const doesNotEvictActiveLocalPre =
          !this.isLocalActiveHuman() ||
          (msgLocalSlotPre !== undefined &&
            msgLocalSlotPre.controller === "HUMAN" &&
            msgLocalSlotPre.peerId === this.localPeerId);
        const isMajorityExtensionPreAuthorized =
          turnMajority === null &&
          (incomingTurn as number) > highestMajority.turn &&
          isKnownRemotePeer &&
          incomingSlotsHash === highestMajority.slotsHash &&
          this.canAllowUnattestedMajorityExtension(msg, highestMajority) &&
          msg.fromCoordinatorId === electCoordinatorExcluding(msg.slots, this.localPeerId) &&
          doesNotEvictActiveLocalPre &&
          hasMatchingPreAuthAnchor;
        if (!isMajorityPreAuthorized && !isMajorityExtensionPreAuthorized) {
          return this.fail(
            "INVALID_SNAPSHOT",
            authenticatedSenderPeerId,
            `SNAPSHOT_SYNC sender '${msg.fromCoordinatorId}' is not authorized for majority-attested turn ${String(incomingTurn)}`
          );
        }
      } else {
        const isOffendingDesyncSender =
          this.phase === "DESYNCED" &&
          this.desyncInfo !== null &&
          (msg.fromCoordinatorId === this.desyncInfo.peerId ||
            this.mismatchingAckPeers.has(msg.fromCoordinatorId));
        if (isOffendingDesyncSender && remoteHumanCount >= 2) {
          return this.fail(
            "INVALID_SNAPSHOT",
            authenticatedSenderPeerId,
            `SNAPSHOT_SYNC from offending desync peer '${msg.fromCoordinatorId}' rejected without strict majority attestation`
          );
        }
        const senderConnectedInMsgSlots = msg.slots.some(
          (s) =>
            s.controller === "HUMAN" &&
            s.peerId === msg.fromCoordinatorId &&
            s.peerId !== this.localPeerId &&
            s.connectionState === "CONNECTED"
        );
        const isSameTurnMajorityPreAuthorized =
          this.phase !== "DESYNCED" &&
          sameTurnMajority !== null &&
          incomingSlotsHash !== localSlotsHash &&
          eligibleRemotePeers.has(msg.fromCoordinatorId) &&
          incomingSlotsHash === sameTurnMajority.slotsHash &&
          senderConnectedInMsgSlots &&
          (sameTurnMajority.attestors.includes(msg.fromCoordinatorId) ||
            (msg.fromCoordinatorId === electCoordinatorExcluding(msg.slots, this.localPeerId) &&
              !this.hasLowerIdHumanConnectedInLocalSlots(msg.slots, msg.fromCoordinatorId)));
        const isPotentialLocallyVerifiedNextTurnPreAuth =
          incomingTurn === this.state.turn + 1 &&
          incomingSlotsHash === localSlotsHash &&
          this.hasAllVerifiedTurnRevealsForLocalResolution() &&
          eligibleRemotePeers.has(msg.fromCoordinatorId) &&
          !isOffendingDesyncSender;
        if (
          !isExpectedCoordinator &&
          !isSameTurnMajorityPreAuthorized &&
          !isPotentialLocallyVerifiedNextTurnPreAuth
        ) {
          return this.fail(
            "INVALID_SNAPSHOT",
            authenticatedSenderPeerId,
            `SNAPSHOT_SYNC sender '${msg.fromCoordinatorId}' is not the elected Coordinator ('${String(expectedCoordinator)}')`
          );
        }
      }
    }

    if (incomingStateRec.mapId !== this.hexMap.id) {
      return this.fail(
        "INVALID_SNAPSHOT",
        authenticatedSenderPeerId,
        `SNAPSHOT_SYNC state.mapId '${String(incomingStateRec.mapId)}' does not match session map '${this.hexMap.id}'`
      );
    }

    if (incomingStateRec.seed !== this.immutableSeed) {
      return this.fail(
        "INVALID_SNAPSHOT",
        authenticatedSenderPeerId,
        `SNAPSHOT_SYNC state.seed ${String(incomingStateRec.seed)} does not match immutable session seed ${this.immutableSeed}`
      );
    }

    const rawTipEntry: unknown =
      msg.turnHashChain.length > 0
        ? msg.turnHashChain[msg.turnHashChain.length - 1]
        : undefined;
    if (!isPlainObject(rawTipEntry)) {
      return this.fail(
        "INVALID_SNAPSHOT",
        authenticatedSenderPeerId,
        "SNAPSHOT_SYNC turnHashChain tip entry must be a plain object"
      );
    }

    if (!isValidGameState(msg.state)) {
      return this.fail(
        "INVALID_SNAPSHOT",
        authenticatedSenderPeerId,
        "SNAPSHOT_SYNC contains invalid GameState schema"
      );
    }

    if (msg.mapDefinition !== undefined) {
      let parsedMap: MapDefinition;
      try {
        parsedMap = parseMapJson(canonicalStringify(msg.mapDefinition));
      } catch (err) {
        return this.fail(
          "INVALID_SNAPSHOT",
          authenticatedSenderPeerId,
          `SNAPSHOT_SYNC invalid mapDefinition: ${err instanceof Error ? err.message : String(err)}`
        );
      }
      if (parsedMap.id !== this.hexMap.id) {
        return this.fail(
          "INVALID_SNAPSHOT",
          authenticatedSenderPeerId,
          `SNAPSHOT_SYNC mapDefinition.id '${parsedMap.id}' does not match session map '${this.hexMap.id}'`
        );
      }
      if (sha256Hex(serializeMapJson(parsedMap)) !== this.mapFingerprint) {
        return this.fail(
          "INVALID_SNAPSHOT",
          authenticatedSenderPeerId,
          `SNAPSHOT_SYNC mapDefinition fingerprint does not match immutable session map '${this.hexMap.id}'`
        );
      }
    }

    const computedStateHash = computeStateHash(msg.state);
    const chainCheck = verifyTurnHashChain(msg.turnHashChain, computedStateHash, msg.state.turn);
    if (!chainCheck.valid) {
      return this.fail(
        "INVALID_SNAPSHOT",
        authenticatedSenderPeerId,
        `SNAPSHOT_SYNC turnHashChain invalid: ${chainCheck.error ?? "verification failed"}`
      );
    }

    const incomingTipEntry = rawTipEntry as unknown as TurnHashChainEntry;

    if (!slotsMatchStateFactions(msg.slots, msg.state, this.state.factions)) {
      return this.fail(
        "INVALID_SNAPSHOT",
        authenticatedSenderPeerId,
        "SNAPSHOT_SYNC slots do not match state factions"
      );
    }

    if (
      !this.awaitingReconnectSync &&
      this.lastAppliedSnapshot !== null &&
      eligibleRemotePeers.has(msg.fromCoordinatorId) &&
      msg.state.turn === this.lastAppliedSnapshot.turn &&
      computedStateHash === this.lastAppliedSnapshot.stateHash &&
      incomingTipEntry.chainHash === this.lastAppliedSnapshot.chainHash &&
      incomingSlotsHash === this.lastAppliedSnapshot.slotsHash
    ) {
      return { outbound: [] };
    }

    if (!msg.slots.some((s) => s.controller === "HUMAN")) {
      return this.fail(
        "INVALID_SNAPSHOT",
        authenticatedSenderPeerId,
        "SNAPSHOT_SYNC slots must retain at least one HUMAN slot"
      );
    }

    const senderSlotInSnapshot = msg.slots.find(
      (s) =>
        s.controller === "HUMAN" &&
        s.peerId === msg.fromCoordinatorId &&
        s.connectionState === "CONNECTED"
    );
    if (!senderSlotInSnapshot) {
      return this.fail(
        "INVALID_SNAPSHOT",
        authenticatedSenderPeerId,
        `SNAPSHOT_SYNC sender '${msg.fromCoordinatorId}' must be a CONNECTED HUMAN slot in snapshot slots`
      );
    }

    if (!this.awaitingReconnectSync && msg.state.turn < this.state.turn) {
      const localHistoryEntry =
        msg.state.turn >= 1 ? this.turnHashChain[msg.state.turn - 1] : undefined;
      if (
        this.lastSupersededReconnectFromTurn !== null &&
        msg.state.turn >= this.lastSupersededReconnectFromTurn &&
        localHistoryEntry !== undefined &&
        localHistoryEntry.turn === msg.state.turn &&
        incomingTipEntry.turn === msg.state.turn &&
        incomingTipEntry.chainHash === localHistoryEntry.chainHash
      ) {
        this.lastSupersededReconnectFromTurn = null;
        this.lastSupersededReconnectCoordinator = null;
        return { outbound: [] };
      }
      return this.fail(
        "INVALID_SNAPSHOT",
        authenticatedSenderPeerId,
        "Unsolicited SNAPSHOT_SYNC rejected (no reconnect request pending)"
      );
    }

    if (
      this.awaitingReconnectSync &&
      this.phase !== "DESYNCED" &&
      msg.state.turn < this.state.turn
    ) {
      const minAcceptableTurn = this.awaitingReconnectRequestTurn ?? this.state.turn;
      if (msg.state.turn < minAcceptableTurn) {
        return this.fail(
          "INVALID_SNAPSHOT",
          authenticatedSenderPeerId,
          `SNAPSHOT_SYNC turn ${msg.state.turn} is behind reconnect request turn ${minAcceptableTurn}`
        );
      }
      const localHistoryEntry =
        msg.state.turn >= 1 ? this.turnHashChain[msg.state.turn - 1] : undefined;
      if (
        localHistoryEntry !== undefined &&
        incomingTipEntry !== undefined &&
        localHistoryEntry.turn === msg.state.turn &&
        incomingTipEntry.turn === msg.state.turn &&
        incomingTipEntry.chainHash === localHistoryEntry.chainHash
      ) {
        return { outbound: [] };
      }
      return this.fail(
        "INVALID_SNAPSHOT",
        authenticatedSenderPeerId,
        `SNAPSHOT_SYNC turn ${msg.state.turn} is behind local turn ${this.state.turn}`
      );
    }

    const isLocallyVerifiedNextTurn =
      this.awaitingReconnectSync &&
      highestMajority === null &&
      this.canCryptographicallyVerifyNextTurnSnapshot(
        msg,
        computedStateHash,
        incomingTipEntry.chainHash,
        incomingSlotsHash
      );

    if (
      this.awaitingReconnectSync &&
      remoteHumanCount >= 2 &&
      highestMajority === null &&
      msg.state.turn !== this.state.turn &&
      !isLocallyVerifiedNextTurn
    ) {
      return this.fail(
        "INVALID_SNAPSHOT",
        authenticatedSenderPeerId,
        "Ahead/rollback SNAPSHOT_SYNC in 3+ player match requires strict-majority attestation"
      );
    }

    const hasMatchingSameTurnMajority =
      msg.state.turn === this.state.turn &&
      sameTurnMajority !== null &&
      computedStateHash === sameTurnMajority.stateHash &&
      incomingTipEntry.chainHash === sameTurnMajority.chainHash &&
      incomingSlotsHash === sameTurnMajority.slotsHash &&
      ((this.phase === "DESYNCED" || incomingSlotsHash !== localSlotsHash) &&
      sameTurnMajority.attestors.includes(msg.fromCoordinatorId)
        ? true
        : msg.fromCoordinatorId === electCoordinatorExcluding(msg.slots, this.localPeerId) &&
          ((this.phase === "DESYNCED" &&
            msg.fromCoordinatorId === sameTurnMajority.coordinatorPeerId) ||
            !this.hasLowerIdHumanConnectedInLocalSlots(msg.slots, msg.fromCoordinatorId)));

    if (
      this.awaitingReconnectSync &&
      highestMajority === null &&
      !isExpectedCoordinator &&
      !(hasMatchingSameTurnMajority && (this.phase === "DESYNCED" || incomingSlotsHash !== localSlotsHash)) &&
      !isLocallyVerifiedNextTurn
    ) {
      return this.fail(
        "INVALID_SNAPSHOT",
        authenticatedSenderPeerId,
        `SNAPSHOT_SYNC sender '${msg.fromCoordinatorId}' is not the elected Coordinator ('${String(expectedCoordinator)}')`
      );
    }

    if (
      !this.areSnapshotSlotsImmutableCompatible(
        msg.slots,
        highestMajority !== null || hasMatchingSameTurnMajority,
        msg.state.turn
      )
    ) {
      return this.fail(
        "INVALID_SNAPSHOT",
        authenticatedSenderPeerId,
        "SNAPSHOT_SYNC violates immutable slot identity or bot personality invariants"
      );
    }

    if (!this.awaitingReconnectSync) {
      const localHistoryEntry =
        msg.state.turn >= 1 ? this.turnHashChain[msg.state.turn - 1] : undefined;
      const isValidSameTurnSuperseded =
        this.phase !== "DESYNCED" &&
        this.lastSupersededReconnectFromTurn !== null &&
        msg.state.turn >= this.lastSupersededReconnectFromTurn &&
        msg.state.turn === this.state.turn &&
        localHistoryEntry !== undefined &&
        localHistoryEntry.turn === msg.state.turn &&
        incomingTipEntry.turn === msg.state.turn &&
        incomingTipEntry.chainHash === localHistoryEntry.chainHash &&
        computedStateHash === localHistoryEntry.stateHash;
      if (isValidSameTurnSuperseded) {
        if (incomingSlotsHash === localSlotsHash) {
          const isAuthorizedSameSlotsSupersededCoord =
            msg.fromCoordinatorId === expectedCoordinator ||
            (this.lastSupersededReconnectCoordinator !== null &&
              msg.fromCoordinatorId === this.lastSupersededReconnectCoordinator);
          if (!isAuthorizedSameSlotsSupersededCoord) {
            return this.fail(
              "INVALID_SNAPSHOT",
              authenticatedSenderPeerId,
              "Unsolicited same-turn SNAPSHOT_SYNC from unauthorized non-coordinator rejected"
            );
          }
          this.lastSupersededReconnectFromTurn = null;
          this.lastSupersededReconnectCoordinator = null;
          return { outbound: [] };
        }
        const isFromSupersededCoord =
          (this.lastSupersededReconnectCoordinator !== null &&
            msg.fromCoordinatorId === this.lastSupersededReconnectCoordinator) ||
          (hasMatchingSameTurnMajority &&
            (sameTurnMajority?.attestors.includes(msg.fromCoordinatorId) === true ||
              msg.fromCoordinatorId === electCoordinatorExcluding(msg.slots, this.localPeerId)));
        const isStrictlyHumanToBotSubset =
          msg.slots.some(
            (inc, idx) => inc.controller === "BOT" && this.slots[idx]!.controller === "HUMAN"
          ) &&
          msg.slots.every(
            (inc, idx) =>
              inc.controller === this.slots[idx]!.controller ||
              (this.slots[idx]!.controller === "HUMAN" && inc.controller === "BOT")
          );
        if (
          !isFromSupersededCoord ||
          !isStrictlyHumanToBotSubset ||
          !hasMatchingSameTurnMajority
        ) {
          return this.fail(
            "INVALID_SNAPSHOT",
            authenticatedSenderPeerId,
            "Unsolicited same-turn SNAPSHOT_SYNC with differing slots rejected"
          );
        }
      } else {
        return this.fail(
          "INVALID_SNAPSHOT",
          authenticatedSenderPeerId,
          "Unsolicited SNAPSHOT_SYNC rejected (no reconnect request pending)"
        );
      }
    }

    if (msg.state.turn === this.state.turn && incomingSlotsHash !== localSlotsHash) {
      if (!hasMatchingSameTurnMajority) {
        return this.fail(
          "INVALID_SNAPSHOT",
          authenticatedSenderPeerId,
          "Same-turn SNAPSHOT_SYNC with differing slotsHash rejected without strict majority attestation"
        );
      }
    }

    if (highestMajority !== null) {
      if (turnMajority !== null) {
        const isExactHighestMajorityAttestor =
          msg.state.turn === highestMajority.turn &&
          turnMajority.attestors.includes(msg.fromCoordinatorId) &&
          computedStateHash === highestMajority.stateHash &&
          incomingTipEntry.chainHash === highestMajority.chainHash &&
          incomingSlotsHash === highestMajority.slotsHash;
        if (
          computedStateHash !== turnMajority.stateHash ||
          incomingTipEntry.chainHash !== turnMajority.chainHash ||
          incomingSlotsHash !== turnMajority.slotsHash ||
          (!isExactHighestMajorityAttestor &&
            (msg.fromCoordinatorId !== electCoordinatorExcluding(msg.slots, this.localPeerId) ||
              (msg.fromCoordinatorId !== turnMajority.coordinatorPeerId &&
                this.hasLowerIdHumanConnectedInLocalSlots(msg.slots, msg.fromCoordinatorId))))
        ) {
          return this.fail(
            "INVALID_SNAPSHOT",
            authenticatedSenderPeerId,
            `SNAPSHOT_SYNC sender '${msg.fromCoordinatorId}' does not match attested majority state/chain/slots hash`
          );
        }
      } else if (msg.state.turn > highestMajority.turn) {
        const anchorEntry = msg.turnHashChain[highestMajority.turn - 1];
        const msgLocalSlot = msg.slots.find((s) => s.factionId === this.localFactionId);
        const evictsActiveLocal =
          this.isLocalActiveHuman() &&
          (!msgLocalSlot ||
            msgLocalSlot.controller !== "HUMAN" ||
            msgLocalSlot.peerId !== this.localPeerId);
        if (
          !anchorEntry ||
          anchorEntry.turn !== highestMajority.turn ||
          anchorEntry.stateHash !== highestMajority.stateHash ||
          anchorEntry.chainHash !== highestMajority.chainHash ||
          computeSlotsHash(msg.slots) !== highestMajority.slotsHash ||
          !this.canAllowUnattestedMajorityExtension(msg, highestMajority) ||
          msg.fromCoordinatorId !== electCoordinatorExcluding(msg.slots, this.localPeerId) ||
          evictsActiveLocal
        ) {
          return this.fail(
            "INVALID_SNAPSHOT",
            authenticatedSenderPeerId,
            `SNAPSHOT_SYNC extending past majority-attested turn ${highestMajority.turn} failed cryptographic chain anchor, sole-survivor coordinator, or local-eviction check`
          );
        }
      } else {
        return this.fail(
          "INVALID_SNAPSHOT",
          authenticatedSenderPeerId,
          `SNAPSHOT_SYNC sender '${msg.fromCoordinatorId}' does not match attested majority state/chain/slots hash`
        );
      }
    } else if (remoteHumanCount >= 2) {
      if (
        this.awaitingReconnectSync &&
        msg.state.turn !== this.state.turn &&
        !isLocallyVerifiedNextTurn
      ) {
        return this.fail(
          "INVALID_SNAPSHOT",
          authenticatedSenderPeerId,
          "Ahead/rollback SNAPSHOT_SYNC in 3+ player match requires strict-majority attestation"
        );
      }
      if (this.phase === "DESYNCED" && incomingSlotsHash !== localSlotsHash) {
        return this.fail(
          "INVALID_SNAPSHOT",
          authenticatedSenderPeerId,
          "Unattested slot change rejected in DESYNCED without strict-majority attestation"
        );
      }
    }

    if (
      msg.state.turn === this.state.turn &&
      this.isLocalActiveHuman() &&
      !hasMatchingSameTurnMajority
    ) {
      const incomingLocalSlot = msg.slots.find((s) => s.factionId === this.localFactionId);
      if (
        !incomingLocalSlot ||
        incomingLocalSlot.controller !== "HUMAN" ||
        incomingLocalSlot.peerId !== this.localPeerId
      ) {
        return this.fail(
          "INVALID_SNAPSHOT",
          authenticatedSenderPeerId,
          `SNAPSHOT_SYNC on same turn ${msg.state.turn} cannot evict active local peer '${this.localPeerId}' to BOT`
        );
      }
    }

    for (const s of msg.slots) {
      if (s.controller === "BOT" && s.originalPeerId !== null) {
        if (
          !isSafeInt(s.evictedAtTurn) ||
          s.evictedAtTurn < 1 ||
          s.evictedAtTurn > msg.state.turn
        ) {
          return this.fail(
            "INVALID_SNAPSHOT",
            authenticatedSenderPeerId,
            `SNAPSHOT_SYNC evicted BOT slot '${s.factionId}' must have integer evictedAtTurn in 1..${msg.state.turn}`
          );
        }
      } else if (s.evictedAtTurn !== undefined && s.evictedAtTurn !== null) {
        return this.fail(
          "INVALID_SNAPSHOT",
          authenticatedSenderPeerId,
          `SNAPSHOT_SYNC non-evicted slot '${s.factionId}' cannot set evictedAtTurn`
        );
      }
    }

    const snapshotSlotByFaction = new Map<FactionId, PeerSlot>(
      msg.slots.map((s) => [s.factionId, s])
    );
    const snapshotHumanPeers = new Set<PeerId>(
      msg.slots
        .filter((s) => s.controller === "HUMAN" && s.peerId !== null)
        .map((s) => s.peerId!)
    );
    const snapshotEvictedThisTurnCount = msg.slots.filter(
      (s) =>
        s.controller === "BOT" &&
        s.originalPeerId !== null &&
        s.evictedAtTurn === msg.state.turn
    ).length;
    for (const [targetFactionId, voters] of Object.entries(msg.pendingBotTakeoverVotes)) {
      const targetSlot = snapshotSlotByFaction.get(targetFactionId);
      if (!targetSlot || targetSlot.controller !== "HUMAN") {
        return this.fail(
          "INVALID_SNAPSHOT",
          authenticatedSenderPeerId,
          `SNAPSHOT_SYNC pendingBotTakeoverVotes references unknown or non-human faction '${targetFactionId}'`
        );
      }
      for (const voter of voters) {
        if (!snapshotHumanPeers.has(voter) || voter === targetSlot.peerId) {
          return this.fail(
            "INVALID_SNAPSHOT",
            authenticatedSenderPeerId,
            `SNAPSHOT_SYNC pendingBotTakeoverVotes contains invalid voter '${voter}' for '${targetFactionId}'`
          );
        }
      }
      const nonTargetHumanCount =
        targetSlot.peerId !== null && snapshotHumanPeers.has(targetSlot.peerId)
          ? snapshotHumanPeers.size - 1
          : snapshotHumanPeers.size;
      if (voters.length > Math.floor((nonTargetHumanCount + snapshotEvictedThisTurnCount) / 2)) {
        return this.fail(
          "INVALID_SNAPSHOT",
          authenticatedSenderPeerId,
          `SNAPSHOT_SYNC pendingBotTakeoverVotes for '${targetFactionId}' meets or exceeds takeover quorum (${voters.length}/${nonTargetHumanCount + snapshotEvictedThisTurnCount})`
        );
      }
      if (
        voters.includes(this.localPeerId) &&
        (msg.state.turn !== this.state.turn ||
          this.botTakeoverVotes.get(targetFactionId)?.has(this.localPeerId) !== true)
      ) {
        return this.fail(
          "INVALID_SNAPSHOT",
          authenticatedSenderPeerId,
          `SNAPSHOT_SYNC pendingBotTakeoverVotes for '${targetFactionId}' forges local peer '${this.localPeerId}' vote`
        );
      }
    }

    const incomingCommits = msg.pendingCommits ?? {};
    const incomingReveals = msg.pendingReveals ?? [];

    for (const [factionId, commitHash] of Object.entries(incomingCommits)) {
      if (!isValidHex64(commitHash)) {
        return this.fail(
          "INVALID_SNAPSHOT",
          authenticatedSenderPeerId,
          `SNAPSHOT_SYNC pendingCommits contains invalid commitHash for '${factionId}'`
        );
      }
      const commitSlot = snapshotSlotByFaction.get(factionId);
      if (!commitSlot || commitSlot.controller !== "HUMAN" || commitSlot.peerId === null) {
        return this.fail(
          "INVALID_SNAPSHOT",
          authenticatedSenderPeerId,
          `SNAPSHOT_SYNC pendingCommits references non-human or unknown faction '${factionId}'`
        );
      }
    }

    const seenRevealFactions = new Set<FactionId>();
    let localIncomingReveal: TurnRevealMessage | undefined;
    for (const reveal of incomingReveals) {
      if (reveal.roomId !== this.roomId || reveal.turn !== msg.state.turn) {
        return this.fail(
          "INVALID_SNAPSHOT",
          authenticatedSenderPeerId,
          `SNAPSHOT_SYNC pendingReveals entry for '${reveal.factionId}' has mismatched roomId or turn`
        );
      }
      if (seenRevealFactions.has(reveal.factionId)) {
        return this.fail(
          "INVALID_SNAPSHOT",
          authenticatedSenderPeerId,
          `SNAPSHOT_SYNC pendingReveals contains duplicate faction '${reveal.factionId}'`
        );
      }
      seenRevealFactions.add(reveal.factionId);
      if (reveal.factionId === this.localFactionId) {
        localIncomingReveal = reveal;
      }

      const revealSlot = snapshotSlotByFaction.get(reveal.factionId);
      if (!revealSlot || revealSlot.controller !== "HUMAN" || revealSlot.peerId !== reveal.peerId) {
        return this.fail(
          "INVALID_SNAPSHOT",
          authenticatedSenderPeerId,
          `SNAPSHOT_SYNC pendingReveals entry for '${reveal.factionId}' does not match an active HUMAN slot`
        );
      }
      if (!Object.hasOwn(incomingCommits, reveal.factionId)) {
        return this.fail(
          "INVALID_SNAPSHOT",
          authenticatedSenderPeerId,
          `SNAPSHOT_SYNC pendingReveals entry for '${reveal.factionId}' has no matching pendingCommits entry`
        );
      }
      const expectedCommitHash = incomingCommits[reveal.factionId]!;
      const computedCommitHash = computeTurnCommitHash(
        this.roomId,
        msg.state.turn,
        reveal.peerId,
        reveal.factionId,
        reveal.commands,
        reveal.nonce
      );
      if (computedCommitHash !== expectedCommitHash) {
        return this.fail(
          "INVALID_SNAPSHOT",
          authenticatedSenderPeerId,
          `SNAPSHOT_SYNC pendingReveals commitHash mismatch for '${reveal.factionId}'`
        );
      }
      const mpAuthErr = validateMpRevealCommands(reveal.commands, reveal.factionId);
      if (mpAuthErr !== null) {
        return this.fail(
          "INVALID_SNAPSHOT",
          authenticatedSenderPeerId,
          `SNAPSHOT_SYNC pendingReveals contains unauthorized command for '${reveal.factionId}': ${mpAuthErr}`
        );
      }
    }

    if (
      Object.hasOwn(incomingCommits, this.localFactionId) ||
      seenRevealFactions.has(this.localFactionId)
    ) {
      const incomingLocalCommitHash = Object.hasOwn(incomingCommits, this.localFactionId)
        ? incomingCommits[this.localFactionId]
        : undefined;
      const hasMatchingLocalPreimage =
        this.localPendingReveal !== null &&
        this.localPendingReveal.turn === msg.state.turn &&
        incomingLocalCommitHash !== undefined &&
        this.localPendingReveal.commitHash === incomingLocalCommitHash;
      const hasMatchingLocalReveal =
        localIncomingReveal === undefined ||
        (this.localPendingReveal !== null &&
          localIncomingReveal.peerId === this.localPeerId &&
          localIncomingReveal.nonce === this.localPendingReveal.nonce &&
          canonicalStringify(localIncomingReveal.commands) ===
            canonicalStringify(this.localPendingReveal.commands));
      if (!hasMatchingLocalPreimage || !hasMatchingLocalReveal) {
        return this.fail(
          "INVALID_SNAPSHOT",
          authenticatedSenderPeerId,
          `SNAPSHOT_SYNC pending commit/reveal for local faction '${this.localFactionId}' does not match local pending reveal preimage`
        );
      }
    }

    const canReplaceUnconfirmedLocalPrefix =
      msg.state.turn > this.state.turn &&
      highestMajority !== null &&
      (this.prevTurnEvictedPeers.size > 0 ||
        this.currentTurnEvictedPeers.size > 0 ||
        (highestMajority.slotsHash !== localSlotsHash && this.hasPrevTurnEvictedSlots()));
    if (
      (this.phase === "DESYNCED" && (highestMajority !== null || remoteHumanCount < 2)) ||
      canReplaceUnconfirmedLocalPrefix
    ) {
      if (
        msg.turnHashChain[0]?.chainHash !== this.turnHashChain[0]?.chainHash ||
        msg.turnHashChain[0]?.stateHash !== this.turnHashChain[0]?.stateHash
      ) {
        return this.fail(
          "INVALID_SNAPSHOT",
          authenticatedSenderPeerId,
          "SNAPSHOT_SYNC genesis chainHash does not match local room genesis"
        );
      }
    } else {
      const overlapLen = Math.min(this.turnHashChain.length, msg.turnHashChain.length);
      for (let i = 0; i < overlapLen; i++) {
        if (
          msg.turnHashChain[i]!.chainHash !== this.turnHashChain[i]!.chainHash ||
          msg.turnHashChain[i]!.stateHash !== this.turnHashChain[i]!.stateHash
        ) {
          return this.fail(
            "INVALID_SNAPSHOT",
            authenticatedSenderPeerId,
            this.phase === "DESYNCED"
              ? `Unattested chain rewrite rejected in DESYNCED without strict-majority attestation at turn ${i + 1}`
              : `SNAPSHOT_SYNC hash chain diverges from local history at turn ${i + 1}`
          );
        }
      }
    }

    const coordFactionId = senderSlotInSnapshot.factionId;
    let prevCoordCommit: CommittedTurnEntry | undefined;
    if (msg.state.turn === this.state.turn) {
      const existingCoordCommit = this.commitsByFaction.get(coordFactionId);
      if (
        existingCoordCommit !== undefined &&
        existingCoordCommit.peerId === msg.fromCoordinatorId
      ) {
        prevCoordCommit = existingCoordCommit;
      }
    } else if (msg.state.turn === this.state.turn + 1) {
      const bufferedCoordCommit = this.nextTurnCommitBuffer.get(msg.fromCoordinatorId);
      if (
        bufferedCoordCommit !== undefined &&
        bufferedCoordCommit.turn === msg.state.turn &&
        bufferedCoordCommit.factionId === coordFactionId &&
        bufferedCoordCommit.peerId === msg.fromCoordinatorId
      ) {
        prevCoordCommit = {
          peerId: bufferedCoordCommit.peerId,
          commitHash: bufferedCoordCommit.commitHash
        };
      }
    }
    if (prevCoordCommit === undefined) {
      const cachedCoordCommit = this.pendingResyncCommits
        .get(msg.fromCoordinatorId)
        ?.get(msg.state.turn);
      if (
        cachedCoordCommit !== undefined &&
        cachedCoordCommit.turn === msg.state.turn &&
        cachedCoordCommit.factionId === coordFactionId &&
        cachedCoordCommit.peerId === msg.fromCoordinatorId
      ) {
        prevCoordCommit = {
          peerId: cachedCoordCommit.peerId,
          commitHash: cachedCoordCommit.commitHash
        };
      }
    }
    if (
      prevCoordCommit !== undefined &&
      Object.hasOwn(incomingCommits, coordFactionId) &&
      incomingCommits[coordFactionId] !== prevCoordCommit.commitHash
    ) {
      return this.fail(
        "CONFLICTING_COMMIT",
        authenticatedSenderPeerId,
        `SNAPSHOT_SYNC from coordinator '${msg.fromCoordinatorId}' equivocates on previously received TURN_COMMIT for '${coordFactionId}' on turn ${msg.state.turn}`
      );
    }

    const prevCoordinator = this.coordinatorPeerId;
    const prevPhase = this.phase;
    const prevTurn = this.state.turn;
    const prevStateHash = this.stateHash;
    const prevLocalPendingReveal = this.localPendingReveal;
    const prevCommitsByFaction = new Map(this.commitsByFaction);
    const prevRevealsByFaction = new Map(this.revealsByFaction);
    const prevVerifiedRevealsByFaction = new Map(this.verifiedRevealsByFaction);
    const prevGossipedReveals = new Set(this.gossipedReveals);
    const prevBotTakeoverVotes = new Map<FactionId, Set<PeerId>>();
    for (const [fId, voters] of this.botTakeoverVotes.entries()) {
      prevBotTakeoverVotes.set(fId, new Set(voters));
    }
    const prevNextTurnCommitBuffer = new Map(this.nextTurnCommitBuffer);
    const prevNextTurnAckBuffer = new Map(this.nextTurnAckBuffer);
    const prevNextTurnVoteBuffer = new Map(this.nextTurnVoteBuffer);
    const prevCurrentTurnEvictedPeers = new Set(this.currentTurnEvictedPeers);
    const prevCurrentTurnEvictedConnectedPeers = new Set(this.currentTurnEvictedConnectedPeers);
    const prevPrevTurnEvictedPeers = new Set(this.prevTurnEvictedPeers);
    const prevPrevTurnEvictedConnectedPeers = new Set(this.prevTurnEvictedConnectedPeers);
    const hasTurnMajorityConfirmation = highestMajority !== null || hasMatchingSameTurnMajority;

    const locallyConnectedRemotePeers = new Set<PeerId>();
    if (msg.fromCoordinatorId !== this.localPeerId) {
      locallyConnectedRemotePeers.add(msg.fromCoordinatorId);
    }
    for (const s of this.slots) {
      if (
        s.controller === "HUMAN" &&
        s.peerId !== null &&
        s.peerId !== this.localPeerId &&
        s.connectionState === "CONNECTED"
      ) {
        locallyConnectedRemotePeers.add(s.peerId);
      } else if (
        s.controller === "BOT" &&
        s.originalPeerId !== null &&
        s.originalPeerId !== this.localPeerId &&
        (this.connectedEvictedPeers.has(s.originalPeerId) ||
          this.desyncEvictedConnectedPeers.has(s.originalPeerId) ||
          this.currentTurnEvictedConnectedPeers.has(s.originalPeerId) ||
          this.prevTurnEvictedConnectedPeers.has(s.originalPeerId))
      ) {
        locallyConnectedRemotePeers.add(s.originalPeerId);
      }
    }

    this.state = msg.state;
    this.stateHash = computedStateHash;
    this.slots = msg.slots.map((s) =>
      s.controller === "HUMAN" && s.peerId !== null
        ? {
            ...s,
            connectionState:
              s.peerId === this.localPeerId ||
              s.peerId === msg.fromCoordinatorId ||
              locallyConnectedRemotePeers.has(s.peerId)
                ? "CONNECTED"
                : "DISCONNECTED"
          }
        : { ...s }
    );
    this.turnHashChain = msg.turnHashChain.map((e) => ({ ...e }));

    this.commitsByFaction.clear();
    this.revealsByFaction.clear();
    this.verifiedRevealsByFaction.clear();
    this.lastTurnVerifiedReveals.clear();
    this.lastTurnNumber = 0;
    if (
      msg.state.turn !== prevTurn ||
      computedStateHash !== prevStateHash ||
      incomingSlotsHash !== localSlotsHash
    ) {
      this.lastResolvedTurnReveals = null;
    }
    this.gossipedReveals.clear();
    this.nextTurnCommitBuffer.clear();
    this.nextTurnAckBuffer.clear();
    this.nextTurnVoteBuffer.clear();
    this.ackedPeersByTurn.clear();
    this.emittedReconnectMajKeys.clear();
    if (msg.state.turn !== prevTurn || prevPhase === "DESYNCED") {
      this.supersededSameTurnSlotsHashes.clear();
    } else if (incomingSlotsHash !== localSlotsHash) {
      this.supersededSameTurnSlotsHashes.add(localSlotsHash);
    }
    this.desyncEvictedPeers.clear();
    this.currentTurnEvictedPeers.clear();
    this.prevTurnEvictedPeers.clear();
    this.desyncEvictedConnectedPeers.clear();
    this.currentTurnEvictedConnectedPeers.clear();
    this.prevTurnEvictedConnectedPeers.clear();
    this.connectedEvictedPeers.clear();
    for (const s of this.slots) {
      if (s.controller === "BOT" && s.originalPeerId !== null) {
        if (
          s.originalPeerId !== this.localPeerId &&
          locallyConnectedRemotePeers.has(s.originalPeerId)
        ) {
          this.connectedEvictedPeers.add(s.originalPeerId);
        }
        if (s.evictedAtTurn === this.state.turn) {
          this.currentTurnEvictedPeers.add(s.originalPeerId);
          if (
            s.originalPeerId !== this.localPeerId &&
            (locallyConnectedRemotePeers.has(s.originalPeerId) ||
              prevCurrentTurnEvictedConnectedPeers.has(s.originalPeerId))
          ) {
            this.currentTurnEvictedConnectedPeers.add(s.originalPeerId);
          }
        }
        if (!hasTurnMajorityConfirmation) {
          if (msg.state.turn === prevTurn) {
            if (prevPrevTurnEvictedPeers.has(s.originalPeerId)) {
              this.prevTurnEvictedPeers.add(s.originalPeerId);
              if (
                s.originalPeerId !== this.localPeerId &&
                (locallyConnectedRemotePeers.has(s.originalPeerId) ||
                  prevPrevTurnEvictedConnectedPeers.has(s.originalPeerId))
              ) {
                this.prevTurnEvictedConnectedPeers.add(s.originalPeerId);
              }
            }
            if (prevCurrentTurnEvictedPeers.has(s.originalPeerId)) {
              this.currentTurnEvictedPeers.add(s.originalPeerId);
              if (
                s.originalPeerId !== this.localPeerId &&
                (locallyConnectedRemotePeers.has(s.originalPeerId) ||
                  prevCurrentTurnEvictedConnectedPeers.has(s.originalPeerId))
              ) {
                this.currentTurnEvictedConnectedPeers.add(s.originalPeerId);
              }
            }
          } else if (msg.state.turn === prevTurn + 1) {
            if (
              prevCurrentTurnEvictedPeers.has(s.originalPeerId) ||
              prevPrevTurnEvictedPeers.has(s.originalPeerId)
            ) {
              this.prevTurnEvictedPeers.add(s.originalPeerId);
              if (
                s.originalPeerId !== this.localPeerId &&
                (locallyConnectedRemotePeers.has(s.originalPeerId) ||
                  prevCurrentTurnEvictedConnectedPeers.has(s.originalPeerId) ||
                  prevPrevTurnEvictedConnectedPeers.has(s.originalPeerId))
              ) {
                this.prevTurnEvictedConnectedPeers.add(s.originalPeerId);
              }
            }
          }
        }
      }
    }
    this.pruneAheadAcks(this.state.turn);
    this.localPendingReveal = null;
    this.localRevealEmitted = false;
    this.desyncInfo = null;
    this.mismatchingAckPeers.clear();
    this.phase = "PLANNING";
    this.awaitingReconnectSync = false;
    this.awaitingReconnectRequestTurn = null;
    this.lastSupersededReconnectFromTurn = null;
    this.lastSupersededReconnectCoordinator = null;
    this.lastAppliedSnapshot = {
      turn: msg.state.turn,
      coordinator: msg.fromCoordinatorId,
      stateHash: computedStateHash,
      chainHash: incomingTipEntry.chainHash,
      slotsHash: incomingSlotsHash
    };

    const incomingRevealByFaction = new Map<FactionId, TurnRevealMessage>();
    for (const reveal of incomingReveals) {
      incomingRevealByFaction.set(reveal.factionId, reveal);
    }

    const activeHumanSlotByFaction = new Map<FactionId, PeerSlot>();
    const activeHumanPeers = new Set<PeerId>();
    for (const slot of this.slots) {
      if (slot.controller === "HUMAN" && slot.peerId !== null) {
        activeHumanSlotByFaction.set(slot.factionId, slot);
        activeHumanPeers.add(slot.peerId);
      }
    }

    const deferredOutbound: P2PWireMessage[] = [];

    // 1. Coordinator's own pending commit & reveal (DTLS-authenticated by msg.fromCoordinatorId)
    if (Object.hasOwn(incomingCommits, coordFactionId)) {
      this.commitsByFaction.set(coordFactionId, {
        peerId: msg.fromCoordinatorId,
        commitHash: incomingCommits[coordFactionId]!
      });
    } else if (prevCoordCommit !== undefined) {
      this.commitsByFaction.set(coordFactionId, prevCoordCommit);
    }
    const coordReveal = incomingRevealByFaction.get(coordFactionId);
    if (coordReveal !== undefined) {
      const copy: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: this.roomId,
        type: "TURN_REVEAL",
        turn: coordReveal.turn,
        peerId: coordReveal.peerId,
        factionId: coordReveal.factionId,
        commands: [...coordReveal.commands],
        nonce: coordReveal.nonce
      };
      this.revealsByFaction.set(coordFactionId, copy.commands);
      this.verifiedRevealsByFaction.set(coordFactionId, copy);
    } else {
      const activeCoordCommit = this.commitsByFaction.get(coordFactionId);
      if (activeCoordCommit !== undefined) {
        const isValidCoordReveal = (
          candidate: TurnRevealMessage | undefined
        ): candidate is TurnRevealMessage =>
          candidate !== undefined &&
          candidate.turn === msg.state.turn &&
          candidate.peerId === msg.fromCoordinatorId &&
          candidate.factionId === coordFactionId &&
          computeTurnCommitHash(
            this.roomId,
            candidate.turn,
            candidate.peerId,
            candidate.factionId,
            candidate.commands,
            candidate.nonce
          ) === activeCoordCommit.commitHash &&
          validateMpRevealCommands(candidate.commands, candidate.factionId) === null;
        const prevCoordReveal =
          msg.state.turn === prevTurn
            ? prevVerifiedRevealsByFaction.get(coordFactionId)
            : undefined;
        const cachedCoordReveal = this.pendingResyncReveals
          .get(msg.fromCoordinatorId)
          ?.get(msg.state.turn);
        const directCoordReveal = isValidCoordReveal(prevCoordReveal)
          ? prevCoordReveal
          : isValidCoordReveal(cachedCoordReveal)
            ? cachedCoordReveal
            : this.consumeMatchingUnverifiedRelayedReveal(
                msg.fromCoordinatorId,
                coordFactionId,
                msg.state.turn,
                activeCoordCommit.commitHash
              );
        if (directCoordReveal !== undefined) {
          const copy: TurnRevealMessage = {
            protocolVersion: MP_PROTOCOL_VERSION,
            roomId: this.roomId,
            type: "TURN_REVEAL",
            turn: directCoordReveal.turn,
            peerId: directCoordReveal.peerId,
            factionId: directCoordReveal.factionId,
            commands: [...directCoordReveal.commands],
            nonce: directCoordReveal.nonce
          };
          this.revealsByFaction.set(coordFactionId, copy.commands);
          this.verifiedRevealsByFaction.set(coordFactionId, copy);
          const gossipKey = `${copy.turn}\0${copy.factionId}`;
          if (msg.state.turn === prevTurn && prevGossipedReveals.has(gossipKey)) {
            this.gossipedReveals.add(gossipKey);
          }
        }
      }
    }

    // 2. Local faction's own commit & reveal (authenticated by localPendingReveal preimage)
    if (
      msg.state.turn === prevTurn &&
      this.isLocalActiveHuman() &&
      prevLocalPendingReveal !== null &&
      prevLocalPendingReveal.turn === msg.state.turn &&
      (!Object.hasOwn(incomingCommits, this.localFactionId) ||
        incomingCommits[this.localFactionId] === prevLocalPendingReveal.commitHash)
    ) {
      this.localPendingReveal = prevLocalPendingReveal;
      this.commitsByFaction.set(this.localFactionId, {
        peerId: this.localPeerId,
        commitHash: prevLocalPendingReveal.commitHash
      });
      deferredOutbound.push({
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: this.roomId,
        type: "TURN_COMMIT",
        turn: this.state.turn,
        peerId: this.localPeerId,
        factionId: this.localFactionId,
        commitHash: prevLocalPendingReveal.commitHash
      });
      this.localRevealEmitted = false;
    }

    // 3. Other active HUMAN factions: ONLY preserve directly-received DTLS commits/reveals
    //    (and SHA-256 preimage-proven reveals matching those directly-received commits!)
    for (const [factionId, slot] of activeHumanSlotByFaction.entries()) {
      if (factionId === coordFactionId || factionId === this.localFactionId) continue;
      const peerId = slot.peerId!;
      if (msg.state.turn === prevTurn) {
        const prevCommit = prevCommitsByFaction.get(factionId);
        if (prevCommit !== undefined && prevCommit.peerId === peerId) {
          this.commitsByFaction.set(factionId, prevCommit);
          const prevReveal = prevVerifiedRevealsByFaction.get(factionId);
          if (
            prevReveal !== undefined &&
            prevReveal.turn === msg.state.turn &&
            prevReveal.peerId === peerId &&
            computeTurnCommitHash(
              this.roomId,
              prevReveal.turn,
              prevReveal.peerId,
              prevReveal.factionId,
              prevReveal.commands,
              prevReveal.nonce
            ) === prevCommit.commitHash
          ) {
            this.revealsByFaction.set(
              factionId,
              prevRevealsByFaction.get(factionId) ?? prevReveal.commands
            );
            this.verifiedRevealsByFaction.set(factionId, prevReveal);
            const gossipKey = `${prevReveal.turn}\0${prevReveal.factionId}`;
            if (prevGossipedReveals.has(gossipKey)) {
              this.gossipedReveals.add(gossipKey);
            }
          }
        }
      } else if (msg.state.turn === prevTurn + 1) {
        const bufferedCommit = prevNextTurnCommitBuffer.get(peerId);
        if (
          bufferedCommit !== undefined &&
          bufferedCommit.turn === msg.state.turn &&
          bufferedCommit.factionId === factionId &&
          bufferedCommit.peerId === peerId
        ) {
          this.commitsByFaction.set(factionId, {
            peerId: bufferedCommit.peerId,
            commitHash: bufferedCommit.commitHash
          });
        }
      }

      if (!this.commitsByFaction.has(factionId)) {
        const cachedCommit = this.pendingResyncCommits.get(peerId)?.get(msg.state.turn);
        if (
          cachedCommit !== undefined &&
          cachedCommit.turn === msg.state.turn &&
          cachedCommit.factionId === factionId &&
          cachedCommit.peerId === peerId
        ) {
          this.commitsByFaction.set(factionId, {
            peerId: cachedCommit.peerId,
            commitHash: cachedCommit.commitHash
          });
        }
      }

      const activeCommit = this.commitsByFaction.get(factionId);
      if (activeCommit !== undefined && !this.revealsByFaction.has(factionId)) {
        const directOrVerifiedReveal = this.pendingResyncReveals.get(peerId)?.get(msg.state.turn);
        const cachedReveal =
          directOrVerifiedReveal !== undefined &&
          directOrVerifiedReveal.turn === msg.state.turn &&
          directOrVerifiedReveal.peerId === peerId &&
          directOrVerifiedReveal.factionId === factionId &&
          computeTurnCommitHash(
            this.roomId,
            directOrVerifiedReveal.turn,
            directOrVerifiedReveal.peerId,
            directOrVerifiedReveal.factionId,
            directOrVerifiedReveal.commands,
            directOrVerifiedReveal.nonce
          ) === activeCommit.commitHash &&
          validateMpRevealCommands(
            directOrVerifiedReveal.commands,
            directOrVerifiedReveal.factionId
          ) === null
            ? directOrVerifiedReveal
            : this.consumeMatchingUnverifiedRelayedReveal(
                peerId,
                factionId,
                msg.state.turn,
                activeCommit.commitHash
              );
        if (cachedReveal !== undefined) {
          const copy: TurnRevealMessage = {
            protocolVersion: MP_PROTOCOL_VERSION,
            roomId: this.roomId,
            type: "TURN_REVEAL",
            turn: cachedReveal.turn,
            peerId: cachedReveal.peerId,
            factionId: cachedReveal.factionId,
            commands: [...cachedReveal.commands],
            nonce: cachedReveal.nonce
          };
          this.revealsByFaction.set(factionId, copy.commands);
          this.verifiedRevealsByFaction.set(factionId, copy);
        } else {
          const incReveal = incomingRevealByFaction.get(factionId);
          if (
            incReveal !== undefined &&
            incReveal.peerId === peerId &&
            computeTurnCommitHash(
              this.roomId,
              msg.state.turn,
              incReveal.peerId,
              incReveal.factionId,
              incReveal.commands,
              incReveal.nonce
            ) === activeCommit.commitHash &&
            validateMpRevealCommands(incReveal.commands, incReveal.factionId) === null
          ) {
            const copy: TurnRevealMessage = {
              protocolVersion: MP_PROTOCOL_VERSION,
              roomId: this.roomId,
              type: "TURN_REVEAL",
              turn: incReveal.turn,
              peerId: incReveal.peerId,
              factionId: incReveal.factionId,
              commands: [...incReveal.commands],
              nonce: incReveal.nonce
            };
            this.revealsByFaction.set(factionId, copy.commands);
            this.verifiedRevealsByFaction.set(factionId, copy);
          }
        }
      }
    }

    // 4. Restore T+1 buffers on ANY same-turn snapshot (and from pendingResync* for msg.state.turn + 1)
    const nextTurn = this.state.turn + 1;
    if (msg.state.turn === prevTurn) {
      for (const [peerId, commit] of prevNextTurnCommitBuffer.entries()) {
        const slot = activeHumanSlotByFaction.get(commit.factionId);
        if (commit.turn === nextTurn && slot !== undefined && slot.peerId === peerId) {
          this.nextTurnCommitBuffer.set(peerId, commit);
        }
      }
      for (const [peerId, ack] of prevNextTurnAckBuffer.entries()) {
        if (ack.turn === nextTurn && activeHumanPeers.has(peerId)) {
          this.nextTurnAckBuffer.set(peerId, ack);
        }
      }
      for (const [voteKey, vote] of prevNextTurnVoteBuffer.entries()) {
        const targetSlot = activeHumanSlotByFaction.get(vote.targetFactionId);
        if (
          vote.turn === nextTurn &&
          targetSlot !== undefined &&
          activeHumanPeers.has(vote.voterPeerId) &&
          vote.voterPeerId !== targetSlot.peerId
        ) {
          this.nextTurnVoteBuffer.set(voteKey, vote);
        }
      }
    }
    for (const [peerId, peerCommits] of this.pendingResyncCommits.entries()) {
      const commit = peerCommits.get(nextTurn);
      if (!commit) continue;
      const slot = activeHumanSlotByFaction.get(commit.factionId);
      if (
        commit.turn === nextTurn &&
        slot !== undefined &&
        slot.peerId === peerId &&
        !this.nextTurnCommitBuffer.has(peerId)
      ) {
        this.nextTurnCommitBuffer.set(peerId, commit);
      }
    }
    for (const [peerId, peerVotes] of this.pendingResyncVotes.entries()) {
      const turnVotes = peerVotes.get(nextTurn);
      if (!turnVotes || !activeHumanPeers.has(peerId)) continue;
      for (const vote of turnVotes.values()) {
        const targetSlot = activeHumanSlotByFaction.get(vote.targetFactionId);
        if (
          vote.turn === nextTurn &&
          targetSlot !== undefined &&
          vote.voterPeerId === peerId &&
          vote.voterPeerId !== targetSlot.peerId
        ) {
          this.nextTurnVoteBuffer.set(`${vote.voterPeerId}\0${vote.targetFactionId}`, vote);
        }
      }
    }

    // 5. Authenticated-only botTakeoverVotes:
    //    - Coordinator's own votes from msg.pendingBotTakeoverVotes (DTLS-authenticated)
    //    - On msg.state.turn === prevTurn: ALL directly-received prevBotTakeoverVotes (filtered to still-HUMAN targets & voters)
    //    - On msg.state.turn === prevTurn + 1: ALL directly-received prevNextTurnVoteBuffer entries for msg.state.turn
    //    - On ANY turn: ALL directly-received pendingResyncVotes entries for msg.state.turn
    this.botTakeoverVotes.clear();
    for (const [factionId, voters] of Object.entries(msg.pendingBotTakeoverVotes)) {
      const targetSlot = activeHumanSlotByFaction.get(factionId);
      if (!targetSlot || targetSlot.peerId === msg.fromCoordinatorId) continue;
      if (voters.includes(msg.fromCoordinatorId)) {
        this.recordBotTakeoverVote(factionId, msg.fromCoordinatorId);
      }
    }
    if (msg.state.turn === prevTurn) {
      for (const [factionId, prevVoters] of prevBotTakeoverVotes.entries()) {
        const targetSlot = activeHumanSlotByFaction.get(factionId);
        if (!targetSlot) continue;
        for (const voter of prevVoters) {
          if (activeHumanPeers.has(voter) && voter !== targetSlot.peerId) {
            this.recordBotTakeoverVote(factionId, voter);
          }
        }
      }
    } else if (msg.state.turn === prevTurn + 1) {
      for (const bufferedVote of prevNextTurnVoteBuffer.values()) {
        if (bufferedVote.turn !== msg.state.turn) continue;
        const targetSlot = activeHumanSlotByFaction.get(bufferedVote.targetFactionId);
        if (!targetSlot) continue;
        if (
          activeHumanPeers.has(bufferedVote.voterPeerId) &&
          bufferedVote.voterPeerId !== targetSlot.peerId
        ) {
          this.recordBotTakeoverVote(bufferedVote.targetFactionId, bufferedVote.voterPeerId);
        }
      }
    }
    for (const [peerId, peerVotes] of this.pendingResyncVotes.entries()) {
      const turnVotes = peerVotes.get(msg.state.turn);
      if (!turnVotes || !activeHumanPeers.has(peerId)) continue;
      for (const vote of turnVotes.values()) {
        const targetSlot = activeHumanSlotByFaction.get(vote.targetFactionId);
        if (!targetSlot) continue;
        if (vote.voterPeerId === peerId && vote.voterPeerId !== targetSlot.peerId) {
          this.recordBotTakeoverVote(vote.targetFactionId, vote.voterPeerId);
        }
      }
    }
    this.prunePendingResyncMessages(this.state.turn - 1);
    for (const factionId of [...this.botTakeoverVotes.keys()].sort(compareCodeUnits)) {
      this.tryApplyBotTakeover(factionId);
    }
    if (msg.state.turn !== prevTurn) {
      this.localCurrentTurnTakeoverTargets.clear();
    } else {
      for (const targetFactionId of [...this.localCurrentTurnTakeoverTargets]) {
        const slot = this.slots.find((s) => s.factionId === targetFactionId);
        const hasActiveLocalVote =
          this.botTakeoverVotes.get(targetFactionId)?.has(this.localPeerId) === true;
        const isEvictedThisTurn =
          slot !== undefined &&
          slot.controller === "BOT" &&
          slot.evictedAtTurn === this.state.turn;
        if (!hasActiveLocalVote && !isEvictedThisTurn) {
          this.localCurrentTurnTakeoverTargets.delete(targetFactionId);
        }
      }
    }

    this.coordinatorPeerId = electCoordinator(this.slots);
    const migratedCoordinator =
      this.coordinatorPeerId !== prevCoordinator ? this.coordinatorPeerId : undefined;

    const outbound: P2PWireMessage[] = [];
    if (this.isLocalActiveHuman()) {
      const latestEntry = this.turnHashChain[this.turnHashChain.length - 1]!;
      const ackSet = new Set<PeerId>([this.localPeerId]);
      this.ackedPeersByTurn.set(this.state.turn, ackSet);
      this.pruneAckedPeers();

      outbound.push({
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: this.roomId,
        type: "STATE_HASH_ACK",
        turn: this.state.turn,
        peerId: this.localPeerId,
        stateHash: this.stateHash,
        chainHash: latestEntry.chainHash,
        slotsHash: computeSlotsHash(this.slots)
      });
      outbound.push(...deferredOutbound);
    } else {
      this.pruneAckedPeers();
    }

    this.phase = this.allHumanSlotsCommitted() ? "REVEALING" : "PLANNING";
    const outcome = this.advanceProtocolState(outbound);
    const finalMigrated =
      outcome.migratedCoordinator !== undefined
        ? outcome.migratedCoordinator
        : migratedCoordinator;
    return buildStepResult(outbound, outcome.turnResolved, finalMigrated, outcome.violation, true);
  }

  private canAllowUnattestedMajorityExtension(
    msg: SnapshotSyncMessage,
    highestMajority: {
      readonly turn: number;
      readonly stateHash: string;
      readonly chainHash: string;
      readonly slotsHash: string;
    }
  ): boolean {
    if (this.phase === "DESYNCED") {
      return false;
    }
    if (
      this.mismatchingAckPeers.has(msg.fromCoordinatorId) ||
      this.desyncInfo?.peerId === msg.fromCoordinatorId
    ) {
      return false;
    }
    const senderAckAtMajority = this.aheadAckByPeer
      .get(msg.fromCoordinatorId)
      ?.get(highestMajority.turn);
    if (
      senderAckAtMajority !== undefined &&
      (senderAckAtMajority.stateHash !== highestMajority.stateHash ||
        senderAckAtMajority.chainHash !== highestMajority.chainHash ||
        senderAckAtMajority.slotsHash !== highestMajority.slotsHash)
    ) {
      return false;
    }
    const connectedRemoteHumans = this.slots
      .filter(
        (s) =>
          s.controller === "HUMAN" &&
          s.peerId !== null &&
          s.peerId !== this.localPeerId &&
          s.connectionState === "CONNECTED"
      )
      .map((s) => s.peerId!);
    if (
      connectedRemoteHumans.length !== 1 ||
      connectedRemoteHumans[0] !== msg.fromCoordinatorId
    ) {
      return false;
    }
    for (const s of this.slots) {
      const remoteId = s.peerId ?? s.originalPeerId;
      if (
        remoteId !== null &&
        remoteId !== this.localPeerId &&
        remoteId !== msg.fromCoordinatorId &&
        (s.connectionState === "CONNECTED" ||
          (s.originalPeerId !== null &&
            (this.desyncEvictedConnectedPeers.has(s.originalPeerId) ||
              this.currentTurnEvictedConnectedPeers.has(s.originalPeerId) ||
              this.prevTurnEvictedConnectedPeers.has(s.originalPeerId))))
      ) {
        return false;
      }
    }
    for (const s of msg.slots) {
      const remoteId = s.peerId ?? s.originalPeerId;
      if (
        remoteId !== null &&
        remoteId !== this.localPeerId &&
        remoteId !== msg.fromCoordinatorId &&
        s.connectionState === "CONNECTED"
      ) {
        return false;
      }
    }
    return true;
  }

  private hasLowerIdHumanConnectedInLocalSlots(
    incomingSlots: readonly PeerSlot[],
    candidatePeerId: PeerId
  ): boolean {
    for (const s of incomingSlots) {
      if (
        s.controller === "HUMAN" &&
        s.peerId !== null &&
        s.peerId !== this.localPeerId &&
        compareCodeUnits(s.peerId, candidatePeerId) < 0
      ) {
        const lowerPeerId = s.peerId;
        const sLocal = this.slots.find(
          (localSlot) =>
            (localSlot.controller === "HUMAN" &&
              localSlot.peerId === lowerPeerId &&
              localSlot.connectionState === "CONNECTED") ||
            (localSlot.controller === "BOT" &&
              localSlot.originalPeerId === lowerPeerId &&
              (this.desyncEvictedConnectedPeers.has(lowerPeerId) ||
                this.currentTurnEvictedConnectedPeers.has(lowerPeerId) ||
                this.prevTurnEvictedConnectedPeers.has(lowerPeerId)))
        );
        if (sLocal !== undefined) {
          return true;
        }
      }
    }
    return false;
  }

  private flushUngossipedVerifiedReveals(outbound: P2PWireMessage[]): void {
    for (const [factionId, reveal] of this.verifiedRevealsByFaction.entries()) {
      if (reveal.turn !== this.state.turn) continue;
      const slot = this.slots.find((s) => s.factionId === factionId);
      if (!slot || slot.controller !== "HUMAN") continue;
      const gossipKey = `${reveal.turn}\0${factionId}`;
      if (this.gossipedReveals.has(gossipKey)) continue;
      this.gossipedReveals.add(gossipKey);
      outbound.push(reveal);
    }
  }

  private areSnapshotSlotsImmutableCompatible(
    incoming: readonly PeerSlot[],
    hasTurnMajority = false,
    incomingTurn = this.state.turn
  ): boolean {
    if (incoming.length !== this.slots.length) return false;
    for (let i = 0; i < this.slots.length; i++) {
      const cur = this.slots[i]!;
      const inc = incoming[i]!;
      if (
        inc.slot !== cur.slot ||
        inc.factionId !== cur.factionId ||
        inc.factionName !== cur.factionName ||
        inc.originalPeerId !== cur.originalPeerId
      ) {
        return false;
      }
      if (inc.controller === "BOT") {
        if (inc.peerId !== null) return false;
        if (inc.connectionState !== "DISCONNECTED") return false;
        const expectedPersonality =
          cur.originalPeerId === null
            ? cur.botPersonality
            : BOT_PERSONALITIES[inc.slot % BOT_PERSONALITIES.length]!;
        if (inc.botPersonality !== expectedPersonality) return false;
        if (
          !hasTurnMajority &&
          cur.controller === "BOT" &&
          (inc.evictedAtTurn ?? null) !== (cur.evictedAtTurn ?? null)
        ) {
          return false;
        }
      } else {
        if (cur.originalPeerId === null) return false;
        if (cur.controller === "BOT") {
          const isAheadOrDesynced = incomingTurn > this.state.turn || this.phase === "DESYNCED";
          const canRestoreFromRecentEviction =
            isAheadOrDesynced &&
            hasTurnMajority &&
            (this.currentTurnEvictedPeers.has(cur.originalPeerId) ||
              this.prevTurnEvictedPeers.has(cur.originalPeerId));
          const canRestoreFromPrevTurnEvictedSlot =
            incomingTurn > this.state.turn &&
            hasTurnMajority &&
            cur.evictedAtTurn === this.state.turn - 1;
          const canRestoreInDesynced =
            this.phase === "DESYNCED" &&
            (hasTurnMajority || this.getEligibleRemotePeerSlots().length < 2);
          if (
            !canRestoreInDesynced &&
            !canRestoreFromRecentEviction &&
            !canRestoreFromPrevTurnEvictedSlot
          ) {
            return false;
          }
        }
        if (inc.peerId !== cur.originalPeerId) return false;
      }
    }
    return true;
  }

  private buildSnapshotSyncMessage(targetPeerId: PeerId): SnapshotSyncMessage {
    const pendingVotes: Record<FactionId, readonly PeerId[]> = {};
    for (const [factionId, voters] of this.botTakeoverVotes.entries()) {
      if (voters.size > 0) {
        pendingVotes[factionId] = [...voters].sort(compareCodeUnits);
      }
    }

    const pendingCommits: Record<FactionId, string> = {};
    for (const factionId of [...this.commitsByFaction.keys()].sort(compareCodeUnits)) {
      const entry = this.commitsByFaction.get(factionId)!;
      pendingCommits[factionId] = entry.commitHash;
    }

    const pendingReveals: TurnRevealMessage[] = [];
    if (this.allHumanSlotsCommitted()) {
      for (const factionId of [...this.verifiedRevealsByFaction.keys()].sort(compareCodeUnits)) {
        const rev = this.verifiedRevealsByFaction.get(factionId)!;
        if (rev.turn !== this.state.turn) continue;
        pendingReveals.push({
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: this.roomId,
          type: "TURN_REVEAL",
          turn: rev.turn,
          peerId: rev.peerId,
          factionId: rev.factionId,
          commands: [...rev.commands],
          nonce: rev.nonce
        });
      }
    }

    return this.mapDefinition !== undefined
      ? {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: this.roomId,
          type: "SNAPSHOT_SYNC",
          fromCoordinatorId: this.localPeerId,
          targetPeerId,
          state: this.state,
          mapDefinition: this.mapDefinition,
          slots: this.slots.map((s) => ({ ...s })),
          turnHashChain: this.turnHashChain.map((e) => ({ ...e })),
          pendingBotTakeoverVotes: pendingVotes,
          pendingCommits,
          pendingReveals
        }
      : {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: this.roomId,
          type: "SNAPSHOT_SYNC",
          fromCoordinatorId: this.localPeerId,
          targetPeerId,
          state: this.state,
          slots: this.slots.map((s) => ({ ...s })),
          turnHashChain: this.turnHashChain.map((e) => ({ ...e })),
          pendingBotTakeoverVotes: pendingVotes,
          pendingCommits,
          pendingReveals
        };
  }

  private restoreDisconnectedHumanSlot(slotIdx: number, peerId: PeerId): void {
    const slot = this.slots[slotIdx]!;
    if (slot.controller !== "HUMAN" || slot.peerId !== peerId) {
      return;
    }
    this.slots[slotIdx] = {
      ...slot,
      connectionState: "CONNECTED"
    };
  }

  private recordBotTakeoverVote(targetFactionId: FactionId, voterPeerId: PeerId): void {
    let voters = this.botTakeoverVotes.get(targetFactionId);
    if (!voters) {
      voters = new Set<PeerId>();
      this.botTakeoverVotes.set(targetFactionId, voters);
    }
    voters.add(voterPeerId);
  }

  private tryApplyBotTakeover(targetFactionId: FactionId): boolean {
    const targetIdx = this.slots.findIndex((s) => s.factionId === targetFactionId);
    if (targetIdx === -1) return false;
    const targetSlot = this.slots[targetIdx]!;
    if (targetSlot.controller !== "HUMAN") {
      return false;
    }

    const nonTargetHumanPeers = new Set<PeerId>();
    for (const s of this.slots) {
      if (s.controller === "HUMAN" && s.factionId !== targetFactionId && s.peerId !== null) {
        nonTargetHumanPeers.add(s.peerId);
      }
    }
    if (nonTargetHumanPeers.size === 0) return false;

    const voters = this.botTakeoverVotes.get(targetFactionId);
    if (!voters) return false;

    let validVoteCount = 0;
    for (const v of voters) {
      if (nonTargetHumanPeers.has(v)) {
        validVoteCount++;
      }
    }

    const evictedThisTurnPeers = new Set<PeerId>(this.currentTurnEvictedPeers);
    for (const s of this.slots) {
      if (
        s.controller === "BOT" &&
        s.originalPeerId !== null &&
        s.evictedAtTurn === this.state.turn
      ) {
        evictedThisTurnPeers.add(s.originalPeerId);
      }
    }
    const startOfTurnNonTargetCount =
      nonTargetHumanPeers.size + evictedThisTurnPeers.size;
    if (validVoteCount <= startOfTurnNonTargetCount / 2) {
      return false;
    }

    const personality: BotPersonality =
      targetSlot.botPersonality ??
      BOT_PERSONALITIES[targetSlot.slot % BOT_PERSONALITIES.length]!;
    const departedPeerId = targetSlot.peerId;
    const evictedOriginalPeerId = targetSlot.originalPeerId ?? departedPeerId;
    const wasConnectedBeforeEviction = targetSlot.connectionState === "CONNECTED";

    this.supersededSameTurnSlotsHashes.add(computeSlotsHash(this.slots));

    this.slots[targetIdx] = {
      ...targetSlot,
      controller: "BOT",
      peerId: null,
      originalPeerId: evictedOriginalPeerId,
      connectionState: "DISCONNECTED",
      botPersonality: personality,
      evictedAtTurn: this.state.turn
    };

    if (evictedOriginalPeerId !== null) {
      this.currentTurnEvictedPeers.add(evictedOriginalPeerId);
      if (wasConnectedBeforeEviction) {
        this.currentTurnEvictedConnectedPeers.add(evictedOriginalPeerId);
        if (evictedOriginalPeerId !== this.localPeerId) {
          this.connectedEvictedPeers.add(evictedOriginalPeerId);
        }
      } else {
        this.currentTurnEvictedConnectedPeers.delete(evictedOriginalPeerId);
        this.connectedEvictedPeers.delete(evictedOriginalPeerId);
      }
      if (this.phase === "DESYNCED") {
        this.desyncEvictedPeers.add(evictedOriginalPeerId);
        if (wasConnectedBeforeEviction) {
          this.desyncEvictedConnectedPeers.add(evictedOriginalPeerId);
        } else {
          this.desyncEvictedConnectedPeers.delete(evictedOriginalPeerId);
        }
      }
    }

    const evictedPeerIds = new Set<PeerId>();
    if (departedPeerId !== null) evictedPeerIds.add(departedPeerId);
    if (targetSlot.originalPeerId !== null) evictedPeerIds.add(targetSlot.originalPeerId);

    const archivedCommit = this.commitsByFaction.get(targetFactionId);
    if (
      archivedCommit !== undefined &&
      departedPeerId !== null &&
      departedPeerId !== this.localPeerId &&
      archivedCommit.peerId === departedPeerId
    ) {
      this.recordPendingResyncCommit(
        {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: this.roomId,
          type: "TURN_COMMIT",
          turn: this.state.turn,
          peerId: archivedCommit.peerId,
          factionId: targetFactionId,
          commitHash: archivedCommit.commitHash
        },
        true
      );
    }
    const archivedReveal = this.verifiedRevealsByFaction.get(targetFactionId);
    if (
      archivedReveal !== undefined &&
      departedPeerId !== null &&
      departedPeerId !== this.localPeerId &&
      archivedReveal.peerId === departedPeerId &&
      archivedReveal.turn === this.state.turn
    ) {
      this.recordPendingResyncReveal(archivedReveal, true);
    }

    this.botTakeoverVotes.delete(targetFactionId);
    for (const evictedId of evictedPeerIds) {
      for (const [fId, fVoters] of this.botTakeoverVotes.entries()) {
        if (fVoters.has(evictedId)) {
          if (evictedId !== this.localPeerId) {
            this.recordPendingResyncVote(
              {
                protocolVersion: MP_PROTOCOL_VERSION,
                roomId: this.roomId,
                type: "VOTE_BOT_TAKEOVER",
                turn: this.state.turn,
                targetFactionId: fId,
                voterPeerId: evictedId
              },
              true
            );
          }
          fVoters.delete(evictedId);
          if (fVoters.size === 0) {
            this.botTakeoverVotes.delete(fId);
          }
        }
      }
      const bufferedNextCommit = this.nextTurnCommitBuffer.get(evictedId);
      if (bufferedNextCommit !== undefined && evictedId !== this.localPeerId) {
        this.recordPendingResyncCommit(bufferedNextCommit);
      }
      this.nextTurnAckBuffer.delete(evictedId);
      this.nextTurnCommitBuffer.delete(evictedId);
      if (this.mismatchingAckPeers.delete(evictedId)) {
        this.aheadAckByPeer.delete(evictedId);
      }
    }
    for (const [voteKey, bufferedVote] of this.nextTurnVoteBuffer.entries()) {
      if (
        evictedPeerIds.has(bufferedVote.voterPeerId) ||
        bufferedVote.targetFactionId === targetFactionId
      ) {
        if (bufferedVote.voterPeerId !== this.localPeerId) {
          this.recordPendingResyncVote(bufferedVote);
        }
        this.nextTurnVoteBuffer.delete(voteKey);
      }
    }

    // Drop any partial commit/reveal from the taken-over peer so commitsHash stays identical across peers
    this.commitsByFaction.delete(targetFactionId);
    this.revealsByFaction.delete(targetFactionId);
    this.verifiedRevealsByFaction.delete(targetFactionId);
    if (this.localPendingReveal && this.localPendingReveal.turn === this.state.turn) {
      this.localRevealEmitted = false;
    }

    if (this.phase === "DESYNCED") {
      for (const peerId of [...this.mismatchingAckPeers.keys()]) {
        const stillActiveHuman = this.slots.some(
          (s) => s.controller === "HUMAN" && s.peerId === peerId
        );
        if (!stillActiveHuman) {
          this.mismatchingAckPeers.delete(peerId);
          this.aheadAckByPeer.delete(peerId);
        }
      }
      if (this.desyncInfo !== null && evictedPeerIds.has(this.desyncInfo.peerId)) {
        if (this.mismatchingAckPeers.size === 0) {
          this.desyncInfo = null;
          this.phase = this.allHumanSlotsCommitted() ? "REVEALING" : "PLANNING";
          this.awaitingReconnectSync = false;
          this.awaitingReconnectRequestTurn = null;
          this.lastSupersededReconnectFromTurn = null;
          this.lastSupersededReconnectCoordinator = null;
          for (const s of this.slots) {
            if (
              s.controller === "BOT" &&
              s.originalPeerId !== null &&
              s.evictedAtTurn !== this.state.turn - 1 &&
              !this.prevTurnEvictedPeers.has(s.originalPeerId) &&
              !this.currentTurnEvictedPeers.has(s.originalPeerId)
            ) {
              this.aheadAckByPeer.delete(s.originalPeerId);
            }
          }
          for (const evictedId of evictedPeerIds) {
            this.aheadAckByPeer.delete(evictedId);
          }
          this.desyncEvictedPeers.clear();
          this.desyncEvictedConnectedPeers.clear();
          this.pruneAheadAcks(this.state.turn);
          this.prunePendingResyncMessages(this.state.turn - 1);
        } else {
          const remainingPeerId = [...this.mismatchingAckPeers.keys()].sort(compareCodeUnits)[0]!;
          this.desyncInfo = this.mismatchingAckPeers.get(remainingPeerId)!;
        }
      }
    }

    // Re-evaluate remaining pending votes in canonical faction order now that nonTargetHumanCount changed
    const pendingTargets = [...this.botTakeoverVotes.keys()].sort(compareCodeUnits);
    for (const otherFactionId of pendingTargets) {
      this.tryApplyBotTakeover(otherFactionId);
    }
    return true;
  }

  private isLocalActiveHuman(): boolean {
    return this.slots.some(
      (s) => s.controller === "HUMAN" && s.peerId === this.localPeerId
    );
  }

  private getRequiredHumanSlots(): readonly PeerSlot[] {
    return this.slots.filter((s) => s.controller === "HUMAN");
  }

  private allHumanSlotsCommitted(): boolean {
    const humanSlots = this.getRequiredHumanSlots();
    if (humanSlots.length === 0) return false;
    for (const s of humanSlots) {
      if (!this.commitsByFaction.has(s.factionId)) {
        return false;
      }
    }
    return true;
  }

  private allHumanSlotsRevealed(): boolean {
    const humanSlots = this.getRequiredHumanSlots();
    if (humanSlots.length === 0) return false;
    for (const s of humanSlots) {
      if (!this.revealsByFaction.has(s.factionId)) {
        return false;
      }
    }
    return true;
  }

  private advanceProtocolState(outbound: P2PWireMessage[]): AdvanceProtocolOutcome {
    if (this.phase === "DESYNCED") {
      return {};
    }

    if (this.allHumanSlotsCommitted()) {
      this.phase = "REVEALING";
      if (
        this.localPendingReveal &&
        this.localPendingReveal.turn === this.state.turn &&
        !this.localRevealEmitted
      ) {
        this.localRevealEmitted = true;
        const localRevealMsg: TurnRevealMessage = {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: this.roomId,
          type: "TURN_REVEAL",
          turn: this.localPendingReveal.turn,
          peerId: this.localPeerId,
          factionId: this.localFactionId,
          commands: this.localPendingReveal.commands,
          nonce: this.localPendingReveal.nonce
        };
        this.revealsByFaction.set(this.localFactionId, this.localPendingReveal.commands);
        this.verifiedRevealsByFaction.set(this.localFactionId, localRevealMsg);
        this.gossipedReveals.add(`${this.localPendingReveal.turn}\0${this.localFactionId}`);
        outbound.push(localRevealMsg);
      }
      if (this.isLocalActiveHuman()) {
        this.flushUngossipedVerifiedReveals(outbound);
      }
    }

    if (this.phase === "REVEALING" && this.allHumanSlotsRevealed()) {
      return this.resolveCurrentTurn(outbound);
    }

    return {};
  }

  private hasAllVerifiedTurnRevealsForLocalResolution(): boolean {
    const humanSlots = this.getRequiredHumanSlots();
    if (humanSlots.length === 0) return false;
    for (const slot of humanSlots) {
      const committed = this.commitsByFaction.get(slot.factionId);
      if (committed === undefined) return false;
      if (this.revealsByFaction.has(slot.factionId)) continue;
      if (
        slot.factionId === this.localFactionId &&
        this.localPendingReveal !== null &&
        this.localPendingReveal.turn === this.state.turn &&
        this.localPendingReveal.commitHash === committed.commitHash
      ) {
        continue;
      }
      return false;
    }
    return true;
  }

  private computeLocalTurnResolution(): {
    readonly result: TurnResult;
    readonly nextEntry: TurnHashChainEntry;
  } {
    const humanSlots = this.getRequiredHumanSlots()
      .slice()
      .sort((a, b) => compareCodeUnits(a.factionId, b.factionId));

    const commitEntries: Array<{ readonly factionId: FactionId; readonly commitHash: string }> = [];
    const humanCommands: GameCommand[] = [];

    for (const slot of humanSlots) {
      const committed = this.commitsByFaction.get(slot.factionId)!;
      commitEntries.push({ factionId: slot.factionId, commitHash: committed.commitHash });
      const cmds =
        this.revealsByFaction.get(slot.factionId) ??
        (slot.factionId === this.localFactionId &&
        this.localPendingReveal !== null &&
        this.localPendingReveal.turn === this.state.turn &&
        this.localPendingReveal.commitHash === committed.commitHash
          ? this.localPendingReveal.commands
          : []);
      for (const cmd of cmds) {
        humanCommands.push(cmd);
      }
    }

    const commitsHash = computeCommitsRootHash(commitEntries);

    const slotsByFaction = new Map<FactionId, PeerSlot>();
    let hasBotSlots = false;
    for (const slot of this.slots) {
      slotsByFaction.set(slot.factionId, slot);
      if (slot.controller === "BOT") {
        hasBotSlots = true;
      }
    }

    let botCommands: readonly GameCommand[] = [];
    if (hasBotSlots) {
      const plannerViewState: GameState = {
        ...this.state,
        factions: this.state.factions.map((f) => {
          const slot = slotsByFaction.get(f.id);
          if (!slot || slot.controller === "HUMAN") {
            return {
              ...f,
              isHuman: true,
              botPersonality: null
            };
          }
          return {
            ...f,
            isHuman: false,
            botPersonality:
              slot.botPersonality ??
              f.botPersonality ??
              BOT_PERSONALITIES[slot.slot % BOT_PERSONALITIES.length]!
          };
        })
      };
      botCommands = this.planner.planAllBotsTurn(plannerViewState, this.hexMap, humanCommands);
    }

    const allCommands: readonly GameCommand[] =
      botCommands.length > 0 ? [...humanCommands, ...botCommands] : humanCommands;

    const result = applyTurnBatch(
      this.state,
      { turn: this.state.turn, commands: allCommands },
      this.hexMap,
      { skipInvalidCommands: true }
    );

    const nextEntry = appendTurnHashChainEntry(
      this.turnHashChain,
      result.state,
      commitsHash,
      result.stateHash
    );

    return { result, nextEntry };
  }

  private canCryptographicallyVerifyNextTurnSnapshot(
    msg: SnapshotSyncMessage,
    computedStateHash: string,
    incomingChainHash: string,
    incomingSlotsHash: string
  ): boolean {
    if (msg.state.turn !== this.state.turn + 1) {
      return false;
    }
    if (incomingSlotsHash !== computeSlotsHash(this.slots)) {
      return false;
    }
    if (msg.turnHashChain.length !== this.turnHashChain.length + 1) {
      return false;
    }
    for (let i = 0; i < this.turnHashChain.length; i++) {
      const localEntry = this.turnHashChain[i]!;
      const incEntry = msg.turnHashChain[i]!;
      if (
        incEntry.turn !== localEntry.turn ||
        incEntry.stateHash !== localEntry.stateHash ||
        incEntry.chainHash !== localEntry.chainHash
      ) {
        return false;
      }
    }
    if (!this.hasAllVerifiedTurnRevealsForLocalResolution()) {
      return false;
    }
    const { result, nextEntry } = this.computeLocalTurnResolution();
    return (
      result.state.turn === msg.state.turn &&
      result.stateHash === computedStateHash &&
      nextEntry.chainHash === incomingChainHash
    );
  }

  private tryResolveVerifiedNextTurnFromDesync(
    outbound: P2PWireMessage[]
  ): AdvanceProtocolOutcome | null {
    if (this.phase !== "DESYNCED") {
      return null;
    }
    const eligibleRemoteSlots = this.getEligibleRemotePeerSlots();
    const eligibleRemoteCount = eligibleRemoteSlots.length;
    if (eligibleRemoteCount === 0) {
      return null;
    }
    const minAttestors = Math.max(2, Math.floor(eligibleRemoteCount / 2) + 1);
    if (this.mismatchingAckPeers.size >= minAttestors) {
      return null;
    }
    if (!this.hasAllVerifiedTurnRevealsForLocalResolution()) {
      return null;
    }
    const nextTurn = this.state.turn + 1;
    const candidateAcks: Array<{ readonly stateHash: string; readonly chainHash: string }> = [];
    for (const slot of eligibleRemoteSlots) {
      const peerId = slot.controller === "HUMAN" ? slot.peerId! : slot.originalPeerId!;
      if (this.mismatchingAckPeers.has(peerId)) continue;
      const ack = this.aheadAckByPeer.get(peerId)?.get(nextTurn);
      if (ack !== undefined) {
        candidateAcks.push(ack);
      }
    }
    if (candidateAcks.length === 0) {
      return null;
    }
    const maj = this.getMajorityAheadAttestation();
    if (maj !== null && maj.turn !== nextTurn) {
      return null;
    }
    const { result, nextEntry } = this.computeLocalTurnResolution();
    if (
      maj !== null &&
      (maj.turn !== nextTurn ||
        maj.stateHash !== result.stateHash ||
        maj.chainHash !== nextEntry.chainHash)
    ) {
      return null;
    }
    const hasMatchingNonOffendingAck = candidateAcks.some(
      (ack) => ack.stateHash === result.stateHash && ack.chainHash === nextEntry.chainHash
    );
    if (!hasMatchingNonOffendingAck) {
      return null;
    }

    this.phase = "REVEALING";
    this.desyncInfo = null;
    this.mismatchingAckPeers.clear();
    this.desyncEvictedPeers.clear();
    this.desyncEvictedConnectedPeers.clear();

    if (
      this.localPendingReveal !== null &&
      this.localPendingReveal.turn === this.state.turn &&
      !this.revealsByFaction.has(this.localFactionId)
    ) {
      const localRevealMsg: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: this.roomId,
        type: "TURN_REVEAL",
        turn: this.localPendingReveal.turn,
        peerId: this.localPeerId,
        factionId: this.localFactionId,
        commands: this.localPendingReveal.commands,
        nonce: this.localPendingReveal.nonce
      };
      this.revealsByFaction.set(this.localFactionId, this.localPendingReveal.commands);
      this.verifiedRevealsByFaction.set(this.localFactionId, localRevealMsg);
      if (!this.localRevealEmitted) {
        this.localRevealEmitted = true;
        this.gossipedReveals.add(`${this.localPendingReveal.turn}\0${this.localFactionId}`);
        outbound.push(localRevealMsg);
      }
    }

    if (this.isLocalActiveHuman()) {
      this.flushUngossipedVerifiedReveals(outbound);
    }

    return this.resolveCurrentTurn(outbound);
  }

  private resolveCurrentTurn(outbound: P2PWireMessage[]): AdvanceProtocolOutcome {
    const resolvedTurn = this.state.turn;
    const { result, nextEntry } = this.computeLocalTurnResolution();

    this.lastTurnNumber = resolvedTurn;
    this.lastTurnVerifiedReveals = new Map(this.verifiedRevealsByFaction);
    const resolvedReveals: TurnRevealMessage[] = [];
    for (const factionId of [...this.verifiedRevealsByFaction.keys()].sort(compareCodeUnits)) {
      const rev = this.verifiedRevealsByFaction.get(factionId)!;
      if (rev.turn !== resolvedTurn) continue;
      resolvedReveals.push({
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: this.roomId,
        type: "TURN_REVEAL",
        turn: rev.turn,
        peerId: rev.peerId,
        factionId: rev.factionId,
        commands: [...rev.commands],
        nonce: rev.nonce
      });
    }
    this.lastResolvedTurnReveals = {
      turn: resolvedTurn,
      reveals: resolvedReveals
    };

    this.state = result.state;
    this.stateHash = result.stateHash;
    this.turnHashChain.push(nextEntry);

    for (const peerId of this.currentTurnEvictedPeers) {
      this.prevTurnEvictedPeers.add(peerId);
    }
    for (const peerId of this.currentTurnEvictedConnectedPeers) {
      this.prevTurnEvictedConnectedPeers.add(peerId);
    }
    this.desyncEvictedPeers.clear();
    this.currentTurnEvictedPeers.clear();
    this.desyncEvictedConnectedPeers.clear();
    this.currentTurnEvictedConnectedPeers.clear();
    this.pruneAheadAcks(this.state.turn);
    this.prunePendingResyncMessages(this.state.turn - 1);

    this.commitsByFaction.clear();
    this.revealsByFaction.clear();
    this.verifiedRevealsByFaction.clear();
    this.gossipedReveals.clear();
    this.botTakeoverVotes.clear();
    this.localCurrentTurnTakeoverTargets.clear();
    this.mismatchingAckPeers.clear();
    this.emittedReconnectMajKeys.clear();
    this.supersededSameTurnSlotsHashes.clear();
    this.desyncInfo = null;
    this.localPendingReveal = null;
    this.localRevealEmitted = false;
    this.phase = "PLANNING";
    this.lastAppliedSnapshot = null;

    const wasAwaitingReconnect = this.awaitingReconnectSync;
    const prevAwaitingRequestTurn = this.awaitingReconnectRequestTurn ?? resolvedTurn;
    const prevSupersededCoordinator = electCoordinatorExcluding(this.slots, this.localPeerId);

    const prevCoordinator = this.coordinatorPeerId;

    // Replay buffered future VOTE_BOT_TAKEOVERs FIRST in canonical order so any evicted peer's buffered acks & commits are purged before emitting STATE_HASH_ACK
    const bufferedVotes = [...this.nextTurnVoteBuffer.values()].sort(
      (a, b) =>
        compareCodeUnits(a.targetFactionId, b.targetFactionId) ||
        compareCodeUnits(a.voterPeerId, b.voterPeerId)
    );
    this.nextTurnVoteBuffer.clear();
    for (const vote of bufferedVotes) {
      if (vote.turn !== this.state.turn) continue;
      const voterSlot = this.slots.find(
        (s) => s.controller === "HUMAN" && s.peerId === vote.voterPeerId
      );
      const targetSlot = this.slots.find(
        (s) => s.controller === "HUMAN" && s.factionId === vote.targetFactionId
      );
      if (voterSlot && targetSlot && voterSlot.factionId !== targetSlot.factionId) {
        this.recordBotTakeoverVote(vote.targetFactionId, vote.voterPeerId);
        this.tryApplyBotTakeover(vote.targetFactionId);
      }
    }
    this.coordinatorPeerId = electCoordinator(this.slots);
    const migratedCoordinator =
      this.coordinatorPeerId !== prevCoordinator ? this.coordinatorPeerId : undefined;

    if (this.isLocalActiveHuman()) {
      const ackSet = this.ackedPeersByTurn.get(this.state.turn) ?? new Set<PeerId>();
      ackSet.add(this.localPeerId);
      this.ackedPeersByTurn.set(this.state.turn, ackSet);
      this.pruneAckedPeers();

      outbound.push({
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: this.roomId,
        type: "STATE_HASH_ACK",
        turn: this.state.turn,
        peerId: this.localPeerId,
        stateHash: this.stateHash,
        chainHash: nextEntry.chainHash,
        slotsHash: computeSlotsHash(this.slots)
      });
    } else {
      this.pruneAckedPeers();
    }

    const bufferedAcks = [...this.nextTurnAckBuffer.entries()];
    this.nextTurnAckBuffer.clear();
    let firstAckViolation: P2PSecurityViolation | undefined;
    for (const [, ack] of bufferedAcks) {
      if (ack.turn !== this.state.turn) continue;
      const ackSlot = this.slots.find(
        (s) => s.controller === "HUMAN" && s.peerId === ack.peerId
      );
      if (!ackSlot) continue;
      const ackViolation = this.verifyAckAgainstChain(ack, outbound);
      if (ackViolation !== undefined && firstAckViolation === undefined) {
        firstAckViolation = ackViolation;
      }
    }

    if ((this.phase as TurnSyncPhase) !== "DESYNCED") {
      const sameTurnMaj = this.getMajorityAttestationForTurn(this.state.turn);
      if (
        sameTurnMaj !== null &&
        (sameTurnMaj.stateHash !== nextEntry.stateHash ||
          sameTurnMaj.chainHash !== nextEntry.chainHash)
      ) {
        const majViolation = this.enterDesyncedFromMajorityAttestation(
          nextEntry,
          sameTurnMaj,
          outbound
        );
        if (firstAckViolation === undefined) {
          firstAckViolation = majViolation;
        }
      }
    }

    if ((this.phase as TurnSyncPhase) !== "DESYNCED") {
      if (wasAwaitingReconnect) {
        this.awaitingReconnectSync = false;
        this.awaitingReconnectRequestTurn = null;
        this.lastSupersededReconnectFromTurn = prevAwaitingRequestTurn;
        this.lastSupersededReconnectCoordinator = prevSupersededCoordinator;
      } else {
        this.lastSupersededReconnectFromTurn = null;
        this.lastSupersededReconnectCoordinator = null;
      }
    } else if (wasAwaitingReconnect && this.hasMajorityAheadAck()) {
      this.awaitingReconnectSync = true;
      this.awaitingReconnectRequestTurn = 1;
      if (!outbound.some((m) => m.type === "RECONNECT_REQUEST")) {
        const genesisEntry = this.turnHashChain[0]!;
        outbound.push({
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: this.roomId,
          type: "RECONNECT_REQUEST",
          peerId: this.localPeerId,
          factionId: this.localFactionId,
          lastTurn: genesisEntry.turn,
          lastChainHash: genesisEntry.chainHash
        });
      }
    }
    // Replay buffered future TURN_COMMITs THIRD (even when buffered ACKs triggered DESYNCED,
    // skipping advanceProtocolState below)
    const bufferedCommits = [...this.nextTurnCommitBuffer.entries()];
    this.nextTurnCommitBuffer.clear();
    for (const [, commit] of bufferedCommits) {
      if (commit.turn !== this.state.turn) continue;
      const slot = this.slots.find((s) => s.peerId === commit.peerId);
      if (slot && slot.controller === "HUMAN" && slot.factionId === commit.factionId) {
        this.commitsByFaction.set(commit.factionId, {
          peerId: commit.peerId,
          commitHash: commit.commitHash
        });
        this.promotePendingResyncRevealForCommit(
          commit.peerId,
          commit.factionId,
          commit.turn,
          commit.commitHash
        );
      }
    }

    if (firstAckViolation !== undefined || (this.phase as TurnSyncPhase) === "DESYNCED") {
      return {
        turnResolved: result,
        ...(migratedCoordinator !== undefined ? { migratedCoordinator } : {}),
        ...(firstAckViolation !== undefined ? { violation: firstAckViolation } : {})
      };
    }

    const followUp = this.advanceProtocolState(outbound);
    const finalMigrated =
      followUp.migratedCoordinator !== undefined
        ? followUp.migratedCoordinator
        : migratedCoordinator;

    return {
      turnResolved: followUp.turnResolved ?? result,
      ...(finalMigrated !== undefined ? { migratedCoordinator: finalMigrated } : {}),
      ...(followUp.violation !== undefined ? { violation: followUp.violation } : {})
    };
  }

  private isEligibleEvictedPeer(peerId: PeerId): boolean {
    if (peerId === this.localPeerId) {
      return false;
    }
    const isTrackedEvicted =
      this.currentTurnEvictedPeers.has(peerId) ||
      this.prevTurnEvictedPeers.has(peerId) ||
      (this.phase === "DESYNCED" && this.desyncEvictedPeers.has(peerId));
    if (!isTrackedEvicted) {
      return false;
    }
    return this.slots.some(
      (s) => s.controller === "BOT" && s.originalPeerId === peerId
    );
  }

  private getEligibleRemotePeerSlots(): readonly PeerSlot[] {
    return this.slots.filter(
      (s) =>
        (s.controller === "HUMAN" && s.peerId !== null && s.peerId !== this.localPeerId) ||
        (s.originalPeerId !== null &&
          s.originalPeerId !== this.localPeerId &&
          (this.currentTurnEvictedPeers.has(s.originalPeerId) ||
            this.prevTurnEvictedPeers.has(s.originalPeerId) ||
            (this.phase === "DESYNCED" && this.desyncEvictedPeers.has(s.originalPeerId))))
    );
  }

  private getPrevTurnEvictedSlotPeers(exclude?: ReadonlySet<PeerId>): Set<PeerId> {
    const result = new Set<PeerId>();
    for (const s of this.slots) {
      if (
        s.controller === "BOT" &&
        s.originalPeerId !== null &&
        s.originalPeerId !== this.localPeerId &&
        s.evictedAtTurn === this.state.turn - 1 &&
        (exclude === undefined || !exclude.has(s.originalPeerId))
      ) {
        result.add(s.originalPeerId);
      }
    }
    return result;
  }

  private hasPrevTurnEvictedSlots(): boolean {
    return this.slots.some(
      (s) =>
        s.controller === "BOT" &&
        s.originalPeerId !== null &&
        s.evictedAtTurn === this.state.turn - 1
    );
  }

  private hasAnyDivergentHistoricalAck(): boolean {
    for (const peerMap of this.aheadAckByPeer.values()) {
      for (const [turn, entry] of peerMap.entries()) {
        if (this.isDivergentHistoricalAck(turn, entry.stateHash, entry.chainHash)) {
          return true;
        }
      }
    }
    return false;
  }

  private maxResyncCacheTurn(): number {
    const highestMajTurn = this.getMajorityAheadTurn();
    return (
      Math.max(this.state.turn, highestMajTurn ?? this.state.turn) +
      MAX_PENDING_RESYNC_TURNS_PER_PEER
    );
  }

  private preparePendingResyncTurnSlot<T>(
    peerMap: Map<number, T>,
    turn: number,
    allowCurrentTurnArchive: boolean,
    peerId?: PeerId,
    secondaryPeerId?: PeerId
  ): boolean {
    if (turn > this.maxResyncCacheTurn()) {
      return false;
    }
    const minTurn = allowCurrentTurnArchive
      ? this.state.turn
      : this.phase === "DESYNCED"
        ? this.state.turn
        : this.state.turn + 1;
    const highestMajTurn = this.getMajorityAheadTurn();
    let peerDivergentTurn: number | null = null;
    if (
      highestMajTurn === null &&
      (this.phase === "DESYNCED" || this.awaitingReconnectSync || allowCurrentTurnArchive)
    ) {
      const p1 = peerId !== undefined ? this.getPeerDivergentHistoricalAckTurn(peerId) : null;
      const p2 =
        secondaryPeerId !== undefined
          ? this.getPeerDivergentHistoricalAckTurn(secondaryPeerId)
          : null;
      if (p1 !== null && p2 !== null) {
        peerDivergentTurn = Math.min(p1, p2);
      } else {
        peerDivergentTurn = p1 ?? p2;
      }
    }
    const rejectBelow =
      highestMajTurn !== null
        ? highestMajTurn < this.state.turn
          ? highestMajTurn
          : Math.max(minTurn, highestMajTurn)
        : peerDivergentTurn !== null
          ? Math.min(minTurn, peerDivergentTurn)
          : minTurn;
    const pruneBelow =
      highestMajTurn !== null
        ? highestMajTurn
        : peerDivergentTurn !== null
          ? Math.min(this.state.turn, peerDivergentTurn)
          : this.state.turn;
    for (const existingTurn of peerMap.keys()) {
      if (existingTurn < pruneBelow) {
        peerMap.delete(existingTurn);
      }
    }
    if (turn < rejectBelow) {
      return false;
    }
    if (peerMap.has(turn)) {
      return true;
    }
    if (peerMap.size >= MAX_PENDING_RESYNC_TURNS_PER_PEER) {
      let maxTurn = -Infinity;
      for (const existingTurn of peerMap.keys()) {
        if (existingTurn > maxTurn) {
          maxTurn = existingTurn;
        }
      }
      if (turn < maxTurn) {
        peerMap.delete(maxTurn);
      } else {
        return false;
      }
    }
    return true;
  }

  private recordPendingResyncCommit(
    msg: TurnCommitMessage,
    allowCurrentTurnArchive = false
  ): void {
    let peerMap = this.pendingResyncCommits.get(msg.peerId);
    if (!peerMap) {
      peerMap = new Map();
      this.pendingResyncCommits.set(msg.peerId, peerMap);
    }
    if (peerMap.has(msg.turn)) {
      return;
    }
    if (!this.preparePendingResyncTurnSlot(peerMap, msg.turn, allowCurrentTurnArchive, msg.peerId)) {
      if (peerMap.size === 0) {
        this.pendingResyncCommits.delete(msg.peerId);
      }
      return;
    }
    peerMap.set(msg.turn, msg);
  }

  private recordPendingResyncReveal(
    msg: TurnRevealMessage,
    allowCurrentTurnArchive = false,
    secondaryPeerId?: PeerId
  ): void {
    let peerMap = this.pendingResyncReveals.get(msg.peerId);
    if (!peerMap) {
      peerMap = new Map();
      this.pendingResyncReveals.set(msg.peerId, peerMap);
    }
    if (
      !this.preparePendingResyncTurnSlot(
        peerMap,
        msg.turn,
        allowCurrentTurnArchive,
        msg.peerId,
        secondaryPeerId
      )
    ) {
      if (peerMap.size === 0) {
        this.pendingResyncReveals.delete(msg.peerId);
      }
      return;
    }
    peerMap.set(msg.turn, {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: this.roomId,
      type: "TURN_REVEAL",
      turn: msg.turn,
      peerId: msg.peerId,
      factionId: msg.factionId,
      commands: [...msg.commands],
      nonce: msg.nonce
    });
  }

  private recordPendingUnverifiedRelayedReveal(
    senderPeerId: PeerId,
    msg: TurnRevealMessage,
    allowCurrentTurnArchive = false
  ): void {
    let byTarget = this.pendingUnverifiedRelayedReveals.get(senderPeerId);
    if (!byTarget) {
      byTarget = new Map();
      this.pendingUnverifiedRelayedReveals.set(senderPeerId, byTarget);
    }
    let targetMap = byTarget.get(msg.peerId);
    if (!targetMap) {
      targetMap = new Map();
      byTarget.set(msg.peerId, targetMap);
    }
    if (targetMap.has(msg.turn)) {
      return;
    }
    if (
      !this.preparePendingResyncTurnSlot(
        targetMap,
        msg.turn,
        allowCurrentTurnArchive,
        senderPeerId,
        msg.peerId
      )
    ) {
      if (targetMap.size === 0) {
        byTarget.delete(msg.peerId);
        if (byTarget.size === 0) {
          this.pendingUnverifiedRelayedReveals.delete(senderPeerId);
        }
      }
      return;
    }
    targetMap.set(msg.turn, {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: this.roomId,
      type: "TURN_REVEAL",
      turn: msg.turn,
      peerId: msg.peerId,
      factionId: msg.factionId,
      commands: [...msg.commands],
      nonce: msg.nonce
    });
  }

  private deleteUnverifiedRelayedRevealsFor(targetPeerId: PeerId, turn: number): void {
    for (const [senderId, byTarget] of this.pendingUnverifiedRelayedReveals.entries()) {
      const targetMap = byTarget.get(targetPeerId);
      if (!targetMap) continue;
      targetMap.delete(turn);
      if (targetMap.size === 0) {
        byTarget.delete(targetPeerId);
        if (byTarget.size === 0) {
          this.pendingUnverifiedRelayedReveals.delete(senderId);
        }
      }
    }
  }

  private consumeMatchingUnverifiedRelayedReveal(
    targetPeerId: PeerId,
    factionId: FactionId,
    turn: number,
    commitHash: string
  ): TurnRevealMessage | undefined {
    let matched: TurnRevealMessage | undefined;
    for (const [senderId, byTarget] of this.pendingUnverifiedRelayedReveals.entries()) {
      const targetMap = byTarget.get(targetPeerId);
      if (!targetMap) continue;
      const candidate = targetMap.get(turn);
      if (!candidate) continue;
      targetMap.delete(turn);
      if (targetMap.size === 0) {
        byTarget.delete(targetPeerId);
        if (byTarget.size === 0) {
          this.pendingUnverifiedRelayedReveals.delete(senderId);
        }
      }
      if (
        matched === undefined &&
        candidate.turn === turn &&
        candidate.peerId === targetPeerId &&
        candidate.factionId === factionId &&
        computeTurnCommitHash(
          this.roomId,
          candidate.turn,
          candidate.peerId,
          candidate.factionId,
          candidate.commands,
          candidate.nonce
        ) === commitHash &&
        validateMpRevealCommands(candidate.commands, candidate.factionId) === null
      ) {
        matched = candidate;
      }
    }
    return matched;
  }

  private adoptVerifiedRevealForCurrentTurn(
    reveal: TurnRevealMessage,
    peerId: PeerId,
    factionId: FactionId,
    commitHash: string
  ): void {
    if (
      reveal.turn !== this.state.turn ||
      this.commitsByFaction.get(factionId)?.peerId !== peerId ||
      this.commitsByFaction.get(factionId)?.commitHash !== commitHash ||
      this.revealsByFaction.has(factionId)
    ) {
      return;
    }
    const copy: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: this.roomId,
      type: "TURN_REVEAL",
      turn: reveal.turn,
      peerId: reveal.peerId,
      factionId: reveal.factionId,
      commands: [...reveal.commands],
      nonce: reveal.nonce
    };
    this.revealsByFaction.set(factionId, copy.commands);
    this.verifiedRevealsByFaction.set(factionId, copy);
  }

  private promotePendingResyncRevealForCommit(
    peerId: PeerId,
    factionId: FactionId,
    turn: number,
    commitHash: string
  ): void {
    if (turn !== this.state.turn) {
      this.promoteUnverifiedRelayedReveals(peerId, factionId, turn, commitHash);
      return;
    }
    const peerRevealMap = this.pendingResyncReveals.get(peerId);
    const cachedDirect = peerRevealMap?.get(turn);
    if (
      cachedDirect !== undefined &&
      cachedDirect.turn === turn &&
      cachedDirect.peerId === peerId &&
      cachedDirect.factionId === factionId &&
      computeTurnCommitHash(
        this.roomId,
        cachedDirect.turn,
        cachedDirect.peerId,
        cachedDirect.factionId,
        cachedDirect.commands,
        cachedDirect.nonce
      ) === commitHash &&
      validateMpRevealCommands(cachedDirect.commands, cachedDirect.factionId) === null
    ) {
      peerRevealMap!.delete(turn);
      if (peerRevealMap!.size === 0) {
        this.pendingResyncReveals.delete(peerId);
      }
      this.deleteUnverifiedRelayedRevealsFor(peerId, turn);
      this.adoptVerifiedRevealForCurrentTurn(cachedDirect, peerId, factionId, commitHash);
      return;
    }
    const matched = this.consumeMatchingUnverifiedRelayedReveal(
      peerId,
      factionId,
      turn,
      commitHash
    );
    if (matched !== undefined) {
      this.adoptVerifiedRevealForCurrentTurn(matched, peerId, factionId, commitHash);
    }
  }

  private promoteUnverifiedRelayedReveals(
    targetPeerId: PeerId,
    factionId: FactionId,
    turn: number,
    commitHash: string
  ): void {
    const matched = this.consumeMatchingUnverifiedRelayedReveal(
      targetPeerId,
      factionId,
      turn,
      commitHash
    );
    if (matched === undefined) {
      return;
    }
    this.recordPendingResyncReveal(
      matched,
      turn <= this.state.turn || this.isEligibleEvictedPeer(targetPeerId)
    );
    this.adoptVerifiedRevealForCurrentTurn(matched, targetPeerId, factionId, commitHash);
  }

  private recordPendingResyncVote(
    msg: VoteBotTakeoverMessage,
    allowCurrentTurnArchive = false
  ): void {
    let peerMap = this.pendingResyncVotes.get(msg.voterPeerId);
    if (!peerMap) {
      peerMap = new Map();
      this.pendingResyncVotes.set(msg.voterPeerId, peerMap);
    }
    if (
      !this.preparePendingResyncTurnSlot(peerMap, msg.turn, allowCurrentTurnArchive, msg.voterPeerId)
    ) {
      if (peerMap.size === 0) {
        this.pendingResyncVotes.delete(msg.voterPeerId);
      }
      return;
    }
    let turnMap = peerMap.get(msg.turn);
    if (!turnMap) {
      turnMap = new Map();
      peerMap.set(msg.turn, turnMap);
    }
    turnMap.set(msg.targetFactionId, msg);
  }

  private prunePendingResyncMessages(maxTurnInclusive: number): void {
    const eligiblePeers = new Set<PeerId>();
    for (const slot of this.getEligibleRemotePeerSlots()) {
      eligiblePeers.add(slot.controller === "HUMAN" ? slot.peerId! : slot.originalPeerId!);
    }
    const highestMajTurn = this.getMajorityAheadTurn();
    const effectiveMaxPruneTurn =
      highestMajTurn !== null && highestMajTurn < this.state.turn
        ? Math.min(maxTurnInclusive, highestMajTurn - 1)
        : maxTurnInclusive;
    const maxKeepTurn =
      Math.max(this.state.turn, maxTurnInclusive) + MAX_PENDING_RESYNC_TURNS_PER_PEER;
    const pruneTurnMap = <T>(
      root: Map<PeerId, Map<number, T>>,
      senderDivergentTurn: number | null = null
    ): void => {
      for (const [peerId, peerMap] of root.entries()) {
        if (!eligiblePeers.has(peerId)) {
          root.delete(peerId);
          continue;
        }
        let peerMaxPruneTurn = effectiveMaxPruneTurn;
        if (highestMajTurn === null) {
          const peerDivTurn = this.getPeerDivergentHistoricalAckTurn(peerId);
          if (peerDivTurn !== null) {
            peerMaxPruneTurn = Math.min(peerMaxPruneTurn, peerDivTurn - 1);
          }
          if (senderDivergentTurn !== null) {
            peerMaxPruneTurn = Math.min(peerMaxPruneTurn, senderDivergentTurn - 1);
          }
        }
        for (const turn of peerMap.keys()) {
          if (turn <= peerMaxPruneTurn || turn > maxKeepTurn) {
            peerMap.delete(turn);
          }
        }
        if (peerMap.size === 0) {
          root.delete(peerId);
        }
      }
    };
    pruneTurnMap(this.pendingResyncCommits);
    pruneTurnMap(this.pendingResyncReveals);
    pruneTurnMap(this.pendingResyncVotes);
    for (const [senderId, byTarget] of this.pendingUnverifiedRelayedReveals.entries()) {
      if (!eligiblePeers.has(senderId)) {
        this.pendingUnverifiedRelayedReveals.delete(senderId);
        continue;
      }
      const senderDivTurn =
        highestMajTurn === null ? this.getPeerDivergentHistoricalAckTurn(senderId) : null;
      pruneTurnMap(byTarget, senderDivTurn);
      if (byTarget.size === 0) {
        this.pendingUnverifiedRelayedReveals.delete(senderId);
      }
    }
  }

  private recordAheadAck(peerId: PeerId, msg: StateHashAckMessage): void {
    if (
      msg.turn < this.state.turn &&
      !this.isDivergentHistoricalAck(msg.turn, msg.stateHash, msg.chainHash)
    ) {
      return;
    }
    let peerAheadMap = this.aheadAckByPeer.get(peerId);
    if (!peerAheadMap) {
      peerAheadMap = new Map();
      this.aheadAckByPeer.set(peerId, peerAheadMap);
    }
    peerAheadMap.set(msg.turn, {
      stateHash: msg.stateHash,
      chainHash: msg.chainHash,
      slotsHash: msg.slotsHash
    });
    if (peerAheadMap.size > MAX_AHEAD_ACKS_PER_PEER) {
      let lowestTurn = Infinity;
      for (const t of peerAheadMap.keys()) {
        if (t < lowestTurn) lowestTurn = t;
      }
      if (lowestTurn !== Infinity) {
        peerAheadMap.delete(lowestTurn);
      }
    }
  }

  private pruneAheadAcks(currentTurn: number): void {
    const eligibleRemotePeers = new Set<PeerId>();
    for (const slot of this.getEligibleRemotePeerSlots()) {
      eligibleRemotePeers.add(slot.controller === "HUMAN" ? slot.peerId! : slot.originalPeerId!);
    }
    const prevTurnEvictedSlotPeers = new Set<PeerId>();
    for (const slot of this.slots) {
      if (
        slot.controller === "BOT" &&
        slot.originalPeerId !== null &&
        slot.originalPeerId !== this.localPeerId &&
        slot.evictedAtTurn === currentTurn - 1
      ) {
        prevTurnEvictedSlotPeers.add(slot.originalPeerId);
      }
    }
    for (const [peerId, peerMap] of this.aheadAckByPeer.entries()) {
      const isEligible = eligibleRemotePeers.has(peerId);
      const isPrevTurnEvictedSlot = !isEligible && prevTurnEvictedSlotPeers.has(peerId);
      if (!isEligible && !isPrevTurnEvictedSlot) {
        this.aheadAckByPeer.delete(peerId);
        continue;
      }
      for (const [turn, entry] of peerMap.entries()) {
        if (
          turn < currentTurn &&
          (!isEligible || !this.isDivergentHistoricalAck(turn, entry.stateHash, entry.chainHash))
        ) {
          peerMap.delete(turn);
        }
      }
      if (peerMap.size === 0) {
        this.aheadAckByPeer.delete(peerId);
      }
    }
  }

  private pruneAckedPeers(): void {
    const minKeepTurn = this.state.turn - 2;
    for (const turn of this.ackedPeersByTurn.keys()) {
      if (turn < minKeepTurn || turn > this.state.turn) {
        this.ackedPeersByTurn.delete(turn);
      }
    }
  }

  private pushViolation(violation: P2PSecurityViolation): void {
    if (this.violations.length >= MAX_VIOLATION_HISTORY) {
      this.violations.splice(0, this.violations.length - MAX_VIOLATION_HISTORY + 1);
    }
    this.violations.push(violation);
  }

  private transitionToDesynced(outbound: P2PWireMessage[]): void {
    const wasDesynced = this.phase === "DESYNCED";
    this.phase = "DESYNCED";
    if (!wasDesynced) {
      for (const peerId of this.currentTurnEvictedPeers) {
        this.desyncEvictedPeers.add(peerId);
      }
      for (const peerId of this.currentTurnEvictedConnectedPeers) {
        this.desyncEvictedConnectedPeers.add(peerId);
      }
      for (const peerId of this.prevTurnEvictedPeers) {
        this.desyncEvictedPeers.add(peerId);
      }
      for (const peerId of this.prevTurnEvictedConnectedPeers) {
        this.desyncEvictedConnectedPeers.add(peerId);
      }
      if (!this.hasMajorityAheadAck()) {
        if (!this.hasAnyDivergentHistoricalAck()) {
          this.awaitingReconnectSync = false;
          this.awaitingReconnectRequestTurn = null;
        }
        this.lastSupersededReconnectFromTurn = null;
        this.lastSupersededReconnectCoordinator = null;
      } else if (this.awaitingReconnectSync && this.awaitingReconnectRequestTurn !== 1) {
        this.awaitingReconnectRequestTurn = 1;
        const majKey = this.formatMajorityAttestationKey(this.getMajorityAheadAttestation());
        if (majKey !== null) {
          this.emittedReconnectMajKeys.add(majKey);
        }
        const genesisEntry = this.turnHashChain[0]!;
        outbound.push({
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: this.roomId,
          type: "RECONNECT_REQUEST",
          peerId: this.localPeerId,
          factionId: this.localFactionId,
          lastTurn: genesisEntry.turn,
          lastChainHash: genesisEntry.chainHash
        });
      }
    }
  }

  private enterDesyncedFromAck(
    msg: StateHashAckMessage,
    localEntry: TurnHashChainEntry,
    outbound: P2PWireMessage[]
  ): P2PSecurityViolation {
    const info: P2PDesyncInfo = {
      turn: msg.turn,
      localStateHash: localEntry.stateHash,
      remoteStateHash: msg.stateHash,
      localChainHash: localEntry.chainHash,
      remoteChainHash: msg.chainHash,
      peerId: msg.peerId
    };
    this.mismatchingAckPeers.set(msg.peerId, info);
    if (
      msg.peerId !== this.localPeerId &&
      (msg.turn >= this.state.turn ||
        this.isDivergentHistoricalAck(msg.turn, msg.stateHash, msg.chainHash))
    ) {
      this.recordAheadAck(msg.peerId, msg);
    }
    this.transitionToDesynced(outbound);
    if (this.desyncInfo === null) {
      this.desyncInfo = info;
    }
    const violation: P2PSecurityViolation = {
      code: "DESYNC_DETECTED",
      fromPeerId: msg.peerId,
      detail: `State hash mismatch at turn ${msg.turn} from '${msg.peerId}'`,
      turn: msg.turn
    };
    this.pushViolation(violation);
    return violation;
  }

  private enterDesyncedFromMajorityAttestation(
    localEntry: TurnHashChainEntry,
    sameTurnMaj: {
      readonly turn: number;
      readonly stateHash: string;
      readonly chainHash: string;
      readonly slotsHash: string;
      readonly coordinatorPeerId: PeerId;
      readonly attestors: readonly PeerId[];
    },
    outbound: P2PWireMessage[],
    preferredOffenderPeerId?: PeerId
  ): P2PSecurityViolation {
    const eligibleRemotePeers = new Set<PeerId>();
    for (const slot of this.getEligibleRemotePeerSlots()) {
      eligibleRemotePeers.add(slot.controller === "HUMAN" ? slot.peerId! : slot.originalPeerId!);
    }
    let primaryInfo: P2PDesyncInfo | null = null;
    for (const peerId of [...eligibleRemotePeers].sort(compareCodeUnits)) {
      const entry = this.aheadAckByPeer.get(peerId)?.get(localEntry.turn);
      if (
        entry === undefined ||
        (entry.stateHash === localEntry.stateHash &&
          entry.chainHash === localEntry.chainHash)
      ) {
        continue;
      }
      const peerInfo: P2PDesyncInfo = {
        turn: localEntry.turn,
        localStateHash: localEntry.stateHash,
        remoteStateHash: entry.stateHash,
        localChainHash: localEntry.chainHash,
        remoteChainHash: entry.chainHash,
        peerId
      };
      this.mismatchingAckPeers.set(peerId, peerInfo);
      if (
        preferredOffenderPeerId !== undefined &&
        peerId === preferredOffenderPeerId
      ) {
        primaryInfo = peerInfo;
      } else if (primaryInfo === null && peerId === sameTurnMaj.coordinatorPeerId) {
        primaryInfo = peerInfo;
      }
    }
    if (primaryInfo === null) {
      const fallbackPeerId = sameTurnMaj.coordinatorPeerId;
      primaryInfo =
        this.mismatchingAckPeers.get(fallbackPeerId) ?? {
          turn: localEntry.turn,
          localStateHash: localEntry.stateHash,
          remoteStateHash: sameTurnMaj.stateHash,
          localChainHash: localEntry.chainHash,
          remoteChainHash: sameTurnMaj.chainHash,
          peerId: fallbackPeerId
        };
      this.mismatchingAckPeers.set(primaryInfo.peerId, primaryInfo);
    }
    this.transitionToDesynced(outbound);
    if (this.desyncInfo === null) {
      this.desyncInfo = primaryInfo;
    }
    const violation: P2PSecurityViolation = {
      code: "DESYNC_DETECTED",
      fromPeerId: primaryInfo.peerId,
      detail: `State hash mismatch at turn ${localEntry.turn} from '${primaryInfo.peerId}'`,
      turn: localEntry.turn
    };
    this.pushViolation(violation);
    return violation;
  }

  private verifyAckAgainstChain(
    msg: StateHashAckMessage,
    outbound: P2PWireMessage[]
  ): P2PSecurityViolation | undefined {
    const localEntry = this.turnHashChain[msg.turn - 1];
    if (!localEntry || localEntry.turn !== msg.turn) {
      return undefined;
    }

    if (msg.stateHash !== localEntry.stateHash || msg.chainHash !== localEntry.chainHash) {
      return this.enterDesyncedFromAck(msg, localEntry, outbound);
    }

    if (msg.turn === this.state.turn && msg.peerId !== this.localPeerId) {
      this.recordAheadAck(msg.peerId, msg);
      if (this.prevTurnEvictedPeers.size > 0 && this.isLocalActiveHuman()) {
        const localSlotsHash = computeSlotsHash(this.slots);
        let currentRemoteHumanCount = 0;
        let confirmingCount = 0;
        for (const s of this.slots) {
          if (s.controller !== "HUMAN" || s.peerId === null || s.peerId === this.localPeerId) {
            continue;
          }
          currentRemoteHumanCount++;
          const ackEntry = this.aheadAckByPeer.get(s.peerId)?.get(this.state.turn);
          if (
            ackEntry !== undefined &&
            ackEntry.stateHash === this.stateHash &&
            ackEntry.chainHash === localEntry.chainHash &&
            ackEntry.slotsHash === localSlotsHash
          ) {
            confirmingCount++;
          }
        }
        const totalPreEvictionPeers =
          currentRemoteHumanCount +
          this.prevTurnEvictedPeers.size +
          this.currentTurnEvictedPeers.size +
          1;
        if (
          currentRemoteHumanCount > 0 &&
          confirmingCount > (currentRemoteHumanCount + this.currentTurnEvictedPeers.size) / 2 &&
          confirmingCount + 1 > totalPreEvictionPeers / 2
        ) {
          this.prevTurnEvictedPeers.clear();
          this.prevTurnEvictedConnectedPeers.clear();
          this.pruneAheadAcks(this.state.turn);
        }
      }
    }

    if (msg.turn >= this.state.turn - 2) {
      let ackSet = this.ackedPeersByTurn.get(msg.turn);
      if (!ackSet) {
        ackSet = new Set<PeerId>();
        this.ackedPeersByTurn.set(msg.turn, ackSet);
      }
      ackSet.add(msg.peerId);
    }
    return undefined;
  }

  private fail(
    code: P2PSecurityViolationCode,
    fromPeerId: PeerId,
    detail: string
  ): P2PStepResult {
    const violation: P2PSecurityViolation = {
      code,
      fromPeerId,
      detail,
      turn: this.state.turn
    };
    this.pushViolation(violation);
    return { outbound: [], violation };
  }
}
