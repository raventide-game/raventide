import {
  MAX_MP_PLAYERS,
  MAX_PLAYER_NAME_LENGTH,
  MIN_MP_PLAYERS,
  MP_PROTOCOL_VERSION,
  P2PTurnSyncSession,
  buildLobbyStartMessage,
  electLowestPeerId,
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
  generatePeerId,
  generateTurnNonce,
  sanitizeRoomCode,
  type IPeerTransport,
  type ManualSdpAnswerResult,
  type ManualSdpOfferResult,
  type TransportStatus
} from "./transport";
import { WebRtcMeshTransport, type WebRtcMeshOptions } from "./webrtcMesh";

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
  readonly relayUrl?: string;
  readonly preferredPeerId?: string;
}

export interface MultiplayerControllerOptions {
  readonly createTransport?: (options: WebRtcMeshOptions) => IPeerTransport;
}

const DEFAULT_MANUAL_ROOM_CODE = "RAVEN-793";
const DEFAULT_PLAYER_NAME = "Jarl Bjorn";
const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/g;
const FORBIDDEN_NAMES = new Set<string>(["__proto__", "constructor", "prototype"]);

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

function extractRoomIdFromManualToken(token: string): string | null {
  try {
    const trimmed = token.trim();
    if (!trimmed || typeof globalThis.atob !== "function") {
      return null;
    }
    const binary = globalThis.atob(trimmed);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const decoded: unknown = JSON.parse(new TextDecoder().decode(bytes));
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

  private queuedCommandCount = 0;
  private statusMessage = "";
  private errorMessage = "";
  private lastTurnResolved: TurnResult | null = null;

  private snapshot: MpControllerSnapshot;

  constructor(options?: MultiplayerControllerOptions) {
    this.createTransport =
      options?.createTransport ?? ((meshOptions) => new WebRtcMeshTransport(meshOptions));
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
    this.teardownActiveConnection();

    const cleanRoom = sanitizeRoomCode(params.roomCode);
    if (!cleanRoom) {
      this.mode = "idle";
      this.roomId = "";
      this.localPeerId = "";
      this.transportStatus = "disconnected";
      this.statusMessage = "";
      this.errorMessage = "Room code must contain at least one letter or number.";
      this.notify();
      return;
    }

    const cleanName = sanitizePlayerName(params.playerName);
    const trimmedPreferred = params.preferredPeerId?.trim() ?? "";
    const localPeerId =
      trimmedPreferred && isValidPeerId(trimmedPreferred)
        ? trimmedPreferred
        : generatePeerId("jarl");
    const cleanRelayUrl = params.relayUrl?.trim() || undefined;

    const epoch = ++this.connectionEpoch;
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
    this.session = null;
    this.lastTurnResolved = null;
    this.queuedCommandCount = 0;
    this.errorMessage = "";
    this.statusMessage = `Joining room ${cleanRoom}...`;

    const meshOptions: WebRtcMeshOptions = cleanRelayUrl
      ? { roomId: cleanRoom, localPeerId, relayUrl: cleanRelayUrl }
      : { roomId: cleanRoom, localPeerId };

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
      return;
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
      if (this.connectionEpoch !== epoch || this.transport !== transport) return;
      this.errorMessage = err instanceof Error ? err.message : String(err);
      this.transportStatus = "disconnected";
      this.notify();
    }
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

    const turnBefore = this.session.getSnapshot().turn;
    const nonce = generateTurnNonce();
    const result = this.session.submitLocalTurn(commands, nonce);

    if (!result.violation) {
      this.queuedCommandCount = commands.length;
      this.errorMessage = "";
      this.statusMessage = `Committed Turn ${turnBefore} (${commands.length} command${commands.length === 1 ? "" : "s"})`;
    }

    this.applyStepResult(result);
  }

  voteBotTakeover(targetFactionId: FactionId): void {
    if (this.mode !== "in_match" || !this.session) {
      this.errorMessage = "Cannot vote for bot takeover outside an active multiplayer match.";
      this.notify();
      return;
    }

    const result = this.session.voteBotTakeover(targetFactionId);
    if (!result.violation) {
      this.errorMessage = "";
      this.statusMessage = `Voted for bot takeover of ${targetFactionId}`;
    }

    this.applyStepResult(result);
  }

  requestReconnectSnapshot(): void {
    if (this.mode !== "in_match" || !this.session || !this.transport) {
      return;
    }

    const snap = this.session.getSnapshot();
    const coord = snap.coordinatorPeerId;
    if (!coord || coord === this.localPeerId) {
      this.statusMessage = "Local peer is already the current coordinator.";
      this.notify();
      return;
    }

    const step = this.session.handlePeerReconnected(this.localPeerId);
    for (const msg of step.outbound) {
      this.transport.sendToPeer(coord, msg);
    }
    if (step.violation) {
      this.errorMessage = `[${step.violation.code}] ${step.violation.detail}`;
    } else {
      this.errorMessage = "";
      this.statusMessage = `Requested snapshot resync from coordinator ${coord}`;
    }
    this.notify();
  }

  async createManualOffer(): Promise<ManualSdpOfferResult> {
    await this.ensureTransportForManualSdp(this.roomId || DEFAULT_MANUAL_ROOM_CODE);
    if (!this.transport) {
      throw new Error("Multiplayer transport is not initialized.");
    }
    try {
      const offer = await this.transport.createManualOffer();
      this.errorMessage = "";
      this.statusMessage = "Manual SDP offer token created. Share it with your peer.";
      this.notify();
      return offer;
    } catch (err) {
      this.errorMessage = err instanceof Error ? err.message : String(err);
      this.notify();
      throw err;
    }
  }

  async acceptManualOffer(token: string): Promise<ManualSdpAnswerResult> {
    const tokenRoomId = extractRoomIdFromManualToken(token);
    await this.ensureTransportForManualSdp(
      this.transport ? this.roomId : (tokenRoomId ?? this.roomId) || DEFAULT_MANUAL_ROOM_CODE
    );
    if (!this.transport) {
      throw new Error("Multiplayer transport is not initialized.");
    }
    try {
      const answer = await this.transport.acceptManualOffer(token);
      this.errorMessage = "";
      this.statusMessage = `Manual SDP answer created for ${answer.remotePeerId}. Send it back to complete handshake.`;
      this.notify();
      return answer;
    } catch (err) {
      this.errorMessage = err instanceof Error ? err.message : String(err);
      this.notify();
      throw err;
    }
  }

  async acceptManualAnswer(token: string): Promise<void> {
    if (!this.transport) {
      await this.ensureTransportForManualSdp(this.roomId || DEFAULT_MANUAL_ROOM_CODE);
    }
    if (!this.transport) {
      throw new Error("Multiplayer transport is not initialized.");
    }
    try {
      await this.transport.acceptManualAnswer(token);
      this.errorMessage = "";
      this.statusMessage = "Manual SDP answer accepted. Establishing P2P data channel...";
      this.notify();
    } catch (err) {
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

  private async ensureTransportForManualSdp(roomCode: string): Promise<void> {
    if (this.transport && this.mode !== "idle") {
      return;
    }
    await this.joinRoom({
      roomCode,
      playerName: this.localPlayerName || DEFAULT_PLAYER_NAME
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

      if (
        remoteSlot &&
        remoteSlot.connectionState === "DISCONNECTED" &&
        remoteSlot.originalPeerId === remotePeerId
      ) {
        const localIsReconnecting =
          snap.phase === "DESYNCED" ||
          localSlot?.connectionState === "DISCONNECTED" ||
          localSlot?.controller !== "HUMAN" ||
          (snap.coordinatorPeerId !== null && snap.coordinatorPeerId !== this.localPeerId) ||
          (remoteSlot.controller === "HUMAN" &&
            compareCodeUnits(this.localPeerId, remotePeerId) > 0);

        if (localIsReconnecting) {
          const targetCoordinator =
            snap.coordinatorPeerId && snap.coordinatorPeerId !== this.localPeerId
              ? snap.coordinatorPeerId
              : remotePeerId;
          const step = this.session.handlePeerReconnected(this.localPeerId);
          for (const outMsg of step.outbound) {
            this.transport?.sendToPeer(targetCoordinator, outMsg);
          }
          this.statusMessage = `Reconnected to ${remotePeerId} · Sent reconnect request to ${targetCoordinator}`;
          this.notify();
          return;
        }
      }

      this.statusMessage = `Peer ${remotePeerId} connected`;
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
      if (result.migratedCoordinator !== undefined) {
        const nextCoord = result.migratedCoordinator ?? "none";
        this.statusMessage = `Peer ${remotePeerId} disconnected · Coordinator migrated to ${nextCoord}`;
      } else {
        this.statusMessage = `Peer ${remotePeerId} disconnected`;
      }
      this.applyStepResult(result, true);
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

    const result = this.session.handleMessage(fromPeerId, msg);
    this.applyStepResult(result);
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

    const expectedCoordinator = this.computeLobbyCoordinator();
    if (fromPeerId !== expectedCoordinator) {
      this.errorMessage = `Rejected LOBBY_START from non-coordinator '${fromPeerId}' (expected '${String(expectedCoordinator)}')`;
      this.notify();
      return;
    }

    const verified = verifyAndConstructLobbyStart(msg);
    if (!verified.valid) {
      this.errorMessage = `Invalid LOBBY_START from ${fromPeerId}: ${verified.error}`;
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

  private dispatchOutbound(messages: readonly P2PWireMessage[]): void {
    if (!this.transport) {
      return;
    }
    for (const msg of messages) {
      if (msg.type === "SNAPSHOT_SYNC") {
        this.transport.sendToPeer(msg.targetPeerId, msg);
      } else {
        this.transport.broadcast(msg);
      }
    }
  }

  private applyStepResult(result: P2PStepResult, preserveStatus = false): void {
    this.dispatchOutbound(result.outbound);

    if (result.turnResolved) {
      this.lastTurnResolved = result.turnResolved;
      this.queuedCommandCount = 0;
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
