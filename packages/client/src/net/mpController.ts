import {
  MAX_MP_PLAYERS,
  MAX_PLAYER_NAME_LENGTH,
  MIN_MP_PLAYERS,
  MP_PROTOCOL_VERSION,
  P2PTurnSyncSession,
  buildLobbyStartMessage,
  electCoordinatorExcluding,
  electLowestPeerId,
  getBuiltinMap,
  isValidPeerId,
  validateWireMessage,
  verifyAndConstructLobbyStart,
  type FactionId,
  type GameCommand,
  type LobbyHelloMessage,
  type LobbyStartMessage,
  type MapDefinition,
  type P2PSessionSnapshot,
  type P2PStepResult,
  type P2PTurnSyncSessionConfig,
  type P2PWireMessage,
  type PeerId,
  type PeerSlot,
  type TurnResult
} from "@raventide/engine";
import {
  DEFAULT_RELAY_URL,
  MAX_SIGNAL_FRAME_BYTES,
  generatePeerId,
  generateTurnNonce,
  sanitizeRoomCode,
  type IPeerTransport,
  type ManualSdpAnswerResult,
  type ManualSdpOfferResult,
  type TransportStatus
} from "./transport";
import {
  WebRtcMeshTransport,
  createSignedPeerIdentity,
  type PeerSigningIdentity,
  type WebRtcMeshOptions
} from "./webrtcMesh";

export interface LobbyPeerEntry {
  readonly peerId: PeerId;
  readonly playerName: string;
  readonly connected: boolean;
}

export interface MpControllerSnapshot {
  readonly mode: "idle" | "lobby" | "in_match";
  readonly roomId: string;
  readonly localPeerId: PeerId;
  readonly localPlayerName: string;
  readonly transportStatus: TransportStatus;
  readonly lobbyPeers: readonly LobbyPeerEntry[];
  readonly coordinatorPeerId: PeerId | null;
  readonly isLocalCoordinator: boolean;
  readonly session: P2PSessionSnapshot | null;
  readonly localCommittedThisTurn: boolean;
  readonly queuedCommandCount: number;
  readonly statusMessage: string;
  readonly errorMessage: string;
  readonly lastTurnResolved: TurnResult | null;
}

export interface JoinRoomParams {
  readonly roomCode: string;
  readonly playerName: string;
  readonly relayUrl?: string | null | undefined;
  readonly preferredPeerId?: string;
}

export interface MultiplayerControllerOptions {
  readonly createTransport?: (options: WebRtcMeshOptions) => IPeerTransport;
  readonly allowPreferredPeerIdForTesting?: boolean;
}

function hasWebCryptoSubtle(): boolean {
  return (
    typeof globalThis.crypto !== "undefined" &&
    typeof globalThis.crypto.subtle !== "undefined" &&
    typeof globalThis.crypto.subtle.generateKey === "function" &&
    typeof globalThis.crypto.subtle.exportKey === "function" &&
    typeof globalThis.crypto.subtle.digest === "function"
  );
}

const DEFAULT_MANUAL_ROOM_CODE = "RAVEN-793";
const DEFAULT_PLAYER_NAME = "Jarl Bjorn";
const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/g;
const FORBIDDEN_NAMES = new Set<string>(["__proto__", "constructor", "prototype"]);
const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

const MP_FACTION_IDS: readonly FactionId[] = [
  "clan-bjorn",
  "clan-astrid",
  "clan-sigurd",
  "clan-freya",
  "clan-harald",
  "clan-lagertha",
  "clan-ivar",
  "clan-ragnhild",
  "clan-9",
  "clan-10",
  "clan-11",
  "clan-12",
  "clan-13",
  "clan-14",
  "clan-15",
  "clan-16"
];

function compareCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function sanitizePlayerName(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(CONTROL_CHAR_RE, "")
    .slice(0, MAX_PLAYER_NAME_LENGTH);
  if (!cleaned || FORBIDDEN_NAMES.has(cleaned)) {
    return DEFAULT_PLAYER_NAME;
  }
  return cleaned;
}

function exceedsManualTokenSizeLimit(token: string): boolean {
  if (typeof token !== "string" || token.length > MAX_SIGNAL_FRAME_BYTES) {
    return true;
  }
  return textEncoder.encode(token).byteLength > MAX_SIGNAL_FRAME_BYTES;
}

function extractRoomIdFromManualToken(token: string): string | null {
  try {
    if (exceedsManualTokenSizeLimit(token)) {
      return null;
    }
    const trimmed = token.trim();
    if (!trimmed || typeof globalThis.atob !== "function") {
      return null;
    }
    const binary = globalThis.atob(trimmed);
    if (binary.length > MAX_SIGNAL_FRAME_BYTES) {
      return null;
    }
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const decoded: unknown = JSON.parse(textDecoder.decode(bytes));
    if (
      typeof decoded === "object" &&
      decoded !== null &&
      "roomId" in decoded &&
      typeof (decoded as { roomId?: unknown }).roomId === "string"
    ) {
      const clean = sanitizeRoomCode((decoded as { roomId: string }).roomId);
      return clean || null;
    }
    return null;
  } catch {
    return null;
  }
}

export class MultiplayerController {
  private readonly createTransport: (options: WebRtcMeshOptions) => IPeerTransport;
  private readonly allowPreferredPeerIdForTesting: boolean;
  private readonly listeners = new Set<(snap: MpControllerSnapshot) => void>();

  private transport: IPeerTransport | null = null;
  private session: P2PTurnSyncSession | null = null;
  private connectionEpoch = 0;

  private mode: "idle" | "lobby" | "in_match" = "idle";
  private roomId = "";
  private localPeerId: PeerId = "";
  private localPlayerName = DEFAULT_PLAYER_NAME;
  private transportStatus: TransportStatus = "disconnected";
  private readonly lobbyPeersMap = new Map<PeerId, LobbyPeerEntry>();
  private readonly greetedPeers = new Set<PeerId>();
  private needsReconnectSync = false;
  private readonly reconnectRequestedPeers = new Set<PeerId>();
  private lastAutoResyncKey = "";
  private readonly seenAutoResyncKeys = new Set<string>();
  private lastStaleResyncBaseKey = "";
  private readonly staleSnapshotPeersForResync = new Set<string>();
  private readonly retriedStaleResyncPeers = new Set<string>();

  private queuedCommandCount = 0;
  private statusMessage = "";
  private errorMessage = "";
  private lastTurnResolved: TurnResult | null = null;

  private snapshot: MpControllerSnapshot;

  constructor(options?: MultiplayerControllerOptions) {
    this.createTransport =
      options?.createTransport ?? ((meshOptions) => new WebRtcMeshTransport(meshOptions));
    this.allowPreferredPeerIdForTesting = options?.allowPreferredPeerIdForTesting === true;
    this.snapshot = this.buildSnapshot();
  }

  subscribe(listener: (snap: MpControllerSnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshot(): MpControllerSnapshot {
    return this.snapshot;
  }

  setQueuedCommandCount(count: number): void {
    const normalized = Number.isFinite(count) ? Math.max(0, Math.trunc(count)) : 0;
    if (this.queuedCommandCount === normalized) {
      return;
    }
    this.queuedCommandCount = normalized;
    this.notify();
  }

  async joinRoom(params: JoinRoomParams): Promise<void> {
    await this.joinRoomInternal(params);
  }

  private async joinRoomInternal(
    params: JoinRoomParams
  ): Promise<{ readonly epoch: number; readonly transport: IPeerTransport } | null> {
    this.teardownActiveConnection();

    const cleanRoom = sanitizeRoomCode(params.roomCode);
    if (!cleanRoom) {
      this.mode = "idle";
      this.roomId = "";
      this.localPeerId = "";
      this.transportStatus = "disconnected";
      this.lobbyPeersMap.clear();
      this.greetedPeers.clear();
      this.needsReconnectSync = false;
      this.reconnectRequestedPeers.clear();
      this.lastAutoResyncKey = "";
      this.seenAutoResyncKeys.clear();
      this.lastStaleResyncBaseKey = "";
      this.staleSnapshotPeersForResync.clear();
      this.retriedStaleResyncPeers.clear();
      this.session = null;
      this.lastTurnResolved = null;
      this.queuedCommandCount = 0;
      this.statusMessage = "";
      this.errorMessage = "Room code must contain at least one letter or number.";
      this.notify();
      return null;
    }

    const cleanName = sanitizePlayerName(params.playerName);
    const trimmedPreferred = params.preferredPeerId?.trim() ?? "";
    const cleanRelayUrl =
      params.relayUrl === null ? undefined : params.relayUrl?.trim() || DEFAULT_RELAY_URL;
    const epoch = ++this.connectionEpoch;

    let identity: PeerSigningIdentity | undefined;
    let localPeerId: PeerId;
    try {
      if (this.allowPreferredPeerIdForTesting && trimmedPreferred && isValidPeerId(trimmedPreferred)) {
        localPeerId = trimmedPreferred;
      } else if (hasWebCryptoSubtle()) {
        identity = await createSignedPeerIdentity("jarl");
        if (this.connectionEpoch !== epoch) {
          return null;
        }
        localPeerId = identity.peerId;
      } else if (trimmedPreferred && isValidPeerId(trimmedPreferred)) {
        localPeerId = trimmedPreferred;
      } else {
        localPeerId = generatePeerId("jarl");
      }
    } catch (err) {
      if (this.connectionEpoch !== epoch) {
        return null;
      }
      this.mode = "idle";
      this.roomId = "";
      this.localPeerId = "";
      this.transportStatus = "disconnected";
      this.lobbyPeersMap.clear();
      this.greetedPeers.clear();
      this.needsReconnectSync = false;
      this.reconnectRequestedPeers.clear();
      this.lastAutoResyncKey = "";
      this.seenAutoResyncKeys.clear();
      this.lastStaleResyncBaseKey = "";
      this.staleSnapshotPeersForResync.clear();
      this.retriedStaleResyncPeers.clear();
      this.session = null;
      this.statusMessage = "";
      this.errorMessage = err instanceof Error ? err.message : String(err);
      this.notify();
      return null;
    }

    this.mode = "lobby";
    this.roomId = cleanRoom;
    this.localPeerId = localPeerId;
    this.localPlayerName = cleanName;
    this.transportStatus = "connecting";
    this.lobbyPeersMap.clear();
    this.lobbyPeersMap.set(localPeerId, {
      peerId: localPeerId,
      playerName: cleanName,
      connected: true
    });
    this.greetedPeers.clear();
    this.needsReconnectSync = false;
    this.reconnectRequestedPeers.clear();
    this.lastAutoResyncKey = "";
    this.seenAutoResyncKeys.clear();
    this.lastStaleResyncBaseKey = "";
    this.staleSnapshotPeersForResync.clear();
    this.retriedStaleResyncPeers.clear();
    this.session = null;
    this.lastTurnResolved = null;
    this.queuedCommandCount = 0;
    this.errorMessage = "";
    this.statusMessage = `Joining room ${cleanRoom}...`;

    const meshOptions: WebRtcMeshOptions = {
      roomId: cleanRoom,
      localPeerId,
      ...(identity !== undefined
        ? {
            identity,
            requireSelfCertifyingPeerIds: true,
            requiredPeerIdPrefix: "jarl"
          }
        : {}),
      ...(cleanRelayUrl !== undefined ? { relayUrl: cleanRelayUrl } : {})
    };

    let transport: IPeerTransport;
    try {
      transport = this.createTransport(meshOptions);
    } catch (err) {
      this.mode = "idle";
      this.roomId = "";
      this.localPeerId = "";
      this.transportStatus = "disconnected";
      this.lobbyPeersMap.clear();
      this.statusMessage = "";
      this.errorMessage = err instanceof Error ? err.message : String(err);
      this.notify();
      return null;
    }

    this.transport = transport;
    this.notify();

    try {
      await transport.connect({
        onStatusChange: (status) => {
          if (this.connectionEpoch !== epoch || this.transport !== transport) return;
          this.transportStatus = status;
          if (status === "connected" && this.mode === "lobby") {
            this.statusMessage = `Connected to room ${this.roomId} as ${this.localPlayerName}`;
          }
          this.notify();
        },
        onError: (detail) => {
          if (this.connectionEpoch !== epoch || this.transport !== transport) return;
          this.errorMessage = detail;
          this.notify();
        },
        onPeerConnected: (remotePeerId) => {
          if (this.connectionEpoch !== epoch || this.transport !== transport) return;
          this.handlePeerConnected(remotePeerId);
        },
        onPeerDisconnected: (remotePeerId) => {
          if (this.connectionEpoch !== epoch || this.transport !== transport) return;
          this.handlePeerDisconnected(remotePeerId);
        },
        onMessage: (fromPeerId, payload) => {
          if (this.connectionEpoch !== epoch || this.transport !== transport) return;
          this.handleIncomingMessage(fromPeerId, payload);
        }
      });
    } catch (err) {
      if (this.connectionEpoch !== epoch || this.transport !== transport) return null;
      this.errorMessage = err instanceof Error ? err.message : String(err);
      this.transportStatus = "disconnected";
      this.notify();
      return null;
    }

    if (this.connectionEpoch !== epoch || this.transport !== transport) {
      return null;
    }
    return { epoch, transport };
  }

  startMatch(mapDefinition: MapDefinition, seed: number): void {
    if (this.mode !== "lobby") {
      this.errorMessage = "Match can only be started from an active lobby.";
      this.notify();
      return;
    }

    const coordinator = this.computeLobbyCoordinator();
    if (coordinator !== this.localPeerId) {
      this.errorMessage = "Only the room coordinator can start the match.";
      this.notify();
      return;
    }

    const connectedPeers = this.getConnectedLobbyPeersSorted();
    if (connectedPeers.length < MIN_MP_PLAYERS) {
      this.errorMessage = `At least ${MIN_MP_PLAYERS} connected peers are required to start.`;
      this.notify();
      return;
    }

    const maxSlots = Math.min(mapDefinition.maxPlayers, mapDefinition.starts.length, MAX_MP_PLAYERS);
    if (maxSlots < MIN_MP_PLAYERS) {
      this.errorMessage = `Map '${mapDefinition.name}' does not support multiplayer (${maxSlots} slots).`;
      this.notify();
      return;
    }
    if (connectedPeers.length > maxSlots) {
      this.errorMessage = `Too many connected peers (${connectedPeers.length}) for '${mapDefinition.name}' (max ${maxSlots}).`;
      this.notify();
      return;
    }

    const slots: PeerSlot[] = connectedPeers.map((peer, idx) => ({
      slot: idx,
      factionId: MP_FACTION_IDS[idx] ?? `clan-${idx + 1}`,
      factionName: sanitizePlayerName(peer.playerName),
      controller: "HUMAN",
      peerId: peer.peerId,
      originalPeerId: peer.peerId,
      connectionState: "CONNECTED",
      botPersonality: null
    }));

    const normalizedSeed = Number.isFinite(seed) ? Math.trunc(seed) >>> 0 : 79301;

    try {
      const built = buildLobbyStartMessage({
        roomId: this.roomId,
        seed: normalizedSeed,
        mapId: mapDefinition.id,
        mapDefinition,
        slots
      });
      const verified = verifyAndConstructLobbyStart(built.message);
      if (!verified.valid) {
        this.errorMessage = `Failed to verify match start: ${verified.error}`;
        this.notify();
        return;
      }

      const sessionConfig: P2PTurnSyncSessionConfig = {
        roomId: this.roomId,
        localPeerId: this.localPeerId,
        slots: built.message.slots,
        initialState: verified.initialState,
        hexMap: verified.hexMap,
        ...(verified.mapDefinition !== undefined ? { mapDefinition: verified.mapDefinition } : {})
      };

      this.session = new P2PTurnSyncSession(sessionConfig);
      this.mode = "in_match";
      this.lastTurnResolved = null;
      this.queuedCommandCount = 0;
      this.needsReconnectSync = false;
      this.reconnectRequestedPeers.clear();
      this.lastAutoResyncKey = "";
      this.seenAutoResyncKeys.clear();
      this.lastStaleResyncBaseKey = "";
      this.staleSnapshotPeersForResync.clear();
      this.retriedStaleResyncPeers.clear();
      this.errorMessage = "";
      this.statusMessage = `Match started on ${mapDefinition.name} (${slots.length} players)`;

      this.transport?.broadcast(built.message);
      this.notify();
    } catch (err) {
      this.errorMessage = err instanceof Error ? err.message : String(err);
      this.notify();
    }
  }

  commitTurn(commands: readonly GameCommand[]): void {
    if (this.mode !== "in_match" || !this.session) {
      this.errorMessage = "Cannot commit turn outside an active multiplayer match.";
      this.notify();
      return;
    }

    const prevSnap = this.session.getSnapshot();
    const turnBefore = prevSnap.turn;
    const nonce = generateTurnNonce();
    const result = this.session.submitLocalTurn(commands, nonce);
    const nextSnap = this.session.getSnapshot();

    let preserveStatus = false;
    if (!result.violation) {
      this.errorMessage = "";
      this.statusMessage = `Committed Turn ${turnBefore} (${commands.length} command${commands.length === 1 ? "" : "s"})`;
    }
    if (this.handleDesyncAutoClear(prevSnap, nextSnap, result)) {
      preserveStatus = true;
    }
    this.handleDesyncEntryDisarm(prevSnap, nextSnap);

    this.applyStepResult(result, preserveStatus);
    this.checkAndTriggerMajorityAutoResync(
      nextSnap,
      undefined,
      result.outbound.some((m) => m.type === "RECONNECT_REQUEST")
    );
  }

  voteBotTakeover(targetFactionId: FactionId): void {
    if (this.mode !== "in_match" || !this.session) {
      this.errorMessage = "Cannot vote for bot takeover outside an active multiplayer match.";
      this.notify();
      return;
    }

    const prevSnap = this.session.getSnapshot();
    const prevController = prevSnap.slots.find(
      (s) => s.factionId === prevSnap.localFactionId
    )?.controller;
    const result = this.session.voteBotTakeover(targetFactionId);
    const nextSnap = this.session.getSnapshot();
    const nextLocalSlot = nextSnap.slots.find(
      (s) => s.factionId === nextSnap.localFactionId
    );
    if (
      result.turnResolved !== undefined ||
      nextSnap.turn > prevSnap.turn ||
      nextSnap.stateHash !== prevSnap.stateHash ||
      (prevSnap.phase === "DESYNCED" && nextSnap.phase !== "DESYNCED") ||
      (nextLocalSlot?.controller === "BOT" && prevController !== "BOT")
    ) {
      this.queuedCommandCount = 0;
    }

    let preserveStatus = false;
    if (!result.violation) {
      this.errorMessage = "";
      this.statusMessage = `Voted for bot takeover of ${targetFactionId}`;
    }
    if (this.handleDesyncAutoClear(prevSnap, nextSnap, result)) {
      preserveStatus = true;
    }
    this.handleDesyncEntryDisarm(prevSnap, nextSnap);

    this.applyStepResult(result, preserveStatus);
    this.checkAndTriggerMajorityAutoResync(
      nextSnap,
      undefined,
      result.outbound.some((m) => m.type === "RECONNECT_REQUEST")
    );
  }

  requestReconnectSnapshot(excludedPeerId?: PeerId): void {
    if (this.mode !== "in_match" || !this.session || !this.transport) {
      return;
    }

    const connectedPeers = this.transport
      .getConnectedPeers()
      .filter((peerId) => peerId !== excludedPeerId);

    const snapBefore = this.session.getSnapshot();
    for (const peerId of connectedPeers) {
      const slot = snapBefore.slots.find(
        (s) => s.peerId === peerId || s.originalPeerId === peerId
      );
      if (slot && (slot.controller === "BOT" || slot.connectionState === "DISCONNECTED")) {
        this.session.markRemotePeerConnected(peerId);
      }
    }

    const snap = this.session.getSnapshot();
    const expectedCoordinator =
      this.session.getMajorityAheadAttestation()?.coordinatorPeerId ??
      electCoordinatorExcluding(snap.slots, this.localPeerId);
    const res = this.session.requestReconnect();
    this.needsReconnectSync = true;
    this.reconnectRequestedPeers.clear();
    for (const peerId of connectedPeers) {
      this.reconnectRequestedPeers.add(peerId);
    }

    this.dispatchOutbound(res.outbound);
    if (res.violation) {
      this.errorMessage = `[${res.violation.code}] ${res.violation.detail}`;
    } else {
      this.errorMessage = "";
      this.statusMessage = expectedCoordinator
        ? `Requested snapshot resync from coordinator ${expectedCoordinator}`
        : "Broadcast snapshot resync request to connected peers";
    }
    this.notify();
  }

  async createManualOffer(
    roomCode?: string,
    playerName?: string
  ): Promise<ManualSdpOfferResult> {
    const cleanRoomArg = roomCode ? sanitizeRoomCode(roomCode) : "";
    const targetRoomCode = cleanRoomArg || this.roomId || DEFAULT_MANUAL_ROOM_CODE;
    const targetPlayerName =
      playerName !== undefined && playerName.trim().length > 0
        ? sanitizePlayerName(playerName)
        : this.localPlayerName || DEFAULT_PLAYER_NAME;

    const hadActiveTransport = Boolean(this.transport && this.mode !== "idle");
    const epochBeforeEnsure = this.connectionEpoch;
    const transportBeforeEnsure = this.transport;

    const ensured = await this.ensureTransportForManualSdp(targetRoomCode, targetPlayerName);
    if (
      !ensured ||
      this.connectionEpoch !== ensured.epoch ||
      this.transport !== ensured.transport ||
      (hadActiveTransport &&
        (this.connectionEpoch !== epochBeforeEnsure || this.transport !== transportBeforeEnsure))
    ) {
      throw new Error("Multiplayer transport is not initialized.");
    }

    const epoch = this.connectionEpoch;
    const activeTransport = this.transport;
    try {
      const offer = await activeTransport.createManualOffer();
      if (this.connectionEpoch !== epoch || this.transport !== activeTransport) {
        throw new Error("Multiplayer connection changed before manual SDP offer completed.");
      }
      this.errorMessage = "";
      this.statusMessage = "Manual SDP offer token created. Share it with your peer.";
      this.notify();
      return offer;
    } catch (err) {
      if (this.connectionEpoch !== epoch || this.transport !== activeTransport) {
        throw err;
      }
      this.errorMessage = err instanceof Error ? err.message : String(err);
      this.notify();
      throw err;
    }
  }

  async acceptManualOffer(
    token: string,
    playerName?: string
  ): Promise<ManualSdpAnswerResult> {
    if (exceedsManualTokenSizeLimit(token)) {
      const err = new Error(
        `SDP token exceeds maximum allowed size (${MAX_SIGNAL_FRAME_BYTES} bytes)`
      );
      this.errorMessage = err.message;
      this.notify();
      throw err;
    }
    const tokenRoomId = extractRoomIdFromManualToken(token);
    const hadActiveTransport = Boolean(this.transport && this.mode !== "idle");
    const targetRoomCode = hadActiveTransport
      ? this.roomId
      : (tokenRoomId ?? this.roomId) || DEFAULT_MANUAL_ROOM_CODE;
    const targetPlayerName =
      playerName !== undefined && playerName.trim().length > 0
        ? sanitizePlayerName(playerName)
        : this.localPlayerName || DEFAULT_PLAYER_NAME;

    const epochBeforeEnsure = this.connectionEpoch;
    const transportBeforeEnsure = this.transport;

    const ensured = await this.ensureTransportForManualSdp(targetRoomCode, targetPlayerName);
    if (
      !ensured ||
      this.connectionEpoch !== ensured.epoch ||
      this.transport !== ensured.transport ||
      (hadActiveTransport &&
        (this.connectionEpoch !== epochBeforeEnsure || this.transport !== transportBeforeEnsure))
    ) {
      throw new Error("Multiplayer transport is not initialized.");
    }

    const epoch = this.connectionEpoch;
    const activeTransport = this.transport;
    try {
      const answer = await activeTransport.acceptManualOffer(token);
      if (this.connectionEpoch !== epoch || this.transport !== activeTransport) {
        throw new Error("Multiplayer connection changed before manual SDP answer completed.");
      }
      this.errorMessage = "";
      this.statusMessage = `Manual SDP answer created for ${answer.remotePeerId}. Send it back to complete handshake.`;
      this.notify();
      return answer;
    } catch (err) {
      if (this.connectionEpoch !== epoch || this.transport !== activeTransport) {
        throw err;
      }
      this.errorMessage = err instanceof Error ? err.message : String(err);
      this.notify();
      throw err;
    }
  }

  async acceptManualAnswer(token: string): Promise<void> {
    if (exceedsManualTokenSizeLimit(token)) {
      const err = new Error(
        `SDP token exceeds maximum allowed size (${MAX_SIGNAL_FRAME_BYTES} bytes)`
      );
      this.errorMessage = err.message;
      this.notify();
      throw err;
    }
    const hadActiveTransport = Boolean(this.transport && this.mode !== "idle");
    const epochBeforeEnsure = this.connectionEpoch;
    const transportBeforeEnsure = this.transport;

    const ensured = await this.ensureTransportForManualSdp(
      this.roomId || DEFAULT_MANUAL_ROOM_CODE,
      this.localPlayerName || DEFAULT_PLAYER_NAME
    );
    if (
      !ensured ||
      this.connectionEpoch !== ensured.epoch ||
      this.transport !== ensured.transport ||
      (hadActiveTransport &&
        (this.connectionEpoch !== epochBeforeEnsure || this.transport !== transportBeforeEnsure))
    ) {
      throw new Error("Multiplayer transport is not initialized.");
    }

    const epoch = this.connectionEpoch;
    const activeTransport = this.transport;
    try {
      await activeTransport.acceptManualAnswer(token);
      if (this.connectionEpoch !== epoch || this.transport !== activeTransport) {
        return;
      }
      this.errorMessage = "";
      this.statusMessage = "Manual SDP answer accepted. Establishing P2P data channel...";
      this.notify();
    } catch (err) {
      if (this.connectionEpoch !== epoch || this.transport !== activeTransport) {
        throw err;
      }
      this.errorMessage = err instanceof Error ? err.message : String(err);
      this.notify();
      throw err;
    }
  }

  leaveRoom(): void {
    this.teardownActiveConnection();
    this.mode = "idle";
    this.roomId = "";
    this.localPeerId = "";
    this.transportStatus = "disconnected";
    this.lobbyPeersMap.clear();
    this.greetedPeers.clear();
    this.needsReconnectSync = false;
    this.reconnectRequestedPeers.clear();
    this.lastAutoResyncKey = "";
    this.seenAutoResyncKeys.clear();
    this.lastStaleResyncBaseKey = "";
    this.staleSnapshotPeersForResync.clear();
    this.retriedStaleResyncPeers.clear();
    this.session = null;
    this.queuedCommandCount = 0;
    this.lastTurnResolved = null;
    this.errorMessage = "";
    this.statusMessage = "Left multiplayer room.";
    this.notify();
  }

  dispose(): void {
    this.leaveRoom();
    this.listeners.clear();
  }

  private async ensureTransportForManualSdp(
    roomCode: string,
    playerName?: string
  ): Promise<{ readonly epoch: number; readonly transport: IPeerTransport } | null> {
    if (this.transport && this.mode !== "idle") {
      return { epoch: this.connectionEpoch, transport: this.transport };
    }
    return this.joinRoomInternal({
      roomCode,
      playerName:
        playerName !== undefined && playerName.trim().length > 0
          ? playerName
          : this.localPlayerName || DEFAULT_PLAYER_NAME
    });
  }

  private teardownActiveConnection(): void {
    this.connectionEpoch += 1;
    if (this.transport) {
      try {
        this.transport.disconnect();
      } catch {
        // Ignore teardown errors
      }
      this.transport = null;
    }
  }

  private handlePeerConnected(remotePeerId: PeerId): void {
    if (!remotePeerId || remotePeerId === this.localPeerId) {
      return;
    }

    if (this.mode === "lobby") {
      const existing = this.lobbyPeersMap.get(remotePeerId);
      this.lobbyPeersMap.set(remotePeerId, {
        peerId: remotePeerId,
        playerName: existing?.playerName ?? remotePeerId,
        connected: true
      });
      this.sendLobbyHello(remotePeerId);
      this.statusMessage = `Peer ${remotePeerId} connected in room ${this.roomId}`;
      this.notify();
      return;
    }

    if (this.mode === "in_match" && this.session) {
      const snap = this.session.getSnapshot();
      const remoteSlot = snap.slots.find(
        (s) => s.originalPeerId === remotePeerId || s.peerId === remotePeerId
      );
      const localSlot = snap.slots.find((s) => s.factionId === snap.localFactionId);

      const hasMajorityAhead = this.session.hasMajorityAheadAck();
      const localIsReconnecting =
        this.needsReconnectSync ||
        (snap.phase === "DESYNCED" && hasMajorityAhead) ||
        localSlot?.connectionState === "DISCONNECTED" ||
        localSlot?.controller !== "HUMAN";

      let reconnectMigration: PeerId | null | undefined;
      if (
        remoteSlot &&
        (remoteSlot.controller === "BOT" || remoteSlot.connectionState === "DISCONNECTED")
      ) {
        const reconnectRes = this.session.markRemotePeerConnected(remotePeerId);
        reconnectMigration = reconnectRes.migratedCoordinator;
      }

      if (
        remoteSlot &&
        this.transport &&
        typeof this.session.getCurrentTurnMessages === "function"
      ) {
        for (const msg of this.session.getCurrentTurnMessages()) {
          this.transport.sendToPeer(remotePeerId, msg);
        }
      }

      const updatedSnap = this.session.getSnapshot();
      const isUnattestedDesync =
        updatedSnap.phase === "DESYNCED" && !this.session.hasMajorityAheadAck();
      if (localIsReconnecting && remoteSlot && !isUnattestedDesync) {
        if (!this.reconnectRequestedPeers.has(remotePeerId)) {
          this.needsReconnectSync = true;
          this.reconnectRequestedPeers.add(remotePeerId);
          for (const peerId of this.transport?.getConnectedPeers() ?? []) {
            this.reconnectRequestedPeers.add(peerId);
          }

          const expectedCoordinator =
            this.session.getMajorityAheadAttestation()?.coordinatorPeerId ??
            electCoordinatorExcluding(updatedSnap.slots, this.localPeerId);
          const res = this.session.requestReconnect();
          this.dispatchOutbound(res.outbound);
          if (res.violation) {
            this.errorMessage = `[${res.violation.code}] ${res.violation.detail}`;
          } else {
            this.errorMessage = "";
            this.statusMessage = expectedCoordinator
              ? `Reconnected to ${remotePeerId} · Broadcast reconnect request (coordinator ${expectedCoordinator})`
              : `Reconnected to ${remotePeerId} · Broadcast reconnect request`;
          }
          this.notify();
          return;
        }
      }

      if (reconnectMigration !== undefined) {
        const nextCoord = reconnectMigration ?? "none";
        this.statusMessage = `Peer ${remotePeerId} reconnected · Coordinator migrated to ${nextCoord}`;
      } else {
        this.statusMessage = `Peer ${remotePeerId} connected`;
      }
      this.notify();
    }
  }

  private handlePeerDisconnected(remotePeerId: PeerId): void {
    if (this.mode === "lobby") {
      const existed = this.lobbyPeersMap.delete(remotePeerId);
      this.greetedPeers.delete(remotePeerId);
      if (existed) {
        this.statusMessage = `Peer ${remotePeerId} left room ${this.roomId}`;
        this.notify();
      }
      return;
    }

    if (this.mode === "in_match" && this.session) {
      const result = this.session.handlePeerDisconnected(remotePeerId);
      this.reconnectRequestedPeers.delete(remotePeerId);
      const peerSuffix = `\0${remotePeerId}`;
      for (const staleKey of this.staleSnapshotPeersForResync) {
        if (staleKey.endsWith(peerSuffix)) {
          this.staleSnapshotPeersForResync.delete(staleKey);
        }
      }
      const snap = this.session.getSnapshot();
      const hasOtherHumanSlot = snap.slots.some(
        (s) => s.controller === "HUMAN" && s.peerId !== null && s.peerId !== this.localPeerId
      );
      const hasOtherConnectedHumanSlot = snap.slots.some(
        (s) =>
          s.controller === "HUMAN" &&
          s.peerId !== null &&
          s.peerId !== this.localPeerId &&
          s.connectionState === "CONNECTED"
      );
      const unattestedDesync =
        snap.phase === "DESYNCED" && !this.session.hasMajorityAheadAck();
      if (hasOtherHumanSlot && !hasOtherConnectedHumanSlot && !unattestedDesync) {
        this.needsReconnectSync = true;
      }
      if (result.migratedCoordinator !== undefined) {
        const nextCoord = result.migratedCoordinator ?? "none";
        this.statusMessage = `Peer ${remotePeerId} disconnected · Coordinator migrated to ${nextCoord}`;
      } else {
        this.statusMessage = `Peer ${remotePeerId} disconnected`;
      }
      this.applyStepResult(result, true);
      const latestSnap = this.session.getSnapshot();
      const latestUnattestedDesync =
        latestSnap.phase === "DESYNCED" && !this.session.hasMajorityAheadAck();
      if (
        this.needsReconnectSync &&
        !latestUnattestedDesync &&
        this.transport &&
        this.transport.getConnectedPeers().some((peerId) => peerId !== remotePeerId)
      ) {
        this.reconnectRequestedPeers.clear();
        this.requestReconnectSnapshot(remotePeerId);
      }
    }
  }

  private handleIncomingMessage(fromPeerId: PeerId, payload: unknown): void {
    const msg = validateWireMessage(payload);
    if (!msg) {
      this.errorMessage = `Ignored invalid wire message from ${fromPeerId}`;
      this.notify();
      return;
    }

    if (msg.roomId !== this.roomId) {
      this.errorMessage = `Ignored message for room '${msg.roomId}' from ${fromPeerId}`;
      this.notify();
      return;
    }

    if (msg.type === "LOBBY_HELLO") {
      this.handleLobbyHello(fromPeerId, msg);
      return;
    }

    if (msg.type === "LOBBY_START") {
      this.handleLobbyStart(fromPeerId, msg);
      return;
    }

    if (this.mode !== "in_match" || !this.session) {
      return;
    }

    const prevSnap = this.session.getSnapshot();
    const prevPhase = prevSnap.phase;
    const prevTurn = prevSnap.turn;
    const prevStateHash = prevSnap.stateHash;
    const prevController = prevSnap.slots.find(
      (s) => s.factionId === prevSnap.localFactionId
    )?.controller;

    let result: P2PStepResult;
    try {
      result = this.session.handleMessage(fromPeerId, msg);
    } catch (err) {
      this.errorMessage = `Session error handling ${msg.type} from ${fromPeerId}: ${err instanceof Error ? err.message : String(err)}`;
      this.notify();
      return;
    }

    const nextSnap = this.session.getSnapshot();
    const nextLocalSlot = nextSnap.slots.find((s) => s.factionId === nextSnap.localFactionId);
    if (
      nextSnap.turn > prevTurn ||
      nextSnap.stateHash !== prevStateHash ||
      (prevPhase === "DESYNCED" && nextSnap.phase !== "DESYNCED") ||
      (nextLocalSlot?.controller === "BOT" && prevController !== "BOT")
    ) {
      this.queuedCommandCount = 0;
    }

    let preserveStatus = false;
    if (
      msg.type === "SNAPSHOT_SYNC" &&
      msg.targetPeerId === this.localPeerId &&
      result.snapshotApplied === true
    ) {
      this.needsReconnectSync = false;
      this.reconnectRequestedPeers.clear();
      this.lastAutoResyncKey = "";
      this.seenAutoResyncKeys.clear();
      this.lastStaleResyncBaseKey = "";
      this.staleSnapshotPeersForResync.clear();
      this.retriedStaleResyncPeers.clear();
      if (this.transport) {
        this.session.syncConnectedPeers(new Set(this.transport.getConnectedPeers()));
      }
      this.errorMessage = "";
      this.statusMessage = `Snapshot synced from ${msg.fromCoordinatorId} (Turn ${msg.state.turn})`;
      preserveStatus = true;
    } else if (this.handleDesyncAutoClear(prevSnap, nextSnap, result)) {
      preserveStatus = true;
    }
    this.handleDesyncEntryDisarm(prevSnap, nextSnap);

    if (
      this.needsReconnectSync &&
      msg.type === "SNAPSHOT_SYNC" &&
      msg.targetPeerId === this.localPeerId &&
      result.violation?.code === "INVALID_SNAPSHOT"
    ) {
      const att = this.session.getMajorityAheadAttestation();
      const isEligibleRemotePeer =
        fromPeerId !== this.localPeerId &&
        nextSnap.slots.some(
          (s) =>
            (s.controller === "HUMAN" && s.peerId === fromPeerId) ||
            (s.controller === "BOT" && s.originalPeerId === fromPeerId)
        );
      if (att !== null && isEligibleRemotePeer) {
        const staleBaseKey = `${att.turn}:${att.stateHash}:${att.chainHash}:${att.slotsHash}`;
        const stalePeerKey = `${staleBaseKey}\0${fromPeerId}`;
        if (
          !this.retriedStaleResyncPeers.has(stalePeerKey) &&
          this.retriedStaleResyncPeers.size < MAX_MP_PLAYERS * 4 &&
          this.staleSnapshotPeersForResync.size < MAX_MP_PLAYERS * 4
        ) {
          this.staleSnapshotPeersForResync.add(stalePeerKey);
        }
      }
    }

    this.applyStepResult(
      result,
      preserveStatus,
      msg.type === "RECONNECT_REQUEST" ? fromPeerId : undefined
    );
    this.checkAndTriggerMajorityAutoResync(
      nextSnap,
      msg.type === "STATE_HASH_ACK"
        ? {
            peerId: fromPeerId,
            turn: msg.turn,
            stateHash: msg.stateHash,
            chainHash: msg.chainHash,
            slotsHash: msg.slotsHash
          }
        : undefined,
      result.outbound.some((m) => m.type === "RECONNECT_REQUEST")
    );
  }

  private handleDesyncEntryDisarm(
    prevSnap: P2PSessionSnapshot,
    nextSnap: P2PSessionSnapshot
  ): void {
    if (
      prevSnap.phase !== "DESYNCED" &&
      nextSnap.phase === "DESYNCED" &&
      this.session &&
      !this.session.hasMajorityAheadAck()
    ) {
      this.needsReconnectSync = false;
      this.reconnectRequestedPeers.clear();
      this.lastAutoResyncKey = "";
      this.seenAutoResyncKeys.clear();
      this.lastStaleResyncBaseKey = "";
      this.staleSnapshotPeersForResync.clear();
      this.retriedStaleResyncPeers.clear();
    }
  }

  private handleDesyncAutoClear(
    prevSnap: P2PSessionSnapshot,
    nextSnap: P2PSessionSnapshot,
    result: P2PStepResult
  ): boolean {
    if (prevSnap.phase !== "DESYNCED" || nextSnap.phase === "DESYNCED") {
      return false;
    }
    this.needsReconnectSync = false;
    this.reconnectRequestedPeers.clear();
    this.lastAutoResyncKey = "";
    this.seenAutoResyncKeys.clear();
    this.lastStaleResyncBaseKey = "";
    this.staleSnapshotPeersForResync.clear();
    this.retriedStaleResyncPeers.clear();
    if (!result.violation) {
      this.errorMessage = "";
      this.statusMessage = "Desync resolved";
    }
    return true;
  }

  private checkAndTriggerMajorityAutoResync(
    nextSnap: P2PSessionSnapshot,
    incomingAck?: {
      readonly peerId: PeerId;
      readonly turn: number;
      readonly stateHash: string;
      readonly chainHash: string;
      readonly slotsHash: string;
    },
    sessionEmittedReconnect = false
  ): void {
    if (!this.session) {
      return;
    }
    const att = this.session.getMajorityAheadAttestation();
    if (att !== null) {
      const staleBaseKey = `${att.turn}:${att.stateHash}:${att.chainHash}:${att.slotsHash}`;
      const attKey = `${staleBaseKey}:${att.coordinatorPeerId}`;
      if (staleBaseKey !== this.lastStaleResyncBaseKey) {
        this.lastStaleResyncBaseKey = staleBaseKey;
      }
      const stalePeerKey =
        incomingAck !== undefined ? `${staleBaseKey}\0${incomingAck.peerId}` : "";
      const stalePeerCaughtUp =
        incomingAck !== undefined &&
        this.staleSnapshotPeersForResync.has(stalePeerKey) &&
        !this.retriedStaleResyncPeers.has(stalePeerKey) &&
        this.retriedStaleResyncPeers.size < MAX_MP_PLAYERS * 4 &&
        incomingAck.turn === att.turn &&
        incomingAck.stateHash === att.stateHash &&
        incomingAck.chainHash === att.chainHash &&
        incomingAck.slotsHash === att.slotsHash;
      const isNewUnseenAttKey =
        attKey !== this.lastAutoResyncKey && !this.seenAutoResyncKeys.has(attKey);
      if (!this.needsReconnectSync || isNewUnseenAttKey || stalePeerCaughtUp) {
        if (stalePeerCaughtUp) {
          this.staleSnapshotPeersForResync.delete(stalePeerKey);
          this.retriedStaleResyncPeers.add(stalePeerKey);
        }
        this.needsReconnectSync = true;
        this.lastAutoResyncKey = attKey;
        this.seenAutoResyncKeys.add(attKey);
        this.reconnectRequestedPeers.clear();
        if (sessionEmittedReconnect) {
          const connectedPeers = this.transport?.getConnectedPeers() ?? [];
          let mutated = false;
          for (const peerId of connectedPeers) {
            const slot = nextSnap.slots.find(
              (s) => s.peerId === peerId || s.originalPeerId === peerId
            );
            if (slot && (slot.controller === "BOT" || slot.connectionState === "DISCONNECTED")) {
              if (slot.connectionState !== "CONNECTED") {
                mutated = true;
              }
              this.session.markRemotePeerConnected(peerId);
            }
            this.reconnectRequestedPeers.add(peerId);
          }
          if (mutated) {
            const refreshedAtt = this.session.getMajorityAheadAttestation();
            if (refreshedAtt !== null) {
              const refreshedBaseKey = `${refreshedAtt.turn}:${refreshedAtt.stateHash}:${refreshedAtt.chainHash}:${refreshedAtt.slotsHash}`;
              const refreshedKey = `${refreshedBaseKey}:${refreshedAtt.coordinatorPeerId}`;
              this.lastStaleResyncBaseKey = refreshedBaseKey;
              this.lastAutoResyncKey = refreshedKey;
              this.seenAutoResyncKeys.add(refreshedKey);
            }
            this.notify();
          }
        } else {
          this.requestReconnectSnapshot();
          const refreshedAtt = this.session.getMajorityAheadAttestation();
          if (refreshedAtt !== null) {
            const refreshedBaseKey = `${refreshedAtt.turn}:${refreshedAtt.stateHash}:${refreshedAtt.chainHash}:${refreshedAtt.slotsHash}`;
            const refreshedKey = `${refreshedBaseKey}:${refreshedAtt.coordinatorPeerId}`;
            this.lastStaleResyncBaseKey = refreshedBaseKey;
            this.lastAutoResyncKey = refreshedKey;
            this.seenAutoResyncKeys.add(refreshedKey);
          }
        }
      }
    }
  }

  private handleLobbyHello(fromPeerId: PeerId, msg: LobbyHelloMessage): void {
    if (msg.peerId !== fromPeerId) {
      this.errorMessage = `Rejected spoofed LOBBY_HELLO from ${fromPeerId}`;
      this.notify();
      return;
    }

    if (this.mode !== "lobby") {
      return;
    }

    this.lobbyPeersMap.set(fromPeerId, {
      peerId: fromPeerId,
      playerName: msg.playerName,
      connected: true
    });

    if (!this.greetedPeers.has(fromPeerId)) {
      this.sendLobbyHello(fromPeerId);
    }

    this.statusMessage = `${msg.playerName} (${fromPeerId}) joined lobby`;
    this.notify();
  }

  private handleLobbyStart(fromPeerId: PeerId, msg: LobbyStartMessage): void {
    if (this.mode !== "lobby") {
      return;
    }

    const connectedPeers = this.getConnectedLobbyPeersSorted();
    if (connectedPeers.length < MIN_MP_PLAYERS) {
      this.errorMessage = `Rejected LOBBY_START from '${fromPeerId}': at least ${MIN_MP_PLAYERS} connected lobby peers are required`;
      this.notify();
      return;
    }

    const expectedCoordinator = this.computeLobbyCoordinator();
    if (!expectedCoordinator || fromPeerId !== expectedCoordinator) {
      this.errorMessage = `Rejected LOBBY_START from non-coordinator '${fromPeerId}' (expected '${String(expectedCoordinator)}')`;
      this.notify();
      return;
    }

    const connectedPeerIds = new Set<PeerId>(connectedPeers.map((p) => p.peerId));
    const localSlot = msg.slots.find(
      (s) =>
        s.peerId === this.localPeerId &&
        s.controller === "HUMAN" &&
        s.connectionState === "CONNECTED"
    );
    if (!localSlot) {
      this.errorMessage = `Rejected LOBBY_START from '${fromPeerId}': local peer '${this.localPeerId}' must be a CONNECTED HUMAN slot`;
      this.notify();
      return;
    }

    let humanSlotCount = 0;
    let coordinatorIncluded = false;
    for (const slot of msg.slots) {
      if (slot.controller === "HUMAN") {
        humanSlotCount += 1;
        if (slot.connectionState !== "CONNECTED" || slot.peerId === null) {
          this.errorMessage = `Rejected LOBBY_START from '${fromPeerId}': HUMAN slot '${slot.factionId}' must be CONNECTED with a valid peerId`;
          this.notify();
          return;
        }
        if (slot.originalPeerId !== slot.peerId || slot.botPersonality !== null) {
          this.errorMessage = `Rejected LOBBY_START from '${fromPeerId}': HUMAN slot '${slot.factionId}' must have originalPeerId === peerId and botPersonality === null`;
          this.notify();
          return;
        }
        if (slot.peerId !== this.localPeerId && !connectedPeerIds.has(slot.peerId)) {
          this.errorMessage = `Rejected LOBBY_START from '${fromPeerId}': HUMAN slot peer '${slot.peerId}' is not a connected lobby peer`;
          this.notify();
          return;
        }
        if (slot.peerId === fromPeerId) {
          coordinatorIncluded = true;
        }
      } else {
        if (
          slot.originalPeerId !== null ||
          slot.connectionState !== "DISCONNECTED" ||
          slot.peerId !== null ||
          slot.botPersonality === null
        ) {
          this.errorMessage = `Rejected LOBBY_START from '${fromPeerId}': BOT slot '${slot.factionId}' must have peerId === null, originalPeerId === null, connectionState === DISCONNECTED, and non-null botPersonality`;
          this.notify();
          return;
        }
      }
    }

    if (humanSlotCount < MIN_MP_PLAYERS || !coordinatorIncluded) {
      this.errorMessage = `Rejected LOBBY_START from '${fromPeerId}': match must include the coordinator and at least ${MIN_MP_PLAYERS} connected HUMAN slots`;
      this.notify();
      return;
    }

    const preMapDef = msg.mapDefinition ?? getBuiltinMap(msg.mapId);
    if (
      preMapDef &&
      typeof preMapDef.maxPlayers === "number" &&
      Array.isArray(preMapDef.starts) &&
      msg.slots.length > Math.min(preMapDef.maxPlayers, preMapDef.starts.length)
    ) {
      const preMax = Math.min(preMapDef.maxPlayers, preMapDef.starts.length);
      this.errorMessage = `Rejected LOBBY_START from '${fromPeerId}': slot count (${msg.slots.length}) exceeds map capacity (${preMax})`;
      this.notify();
      return;
    }

    const verified = verifyAndConstructLobbyStart(msg);
    if (!verified.valid) {
      this.errorMessage = `Invalid LOBBY_START from ${fromPeerId}: ${verified.error}`;
      this.notify();
      return;
    }

    const mapDef = verified.mapDefinition ?? getBuiltinMap(msg.mapId);
    if (!mapDef) {
      this.errorMessage = `Rejected LOBBY_START from '${fromPeerId}': unknown map '${msg.mapId}'`;
      this.notify();
      return;
    }
    const maxMapSlots = Math.min(mapDef.maxPlayers, mapDef.starts.length);
    if (msg.slots.length > maxMapSlots) {
      this.errorMessage = `Rejected LOBBY_START from '${fromPeerId}': slot count (${msg.slots.length}) exceeds map capacity (${maxMapSlots})`;
      this.notify();
      return;
    }

    try {
      const sessionConfig: P2PTurnSyncSessionConfig = {
        roomId: this.roomId,
        localPeerId: this.localPeerId,
        slots: msg.slots,
        initialState: verified.initialState,
        hexMap: verified.hexMap,
        ...(verified.mapDefinition !== undefined ? { mapDefinition: verified.mapDefinition } : {})
      };
      this.session = new P2PTurnSyncSession(sessionConfig);
      this.mode = "in_match";
      this.lastTurnResolved = null;
      this.queuedCommandCount = 0;
      this.needsReconnectSync = false;
      this.reconnectRequestedPeers.clear();
      this.lastAutoResyncKey = "";
      this.seenAutoResyncKeys.clear();
      this.lastStaleResyncBaseKey = "";
      this.staleSnapshotPeersForResync.clear();
      this.retriedStaleResyncPeers.clear();
      this.errorMessage = "";
      this.statusMessage = `Match started on ${msg.mapId} (Turn ${verified.initialState.turn})`;
    } catch (err) {
      this.errorMessage = `Failed to join match: ${err instanceof Error ? err.message : String(err)}`;
    }
    this.notify();
  }

  private sendLobbyHello(targetPeerId: PeerId): void {
    if (!this.transport || !this.roomId || !this.localPeerId) {
      return;
    }
    const hello: LobbyHelloMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: this.roomId,
      type: "LOBBY_HELLO",
      peerId: this.localPeerId,
      playerName: this.localPlayerName
    };
    this.greetedPeers.add(targetPeerId);
    this.transport.sendToPeer(targetPeerId, hello);
  }

  private dispatchOutbound(
    messages: readonly P2PWireMessage[],
    unicastTargetPeerId?: PeerId
  ): void {
    if (!this.transport) {
      return;
    }
    for (const msg of messages) {
      if (msg.type === "SNAPSHOT_SYNC") {
        this.transport.sendToPeer(msg.targetPeerId, msg);
      } else if (unicastTargetPeerId !== undefined) {
        this.transport.sendToPeer(unicastTargetPeerId, msg);
      } else {
        this.transport.broadcast(msg);
      }
    }
  }

  private applyStepResult(
    result: P2PStepResult,
    preserveStatus = false,
    unicastTargetPeerId?: PeerId
  ): void {
    this.dispatchOutbound(result.outbound, unicastTargetPeerId);

    if (result.turnResolved) {
      this.lastTurnResolved = result.turnResolved;
      this.queuedCommandCount = 0;
      this.needsReconnectSync = false;
      this.reconnectRequestedPeers.clear();
      this.lastAutoResyncKey = "";
      this.seenAutoResyncKeys.clear();
      this.lastStaleResyncBaseKey = "";
      this.staleSnapshotPeersForResync.clear();
      this.retriedStaleResyncPeers.clear();
      this.errorMessage = "";
      this.statusMessage = `Turn ${result.turnResolved.state.turn - 1} resolved · Now Turn ${result.turnResolved.state.turn}`;
    } else if (result.migratedCoordinator !== undefined && !preserveStatus) {
      const nextCoord = result.migratedCoordinator ?? "none";
      this.statusMessage = `Coordinator migrated to ${nextCoord}`;
    }

    if (result.violation) {
      this.errorMessage = `[${result.violation.code}] ${result.violation.detail}`;
      if (result.violation.code === "DESYNC_DETECTED") {
        this.statusMessage = `DESYNC detected at Turn ${result.violation.turn} with ${result.violation.fromPeerId}`;
      }
    }

    if (this.session) {
      const snap = this.session.getSnapshot();
      if (snap.phase === "DESYNCED" && snap.desyncInfo) {
        this.statusMessage = `DESYNC detected at Turn ${snap.desyncInfo.turn} with ${snap.desyncInfo.peerId}`;
        if (!this.errorMessage) {
          this.errorMessage = `[DESYNC_DETECTED] State hash mismatch at Turn ${snap.desyncInfo.turn} with ${snap.desyncInfo.peerId}`;
        }
      }
    }

    this.notify();
  }

  private getConnectedLobbyPeersSorted(): LobbyPeerEntry[] {
    const connected: LobbyPeerEntry[] = [];
    for (const entry of this.lobbyPeersMap.values()) {
      if (entry.connected) {
        connected.push(entry);
      }
    }
    connected.sort((a, b) => compareCodeUnits(a.peerId, b.peerId));
    return connected;
  }

  private computeLobbyCoordinator(): PeerId | null {
    const peerIds: PeerId[] = [];
    for (const entry of this.lobbyPeersMap.values()) {
      if (entry.connected) {
        peerIds.push(entry.peerId);
      }
    }
    return electLowestPeerId(peerIds);
  }

  private buildSnapshot(): MpControllerSnapshot {
    const sessionSnap = this.session ? this.session.getSnapshot() : null;
    const lobbyPeers = [...this.lobbyPeersMap.values()].sort((a, b) =>
      compareCodeUnits(a.peerId, b.peerId)
    );
    const coordinatorPeerId =
      this.mode === "in_match" && sessionSnap
        ? sessionSnap.coordinatorPeerId
        : this.mode === "lobby"
          ? this.computeLobbyCoordinator()
          : null;
    const isLocalCoordinator =
      coordinatorPeerId !== null &&
      this.localPeerId.length > 0 &&
      coordinatorPeerId === this.localPeerId;
    const localCommittedThisTurn =
      sessionSnap !== null && sessionSnap.committedFactions.includes(sessionSnap.localFactionId);

    return {
      mode: this.mode,
      roomId: this.roomId,
      localPeerId: this.localPeerId,
      localPlayerName: this.localPlayerName,
      transportStatus: this.transportStatus,
      lobbyPeers,
      coordinatorPeerId,
      isLocalCoordinator,
      session: sessionSnap,
      localCommittedThisTurn,
      queuedCommandCount: this.queuedCommandCount,
      statusMessage: this.statusMessage,
      errorMessage: this.errorMessage,
      lastTurnResolved: this.lastTurnResolved
    };
  }

  private notify(): void {
    this.snapshot = this.buildSnapshot();
    for (const listener of [...this.listeners]) {
      listener(this.snapshot);
    }
  }
}
