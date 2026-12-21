import {
  generatePeerId,
  MAX_P2P_MESSAGE_BYTES,
  MAX_PEERS_PER_ROOM,
  RTC_DATA_CHANNEL_LABEL,
  sanitizeRoomCode,
  type IPeerTransport,
  type ManualSdpAnswerResult,
  type ManualSdpOfferResult,
  type PeerTransportEvents,
  type TransportStatus
} from "./transport";

const SIGNAL_CHANNEL_PREFIX = "raventide-signal-v1:";
const CHUNK_PAYLOAD_CHARS = 16_384;
const MAX_CHUNKS_PER_MESSAGE = 512;
const MAX_INFLIGHT_CHUNKS_PER_PEER = 32;
const CHUNK_REASSEMBLY_TTL_MS = 30_000;
const MAX_BUFFERED_ICE_CANDIDATES = 128;
const DEFAULT_MANUAL_ICE_GATHER_TIMEOUT_MS = 2_000;
const PRESENCE_REANNOUNCE_MS = 120;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export interface RTCDataChannelLike {
  readonly label: string;
  readonly readyState: RTCDataChannelState;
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
  readonly localPeerId: string;
  readonly relayUrl?: string;
  readonly iceServers?: readonly RTCIceServer[];
  readonly manualIceGatherTimeoutMs?: number;
  readonly createPeerConnection?: (config: RTCConfiguration) => RTCPeerConnectionLike;
  readonly createBroadcastChannel?: ((name: string) => BroadcastChannelLike) | null;
  readonly createWebSocket?: (url: string) => WebSocketLike;
}

type SignalKind = "PRESENCE" | "OFFER" | "ANSWER" | "ICE" | "BYE";

interface SignalEnvelope {
  readonly roomId: string;
  readonly kind: SignalKind;
  readonly from: string;
  readonly to?: string;
  readonly sdp?: RTCSessionDescriptionInit;
  readonly candidate?: RTCIceCandidateInit | null;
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

interface PeerEntry {
  readonly peerId: string;
  readonly pc: RTCPeerConnectionLike;
  dc: RTCDataChannelLike | null;
  connected: boolean;
  makingOffer: boolean;
  ignoreOffer: boolean;
  remoteDescriptionSet: boolean;
  pendingIceCandidates: RTCIceCandidateInit[];
  chunkBuffers: Map<string, ChunkAssembly>;
  chunkBytesInFlight: number;
}

interface PendingManualOffer {
  readonly offerId: string;
  readonly pc: RTCPeerConnectionLike;
  readonly dc: RTCDataChannelLike;
}

interface ManualSdpPayload {
  readonly v: 1;
  readonly kind: "offer" | "answer";
  readonly roomId: string;
  readonly from: string;
  readonly to?: string;
  readonly offerId?: string;
  readonly sdp: RTCSessionDescriptionInit;
}

function utf8ByteLength(text: string): number {
  return textEncoder.encode(text).byteLength;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isChunkEnvelopeCandidate(value: unknown): boolean {
  return isRecord(value) && value.__rvChunk === true;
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
  if (typeof candidate.toJSON === "function") {
    return candidate.toJSON();
  }
  const init: RTCIceCandidateInit = { candidate: candidate.candidate };
  if (candidate.sdpMid !== undefined) {
    init.sdpMid = candidate.sdpMid;
  }
  if (candidate.sdpMLineIndex !== undefined) {
    init.sdpMLineIndex = candidate.sdpMLineIndex;
  }
  return init;
}

function encodeBase64Json(payload: unknown): string {
  const bytes = textEncoder.encode(JSON.stringify(payload));
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  return globalThis.btoa(binary);
}

function decodeBase64Json(token: string): unknown {
  const trimmed = token.trim();
  if (!trimmed) {
    throw new Error("Empty SDP token");
  }
  const binary = globalThis.atob(trimmed);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return JSON.parse(textDecoder.decode(bytes));
}

function parseManualSdpToken(rawToken: string, expectedKind: "offer" | "answer"): ManualSdpPayload {
  let decoded: unknown;
  try {
    decoded = decodeBase64Json(rawToken);
  } catch {
    throw new Error(`Invalid manual SDP ${expectedKind} token`);
  }
  if (!isRecord(decoded)) {
    throw new Error(`Malformed manual SDP ${expectedKind} payload`);
  }
  if (decoded.v !== 1 || decoded.kind !== expectedKind) {
    throw new Error(`Unexpected manual SDP token kind (expected ${expectedKind})`);
  }
  if (typeof decoded.roomId !== "string" || typeof decoded.from !== "string" || !decoded.from) {
    throw new Error(`Missing roomId or peer ID in manual SDP ${expectedKind} token`);
  }
  if (
    !isRecord(decoded.sdp) ||
    decoded.sdp.type !== expectedKind ||
    typeof decoded.sdp.sdp !== "string"
  ) {
    throw new Error(`Missing or invalid SDP description in manual ${expectedKind} token`);
  }
  const result: ManualSdpPayload = {
    v: 1,
    kind: expectedKind,
    roomId: decoded.roomId,
    from: decoded.from,
    sdp: { type: expectedKind, sdp: decoded.sdp.sdp },
    ...(typeof decoded.to === "string" ? { to: decoded.to } : {}),
    ...(typeof decoded.offerId === "string" ? { offerId: decoded.offerId } : {})
  };
  return result;
}

function isValidRelayUrl(url: string): boolean {
  return /^wss?:\/\/\S+$/i.test(url);
}

export class WebRtcMeshTransport implements IPeerTransport {
  readonly localPeerId: string;
  readonly roomId: string;

  private readonly relayUrl: string | undefined;
  private readonly iceServers: readonly RTCIceServer[];
  private readonly manualIceGatherTimeoutMs: number;
  private readonly createPeerConnectionFn: (config: RTCConfiguration) => RTCPeerConnectionLike;
  private readonly createBroadcastChannelFn: ((name: string) => BroadcastChannelLike) | null;
  private readonly createWebSocketFn: (url: string) => WebSocketLike;

  private events: PeerTransportEvents = {};
  private status: TransportStatus = "disconnected";
  private disposed = false;

  private broadcastChannel: BroadcastChannelLike | null = null;
  private relaySocket: WebSocketLike | null = null;
  private readonly peers = new Map<string, PeerEntry>();
  private readonly earlyIceCandidates = new Map<string, RTCIceCandidateInit[]>();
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
    const cleanPeerId = options.localPeerId.trim();
    if (!cleanPeerId) {
      throw new Error("WebRtcMeshTransport requires a non-empty localPeerId");
    }

    this.roomId = cleanRoom;
    this.localPeerId = cleanPeerId;
    this.relayUrl = options.relayUrl?.trim() || undefined;
    this.iceServers = options.iceServers ? [...options.iceServers] : [];
    this.manualIceGatherTimeoutMs =
      options.manualIceGatherTimeoutMs ?? DEFAULT_MANUAL_ICE_GATHER_TIMEOUT_MS;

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

    this.disposed = false;
    this.events = events;
    this.setStatus("connecting");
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
        this.emitError(`Invalid relayUrl (must start with ws:// or wss://): ${this.relayUrl}`);
      } else {
        this.openRelaySocket(this.relayUrl);
      }
    }

    this.setStatus("connected");
    this.sendPresence();

    const reannounceTimer = setTimeout(() => {
      this.activeTimers.delete(reannounceTimer);
      if (!this.disposed && this.status === "connected") {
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
    this.detachUnloadListeners();

    for (const timer of this.activeTimers) {
      clearTimeout(timer);
    }
    this.activeTimers.clear();
    for (const resolveGather of [...this.pendingGatherResolvers]) {
      resolveGather();
    }
    this.pendingGatherResolvers.clear();

    this.sendSignal({
      roomId: this.roomId,
      kind: "BYE",
      from: this.localPeerId
    });

    for (const peerId of [...this.peers.keys()]) {
      this.teardownPeer(peerId, false);
    }
    this.earlyIceCandidates.clear();

    for (const pending of this.pendingManualOffers.values()) {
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
    if (this.peers.size + this.pendingManualOffers.size >= MAX_PEERS_PER_ROOM) {
      throw new Error(`Room peer limit (${MAX_PEERS_PER_ROOM}) reached`);
    }

    const offerId = generatePeerId("manual");
    const pc = this.createPc();
    const dc = pc.createDataChannel(RTC_DATA_CHANNEL_LABEL, { ordered: true });

    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await this.waitForIceGatheringComplete(pc);

      const localDesc = pc.localDescription ?? offer;
      const tokenPayload: ManualSdpPayload = {
        v: 1,
        kind: "offer",
        roomId: this.roomId,
        from: this.localPeerId,
        offerId,
        sdp: serializeDescription(localDesc)
      };

      this.pendingManualOffers.set(offerId, { offerId, pc, dc });
      return {
        remotePeerId: offerId,
        token: encodeBase64Json(tokenPayload)
      };
    } catch (err) {
      this.safeCloseChannel(dc);
      this.safeClosePc(pc);
      throw err;
    }
  }

  async acceptManualOffer(offerToken: string): Promise<ManualSdpAnswerResult> {
    const parsed = parseManualSdpToken(offerToken, "offer");
    if (sanitizeRoomCode(parsed.roomId) !== this.roomId) {
      throw new Error(`Manual SDP room mismatch: expected ${this.roomId}`);
    }
    if (parsed.from === this.localPeerId) {
      throw new Error("Cannot accept manual SDP offer from self");
    }
    if (!this.peers.has(parsed.from) && this.peers.size >= MAX_PEERS_PER_ROOM) {
      throw new Error(`Room peer limit (${MAX_PEERS_PER_ROOM}) reached`);
    }

    if (this.peers.has(parsed.from)) {
      this.teardownPeer(parsed.from, true);
    }

    const peer = this.createPeerEntry(parsed.from, false);
    try {
      await peer.pc.setRemoteDescription(parsed.sdp);
      peer.remoteDescriptionSet = true;

      const answer = await peer.pc.createAnswer();
      await peer.pc.setLocalDescription(answer);
      await this.waitForIceGatheringComplete(peer.pc);

      const localDesc = peer.pc.localDescription ?? answer;
      const answerPayload: ManualSdpPayload = {
        v: 1,
        kind: "answer",
        roomId: this.roomId,
        from: this.localPeerId,
        to: parsed.from,
        sdp: serializeDescription(localDesc),
        ...(parsed.offerId ? { offerId: parsed.offerId } : {})
      };

      return {
        remotePeerId: parsed.from,
        token: encodeBase64Json(answerPayload)
      };
    } catch (err) {
      this.teardownPeer(parsed.from, false);
      throw err;
    }
  }

  async acceptManualAnswer(answerToken: string): Promise<void> {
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

    let pending: PendingManualOffer | undefined;
    if (parsed.offerId) {
      pending = this.pendingManualOffers.get(parsed.offerId);
    }
    if (!pending) {
      const firstKey = this.pendingManualOffers.keys().next().value;
      if (firstKey !== undefined) {
        pending = this.pendingManualOffers.get(firstKey);
      }
    }
    if (!pending) {
      throw new Error("No matching pending manual offer found");
    }
    this.pendingManualOffers.delete(pending.offerId);

    if (this.peers.has(parsed.from)) {
      this.teardownPeer(parsed.from, true);
    }

    const peer: PeerEntry = {
      peerId: parsed.from,
      pc: pending.pc,
      dc: null,
      connected: false,
      makingOffer: false,
      ignoreOffer: false,
      remoteDescriptionSet: false,
      pendingIceCandidates: [],
      chunkBuffers: new Map(),
      chunkBytesInFlight: 0
    };
    this.peers.set(parsed.from, peer);
    this.wirePeerConnectionEvents(peer, false);
    this.attachDataChannel(peer, pending.dc);

    try {
      await peer.pc.setRemoteDescription(parsed.sdp);
      peer.remoteDescriptionSet = true;
    } catch (err) {
      this.teardownPeer(parsed.from, false);
      throw err;
    }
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
    try {
      const ws = this.createWebSocketFn(url);
      ws.onopen = () => {
        if (!this.disposed) {
          this.sendPresence();
        }
      };
      ws.onmessage = (ev: MessageEvent) => {
        if (typeof ev.data !== "string") {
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
        this.emitError("Relay WebSocket encountered an error");
      };
      ws.onclose = () => {
        if (this.relaySocket === ws) {
          this.relaySocket = null;
        }
      };
      this.relaySocket = ws;
    } catch (err) {
      this.emitError(`Failed to connect relay WebSocket: ${String(err)}`);
    }
  }

  private sendPresence(to?: string): void {
    this.sendSignal({
      roomId: this.roomId,
      kind: "PRESENCE",
      from: this.localPeerId,
      ...(to ? { to } : {})
    });
  }

  private sendSignal(envelope: SignalEnvelope): void {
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

  private handleSignalEnvelope(raw: unknown): void {
    if (this.disposed || !isRecord(raw)) {
      return;
    }
    if (typeof raw.roomId !== "string" || sanitizeRoomCode(raw.roomId) !== this.roomId) {
      return;
    }
    if (
      typeof raw.from !== "string" ||
      raw.from.length === 0 ||
      raw.from.length > 64 ||
      raw.from === this.localPeerId
    ) {
      return;
    }
    if (raw.to !== undefined && raw.to !== this.localPeerId) {
      return;
    }

    const from = raw.from;
    const kind = raw.kind;

    switch (kind) {
      case "PRESENCE":
        this.handlePresence(from, typeof raw.to === "string" ? raw.to : undefined);
        break;
      case "OFFER":
        if (isRecord(raw.sdp) && raw.sdp.type === "offer" && typeof raw.sdp.sdp === "string") {
          void this.handleOffer(from, { type: "offer", sdp: raw.sdp.sdp });
        }
        break;
      case "ANSWER":
        if (isRecord(raw.sdp) && raw.sdp.type === "answer" && typeof raw.sdp.sdp === "string") {
          void this.handleAnswer(from, { type: "answer", sdp: raw.sdp.sdp });
        }
        break;
      case "ICE":
        if (raw.candidate === null || isRecord(raw.candidate)) {
          void this.handleIceCandidate(
            from,
            raw.candidate === null ? null : (raw.candidate as RTCIceCandidateInit)
          );
        }
        break;
      case "BYE":
        this.earlyIceCandidates.delete(from);
        this.teardownPeer(from, true);
        break;
      default:
        break;
    }
  }

  private handlePresence(remotePeerId: string, targetedTo: string | undefined): void {
    const existing = this.peers.get(remotePeerId);
    if (existing) {
      if (
        existing.pc.iceConnectionState === "failed" ||
        existing.pc.iceConnectionState === "closed" ||
        existing.pc.connectionState === "failed" ||
        existing.pc.connectionState === "closed"
      ) {
        this.teardownPeer(remotePeerId, true);
      } else {
        return;
      }
    }

    if (this.peers.size >= MAX_PEERS_PER_ROOM) {
      this.emitError(`Ignoring peer ${remotePeerId}: room limit (${MAX_PEERS_PER_ROOM}) reached`);
      return;
    }

    if (this.localPeerId < remotePeerId) {
      void this.initiateConnection(remotePeerId);
    } else if (!targetedTo) {
      this.sendPresence(remotePeerId);
    }
  }

  private async initiateConnection(remotePeerId: string): Promise<void> {
    if (this.disposed || this.peers.has(remotePeerId)) {
      return;
    }

    const peer = this.createPeerEntry(remotePeerId, true);
    const dc = peer.pc.createDataChannel(RTC_DATA_CHANNEL_LABEL, { ordered: true });
    this.attachDataChannel(peer, dc);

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
        sdp: serializeDescription(desc)
      });
    } catch (err) {
      this.emitError(`Failed to initiate offer to ${remotePeerId}: ${String(err)}`);
      this.teardownPeer(remotePeerId, true);
    } finally {
      peer.makingOffer = false;
    }
  }

  private async handleOffer(remotePeerId: string, sdp: RTCSessionDescriptionInit): Promise<void> {
    if (this.disposed) {
      return;
    }

    let peer = this.peers.get(remotePeerId);
    if (!peer) {
      if (this.peers.size >= MAX_PEERS_PER_ROOM) {
        this.emitError(`Ignoring offer from ${remotePeerId}: room limit reached`);
        return;
      }
      peer = this.createPeerEntry(remotePeerId, true);
    }

    const polite = this.localPeerId > remotePeerId;
    const offerCollision = peer.makingOffer || peer.pc.signalingState !== "stable";
    peer.ignoreOffer = !polite && offerCollision;
    if (peer.ignoreOffer) {
      return;
    }

    try {
      if (offerCollision && peer.pc.signalingState !== "stable") {
        await peer.pc.setLocalDescription({ type: "rollback" });
      }
      if (this.disposed || this.peers.get(remotePeerId) !== peer) {
        return;
      }
      await peer.pc.setRemoteDescription(sdp);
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
        sdp: serializeDescription(desc)
      });
    } catch (err) {
      this.emitError(`Failed to handle offer from ${remotePeerId}: ${String(err)}`);
      this.teardownPeer(remotePeerId, true);
    }
  }

  private async handleAnswer(remotePeerId: string, sdp: RTCSessionDescriptionInit): Promise<void> {
    const peer = this.peers.get(remotePeerId);
    if (!peer || this.disposed) {
      return;
    }
    if (peer.pc.signalingState !== "have-local-offer") {
      return;
    }

    try {
      peer.ignoreOffer = false;
      await peer.pc.setRemoteDescription(sdp);
      peer.remoteDescriptionSet = true;
      await this.flushPendingIceCandidates(peer);
    } catch (err) {
      this.emitError(`Failed to apply answer from ${remotePeerId}: ${String(err)}`);
      this.teardownPeer(remotePeerId, true);
    }
  }

  private async handleIceCandidate(
    remotePeerId: string,
    candidate: RTCIceCandidateInit | null
  ): Promise<void> {
    if (this.disposed || candidate === null) {
      return;
    }

    const peer = this.peers.get(remotePeerId);
    if (!peer) {
      if (
        !this.earlyIceCandidates.has(remotePeerId) &&
        this.earlyIceCandidates.size >= MAX_PEERS_PER_ROOM
      ) {
        return;
      }
      let queue = this.earlyIceCandidates.get(remotePeerId);
      if (!queue) {
        queue = [];
        this.earlyIceCandidates.set(remotePeerId, queue);
      }
      if (queue.length < MAX_BUFFERED_ICE_CANDIDATES) {
        queue.push(candidate);
      }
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

  private createPeerEntry(remotePeerId: string, trickleIce: boolean): PeerEntry {
    const pc = this.createPc();
    const early = this.earlyIceCandidates.get(remotePeerId);
    this.earlyIceCandidates.delete(remotePeerId);

    const peer: PeerEntry = {
      peerId: remotePeerId,
      pc,
      dc: null,
      connected: false,
      makingOffer: false,
      ignoreOffer: false,
      remoteDescriptionSet: false,
      pendingIceCandidates: early ? [...early] : [],
      chunkBuffers: new Map(),
      chunkBytesInFlight: 0
    };

    this.peers.set(remotePeerId, peer);
    this.wirePeerConnectionEvents(peer, trickleIce);
    return peer;
  }

  private wirePeerConnectionEvents(peer: PeerEntry, trickleIce: boolean): void {
    const { pc, peerId } = peer;

    if (trickleIce) {
      pc.onicecandidate = (ev: RTCPeerConnectionIceEvent) => {
        if (this.disposed || this.peers.get(peerId) !== peer || !ev.candidate) {
          return;
        }
        this.sendSignal({
          roomId: this.roomId,
          kind: "ICE",
          from: this.localPeerId,
          to: peerId,
          candidate: serializeIceCandidate(ev.candidate)
        });
      };
    }

    pc.ondatachannel = (ev: RTCDataChannelEvent) => {
      if (this.disposed || this.peers.get(peerId) !== peer) {
        return;
      }
      this.attachDataChannel(peer, ev.channel);
    };

    const handleDisconnectState = () => {
      if (this.peers.get(peerId) !== peer) {
        return;
      }
      const iceState = pc.iceConnectionState;
      const connState = pc.connectionState;
      if (
        iceState === "disconnected" ||
        iceState === "failed" ||
        iceState === "closed" ||
        connState === "failed" ||
        connState === "closed"
      ) {
        this.teardownPeer(peerId, true);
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
      if (!peer.connected) {
        peer.connected = true;
        this.events.onPeerConnected?.(peer.peerId);
      }
    };

    dc.onopen = handleOpen;
    dc.onclose = () => {
      if (this.peers.get(peer.peerId) === peer) {
        this.teardownPeer(peer.peerId, true);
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

  private teardownPeer(peerId: string, notifyDisconnect: boolean): void {
    const peer = this.peers.get(peerId);
    if (!peer) {
      return;
    }
    this.peers.delete(peerId);

    const wasConnected = peer.connected;
    peer.connected = false;
    peer.chunkBuffers.clear();
    peer.chunkBytesInFlight = 0;
    peer.pendingIceCandidates.length = 0;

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

    if (serialized.length <= CHUNK_PAYLOAD_CHARS && !isChunkEnvelopeCandidate(payload)) {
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
    try {
      for (let i = 0; i < frames.length; i += 1) {
        const frame = frames[i];
        if (frame !== undefined) {
          dc.send(frame);
        }
      }
      return true;
    } catch (err) {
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
      try {
        const payload: unknown = JSON.parse(fullSerialized);
        this.events.onMessage?.(peer.peerId, payload);
      } catch {
        this.emitError(`Rejected malformed reassembled JSON from ${peer.peerId}`);
      }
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
