import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildLobbyStartMessage,
  computeSlotsHash,
  getBuiltinMap,
  type P2PTurnSyncSession,
  type PeerSlot
} from "@raventide/engine";
import {
  createSignedPeerIdentity,
  generatePeerId,
  generateRoomCode,
  generateTurnNonce,
  HANDSHAKE_TIMEOUT_MS,
  ICE_DISCONNECT_GRACE_MS,
  isValidPeerId,
  MAX_P2P_MESSAGE_BYTES,
  MAX_PEER_ID_LENGTH,
  MAX_PEERS_PER_ROOM,
  DEFAULT_RELAY_URL,
  MAX_SIGNAL_FRAME_BYTES,
  RTC_DATA_CHANNEL_LABEL,
  sanitizeRoomCode,
  type TransportStatus
} from "../net/transport";
import {
  DEFAULT_ICE_SERVERS,
  hasForbiddenKeys,
  MAX_PENDING_SIG_VERIFICATIONS,
  REQUIRED_SELF_CERT_PEER_ID_RE,
  signManualSdpToken,
  signSignalEnvelope,
  WebRtcMeshTransport,
  type BroadcastChannelLike,
  type RTCDataChannelLike,
  type RTCPeerConnectionLike,
  type WebRtcMeshOptions,
  type WebSocketLike
} from "../net/webrtcMesh";
import { MultiplayerController } from "../net/mpController";

class InertWebSocket {
  readonly readyState = 0;
  onopen = null;
  onmessage = null;
  onerror = null;
  onclose = null;
  send(): void {}
  close(): void {}
}

beforeEach(() => {
  vi.stubGlobal("WebSocket", InertWebSocket);
});

class FakeBroadcastBus {
  private readonly channels = new Map<string, Set<FakeBroadcastChannel>>();

  register(channel: FakeBroadcastChannel): void {
    let set = this.channels.get(channel.name);
    if (!set) {
      set = new Set();
      this.channels.set(channel.name, set);
    }
    set.add(channel);
  }

  unregister(channel: FakeBroadcastChannel): void {
    this.channels.get(channel.name)?.delete(channel);
  }

  broadcast(sender: FakeBroadcastChannel, message: unknown): void {
    const peers = this.channels.get(sender.name);
    if (!peers) {
      return;
    }
    const cloned = structuredClone(message);
    for (const target of [...peers]) {
      if (target === sender || target.closed) {
        continue;
      }
      queueMicrotask(() => {
        if (!target.closed) {
          target.onmessage?.({ data: cloned } as MessageEvent);
        }
      });
    }
  }
}

class FakeBroadcastChannel implements BroadcastChannelLike {
  onmessage: ((ev: MessageEvent) => unknown) | null = null;
  closed = false;

  constructor(
    readonly name: string,
    private readonly bus: FakeBroadcastBus
  ) {
    this.bus.register(this);
  }

  postMessage(message: unknown): void {
    if (this.closed) {
      return;
    }
    this.bus.broadcast(this, message);
  }

  close(): void {
    if (this.closed) {
      return;
    }
    this.closed = true;
    this.bus.unregister(this);
  }
}

class FakeRTCDataChannel implements RTCDataChannelLike {
  readyState: RTCDataChannelState = "connecting";
  onopen: ((ev: Event) => unknown) | null = null;
  onclose: ((ev: Event) => unknown) | null = null;
  onerror: ((ev: Event) => unknown) | null = null;
  onmessage: ((ev: MessageEvent) => unknown) | null = null;

  peerChannel: FakeRTCDataChannel | null = null;
  readonly sentFrames: string[] = [];

  constructor(readonly label: string) {}

  linkOpen(other: FakeRTCDataChannel): void {
    this.peerChannel = other;
    other.peerChannel = this;
    this.readyState = "open";
    other.readyState = "open";
    queueMicrotask(() => {
      if (this.readyState === "open") {
        this.onopen?.(new Event("open"));
      }
      if (other.readyState === "open") {
        other.onopen?.(new Event("open"));
      }
    });
  }

  send(data: string): void {
    if (this.readyState !== "open") {
      throw new Error("RTCDataChannel is not open");
    }
    this.sentFrames.push(data);
    const target = this.peerChannel;
    if (!target || target.readyState !== "open") {
      return;
    }
    queueMicrotask(() => {
      if (target.readyState === "open") {
        target.onmessage?.({ data } as MessageEvent);
      }
    });
  }

  close(): void {
    if (this.readyState === "closed") {
      return;
    }
    this.readyState = "closed";
    this.onclose?.(new Event("close"));
    const other = this.peerChannel;
    this.peerChannel = null;
    if (other && other.readyState !== "closed") {
      other.peerChannel = null;
      other.readyState = "closed";
      queueMicrotask(() => {
        other.onclose?.(new Event("close"));
      });
    }
  }

  injectRawIncoming(data: string): void {
    this.onmessage?.({ data } as MessageEvent);
  }
}

class FakeRtcNetwork {
  private nextId = 1;
  private readonly pcs = new Map<string, FakeRTCPeerConnection>();
  readonly createdPcs: FakeRTCPeerConnection[] = [];

  createPeerConnection = (_config: RTCConfiguration): FakeRTCPeerConnection => {
    const id = `pc-${this.nextId++}`;
    const pc = new FakeRTCPeerConnection(id, this);
    this.pcs.set(id, pc);
    this.createdPcs.push(pc);
    return pc;
  };

  getById(id: string): FakeRTCPeerConnection | undefined {
    return this.pcs.get(id);
  }
}

class FakeRTCPeerConnection implements RTCPeerConnectionLike {
  signalingState: RTCSignalingState = "stable";
  iceConnectionState: RTCIceConnectionState = "new";
  iceGatheringState: RTCIceGatheringState = "new";
  connectionState: RTCPeerConnectionState = "new";
  localDescription: RTCSessionDescriptionInit | null = null;
  remoteDescription: RTCSessionDescriptionInit | null = null;

  onicecandidate: ((ev: RTCPeerConnectionIceEvent) => unknown) | null = null;
  oniceconnectionstatechange: ((ev: Event) => unknown) | null = null;
  onconnectionstatechange: ((ev: Event) => unknown) | null = null;
  onicegatheringstatechange: ((ev: Event) => unknown) | null = null;
  ondatachannel: ((ev: RTCDataChannelEvent) => unknown) | null = null;

  localChannel: FakeRTCDataChannel | null = null;
  remoteChannel: FakeRTCDataChannel | null = null;
  readonly addedIceCandidates: RTCIceCandidateInit[] = [];
  offersCreated = 0;
  answersCreated = 0;
  rollbacks = 0;
  closed = false;

  constructor(
    readonly id: string,
    private readonly net: FakeRtcNetwork
  ) {}

  createDataChannel(label: string, _init?: RTCDataChannelInit): FakeRTCDataChannel {
    const ch = new FakeRTCDataChannel(label);
    this.localChannel = ch;
    return ch;
  }

  async createOffer(): Promise<RTCSessionDescriptionInit> {
    this.offersCreated += 1;
    return { type: "offer", sdp: `v=0\r\na=fake-pc:${this.id}\r\na=role:offer\r\n` };
  }

  async createAnswer(): Promise<RTCSessionDescriptionInit> {
    this.answersCreated += 1;
    return { type: "answer", sdp: `v=0\r\na=fake-pc:${this.id}\r\na=role:answer\r\n` };
  }

  async setLocalDescription(desc?: RTCLocalSessionDescriptionInit): Promise<void> {
    if (desc?.type === "rollback") {
      this.rollbacks += 1;
      this.localDescription = null;
      this.signalingState = "stable";
      return;
    }
    this.localDescription =
      desc && desc.type ? { type: desc.type, sdp: desc.sdp ?? "" } : null;
    if (desc?.type === "offer") {
      this.signalingState = "have-local-offer";
    } else if (desc?.type === "answer") {
      this.signalingState = "stable";
    }
    this.iceGatheringState = "gathering";
    queueMicrotask(() => {
      if (this.closed) {
        return;
      }
      const fakeCandidate: RTCIceCandidateInit = {
        candidate: `candidate:${this.id} 1 udp 2122260223 127.0.0.1 50000 typ host`,
        sdpMid: "0",
        sdpMLineIndex: 0
      };
      this.onicecandidate?.({
        candidate: {
          ...fakeCandidate,
          toJSON: () => fakeCandidate
        }
      } as unknown as RTCPeerConnectionIceEvent);
      this.iceGatheringState = "complete";
      this.onicecandidate?.({ candidate: null } as unknown as RTCPeerConnectionIceEvent);
      this.onicegatheringstatechange?.(new Event("icegatheringstatechange"));
    });
    this.tryLinkWithRemote();
  }

  async setRemoteDescription(desc: RTCSessionDescriptionInit): Promise<void> {
    this.remoteDescription = { type: desc.type, sdp: desc.sdp ?? "" };
    if (desc.type === "offer") {
      this.signalingState = "have-remote-offer";
    } else if (desc.type === "answer") {
      this.signalingState = "stable";
    }
    this.tryLinkWithRemote();
  }

  async addIceCandidate(candidate?: RTCIceCandidateInit | null): Promise<void> {
    if (!this.remoteDescription) {
      throw new Error("InvalidStateError: remote description is not set");
    }
    if (candidate) {
      this.addedIceCandidates.push(candidate);
    }
  }

  close(): void {
    if (this.closed) {
      return;
    }
    this.closed = true;
    this.signalingState = "closed";
    this.iceConnectionState = "closed";
    this.connectionState = "closed";
    this.localChannel?.close();
    this.remoteChannel?.close();
  }

  private tryLinkWithRemote(): void {
    if (this.closed || !this.remoteDescription?.sdp || !this.localDescription?.sdp) {
      return;
    }
    const match = /a=fake-pc:(pc-\d+)/.exec(this.remoteDescription.sdp);
    if (!match || !match[1]) {
      return;
    }
    const remotePc = this.net.getById(match[1]);
    if (!remotePc || remotePc.closed) {
      return;
    }

    const offerer = this.localDescription.type === "offer" ? this : remotePc;
    const answerer = offerer === this ? remotePc : this;
    if (answerer.localDescription?.type !== "answer") {
      return;
    }
    if (!offerer.localChannel || offerer.localChannel.peerChannel) {
      return;
    }

    const answererChannel = new FakeRTCDataChannel(offerer.localChannel.label);
    answerer.remoteChannel = answererChannel;

    offerer.iceConnectionState = "connected";
    offerer.connectionState = "connected";
    answerer.iceConnectionState = "connected";
    answerer.connectionState = "connected";

    queueMicrotask(() => {
      if (offerer.closed || answerer.closed || !offerer.localChannel) {
        return;
      }
      answerer.ondatachannel?.({
        channel: answererChannel
      } as unknown as RTCDataChannelEvent);
      offerer.localChannel.linkOpen(answererChannel);
    });
  }
}

class UnopenedWebSocket implements WebSocketLike {
  readyState = 0;
  onopen: ((ev: Event) => unknown) | null = null;
  onmessage: ((ev: MessageEvent) => unknown) | null = null;
  onerror: ((ev: Event) => unknown) | null = null;
  onclose: ((ev: Event) => unknown) | null = null;

  open(): void {
    this.readyState = 1;
    this.onopen?.(new Event("open"));
  }

  send(): void {}

  close(): void {}
}

class FakeWebSocketHub {
  private readonly sockets = new Set<FakeWebSocket>();
  readonly urlsOpened: string[] = [];

  createWebSocket = (url: string): FakeWebSocket => {
    this.urlsOpened.push(url);
    const ws = new FakeWebSocket(url, this);
    this.sockets.add(ws);
    return ws;
  };

  unregister(ws: FakeWebSocket): void {
    this.sockets.delete(ws);
  }

  relay(sender: FakeWebSocket, data: string): void {
    for (const sock of [...this.sockets]) {
      if (sock === sender || sock.readyState !== 1) {
        continue;
      }
      queueMicrotask(() => {
        if (sock.readyState === 1) {
          sock.onmessage?.({ data } as MessageEvent);
        }
      });
    }
  }
}

class FakeWebSocket implements WebSocketLike {
  readyState = 0;
  onopen: ((ev: Event) => unknown) | null = null;
  onmessage: ((ev: MessageEvent) => unknown) | null = null;
  onerror: ((ev: Event) => unknown) | null = null;
  onclose: ((ev: Event) => unknown) | null = null;

  constructor(
    readonly url: string,
    private readonly hub: FakeWebSocketHub
  ) {
    queueMicrotask(() => {
      if (this.readyState === 0) {
        this.readyState = 1;
        this.onopen?.(new Event("open"));
      }
    });
  }

  send(data: string): void {
    if (this.readyState !== 1) {
      throw new Error("WebSocket not open");
    }
    this.hub.relay(this, data);
  }

  close(): void {
    if (this.readyState === 3) {
      return;
    }
    this.readyState = 3;
    this.hub.unregister(this);
    this.onclose?.(new Event("close"));
  }
}

async function flushAsync(rounds = 12): Promise<void> {
  for (let i = 0; i < rounds; i += 1) {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
}

describe("M9 transport helpers", () => {
  it("generates 128-bit CSPRNG peer IDs and 32-char hex turn nonces", () => {
    const id1 = generatePeerId();
    const id2 = generatePeerId("host");
    const id3 = generatePeerId("jarl");
    expect(id1).toMatch(/^peer-[0-9a-f]{32}$/);
    expect(id2).toMatch(/^host-[0-9a-f]{32}$/);
    expect(id3).toMatch(/^jarl-[0-9a-f]{32}$/);
    expect(id3.length).toBeLessThanOrEqual(MAX_PEER_ID_LENGTH);
    expect(id1).not.toBe(id2);

    const n1 = generateTurnNonce();
    const n2 = generateTurnNonce();
    expect(n1).toMatch(/^[0-9a-f]{32}$/);
    expect(n2).toMatch(/^[0-9a-f]{32}$/);
    expect(n1).not.toBe(n2);
  });

  it("sanitizes room codes and exports signaling/handshake limits and peer ID validator", () => {
    expect(sanitizeRoomCode("  fjord_raid-01!@#  ")).toBe("FJORD_RAID-01");
    expect(sanitizeRoomCode("a".repeat(50))).toHaveLength(32);
    expect(MAX_P2P_MESSAGE_BYTES).toBe(2 * 1024 * 1024);
    expect(MAX_PEERS_PER_ROOM).toBe(16);
    expect(MAX_PEER_ID_LENGTH).toBe(64);
    expect(MAX_SIGNAL_FRAME_BYTES).toBe(64 * 1024);
    expect(HANDSHAKE_TIMEOUT_MS).toBe(15_000);
    expect(ICE_DISCONNECT_GRACE_MS).toBe(2_000);
    expect(RTC_DATA_CHANNEL_LABEL).toBe("raventide-p2p-v1");

    expect(isValidPeerId("jarl-0123456789abcdef0123456789abcdef")).toBe(true);
    expect(isValidPeerId("")).toBe(false);
    expect(isValidPeerId("a".repeat(65))).toBe(false);
    expect(isValidPeerId("peer with space")).toBe(false);
    expect(isValidPeerId("peer\nline")).toBe(false);
    expect(isValidPeerId("__proto__")).toBe(false);
    expect(isValidPeerId("constructor")).toBe(false);
    expect(isValidPeerId("prototype")).toBe(false);
  });

  it("creates self-certifying ECDSA P-256 peer identities bound to public key fingerprint", async () => {
    const id = await createSignedPeerIdentity("jarl");
    expect(id.peerId).toMatch(/^jarl-pk-[0-9a-f]{32}$/);
    expect(id.peerId.length).toBeLessThanOrEqual(MAX_PEER_ID_LENGTH);
    expect(id.fingerprintHex).toMatch(/^[0-9a-f]{32}$/);
    expect(id.peerId.endsWith(id.fingerprintHex)).toBe(true);
    expect(id.publicKeyJwk.kty).toBe("EC");
    expect(id.publicKeyJwk.crv).toBe("P-256");
  });
});

describe("M9 WebRtcMeshTransport", () => {
  it("establishes a 3-peer full mesh with deterministic initiators and broadcasts to all peers", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    const makePeer = (localPeerId: string) => {
      const ownedPcs: FakeRTCPeerConnection[] = [];
      const statuses: TransportStatus[] = [];
      const connected: string[] = [];
      const messages: Array<{ from: string; payload: unknown }> = [];

      const transport = new WebRtcMeshTransport({
        roomId: "twin-fjords",
        localPeerId,
        createPeerConnection: (cfg) => {
          const pc = rtcNet.createPeerConnection(cfg);
          ownedPcs.push(pc);
          return pc;
        },
        createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
      });

      return {
        transport,
        ownedPcs,
        statuses,
        connected,
        messages,
        connect: () =>
          transport.connect({
            onStatusChange: (s) => statuses.push(s),
            onPeerConnected: (peerId) => connected.push(peerId),
            onMessage: (from, payload) => messages.push({ from, payload })
          })
      };
    };

    const peerC = makePeer("peer-c");
    const peerB = makePeer("peer-b");
    const peerA = makePeer("peer-a");

    // Join in reverse lexicographical order to verify non-initiator presence reply
    await peerC.connect();
    await peerB.connect();
    await peerA.connect();
    await vi.waitFor(
      () => {
        for (const peer of [peerA, peerB, peerC]) {
          expect(peer.transport.getConnectedPeers()).toHaveLength(2);
        }
      },
      { timeout: 5_000, interval: 5 }
    );

    expect(peerA.transport.roomId).toBe("TWIN-FJORDS");
    expect(peerA.statuses).toContain("connected");
    expect([...peerA.transport.getConnectedPeers()].sort()).toEqual(["peer-b", "peer-c"]);
    expect([...peerB.transport.getConnectedPeers()].sort()).toEqual(["peer-a", "peer-c"]);
    expect([...peerC.transport.getConnectedPeers()].sort()).toEqual(["peer-a", "peer-b"]);

    // Deterministic initiator check: A initiates 2 offers (to B and C), B initiates 1 (to C), C initiates 0
    const offersByA = peerA.ownedPcs.reduce((sum, pc) => sum + pc.offersCreated, 0);
    const offersByB = peerB.ownedPcs.reduce((sum, pc) => sum + pc.offersCreated, 0);
    const offersByC = peerC.ownedPcs.reduce((sum, pc) => sum + pc.offersCreated, 0);
    expect(offersByA).toBe(2);
    expect(offersByB).toBe(1);
    expect(offersByC).toBe(0);

    // Broadcast delivery to all peers
    const sentCount = peerB.transport.broadcast({ kind: "ORDERS", turn: 1, units: [1, 2, 3] });
    expect(sentCount).toBe(2);
    await flushAsync();

    expect(peerA.messages).toEqual([
      { from: "peer-b", payload: { kind: "ORDERS", turn: 1, units: [1, 2, 3] } }
    ]);
    expect(peerC.messages).toEqual([
      { from: "peer-b", payload: { kind: "ORDERS", turn: 1, units: [1, 2, 3] } }
    ]);
    expect(peerB.messages).toEqual([]);

    // Direct sendToPeer and unknown peer rejection
    expect(peerA.transport.sendToPeer("peer-c", { kind: "PING" })).toBe(true);
    expect(peerA.transport.sendToPeer("peer-unknown", { kind: "PING" })).toBe(false);
    await flushAsync();

    expect(peerC.messages).toHaveLength(2);
    expect(peerC.messages[1]).toEqual({ from: "peer-a", payload: { kind: "PING" } });
    expect(peerB.messages).toEqual([]);

    peerA.transport.disconnect();
    peerB.transport.disconnect();
    peerC.transport.disconnect();
  });

  it("authenticates fromPeerId via channel binding so spoofed payload fields cannot forge sender", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    const receivedByB: Array<{ from: string; payload: unknown }> = [];
    const peerA = new WebRtcMeshTransport({
      roomId: "AUTH-ROOM",
      localPeerId: "peer-alpha",
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    const peerB = new WebRtcMeshTransport({
      roomId: "AUTH-ROOM",
      localPeerId: "peer-bravo",
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });

    await peerA.connect({});
    await peerB.connect({
      onMessage: (from, payload) => receivedByB.push({ from, payload })
    });
    await flushAsync();

    const spoofedPayload = {
      fromPeerId: "peer-host-spoof",
      from: "peer-charlie",
      sender: "admin",
      kind: "TURN_REVEAL",
      nonce: "deadbeef"
    };

    expect(peerA.sendToPeer("peer-bravo", spoofedPayload)).toBe(true);
    await flushAsync();

    expect(receivedByB).toHaveLength(1);
    expect(receivedByB[0]?.from).toBe("peer-alpha");
    expect(receivedByB[0]?.payload).toEqual(spoofedPayload);

    peerA.disconnect();
    peerB.disconnect();
  });

  it("chunks large ~80 KB payloads into <=16 KB frames and reassembles them identically", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();
    const pcsA: FakeRTCPeerConnection[] = [];
    const receivedByB: Array<{ from: string; payload: unknown }> = [];

    const peerA = new WebRtcMeshTransport({
      roomId: "CHUNK-ROOM",
      localPeerId: "peer-a",
      createPeerConnection: (cfg) => {
        const pc = rtcNet.createPeerConnection(cfg);
        pcsA.push(pc);
        return pc;
      },
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    const peerB = new WebRtcMeshTransport({
      roomId: "CHUNK-ROOM",
      localPeerId: "peer-b",
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });

    await peerA.connect({});
    await peerB.connect({
      onMessage: (from, payload) => receivedByB.push({ from, payload })
    });
    await flushAsync();

    const largeSnapshot = {
      kind: "SNAPSHOT_SYNC",
      turn: 42,
      tiles: Array.from({ length: 1200 }, (_, i) => ({
        q: i % 40,
        r: Math.floor(i / 40),
        owner: i % 2 === 0 ? "peer-a" : "peer-b",
        blob: "X".repeat(40)
      }))
    };
    const serializedLen = JSON.stringify(largeSnapshot).length;
    expect(serializedLen).toBeGreaterThan(75_000);

    expect(peerA.sendToPeer("peer-b", largeSnapshot)).toBe(true);
    await flushAsync();

    const dc = pcsA[0]?.localChannel;
    expect(dc).toBeTruthy();
    expect(dc!.sentFrames.length).toBeGreaterThan(4);
    for (const rawFrame of dc!.sentFrames) {
      const parsed = JSON.parse(rawFrame) as {
        __rvChunk: boolean;
        id: string;
        idx: number;
        total: number;
        data: string;
      };
      expect(parsed.__rvChunk).toBe(true);
      expect(parsed.data.length).toBeLessThanOrEqual(16_384);
      expect(parsed.total).toBe(dc!.sentFrames.length);
    }

    expect(receivedByB).toHaveLength(1);
    expect(receivedByB[0]?.from).toBe("peer-a");
    expect(receivedByB[0]?.payload).toEqual(largeSnapshot);

    peerA.disconnect();
    peerB.disconnect();
  });

  it("rejects oversized outgoing and incoming payloads exceeding MAX_P2P_MESSAGE_BYTES", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();
    const pcsB: FakeRTCPeerConnection[] = [];
    const errorsA: string[] = [];
    const errorsB: string[] = [];
    const receivedByB: unknown[] = [];

    const peerA = new WebRtcMeshTransport({
      roomId: "LIMIT-ROOM",
      localPeerId: "peer-a",
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    const peerB = new WebRtcMeshTransport({
      roomId: "LIMIT-ROOM",
      localPeerId: "peer-b",
      createPeerConnection: (cfg) => {
        const pc = rtcNet.createPeerConnection(cfg);
        pcsB.push(pc);
        return pc;
      },
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });

    await peerA.connect({ onError: (e) => errorsA.push(e) });
    await peerB.connect({
      onError: (e) => errorsB.push(e),
      onMessage: (_from, payload) => receivedByB.push(payload)
    });
    await flushAsync();

    const oversized = { kind: "HUGE", blob: "A".repeat(MAX_P2P_MESSAGE_BYTES + 1024) };
    expect(peerA.sendToPeer("peer-b", oversized)).toBe(false);
    expect(peerA.broadcast(oversized)).toBe(0);
    expect(errorsA.length).toBeGreaterThanOrEqual(2);
    await flushAsync();
    expect(receivedByB).toHaveLength(0);

    // Also test incoming oversized raw frame directly injected on peer B's channel
    const bChannel = pcsB[0]?.remoteChannel;
    expect(bChannel).toBeTruthy();
    bChannel!.injectRawIncoming("B".repeat(MAX_P2P_MESSAGE_BYTES + 64));
    expect(errorsB.length).toBeGreaterThanOrEqual(1);
    expect(receivedByB).toHaveLength(0);

    // Also test incoming chunked stream whose reassembled size exceeds MAX_P2P_MESSAGE_BYTES
    const chunkSize = 64 * 1024;
    const totalChunks = Math.ceil((MAX_P2P_MESSAGE_BYTES + chunkSize) / chunkSize);
    const errorsBeforeChunks = errorsB.length;
    for (let idx = 0; idx < totalChunks; idx += 1) {
      bChannel!.injectRawIncoming(
        JSON.stringify({
          __rvChunk: true,
          id: "oversized-stream",
          idx,
          total: totalChunks,
          data: "Z".repeat(chunkSize)
        })
      );
    }
    expect(errorsB.length).toBeGreaterThan(errorsBeforeChunks);
    expect(receivedByB).toHaveLength(0);

    peerA.disconnect();
    peerB.disconnect();
  });

  it("immediately notifies remaining peers on graceful disconnect and abrupt channel close", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();
    const pcsC: FakeRTCPeerConnection[] = [];

    const disconnectedOnB: string[] = [];
    const disconnectedOnC: string[] = [];
    const messagesOnC: Array<{ from: string; payload: unknown }> = [];

    const peerA = new WebRtcMeshTransport({
      roomId: "LEAVE-ROOM",
      localPeerId: "peer-a",
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    const peerB = new WebRtcMeshTransport({
      roomId: "LEAVE-ROOM",
      localPeerId: "peer-b",
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    const peerC = new WebRtcMeshTransport({
      roomId: "LEAVE-ROOM",
      localPeerId: "peer-c",
      createPeerConnection: (cfg) => {
        const pc = rtcNet.createPeerConnection(cfg);
        pcsC.push(pc);
        return pc;
      },
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });

    await peerA.connect({});
    await peerB.connect({
      onPeerDisconnected: (id) => disconnectedOnB.push(id)
    });
    await peerC.connect({
      onPeerDisconnected: (id) => disconnectedOnC.push(id),
      onMessage: (from, payload) => messagesOnC.push({ from, payload })
    });
    await flushAsync();

    // Graceful disconnect by A
    peerA.disconnect();
    await flushAsync();

    expect(disconnectedOnB).toEqual(["peer-a"]);
    expect(disconnectedOnC).toEqual(["peer-a"]);
    expect(peerB.getConnectedPeers()).toEqual(["peer-c"]);
    expect(peerC.getConnectedPeers()).toEqual(["peer-b"]);

    // Remaining peers B <-> C continue communicating
    expect(peerB.sendToPeer("peer-c", { kind: "STILL_ALIVE" })).toBe(true);
    await flushAsync();
    expect(messagesOnC).toEqual([{ from: "peer-b", payload: { kind: "STILL_ALIVE" } }]);

    // Abrupt channel close without BYE between B and C
    const bcChannelOnC = pcsC.find((pc) => pc.remoteChannel && pc.remoteChannel.readyState === "open")
      ?.remoteChannel;
    expect(bcChannelOnC).toBeTruthy();
    bcChannelOnC!.close();
    await flushAsync();

    expect(disconnectedOnC).toEqual(["peer-a", "peer-b"]);
    expect(disconnectedOnB).toEqual(["peer-a", "peer-c"]);
    expect(peerC.getConnectedPeers()).toEqual([]);

    peerB.disconnect();
    peerC.disconnect();
  });

  it("connects two peers via manual SDP copy/paste fallback with zero signaling server", async () => {
    const rtcNet = new FakeRtcNetwork();
    const connectedA: string[] = [];
    const connectedB: string[] = [];
    const messagesA: Array<{ from: string; payload: unknown }> = [];
    const messagesB: Array<{ from: string; payload: unknown }> = [];

    // Explicitly no BroadcastChannel and no relayUrl
    const peerA = new WebRtcMeshTransport({
      roomId: "MANUAL-42",
      localPeerId: "peer-host",
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: null
    });
    const peerB = new WebRtcMeshTransport({
      roomId: "MANUAL-42",
      localPeerId: "peer-guest",
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: null
    });

    await peerA.connect({
      onPeerConnected: (id) => connectedA.push(id),
      onMessage: (from, payload) => messagesA.push({ from, payload })
    });
    await peerB.connect({
      onPeerConnected: (id) => connectedB.push(id),
      onMessage: (from, payload) => messagesB.push({ from, payload })
    });

    const offer = await peerA.createManualOffer();
    expect(offer.token.length).toBeGreaterThan(20);

    const answer = await peerB.acceptManualOffer(offer.token);
    expect(answer.remotePeerId).toBe("peer-host");
    expect(answer.token.length).toBeGreaterThan(20);

    await peerA.acceptManualAnswer(answer.token);
    await flushAsync();

    expect(connectedA).toEqual(["peer-guest"]);
    expect(connectedB).toEqual(["peer-host"]);
    expect(peerA.getConnectedPeers()).toEqual(["peer-guest"]);
    expect(peerB.getConnectedPeers()).toEqual(["peer-host"]);

    expect(peerA.sendToPeer("peer-guest", { kind: "HELLO_GUEST" })).toBe(true);
    expect(peerB.sendToPeer("peer-host", { kind: "HELLO_HOST" })).toBe(true);
    await flushAsync();

    expect(messagesB).toEqual([{ from: "peer-host", payload: { kind: "HELLO_GUEST" } }]);
    expect(messagesA).toEqual([{ from: "peer-guest", payload: { kind: "HELLO_HOST" } }]);

    // Rejects mismatched room token
    const wrongRoomPeer = new WebRtcMeshTransport({
      roomId: "OTHER-ROOM",
      localPeerId: "peer-other",
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: null
    });
    await wrongRoomPeer.connect({});
    await expect(wrongRoomPeer.acceptManualOffer(offer.token)).rejects.toThrow(/room/i);

    peerA.disconnect();
    peerB.disconnect();
    wrongRoomPeer.disconnect();
  });

  it("opens a relay WebSocket only for an explicit wss:// relayUrl or a loopback ws:// relayUrl", async () => {
    const rtcNet = new FakeRtcNetwork();
    const wsHub = new FakeWebSocketHub();
    const createWsSpy = vi.fn(wsHub.createWebSocket);

    const noRelay = new WebRtcMeshTransport({
      roomId: "NO-RELAY",
      localPeerId: "peer-1",
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: null,
      createWebSocket: createWsSpy
    });
    await noRelay.connect({});
    expect(createWsSpy).not.toHaveBeenCalled();
    noRelay.disconnect();

    const errors: string[] = [];
    const badRelay = new WebRtcMeshTransport({
      roomId: "BAD-RELAY",
      localPeerId: "peer-1",
      relayUrl: "https://example.com/not-ws",
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: null,
      createWebSocket: createWsSpy
    });
    await badRelay.connect({ onError: (e) => errors.push(e) });
    expect(createWsSpy).not.toHaveBeenCalled();
    expect(errors.length).toBeGreaterThanOrEqual(1);
    badRelay.disconnect();

    // Valid wss:// relay connects two peers without BroadcastChannel
    const wsPeerA = new WebRtcMeshTransport({
      roomId: "WS-ROOM",
      localPeerId: "peer-a",
      relayUrl: "wss://relay.example.test/signal",
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: null,
      createWebSocket: wsHub.createWebSocket
    });
    const wsPeerB = new WebRtcMeshTransport({
      roomId: "WS-ROOM",
      localPeerId: "peer-b",
      relayUrl: "wss://relay.example.test/signal",
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: null,
      createWebSocket: wsHub.createWebSocket
    });

    await wsPeerA.connect({});
    await wsPeerB.connect({});
    await flushAsync();

    expect(wsHub.urlsOpened).toEqual([
      "wss://relay.example.test/signal/WS-ROOM",
      "wss://relay.example.test/signal/WS-ROOM"
    ]);
    expect(wsPeerA.getConnectedPeers()).toEqual(["peer-b"]);
    expect(wsPeerB.getConnectedPeers()).toEqual(["peer-a"]);

    wsPeerA.disconnect();
    wsPeerB.disconnect();
  });

  it("passes the default public STUN servers to RTCPeerConnection on the manual SDP path", async () => {
    const rtcNet = new FakeRtcNetwork();
    const configs: RTCConfiguration[] = [];
    const peer = new WebRtcMeshTransport({
      roomId: "ICE-ROOM",
      localPeerId: "peer-ice",
      createPeerConnection: (config) => {
        configs.push(config);
        return rtcNet.createPeerConnection(config);
      },
      createBroadcastChannel: null
    });
    await peer.connect({});
    await peer.createManualOffer();

    expect(configs[0]?.iceServers).toEqual(DEFAULT_ICE_SERVERS);
    peer.disconnect();
  });

  it("lists only public STUN servers in the defaults and no TURN server", () => {
    expect(DEFAULT_ICE_SERVERS).toEqual([
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun.cloudflare.com:3478" }
    ]);
  });

  it("uses an explicit iceServers option instead of the defaults", async () => {
    const rtcNet = new FakeRtcNetwork();
    const configs: RTCConfiguration[] = [];
    const peer = new WebRtcMeshTransport({
      roomId: "ICE-OVERRIDE",
      localPeerId: "peer-ice-override",
      iceServers: [],
      createPeerConnection: (config) => {
        configs.push(config);
        return rtcNet.createPeerConnection(config);
      },
      createBroadcastChannel: null
    });
    await peer.connect({});
    await peer.createManualOffer();

    expect(configs[0]?.iceServers).toEqual([]);
    peer.disconnect();
  });

  it("appends the room code as the path of the relay URL", async () => {
    const rtcNet = new FakeRtcNetwork();
    const wsHub = new FakeWebSocketHub();
    const peer = new WebRtcMeshTransport({
      roomId: "PATH-ROOM",
      localPeerId: "peer-path",
      relayUrl: `${DEFAULT_RELAY_URL}/`,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: null,
      createWebSocket: wsHub.createWebSocket
    });
    await peer.connect({});
    peer.disconnect();

    expect(wsHub.urlsOpened).toEqual([`${DEFAULT_RELAY_URL}/PATH-ROOM`]);
  });

  it("requires wss:// for remote relays and accepts ws:// only on loopback hosts", async () => {
    const rtcNet = new FakeRtcNetwork();
    const wsHub = new FakeWebSocketHub();
    const errors: string[] = [];
    for (const relayUrl of ["ws://relay.example.test", "ws://192.168.1.5:8787"]) {
      const peer = new WebRtcMeshTransport({
        roomId: "LOOP-ROOM",
        localPeerId: "peer-loop",
        relayUrl,
        createPeerConnection: rtcNet.createPeerConnection,
        createBroadcastChannel: null,
        createWebSocket: wsHub.createWebSocket
      });
      await peer.connect({ onError: (detail) => errors.push(detail) });
      peer.disconnect();
    }
    expect(wsHub.urlsOpened).toEqual([]);
    expect(errors).toHaveLength(2);

    for (const relayUrl of ["ws://127.0.0.1:8787", "ws://localhost:8787"]) {
      const peer = new WebRtcMeshTransport({
        roomId: "LOOP-ROOM",
        localPeerId: "peer-loop",
        relayUrl,
        createPeerConnection: rtcNet.createPeerConnection,
        createBroadcastChannel: null,
        createWebSocket: wsHub.createWebSocket
      });
      await peer.connect({});
      peer.disconnect();
    }
    expect(wsHub.urlsOpened).toEqual([
      "ws://127.0.0.1:8787/LOOP-ROOM",
      "ws://localhost:8787/LOOP-ROOM"
    ]);
  });

  it("tells the user that manual SDP still works when the relay is unavailable", async () => {
    const rtcNet = new FakeRtcNetwork();
    const sockets: UnopenedWebSocket[] = [];
    const errors: string[] = [];
    const peer = new WebRtcMeshTransport({
      roomId: "RELAY-DOWN",
      localPeerId: "peer-down",
      relayUrl: "wss://relay.example.test",
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: null,
      createWebSocket: () => {
        const ws = new UnopenedWebSocket();
        sockets.push(ws);
        return ws;
      }
    });
    await peer.connect({ onError: (detail) => errors.push(detail) });

    sockets[0]!.onclose?.(new Event("close"));
    expect(errors.at(-1)).toBe(
      "Signaling relay closed before it opened and is unavailable. Manual offer and answer (copy and paste) still work."
    );

    const dropped = new WebRtcMeshTransport({
      roomId: "RELAY-DROP",
      localPeerId: "peer-drop",
      relayUrl: "wss://relay.example.test",
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: null,
      createWebSocket: () => {
        const ws = new UnopenedWebSocket();
        sockets.push(ws);
        return ws;
      }
    });
    const droppedErrors: string[] = [];
    await dropped.connect({ onError: (detail) => droppedErrors.push(detail) });
    sockets[1]!.open();
    sockets[1]!.onerror?.(new Event("error"));
    expect(droppedErrors.at(-1)).toBe(
      "Signaling relay is unavailable. Manual offer and answer (copy and paste) still work."
    );

    peer.disconnect();
    dropped.disconnect();
  });

  it("generates random room codes that survive sanitizing unchanged", () => {
    const codes = Array.from({ length: 20 }, () => generateRoomCode());

    for (const code of codes) {
      expect(code).toMatch(/^[A-Z0-9]{10}$/);
      expect(sanitizeRoomCode(code)).toBe(code);
    }
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("rejects relay URLs that embed a username or password", async () => {
    const rtcNet = new FakeRtcNetwork();
    const wsHub = new FakeWebSocketHub();
    const errors: string[] = [];
    for (const relayUrl of [
      "wss://user:secret@relay.example.test/signal",
      "wss://user@relay.example.test/signal",
      "ws://user:secret@127.0.0.1:8787"
    ]) {
      const peer = new WebRtcMeshTransport({
        roomId: "CRED-ROOM",
        localPeerId: "peer-cred",
        relayUrl,
        createPeerConnection: rtcNet.createPeerConnection,
        createBroadcastChannel: null,
        createWebSocket: wsHub.createWebSocket
      });
      await peer.connect({ onError: (detail) => errors.push(detail) });
      peer.disconnect();
    }
    expect(wsHub.urlsOpened).toEqual([]);
    expect(errors).toHaveLength(3);
  });

  it("joins the default relay unless the caller overrides it or turns the relay off", async () => {
    const seenRelayUrls: (string | undefined)[] = [];
    const controller = new MultiplayerController({
      createTransport: (options) => {
        seenRelayUrls.push(options.relayUrl);
        throw new Error("stop after capturing options");
      }
    });
    const base = { roomCode: "DEFAULT-RELAY", playerName: "Jarl" };
    await controller.joinRoom(base);
    await controller.joinRoom({ ...base, relayUrl: "ws://127.0.0.1:8787" });
    await controller.joinRoom({ ...base, relayUrl: "   " });
    await controller.joinRoom({ ...base, relayUrl: null });

    expect(seenRelayUrls).toEqual([
      DEFAULT_RELAY_URL,
      "ws://127.0.0.1:8787",
      DEFAULT_RELAY_URL,
      undefined
    ]);
  });

  it("buffers signed early ICE candidates until remoteDescription is set and handles polite peer glare before open", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();
    const pcsB: FakeRTCPeerConnection[] = [];
    const errorsB: string[] = [];

    const identityA = await createSignedPeerIdentity("peer");
    const peerB = new WebRtcMeshTransport({
      roomId: "GLARE-ROOM",
      localPeerId: "z-peer-polite",
      createPeerConnection: (cfg) => {
        const pc = rtcNet.createPeerConnection(cfg);
        pcsB.push(pc);
        return pc;
      },
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await peerB.connect({ onError: (e) => errorsB.push(e) });

    // Connect peerA with a buffered BroadcastChannel so we can inject a validly signed early ICE
    // candidate using peerA's actual epoch sessionNonce BEFORE peerA's PRESENCE/OFFER reaches peerB
    const heldFromA: unknown[] = [];
    let realChannelA: FakeBroadcastChannel | null = null;
    let holdA = true;
    const peerA = new WebRtcMeshTransport({
      roomId: "GLARE-ROOM",
      identity: identityA,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => {
        const ch = new FakeBroadcastChannel(name, bus);
        realChannelA = ch;
        return {
          get onmessage() {
            return ch.onmessage;
          },
          set onmessage(fn) {
            ch.onmessage = fn;
          },
          postMessage(msg: unknown) {
            if (holdA) {
              heldFromA.push(msg);
            } else {
              ch.postMessage(msg);
            }
          },
          close() {
            ch.close();
          }
        };
      }
    });
    await peerA.connect({});
    const peerASessionNonce = (peerA as unknown as { sessionNonce: string }).sessionNonce;

    // Inject a validly signed early ICE candidate from identityA (same epoch) BEFORE peerA's OFFER arrives
    const rawInjector = new FakeBroadcastChannel("raventide-signal-v1:GLARE-ROOM", bus);
    const signedEarlyIce = await signSignalEnvelope(identityA, {
      roomId: "GLARE-ROOM",
      kind: "ICE",
      from: identityA.peerId,
      to: "z-peer-polite",
      sessionNonce: peerASessionNonce,
      candidate: { candidate: "candidate:early 1 udp 1 127.0.0.1 1234 typ host", sdpMid: "0" }
    });
    rawInjector.postMessage(signedEarlyIce);
    await flushAsync(6);

    // Release peerA's signaling messages; buffered early ICE candidate must flush after setRemoteDescription
    holdA = false;
    for (const msg of heldFromA) {
      realChannelA!.postMessage(msg);
    }
    await flushAsync();

    expect(errorsB).toEqual([]);
    expect(peerB.getConnectedPeers()).toEqual([identityA.peerId]);
    expect(
      pcsB[0]?.addedIceCandidates.some((c) => c.candidate?.includes("candidate:early"))
    ).toBe(true);

    // Test polite glare BEFORE the data channel is open on a fresh peer pair
    const glareIdentityA = await createSignedPeerIdentity("a");
    const pcsGlareB: FakeRTCPeerConnection[] = [];
    const glarePeerB = new WebRtcMeshTransport({
      roomId: "GLARE-ONLY",
      localPeerId: "z-polite",
      createPeerConnection: (cfg) => {
        const pc = rtcNet.createPeerConnection(cfg);
        pcsGlareB.push(pc);
        return pc;
      },
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await glarePeerB.connect({});

    const glareInjector = new FakeBroadcastChannel("raventide-signal-v1:GLARE-ONLY", bus);
    // First offer establishes a half-open PeerEntry (no remote pc id so DC never opens yet)
    const firstOffer = await signSignalEnvelope(glareIdentityA, {
      roomId: "GLARE-ONLY",
      kind: "OFFER",
      from: glareIdentityA.peerId,
      to: "z-polite",
      sessionNonce: "1111111111111111",
      sdp: { type: "offer", sdp: "v=0\r\na=half-open-1\r\n" }
    });
    glareInjector.postMessage(firstOffer);
    await flushAsync(8);

    const pcGlareB = pcsGlareB[0]!;
    expect(glarePeerB.getConnectedPeers()).toEqual([]);
    await pcGlareB.setLocalDescription({ type: "offer", sdp: "v=0\r\na=colliding-local\r\n" });
    expect(pcGlareB.signalingState).toBe("have-local-offer");

    const collidingOffer = await signSignalEnvelope(glareIdentityA, {
      roomId: "GLARE-ONLY",
      kind: "OFFER",
      from: glareIdentityA.peerId,
      to: "z-polite",
      sessionNonce: "2222222222222222",
      sdp: { type: "offer", sdp: "v=0\r\na=half-open-2\r\n" }
    });
    glareInjector.postMessage(collidingOffer);
    await flushAsync(8);

    expect(pcGlareB.rollbacks).toBe(1);
    expect(pcGlareB.signalingState).toBe("stable");

    glareInjector.close();
    rawInjector.close();
    glarePeerB.disconnect();
    peerA.disconnect();
    peerB.disconnect();
  });

  it("rejects spoofed/unsigned BYE and accepts verified pre-signed BYE", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();
    const disconnectedOnB: string[] = [];
    const messagesOnB: Array<{ from: string; payload: unknown }> = [];
    const observedSignals: Array<Record<string, unknown>> = [];

    const observerChannel = new FakeBroadcastChannel("raventide-signal-v1:AUTH-BYE", bus);
    observerChannel.onmessage = (ev: MessageEvent) => {
      if (ev.data && typeof ev.data === "object") {
        observedSignals.push(ev.data as Record<string, unknown>);
      }
    };

    const identityA = await createSignedPeerIdentity("peer");
    const peerA = new WebRtcMeshTransport({
      roomId: "AUTH-BYE",
      identity: identityA,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    const peerB = new WebRtcMeshTransport({
      roomId: "AUTH-BYE",
      localPeerId: "z-peer-b",
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });

    await peerA.connect({});
    await peerB.connect({
      onPeerDisconnected: (id) => disconnectedOnB.push(id),
      onMessage: (from, payload) => messagesOnB.push({ from, payload })
    });
    await flushAsync();
    expect(peerB.getConnectedPeers()).toEqual([identityA.peerId]);

    // Every signaling envelope exchanged must carry ECDSA P-256 pubKey + sig
    expect(observedSignals.length).toBeGreaterThanOrEqual(3);
    for (const sigEnv of observedSignals) {
      expect(sigEnv.pubKey).toBeTruthy();
      expect(typeof sigEnv.sig).toBe("string");
    }

    const attackerChannel = new FakeBroadcastChannel("raventide-signal-v1:AUTH-BYE", bus);
    // 1. Unsigned BYE
    attackerChannel.postMessage({
      roomId: "AUTH-BYE",
      kind: "BYE",
      from: identityA.peerId
    });
    // 2. BYE signed with attacker's own keypair impersonating peerA
    const attackerIdentity = await createSignedPeerIdentity("evil");
    const forgedSignedBye = await signSignalEnvelope(attackerIdentity, {
      roomId: "AUTH-BYE",
      kind: "BYE",
      from: identityA.peerId,
      sessionNonce: "aaaa1111bbbb2222"
    });
    attackerChannel.postMessage(forgedSignedBye);
    await flushAsync(8);

    // Peer A must remain connected and operational
    expect(disconnectedOnB).toEqual([]);
    expect(peerB.getConnectedPeers()).toEqual([identityA.peerId]);
    expect(peerA.sendToPeer("z-peer-b", { kind: "STILL_CONNECTED" })).toBe(true);
    await flushAsync();
    expect(messagesOnB).toEqual([{ from: identityA.peerId, payload: { kind: "STILL_CONNECTED" } }]);

    // Validly signed BYE over signaling alone (with active sessionNonce) disconnects cleanly
    const peerASignalWithNonce = observedSignals.find(
      (s) => s.from === identityA.peerId && typeof s.sessionNonce === "string"
    );
    expect(typeof peerASignalWithNonce?.sessionNonce).toBe("string");
    const validSignedBye = await signSignalEnvelope(identityA, {
      roomId: "AUTH-BYE",
      kind: "BYE",
      from: identityA.peerId,
      sessionNonce: peerASignalWithNonce!.sessionNonce as string
    });
    attackerChannel.postMessage(validSignedBye);
    await flushAsync(8);
    expect(disconnectedOnB).toEqual([identityA.peerId]);
    expect(peerB.getConnectedPeers()).toEqual([]);

    // Also verify peerA.disconnect() emits a pre-signed BYE synchronously
    const signalCountBeforeDisconnect = observedSignals.length;
    peerA.disconnect();
    await flushAsync(4);
    const byeSignals = observedSignals
      .slice(signalCountBeforeDisconnect)
      .filter((s) => s.kind === "BYE" && s.from === identityA.peerId);
    expect(byeSignals).toHaveLength(1);
    expect(typeof byeSignals[0]?.sig).toBe("string");
    expect(byeSignals[0]?.pubKey).toEqual(identityA.publicKeyJwk);

    observerChannel.close();
    attackerChannel.close();
    peerB.disconnect();
  });

  it("rejects self-certifying peerId with mismatched public key fingerprint", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();
    const victimId = await createSignedPeerIdentity("jarl");
    const attackerId = await createSignedPeerIdentity("evil");
    const pcsB: FakeRTCPeerConnection[] = [];

    const peerB = new WebRtcMeshTransport({
      roomId: "SELF-CERT",
      localPeerId: "z-host",
      createPeerConnection: (cfg) => {
        const pc = rtcNet.createPeerConnection(cfg);
        pcsB.push(pc);
        return pc;
      },
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await peerB.connect({});

    const attackerChannel = new FakeBroadcastChannel("raventide-signal-v1:SELF-CERT", bus);
    // Attacker tries to pre-emptively claim victimId.peerId with attackerId's keypair
    const spoofedOffer = await signSignalEnvelope(attackerId, {
      roomId: "SELF-CERT",
      kind: "OFFER",
      from: victimId.peerId,
      to: "z-host",
      sessionNonce: "aaaa2222bbbb3333",
      sdp: { type: "offer", sdp: "v=0\r\na=spoof\r\n" }
    });
    attackerChannel.postMessage(spoofedOffer);
    await flushAsync(8);

    // Must be rejected without creating a peer connection
    expect(pcsB).toHaveLength(0);
    expect(peerB.getConnectedPeers()).toEqual([]);

    attackerChannel.close();
    peerB.disconnect();
  });

  it("ignores incoming signaling OFFER while an open RTCDataChannel exists for that peer", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();
    const pcsB: FakeRTCPeerConnection[] = [];
    const messagesOnB: Array<{ from: string; payload: unknown }> = [];
    const identityA = await createSignedPeerIdentity("a");

    const peerA = new WebRtcMeshTransport({
      roomId: "OPEN-DC-OFFER",
      identity: identityA,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    const peerB = new WebRtcMeshTransport({
      roomId: "OPEN-DC-OFFER",
      localPeerId: "z-polite",
      createPeerConnection: (cfg) => {
        const pc = rtcNet.createPeerConnection(cfg);
        pcsB.push(pc);
        return pc;
      },
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });

    await peerA.connect({});
    await peerB.connect({
      onMessage: (from, payload) => messagesOnB.push({ from, payload })
    });
    await flushAsync();
    expect(peerB.getConnectedPeers()).toEqual([identityA.peerId]);

    const pcB = pcsB[0]!;
    const answersBefore = pcB.answersCreated;

    const injector = new FakeBroadcastChannel("raventide-signal-v1:OPEN-DC-OFFER", bus);
    // Even a validly signed OFFER from the same peerId must be ignored while DC is open
    const reOffer = await signSignalEnvelope(identityA, {
      roomId: "OPEN-DC-OFFER",
      kind: "OFFER",
      from: identityA.peerId,
      to: "z-polite",
      sessionNonce: "aaaa3333bbbb4444",
      sdp: { type: "offer", sdp: "v=0\r\na=hijack\r\n" }
    });
    injector.postMessage(reOffer);
    await flushAsync(8);

    expect(pcB.answersCreated).toBe(answersBefore);
    expect(pcB.rollbacks).toBe(0);
    expect(peerB.getConnectedPeers()).toEqual([identityA.peerId]);
    expect(peerA.sendToPeer("z-polite", { kind: "HEALTHY" })).toBe(true);
    await flushAsync();
    expect(messagesOnB).toEqual([{ from: identityA.peerId, payload: { kind: "HEALTHY" } }]);

    injector.close();
    peerA.disconnect();
    peerB.disconnect();
  });

  it("hardens pc.ondatachannel against wrong-label, initiator-side, and duplicate data channels", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();
    const pcsA: FakeRTCPeerConnection[] = [];
    const pcsB: FakeRTCPeerConnection[] = [];
    const messagesA: Array<{ from: string; payload: unknown }> = [];
    const messagesB: Array<{ from: string; payload: unknown }> = [];

    const peerA = new WebRtcMeshTransport({
      roomId: "DC-HARDEN",
      localPeerId: "peer-a",
      createPeerConnection: (cfg) => {
        const pc = rtcNet.createPeerConnection(cfg);
        pcsA.push(pc);
        return pc;
      },
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    const peerB = new WebRtcMeshTransport({
      roomId: "DC-HARDEN",
      localPeerId: "peer-b",
      createPeerConnection: (cfg) => {
        const pc = rtcNet.createPeerConnection(cfg);
        pcsB.push(pc);
        return pc;
      },
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });

    await peerA.connect({ onMessage: (from, payload) => messagesA.push({ from, payload }) });
    await peerB.connect({ onMessage: (from, payload) => messagesB.push({ from, payload }) });
    await flushAsync();

    expect(peerA.getConnectedPeers()).toEqual(["peer-b"]);
    expect(peerB.getConnectedPeers()).toEqual(["peer-a"]);

    const pcA = pcsA[0]!; // initiator
    const pcB = pcsB[0]!; // answerer, already has peer.dc

    // 1. Wrong label channel on answerer -> closed & ignored
    const wrongLabelDc = new FakeRTCDataChannel("evil-channel");
    wrongLabelDc.readyState = "open";
    pcB.ondatachannel?.({ channel: wrongLabelDc } as unknown as RTCDataChannelEvent);
    expect(wrongLabelDc.readyState).toBe("closed");

    // 2. Duplicate valid-label channel on answerer -> closed & ignored
    const duplicateDc = new FakeRTCDataChannel(RTC_DATA_CHANNEL_LABEL);
    duplicateDc.readyState = "open";
    pcB.ondatachannel?.({ channel: duplicateDc } as unknown as RTCDataChannelEvent);
    expect(duplicateDc.readyState).toBe("closed");

    // 3. Incoming channel on initiator -> closed & ignored
    const initiatorInjectedDc = new FakeRTCDataChannel(RTC_DATA_CHANNEL_LABEL);
    initiatorInjectedDc.readyState = "open";
    pcA.ondatachannel?.({ channel: initiatorInjectedDc } as unknown as RTCDataChannelEvent);
    expect(initiatorInjectedDc.readyState).toBe("closed");

    // Original healthy channels remain intact and deliver messages
    expect(peerA.sendToPeer("peer-b", { ok: 1 })).toBe(true);
    expect(peerB.sendToPeer("peer-a", { ok: 2 })).toBe(true);
    await flushAsync();
    expect(messagesB).toEqual([{ from: "peer-a", payload: { ok: 1 } }]);
    expect(messagesA).toEqual([{ from: "peer-b", payload: { ok: 2 } }]);

    peerA.disconnect();
    peerB.disconnect();
  });

  it("enforces MAX_PEERS_PER_ROOM - 1 remote cap and expires half-open handshakes after handshakeTimeoutMs", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();
    const hostPcs: FakeRTCPeerConnection[] = [];
    const hostErrors: string[] = [];

    const host = new WebRtcMeshTransport({
      roomId: "CAP-ROOM",
      localPeerId: "z-host",
      handshakeTimeoutMs: 400,
      createPeerConnection: (cfg) => {
        const pc = rtcNet.createPeerConnection(cfg);
        hostPcs.push(pc);
        return pc;
      },
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await host.connect({ onError: (e) => hostErrors.push(e) });

    // Connect MAX_PEERS_PER_ROOM - 1 (15) real remote peers
    const remotes: WebRtcMeshTransport[] = [];
    for (let i = 0; i < MAX_PEERS_PER_ROOM - 1; i += 1) {
      const remote = new WebRtcMeshTransport({
        roomId: "CAP-ROOM",
        localPeerId: `peer-${String(i).padStart(2, "0")}`,
        createPeerConnection: rtcNet.createPeerConnection,
        createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
      });
      remotes.push(remote);
      await remote.connect({});
    }
    await vi.waitFor(() => expect(host.getConnectedPeers()).toHaveLength(MAX_PEERS_PER_ROOM - 1), {
      timeout: 10_000,
      interval: 5
    });
    expect(host.getConnectedPeers()).toHaveLength(MAX_PEERS_PER_ROOM - 1);

    // 16th remote peer must be rejected by host (room has 1 local + 15 remotes = 16)
    const extraPeer = new WebRtcMeshTransport({
      roomId: "CAP-ROOM",
      localPeerId: "peer-99",
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await extraPeer.connect({});
    await flushAsync(12);
    expect(host.getConnectedPeers()).toHaveLength(MAX_PEERS_PER_ROOM - 1);
    expect(host.getConnectedPeers()).not.toContain("peer-99");
    extraPeer.disconnect();
    await flushAsync(4);

    // Manual offer creation must also reject when at cap
    await expect(host.createManualOffer()).rejects.toThrow(/limit/i);

    // Verify acceptManualAnswer also enforces MAX_PEERS_PER_ROOM - 1 when cap fills while offer is pending
    remotes[1]!.disconnect();
    await vi.waitFor(() => expect(host.getConnectedPeers()).toHaveLength(MAX_PEERS_PER_ROOM - 2), {
      timeout: 5_000,
      interval: 5
    });
    const pendingManualOffer = await host.createManualOffer();
    const manualGuest = new WebRtcMeshTransport({
      roomId: "CAP-ROOM",
      localPeerId: "manual-guest-16",
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: null
    });
    await manualGuest.connect({});
    const manualAnswer = await manualGuest.acceptManualOffer(pendingManualOffer.token);
    // Refill the freed slot with a broadcast peer so host is back at MAX_PEERS_PER_ROOM - 1
    const refillPeer = new WebRtcMeshTransport({
      roomId: "CAP-ROOM",
      localPeerId: "peer-refill",
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await refillPeer.connect({});
    await vi.waitFor(() => expect(host.getConnectedPeers()).toHaveLength(MAX_PEERS_PER_ROOM - 1), {
      timeout: 5_000,
      interval: 5
    });
    await expect(host.acceptManualAnswer(manualAnswer.token)).rejects.toThrow(/limit/i);
    manualGuest.disconnect();
    refillPeer.disconnect();
    await flushAsync(8);

    // Disconnect one more peer so there's a slot free, then test half-open handshake timeout
    remotes[0]!.disconnect();
    await vi.waitFor(() => expect(host.getConnectedPeers()).toHaveLength(MAX_PEERS_PER_ROOM - 3), {
      timeout: 5_000,
      interval: 5
    });

    // Send a signed OFFER whose SDP never completes to an open DataChannel
    const staleIdentity = await createSignedPeerIdentity("stale");
    const injector = new FakeBroadcastChannel("raventide-signal-v1:CAP-ROOM", bus);
    const halfOpenOffer = await signSignalEnvelope(staleIdentity, {
      roomId: "CAP-ROOM",
      kind: "OFFER",
      from: staleIdentity.peerId,
      to: "z-host",
      sessionNonce: "aabbccddeeff0011",
      sdp: { type: "offer", sdp: "v=0\r\na=never-opens\r\n" }
    });
    const pcCountBeforeHalfOpen = hostPcs.length;
    injector.postMessage(halfOpenOffer);
    await vi.waitFor(() => expect(hostPcs.length).toBe(pcCountBeforeHalfOpen + 1), { timeout: 5_000, interval: 5 });
    const halfOpenPc = hostPcs[hostPcs.length - 1]!;
    expect(halfOpenPc.closed).toBe(false);

    // Half-open peer must be torn down once handshakeTimeoutMs (400ms) elapses
    await vi.waitFor(() => expect(halfOpenPc.closed).toBe(true), { timeout: 5_000, interval: 20 });
    // Established peers must NOT be affected by handshakeTimeoutMs
    expect(host.getConnectedPeers()).toHaveLength(MAX_PEERS_PER_ROOM - 3);

    injector.close();
    extraPeer.disconnect();
    for (const r of remotes) {
      r.disconnect();
    }
    host.disconnect();
  });

  it("rejects oversized signaling/SDP frames, forbidden prototype keys, mismatched offerId, and preserves existing peer on failed acceptManualAnswer", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();
    const wsHub = new FakeWebSocketHub();
    const errors: string[] = [];

    const identityB = await createSignedPeerIdentity("peer");
    const peerA = new WebRtcMeshTransport({
      roomId: "SEC-SDP",
      localPeerId: "peer-a",
      relayUrl: "wss://relay.example.test/sec",
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus),
      createWebSocket: wsHub.createWebSocket
    });
    const peerB = new WebRtcMeshTransport({
      roomId: "SEC-SDP",
      identity: identityB,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: null
    });

    await peerA.connect({ onError: (e) => errors.push(e) });
    await peerB.connect({});
    await flushAsync();

    // 1. Oversized manual SDP token (> 64 KiB) rejected before atob/JSON.parse
    const hugeToken = "A".repeat(MAX_SIGNAL_FRAME_BYTES + 128);
    await expect(peerA.acceptManualOffer(hugeToken)).rejects.toThrow(/size|invalid/i);
    await expect(peerA.acceptManualAnswer(hugeToken)).rejects.toThrow(/size|invalid/i);

    // 2. Manual SDP token with prototype-key `from: "__proto__"` rejected
    const encodeRaw = (obj: unknown) =>
      globalThis.btoa(JSON.stringify(obj));
    const protoFromToken = encodeRaw({
      v: 1,
      kind: "offer",
      roomId: "SEC-SDP",
      from: "__proto__",
      sdp: { type: "offer", sdp: "v=0\r\n" }
    });
    await expect(peerA.acceptManualOffer(protoFromToken)).rejects.toThrow();

    // 3. Manual SDP token with raw JSON "__proto__" property key rejected
    const protoKeyToken = globalThis.btoa(
      '{"v":1,"kind":"offer","roomId":"SEC-SDP","from":"peer-evil","__proto__":{"polluted":true},"sdp":{"type":"offer","sdp":"v=0\\r\\n"}}'
    );
    await expect(peerA.acceptManualOffer(protoKeyToken)).rejects.toThrow();

    // 4. Oversized WS signaling frame (> 64 KiB) rejected before JSON.parse
    const rogueWs = wsHub.createWebSocket("wss://relay.example.test/sec");
    await flushAsync(4);
    const errorsBeforeWs = errors.length;
    rogueWs.send("X".repeat(MAX_SIGNAL_FRAME_BYTES + 64));
    await flushAsync(4);
    expect(errors.length).toBeGreaterThan(errorsBeforeWs);

    // 5. Oversized BroadcastChannel frame & prototype-key `from` rejected
    const rogueBc = new FakeBroadcastChannel("raventide-signal-v1:SEC-SDP", bus);
    rogueBc.postMessage({
      roomId: "SEC-SDP",
      kind: "PRESENCE",
      from: "__proto__"
    });
    rogueBc.postMessage({
      roomId: "SEC-SDP",
      kind: "OFFER",
      from: "peer-huge",
      sdp: { type: "offer", sdp: "S".repeat(MAX_SIGNAL_FRAME_BYTES + 128) }
    });
    await flushAsync(6);
    expect(peerA.getConnectedPeers()).toEqual([]);

    // 6. Exact offerId match required in acceptManualAnswer (no pop-unrelated-offer fallback)
    const offer1 = await peerA.createManualOffer();
    const offer2 = await peerA.createManualOffer();
    const answer1 = await peerB.acceptManualOffer(offer1.token);

    const wrongOfferIdToken = encodeRaw({
      v: 1,
      kind: "answer",
      roomId: "SEC-SDP",
      from: identityB.peerId,
      to: "peer-a",
      offerId: "manual-nonexistent-id",
      sdp: { type: "answer", sdp: "v=0\r\n" }
    });
    await expect(peerA.acceptManualAnswer(wrongOfferIdToken)).rejects.toThrow(/offer/i);

    const missingOfferIdToken = encodeRaw({
      v: 1,
      kind: "answer",
      roomId: "SEC-SDP",
      from: identityB.peerId,
      to: "peer-a",
      sdp: { type: "answer", sdp: "v=0\r\n" }
    });
    await expect(peerA.acceptManualAnswer(missingOfferIdToken)).rejects.toThrow(/offer/i);

    // Valid answer1 completes peerA <-> peerB connection
    await peerA.acceptManualAnswer(answer1.token);
    await flushAsync();
    expect(peerA.getConnectedPeers()).toEqual([identityB.peerId]);

    // 7. Failed setRemoteDescription in acceptManualAnswer must NOT tear down existing peer-b
    const offer2Decoded = JSON.parse(globalThis.atob(offer2.token)) as { offerId: string };
    // Force the pending PC for offer2 to reject setRemoteDescription
    const pendingPcForOffer2 = rtcNet.createdPcs[rtcNet.createdPcs.length - 2]!;
    pendingPcForOffer2.setRemoteDescription = async () => {
      throw new Error("Simulated invalid SDP failure");
    };
    const failingAnswerForExistingPeer = await signManualSdpToken(identityB, {
      v: 1,
      kind: "answer",
      roomId: "SEC-SDP",
      from: identityB.peerId,
      to: "peer-a",
      offerId: offer2Decoded.offerId,
      sessionNonce: "0123456789abcdef",
      sdp: { type: "answer", sdp: "v=0\r\na=bad\r\n" }
    });
    await expect(peerA.acceptManualAnswer(failingAnswerForExistingPeer)).rejects.toThrow(
      /Simulated invalid SDP failure/
    );
    // Existing peer-b connection must remain alive!
    expect(peerA.getConnectedPeers()).toEqual([identityB.peerId]);

    rogueBc.close();
    rogueWs.close();
    peerA.disconnect();
    peerB.disconnect();
  });

  it("handles transient ICE disconnected grace window and propagates onMessage throws outside JSON.parse catch", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();
    const pcsB: FakeRTCPeerConnection[] = [];
    const disconnectedOnB: string[] = [];
    const errorsOnB: string[] = [];
    let shouldThrowInHandler = false;

    const peerA = new WebRtcMeshTransport({
      roomId: "ICE-GRACE",
      localPeerId: "peer-a",
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    const peerB = new WebRtcMeshTransport({
      roomId: "ICE-GRACE",
      localPeerId: "peer-b",
      iceDisconnectGraceMs: 60,
      createPeerConnection: (cfg) => {
        const pc = rtcNet.createPeerConnection(cfg);
        pcsB.push(pc);
        return pc;
      },
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });

    await peerA.connect({});
    await peerB.connect({
      onPeerDisconnected: (id) => disconnectedOnB.push(id),
      onError: (e) => errorsOnB.push(e),
      onMessage: () => {
        if (shouldThrowInHandler) {
          throw new Error("handler-boom");
        }
      }
    });
    await flushAsync();
    expect(peerB.getConnectedPeers()).toEqual(["peer-a"]);

    // 1. onMessage throw on chunked reassembly must NOT be misreported as malformed JSON
    shouldThrowInHandler = true;
    const bChannel = pcsB[0]!.remoteChannel!;
    expect(() => {
      bChannel.injectRawIncoming(
        JSON.stringify({
          __rvChunk: true,
          id: "chunk-throw-test",
          idx: 0,
          total: 1,
          data: JSON.stringify({ kind: "TEST_THROW" })
        })
      );
    }).toThrow("handler-boom");
    expect(errorsOnB).toEqual([]);
    shouldThrowInHandler = false;

    // 2. Transient ICE disconnected -> recovers within grace window
    const pcB = pcsB[0]!;
    pcB.iceConnectionState = "disconnected";
    pcB.oniceconnectionstatechange?.(new Event("iceconnectionstatechange"));
    await new Promise<void>((resolve) => setTimeout(resolve, 20));
    expect(peerB.getConnectedPeers()).toEqual(["peer-a"]);

    pcB.iceConnectionState = "connected";
    pcB.oniceconnectionstatechange?.(new Event("iceconnectionstatechange"));
    await new Promise<void>((resolve) => setTimeout(resolve, 80));
    expect(disconnectedOnB).toEqual([]);
    expect(peerB.getConnectedPeers()).toEqual(["peer-a"]);

    // 3. Persistent ICE disconnected -> tears down after grace window expires and re-announces PRESENCE
    // First, verify when remote is genuinely offline (no signaling), peer stays torn down
    const offlineBus = new FakeBroadcastBus();
    const offlineNet = new FakeRtcNetwork();
    const offlinePcsB: FakeRTCPeerConnection[] = [];
    const offlineDisconnectedB: string[] = [];
    let offlineChannelA: FakeBroadcastChannel | null = null;
    const offlinePeerA = new WebRtcMeshTransport({
      roomId: "ICE-OFFLINE",
      localPeerId: "peer-a",
      createPeerConnection: offlineNet.createPeerConnection,
      createBroadcastChannel: (name) => {
        offlineChannelA = new FakeBroadcastChannel(name, offlineBus);
        return offlineChannelA;
      }
    });
    const offlinePeerB = new WebRtcMeshTransport({
      roomId: "ICE-OFFLINE",
      localPeerId: "peer-b",
      iceDisconnectGraceMs: 60,
      createPeerConnection: (cfg) => {
        const pc = offlineNet.createPeerConnection(cfg);
        offlinePcsB.push(pc);
        return pc;
      },
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, offlineBus)
    });
    await offlinePeerA.connect({});
    await offlinePeerB.connect({
      onPeerDisconnected: (id) => offlineDisconnectedB.push(id)
    });
    await flushAsync();
    expect(offlinePeerB.getConnectedPeers()).toEqual(["peer-a"]);

    // Sever peerA's signaling channel to simulate peerA completely dropping offline
    offlineChannelA!.close();
    const offlinePcB = offlinePcsB[0]!;
    offlinePcB.iceConnectionState = "disconnected";
    offlinePcB.oniceconnectionstatechange?.(new Event("iceconnectionstatechange"));
    expect(offlinePeerB.getConnectedPeers()).toEqual(["peer-a"]);
    await new Promise<void>((resolve) => setTimeout(resolve, 100));
    expect(offlineDisconnectedB).toEqual(["peer-a"]);
    expect(offlinePeerB.getConnectedPeers()).toEqual([]);
    offlinePeerA.disconnect();
    offlinePeerB.disconnect();

    // Now on the live bus where peerA is still reachable, grace expiry tears down AND re-announces PRESENCE to auto-re-establish
    pcB.iceConnectionState = "disconnected";
    pcB.oniceconnectionstatechange?.(new Event("iceconnectionstatechange"));
    expect(peerB.getConnectedPeers()).toEqual(["peer-a"]);
    await new Promise<void>((resolve) => setTimeout(resolve, 120));
    await flushAsync(12);
    expect(disconnectedOnB).toEqual(["peer-a"]);
    expect(peerB.getConnectedPeers()).toEqual(["peer-a"]);
    expect(pcsB.length).toBeGreaterThanOrEqual(2);

    peerA.disconnect();
    peerB.disconnect();
  });

  it("signs and verifies Manual SDP tokens and rejects forged/unsigned tokens claiming a victim peerId without tearing down the victim", async () => {
    const rtcNet = new FakeRtcNetwork();
    const victimId = await createSignedPeerIdentity("jarl");
    const hostId = await createSignedPeerIdentity("jarl");
    const attackerId = await createSignedPeerIdentity("jarl");

    const host = new WebRtcMeshTransport({
      roomId: "MAN-SIG",
      identity: hostId,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: null
    });
    const victim = new WebRtcMeshTransport({
      roomId: "MAN-SIG",
      identity: victimId,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: null
    });

    await host.connect({});
    await victim.connect({});

    const legitOffer = await host.createManualOffer();
    const decodedLegitOffer = JSON.parse(globalThis.atob(legitOffer.token)) as Record<string, unknown>;
    expect(decodedLegitOffer.pubKey).toEqual(hostId.publicKeyJwk);
    expect(typeof decodedLegitOffer.sig).toBe("string");

    const legitAnswer = await victim.acceptManualOffer(legitOffer.token);
    const decodedLegitAnswer = JSON.parse(globalThis.atob(legitAnswer.token)) as Record<string, unknown>;
    expect(decodedLegitAnswer.pubKey).toEqual(victimId.publicKeyJwk);
    expect(typeof decodedLegitAnswer.sig).toBe("string");

    await host.acceptManualAnswer(legitAnswer.token);
    await flushAsync();
    expect(host.getConnectedPeers()).toEqual([victimId.peerId]);
    expect(victim.getConnectedPeers()).toEqual([hostId.peerId]);

    const pcCountBeforeAttacks = rtcNet.createdPcs.length;

    // 1. Unsigned Manual SDP offer claiming victim's jarl-pk- ID must be rejected without touching victim
    const unsignedOfferToken = globalThis.btoa(
      JSON.stringify({
        v: 1,
        kind: "offer",
        roomId: "MAN-SIG",
        from: victimId.peerId,
        offerId: "manual-unsigned-1",
        sdp: { type: "offer", sdp: "v=0\r\na=forged\r\n" }
      })
    );
    await expect(host.acceptManualOffer(unsignedOfferToken)).rejects.toThrow(/signature|invalid/i);
    expect(rtcNet.createdPcs.length).toBe(pcCountBeforeAttacks);
    expect(host.getConnectedPeers()).toEqual([victimId.peerId]);

    // 2. Manual SDP offer signed by attacker's key claiming victim's jarl-pk- ID must be rejected
    const forgedOfferToken = await signManualSdpToken(attackerId, {
      v: 1,
      kind: "offer",
      roomId: "MAN-SIG",
      from: victimId.peerId,
      offerId: "manual-forged-1",
      sessionNonce: "0123456789abcdef",
      sdp: { type: "offer", sdp: "v=0\r\na=forged\r\n" }
    });
    await expect(host.acceptManualOffer(forgedOfferToken)).rejects.toThrow(/fingerprint|key|signature/i);
    expect(rtcNet.createdPcs.length).toBe(pcCountBeforeAttacks);
    expect(host.getConnectedPeers()).toEqual([victimId.peerId]);

    // 3. Forged/unsigned Manual SDP answer for a pending offer must be rejected BEFORE setRemoteDescription
    const pendingOffer = await host.createManualOffer();
    const pendingOfferDecoded = JSON.parse(globalThis.atob(pendingOffer.token)) as { offerId: string };
    const pendingPc = rtcNet.createdPcs[rtcNet.createdPcs.length - 1]!;
    const setRemoteSpy = vi.spyOn(pendingPc, "setRemoteDescription");

    const unsignedAnswerToken = globalThis.btoa(
      JSON.stringify({
        v: 1,
        kind: "answer",
        roomId: "MAN-SIG",
        from: victimId.peerId,
        to: hostId.peerId,
        offerId: pendingOfferDecoded.offerId,
        sdp: { type: "answer", sdp: "v=0\r\na=forged\r\n" }
      })
    );
    await expect(host.acceptManualAnswer(unsignedAnswerToken)).rejects.toThrow(/signature|invalid/i);
    expect(setRemoteSpy).not.toHaveBeenCalled();
    expect(host.getConnectedPeers()).toEqual([victimId.peerId]);

    const forgedAnswerToken = await signManualSdpToken(attackerId, {
      v: 1,
      kind: "answer",
      roomId: "MAN-SIG",
      from: victimId.peerId,
      to: hostId.peerId,
      offerId: pendingOfferDecoded.offerId,
      sessionNonce: "0123456789abcdef",
      sdp: { type: "answer", sdp: "v=0\r\na=forged\r\n" }
    });
    await expect(host.acceptManualAnswer(forgedAnswerToken)).rejects.toThrow(/fingerprint|key|signature/i);
    expect(setRemoteSpy).not.toHaveBeenCalled();
    expect(host.getConnectedPeers()).toEqual([victimId.peerId]);

    host.disconnect();
    victim.disconnect();

    // 4. Clean fallback when crypto.subtle is absent (non-WebCrypto environment)
    const realCrypto = globalThis.crypto;
    const cryptoWithoutSubtle = {
      getRandomValues: realCrypto.getRandomValues.bind(realCrypto)
    };
    vi.stubGlobal("crypto", cryptoWithoutSubtle);
    try {
      const noCryptoA = new WebRtcMeshTransport({
        roomId: "NO-CRYPTO-MAN",
        localPeerId: "peer-nc-a",
        createPeerConnection: rtcNet.createPeerConnection,
        createBroadcastChannel: null
      });
      const noCryptoB = new WebRtcMeshTransport({
        roomId: "NO-CRYPTO-MAN",
        localPeerId: "peer-nc-b",
        createPeerConnection: rtcNet.createPeerConnection,
        createBroadcastChannel: null
      });
      await noCryptoA.connect({});
      await noCryptoB.connect({});
      const ncOffer = await noCryptoA.createManualOffer();
      const ncAnswer = await noCryptoB.acceptManualOffer(ncOffer.token);
      await noCryptoA.acceptManualAnswer(ncAnswer.token);
      await flushAsync();
      expect(noCryptoA.getConnectedPeers()).toEqual(["peer-nc-b"]);
      expect(noCryptoB.getConnectedPeers()).toEqual(["peer-nc-a"]);
      noCryptoA.disconnect();
      noCryptoB.disconnect();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("rejects replayed BYE with stale sessionNonce after peer reconnects", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();
    const observedSignals: Array<Record<string, unknown>> = [];
    const observer = new FakeBroadcastChannel("raventide-signal-v1:NONCE-BYE", bus);
    observer.onmessage = (ev: MessageEvent) => {
      if (ev.data && typeof ev.data === "object") {
        observedSignals.push(ev.data as Record<string, unknown>);
      }
    };

    const identityA = await createSignedPeerIdentity("jarl");
    const identityB = await createSignedPeerIdentity("jarl");
    const disconnectedOnB: string[] = [];

    const peerA = new WebRtcMeshTransport({
      roomId: "NONCE-BYE",
      identity: identityA,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    const peerB = new WebRtcMeshTransport({
      roomId: "NONCE-BYE",
      identity: identityB,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });

    await peerA.connect({});
    await peerB.connect({
      onPeerDisconnected: (id) => disconnectedOnB.push(id)
    });
    await flushAsync();
    expect(peerB.getConnectedPeers()).toEqual([identityA.peerId]);

    // Disconnect peerA cleanly -> capture its signed epoch-1 BYE envelope
    peerA.disconnect();
    await flushAsync(8);
    expect(disconnectedOnB).toEqual([identityA.peerId]);
    const epoch1Bye = observedSignals.find(
      (s) => s.kind === "BYE" && s.from === identityA.peerId
    );
    expect(epoch1Bye).toBeTruthy();
    expect(typeof epoch1Bye?.sessionNonce).toBe("string");
    expect(epoch1Bye?.sessionNonce).toMatch(/^[0-9a-f]{16}$/);

    // Reconnect peerA with the SAME identity (new connect() epoch -> fresh sessionNonce)
    const signalsBeforeReconnect = observedSignals.length;
    await peerA.connect({});
    await flushAsync();
    expect(peerB.getConnectedPeers()).toEqual([identityA.peerId]);

    const epoch2Signal = observedSignals
      .slice(signalsBeforeReconnect)
      .find((s) => s.from === identityA.peerId && typeof s.sessionNonce === "string");
    expect(epoch2Signal?.sessionNonce).toMatch(/^[0-9a-f]{16}$/);
    expect(epoch2Signal?.sessionNonce).not.toBe(epoch1Bye?.sessionNonce);

    // Replay the validly-signed epoch-1 BYE -> MUST be rejected!
    const replayer = new FakeBroadcastChannel("raventide-signal-v1:NONCE-BYE", bus);
    replayer.postMessage(epoch1Bye);
    await flushAsync(8);
    expect(disconnectedOnB).toEqual([identityA.peerId]);
    expect(peerB.getConnectedPeers()).toEqual([identityA.peerId]);

    // Also reject a freshly signed BYE missing sessionNonce
    const noNonceBye = await signSignalEnvelope(identityA, {
      roomId: "NONCE-BYE",
      kind: "BYE",
      from: identityA.peerId
    });
    replayer.postMessage(noNonceBye);
    await flushAsync(8);
    expect(peerB.getConnectedPeers()).toEqual([identityA.peerId]);

    replayer.close();
    observer.close();
    peerA.disconnect();
    peerB.disconnect();
  });

  it("rejects ICE candidates with extra unsigned properties or invalid types and sanitizes valid candidates", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();
    const pcsB: FakeRTCPeerConnection[] = [];
    const identityA = await createSignedPeerIdentity("jarl");
    const identityB = await createSignedPeerIdentity("jarl");

    const peerB = new WebRtcMeshTransport({
      roomId: "ICE-SAN",
      identity: identityB,
      createPeerConnection: (cfg) => {
        const pc = rtcNet.createPeerConnection(cfg);
        pcsB.push(pc);
        return pc;
      },
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await peerB.connect({});

    const injector = new FakeBroadcastChannel("raventide-signal-v1:ICE-SAN", bus);

    // Prepare peerA with a held BroadcastChannel so we can inject early ICE candidates using
    // peerA's actual epoch sessionNonce BEFORE peerA's signaling handshake reaches peerB
    const heldFromA: unknown[] = [];
    let realChannelA: FakeBroadcastChannel | null = null;
    let holdA = true;
    const peerA = new WebRtcMeshTransport({
      roomId: "ICE-SAN",
      identity: identityA,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => {
        const ch = new FakeBroadcastChannel(name, bus);
        realChannelA = ch;
        return {
          get onmessage() {
            return ch.onmessage;
          },
          set onmessage(fn) {
            ch.onmessage = fn;
          },
          postMessage(msg: unknown) {
            if (holdA) {
              heldFromA.push(msg);
            } else {
              ch.postMessage(msg);
            }
          },
          close() {
            ch.close();
          }
        };
      }
    });
    await peerA.connect({});
    const peerASessionNonce = (peerA as unknown as { sessionNonce: string }).sessionNonce;

    // 1. ICE envelope with extra unknown property attached after signing (unsigned smuggling)
    const validBase = await signSignalEnvelope(identityA, {
      roomId: "ICE-SAN",
      kind: "ICE",
      from: identityA.peerId,
      to: identityB.peerId,
      sessionNonce: peerASessionNonce,
      candidate: {
        candidate: "candidate:smuggled 1 udp 1 127.0.0.1 4000 typ host",
        sdpMid: "0",
        sdpMLineIndex: 0
      }
    });
    const smuggledEnvelope = {
      ...validBase,
      candidate: {
        ...(validBase.candidate as Record<string, unknown>),
        evilExtra: "injected-unsigned-prop"
      }
    };
    injector.postMessage(smuggledEnvelope);

    // 2. ICE envelope with non-string candidate field
    const nonStringCand = await signSignalEnvelope(identityA, {
      roomId: "ICE-SAN",
      kind: "ICE",
      from: identityA.peerId,
      to: identityB.peerId,
      sessionNonce: peerASessionNonce,
      candidate: {
        candidate: "candidate:placeholder 1 udp 1 127.0.0.1 4001 typ host",
        sdpMid: "0"
      }
    });
    injector.postMessage({
      ...nonStringCand,
      candidate: { candidate: 12345, sdpMid: "0" }
    });

    // 3. Valid ICE candidate with allowed keys only -> MUST be accepted and sanitized
    const cleanIce = await signSignalEnvelope(identityA, {
      roomId: "ICE-SAN",
      kind: "ICE",
      from: identityA.peerId,
      to: identityB.peerId,
      sessionNonce: peerASessionNonce,
      candidate: {
        candidate: "candidate:clean 1 udp 1 127.0.0.1 4002 typ host",
        sdpMid: "0",
        sdpMLineIndex: 0,
        usernameFragment: "ufrag1"
      }
    });
    injector.postMessage(cleanIce);
    await flushAsync(8);

    // Release peerA's signaling so buffered early ICE candidates flush into peerB's pc
    holdA = false;
    for (const msg of heldFromA) {
      realChannelA!.postMessage(msg);
    }
    await flushAsync();

    expect(peerB.getConnectedPeers()).toEqual([identityA.peerId]);
    const added = pcsB[0]!.addedIceCandidates;
    expect(added.some((c) => c.candidate?.includes("candidate:smuggled"))).toBe(false);
    expect(added.some((c) => c.candidate?.includes("candidate:clean"))).toBe(true);
    const cleanEntry = added.find((c) => c.candidate?.includes("candidate:clean"))!;
    expect(Object.keys(cleanEntry).sort()).toEqual([
      "candidate",
      "sdpMLineIndex",
      "sdpMid",
      "usernameFragment"
    ]);

    injector.close();
    peerA.disconnect();
    peerB.disconnect();
  });

  it("enforces REQUIRED_SELF_CERT_PEER_ID_RE rejecting crafted low-ASCII prefixes like 0-pk- and plain peer IDs", async () => {
    expect(REQUIRED_SELF_CERT_PEER_ID_RE.test("jarl-pk-" + "a".repeat(32))).toBe(true);
    expect(REQUIRED_SELF_CERT_PEER_ID_RE.test("0-pk-" + "a".repeat(32))).toBe(false);
    expect(REQUIRED_SELF_CERT_PEER_ID_RE.test("peer-x")).toBe(false);

    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();
    const hostId = await createSignedPeerIdentity("jarl");
    const lowPrefixId = await createSignedPeerIdentity("0");
    const legitPeerId = await createSignedPeerIdentity("jarl");

    // Host uses jarl-pk- identity -> requireSelfCertifyingPeerIds defaults to true
    const host = new WebRtcMeshTransport({
      roomId: "PREFIX-LOCK",
      identity: hostId,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await host.connect({});

    // 1. Crafted low-ASCII self-certifying prefix `0-pk-...` attempting to force-win coordinator election
    const craftedPeer = new WebRtcMeshTransport({
      roomId: "PREFIX-LOCK",
      identity: lowPrefixId,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    // 2. Plain non-self-certifying ID `peer-x`
    const plainPeer = new WebRtcMeshTransport({
      roomId: "PREFIX-LOCK",
      localPeerId: "peer-x",
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await craftedPeer.connect({});
    await plainPeer.connect({});
    await flushAsync();

    expect(host.getConnectedPeers()).toEqual([]);

    // Also rejected over Manual SDP
    const craftedManualOffer = await craftedPeer.createManualOffer();
    await expect(host.acceptManualOffer(craftedManualOffer.token)).rejects.toThrow(/peer|prefix|self-certifying/i);
    const plainManualOffer = await plainPeer.createManualOffer();
    await expect(host.acceptManualOffer(plainManualOffer.token)).rejects.toThrow(/peer|prefix|self-certifying/i);

    // 3. Legitimate `jarl-pk-...` peer connects cleanly
    const legitPeer = new WebRtcMeshTransport({
      roomId: "PREFIX-LOCK",
      identity: legitPeerId,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await legitPeer.connect({});
    await flushAsync();
    expect(host.getConnectedPeers()).toEqual([legitPeerId.peerId]);

    host.disconnect();
    craftedPeer.disconnect();
    plainPeer.disconnect();
    legitPeer.disconnect();
  });

  it("caps per-peer pending signature verifications at MAX_PENDING_SIG_VERIFICATIONS (64)", async () => {
    expect(MAX_PENDING_SIG_VERIFICATIONS).toBe(64);
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();
    const hostId = await createSignedPeerIdentity("jarl");
    const floodId = await createSignedPeerIdentity("jarl");

    const verifySpy = vi.spyOn(globalThis.crypto.subtle, "verify");
    try {
      const host = new WebRtcMeshTransport({
        roomId: "FLOOD-CAP",
        identity: hostId,
        createPeerConnection: rtcNet.createPeerConnection,
        createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
      });
      await host.connect({});

      const floodEnvelope = await signSignalEnvelope(floodId, {
        roomId: "FLOOD-CAP",
        kind: "ICE",
        from: floodId.peerId,
        to: hostId.peerId,
        sessionNonce: "0000111122223333",
        candidate: { candidate: "candidate:flood 1 udp 1 127.0.0.1 9000 typ host", sdpMid: "0" }
      });

      const hostBc = new FakeBroadcastChannel("raventide-signal-v1:FLOOD-CAP", bus);
      verifySpy.mockClear();

      // Synchronously flood 150 signed envelopes before microtasks drain
      for (let i = 0; i < 150; i += 1) {
        hostBc.postMessage(floodEnvelope);
      }
      await flushAsync(20);

      expect(verifySpy.mock.calls.length).toBeLessThanOrEqual(MAX_PENDING_SIG_VERIFICATIONS);
      expect(verifySpy.mock.calls.length).toBeGreaterThan(0);

      hostBc.close();
      host.disconnect();
    } finally {
      verifySpy.mockRestore();
    }
  });

  it("replaces a dying connection during ICE disconnect grace window upon verified PRESENCE/OFFER with a new sessionNonce", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();
    const pcsB: FakeRTCPeerConnection[] = [];
    const identityA = await createSignedPeerIdentity("jarl");
    const identityB = await createSignedPeerIdentity("jarl");

    let channelA: FakeBroadcastChannel | null = null;
    const peerA = new WebRtcMeshTransport({
      roomId: "GRACE-REPLACE",
      identity: identityA,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => {
        channelA = new FakeBroadcastChannel(name, bus);
        return channelA;
      }
    });
    const peerB = new WebRtcMeshTransport({
      roomId: "GRACE-REPLACE",
      identity: identityB,
      iceDisconnectGraceMs: 5_000, // Long grace window to prove immediate replacement
      createPeerConnection: (cfg) => {
        const pc = rtcNet.createPeerConnection(cfg);
        pcsB.push(pc);
        return pc;
      },
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });

    await peerA.connect({});
    await peerB.connect({});
    await flushAsync();
    expect(peerB.getConnectedPeers()).toEqual([identityA.peerId]);
    const oldPcB = pcsB[0]!;

    // Simulate peerA abruptly dropping (close channel without notifying peerB cleanly)
    // and peerB entering the 5-second ICE disconnect grace window
    channelA!.close();
    oldPcB.iceConnectionState = "disconnected";
    oldPcB.oniceconnectionstatechange?.(new Event("iceconnectionstatechange"));
    expect(oldPcB.closed).toBe(false);

    // PeerA reconnects with a fresh connect() epoch (new sessionNonce) on a new transport instance
    const peerAReconnected = new WebRtcMeshTransport({
      roomId: "GRACE-REPLACE",
      identity: identityA,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await peerAReconnected.connect({});
    await flushAsync(16);

    // Old dying connection MUST be replaced immediately without waiting 5 seconds
    expect(oldPcB.closed).toBe(true);
    expect(pcsB.length).toBeGreaterThanOrEqual(2);
    expect(peerB.getConnectedPeers()).toEqual([identityA.peerId]);
    expect(peerAReconnected.getConnectedPeers()).toEqual([identityB.peerId]);

    peerA.disconnect();
    peerAReconnected.disconnect();
    peerB.disconnect();
  });

  it("uses iterative fail-closed hasForbiddenKeys rejecting depth > 16 and cyclic graphs", () => {
    // Depth 16 nested object (0..16) -> allowed
    let okObj: Record<string, unknown> = { leaf: 1 };
    for (let i = 0; i < 16; i += 1) {
      okObj = { nested: okObj };
    }
    expect(hasForbiddenKeys(okObj)).toBe(false);

    // Depth 17 nested object -> fail-closed (returns true)
    const tooDeep = { nested: okObj };
    expect(hasForbiddenKeys(tooDeep)).toBe(true);

    // Very deep object (2000 levels) -> iterative, no stack overflow, returns true
    let veryDeep: Record<string, unknown> = { leaf: 1 };
    for (let i = 0; i < 2000; i += 1) {
      veryDeep = { n: veryDeep };
    }
    expect(hasForbiddenKeys(veryDeep)).toBe(true);

    // Cyclic graph -> returns true without infinite loop
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    expect(hasForbiddenKeys(cyclic)).toBe(true);

    // Prototype pollution key at shallow depth -> returns true
    expect(hasForbiddenKeys(JSON.parse('{"a":{"__proto__":{"x":1}}}'))).toBe(true);
    expect(hasForbiddenKeys({ constructor: {} })).toBe(true);
    expect(hasForbiddenKeys({ prototype: {} })).toBe(true);
  });

  it("aborts createManualOffer, acceptManualOffer, and acceptManualAnswer cleanly after disconnect() without leaking pc/dc", async () => {
    const rtcNet = new FakeRtcNetwork();

    // 1. createManualOffer aborted mid-await by disconnect()
    let resolveOffer!: (v: RTCSessionDescriptionInit) => void;
    const controlledPc1 = rtcNet.createPeerConnection({});
    controlledPc1.createOffer = () =>
      new Promise<RTCSessionDescriptionInit>((resolve) => {
        resolveOffer = resolve;
      });
    const t1 = new WebRtcMeshTransport({
      roomId: "ABORT-1",
      localPeerId: "peer-a",
      createPeerConnection: () => controlledPc1,
      createBroadcastChannel: null
    });
    await t1.connect({});
    const offerPromise = t1.createManualOffer();
    await flushAsync(4);
    t1.disconnect();
    resolveOffer({ type: "offer", sdp: "v=0\r\na=late\r\n" });
    await expect(offerPromise).rejects.toThrow(/disconnect/i);
    expect(controlledPc1.closed).toBe(true);
    expect(controlledPc1.localChannel?.readyState).toBe("closed");

    // 2. acceptManualOffer aborted mid-await by disconnect()
    const sender = new WebRtcMeshTransport({
      roomId: "ABORT-2",
      localPeerId: "peer-sender",
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: null
    });
    await sender.connect({});
    const validOffer = await sender.createManualOffer();

    let resolveSetRemote!: () => void;
    const controlledPc2 = rtcNet.createPeerConnection({});
    controlledPc2.setRemoteDescription = () =>
      new Promise<void>((resolve) => {
        resolveSetRemote = resolve;
      });
    const receiver = new WebRtcMeshTransport({
      roomId: "ABORT-2",
      localPeerId: "peer-receiver",
      createPeerConnection: () => controlledPc2,
      createBroadcastChannel: null
    });
    await receiver.connect({});
    const acceptOfferPromise = receiver.acceptManualOffer(validOffer.token);
    await flushAsync(4);
    receiver.disconnect();
    resolveSetRemote();
    await expect(acceptOfferPromise).rejects.toThrow(/disconnect/i);
    expect(controlledPc2.closed).toBe(true);
    expect(receiver.getConnectedPeers()).toEqual([]);

    // 3. acceptManualAnswer aborted mid-await by disconnect()
    const offerer3 = new WebRtcMeshTransport({
      roomId: "ABORT-3",
      localPeerId: "peer-offerer",
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: null
    });
    const answerer3 = new WebRtcMeshTransport({
      roomId: "ABORT-3",
      localPeerId: "peer-answerer",
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: null
    });
    await offerer3.connect({});
    await answerer3.connect({});
    const offer3 = await offerer3.createManualOffer();
    const pendingPc3 = rtcNet.createdPcs[rtcNet.createdPcs.length - 1]!;
    const answer3 = await answerer3.acceptManualOffer(offer3.token);

    let resolveAnswerSetRemote!: () => void;
    pendingPc3.setRemoteDescription = () =>
      new Promise<void>((resolve) => {
        resolveAnswerSetRemote = resolve;
      });
    const acceptAnswerPromise = offerer3.acceptManualAnswer(answer3.token);
    await flushAsync(4);
    offerer3.disconnect();
    resolveAnswerSetRemote();
    await expect(acceptAnswerPromise).rejects.toThrow(/disconnect/i);
    expect(pendingPc3.closed).toBe(true);
    expect(offerer3.getConnectedPeers()).toEqual([]);

    sender.disconnect();
    answerer3.disconnect();
  });
});

describe("M9 MultiplayerController security and reconnect fixes", () => {
  it("enables requireSelfCertifyingPeerIds by default when WebCrypto is available", async () => {
    const capturedOptions: WebRtcMeshOptions[] = [];
    const rtcNet = new FakeRtcNetwork();
    const controller = new MultiplayerController({
      createTransport: (opts) => {
        capturedOptions.push(opts);
        return new WebRtcMeshTransport({
          ...opts,
          createPeerConnection: rtcNet.createPeerConnection,
          createBroadcastChannel: null
        });
      }
    });

    await controller.joinRoom({ roomCode: "CERT-CHECK", playerName: "Bjorn" });
    expect(capturedOptions).toHaveLength(1);
    expect(capturedOptions[0]?.requireSelfCertifyingPeerIds).toBe(true);
    expect(capturedOptions[0]?.localPeerId).toMatch(REQUIRED_SELF_CERT_PEER_ID_RE);
    controller.dispose();
  });

  it("restores reconnecting peer connectionState on ALL online peers (including non-coordinators) for unanimous coordinator election", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();
    const mapDef = getBuiltinMap("twin-fjords")!;

    const makeCtrl = () =>
      new MultiplayerController({
        allowPreferredPeerIdForTesting: true,
        createTransport: (opts) =>
          new WebRtcMeshTransport({
            ...opts,
            createPeerConnection: rtcNet.createPeerConnection,
            createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
          })
      });

    const ctrlA = makeCtrl();
    const ctrlB = makeCtrl();
    const ctrlC = makeCtrl();

    await ctrlA.joinRoom({ roomCode: "RECON-3P", playerName: "Alpha", preferredPeerId: "peer-a" });
    await ctrlB.joinRoom({ roomCode: "RECON-3P", playerName: "Bravo", preferredPeerId: "peer-b" });
    await ctrlC.joinRoom({ roomCode: "RECON-3P", playerName: "Charlie", preferredPeerId: "peer-c" });
    await flushAsync(16);

    ctrlA.startMatch(mapDef, 79301);
    await flushAsync(16);
    expect(ctrlA.getSnapshot().mode).toBe("in_match");
    expect(ctrlB.getSnapshot().mode).toBe("in_match");
    expect(ctrlC.getSnapshot().mode).toBe("in_match");
    expect(ctrlB.getSnapshot().coordinatorPeerId).toBe("peer-a");
    expect(ctrlC.getSnapshot().coordinatorPeerId).toBe("peer-a");

    // Simulate peer-a disconnecting from peer-b and peer-c (coordinator migrates to peer-b),
    // then peer-a reconnecting to both online peers (peer-b and peer-c both have localIsReconnecting === false!)
    const bInternal = ctrlB as unknown as {
      handlePeerDisconnected: (id: string) => void;
      handlePeerConnected: (id: string) => void;
    };
    const cInternal = ctrlC as unknown as {
      handlePeerDisconnected: (id: string) => void;
      handlePeerConnected: (id: string) => void;
    };

    bInternal.handlePeerDisconnected("peer-a");
    cInternal.handlePeerDisconnected("peer-a");
    expect(ctrlB.getSnapshot().coordinatorPeerId).toBe("peer-b");
    expect(ctrlC.getSnapshot().coordinatorPeerId).toBe("peer-b");

    // peer-a reconnects to BOTH peer-b and peer-c (neither B nor C is locally reconnecting)
    bInternal.handlePeerConnected("peer-a");
    cInternal.handlePeerConnected("peer-a");

    const bSlotA = ctrlB.getSnapshot().session!.slots.find((s) => s.peerId === "peer-a")!;
    const cSlotA = ctrlC.getSnapshot().session!.slots.find((s) => s.peerId === "peer-a")!;
    expect(bSlotA.connectionState).toBe("CONNECTED");
    expect(cSlotA.connectionState).toBe("CONNECTED");
    expect(ctrlB.getSnapshot().coordinatorPeerId).toBe("peer-a");
    expect(ctrlC.getSnapshot().coordinatorPeerId).toBe("peer-a");

    ctrlA.dispose();
    ctrlB.dispose();
    ctrlC.dispose();
  });

  it("rejects LOBBY_START with mismatched HUMAN originalPeerId/botPersonality or slot count exceeding map capacity", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();
    const mapDef = getBuiltinMap("twin-fjords")!; // maxPlayers: 4, starts.length: 4

    const makeCtrl = () =>
      new MultiplayerController({
        allowPreferredPeerIdForTesting: true,
        createTransport: (opts) =>
          new WebRtcMeshTransport({
            ...opts,
            createPeerConnection: rtcNet.createPeerConnection,
            createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
          })
      });

    const ctrlA = makeCtrl();
    const ctrlB = makeCtrl();
    await ctrlA.joinRoom({ roomCode: "START-VAL", playerName: "Alpha", preferredPeerId: "peer-a" });
    await ctrlB.joinRoom({ roomCode: "START-VAL", playerName: "Bravo", preferredPeerId: "peer-b" });
    await flushAsync(16);

    const bInternal = ctrlB as unknown as {
      handleLobbyStart: (from: string, msg: unknown) => void;
    };

    const validBaseSlots: PeerSlot[] = [
      {
        slot: 0,
        factionId: "clan-bjorn",
        factionName: "Alpha",
        controller: "HUMAN",
        peerId: "peer-a",
        originalPeerId: "peer-a",
        connectionState: "CONNECTED",
        botPersonality: null
      },
      {
        slot: 1,
        factionId: "clan-astrid",
        factionName: "Bravo",
        controller: "HUMAN",
        peerId: "peer-b",
        originalPeerId: "peer-b",
        connectionState: "CONNECTED",
        botPersonality: null
      }
    ];
    const validBaseMsg = buildLobbyStartMessage({
      roomId: "START-VAL",
      seed: 1000,
      mapId: mapDef.id,
      mapDefinition: mapDef,
      slots: validBaseSlots
    }).message;

    // 1. HUMAN slot with originalPeerId !== peerId
    const badOrigSlots: PeerSlot[] = [
      {
        slot: 0,
        factionId: "clan-bjorn",
        factionName: "Alpha",
        controller: "HUMAN",
        peerId: "peer-a",
        originalPeerId: "peer-other",
        connectionState: "CONNECTED",
        botPersonality: null
      },
      validBaseSlots[1]!
    ];
    bInternal.handleLobbyStart("peer-a", { ...validBaseMsg, slots: badOrigSlots });
    expect(ctrlB.getSnapshot().mode).toBe("lobby");
    expect(ctrlB.getSnapshot().errorMessage).toMatch(/originalPeerId|botPersonality/i);

    // 2. HUMAN slot with non-null botPersonality
    const badBotPersSlots: PeerSlot[] = [
      {
        slot: 0,
        factionId: "clan-bjorn",
        factionName: "Alpha",
        controller: "HUMAN",
        peerId: "peer-a",
        originalPeerId: "peer-a",
        connectionState: "CONNECTED",
        botPersonality: "BERSERKER_RAIDER"
      },
      validBaseSlots[1]!
    ];
    bInternal.handleLobbyStart("peer-a", { ...validBaseMsg, slots: badBotPersSlots });
    expect(ctrlB.getSnapshot().mode).toBe("lobby");
    expect(ctrlB.getSnapshot().errorMessage).toMatch(/originalPeerId|botPersonality/i);

    // 3. Slot count exceeding map capacity (5 slots on 4-player twin-fjords)
    const tooManySlots: PeerSlot[] = [
      validBaseSlots[0]!,
      validBaseSlots[1]!,
      {
        slot: 2,
        factionId: "clan-sigurd",
        factionName: "Bot 1",
        controller: "BOT",
        peerId: null,
        originalPeerId: null,
        connectionState: "DISCONNECTED",
        botPersonality: "BERSERKER_RAIDER"
      },
      {
        slot: 3,
        factionId: "clan-freya",
        factionName: "Bot 2",
        controller: "BOT",
        peerId: null,
        originalPeerId: null,
        connectionState: "DISCONNECTED",
        botPersonality: "STEADFAST_BUILDER"
      },
      {
        slot: 4,
        factionId: "clan-harald",
        factionName: "Bot 3",
        controller: "BOT",
        peerId: null,
        originalPeerId: null,
        connectionState: "DISCONNECTED",
        botPersonality: "MERCHANT_JARL"
      }
    ];
    bInternal.handleLobbyStart("peer-a", { ...validBaseMsg, slots: tooManySlots });
    expect(ctrlB.getSnapshot().mode).toBe("lobby");
    expect(ctrlB.getSnapshot().errorMessage).toMatch(/capacity|slots|maxPlayers/i);

    ctrlA.dispose();
    ctrlB.dispose();
  });

  it("updates peer.sessionNonce on live ANSWER after stale PRESENCE-initiated offer and rejects replayed BYE", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    // Generate two jarl-pk identities where idA < idB so peerA initiates outbound OFFER
    let idA = await createSignedPeerIdentity("jarl");
    let idB = await createSignedPeerIdentity("jarl");
    if (idA.peerId > idB.peerId) {
      [idA, idB] = [idB, idA];
    }

    const observedSignals: Array<Record<string, unknown>> = [];
    const observer = new FakeBroadcastChannel("raventide-signal-v1:STALE-PRES", bus);
    observer.onmessage = (ev: MessageEvent) => {
      if (ev.data && typeof ev.data === "object") {
        observedSignals.push(ev.data as Record<string, unknown>);
      }
    };

    // Epoch 1: peerB connects and disconnects -> capture signed PRESENCE(oldNonce) and BYE(oldNonce)
    const peerB = new WebRtcMeshTransport({
      roomId: "STALE-PRES",
      identity: idB,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await peerB.connect({});
    await flushAsync(8);
    peerB.disconnect();
    await flushAsync(8);

    const oldPresence = observedSignals.find(
      (s) => s.kind === "PRESENCE" && s.from === idB.peerId
    );
    const oldBye = observedSignals.find(
      (s) => s.kind === "BYE" && s.from === idB.peerId
    );
    expect(oldPresence).toBeTruthy();
    expect(oldBye).toBeTruthy();
    expect(oldPresence!.sessionNonce).toBe(oldBye!.sessionNonce);

    // Epoch 2: peerB reconnects with a fresh sessionNonce, wait for its initial presence to pass
    const signalsBeforeEpoch2 = observedSignals.length;
    await peerB.connect({});
    await new Promise<void>((resolve) => setTimeout(resolve, 160));
    await flushAsync(8);

    const epoch2Presence = observedSignals
      .slice(signalsBeforeEpoch2)
      .find((s) => s.kind === "PRESENCE" && s.from === idB.peerId);
    expect(epoch2Presence?.sessionNonce).not.toBe(oldBye!.sessionNonce);

    // Now peerA connects with an intercepted BroadcastChannel where we inject stale PRESENCE(oldNonce)
    // BEFORE peerB's live PRESENCE can trigger connection, forcing peerA's outbound PeerEntry to start with oldNonce
    let peerABc: FakeBroadcastChannel | null = null;
    const disconnectedOnA: string[] = [];
    const peerA = new WebRtcMeshTransport({
      roomId: "STALE-PRES",
      identity: idA,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => {
        peerABc = new FakeBroadcastChannel(name, bus);
        return peerABc;
      }
    });
    await peerA.connect({
      onPeerDisconnected: (id) => disconnectedOnA.push(id)
    });

    // Inject replayed stale PRESENCE(oldNonce) synchronously to peerA so peerA initiates OFFER with oldNonce
    peerABc!.onmessage?.({ data: structuredClone(oldPresence) } as MessageEvent);
    await flushAsync(20);

    expect(peerA.getConnectedPeers()).toEqual([idB.peerId]);
    expect(peerB.getConnectedPeers()).toEqual([idA.peerId]);

    // Replay epoch-1 BYE(oldNonce) -> MUST be rejected because live ANSWER(newNonce) updated peer.sessionNonce!
    const attacker = new FakeBroadcastChannel("raventide-signal-v1:STALE-PRES", bus);
    attacker.postMessage(structuredClone(oldBye));
    await flushAsync(10);

    expect(disconnectedOnA).toEqual([]);
    expect(peerA.getConnectedPeers()).toEqual([idB.peerId]);

    // Also replay stale PRESENCE(oldNonce) followed by BYE(oldNonce) -> MUST still be rejected
    attacker.postMessage(structuredClone(oldPresence));
    await flushAsync(8);
    attacker.postMessage(structuredClone(oldBye));
    await flushAsync(8);
    expect(disconnectedOnA).toEqual([]);
    expect(peerA.getConnectedPeers()).toEqual([idB.peerId]);

    attacker.close();
    observer.close();
    peerA.disconnect();
    peerB.disconnect();
  });

  it("binds sessionNonce from signed Manual SDP tokens and rejects replayed PRESENCE + BYE", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();
    const idA = await createSignedPeerIdentity("jarl");
    const idB = await createSignedPeerIdentity("jarl");

    const observedSignals: Array<Record<string, unknown>> = [];
    const observer = new FakeBroadcastChannel("raventide-signal-v1:MAN-NONCE", bus);
    observer.onmessage = (ev: MessageEvent) => {
      if (ev.data && typeof ev.data === "object") {
        observedSignals.push(ev.data as Record<string, unknown>);
      }
    };

    // Epoch 1: peerA connects via BroadcastChannel and disconnects -> capture PRESENCE(oldNonce) + BYE(oldNonce)
    const peerA = new WebRtcMeshTransport({
      roomId: "MAN-NONCE",
      identity: idA,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await peerA.connect({});
    await flushAsync(8);
    peerA.disconnect();
    await flushAsync(8);

    const oldPresence = observedSignals.find(
      (s) => s.kind === "PRESENCE" && s.from === idA.peerId
    );
    const oldBye = observedSignals.find(
      (s) => s.kind === "BYE" && s.from === idA.peerId
    );
    expect(oldPresence?.sessionNonce).toMatch(/^[0-9a-f]{16}$/);
    expect(oldBye?.sessionNonce).toBe(oldPresence?.sessionNonce);

    // Epoch 2: peerA connects offline (no BC) and peerB connects with BC attached
    const peerA2 = new WebRtcMeshTransport({
      roomId: "MAN-NONCE",
      identity: idA,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: null
    });
    const disconnectedOnB: string[] = [];
    const peerB = new WebRtcMeshTransport({
      roomId: "MAN-NONCE",
      identity: idB,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await peerA2.connect({});
    await peerB.connect({
      onPeerDisconnected: (id) => disconnectedOnB.push(id)
    });

    // Establish connection via signed Manual SDP tokens
    const offer = await peerA2.createManualOffer();
    const decodedOffer = JSON.parse(globalThis.atob(offer.token)) as Record<string, unknown>;
    expect(typeof decodedOffer.sessionNonce).toBe("string");
    expect(decodedOffer.sessionNonce).toMatch(/^[0-9a-f]{16}$/);
    expect(decodedOffer.sessionNonce).not.toBe(oldBye!.sessionNonce);

    // Tampering sessionNonce in signed Manual SDP token must fail verification
    const tamperedOffer = globalThis.btoa(
      JSON.stringify({ ...decodedOffer, sessionNonce: oldBye!.sessionNonce })
    );
    await expect(peerB.acceptManualOffer(tamperedOffer)).rejects.toThrow(/signature|invalid/i);

    const answer = await peerB.acceptManualOffer(offer.token);
    const decodedAnswer = JSON.parse(globalThis.atob(answer.token)) as Record<string, unknown>;
    expect(typeof decodedAnswer.sessionNonce).toBe("string");
    expect(decodedAnswer.sessionNonce).toMatch(/^[0-9a-f]{16}$/);

    await peerA2.acceptManualAnswer(answer.token);
    await flushAsync(12);
    expect(peerA2.getConnectedPeers()).toEqual([idB.peerId]);
    expect(peerB.getConnectedPeers()).toEqual([idA.peerId]);

    // Attacker replays epoch-1 PRESENCE(oldNonce) followed by BYE(oldNonce) on peerB's signaling channel
    const attacker = new FakeBroadcastChannel("raventide-signal-v1:MAN-NONCE", bus);
    attacker.postMessage(structuredClone(oldPresence));
    await flushAsync(8);
    attacker.postMessage(structuredClone(oldBye));
    await flushAsync(8);

    // PeerB MUST NOT mutate existing.sessionNonce or drop peerA2!
    expect(disconnectedOnB).toEqual([]);
    expect(peerB.getConnectedPeers()).toEqual([idA.peerId]);

    attacker.close();
    observer.close();
    peerA2.disconnect();
    peerB.disconnect();
  });

  it("evicts unanswered pendingManualOffers after manualOfferTimeoutMs, closing pc/dc and freeing cap space", async () => {
    const rtcNet = new FakeRtcNetwork();
    const hostPcs: FakeRTCPeerConnection[] = [];

    const host = new WebRtcMeshTransport({
      roomId: "MAN-TTL",
      localPeerId: "peer-host",
      manualOfferTimeoutMs: 60,
      createPeerConnection: (cfg) => {
        const pc = rtcNet.createPeerConnection(cfg);
        hostPcs.push(pc);
        return pc;
      },
      createBroadcastChannel: null
    });
    const guest = new WebRtcMeshTransport({
      roomId: "MAN-TTL",
      localPeerId: "peer-guest",
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: null
    });

    await host.connect({});
    await guest.connect({});

    // Create MAX_PEERS_PER_ROOM - 1 pending manual offers to saturate the room cap
    const offers: Array<{ remotePeerId: string; token: string }> = [];
    for (let i = 0; i < MAX_PEERS_PER_ROOM - 1; i += 1) {
      offers.push(await host.createManualOffer());
    }
    expect(hostPcs).toHaveLength(MAX_PEERS_PER_ROOM - 1);
    expect(hostPcs.every((pc) => !pc.closed)).toBe(true);

    // Room cap must now reject an additional offer
    await expect(host.createManualOffer()).rejects.toThrow(/limit/i);

    // Prepare an answer for the first offer before it expires
    const lateAnswer = await guest.acceptManualOffer(offers[0]!.token);

    // Wait beyond manualOfferTimeoutMs (60ms) -> all unanswered pending offers must expire
    await new Promise<void>((resolve) => setTimeout(resolve, 120));

    for (const pc of hostPcs) {
      expect(pc.closed).toBe(true);
      expect(pc.localChannel?.readyState).toBe("closed");
    }

    // Expired offer can no longer be answered
    await expect(host.acceptManualAnswer(lateAnswer.token)).rejects.toThrow(/offer/i);

    // Cap space is freed: a new manual offer succeeds and stays alive once answered
    const freshOffer = await host.createManualOffer();
    const freshAnswer = await guest.acceptManualOffer(freshOffer.token);
    await host.acceptManualAnswer(freshAnswer.token);
    await flushAsync();
    expect(host.getConnectedPeers()).toEqual(["peer-guest"]);

    // Wait past manualOfferTimeoutMs again -> answered connection must NOT be closed
    await new Promise<void>((resolve) => setTimeout(resolve, 120));
    expect(host.getConnectedPeers()).toEqual(["peer-guest"]);

    host.disconnect();
    guest.disconnect();
  });

  it("rejects DataChannel payloads with __proto__ or depth > 16 at transport boundary in both raw and chunked paths", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();
    const pcsB: FakeRTCPeerConnection[] = [];
    const errorsB: string[] = [];
    const receivedB: Array<{ from: string; payload: unknown }> = [];

    const peerA = new WebRtcMeshTransport({
      roomId: "DC-FORBID",
      localPeerId: "peer-a",
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    const peerB = new WebRtcMeshTransport({
      roomId: "DC-FORBID",
      localPeerId: "peer-b",
      createPeerConnection: (cfg) => {
        const pc = rtcNet.createPeerConnection(cfg);
        pcsB.push(pc);
        return pc;
      },
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });

    await peerA.connect({});
    await peerB.connect({
      onError: (e) => errorsB.push(e),
      onMessage: (from, payload) => receivedB.push({ from, payload })
    });
    await flushAsync();

    const bChannel = pcsB[0]!.remoteChannel!;
    expect(bChannel).toBeTruthy();

    // Build a depth-18 JSON string (exceeds MAX_FORBIDDEN_KEY_DEPTH = 16)
    let deepObj: Record<string, unknown> = { leaf: 1 };
    for (let i = 0; i < 18; i += 1) {
      deepObj = { n: deepObj };
    }
    const deepJson = JSON.stringify(deepObj);
    const protoJson = '{"type":"LOBBY_HELLO","__proto__":{"polluted":true}}';

    // 1. Raw __proto__ payload
    bChannel.injectRawIncoming(protoJson);
    expect(receivedB).toHaveLength(0);
    expect(errorsB).toHaveLength(1);

    // 2. Raw depth > 16 payload
    bChannel.injectRawIncoming(deepJson);
    expect(receivedB).toHaveLength(0);
    expect(errorsB).toHaveLength(2);

    // 3. Chunked __proto__ payload
    bChannel.injectRawIncoming(
      JSON.stringify({
        __rvChunk: true,
        id: "chunk-proto",
        idx: 0,
        total: 1,
        data: protoJson
      })
    );
    expect(receivedB).toHaveLength(0);
    expect(errorsB).toHaveLength(3);

    // 4. Chunked depth > 16 payload
    bChannel.injectRawIncoming(
      JSON.stringify({
        __rvChunk: true,
        id: "chunk-deep",
        idx: 0,
        total: 1,
        data: deepJson
      })
    );
    expect(receivedB).toHaveLength(0);
    expect(errorsB).toHaveLength(4);

    // Valid raw and chunked messages still pass through cleanly
    bChannel.injectRawIncoming(JSON.stringify({ kind: "OK_RAW" }));
    bChannel.injectRawIncoming(
      JSON.stringify({
        __rvChunk: true,
        id: "chunk-ok",
        idx: 0,
        total: 1,
        data: JSON.stringify({ kind: "OK_CHUNK" })
      })
    );
    expect(receivedB).toEqual([
      { from: "peer-a", payload: { kind: "OK_RAW" } },
      { from: "peer-a", payload: { kind: "OK_CHUNK" } }
    ]);

    peerA.disconnect();
    peerB.disconnect();
  });

  it("rejects oversized > 64 KiB token in mpController.acceptManualOffer before decoding", async () => {
    const createTransportSpy = vi.fn();
    const atobSpy = vi.spyOn(globalThis, "atob");
    try {
      const controller = new MultiplayerController({
        createTransport: createTransportSpy
      });

      const hugeAsciiToken = "A".repeat(MAX_SIGNAL_FRAME_BYTES + 128);
      await expect(controller.acceptManualOffer(hugeAsciiToken)).rejects.toThrow(/size/i);
      expect(atobSpy).not.toHaveBeenCalled();
      expect(createTransportSpy).not.toHaveBeenCalled();

      // Multi-byte UTF-8 string whose char length <= 65536 but UTF-8 byte length > 65536
      const hugeUtf8Token = "\u20AC".repeat(30_000); // 30k chars, 90k UTF-8 bytes
      await expect(controller.acceptManualOffer(hugeUtf8Token)).rejects.toThrow(/size/i);
      expect(atobSpy).not.toHaveBeenCalled();
      expect(createTransportSpy).not.toHaveBeenCalled();

      controller.dispose();
    } finally {
      atobSpy.mockRestore();
    }
  });

  it("rejects initial BOT slots in handleLobbyStart with non-null originalPeerId, CONNECTED state, non-null peerId, or null botPersonality", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();
    const mapDef = getBuiltinMap("twin-fjords")!;

    const makeCtrl = () =>
      new MultiplayerController({
        allowPreferredPeerIdForTesting: true,
        createTransport: (opts) =>
          new WebRtcMeshTransport({
            ...opts,
            createPeerConnection: rtcNet.createPeerConnection,
            createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
          })
      });

    const ctrlA = makeCtrl();
    const ctrlB = makeCtrl();
    await ctrlA.joinRoom({ roomCode: "BOT-VAL", playerName: "Alpha", preferredPeerId: "peer-a" });
    await ctrlB.joinRoom({ roomCode: "BOT-VAL", playerName: "Bravo", preferredPeerId: "peer-b" });
    await flushAsync(16);

    const bInternal = ctrlB as unknown as {
      handleLobbyStart: (from: string, msg: unknown) => void;
    };

    const humanSlots: PeerSlot[] = [
      {
        slot: 0,
        factionId: "clan-bjorn",
        factionName: "Alpha",
        controller: "HUMAN",
        peerId: "peer-a",
        originalPeerId: "peer-a",
        connectionState: "CONNECTED",
        botPersonality: null
      },
      {
        slot: 1,
        factionId: "clan-astrid",
        factionName: "Bravo",
        controller: "HUMAN",
        peerId: "peer-b",
        originalPeerId: "peer-b",
        connectionState: "CONNECTED",
        botPersonality: null
      }
    ];
    const baseMsg = buildLobbyStartMessage({
      roomId: "BOT-VAL",
      seed: 1000,
      mapId: mapDef.id,
      mapDefinition: mapDef,
      slots: humanSlots
    }).message;

    // 1. BOT slot with non-null originalPeerId (even unrelated peer)
    bInternal.handleLobbyStart("peer-a", {
      ...baseMsg,
      slots: [
        ...humanSlots,
        {
          slot: 2,
          factionId: "clan-sigurd",
          factionName: "Bot 1",
          controller: "BOT",
          peerId: null,
          originalPeerId: "peer-ghost",
          connectionState: "DISCONNECTED",
          botPersonality: "BERSERKER_RAIDER"
        }
      ]
    });
    expect(ctrlB.getSnapshot().mode).toBe("lobby");
    expect(ctrlB.getSnapshot().errorMessage).toMatch(/BOT slot/i);

    // 2. BOT slot with connectionState: "CONNECTED"
    bInternal.handleLobbyStart("peer-a", {
      ...baseMsg,
      slots: [
        ...humanSlots,
        {
          slot: 2,
          factionId: "clan-sigurd",
          factionName: "Bot 1",
          controller: "BOT",
          peerId: null,
          originalPeerId: null,
          connectionState: "CONNECTED",
          botPersonality: "BERSERKER_RAIDER"
        }
      ]
    });
    expect(ctrlB.getSnapshot().mode).toBe("lobby");
    expect(ctrlB.getSnapshot().errorMessage).toMatch(/BOT slot/i);

    // 3. BOT slot with non-null peerId
    bInternal.handleLobbyStart("peer-a", {
      ...baseMsg,
      slots: [
        ...humanSlots,
        {
          slot: 2,
          factionId: "clan-sigurd",
          factionName: "Bot 1",
          controller: "BOT",
          peerId: "peer-fake-bot",
          originalPeerId: null,
          connectionState: "DISCONNECTED",
          botPersonality: "BERSERKER_RAIDER"
        }
      ]
    });
    expect(ctrlB.getSnapshot().mode).toBe("lobby");
    expect(ctrlB.getSnapshot().errorMessage).toMatch(/BOT slot/i);

    // 4. BOT slot with botPersonality: null
    bInternal.handleLobbyStart("peer-a", {
      ...baseMsg,
      slots: [
        ...humanSlots,
        {
          slot: 2,
          factionId: "clan-sigurd",
          factionName: "Bot 1",
          controller: "BOT",
          peerId: null,
          originalPeerId: null,
          connectionState: "DISCONNECTED",
          botPersonality: null
        }
      ]
    });
    expect(ctrlB.getSnapshot().mode).toBe("lobby");
    expect(ctrlB.getSnapshot().errorMessage).toMatch(/BOT slot/i);

    ctrlA.dispose();
    ctrlB.dispose();
  });

  it("preserves setQueuedCommandCount across commitTurn and resets only on turn resolve or leaveRoom", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();
    const mapDef = getBuiltinMap("twin-fjords")!;

    const makeCtrl = () =>
      new MultiplayerController({
        allowPreferredPeerIdForTesting: true,
        createTransport: (opts) =>
          new WebRtcMeshTransport({
            ...opts,
            createPeerConnection: rtcNet.createPeerConnection,
            createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
          })
      });

    const ctrlA = makeCtrl();
    const ctrlB = makeCtrl();
    await ctrlA.joinRoom({ roomCode: "QCOUNT", playerName: "Alpha", preferredPeerId: "peer-a" });
    await ctrlB.joinRoom({ roomCode: "QCOUNT", playerName: "Bravo", preferredPeerId: "peer-b" });
    await flushAsync(16);

    ctrlA.startMatch(mapDef, 79301);
    await flushAsync(16);
    expect(ctrlA.getSnapshot().mode).toBe("in_match");

    // App.tsx sets queuedCommandCount = 3; commitTurn([]) must NOT overwrite it with 0!
    ctrlA.setQueuedCommandCount(3);
    expect(ctrlA.getSnapshot().queuedCommandCount).toBe(3);

    ctrlA.commitTurn([]);
    expect(ctrlA.getSnapshot().localCommittedThisTurn).toBe(true);
    expect(ctrlA.getSnapshot().queuedCommandCount).toBe(3);

    // When peer B also commits, the turn resolves and queuedCommandCount resets to 0
    ctrlB.commitTurn([]);
    await flushAsync(20);
    expect(ctrlA.getSnapshot().session!.turn).toBe(2);
    expect(ctrlA.getSnapshot().queuedCommandCount).toBe(0);

    ctrlA.dispose();
    ctrlB.dispose();
  });

  it("re-sends current-turn commit/reveal directly to a reconnected peer after single-link drop in a 3-peer mesh", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();
    const mapDef = getBuiltinMap("twin-fjords")!;

    const sentDirectByA: Array<{ peerId: string; payload: unknown }> = [];
    const makeCtrl = (recordA = false) =>
      new MultiplayerController({
        allowPreferredPeerIdForTesting: true,
        createTransport: (opts) => {
          const mesh = new WebRtcMeshTransport({
            ...opts,
            createPeerConnection: rtcNet.createPeerConnection,
            createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
          });
          if (recordA) {
            const origSend = mesh.sendToPeer.bind(mesh);
            mesh.sendToPeer = (peerId: string, payload: unknown) => {
              sentDirectByA.push({ peerId, payload });
              return origSend(peerId, payload);
            };
          }
          return mesh;
        }
      });

    const ctrlA = makeCtrl(true);
    const ctrlB = makeCtrl();
    const ctrlC = makeCtrl();
    await ctrlA.joinRoom({ roomCode: "CATCHUP3", playerName: "Alpha", preferredPeerId: "peer-a" });
    await ctrlB.joinRoom({ roomCode: "CATCHUP3", playerName: "Bravo", preferredPeerId: "peer-b" });
    await ctrlC.joinRoom({ roomCode: "CATCHUP3", playerName: "Charlie", preferredPeerId: "peer-c" });
    await flushAsync(16);

    ctrlA.startMatch(mapDef, 79301);
    await flushAsync(16);

    const aInternal = ctrlA as unknown as {
      handlePeerDisconnected: (id: string) => void;
      handlePeerConnected: (id: string) => void;
    };

    // Single-link drop between peer-a and peer-b (peer-c stays connected)
    aInternal.handlePeerDisconnected("peer-b");
    expect(
      ctrlA.getSnapshot().session!.slots.find((s) => s.peerId === "peer-b")!.connectionState
    ).toBe("DISCONNECTED");

    // peer-a commits Turn 1 while peer-b is disconnected
    ctrlA.commitTurn([]);
    await flushAsync(8);

    sentDirectByA.length = 0;

    // Link between peer-a and peer-b reconnects -> peer-a must re-send current-turn messages directly to peer-b
    aInternal.handlePeerConnected("peer-b");
    expect(
      ctrlA.getSnapshot().session!.slots.find((s) => s.peerId === "peer-b")!.connectionState
    ).toBe("CONNECTED");
    expect(
      sentDirectByA.some(
        (entry) =>
          entry.peerId === "peer-b" &&
          typeof entry.payload === "object" &&
          entry.payload !== null &&
          (entry.payload as { type?: string }).type === "TURN_COMMIT"
      )
    ).toBe(true);

    ctrlA.dispose();
    ctrlB.dispose();
    ctrlC.dispose();
  });

  it("rejects replayed earlier-epoch PRESENCE(oldNonce) and OFFER(oldNonce) during ICE_DISCONNECT_GRACE_MS without tearing down open DataChannel", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    let idA = await createSignedPeerIdentity("jarl");
    let idB = await createSignedPeerIdentity("jarl");
    if (idA.peerId > idB.peerId) {
      [idA, idB] = [idB, idA];
    }

    const observedSignals: Array<Record<string, unknown>> = [];
    const observer = new FakeBroadcastChannel("raventide-signal-v1:GRACE-REPLAY", bus);
    observer.onmessage = (ev: MessageEvent) => {
      if (ev.data && typeof ev.data === "object") {
        observedSignals.push(ev.data as Record<string, unknown>);
      }
    };

    const pcsB: FakeRTCPeerConnection[] = [];
    const disconnectedOnB: string[] = [];
    const receivedOnA2: Array<{ from: string; payload: unknown }> = [];

    const peerB = new WebRtcMeshTransport({
      roomId: "GRACE-REPLAY",
      identity: idB,
      iceDisconnectGraceMs: 5_000,
      createPeerConnection: (cfg) => {
        const pc = rtcNet.createPeerConnection(cfg);
        pcsB.push(pc);
        return pc;
      },
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await peerB.connect({
      onPeerDisconnected: (id) => disconnectedOnB.push(id)
    });

    // Epoch 1: peerA1 connects via signaling so peerB binds & records nonce1
    const peerA1 = new WebRtcMeshTransport({
      roomId: "GRACE-REPLAY",
      identity: idA,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await peerA1.connect({});
    await flushAsync(20);
    expect(peerB.getConnectedPeers()).toEqual([idA.peerId]);

    const oldPresence = observedSignals.find(
      (s) => s.kind === "PRESENCE" && s.from === idA.peerId && typeof s.sessionNonce === "string"
    );
    const oldOffer = observedSignals.find(
      (s) => s.kind === "OFFER" && s.from === idA.peerId && typeof s.sessionNonce === "string"
    );
    expect(oldPresence).toBeTruthy();
    expect(oldOffer).toBeTruthy();
    expect(oldPresence!.sessionNonce).toBe(oldOffer!.sessionNonce);

    // peerA1 disconnects cleanly (teardownPeer on peerB must preserve seenPeerSessionNonces)
    peerA1.disconnect();
    await flushAsync(16);
    expect(peerB.getConnectedPeers()).toEqual([]);
    disconnectedOnB.length = 0;

    // Epoch 2: peerA2 connects with fresh nonce2
    const peerA2 = new WebRtcMeshTransport({
      roomId: "GRACE-REPLAY",
      identity: idA,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await peerA2.connect({
      onMessage: (from, payload) => receivedOnA2.push({ from, payload })
    });
    await flushAsync(20);
    expect(peerB.getConnectedPeers()).toEqual([idA.peerId]);
    expect(peerA2.getConnectedPeers()).toEqual([idB.peerId]);

    const epoch2PcB = pcsB[pcsB.length - 1]!;
    // Enter ICE_DISCONNECT_GRACE_MS window on peerB while DataChannel is still open
    epoch2PcB.iceConnectionState = "disconnected";
    epoch2PcB.oniceconnectionstatechange?.(new Event("iceconnectionstatechange"));

    const attacker = new FakeBroadcastChannel("raventide-signal-v1:GRACE-REPLAY", bus);

    // Replay Epoch-1 PRESENCE(oldNonce) during grace window -> MUST be rejected
    attacker.postMessage(structuredClone(oldPresence));
    await flushAsync(12);
    expect(disconnectedOnB).toEqual([]);
    expect(peerB.getConnectedPeers()).toEqual([idA.peerId]);
    expect(epoch2PcB.closed).toBe(false);

    // Replay Epoch-1 OFFER(oldNonce) during grace window -> MUST be rejected
    attacker.postMessage(structuredClone(oldOffer));
    await flushAsync(12);
    expect(disconnectedOnB).toEqual([]);
    expect(peerB.getConnectedPeers()).toEqual([idA.peerId]);
    expect(epoch2PcB.closed).toBe(false);

    // Open DataChannel still delivers traffic
    expect(peerB.sendToPeer(idA.peerId, { kind: "STILL_ALIVE" })).toBe(true);
    await flushAsync(8);
    expect(receivedOnA2).toEqual([{ from: idB.peerId, payload: { kind: "STILL_ALIVE" } }]);

    // Genuine Epoch-3 peer with strictly fresh unseen sessionNonce DOES replace dying connection
    const peerA3 = new WebRtcMeshTransport({
      roomId: "GRACE-REPLAY",
      identity: idA,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await peerA3.connect({});
    await flushAsync(20);
    expect(disconnectedOnB).toEqual([idA.peerId]);
    expect(peerB.getConnectedPeers()).toEqual([idA.peerId]);
    expect(peerA3.getConnectedPeers()).toEqual([idB.peerId]);

    attacker.close();
    observer.close();
    peerA2.disconnect();
    peerA3.disconnect();
    peerB.disconnect();
  });

  it("caps seenPeerSessionNonces at 64 entries per peer by evicting oldest entry", async () => {
    const rtcNet = new FakeRtcNetwork();
    const peerB = new WebRtcMeshTransport({
      roomId: "NONCE-CAP",
      localPeerId: "peer-b",
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: null
    });
    await peerB.connect({});

    const internal = peerB as unknown as {
      seenPeerSessionNonces: Map<string, Set<string>>;
      recordSeenSessionNonce: (peerId: string, nonce: string) => void;
    };

    for (let i = 0; i < 70; i += 1) {
      const nonce = i.toString(16).padStart(16, "0");
      internal.recordSeenSessionNonce("peer-a", nonce);
    }

    const set = internal.seenPeerSessionNonces.get("peer-a");
    expect(set).toBeDefined();
    expect(set!.size).toBe(64);
    // Oldest 6 (0..5) evicted, newest 64 (6..69) retained
    expect(set!.has((0).toString(16).padStart(16, "0"))).toBe(false);
    expect(set!.has((5).toString(16).padStart(16, "0"))).toBe(false);
    expect(set!.has((6).toString(16).padStart(16, "0"))).toBe(true);
    expect(set!.has((69).toString(16).padStart(16, "0"))).toBe(true);

    peerB.disconnect();
  });

  it("polite peer with remoteDescriptionSet (including post-acceptManualOffer half-open state) rejects replayed/stale OFFER without corrupting remoteDescription or sessionNonce", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    // Ensure idB > idA so peerB is polite (localPeerId > remotePeerId)
    let idA = await createSignedPeerIdentity("jarl");
    let idB = await createSignedPeerIdentity("jarl");
    if (idA.peerId > idB.peerId) {
      [idA, idB] = [idB, idA];
    }

    const observedSignals: Array<Record<string, unknown>> = [];
    const observer = new FakeBroadcastChannel("raventide-signal-v1:POLITE-MANUAL", bus);
    observer.onmessage = (ev: MessageEvent) => {
      if (ev.data && typeof ev.data === "object") {
        observedSignals.push(ev.data as Record<string, unknown>);
      }
    };

    const pcsB: FakeRTCPeerConnection[] = [];
    const disconnectedOnB: string[] = [];
    const peerB = new WebRtcMeshTransport({
      roomId: "POLITE-MANUAL",
      identity: idB,
      createPeerConnection: (cfg) => {
        const pc = rtcNet.createPeerConnection(cfg);
        pcsB.push(pc);
        return pc;
      },
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await peerB.connect({
      onPeerDisconnected: (id) => disconnectedOnB.push(id)
    });

    // Epoch 1: peerA1 connects over signaling so peerB records nonce1; capture old OFFER(nonce1) & BYE(nonce1)
    const peerA1 = new WebRtcMeshTransport({
      roomId: "POLITE-MANUAL",
      identity: idA,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await peerA1.connect({});
    await flushAsync(20);
    expect(peerB.getConnectedPeers()).toEqual([idA.peerId]);

    peerA1.disconnect();
    await flushAsync(16);
    expect(peerB.getConnectedPeers()).toEqual([]);
    disconnectedOnB.length = 0;

    const oldOffer = observedSignals.find(
      (s) => s.kind === "OFFER" && s.from === idA.peerId && typeof s.sessionNonce === "string"
    );
    const oldBye = observedSignals.find(
      (s) => s.kind === "BYE" && s.from === idA.peerId && typeof s.sessionNonce === "string"
    );
    expect(oldOffer).toBeTruthy();
    expect(oldBye).toBeTruthy();

    // Epoch 2: peerA2 creates a signed Manual SDP offer on a separate FakeRtcNetwork so peerB
    // remains genuinely half-open (connected === false, remoteDescriptionSet === true) after acceptManualOffer
    const halfOpenNet = new FakeRtcNetwork();
    const peerA2 = new WebRtcMeshTransport({
      roomId: "POLITE-MANUAL",
      identity: idA,
      createPeerConnection: halfOpenNet.createPeerConnection,
      createBroadcastChannel: null
    });
    await peerA2.connect({});

    const manualOffer = await peerA2.createManualOffer();
    const decodedManualOffer = JSON.parse(globalThis.atob(manualOffer.token)) as {
      sessionNonce: string;
    };
    await peerB.acceptManualOffer(manualOffer.token);

    // peerB is now in half-open post-acceptManualOffer state: connected === false, remoteDescriptionSet === true
    expect(peerB.getConnectedPeers()).toEqual([]);
    const manualPcB = pcsB[pcsB.length - 1]!;
    const origRemoteSdp = manualPcB.remoteDescription?.sdp;
    const origAnswersCreated = manualPcB.answersCreated;
    expect(origRemoteSdp).toBeTruthy();

    const peerBInternal = peerB as unknown as {
      peers: Map<string, { sessionNonce: string | null; remoteDescriptionSet: boolean }>;
    };
    expect(peerBInternal.peers.get(idA.peerId)?.remoteDescriptionSet).toBe(true);
    expect(peerBInternal.peers.get(idA.peerId)?.sessionNonce).toBe(decodedManualOffer.sessionNonce);

    const attacker = new FakeBroadcastChannel("raventide-signal-v1:POLITE-MANUAL", bus);

    // 1. Replay Epoch-1 OFFER(oldNonce) -> MUST be rejected without mutating remoteDescription or sessionNonce
    attacker.postMessage(structuredClone(oldOffer));
    await flushAsync(12);
    expect(manualPcB.remoteDescription?.sdp).toBe(origRemoteSdp);
    expect(manualPcB.answersCreated).toBe(origAnswersCreated);
    expect(manualPcB.rollbacks).toBe(0);
    expect(peerBInternal.peers.get(idA.peerId)?.sessionNonce).toBe(decodedManualOffer.sessionNonce);

    // 2. Freshly signed signaling OFFER with an unseen nonce while NOT in ICE disconnect grace -> MUST ALSO be ignored
    const strayFreshOffer = await signSignalEnvelope(idA, {
      roomId: "POLITE-MANUAL",
      kind: "OFFER",
      from: idA.peerId,
      to: idB.peerId,
      sessionNonce: "fedcba9876543210",
      sdp: { type: "offer", sdp: "v=0\r\na=stray-overwrite\r\n" }
    });
    attacker.postMessage(strayFreshOffer);
    await flushAsync(12);
    expect(manualPcB.remoteDescription?.sdp).toBe(origRemoteSdp);
    expect(manualPcB.answersCreated).toBe(origAnswersCreated);
    expect(manualPcB.rollbacks).toBe(0);
    expect(peerBInternal.peers.get(idA.peerId)?.sessionNonce).toBe(decodedManualOffer.sessionNonce);

    // 3. Replaying Epoch-1 BYE(oldNonce) while half-open MUST NOT tear down peerB's manual entry
    attacker.postMessage(structuredClone(oldBye));
    await flushAsync(10);
    expect(peerBInternal.peers.has(idA.peerId)).toBe(true);
    expect(manualPcB.closed).toBe(false);
    expect(disconnectedOnB).toEqual([]);

    attacker.close();
    observer.close();
    peerA2.disconnect();
    peerB.disconnect();
  });

  it("mpController.handlePeerConnected sends getCurrentTurnMessages even when localIsReconnecting is true", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();
    const mapDef = getBuiltinMap("twin-fjords")!;

    const sentDirectByB: Array<{ peerId: string; payload: unknown }> = [];
    const makeCtrl = (recordB = false) =>
      new MultiplayerController({
        allowPreferredPeerIdForTesting: true,
        createTransport: (opts) => {
          const mesh = new WebRtcMeshTransport({
            ...opts,
            createPeerConnection: rtcNet.createPeerConnection,
            createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
          });
          if (recordB) {
            const origSend = mesh.sendToPeer.bind(mesh);
            mesh.sendToPeer = (peerId: string, payload: unknown) => {
              sentDirectByB.push({ peerId, payload });
              return origSend(peerId, payload);
            };
          }
          return mesh;
        }
      });

    const ctrlA = makeCtrl();
    const ctrlB = makeCtrl(true);
    await ctrlA.joinRoom({ roomCode: "RECONN-MSG", playerName: "Alpha", preferredPeerId: "peer-a" });
    await ctrlB.joinRoom({ roomCode: "RECONN-MSG", playerName: "Bravo", preferredPeerId: "peer-b" });
    await flushAsync(16);

    ctrlA.startMatch(mapDef, 79301);
    await flushAsync(16);

    const bInternal = ctrlB as unknown as {
      needsReconnectSync: boolean;
      handlePeerDisconnected: (id: string) => void;
      handlePeerConnected: (id: string) => void;
    };

    // In a 2-peer match, peer-b losing peer-a sets needsReconnectSync = true (localIsReconnecting === true)
    bInternal.handlePeerDisconnected("peer-a");
    expect(bInternal.needsReconnectSync).toBe(true);

    // peer-b commits Turn 1 locally while disconnected
    ctrlB.commitTurn([]);
    await flushAsync(8);

    sentDirectByB.length = 0;

    // peer-b reconnects to peer-a while localIsReconnecting === true -> MUST still send TURN_COMMIT directly
    bInternal.handlePeerConnected("peer-a");
    expect(
      sentDirectByB.some(
        (entry) =>
          entry.peerId === "peer-a" &&
          typeof entry.payload === "object" &&
          entry.payload !== null &&
          (entry.payload as { type?: string }).type === "TURN_COMMIT"
      )
    ).toBe(true);

    ctrlA.dispose();
    ctrlB.dispose();
  });

  it("mpController resets queuedCommandCount to 0 when SNAPSHOT_SYNC advances turn or converts local slot to BOT, but preserves it on same-turn HUMAN sync", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();
    const mapDef = getBuiltinMap("twin-fjords")!;

    let dropIncomingToC = false;
    const makeCtrl = (peerTag: string) =>
      new MultiplayerController({
        allowPreferredPeerIdForTesting: true,
        createTransport: (opts) => {
          const mesh = new WebRtcMeshTransport({
            ...opts,
            createPeerConnection: rtcNet.createPeerConnection,
            createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
          });
          if (peerTag === "c") {
            const origConnect = mesh.connect.bind(mesh);
            mesh.connect = (events) =>
              origConnect({
                ...events,
                onMessage: (from, payload) => {
                  if (dropIncomingToC) {
                    return;
                  }
                  events.onMessage?.(from, payload);
                }
              });
          }
          return mesh;
        }
      });

    const ctrlA = makeCtrl("a");
    const ctrlB = makeCtrl("b");
    const ctrlC = makeCtrl("c");
    await ctrlA.joinRoom({ roomCode: "SNAP-QCNT", playerName: "Alpha", preferredPeerId: "peer-a" });
    await ctrlB.joinRoom({ roomCode: "SNAP-QCNT", playerName: "Bravo", preferredPeerId: "peer-b" });
    await ctrlC.joinRoom({ roomCode: "SNAP-QCNT", playerName: "Charlie", preferredPeerId: "peer-c" });
    await flushAsync(16);

    ctrlA.startMatch(mapDef, 79301);
    await flushAsync(16);

    const aInternal = ctrlA as unknown as {
      handlePeerDisconnected: (id: string) => void;
      handlePeerConnected: (id: string) => void;
    };
    const bInternal = ctrlB as unknown as {
      handlePeerDisconnected: (id: string) => void;
      handlePeerConnected: (id: string) => void;
    };
    const cInternal = ctrlC as unknown as {
      handlePeerDisconnected: (id: string) => void;
      handlePeerConnected: (id: string) => void;
    };
    const cFactionId = ctrlC.getSnapshot().session!.localFactionId;

    // Case 1: Same-turn HUMAN snapshot sync preserves queuedCommandCount
    ctrlC.setQueuedCommandCount(3);
    expect(ctrlC.getSnapshot().queuedCommandCount).toBe(3);

    aInternal.handlePeerDisconnected("peer-c");
    bInternal.handlePeerDisconnected("peer-c");
    cInternal.handlePeerDisconnected("peer-a");
    cInternal.handlePeerDisconnected("peer-b");

    aInternal.handlePeerConnected("peer-c");
    bInternal.handlePeerConnected("peer-c");
    cInternal.handlePeerConnected("peer-a");
    cInternal.handlePeerConnected("peer-b");
    await flushAsync(20);

    expect(ctrlC.getSnapshot().session!.turn).toBe(1);
    expect(
      ctrlC.getSnapshot().session!.slots.find((s) => s.factionId === cFactionId)?.controller
    ).toBe("HUMAN");
    expect(ctrlC.getSnapshot().queuedCommandCount).toBe(3);

    // Case 2: Turn-advancing SNAPSHOT_SYNC (Turn 1 -> Turn 2) while local slot stays HUMAN resets queuedCommandCount to 0
    ctrlC.setQueuedCommandCount(4);
    ctrlA.commitTurn([]);
    ctrlB.commitTurn([]);
    await flushAsync(10);
    // Drop incoming reveals to peer-c right after peer-c commits & reveals so peer-a/peer-b advance to Turn 2 while peer-c stays on Turn 1
    ctrlC.commitTurn([]);
    dropIncomingToC = true;
    await flushAsync(20);
    expect(ctrlA.getSnapshot().session!.turn).toBe(2);
    expect(ctrlB.getSnapshot().session!.turn).toBe(2);
    expect(ctrlC.getSnapshot().session!.turn).toBe(1);
    expect(ctrlC.getSnapshot().queuedCommandCount).toBe(4);

    dropIncomingToC = false;
    aInternal.handlePeerDisconnected("peer-c");
    bInternal.handlePeerDisconnected("peer-c");
    cInternal.handlePeerDisconnected("peer-a");
    cInternal.handlePeerDisconnected("peer-b");

    aInternal.handlePeerConnected("peer-c");
    bInternal.handlePeerConnected("peer-c");
    cInternal.handlePeerConnected("peer-a");
    cInternal.handlePeerConnected("peer-b");
    await flushAsync(20);

    expect(ctrlC.getSnapshot().session!.turn).toBe(2);
    expect(
      ctrlC.getSnapshot().session!.slots.find((s) => s.factionId === cFactionId)?.controller
    ).toBe("HUMAN");
    expect(ctrlC.getSnapshot().queuedCommandCount).toBe(0);

    // Case 3: Same-turn BOT takeover snapshot sync (still Turn 2) resets queuedCommandCount to 0
    ctrlC.setQueuedCommandCount(5);
    expect(ctrlC.getSnapshot().queuedCommandCount).toBe(5);

    aInternal.handlePeerDisconnected("peer-c");
    bInternal.handlePeerDisconnected("peer-c");
    cInternal.handlePeerDisconnected("peer-a");
    cInternal.handlePeerDisconnected("peer-b");

    ctrlA.voteBotTakeover(cFactionId);
    ctrlB.voteBotTakeover(cFactionId);
    await flushAsync(16);
    expect(ctrlA.getSnapshot().session!.turn).toBe(2);
    expect(
      ctrlA.getSnapshot().session!.slots.find((s) => s.factionId === cFactionId)?.controller
    ).toBe("BOT");

    // peer-c reconnects and receives Turn 2 SNAPSHOT_SYNC converting its slot to BOT -> queuedCommandCount MUST reset to 0
    aInternal.handlePeerConnected("peer-c");
    bInternal.handlePeerConnected("peer-c");
    cInternal.handlePeerConnected("peer-a");
    cInternal.handlePeerConnected("peer-b");
    await flushAsync(20);

    expect(ctrlC.getSnapshot().session!.turn).toBe(2);
    expect(
      ctrlC.getSnapshot().session!.slots.find((s) => s.factionId === cFactionId)?.controller
    ).toBe("BOT");
    expect(ctrlC.getSnapshot().queuedCommandCount).toBe(0);

    ctrlA.dispose();
    ctrlB.dispose();
    ctrlC.dispose();
  });

  it("rejects post-BYE replayed PRESENCE(oldNonce) and OFFER(oldNonce) without spawning phantom PeerEntry, while fresh Epoch-2 connects immediately", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    let idA = await createSignedPeerIdentity("jarl");
    let idB = await createSignedPeerIdentity("jarl");
    if (idA.peerId > idB.peerId) {
      [idA, idB] = [idB, idA];
    }

    const observedSignals: Array<Record<string, unknown>> = [];
    const observer = new FakeBroadcastChannel("raventide-signal-v1:POST-BYE-REPLAY", bus);
    observer.onmessage = (ev: MessageEvent) => {
      if (ev.data && typeof ev.data === "object") {
        observedSignals.push(ev.data as Record<string, unknown>);
      }
    };

    const pcsB: FakeRTCPeerConnection[] = [];
    const peerB = new WebRtcMeshTransport({
      roomId: "POST-BYE-REPLAY",
      identity: idB,
      createPeerConnection: (cfg) => {
        const pc = rtcNet.createPeerConnection(cfg);
        pcsB.push(pc);
        return pc;
      },
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await peerB.connect({});

    const pcsA1: FakeRTCPeerConnection[] = [];
    const peerA1 = new WebRtcMeshTransport({
      roomId: "POST-BYE-REPLAY",
      identity: idA,
      createPeerConnection: (cfg) => {
        const pc = rtcNet.createPeerConnection(cfg);
        pcsA1.push(pc);
        return pc;
      },
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await peerA1.connect({});
    await flushAsync(20);
    expect(peerB.getConnectedPeers()).toEqual([idA.peerId]);
    expect(peerA1.getConnectedPeers()).toEqual([idB.peerId]);

    const oldPresenceA = observedSignals.find(
      (s) => s.kind === "PRESENCE" && s.from === idA.peerId && typeof s.sessionNonce === "string"
    );
    const oldOfferA = observedSignals.find(
      (s) => s.kind === "OFFER" && s.from === idA.peerId && typeof s.sessionNonce === "string"
    );
    expect(oldPresenceA).toBeTruthy();
    expect(oldOfferA).toBeTruthy();

    // Epoch 1 ends cleanly via BYE
    peerA1.disconnect();
    await flushAsync(16);
    expect(peerB.getConnectedPeers()).toEqual([]);

    const peerBInternal = peerB as unknown as {
      peers: Map<string, unknown>;
    };
    expect(peerBInternal.peers.size).toBe(0);
    const pcCountBeforeReplayB = pcsB.length;

    const attacker = new FakeBroadcastChannel("raventide-signal-v1:POST-BYE-REPLAY", bus);

    // Replay Epoch-1 PRESENCE(oldNonceA) -> MUST NOT spawn phantom PeerEntry
    attacker.postMessage(structuredClone(oldPresenceA));
    await flushAsync(12);
    expect(peerBInternal.peers.size).toBe(0);
    expect(pcsB.length).toBe(pcCountBeforeReplayB);

    // Replay Epoch-1 OFFER(oldNonceA) -> MUST NOT spawn phantom half-open PeerEntry
    attacker.postMessage(structuredClone(oldOfferA));
    await flushAsync(12);
    expect(peerBInternal.peers.size).toBe(0);
    expect(pcsB.length).toBe(pcCountBeforeReplayB);

    // Genuine Epoch-2 peerA2 with fresh sessionNonce connects cleanly immediately
    const peerA2 = new WebRtcMeshTransport({
      roomId: "POST-BYE-REPLAY",
      identity: idA,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await peerA2.connect({});
    await flushAsync(20);
    expect(peerB.getConnectedPeers()).toEqual([idA.peerId]);
    expect(peerA2.getConnectedPeers()).toEqual([idB.peerId]);

    // Now test the initiator side (peerA2 < peerB): capture peerB's active PRESENCE used with peerA2, disconnect peerB,
    // and replay peerB's PRESENCE(oldNonceB) to peerA2 -> MUST NOT spawn phantom PeerEntry via initiateConnection
    const oldPresenceB = [...observedSignals]
      .reverse()
      .find((s) => s.kind === "PRESENCE" && s.from === idB.peerId && typeof s.sessionNonce === "string");
    expect(oldPresenceB).toBeTruthy();

    peerB.disconnect();
    await flushAsync(16);
    expect(peerA2.getConnectedPeers()).toEqual([]);

    const peerA2Internal = peerA2 as unknown as {
      peers: Map<string, unknown>;
    };
    expect(peerA2Internal.peers.size).toBe(0);

    attacker.postMessage(structuredClone(oldPresenceB));
    await flushAsync(12);
    expect(peerA2Internal.peers.size).toBe(0);

    // Genuine Epoch-2 peerB2 with fresh sessionNonce connects cleanly immediately
    const peerB2 = new WebRtcMeshTransport({
      roomId: "POST-BYE-REPLAY",
      identity: idB,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await peerB2.connect({});
    await flushAsync(20);
    expect(peerA2.getConnectedPeers()).toEqual([idB.peerId]);
    expect(peerB2.getConnectedPeers()).toEqual([idA.peerId]);

    attacker.close();
    observer.close();
    peerA2.disconnect();
    peerB2.disconnect();
  });

  it("serializes duplicate back-to-back signed OFFER(sameNonce) on polite peer without InvalidStateError or teardownPeer", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    let idA = await createSignedPeerIdentity("jarl");
    let idB = await createSignedPeerIdentity("jarl");
    if (idA.peerId > idB.peerId) {
      [idA, idB] = [idB, idA];
    }

    const errorsOnB: string[] = [];
    let inFlightSetRemote = 0;
    let maxConcurrentSetRemote = 0;
    const pcsB: FakeRTCPeerConnection[] = [];

    const peerB = new WebRtcMeshTransport({
      roomId: "DUP-OFFER",
      identity: idB,
      createPeerConnection: (cfg) => {
        const pc = rtcNet.createPeerConnection(cfg);
        const origSetRemote = pc.setRemoteDescription.bind(pc);
        const origSetLocal = pc.setLocalDescription.bind(pc);
        pc.setRemoteDescription = async (desc: RTCSessionDescriptionInit) => {
          inFlightSetRemote += 1;
          if (inFlightSetRemote > maxConcurrentSetRemote) {
            maxConcurrentSetRemote = inFlightSetRemote;
          }
          if (inFlightSetRemote > 1) {
            inFlightSetRemote -= 1;
            throw new Error("InvalidStateError: concurrent setRemoteDescription");
          }
          try {
            await new Promise((resolve) => setTimeout(resolve, 10));
            await origSetRemote(desc);
          } finally {
            inFlightSetRemote -= 1;
          }
        };
        pc.setLocalDescription = async (desc?: RTCLocalSessionDescriptionInit) => {
          if (desc?.type === "rollback" && pc.signalingState === "have-remote-offer") {
            throw new Error("InvalidStateError: cannot rollback have-remote-offer");
          }
          await origSetLocal(desc);
        };
        pcsB.push(pc);
        return pc;
      },
      createBroadcastChannel: (name) => {
        const ch = new FakeBroadcastChannel(name, bus);
        const origSetter = Object.getOwnPropertyDescriptor(ch, "onmessage");
        let handler: ((ev: MessageEvent) => unknown) | null = null;
        Object.defineProperty(ch, "onmessage", {
          configurable: true,
          get: () => handler,
          set: (fn: ((ev: MessageEvent) => unknown) | null) => {
            handler = fn
              ? (ev: MessageEvent) => {
                  const data = ev.data as { kind?: string } | null;
                  fn(ev);
                  // Duplicate every incoming OFFER immediately (simulating BroadcastChannel + relaySocket echo)
                  if (data && typeof data === "object" && data.kind === "OFFER") {
                    fn({ data: structuredClone(data) } as MessageEvent);
                  }
                }
              : null;
            if (origSetter?.set) {
              origSetter.set.call(ch, handler);
            }
          }
        });
        return ch;
      }
    });

    const receivedOnB: Array<{ from: string; payload: unknown }> = [];
    await peerB.connect({
      onError: (detail) => errorsOnB.push(detail),
      onMessage: (from, payload) => receivedOnB.push({ from, payload })
    });

    const peerA = new WebRtcMeshTransport({
      roomId: "DUP-OFFER",
      identity: idA,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await peerA.connect({});

    // Wait enough for delayed setRemoteDescription + full handshake
    await new Promise((resolve) => setTimeout(resolve, 80));
    await flushAsync(20);

    expect(errorsOnB).toEqual([]);
    expect(maxConcurrentSetRemote).toBe(1);
    expect(peerB.getConnectedPeers()).toEqual([idA.peerId]);
    expect(peerA.getConnectedPeers()).toEqual([idB.peerId]);
    expect(pcsB.length).toBe(1);
    expect(pcsB[0]!.answersCreated).toBe(1);
    expect(pcsB[0]!.rollbacks).toBe(0);

    expect(peerA.sendToPeer(idB.peerId, { ping: "ok" })).toBe(true);
    await flushAsync(8);
    expect(receivedOnB).toEqual([{ from: idA.peerId, payload: { ping: "ok" } }]);

    peerA.disconnect();
    peerB.disconnect();
  });

  it("caps seenPeerSessionNonces outer Map at MAX_PINNED_PEER_KEYS (evicting oldest non-connected peer FIFO) and clears on disconnect()", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    const peerA = new WebRtcMeshTransport({
      roomId: "OUTER-CAP",
      localPeerId: "peer-a",
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    const peerB = new WebRtcMeshTransport({
      roomId: "OUTER-CAP",
      localPeerId: "peer-b",
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await peerA.connect({});
    await peerB.connect({});
    await flushAsync(20);
    expect(peerB.getConnectedPeers()).toEqual(["peer-a"]);

    const internal = peerB as unknown as {
      seenPeerSessionNonces: Map<string, Set<string>>;
      recordSeenSessionNonce: (peerId: string, nonce: string) => void;
    };

    const maxOuterKeys = MAX_PEERS_PER_ROOM * 4;
    // peer-a is already connected and has its nonce recorded; insert maxOuterKeys + 6 Sybil peerIds
    for (let i = 0; i < maxOuterKeys + 6; i += 1) {
      internal.recordSeenSessionNonce(`sybil-${i}`, i.toString(16).padStart(16, "0"));
    }

    expect(internal.seenPeerSessionNonces.size).toBe(maxOuterKeys);
    // Connected peer-a must be preserved while oldest non-connected Sybils were evicted FIFO
    expect(internal.seenPeerSessionNonces.has("peer-a")).toBe(true);
    expect(internal.seenPeerSessionNonces.has("sybil-0")).toBe(false);
    expect(internal.seenPeerSessionNonces.has("sybil-6")).toBe(false);
    expect(internal.seenPeerSessionNonces.has("sybil-7")).toBe(true);
    expect(internal.seenPeerSessionNonces.has(`sybil-${maxOuterKeys + 5}`)).toBe(true);

    // disconnect() MUST clear seenPeerSessionNonces completely
    peerB.disconnect();
    expect(internal.seenPeerSessionNonces.size).toBe(0);

    peerA.disconnect();
  });

  it("mpController resets queuedCommandCount to 0 on same-turn DESYNC-recovery SNAPSHOT_SYNC and on mid-turn VOTE_BOT_TAKEOVER converting local slot to BOT", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();
    const mapDef = getBuiltinMap("twin-fjords")!;

    const makeCtrl = () =>
      new MultiplayerController({
        allowPreferredPeerIdForTesting: true,
        createTransport: (opts) =>
          new WebRtcMeshTransport({
            ...opts,
            createPeerConnection: rtcNet.createPeerConnection,
            createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
          })
      });

    // Part A: Same-turn DESYNC-recovery SNAPSHOT_SYNC resets queuedCommandCount
    const ctrlA = makeCtrl();
    const ctrlB = makeCtrl();
    await ctrlA.joinRoom({ roomCode: "DESYNC-QCNT", playerName: "Alpha", preferredPeerId: "peer-a" });
    await ctrlB.joinRoom({ roomCode: "DESYNC-QCNT", playerName: "Bravo", preferredPeerId: "peer-b" });
    await flushAsync(16);

    ctrlA.startMatch(mapDef, 79301);
    await flushAsync(16);

    // Induce deterministic divergence on ctrlB before Turn 1 resolves (keeping genesis turnHashChain[0] intact)
    const bSessionInternal = (ctrlB as unknown as {
      session: { state: { factions: Record<string, { renown: number }> } };
    }).session;
    const firstFactionKey = Object.keys(bSessionInternal.state.factions)[0]!;
    bSessionInternal.state.factions[firstFactionKey]!.renown += 999;

    ctrlA.commitTurn([]);
    ctrlB.commitTurn([]);
    await flushAsync(20);

    expect(ctrlA.getSnapshot().session!.turn).toBe(2);
    expect(ctrlB.getSnapshot().session!.turn).toBe(2);
    expect(ctrlB.getSnapshot().session!.phase).toBe("DESYNCED");
    expect(ctrlB.getSnapshot().session!.stateHash).not.toBe(ctrlA.getSnapshot().session!.stateHash);

    ctrlB.setQueuedCommandCount(4);
    expect(ctrlB.getSnapshot().queuedCommandCount).toBe(4);

    // Recover on the SAME Turn 2 via SNAPSHOT_SYNC (still HUMAN, same turn, different stateHash)
    ctrlB.requestReconnectSnapshot();
    await flushAsync(20);

    expect(ctrlB.getSnapshot().session!.turn).toBe(2);
    expect(ctrlB.getSnapshot().session!.phase).not.toBe("DESYNCED");
    expect(ctrlB.getSnapshot().session!.stateHash).toBe(ctrlA.getSnapshot().session!.stateHash);
    expect(ctrlB.getSnapshot().queuedCommandCount).toBe(0);

    ctrlA.dispose();
    ctrlB.dispose();

    // Part B: Mid-turn VOTE_BOT_TAKEOVER converting local slot to BOT while still connected resets queuedCommandCount
    const bus2 = new FakeBroadcastBus();
    const rtcNet2 = new FakeRtcNetwork();
    const makeCtrl2 = () =>
      new MultiplayerController({
        allowPreferredPeerIdForTesting: true,
        createTransport: (opts) =>
          new WebRtcMeshTransport({
            ...opts,
            createPeerConnection: rtcNet2.createPeerConnection,
            createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus2)
          })
      });

    const pA = makeCtrl2();
    const pB = makeCtrl2();
    const pC = makeCtrl2();
    await pA.joinRoom({ roomCode: "BOTVOTE-QCNT", playerName: "Alpha", preferredPeerId: "peer-a" });
    await pB.joinRoom({ roomCode: "BOTVOTE-QCNT", playerName: "Bravo", preferredPeerId: "peer-b" });
    await pC.joinRoom({ roomCode: "BOTVOTE-QCNT", playerName: "Charlie", preferredPeerId: "peer-c" });
    await flushAsync(16);

    pA.startMatch(mapDef, 79301);
    await flushAsync(16);

    const cFactionId = pC.getSnapshot().session!.localFactionId;
    pC.setQueuedCommandCount(5);
    expect(pC.getSnapshot().queuedCommandCount).toBe(5);

    // Strict majority votes convert peer-c to BOT mid-turn while peer-c is still connected
    pA.voteBotTakeover(cFactionId);
    pB.voteBotTakeover(cFactionId);
    await flushAsync(20);

    expect(pC.getSnapshot().session!.turn).toBe(1);
    expect(
      pC.getSnapshot().session!.slots.find((s) => s.factionId === cFactionId)?.controller
    ).toBe("BOT");
    expect(pC.getSnapshot().queuedCommandCount).toBe(0);

    pA.dispose();
    pB.dispose();
    pC.dispose();
  });

  it("ignores replayed Epoch-1 ANSWER(oldNonce) during Epoch-2 have-local-offer without killing Epoch-2 or overwriting sessionNonce", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    // Ensure idA < idB so peerA initiates OFFER and enters have-local-offer waiting for ANSWER
    let idA = await createSignedPeerIdentity("jarl");
    let idB = await createSignedPeerIdentity("jarl");
    if (idA.peerId > idB.peerId) {
      [idA, idB] = [idB, idA];
    }

    const observedSignals: Array<Record<string, unknown>> = [];
    const observer = new FakeBroadcastChannel("raventide-signal-v1:ANS-REPLAY", bus);
    observer.onmessage = (ev: MessageEvent) => {
      if (ev.data && typeof ev.data === "object") {
        observedSignals.push(ev.data as Record<string, unknown>);
      }
    };

    const pcsA: FakeRTCPeerConnection[] = [];
    const errorsOnA: string[] = [];
    const peerA = new WebRtcMeshTransport({
      roomId: "ANS-REPLAY",
      identity: idA,
      createPeerConnection: (cfg) => {
        const pc = rtcNet.createPeerConnection(cfg);
        pcsA.push(pc);
        return pc;
      },
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await peerA.connect({ onError: (e) => errorsOnA.push(e) });

    // Epoch 1: peerB1 connects so peerA records Epoch-1 nonce; capture signed Epoch-1 ANSWER(nonce1)
    const peerB1 = new WebRtcMeshTransport({
      roomId: "ANS-REPLAY",
      identity: idB,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await peerB1.connect({});
    await flushAsync(20);
    expect(peerA.getConnectedPeers()).toEqual([idB.peerId]);

    const oldAnswerB = observedSignals.find(
      (s) => s.kind === "ANSWER" && s.from === idB.peerId && typeof s.sessionNonce === "string"
    );
    expect(oldAnswerB).toBeTruthy();

    // End Epoch 1 via BYE (revokes oldNonce)
    peerB1.disconnect();
    await flushAsync(16);
    expect(peerA.getConnectedPeers()).toEqual([]);

    const injector = new FakeBroadcastChannel("raventide-signal-v1:ANS-REPLAY", bus);
    const epoch2Nonce = "abcdef0123456789";

    // Start Epoch 2: signed PRESENCE(epoch2Nonce) causes peerA (idA < idB) to initiate OFFER -> have-local-offer
    const epoch2Presence = await signSignalEnvelope(idB, {
      roomId: "ANS-REPLAY",
      kind: "PRESENCE",
      from: idB.peerId,
      to: idA.peerId,
      sessionNonce: epoch2Nonce
    });
    injector.postMessage(epoch2Presence);
    await flushAsync(16);

    const peerAInternal = peerA as unknown as {
      peers: Map<string, { pc: FakeRTCPeerConnection; sessionNonce: string | null }>;
    };
    const epoch2Entry = peerAInternal.peers.get(idB.peerId);
    expect(epoch2Entry).toBeTruthy();
    expect(epoch2Entry!.pc.signalingState).toBe("have-local-offer");
    expect(epoch2Entry!.sessionNonce).toBe(epoch2Nonce);

    // Replay signed Epoch-1 ANSWER(oldNonce) -> MUST be ignored without calling setRemoteDescription or teardownPeer
    const setRemoteSpy = vi.spyOn(epoch2Entry!.pc, "setRemoteDescription");
    injector.postMessage(structuredClone(oldAnswerB));
    await flushAsync(12);

    expect(setRemoteSpy).not.toHaveBeenCalled();
    expect(errorsOnA).toEqual([]);
    expect(epoch2Entry!.pc.closed).toBe(false);
    expect(epoch2Entry!.pc.signalingState).toBe("have-local-offer");
    expect(peerAInternal.peers.get(idB.peerId)?.sessionNonce).toBe(epoch2Nonce);

    // Also test a non-revoked older-epoch seen nonce (Epoch 1 ends via ICE failed without BYE)
    const bus2 = new FakeBroadcastBus();
    const rtcNet2 = new FakeRtcNetwork();
    const obs2: Array<Record<string, unknown>> = [];
    const obsCh2 = new FakeBroadcastChannel("raventide-signal-v1:ANS-SEEN", bus2);
    obsCh2.onmessage = (ev: MessageEvent) => {
      if (ev.data && typeof ev.data === "object") {
        obs2.push(ev.data as Record<string, unknown>);
      }
    };
    const pcsA2: FakeRTCPeerConnection[] = [];
    const errorsOnA2: string[] = [];
    const peerA2 = new WebRtcMeshTransport({
      roomId: "ANS-SEEN",
      identity: idA,
      createPeerConnection: (cfg) => {
        const pc = rtcNet2.createPeerConnection(cfg);
        pcsA2.push(pc);
        return pc;
      },
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus2)
    });
    const peerB2 = new WebRtcMeshTransport({
      roomId: "ANS-SEEN",
      identity: idB,
      createPeerConnection: rtcNet2.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus2)
    });
    await peerA2.connect({ onError: (e) => errorsOnA2.push(e) });
    await peerB2.connect({});
    await flushAsync(20);
    expect(peerA2.getConnectedPeers()).toEqual([idB.peerId]);

    const seenOldAnswer = obs2.find(
      (s) => s.kind === "ANSWER" && s.from === idB.peerId && typeof s.sessionNonce === "string"
    );
    expect(seenOldAnswer).toBeTruthy();

    // End Epoch 1 on peerA2 via ICE failed (no BYE sent -> nonce is seen, then Epoch 2 starts)
    const pc1 = pcsA2[0]!;
    pc1.iceConnectionState = "failed";
    pc1.oniceconnectionstatechange?.(new Event("iceconnectionstatechange"));
    await flushAsync(8);
    expect(peerA2.getConnectedPeers()).toEqual([]);

    // Silence peerB2's signaling listener without sending BYE so peerA2 remains in have-local-offer for synthetic Epoch-2 test
    const peerB2Bc = (peerB2 as unknown as { broadcastChannel: FakeBroadcastChannel | null })
      .broadcastChannel;
    if (peerB2Bc) {
      peerB2Bc.onmessage = null;
    }

    const inj2 = new FakeBroadcastChannel("raventide-signal-v1:ANS-SEEN", bus2);
    const epoch2NonceB = "1234567890abcdef";
    const p2Presence = await signSignalEnvelope(idB, {
      roomId: "ANS-SEEN",
      kind: "PRESENCE",
      from: idB.peerId,
      to: idA.peerId,
      sessionNonce: epoch2NonceB
    });
    inj2.postMessage(p2Presence);
    await flushAsync(16);

    const peerA2Internal = peerA2 as unknown as {
      peers: Map<string, { pc: FakeRTCPeerConnection; sessionNonce: string | null }>;
      revokedPeerSessionNonces: Map<string, Set<string>>;
    };
    const e2Entry = peerA2Internal.peers.get(idB.peerId)!;
    expect(e2Entry.pc.signalingState).toBe("have-local-offer");
    // Even if oldNonce were NOT in revokedPeerSessionNonces, hasSeenSessionNonce guard must still reject it
    peerA2Internal.revokedPeerSessionNonces.clear();
    const setRemoteSpy2 = vi.spyOn(e2Entry.pc, "setRemoteDescription");
    inj2.postMessage(structuredClone(seenOldAnswer));
    await flushAsync(12);

    expect(setRemoteSpy2).not.toHaveBeenCalled();
    expect(errorsOnA2).toEqual([]);
    expect(e2Entry.pc.closed).toBe(false);
    expect(e2Entry.sessionNonce).toBe(epoch2NonceB);

    inj2.close();
    obsCh2.close();
    injector.close();
    observer.close();
    peerA.disconnect();
    peerA2.disconnect();
    peerB2.disconnect();
  });

  it("enforces sessionNonce on all signed signals and rejects replayed Epoch-1 ICE(oldNonce) post-BYE without filling earlyIceCandidates or re-pinning", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    const idA = await createSignedPeerIdentity("jarl");
    const idB = await createSignedPeerIdentity("jarl");

    const observedSignals: Array<Record<string, unknown>> = [];
    const observer = new FakeBroadcastChannel("raventide-signal-v1:ICE-REPLAY", bus);
    observer.onmessage = (ev: MessageEvent) => {
      if (ev.data && typeof ev.data === "object") {
        observedSignals.push(ev.data as Record<string, unknown>);
      }
    };

    const pcsB: FakeRTCPeerConnection[] = [];
    const peerB = new WebRtcMeshTransport({
      roomId: "ICE-REPLAY",
      identity: idB,
      createPeerConnection: (cfg) => {
        const pc = rtcNet.createPeerConnection(cfg);
        pcsB.push(pc);
        return pc;
      },
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await peerB.connect({});

    const peerBInternal = peerB as unknown as {
      earlyIceCandidates: Map<string, RTCIceCandidateInit[]>;
      pinnedPeerKeys: Map<string, unknown>;
    };

    const injector = new FakeBroadcastChannel("raventide-signal-v1:ICE-REPLAY", bus);

    // 1. Nonce-less signed ICE must be rejected when cryptoEnabled
    const noNonceIce = await signSignalEnvelope(idA, {
      roomId: "ICE-REPLAY",
      kind: "ICE",
      from: idA.peerId,
      to: idB.peerId,
      candidate: { candidate: "candidate:no-nonce 1 udp 1 127.0.0.1 5000 typ host", sdpMid: "0" }
    });
    injector.postMessage(noNonceIce);
    await flushAsync(10);
    expect(peerBInternal.earlyIceCandidates.has(idA.peerId)).toBe(false);
    expect(peerBInternal.pinnedPeerKeys.has(idA.peerId)).toBe(false);

    // 2. Connect Epoch 1
    const peerA1 = new WebRtcMeshTransport({
      roomId: "ICE-REPLAY",
      identity: idA,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await peerA1.connect({});
    await flushAsync(20);
    expect(peerB.getConnectedPeers()).toEqual([idA.peerId]);

    const epoch1Signal = observedSignals.find(
      (s) => s.from === idA.peerId && typeof s.sessionNonce === "string"
    );
    const epoch1Nonce = epoch1Signal!.sessionNonce as string;

    // 3. Mismatched-nonce ICE while Epoch 1 is active must be ignored
    const pcB1 = pcsB[0]!;
    const wrongEpochIce = await signSignalEnvelope(idA, {
      roomId: "ICE-REPLAY",
      kind: "ICE",
      from: idA.peerId,
      to: idB.peerId,
      sessionNonce: "deadbeefcafebabe",
      candidate: { candidate: "candidate:wrong-epoch 1 udp 1 127.0.0.1 5001 typ host", sdpMid: "0" }
    });
    injector.postMessage(wrongEpochIce);
    await flushAsync(10);
    expect(
      pcB1.addedIceCandidates.some((c) => c.candidate?.includes("candidate:wrong-epoch"))
    ).toBe(false);

    // 4. End Epoch 1 via BYE; replay signed Epoch-1 ICE(oldNonce) -> must NOT fill earlyIceCandidates or re-pin idA
    const epoch1Ice = await signSignalEnvelope(idA, {
      roomId: "ICE-REPLAY",
      kind: "ICE",
      from: idA.peerId,
      to: idB.peerId,
      sessionNonce: epoch1Nonce,
      candidate: { candidate: "candidate:stale-epoch1 1 udp 1 127.0.0.1 5002 typ host", sdpMid: "0" }
    });
    peerA1.disconnect();
    await flushAsync(16);
    expect(peerB.getConnectedPeers()).toEqual([]);
    expect(peerBInternal.earlyIceCandidates.has(idA.peerId)).toBe(false);
    expect(peerBInternal.pinnedPeerKeys.has(idA.peerId)).toBe(false);

    injector.postMessage(epoch1Ice);
    await flushAsync(12);
    expect(peerBInternal.earlyIceCandidates.has(idA.peerId)).toBe(false);
    expect(peerBInternal.pinnedPeerKeys.has(idA.peerId)).toBe(false);

    injector.close();
    observer.close();
    peerB.disconnect();
  });

  it("revokes oldNonce on cross-epoch BYE without tearing down Epoch-2, and ignores replayed revoked BYE without wiping Epoch-2 earlyIceCandidates or pinnedPeerKeys", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    const idA = await createSignedPeerIdentity("jarl");
    const idB = await createSignedPeerIdentity("jarl");

    const disconnectedOnB: string[] = [];
    const peerB = new WebRtcMeshTransport({
      roomId: "CROSS-BYE",
      identity: idB,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await peerB.connect({ onPeerDisconnected: (id) => disconnectedOnB.push(id) });

    // Epoch 2 connects directly (peerB has never seen oldNonce yet)
    const peerA2 = new WebRtcMeshTransport({
      roomId: "CROSS-BYE",
      identity: idA,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await peerA2.connect({});
    await flushAsync(20);
    expect(peerB.getConnectedPeers()).toEqual([idA.peerId]);

    const peerBInternal = peerB as unknown as {
      peers: Map<string, { sessionNonce: string | null }>;
      pinnedPeerKeys: Map<string, unknown>;
      earlyIceCandidates: Map<string, RTCIceCandidateInit[]>;
      isSessionNonceRevoked: (peerId: string, nonce: string) => boolean;
    };

    const oldNonce = "1111222233334444";
    expect(peerBInternal.isSessionNonceRevoked(idA.peerId, oldNonce)).toBe(false);

    const injector = new FakeBroadcastChannel("raventide-signal-v1:CROSS-BYE", bus);
    const oldBye = await signSignalEnvelope(idA, {
      roomId: "CROSS-BYE",
      kind: "BYE",
      from: idA.peerId,
      sessionNonce: oldNonce
    });

    // 1. Verified unrevoked BYE(oldNonce) arriving while Epoch-2 is active -> revokes oldNonce WITHOUT tearing down Epoch-2
    injector.postMessage(oldBye);
    await flushAsync(12);
    expect(peerB.getConnectedPeers()).toEqual([idA.peerId]);
    expect(disconnectedOnB).toEqual([]);
    expect(peerBInternal.pinnedPeerKeys.has(idA.peerId)).toBe(true);
    expect(peerBInternal.isSessionNonceRevoked(idA.peerId, oldNonce)).toBe(true);

    // 2. End Epoch-2 cleanly, then start Epoch-3 with early ICE(nonce3) (pins idA + populates earlyIceCandidates, no PeerEntry yet)
    peerA2.disconnect();
    await flushAsync(16);
    expect(peerB.getConnectedPeers()).toEqual([]);

    const nonce3 = "9999888877776666";
    const epoch3EarlyIce = await signSignalEnvelope(idA, {
      roomId: "CROSS-BYE",
      kind: "ICE",
      from: idA.peerId,
      to: idB.peerId,
      sessionNonce: nonce3,
      candidate: { candidate: "candidate:epoch3-early 1 udp 1 127.0.0.1 6000 typ host", sdpMid: "0" }
    });
    injector.postMessage(epoch3EarlyIce);
    await flushAsync(12);
    expect(peerBInternal.pinnedPeerKeys.has(idA.peerId)).toBe(true);
    expect(peerBInternal.earlyIceCandidates.get(idA.peerId)?.length).toBe(1);

    // 3. Replaying the already-revoked BYE(oldNonce) MUST NOT wipe Epoch-3 earlyIceCandidates or pinnedPeerKeys!
    injector.postMessage(structuredClone(oldBye));
    await flushAsync(12);
    expect(peerBInternal.pinnedPeerKeys.has(idA.peerId)).toBe(true);
    expect(peerBInternal.earlyIceCandidates.get(idA.peerId)?.length).toBe(1);

    injector.close();
    peerB.disconnect();
  });

  it("caps peerSessionNonces at MAX_PINNED_PEER_KEYS and does not record nonces past MAX_REMOTE_PEERS", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    const host = new WebRtcMeshTransport({
      roomId: "NONCE-CAP",
      localPeerId: "z-host",
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    const peerA = new WebRtcMeshTransport({
      roomId: "NONCE-CAP",
      localPeerId: "a-active",
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await host.connect({});
    await peerA.connect({});
    await flushAsync(20);
    expect(host.getConnectedPeers()).toEqual(["a-active"]);

    const hostInternal = host as unknown as {
      peers: Map<string, unknown>;
      peerSessionNonces: Map<string, string>;
      dispatchVerifiedSignal: (env: {
        roomId: string;
        kind: "PRESENCE";
        from: string;
        to?: string;
        sessionNonce?: string;
      }) => Promise<void>;
    };

    const maxKeys = MAX_PEERS_PER_ROOM * 4;
    // Inject maxKeys + 8 Sybil PRESENCE calls (z-host > sybil-... so no PeerEntry is created)
    for (let i = 0; i < maxKeys + 8; i += 1) {
      await hostInternal.dispatchVerifiedSignal({
        roomId: "NONCE-CAP",
        kind: "PRESENCE",
        from: `b-sybil-${String(i).padStart(3, "0")}`,
        to: "z-host",
        sessionNonce: i.toString(16).padStart(16, "0")
      });
    }

    expect(hostInternal.peerSessionNonces.size).toBe(maxKeys);
    // Connected peer a-active must be preserved while oldest non-active Sybils were evicted FIFO
    expect(hostInternal.peerSessionNonces.has("a-active")).toBe(true);
    expect(hostInternal.peerSessionNonces.has("b-sybil-000")).toBe(false);
    expect(hostInternal.peerSessionNonces.has("b-sybil-008")).toBe(false);
    expect(hostInternal.peerSessionNonces.has("b-sybil-009")).toBe(true);
    expect(hostInternal.peerSessionNonces.has(`b-sybil-${String(maxKeys + 7).padStart(3, "0")}`)).toBe(true);

    // Fill active peers to MAX_PEERS_PER_ROOM - 1 and verify PRESENCE past cap does NOT write peerSessionNonces
    for (let i = hostInternal.peers.size; i < MAX_PEERS_PER_ROOM - 1; i += 1) {
      hostInternal.peers.set(`dummy-active-${i}`, {});
    }
    await hostInternal.dispatchVerifiedSignal({
      roomId: "NONCE-CAP",
      kind: "PRESENCE",
      from: "c-overflow-peer",
      to: "z-host",
      sessionNonce: "ffeeddccbbaa9988"
    });
    expect(hostInternal.peerSessionNonces.has("c-overflow-peer")).toBe(false);

    // Cleanup fake dummy entries before disconnect
    for (const k of [...hostInternal.peers.keys()]) {
      if (k.startsWith("dummy-active-")) {
        hostInternal.peers.delete(k);
      }
    }
    peerA.disconnect();
    host.disconnect();
  });

  it("catches throwing createPeerConnection in handleOffer via onError with no unhandled rejection and serializes non-crypto duplicate offers", async () => {
    const bus = new FakeBroadcastBus();
    const idA = await createSignedPeerIdentity("jarl");
    const idB = await createSignedPeerIdentity("jarl");

    const errorsOnB: string[] = [];
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown) => {
      unhandled.push(reason);
    };
    const nodeProcess = (
      globalThis as unknown as {
        process?: {
          on(ev: string, fn: (reason: unknown) => void): void;
          off(ev: string, fn: (reason: unknown) => void): void;
        };
      }
    ).process;
    nodeProcess?.on("unhandledRejection", onUnhandled);

    let shouldThrow = true;
    const rtcNet = new FakeRtcNetwork();
    const peerB = new WebRtcMeshTransport({
      roomId: "OFFER-THROW",
      identity: idB,
      createPeerConnection: (cfg) => {
        if (shouldThrow) {
          throw new Error("pc-factory-boom");
        }
        return rtcNet.createPeerConnection(cfg);
      },
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await peerB.connect({ onError: (e) => errorsOnB.push(e) });

    try {
      const injector = new FakeBroadcastChannel("raventide-signal-v1:OFFER-THROW", bus);
      const signedOffer1 = await signSignalEnvelope(idA, {
        roomId: "OFFER-THROW",
        kind: "OFFER",
        from: idA.peerId,
        to: idB.peerId,
        sessionNonce: "1122334455667788",
        sdp: { type: "offer", sdp: "v=0\r\na=throw-1\r\n" }
      });
      injector.postMessage(signedOffer1);
      await flushAsync(12);

      expect(unhandled).toEqual([]);
      expect(errorsOnB.some((e) => e.includes("pc-factory-boom"))).toBe(true);

      // Verify per-peer queue was NOT poisoned and subsequent signals still succeed
      shouldThrow = false;
      const peerA = new WebRtcMeshTransport({
        roomId: "OFFER-THROW",
        identity: idA,
        createPeerConnection: rtcNet.createPeerConnection,
        createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
      });
      await peerA.connect({});
      await flushAsync(20);
      expect(peerB.getConnectedPeers()).toEqual([idA.peerId]);

      injector.close();
      peerA.disconnect();
      peerB.disconnect();

      // Also verify non-crypto mode serializes duplicate offers without sessionNonce via verifyQueues / offerInFlight
      const realCrypto = globalThis.crypto;
      vi.stubGlobal("crypto", {
        getRandomValues: realCrypto.getRandomValues.bind(realCrypto)
      });
      try {
        const ncBus = new FakeBroadcastBus();
        const ncRtc = new FakeRtcNetwork();
        const ncErrors: string[] = [];
        let inFlight = 0;
        let maxConcurrent = 0;
        const ncPcs: FakeRTCPeerConnection[] = [];

        const ncB = new WebRtcMeshTransport({
          roomId: "NC-SERIAL",
          localPeerId: "z-nc-polite",
          createPeerConnection: (cfg) => {
            const pc = ncRtc.createPeerConnection(cfg);
            const origSetRemote = pc.setRemoteDescription.bind(pc);
            pc.setRemoteDescription = async (desc: RTCSessionDescriptionInit) => {
              inFlight += 1;
              if (inFlight > maxConcurrent) {
                maxConcurrent = inFlight;
              }
              try {
                await new Promise((r) => setTimeout(r, 15));
                await origSetRemote(desc);
              } finally {
                inFlight -= 1;
              }
            };
            ncPcs.push(pc);
            return pc;
          },
          createBroadcastChannel: (name) => new FakeBroadcastChannel(name, ncBus)
        });
        await ncB.connect({ onError: (e) => ncErrors.push(e) });

        const ncInj = new FakeBroadcastChannel("raventide-signal-v1:NC-SERIAL", ncBus);
        // Fire two back-to-back unsigned, nonce-less OFFERs
        ncInj.postMessage({
          roomId: "NC-SERIAL",
          kind: "OFFER",
          from: "a-nc-sender",
          to: "z-nc-polite",
          sdp: { type: "offer", sdp: "v=0\r\na=dup-1\r\n" }
        });
        ncInj.postMessage({
          roomId: "NC-SERIAL",
          kind: "OFFER",
          from: "a-nc-sender",
          to: "z-nc-polite",
          sdp: { type: "offer", sdp: "v=0\r\na=dup-1\r\n" }
        });
        await new Promise((r) => setTimeout(r, 60));
        await flushAsync(12);

        expect(ncErrors).toEqual([]);
        expect(maxConcurrent).toBe(1);
        expect(ncPcs.length).toBe(1);
        expect(ncPcs[0]!.answersCreated).toBe(1);

        ncInj.close();
        ncB.disconnect();
      } finally {
        vi.unstubAllGlobals();
      }
    } finally {
      nodeProcess?.off("unhandledRejection", onUnhandled);
    }
  });

  it("mpController only clears needsReconnectSync when snapshotApplied === true and resets queuedCommandCount on same-turn DESYNCED->PLANNING recovery with matching stateHash", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();
    const mapDef = getBuiltinMap("twin-fjords")!;

    const makeCtrl = () =>
      new MultiplayerController({
        allowPreferredPeerIdForTesting: true,
        createTransport: (opts) =>
          new WebRtcMeshTransport({
            ...opts,
            createPeerConnection: rtcNet.createPeerConnection,
            createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
          })
      });

    // Part A: Superseded/ignored SNAPSHOT_SYNC (snapshotApplied !== true) MUST NOT clear needsReconnectSync
    const ctrlA = makeCtrl();
    const ctrlB = makeCtrl();
    await ctrlA.joinRoom({ roomCode: "SNAP-APPLIED", playerName: "Alpha", preferredPeerId: "peer-a" });
    await ctrlB.joinRoom({ roomCode: "SNAP-APPLIED", playerName: "Bravo", preferredPeerId: "peer-b" });
    await flushAsync(16);

    ctrlA.startMatch(mapDef, 79301);
    await flushAsync(16);

    const aInternal = ctrlA as unknown as {
      session: {
        buildSnapshotSyncMessage: (targetPeerId: string) => unknown;
      };
    };
    const bInternal = ctrlB as unknown as {
      needsReconnectSync: boolean;
      reconnectRequestedPeers: Set<string>;
      session: {
        handleMessage: (from: string, msg: unknown) => {
          outbound: unknown[];
          snapshotApplied?: boolean;
        };
      };
      handlePeerDisconnected: (id: string) => void;
      handleIncomingMessage: (from: string, payload: unknown) => void;
    };

    const validSnapMsg = aInternal.session.buildSnapshotSyncMessage("peer-b");

    // Simulate reconnect pending on peer-b
    bInternal.handlePeerDisconnected("peer-a");
    bInternal.reconnectRequestedPeers.add("peer-a");
    expect(bInternal.needsReconnectSync).toBe(true);

    const origHandleMessage = bInternal.session.handleMessage.bind(bInternal.session);

    // 1. Session returns { outbound: [] } WITHOUT snapshotApplied: true (superseded/ignored)
    bInternal.session.handleMessage = () => ({ outbound: [] });
    bInternal.handleIncomingMessage("peer-a", validSnapMsg);
    expect(bInternal.needsReconnectSync).toBe(true);
    expect(bInternal.reconnectRequestedPeers.has("peer-a")).toBe(true);
    expect(ctrlB.getSnapshot().statusMessage).not.toMatch(/Snapshot synced/i);

    // 2. Session returns { outbound: [], snapshotApplied: true } -> clears needsReconnectSync & sets status
    bInternal.session.handleMessage = () => ({ outbound: [], snapshotApplied: true });
    bInternal.handleIncomingMessage("peer-a", validSnapMsg);
    expect(bInternal.needsReconnectSync).toBe(false);
    expect(bInternal.reconnectRequestedPeers.size).toBe(0);
    expect(ctrlB.getSnapshot().statusMessage).toMatch(/Snapshot synced/i);

    bInternal.session.handleMessage = origHandleMessage;
    ctrlA.dispose();
    ctrlB.dispose();

    // Part B: Same-turn DESYNCED -> PLANNING recovery with IDENTICAL stateHash resets queuedCommandCount to 0
    const bus2 = new FakeBroadcastBus();
    const rtcNet2 = new FakeRtcNetwork();
    const makeCtrl2 = () =>
      new MultiplayerController({
        allowPreferredPeerIdForTesting: true,
        createTransport: (opts) =>
          new WebRtcMeshTransport({
            ...opts,
            createPeerConnection: rtcNet2.createPeerConnection,
            createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus2)
          })
      });

    const pA = makeCtrl2();
    const pB = makeCtrl2();
    const pC = makeCtrl2();
    await pA.joinRoom({ roomCode: "DESYNC-SAMEHASH", playerName: "Alpha", preferredPeerId: "peer-a" });
    await pB.joinRoom({ roomCode: "DESYNC-SAMEHASH", playerName: "Bravo", preferredPeerId: "peer-b" });
    await pC.joinRoom({ roomCode: "DESYNC-SAMEHASH", playerName: "Charlie", preferredPeerId: "peer-c" });
    await flushAsync(16);

    pA.startMatch(mapDef, 79301);
    await flushAsync(16);

    // Advance cleanly Turn 1 -> Turn 2 so pA and pB have IDENTICAL Turn-2 stateHash,
    // then deliver a mismatched Turn 2 STATE_HASH_ACK from peer-c to put pB into DESYNCED!
    pA.commitTurn([]);
    pB.commitTurn([]);
    pC.commitTurn([]);
    await flushAsync(24);

    const bInternalSameHash = pB as unknown as {
      handleIncomingMessage: (from: string, payload: unknown) => void;
    };
    bInternalSameHash.handleIncomingMessage("peer-c", {
      protocolVersion: 3,
      roomId: "DESYNC-SAMEHASH",
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-c",
      stateHash: "f".repeat(64),
      chainHash: "e".repeat(64),
      slotsHash: "d".repeat(64)
    });

    expect(pA.getSnapshot().session!.turn).toBe(2);
    expect(pB.getSnapshot().session!.turn).toBe(2);
    expect(pB.getSnapshot().session!.phase).toBe("DESYNCED");
    expect(pB.getSnapshot().session!.stateHash).toBe(pA.getSnapshot().session!.stateHash);

    pB.setQueuedCommandCount(6);
    expect(pB.getSnapshot().queuedCommandCount).toBe(6);

    // Recover pB from pA on the SAME Turn 2 with the EXACT SAME stateHash -> queuedCommandCount MUST reset to 0!
    pB.requestReconnectSnapshot();
    await flushAsync(24);

    expect(pB.getSnapshot().session!.turn).toBe(2);
    expect(pB.getSnapshot().session!.phase).toBe("PLANNING");
    expect(pB.getSnapshot().session!.stateHash).toBe(pA.getSnapshot().session!.stateHash);
    expect(pB.getSnapshot().queuedCommandCount).toBe(0);

    pA.dispose();
    pB.dispose();
    pC.dispose();
  });

  it("revokes sessionNonce on non-BYE teardown (dc.onclose / ICE failed) and rotates local sessionNonce + preSignedByeEnvelope on grace expiry for clean auto-reconnect", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    let idA = await createSignedPeerIdentity("jarl");
    let idB = await createSignedPeerIdentity("jarl");
    if (idA.peerId > idB.peerId) {
      [idA, idB] = [idB, idA];
    }

    const observedSignals: Array<Record<string, unknown>> = [];
    const observer = new FakeBroadcastChannel("raventide-signal-v1:M9P7-REVOKE", bus);
    observer.onmessage = (ev: MessageEvent) => {
      if (ev.data && typeof ev.data === "object") {
        observedSignals.push(ev.data as Record<string, unknown>);
      }
    };

    const pcsA: FakeRTCPeerConnection[] = [];
    const pcsB: FakeRTCPeerConnection[] = [];
    const disconnectedOnB: string[] = [];

    const peerA = new WebRtcMeshTransport({
      roomId: "M9P7-REVOKE",
      identity: idA,
      createPeerConnection: (cfg) => {
        const pc = rtcNet.createPeerConnection(cfg);
        pcsA.push(pc);
        return pc;
      },
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    const peerB = new WebRtcMeshTransport({
      roomId: "M9P7-REVOKE",
      identity: idB,
      iceDisconnectGraceMs: 50,
      createPeerConnection: (cfg) => {
        const pc = rtcNet.createPeerConnection(cfg);
        pcsB.push(pc);
        return pc;
      },
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });

    await peerA.connect({});
    await peerB.connect({
      onPeerDisconnected: (id) => disconnectedOnB.push(id)
    });
    await flushAsync(20);
    expect(peerA.getConnectedPeers()).toEqual([idB.peerId]);
    expect(peerB.getConnectedPeers()).toEqual([idA.peerId]);

    const epoch1PresenceA = observedSignals.find(
      (s) => s.kind === "PRESENCE" && s.from === idA.peerId && typeof s.sessionNonce === "string"
    );
    const epoch1OfferA = observedSignals.find(
      (s) => s.kind === "OFFER" && s.from === idA.peerId && typeof s.sessionNonce === "string"
    );
    const epoch1AnswerB = observedSignals.find(
      (s) => s.kind === "ANSWER" && s.from === idB.peerId && typeof s.sessionNonce === "string"
    );
    expect(epoch1PresenceA).toBeTruthy();
    expect(epoch1OfferA).toBeTruthy();
    expect(epoch1AnswerB).toBeTruthy();
    const nonceA1 = epoch1PresenceA!.sessionNonce as string;
    const nonceB1 = epoch1AnswerB!.sessionNonce as string;

    const peerBInternal = peerB as unknown as {
      peers: Map<string, { pc: FakeRTCPeerConnection; sessionNonce: string | null }>;
      sessionNonce: string;
      preSignedByeEnvelope: Record<string, unknown> | null;
      isSessionNonceRevoked: (peerId: string, nonce: string) => boolean;
    };
    const peerAInternal = peerA as unknown as {
      peers: Map<string, { pc: FakeRTCPeerConnection; sessionNonce: string | null }>;
      sessionNonce: string;
      isSessionNonceRevoked: (peerId: string, nonce: string) => boolean;
    };

    // Part 1: Non-BYE dc.onclose on peerB revokes nonceA1 and blocks replayed PRESENCE/OFFER/ICE(nonceA1)
    const pcB1 = pcsB[0]!;
    pcB1.remoteChannel!.close();
    await flushAsync(12);
    expect(peerB.getConnectedPeers()).toEqual([]);
    expect(peerBInternal.isSessionNonceRevoked(idA.peerId, nonceA1)).toBe(true);
    expect(peerAInternal.isSessionNonceRevoked(idB.peerId, nonceB1)).toBe(true);

    const pcCountBeforeReplay = pcsB.length;
    const attacker = new FakeBroadcastChannel("raventide-signal-v1:M9P7-REVOKE", bus);
    attacker.postMessage(structuredClone(epoch1PresenceA));
    attacker.postMessage(structuredClone(epoch1OfferA));
    await flushAsync(12);
    expect(peerBInternal.peers.size).toBe(0);
    expect(pcsB.length).toBe(pcCountBeforeReplay);

    // Part 2: Non-BYE ICE failed on a fresh connection also revokes sessionNonce
    const bus2 = new FakeBroadcastBus();
    const rtcNet2 = new FakeRtcNetwork();
    const obs2: Array<Record<string, unknown>> = [];
    const obsCh2 = new FakeBroadcastChannel("raventide-signal-v1:M9P7-GRACE", bus2);
    obsCh2.onmessage = (ev: MessageEvent) => {
      if (ev.data && typeof ev.data === "object") {
        obs2.push(ev.data as Record<string, unknown>);
      }
    };
    const pcs2B: FakeRTCPeerConnection[] = [];
    const pcs2A: FakeRTCPeerConnection[] = [];
    const peerA2 = new WebRtcMeshTransport({
      roomId: "M9P7-GRACE",
      identity: idA,
      createPeerConnection: (cfg) => {
        const pc = rtcNet2.createPeerConnection(cfg);
        pcs2A.push(pc);
        return pc;
      },
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus2)
    });
    const peerB2 = new WebRtcMeshTransport({
      roomId: "M9P7-GRACE",
      identity: idB,
      iceDisconnectGraceMs: 50,
      createPeerConnection: (cfg) => {
        const pc = rtcNet2.createPeerConnection(cfg);
        pcs2B.push(pc);
        return pc;
      },
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus2)
    });
    await peerA2.connect({});
    await peerB2.connect({});
    await flushAsync(20);
    expect(peerA2.getConnectedPeers()).toEqual([idB.peerId]);
    expect(peerB2.getConnectedPeers()).toEqual([idA.peerId]);

    const peerB2Internal = peerB2 as unknown as {
      sessionNonce: string;
      preSignedByeEnvelope: Record<string, unknown> | null;
      isSessionNonceRevoked: (peerId: string, nonce: string) => boolean;
    };
    const preGraceNonceB = peerB2Internal.sessionNonce;
    const preGracePresenceA = obs2.find(
      (s) => s.kind === "PRESENCE" && s.from === idA.peerId && typeof s.sessionNonce === "string"
    );
    const preGraceNonceA = preGracePresenceA!.sessionNonce as string;

    // Trigger ICE disconnect -> grace expiry on peerB2
    const pc2B1 = pcs2B[0]!;
    pc2B1.iceConnectionState = "disconnected";
    pc2B1.oniceconnectionstatechange?.(new Event("iceconnectionstatechange"));
    await new Promise<void>((resolve) => setTimeout(resolve, 110));
    await flushAsync(24);

    // Grace expiry must have revoked preGraceNonceA, rotated peerB2's local sessionNonce + preSignedByeEnvelope,
    // and auto-reconnected cleanly with trickle ICE on BOTH peers!
    expect(peerB2Internal.isSessionNonceRevoked(idA.peerId, preGraceNonceA)).toBe(true);
    expect(peerB2Internal.sessionNonce).not.toBe(preGraceNonceB);
    expect(peerB2Internal.preSignedByeEnvelope?.sessionNonce).toBe(peerB2Internal.sessionNonce);
    expect(peerA2.getConnectedPeers()).toEqual([idB.peerId]);
    expect(peerB2.getConnectedPeers()).toEqual([idA.peerId]);

    // Verify trickle ICE candidates arrived on the reconnected PeerConnections
    const reconnectedPcA = pcs2A[pcs2A.length - 1]!;
    const reconnectedPcB = pcs2B[pcs2B.length - 1]!;
    expect(reconnectedPcA.addedIceCandidates.length).toBeGreaterThanOrEqual(1);
    expect(reconnectedPcB.addedIceCandidates.length).toBeGreaterThanOrEqual(1);

    // Trigger ICE failed on peerB2 -> revokes the epoch-2 nonce from peerA2
    const epoch2NonceA = (
      peerB2 as unknown as { peers: Map<string, { sessionNonce: string | null }> }
    ).peers.get(idA.peerId)!.sessionNonce!;
    reconnectedPcB.iceConnectionState = "failed";
    reconnectedPcB.oniceconnectionstatechange?.(new Event("iceconnectionstatechange"));
    await flushAsync(12);
    expect(peerB2Internal.isSessionNonceRevoked(idA.peerId, epoch2NonceA)).toBe(true);

    attacker.close();
    observer.close();
    obsCh2.close();
    peerA.disconnect();
    peerB.disconnect();
    peerA2.disconnect();
    peerB2.disconnect();
  });

  it("binds earlyIceCandidates to sessionNonce: BYE(nonce1) preserves Epoch-2 candidates & pinnedPeerKeys, BYE(nonce3) clears aborted candidates before Epoch 4", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    let idA = await createSignedPeerIdentity("jarl");
    let idB = await createSignedPeerIdentity("jarl");
    if (idA.peerId > idB.peerId) {
      [idA, idB] = [idB, idA];
    }

    const pcsB: FakeRTCPeerConnection[] = [];
    const peerB = new WebRtcMeshTransport({
      roomId: "EARLY-ICE-NONCE",
      identity: idB,
      createPeerConnection: (cfg) => {
        const pc = rtcNet.createPeerConnection(cfg);
        pcsB.push(pc);
        return pc;
      },
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await peerB.connect({});

    const peerBInternal = peerB as unknown as {
      pinnedPeerKeys: Map<string, unknown>;
      earlyIceCandidates: Map<
        string,
        Array<{ candidate: RTCIceCandidateInit; sessionNonce: string | null }>
      >;
      seenPeerSessionNonces: Map<string, Set<string>>;
    };

    const injector = new FakeBroadcastChannel("raventide-signal-v1:EARLY-ICE-NONCE", bus);

    // Seed Epoch-1 as seen (e.g., peerA1 was seen earlier, not yet revoked)
    const nonce1 = "1111111111111111";
    const nonce2 = "2222222222222222";
    const nonce3 = "3333333333333333";
    const nonce4 = "4444444444444444";
    peerBInternal.seenPeerSessionNonces.set(idA.peerId, new Set([nonce1]));

    // 1. Epoch-2 early ICE(nonce2) arrives and pins idA + buffers candidate bound to nonce2
    const ice2 = await signSignalEnvelope(idA, {
      roomId: "EARLY-ICE-NONCE",
      kind: "ICE",
      from: idA.peerId,
      to: idB.peerId,
      sessionNonce: nonce2,
      candidate: { candidate: "candidate:epoch2-cand 1 udp 1 127.0.0.1 6002 typ host", sdpMid: "0" }
    });
    injector.postMessage(ice2);
    await flushAsync(12);
    expect(peerBInternal.pinnedPeerKeys.has(idA.peerId)).toBe(true);
    expect(peerBInternal.earlyIceCandidates.get(idA.peerId)).toHaveLength(1);
    expect(peerBInternal.earlyIceCandidates.get(idA.peerId)![0]!.sessionNonce).toBe(nonce2);

    // 2. Late BYE(nonce1) arrives -> MUST NOT wipe Epoch-2 earlyIceCandidates(nonce2) or pinnedPeerKeys!
    const bye1 = await signSignalEnvelope(idA, {
      roomId: "EARLY-ICE-NONCE",
      kind: "BYE",
      from: idA.peerId,
      sessionNonce: nonce1
    });
    injector.postMessage(bye1);
    await flushAsync(12);
    expect(peerBInternal.pinnedPeerKeys.has(idA.peerId)).toBe(true);
    expect(peerBInternal.earlyIceCandidates.get(idA.peerId)).toHaveLength(1);
    expect(peerBInternal.earlyIceCandidates.get(idA.peerId)![0]!.sessionNonce).toBe(nonce2);

    // 3. Aborted Epoch-3 early ICE(nonce3) arrives alongside nonce2, then BYE(nonce3) clears ONLY nonce3
    const ice3 = await signSignalEnvelope(idA, {
      roomId: "EARLY-ICE-NONCE",
      kind: "ICE",
      from: idA.peerId,
      to: idB.peerId,
      sessionNonce: nonce3,
      candidate: { candidate: "candidate:epoch3-aborted 1 udp 1 127.0.0.1 6003 typ host", sdpMid: "0" }
    });
    injector.postMessage(ice3);
    await flushAsync(12);
    expect(peerBInternal.earlyIceCandidates.get(idA.peerId)).toHaveLength(2);

    const bye3 = await signSignalEnvelope(idA, {
      roomId: "EARLY-ICE-NONCE",
      kind: "BYE",
      from: idA.peerId,
      sessionNonce: nonce3
    });
    injector.postMessage(bye3);
    await flushAsync(12);
    // nonce3 removed, nonce2 preserved, pinnedPeerKeys preserved
    expect(peerBInternal.earlyIceCandidates.get(idA.peerId)).toHaveLength(1);
    expect(peerBInternal.earlyIceCandidates.get(idA.peerId)![0]!.sessionNonce).toBe(nonce2);
    expect(peerBInternal.pinnedPeerKeys.has(idA.peerId)).toBe(true);

    // 4. Epoch-4 OFFER(nonce4) arrives while nonce2 is still buffered -> registerPeerEntry MUST drop mismatched nonce2!
    const ice4 = await signSignalEnvelope(idA, {
      roomId: "EARLY-ICE-NONCE",
      kind: "ICE",
      from: idA.peerId,
      to: idB.peerId,
      sessionNonce: nonce4,
      candidate: { candidate: "candidate:epoch4-valid 1 udp 1 127.0.0.1 6004 typ host", sdpMid: "0" }
    });
    injector.postMessage(ice4);
    await flushAsync(12);
    expect(peerBInternal.earlyIceCandidates.get(idA.peerId)).toHaveLength(2);

    const offer4 = await signSignalEnvelope(idA, {
      roomId: "EARLY-ICE-NONCE",
      kind: "OFFER",
      from: idA.peerId,
      to: idB.peerId,
      sessionNonce: nonce4,
      sdp: { type: "offer", sdp: "v=0\r\na=fake-epoch4\r\n" }
    });
    injector.postMessage(offer4);
    await flushAsync(16);

    const pc4 = pcsB[pcsB.length - 1]!;
    expect(pc4.addedIceCandidates.map((c) => c.candidate)).toEqual([
      "candidate:epoch4-valid 1 udp 1 127.0.0.1 6004 typ host"
    ]);

    // 5. Clean up Epoch-4, test solo aborted Epoch-5 ICE(nonce5) + BYE(nonce5) clears both queue AND pinnedPeerKeys
    const bye4 = await signSignalEnvelope(idA, {
      roomId: "EARLY-ICE-NONCE",
      kind: "BYE",
      from: idA.peerId,
      sessionNonce: nonce4
    });
    injector.postMessage(bye4);
    await flushAsync(12);

    const nonce5 = "5555555555555555";
    const ice5 = await signSignalEnvelope(idA, {
      roomId: "EARLY-ICE-NONCE",
      kind: "ICE",
      from: idA.peerId,
      to: idB.peerId,
      sessionNonce: nonce5,
      candidate: { candidate: "candidate:epoch5-aborted 1 udp 1 127.0.0.1 6005 typ host", sdpMid: "0" }
    });
    injector.postMessage(ice5);
    await flushAsync(12);
    expect(peerBInternal.earlyIceCandidates.get(idA.peerId)).toHaveLength(1);
    expect(peerBInternal.pinnedPeerKeys.has(idA.peerId)).toBe(true);

    const bye5 = await signSignalEnvelope(idA, {
      roomId: "EARLY-ICE-NONCE",
      kind: "BYE",
      from: idA.peerId,
      sessionNonce: nonce5
    });
    injector.postMessage(bye5);
    await flushAsync(12);
    expect(peerBInternal.earlyIceCandidates.has(idA.peerId)).toBe(false);
    expect(peerBInternal.pinnedPeerKeys.has(idA.peerId)).toBe(false);

    injector.close();
    peerB.disconnect();
  });

  it("rejects replayed or BYE-revoked signed Manual SDP offer and answer tokens without tearing down an existing PeerEntry", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();
    const idA = await createSignedPeerIdentity("jarl");
    const idB = await createSignedPeerIdentity("jarl");

    const disconnectedOnB: string[] = [];
    const disconnectedOnA: string[] = [];

    const peerA1 = new WebRtcMeshTransport({
      roomId: "MAN-REPLAY",
      identity: idA,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    const peerB = new WebRtcMeshTransport({
      roomId: "MAN-REPLAY",
      identity: idB,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });

    await peerA1.connect({ onPeerDisconnected: (id) => disconnectedOnA.push(id) });
    await peerB.connect({ onPeerDisconnected: (id) => disconnectedOnB.push(id) });
    await flushAsync(20);
    expect(peerB.getConnectedPeers()).toEqual([idA.peerId]);

    // Disconnect peerA1 via signaling BYE, but first mint a signed manual offer with peerA1's Epoch-1 sessionNonce
    const revokedOffer = await peerA1.createManualOffer();
    peerA1.disconnect();
    await flushAsync(16);
    expect(peerB.getConnectedPeers()).toEqual([]);
    disconnectedOnB.length = 0;

    // Epoch 2: peerA2 connects via fresh Manual SDP (offline)
    const peerA2 = new WebRtcMeshTransport({
      roomId: "MAN-REPLAY",
      identity: idA,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: null
    });
    await peerA2.connect({});
    const liveOffer = await peerA2.createManualOffer();
    const liveAnswer = await peerB.acceptManualOffer(liveOffer.token);
    await peerA2.acceptManualAnswer(liveAnswer.token);
    await flushAsync(16);
    expect(peerB.getConnectedPeers()).toEqual([idA.peerId]);
    expect(peerA2.getConnectedPeers()).toEqual([idB.peerId]);

    // 1. Replaying the already-used liveOffer.token MUST be rejected (seen sessionNonce) without tearing down live PeerEntry
    await expect(peerB.acceptManualOffer(liveOffer.token)).rejects.toThrow(/used|revoked|nonce/i);
    expect(disconnectedOnB).toEqual([]);
    expect(peerB.getConnectedPeers()).toEqual([idA.peerId]);

    // 2. Feeding BYE-revoked Epoch-1 revokedOffer.token MUST be rejected without tearing down live PeerEntry
    await expect(peerB.acceptManualOffer(revokedOffer.token)).rejects.toThrow(/revoked|used|nonce/i);
    expect(disconnectedOnB).toEqual([]);
    expect(peerB.getConnectedPeers()).toEqual([idA.peerId]);

    // 3. Test BYE-revoked Manual SDP answer token rejected in acceptManualAnswer without tearing down existing PeerEntry
    const peerA3 = new WebRtcMeshTransport({
      roomId: "MAN-REPLAY-ANS",
      identity: idA,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    const peerB1 = new WebRtcMeshTransport({
      roomId: "MAN-REPLAY-ANS",
      identity: idB,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: null
    });
    const disconnectedOnA3: string[] = [];
    await peerA3.connect({ onPeerDisconnected: (id) => disconnectedOnA3.push(id) });
    await peerB1.connect({});

    // Create a pending manual offer on peerA3, have peerB1 sign an answer (with peerB1's fresh manual nonce)
    const pendingOffer = await peerA3.createManualOffer();
    const revokedAnswer = await peerB1.acceptManualOffer(pendingOffer.token);
    const peerB1Nonce = (
      JSON.parse(globalThis.atob(revokedAnswer.token)) as { sessionNonce: string }
    ).sessionNonce;
    peerB1.disconnect();

    // Epoch 2: peerB2 connects live to peerA3 via signaling
    const peerB2 = new WebRtcMeshTransport({
      roomId: "MAN-REPLAY-ANS",
      identity: idB,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await peerB2.connect({});
    await flushAsync(20);
    expect(peerA3.getConnectedPeers()).toEqual([idB.peerId]);

    // Deliver peerB1's signed BYE(peerB1Nonce) to peerA3 -> revokes peerB1Nonce WITHOUT dropping live peerB2
    const ansInjector = new FakeBroadcastChannel("raventide-signal-v1:MAN-REPLAY-ANS", bus);
    const peerB1Bye = await signSignalEnvelope(idB, {
      roomId: "MAN-REPLAY-ANS",
      kind: "BYE",
      from: idB.peerId,
      sessionNonce: peerB1Nonce
    });
    ansInjector.postMessage(peerB1Bye);
    await flushAsync(12);
    expect(disconnectedOnA3).toEqual([]);
    expect(peerA3.getConnectedPeers()).toEqual([idB.peerId]);

    // Feeding BYE-revoked revokedAnswer.token to peerA3 MUST reject without tearing down live peerB2!
    await expect(peerA3.acceptManualAnswer(revokedAnswer.token)).rejects.toThrow(/revoked|nonce/i);
    expect(disconnectedOnA3).toEqual([]);
    expect(peerA3.getConnectedPeers()).toEqual([idB.peerId]);

    ansInjector.close();

    peerA2.disconnect();
    peerB.disconnect();
    peerA3.disconnect();
    peerB2.disconnect();
  });

  it("mpController uses markRemotePeerConnected, re-broadcasts RECONNECT_REQUEST on coordinator migration during resync, and auto-resyncs on majority STATE_HASH_ACK ahead (not STALE_TURN)", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();
    const mapDef = getBuiltinMap("twin-fjords")!;

    const makeCtrl = () =>
      new MultiplayerController({
        allowPreferredPeerIdForTesting: true,
        createTransport: (opts) =>
          new WebRtcMeshTransport({
            ...opts,
            createPeerConnection: rtcNet.createPeerConnection,
            createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
          })
      });

    // Part A: markRemotePeerConnected used instead of handlePeerReconnected, AND coordinator migration while needsReconnectSync === true
    const ctrlA = makeCtrl();
    const ctrlB = makeCtrl();
    const ctrlC = makeCtrl();
    await ctrlA.joinRoom({ roomCode: "MP-RESYNC-MIG", playerName: "Alpha", preferredPeerId: "peer-a" });
    await ctrlB.joinRoom({ roomCode: "MP-RESYNC-MIG", playerName: "Bravo", preferredPeerId: "peer-b" });
    await ctrlC.joinRoom({ roomCode: "MP-RESYNC-MIG", playerName: "Charlie", preferredPeerId: "peer-c" });
    await flushAsync(20);

    ctrlA.startMatch(mapDef, 79301);
    await flushAsync(20);
    expect(ctrlC.getSnapshot().coordinatorPeerId).toBe("peer-a");

    const cInternal = ctrlC as unknown as {
      needsReconnectSync: boolean;
      reconnectRequestedPeers: Set<string>;
      session: {
        handlePeerReconnected: (id: string) => unknown;
        markRemotePeerConnected: (id: string) => unknown;
        handlePeerDisconnected: (id: string) => unknown;
      };
      transport: {
        broadcast: (payload: unknown) => number;
        getConnectedPeers: () => readonly string[];
      };
      handlePeerConnected: (id: string) => void;
      handlePeerDisconnected: (id: string) => void;
    };

    const handlePeerReconnSpy = vi.spyOn(cInternal.session, "handlePeerReconnected");
    const markRemoteConnSpy = vi.spyOn(cInternal.session, "markRemotePeerConnected");

    // Mark peer-b temporarily DISCONNECTED in session, then trigger handlePeerConnected("peer-b")
    cInternal.session.handlePeerDisconnected("peer-b");
    cInternal.handlePeerConnected("peer-b");
    expect(handlePeerReconnSpy).not.toHaveBeenCalled();
    expect(markRemoteConnSpy).toHaveBeenCalledWith("peer-b");

    // Also verify requestReconnectSnapshot uses markRemotePeerConnected, not handlePeerReconnected
    markRemoteConnSpy.mockClear();
    cInternal.session.handlePeerDisconnected("peer-b");
    ctrlC.requestReconnectSnapshot();
    expect(handlePeerReconnSpy).not.toHaveBeenCalled();
    expect(markRemoteConnSpy).toHaveBeenCalledWith("peer-b");
    await flushAsync(20);

    // Now simulate ctrlC waiting for reconnect sync from peer-a when peer-a disconnects -> coordinator migrates to peer-b
    cInternal.needsReconnectSync = true;
    cInternal.reconnectRequestedPeers.add("peer-a");
    cInternal.reconnectRequestedPeers.add("peer-b");

    const broadcastsOnC: unknown[] = [];
    const origBroadcast = cInternal.transport.broadcast.bind(cInternal.transport);
    cInternal.transport.broadcast = (payload: unknown) => {
      broadcastsOnC.push(payload);
      return origBroadcast(payload);
    };

    // Disconnect peer-a from the room -> coordinator migrates from peer-a to peer-b
    ctrlA.leaveRoom();
    await flushAsync(24);

    // ctrlC MUST have immediately re-broadcast RECONNECT_REQUEST targeting the newly elected coordinator peer-b,
    // and peer-b must have responded with SNAPSHOT_SYNC clearing needsReconnectSync!
    const reconnRequests = broadcastsOnC.filter(
      (m) => typeof m === "object" && m !== null && (m as { type?: string }).type === "RECONNECT_REQUEST"
    );
    expect(reconnRequests.length).toBeGreaterThanOrEqual(1);
    expect(ctrlC.getSnapshot().coordinatorPeerId).toBe("peer-b");
    expect(cInternal.needsReconnectSync).toBe(false);

    ctrlA.dispose();
    ctrlB.dispose();
    ctrlC.dispose();

    // Part B: Partial-mesh partition -> STALE_TURN with turn > localTurn + 1 auto-triggers RECONNECT_REQUEST once (no loop)
    const bus2 = new FakeBroadcastBus();
    const rtcNet2 = new FakeRtcNetwork();
    const makeCtrl2 = () =>
      new MultiplayerController({
        allowPreferredPeerIdForTesting: true,
        createTransport: (opts) =>
          new WebRtcMeshTransport({
            ...opts,
            createPeerConnection: rtcNet2.createPeerConnection,
            createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus2)
          })
      });

    const pA = makeCtrl2();
    const pB = makeCtrl2();
    const pC = makeCtrl2();
    await pA.joinRoom({ roomCode: "MP-PARTIAL-LAG", playerName: "Alpha", preferredPeerId: "peer-a" });
    await pB.joinRoom({ roomCode: "MP-PARTIAL-LAG", playerName: "Bravo", preferredPeerId: "peer-b" });
    await pC.joinRoom({ roomCode: "MP-PARTIAL-LAG", playerName: "Charlie", preferredPeerId: "peer-c" });
    await flushAsync(20);

    pA.startMatch(mapDef, 79301);
    await flushAsync(20);
    expect(pC.getSnapshot().session!.turn).toBe(1);

    const pCInternal = pC as unknown as {
      needsReconnectSync: boolean;
      transport: {
        broadcast: (payload: unknown) => number;
      };
      handleIncomingMessage: (from: string, payload: unknown) => void;
    };

    const pCBroadcasts: unknown[] = [];
    pCInternal.transport.broadcast = (payload: unknown) => {
      pCBroadcasts.push(payload);
      return 1; // Intercept without delivering to avoid immediate snapshot clearing while testing loop guard
    };

    const peerASlot = pC.getSnapshot().session!.slots.find((s) => s.peerId === "peer-a")!;
    const peerBSlot = pC.getSnapshot().session!.slots.find((s) => s.peerId === "peer-b")!;
    // TURN_COMMIT STALE_TURN spam MUST NOT trigger auto-resync even from both remote peers!
    pCInternal.handleIncomingMessage("peer-a", {
      protocolVersion: 3,
      roomId: "MP-PARTIAL-LAG",
      type: "TURN_COMMIT",
      turn: 3,
      peerId: "peer-a",
      factionId: peerASlot.factionId,
      commitHash: "a".repeat(64)
    });
    pCInternal.handleIncomingMessage("peer-b", {
      protocolVersion: 3,
      roomId: "MP-PARTIAL-LAG",
      type: "TURN_COMMIT",
      turn: 3,
      peerId: "peer-b",
      factionId: peerBSlot.factionId,
      commitHash: "b".repeat(64)
    });
    expect(pCInternal.needsReconnectSync).toBe(false);
    expect(pCBroadcasts).toHaveLength(0);

    // Single minority peer (1 of 2 remote humans) attesting Turn 3 via STATE_HASH_ACK MUST NOT trigger auto-resync!
    const aheadStateHash = "3".repeat(64);
    const aheadChainHash = "4".repeat(64);
    const aheadSlotsHash = "5".repeat(64);
    pCInternal.handleIncomingMessage("peer-a", {
      protocolVersion: 3,
      roomId: "MP-PARTIAL-LAG",
      type: "STATE_HASH_ACK",
      turn: 3,
      peerId: "peer-a",
      stateHash: aheadStateHash,
      chainHash: aheadChainHash,
      slotsHash: aheadSlotsHash
    });
    expect(pCInternal.needsReconnectSync).toBe(false);
    expect(pCBroadcasts).toHaveLength(0);

    // Second remote human (2 of 2 = strict majority) attesting exact same (turn, stateHash, chainHash, slotsHash) -> MUST auto-trigger RECONNECT_REQUEST once!
    pCInternal.handleIncomingMessage("peer-b", {
      protocolVersion: 3,
      roomId: "MP-PARTIAL-LAG",
      type: "STATE_HASH_ACK",
      turn: 3,
      peerId: "peer-b",
      stateHash: aheadStateHash,
      chainHash: aheadChainHash,
      slotsHash: aheadSlotsHash
    });
    expect(pCInternal.needsReconnectSync).toBe(true);
    const reconnAfterFirst = pCBroadcasts.filter(
      (m) => typeof m === "object" && m !== null && (m as { type?: string }).type === "RECONNECT_REQUEST"
    );
    expect(reconnAfterFirst).toHaveLength(1);

    // Second message for the SAME ahead turn 3 MUST NOT trigger a duplicate RECONNECT_REQUEST loop!
    pCInternal.handleIncomingMessage("peer-a", {
      protocolVersion: 3,
      roomId: "MP-PARTIAL-LAG",
      type: "STATE_HASH_ACK",
      turn: 3,
      peerId: "peer-a",
      stateHash: aheadStateHash,
      chainHash: aheadChainHash,
      slotsHash: aheadSlotsHash
    });
    const reconnAfterSecond = pCBroadcasts.filter(
      (m) => typeof m === "object" && m !== null && (m as { type?: string }).type === "RECONNECT_REQUEST"
    );
    expect(reconnAfterSecond).toHaveLength(1);

    pA.dispose();
    pB.dispose();
    pC.dispose();
  });

  it("Carbon Pass 8 MAJOR #2 + NECESSARY #2/#3: rotates local sessionNonce on non-grace teardown (dc.onclose / ICE failed / handshakeTimeout), uses fresh per-handshake Manual SDP nonces, and rejects already-seen nonce in acceptManualAnswer", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    let idA = await createSignedPeerIdentity("jarl");
    let idB = await createSignedPeerIdentity("jarl");
    if (idA.peerId > idB.peerId) {
      [idA, idB] = [idB, idA];
    }

    const pcsA: FakeRTCPeerConnection[] = [];
    const pcsB: FakeRTCPeerConnection[] = [];
    const peerA = new WebRtcMeshTransport({
      roomId: "P8-ROTATE",
      identity: idA,
      handshakeTimeoutMs: 60,
      createPeerConnection: (cfg) => {
        const pc = rtcNet.createPeerConnection(cfg);
        pcsA.push(pc);
        return pc;
      },
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    const peerB = new WebRtcMeshTransport({
      roomId: "P8-ROTATE",
      identity: idB,
      handshakeTimeoutMs: 60,
      createPeerConnection: (cfg) => {
        const pc = rtcNet.createPeerConnection(cfg);
        pcsB.push(pc);
        return pc;
      },
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });

    await peerA.connect({});
    await peerB.connect({});
    await flushAsync(20);
    expect(peerA.getConnectedPeers()).toEqual([idB.peerId]);
    expect(peerB.getConnectedPeers()).toEqual([idA.peerId]);

    const peerAInternal = peerA as unknown as {
      sessionNonce: string;
      preSignedByeEnvelope: { sessionNonce?: string } | null;
      sendPresence: () => void;
      peers: Map<string, { localSessionNonce: string; preSignedBye: { sessionNonce?: string } | null }>;
      pendingManualOffers: Map<string, { localSessionNonce: string; preSignedBye: { sessionNonce?: string } | null }>;
    };
    const peerBInternal = peerB as unknown as {
      sessionNonce: string;
      preSignedByeEnvelope: { sessionNonce?: string } | null;
      sendPresence: () => void;
      peers: Map<string, { localSessionNonce: string; preSignedBye: { sessionNonce?: string } | null }>;
    };

    const nonceA1 = peerAInternal.sessionNonce;
    const nonceB1 = peerBInternal.sessionNonce;

    // 1. Non-grace dc.onclose MUST rotate local sessionNonce + preSignedByeEnvelope on BOTH peers so relay reconnect succeeds without mutual lockout
    pcsB[0]!.remoteChannel!.close();
    await flushAsync(16);
    expect(peerA.getConnectedPeers()).toEqual([]);
    expect(peerB.getConnectedPeers()).toEqual([]);
    expect(peerAInternal.sessionNonce).not.toBe(nonceA1);
    expect(peerBInternal.sessionNonce).not.toBe(nonceB1);
    expect(peerAInternal.preSignedByeEnvelope?.sessionNonce).toBe(peerAInternal.sessionNonce);
    expect(peerBInternal.preSignedByeEnvelope?.sessionNonce).toBe(peerBInternal.sessionNonce);

    // Relay reconnect via PRESENCE MUST succeed cleanly (no mutual lockout!)
    peerBInternal.sendPresence();
    await flushAsync(24);
    expect(peerA.getConnectedPeers()).toEqual([idB.peerId]);
    expect(peerB.getConnectedPeers()).toEqual([idA.peerId]);

    // 2. Non-grace ICE failed MUST also rotate local sessionNonce + preSignedByeEnvelope so relay reconnect succeeds cleanly
    const nonceA2 = peerAInternal.sessionNonce;
    const nonceB2 = peerBInternal.sessionNonce;
    const pcA2 = pcsA[pcsA.length - 1]!;
    const pcB2 = pcsB[pcsB.length - 1]!;
    pcA2.iceConnectionState = "failed";
    pcA2.oniceconnectionstatechange?.(new Event("iceconnectionstatechange"));
    pcB2.iceConnectionState = "failed";
    pcB2.oniceconnectionstatechange?.(new Event("iceconnectionstatechange"));
    await flushAsync(16);
    expect(peerAInternal.sessionNonce).not.toBe(nonceA2);
    expect(peerBInternal.sessionNonce).not.toBe(nonceB2);
    expect(peerAInternal.preSignedByeEnvelope?.sessionNonce).toBe(peerAInternal.sessionNonce);
    expect(peerBInternal.preSignedByeEnvelope?.sessionNonce).toBe(peerBInternal.sessionNonce);

    peerAInternal.sendPresence();
    await flushAsync(24);
    expect(peerA.getConnectedPeers()).toEqual([idB.peerId]);
    expect(peerB.getConnectedPeers()).toEqual([idA.peerId]);

    // 3. Handshake timeout MUST also rotate local sessionNonce + preSignedByeEnvelope
    const isolatedNet = new FakeRtcNetwork();
    const peerTimeout = new WebRtcMeshTransport({
      roomId: "P8-HS-TIMEOUT",
      identity: idA,
      handshakeTimeoutMs: 40,
      createPeerConnection: isolatedNet.createPeerConnection,
      createBroadcastChannel: null
    });
    await peerTimeout.connect({});
    const peerTimeoutInternal = peerTimeout as unknown as {
      sessionNonce: string;
      preSignedByeEnvelope: { sessionNonce?: string } | null;
      handleOffer: (from: string, sdp: RTCSessionDescriptionInit, nonce: string) => Promise<void>;
    };
    const nonceBeforeTimeout = peerTimeoutInternal.sessionNonce;
    await peerTimeoutInternal.handleOffer(
      idB.peerId,
      { type: "offer", sdp: "v=0\r\na=stalled-hs\r\n" },
      "aaaaaaaaaaaaaaaa"
    );
    await new Promise<void>((resolve) => setTimeout(resolve, 90));
    await flushAsync(12);
    expect(peerTimeoutInternal.sessionNonce).not.toBe(nonceBeforeTimeout);
    expect(peerTimeoutInternal.preSignedByeEnvelope?.sessionNonce).toBe(
      peerTimeoutInternal.sessionNonce
    );
    peerTimeout.disconnect();

    // 4. Manual SDP createManualOffer & acceptManualOffer MUST generate fresh per-handshake nonces (never reusing room sessionNonce)
    const offer1 = await peerA.createManualOffer();
    const offer2 = await peerA.createManualOffer();
    const decodedOffer1 = JSON.parse(globalThis.atob(offer1.token)) as {
      sessionNonce: string;
      offerId: string;
    };
    const decodedOffer2 = JSON.parse(globalThis.atob(offer2.token)) as {
      sessionNonce: string;
      offerId: string;
    };
    expect(decodedOffer1.sessionNonce).not.toBe(peerAInternal.sessionNonce);
    expect(decodedOffer2.sessionNonce).not.toBe(peerAInternal.sessionNonce);
    expect(decodedOffer1.sessionNonce).not.toBe(decodedOffer2.sessionNonce);

    const pending1 = peerAInternal.pendingManualOffers.get(decodedOffer1.offerId)!;
    expect(pending1.localSessionNonce).toBe(decodedOffer1.sessionNonce);
    expect(pending1.preSignedBye?.sessionNonce).toBe(decodedOffer1.sessionNonce);

    const answer1 = await peerB.acceptManualOffer(offer1.token);
    const decodedAnswer1 = JSON.parse(globalThis.atob(answer1.token)) as {
      sessionNonce: string;
    };
    expect(decodedAnswer1.sessionNonce).not.toBe(peerBInternal.sessionNonce);
    expect(peerBInternal.peers.get(idA.peerId)?.localSessionNonce).toBe(decodedAnswer1.sessionNonce);
    expect(peerBInternal.peers.get(idA.peerId)?.preSignedBye?.sessionNonce).toBe(
      decodedAnswer1.sessionNonce
    );

    await peerA.acceptManualAnswer(answer1.token);
    await flushAsync(16);
    expect(peerA.getConnectedPeers()).toEqual([idB.peerId]);
    expect(peerB.getConnectedPeers()).toEqual([idA.peerId]);
    expect(peerAInternal.peers.get(idB.peerId)?.localSessionNonce).toBe(decodedOffer1.sessionNonce);
    expect(peerAInternal.peers.get(idB.peerId)?.preSignedBye?.sessionNonce).toBe(
      decodedOffer1.sessionNonce
    );

    // 5. acceptManualAnswer MUST reject an already-seen sessionNonce (hasSeenSessionNonce) BEFORE tearing down live previousPeer
    const disconnectedOnA: string[] = [];
    const peerALive = new WebRtcMeshTransport({
      roomId: "P8-SEEN-ANS",
      identity: idA,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: null
    });
    const peerBLive = new WebRtcMeshTransport({
      roomId: "P8-SEEN-ANS",
      identity: idB,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: null
    });
    await peerALive.connect({ onPeerDisconnected: (id) => disconnectedOnA.push(id) });
    await peerBLive.connect({});

    const firstOffer = await peerALive.createManualOffer();
    const firstAnswer = await peerBLive.acceptManualOffer(firstOffer.token);
    const seenAnswerNonce = (
      JSON.parse(globalThis.atob(firstAnswer.token)) as { sessionNonce: string }
    ).sessionNonce;
    await peerALive.acceptManualAnswer(firstAnswer.token);
    await flushAsync(16);
    expect(peerALive.getConnectedPeers()).toEqual([idB.peerId]);

    // Craft a newly signed answer for a new pending offer on peerALive, reusing seenAnswerNonce (seen but NOT revoked)
    const secondOffer = await peerALive.createManualOffer();
    const secondOfferId = (
      JSON.parse(globalThis.atob(secondOffer.token)) as { offerId: string }
    ).offerId;
    const replayedSeenAnswerToken = await signManualSdpToken(idB, {
      v: 1,
      kind: "answer",
      roomId: "P8-SEEN-ANS",
      from: idB.peerId,
      to: idA.peerId,
      offerId: secondOfferId,
      sessionNonce: seenAnswerNonce,
      sdp: { type: "answer", sdp: "v=0\r\na=replayed-seen\r\n" }
    });
    await expect(peerALive.acceptManualAnswer(replayedSeenAnswerToken)).rejects.toThrow(
      /used|seen|revoked|nonce/i
    );
    expect(disconnectedOnA).toEqual([]);
    expect(peerALive.getConnectedPeers()).toEqual([idB.peerId]);

    peerALive.disconnect();
    peerBLive.disconnect();
    peerA.disconnect();
    peerB.disconnect();
  });

  it("Carbon Pass 8 MAJOR #2: in a 3-peer mesh {A, B, C}, Peer C disconnecting and rotating Peer A's room nonce preserves Peer A's per-peer preSignedBye(N_A1) for Peer B", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    const ids = [
      await createSignedPeerIdentity("jarl"),
      await createSignedPeerIdentity("jarl"),
      await createSignedPeerIdentity("jarl")
    ].sort((x, y) => (x.peerId < y.peerId ? -1 : 1));
    const [idA, idB, idC] = ids as [
      Awaited<ReturnType<typeof createSignedPeerIdentity>>,
      Awaited<ReturnType<typeof createSignedPeerIdentity>>,
      Awaited<ReturnType<typeof createSignedPeerIdentity>>
    ];

    const disconnectedOnB: string[] = [];
    const disconnectedOnC: string[] = [];
    const pcsC: FakeRTCPeerConnection[] = [];

    const peerA = new WebRtcMeshTransport({
      roomId: "P8-3PEER-BYE",
      identity: idA,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    const peerB = new WebRtcMeshTransport({
      roomId: "P8-3PEER-BYE",
      identity: idB,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    const peerC = new WebRtcMeshTransport({
      roomId: "P8-3PEER-BYE",
      identity: idC,
      createPeerConnection: (cfg) => {
        const pc = rtcNet.createPeerConnection(cfg);
        pcsC.push(pc);
        return pc;
      },
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });

    await peerA.connect({});
    await peerB.connect({ onPeerDisconnected: (id) => disconnectedOnB.push(id) });
    await peerC.connect({ onPeerDisconnected: (id) => disconnectedOnC.push(id) });
    await flushAsync(24);
    expect(peerA.getConnectedPeers().slice().sort()).toEqual([idB.peerId, idC.peerId].sort());
    expect(peerB.getConnectedPeers().slice().sort()).toEqual([idA.peerId, idC.peerId].sort());
    expect(peerC.getConnectedPeers().slice().sort()).toEqual([idA.peerId, idB.peerId].sort());

    const peerAInternal = peerA as unknown as {
      sessionNonce: string;
      preSignedByeEnvelope: { sessionNonce?: string } | null;
      peers: Map<
        string,
        {
          localSessionNonce: string;
          preSignedBye: { sessionNonce?: string } | null;
          dc: FakeRTCDataChannel | null;
        }
      >;
    };
    const peerCInternal = peerC as unknown as {
      peers: Map<string, { dc: FakeRTCDataChannel | null }>;
      sendPresence: () => void;
    };

    const nonceA1 = peerAInternal.sessionNonce;
    expect(peerAInternal.peers.get(idB.peerId)?.localSessionNonce).toBe(nonceA1);
    expect(peerAInternal.peers.get(idB.peerId)?.preSignedBye?.sessionNonce).toBe(nonceA1);

    // Peer C drops non-gracefully -> Peer A rotates room-level sessionNonce to N_A2
    peerCInternal.peers.get(idA.peerId)!.dc!.close();
    await flushAsync(16);
    const nonceA2 = peerAInternal.sessionNonce;
    expect(nonceA2).not.toBe(nonceA1);
    expect(peerAInternal.preSignedByeEnvelope?.sessionNonce).toBe(nonceA2);

    // Peer B's per-peer localSessionNonce and preSignedBye MUST STILL be N_A1!
    expect(peerAInternal.peers.get(idB.peerId)?.localSessionNonce).toBe(nonceA1);
    expect(peerAInternal.peers.get(idB.peerId)?.preSignedBye?.sessionNonce).toBe(nonceA1);

    // Peer C reconnects to Peer A under N_A2
    peerCInternal.sendPresence();
    await flushAsync(24);
    expect(peerA.getConnectedPeers().slice().sort()).toEqual([idB.peerId, idC.peerId].sort());
    expect(peerAInternal.peers.get(idC.peerId)?.localSessionNonce).toBe(nonceA2);
    expect(peerAInternal.peers.get(idC.peerId)?.preSignedBye?.sessionNonce).toBe(nonceA2);

    // Sever in-band DC link from A->B and A->C so ONLY signaling preSignedBye envelopes can notify B and C (simulating pagehide/beforeunload after DC drop)
    peerAInternal.peers.get(idB.peerId)!.dc!.peerChannel = null;
    peerAInternal.peers.get(idC.peerId)!.dc!.peerChannel = null;
    disconnectedOnB.length = 0;
    disconnectedOnC.length = 0;

    // Peer A disconnects -> MUST transmit BOTH peerB.preSignedBye(N_A1) and peerC.preSignedBye(N_A2)
    peerA.disconnect();
    await flushAsync(20);

    expect(disconnectedOnB).toContain(idA.peerId);
    expect(disconnectedOnC).toContain(idA.peerId);
    expect(peerB.getConnectedPeers()).toEqual([idC.peerId]);
    expect(peerC.getConnectedPeers()).toEqual([idB.peerId]);

    peerB.disconnect();
    peerC.disconnect();
  });

  it("Carbon Pass 8 MINOR #1: earlyIceCandidates prunes TTL-expired entries and evicts oldest peer FIFO when MAX_REMOTE_PEERS is reached", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();
    const targetId = await createSignedPeerIdentity("jarl");
    const pcsTarget: FakeRTCPeerConnection[] = [];

    const target = new WebRtcMeshTransport({
      roomId: "P8-EARLY-ICE",
      identity: targetId,
      createPeerConnection: (cfg) => {
        const pc = rtcNet.createPeerConnection(cfg);
        pcsTarget.push(pc);
        return pc;
      },
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await target.connect({});

    const targetInternal = target as unknown as {
      earlyIceCandidates: Map<
        string,
        Array<{ candidate: RTCIceCandidateInit; sessionNonce: string | null; createdAt: number }>
      >;
    };
    const injector = new FakeBroadcastChannel("raventide-signal-v1:P8-EARLY-ICE", bus);

    const nowSpy = vi.spyOn(Date, "now");
    let fakeNow = 1_000_000;
    nowSpy.mockImplementation(() => fakeNow);

    try {
      const maxRemote = MAX_PEERS_PER_ROOM - 1;
      const throwawayIds = [];
      for (let i = 0; i < maxRemote; i += 1) {
        const id = await createSignedPeerIdentity("jarl");
        throwawayIds.push(id);
        const ice = await signSignalEnvelope(id, {
          roomId: "P8-EARLY-ICE",
          kind: "ICE",
          from: id.peerId,
          to: targetId.peerId,
          sessionNonce: i.toString(16).padStart(16, "0"),
          candidate: { candidate: `candidate:throwaway-${i} 1 udp 1 127.0.0.1 ${7000 + i} typ host`, sdpMid: "0" }
        });
        injector.postMessage(ice);
      }
      await flushAsync(20);
      expect(targetInternal.earlyIceCandidates.size).toBe(maxRemote);
      expect(targetInternal.earlyIceCandidates.has(throwawayIds[0]!.peerId)).toBe(true);

      // New legitimate peer arrives when earlyIceCandidates is full -> MUST evict oldest peer FIFO, not reject!
      const legitId = await createSignedPeerIdentity("jarl");
      const legitNonce = "abcd1234abcd1234";
      const legitIce = await signSignalEnvelope(legitId, {
        roomId: "P8-EARLY-ICE",
        kind: "ICE",
        from: legitId.peerId,
        to: targetId.peerId,
        sessionNonce: legitNonce,
        candidate: { candidate: "candidate:legit-fifo 1 udp 1 127.0.0.1 8001 typ host", sdpMid: "0" }
      });
      injector.postMessage(legitIce);
      await flushAsync(16);

      expect(targetInternal.earlyIceCandidates.size).toBe(maxRemote);
      expect(targetInternal.earlyIceCandidates.has(throwawayIds[0]!.peerId)).toBe(false);
      expect(targetInternal.earlyIceCandidates.has(legitId.peerId)).toBe(true);

      // Legit peer's OFFER arrives -> flushes the buffered early ICE candidate
      const legitOffer = await signSignalEnvelope(legitId, {
        roomId: "P8-EARLY-ICE",
        kind: "OFFER",
        from: legitId.peerId,
        to: targetId.peerId,
        sessionNonce: legitNonce,
        sdp: { type: "offer", sdp: "v=0\r\na=legit-offer\r\n" }
      });
      injector.postMessage(legitOffer);
      await flushAsync(16);
      expect(pcsTarget[pcsTarget.length - 1]!.addedIceCandidates.map((c) => c.candidate)).toEqual([
        "candidate:legit-fifo 1 udp 1 127.0.0.1 8001 typ host"
      ]);

      // Advance time beyond EARLY_ICE_TTL_MS (15_000 ms) -> remaining throwaway entries MUST be pruned on next ICE
      fakeNow += 15_001;
      const freshId = await createSignedPeerIdentity("jarl");
      const freshIce = await signSignalEnvelope(freshId, {
        roomId: "P8-EARLY-ICE",
        kind: "ICE",
        from: freshId.peerId,
        to: targetId.peerId,
        sessionNonce: "9999888877776666",
        candidate: { candidate: "candidate:fresh-after-ttl 1 udp 1 127.0.0.1 8002 typ host", sdpMid: "0" }
      });
      injector.postMessage(freshIce);
      await flushAsync(16);

      expect(targetInternal.earlyIceCandidates.size).toBe(1);
      expect(targetInternal.earlyIceCandidates.has(freshId.peerId)).toBe(true);
    } finally {
      nowSpy.mockRestore();
      injector.close();
      target.disconnect();
    }
  });

  it("Carbon Pass 8 MAJOR #1 + NECESSARY #4 + NECESSARY #5a: mpController majority-gates STALE_TURN auto-resync, re-broadcasts RECONNECT_REQUEST on remote-coordinator migration for lowest-ID A < B < C, and calls syncConnectedPeers after SNAPSHOT_SYNC", async () => {
    const mapDef = getBuiltinMap("twin-fjords")!;

    // 1. MAJOR #1: Minority attacker B (1 of 2 remote humans) sends TURN_COMMIT(turn: 50) to honest coordinator A -> MUST NOT trigger RECONNECT_REQUEST!
    //    When majority (2/2: B and C) report ahead turns -> DOES trigger requestReconnect(aheadPeerSet) with {B, C}!
    const bus1 = new FakeBroadcastBus();
    const rtcNet1 = new FakeRtcNetwork();
    const makeCtrl1 = () =>
      new MultiplayerController({
        allowPreferredPeerIdForTesting: true,
        createTransport: (opts) =>
          new WebRtcMeshTransport({
            ...opts,
            createPeerConnection: rtcNet1.createPeerConnection,
            createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus1)
          })
      });

    const ctrlA = makeCtrl1();
    const ctrlB = makeCtrl1();
    const ctrlC = makeCtrl1();
    await ctrlA.joinRoom({ roomCode: "P8-MP-MAJ", playerName: "Alpha", preferredPeerId: "peer-a" });
    await ctrlB.joinRoom({ roomCode: "P8-MP-MAJ", playerName: "Bravo", preferredPeerId: "peer-b" });
    await ctrlC.joinRoom({ roomCode: "P8-MP-MAJ", playerName: "Charlie", preferredPeerId: "peer-c" });
    await flushAsync(20);
    ctrlA.startMatch(mapDef, 79301);
    await flushAsync(20);

    const aInternal = ctrlA as unknown as {
      needsReconnectSync: boolean;
      session: {
        requestReconnect: () => { outbound: unknown[] };
      };
      transport: {
        broadcast: (payload: unknown) => number;
      };
      handleIncomingMessage: (from: string, payload: unknown) => void;
    };
    const reqReconSpy = vi.spyOn(aInternal.session, "requestReconnect");
    const aBroadcasts: unknown[] = [];
    aInternal.transport.broadcast = (payload: unknown) => {
      aBroadcasts.push(payload);
      return 1;
    };

    const slotB = ctrlA.getSnapshot().session!.slots.find((s) => s.peerId === "peer-b")!;
    const slotC = ctrlA.getSnapshot().session!.slots.find((s) => s.peerId === "peer-c")!;

    // STALE_TURN TURN_COMMIT spam from peer-b & peer-c MUST NOT auto-trigger RECONNECT_REQUEST!
    aInternal.handleIncomingMessage("peer-b", {
      protocolVersion: 3,
      roomId: "P8-MP-MAJ",
      type: "TURN_COMMIT",
      turn: 50,
      peerId: "peer-b",
      factionId: slotB.factionId,
      commitHash: "1".repeat(64)
    });
    aInternal.handleIncomingMessage("peer-c", {
      protocolVersion: 3,
      roomId: "P8-MP-MAJ",
      type: "TURN_COMMIT",
      turn: 50,
      peerId: "peer-c",
      factionId: slotC.factionId,
      commitHash: "2".repeat(64)
    });
    expect(aInternal.needsReconnectSync).toBe(false);
    expect(reqReconSpy).not.toHaveBeenCalled();
    expect(aBroadcasts).toHaveLength(0);

    // Minority peer-b STATE_HASH_ACK(50) alone MUST NOT trigger RECONNECT_REQUEST!
    const h50 = "5".repeat(64);
    const c50 = "6".repeat(64);
    const s50 = "7".repeat(64);
    aInternal.handleIncomingMessage("peer-b", {
      protocolVersion: 3,
      roomId: "P8-MP-MAJ",
      type: "STATE_HASH_ACK",
      turn: 50,
      peerId: "peer-b",
      stateHash: h50,
      chainHash: c50,
      slotsHash: s50
    });
    expect(aInternal.needsReconnectSync).toBe(false);
    expect(reqReconSpy).not.toHaveBeenCalled();
    expect(aBroadcasts).toHaveLength(0);

    // Second remote human peer-c attesting identical (50, h50, c50, s50) -> strict majority (2/2) MUST trigger session.requestReconnect()!
    aInternal.handleIncomingMessage("peer-c", {
      protocolVersion: 3,
      roomId: "P8-MP-MAJ",
      type: "STATE_HASH_ACK",
      turn: 50,
      peerId: "peer-c",
      stateHash: h50,
      chainHash: c50,
      slotsHash: s50
    });
    expect(aInternal.needsReconnectSync).toBe(true);
    expect(reqReconSpy).toHaveBeenCalledTimes(1);
    expect(reqReconSpy).toHaveBeenCalledWith();
    expect(
      aBroadcasts.filter(
        (m) => typeof m === "object" && m !== null && (m as { type?: string }).type === "RECONNECT_REQUEST"
      )
    ).toHaveLength(1);

    ctrlA.dispose();
    ctrlB.dispose();
    ctrlC.dispose();

    // 2. NECESSARY #4: Lowest-ID reconnecting peer A (A < B < C) detects remote-coordinator migration B -> C when B disconnects
    const bus2 = new FakeBroadcastBus();
    const rtcNet2 = new FakeRtcNetwork();
    const makeCtrl2 = () =>
      new MultiplayerController({
        allowPreferredPeerIdForTesting: true,
        createTransport: (opts) =>
          new WebRtcMeshTransport({
            ...opts,
            createPeerConnection: rtcNet2.createPeerConnection,
            createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus2)
          })
      });

    const mA = makeCtrl2();
    const mB = makeCtrl2();
    const mC = makeCtrl2();
    await mA.joinRoom({ roomCode: "P8-MP-LOWID", playerName: "Alpha", preferredPeerId: "peer-a" });
    await mB.joinRoom({ roomCode: "P8-MP-LOWID", playerName: "Bravo", preferredPeerId: "peer-b" });
    await mC.joinRoom({ roomCode: "P8-MP-LOWID", playerName: "Charlie", preferredPeerId: "peer-c" });
    await flushAsync(20);
    mA.startMatch(mapDef, 79301);
    await flushAsync(20);

    const mAInternal = mA as unknown as {
      needsReconnectSync: boolean;
      reconnectRequestedPeers: Set<string>;
      transport: {
        broadcast: (payload: unknown) => number;
      };
    };
    // Simulate lowest-ID peer-a waiting on reconnect sync (previously targeted peer-b)
    mAInternal.needsReconnectSync = true;
    mAInternal.reconnectRequestedPeers.add("peer-b");
    mAInternal.reconnectRequestedPeers.add("peer-c");

    const mABroadcasts: unknown[] = [];
    const origMA = mAInternal.transport.broadcast.bind(mAInternal.transport);
    mAInternal.transport.broadcast = (payload: unknown) => {
      mABroadcasts.push(payload);
      return origMA(payload);
    };

    // peer-b disconnects -> electCoordinator(slots) stays peer-a, but electCoordinatorExcluding(slots, peer-a) migrates peer-b -> peer-c!
    mB.leaveRoom();
    await flushAsync(24);

    expect(
      mABroadcasts.filter(
        (m) => typeof m === "object" && m !== null && (m as { type?: string }).type === "RECONNECT_REQUEST"
      ).length
    ).toBeGreaterThanOrEqual(1);
    expect(mAInternal.needsReconnectSync).toBe(false);

    mA.dispose();
    mB.dispose();
    mC.dispose();

    // 3. NECESSARY #5a: After SNAPSHOT_SYNC applies, ghost remote CONNECTED slots not in transport.getConnectedPeers() are downgraded via syncConnectedPeers
    const bus3 = new FakeBroadcastBus();
    const rtcNet3 = new FakeRtcNetwork();
    const makeCtrl3 = () =>
      new MultiplayerController({
        allowPreferredPeerIdForTesting: true,
        createTransport: (opts) =>
          new WebRtcMeshTransport({
            ...opts,
            createPeerConnection: rtcNet3.createPeerConnection,
            createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus3)
          })
      });

    const gA = makeCtrl3();
    const gB = makeCtrl3();
    const gC = makeCtrl3();
    await gA.joinRoom({ roomCode: "P8-MP-GHOST", playerName: "Alpha", preferredPeerId: "peer-a" });
    await gB.joinRoom({ roomCode: "P8-MP-GHOST", playerName: "Bravo", preferredPeerId: "peer-b" });
    await gC.joinRoom({ roomCode: "P8-MP-GHOST", playerName: "Charlie", preferredPeerId: "peer-c" });
    await flushAsync(20);
    gA.startMatch(mapDef, 79301);
    await flushAsync(20);

    const gCInternal = gC as unknown as {
      session: {
        syncConnectedPeers: (connected: ReadonlySet<string>) => unknown;
      };
      transport: {
        getConnectedPeers: () => readonly string[];
      };
    };
    const syncConnSpy = vi.spyOn(gCInternal.session, "syncConnectedPeers");

    // Simulate gC's local transport only being connected to peer-a (peer-b is a ghost in peer-a's snapshot!)
    gCInternal.transport.getConnectedPeers = () => ["peer-a"];

    gC.requestReconnectSnapshot();
    await flushAsync(24);

    expect(syncConnSpy).toHaveBeenCalled();
    const syncedSlots = gC.getSnapshot().session!.slots;
    expect(syncedSlots.find((s) => s.peerId === "peer-a")?.connectionState).toBe("CONNECTED");
    expect(syncedSlots.find((s) => s.peerId === "peer-b")?.connectionState).toBe("DISCONNECTED");
    expect(syncedSlots.find((s) => s.peerId === "peer-c")?.connectionState).toBe("CONNECTED");

    gA.dispose();
    gB.dispose();
    gC.dispose();
  });

  it("Carbon Pass 9 NECESSARY #3: responder buffers outgoing local trickle ICE until after ANSWER is sent so initiator applies ICE(N_B2) even after responder rotates sessionNonce", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    let idA = await createSignedPeerIdentity("jarl");
    let idB = await createSignedPeerIdentity("jarl");
    if (idA.peerId > idB.peerId) {
      [idA, idB] = [idB, idA];
    }

    const pcsA: FakeRTCPeerConnection[] = [];
    const pcsB: FakeRTCPeerConnection[] = [];
    const observedFromB: Array<{ kind: string; sessionNonce?: string; to?: string }> = [];

    const peerA = new WebRtcMeshTransport({
      roomId: "P9-ICE-BUF",
      identity: idA,
      createPeerConnection: (cfg) => {
        const pc = rtcNet.createPeerConnection(cfg);
        pcsA.push(pc);
        return pc;
      },
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });

    const peerB = new WebRtcMeshTransport({
      roomId: "P9-ICE-BUF",
      identity: idB,
      createPeerConnection: (cfg) => {
        const pc = rtcNet.createPeerConnection(cfg);
        const origSetLocal = pc.setLocalDescription.bind(pc);
        pc.setLocalDescription = async (desc?: RTCLocalSessionDescriptionInit) => {
          await origSetLocal(desc);
          if (desc?.type === "answer") {
            const earlyCand: RTCIceCandidateInit = {
              candidate: `candidate:${pc.id}-sync-early 1 udp 2122260223 127.0.0.1 51000 typ host`,
              sdpMid: "0",
              sdpMLineIndex: 0
            };
            pc.onicecandidate?.({
              candidate: {
                ...earlyCand,
                toJSON: () => earlyCand
              }
            } as unknown as RTCPeerConnectionIceEvent);
          }
        };
        pcsB.push(pc);
        return pc;
      },
      createBroadcastChannel: (name) => {
        const ch = new FakeBroadcastChannel(name, bus);
        const origPost = ch.postMessage.bind(ch);
        ch.postMessage = (msg: unknown) => {
          if (typeof msg === "object" && msg !== null && "kind" in msg) {
            const env = msg as { kind: string; from?: string; sessionNonce?: string; to?: string };
            if (env.from === idB.peerId) {
              observedFromB.push({
                kind: env.kind,
                ...(env.sessionNonce !== undefined ? { sessionNonce: env.sessionNonce } : {}),
                ...(env.to !== undefined ? { to: env.to } : {})
              });
            }
          }
          origPost(msg);
        };
        return ch;
      }
    });

    await peerA.connect({});
    await peerB.connect({});
    await flushAsync(20);
    expect(peerA.getConnectedPeers()).toEqual([idB.peerId]);
    expect(peerB.getConnectedPeers()).toEqual([idA.peerId]);

    const peerAInternal = peerA as unknown as {
      peers: Map<string, { sessionNonce: string | null }>;
      initiateConnection: (remotePeerId: string, remoteSessionNonce: string | null) => Promise<void>;
    };
    const peerBInternal = peerB as unknown as {
      sessionNonce: string;
      peers: Map<string, { pc: FakeRTCPeerConnection; iceDisconnectTimer: ReturnType<typeof setTimeout> | null }>;
    };

    const nonceB1 = peerBInternal.sessionNonce;
    // Simulate B entering grace disconnect on A while A already tore down B (so A initiates with stale N_B1)
    const pcB0 = pcsB[0]!;
    pcB0.iceConnectionState = "disconnected";
    pcB0.oniceconnectionstatechange?.(new Event("iceconnectionstatechange"));
    expect(peerBInternal.peers.get(idA.peerId)?.iceDisconnectTimer).not.toBeNull();

    // Tear down A's side cleanly via dc close only on A without notifying B (simulate half-open drop on A)
    pcsA[0]!.localChannel!.peerChannel = null;
    pcsA[0]!.localChannel!.close();
    await flushAsync(16);
    expect(peerA.getConnectedPeers()).toEqual([]);

    observedFromB.length = 0;

    // A re-initiates OFFER(N_A2) to B with stale remoteSessionNonce = nonceB1!
    // B treats it as isGraceReconnect -> tears down old peer, rotates B's nonce to N_B2,
    // and during setLocalDescription(answer) fires an immediate local trickle ICE(N_B2) candidate!
    await peerAInternal.initiateConnection(idB.peerId, nonceB1);
    await flushAsync(24);

    const nonceB2 = peerBInternal.sessionNonce;
    expect(nonceB2).not.toBe(nonceB1);

    // Responder B MUST emit ANSWER(N_B2) BEFORE ANY ICE(N_B2) candidate!
    const answerIdx = observedFromB.findIndex(
      (e) => e.kind === "ANSWER" && e.sessionNonce === nonceB2
    );
    const firstIceIdx = observedFromB.findIndex(
      (e) => e.kind === "ICE" && e.sessionNonce === nonceB2
    );
    expect(answerIdx).toBeGreaterThanOrEqual(0);
    expect(firstIceIdx).toBeGreaterThan(answerIdx);

    // Initiator A MUST have updated peer.sessionNonce to N_B2 and applied the buffered early trickle ICE candidate!
    expect(peerAInternal.peers.get(idB.peerId)?.sessionNonce).toBe(nonceB2);
    const latestPcA = pcsA[pcsA.length - 1]!;
    const latestPcB = pcsB[pcsB.length - 1]!;
    expect(
      latestPcA.addedIceCandidates.some((c) => c.candidate === `candidate:${latestPcB.id}-sync-early 1 udp 2122260223 127.0.0.1 51000 typ host`)
    ).toBe(true);
    expect(peerA.getConnectedPeers()).toEqual([idB.peerId]);
    expect(peerB.getConnectedPeers()).toEqual([idA.peerId]);

    peerA.disconnect();
    peerB.disconnect();
  });

  it("Carbon Pass 9 MINOR #1: grace-expiry sendPresence(peerId) is targeted (to: peerId) and does NOT falsely disrupt an unrelated third peer in its own transient ICE grace window", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    const ids = [
      await createSignedPeerIdentity("jarl"),
      await createSignedPeerIdentity("jarl"),
      await createSignedPeerIdentity("jarl")
    ].sort((x, y) => (x.peerId < y.peerId ? -1 : 1));
    const [idA, idB, idC] = ids as [
      Awaited<ReturnType<typeof createSignedPeerIdentity>>,
      Awaited<ReturnType<typeof createSignedPeerIdentity>>,
      Awaited<ReturnType<typeof createSignedPeerIdentity>>
    ];

    const presenceFromA: Array<{ to?: string; sessionNonce?: string }> = [];
    const disconnectedOnC: string[] = [];

    const peerA = new WebRtcMeshTransport({
      roomId: "P9-TARGET-PRES",
      identity: idA,
      iceDisconnectGraceMs: 50,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => {
        const ch = new FakeBroadcastChannel(name, bus);
        const origPost = ch.postMessage.bind(ch);
        ch.postMessage = (msg: unknown) => {
          if (typeof msg === "object" && msg !== null && "kind" in msg) {
            const env = msg as { kind: string; from?: string; to?: string; sessionNonce?: string };
            if (env.kind === "PRESENCE" && env.from === idA.peerId) {
              presenceFromA.push({
                ...(env.to !== undefined ? { to: env.to } : {}),
                ...(env.sessionNonce !== undefined ? { sessionNonce: env.sessionNonce } : {})
              });
            }
          }
          origPost(msg);
        };
        return ch;
      }
    });

    const peerB = new WebRtcMeshTransport({
      roomId: "P9-TARGET-PRES",
      identity: idB,
      iceDisconnectGraceMs: 400,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });

    const peerC = new WebRtcMeshTransport({
      roomId: "P9-TARGET-PRES",
      identity: idC,
      iceDisconnectGraceMs: 400,
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });

    await peerA.connect({});
    await peerB.connect({});
    await peerC.connect({ onPeerDisconnected: (id) => disconnectedOnC.push(id) });
    // Wait past initial connect() PRESENCE_REANNOUNCE_MS (120ms) so only grace-expiry PRESENCE is observed
    await new Promise<void>((resolve) => setTimeout(resolve, 140));
    await flushAsync(24);

    expect(peerA.getConnectedPeers().slice().sort()).toEqual([idB.peerId, idC.peerId].sort());
    expect(peerB.getConnectedPeers().slice().sort()).toEqual([idA.peerId, idC.peerId].sort());
    expect(peerC.getConnectedPeers().slice().sort()).toEqual([idA.peerId, idB.peerId].sort());

    const peerAInternal = peerA as unknown as {
      peers: Map<string, { pc: FakeRTCPeerConnection }>;
    };
    const peerCInternal = peerC as unknown as {
      peers: Map<string, { pc: FakeRTCPeerConnection }>;
    };

    const pcCA = peerCInternal.peers.get(idA.peerId)!.pc;
    const pcAB = peerAInternal.peers.get(idB.peerId)!.pc;

    presenceFromA.length = 0;

    // Peer C momentarily enters transient ICE grace window on its link with A
    pcCA.iceConnectionState = "disconnected";
    pcCA.oniceconnectionstatechange?.(new Event("iceconnectionstatechange"));

    // Peer A's link with B enters ICE disconnected and expires its 50ms grace window
    pcAB.iceConnectionState = "disconnected";
    pcAB.oniceconnectionstatechange?.(new Event("iceconnectionstatechange"));

    await new Promise<void>((resolve) => setTimeout(resolve, 110));
    await flushAsync(24);

    // Grace-expiry PRESENCE from A MUST be targeted specifically to B (to: idB.peerId), NOT broadcast!
    expect(presenceFromA.length).toBeGreaterThanOrEqual(1);
    expect(presenceFromA.every((p) => p.to === idB.peerId)).toBe(true);

    // Peer C MUST NOT have been torn down by A's grace-expiry PRESENCE!
    expect(disconnectedOnC).toEqual([]);
    expect(peerCInternal.peers.get(idA.peerId)?.pc).toBe(pcCA);

    // Peer C's transient ICE recovers cleanly on the original PC
    pcCA.iceConnectionState = "connected";
    pcCA.oniceconnectionstatechange?.(new Event("iceconnectionstatechange"));
    await flushAsync(10);
    expect(peerC.getConnectedPeers().slice().sort()).toEqual([idA.peerId, idB.peerId].sort());

    // Meanwhile A and B cleanly re-established their connection!
    expect(peerA.getConnectedPeers().slice().sort()).toEqual([idB.peerId, idC.peerId].sort());
    expect(peerB.getConnectedPeers().slice().sort()).toEqual([idA.peerId, idC.peerId].sort());

    peerA.disconnect();
    peerB.disconnect();
    peerC.disconnect();
  });

  it("Carbon Pass 9 MAJOR #1/#2 + NECESSARY #1/#2: mpController delegates to engine BFT majority STATE_HASH_ACK (Turn T+1 and T+2), ignores STALE_TURN spam and evicted-A poison, survives peer churn without wiping attestation, and re-triggers resync when active majority coordinator disconnects", async () => {
    const mapDef = getBuiltinMap("twin-fjords")!;
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    const makeCtrl = () =>
      new MultiplayerController({
        allowPreferredPeerIdForTesting: true,
        createTransport: (opts) =>
          new WebRtcMeshTransport({
            ...opts,
            createPeerConnection: rtcNet.createPeerConnection,
            createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
          })
      });

    const ctrlA = makeCtrl();
    const ctrlB = makeCtrl();
    const ctrlC = makeCtrl();
    const ctrlD = makeCtrl();

    await ctrlA.joinRoom({ roomCode: "P9-BFT-MP", playerName: "Alpha", preferredPeerId: "peer-a" });
    await ctrlB.joinRoom({ roomCode: "P9-BFT-MP", playerName: "Bravo", preferredPeerId: "peer-b" });
    await ctrlC.joinRoom({ roomCode: "P9-BFT-MP", playerName: "Charlie", preferredPeerId: "peer-c" });
    await ctrlD.joinRoom({ roomCode: "P9-BFT-MP", playerName: "Delta", preferredPeerId: "peer-d" });
    await flushAsync(28);

    ctrlA.startMatch(mapDef, 79301);
    await flushAsync(28);
    expect(ctrlC.getSnapshot().session!.turn).toBe(1);

    const cInternal = ctrlC as unknown as {
      needsReconnectSync: boolean;
      reconnectRequestedPeers: Set<string>;
      session: {
        hasMajorityAheadAck: () => boolean;
        getMajorityAheadTurn: () => number | null;
        getMajorityAheadAttestation: () => { coordinatorPeerId: string; turn: number } | null;
        requestReconnect: () => { outbound: unknown[] };
      };
      transport: {
        broadcast: (payload: unknown) => number;
        getConnectedPeers: () => readonly string[];
      };
      handleIncomingMessage: (from: string, payload: unknown) => void;
      handlePeerConnected: (peerId: string) => void;
      handlePeerDisconnected: (peerId: string) => void;
    };

    const cBroadcasts: unknown[] = [];
    cInternal.transport.broadcast = (payload: unknown) => {
      cBroadcasts.push(payload);
      return 1;
    };

    const countReconnectReqs = () =>
      cBroadcasts.filter(
        (m) => typeof m === "object" && m !== null && (m as { type?: string }).type === "RECONNECT_REQUEST"
      ).length;

    const slotA = ctrlC.getSnapshot().session!.slots.find((s) => s.peerId === "peer-a")!;
    const slotB = ctrlC.getSnapshot().session!.slots.find((s) => s.peerId === "peer-b")!;
    const slotD = ctrlC.getSnapshot().session!.slots.find((s) => s.peerId === "peer-d")!;

    // 1. Single-peer and multi-peer STALE_TURN (TURN_COMMIT) spam MUST NEVER auto-trigger RECONNECT_REQUEST!
    cInternal.handleIncomingMessage("peer-b", {
      protocolVersion: 3,
      roomId: "P9-BFT-MP",
      type: "TURN_COMMIT",
      turn: 10,
      peerId: "peer-b",
      factionId: slotB.factionId,
      commitHash: "a".repeat(64)
    });
    cInternal.handleIncomingMessage("peer-d", {
      protocolVersion: 3,
      roomId: "P9-BFT-MP",
      type: "TURN_COMMIT",
      turn: 10,
      peerId: "peer-d",
      factionId: slotD.factionId,
      commitHash: "b".repeat(64)
    });
    expect(cInternal.needsReconnectSync).toBe(false);
    expect(countReconnectReqs()).toBe(0);

    // 2. Evicted peer-a bogus Turn 99 STATE_HASH_ACK + minority/disagreeing STATE_HASH_ACKs MUST NOT trigger or poison majority!
    cInternal.handleIncomingMessage("peer-a", {
      protocolVersion: 3,
      roomId: "P9-BFT-MP",
      type: "STATE_HASH_ACK",
      turn: 99,
      peerId: "peer-a",
      stateHash: "d".repeat(64),
      chainHash: "e".repeat(64),
      slotsHash: "f".repeat(64)
    });
    cInternal.handleIncomingMessage("peer-b", {
      protocolVersion: 3,
      roomId: "P9-BFT-MP",
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-b",
      stateHash: "1".repeat(64),
      chainHash: "2".repeat(64),
      slotsHash: "3".repeat(64)
    });
    // Disagreeing stateHash from peer-a on Turn 2 -> NO strict majority!
    cInternal.handleIncomingMessage("peer-a", {
      protocolVersion: 3,
      roomId: "P9-BFT-MP",
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-a",
      stateHash: "9".repeat(64),
      chainHash: "8".repeat(64),
      slotsHash: "7".repeat(64)
    });
    expect(cInternal.needsReconnectSync).toBe(false);
    expect(countReconnectReqs()).toBe(0);

    // 3. Strict majority (peer-b + peer-d = 2/3 remote humans) attesting exact same (turn: 2, stateHash, chainHash, slotsHash) at Turn T + 1!
    cInternal.handleIncomingMessage("peer-d", {
      protocolVersion: 3,
      roomId: "P9-BFT-MP",
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-d",
      stateHash: "1".repeat(64),
      chainHash: "2".repeat(64),
      slotsHash: "3".repeat(64)
    });
    expect(cInternal.needsReconnectSync).toBe(true);
    expect(cInternal.session.hasMajorityAheadAck()).toBe(true);
    expect(cInternal.session.getMajorityAheadTurn()).toBe(2);
    expect(cInternal.session.getMajorityAheadAttestation()?.coordinatorPeerId).toBe("peer-b");
    expect(countReconnectReqs()).toBe(1);

    // Duplicate Turn 2 ACK MUST NOT trigger another RECONNECT_REQUEST
    cInternal.handleIncomingMessage("peer-b", {
      protocolVersion: 3,
      roomId: "P9-BFT-MP",
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-b",
      stateHash: "1".repeat(64),
      chainHash: "2".repeat(64),
      slotsHash: "3".repeat(64)
    });
    expect(countReconnectReqs()).toBe(1);

    // 4. handlePeerConnected calling session.requestReconnect() MUST NEVER wipe majority attestation!
    cInternal.reconnectRequestedPeers.delete("peer-d");
    cInternal.handlePeerConnected("peer-d");
    expect(cInternal.session.hasMajorityAheadAck()).toBe(true);
    expect(cInternal.session.getMajorityAheadTurn()).toBe(2);
    expect(cInternal.session.getMajorityAheadAttestation()?.coordinatorPeerId).toBe("peer-b");
    expect(countReconnectReqs()).toBe(2);

    // 5. Majority advances to Turn T + 2 (Turn 3) -> MUST auto-trigger RECONNECT_REQUEST again!
    cInternal.handleIncomingMessage("peer-b", {
      protocolVersion: 3,
      roomId: "P9-BFT-MP",
      type: "STATE_HASH_ACK",
      turn: 3,
      peerId: "peer-b",
      stateHash: "3".repeat(64),
      chainHash: "4".repeat(64),
      slotsHash: "5".repeat(64)
    });
    // Still only 1 peer at Turn 3 -> no extra request yet
    expect(countReconnectReqs()).toBe(2);
    cInternal.handleIncomingMessage("peer-d", {
      protocolVersion: 3,
      roomId: "P9-BFT-MP",
      type: "STATE_HASH_ACK",
      turn: 3,
      peerId: "peer-d",
      stateHash: "3".repeat(64),
      chainHash: "4".repeat(64),
      slotsHash: "5".repeat(64)
    });
    expect(cInternal.session.hasMajorityAheadAck()).toBe(true);
    expect(cInternal.session.getMajorityAheadTurn()).toBe(3);
    expect(cInternal.session.getMajorityAheadAttestation()?.coordinatorPeerId).toBe("peer-b");
    expect(countReconnectReqs()).toBe(3);

    // 6. Disconnecting active majority coordinator peer-b while peer-a is STILL locally CONNECTED (so prevRemoteCoord === nextRemoteCoord === "peer-a")
    // MUST clear reconnectRequestedPeers and immediately re-trigger requestReconnectSnapshot()!
    const countBeforeDisconnect = countReconnectReqs();
    cInternal.reconnectRequestedPeers.add("peer-a");
    cInternal.reconnectRequestedPeers.add("peer-b");
    cInternal.reconnectRequestedPeers.add("peer-d");
    // Simulate peer-b disconnecting (peer-a and peer-d remain connected on transport)
    cInternal.transport.getConnectedPeers = () => ["peer-a", "peer-d"];
    cInternal.handlePeerDisconnected("peer-b");
    expect(countReconnectReqs()).toBe(countBeforeDisconnect + 1);
    expect(slotA.peerId).toBe("peer-a");

    ctrlA.dispose();
    ctrlB.dispose();
    ctrlC.dispose();
    ctrlD.dispose();
  });

  it("Carbon Pass 10 NECESSARY #3: initiator buffers outgoing local trickle ICE until after OFFER is sent so responder in iceDisconnectGraceMs replaces old PeerEntry(N_A1) first and applies every ICE(N_A2) candidate", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    let idA = await createSignedPeerIdentity("jarl");
    let idB = await createSignedPeerIdentity("jarl");
    if (idA.peerId > idB.peerId) {
      [idA, idB] = [idB, idA];
    }

    const pcsA: FakeRTCPeerConnection[] = [];
    const pcsB: FakeRTCPeerConnection[] = [];
    const observedFromA: Array<{ kind: string; sessionNonce?: string; to?: string }> = [];

    const peerA = new WebRtcMeshTransport({
      roomId: "P10-INIT-ICE-BUF",
      identity: idA,
      createPeerConnection: (cfg) => {
        const pc = rtcNet.createPeerConnection(cfg);
        const origSetLocal = pc.setLocalDescription.bind(pc);
        pc.setLocalDescription = async (desc?: RTCLocalSessionDescriptionInit) => {
          await origSetLocal(desc);
          if (desc?.type === "offer") {
            const earlyCand1: RTCIceCandidateInit = {
              candidate: `candidate:${pc.id}-offer-early-1 1 udp 2122260223 127.0.0.1 52001 typ host`,
              sdpMid: "0",
              sdpMLineIndex: 0
            };
            const earlyCand2: RTCIceCandidateInit = {
              candidate: `candidate:${pc.id}-offer-early-2 1 udp 2122260223 127.0.0.1 52002 typ host`,
              sdpMid: "0",
              sdpMLineIndex: 0
            };
            pc.onicecandidate?.({
              candidate: {
                ...earlyCand1,
                toJSON: () => earlyCand1
              }
            } as unknown as RTCPeerConnectionIceEvent);
            pc.onicecandidate?.({
              candidate: {
                ...earlyCand2,
                toJSON: () => earlyCand2
              }
            } as unknown as RTCPeerConnectionIceEvent);
          }
        };
        pcsA.push(pc);
        return pc;
      },
      createBroadcastChannel: (name) => {
        const ch = new FakeBroadcastChannel(name, bus);
        const origPost = ch.postMessage.bind(ch);
        ch.postMessage = (msg: unknown) => {
          if (typeof msg === "object" && msg !== null && "kind" in msg) {
            const env = msg as { kind: string; from?: string; sessionNonce?: string; to?: string };
            if (env.from === idA.peerId) {
              observedFromA.push({
                kind: env.kind,
                ...(env.sessionNonce !== undefined ? { sessionNonce: env.sessionNonce } : {}),
                ...(env.to !== undefined ? { to: env.to } : {})
              });
            }
          }
          origPost(msg);
        };
        return ch;
      }
    });

    const peerB = new WebRtcMeshTransport({
      roomId: "P10-INIT-ICE-BUF",
      identity: idB,
      iceDisconnectGraceMs: 5_000,
      createPeerConnection: (cfg) => {
        const pc = rtcNet.createPeerConnection(cfg);
        pcsB.push(pc);
        return pc;
      },
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });

    await peerA.connect({});
    await peerB.connect({});
    await flushAsync(20);
    expect(peerA.getConnectedPeers()).toEqual([idB.peerId]);
    expect(peerB.getConnectedPeers()).toEqual([idA.peerId]);

    const peerAInternal = peerA as unknown as {
      sessionNonce: string;
      peers: Map<string, { sessionNonce: string | null }>;
      initiateConnection: (remotePeerId: string, remoteSessionNonce: string | null) => Promise<void>;
    };
    const peerBInternal = peerB as unknown as {
      peers: Map<
        string,
        {
          pc: FakeRTCPeerConnection;
          sessionNonce: string | null;
          iceDisconnectTimer: ReturnType<typeof setTimeout> | null;
        }
      >;
    };

    const nonceA1 = peerAInternal.sessionNonce;
    expect(peerBInternal.peers.get(idA.peerId)?.sessionNonce).toBe(nonceA1);

    // Responder B enters iceDisconnectGraceMs while holding A's old PeerEntry(N_A1)
    const pcB0 = pcsB[0]!;
    pcB0.iceConnectionState = "disconnected";
    pcB0.oniceconnectionstatechange?.(new Event("iceconnectionstatechange"));
    expect(peerBInternal.peers.get(idA.peerId)?.iceDisconnectTimer).not.toBeNull();

    // Simulate half-open drop on initiator A so A tears down B and rotates to N_A2
    pcsA[0]!.localChannel!.peerChannel = null;
    pcsA[0]!.localChannel!.close();
    await flushAsync(16);
    expect(peerA.getConnectedPeers()).toEqual([]);

    const nonceA2 = peerAInternal.sessionNonce;
    expect(nonceA2).not.toBe(nonceA1);
    expect(peerBInternal.peers.get(idA.peerId)?.sessionNonce).toBe(nonceA1);
    expect(peerBInternal.peers.get(idA.peerId)?.iceDisconnectTimer).not.toBeNull();

    observedFromA.length = 0;

    // A initiates a new connection with N_A2; setLocalDescription(offer) fires two local trickle ICE(N_A2) candidates
    await peerAInternal.initiateConnection(idB.peerId, null);
    await flushAsync(24);

    // Initiator A MUST emit OFFER(N_A2) BEFORE ANY ICE(N_A2) candidate!
    const offerIdx = observedFromA.findIndex(
      (e) => e.kind === "OFFER" && e.sessionNonce === nonceA2
    );
    const firstIceIdx = observedFromA.findIndex(
      (e) => e.kind === "ICE" && e.sessionNonce === nonceA2
    );
    expect(offerIdx).toBeGreaterThanOrEqual(0);
    expect(firstIceIdx).toBeGreaterThan(offerIdx);

    // Responder B MUST have replaced its dying PeerEntry with sessionNonce = N_A2 and applied EVERY trickle ICE(N_A2) candidate!
    expect(peerBInternal.peers.get(idA.peerId)?.sessionNonce).toBe(nonceA2);
    const latestPcA = pcsA[pcsA.length - 1]!;
    const latestPcB = pcsB[pcsB.length - 1]!;
    expect(latestPcB).not.toBe(pcB0);
    expect(
      latestPcB.addedIceCandidates.some(
        (c) => c.candidate === `candidate:${latestPcA.id}-offer-early-1 1 udp 2122260223 127.0.0.1 52001 typ host`
      )
    ).toBe(true);
    expect(
      latestPcB.addedIceCandidates.some(
        (c) => c.candidate === `candidate:${latestPcA.id}-offer-early-2 1 udp 2122260223 127.0.0.1 52002 typ host`
      )
    ).toBe(true);
    expect(peerA.getConnectedPeers()).toEqual([idB.peerId]);
    expect(peerB.getConnectedPeers()).toEqual([idA.peerId]);

    peerA.disconnect();
    peerB.disconnect();
  });

  it("Carbon Pass 11 NECESSARY #1: when evicted peer-a echoes {B, D} STATE_HASH_ACK, disconnecting honest peer-b STILL re-triggers RECONNECT_REQUEST and recovers from failover coordinator peer-d", async () => {
    const mapDef = getBuiltinMap("twin-fjords")!;
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    const makeCtrl = () =>
      new MultiplayerController({
        allowPreferredPeerIdForTesting: true,
        createTransport: (opts) =>
          new WebRtcMeshTransport({
            ...opts,
            createPeerConnection: rtcNet.createPeerConnection,
            createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
          })
      });

    const ctrlA = makeCtrl();
    const ctrlB = makeCtrl();
    const ctrlC = makeCtrl();
    const ctrlD = makeCtrl();

    await ctrlA.joinRoom({ roomCode: "P11-FAILOVER", playerName: "Alpha", preferredPeerId: "peer-a" });
    await ctrlB.joinRoom({ roomCode: "P11-FAILOVER", playerName: "Bravo", preferredPeerId: "peer-b" });
    await ctrlC.joinRoom({ roomCode: "P11-FAILOVER", playerName: "Charlie", preferredPeerId: "peer-c" });
    await ctrlD.joinRoom({ roomCode: "P11-FAILOVER", playerName: "Delta", preferredPeerId: "peer-d" });
    await flushAsync(28);

    ctrlA.startMatch(mapDef, 79301);
    await flushAsync(28);
    expect(ctrlC.getSnapshot().session!.turn).toBe(1);

    const cInternal = ctrlC as unknown as {
      needsReconnectSync: boolean;
      reconnectRequestedPeers: Set<string>;
      session: {
        getMajorityAheadAttestation: () => {
          coordinatorPeerId: string;
          turn: number;
          slotsHash: string;
        } | null;
      };
      transport: {
        broadcast: (payload: unknown) => number;
        getConnectedPeers: () => readonly string[];
      };
      handleIncomingMessage: (from: string, payload: unknown) => void;
      handlePeerDisconnected: (peerId: string) => void;
    };

    const cBroadcasts: unknown[] = [];
    cInternal.transport.broadcast = (payload: unknown) => {
      cBroadcasts.push(payload);
      return 1;
    };
    const countReconnectReqs = () =>
      cBroadcasts.filter(
        (m) => typeof m === "object" && m !== null && (m as { type?: string }).type === "RECONNECT_REQUEST"
      ).length;

    const t2StateHash = "1".repeat(64);
    const t2ChainHash = "2".repeat(64);
    const t2SlotsHash = "3".repeat(64);

    // Honest {peer-b, peer-d} attest Turn 2, AND evicted peer-a echoes the EXACT same Turn 2 STATE_HASH_ACK!
    for (const pid of ["peer-a", "peer-b", "peer-d"] as const) {
      cInternal.handleIncomingMessage(pid, {
        protocolVersion: 3,
        roomId: "P11-FAILOVER",
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: pid,
        stateHash: t2StateHash,
        chainHash: t2ChainHash,
        slotsHash: t2SlotsHash
      });
    }

    expect(cInternal.needsReconnectSync).toBe(true);
    // Because evicted peer-a echoed the ACK and is still locally connected, both local and majority coordinator read "peer-a"!
    expect(cInternal.session.getMajorityAheadAttestation()?.coordinatorPeerId).toBe("peer-a");
    const beforeDisconnectCount = countReconnectReqs();
    expect(beforeDisconnectCount).toBe(1);

    // Honest peer-b disconnects mid-resync while peer-a and peer-d remain connected!
    // Even though prevMajorityCoord === nextMajorityCoord === "peer-a" and prevRemoteCoord === nextRemoteCoord === "peer-a",
    // mpController MUST clear reconnectRequestedPeers and immediately re-trigger RECONNECT_REQUEST so failover coordinator peer-d responds!
    cInternal.reconnectRequestedPeers.add("peer-a");
    cInternal.reconnectRequestedPeers.add("peer-b");
    cInternal.reconnectRequestedPeers.add("peer-d");
    cInternal.transport.getConnectedPeers = () => ["peer-a", "peer-d"];
    cInternal.handlePeerDisconnected("peer-b");

    expect(countReconnectReqs()).toBe(beforeDisconnectCount + 1);
    expect(cInternal.needsReconnectSync).toBe(true);

    ctrlA.dispose();
    ctrlB.dispose();
    ctrlC.dispose();
    ctrlD.dispose();
  });

  it("Carbon Pass 12 NECESSARY #2: evicting stalling connected coordinator peer-a at Turn T emits updated STATE_HASH_ACK and mpController re-triggers RECONNECT_REQUEST via lastAutoResyncKey without transport disconnect", async () => {
    const mapDef = getBuiltinMap("twin-fjords")!;
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    const makeCtrl = () =>
      new MultiplayerController({
        allowPreferredPeerIdForTesting: true,
        createTransport: (opts) =>
          new WebRtcMeshTransport({
            ...opts,
            createPeerConnection: rtcNet.createPeerConnection,
            createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
          })
      });

    const ctrlA = makeCtrl();
    const ctrlB = makeCtrl();
    const ctrlC = makeCtrl();
    const ctrlD = makeCtrl();

    await ctrlA.joinRoom({ roomCode: "P12-KEY-RESYNC", playerName: "Alpha", preferredPeerId: "peer-a" });
    await ctrlB.joinRoom({ roomCode: "P12-KEY-RESYNC", playerName: "Bravo", preferredPeerId: "peer-b" });
    await ctrlC.joinRoom({ roomCode: "P12-KEY-RESYNC", playerName: "Charlie", preferredPeerId: "peer-c" });
    await ctrlD.joinRoom({ roomCode: "P12-KEY-RESYNC", playerName: "Delta", preferredPeerId: "peer-d" });
    await flushAsync(28);

    ctrlA.startMatch(mapDef, 79301);
    await flushAsync(28);
    expect(ctrlC.getSnapshot().session!.turn).toBe(1);

    const cInternal = ctrlC as unknown as {
      needsReconnectSync: boolean;
      transport: {
        broadcast: (payload: unknown) => number;
      };
      handleIncomingMessage: (from: string, payload: unknown) => void;
    };

    const cBroadcasts: unknown[] = [];
    cInternal.transport.broadcast = (payload: unknown) => {
      cBroadcasts.push(payload);
      return 1;
    };
    const countReconnectReqs = () =>
      cBroadcasts.filter(
        (m) => typeof m === "object" && m !== null && (m as { type?: string }).type === "RECONNECT_REQUEST"
      ).length;

    const t2StateHash = "1".repeat(64);
    const t2ChainHash = "2".repeat(64);
    const preEvictSlotsHash = "3".repeat(64);
    const postEvictSlotsHash = "4".repeat(64);

    // 1. {peer-a, peer-b, peer-d} attest Turn 2 with preEvictSlotsHash -> peer-a is coordinator, triggers 1st RECONNECT_REQUEST
    for (const pid of ["peer-a", "peer-b", "peer-d"] as const) {
      cInternal.handleIncomingMessage(pid, {
        protocolVersion: 3,
        roomId: "P12-KEY-RESYNC",
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: pid,
        stateHash: t2StateHash,
        chainHash: t2ChainHash,
        slotsHash: preEvictSlotsHash
      });
    }
    expect(cInternal.needsReconnectSync).toBe(true);
    expect(countReconnectReqs()).toBe(1);

    // 2. peer-a stalls (stays CONNECTED on transport!). {peer-b, peer-d} evict peer-a on Turn 2 and broadcast updated Turn 2 STATE_HASH_ACK with postEvictSlotsHash!
    cInternal.handleIncomingMessage("peer-b", {
      protocolVersion: 3,
      roomId: "P12-KEY-RESYNC",
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-b",
      stateHash: t2StateHash,
      chainHash: t2ChainHash,
      slotsHash: postEvictSlotsHash
    });
    // Only 1 peer has new slotsHash so far -> no re-trigger yet
    expect(countReconnectReqs()).toBe(1);

    cInternal.handleIncomingMessage("peer-d", {
      protocolVersion: 3,
      roomId: "P12-KEY-RESYNC",
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-d",
      stateHash: t2StateHash,
      chainHash: t2ChainHash,
      slotsHash: postEvictSlotsHash
    });
    // Strict majority now attests same Turn 2 with NEW (slotsHash, coordinatorPeerId = peer-b) -> MUST re-trigger RECONNECT_REQUEST without any transport disconnect!
    expect(countReconnectReqs()).toBe(2);

    // 3. Duplicate ACK with identical (turn, postEvictSlotsHash, peer-b) MUST NOT spam another RECONNECT_REQUEST
    cInternal.handleIncomingMessage("peer-b", {
      protocolVersion: 3,
      roomId: "P12-KEY-RESYNC",
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-b",
      stateHash: t2StateHash,
      chainHash: t2ChainHash,
      slotsHash: postEvictSlotsHash
    });
    expect(countReconnectReqs()).toBe(2);

    ctrlA.dispose();
    ctrlB.dispose();
    ctrlC.dispose();
    ctrlD.dispose();
  });

  it("Carbon Pass 12 MINOR #1: handlePeerDisconnected passes excludedPeerId to requestReconnectSnapshot so stale transport.getConnectedPeers() never reverts disconnected slot to CONNECTED", async () => {
    const mapDef = getBuiltinMap("twin-fjords")!;
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    const makeCtrl = () =>
      new MultiplayerController({
        allowPreferredPeerIdForTesting: true,
        createTransport: (opts) =>
          new WebRtcMeshTransport({
            ...opts,
            createPeerConnection: rtcNet.createPeerConnection,
            createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
          })
      });

    const ctrlA = makeCtrl();
    const ctrlB = makeCtrl();
    const ctrlC = makeCtrl();

    await ctrlA.joinRoom({ roomCode: "P12-EXCL-DISC", playerName: "Alpha", preferredPeerId: "peer-a" });
    await ctrlB.joinRoom({ roomCode: "P12-EXCL-DISC", playerName: "Bravo", preferredPeerId: "peer-b" });
    await ctrlC.joinRoom({ roomCode: "P12-EXCL-DISC", playerName: "Charlie", preferredPeerId: "peer-c" });
    await flushAsync(24);

    ctrlA.startMatch(mapDef, 79301);
    await flushAsync(24);

    const cInternal = ctrlC as unknown as {
      needsReconnectSync: boolean;
      reconnectRequestedPeers: Set<string>;
      transport: {
        broadcast: (payload: unknown) => number;
        getConnectedPeers: () => readonly string[];
      };
      handlePeerDisconnected: (peerId: string) => void;
    };

    const cBroadcasts: unknown[] = [];
    cInternal.transport.broadcast = (payload: unknown) => {
      cBroadcasts.push(payload);
      return 1;
    };

    // Simulate a custom IPeerTransport whose getConnectedPeers() STILL includes peer-b during onPeerDisconnected("peer-b")
    cInternal.needsReconnectSync = true;
    cInternal.transport.getConnectedPeers = () => ["peer-a", "peer-b"];

    cInternal.handlePeerDisconnected("peer-b");

    // Reconnect request was still triggered for remaining connected peer-a
    expect(
      cBroadcasts.some(
        (m) => typeof m === "object" && m !== null && (m as { type?: string }).type === "RECONNECT_REQUEST"
      )
    ).toBe(true);

    // peer-b MUST remain DISCONNECTED (never reverted to CONNECTED!) and excluded from reconnectRequestedPeers
    const slotB = ctrlC.getSnapshot().session!.slots.find((s) => s.peerId === "peer-b");
    expect(slotB?.connectionState).toBe("DISCONNECTED");
    expect(cInternal.reconnectRequestedPeers.has("peer-b")).toBe(false);
    expect(cInternal.reconnectRequestedPeers.has("peer-a")).toBe(true);

    ctrlA.dispose();
    ctrlB.dispose();
    ctrlC.dispose();
  });

  it("Carbon Pass 13 MAJOR #2 (client): 2-human match single opponent ahead STATE_HASH_ACK(T+1) does NOT trigger auto-resync RECONNECT_REQUEST on active host", async () => {
    const mapDef = getBuiltinMap("twin-fjords")!;
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    const makeCtrl = () =>
      new MultiplayerController({
        allowPreferredPeerIdForTesting: true,
        createTransport: (opts) =>
          new WebRtcMeshTransport({
            ...opts,
            createPeerConnection: rtcNet.createPeerConnection,
            createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
          })
      });

    const ctrlA = makeCtrl();
    const ctrlB = makeCtrl();

    await ctrlA.joinRoom({ roomCode: "P13-2P-NO-RESYNC", playerName: "Alpha", preferredPeerId: "peer-a" });
    await ctrlB.joinRoom({ roomCode: "P13-2P-NO-RESYNC", playerName: "Bravo", preferredPeerId: "peer-b" });
    await flushAsync(20);

    ctrlA.startMatch(mapDef, 79311);
    await flushAsync(20);
    expect(ctrlA.getSnapshot().mode).toBe("in_match");
    expect(ctrlB.getSnapshot().mode).toBe("in_match");

    const aInternal = ctrlA as unknown as {
      needsReconnectSync: boolean;
      session: { hasMajorityAheadAck: () => boolean };
      transport: { broadcast: (payload: unknown) => number };
      handleIncomingMessage: (from: string, payload: unknown) => void;
    };

    const aBroadcasts: unknown[] = [];
    aInternal.transport.broadcast = (payload: unknown) => {
      aBroadcasts.push(payload);
      return 1;
    };

    // Single opponent peer-b sends ahead Turn 2 STATE_HASH_ACK to active host peer-a
    aInternal.handleIncomingMessage("peer-b", {
      protocolVersion: 3,
      roomId: "P13-2P-NO-RESYNC",
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-b",
      stateHash: "1".repeat(64),
      chainHash: "2".repeat(64),
      slotsHash: "3".repeat(64)
    });

    expect(aInternal.session.hasMajorityAheadAck()).toBe(false);
    expect(aInternal.needsReconnectSync).toBe(false);
    expect(
      aBroadcasts.filter(
        (m) => typeof m === "object" && m !== null && (m as { type?: string }).type === "RECONNECT_REQUEST"
      )
    ).toHaveLength(0);

    ctrlA.dispose();
    ctrlB.dispose();
  });

  it("Carbon Pass 13 NECESSARY #3 (client): auto-clearing DESYNCED via VOTE_BOT_TAKEOVER (incoming or local) clears needsReconnectSync, reconnectRequestedPeers, lastAutoResyncKey, stale errorMessage, sets Desync resolved, and resets queuedCommandCount", async () => {
    const mapDef = getBuiltinMap("twin-fjords")!;
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    const makeCtrl = () =>
      new MultiplayerController({
        allowPreferredPeerIdForTesting: true,
        createTransport: (opts) =>
          new WebRtcMeshTransport({
            ...opts,
            createPeerConnection: rtcNet.createPeerConnection,
            createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
          })
      });

    const ctrlA = makeCtrl();
    const ctrlB = makeCtrl();
    const ctrlC = makeCtrl();
    const ctrlD = makeCtrl();

    await ctrlA.joinRoom({ roomCode: "P13-DESYNC-CLR", playerName: "Alpha", preferredPeerId: "peer-a" });
    await ctrlB.joinRoom({ roomCode: "P13-DESYNC-CLR", playerName: "Bravo", preferredPeerId: "peer-b" });
    await ctrlC.joinRoom({ roomCode: "P13-DESYNC-CLR", playerName: "Charlie", preferredPeerId: "peer-c" });
    await ctrlD.joinRoom({ roomCode: "P13-DESYNC-CLR", playerName: "Delta", preferredPeerId: "peer-d" });
    await flushAsync(28);

    ctrlA.startMatch(mapDef, 79312);
    await flushAsync(28);

    const aInternal = ctrlA as unknown as {
      needsReconnectSync: boolean;
      reconnectRequestedPeers: Set<string>;
      lastAutoResyncKey: string;
      handleIncomingMessage: (from: string, payload: unknown) => void;
    };
    const bInternal = ctrlB as unknown as {
      needsReconnectSync: boolean;
      reconnectRequestedPeers: Set<string>;
      lastAutoResyncKey: string;
      handleIncomingMessage: (from: string, payload: unknown) => void;
    };

    const deltaFaction = ctrlA.getSnapshot().session!.slots.find((s) => s.peerId === "peer-d")!.factionId;

    // 1. Rogue peer-d puts BOTH ctrlA and ctrlB into DESYNCED at Turn 1
    const bogusDeltaAck = {
      protocolVersion: 3,
      roomId: "P13-DESYNC-CLR",
      type: "STATE_HASH_ACK",
      turn: 1,
      peerId: "peer-d",
      stateHash: "f".repeat(64),
      chainHash: "e".repeat(64),
      slotsHash: "d".repeat(64)
    };
    aInternal.handleIncomingMessage("peer-d", bogusDeltaAck);
    bInternal.handleIncomingMessage("peer-d", bogusDeltaAck);
    expect(ctrlA.getSnapshot().session!.phase).toBe("DESYNCED");
    expect(ctrlB.getSnapshot().session!.phase).toBe("DESYNCED");
    expect(ctrlA.getSnapshot().errorMessage).toContain("DESYNC_DETECTED");
    expect(ctrlB.getSnapshot().errorMessage).toContain("DESYNC_DETECTED");

    // Arm reconnect state + queued commands on both ctrlA and ctrlB
    ctrlA.setQueuedCommandCount(3);
    ctrlB.setQueuedCommandCount(2);
    aInternal.needsReconnectSync = true;
    aInternal.reconnectRequestedPeers.add("peer-b");
    aInternal.lastAutoResyncKey = "1:abc:peer-b";
    bInternal.needsReconnectSync = true;
    bInternal.reconnectRequestedPeers.add("peer-a");
    bInternal.lastAutoResyncKey = "1:abc:peer-a";

    // Part A: ctrlA casts first vote (stays DESYNCED), then incoming peer-b vote resolves DESYNCED via handleIncomingMessage
    ctrlA.voteBotTakeover(deltaFaction);
    expect(ctrlA.getSnapshot().session!.phase).toBe("DESYNCED");

    // Part B: ctrlB already has peer-a's vote from broadcast -> ctrlB's LOCAL voteBotTakeover resolves DESYNCED!
    await flushAsync(20);
    // Now ctrlB votes locally -> resolves DESYNCED on ctrlB locally and broadcasts to ctrlA (resolving DESYNCED on ctrlA via handleIncomingMessage)
    ctrlB.voteBotTakeover(deltaFaction);
    await flushAsync(20);

    for (const [ctrl, internal] of [
      [ctrlA, aInternal],
      [ctrlB, bInternal]
    ] as const) {
      const snap = ctrl.getSnapshot();
      expect(snap.session!.phase).toBe("PLANNING");
      expect(internal.needsReconnectSync).toBe(false);
      expect(internal.reconnectRequestedPeers.size).toBe(0);
      expect(internal.lastAutoResyncKey).toBe("");
      expect(snap.errorMessage).toBe("");
      expect(snap.statusMessage).toBe("Desync resolved");
      expect(snap.queuedCommandCount).toBe(0);
    }

    ctrlA.dispose();
    ctrlB.dispose();
    ctrlC.dispose();
    ctrlD.dispose();
  });

  it("Carbon Pass 13 MINOR #1: commitTurn() and voteBotTakeover() invoke checkAndTriggerMajorityAutoResync when Turn T->T+1 buffered ACKs land in DESYNCED with Turn T+1 majority already present", async () => {
    const mapDef = getBuiltinMap("twin-fjords")!;

    const setupScenario = async (roomCode: string) => {
      const bus = new FakeBroadcastBus();
      const rtcNet = new FakeRtcNetwork();
      const makeCtrl = () =>
        new MultiplayerController({
          allowPreferredPeerIdForTesting: true,
          createTransport: (opts) =>
            new WebRtcMeshTransport({
              ...opts,
              createPeerConnection: rtcNet.createPeerConnection,
              createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
            })
        });

      const ctrlA = makeCtrl();
      const ctrlB = makeCtrl();
      const ctrlC = makeCtrl();
      const ctrlD = makeCtrl();

      await ctrlA.joinRoom({ roomCode, playerName: "Alpha", preferredPeerId: "peer-a" });
      await ctrlB.joinRoom({ roomCode, playerName: "Bravo", preferredPeerId: "peer-b" });
      await ctrlC.joinRoom({ roomCode, playerName: "Charlie", preferredPeerId: "peer-c" });
      await ctrlD.joinRoom({ roomCode, playerName: "Delta", preferredPeerId: "peer-d" });
      await flushAsync(28);

      ctrlA.startMatch(mapDef, 79313);
      await flushAsync(28);

      const cInternal = ctrlC as unknown as {
        needsReconnectSync: boolean;
        transport: { broadcast: (payload: unknown) => number };
        handleIncomingMessage: (from: string, payload: unknown) => void;
      };
      const cBroadcasts: unknown[] = [];
      cInternal.transport.broadcast = (payload: unknown) => {
        cBroadcasts.push(payload);
        return 1;
      };
      const countReconnectReqs = () =>
        cBroadcasts.filter(
          (m) => typeof m === "object" && m !== null && (m as { type?: string }).type === "RECONNECT_REQUEST"
        ).length;

      return { ctrlA, ctrlB, ctrlC, ctrlD, cInternal, countReconnectReqs };
    };

    // Part A: Exact synchronous Turn 1 -> Turn 2 resolution inside voteBotTakeover()
    {
      const { ctrlA, ctrlB, ctrlC, ctrlD, countReconnectReqs } =
        await setupScenario("P13-MIN1-VOTE");
      const aSess = (ctrlA as unknown as { session: P2PTurnSyncSession }).session;
      const bSess = (ctrlB as unknown as { session: P2PTurnSyncSession }).session;
      const cSess = (ctrlC as unknown as { session: P2PTurnSyncSession }).session;
      const dSess = (ctrlD as unknown as { session: P2PTurnSyncSession }).session;

      const cSlot = cSess.getSnapshot().slots.find((s) => s.peerId === "peer-c")!;
      const dSlot = cSess.getSnapshot().slots.find((s) => s.peerId === "peer-d")!;

      // All 4 commit Turn 1 and exchange commits on A, B, C, D sessions
      const aC = aSess.submitLocalTurn([], "a".repeat(32)).outbound[0]!;
      const bC = bSess.submitLocalTurn([], "b".repeat(32)).outbound[0]!;
      const dC = dSess.submitLocalTurn([], "d".repeat(32)).outbound[0]!;
      cSess.handleMessage("peer-a", aC);
      cSess.handleMessage("peer-b", bC);
      cSess.handleMessage("peer-d", dC);
      // C commits via controller -> all 4 committed on C, C emits reveal and enters REVEALING
      ctrlC.commitTurn([]);
      const cC = cSess.getCurrentTurnMessages().find((m) => m.type === "TURN_COMMIT")!;
      for (const s of [aSess, bSess]) {
        s.handleMessage("peer-c", cC);
        s.handleMessage("peer-d", dC);
      }
      const aRev = aSess.handleMessage("peer-b", bC).outbound.find((m) => m.type === "TURN_REVEAL")!;
      const bRev = bSess.handleMessage("peer-a", aC).outbound.find((m) => m.type === "TURN_REVEAL")!;
      // Deliver A and B reveals to C (C is now waiting ONLY on D's reveal!)
      cSess.handleMessage("peer-a", aRev);
      cSess.handleMessage("peer-b", bRev);
      expect(cSess.getSnapshot().turn).toBe(1);
      expect(cSess.getSnapshot().phase).toBe("REVEALING");

      // Buffer diverged Turn 2 majority ACKs from {peer-a, peer-b} directly on cSess (simulating buffered future ACKs)
      const divergedState = "a".repeat(64);
      const divergedChain = "b".repeat(64);
      const divergedSlots = "c".repeat(64);
      cSess.handleMessage("peer-a", {
        protocolVersion: 3,
        roomId: "P13-MIN1-VOTE",
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: "peer-a",
        stateHash: divergedState,
        chainHash: divergedChain,
        slotsHash: divergedSlots
      });
      cSess.handleMessage("peer-b", {
        protocolVersion: 3,
        roomId: "P13-MIN1-VOTE",
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: "peer-b",
        stateHash: divergedState,
        chainHash: divergedChain,
        slotsHash: divergedSlots
      });

      // Deliver peer-a's Turn 1 takeover vote for peer-d to C (1/3 vote)
      cSess.handleMessage("peer-a", {
        protocolVersion: 3,
        roomId: "P13-MIN1-VOTE",
        type: "VOTE_BOT_TAKEOVER",
        turn: 1,
        targetFactionId: dSlot.factionId,
        voterPeerId: "peer-a"
      });
      expect(countReconnectReqs()).toBe(0);

      // Now C calls ctrlC.voteBotTakeover(dSlot.factionId) -> evicts D, resolves Turn 1->2 synchronously,
      // replays buffered Turn 2 ACKs -> lands in Turn 2 DESYNCED with {A, B} Turn 2 majority already present!
      // checkAndTriggerMajorityAutoResync MUST immediately emit RECONNECT_REQUEST!
      ctrlC.voteBotTakeover(dSlot.factionId);
      expect(cSess.getSnapshot().turn).toBe(2);
      expect(cSess.getSnapshot().phase).toBe("DESYNCED");
      expect(countReconnectReqs()).toBe(1);
      expect(cSlot.peerId).toBe("peer-c");

      ctrlA.dispose();
      ctrlB.dispose();
      ctrlC.dispose();
      ctrlD.dispose();
    }

    // Part B: commitTurn() triggers checkAndTriggerMajorityAutoResync when commitTurn resolves Turn 1 -> Turn 2 into DESYNCED with majority present!
    {
      const { ctrlA, ctrlB, ctrlC, ctrlD, countReconnectReqs } =
        await setupScenario("P13-MIN1-COMMIT2");
      const cSess = (ctrlC as unknown as { session: P2PTurnSyncSession }).session;
      const aSess = (ctrlA as unknown as { session: P2PTurnSyncSession }).session;
      const bSess = (ctrlB as unknown as { session: P2PTurnSyncSession }).session;
      const dSess = (ctrlD as unknown as { session: P2PTurnSyncSession }).session;

      const aNonce = "1".repeat(32);
      const bNonce = "2".repeat(32);
      const dNonce = "3".repeat(32);
      const aC = aSess.submitLocalTurn([], aNonce).outbound[0]!;
      const bC = bSess.submitLocalTurn([], bNonce).outbound[0]!;
      const dC = dSess.submitLocalTurn([], dNonce).outbound[0]!;
      const aSlot = cSess.getSnapshot().slots.find((s) => s.peerId === "peer-a")!;
      const bSlot = cSess.getSnapshot().slots.find((s) => s.peerId === "peer-b")!;
      const dSlot = cSess.getSnapshot().slots.find((s) => s.peerId === "peer-d")!;

      // Deliver A, B, D commits AND reveals to C before C commits Turn 1
      cSess.handleMessage("peer-a", aC);
      cSess.handleMessage("peer-b", bC);
      cSess.handleMessage("peer-d", dC);
      cSess.handleMessage("peer-a", {
        protocolVersion: 3,
        roomId: "P13-MIN1-COMMIT2",
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-a",
        factionId: aSlot.factionId,
        commands: [],
        nonce: aNonce
      });
      cSess.handleMessage("peer-b", {
        protocolVersion: 3,
        roomId: "P13-MIN1-COMMIT2",
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-b",
        factionId: bSlot.factionId,
        commands: [],
        nonce: bNonce
      });
      cSess.handleMessage("peer-d", {
        protocolVersion: 3,
        roomId: "P13-MIN1-COMMIT2",
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-d",
        factionId: dSlot.factionId,
        commands: [],
        nonce: dNonce
      });

      // Buffer diverged Turn 2 majority ACKs from {peer-a, peer-b} on cSess
      const divergedState = "a".repeat(64);
      const divergedChain = "b".repeat(64);
      const divergedSlots = "c".repeat(64);
      cSess.handleMessage("peer-a", {
        protocolVersion: 3,
        roomId: "P13-MIN1-COMMIT2",
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: "peer-a",
        stateHash: divergedState,
        chainHash: divergedChain,
        slotsHash: divergedSlots
      });
      cSess.handleMessage("peer-b", {
        protocolVersion: 3,
        roomId: "P13-MIN1-COMMIT2",
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: "peer-b",
        stateHash: divergedState,
        chainHash: divergedChain,
        slotsHash: divergedSlots
      });
      expect(countReconnectReqs()).toBe(0);

      // Now C calls ctrlC.commitTurn([]) -> synchronously resolves Turn 1 -> Turn 2, hits DESYNCED with {A, B} Turn 2 majority -> MUST auto-trigger RECONNECT_REQUEST!
      ctrlC.commitTurn([]);
      expect(cSess.getSnapshot().turn).toBe(2);
      expect(cSess.getSnapshot().phase).toBe("DESYNCED");
      expect(countReconnectReqs()).toBe(1);

      ctrlA.dispose();
      ctrlB.dispose();
      ctrlC.dispose();
      ctrlD.dispose();
    }
  });

  it("Carbon Pass 14 MAJOR #4: blocks automatic reconnect bounce while DESYNCED without majority attestation (2-human match) while keeping manual requestReconnectSnapshot() working", async () => {
    const mapDef = getBuiltinMap("twin-fjords")!;
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    const makeCtrl = () =>
      new MultiplayerController({
        allowPreferredPeerIdForTesting: true,
        createTransport: (opts) =>
          new WebRtcMeshTransport({
            ...opts,
            createPeerConnection: rtcNet.createPeerConnection,
            createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
          })
      });

    const ctrlA = makeCtrl();
    const ctrlB = makeCtrl();

    await ctrlA.joinRoom({ roomCode: "P14-DESYNC-BOUNCE", playerName: "Alpha", preferredPeerId: "peer-a" });
    await ctrlB.joinRoom({ roomCode: "P14-DESYNC-BOUNCE", playerName: "Bravo", preferredPeerId: "peer-b" });
    await flushAsync(20);

    ctrlA.startMatch(mapDef, 79957);
    await flushAsync(20);
    expect(ctrlA.getSnapshot().mode).toBe("in_match");
    expect(ctrlB.getSnapshot().mode).toBe("in_match");

    const bInternal = ctrlB as unknown as {
      needsReconnectSync: boolean;
      session: {
        hasMajorityAheadAck: () => boolean;
        getSnapshot: () => { phase: string; turn: number; slots: Array<{ factionId: string; peerId: string | null }> };
      };
      transport: {
        broadcast: (payload: unknown) => number;
        getConnectedPeers: () => string[];
      };
      handleIncomingMessage: (from: string, payload: unknown) => void;
      handlePeerDisconnected: (peerId: string) => void;
      handlePeerConnected: (peerId: string) => void;
    };

    const bBroadcasts: unknown[] = [];
    const origBroadcast = bInternal.transport.broadcast.bind(bInternal.transport);
    bInternal.transport.broadcast = (payload: unknown) => {
      bBroadcasts.push(payload);
      return origBroadcast(payload);
    };

    const countReconnectReqs = () =>
      bBroadcasts.filter(
        (m) => typeof m === "object" && m !== null && (m as { type?: string }).type === "RECONNECT_REQUEST"
      ).length;

    // 1. Byzantine coordinator peer-a forces peer-b into DESYNCED at Turn 1 without majority attestation
    bInternal.handleIncomingMessage("peer-a", {
      protocolVersion: 3,
      roomId: "P14-DESYNC-BOUNCE",
      type: "STATE_HASH_ACK",
      turn: 1,
      peerId: "peer-a",
      stateHash: "f".repeat(64),
      chainHash: "e".repeat(64),
      slotsHash: "d".repeat(64)
    });
    expect(bInternal.session.getSnapshot().phase).toBe("DESYNCED");
    expect(bInternal.session.hasMajorityAheadAck()).toBe(false);
    expect(bInternal.needsReconnectSync).toBe(false);
    expect(countReconnectReqs()).toBe(0);

    // 2. Byzantine peer-a bounces its WebRTC connection (disconnect + reconnect)
    bInternal.handlePeerDisconnected("peer-a");
    expect(bInternal.needsReconnectSync).toBe(false);
    expect(countReconnectReqs()).toBe(0);

    bInternal.handlePeerConnected("peer-a");
    expect(bInternal.needsReconnectSync).toBe(false);
    expect(countReconnectReqs()).toBe(0);

    // 3. Even if needsReconnectSync had been true before, handlePeerConnected while unattested DESYNCED MUST NOT auto-call requestReconnect()
    bInternal.needsReconnectSync = true;
    bInternal.handlePeerDisconnected("peer-a");
    bInternal.handlePeerConnected("peer-a");
    expect(countReconnectReqs()).toBe(0);

    // 4. Explicit user-triggered manual requestReconnectSnapshot() STILL works!
    ctrlB.requestReconnectSnapshot();
    expect(countReconnectReqs()).toBe(1);

    ctrlA.dispose();
    ctrlB.dispose();
  });

  it("Carbon Pass 15 MAJOR #3 (client): transitioning into unattested DESYNCED disarms pre-DESYNCED needsReconnectSync and reconnectRequestedPeers", async () => {
    const mapDef = getBuiltinMap("twin-fjords")!;
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    const makeCtrl = () =>
      new MultiplayerController({
        allowPreferredPeerIdForTesting: true,
        createTransport: (opts) =>
          new WebRtcMeshTransport({
            ...opts,
            createPeerConnection: rtcNet.createPeerConnection,
            createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
          })
      });

    const ctrlA = makeCtrl();
    const ctrlB = makeCtrl();

    await ctrlA.joinRoom({ roomCode: "P15-DISARM-DESYNC", playerName: "Alpha", preferredPeerId: "peer-a" });
    await ctrlB.joinRoom({ roomCode: "P15-DISARM-DESYNC", playerName: "Bravo", preferredPeerId: "peer-b" });
    await flushAsync(20);

    ctrlA.startMatch(mapDef, 79971);
    await flushAsync(20);
    expect(ctrlA.getSnapshot().mode).toBe("in_match");
    expect(ctrlB.getSnapshot().mode).toBe("in_match");

    const bInternal = ctrlB as unknown as {
      needsReconnectSync: boolean;
      reconnectRequestedPeers: Set<string>;
      session: P2PTurnSyncSession;
      handleIncomingMessage: (from: string, payload: unknown) => void;
    };

    // Arm pre-DESYNCED reconnect state (as if a WebRTC bounce triggered requestReconnectSnapshot before DESYNCED)
    ctrlB.requestReconnectSnapshot();
    expect(bInternal.needsReconnectSync).toBe(true);
    expect(bInternal.reconnectRequestedPeers.has("peer-a")).toBe(true);

    // Transition PLANNING -> unattested DESYNCED via mismatching Turn 1 STATE_HASH_ACK from peer-a
    bInternal.handleIncomingMessage("peer-a", {
      protocolVersion: 3,
      roomId: "P15-DISARM-DESYNC",
      type: "STATE_HASH_ACK",
      turn: 1,
      peerId: "peer-a",
      stateHash: "f".repeat(64),
      chainHash: "e".repeat(64),
      slotsHash: "d".repeat(64)
    });

    expect(ctrlB.getSnapshot().session!.phase).toBe("DESYNCED");
    expect(bInternal.session.hasMajorityAheadAck()).toBe(false);
    // MUST have disarmed needsReconnectSync and reconnectRequestedPeers!
    expect(bInternal.needsReconnectSync).toBe(false);
    expect(bInternal.reconnectRequestedPeers.size).toBe(0);

    ctrlA.dispose();
    ctrlB.dispose();
  });

  it("Carbon Pass 15 NECESSARY #1 (client, updated Pass 23 MAJOR #2): tracks coordinatorPeerId in lastAutoResyncKey, deduplicates same-coordinator ACKs, and preserves disconnect failover", async () => {
    const mapDef = getBuiltinMap("twin-fjords")!;
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    const makeCtrl = () =>
      new MultiplayerController({
        allowPreferredPeerIdForTesting: true,
        createTransport: (opts) =>
          new WebRtcMeshTransport({
            ...opts,
            createPeerConnection: rtcNet.createPeerConnection,
            createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
          })
      });

    const ctrlA = makeCtrl();
    const ctrlB = makeCtrl();
    const ctrlC = makeCtrl();
    const ctrlD = makeCtrl();

    await ctrlA.joinRoom({ roomCode: "P15-DEDUP-KEY", playerName: "Alpha", preferredPeerId: "peer-a" });
    await ctrlB.joinRoom({ roomCode: "P15-DEDUP-KEY", playerName: "Bravo", preferredPeerId: "peer-b" });
    await ctrlC.joinRoom({ roomCode: "P15-DEDUP-KEY", playerName: "Charlie", preferredPeerId: "peer-c" });
    await ctrlD.joinRoom({ roomCode: "P15-DEDUP-KEY", playerName: "Delta", preferredPeerId: "peer-d" });
    await flushAsync(28);

    ctrlA.startMatch(mapDef, 79972);
    await flushAsync(28);
    expect(ctrlC.getSnapshot().session!.turn).toBe(1);

    const cInternal = ctrlC as unknown as {
      needsReconnectSync: boolean;
      lastAutoResyncKey: string;
      transport: {
        broadcast: (payload: unknown) => number;
        getConnectedPeers: () => readonly string[];
      };
      handleIncomingMessage: (from: string, payload: unknown) => void;
      handlePeerDisconnected: (peerId: string) => void;
    };

    const cBroadcasts: unknown[] = [];
    cInternal.transport.broadcast = (payload: unknown) => {
      cBroadcasts.push(payload);
      return 1;
    };
    const countReconnectReqs = () =>
      cBroadcasts.filter(
        (m) => typeof m === "object" && m !== null && (m as { type?: string }).type === "RECONNECT_REQUEST"
      ).length;

    const t2State = "1".repeat(64);
    const t2Chain = "2".repeat(64);
    const t2Slots = "3".repeat(64);

    // 1. {peer-b, peer-d} attest Turn 2 (coordinatorPeerId initially peer-b) -> fires RECONNECT_REQUEST #1
    for (const pid of ["peer-b", "peer-d"] as const) {
      cInternal.handleIncomingMessage(pid, {
        protocolVersion: 3,
        roomId: "P15-DEDUP-KEY",
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: pid,
        stateHash: t2State,
        chainHash: t2Chain,
        slotsHash: t2Slots
      });
    }
    expect(countReconnectReqs()).toBe(1);
    expect(cInternal.lastAutoResyncKey).toBe(`2:${t2State}:${t2Chain}:${t2Slots}:peer-b`);

    // 2. peer-a's Turn 2 STATE_HASH_ACK promotes att.coordinatorPeerId from peer-b to peer-a -> Pass 23 MAJOR #2 re-emits RECONNECT_REQUEST #2 (deduplicated) and updates lastAutoResyncKey
    cInternal.handleIncomingMessage("peer-a", {
      protocolVersion: 3,
      roomId: "P15-DEDUP-KEY",
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-a",
      stateHash: t2State,
      chainHash: t2Chain,
      slotsHash: t2Slots
    });
    expect(countReconnectReqs()).toBe(2);
    expect(cInternal.lastAutoResyncKey).toBe(`2:${t2State}:${t2Chain}:${t2Slots}:peer-a`);

    // 2b. Duplicate Turn 2 ACK with unchanged coordinatorPeerId MUST NOT fire RECONNECT_REQUEST #3
    cInternal.handleIncomingMessage("peer-a", {
      protocolVersion: 3,
      roomId: "P15-DEDUP-KEY",
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-a",
      stateHash: t2State,
      chainHash: t2Chain,
      slotsHash: t2Slots
    });
    expect(countReconnectReqs()).toBe(2);

    // 3. Disconnect failover STILL works when peer-a disconnects!
    cInternal.transport.getConnectedPeers = () => ["peer-b", "peer-d"];
    cInternal.handlePeerDisconnected("peer-a");
    expect(countReconnectReqs()).toBe(3);

    ctrlA.dispose();
    ctrlB.dispose();
    ctrlC.dispose();
    ctrlD.dispose();
  });

  it("Carbon Pass 16 MAJOR #6: includes stateHash:chainHash in attKey and re-triggers RECONNECT_REQUEST when a lagging coordinator whose stale SNAPSHOT_SYNC was rejected catches up to att.turn", async () => {
    const mapDef = getBuiltinMap("twin-fjords")!;
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    const makeCtrl = () =>
      new MultiplayerController({
        allowPreferredPeerIdForTesting: true,
        createTransport: (opts) =>
          new WebRtcMeshTransport({
            ...opts,
            createPeerConnection: rtcNet.createPeerConnection,
            createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
          })
      });

    const ctrlA = makeCtrl();
    const ctrlB = makeCtrl();
    const ctrlC = makeCtrl();
    const ctrlD = makeCtrl();

    await ctrlA.joinRoom({ roomCode: "P16-STALE-COORD", playerName: "Alpha", preferredPeerId: "peer-a" });
    await ctrlB.joinRoom({ roomCode: "P16-STALE-COORD", playerName: "Bravo", preferredPeerId: "peer-b" });
    await ctrlC.joinRoom({ roomCode: "P16-STALE-COORD", playerName: "Charlie", preferredPeerId: "peer-c" });
    await ctrlD.joinRoom({ roomCode: "P16-STALE-COORD", playerName: "Delta", preferredPeerId: "peer-d" });
    await flushAsync(28);

    ctrlA.startMatch(mapDef, 79991);
    await flushAsync(28);
    expect(ctrlC.getSnapshot().session!.turn).toBe(1);

    const aSess = (ctrlA as unknown as { session: P2PTurnSyncSession }).session;
    const cInternal = ctrlC as unknown as {
      needsReconnectSync: boolean;
      lastAutoResyncKey: string;
      transport: {
        broadcast: (payload: unknown) => number;
        getConnectedPeers: () => readonly string[];
      };
      handleIncomingMessage: (from: string, payload: unknown) => void;
    };

    const cBroadcasts: unknown[] = [];
    cInternal.transport.broadcast = (payload: unknown) => {
      cBroadcasts.push(payload);
      return 1;
    };
    const countReconnectReqs = () =>
      cBroadcasts.filter(
        (m) => typeof m === "object" && m !== null && (m as { type?: string }).type === "RECONNECT_REQUEST"
      ).length;

    const t2StateA = "1".repeat(64);
    const t2ChainA = "2".repeat(64);
    const t2Slots = "3".repeat(64);

    // 1. {peer-b, peer-d} attest Turn 2 (t2StateA, t2ChainA, t2Slots) -> fires RECONNECT_REQUEST #1
    for (const pid of ["peer-b", "peer-d"] as const) {
      cInternal.handleIncomingMessage(pid, {
        protocolVersion: 3,
        roomId: "P16-STALE-COORD",
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: pid,
        stateHash: t2StateA,
        chainHash: t2ChainA,
        slotsHash: t2Slots
      });
    }
    expect(countReconnectReqs()).toBe(1);
    expect(cInternal.lastAutoResyncKey).toBe(`2:${t2StateA}:${t2ChainA}:${t2Slots}:peer-b`);

    // 2. Lagging coordinator peer-a (still at Turn 1!) responds with stale Turn 1 SNAPSHOT_SYNC -> rejected as stale!
    const req1 = cBroadcasts.find(
      (m) => typeof m === "object" && m !== null && (m as { type?: string }).type === "RECONNECT_REQUEST"
    )!;
    const staleAlphaSnapT1 = aSess
      .handleMessage("peer-c", req1)
      .outbound.find((m) => m.type === "SNAPSHOT_SYNC")!;
    expect(staleAlphaSnapT1).toBeDefined();
    cInternal.handleIncomingMessage("peer-a", staleAlphaSnapT1);
    expect(ctrlC.getSnapshot().errorMessage).toContain("INVALID_SNAPSHOT");
    expect(countReconnectReqs()).toBe(1);

    // 3. Lagging coordinator peer-a catches up to Turn 2 and sends STATE_HASH_ACK matching att -> MUST re-trigger RECONNECT_REQUEST #2!
    cInternal.handleIncomingMessage("peer-a", {
      protocolVersion: 3,
      roomId: "P16-STALE-COORD",
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-a",
      stateHash: t2StateA,
      chainHash: t2ChainA,
      slotsHash: t2Slots
    });
    expect(countReconnectReqs()).toBe(2);

    // 4. Another duplicate Turn 2 ACK from peer-a does NOT re-trigger again!
    cInternal.handleIncomingMessage("peer-a", {
      protocolVersion: 3,
      roomId: "P16-STALE-COORD",
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-a",
      stateHash: t2StateA,
      chainHash: t2ChainA,
      slotsHash: t2Slots
    });
    expect(countReconnectReqs()).toBe(2);

    // 5. Same (turn: 2, slotsHash) but NEW (stateHash, chainHash) from {peer-b, peer-d} -> MUST change attKey and trigger RECONNECT_REQUEST #3!
    //    (Reset aheadAckByPeer first so Pass 24 MAJOR #2's per-peer first-seen lock does not block synthetic reuse of peer-b/peer-d on Turn 2.)
    (
      ctrlC as unknown as {
        session: { aheadAckByPeer: Map<string, Map<number, unknown>> };
      }
    ).session.aheadAckByPeer.clear();
    const t2StateB = "4".repeat(64);
    const t2ChainB = "5".repeat(64);
    for (const pid of ["peer-b", "peer-d"] as const) {
      cInternal.handleIncomingMessage(pid, {
        protocolVersion: 3,
        roomId: "P16-STALE-COORD",
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: pid,
        stateHash: t2StateB,
        chainHash: t2ChainB,
        slotsHash: t2Slots
      });
    }
    expect(cInternal.lastAutoResyncKey).toBe(`2:${t2StateB}:${t2ChainB}:${t2Slots}:peer-b`);
    expect(countReconnectReqs()).toBe(3);

    ctrlA.dispose();
    ctrlB.dispose();
    ctrlC.dispose();
    ctrlD.dispose();
  });

  it("Carbon Pass 17 MAJOR #7: ignores non-coordinator stale SNAPSHOT_SYNC for resync retry, caps retries at 1 per (attKey, peerId), and resets on attKey change", async () => {
    const mapDef = getBuiltinMap("twin-fjords")!;
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    const makeCtrl = () =>
      new MultiplayerController({
        allowPreferredPeerIdForTesting: true,
        createTransport: (opts) =>
          new WebRtcMeshTransport({
            ...opts,
            createPeerConnection: rtcNet.createPeerConnection,
            createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
          })
      });

    const ctrlA = makeCtrl();
    const ctrlB = makeCtrl();
    const ctrlC = makeCtrl();
    const ctrlD = makeCtrl();

    await ctrlA.joinRoom({ roomCode: "P17-STALE-LIMIT", playerName: "Alpha", preferredPeerId: "peer-a" });
    await ctrlB.joinRoom({ roomCode: "P17-STALE-LIMIT", playerName: "Bravo", preferredPeerId: "peer-b" });
    await ctrlC.joinRoom({ roomCode: "P17-STALE-LIMIT", playerName: "Charlie", preferredPeerId: "peer-c" });
    await ctrlD.joinRoom({ roomCode: "P17-STALE-LIMIT", playerName: "Delta", preferredPeerId: "peer-d" });
    await flushAsync(28);

    ctrlA.startMatch(mapDef, 80002);
    await flushAsync(28);

    const aSess = (ctrlA as unknown as { session: P2PTurnSyncSession }).session;
    const dSess = (ctrlD as unknown as { session: P2PTurnSyncSession }).session;
    const cInternal = ctrlC as unknown as {
      transport: {
        broadcast: (payload: unknown) => number;
      };
      handleIncomingMessage: (from: string, payload: unknown) => void;
    };

    const cBroadcasts: unknown[] = [];
    cInternal.transport.broadcast = (payload: unknown) => {
      cBroadcasts.push(payload);
      return 1;
    };
    const countReconnectReqs = () =>
      cBroadcasts.filter(
        (m) => typeof m === "object" && m !== null && (m as { type?: string }).type === "RECONNECT_REQUEST"
      ).length;

    const t2State = "1".repeat(64);
    const t2Chain = "2".repeat(64);
    const t2Slots = "3".repeat(64);

    // 1. {peer-b, peer-d} attest Turn 2 -> RECONNECT_REQUEST #1 (att.coordinatorPeerId = peer-b, local expected = peer-a)
    for (const pid of ["peer-b", "peer-d"] as const) {
      cInternal.handleIncomingMessage(pid, {
        protocolVersion: 3,
        roomId: "P17-STALE-LIMIT",
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: pid,
        stateHash: t2State,
        chainHash: t2Chain,
        slotsHash: t2Slots
      });
    }
    expect(countReconnectReqs()).toBe(1);

    // 2. Non-slot unknown peer sends stale Turn 1 SNAPSHOT_SYNC -> rejected, MUST NOT be tracked in staleSnapshotPeersForResync!
    //    Eligible non-coordinator peer-d IS tracked (Pass 26 M4 for f+1 responders) and gets 1 capped retry!
    const strangerSnap1 = {
      protocolVersion: 3,
      roomId: "P17-STALE-LIMIT",
      type: "SNAPSHOT_SYNC",
      fromCoordinatorId: "peer-stranger",
      targetPeerId: "peer-c",
      state: dSess.getSnapshot().state,
      slots: dSess.getSnapshot().slots,
      turnHashChain: dSess.getSnapshot().turnHashChain,
      pendingBotTakeoverVotes: {}
    };
    cInternal.handleIncomingMessage("peer-stranger", strangerSnap1);
    cInternal.handleIncomingMessage("peer-stranger", {
      protocolVersion: 3,
      roomId: "P17-STALE-LIMIT",
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-stranger",
      stateHash: t2State,
      chainHash: t2Chain,
      slotsHash: t2Slots
    });
    expect(countReconnectReqs()).toBe(1);

    // 3. Coordinator peer-a sends stale Turn 1 SNAPSHOT_SYNC -> tracked; matching Turn 2 ACK -> RECONNECT_REQUEST #2 (1st retry)
    const req1 = cBroadcasts.find(
      (m) => typeof m === "object" && m !== null && (m as { type?: string }).type === "RECONNECT_REQUEST"
    )!;
    const aSnap1 = aSess
      .handleMessage("peer-c", req1)
      .outbound.find((m) => m.type === "SNAPSHOT_SYNC")!;
    cInternal.handleIncomingMessage("peer-a", aSnap1);
    cInternal.handleIncomingMessage("peer-a", {
      protocolVersion: 3,
      roomId: "P17-STALE-LIMIT",
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-a",
      stateHash: t2State,
      chainHash: t2Chain,
      slotsHash: t2Slots
    });
    expect(countReconnectReqs()).toBe(2);

    // 4. Coordinator peer-a sends stale Turn 1 SNAPSHOT_SYNC a SECOND time + matching Turn 2 ACK for SAME attKey -> MUST be capped at 1 retry!
    cInternal.handleIncomingMessage("peer-a", aSnap1);
    cInternal.handleIncomingMessage("peer-a", {
      protocolVersion: 3,
      roomId: "P17-STALE-LIMIT",
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-a",
      stateHash: t2State,
      chainHash: t2Chain,
      slotsHash: t2Slots
    });
    expect(countReconnectReqs()).toBe(2);

    // 5. New attKey clears retriedStaleResyncPeers so peer-a gets 1 fresh retry on the new attKey!
    const t3State = "7".repeat(64);
    const t3Chain = "8".repeat(64);
    for (const pid of ["peer-b", "peer-d"] as const) {
      cInternal.handleIncomingMessage(pid, {
        protocolVersion: 3,
        roomId: "P17-STALE-LIMIT",
        type: "STATE_HASH_ACK",
        turn: 3,
        peerId: pid,
        stateHash: t3State,
        chainHash: t3Chain,
        slotsHash: t2Slots
      });
    }
    expect(countReconnectReqs()).toBe(3);
    cInternal.handleIncomingMessage("peer-a", aSnap1);
    cInternal.handleIncomingMessage("peer-a", {
      protocolVersion: 3,
      roomId: "P17-STALE-LIMIT",
      type: "STATE_HASH_ACK",
      turn: 3,
      peerId: "peer-a",
      stateHash: t3State,
      chainHash: t3Chain,
      slotsHash: t2Slots
    });
    expect(countReconnectReqs()).toBe(4);

    ctrlA.dispose();
    ctrlB.dispose();
    ctrlC.dispose();
    ctrlD.dispose();
  });

  it("Carbon Pass 17 NECESSARY #3: requestReconnectSnapshot and handlePeerConnected invoke markRemotePeerConnected for evicted BOT slots (matching originalPeerId)", async () => {
    const mapDef = getBuiltinMap("twin-fjords")!;
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    const makeCtrl = () =>
      new MultiplayerController({
        allowPreferredPeerIdForTesting: true,
        createTransport: (opts) =>
          new WebRtcMeshTransport({
            ...opts,
            createPeerConnection: rtcNet.createPeerConnection,
            createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
          })
      });

    const ctrlA = makeCtrl();
    const ctrlB = makeCtrl();
    const ctrlC = makeCtrl();
    const ctrlD = makeCtrl();

    await ctrlA.joinRoom({ roomCode: "P17-BOT-RECONN", playerName: "Alpha", preferredPeerId: "peer-a" });
    await ctrlB.joinRoom({ roomCode: "P17-BOT-RECONN", playerName: "Bravo", preferredPeerId: "peer-b" });
    await ctrlC.joinRoom({ roomCode: "P17-BOT-RECONN", playerName: "Charlie", preferredPeerId: "peer-c" });
    await ctrlD.joinRoom({ roomCode: "P17-BOT-RECONN", playerName: "Delta", preferredPeerId: "peer-d" });
    await flushAsync(28);

    ctrlA.startMatch(mapDef, 80003);
    await flushAsync(28);

    const cInternal = ctrlC as unknown as {
      session: P2PTurnSyncSession;
      handlePeerDisconnected: (peerId: string) => void;
      handlePeerConnected: (peerId: string) => void;
      handleIncomingMessage: (from: string, payload: unknown) => void;
    };

    // Disconnect peer-a, then locally evict peer-a to BOT on ctrlC
    cInternal.handlePeerDisconnected("peer-a");
    ctrlC.voteBotTakeover("clan-bjorn");
    cInternal.handleIncomingMessage("peer-b", {
      protocolVersion: 3,
      roomId: "P17-BOT-RECONN",
      type: "VOTE_BOT_TAKEOVER",
      turn: 1,
      targetFactionId: "clan-bjorn",
      voterPeerId: "peer-b"
    });
    expect(ctrlC.getSnapshot().session!.slots.find((s) => s.originalPeerId === "peer-a")?.controller).toBe("BOT");

    const sessInternal = cInternal.session as unknown as {
      connectedRemotePeers: Set<string>;
    };
    expect(sessInternal.connectedRemotePeers.has("peer-a")).toBe(false);

    // 1. handlePeerConnected("peer-a") MUST invoke markRemotePeerConnected even though peer-a's slot is BOT!
    cInternal.handlePeerConnected("peer-a");
    expect(sessInternal.connectedRemotePeers.has("peer-a")).toBe(true);

    // 2. Disconnect again -> removed, then requestReconnectSnapshot() while peer-a is in transport.getConnectedPeers() MUST restore it!
    cInternal.handlePeerDisconnected("peer-a");
    expect(sessInternal.connectedRemotePeers.has("peer-a")).toBe(false);
    ctrlC.requestReconnectSnapshot();
    expect(sessInternal.connectedRemotePeers.has("peer-a")).toBe(true);

    ctrlA.dispose();
    ctrlB.dispose();
    ctrlC.dispose();
    ctrlD.dispose();
  });

  it("Carbon Pass 23 MAJOR #2 (client): includes coordinatorPeerId in attKey so coordinator promotion updates lastAutoResyncKey and re-emits RECONNECT_REQUEST without duplicate", async () => {
    const mapDef = getBuiltinMap("twin-fjords")!;
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    const makeCtrl = () =>
      new MultiplayerController({
        allowPreferredPeerIdForTesting: true,
        createTransport: (opts) =>
          new WebRtcMeshTransport({
            ...opts,
            createPeerConnection: rtcNet.createPeerConnection,
            createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
          })
      });

    const ctrlA = makeCtrl();
    const ctrlB = makeCtrl();
    const ctrlC = makeCtrl();
    const ctrlD = makeCtrl();

    await ctrlA.joinRoom({ roomCode: "P23-COORD-KEY", playerName: "Alpha", preferredPeerId: "peer-a" });
    await ctrlB.joinRoom({ roomCode: "P23-COORD-KEY", playerName: "Bravo", preferredPeerId: "peer-b" });
    await ctrlC.joinRoom({ roomCode: "P23-COORD-KEY", playerName: "Charlie", preferredPeerId: "peer-c" });
    await ctrlD.joinRoom({ roomCode: "P23-COORD-KEY", playerName: "Delta", preferredPeerId: "peer-d" });
    await flushAsync(28);

    ctrlA.startMatch(mapDef, 80236);
    await flushAsync(28);

    const cInternal = ctrlC as unknown as {
      lastAutoResyncKey: string;
      transport: {
        broadcast: (payload: unknown) => number;
      };
      handleIncomingMessage: (from: string, payload: unknown) => void;
    };

    const cBroadcasts: unknown[] = [];
    cInternal.transport.broadcast = (payload: unknown) => {
      cBroadcasts.push(payload);
      return 1;
    };
    const countReconnectReqs = () =>
      cBroadcasts.filter(
        (m) => typeof m === "object" && m !== null && (m as { type?: string }).type === "RECONNECT_REQUEST"
      ).length;

    const t2State = "a".repeat(64);
    const t2Chain = "b".repeat(64);
    const t2Slots = "c".repeat(64);

    // 1. {peer-b, peer-d} attest Turn 2 -> coordinatorPeerId = peer-b -> RECONNECT_REQUEST #1
    for (const pid of ["peer-b", "peer-d"] as const) {
      cInternal.handleIncomingMessage(pid, {
        protocolVersion: 3,
        roomId: "P23-COORD-KEY",
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: pid,
        stateHash: t2State,
        chainHash: t2Chain,
        slotsHash: t2Slots
      });
    }
    expect(countReconnectReqs()).toBe(1);
    expect(cInternal.lastAutoResyncKey).toBe(`2:${t2State}:${t2Chain}:${t2Slots}:peer-b`);

    // 2. peer-a's Turn 2 ACK arrives -> promotes coordinatorPeerId to peer-a -> session re-emits RECONNECT_REQUEST #2 (deduplicated, not 3!) and attKey updates!
    cInternal.handleIncomingMessage("peer-a", {
      protocolVersion: 3,
      roomId: "P23-COORD-KEY",
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-a",
      stateHash: t2State,
      chainHash: t2Chain,
      slotsHash: t2Slots
    });
    expect(countReconnectReqs()).toBe(2);
    expect(cInternal.lastAutoResyncKey).toBe(`2:${t2State}:${t2Chain}:${t2Slots}:peer-a`);

    // 3. Duplicate Turn 2 ACK from peer-a does NOT fire RECONNECT_REQUEST #3
    cInternal.handleIncomingMessage("peer-a", {
      protocolVersion: 3,
      roomId: "P23-COORD-KEY",
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-a",
      stateHash: t2State,
      chainHash: t2Chain,
      slotsHash: t2Slots
    });
    expect(countReconnectReqs()).toBe(2);

    ctrlA.dispose();
    ctrlB.dispose();
    ctrlC.dispose();
    ctrlD.dispose();
  });

  it("Carbon Pass 23 NECESSARY #1 (client): sessionEmittedReconnect deduplicates RECONNECT_REQUEST and calls notify() when markRemotePeerConnected mutates slots/coordinatorPeerId", async () => {
    const mapDef = getBuiltinMap("twin-fjords")!;
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    const makeCtrl = () =>
      new MultiplayerController({
        allowPreferredPeerIdForTesting: true,
        createTransport: (opts) =>
          new WebRtcMeshTransport({
            ...opts,
            createPeerConnection: rtcNet.createPeerConnection,
            createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
          })
      });

    const ctrlA = makeCtrl();
    const ctrlB = makeCtrl();
    const ctrlC = makeCtrl();
    const ctrlD = makeCtrl();

    await ctrlA.joinRoom({ roomCode: "P23-SESS-EMIT", playerName: "Alpha", preferredPeerId: "peer-a" });
    await ctrlB.joinRoom({ roomCode: "P23-SESS-EMIT", playerName: "Bravo", preferredPeerId: "peer-b" });
    await ctrlC.joinRoom({ roomCode: "P23-SESS-EMIT", playerName: "Charlie", preferredPeerId: "peer-c" });
    await ctrlD.joinRoom({ roomCode: "P23-SESS-EMIT", playerName: "Delta", preferredPeerId: "peer-d" });
    await flushAsync(28);

    ctrlA.startMatch(mapDef, 80237);
    await flushAsync(28);

    const cInternal = ctrlC as unknown as {
      session: P2PTurnSyncSession;
      transport: {
        broadcast: (payload: unknown) => number;
        getConnectedPeers: () => readonly string[];
      };
      handleIncomingMessage: (from: string, payload: unknown) => void;
    };

    const cBroadcasts: unknown[] = [];
    cInternal.transport.broadcast = (payload: unknown) => {
      cBroadcasts.push(payload);
      return 1;
    };
    const countReconnectReqs = () =>
      cBroadcasts.filter(
        (m) => typeof m === "object" && m !== null && (m as { type?: string }).type === "RECONNECT_REQUEST"
      ).length;

    // 1. Mark peer-a disconnected ONLY inside session (while transport still reports peer-a connected),
    //    and put session in awaitingReconnectSync = true via requestReconnect()
    cInternal.session.handlePeerDisconnected("peer-a");
    ctrlC.requestReconnectSnapshot();
    // Mark peer-a disconnected again inside session after requestReconnectSnapshot synced it, so session.coordinatorPeerId = "peer-b"
    cInternal.session.handlePeerDisconnected("peer-a");
    expect(cInternal.session.getSnapshot().coordinatorPeerId).toBe("peer-b");

    const reqCountBefore = countReconnectReqs();
    const observedCoordinators: Array<string | null> = [];
    const unsub = ctrlC.subscribe((snap) => {
      observedCoordinators.push(snap.coordinatorPeerId);
    });

    const t2State = "e".repeat(64);
    const t2Chain = "f".repeat(64);
    const t2Slots = "9".repeat(64);

    // 2. Deliver peer-b's Turn 2 ACK (1/3 -> not majority yet), then peer-d's Turn 2 ACK (2/3 -> majority forms!)
    //    Because session was ALREADY awaitingReconnectSync, session.handleMessage("peer-d", ack2) emits RECONNECT_REQUEST directly
    //    -> sessionEmittedReconnect === true!
    cInternal.handleIncomingMessage("peer-b", {
      protocolVersion: 3,
      roomId: "P23-SESS-EMIT",
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-b",
      stateHash: t2State,
      chainHash: t2Chain,
      slotsHash: t2Slots
    });
    expect(countReconnectReqs()).toBe(reqCountBefore);

    cInternal.handleIncomingMessage("peer-d", {
      protocolVersion: 3,
      roomId: "P23-SESS-EMIT",
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-d",
      stateHash: t2State,
      chainHash: t2Chain,
      slotsHash: t2Slots
    });

    // Deduplication: exactly 1 RECONNECT_REQUEST emitted (from session, NOT a second one from mpController!)
    expect(countReconnectReqs()).toBe(reqCountBefore + 1);

    // notify() MUST have fired after markRemotePeerConnected("peer-a") restored peer-a -> coordinatorPeerId immediately "peer-a"!
    expect(cInternal.session.getSnapshot().coordinatorPeerId).toBe("peer-a");
    expect(ctrlC.getSnapshot().coordinatorPeerId).toBe("peer-a");
    expect(observedCoordinators[observedCoordinators.length - 1]).toBe("peer-a");

    unsub();
    ctrlA.dispose();
    ctrlB.dispose();
    ctrlC.dispose();
    ctrlD.dispose();
  });

  it("Carbon Pass 24 MAJOR #2 (client): seenAutoResyncKeys prevents oscillation re-triggers and lastStaleResyncBaseKey preserves retriedStaleResyncPeers across coordinatorPeerId flips", async () => {
    const mapDef = getBuiltinMap("twin-fjords")!;
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    const makeCtrl = () =>
      new MultiplayerController({
        allowPreferredPeerIdForTesting: true,
        createTransport: (opts) =>
          new WebRtcMeshTransport({
            ...opts,
            createPeerConnection: rtcNet.createPeerConnection,
            createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
          })
      });

    const ctrlA = makeCtrl();
    const ctrlB = makeCtrl();
    const ctrlC = makeCtrl();
    const ctrlD = makeCtrl();

    await ctrlA.joinRoom({ roomCode: "P24-OSC-CAP", playerName: "Alpha", preferredPeerId: "peer-a" });
    await ctrlB.joinRoom({ roomCode: "P24-OSC-CAP", playerName: "Bravo", preferredPeerId: "peer-b" });
    await ctrlC.joinRoom({ roomCode: "P24-OSC-CAP", playerName: "Charlie", preferredPeerId: "peer-c" });
    await ctrlD.joinRoom({ roomCode: "P24-OSC-CAP", playerName: "Delta", preferredPeerId: "peer-d" });
    await flushAsync(28);

    ctrlA.startMatch(mapDef, 80248);
    await flushAsync(28);

    const cInternal = ctrlC as unknown as {
      session: P2PTurnSyncSession;
      retriedStaleResyncPeers: Set<string>;
      staleSnapshotPeersForResync: Set<string>;
      transport: {
        broadcast: (payload: unknown) => number;
      };
      handleIncomingMessage: (from: string, payload: unknown) => void;
    };

    const cBroadcasts: unknown[] = [];
    cInternal.transport.broadcast = (payload: unknown) => {
      cBroadcasts.push(payload);
      return 1;
    };
    const countReconnectReqs = () =>
      cBroadcasts.filter(
        (m) => typeof m === "object" && m !== null && (m as { type?: string }).type === "RECONNECT_REQUEST"
      ).length;

    const t2State = "a".repeat(64);
    const t2Chain = "b".repeat(64);
    const t2Slots = "c".repeat(64);

    // 1. {peer-b, peer-d} attest Turn 2 -> coord = peer-b -> RECONNECT_REQUEST #1
    for (const pid of ["peer-b", "peer-d"] as const) {
      cInternal.handleIncomingMessage(pid, {
        protocolVersion: 3,
        roomId: "P24-OSC-CAP",
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: pid,
        stateHash: t2State,
        chainHash: t2Chain,
        slotsHash: t2Slots
      });
    }
    expect(countReconnectReqs()).toBe(1);

    // Mark peer-a as already retried for this stale base key (keyed as staleBaseKey\0peerId per Pass 27 MINOR #1)
    const t2BaseKey = `2:${t2State}:${t2Chain}:${t2Slots}`;
    cInternal.retriedStaleResyncPeers.add(`${t2BaseKey}\0peer-a`);

    // 2. peer-a sends matching Turn 2 ACK -> coord flips to peer-a (RECONNECT_REQUEST #2),
    //    AND retriedStaleResyncPeers MUST NOT be cleared because staleBaseKey did NOT change!
    cInternal.handleIncomingMessage("peer-a", {
      protocolVersion: 3,
      roomId: "P24-OSC-CAP",
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-a",
      stateHash: t2State,
      chainHash: t2Chain,
      slotsHash: t2Slots
    });
    expect(countReconnectReqs()).toBe(2);
    expect(cInternal.retriedStaleResyncPeers.has(`${t2BaseKey}\0peer-a`)).toBe(true);

    // 3. Oscillating peer-a's slotsHash flips coord back to peer-b (already in seenAutoResyncKeys!)
    //    and then back to peer-a (already in seenAutoResyncKeys!) -> ZERO extra RECONNECT_REQUESTs & retriedStaleResyncPeers preserved!
    cInternal.handleIncomingMessage("peer-a", {
      protocolVersion: 3,
      roomId: "P24-OSC-CAP",
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-a",
      stateHash: t2State,
      chainHash: t2Chain,
      slotsHash: "d".repeat(64)
    });
    cInternal.handleIncomingMessage("peer-a", {
      protocolVersion: 3,
      roomId: "P24-OSC-CAP",
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-a",
      stateHash: t2State,
      chainHash: t2Chain,
      slotsHash: t2Slots
    });
    expect(countReconnectReqs()).toBe(2);
    expect(cInternal.retriedStaleResyncPeers.has(`${t2BaseKey}\0peer-a`)).toBe(true);

    ctrlA.dispose();
    ctrlB.dispose();
    ctrlC.dispose();
    ctrlD.dispose();
  });

  it("Carbon Pass 24 NECESSARY #1 (client): unicasts RECONNECT_REQUEST replies (including historical STATE_HASH_ACK) strictly to fromPeerId so synchronized peers at Turn 4 receive 0 STALE_TURN violations", async () => {
    const mapDef = getBuiltinMap("twin-fjords")!;
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    const makeCtrl = () =>
      new MultiplayerController({
        allowPreferredPeerIdForTesting: true,
        createTransport: (opts) =>
          new WebRtcMeshTransport({
            ...opts,
            createPeerConnection: rtcNet.createPeerConnection,
            createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
          })
      });

    const ctrlA = makeCtrl();
    const ctrlB = makeCtrl();
    const ctrlC = makeCtrl();

    await ctrlA.joinRoom({ roomCode: "P24-UNICAST", playerName: "Alpha", preferredPeerId: "peer-a" });
    await ctrlB.joinRoom({ roomCode: "P24-UNICAST", playerName: "Bravo", preferredPeerId: "peer-b" });
    await ctrlC.joinRoom({ roomCode: "P24-UNICAST", playerName: "Charlie", preferredPeerId: "peer-c" });
    await flushAsync(28);

    ctrlA.startMatch(mapDef, 80249);
    await flushAsync(28);

    // Advance all 3 peers from Turn 1 -> Turn 4 cleanly
    for (let t = 1; t <= 3; t++) {
      ctrlA.commitTurn([]);
      ctrlB.commitTurn([]);
      ctrlC.commitTurn([]);
      await flushAsync(28);
    }
    expect(ctrlA.getSnapshot().session?.turn).toBe(4);
    expect(ctrlB.getSnapshot().session?.turn).toBe(4);
    expect(ctrlC.getSnapshot().session?.turn).toBe(4);

    const aInternal = ctrlA as unknown as {
      transport: {
        broadcast: (payload: unknown) => number;
        sendToPeer: (peerId: string, payload: unknown) => boolean;
      };
      handleIncomingMessage: (from: string, payload: unknown) => void;
    };
    const origBroadcast = aInternal.transport.broadcast.bind(aInternal.transport);
    const origSendToPeer = aInternal.transport.sendToPeer.bind(aInternal.transport);

    const broadcastTypes: string[] = [];
    const unicastCalls: Array<{ target: string; type: string; turn?: number }> = [];
    aInternal.transport.broadcast = (payload: unknown) => {
      if (typeof payload === "object" && payload !== null && "type" in payload) {
        broadcastTypes.push(String((payload as { type: unknown }).type));
      }
      return origBroadcast(payload);
    };
    aInternal.transport.sendToPeer = (peerId: string, payload: unknown) => {
      if (typeof payload === "object" && payload !== null && "type" in payload) {
        const rec = payload as { type: unknown; turn?: number };
        unicastCalls.push({
          target: peerId,
          type: String(rec.type),
          ...(rec.turn !== undefined ? { turn: rec.turn } : {})
        });
      }
      return origSendToPeer(peerId, payload);
    };

    // Diverged peer-c sends RECONNECT_REQUEST(lastTurn=2, wrong lastChainHash) to peer-a at Turn 4
    const cFactionId = ctrlA.getSnapshot().session!.slots.find((s) => s.peerId === "peer-c")!.factionId;
    aInternal.handleIncomingMessage("peer-c", {
      protocolVersion: 3,
      roomId: "P24-UNICAST",
      type: "RECONNECT_REQUEST",
      peerId: "peer-c",
      factionId: cFactionId,
      lastTurn: 2,
      lastChainHash: "f".repeat(64)
    });
    await flushAsync(20);

    // 1. Historical Turn 2 STATE_HASH_ACK MUST be unicast strictly to peer-c, NEVER broadcast!
    expect(broadcastTypes).toEqual([]);
    expect(unicastCalls).toContainEqual({
      target: "peer-c",
      type: "STATE_HASH_ACK",
      turn: 2
    });
    // 2. Synchronized peer-b at Turn 4 MUST have 0 STALE_TURN violations!
    const bViolations = ctrlB.getSnapshot().session!.violations;
    expect(bViolations.filter((v) => v.code === "STALE_TURN")).toEqual([]);

    ctrlA.dispose();
    ctrlB.dispose();
    ctrlC.dispose();
  });

  it("Carbon Pass 25 NECESSARY #2 (client): DESYNCED peer in N=3 (f=1) automatically unfreezes to Turn 2 PLANNING via tryResolveVerifiedNextTurnFromDesync on gossiped reveal + STATE_HASH_ACK(2) with 0 user clicks and 0 SNAPSHOT_SYNCs", async () => {
    const mapDef = getBuiltinMap("twin-fjords")!;
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    const makeCtrl = () =>
      new MultiplayerController({
        allowPreferredPeerIdForTesting: true,
        createTransport: (opts) =>
          new WebRtcMeshTransport({
            ...opts,
            createPeerConnection: rtcNet.createPeerConnection,
            createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
          })
      });

    const ctrlA = makeCtrl();
    const ctrlB = makeCtrl();
    const ctrlC = makeCtrl();

    await ctrlA.joinRoom({ roomCode: "P25-AUTO-UNFREEZE", playerName: "Alpha", preferredPeerId: "peer-a" });
    await ctrlB.joinRoom({ roomCode: "P25-AUTO-UNFREEZE", playerName: "Bravo", preferredPeerId: "peer-b" });
    await ctrlC.joinRoom({ roomCode: "P25-AUTO-UNFREEZE", playerName: "Charlie", preferredPeerId: "peer-c" });
    await flushAsync(28);

    ctrlA.startMatch(mapDef, 80251);
    await flushAsync(28);

    const bInternal = ctrlB as unknown as {
      session: P2PTurnSyncSession;
      handleIncomingMessage: (from: string, payload: unknown) => void;
    };
    const cInternal = ctrlC as unknown as {
      transport: {
        broadcast: (payload: unknown) => number;
        sendToPeer: (peerId: string, payload: unknown) => boolean;
      };
    };
    const origCBroadcast = cInternal.transport.broadcast.bind(cInternal.transport);
    const origCSendToPeer = cInternal.transport.sendToPeer.bind(cInternal.transport);

    // Intercept peer-c's TURN_REVEAL so it goes ONLY to peer-a (withheld from peer-b),
    // and track whether any SNAPSHOT_SYNC ever reaches peer-b.
    let snapshotsSentToB = 0;
    const origBHandle = bInternal.handleIncomingMessage.bind(ctrlB);
    bInternal.handleIncomingMessage = (from: string, payload: unknown) => {
      if (
        typeof payload === "object" &&
        payload !== null &&
        (payload as { type?: string }).type === "SNAPSHOT_SYNC"
      ) {
        snapshotsSentToB++;
      }
      origBHandle(from, payload);
    };

    let poisonedBravo = false;
    cInternal.transport.broadcast = (payload: unknown) => {
      if (typeof payload === "object" && payload !== null) {
        const msgType = (payload as { type?: string }).type;
        if (msgType === "TURN_REVEAL") {
          const revPeer = (payload as { peerId?: string }).peerId;
          if (!poisonedBravo && revPeer === "peer-c") {
            poisonedBravo = true;
            // First poison peer-b into DESYNCED at Turn 1 with a bogus Turn 1 ACK!
            origCSendToPeer("peer-b", {
              protocolVersion: 3,
              roomId: "P25-AUTO-UNFREEZE",
              type: "STATE_HASH_ACK",
              turn: 1,
              peerId: "peer-c",
              stateHash: "e".repeat(64),
              chainHash: "f".repeat(64),
              slotsHash: "1".repeat(64)
            });
          }
          // Send peer-c's genuine TURN_REVEAL ONLY to peer-a (withhold from peer-b)!
          origCSendToPeer("peer-a", payload);
          return 1;
        }
        if (msgType === "STATE_HASH_ACK") {
          // Byzantine peer-c withholds Turn 2 STATE_HASH_ACK from peer-b so peer-b has NO majority ACK (only peer-a's 1/2)!
          origCSendToPeer("peer-a", payload);
          return 1;
        }
      }
      return origCBroadcast(payload);
    };

    // All 3 peers commit Turn 1 -> peer-a gossips peer-c's reveal & resolves Turn 1 -> Turn 2 broadcasting STATE_HASH_ACK(2)
    ctrlA.commitTurn([]);
    ctrlB.commitTurn([]);
    await flushAsync(16);
    ctrlC.commitTurn([]);
    await flushAsync(40);

    // Peer-b MUST have automatically unfrozen from DESYNCED to Turn 2 PLANNING with 0 user clicks & 0 SNAPSHOT_SYNCs!
    expect(ctrlA.getSnapshot().session?.turn).toBe(2);
    expect(ctrlB.getSnapshot().session?.turn).toBe(2);
    expect(ctrlB.getSnapshot().session?.phase).toBe("PLANNING");
    expect(ctrlB.getSnapshot().session?.stateHash).toBe(ctrlA.getSnapshot().session?.stateHash);
    expect(snapshotsSentToB).toBe(0);

    ctrlA.dispose();
    ctrlB.dispose();
    ctrlC.dispose();
  });

  it("Carbon Pass 25 MINOR #2 (client): advancing staleBaseKey resets retriedStaleResyncPeers BEFORE evaluating wasStalePeerCaughtUp so the advancing peer is not pre-marked as retried for the new base key", async () => {
    const mapDef = getBuiltinMap("twin-fjords")!;
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    const makeCtrl = () =>
      new MultiplayerController({
        allowPreferredPeerIdForTesting: true,
        createTransport: (opts) =>
          new WebRtcMeshTransport({
            ...opts,
            createPeerConnection: rtcNet.createPeerConnection,
            createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
          })
      });

    const ctrlA = makeCtrl();
    const ctrlB = makeCtrl();
    const ctrlC = makeCtrl();
    const ctrlD = makeCtrl();

    await ctrlA.joinRoom({ roomCode: "P25-STALE-KEY", playerName: "Alpha", preferredPeerId: "peer-a" });
    await ctrlB.joinRoom({ roomCode: "P25-STALE-KEY", playerName: "Bravo", preferredPeerId: "peer-b" });
    await ctrlC.joinRoom({ roomCode: "P25-STALE-KEY", playerName: "Charlie", preferredPeerId: "peer-c" });
    await ctrlD.joinRoom({ roomCode: "P25-STALE-KEY", playerName: "Delta", preferredPeerId: "peer-d" });
    await flushAsync(28);

    ctrlA.startMatch(mapDef, 80252);
    await flushAsync(28);

    const cInternal = ctrlC as unknown as {
      staleSnapshotPeersForResync: Set<string>;
      retriedStaleResyncPeers: Set<string>;
      lastStaleResyncBaseKey: string;
      transport: { broadcast: (payload: unknown) => number };
      handleIncomingMessage: (from: string, payload: unknown) => void;
    };
    cInternal.transport.broadcast = () => 1;

    const t2State = "a".repeat(64);
    const t2Chain = "b".repeat(64);
    const t2Slots = "c".repeat(64);
    const t3State = "1".repeat(64);
    const t3Chain = "2".repeat(64);
    const t3Slots = "3".repeat(64);

    // 1. Form Turn 2 majority via {peer-b, peer-d}
    for (const pid of ["peer-b", "peer-d"] as const) {
      cInternal.handleIncomingMessage(pid, {
        protocolVersion: 3,
        roomId: "P25-STALE-KEY",
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: pid,
        stateHash: t2State,
        chainHash: t2Chain,
        slotsHash: t2Slots
      });
    }
    const t2BaseKey = `2:${t2State}:${t2Chain}:${t2Slots}`;
    const t3BaseKey = `3:${t3State}:${t3Chain}:${t3Slots}`;
    expect(cInternal.lastStaleResyncBaseKey).toBe(t2BaseKey);

    // Mark peer-a as having sent a stale snapshot during Turn 2 majority (keyed as staleBaseKey\0peerId per Pass 27 MINOR #1)
    cInternal.staleSnapshotPeersForResync.add(`${t2BaseKey}\0peer-a`);

    // 2. peer-b sends Turn 3 ACK (1/3), then peer-a sends Turn 3 ACK -> forms Turn 3 majority (NEW staleBaseKey!)
    cInternal.handleIncomingMessage("peer-b", {
      protocolVersion: 3,
      roomId: "P25-STALE-KEY",
      type: "STATE_HASH_ACK",
      turn: 3,
      peerId: "peer-b",
      stateHash: t3State,
      chainHash: t3Chain,
      slotsHash: t3Slots
    });
    cInternal.handleIncomingMessage("peer-a", {
      protocolVersion: 3,
      roomId: "P25-STALE-KEY",
      type: "STATE_HASH_ACK",
      turn: 3,
      peerId: "peer-a",
      stateHash: t3State,
      chainHash: t3Chain,
      slotsHash: t3Slots
    });

    // New staleBaseKey MUST be Turn 3, and peer-a MUST NOT be pre-populated in retriedStaleResyncPeers for Turn 3!
    expect(cInternal.lastStaleResyncBaseKey).toBe(t3BaseKey);
    expect(cInternal.retriedStaleResyncPeers.has(`${t3BaseKey}\0peer-a`)).toBe(false);
    expect(cInternal.staleSnapshotPeersForResync.has(`${t3BaseKey}\0peer-a`)).toBe(false);

    ctrlA.dispose();
    ctrlB.dispose();
    ctrlC.dispose();
    ctrlD.dispose();
  });

  it("Carbon Pass 26 M4 (client): records staleSnapshotPeersForResync for ANY eligible remote peer slot (non-coordinator f+1 responder) and retries when it catches up", async () => {
    const mapDef = getBuiltinMap("twin-fjords")!;
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    const makeCtrl = () =>
      new MultiplayerController({
        allowPreferredPeerIdForTesting: true,
        createTransport: (opts) =>
          new WebRtcMeshTransport({
            ...opts,
            createPeerConnection: rtcNet.createPeerConnection,
            createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
          })
      });

    const ctrlA = makeCtrl();
    const ctrlB = makeCtrl();
    const ctrlC = makeCtrl();
    const ctrlD = makeCtrl();

    await ctrlA.joinRoom({ roomCode: "P26-M4-RESPONDER", playerName: "Alpha", preferredPeerId: "peer-alpha" });
    await ctrlB.joinRoom({ roomCode: "P26-M4-RESPONDER", playerName: "Bravo", preferredPeerId: "peer-bravo" });
    await ctrlC.joinRoom({ roomCode: "P26-M4-RESPONDER", playerName: "Charlie", preferredPeerId: "peer-charlie" });
    await ctrlD.joinRoom({ roomCode: "P26-M4-RESPONDER", playerName: "Delta", preferredPeerId: "peer-delta" });
    await flushAsync(28);

    ctrlA.startMatch(mapDef, 80261);
    await flushAsync(28);

    const bSess = (ctrlB as unknown as { session: P2PTurnSyncSession }).session;
    const dInternal = ctrlD as unknown as {
      transport: { broadcast: (payload: unknown) => number };
      handleIncomingMessage: (from: string, payload: unknown) => void;
    };

    const dBroadcasts: unknown[] = [];
    dInternal.transport.broadcast = (payload: unknown) => {
      dBroadcasts.push(payload);
      return 1;
    };
    const countReconnectReqs = () =>
      dBroadcasts.filter(
        (m) => typeof m === "object" && m !== null && (m as { type?: string }).type === "RECONNECT_REQUEST"
      ).length;

    const t2State = "1".repeat(64);
    const t2Chain = "2".repeat(64);
    const t2Slots = "3".repeat(64);

    // 1. {peer-alpha, peer-charlie} attest Turn 2 -> localExpectedCoordinator = peer-alpha, att.coordinatorPeerId = peer-alpha!
    //    Connected Byzantine peer-alpha blackholes RECONNECT_REQUEST #1.
    for (const pid of ["peer-alpha", "peer-charlie"] as const) {
      dInternal.handleIncomingMessage(pid, {
        protocolVersion: 3,
        roomId: "P26-M4-RESPONDER",
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: pid,
        stateHash: t2State,
        chainHash: t2Chain,
        slotsHash: t2Slots
      });
    }
    expect(countReconnectReqs()).toBe(1);

    // 2. Responder #2 peer-bravo (neither localExpectedCoordinator nor att.coordinatorPeerId!) sends stale Turn 1 SNAPSHOT_SYNC before catching up!
    const req1 = dBroadcasts.find(
      (m) => typeof m === "object" && m !== null && (m as { type?: string }).type === "RECONNECT_REQUEST"
    )!;
    const bravoSnap1 = bSess
      .handleMessage("peer-delta", req1)
      .outbound.find((m) => m.type === "SNAPSHOT_SYNC")!;
    expect(bravoSnap1).toBeDefined();
    dInternal.handleIncomingMessage("peer-bravo", bravoSnap1);

    // 3. Peer-bravo catches up and sends matching Turn 2 STATE_HASH_ACK -> peer-delta MUST retry RECONNECT_REQUEST #2!
    dInternal.handleIncomingMessage("peer-bravo", {
      protocolVersion: 3,
      roomId: "P26-M4-RESPONDER",
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-bravo",
      stateHash: t2State,
      chainHash: t2Chain,
      slotsHash: t2Slots
    });
    expect(countReconnectReqs()).toBe(2);

    ctrlA.dispose();
    ctrlB.dispose();
    ctrlC.dispose();
    ctrlD.dispose();
  });

  it("Carbon Pass 26 N1 (client): keying retriedStaleResyncPeers by staleBaseKey:peerId blocks Turn 3 <-> Turn 2 oscillation amplification while allowing 1 fresh retry per new staleBaseKey", async () => {
    const mapDef = getBuiltinMap("twin-fjords")!;
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    const makeCtrl = () =>
      new MultiplayerController({
        allowPreferredPeerIdForTesting: true,
        createTransport: (opts) =>
          new WebRtcMeshTransport({
            ...opts,
            createPeerConnection: rtcNet.createPeerConnection,
            createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
          })
      });

    const ctrlA = makeCtrl();
    const ctrlB = makeCtrl();
    const ctrlC = makeCtrl();
    const ctrlD = makeCtrl();

    await ctrlA.joinRoom({ roomCode: "P26-N1-OSCILLATE", playerName: "Alpha", preferredPeerId: "peer-a" });
    await ctrlB.joinRoom({ roomCode: "P26-N1-OSCILLATE", playerName: "Bravo", preferredPeerId: "peer-b" });
    await ctrlC.joinRoom({ roomCode: "P26-N1-OSCILLATE", playerName: "Charlie", preferredPeerId: "peer-c" });
    await ctrlD.joinRoom({ roomCode: "P26-N1-OSCILLATE", playerName: "Delta", preferredPeerId: "peer-d" });
    await flushAsync(28);

    ctrlA.startMatch(mapDef, 80262);
    await flushAsync(28);

    const aSess = (ctrlA as unknown as { session: P2PTurnSyncSession }).session;
    const cInternal = ctrlC as unknown as {
      transport: { broadcast: (payload: unknown) => number };
      handleIncomingMessage: (from: string, payload: unknown) => void;
    };

    const cBroadcasts: unknown[] = [];
    cInternal.transport.broadcast = (payload: unknown) => {
      cBroadcasts.push(payload);
      return 1;
    };
    const countReconnectReqs = () =>
      cBroadcasts.filter(
        (m) => typeof m === "object" && m !== null && (m as { type?: string }).type === "RECONNECT_REQUEST"
      ).length;

    const t2State = "a".repeat(64);
    const t2Chain = "b".repeat(64);
    const t2Slots = "c".repeat(64);
    const t3State = "1".repeat(64);
    const t3Chain = "2".repeat(64);
    const t3Slots = "3".repeat(64);

    // 1. {peer-b, peer-d} attest Turn 2 -> RECONNECT_REQUEST #1
    for (const pid of ["peer-b", "peer-d"] as const) {
      cInternal.handleIncomingMessage(pid, {
        protocolVersion: 3,
        roomId: "P26-N1-OSCILLATE",
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: pid,
        stateHash: t2State,
        chainHash: t2Chain,
        slotsHash: t2Slots
      });
    }
    expect(countReconnectReqs()).toBe(1);

    const req1 = cBroadcasts.find(
      (m) => typeof m === "object" && m !== null && (m as { type?: string }).type === "RECONNECT_REQUEST"
    )!;
    const aSnap1 = aSess
      .handleMessage("peer-c", req1)
      .outbound.find((m) => m.type === "SNAPSHOT_SYNC")!;

    // 2. peer-a sends stale Turn 1 SNAPSHOT_SYNC + Turn 2 ACK -> RECONNECT_REQUEST #2 (uses up peer-a's 1 retry for base2)
    cInternal.handleIncomingMessage("peer-a", aSnap1);
    cInternal.handleIncomingMessage("peer-a", {
      protocolVersion: 3,
      roomId: "P26-N1-OSCILLATE",
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-a",
      stateHash: t2State,
      chainHash: t2Chain,
      slotsHash: t2Slots
    });
    expect(countReconnectReqs()).toBe(2);

    // 3. Attacker oscillates majority to Turn 3 ({peer-a, peer-b}) -> RECONNECT_REQUEST #3, then breaks Turn 3 by having peer-a overwrite Turn 3 ACK with conflicting hash so majority drops back to Turn 2!
    for (const pid of ["peer-a", "peer-b"] as const) {
      cInternal.handleIncomingMessage(pid, {
        protocolVersion: 3,
        roomId: "P26-N1-OSCILLATE",
        type: "STATE_HASH_ACK",
        turn: 3,
        peerId: pid,
        stateHash: t3State,
        chainHash: t3Chain,
        slotsHash: t3Slots
      });
    }
    expect(countReconnectReqs()).toBe(3);

    // Break Turn 3 majority -> highestMajority falls back to Turn 2!
    cInternal.handleIncomingMessage("peer-a", {
      protocolVersion: 3,
      roomId: "P26-N1-OSCILLATE",
      type: "STATE_HASH_ACK",
      turn: 3,
      peerId: "peer-a",
      stateHash: "9".repeat(64),
      chainHash: "8".repeat(64),
      slotsHash: t3Slots
    });

    // 4. Now peer-a sends ANOTHER stale Turn 1 SNAPSHOT_SYNC + Turn 2 ACK -> MUST emit ZERO extra RECONNECT_REQUESTs!
    cInternal.handleIncomingMessage("peer-a", aSnap1);
    cInternal.handleIncomingMessage("peer-a", {
      protocolVersion: 3,
      roomId: "P26-N1-OSCILLATE",
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-a",
      stateHash: t2State,
      chainHash: t2Chain,
      slotsHash: t2Slots
    });
    expect(countReconnectReqs()).toBe(3);

    ctrlA.dispose();
    ctrlB.dispose();
    ctrlC.dispose();
    ctrlD.dispose();
  });

  it("Carbon Pass 27 MAJOR #2 (client): records staleSnapshotPeersForResync for rejected same-turn (===) and rollback (>) pre-convergence snapshots and recovers on catch-up ACK", async () => {
    const mapDef = getBuiltinMap("twin-fjords")!;

    const runCase = async (roomCode: string, seed: number, aheadRollback: boolean) => {
      const bus = new FakeBroadcastBus();
      const rtcNet = new FakeRtcNetwork();

      const makeCtrl = () =>
        new MultiplayerController({
          allowPreferredPeerIdForTesting: true,
          createTransport: (opts) =>
            new WebRtcMeshTransport({
              ...opts,
              createPeerConnection: rtcNet.createPeerConnection,
              createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
            })
        });

      const ctrlA = makeCtrl();
      const ctrlB = makeCtrl();
      const ctrlC = makeCtrl();
      const ctrlD = makeCtrl();

      await ctrlA.joinRoom({ roomCode, playerName: "Alpha", preferredPeerId: "peer-alpha" });
      await ctrlB.joinRoom({ roomCode, playerName: "Bravo", preferredPeerId: "peer-bravo" });
      await ctrlC.joinRoom({ roomCode, playerName: "Charlie", preferredPeerId: "peer-charlie" });
      await ctrlD.joinRoom({ roomCode, playerName: "Delta", preferredPeerId: "peer-delta" });
      await flushAsync(28);

      ctrlA.startMatch(mapDef, seed);
      await flushAsync(28);

      // Build a real S2_main Turn 2 snapshot on a parallel 4-peer match (same roomCode & seed, alpha submits RECORD_DEED)
      const mainBus = new FakeBroadcastBus();
      const mainRtc = new FakeRtcNetwork();
      const makeMainCtrl = () =>
        new MultiplayerController({
          allowPreferredPeerIdForTesting: true,
          createTransport: (opts) =>
            new WebRtcMeshTransport({
              ...opts,
              createPeerConnection: mainRtc.createPeerConnection,
              createBroadcastChannel: (name) => new FakeBroadcastChannel(name, mainBus)
            })
        });
      const mA = makeMainCtrl();
      const mB = makeMainCtrl();
      const mC = makeMainCtrl();
      const mD = makeMainCtrl();
      await mA.joinRoom({ roomCode, playerName: "Alpha", preferredPeerId: "peer-alpha" });
      await mB.joinRoom({ roomCode, playerName: "Bravo", preferredPeerId: "peer-bravo" });
      await mC.joinRoom({ roomCode, playerName: "Charlie", preferredPeerId: "peer-charlie" });
      await mD.joinRoom({ roomCode, playerName: "Delta", preferredPeerId: "peer-delta" });
      await flushAsync(28);
      mA.startMatch(mapDef, seed);
      await flushAsync(28);

      const mASess = (mA as unknown as { session: P2PTurnSyncSession }).session;
      const mBSess = (mB as unknown as { session: P2PTurnSyncSession }).session;
      const mCSess = (mC as unknown as { session: P2PTurnSyncSession }).session;
      // Advance main cluster to Turn 2 (S2_main with alpha deed)
      mA.commitTurn([{ type: "RECORD_DEED", factionId: mASess.getSnapshot().localFactionId, renownDelta: 5 }]);
      mB.commitTurn([]);
      mC.commitTurn([]);
      mD.commitTurn([]);
      await flushAsync(40);
      expect(mBSess.getSnapshot().turn).toBe(2);
      const mainAckA = mASess.getCurrentTurnMessages().find((m) => m.type === "STATE_HASH_ACK")!;
      const mainAckB = mBSess.getCurrentTurnMessages().find((m) => m.type === "STATE_HASH_ACK")!;
      const mainAckC = mCSess.getCurrentTurnMessages().find((m) => m.type === "STATE_HASH_ACK")!;

      // Build a rival fork on primary cluster (no deed on Turn 1 -> S2_fork !== S2_main; optionally Turn 3 for rollback case)
      const forkBus = new FakeBroadcastBus();
      const forkRtc = new FakeRtcNetwork();
      const makeForkCtrl = () =>
        new MultiplayerController({
          allowPreferredPeerIdForTesting: true,
          createTransport: (opts) =>
            new WebRtcMeshTransport({
              ...opts,
              createPeerConnection: forkRtc.createPeerConnection,
              createBroadcastChannel: (name) => new FakeBroadcastChannel(name, forkBus)
            })
        });
      const fA = makeForkCtrl();
      const fB = makeForkCtrl();
      const fC = makeForkCtrl();
      const fD = makeForkCtrl();
      await fA.joinRoom({ roomCode, playerName: "Alpha", preferredPeerId: "peer-alpha" });
      await fB.joinRoom({ roomCode, playerName: "Bravo", preferredPeerId: "peer-bravo" });
      await fC.joinRoom({ roomCode, playerName: "Charlie", preferredPeerId: "peer-charlie" });
      await fD.joinRoom({ roomCode, playerName: "Delta", preferredPeerId: "peer-delta" });
      await flushAsync(28);
      fA.startMatch(mapDef, seed);
      await flushAsync(28);
      fA.commitTurn([]);
      fB.commitTurn([]);
      fC.commitTurn([]);
      fD.commitTurn([]);
      await flushAsync(40);
      if (aheadRollback) {
        fA.commitTurn([]);
        fB.commitTurn([]);
        fC.commitTurn([]);
        fD.commitTurn([]);
        await flushAsync(40);
      }
      const fBSess = (fB as unknown as { session: P2PTurnSyncSession }).session;
      expect(fBSess.getSnapshot().turn).toBe(aheadRollback ? 3 : 2);
      expect(fBSess.getSnapshot().stateHash).not.toBe(mBSess.getSnapshot().stateHash);

      const dSess = (ctrlD as unknown as { session: P2PTurnSyncSession }).session;
      const dInternal = ctrlD as unknown as {
        transport: { broadcast: (payload: unknown) => number };
        handleIncomingMessage: (from: string, payload: unknown) => void;
      };
      const dBroadcasts: unknown[] = [];
      dInternal.transport.broadcast = (payload: unknown) => {
        dBroadcasts.push(payload);
        return 1;
      };
      const countReconnectReqs = () =>
        dBroadcasts.filter(
          (m) => typeof m === "object" && m !== null && (m as { type?: string }).type === "RECONNECT_REQUEST"
        ).length;

      // 1. {peer-alpha, peer-charlie} attest Turn 2 (S2_main) -> RECONNECT_REQUEST #1 (alpha blackholes it)
      dInternal.handleIncomingMessage("peer-alpha", mainAckA);
      dInternal.handleIncomingMessage("peer-charlie", mainAckC);
      expect(countReconnectReqs()).toBe(1);

      // 2. Responder #2 peer-bravo is still on rival fork (same-turn Turn 2 === att.turn OR ahead Turn 3 > att.turn) and replies with rejected fork SNAPSHOT_SYNC!
      const req1 = dBroadcasts.find(
        (m) => typeof m === "object" && m !== null && (m as { type?: string }).type === "RECONNECT_REQUEST"
      )!;
      const bForkSnap = fBSess
        .handleMessage("peer-delta", req1 as Parameters<P2PTurnSyncSession["handleMessage"]>[1])
        .outbound.find((m) => m.type === "SNAPSHOT_SYNC")!;
      expect(bForkSnap).toBeDefined();
      dInternal.handleIncomingMessage("peer-bravo", bForkSnap);
      expect(dSess.getSnapshot().turn).toBe(1);

      // 3. Peer-bravo converges to S2_main and sends STATE_HASH_ACK(2, S2_main) -> ctrlD MUST retry RECONNECT_REQUEST #2!
      dInternal.handleIncomingMessage("peer-bravo", mainAckB);
      expect(countReconnectReqs()).toBe(2);

      // 4. Verify 1-retry cap: another rejected fork snapshot + ACK from peer-bravo for the same base key MUST NOT trigger RECONNECT_REQUEST #3!
      dInternal.handleIncomingMessage("peer-bravo", bForkSnap);
      dInternal.handleIncomingMessage("peer-bravo", mainAckB);
      expect(countReconnectReqs()).toBe(2);

      // 5. Peer-bravo replies to RECONNECT_REQUEST #2 with converged S2_main snapshot -> ctrlD recovers cleanly!
      const req2 = dBroadcasts
        .filter((m) => typeof m === "object" && m !== null && (m as { type?: string }).type === "RECONNECT_REQUEST")
        .at(-1)!;
      const bMainSnap = mBSess
        .handleMessage("peer-delta", req2 as Parameters<P2PTurnSyncSession["handleMessage"]>[1])
        .outbound.find((m) => m.type === "SNAPSHOT_SYNC")!;
      expect(bMainSnap).toBeDefined();
      dInternal.handleIncomingMessage("peer-bravo", bMainSnap);
      expect(dSess.getSnapshot().turn).toBe(2);
      expect(dSess.getSnapshot().stateHash).toBe(mBSess.getSnapshot().stateHash);

      for (const c of [ctrlA, ctrlB, ctrlC, ctrlD, mA, mB, mC, mD, fA, fB, fC, fD]) {
        c.dispose();
      }
    };

    await runCase("P27-M2-SAME-TURN", 80278, false);
    await runCase("P27-M2-ROLLBACK", 80279, true);
  });

  it("Carbon Pass 27 MINOR #1 (client): stalePeerKey uses NUL delimiter so colon-containing peerIds ('peer:a' vs 'x:peer:a') never collide on disconnect cleanup", async () => {
    const mapDef = getBuiltinMap("twin-fjords")!;
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();

    const makeCtrl = () =>
      new MultiplayerController({
        allowPreferredPeerIdForTesting: true,
        createTransport: (opts) =>
          new WebRtcMeshTransport({
            ...opts,
            createPeerConnection: rtcNet.createPeerConnection,
            createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
          })
      });

    const ctrlA = makeCtrl();
    const ctrlX = makeCtrl();
    const ctrlC = makeCtrl();
    const ctrlD = makeCtrl();

    await ctrlA.joinRoom({ roomCode: "P27-N1-COLON", playerName: "Alpha", preferredPeerId: "peer:a" });
    await ctrlX.joinRoom({ roomCode: "P27-N1-COLON", playerName: "XAlpha", preferredPeerId: "x:peer:a" });
    await ctrlC.joinRoom({ roomCode: "P27-N1-COLON", playerName: "Charlie", preferredPeerId: "peer:c" });
    await ctrlD.joinRoom({ roomCode: "P27-N1-COLON", playerName: "Delta", preferredPeerId: "peer:d" });
    await flushAsync(28);

    ctrlA.startMatch(mapDef, 80280);
    await flushAsync(28);

    const aSess = (ctrlA as unknown as { session: P2PTurnSyncSession }).session;
    const xSess = (ctrlX as unknown as { session: P2PTurnSyncSession }).session;
    const dInternal = ctrlD as unknown as {
      transport: { broadcast: (payload: unknown) => number };
      handleIncomingMessage: (from: string, payload: unknown) => void;
      handlePeerDisconnected: (remotePeerId: string) => void;
      staleSnapshotPeersForResync: Set<string>;
      retriedStaleResyncPeers: Set<string>;
    };
    const dBroadcasts: unknown[] = [];
    dInternal.transport.broadcast = (payload: unknown) => {
      dBroadcasts.push(payload);
      return 1;
    };
    const countReconnectReqs = () =>
      dBroadcasts.filter(
        (m) => typeof m === "object" && m !== null && (m as { type?: string }).type === "RECONNECT_REQUEST"
      ).length;

    const t2State = "a".repeat(64);
    const t2Chain = "b".repeat(64);
    const t2Slots = "c".repeat(64);
    const t2BaseKey = `2:${t2State}:${t2Chain}:${t2Slots}`;

    // 1. {peer:c, peer:a} attest Turn 2 -> RECONNECT_REQUEST #1
    for (const pid of ["peer:c", "peer:a"] as const) {
      dInternal.handleIncomingMessage(pid, {
        protocolVersion: 3,
        roomId: "P27-N1-COLON",
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: pid,
        stateHash: t2State,
        chainHash: t2Chain,
        slotsHash: t2Slots
      });
    }
    expect(countReconnectReqs()).toBe(1);

    // 2. Both 'peer:a' and 'x:peer:a' send rejected Turn 1 snapshots -> both recorded with NUL delimiter
    const req1 = dBroadcasts.find(
      (m) => typeof m === "object" && m !== null && (m as { type?: string }).type === "RECONNECT_REQUEST"
    )!;
    const aSnap1 = aSess
      .handleMessage("peer:d", req1 as Parameters<P2PTurnSyncSession["handleMessage"]>[1])
      .outbound.find((m) => m.type === "SNAPSHOT_SYNC")!;
    xSess.handlePeerDisconnected("peer:a");
    const xSnap1 = xSess
      .handleMessage("peer:d", req1 as Parameters<P2PTurnSyncSession["handleMessage"]>[1])
      .outbound.find((m) => m.type === "SNAPSHOT_SYNC")!;
    expect(aSnap1).toBeDefined();
    expect(xSnap1).toBeDefined();
    dInternal.handleIncomingMessage("peer:a", aSnap1);
    dInternal.handleIncomingMessage("x:peer:a", xSnap1);
    expect(dInternal.staleSnapshotPeersForResync.has(`${t2BaseKey}\0peer:a`)).toBe(true);
    expect(dInternal.staleSnapshotPeersForResync.has(`${t2BaseKey}\0x:peer:a`)).toBe(true);

    // 3. Disconnecting 'peer:a' MUST delete ONLY '${t2BaseKey}\0peer:a' and MUST NOT delete '${t2BaseKey}\0x:peer:a'!
    dInternal.handlePeerDisconnected("peer:a");
    expect(dInternal.staleSnapshotPeersForResync.has(`${t2BaseKey}\0peer:a`)).toBe(false);
    expect(dInternal.staleSnapshotPeersForResync.has(`${t2BaseKey}\0x:peer:a`)).toBe(true);
    const reqsBeforeCatchUp = countReconnectReqs();

    // 4. 'x:peer:a' catches up with matching Turn 2 ACK -> triggers a fresh retry RECONNECT_REQUEST!
    dInternal.handleIncomingMessage("x:peer:a", {
      protocolVersion: 3,
      roomId: "P27-N1-COLON",
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "x:peer:a",
      stateHash: t2State,
      chainHash: t2Chain,
      slotsHash: t2Slots
    });
    expect(countReconnectReqs()).toBe(reqsBeforeCatchUp + 1);
    expect(dInternal.retriedStaleResyncPeers.has(`${t2BaseKey}\0x:peer:a`)).toBe(true);

    ctrlA.dispose();
    ctrlX.dispose();
    ctrlC.dispose();
    ctrlD.dispose();
  });

  it("Carbon Pass 28 MAJOR #4 (client): auto-resyncs non-DESYNCED same-turn differing-slotsHash strict majority and retries stale pre-convergence responder via staleSnapshotPeersForResync", async () => {
    const mapDef = getBuiltinMap("north-sea-rim")!;
    const make6Ctrl = async (roomCode: string, seed: number) => {
      const bus = new FakeBroadcastBus();
      const rtcNet = new FakeRtcNetwork();
      const mk = () =>
        new MultiplayerController({
          allowPreferredPeerIdForTesting: true,
          createTransport: (opts) =>
            new WebRtcMeshTransport({
              ...opts,
              createPeerConnection: rtcNet.createPeerConnection,
              createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
            })
        });
      const ctrls = [mk(), mk(), mk(), mk(), mk(), mk()] as const;
      const peers = [
        ["peer-alpha", "Alpha"],
        ["peer-bravo", "Bravo"],
        ["peer-charlie", "Charlie"],
        ["peer-delta", "Delta"],
        ["peer-echo", "Echo"],
        ["peer-foxtrot", "Foxtrot"]
      ] as const;
      for (let i = 0; i < ctrls.length; i++) {
        await ctrls[i]!.joinRoom({
          roomCode,
          playerName: peers[i]![1],
          preferredPeerId: peers[i]![0]
        });
      }
      await flushAsync(40);
      ctrls[0]!.startMatch(mapDef, seed);
      await flushAsync(40);
      return ctrls;
    };

    const [ctrlA, ctrlB, ctrlC, ctrlD, ctrlE, ctrlF] = await make6Ctrl("P28-M4-CLIENT", 80286);
    const [mA, mB, mC, mD, mE, mF] = await make6Ctrl("P28-M4-MAJ", 80286);

    // On majority mesh (mA..mE), {bravo, charlie, echo} (+ alpha later) evict foxtrot on Turn 1
    const mBSess = (mB as unknown as { session: P2PTurnSyncSession }).session;
    const mCSess = (mC as unknown as { session: P2PTurnSyncSession }).session;
    const mESess = (mE as unknown as { session: P2PTurnSyncSession }).session;
    const mASess = (mA as unknown as { session: P2PTurnSyncSession }).session;
    const foxFactionId = mBSess.getSnapshot().slots[5]!.factionId;
    const vB = mBSess.voteBotTakeover(foxFactionId).outbound[0]!;
    const vC = mCSess.voteBotTakeover(foxFactionId).outbound[0]!;
    const vE = mESess.voteBotTakeover(foxFactionId).outbound[0]!;
    for (const s of [mASess, mBSess, mCSess, mESess]) {
      const pid = s.getSnapshot().localPeerId;
      for (const [from, msg] of [
        ["peer-bravo", vB],
        ["peer-charlie", vC],
        ["peer-echo", vE]
      ] as const) {
        if (from !== pid) s.handleMessage(from, msg);
      }
    }
    expect(mASess.getSnapshot().slots[5]!.controller).toBe("BOT");
    expect(mBSess.getSnapshot().slots[5]!.controller).toBe("BOT");

    const noFoxSlotsHash = computeSlotsHash(mBSess.getSnapshot().slots);
    const turn1Entry = mBSess.getSnapshot().turnHashChain[0]!;
    const makeNoFoxAck1 = (peerId: string) => ({
      protocolVersion: 3,
      roomId: "P28-M4-CLIENT",
      type: "STATE_HASH_ACK" as const,
      turn: 1,
      peerId,
      stateHash: turn1Entry.stateHash,
      chainHash: turn1Entry.chainHash,
      slotsHash: noFoxSlotsHash
    });

    const aStaleSess = (ctrlA as unknown as { session: P2PTurnSyncSession }).session;
    const dSess = (ctrlD as unknown as { session: P2PTurnSyncSession }).session;
    expect(dSess.getSnapshot().phase).toBe("PLANNING");
    expect(dSess.getSnapshot().slots[5]!.controller).toBe("HUMAN");

    const dInternal = ctrlD as unknown as {
      needsReconnectSync: boolean;
      staleSnapshotPeersForResync: Set<string>;
      retriedStaleResyncPeers: Set<string>;
      transport: { broadcast: (payload: unknown) => number };
      handleIncomingMessage: (from: string, payload: unknown) => void;
    };
    const dBroadcasts: unknown[] = [];
    dInternal.transport.broadcast = (payload: unknown) => {
      dBroadcasts.push(payload);
      return 1;
    };
    const countReconnectReqs = () =>
      dBroadcasts.filter(
        (m) => typeof m === "object" && m !== null && (m as { type?: string }).type === "RECONNECT_REQUEST"
      ).length;

    // 1. {peer-bravo, peer-charlie, peer-echo} (3/5 remote peers) attest Turn 1 (S1, C1, H_no_foxtrot)
    //    -> ctrlD (non-DESYNCED PLANNING) MUST immediately auto-trigger RECONNECT_REQUEST #1!
    dInternal.handleIncomingMessage("peer-bravo", makeNoFoxAck1("peer-bravo"));
    dInternal.handleIncomingMessage("peer-charlie", makeNoFoxAck1("peer-charlie"));
    expect(countReconnectReqs()).toBe(0);
    dInternal.handleIncomingMessage("peer-echo", makeNoFoxAck1("peer-echo"));
    expect(dSess.getSnapshot().phase).toBe("PLANNING");
    expect(countReconnectReqs()).toBe(1);
    expect(dInternal.needsReconnectSync).toBe(true);

    // 2. Responder #1 peer-alpha is still pre-convergence (H_all_6) and sends stale Turn 1 SNAPSHOT_SYNC -> rejected & tracked in staleSnapshotPeersForResync!
    const req1 = dBroadcasts.find(
      (m) => typeof m === "object" && m !== null && (m as { type?: string }).type === "RECONNECT_REQUEST"
    )!;
    const aStaleSnap = aStaleSess
      .handleMessage("peer-delta", req1 as Parameters<P2PTurnSyncSession["handleMessage"]>[1])
      .outbound.find((m) => m.type === "SNAPSHOT_SYNC")!;
    expect(aStaleSnap).toBeDefined();
    dInternal.handleIncomingMessage("peer-alpha", aStaleSnap);
    expect(dSess.getSnapshot().slots[5]!.controller).toBe("HUMAN");
    const staleBaseKey = `1:${turn1Entry.stateHash}:${turn1Entry.chainHash}:${noFoxSlotsHash}`;
    expect(dInternal.staleSnapshotPeersForResync.has(`${staleBaseKey}\0peer-alpha`)).toBe(true);

    // 3. peer-alpha converges to H_no_foxtrot and sends STATE_HASH_ACK(1, H_no_foxtrot) -> ctrlD MUST retry RECONNECT_REQUEST #2!
    dInternal.handleIncomingMessage("peer-alpha", makeNoFoxAck1("peer-alpha"));
    expect(countReconnectReqs()).toBe(2);
    expect(dInternal.retriedStaleResyncPeers.has(`${staleBaseKey}\0peer-alpha`)).toBe(true);

    // 4. peer-alpha responds with converged SNAPSHOT_SYNC(1, H_no_foxtrot) (rewritten roomId) -> ctrlD applies & converges!
    const req2 = dBroadcasts
      .filter((m) => typeof m === "object" && m !== null && (m as { type?: string }).type === "RECONNECT_REQUEST")
      .at(-1)!;
    const req2ForMA = { ...(req2 as Record<string, unknown>), roomId: "P28-M4-MAJ" };
    const aConvSnap = mASess
      .handleMessage("peer-delta", req2ForMA as Parameters<P2PTurnSyncSession["handleMessage"]>[1])
      .outbound.find((m) => m.type === "SNAPSHOT_SYNC")!;
    expect(aConvSnap).toBeDefined();
    dInternal.handleIncomingMessage("peer-alpha", { ...aConvSnap, roomId: "P28-M4-CLIENT" });
    expect(dSess.getSnapshot().slots[5]!.controller).toBe("BOT");
    expect(dInternal.needsReconnectSync).toBe(false);

    for (const c of [ctrlA, ctrlB, ctrlC, ctrlD, ctrlE, ctrlF, mA, mB, mC, mD, mE, mF]) {
      c.dispose();
    }
  });
});
