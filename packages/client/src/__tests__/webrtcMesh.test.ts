import { describe, expect, it, vi } from "vitest";
import {
  generatePeerId,
  generateTurnNonce,
  MAX_P2P_MESSAGE_BYTES,
  MAX_PEERS_PER_ROOM,
  RTC_DATA_CHANNEL_LABEL,
  sanitizeRoomCode,
  type TransportStatus
} from "../net/transport";
import {
  WebRtcMeshTransport,
  type BroadcastChannelLike,
  type RTCDataChannelLike,
  type RTCPeerConnectionLike,
  type WebSocketLike
} from "../net/webrtcMesh";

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
  it("generates CSPRNG peer IDs and 32-char hex turn nonces", () => {
    const id1 = generatePeerId();
    const id2 = generatePeerId("host");
    expect(id1).toMatch(/^peer-[0-9a-f]{8}$/);
    expect(id2).toMatch(/^host-[0-9a-f]{8}$/);
    expect(id1).not.toBe(id2);

    const n1 = generateTurnNonce();
    const n2 = generateTurnNonce();
    expect(n1).toMatch(/^[0-9a-f]{32}$/);
    expect(n2).toMatch(/^[0-9a-f]{32}$/);
    expect(n1).not.toBe(n2);
  });

  it("sanitizes room codes consistently", () => {
    expect(sanitizeRoomCode("  fjord_raid-01!@#  ")).toBe("FJORD_RAID-01");
    expect(sanitizeRoomCode("a".repeat(50))).toHaveLength(32);
    expect(MAX_P2P_MESSAGE_BYTES).toBe(2 * 1024 * 1024);
    expect(MAX_PEERS_PER_ROOM).toBe(16);
    expect(RTC_DATA_CHANNEL_LABEL).toBe("raventide-p2p-v1");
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
    await flushAsync();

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

  it("never opens a WebSocket unless a valid ws:// or wss:// relayUrl is explicitly provided", async () => {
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
      "wss://relay.example.test/signal",
      "wss://relay.example.test/signal"
    ]);
    expect(wsPeerA.getConnectedPeers()).toEqual(["peer-b"]);
    expect(wsPeerB.getConnectedPeers()).toEqual(["peer-a"]);

    wsPeerA.disconnect();
    wsPeerB.disconnect();
  });

  it("buffers early ICE candidates until remoteDescription is set and handles polite peer glare", async () => {
    const bus = new FakeBroadcastBus();
    const rtcNet = new FakeRtcNetwork();
    const pcsB: FakeRTCPeerConnection[] = [];
    const errorsB: string[] = [];

    const peerB = new WebRtcMeshTransport({
      roomId: "GLARE-ROOM",
      localPeerId: "peer-z",
      createPeerConnection: (cfg) => {
        const pc = rtcNet.createPeerConnection(cfg);
        pcsB.push(pc);
        return pc;
      },
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await peerB.connect({ onError: (e) => errorsB.push(e) });

    // Inject an early ICE candidate from peer-a BEFORE peer-a's OFFER arrives
    const rawInjector = new FakeBroadcastChannel("raventide-signal-v1:GLARE-ROOM", bus);
    rawInjector.postMessage({
      roomId: "GLARE-ROOM",
      kind: "ICE",
      from: "peer-a",
      to: "peer-z",
      candidate: { candidate: "candidate:early 1 udp 1 127.0.0.1 1234 typ host", sdpMid: "0" }
    });
    await flushAsync(4);

    // Now peer-a joins and sends OFFER; buffered ICE candidate must flush after setRemoteDescription
    const peerA = new WebRtcMeshTransport({
      roomId: "GLARE-ROOM",
      localPeerId: "peer-a",
      createPeerConnection: rtcNet.createPeerConnection,
      createBroadcastChannel: (name) => new FakeBroadcastChannel(name, bus)
    });
    await peerA.connect({});
    await flushAsync();

    expect(errorsB).toEqual([]);
    expect(peerB.getConnectedPeers()).toEqual(["peer-a"]);
    expect(
      pcsB[0]?.addedIceCandidates.some((c) => c.candidate?.includes("candidate:early"))
    ).toBe(true);

    // Simulate glare on polite peer (peer-z > peer-a): put peer-z in have-local-offer then deliver OFFER
    const pcB = pcsB[0]!;
    await pcB.setLocalDescription({ type: "offer", sdp: "v=0\r\na=colliding-local\r\n" });
    expect(pcB.signalingState).toBe("have-local-offer");

    rawInjector.postMessage({
      roomId: "GLARE-ROOM",
      kind: "OFFER",
      from: "peer-a",
      to: "peer-z",
      sdp: { type: "offer", sdp: "v=0\r\na=fake-pc:pc-glare\r\n" }
    });
    await flushAsync();

    expect(pcB.rollbacks).toBe(1);
    expect(pcB.signalingState).toBe("stable");

    rawInjector.close();
    peerA.disconnect();
    peerB.disconnect();
  });
});
