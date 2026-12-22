import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  applyTurnBatch,
  BOT_PERSONALITIES,
  BUILDING_SPECS,
  canonicalStringify,
  computeStateHash,
  createInitialState,
  decodeSaveFile,
  encodeSaveFile,
  HexMap,
  loadSimWasm,
  MAX_HEADER_BYTES,
  NORTH_SEA_RIM_MAP,
  TWIN_FJORDS_MAP,
  type GameCommand,
  type GameState,
  type IBotPlanner,
  type SaveFileHeader
} from "../index.js";
import {
  appendTurnHashChainEntry,
  buildLobbyStartMessage,
  computeCommitsRootHash,
  computeSlotsHash,
  computeTurnCommitHash,
  createGenesisHashChainEntry,
  electCoordinator,
  electCoordinatorExcluding,
  electLowestPeerId,
  P2PTurnSyncSession,
  validateWireMessage,
  verifyAndConstructLobbyStart,
  verifyTurnHashChain
} from "../net/turnSync.js";
import {
  GENESIS_HASH,
  MAX_MP_PLAYERS,
  MP_PROTOCOL_VERSION,
  type P2PWireMessage,
  type PeerId,
  type PeerSlot,
  type ReconnectRequestMessage,
  type SnapshotSyncMessage,
  type StateHashAckMessage,
  type TurnCommitMessage,
  type TurnHashChainEntry,
  type TurnRevealMessage,
  type VoteBotTakeoverMessage
} from "../net/types.js";

const engineRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const wasmPath = path.join(engineRoot, "wasm", "raventide_sim_wasm.wasm");

const ROOM_ID = "room-valhalla-793";

function make4PeerSlots(): PeerSlot[] {
  return [
    {
      slot: 0,
      factionId: "clan-alf",
      factionName: "Clan Alf",
      controller: "HUMAN",
      peerId: "peer-alpha",
      originalPeerId: "peer-alpha",
      connectionState: "CONNECTED",
      botPersonality: null
    },
    {
      slot: 1,
      factionId: "clan-bjorn",
      factionName: "Clan Bjorn",
      controller: "HUMAN",
      peerId: "peer-bravo",
      originalPeerId: "peer-bravo",
      connectionState: "CONNECTED",
      botPersonality: null
    },
    {
      slot: 2,
      factionId: "clan-cormac",
      factionName: "Clan Cormac",
      controller: "HUMAN",
      peerId: "peer-charlie",
      originalPeerId: "peer-charlie",
      connectionState: "CONNECTED",
      botPersonality: null
    },
    {
      slot: 3,
      factionId: "clan-dag",
      factionName: "Clan Dag",
      controller: "HUMAN",
      peerId: "peer-delta",
      originalPeerId: "peer-delta",
      connectionState: "CONNECTED",
      botPersonality: null
    }
  ];
}

function make4PeerSessions(seed = 79309): {
  readonly hexMap: HexMap;
  readonly slots: PeerSlot[];
  readonly initialState: GameState;
  readonly sessions: Map<PeerId, P2PTurnSyncSession>;
} {
  const slots = make4PeerSlots();
  const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
  const initialState = createInitialState(
    {
      seed,
      mapId: TWIN_FJORDS_MAP.id,
      factions: slots.map((s) => ({
        id: s.factionId,
        name: s.factionName,
        isHuman: s.controller === "HUMAN"
      }))
    },
    hexMap
  );

  const sessions = new Map<PeerId, P2PTurnSyncSession>();
  for (const slot of slots) {
    if (slot.peerId) {
      sessions.set(
        slot.peerId,
        new P2PTurnSyncSession({
          roomId: ROOM_ID,
          localPeerId: slot.peerId,
          mapDefinition: TWIN_FJORDS_MAP,
          hexMap,
          slots,
          initialState
        })
      );
    }
  }
  return { hexMap, slots, initialState, sessions };
}

function deterministicNonce(peerId: PeerId, turn: number): string {
  return `nonce-${peerId}-turn-${String(turn).padStart(4, "0")}-raventide`;
}

function remoteRosterOf(session: P2PTurnSyncSession): Set<PeerId> {
  return (session as unknown as { getRemoteTurnRoster(): Set<PeerId> }).getRemoteTurnRoster();
}

function isRemotePeerConnectedOn(session: P2PTurnSyncSession, peerId: PeerId): boolean {
  return (session as unknown as { isRemotePeerConnected(p: PeerId): boolean }).isRemotePeerConnected(peerId);
}

function pickRealCommandsForFaction(state: GameState, factionId: string, turn: number): GameCommand[] {
  const cmds: GameCommand[] = [{ type: "RECORD_DEED", factionId, renownDelta: 5 }];
  const faction = state.factions.find((f) => f.id === factionId);
  const cap = state.settlements.find((s) => s.factionId === factionId && s.isCapital);
  if (faction && cap && !cap.activeConstruction) {
    const buildCandidates = ["FARMSTEAD", "LUMBER_CAMP", "GRANARY", "TRADING_POST"] as const;
    for (const kind of buildCandidates) {
      if (cap.buildings.some((b) => b.kind === kind)) continue;
      const cost = BUILDING_SPECS[kind].tiers[0]!.cost;
      if (
        faction.treasury.timber >= cost.timber &&
        faction.treasury.iron >= cost.iron &&
        faction.treasury.stone >= cost.stone &&
        faction.treasury.silver >= cost.silver
      ) {
        cmds.push({
          type: "START_CONSTRUCTION",
          factionId,
          settlementId: cap.id,
          action: "BUILD",
          buildingKind: kind
        });
        break;
      }
    }
  }
  if (turn === 2 && faction && faction.religion.cultFocus === "NONE") {
    const cults = ["ODIN", "THOR", "FREYR"] as const;
    const idx = factionId.charCodeAt(factionId.length - 1) % cults.length;
    cmds.push({ type: "SET_CULT_FOCUS", factionId, cult: cults[idx]! });
  }
  return cmds;
}

/** Full-mesh synchronous pump delivering queued messages between active peers. */
function pumpMesh(
  sessions: ReadonlyMap<PeerId, P2PTurnSyncSession>,
  activePeers: ReadonlySet<PeerId>,
  initialQueue: Array<{ from: PeerId; msg: P2PWireMessage }>,
  shouldDrop?: (targetPeerId: PeerId, msg: P2PWireMessage) => boolean
): void {
  const queue = [...initialQueue];
  while (queue.length > 0) {
    const { from, msg } = queue.shift()!;
    for (const targetPeerId of activePeers) {
      if (targetPeerId === from) continue;
      if (msg.type === "SNAPSHOT_SYNC" && msg.targetPeerId !== targetPeerId) continue;
      if (shouldDrop?.(targetPeerId, msg)) continue;
      const target = sessions.get(targetPeerId);
      if (!target) continue;
      const res = target.handleMessage(from, msg);
      expect(res.violation).toBeUndefined();
      for (const out of res.outbound) {
        queue.push({ from: targetPeerId, msg: out });
      }
    }
  }
}

describe("M9 Serverless Hostless P2P Multiplayer Turn Sync & Hash Chain", () => {
  it("deterministically elects the lexicographically smallest connected human PeerId as Coordinator", () => {
    const slots = make4PeerSlots();
    expect(electCoordinator(slots)).toBe("peer-alpha");
    expect(electLowestPeerId(["peer-z", "peer-B", "peer-a"])).toBe("peer-B"); // UTF-16: 'B' (66) < 'a' (97)
    expect(electLowestPeerId([])).toBeNull();

    const afterAlphaDrop = slots.map((s) =>
      s.peerId === "peer-alpha" ? { ...s, connectionState: "DISCONNECTED" as const } : s
    );
    expect(electCoordinator(afterAlphaDrop)).toBe("peer-bravo");

    const connectedSubset = new Set<PeerId>(["peer-delta", "peer-charlie"]);
    expect(electCoordinator(slots, connectedSubset)).toBe("peer-charlie");

    const allBots = slots.map((s) => ({
      ...s,
      controller: "BOT" as const,
      peerId: null
    }));
    expect(electCoordinator(allBots)).toBeNull();
  });

  it("constructs and independently verifies LOBBY_START with built-in and custom MapDefinition", () => {
    const slots = make4PeerSlots();
    const built = buildLobbyStartMessage({
      roomId: ROOM_ID,
      seed: 12345,
      mapId: TWIN_FJORDS_MAP.id,
      mapDefinition: TWIN_FJORDS_MAP,
      slots
    });

    expect(built.message.type).toBe("LOBBY_START");
    expect(validateWireMessage(built.message)).not.toBeNull();

    const verified = verifyAndConstructLobbyStart(built.message);
    expect(verified.valid).toBe(true);
    if (verified.valid) {
      expect(verified.initialStateHash).toBe(built.initialStateHash);
      expect(computeStateHash(verified.initialState)).toBe(built.initialStateHash);
    }

    // Tampered initialStateHash must fail verification
    const badHash = verifyAndConstructLobbyStart({
      ...built.message,
      initialStateHash: "f".repeat(64)
    });
    expect(badHash.valid).toBe(false);
  });

  it("creates, appends, and strictly verifies TurnHashChain integrity", () => {
    const { initialState, hexMap } = make4PeerSessions();
    const genesis = createGenesisHashChainEntry(initialState);
    expect(genesis.turn).toBe(1);
    expect(genesis.prevHash).toBe(GENESIS_HASH);
    expect(genesis.commitsHash).toBe(GENESIS_HASH);
    expect(verifyTurnHashChain([genesis], computeStateHash(initialState), 1).valid).toBe(true);

    const commitsHash = computeCommitsRootHash([
      { factionId: "clan-bjorn", commitHash: "b".repeat(64) },
      { factionId: "clan-alf", commitHash: "a".repeat(64) }
    ]);
    // Order-independent root hash
    const commitsHashReversed = computeCommitsRootHash([
      { factionId: "clan-alf", commitHash: "a".repeat(64) },
      { factionId: "clan-bjorn", commitHash: "b".repeat(64) }
    ]);
    expect(commitsHash).toBe(commitsHashReversed);

    const nextState: GameState = { ...initialState, turn: 2 };
    const entry2 = appendTurnHashChainEntry([genesis], nextState, commitsHash);
    expect(entry2.turn).toBe(2);
    expect(entry2.prevHash).toBe(genesis.chainHash);
    expect(verifyTurnHashChain([genesis, entry2], computeStateHash(nextState), 2).valid).toBe(true);

    // Tampering prevHash or commitsHash or skipping turns must fail
    expect(
      verifyTurnHashChain([genesis, { ...entry2, commitsHash: "c".repeat(64) }]).valid
    ).toBe(false);
    expect(verifyTurnHashChain([genesis, { ...entry2, turn: 3 }]).valid).toBe(false);
    expect(verifyTurnHashChain([]).valid).toBe(false);
    expect(hexMap.tiles.length).toBeGreaterThan(0);
  });

  it("runs a 4-peer full-mesh simulation for 15 simultaneous turns with bit-identical stateHash and turnHashChain", () => {
    const { sessions, slots } = make4PeerSessions(79315);
    const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));

    for (let turn = 1; turn <= 15; turn++) {
      const queue: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const slot of slots) {
        const peerId = slot.peerId!;
        const session = sessions.get(peerId)!;
        const snap = session.getSnapshot();
        expect(snap.turn).toBe(turn);
        expect(snap.phase).toBe("PLANNING");

        const cmds = pickRealCommandsForFaction(snap.state, slot.factionId, turn);
        const step = session.submitLocalTurn(cmds, deterministicNonce(peerId, turn));
        expect(step.violation).toBeUndefined();
        for (const msg of step.outbound) {
          queue.push({ from: peerId, msg });
        }
      }

      pumpMesh(sessions, activePeers, queue);

      const hashes = new Set<string>();
      const chains = new Set<string>();
      for (const peerId of activePeers) {
        const snap = sessions.get(peerId)!.getSnapshot();
        expect(snap.turn).toBe(turn + 1);
        expect(snap.phase).toBe("PLANNING");
        expect(snap.desyncInfo).toBeNull();
        expect(snap.violations).toHaveLength(0);
        expect(snap.ackedPeers).toHaveLength(4);
        expect(snap.turnHashChain).toHaveLength(turn + 1);
        expect(verifyTurnHashChain(snap.turnHashChain, snap.stateHash, snap.turn).valid).toBe(true);
        hashes.add(snap.stateHash);
        chains.add(canonicalStringify(snap.turnHashChain));
      }
      expect(hashes.size).toBe(1);
      expect(chains.size).toBe(1);
    }
  });

  it("enforces commit-reveal security: tampered reveal, cross-faction injection, spoofed sender, conflicting commit, stale turn, and invalid messages", () => {
    const { sessions } = make4PeerSessions();
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;

    // 1. Local invalid nonce & unauthorized local command
    const badNonceRes = alpha.submitLocalTurn([], "short");
    expect(badNonceRes.violation?.code).toBe("INVALID_MESSAGE");
    const badLocalCmd = alpha.submitLocalTurn(
      [{ type: "RECORD_DEED", factionId: "clan-bjorn", renownDelta: 5 }],
      deterministicNonce("peer-alpha", 1)
    );
    expect(badLocalCmd.violation?.code).toBe("UNAUTHORIZED_COMMAND");

    // 2. Spoofed sender
    const validBravoCommit = bravo.submitLocalTurn(
      [{ type: "RECORD_DEED", factionId: "clan-bjorn", renownDelta: 5 }],
      deterministicNonce("peer-bravo", 1)
    ).outbound[0] as TurnCommitMessage;
    const spoofedRes = alpha.handleMessage("peer-charlie", validBravoCommit);
    expect(spoofedRes.violation?.code).toBe("SPOOFED_SENDER");

    // 3. Unknown peer
    const unknownRes = alpha.handleMessage("peer-intruder", {
      ...validBravoCommit,
      peerId: "peer-intruder"
    });
    expect(unknownRes.violation?.code).toBe("UNKNOWN_PEER");

    // 4. Wrong faction claimed by known peer
    const wrongFactionRes = alpha.handleMessage("peer-bravo", {
      ...validBravoCommit,
      factionId: "clan-cormac"
    });
    expect(wrongFactionRes.violation?.code).toBe("WRONG_FACTION");

    // 5. Accept valid commit, then reject conflicting duplicate commit
    expect(alpha.handleMessage("peer-bravo", validBravoCommit).violation).toBeUndefined();
    const conflictingCommit: TurnCommitMessage = {
      ...validBravoCommit,
      commitHash: "e".repeat(64)
    };
    expect(alpha.handleMessage("peer-bravo", conflictingCommit).violation?.code).toBe(
      "CONFLICTING_COMMIT"
    );

    // 6. Tampered reveal (commands altered after commit -> REVEAL_HASH_MISMATCH)
    const tamperedReveal: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 1,
      peerId: "peer-bravo",
      factionId: "clan-bjorn",
      commands: [{ type: "RECORD_DEED", factionId: "clan-bjorn", renownDelta: 999 }],
      nonce: deterministicNonce("peer-bravo", 1)
    };
    expect(alpha.handleMessage("peer-bravo", tamperedReveal).violation?.code).toBe(
      "REVEAL_HASH_MISMATCH"
    );

    // 7. Cross-faction command injection (even if committed honestly -> UNAUTHORIZED_COMMAND!)
    const injectedCmds: GameCommand[] = [
      { type: "RECORD_DEED", factionId: "clan-alf", renownDelta: 5 }
    ];
    const charlieNonce = deterministicNonce("peer-charlie", 1);
    const charlieCommitHash = computeTurnCommitHash(
      ROOM_ID,
      1,
      "peer-charlie",
      "clan-cormac",
      injectedCmds,
      charlieNonce
    );
    const charlieCommit: TurnCommitMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_COMMIT",
      turn: 1,
      peerId: "peer-charlie",
      factionId: "clan-cormac",
      commitHash: charlieCommitHash
    };
    expect(alpha.handleMessage("peer-charlie", charlieCommit).violation).toBeUndefined();
    const charlieReveal: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 1,
      peerId: "peer-charlie",
      factionId: "clan-cormac",
      commands: injectedCmds,
      nonce: charlieNonce
    };
    expect(alpha.handleMessage("peer-charlie", charlieReveal).violation?.code).toBe(
      "UNAUTHORIZED_COMMAND"
    );

    // 8. Stale / far-future turn rejection
    const farFutureCommit: TurnCommitMessage = {
      ...validBravoCommit,
      turn: 5
    };
    expect(alpha.handleMessage("peer-bravo", farFutureCommit).violation?.code).toBe("STALE_TURN");

    // 9. Prototype pollution / invalid wire message rejection
    const poisoned = JSON.parse(
      `{"__proto__":{"pwned":true},"protocolVersion":1,"roomId":"${ROOM_ID}","type":"TURN_COMMIT","turn":1,"peerId":"peer-delta","factionId":"clan-dag","commitHash":"${"a".repeat(64)}"}`
    ) as unknown;
    expect(validateWireMessage(poisoned)).toBeNull();
    expect(alpha.handleMessage("peer-delta", poisoned).violation?.code).toBe("INVALID_MESSAGE");
  });

  it("buffers out-of-order TURN_COMMIT for turn + 1 and replays it cleanly when turn resolves", () => {
    const { sessions, slots } = make4PeerSessions();
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // All 4 submit Turn 1 commits
    const commitsT1 = slots.map((s) => ({
      from: s.peerId!,
      msg: sessions
        .get(s.peerId!)!
        .submitLocalTurn(
          [{ type: "RECORD_DEED", factionId: s.factionId, renownDelta: 5 }],
          deterministicNonce(s.peerId!, 1)
        ).outbound[0]!
    }));

    // Deliver all T1 commits to bravo, charlie, delta, and alpha
    const revealsT1: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const { from, msg } of commitsT1) {
      for (const peerId of ["peer-alpha", "peer-bravo", "peer-charlie", "peer-delta"]) {
        if (peerId === from) continue;
        const r = sessions.get(peerId)!.handleMessage(from, msg);
        expect(r.violation).toBeUndefined();
        for (const out of r.outbound) {
          revealsT1.push({ from: peerId, msg: out });
        }
      }
    }

    // Deliver ALL T1 reveals to bravo so bravo resolves Turn 1 -> Turn 2 FIRST,
    // while withholding delta's T1 reveal from alpha temporarily!
    let withheldDeltaReveal: { from: PeerId; msg: P2PWireMessage } | null = null;
    for (const item of revealsT1) {
      if (item.from !== "peer-bravo") {
        bravo.handleMessage(item.from, item.msg);
      }
      if (item.from === "peer-delta") {
        withheldDeltaReveal = item;
      } else if (item.from !== "peer-alpha") {
        alpha.handleMessage(item.from, item.msg);
      }
    }
    expect(bravo.getSnapshot().turn).toBe(2);
    expect(alpha.getSnapshot().turn).toBe(1);

    // Bravo immediately submits Turn 2 commit and sends it to alpha BEFORE alpha finishes Turn 1!
    const bravoT2Step = bravo.submitLocalTurn(
      [{ type: "RECORD_DEED", factionId: "clan-bjorn", renownDelta: 5 }],
      deterministicNonce("peer-bravo", 2)
    );
    const earlyCommitRes = alpha.handleMessage("peer-bravo", bravoT2Step.outbound[0]!);
    expect(earlyCommitRes.violation).toBeUndefined();
    expect(alpha.getSnapshot().turn).toBe(1);

    // Now deliver delta's withheld T1 reveal to alpha -> alpha resolves Turn 1 -> Turn 2
    // AND automatically replays bravo's buffered Turn 2 commit!
    const finalRes = alpha.handleMessage(withheldDeltaReveal!.from, withheldDeltaReveal!.msg);
    expect(finalRes.violation).toBeUndefined();
    expect(finalRes.turnResolved?.state.turn).toBe(2);
    expect(alpha.getSnapshot().turn).toBe(2);
    expect(alpha.getSnapshot().committedFactions).toContain("clan-bjorn");

    // Ensure charlie & delta also untouched errors
    expect(charlie.getSnapshot().violations).toHaveLength(0);
    expect(delta.getSnapshot().violations).toHaveLength(0);
  });

  it("detects state desync on mismatched STATE_HASH_ACK and transitions session to DESYNCED", () => {
    const { sessions, slots } = make4PeerSessions();
    const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));

    // Resolve Turn 1 cleanly across all 4 peers
    const queue: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const slot of slots) {
      const step = sessions
        .get(slot.peerId!)!
        .submitLocalTurn([], deterministicNonce(slot.peerId!, 1));
      for (const m of step.outbound) queue.push({ from: slot.peerId!, msg: m });
    }
    pumpMesh(sessions, activePeers, queue);

    const alpha = sessions.get("peer-alpha")!;
    expect(alpha.getSnapshot().turn).toBe(2);
    expect(alpha.getSnapshot().phase).toBe("PLANNING");

    // Inject mismatched STATE_HASH_ACK from peer-delta for turn 2
    const badAck: StateHashAckMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-delta",
      stateHash: "d".repeat(64),
      chainHash: "e".repeat(64),
      slotsHash: "c".repeat(64)
    };
    const res = alpha.handleMessage("peer-delta", badAck);
    expect(res.violation?.code).toBe("DESYNC_DETECTED");
    const snap = alpha.getSnapshot();
    expect(snap.phase).toBe("DESYNCED");
    expect(snap.desyncInfo).not.toBeNull();
    expect(snap.desyncInfo?.peerId).toBe("peer-delta");
    expect(snap.desyncInfo?.turn).toBe(2);
    expect(snap.desyncInfo?.remoteStateHash).toBe("d".repeat(64));
  });

  it("migrates Coordinator deterministically on creator disconnect at Turn 10, votes bot takeover, and completes Turns 11-15 with identical stateHash", () => {
    const { sessions, slots } = make4PeerSessions(79399);
    const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));

    // Play Turns 1..9 with all 4 human peers
    for (let turn = 1; turn <= 9; turn++) {
      const queue: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const slot of slots) {
        const peerId = slot.peerId!;
        const s = sessions.get(peerId)!;
        const cmds = pickRealCommandsForFaction(s.getSnapshot().state, slot.factionId, turn);
        const step = s.submitLocalTurn(cmds, deterministicNonce(peerId, turn));
        for (const msg of step.outbound) queue.push({ from: peerId, msg });
      }
      pumpMesh(sessions, activePeers, queue);
    }

    // Now at Turn 10: Creator ("peer-alpha") disconnects!
    activePeers.delete("peer-alpha");
    for (const peerId of activePeers) {
      const disc = sessions.get(peerId)!.handlePeerDisconnected("peer-alpha");
      expect(disc.migratedCoordinator).toBe("peer-bravo");
      expect(sessions.get(peerId)!.getSnapshot().coordinatorPeerId).toBe("peer-bravo");
    }

    // Majority vote (2 of 3 connected humans: bravo + charlie) to convert clan-alf to BOT
    const voteQueue: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    const voteB = sessions.get("peer-bravo")!.voteBotTakeover("clan-alf");
    expect(voteB.violation).toBeUndefined();
    for (const m of voteB.outbound) voteQueue.push({ from: "peer-bravo", msg: m });
    pumpMesh(sessions, activePeers, voteQueue);

    // 1/3 is NOT a strict majority yet
    expect(
      sessions.get("peer-bravo")!.getSnapshot().slots.find((s) => s.factionId === "clan-alf")!
        .controller
    ).toBe("HUMAN");

    // 2nd vote from charlie crosses strict majority (2 > 3/2)
    const voteQueue2: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    const voteC = sessions.get("peer-charlie")!.voteBotTakeover("clan-alf");
    expect(voteC.violation).toBeUndefined();
    for (const m of voteC.outbound) voteQueue2.push({ from: "peer-charlie", msg: m });
    pumpMesh(sessions, activePeers, voteQueue2);

    // All 3 remaining peers now agree clan-alf is BOT-controlled with deterministic personality
    for (const peerId of activePeers) {
      const alfSlot = sessions
        .get(peerId)!
        .getSnapshot()
        .slots.find((s) => s.factionId === "clan-alf")!;
      expect(alfSlot.controller).toBe("BOT");
      expect(alfSlot.peerId).toBeNull();
      expect(alfSlot.originalPeerId).toBe("peer-alpha");
      expect(alfSlot.botPersonality).not.toBeNull();
    }

    // Play Turns 10..15 with 3 remaining humans + 1 AI-taken-over clan-alf
    for (let turn = 10; turn <= 15; turn++) {
      const queue: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const peerId of activePeers) {
        const s = sessions.get(peerId)!;
        const snap = s.getSnapshot();
        expect(snap.turn).toBe(turn);
        const cmds = pickRealCommandsForFaction(snap.state, snap.localFactionId, turn);
        const step = s.submitLocalTurn(cmds, deterministicNonce(peerId, turn));
        expect(step.violation).toBeUndefined();
        for (const msg of step.outbound) queue.push({ from: peerId, msg });
      }
      pumpMesh(sessions, activePeers, queue);

      const hashes = new Set<string>();
      for (const peerId of activePeers) {
        const snap = sessions.get(peerId)!.getSnapshot();
        expect(snap.turn).toBe(turn + 1);
        expect(snap.desyncInfo).toBeNull();
        expect(verifyTurnHashChain(snap.turnHashChain, snap.stateHash, snap.turn).valid).toBe(true);
        hashes.add(snap.stateHash);
      }
      expect(hashes.size).toBe(1);
    }
  });

  it("unblocks a mid-turn commit wait immediately on bot takeover (even with partial dropped commit)", () => {
    const { sessions, slots } = make4PeerSessions();
    const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));

    // Bravo, Charlie, Delta all submit Turn 1 commits and exchange them
    const queue: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const peerId of ["peer-bravo", "peer-charlie", "peer-delta"] as const) {
      const s = sessions.get(peerId)!;
      const step = s.submitLocalTurn(
        [{ type: "RECORD_DEED", factionId: s.getSnapshot().localFactionId, renownDelta: 5 }],
        deterministicNonce(peerId, 1)
      );
      for (const m of step.outbound) queue.push({ from: peerId, msg: m });
    }
    pumpMesh(sessions, activePeers, queue);

    // Alpha sends its commit ONLY to bravo, then abruptly disconnects before charlie/delta get it!
    const alphaStep = sessions
      .get("peer-alpha")!
      .submitLocalTurn(
        [{ type: "RECORD_DEED", factionId: "clan-alf", renownDelta: 5 }],
        deterministicNonce("peer-alpha", 1)
      );
    sessions.get("peer-bravo")!.handleMessage("peer-alpha", alphaStep.outbound[0]!);

    activePeers.delete("peer-alpha");
    for (const peerId of activePeers) {
      sessions.get(peerId)!.handlePeerDisconnected("peer-alpha");
    }

    // Bravo and Charlie vote bot takeover mid-turn -> immediately unblocks Turn 1 reveals & resolution!
    const voteQueue: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const m of sessions.get("peer-bravo")!.voteBotTakeover("clan-alf").outbound) {
      voteQueue.push({ from: "peer-bravo", msg: m });
    }
    for (const m of sessions.get("peer-charlie")!.voteBotTakeover("clan-alf").outbound) {
      voteQueue.push({ from: "peer-charlie", msg: m });
    }
    pumpMesh(sessions, activePeers, voteQueue);

    // Turn 1 MUST have resolved cleanly to Turn 2 with bit-identical hash & chain on all 3 peers
    const hashes = new Set<string>();
    const chains = new Set<string>();
    for (const peerId of activePeers) {
      const snap = sessions.get(peerId)!.getSnapshot();
      expect(snap.turn).toBe(2);
      expect(snap.phase).toBe("PLANNING");
      expect(snap.desyncInfo).toBeNull();
      hashes.add(snap.stateHash);
      chains.add(canonicalStringify(snap.turnHashChain));
    }
    expect(hashes.size).toBe(1);
    expect(chains.size).toBe(1);
  });

  it("handles reconnect SNAPSHOT_SYNC handoff, resumes matching stateHash, and rejects tampered snapshots", () => {
    const { sessions, slots } = make4PeerSessions(79355);
    const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));

    // Play Turn 1 with all 4 peers
    const q1: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const slot of slots) {
      const s = sessions.get(slot.peerId!)!;
      for (const m of s.submitLocalTurn([], deterministicNonce(slot.peerId!, 1)).outbound) {
        q1.push({ from: slot.peerId!, msg: m });
      }
    }
    pumpMesh(sessions, activePeers, q1);

    // Alpha disconnects at Turn 2, gets bot-taken-over, and B/C/D play Turns 2 and 3 -> now at Turn 4
    activePeers.delete("peer-alpha");
    for (const peerId of activePeers) {
      sessions.get(peerId)!.handlePeerDisconnected("peer-alpha");
    }
    const vq: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const m of sessions.get("peer-bravo")!.voteBotTakeover("clan-alf").outbound) {
      vq.push({ from: "peer-bravo", msg: m });
    }
    for (const m of sessions.get("peer-charlie")!.voteBotTakeover("clan-alf").outbound) {
      vq.push({ from: "peer-charlie", msg: m });
    }
    pumpMesh(sessions, activePeers, vq);

    for (let turn = 2; turn <= 3; turn++) {
      const q: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const peerId of activePeers) {
        const s = sessions.get(peerId)!;
        const cmds = pickRealCommandsForFaction(s.getSnapshot().state, s.getSnapshot().localFactionId, turn);
        for (const m of s.submitLocalTurn(cmds, deterministicNonce(peerId, turn)).outbound) {
          q.push({ from: peerId, msg: m });
        }
      }
      pumpMesh(sessions, activePeers, q);
    }

    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    expect(alpha.getSnapshot().turn).toBe(2);
    expect(bravo.getSnapshot().turn).toBe(4);

    // Before real reconnect: test rejecting tampered SNAPSHOT_SYNC (broken hash chain & non-coordinator)
    const bravoSnap = bravo.getSnapshot();
    const fakeNonCoordSnapshot: SnapshotSyncMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "SNAPSHOT_SYNC",
      fromCoordinatorId: "peer-delta",
      targetPeerId: "peer-alpha",
      state: bravoSnap.state,
      mapDefinition: TWIN_FJORDS_MAP,
      slots: bravoSnap.slots.map((s) =>
        s.factionId === "clan-alf"
          ? {
              ...s,
              controller: "HUMAN",
              peerId: "peer-alpha",
              connectionState: "CONNECTED",
              botPersonality: null
            }
          : s
      ),
      turnHashChain: bravoSnap.turnHashChain,
      pendingBotTakeoverVotes: {}
    };
    expect(alpha.handleMessage("peer-delta", fakeNonCoordSnapshot).violation?.code).toBe(
      "INVALID_SNAPSHOT"
    );

    const tamperedChainSnapshot: SnapshotSyncMessage = {
      ...fakeNonCoordSnapshot,
      fromCoordinatorId: "peer-bravo",
      turnHashChain: bravoSnap.turnHashChain.map((entry, idx) =>
        idx === bravoSnap.turnHashChain.length - 1
          ? { ...entry, commitsHash: "f".repeat(64) }
          : entry
      )
    };
    expect(alpha.handleMessage("peer-bravo", tamperedChainSnapshot).violation?.code).toBe(
      "INVALID_SNAPSHOT"
    );

    // Legitimate reconnect: Alpha rejoins mesh, receives honest majority Turn 4 ACKs, and emits RECONNECT_REQUEST
    activePeers.add("peer-alpha");
    for (const pid of ["peer-bravo", "peer-charlie"] as const) {
      const ack4 = sessions
        .get(pid)!
        .getCurrentTurnMessages()
        .find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      expect(alpha.handleMessage(pid, ack4).violation).toBeUndefined();
    }
    const reconStep = alpha.requestReconnect();
    expect(reconStep.outbound).toHaveLength(1);
    expect(reconStep.outbound[0]!.type).toBe("RECONNECT_REQUEST");

    pumpMesh(sessions, activePeers, [{ from: "peer-alpha", msg: reconStep.outbound[0]! }]);

    // Alpha has caught up to Turn 4 with identical stateHash & turnHashChain,
    // and clan-alf remains BOT (no unilateral mid-match BOT->HUMAN flip on reconnect request)
    expect(alpha.getSnapshot().turn).toBe(4);
    expect(alpha.getSnapshot().stateHash).toBe(bravo.getSnapshot().stateHash);
    expect(canonicalStringify(alpha.getSnapshot().turnHashChain)).toBe(
      canonicalStringify(bravo.getSnapshot().turnHashChain)
    );
    expect(
      alpha.getSnapshot().slots.find((s) => s.factionId === "clan-alf")!.controller
    ).toBe("BOT");

    // All 3 remaining human peers + BOT clan-alf play Turn 4 and Turn 5 with bit-identical stateHash
    for (let turn = 4; turn <= 5; turn++) {
      const q: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const peerId of ["peer-bravo", "peer-charlie", "peer-delta"] as const) {
        const s = sessions.get(peerId)!;
        const cmds = pickRealCommandsForFaction(s.getSnapshot().state, s.getSnapshot().localFactionId, turn);
        for (const m of s.submitLocalTurn(cmds, deterministicNonce(peerId, turn)).outbound) {
          q.push({ from: peerId, msg: m });
        }
      }
      pumpMesh(sessions, activePeers, q);

      const hashes = new Set<string>();
      for (const peerId of activePeers) {
        const snap = sessions.get(peerId)!.getSnapshot();
        expect(snap.turn).toBe(turn + 1);
        hashes.add(snap.stateHash);
      }
      expect(hashes.size).toBe(1);
    }
  });

  it("round-trips MP .raventide saves with verified turnHashChain compressed in payload via Rust/WASM AES-256-GCM and rejects tampered chains", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));
    const { sessions, slots } = make4PeerSessions(79377);
    const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));

    // Advance 3 turns
    for (let turn = 1; turn <= 3; turn++) {
      const q: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const slot of slots) {
        const s = sessions.get(slot.peerId!)!;
        const cmds = pickRealCommandsForFaction(s.getSnapshot().state, slot.factionId, turn);
        for (const m of s.submitLocalTurn(cmds, deterministicNonce(slot.peerId!, turn)).outbound) {
          q.push({ from: slot.peerId!, msg: m });
        }
      }
      pumpMesh(sessions, activePeers, q);
    }

    const alphaSnap = sessions.get("peer-alpha")!.getSnapshot();
    const salt = new Uint8Array(16).fill(0x41);
    const nonce = new Uint8Array(12).fill(0x52);

    // 1. Valid MP save with turnHashChain round-trips cleanly (commitments in AAD header, chain in compressed encrypted payload)
    const sealedMp = encodeSaveFile(sim, alphaSnap.state, {
      mode: "mp",
      turnHashChain: alphaSnap.turnHashChain,
      salt,
      nonce
    });
    const decodedMp = decodeSaveFile(sim, sealedMp, {
      expectedMode: "mp",
      expectedGenesisChainHash: alphaSnap.turnHashChain[0]!.chainHash
    });
    expect(decodedMp.header.mode).toBe("mp");
    expect(decodedMp.header.genesisChainHash).toBe(alphaSnap.turnHashChain[0]!.chainHash);
    expect(decodedMp.header.finalChainHash).toBe(
      alphaSnap.turnHashChain[alphaSnap.turnHashChain.length - 1]!.chainHash
    );
    expect(decodedMp.header.chainLength).toBe(4);
    expect(decodedMp.turnHashChain).toHaveLength(4);
    expect(canonicalStringify(decodedMp.turnHashChain)).toBe(
      canonicalStringify(alphaSnap.turnHashChain)
    );
    expect(computeStateHash(decodedMp.state)).toBe(alphaSnap.stateHash);

    // 2. SP save remains 100% backward compatible (no chain fields in header or decoded output)
    const sealedSp = encodeSaveFile(sim, alphaSnap.state, { mode: "sp", salt, nonce });
    const decodedSp = decodeSaveFile(sim, sealedSp, { expectedMode: "sp" });
    expect(decodedSp.header.mode).toBe("sp");
    expect(decodedSp.header.genesisChainHash).toBeUndefined();
    expect(decodedSp.turnHashChain).toBeUndefined();

    // 3. Omitting turnHashChain on MP save OR passing turnHashChain to SP save is rejected
    expect(() =>
      encodeSaveFile(sim, alphaSnap.state, { mode: "mp", salt, nonce })
    ).toThrow(/turnHashChain/i);
    expect(() =>
      encodeSaveFile(sim, alphaSnap.state, {
        mode: "sp",
        turnHashChain: alphaSnap.turnHashChain,
        salt,
        nonce
      })
    ).toThrow(/mp|multiplayer/i);

    // 4. expectedMode & expectedGenesisChainHash mismatches are rejected
    expect(() => decodeSaveFile(sim, sealedSp, { expectedMode: "mp" })).toThrow(/mode/i);
    expect(() => decodeSaveFile(sim, sealedMp, { expectedMode: "sp" })).toThrow(/mode/i);
    expect(() =>
      decodeSaveFile(sim, sealedMp, {
        expectedMode: "mp",
        expectedGenesisChainHash: "f".repeat(64)
      })
    ).toThrow(/genesisChainHash/i);

    // 5. Tampered turnHashChain encrypted inside a valid AES-GCM container is rejected by decodeSaveFile
    const enc = new TextEncoder();
    const tamperedChain = alphaSnap.turnHashChain.map((entry, idx) =>
      idx === alphaSnap.turnHashChain.length - 1
        ? { ...entry, commitsHash: "9".repeat(64) }
        : entry
    );
    const tamperedHeader: SaveFileHeader = {
      formatVersion: 1,
      gameVersion: "0.3.0",
      turn: alphaSnap.state.turn,
      year: alphaSnap.state.year,
      season: alphaSnap.state.season,
      mapId: alphaSnap.state.mapId,
      stateHash: alphaSnap.stateHash,
      mode: "mp",
      genesisChainHash: tamperedChain[0]!.chainHash,
      finalChainHash: tamperedChain[tamperedChain.length - 1]!.chainHash,
      chainLength: tamperedChain.length
    };
    const sealedTamperedChain = sim.encryptSave(
      enc.encode(canonicalStringify(tamperedHeader)),
      enc.encode(canonicalStringify({ state: alphaSnap.state, turnHashChain: tamperedChain })),
      salt,
      nonce
    );
    expect(() => decodeSaveFile(sim, sealedTamperedChain)).toThrow(/corrupted or tampered|hash chain/i);
  });

  // ---------------------------------------------------------------------------
  // Carbon M9 Sync & Security Audit Regression Tests
  // ---------------------------------------------------------------------------

  it("Carbon MAJOR #1: rejects forged RECORD_DEED deltas, duplicate RECORD_DEED, and client-authored battle commands in MP", () => {
    const { sessions } = make4PeerSessions();
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;

    // 1. Local submitLocalTurn rejects forged renownDelta, duplicate RECORD_DEED, APPLY_WARBAND_BATTLE, RESOLVE_SIEGE_ASSAULT
    expect(
      alpha.submitLocalTurn(
        [{ type: "RECORD_DEED", factionId: "clan-alf", renownDelta: 9999 }],
        deterministicNonce("peer-alpha", 1)
      ).violation?.code
    ).toBe("UNAUTHORIZED_COMMAND");

    expect(
      alpha.submitLocalTurn(
        [
          { type: "RECORD_DEED", factionId: "clan-alf", renownDelta: 5 },
          { type: "RECORD_DEED", factionId: "clan-alf", renownDelta: 5 }
        ],
        deterministicNonce("peer-alpha", 1)
      ).violation?.code
    ).toBe("UNAUTHORIZED_COMMAND");

    const fakeBattleResult = {
      winner: "ATTACKER" as const,
      ticks: 10,
      attackerCasualties: 0,
      defenderCasualties: 100,
      skippedOpeningVolley: false,
      attackers: [],
      defenders: [],
      frames: []
    };

    expect(
      alpha.submitLocalTurn(
        [
          {
            type: "APPLY_WARBAND_BATTLE",
            factionId: "clan-alf",
            attackerWarbandId: "clan-alf-hird",
            defenderWarbandId: "clan-bjorn-hird",
            result: fakeBattleResult
          }
        ],
        deterministicNonce("peer-alpha", 1)
      ).violation?.code
    ).toBe("UNAUTHORIZED_COMMAND");

    expect(
      alpha.submitLocalTurn(
        [
          {
            type: "RESOLVE_SIEGE_ASSAULT",
            factionId: "clan-alf",
            siegeId: "siege-1",
            result: fakeBattleResult
          }
        ],
        deterministicNonce("peer-alpha", 1)
      ).violation?.code
    ).toBe("UNAUTHORIZED_COMMAND");

    // 2. Remote TURN_REVEAL with honestly committed forged commands MUST be rejected with UNAUTHORIZED_COMMAND
    const forgedCases: Array<{ peerId: PeerId; factionId: string; commands: GameCommand[] }> = [
      {
        peerId: "peer-bravo",
        factionId: "clan-bjorn",
        commands: [{ type: "RECORD_DEED", factionId: "clan-bjorn", renownDelta: 9999 }]
      },
      {
        peerId: "peer-charlie",
        factionId: "clan-cormac",
        commands: [
          { type: "RECORD_DEED", factionId: "clan-cormac", renownDelta: 5 },
          { type: "RECORD_DEED", factionId: "clan-cormac", renownDelta: 5 }
        ]
      },
      {
        peerId: "peer-delta",
        factionId: "clan-dag",
        commands: [
          {
            type: "APPLY_WARBAND_BATTLE",
            factionId: "clan-dag",
            attackerWarbandId: "clan-dag-hird",
            defenderWarbandId: "clan-alf-hird",
            result: fakeBattleResult
          }
        ]
      }
    ];

    for (const tc of forgedCases) {
      const nonce = deterministicNonce(tc.peerId, 1);
      const commitHash = computeTurnCommitHash(ROOM_ID, 1, tc.peerId, tc.factionId, tc.commands, nonce);
      expect(
        alpha.handleMessage(tc.peerId, {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "TURN_COMMIT",
          turn: 1,
          peerId: tc.peerId,
          factionId: tc.factionId,
          commitHash
        }).violation
      ).toBeUndefined();

      const revealRes = alpha.handleMessage(tc.peerId, {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: tc.peerId,
        factionId: tc.factionId,
        commands: tc.commands,
        nonce
      });
      expect(revealRes.violation?.code).toBe("UNAUTHORIZED_COMMAND");
    }

    // Also verify remote RESOLVE_SIEGE_ASSAULT rejection on bravo
    const siegeCmds: GameCommand[] = [
      {
        type: "RESOLVE_SIEGE_ASSAULT",
        factionId: "clan-alf",
        siegeId: "siege-fake",
        result: fakeBattleResult
      }
    ];
    const alphaNonce = deterministicNonce("peer-alpha", 1);
    const siegeCommitHash = computeTurnCommitHash(
      ROOM_ID,
      1,
      "peer-alpha",
      "clan-alf",
      siegeCmds,
      alphaNonce
    );
    expect(
      bravo.handleMessage("peer-alpha", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_COMMIT",
        turn: 1,
        peerId: "peer-alpha",
        factionId: "clan-alf",
        commitHash: siegeCommitHash
      }).violation
    ).toBeUndefined();
    expect(
      bravo.handleMessage("peer-alpha", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-alpha",
        factionId: "clan-alf",
        commands: siegeCmds,
        nonce: alphaNonce
      }).violation?.code
    ).toBe("UNAUTHORIZED_COMMAND");
  });

  it("Carbon MAJOR #2: deterministically skips invalid reducer commands in MP TURN_REVEAL without deadlocking REVEALING", () => {
    const { sessions, slots } = make4PeerSessions(79322);
    const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));

    const queue: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const slot of slots) {
      const peerId = slot.peerId!;
      const s = sessions.get(peerId)!;
      // Alpha submits a structurally valid command that fails reducer execution (unknown settlementId)
      const cmds: GameCommand[] =
        peerId === "peer-alpha"
          ? [
              {
                type: "START_CONSTRUCTION",
                factionId: "clan-alf",
                settlementId: "non-existent-settlement",
                action: "UPGRADE_HALL"
              },
              { type: "RECORD_DEED", factionId: "clan-alf", renownDelta: 5 }
            ]
          : [{ type: "RECORD_DEED", factionId: slot.factionId, renownDelta: 5 }];
      const step = s.submitLocalTurn(cmds, deterministicNonce(peerId, 1));
      expect(step.violation).toBeUndefined();
      for (const m of step.outbound) queue.push({ from: peerId, msg: m });
    }

    let sawSkippedEvent = false;
    const pending = [...queue];
    while (pending.length > 0) {
      const { from, msg } = pending.shift()!;
      for (const targetPeerId of activePeers) {
        if (targetPeerId === from) continue;
        const res = sessions.get(targetPeerId)!.handleMessage(from, msg);
        expect(res.violation).toBeUndefined();
        if (res.turnResolved?.events.some((e) => e.kind === "COMMAND_SKIPPED")) {
          sawSkippedEvent = true;
        }
        for (const out of res.outbound) pending.push({ from: targetPeerId, msg: out });
      }
    }

    expect(sawSkippedEvent).toBe(true);
    const hashes = new Set<string>();
    for (const peerId of activePeers) {
      const snap = sessions.get(peerId)!.getSnapshot();
      expect(snap.turn).toBe(2);
      expect(snap.phase).toBe("PLANNING");
      expect(snap.desyncInfo).toBeNull();
      // The valid RECORD_DEED alongside the skipped invalid command STILL executed cleanly!
      expect(snap.state.factions.find((f) => f.id === "clan-alf")!.renown).toBeGreaterThanOrEqual(5);
      hashes.add(snap.stateHash);
    }
    expect(hashes.size).toBe(1);
  });

  it("Carbon MAJOR #3 & #7: allows bot takeover of unresponsive CONNECTED peer bound to turn and prevents asymmetric disconnect quorum split", () => {
    const { sessions, slots } = make4PeerSessions(79333);
    const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));

    // All 4 peers are CONNECTED; Alpha stalls in PLANNING without committing.
    // Bravo, Charlie, Delta commit Turn 1.
    const q: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const peerId of ["peer-bravo", "peer-charlie", "peer-delta"] as const) {
      const s = sessions.get(peerId)!;
      const step = s.submitLocalTurn(
        [{ type: "RECORD_DEED", factionId: s.getSnapshot().localFactionId, renownDelta: 5 }],
        deterministicNonce(peerId, 1)
      );
      for (const m of step.outbound) q.push({ from: peerId, msg: m });
    }
    pumpMesh(sessions, activePeers, q);

    // Asymmetric disconnect: ONLY Bravo locally observes peer-delta as DISCONNECTED!
    sessions.get("peer-bravo")!.handlePeerDisconnected("peer-delta");

    // Bravo votes to bot-takeover unresponsive CONNECTED peer-alpha (1 of 3 non-target humans).
    // Even though Bravo thinks only 2 non-target peers are connected (B, C), deterministic quorum
    // counts nonTargetHumanCount = 3 (B, C, D), so 1 vote MUST NOT trigger takeover on Bravo!
    const voteB = sessions.get("peer-bravo")!.voteBotTakeover("clan-alf");
    expect(voteB.violation).toBeUndefined();
    const voteBMsg = voteB.outbound[0] as VoteBotTakeoverMessage;
    expect(voteBMsg.type).toBe("VOTE_BOT_TAKEOVER");
    expect(voteBMsg.turn).toBe(1);

    expect(
      sessions.get("peer-bravo")!.getSnapshot().slots.find((s) => s.factionId === "clan-alf")!
        .controller
    ).toBe("HUMAN");

    // Stale / far-future turn votes are rejected with STALE_TURN
    expect(
      sessions.get("peer-charlie")!.handleMessage("peer-bravo", {
        ...voteBMsg,
        turn: 5
      }).violation?.code
    ).toBe("STALE_TURN");

    // Deliver Bravo's vote, then Charlie votes too (2 of 3 > 1.5 -> strict majority on ALL peers!)
    const voteQueue: Array<{ from: PeerId; msg: P2PWireMessage }> = [
      { from: "peer-bravo", msg: voteBMsg }
    ];
    const voteC = sessions.get("peer-charlie")!.voteBotTakeover("clan-alf");
    expect(voteC.violation).toBeUndefined();
    for (const m of voteC.outbound) voteQueue.push({ from: "peer-charlie", msg: m });

    // Deliver votes among B, C, D (alpha stays unresponsive)
    const activeBCD = new Set<PeerId>(["peer-bravo", "peer-charlie", "peer-delta"]);
    pumpMesh(sessions, activeBCD, voteQueue);

    const hashes = new Set<string>();
    for (const peerId of activeBCD) {
      const snap = sessions.get(peerId)!.getSnapshot();
      expect(snap.turn).toBe(2);
      expect(snap.phase).toBe("PLANNING");
      expect(snap.slots.find((s) => s.factionId === "clan-alf")!.controller).toBe("BOT");
      hashes.add(snap.stateHash);
    }
    expect(hashes.size).toBe(1);

    // Lagging turn-1 vote arriving at turn 2 (state.turn - 1) is tolerated without STALE_TURN
    expect(
      sessions.get("peer-delta")!.handleMessage("peer-charlie", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "VOTE_BOT_TAKEOVER",
        turn: 1,
        targetFactionId: "clan-bjorn",
        voterPeerId: "peer-charlie"
      }).violation
    ).toBeUndefined();

    // Advance Turn 2 -> Turn 3; now turn-1 vote (state.turn - 2) MUST be rejected with STALE_TURN
    const q2: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const peerId of activeBCD) {
      const step = sessions
        .get(peerId)!
        .submitLocalTurn([], deterministicNonce(peerId, 2));
      for (const m of step.outbound) q2.push({ from: peerId, msg: m });
    }
    pumpMesh(sessions, activeBCD, q2);
    expect(sessions.get("peer-delta")!.getSnapshot().turn).toBe(3);

    expect(
      sessions.get("peer-delta")!.handleMessage("peer-charlie", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "VOTE_BOT_TAKEOVER",
        turn: 1,
        targetFactionId: "clan-bjorn",
        voterPeerId: "peer-charlie"
      }).violation?.code
    ).toBe("STALE_TURN");
  });

  it("Carbon MAJOR #4: recovers partial reveal split via verified reveal gossip without desyncing commitsHash", () => {
    const { sessions, slots } = make4PeerSessions(79344);
    const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));

    // All 4 peers commit Turn 1 and exchange commits so all enter REVEALING
    const commitMsgs: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const slot of slots) {
      const peerId = slot.peerId!;
      const step = sessions
        .get(peerId)!
        .submitLocalTurn(
          [{ type: "RECORD_DEED", factionId: slot.factionId, renownDelta: 5 }],
          deterministicNonce(peerId, 1)
        );
      for (const m of step.outbound) commitMsgs.push({ from: peerId, msg: m });
    }

    // Deliver commits manually and collect reveals WITHOUT auto-pumping yet
    const revealMsgs: Array<{ from: PeerId; msg: TurnRevealMessage }> = [];
    for (const { from, msg } of commitMsgs) {
      for (const target of activePeers) {
        if (target === from) continue;
        const r = sessions.get(target)!.handleMessage(from, msg);
        expect(r.violation).toBeUndefined();
        for (const out of r.outbound) {
          if (out.type === "TURN_REVEAL") {
            revealMsgs.push({ from: target, msg: out });
          }
        }
      }
    }

    // Deliver B, C, D reveals to everyone, but deliver Alpha's reveal ONLY to Bravo!
    const alphaReveal = revealMsgs.find((r) => r.from === "peer-alpha")!;
    const gossipQueue: Array<{ from: PeerId; msg: P2PWireMessage }> = [];

    for (const r of revealMsgs) {
      if (r.from === "peer-alpha") continue;
      for (const target of activePeers) {
        if (target === r.from) continue;
        const res = sessions.get(target)!.handleMessage(r.from, r.msg);
        expect(res.violation).toBeUndefined();
      }
    }

    // Now Alpha sends its reveal ONLY to Bravo; Bravo MUST verify and gossip it in outbound!
    const bravoRes = sessions.get("peer-bravo")!.handleMessage("peer-alpha", alphaReveal.msg);
    expect(bravoRes.violation).toBeUndefined();
    const gossipedAlphaReveal = bravoRes.outbound.find(
      (m): m is TurnRevealMessage => m.type === "TURN_REVEAL" && m.peerId === "peer-alpha"
    );
    expect(gossipedAlphaReveal).toBeDefined();

    // Deliver Bravo's outbound (containing gossiped Alpha reveal + Bravo's ack) to Charlie & Delta
    for (const m of bravoRes.outbound) gossipQueue.push({ from: "peer-bravo", msg: m });
    pumpMesh(sessions, activePeers, gossipQueue);

    // Also deliver remaining reveals to Alpha so Alpha finishes too
    expect(sessions.get("peer-alpha")!.getSnapshot().turn).toBe(2);
    const hashes = new Set<string>();
    const chains = new Set<string>();
    for (const peerId of activePeers) {
      const snap = sessions.get(peerId)!.getSnapshot();
      expect(snap.turn).toBe(2);
      expect(snap.phase).toBe("PLANNING");
      expect(snap.desyncInfo).toBeNull();
      hashes.add(snap.stateHash);
      chains.add(canonicalStringify(snap.turnHashChain));
    }
    expect(hashes.size).toBe(1);
    expect(chains.size).toBe(1);

    // Relayed TURN_REVEAL from unknown peer or without matching commit MUST be rejected
    const { sessions: s2 } = make4PeerSessions(79345);
    const c2 = s2.get("peer-charlie")!;
    expect(
      c2.handleMessage("peer-intruder", alphaReveal.msg).violation?.code
    ).toBe("UNKNOWN_PEER");
    expect(
      c2.handleMessage("peer-bravo", alphaReveal.msg).violation?.code
    ).toBe("SPOOFED_SENDER");

    // Also test VOTE_BOT_TAKEOVER triggering verified reveal gossip from a peer that holds the reveal
    const { sessions: s3, slots: slots3 } = make4PeerSessions(79346);
    const active3 = new Set<PeerId>(slots3.map((s) => s.peerId!));
    const c3: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const slot of slots3) {
      const step = s3
        .get(slot.peerId!)!
        .submitLocalTurn(
          [{ type: "RECORD_DEED", factionId: slot.factionId, renownDelta: 5 }],
          deterministicNonce(slot.peerId!, 1)
        );
      for (const m of step.outbound) c3.push({ from: slot.peerId!, msg: m });
    }
    const r3: Array<{ from: PeerId; msg: TurnRevealMessage }> = [];
    for (const { from, msg } of c3) {
      for (const target of active3) {
        if (target === from) continue;
        const res = s3.get(target)!.handleMessage(from, msg);
        for (const out of res.outbound) {
          if (out.type === "TURN_REVEAL") r3.push({ from: target, msg: out });
        }
      }
    }
    // Deliver Alpha's reveal ONLY to Bravo (and drop Bravo's initial gossip); Charlie still lacks Alpha's reveal
    const aRev3 = r3.find((r) => r.from === "peer-alpha")!;
    s3.get("peer-bravo")!.handleMessage("peer-alpha", aRev3.msg);
    const charlieVote = s3.get("peer-charlie")!.voteBotTakeover("clan-alf");
    const bravoVoteResp = s3
      .get("peer-bravo")!
      .handleMessage("peer-charlie", charlieVote.outbound[0]!);
    expect(bravoVoteResp.violation).toBeUndefined();
    expect(
      bravoVoteResp.outbound.some(
        (m) => m.type === "TURN_REVEAL" && m.peerId === "peer-alpha" && m.factionId === "clan-alf"
      )
    ).toBe(true);
  });

  it("Carbon MAJOR #5 & MINOR #1: rejects unsolicited/forged SNAPSHOT_SYNC, immutable slot tampering, and mismatched RECONNECT_REQUEST chainHash", () => {
    const { sessions, slots } = make4PeerSessions(79356);
    const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));

    expect(electCoordinatorExcluding(slots, "peer-alpha")).toBe("peer-bravo");

    // Advance Turn 1 -> Turn 2
    const q1: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const slot of slots) {
      const step = sessions
        .get(slot.peerId!)!
        .submitLocalTurn([], deterministicNonce(slot.peerId!, 1));
      for (const m of step.outbound) q1.push({ from: slot.peerId!, msg: m });
    }
    pumpMesh(sessions, activePeers, q1);

    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const bravoSnap = bravo.getSnapshot();

    // 1. Unsolicited SNAPSHOT_SYNC (before requestReconnect()) MUST be rejected even from real coordinator!
    const validSnapshot: SnapshotSyncMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "SNAPSHOT_SYNC",
      fromCoordinatorId: "peer-bravo",
      targetPeerId: "peer-alpha",
      state: bravoSnap.state,
      mapDefinition: TWIN_FJORDS_MAP,
      slots: bravoSnap.slots,
      turnHashChain: bravoSnap.turnHashChain,
      pendingBotTakeoverVotes: {}
    };
    expect(alpha.handleMessage("peer-bravo", validSnapshot).violation?.code).toBe("INVALID_SNAPSHOT");

    // 2. Request reconnect -> awaitingReconnectSync becomes true
    alpha.requestReconnect();

    // 3. Forged SNAPSHOT_SYNC from peer-delta claiming bravo & charlie are DISCONNECTED in msg.slots
    // MUST still be rejected because expectedCoordinator is elected from trusted local this.slots!
    const forgedCoordSlots: PeerSlot[] = bravoSnap.slots.map((s) =>
      s.peerId === "peer-bravo" || s.peerId === "peer-charlie"
        ? { ...s, connectionState: "DISCONNECTED" }
        : s
    );
    expect(
      alpha.handleMessage("peer-delta", {
        ...validSnapshot,
        fromCoordinatorId: "peer-delta",
        slots: forgedCoordSlots
      }).violation?.code
    ).toBe("INVALID_SNAPSHOT");

    // 4. Immutable slot tampering (changed originalPeerId or wrong botPersonality) MUST be rejected
    const forgedOriginalPeerSlots: PeerSlot[] = bravoSnap.slots.map((s) =>
      s.slot === 2 ? { ...s, originalPeerId: "peer-attacker", peerId: "peer-attacker" } : s
    );
    expect(
      alpha.handleMessage("peer-bravo", {
        ...validSnapshot,
        slots: forgedOriginalPeerSlots
      }).violation?.code
    ).toBe("INVALID_SNAPSHOT");

    const forgedPersonalitySlots: PeerSlot[] = bravoSnap.slots.map((s) =>
      s.slot === 2
        ? {
            ...s,
            controller: "BOT",
            peerId: null,
            connectionState: "DISCONNECTED",
            botPersonality: "FAITH_ZEALOT" // slot 2 % 5 === 2 => MERCHANT_JARL, not FAITH_ZEALOT!
          }
        : s
    );
    expect(
      alpha.handleMessage("peer-bravo", {
        ...validSnapshot,
        slots: forgedPersonalitySlots
      }).violation?.code
    ).toBe("INVALID_MESSAGE");

    // 5. RECONNECT_REQUEST with wrong lastChainHash or out-of-range lastTurn rejected
    const badHashReq: ReconnectRequestMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "RECONNECT_REQUEST",
      peerId: "peer-alpha",
      factionId: "clan-alf",
      lastTurn: 2,
      lastChainHash: "a".repeat(64)
    };
    expect(bravo.handleMessage("peer-alpha", badHashReq).violation?.code).toBe("INVALID_SNAPSHOT");

    const badTurnReq: ReconnectRequestMessage = {
      ...badHashReq,
      lastTurn: 99
    };
    expect(bravo.handleMessage("peer-alpha", badTurnReq).violation?.code).toBe("STALE_TURN");

    // 6. Valid SNAPSHOT_SYNC succeeds and clears awaitingReconnectSync:
    //    - identical duplicate from any eligible remote peer is idempotently ignored (Pass 25 MINOR #1)
    //    - unsolicited snapshot from an unknown peer or with modified state is rejected with INVALID_SNAPSHOT
    const appliedValid = alpha.handleMessage("peer-bravo", validSnapshot);
    expect(appliedValid.violation).toBeUndefined();
    expect(appliedValid.snapshotApplied).toBe(true);
    const dupValid = alpha.handleMessage("peer-bravo", validSnapshot);
    expect(dupValid.violation).toBeUndefined();
    expect(dupValid.snapshotApplied).toBeUndefined();
    expect(dupValid.outbound).toEqual([]);
    const dupOtherEligible = alpha.handleMessage("peer-charlie", {
      ...validSnapshot,
      fromCoordinatorId: "peer-charlie"
    });
    expect(dupOtherEligible.violation).toBeUndefined();
    expect(dupOtherEligible.snapshotApplied).toBeUndefined();
    expect(
      alpha.handleMessage("peer-intruder", { ...validSnapshot, fromCoordinatorId: "peer-intruder" })
        .violation?.code
    ).toBe("INVALID_SNAPSHOT");
  });

  it("Carbon MAJOR #9: rejects 12,000-level nested payloads cleanly without stack overflow", () => {
    const { sessions } = make4PeerSessions();
    const alpha = sessions.get("peer-alpha")!;

    const root: Record<string, unknown> = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "SNAPSHOT_SYNC"
    };
    let cursor: Record<string, unknown> = root;
    for (let i = 0; i < 12_000; i++) {
      const next: Record<string, unknown> = {};
      cursor.nested = next;
      cursor = next;
    }

    expect(validateWireMessage(root)).toBeNull();
    expect(alpha.handleMessage("peer-bravo", root).violation?.code).toBe("INVALID_MESSAGE");
    expect(() => canonicalStringify(root)).toThrow(RangeError);
    expect(() => canonicalStringify(root)).toThrow(/nesting depth/i);
  });

  it("Carbon NECESSARY #4, #5 & MINOR #1: rejects unknown extra keys, binds peerId in commit hash, and bounds violations to 128 entries", () => {
    const { sessions, initialState } = make4PeerSessions();
    const alpha = sessions.get("peer-alpha")!;

    // 1. computeTurnCommitHash binds peerId
    const cmds: GameCommand[] = [{ type: "NOOP", factionId: "clan-alf" }];
    const h1 = computeTurnCommitHash(ROOM_ID, 1, "peer-alpha", "clan-alf", cmds, deterministicNonce("peer-alpha", 1));
    const h2 = computeTurnCommitHash(ROOM_ID, 1, "peer-bravo", "clan-alf", cmds, deterministicNonce("peer-alpha", 1));
    expect(h1).not.toBe(h2);

    // 2. Extra unknown keys rejected on TurnHashChainEntry
    const genesis = createGenesisHashChainEntry(initialState);
    expect(
      verifyTurnHashChain([{ ...genesis, extraField: 123 } as unknown as TurnHashChainEntry]).valid
    ).toBe(false);

    // 3. Extra unknown keys rejected on GameCommand inside TURN_REVEAL
    expect(
      validateWireMessage({
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-bravo",
        factionId: "clan-bjorn",
        nonce: deterministicNonce("peer-bravo", 1),
        commands: [{ type: "NOOP", factionId: "clan-bjorn", smuggled: true }]
      })
    ).toBeNull();

    // 4. Extra unknown keys rejected on PeerSlot inside LOBBY_START
    const baseSlots = make4PeerSlots();
    expect(
      validateWireMessage({
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "LOBBY_START",
        seed: 42,
        mapId: TWIN_FJORDS_MAP.id,
        initialStateHash: computeStateHash(initialState),
        slots: [{ ...baseSlots[0]!, smuggled: true }, ...baseSlots.slice(1)]
      })
    ).toBeNull();

    // 5. Violations ring buffer bounded to 128 entries
    for (let i = 0; i < 200; i++) {
      alpha.handleMessage("peer-bravo", { bad: i });
    }
    expect(alpha.getSnapshot().violations).toHaveLength(128);
  });

  it("Carbon MAJOR #11: compresses a 250-turn MP turnHashChain cleanly under MAX_HEADER_BYTES and round-trips bit-identically", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));
    const { initialState } = make4PeerSessions(79366);
    const salt = new Uint8Array(16).fill(0x21);
    const nonce = new Uint8Array(12).fill(0x32);

    // Construct a valid 250-turn TurnHashChain
    let state: GameState = initialState;
    const chain: TurnHashChainEntry[] = [createGenesisHashChainEntry(state)];
    for (let t = 2; t <= 250; t++) {
      state = { ...state, turn: t };
      const commitsHash = computeCommitsRootHash([
        { factionId: "clan-alf", commitHash: t.toString(16).padStart(64, "0") }
      ]);
      chain.push(appendTurnHashChainEntry(chain, state, commitsHash));
    }
    expect(chain).toHaveLength(250);

    const sealed = encodeSaveFile(sim, state, {
      mode: "mp",
      turnHashChain: chain,
      salt,
      nonce
    });
    const rawDecrypted = sim.decryptSave(sealed);
    // Fixed-size AAD header stays tiny (< 1 KB, well under MAX_HEADER_BYTES = 64 KB)
    expect(rawDecrypted.headerBytes.byteLength).toBeLessThan(1024);
    expect(rawDecrypted.headerBytes.byteLength).toBeLessThan(MAX_HEADER_BYTES);

    const decoded = decodeSaveFile(sim, sealed, {
      expectedMode: "mp",
      expectedGenesisChainHash: chain[0]!.chainHash
    });
    expect(decoded.header.chainLength).toBe(250);
    expect(decoded.header.genesisChainHash).toBe(chain[0]!.chainHash);
    expect(decoded.header.finalChainHash).toBe(chain[249]!.chainHash);
    expect(decoded.turnHashChain).toHaveLength(250);
    expect(canonicalStringify(decoded.turnHashChain)).toBe(canonicalStringify(chain));
  });

  it("Carbon Pass 2 MAJOR #2: ignores STATE_HASH_ACK from BOT-taken-over peer and purges evicted peer buffers", () => {
    const { sessions, slots } = make4PeerSessions(79401);
    const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));

    // Advance Turn 1 -> Turn 2 cleanly across all 4 peers
    const q1: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const slot of slots) {
      const step = sessions
        .get(slot.peerId!)!
        .submitLocalTurn([], deterministicNonce(slot.peerId!, 1));
      for (const m of step.outbound) q1.push({ from: slot.peerId!, msg: m });
    }
    pumpMesh(sessions, activePeers, q1);

    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;

    // Before eviction, peer-delta injects future Turn 3 poisoned ACK, COMMIT, and VOTE into bravo's buffers
    const poisonedAckT3: StateHashAckMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 3,
      peerId: "peer-delta",
      stateHash: "e".repeat(64),
      chainHash: "d".repeat(64),
      slotsHash: "a".repeat(64)
    };
    const bufferedCommitT3: TurnCommitMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_COMMIT",
      turn: 3,
      peerId: "peer-delta",
      factionId: "clan-dag",
      commitHash: "c".repeat(64)
    };
    const bufferedVoteT3: VoteBotTakeoverMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "VOTE_BOT_TAKEOVER",
      turn: 3,
      targetFactionId: "clan-alf",
      voterPeerId: "peer-delta"
    };
    expect(bravo.handleMessage("peer-delta", poisonedAckT3).violation).toBeUndefined();
    expect(bravo.handleMessage("peer-delta", bufferedCommitT3).violation).toBeUndefined();
    expect(bravo.handleMessage("peer-delta", bufferedVoteT3).violation).toBeUndefined();

    // Alpha, Bravo, Charlie vote bot takeover on clan-dag (peer-delta) on Turn 2
    const activeABC = new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie"]);
    const voteQueue: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const voter of ["peer-alpha", "peer-bravo"] as const) {
      const vRes = sessions.get(voter)!.voteBotTakeover("clan-dag");
      expect(vRes.violation).toBeUndefined();
      for (const m of vRes.outbound) voteQueue.push({ from: voter, msg: m });
    }
    pumpMesh(sessions, activeABC, voteQueue);

    // Confirm peer-delta is now BOT with originalPeerId = "peer-delta"
    const dagSlot = bravo.getSnapshot().slots.find((s) => s.factionId === "clan-dag")!;
    expect(dagSlot.controller).toBe("BOT");
    expect(dagSlot.peerId).toBeNull();
    expect(dagSlot.originalPeerId).toBe("peer-delta");

    // 1. Direct STATE_HASH_ACK from evicted peer-delta MUST be silently ignored (Pass 6 NECESSARY #3) and NOT trigger DESYNCED,
    // while a truly unknown peer MUST still be rejected with UNKNOWN_PEER
    const poisonedAckT2: StateHashAckMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-delta",
      stateHash: "f".repeat(64),
      chainHash: "f".repeat(64),
      slotsHash: "f".repeat(64)
    };
    const directRes = bravo.handleMessage("peer-delta", poisonedAckT2);
    expect(directRes.violation).toBeUndefined();
    expect(directRes.outbound).toEqual([]);
    expect(bravo.getSnapshot().phase).toBe("PLANNING");
    expect(bravo.getSnapshot().desyncInfo).toBeNull();
    expect(
      bravo.handleMessage("peer-intruder", { ...poisonedAckT2, peerId: "peer-intruder" })
        .violation?.code
    ).toBe("UNKNOWN_PEER");

    // 2. Resolve Turn 2 -> Turn 3 among Alpha, Bravo, Charlie:
    // peer-delta's previously buffered Turn 3 poisoned ACK/COMMIT/VOTE MUST have been purged/skipped!
    const q2: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const peerId of activeABC) {
      const step = sessions.get(peerId)!.submitLocalTurn([], deterministicNonce(peerId, 2));
      expect(step.violation).toBeUndefined();
      for (const m of step.outbound) q2.push({ from: peerId, msg: m });
    }
    pumpMesh(sessions, activeABC, q2);

    const bravoSnapT3 = bravo.getSnapshot();
    expect(bravoSnapT3.turn).toBe(3);
    expect(bravoSnapT3.phase).toBe("PLANNING");
    expect(bravoSnapT3.desyncInfo).toBeNull();
    expect(bravoSnapT3.committedFactions).toEqual([]);
    expect(bravoSnapT3.botTakeoverVotes).toEqual({});
    expect(alpha.getSnapshot().stateHash).toBe(bravoSnapT3.stateHash);
    expect(charlie.getSnapshot().stateHash).toBe(bravoSnapT3.stateHash);
  });

  it("Carbon Pass 2 MAJOR #3: restores DISCONNECTED HUMAN slot to CONNECTED during REVEALING and on SNAPSHOT_SYNC without flipping BOT slots", () => {
    const { sessions, slots } = make4PeerSessions(79402);
    const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));

    // All 4 peers commit Turn 1 -> deliver commits only so everyone enters REVEALING (do not deliver reveals yet)
    const commitMsgs: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const slot of slots) {
      const step = sessions
        .get(slot.peerId!)!
        .submitLocalTurn(
          [{ type: "RECORD_DEED", factionId: slot.factionId, renownDelta: 5 }],
          deterministicNonce(slot.peerId!, 1)
        );
      for (const m of step.outbound) commitMsgs.push({ from: slot.peerId!, msg: m });
    }
    for (const { from, msg } of commitMsgs) {
      for (const target of activePeers) {
        if (target === from) continue;
        sessions.get(target)!.handleMessage(from, msg);
      }
    }

    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const delta = sessions.get("peer-delta")!;
    expect(alpha.getSnapshot().phase).toBe("REVEALING");
    expect(bravo.getSnapshot().phase).toBe("REVEALING");

    // Mark peer-delta disconnected on alpha and bravo during REVEALING
    alpha.handlePeerDisconnected("peer-delta");
    bravo.handlePeerDisconnected("peer-delta");
    expect(
      alpha.getSnapshot().slots.find((s) => s.factionId === "clan-dag")!.connectionState
    ).toBe("DISCONNECTED");

    // 1. RECONNECT_REQUEST during REVEALING MUST restore peer-delta to CONNECTED without clearing commits/reveals
    const reqStep = delta.requestReconnect();
    const reqMsg = reqStep.outbound[0] as ReconnectRequestMessage;
    const alphaResp = alpha.handleMessage("peer-delta", reqMsg);
    expect(alphaResp.violation).toBeUndefined();
    const alphaAfter = alpha.getSnapshot();
    expect(alphaAfter.phase).toBe("REVEALING");
    expect(alphaAfter.slots.find((s) => s.factionId === "clan-dag")!.connectionState).toBe("CONNECTED");
    expect(alphaAfter.committedFactions).toHaveLength(4);
    expect(alphaAfter.revealedFactions).toContain("clan-alf");

    const syncMsg = alphaResp.outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC");
    expect(syncMsg).toBeDefined();
    expect(syncMsg!.slots.find((s) => s.factionId === "clan-dag")!.connectionState).toBe("CONNECTED");

    // 2. handlePeerReconnected(remotePeerId) on non-coordinator during REVEALING MUST also restore CONNECTED
    const bravoReconn = bravo.handlePeerReconnected("peer-delta");
    expect(bravoReconn.violation).toBeUndefined();
    expect(
      bravo.getSnapshot().slots.find((s) => s.factionId === "clan-dag")!.connectionState
    ).toBe("CONNECTED");

    // 3. Even if SNAPSHOT_SYNC arrives with local HUMAN slot marked DISCONNECTED, handleSnapshotSync MUST force it CONNECTED
    const disconnectedLocalSync: SnapshotSyncMessage = {
      ...syncMsg!,
      slots: syncMsg!.slots.map((s) =>
        s.peerId === "peer-delta" ? { ...s, connectionState: "DISCONNECTED" } : s
      )
    };
    const deltaAdopt = delta.handleMessage("peer-alpha", disconnectedLocalSync);
    expect(deltaAdopt.violation).toBeUndefined();
    expect(
      delta.getSnapshot().slots.find((s) => s.factionId === "clan-dag")!.connectionState
    ).toBe("CONNECTED");

    // 4. BOT-taken-over slot MUST NEVER flip back to HUMAN on RECONNECT_REQUEST or handlePeerReconnected during REVEALING
    const { sessions: s2, slots: slots2 } = make4PeerSessions(79403);
    const active2 = new Set<PeerId>(slots2.map((s) => s.peerId!));
    const qVote: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const voter of ["peer-alpha", "peer-bravo"] as const) {
      for (const m of s2.get(voter)!.voteBotTakeover("clan-dag").outbound) {
        qVote.push({ from: voter, msg: m });
      }
    }
    pumpMesh(s2, new Set(["peer-alpha", "peer-bravo", "peer-charlie"]), qVote);
    // Enter REVEALING among remaining 3 humans
    const c2: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const p of ["peer-alpha", "peer-bravo", "peer-charlie"] as const) {
      for (const m of s2.get(p)!.submitLocalTurn([], deterministicNonce(p, 1)).outbound) {
        c2.push({ from: p, msg: m });
      }
    }
    for (const { from, msg } of c2) {
      for (const t of ["peer-alpha", "peer-bravo", "peer-charlie"] as const) {
        if (t !== from) s2.get(t)!.handleMessage(from, msg);
      }
    }
    expect(s2.get("peer-alpha")!.getSnapshot().phase).toBe("REVEALING");
    const botReconnReq = s2.get("peer-delta")!.requestReconnect().outbound[0]!;
    expect(s2.get("peer-alpha")!.handleMessage("peer-delta", botReconnReq).violation).toBeUndefined();
    expect(
      s2.get("peer-alpha")!.getSnapshot().slots.find((s) => s.factionId === "clan-dag")!.controller
    ).toBe("BOT");
    s2.get("peer-bravo")!.handlePeerReconnected("peer-delta");
    expect(
      s2.get("peer-bravo")!.getSnapshot().slots.find((s) => s.factionId === "clan-dag")!.controller
    ).toBe("BOT");
    expect(active2.size).toBe(4);
  });

  it("Carbon Pass 2 MAJOR #5: DESYNCED peer recovers via genesis requestReconnect() + SNAPSHOT_SYNC while still rejecting foreign genesis", () => {
    const { sessions, slots, hexMap, initialState } = make4PeerSessions(79404);
    const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));

    // Advance all 4 peers Turn 1 -> Turn 2
    const q1: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const slot of slots) {
      const step = sessions
        .get(slot.peerId!)!
        .submitLocalTurn(
          [{ type: "RECORD_DEED", factionId: slot.factionId, renownDelta: 5 }],
          deterministicNonce(slot.peerId!, 1)
        );
      for (const m of step.outbound) q1.push({ from: slot.peerId!, msg: m });
    }
    pumpMesh(sessions, activePeers, q1);

    // Create a genuinely diverged delta session that shares the EXACT same Turn 1 genesis,
    // but diverged at Turn 2 (different Turn 2 stateHash/chainHash)
    const genesisEntry = createGenesisHashChainEntry(initialState);
    const divergedTurn2State: GameState = {
      ...sessions.get("peer-delta")!.getSnapshot().state,
      factions: sessions
        .get("peer-delta")!
        .getSnapshot()
        .state.factions.map((f) => (f.id === "clan-dag" ? { ...f, renown: f.renown + 777 } : f))
    };
    const divergedTurn2Entry = appendTurnHashChainEntry(
      [genesisEntry],
      divergedTurn2State,
      "9".repeat(64)
    );
    const divergedDelta = new P2PTurnSyncSession({
      roomId: ROOM_ID,
      localPeerId: "peer-delta",
      mapDefinition: TWIN_FJORDS_MAP,
      hexMap,
      slots,
      initialState: divergedTurn2State,
      turnHashChain: [genesisEntry, divergedTurn2Entry]
    });

    // Feed real Turn 2 ACK from peer-alpha -> divergedDelta enters DESYNCED
    const alphaSnapT2 = sessions.get("peer-alpha")!.getSnapshot();
    const desyncRes = divergedDelta.handleMessage("peer-alpha", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-alpha",
      stateHash: alphaSnapT2.stateHash,
      chainHash: alphaSnapT2.turnHashChain[1]!.chainHash,
      slotsHash: computeSlotsHash(alphaSnapT2.slots)
    });
    expect(desyncRes.violation?.code).toBe("DESYNC_DETECTED");
    expect(divergedDelta.getSnapshot().phase).toBe("DESYNCED");

    // 1. requestReconnect() while DESYNCED MUST anchor at genesis (turn 1), NOT the diverged tail!
    const reconnStep = divergedDelta.requestReconnect();
    const reconnReq = reconnStep.outbound[0] as ReconnectRequestMessage;
    expect(reconnReq.type).toBe("RECONNECT_REQUEST");
    expect(reconnReq.lastTurn).toBe(1);
    expect(reconnReq.lastChainHash).toBe(genesisEntry.chainHash);

    // 2. Coordinator (peer-alpha) MUST accept genesis RECONNECT_REQUEST and emit SNAPSHOT_SYNC
    // Non-coordinator (peer-bravo) also responds with STATE_HASH_ACK(2), establishing strict majority {alpha, bravo}
    const alphaResp = sessions.get("peer-alpha")!.handleMessage("peer-delta", reconnReq);
    expect(alphaResp.violation).toBeUndefined();
    const bravoResp = sessions.get("peer-bravo")!.handleMessage("peer-delta", reconnReq);
    expect(bravoResp.violation).toBeUndefined();
    for (const m of bravoResp.outbound) {
      expect(divergedDelta.handleMessage("peer-bravo", m).violation).toBeUndefined();
    }
    const syncMsg = alphaResp.outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC");
    expect(syncMsg).toBeDefined();

    // 3. DESYNCED peer MUST still reject a foreign-genesis SNAPSHOT_SYNC!
    const { sessions: foreignSessions } = make4PeerSessions(99999);
    const foreignSnap = foreignSessions.get("peer-alpha")!.getSnapshot();
    const foreignSync: SnapshotSyncMessage = {
      ...syncMsg!,
      state: foreignSnap.state,
      turnHashChain: foreignSnap.turnHashChain
    };
    expect(divergedDelta.handleMessage("peer-alpha", foreignSync).violation?.code).toBe(
      "INVALID_SNAPSHOT"
    );

    // 4. DESYNCED peer MUST accept genuine room SNAPSHOT_SYNC (genesis matches, tail was divergent),
    // adopt state/chain, reset phase = PLANNING, and clear desyncInfo!
    const adoptRes = divergedDelta.handleMessage("peer-alpha", syncMsg!);
    expect(adoptRes.violation).toBeUndefined();
    const recoveredSnap = divergedDelta.getSnapshot();
    expect(recoveredSnap.phase).toBe("PLANNING");
    expect(recoveredSnap.desyncInfo).toBeNull();
    expect(recoveredSnap.stateHash).toBe(alphaSnapT2.stateHash);
    expect(canonicalStringify(recoveredSnap.turnHashChain)).toBe(
      canonicalStringify(alphaSnapT2.turnHashChain)
    );
  });

  it("Carbon Pass 2 NECESSARY #1: rejects invalid HUMAN slot originalPeerId/botPersonality and slots exceeding map capacity", () => {
    const baseSlots = make4PeerSlots();
    const { initialState } = make4PeerSessions(79405);
    const baseHash = computeStateHash(initialState);

    // 1. HUMAN slot with originalPeerId: null rejected
    const nullOrigSlots: PeerSlot[] = [
      { ...baseSlots[0]!, originalPeerId: null },
      ...baseSlots.slice(1)
    ];
    expect(
      validateWireMessage({
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "LOBBY_START",
        seed: 42,
        mapId: TWIN_FJORDS_MAP.id,
        initialStateHash: baseHash,
        slots: nullOrigSlots
      })
    ).toBeNull();
    expect(() =>
      buildLobbyStartMessage({
        roomId: ROOM_ID,
        seed: 42,
        mapId: TWIN_FJORDS_MAP.id,
        mapDefinition: TWIN_FJORDS_MAP,
        slots: nullOrigSlots
      })
    ).toThrow();

    // 2. HUMAN slot with originalPeerId !== peerId rejected
    const mismatchOrigSlots: PeerSlot[] = [
      { ...baseSlots[0]!, originalPeerId: "peer-other" },
      ...baseSlots.slice(1)
    ];
    expect(
      validateWireMessage({
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "LOBBY_START",
        seed: 42,
        mapId: TWIN_FJORDS_MAP.id,
        initialStateHash: baseHash,
        slots: mismatchOrigSlots
      })
    ).toBeNull();

    // 3. HUMAN slot with non-null botPersonality rejected
    const botPersHumanSlots: PeerSlot[] = [
      { ...baseSlots[0]!, botPersonality: "MERCHANT_JARL" },
      ...baseSlots.slice(1)
    ];
    expect(
      validateWireMessage({
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "LOBBY_START",
        seed: 42,
        mapId: TWIN_FJORDS_MAP.id,
        initialStateHash: baseHash,
        slots: botPersHumanSlots
      })
    ).toBeNull();

    // 4. slots.length > Math.min(mapDef.maxPlayers, mapDef.starts.length) rejected
    const twoPlayerMap = {
      ...TWIN_FJORDS_MAP,
      id: "twin-fjords-2p",
      maxPlayers: 2
    };
    expect(() =>
      buildLobbyStartMessage({
        roomId: ROOM_ID,
        seed: 42,
        mapId: twoPlayerMap.id,
        mapDefinition: twoPlayerMap,
        slots: baseSlots
      })
    ).toThrow();

    const oversizedVerify = verifyAndConstructLobbyStart({
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "LOBBY_START",
      seed: 42,
      mapId: twoPlayerMap.id,
      mapDefinition: twoPlayerMap,
      slots: baseSlots,
      initialStateHash: baseHash
    });
    expect(oversizedVerify.valid).toBe(false);
  });

  it("Carbon Pass 2 NECESSARY #2: resolveCurrentTurn surfaces buffered ACK desync without replaying commits/votes, and advances protocol state when not desynced", () => {
    // Part A: Buffered Turn 2 poisoned ACK stops replay of buffered Turn 2 commits/votes and surfaces DESYNC_DETECTED
    const { sessions, slots } = make4PeerSessions(79406);
    const alpha = sessions.get("peer-alpha")!;
    const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));

    const commits: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const slot of slots) {
      const step = sessions
        .get(slot.peerId!)!
        .submitLocalTurn([], deterministicNonce(slot.peerId!, 1));
      for (const m of step.outbound) commits.push({ from: slot.peerId!, msg: m });
    }
    const reveals: Array<{ from: PeerId; msg: TurnRevealMessage }> = [];
    for (const { from, msg } of commits) {
      for (const target of activePeers) {
        if (target === from) continue;
        const r = sessions.get(target)!.handleMessage(from, msg);
        for (const out of r.outbound) {
          if (out.type === "TURN_REVEAL") reveals.push({ from: target, msg: out });
        }
      }
    }

    // Deliver bravo & charlie reveals to alpha (still waiting on delta's reveal)
    for (const r of reveals) {
      if (r.from === "peer-bravo" || r.from === "peer-charlie") {
        expect(alpha.handleMessage(r.from, r.msg).violation).toBeUndefined();
      }
    }

    // Buffer a poisoned Turn 2 ACK + Turn 2 COMMIT + Turn 2 VOTE on alpha before Turn 1 resolves
    expect(
      alpha.handleMessage("peer-bravo", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: "peer-bravo",
        stateHash: "1".repeat(64),
        chainHash: "2".repeat(64),
        slotsHash: "4".repeat(64)
      }).violation
    ).toBeUndefined();
    expect(
      alpha.handleMessage("peer-bravo", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_COMMIT",
        turn: 2,
        peerId: "peer-bravo",
        factionId: "clan-bjorn",
        commitHash: "3".repeat(64)
      }).violation
    ).toBeUndefined();
    expect(
      alpha.handleMessage("peer-bravo", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "VOTE_BOT_TAKEOVER",
        turn: 2,
        targetFactionId: "clan-dag",
        voterPeerId: "peer-bravo"
      }).violation
    ).toBeUndefined();

    // Deliver delta's Turn 1 reveal -> triggers resolveCurrentTurn on alpha
    const deltaReveal = reveals.find((r) => r.from === "peer-delta")!;
    const resolveStep = alpha.handleMessage("peer-delta", deltaReveal.msg);
    expect(resolveStep.turnResolved).toBeDefined();
    expect(resolveStep.violation?.code).toBe("DESYNC_DETECTED");
    const alphaSnap = alpha.getSnapshot();
    expect(alphaSnap.phase).toBe("DESYNCED");
    // Carbon Pass 14 NECESSARY #2: valid buffered Turn 2 TURN_COMMIT is replayed into commitsByFaction while skipping advanceProtocolState
    expect(alphaSnap.committedFactions).toEqual(["clan-bjorn"]);
    // Carbon Pass 13 NECESSARY #1: replayed Turn 2 VOTE_BOT_TAKEOVER stays intact across buffered ACK DESYNCED
    expect(alphaSnap.botTakeoverVotes).toEqual({ "clan-dag": ["peer-bravo"] });

    // Part B: Without desync, buffered Turn 2 votes + commits advance protocol state and surface migratedCoordinator
    const { sessions: s2, slots: slots2 } = make4PeerSessions(79407);
    const delta2 = s2.get("peer-delta")!;
    const active2 = new Set<PeerId>(slots2.map((s) => s.peerId!));

    const c2: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const slot of slots2) {
      for (const m of s2.get(slot.peerId!)!.submitLocalTurn([], deterministicNonce(slot.peerId!, 1))
        .outbound) {
        c2.push({ from: slot.peerId!, msg: m });
      }
    }
    const r2: Array<{ from: PeerId; msg: TurnRevealMessage }> = [];
    for (const { from, msg } of c2) {
      for (const target of active2) {
        if (target === from) continue;
        const r = s2.get(target)!.handleMessage(from, msg);
        for (const out of r.outbound) {
          if (out.type === "TURN_REVEAL") r2.push({ from: target, msg: out });
        }
      }
    }
    // Deliver alpha & bravo reveals to delta2 (still waiting on charlie's reveal)
    for (const r of r2) {
      if (r.from === "peer-alpha" || r.from === "peer-bravo") {
        delta2.handleMessage(r.from, r.msg);
      }
    }

    // Buffer Turn 2 votes from bravo & charlie evicting peer-alpha (coordinator -> migrates to peer-bravo)
    // AND votes evicting peer-delta + Turn 2 commits from bravo & charlie so Turn 2 immediately enters REVEALING!
    delta2.handleMessage("peer-bravo", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "VOTE_BOT_TAKEOVER",
      turn: 2,
      targetFactionId: "clan-alf",
      voterPeerId: "peer-bravo"
    });
    delta2.handleMessage("peer-charlie", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "VOTE_BOT_TAKEOVER",
      turn: 2,
      targetFactionId: "clan-alf",
      voterPeerId: "peer-charlie"
    });
    delta2.handleMessage("peer-bravo", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "VOTE_BOT_TAKEOVER",
      turn: 2,
      targetFactionId: "clan-dag",
      voterPeerId: "peer-bravo"
    });
    delta2.handleMessage("peer-charlie", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "VOTE_BOT_TAKEOVER",
      turn: 2,
      targetFactionId: "clan-dag",
      voterPeerId: "peer-charlie"
    });
    delta2.handleMessage("peer-bravo", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_COMMIT",
      turn: 2,
      peerId: "peer-bravo",
      factionId: "clan-bjorn",
      commitHash: "a".repeat(64)
    });
    delta2.handleMessage("peer-charlie", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_COMMIT",
      turn: 2,
      peerId: "peer-charlie",
      factionId: "clan-cormac",
      commitHash: "b".repeat(64)
    });

    const charlieReveal = r2.find((r) => r.from === "peer-charlie")!;
    const resolveStep2 = delta2.handleMessage("peer-charlie", charlieReveal.msg);
    expect(resolveStep2.violation).toBeUndefined();
    expect(resolveStep2.turnResolved).toBeDefined();
    expect(resolveStep2.migratedCoordinator).toBe("peer-bravo");
    expect(delta2.getSnapshot().turn).toBe(2);
    expect(delta2.getSnapshot().phase).toBe("REVEALING");
  });

  it("Carbon Pass 2 MINOR #2: rolls back batchTracker when a command throws under skipInvalidCommands", () => {
    const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
    const baseState = createInitialState(
      {
        seed: 79408,
        mapId: TWIN_FJORDS_MAP.id,
        factions: [
          { id: "clan-alf", name: "Clan Alf", isHuman: true },
          { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true }
        ]
      },
      hexMap
    );

    const bjornCapital = baseState.settlements.find((s) => s.factionId === "clan-bjorn")!;
    const alfWarband = baseState.warbands.find((w) => w.factionId === "clan-alf")!;
    const adjacentLand = ([0, 1, 2, 3, 4, 5] as const)
      .map((dir) => hexMap.getNeighborTile(bjornCapital.coord, dir))
      .find(
        (t) =>
          t !== undefined &&
          t.terrain !== "DEEP_SEA" &&
          t.terrain !== "COAST" &&
          t.terrain !== "MOUNTAINS"
      )!;

    // Set up state so:
    // 1. PILLAGE_SETTLEMENT by clan-alf steals silver from clan-bjorn (mutating batchTracker.silverPillagedByVictim),
    //    then throws inside autoDeclareWarIfNeeded because diplomaticRelations is empty!
    // 2. START_CONSTRUCTION by clan-bjorn for TRADING_POST (costs 60 silver) has only 55 silver;
    //    if batchTracker was NOT rolled back, lostSilver would falsely mask the insufficient-silver error!
    const testState: GameState = {
      ...baseState,
      diplomaticRelations: [],
      factions: baseState.factions.map((f) =>
        f.id === "clan-bjorn"
          ? {
              ...f,
              treasury: { timber: 200, iron: 100, stone: 100, silver: 55 }
            }
          : f
      ),
      warbands: baseState.warbands.map((w) =>
        w.id === alfWarband.id
          ? { ...w, coord: { q: adjacentLand.q, r: adjacentLand.r }, remainingMp: 4 }
          : w
      )
    };

    const result = applyTurnBatch(
      testState,
      {
        turn: testState.turn,
        commands: [
          {
            type: "PILLAGE_SETTLEMENT",
            factionId: "clan-alf",
            warbandId: alfWarband.id,
            settlementId: bjornCapital.id
          },
          {
            type: "START_CONSTRUCTION",
            factionId: "clan-bjorn",
            settlementId: bjornCapital.id,
            action: "BUILD",
            buildingKind: "TRADING_POST"
          }
        ]
      },
      hexMap,
      { skipInvalidCommands: true }
    );

    const skippedEvents = result.events.filter((e) => e.kind === "COMMAND_SKIPPED");
    expect(skippedEvents.some((e) => e.message.includes("PILLAGE_SETTLEMENT"))).toBe(true);
    expect(skippedEvents.some((e) => e.message.includes("START_CONSTRUCTION"))).toBe(true);
  });

  it("Carbon Pass 2 MINOR #3: silently ignores duplicate prior-turn direct TURN_REVEAL while rejecting older turns", () => {
    const { sessions, slots } = make4PeerSessions(79409);
    const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));

    // Capture Turn 1 commits and reveals
    const commits: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const slot of slots) {
      for (const m of sessions
        .get(slot.peerId!)!
        .submitLocalTurn([], deterministicNonce(slot.peerId!, 1)).outbound) {
        commits.push({ from: slot.peerId!, msg: m });
      }
    }
    let bravoTurn1Reveal: TurnRevealMessage | undefined;
    const queue = [...commits];
    while (queue.length > 0) {
      const { from, msg } = queue.shift()!;
      if (msg.type === "TURN_REVEAL" && msg.peerId === "peer-bravo" && msg.turn === 1) {
        bravoTurn1Reveal = msg;
      }
      for (const target of activePeers) {
        if (target === from) continue;
        const r = sessions.get(target)!.handleMessage(from, msg);
        expect(r.violation).toBeUndefined();
        for (const out of r.outbound) queue.push({ from: target, msg: out });
      }
    }

    expect(bravoTurn1Reveal).toBeDefined();
    const alpha = sessions.get("peer-alpha")!;
    expect(alpha.getSnapshot().turn).toBe(2);

    // Direct duplicate reveal for turn === state.turn - 1 MUST be silently ignored (no STALE_TURN)
    const dupDirect = alpha.handleMessage("peer-bravo", bravoTurn1Reveal!);
    expect(dupDirect.violation).toBeUndefined();
    expect(dupDirect.outbound).toEqual([]);

    // Advance Turn 2 -> Turn 3; now Turn 1 reveal (turn === state.turn - 2) MUST return STALE_TURN
    const q2: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const slot of slots) {
      for (const m of sessions
        .get(slot.peerId!)!
        .submitLocalTurn([], deterministicNonce(slot.peerId!, 2)).outbound) {
        q2.push({ from: slot.peerId!, msg: m });
      }
    }
    pumpMesh(sessions, activePeers, q2);
    expect(alpha.getSnapshot().turn).toBe(3);

    const staleDirect = alpha.handleMessage("peer-bravo", bravoTurn1Reveal!);
    expect(staleDirect.violation?.code).toBe("STALE_TURN");
  });

  it("Carbon Pass 2 MINOR #4: encodeSaveFile rejects invalid mode values explicitly", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));
    const { initialState } = make4PeerSessions(79410);
    expect(() =>
      encodeSaveFile(sim, initialState, {
        mode: "invalid-mode" as unknown as "sp"
      })
    ).toThrow(/mode/i);
  });

  it("Carbon Pass 3 MAJOR #1: mid-turn and REVEALING reconnect snapshot preserves pendingCommits, pendingReveals, and localPendingReveal without deadlock or mismatch", () => {
    // Part A: Same-turn PLANNING reconnect after local commit + coordinator already has commits
    {
      const { sessions, slots } = make4PeerSessions(79501);
      const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;
      const delta = sessions.get("peer-delta")!;

      const q1: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const peerId of ["peer-alpha", "peer-bravo", "peer-delta"] as const) {
        const s = sessions.get(peerId)!;
        const cmds = pickRealCommandsForFaction(
          s.getSnapshot().state,
          s.getSnapshot().localFactionId,
          1
        );
        const step = s.submitLocalTurn(cmds, deterministicNonce(peerId, 1));
        expect(step.violation).toBeUndefined();
        for (const m of step.outbound) q1.push({ from: peerId, msg: m });
      }
      pumpMesh(sessions, activePeers, q1);

      expect(delta.getCurrentTurnMessages().map((m) => m.type)).toEqual([
        "STATE_HASH_ACK",
        "TURN_COMMIT"
      ]);

      // Delta disconnects and reconnects mid-PLANNING
      for (const p of ["peer-alpha", "peer-bravo", "peer-charlie"] as const) {
        sessions.get(p)!.handlePeerDisconnected("peer-delta");
      }
      const reqStep = delta.requestReconnect();
      expect(reqStep.outbound).toHaveLength(1);
      const alphaSnapRes = alpha.handleMessage("peer-delta", reqStep.outbound[0]!);
      expect(alphaSnapRes.violation).toBeUndefined();
      const snapMsg = alphaSnapRes.outbound.find(
        (m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC"
      );
      expect(snapMsg).toBeDefined();
      expect(Object.keys(snapMsg!.pendingCommits ?? {}).sort()).toEqual([
        "clan-alf",
        "clan-bjorn",
        "clan-dag"
      ]);
      expect(snapMsg!.pendingReveals ?? []).toEqual([]);

      // Also notify bravo and charlie of reconnect
      bravo.handleMessage("peer-delta", reqStep.outbound[0]!);
      charlie.handleMessage("peer-delta", reqStep.outbound[0]!);

      // Delta applies snapshot and preserves its localPendingReveal + pendingCommits
      const applyRes = delta.handleMessage("peer-alpha", snapMsg!);
      expect(applyRes.violation).toBeUndefined();
      expect(delta.getSnapshot().phase).toBe("PLANNING");
      expect(delta.getSnapshot().committedFactions).toEqual([
        "clan-alf",
        "clan-bjorn",
        "clan-dag"
      ]);
      for (const out of applyRes.outbound) {
        for (const p of ["peer-alpha", "peer-bravo", "peer-charlie"] as const) {
          expect(sessions.get(p)!.handleMessage("peer-delta", out).violation).toBeUndefined();
        }
      }

      // Now Charlie submits Turn 1 -> all 4 peers transition to REVEALING and resolve Turn 1 -> Turn 2 cleanly
      const charlieCmds = pickRealCommandsForFaction(charlie.getSnapshot().state, "clan-cormac", 1);
      const charlieStep = charlie.submitLocalTurn(charlieCmds, deterministicNonce("peer-charlie", 1));
      expect(charlieStep.violation).toBeUndefined();
      pumpMesh(
        sessions,
        activePeers,
        charlieStep.outbound.map((msg) => ({ from: "peer-charlie", msg }))
      );

      const expectedHash = alpha.getSnapshot().stateHash;
      for (const peerId of activePeers) {
        const snap = sessions.get(peerId)!.getSnapshot();
        expect(snap.turn).toBe(2);
        expect(snap.phase).toBe("PLANNING");
        expect(snap.stateHash).toBe(expectedHash);
        expect(snap.violations).toEqual([]);
      }
    }

    // Part B: Same-turn REVEALING reconnect where Delta disconnects before its TURN_REVEAL reaches peers
    {
      const { sessions, slots } = make4PeerSessions(79502);
      const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;
      const delta = sessions.get("peer-delta")!;

      // All 4 peers commit Turn 1
      const commitQueue: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const slot of slots) {
        const peerId = slot.peerId!;
        const s = sessions.get(peerId)!;
        const cmds = pickRealCommandsForFaction(s.getSnapshot().state, slot.factionId, 1);
        const step = s.submitLocalTurn(cmds, deterministicNonce(peerId, 1));
        for (const m of step.outbound) commitQueue.push({ from: peerId, msg: m });
      }

      // Deliver commits to everyone, capture reveals from alpha/bravo/charlie, DROP delta's reveal & other reveals to delta
      const abcReveals: Array<{ from: PeerId; msg: TurnRevealMessage }> = [];
      for (const { from, msg } of commitQueue) {
        for (const target of activePeers) {
          if (target === from) continue;
          const r = sessions.get(target)!.handleMessage(from, msg);
          expect(r.violation).toBeUndefined();
          for (const out of r.outbound) {
            if (out.type === "TURN_REVEAL" && target !== "peer-delta") {
              abcReveals.push({ from: target, msg: out });
            }
          }
        }
      }

      // Alpha, Bravo, Charlie exchange their reveals (still missing Delta's reveal -> stuck in REVEALING)
      for (const { from, msg } of abcReveals) {
        for (const target of ["peer-alpha", "peer-bravo", "peer-charlie"] as const) {
          if (target === from) continue;
          const r = sessions.get(target)!.handleMessage(from, msg);
          expect(r.violation).toBeUndefined();
        }
      }
      expect(alpha.getSnapshot().phase).toBe("REVEALING");
      expect(alpha.getSnapshot().revealedFactions).toEqual([
        "clan-alf",
        "clan-bjorn",
        "clan-cormac"
      ]);
      // getCurrentTurnMessages on alpha returns STATE_HASH_ACK, TURN_COMMIT, and TURN_REVEAL while in REVEALING
      const alphaCurrentMsgs = alpha.getCurrentTurnMessages();
      expect(alphaCurrentMsgs.map((m) => m.type)).toEqual([
        "STATE_HASH_ACK",
        "TURN_COMMIT",
        "TURN_REVEAL"
      ]);

      // Delta disconnects and reconnects during REVEALING
      for (const p of ["peer-alpha", "peer-bravo", "peer-charlie"] as const) {
        sessions.get(p)!.handlePeerDisconnected("peer-delta");
      }
      const reqStep = delta.requestReconnect();
      const alphaSnapRes = alpha.handleMessage("peer-delta", reqStep.outbound[0]!);
      bravo.handleMessage("peer-delta", reqStep.outbound[0]!);
      charlie.handleMessage("peer-delta", reqStep.outbound[0]!);

      const snapMsg = alphaSnapRes.outbound.find(
        (m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC"
      )!;
      expect(snapMsg).toBeDefined();
      expect(Object.keys(snapMsg.pendingCommits ?? {}).sort()).toEqual([
        "clan-alf",
        "clan-bjorn",
        "clan-cormac",
        "clan-dag"
      ]);
      expect((snapMsg.pendingReveals ?? []).map((r) => r.factionId).sort()).toEqual([
        "clan-alf",
        "clan-bjorn",
        "clan-cormac"
      ]);

      // Delta applies snapshot -> immediately emits its preserved TURN_REVEAL and resolves Turn 1 -> Turn 2!
      const deltaApply = delta.handleMessage("peer-alpha", snapMsg);
      expect(deltaApply.violation).toBeUndefined();
      expect(deltaApply.turnResolved).toBeDefined();
      expect(deltaApply.outbound.some((m) => m.type === "TURN_REVEAL")).toBe(true);
      expect(delta.getSnapshot().turn).toBe(2);

      // Deliver Delta's outbound messages to A, B, C -> all resolve Turn 1 -> Turn 2 identically!
      pumpMesh(
        sessions,
        activePeers,
        deltaApply.outbound.map((msg) => ({ from: "peer-delta", msg }))
      );

      const expectedHash = alpha.getSnapshot().stateHash;
      for (const peerId of activePeers) {
        const snap = sessions.get(peerId)!.getSnapshot();
        expect(snap.turn).toBe(2);
        expect(snap.phase).toBe("PLANNING");
        expect(snap.stateHash).toBe(expectedHash);
        expect(snap.violations).toEqual([]);
      }
    }

    // Part C: Snapshot validation rejects tampered pendingCommits or tampered pendingReveals
    {
      const { sessions } = make4PeerSessions(79503);
      const alpha = sessions.get("peer-alpha")!;
      const delta = sessions.get("peer-delta")!;

      const alphaStep = alpha.submitLocalTurn([], deterministicNonce("peer-alpha", 1));
      expect(alphaStep.violation).toBeUndefined();
      alpha.handlePeerDisconnected("peer-delta");
      const req = delta.requestReconnect().outbound[0]!;
      const validSnap = alpha
        .handleMessage("peer-delta", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;

      // Tampered pendingCommits referencing unknown faction -> INVALID_SNAPSHOT
      const badCommitFaction = delta.handleMessage("peer-alpha", {
        ...validSnap,
        pendingCommits: { "clan-unknown": "a".repeat(64) }
      });
      expect(badCommitFaction.violation?.code).toBe("INVALID_SNAPSHOT");

      // Tampered pendingReveals with hash mismatch against pendingCommits -> INVALID_SNAPSHOT
      const forgedReveal: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-alpha",
        factionId: "clan-alf",
        commands: [{ type: "RECORD_DEED", factionId: "clan-alf", renownDelta: 5 }],
        nonce: "wrong-nonce-0000000000000000"
      };
      const badRevealHash = delta.handleMessage("peer-alpha", {
        ...validSnap,
        pendingReveals: [forgedReveal]
      });
      expect(badRevealHash.violation?.code).toBe("INVALID_SNAPSHOT");

      // Tampered pendingReveals with unauthorized command even if commitHash matches -> INVALID_SNAPSHOT
      const illegalCmds: GameCommand[] = [
        { type: "RECORD_DEED", factionId: "clan-alf", renownDelta: 999 }
      ];
      const illegalNonce = "illegal-nonce-1234567890";
      const illegalHash = computeTurnCommitHash(
        ROOM_ID,
        1,
        "peer-alpha",
        "clan-alf",
        illegalCmds,
        illegalNonce
      );
      const illegalReveal: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-alpha",
        factionId: "clan-alf",
        commands: illegalCmds,
        nonce: illegalNonce
      };
      const badRevealAuth = delta.handleMessage("peer-alpha", {
        ...validSnap,
        pendingCommits: { "clan-alf": illegalHash },
        pendingReveals: [illegalReveal]
      });
      expect(badRevealAuth.violation?.code).toBe("INVALID_SNAPSHOT");
    }

    // Part D: Catch-up reconnect (msg.state.turn > this.state.turn) clears stale localPendingReveal
    // and populates newer-turn pendingCommits & pendingReveals cleanly
    {
      const { sessions, slots } = make4PeerSessions(79507);
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;
      const delta = sessions.get("peer-delta")!;

      // Delta commits Turn 1 locally (setting localPendingReveal for turn 1) then drops before sending
      expect(delta.submitLocalTurn([], deterministicNonce("peer-delta", 1)).violation).toBeUndefined();
      expect(delta.getCurrentTurnMessages().map((m) => m.type)).toEqual([
        "STATE_HASH_ACK",
        "TURN_COMMIT"
      ]);

      // Alpha, Bravo, Charlie evict Delta on Turn 1 and resolve Turn 1 -> Turn 2
      const remaining = new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie"]);
      const evictQueue: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const p of ["peer-alpha", "peer-bravo"] as const) {
        for (const m of sessions.get(p)!.voteBotTakeover("clan-dag").outbound) {
          evictQueue.push({ from: p, msg: m });
        }
      }
      pumpMesh(sessions, remaining, evictQueue);

      const t1Queue: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const p of remaining) {
        for (const m of sessions.get(p)!.submitLocalTurn([], deterministicNonce(p, 1)).outbound) {
          t1Queue.push({ from: p, msg: m });
        }
      }
      pumpMesh(sessions, remaining, t1Queue);
      expect(alpha.getSnapshot().turn).toBe(2);

      // On Turn 2, Alpha, Bravo, Charlie all commit; Alpha & Bravo reveal (Charlie reveal held back)
      const t2Commits: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const p of remaining) {
        for (const m of sessions.get(p)!.submitLocalTurn([], deterministicNonce(p, 2)).outbound) {
          t2Commits.push({ from: p, msg: m });
        }
      }
      const abReveals: Array<{ from: PeerId; msg: TurnRevealMessage }> = [];
      for (const { from, msg } of t2Commits) {
        for (const target of remaining) {
          if (target === from) continue;
          const r = sessions.get(target)!.handleMessage(from, msg);
          for (const out of r.outbound) {
            if (out.type === "TURN_REVEAL" && target !== "peer-charlie") {
              abReveals.push({ from: target, msg: out });
            }
          }
        }
      }
      for (const { from, msg } of abReveals) {
        if (from !== "peer-alpha") {
          expect(alpha.handleMessage(from, msg).violation).toBeUndefined();
        }
      }
      expect(alpha.getSnapshot().phase).toBe("REVEALING");

      // Delta reconnects from Turn 1 -> broadcasts RECONNECT_REQUEST to all active peers;
      // receives Turn 2 SNAPSHOT_SYNC from alpha AND DTLS-authenticated current-turn messages from bravo & charlie
      const req = delta.requestReconnect().outbound[0]!;
      const snap = alpha
        .handleMessage("peer-delta", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      const bravoResp = bravo.handleMessage("peer-delta", req);
      const charlieResp = charlie.handleMessage("peer-delta", req);
      expect(snap.state.turn).toBe(2);
      expect(Object.keys(snap.pendingCommits ?? {}).sort()).toEqual([
        "clan-alf",
        "clan-bjorn",
        "clan-cormac"
      ]);
      expect((snap.pendingReveals ?? []).map((r) => r.factionId).sort()).toEqual([
        "clan-alf",
        "clan-bjorn"
      ]);

      const deltaCatchupMsgs = [
        ...bravoResp.outbound.filter((m) => m.type === "STATE_HASH_ACK").map((m) => ({ from: "peer-bravo" as PeerId, m })),
        ...charlieResp.outbound.filter((m) => m.type === "STATE_HASH_ACK").map((m) => ({ from: "peer-charlie" as PeerId, m }))
      ];
      for (const item of deltaCatchupMsgs) {
        expect(delta.handleMessage(item.from, item.m).violation).toBeUndefined();
      }
      const deltaCatchup = delta.handleMessage("peer-alpha", snap);
      expect(deltaCatchup.violation).toBeUndefined();
      for (const m of bravoResp.outbound) {
        if (m.type === "STATE_HASH_ACK") continue;
        expect(delta.handleMessage("peer-bravo", m).violation).toBeUndefined();
      }
      for (const m of charlieResp.outbound) {
        if (m.type === "TURN_REVEAL" || m.type === "STATE_HASH_ACK") continue; // Charlie's reveal held back
        expect(delta.handleMessage("peer-charlie", m).violation).toBeUndefined();
      }
      const dSnap = delta.getSnapshot();
      expect(dSnap.turn).toBe(2);
      expect(dSnap.phase).toBe("REVEALING");
      expect(dSnap.committedFactions).toEqual(["clan-alf", "clan-bjorn", "clan-cormac"]);
      expect(dSnap.revealedFactions).toEqual(["clan-alf", "clan-bjorn"]);
      // Evicted to BOT -> getCurrentTurnMessages returns empty
      expect(delta.getCurrentTurnMessages()).toEqual([]);
      expect(slots.length).toBe(4);
    }
  });

  it("Carbon Pass 3 NECESSARY #1: resolveCurrentTurn replays Turn T+1 eviction votes BEFORE Turn T+1 acks so a kicked peer's buffered fake ack cannot force DESYNCED", () => {
    const { sessions, slots } = make4PeerSessions(79504);
    const alpha = sessions.get("peer-alpha")!;
    const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));

    // Exchange all Turn 1 commits and capture Turn 1 reveals
    const commits: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const slot of slots) {
      const step = sessions
        .get(slot.peerId!)!
        .submitLocalTurn([], deterministicNonce(slot.peerId!, 1));
      for (const m of step.outbound) commits.push({ from: slot.peerId!, msg: m });
    }
    const reveals: Array<{ from: PeerId; msg: TurnRevealMessage }> = [];
    for (const { from, msg } of commits) {
      for (const target of activePeers) {
        if (target === from) continue;
        const r = sessions.get(target)!.handleMessage(from, msg);
        for (const out of r.outbound) {
          if (out.type === "TURN_REVEAL") reveals.push({ from: target, msg: out });
        }
      }
    }

    // Deliver bravo & charlie reveals to alpha (alpha still waiting on delta's Turn 1 reveal)
    for (const r of reveals) {
      if (r.from === "peer-bravo" || r.from === "peer-charlie") {
        expect(alpha.handleMessage(r.from, r.msg).violation).toBeUndefined();
      }
    }

    // Buffer a poisoned Turn 2 ACK + Turn 2 COMMIT from peer-delta, PLUS Turn 2 eviction votes from bravo & charlie kicking peer-delta!
    expect(
      alpha.handleMessage("peer-delta", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: "peer-delta",
        stateHash: "e".repeat(64),
        chainHash: "f".repeat(64),
        slotsHash: "a".repeat(64)
      }).violation
    ).toBeUndefined();
    expect(
      alpha.handleMessage("peer-delta", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_COMMIT",
        turn: 2,
        peerId: "peer-delta",
        factionId: "clan-dag",
        commitHash: "d".repeat(64)
      }).violation
    ).toBeUndefined();
    expect(
      alpha.handleMessage("peer-bravo", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "VOTE_BOT_TAKEOVER",
        turn: 2,
        targetFactionId: "clan-dag",
        voterPeerId: "peer-bravo"
      }).violation
    ).toBeUndefined();
    expect(
      alpha.handleMessage("peer-charlie", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "VOTE_BOT_TAKEOVER",
        turn: 2,
        targetFactionId: "clan-dag",
        voterPeerId: "peer-charlie"
      }).violation
    ).toBeUndefined();

    // Deliver delta's Turn 1 reveal -> Turn 1 resolves -> Turn 2 votes evict delta FIRST, purging delta's fake Turn 2 ACK & commit!
    const deltaReveal = reveals.find((r) => r.from === "peer-delta")!;
    const resolveStep = alpha.handleMessage("peer-delta", deltaReveal.msg);
    expect(resolveStep.violation).toBeUndefined();
    expect(resolveStep.turnResolved).toBeDefined();

    const snap = alpha.getSnapshot();
    expect(snap.turn).toBe(2);
    expect(snap.phase).toBe("PLANNING");
    expect(snap.desyncInfo).toBeNull();
    expect(snap.slots.find((s) => s.factionId === "clan-dag")?.controller).toBe("BOT");
    expect(snap.committedFactions).toEqual([]);
  });

  it("Carbon Pass 3 NECESSARY #2: handleVoteBotTakeover does not gossip reveal for a peer evicted in the same step, and relayed reveal for freshly evicted BOT slot is silently ignored", () => {
    const { sessions, slots } = make4PeerSessions(79505);
    const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;

    // All 4 peers commit Turn 1
    const commits: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const slot of slots) {
      const step = sessions
        .get(slot.peerId!)!
        .submitLocalTurn([], deterministicNonce(slot.peerId!, 1));
      for (const m of step.outbound) commits.push({ from: slot.peerId!, msg: m });
    }
    let deltaReveal: TurnRevealMessage | undefined;
    for (const { from, msg } of commits) {
      for (const target of activePeers) {
        if (target === from) continue;
        const r = sessions.get(target)!.handleMessage(from, msg);
        for (const out of r.outbound) {
          if (out.type === "TURN_REVEAL" && target === "peer-delta") {
            deltaReveal = out;
          }
        }
      }
    }
    expect(deltaReveal).toBeDefined();

    // Alpha receives Delta's Turn 1 reveal (so alpha holds verifiedRevealsByFaction['clan-dag'])
    const gotDeltaReveal = alpha.handleMessage("peer-delta", deltaReveal!);
    expect(gotDeltaReveal.violation).toBeUndefined();

    // First vote against clan-dag (1/3 < majority): NOT evicted yet -> alpha MAY gossip heldReveal
    const vote1 = alpha.handleMessage("peer-bravo", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "VOTE_BOT_TAKEOVER",
      turn: 1,
      targetFactionId: "clan-dag",
      voterPeerId: "peer-bravo"
    });
    expect(vote1.violation).toBeUndefined();
    expect(alpha.getSnapshot().slots.find((s) => s.factionId === "clan-dag")?.controller).toBe(
      "HUMAN"
    );
    expect(
      vote1.outbound.some((m) => m.type === "TURN_REVEAL" && m.factionId === "clan-dag")
    ).toBe(true);

    // Second vote against clan-dag (2/3 > majority): EVICTS clan-dag in this step -> MUST NOT gossip clan-dag's reveal!
    const vote2 = alpha.handleMessage("peer-charlie", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "VOTE_BOT_TAKEOVER",
      turn: 1,
      targetFactionId: "clan-dag",
      voterPeerId: "peer-charlie"
    });
    expect(vote2.violation).toBeUndefined();
    expect(alpha.getSnapshot().slots.find((s) => s.factionId === "clan-dag")?.controller).toBe(
      "BOT"
    );
    expect(
      vote2.outbound.some((m) => m.type === "TURN_REVEAL" && m.factionId === "clan-dag")
    ).toBe(false);

    // Now on bravo: evict clan-dag on Turn 1, then receive an in-flight relayed TURN_REVEAL for clan-dag from peer-charlie
    // Must be silently ignored (no SPOOFED_SENDER violation)!
    expect(bravo.voteBotTakeover("clan-dag").violation).toBeUndefined();
    const bravoEvict = bravo.handleMessage("peer-charlie", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "VOTE_BOT_TAKEOVER",
      turn: 1,
      targetFactionId: "clan-dag",
      voterPeerId: "peer-charlie"
    });
    expect(bravoEvict.violation).toBeUndefined();
    expect(bravo.getSnapshot().slots.find((s) => s.factionId === "clan-dag")?.controller).toBe(
      "BOT"
    );

    const lateRelay = bravo.handleMessage("peer-charlie", deltaReveal!);
    expect(lateRelay.violation).toBeUndefined();
    expect(lateRelay.outbound).toEqual([]);

    // Sanity check: a relayed reveal with mismatched factionId for the eligible evicted peerId triggers WRONG_FACTION,
    // and an unknown peerId triggers SPOOFED_SENDER
    const forgedRelay = bravo.handleMessage("peer-charlie", {
      ...deltaReveal!,
      factionId: "clan-alf"
    });
    expect(forgedRelay.violation?.code).toBe("WRONG_FACTION");
    const unknownRelay = bravo.handleMessage("peer-charlie", {
      ...deltaReveal!,
      peerId: "peer-intruder"
    });
    expect(unknownRelay.violation?.code).toBe("SPOOFED_SENDER");
  });

  it("Carbon Pass 3 NECESSARY #3: LOBBY_START enforces initial BOT slot invariants (originalPeerId=null, DISCONNECTED, peerId=null, canonical botPersonality)", () => {
    const baseSlots = make4PeerSlots();
    const validBotSlot: PeerSlot = {
      slot: 3,
      factionId: "clan-dag",
      factionName: "Clan Dag (Bot)",
      controller: "BOT",
      peerId: null,
      originalPeerId: null,
      connectionState: "DISCONNECTED",
      botPersonality: BOT_PERSONALITIES[3 % BOT_PERSONALITIES.length]!
    };
    const validSlotsWithBot: PeerSlot[] = [...baseSlots.slice(0, 3), validBotSlot];

    // Valid initial BOT slot passes buildLobbyStartMessage + validateWireMessage + verifyAndConstructLobbyStart
    const built = buildLobbyStartMessage({
      roomId: ROOM_ID,
      seed: 79506,
      mapId: TWIN_FJORDS_MAP.id,
      mapDefinition: TWIN_FJORDS_MAP,
      slots: validSlotsWithBot
    });
    expect(validateWireMessage(built.message)).not.toBeNull();
    expect(verifyAndConstructLobbyStart(built.message).valid).toBe(true);

    // 1. Initial BOT slot with non-null originalPeerId -> rejected everywhere
    const nonNullOrigBot: PeerSlot[] = [
      ...baseSlots.slice(0, 3),
      { ...validBotSlot, originalPeerId: "peer-ghost" }
    ];
    expect(() =>
      buildLobbyStartMessage({
        roomId: ROOM_ID,
        seed: 79506,
        mapId: TWIN_FJORDS_MAP.id,
        mapDefinition: TWIN_FJORDS_MAP,
        slots: nonNullOrigBot
      })
    ).toThrow();
    expect(validateWireMessage({ ...built.message, slots: nonNullOrigBot })).toBeNull();
    expect(verifyAndConstructLobbyStart({ ...built.message, slots: nonNullOrigBot }).valid).toBe(
      false
    );

    // 2. Initial BOT slot with connectionState: "CONNECTED" -> rejected everywhere
    const connectedBot: PeerSlot[] = [
      ...baseSlots.slice(0, 3),
      { ...validBotSlot, connectionState: "CONNECTED" }
    ];
    expect(() =>
      buildLobbyStartMessage({
        roomId: ROOM_ID,
        seed: 79506,
        mapId: TWIN_FJORDS_MAP.id,
        mapDefinition: TWIN_FJORDS_MAP,
        slots: connectedBot
      })
    ).toThrow();
    expect(validateWireMessage({ ...built.message, slots: connectedBot })).toBeNull();
    expect(verifyAndConstructLobbyStart({ ...built.message, slots: connectedBot }).valid).toBe(
      false
    );

    // 3. Initial BOT slot with null botPersonality -> rejected everywhere
    const nullPersonalityBot: PeerSlot[] = [
      ...baseSlots.slice(0, 3),
      { ...validBotSlot, botPersonality: null }
    ];
    expect(() =>
      buildLobbyStartMessage({
        roomId: ROOM_ID,
        seed: 79506,
        mapId: TWIN_FJORDS_MAP.id,
        mapDefinition: TWIN_FJORDS_MAP,
        slots: nullPersonalityBot
      })
    ).toThrow();
    expect(validateWireMessage({ ...built.message, slots: nullPersonalityBot })).toBeNull();
    expect(
      verifyAndConstructLobbyStart({ ...built.message, slots: nullPersonalityBot }).valid
    ).toBe(false);

    // 4. Initial BOT slot with non-canonical botPersonality -> rejected everywhere
    const wrongPersonality =
      BOT_PERSONALITIES[(validBotSlot.slot + 1) % BOT_PERSONALITIES.length]!;
    const wrongPersonalityBot: PeerSlot[] = [
      ...baseSlots.slice(0, 3),
      { ...validBotSlot, botPersonality: wrongPersonality }
    ];
    expect(() =>
      buildLobbyStartMessage({
        roomId: ROOM_ID,
        seed: 79506,
        mapId: TWIN_FJORDS_MAP.id,
        mapDefinition: TWIN_FJORDS_MAP,
        slots: wrongPersonalityBot
      })
    ).toThrow();
    expect(validateWireMessage({ ...built.message, slots: wrongPersonalityBot })).toBeNull();
    expect(
      verifyAndConstructLobbyStart({ ...built.message, slots: wrongPersonalityBot }).valid
    ).toBe(false);
  });

  it("Carbon Pass 4 MAJOR #1: same-turn SNAPSHOT_SYNC missing local commit preserves localPendingReveal and re-emits TURN_COMMIT without CONFLICTING_COMMIT", () => {
    // Subcase A: all other humans have already committed in the snapshot -> re-emits TURN_COMMIT + TURN_REVEAL and resolves Turn 1 cleanly
    {
      const { sessions, slots } = make4PeerSessions(79601);
      const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;
      const delta = sessions.get("peer-delta")!;

      const deltaCmds: GameCommand[] = [
        { type: "RECORD_DEED", factionId: "clan-dag", renownDelta: 5 }
      ];
      const deltaSubmit = delta.submitLocalTurn(deltaCmds, deterministicNonce("peer-delta", 1));
      expect(deltaSubmit.violation).toBeUndefined();
      const deltaCommit = deltaSubmit.outbound.find(
        (m): m is TurnCommitMessage => m.type === "TURN_COMMIT"
      )!;
      expect(deltaCommit).toBeDefined();

      // Bravo and Charlie receive Delta's original Turn 1 commit, while Alpha (Coordinator) missed it
      expect(bravo.handleMessage("peer-delta", deltaCommit).violation).toBeUndefined();
      expect(charlie.handleMessage("peer-delta", deltaCommit).violation).toBeUndefined();

      // Alpha, Bravo, and Charlie commit Turn 1 and exchange messages while Delta is disconnected
      const abcCommits: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const peerId of ["peer-alpha", "peer-bravo", "peer-charlie"] as const) {
        const step = sessions
          .get(peerId)!
          .submitLocalTurn([], deterministicNonce(peerId, 1));
        expect(step.violation).toBeUndefined();
        for (const m of step.outbound) abcCommits.push({ from: peerId, msg: m });
      }
      pumpMesh(sessions, new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie"]), abcCommits);

      // Delta reconnects and receives same-turn SNAPSHOT_SYNC from Alpha missing clan-dag's commit
      const reqStep = delta.requestReconnect();
      expect(reqStep.violation).toBeUndefined();
      const reqMsg = reqStep.outbound.find(
        (m): m is ReconnectRequestMessage => m.type === "RECONNECT_REQUEST"
      )!;
      const syncOut = alpha.handleMessage("peer-delta", reqMsg);
      expect(syncOut.violation).toBeUndefined();
      const bravoSyncOut = bravo.handleMessage("peer-delta", reqMsg);
      const charlieSyncOut = charlie.handleMessage("peer-delta", reqMsg);
      const snapshotMsg = syncOut.outbound.find(
        (m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC"
      )!;
      expect(snapshotMsg).toBeDefined();
      expect(snapshotMsg.state.turn).toBe(1);
      expect(snapshotMsg.pendingCommits?.["clan-dag"]).toBeUndefined();

      const applySync = delta.handleMessage("peer-alpha", snapshotMsg);
      expect(applySync.violation).toBeUndefined();

      const reemittedCommit = applySync.outbound.find(
        (m): m is TurnCommitMessage => m.type === "TURN_COMMIT"
      );
      expect(reemittedCommit).toBeDefined();
      expect(reemittedCommit!.commitHash).toBe(deltaCommit.commitHash);
      expect(reemittedCommit!.factionId).toBe("clan-dag");

      // Deliver DTLS-authenticated TURN_COMMITs from bravo & charlie's RECONNECT_REQUEST responses -> delta transitions to REVEALING and emits its preserved TURN_REVEAL!
      const deltaOutbound: P2PWireMessage[] = [...applySync.outbound];
      for (const m of bravoSyncOut.outbound) {
        const r = delta.handleMessage("peer-bravo", m);
        expect(r.violation).toBeUndefined();
        deltaOutbound.push(...r.outbound);
      }
      for (const m of charlieSyncOut.outbound) {
        const r = delta.handleMessage("peer-charlie", m);
        expect(r.violation).toBeUndefined();
        deltaOutbound.push(...r.outbound);
      }

      const reemittedReveal = deltaOutbound.find(
        (m): m is TurnRevealMessage => m.type === "TURN_REVEAL" && m.factionId === "clan-dag"
      );
      expect(reemittedReveal).toBeDefined();
      expect(reemittedReveal!.commands).toEqual(deltaCmds);

      // Deliver Delta's outbound messages across the full mesh; no CONFLICTING_COMMIT and Turn 1 resolves everywhere
      pumpMesh(
        sessions,
        activePeers,
        deltaOutbound.map((msg) => ({ from: "peer-delta" as PeerId, msg }))
      );

      const expectedHash = alpha.getSnapshot().stateHash;
      for (const peerId of activePeers) {
        const snap = sessions.get(peerId)!.getSnapshot();
        expect(snap.turn).toBe(2);
        expect(snap.phase).toBe("PLANNING");
        expect(snap.stateHash).toBe(expectedHash);
        expect(snap.violations).toEqual([]);
        const dag = snap.state.factions.find((f) => f.id === "clan-dag")!;
        expect(dag.renown).toBeGreaterThanOrEqual(5);
      }
    }

    // Subcase B: not all other humans have committed yet -> re-emits TURN_COMMIT only (stays PLANNING), then emits TURN_REVEAL once remaining commits arrive
    {
      const { sessions } = make4PeerSessions(79602);
      const alpha = sessions.get("peer-alpha")!;
      const delta = sessions.get("peer-delta")!;

      const deltaSubmit = delta.submitLocalTurn([], deterministicNonce("peer-delta", 1));
      const deltaCommit = deltaSubmit.outbound.find(
        (m): m is TurnCommitMessage => m.type === "TURN_COMMIT"
      )!;

      // Only Alpha has committed (Bravo & Charlie have not yet)
      alpha.submitLocalTurn([], deterministicNonce("peer-alpha", 1));

      const reqStep = delta.requestReconnect();
      const reqMsg = reqStep.outbound.find(
        (m): m is ReconnectRequestMessage => m.type === "RECONNECT_REQUEST"
      )!;
      const snapshotMsg = alpha
        .handleMessage("peer-delta", reqMsg)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      expect(snapshotMsg.pendingCommits?.["clan-dag"]).toBeUndefined();

      const applySync = delta.handleMessage("peer-alpha", snapshotMsg);
      expect(applySync.violation).toBeUndefined();
      expect(delta.getSnapshot().phase).toBe("PLANNING");
      expect(delta.getSnapshot().committedFactions).toContain("clan-dag");
      expect(
        applySync.outbound.some(
          (m) => m.type === "TURN_COMMIT" && m.commitHash === deltaCommit.commitHash
        )
      ).toBe(true);
      expect(applySync.outbound.some((m) => m.type === "TURN_REVEAL")).toBe(false);

      // Once Bravo and Charlie commits arrive at Delta, Delta immediately emits its preserved TURN_REVEAL
      const bravoCommit = sessions
        .get("peer-bravo")!
        .submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0]!;
      const charlieCommit = sessions
        .get("peer-charlie")!
        .submitLocalTurn([], deterministicNonce("peer-charlie", 1)).outbound[0]!;
      expect(delta.handleMessage("peer-bravo", bravoCommit).violation).toBeUndefined();
      const revealStep = delta.handleMessage("peer-charlie", charlieCommit);
      expect(revealStep.violation).toBeUndefined();
      expect(
        revealStep.outbound.some(
          (m) => m.type === "TURN_REVEAL" && m.factionId === "clan-dag"
        )
      ).toBe(true);
    }
  });

  it("Carbon Pass 4 NECESSARY #1: getCurrentTurnMessages includes current-turn local VOTE_BOT_TAKEOVER messages in sorted canonical targetFactionId order", () => {
    const { sessions } = make4PeerSessions(79603);
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;

    // Alpha votes against clan-dag first, then clan-bjorn (reverse canonical order)
    expect(alpha.voteBotTakeover("clan-dag").violation).toBeUndefined();
    expect(alpha.voteBotTakeover("clan-bjorn").violation).toBeUndefined();

    // Bravo votes against clan-cormac and delivers it to Alpha (not cast by Alpha)
    const bravoVote = bravo.voteBotTakeover("clan-cormac").outbound[0]!;
    expect(alpha.handleMessage("peer-bravo", bravoVote).violation).toBeUndefined();

    // Before local commit: getCurrentTurnMessages returns STATE_HASH_ACK plus Alpha's votes sorted by targetFactionId
    const msgsBeforeCommit = alpha.getCurrentTurnMessages();
    expect(msgsBeforeCommit[0]?.type).toBe("STATE_HASH_ACK");
    expect(msgsBeforeCommit.slice(1)).toEqual([
      {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "VOTE_BOT_TAKEOVER",
        turn: 1,
        targetFactionId: "clan-bjorn",
        voterPeerId: "peer-alpha"
      },
      {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "VOTE_BOT_TAKEOVER",
        turn: 1,
        targetFactionId: "clan-dag",
        voterPeerId: "peer-alpha"
      }
    ]);

    // After local commit: includes STATE_HASH_ACK, TURN_COMMIT, and local VOTE_BOT_TAKEOVERs
    const submitStep = alpha.submitLocalTurn([], deterministicNonce("peer-alpha", 1));
    expect(submitStep.violation).toBeUndefined();
    const msgsAfterCommit = alpha.getCurrentTurnMessages();
    expect(msgsAfterCommit.map((m) => m.type)).toEqual([
      "STATE_HASH_ACK",
      "TURN_COMMIT",
      "VOTE_BOT_TAKEOVER",
      "VOTE_BOT_TAKEOVER"
    ]);

    // Once clan-dag is evicted on the current turn, alpha preserves its current-turn vote in getCurrentTurnMessages() (Pass 26 M3) so peers that missed it can still converge on the same turn
    const evictStep = alpha.handleMessage("peer-charlie", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "VOTE_BOT_TAKEOVER",
      turn: 1,
      targetFactionId: "clan-dag",
      voterPeerId: "peer-charlie"
    });
    expect(evictStep.violation).toBeUndefined();
    const voteTargetsAfterEvict = alpha
      .getCurrentTurnMessages()
      .filter((m): m is VoteBotTakeoverMessage => m.type === "VOTE_BOT_TAKEOVER")
      .map((m) => m.targetFactionId);
    expect(voteTargetsAfterEvict).toEqual(["clan-bjorn", "clan-dag"]);
  });

  it("Carbon Pass 4 NECESSARY #4: resolveCurrentTurn produces identical eviction outcomes regardless of nextTurnVoteBuffer arrival order", () => {
    const runWithBufferedVoteOrder = (
      bufferedVotes: readonly VoteBotTakeoverMessage[]
    ) => {
      const { sessions, slots } = make4PeerSessions(79604);
      const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));
      const alpha = sessions.get("peer-alpha")!;

      const commits: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const slot of slots) {
        const step = sessions
          .get(slot.peerId!)!
          .submitLocalTurn([], deterministicNonce(slot.peerId!, 1));
        for (const m of step.outbound) commits.push({ from: slot.peerId!, msg: m });
      }
      const reveals: Array<{ from: PeerId; msg: TurnRevealMessage }> = [];
      for (const { from, msg } of commits) {
        for (const target of activePeers) {
          if (target === from) continue;
          const r = sessions.get(target)!.handleMessage(from, msg);
          for (const out of r.outbound) {
            if (out.type === "TURN_REVEAL") reveals.push({ from: target, msg: out });
          }
        }
      }

      // Deliver bravo & charlie reveals to alpha (hold back delta's Turn 1 reveal)
      for (const r of reveals) {
        if (r.from === "peer-bravo" || r.from === "peer-charlie") {
          expect(alpha.handleMessage(r.from, r.msg).violation).toBeUndefined();
        }
      }

      // Feed buffered Turn 2 cross-eviction votes in the specified arrival order
      for (const vote of bufferedVotes) {
        expect(alpha.handleMessage(vote.voterPeerId, vote).violation).toBeUndefined();
      }

      // Trigger Turn 1 resolution by delivering delta's Turn 1 reveal
      const deltaReveal = reveals.find((r) => r.from === "peer-delta")!;
      const res = alpha.handleMessage("peer-delta", deltaReveal.msg);
      expect(res.violation).toBeUndefined();
      expect(res.turnResolved).toBeDefined();
      return alpha.getSnapshot();
    };

    const voteBravoOnCormac: VoteBotTakeoverMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "VOTE_BOT_TAKEOVER",
      turn: 2,
      targetFactionId: "clan-cormac",
      voterPeerId: "peer-bravo"
    };
    const voteDeltaOnCormac: VoteBotTakeoverMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "VOTE_BOT_TAKEOVER",
      turn: 2,
      targetFactionId: "clan-cormac",
      voterPeerId: "peer-delta"
    };
    const voteCharlieOnBjorn: VoteBotTakeoverMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "VOTE_BOT_TAKEOVER",
      turn: 2,
      targetFactionId: "clan-bjorn",
      voterPeerId: "peer-charlie"
    };
    const voteDeltaOnBjorn: VoteBotTakeoverMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "VOTE_BOT_TAKEOVER",
      turn: 2,
      targetFactionId: "clan-bjorn",
      voterPeerId: "peer-delta"
    };

    // Order A: clan-cormac votes arrive first; Order B: clan-bjorn votes arrive first
    const snapA = runWithBufferedVoteOrder([
      voteBravoOnCormac,
      voteDeltaOnCormac,
      voteCharlieOnBjorn,
      voteDeltaOnBjorn
    ]);
    const snapB = runWithBufferedVoteOrder([
      voteCharlieOnBjorn,
      voteDeltaOnBjorn,
      voteBravoOnCormac,
      voteDeltaOnCormac
    ]);

    expect(snapA.slots).toEqual(snapB.slots);
    expect(snapA.coordinatorPeerId).toBe(snapB.coordinatorPeerId);
    expect(snapA.botTakeoverVotes).toEqual(snapB.botTakeoverVotes);
    expect(snapA.stateHash).toBe(snapB.stateHash);

    // Canonical order ("clan-bjorn" < "clan-cormac") evicts clan-bjorn first, invalidating bravo's vote on clan-cormac
    expect(snapA.slots.find((s) => s.factionId === "clan-bjorn")?.controller).toBe("BOT");
    expect(snapA.slots.find((s) => s.factionId === "clan-cormac")?.controller).toBe("HUMAN");
  });

  it("Carbon Pass 4 NECESSARY #5: peer evicted by buffered Turn T+1 votes does NOT emit STATE_HASH_ACK(T+1)", () => {
    const { sessions, slots } = make4PeerSessions(79605);
    const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));
    const delta = sessions.get("peer-delta")!;

    const commits: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const slot of slots) {
      const step = sessions
        .get(slot.peerId!)!
        .submitLocalTurn([], deterministicNonce(slot.peerId!, 1));
      for (const m of step.outbound) commits.push({ from: slot.peerId!, msg: m });
    }
    const reveals: Array<{ from: PeerId; msg: TurnRevealMessage }> = [];
    for (const { from, msg } of commits) {
      for (const target of activePeers) {
        if (target === from) continue;
        const r = sessions.get(target)!.handleMessage(from, msg);
        for (const out of r.outbound) {
          if (out.type === "TURN_REVEAL") reveals.push({ from: target, msg: out });
        }
      }
    }

    // Deliver bravo & charlie Turn 1 reveals to delta (still waiting on alpha's Turn 1 reveal)
    for (const r of reveals) {
      if (r.from === "peer-bravo" || r.from === "peer-charlie") {
        expect(delta.handleMessage(r.from, r.msg).violation).toBeUndefined();
      }
    }

    // Buffer Turn 2 majority eviction votes targeting delta (clan-dag) before Turn 1 resolves on delta
    expect(
      delta.handleMessage("peer-bravo", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "VOTE_BOT_TAKEOVER",
        turn: 2,
        targetFactionId: "clan-dag",
        voterPeerId: "peer-bravo"
      }).violation
    ).toBeUndefined();
    expect(
      delta.handleMessage("peer-charlie", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "VOTE_BOT_TAKEOVER",
        turn: 2,
        targetFactionId: "clan-dag",
        voterPeerId: "peer-charlie"
      }).violation
    ).toBeUndefined();

    // Deliver alpha's Turn 1 reveal -> Turn 1 resolves -> buffered Turn 2 votes evict delta FIRST -> NO STATE_HASH_ACK(2)!
    const alphaReveal = reveals.find((r) => r.from === "peer-alpha")!;
    const resolveStep = delta.handleMessage("peer-alpha", alphaReveal.msg);
    expect(resolveStep.violation).toBeUndefined();
    expect(resolveStep.turnResolved).toBeDefined();
    expect(
      resolveStep.outbound.some((m) => m.type === "STATE_HASH_ACK" && m.turn === 2)
    ).toBe(false);

    const snap = delta.getSnapshot();
    expect(snap.turn).toBe(2);
    expect(snap.slots.find((s) => s.factionId === "clan-dag")?.controller).toBe("BOT");
    expect(snap.ackedPeers).not.toContain("peer-delta");
  });

  it("Carbon Pass 4 MINOR #2: validateInitialLobbySlots rejects DISCONNECTED initial HUMAN slots and fewer than MIN_MP_PLAYERS HUMAN slots", () => {
    const baseSlots = make4PeerSlots();
    const makeValidBotSlot = (slotIdx: number, factionId: string, factionName: string): PeerSlot => ({
      slot: slotIdx,
      factionId,
      factionName,
      controller: "BOT",
      peerId: null,
      originalPeerId: null,
      connectionState: "DISCONNECTED",
      botPersonality: BOT_PERSONALITIES[slotIdx % BOT_PERSONALITIES.length]!
    });

    // Valid baseline: 2 connected HUMAN slots + 2 valid BOT slots
    const valid2Human2Bot: PeerSlot[] = [
      baseSlots[0]!,
      baseSlots[1]!,
      makeValidBotSlot(2, "clan-cormac", "Clan Cormac (Bot)"),
      makeValidBotSlot(3, "clan-dag", "Clan Dag (Bot)")
    ];
    const built = buildLobbyStartMessage({
      roomId: ROOM_ID,
      seed: 79606,
      mapId: TWIN_FJORDS_MAP.id,
      mapDefinition: TWIN_FJORDS_MAP,
      slots: valid2Human2Bot
    });
    expect(validateWireMessage(built.message)).not.toBeNull();
    expect(verifyAndConstructLobbyStart(built.message).valid).toBe(true);

    // 1. Initial HUMAN slot with connectionState: "DISCONNECTED" -> rejected everywhere
    const disconnectedHuman: PeerSlot[] = [
      { ...baseSlots[0]!, connectionState: "DISCONNECTED" },
      baseSlots[1]!,
      baseSlots[2]!,
      baseSlots[3]!
    ];
    expect(() =>
      buildLobbyStartMessage({
        roomId: ROOM_ID,
        seed: 79606,
        mapId: TWIN_FJORDS_MAP.id,
        mapDefinition: TWIN_FJORDS_MAP,
        slots: disconnectedHuman
      })
    ).toThrow();
    expect(validateWireMessage({ ...built.message, slots: disconnectedHuman })).toBeNull();
    expect(
      verifyAndConstructLobbyStart({ ...built.message, slots: disconnectedHuman }).valid
    ).toBe(false);

    // 2. Only 1 HUMAN slot + 3 valid BOT slots (< MIN_MP_PLAYERS) -> rejected everywhere
    const onlyOneHuman: PeerSlot[] = [
      baseSlots[0]!,
      makeValidBotSlot(1, "clan-bjorn", "Clan Bjorn (Bot)"),
      makeValidBotSlot(2, "clan-cormac", "Clan Cormac (Bot)"),
      makeValidBotSlot(3, "clan-dag", "Clan Dag (Bot)")
    ];
    expect(() =>
      buildLobbyStartMessage({
        roomId: ROOM_ID,
        seed: 79606,
        mapId: TWIN_FJORDS_MAP.id,
        mapDefinition: TWIN_FJORDS_MAP,
        slots: onlyOneHuman
      })
    ).toThrow();
    expect(validateWireMessage({ ...built.message, slots: onlyOneHuman })).toBeNull();
    expect(
      verifyAndConstructLobbyStart({ ...built.message, slots: onlyOneHuman }).valid
    ).toBe(false);

    // 3. Zero HUMAN slots (all BOTs) -> rejected everywhere
    const zeroHumans: PeerSlot[] = [
      makeValidBotSlot(0, "clan-alf", "Clan Alf (Bot)"),
      makeValidBotSlot(1, "clan-bjorn", "Clan Bjorn (Bot)"),
      makeValidBotSlot(2, "clan-cormac", "Clan Cormac (Bot)"),
      makeValidBotSlot(3, "clan-dag", "Clan Dag (Bot)")
    ];
    expect(() =>
      buildLobbyStartMessage({
        roomId: ROOM_ID,
        seed: 79606,
        mapId: TWIN_FJORDS_MAP.id,
        mapDefinition: TWIN_FJORDS_MAP,
        slots: zeroHumans
      })
    ).toThrow();
    expect(validateWireMessage({ ...built.message, slots: zeroHumans })).toBeNull();
    expect(
      verifyAndConstructLobbyStart({ ...built.message, slots: zeroHumans }).valid
    ).toBe(false);
  });

  it("Carbon Pass 5 MAJOR #1: fast turn advance clears awaitingReconnectSync, silently ignores superseded in-flight SNAPSHOT_SYNC(T), and still rejects unsolicited or tampered snapshots", () => {
    // Subcase A: requestReconnect() at Turn 1, SNAPSHOT_SYNC(1) in flight, fast commit/reveal resolves Turn 1 -> Turn 2 first
    {
      const { sessions, slots } = make4PeerSessions(79701);
      const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));
      const alpha = sessions.get("peer-alpha")!;
      const delta = sessions.get("peer-delta")!;

      // Delta requests reconnect at Turn 1; Alpha generates SNAPSHOT_SYNC(1) (held in flight)
      const req = delta.requestReconnect().outbound[0]!;
      const alphaSyncRes = alpha.handleMessage("peer-delta", req);
      expect(alphaSyncRes.violation).toBeUndefined();
      const inFlightSnapT1 = alphaSyncRes.outbound.find(
        (m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC"
      )!;
      expect(inFlightSnapT1).toBeDefined();
      expect(inFlightSnapT1.state.turn).toBe(1);

      // Before inFlightSnapT1 arrives, all 4 peers complete Turn 1 -> Turn 2 via normal commit/reveal
      const q1: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const slot of slots) {
        const step = sessions
          .get(slot.peerId!)!
          .submitLocalTurn([], deterministicNonce(slot.peerId!, 1));
        expect(step.violation).toBeUndefined();
        for (const m of step.outbound) q1.push({ from: slot.peerId!, msg: m });
      }
      pumpMesh(sessions, activePeers, q1);
      expect(delta.getSnapshot().turn).toBe(2);
      expect(alpha.getSnapshot().turn).toBe(2);

      // Foreign/tampered SNAPSHOT_SYNC(1) with wrong chainHash is STILL rejected as INVALID_SNAPSHOT
      const tamperedSnapT1: SnapshotSyncMessage = {
        ...inFlightSnapT1,
        turnHashChain: inFlightSnapT1.turnHashChain.map((e) => ({
          ...e,
          chainHash: "f".repeat(64)
        }))
      };
      expect(delta.handleMessage("peer-alpha", tamperedSnapT1).violation?.code).toBe(
        "INVALID_SNAPSHOT"
      );

      // Non-coordinator SNAPSHOT_SYNC(1) is STILL rejected as INVALID_SNAPSHOT
      expect(
        delta.handleMessage("peer-charlie", {
          ...inFlightSnapT1,
          fromCoordinatorId: "peer-charlie"
        }).violation?.code
      ).toBe("INVALID_SNAPSHOT");

      // Benign superseded in-flight SNAPSHOT_SYNC(1) from valid coordinator is silently ignored (no violation)
      const supersededRes = delta.handleMessage("peer-alpha", inFlightSnapT1);
      expect(supersededRes.violation).toBeUndefined();
      expect(supersededRes.outbound).toEqual([]);
      expect(delta.getSnapshot().turn).toBe(2);

      // Replay of SNAPSHOT_SYNC(1) after superseded turn was consumed MUST be rejected as unsolicited
      expect(delta.handleMessage("peer-alpha", inFlightSnapT1).violation?.code).toBe(
        "INVALID_SNAPSHOT"
      );

      // Later unsolicited SNAPSHOT_SYNC(2) MUST also be rejected (awaitingReconnectSync was cleared on resolveCurrentTurn)
      const alphaSnapT2 = alpha.getSnapshot();
      const unsolicitedSnapT2: SnapshotSyncMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "SNAPSHOT_SYNC",
        fromCoordinatorId: "peer-alpha",
        targetPeerId: "peer-delta",
        state: alphaSnapT2.state,
        mapDefinition: TWIN_FJORDS_MAP,
        slots: alphaSnapT2.slots,
        turnHashChain: alphaSnapT2.turnHashChain,
        pendingBotTakeoverVotes: {}
      };
      expect(delta.handleMessage("peer-alpha", unsolicitedSnapT2).violation?.code).toBe(
        "INVALID_SNAPSHOT"
      );
    }

    // Subcase B: awaitingReconnectSync is still true at Turn 2 when a valid lagging SNAPSHOT_SYNC(1) arrives
    {
      const { sessions, slots } = make4PeerSessions(79702);
      const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));
      const alpha = sessions.get("peer-alpha")!;
      const delta = sessions.get("peer-delta")!;

      // Capture a genuine Turn 1 snapshot from Alpha before advancing
      const snapT1Req = delta.requestReconnect().outbound[0]!;
      const validSnapT1 = alpha
        .handleMessage("peer-delta", snapT1Req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      expect(delta.handleMessage("peer-alpha", validSnapT1).violation).toBeUndefined();

      // Advance Turn 1 -> Turn 2
      const q1: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const slot of slots) {
        const step = sessions
          .get(slot.peerId!)!
          .submitLocalTurn([], deterministicNonce(slot.peerId!, 1));
        for (const m of step.outbound) q1.push({ from: slot.peerId!, msg: m });
      }
      pumpMesh(sessions, activePeers, q1);
      expect(delta.getSnapshot().turn).toBe(2);

      // Delta requests reconnect at Turn 2 (awaitingReconnectSync = true)
      delta.requestReconnect();

      // Foreign Turn 1 snapshot with diverged chainHash is still rejected
      expect(
        delta.handleMessage("peer-alpha", {
          ...validSnapT1,
          turnHashChain: validSnapT1.turnHashChain.map((e) => ({
            ...e,
            chainHash: "e".repeat(64)
          }))
        }).violation?.code
      ).toBe("INVALID_SNAPSHOT");

      // Historical Turn 1 snapshot (< awaitingReconnectRequestTurn = 2) MUST be rejected with INVALID_SNAPSHOT
      // AND MUST NOT clear awaitingReconnectSync so the genuine Turn 2 snapshot still succeeds (Pass 6 MAJOR #4)
      const laggingRes = delta.handleMessage("peer-alpha", validSnapT1);
      expect(laggingRes.violation?.code).toBe("INVALID_SNAPSHOT");
      expect(laggingRes.snapshotApplied).toBeUndefined();
      expect(delta.getSnapshot().turn).toBe(2);

      // Genuine Turn 2 snapshot still succeeds because awaitingReconnectSync remained true
      const alphaSnapT2 = alpha.getSnapshot();
      const genuineT2: SnapshotSyncMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "SNAPSHOT_SYNC",
        fromCoordinatorId: "peer-alpha",
        targetPeerId: "peer-delta",
        state: alphaSnapT2.state,
        mapDefinition: TWIN_FJORDS_MAP,
        slots: alphaSnapT2.slots,
        turnHashChain: alphaSnapT2.turnHashChain,
        pendingBotTakeoverVotes: {}
      };
      const appliedT2 = delta.handleMessage("peer-alpha", genuineT2);
      expect(appliedT2.violation).toBeUndefined();
      expect(appliedT2.snapshotApplied).toBe(true);

      // Duplicate identical snapshot from any eligible remote peer is idempotently ignored (Pass 25 MINOR #1),
      // while unsolicited snapshot from an unknown peer is rejected with INVALID_SNAPSHOT
      const dupT2 = delta.handleMessage("peer-alpha", genuineT2);
      expect(dupT2.violation).toBeUndefined();
      expect(dupT2.snapshotApplied).toBeUndefined();
      const dupBravoT2 = delta.handleMessage("peer-bravo", {
        ...genuineT2,
        fromCoordinatorId: "peer-bravo"
      });
      expect(dupBravoT2.violation).toBeUndefined();
      expect(dupBravoT2.snapshotApplied).toBeUndefined();
      expect(
        delta.handleMessage("peer-intruder", { ...genuineT2, fromCoordinatorId: "peer-intruder" })
          .violation?.code
      ).toBe("INVALID_SNAPSHOT");
    }
  });

  it("Carbon Pass 5 NECESSARY #1: handleSnapshotSync rejects forged pendingCommits[localFactionId] when localPendingReveal is missing or mismatched", () => {
    // Subcase A: localPendingReveal is null -> coordinator injects forged pendingCommits[localFactionId]
    {
      const { sessions } = make4PeerSessions(79703);
      const alpha = sessions.get("peer-alpha")!;
      const delta = sessions.get("peer-delta")!;

      const req = delta.requestReconnect().outbound[0]!;
      const validSnap = alpha
        .handleMessage("peer-delta", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;

      const forgedLocalCommitSnap: SnapshotSyncMessage = {
        ...validSnap,
        pendingCommits: {
          ...(validSnap.pendingCommits ?? {}),
          "clan-dag": "a".repeat(64)
        },
        pendingReveals: []
      };

      const res = delta.handleMessage("peer-alpha", forgedLocalCommitSnap);
      expect(res.violation?.code).toBe("INVALID_SNAPSHOT");
      expect(delta.getSnapshot().committedFactions).not.toContain("clan-dag");
      expect(delta.getCurrentTurnMessages().filter((m) => m.type !== "STATE_HASH_ACK")).toEqual([]);
    }

    // Subcase B: localPendingReveal exists for Turn 1 with H1, coordinator sends forged H2 != H1 without verified reveal
    {
      const { sessions } = make4PeerSessions(79704);
      const alpha = sessions.get("peer-alpha")!;
      const delta = sessions.get("peer-delta")!;

      const deltaSubmit = delta.submitLocalTurn(
        [{ type: "RECORD_DEED", factionId: "clan-dag", renownDelta: 5 }],
        deterministicNonce("peer-delta", 1)
      );
      expect(deltaSubmit.violation).toBeUndefined();
      const realCommit = deltaSubmit.outbound[0] as TurnCommitMessage;

      const req = delta.requestReconnect().outbound[0]!;
      const validSnap = alpha
        .handleMessage("peer-delta", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;

      const forgedDifferentHash = realCommit.commitHash === "b".repeat(64) ? "c".repeat(64) : "b".repeat(64);
      const forgedMismatchSnap: SnapshotSyncMessage = {
        ...validSnap,
        pendingCommits: {
          ...(validSnap.pendingCommits ?? {}),
          "clan-dag": forgedDifferentHash
        },
        pendingReveals: []
      };

      const res = delta.handleMessage("peer-alpha", forgedMismatchSnap);
      expect(res.violation?.code).toBe("INVALID_SNAPSHOT");
      // Local commit hash remains authentic H1 (not replaced with forged H2)
      const localCommitMsg = delta
        .getCurrentTurnMessages()
        .find((m): m is TurnCommitMessage => m.type === "TURN_COMMIT");
      expect(localCommitMsg?.commitHash).toBe(realCommit.commitHash);
    }

    // Subcase C: Coordinator provides a reveal matching pendingCommits[localFactionId]
    // MUST be rejected when localPendingReveal is missing (Pass 6 MAJOR #1), and accepted ONLY when localPendingReveal matches
    {
      const { sessions } = make4PeerSessions(79705);
      const alpha = sessions.get("peer-alpha")!;
      const delta = sessions.get("peer-delta")!;

      const nonce = deterministicNonce("peer-delta", 1);
      const cmds: GameCommand[] = [{ type: "RECORD_DEED", factionId: "clan-dag", renownDelta: 5 }];
      const verifiedHash = computeTurnCommitHash(ROOM_ID, 1, "peer-delta", "clan-dag", cmds, nonce);
      const verifiedReveal: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-delta",
        factionId: "clan-dag",
        commands: cmds,
        nonce
      };

      const req = delta.requestReconnect().outbound[0]!;
      const validSnap = alpha
        .handleMessage("peer-delta", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;

      const snapWithVerifiedReveal: SnapshotSyncMessage = {
        ...validSnap,
        pendingCommits: { "clan-dag": verifiedHash },
        pendingReveals: [verifiedReveal]
      };
      // Without localPendingReveal -> rejected as INVALID_SNAPSHOT
      const rejectedRes = delta.handleMessage("peer-alpha", snapWithVerifiedReveal);
      expect(rejectedRes.violation?.code).toBe("INVALID_SNAPSHOT");
      expect(rejectedRes.snapshotApplied).toBeUndefined();
      expect(delta.getSnapshot().revealedFactions).not.toContain("clan-dag");

      // Once local peer actually submitted the matching turn, snapshot is accepted
      // (Pass 18 MAJOR #1: stays in PLANNING without prematurely populating revealedFactions; re-emits TURN_COMMIT)
      expect(delta.submitLocalTurn(cmds, nonce).violation).toBeUndefined();
      const acceptedRes = delta.handleMessage("peer-alpha", snapWithVerifiedReveal);
      expect(acceptedRes.violation).toBeUndefined();
      expect(acceptedRes.snapshotApplied).toBe(true);
      expect(delta.getSnapshot().committedFactions).toContain("clan-dag");
      expect(delta.getSnapshot().revealedFactions).not.toContain("clan-dag");
      expect(
        acceptedRes.outbound.some((m) => m.type === "TURN_COMMIT" && m.factionId === "clan-dag")
      ).toBe(true);
    }
  });

  it("Carbon Pass 5 NECESSARY #2: silently ignores lagging turn-1 and evicted originalPeerId TURN_COMMIT, TURN_REVEAL, and VOTE_BOT_TAKEOVER while rejecting older turns and unknown peers", () => {
    const { sessions, slots } = make4PeerSessions(79706);
    const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));
    const alpha = sessions.get("peer-alpha")!;

    // Capture Turn 1 commit & reveal from bravo, plus advance Turn 1 -> Turn 2
    const t1Queue: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    let bravoT1Commit: TurnCommitMessage | undefined;
    let deltaT1Commit: TurnCommitMessage | undefined;
    for (const slot of slots) {
      const peerId = slot.peerId!;
      const step = sessions
        .get(peerId)!
        .submitLocalTurn([], deterministicNonce(peerId, 1));
      expect(step.violation).toBeUndefined();
      for (const m of step.outbound) {
        if (m.type === "TURN_COMMIT" && peerId === "peer-bravo") bravoT1Commit = m;
        if (m.type === "TURN_COMMIT" && peerId === "peer-delta") deltaT1Commit = m;
        t1Queue.push({ from: peerId, msg: m });
      }
    }
    let deltaT1Reveal: TurnRevealMessage | undefined;
    const queue = [...t1Queue];
    while (queue.length > 0) {
      const { from, msg } = queue.shift()!;
      if (msg.type === "TURN_REVEAL" && msg.peerId === "peer-delta" && msg.turn === 1) {
        deltaT1Reveal = msg;
      }
      for (const target of activePeers) {
        if (target === from) continue;
        const r = sessions.get(target)!.handleMessage(from, msg);
        expect(r.violation).toBeUndefined();
        for (const out of r.outbound) queue.push({ from: target, msg: out });
      }
    }
    expect(bravoT1Commit).toBeDefined();
    expect(deltaT1Commit).toBeDefined();
    expect(deltaT1Reveal).toBeDefined();
    expect(alpha.getSnapshot().turn).toBe(2);

    // 1. At Turn 2, lagging Turn 1 (state.turn - 1) TURN_COMMIT & VOTE_BOT_TAKEOVER are silently ignored (NO STALE_TURN)
    const lagCommitRes = alpha.handleMessage("peer-bravo", bravoT1Commit!);
    expect(lagCommitRes.violation).toBeUndefined();
    expect(lagCommitRes.outbound).toEqual([]);

    const bravoT1Vote: VoteBotTakeoverMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "VOTE_BOT_TAKEOVER",
      turn: 1,
      targetFactionId: "clan-cormac",
      voterPeerId: "peer-bravo"
    };
    const lagVoteRes = alpha.handleMessage("peer-bravo", bravoT1Vote);
    expect(lagVoteRes.violation).toBeUndefined();

    // 2. Advance Turn 2 -> Turn 3; now Turn 1 (state.turn - 2) and Turn 5 (> state.turn + 1) MUST still raise STALE_TURN
    const t2Queue: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const slot of slots) {
      const peerId = slot.peerId!;
      for (const m of sessions.get(peerId)!.submitLocalTurn([], deterministicNonce(peerId, 2)).outbound) {
        t2Queue.push({ from: peerId, msg: m });
      }
    }
    pumpMesh(sessions, activePeers, t2Queue);
    expect(alpha.getSnapshot().turn).toBe(3);

    expect(alpha.handleMessage("peer-bravo", bravoT1Commit!).violation?.code).toBe("STALE_TURN");
    expect(alpha.handleMessage("peer-bravo", bravoT1Vote).violation?.code).toBe("STALE_TURN");
    expect(
      alpha.handleMessage("peer-bravo", { ...bravoT1Commit!, turn: 5 }).violation?.code
    ).toBe("STALE_TURN");
    expect(
      alpha.handleMessage("peer-bravo", { ...bravoT1Vote, turn: 5 }).violation?.code
    ).toBe("STALE_TURN");

    // 3. Evict peer-delta (clan-dag) to BOT on Turn 3
    expect(alpha.voteBotTakeover("clan-dag").violation).toBeUndefined();
    expect(
      alpha.handleMessage("peer-bravo", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "VOTE_BOT_TAKEOVER",
        turn: 3,
        targetFactionId: "clan-dag",
        voterPeerId: "peer-bravo"
      }).violation
    ).toBeUndefined();
    expect(alpha.getSnapshot().slots.find((s) => s.factionId === "clan-dag")?.controller).toBe("BOT");

    // Evicted originalPeerId (peer-delta) sending TURN_COMMIT, direct TURN_REVEAL, and VOTE_BOT_TAKEOVER -> silently ignored
    const evictedCommitRes = alpha.handleMessage("peer-delta", {
      ...deltaT1Commit!,
      turn: 3
    });
    expect(evictedCommitRes.violation).toBeUndefined();
    expect(evictedCommitRes.outbound).toEqual([]);

    const evictedRevealRes = alpha.handleMessage("peer-delta", {
      ...deltaT1Reveal!,
      turn: 3
    });
    expect(evictedRevealRes.violation).toBeUndefined();
    expect(evictedRevealRes.outbound).toEqual([]);

    const evictedVoteRes = alpha.handleMessage("peer-delta", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "VOTE_BOT_TAKEOVER",
      turn: 3,
      targetFactionId: "clan-cormac",
      voterPeerId: "peer-delta"
    });
    expect(evictedVoteRes.violation).toBeUndefined();
    expect(evictedVoteRes.outbound).toEqual([]);

    // 4. Security boundaries remain intact: wrong faction, spoofed sender, and completely unknown peer still fail!
    expect(
      alpha.handleMessage("peer-delta", {
        ...deltaT1Commit!,
        turn: 3,
        factionId: "clan-alf"
      }).violation?.code
    ).toBe("WRONG_FACTION");

    expect(
      alpha.handleMessage("peer-charlie", {
        ...deltaT1Commit!,
        turn: 3
      }).violation?.code
    ).toBe("SPOOFED_SENDER");

    expect(
      alpha.handleMessage("peer-intruder", {
        ...deltaT1Commit!,
        turn: 3,
        peerId: "peer-intruder"
      }).violation?.code
    ).toBe("UNKNOWN_PEER");

    expect(
      alpha.handleMessage("peer-intruder", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "VOTE_BOT_TAKEOVER",
        turn: 3,
        targetFactionId: "clan-cormac",
        voterPeerId: "peer-intruder"
      }).violation?.code
    ).toBe("UNKNOWN_PEER");
  });

  it("Carbon Pass 6 MAJOR #1: handleSnapshotSync unconditionally rejects coordinator-forged pendingCommits/pendingReveals for localFactionId even with valid SHA-256", () => {
    // Subcase A: localPendingReveal is null, coordinator forges both pendingCommits[localFactionId] and matching pendingReveals[localFactionId]
    {
      const { sessions } = make4PeerSessions(79801);
      const alpha = sessions.get("peer-alpha")!;
      const delta = sessions.get("peer-delta")!;

      const req = delta.requestReconnect().outbound[0]!;
      const validSnap = alpha
        .handleMessage("peer-delta", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;

      const forgedNonce = "forged-coordinator-nonce-00001";
      const forgedCmds: GameCommand[] = [{ type: "RECORD_DEED", factionId: "clan-dag", renownDelta: 5 }];
      const forgedHash = computeTurnCommitHash(
        ROOM_ID,
        1,
        "peer-delta",
        "clan-dag",
        forgedCmds,
        forgedNonce
      );
      const forgedReveal: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-delta",
        factionId: "clan-dag",
        commands: forgedCmds,
        nonce: forgedNonce
      };

      const res = delta.handleMessage("peer-alpha", {
        ...validSnap,
        pendingCommits: { "clan-dag": forgedHash },
        pendingReveals: [forgedReveal]
      });
      expect(res.violation?.code).toBe("INVALID_SNAPSHOT");
      expect(res.snapshotApplied).toBeUndefined();
      expect(delta.getSnapshot().committedFactions).not.toContain("clan-dag");
      expect(delta.getSnapshot().revealedFactions).not.toContain("clan-dag");
    }

    // Subcase B: localPendingReveal exists with H1, coordinator forges different H2 + matching forged reveal with valid SHA-256
    {
      const { sessions } = make4PeerSessions(79802);
      const alpha = sessions.get("peer-alpha")!;
      const delta = sessions.get("peer-delta")!;

      const realNonce = deterministicNonce("peer-delta", 1);
      const realSubmit = delta.submitLocalTurn([], realNonce);
      expect(realSubmit.violation).toBeUndefined();
      const realCommit = realSubmit.outbound[0] as TurnCommitMessage;

      const req = delta.requestReconnect().outbound[0]!;
      const validSnap = alpha
        .handleMessage("peer-delta", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;

      const forgedNonce = "forged-coordinator-nonce-00002";
      const forgedCmds: GameCommand[] = [{ type: "RECORD_DEED", factionId: "clan-dag", renownDelta: 5 }];
      const forgedHash = computeTurnCommitHash(
        ROOM_ID,
        1,
        "peer-delta",
        "clan-dag",
        forgedCmds,
        forgedNonce
      );
      expect(forgedHash).not.toBe(realCommit.commitHash);
      const forgedReveal: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-delta",
        factionId: "clan-dag",
        commands: forgedCmds,
        nonce: forgedNonce
      };

      const res = delta.handleMessage("peer-alpha", {
        ...validSnap,
        pendingCommits: { "clan-dag": forgedHash },
        pendingReveals: [forgedReveal]
      });
      expect(res.violation?.code).toBe("INVALID_SNAPSHOT");
      expect(res.snapshotApplied).toBeUndefined();
      const localCommit = delta
        .getCurrentTurnMessages()
        .find((m): m is TurnCommitMessage => m.type === "TURN_COMMIT");
      expect(localCommit?.commitHash).toBe(realCommit.commitHash);
    }

    // Subcase C: localPendingReveal matches commitHash, commands, and nonce -> accepted with snapshotApplied: true
    {
      const { sessions } = make4PeerSessions(79803);
      const alpha = sessions.get("peer-alpha")!;
      const delta = sessions.get("peer-delta")!;

      const realNonce = deterministicNonce("peer-delta", 1);
      const realCmds: GameCommand[] = [{ type: "RECORD_DEED", factionId: "clan-dag", renownDelta: 5 }];
      const realSubmit = delta.submitLocalTurn(realCmds, realNonce);
      expect(realSubmit.violation).toBeUndefined();
      const realCommit = realSubmit.outbound[0] as TurnCommitMessage;

      const req = delta.requestReconnect().outbound[0]!;
      const validSnap = alpha
        .handleMessage("peer-delta", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;

      const genuineReveal: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-delta",
        factionId: "clan-dag",
        commands: realCmds,
        nonce: realNonce
      };

      const res = delta.handleMessage("peer-alpha", {
        ...validSnap,
        pendingCommits: { "clan-dag": realCommit.commitHash },
        pendingReveals: [genuineReveal]
      });
      expect(res.violation).toBeUndefined();
      expect(res.snapshotApplied).toBe(true);
      expect(delta.getSnapshot().committedFactions).toContain("clan-dag");
      expect(delta.getSnapshot().revealedFactions).not.toContain("clan-dag");
      expect(
        res.outbound.some((m) => m.type === "TURN_COMMIT" && m.factionId === "clan-dag")
      ).toBe(true);
    }
  });

  it("Carbon Pass 6 MAJOR #2: handleSnapshotSync rejects forged localPeerId votes, BOT targets, and >= quorum pendingBotTakeoverVotes", () => {
    const { sessions, slots } = make4PeerSessions(79804);
    const alpha = sessions.get("peer-alpha")!;
    const delta = sessions.get("peer-delta")!;

    const req = delta.requestReconnect().outbound[0]!;
    const validSnap = alpha
      .handleMessage("peer-delta", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;

    // 1. Coordinator forges localPeerId ("peer-delta") in pendingBotTakeoverVotes when delta never voted -> INVALID_SNAPSHOT
    const forgedLocalVoteRes = delta.handleMessage("peer-alpha", {
      ...validSnap,
      pendingBotTakeoverVotes: { "clan-bjorn": ["peer-delta"] }
    });
    expect(forgedLocalVoteRes.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(forgedLocalVoteRes.snapshotApplied).toBeUndefined();

    // 2. Coordinator injects >= takeover quorum votes (2 of 3 non-target humans > floor(3/2)=1) for still-HUMAN target -> INVALID_SNAPSHOT
    const quorumVoteRes = delta.handleMessage("peer-alpha", {
      ...validSnap,
      pendingBotTakeoverVotes: { "clan-bjorn": ["peer-alpha", "peer-charlie"] }
    });
    expect(quorumVoteRes.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(quorumVoteRes.snapshotApplied).toBeUndefined();

    // 3. Coordinator injects pendingBotTakeoverVotes targeting a BOT slot -> INVALID_SNAPSHOT
    const slotsWithBot = validSnap.slots.map((s) =>
      s.factionId === "clan-cormac"
        ? {
            ...s,
            controller: "BOT" as const,
            peerId: null,
            connectionState: "DISCONNECTED" as const,
            botPersonality: BOT_PERSONALITIES[s.slot % BOT_PERSONALITIES.length]!
          }
        : s
    );
    const botTargetVoteRes = delta.handleMessage("peer-alpha", {
      ...validSnap,
      slots: slotsWithBot,
      pendingBotTakeoverVotes: { "clan-cormac": ["peer-alpha"] }
    });
    expect(botTargetVoteRes.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(botTargetVoteRes.snapshotApplied).toBeUndefined();

    // 4. Legitimate sub-quorum vote from another peer ("peer-alpha") -> ACCEPTED with snapshotApplied: true
    const legitOtherVoteRes = delta.handleMessage("peer-alpha", {
      ...validSnap,
      pendingBotTakeoverVotes: { "clan-bjorn": ["peer-alpha"] }
    });
    expect(legitOtherVoteRes.violation).toBeUndefined();
    expect(legitOtherVoteRes.snapshotApplied).toBe(true);
    expect(delta.getSnapshot().botTakeoverVotes["clan-bjorn"]).toEqual(["peer-alpha"]);

    // 5. Same-turn snapshot including localPeerId AFTER local peer genuinely cast that vote -> ACCEPTED
    expect(delta.voteBotTakeover("clan-cormac").violation).toBeUndefined();
    delta.requestReconnect();
    const legitSelfVoteRes = delta.handleMessage("peer-alpha", {
      ...validSnap,
      pendingBotTakeoverVotes: { "clan-cormac": ["peer-delta"] }
    });
    expect(legitSelfVoteRes.violation).toBeUndefined();
    expect(legitSelfVoteRes.snapshotApplied).toBe(true);
    expect(delta.getSnapshot().botTakeoverVotes["clan-cormac"]).toEqual(["peer-delta"]);

    // 6. Catch-up snapshot (msg.state.turn > this.state.turn) MUST reject localPeerId vote even if delta voted on older turn
    const { sessions: s2 } = make4PeerSessions(79805);
    const a2 = s2.get("peer-alpha")!;
    const d2 = s2.get("peer-delta")!;
    expect(d2.voteBotTakeover("clan-cormac").violation).toBeUndefined();
    // Advance alpha/bravo/charlie to Turn 2 by evicting delta on Turn 1? No, advance all 4 then rewind?
    // Advance all 4 peers on a copy? Easier: advance s2's alpha/bravo/charlie/delta to Turn 2, wait: we need d2 still at Turn 1 with local vote!
    // Evict clan-dag only on alpha/bravo/charlie would make d2 BOT, so instead have d2 at Turn 1 and construct a real Turn 2 state where all 4 are HUMAN!
    const { sessions: s3 } = make4PeerSessions(79805);
    const active3 = new Set<PeerId>(slots.map((s) => s.peerId!));
    const q3: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const slot of slots) {
      const step = s3
        .get(slot.peerId!)!
        .submitLocalTurn([], deterministicNonce(slot.peerId!, 1));
      for (const m of step.outbound) q3.push({ from: slot.peerId!, msg: m });
    }
    pumpMesh(s3, active3, q3);
    const t2SnapState = s3.get("peer-alpha")!.getSnapshot();
    expect(t2SnapState.turn).toBe(2);

    d2.requestReconnect();
    const crossTurnForgedVote: SnapshotSyncMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "SNAPSHOT_SYNC",
      fromCoordinatorId: "peer-alpha",
      targetPeerId: "peer-delta",
      state: t2SnapState.state,
      mapDefinition: TWIN_FJORDS_MAP,
      slots: t2SnapState.slots,
      turnHashChain: t2SnapState.turnHashChain,
      pendingBotTakeoverVotes: { "clan-cormac": ["peer-delta"] }
    };
    const crossTurnRes = d2.handleMessage("peer-alpha", crossTurnForgedVote);
    expect(crossTurnRes.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(crossTurnRes.snapshotApplied).toBeUndefined();
    expect(a2.getSnapshot().turn).toBe(1);
  });

  it("Carbon Pass 6 MAJOR #3 & #4: superseded SNAPSHOT_SYNC(T+1 / T+2) silently ignored without snapshotApplied, and lagging SNAPSHOT_SYNC(< T_req) never clears awaitingReconnectSync", () => {
    // Subcase A: requestReconnect() at Turn 1, fast advance 1 -> 2, coordinator replies with SNAPSHOT_SYNC(2) -> silently ignored, snapshotApplied undefined
    {
      const { sessions, slots } = make4PeerSessions(79806);
      const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));
      const alpha = sessions.get("peer-alpha")!;
      const delta = sessions.get("peer-delta")!;

      const reqT1 = delta.requestReconnect().outbound[0]!;

      // All 4 peers fast-advance Turn 1 -> Turn 2 BEFORE Alpha processes reqT1
      const q1: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const slot of slots) {
        const step = sessions
          .get(slot.peerId!)!
          .submitLocalTurn([], deterministicNonce(slot.peerId!, 1));
        for (const m of step.outbound) q1.push({ from: slot.peerId!, msg: m });
      }
      pumpMesh(sessions, activePeers, q1);
      expect(delta.getSnapshot().turn).toBe(2);
      expect(alpha.getSnapshot().turn).toBe(2);

      // Alpha now processes reqT1 while at Turn 2 and emits SNAPSHOT_SYNC(2)
      const alphaSnapT2 = alpha
        .handleMessage("peer-delta", reqT1)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      expect(alphaSnapT2).toBeDefined();
      expect(alphaSnapT2.state.turn).toBe(2);

      // Delta silently ignores superseded SNAPSHOT_SYNC(2) with 0 violations and snapshotApplied === undefined
      const supersededRes = delta.handleMessage("peer-alpha", alphaSnapT2);
      expect(supersededRes.violation).toBeUndefined();
      expect(supersededRes.outbound).toEqual([]);
      expect(supersededRes.snapshotApplied).toBeUndefined();
      expect(delta.getSnapshot().turn).toBe(2);

      // Replay after consumption is rejected as unsolicited
      expect(delta.handleMessage("peer-alpha", alphaSnapT2).violation?.code).toBe(
        "INVALID_SNAPSHOT"
      );
    }

    // Subcase B: requestReconnect() at Turn 1, fast advance 1 -> 2 -> 3 clears stale superseded grace on Turn 2 -> 3 (Carbon Pass 9 NECESSARY #5)
    {
      const { sessions, slots } = make4PeerSessions(79807);
      const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));
      const alpha = sessions.get("peer-alpha")!;
      const delta = sessions.get("peer-delta")!;

      const reqT1 = delta.requestReconnect().outbound[0]!;

      // Fast advance Turn 1 -> Turn 2
      const q1: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const slot of slots) {
        for (const m of sessions
          .get(slot.peerId!)!
          .submitLocalTurn([], deterministicNonce(slot.peerId!, 1)).outbound) {
          q1.push({ from: slot.peerId!, msg: m });
        }
      }
      pumpMesh(sessions, activePeers, q1);
      expect(delta.getSnapshot().turn).toBe(2);

      // Alpha replies to reqT1 at Turn 2 (held in flight while Turn 2 -> Turn 3 resolves)
      const inFlightSnapT2 = alpha
        .handleMessage("peer-delta", reqT1)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      expect(inFlightSnapT2.state.turn).toBe(2);

      // Fast advance Turn 2 -> Turn 3 (clears stale lastSupersededReconnectFromTurn)
      const q2: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const slot of slots) {
        for (const m of sessions
          .get(slot.peerId!)!
          .submitLocalTurn([], deterministicNonce(slot.peerId!, 2)).outbound) {
          q2.push({ from: slot.peerId!, msg: m });
        }
      }
      pumpMesh(sessions, activePeers, q2);
      expect(delta.getSnapshot().turn).toBe(3);

      // Delayed SNAPSHOT_SYNC(2) arriving at Turn 3 is now rejected as unsolicited (superseded grace cleared)
      const staleSupersededAtT3 = delta.handleMessage("peer-alpha", inFlightSnapT2);
      expect(staleSupersededAtT3.violation?.code).toBe("INVALID_SNAPSHOT");
      expect(staleSupersededAtT3.snapshotApplied).toBeUndefined();
      expect(delta.getSnapshot().turn).toBe(3);
    }

    // Subcase C: Historical SNAPSHOT_SYNC(< T_req) while awaitingReconnectSync === true MUST NOT clear awaitingReconnectSync
    {
      const { sessions, slots } = make4PeerSessions(79808);
      const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));
      const alpha = sessions.get("peer-alpha")!;
      const delta = sessions.get("peer-delta")!;

      // Capture historical Turn 1 snapshot
      const req1 = delta.requestReconnect().outbound[0]!;
      const historicalSnapT1 = alpha
        .handleMessage("peer-delta", req1)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      const initApply = delta.handleMessage("peer-alpha", historicalSnapT1);
      expect(initApply.violation).toBeUndefined();
      expect(initApply.snapshotApplied).toBe(true);

      // Advance Turn 1 -> Turn 2
      const q1: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const slot of slots) {
        for (const m of sessions
          .get(slot.peerId!)!
          .submitLocalTurn([], deterministicNonce(slot.peerId!, 1)).outbound) {
          q1.push({ from: slot.peerId!, msg: m });
        }
      }
      pumpMesh(sessions, activePeers, q1);
      expect(delta.getSnapshot().turn).toBe(2);

      // Delta requests reconnect at Turn 2 (T_req = 2)
      const req2 = delta.requestReconnect().outbound[0]!;
      const genuineSnapT2 = alpha
        .handleMessage("peer-delta", req2)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      expect(genuineSnapT2.state.turn).toBe(2);

      // Historical SNAPSHOT_SYNC(1) arrives first -> REJECTED with INVALID_SNAPSHOT, awaitingReconnectSync stays true
      const histRes = delta.handleMessage("peer-alpha", historicalSnapT1);
      expect(histRes.violation?.code).toBe("INVALID_SNAPSHOT");
      expect(histRes.snapshotApplied).toBeUndefined();

      // Genuine SNAPSHOT_SYNC(2) arrives next -> SUCCEEDS with snapshotApplied: true!
      const genuineRes = delta.handleMessage("peer-alpha", genuineSnapT2);
      expect(genuineRes.violation).toBeUndefined();
      expect(genuineRes.snapshotApplied).toBe(true);

      // Now awaitingReconnectSync is cleared: identical replay from any eligible remote peer is idempotently ignored (Pass 25 MINOR #1),
      // while unsolicited snapshot from an unknown peer fails with INVALID_SNAPSHOT
      const dupSnapT2 = delta.handleMessage("peer-alpha", genuineSnapT2);
      expect(dupSnapT2.violation).toBeUndefined();
      expect(dupSnapT2.snapshotApplied).toBeUndefined();
      const dupBravoSnapT2 = delta.handleMessage("peer-bravo", {
        ...genuineSnapT2,
        fromCoordinatorId: "peer-bravo"
      });
      expect(dupBravoSnapT2.violation).toBeUndefined();
      expect(dupBravoSnapT2.snapshotApplied).toBeUndefined();
      expect(
        delta.handleMessage("peer-intruder", {
          ...genuineSnapT2,
          fromCoordinatorId: "peer-intruder"
        }).violation?.code
      ).toBe("INVALID_SNAPSHOT");
    }
  });

  it("Carbon Pass 6 NECESSARY #3: silently ignores in-flight STATE_HASH_ACK and relayed TURN_REVEAL from freshly evicted originalPeerId while rejecting spoofed or unknown peers", () => {
    const { sessions, slots } = make4PeerSessions(79809);
    const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;

    // Capture a genuine Turn 1 reveal from peer-alpha before completing Turn 1 -> Turn 2
    const t1Commits: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const slot of slots) {
      for (const m of sessions
        .get(slot.peerId!)!
        .submitLocalTurn([], deterministicNonce(slot.peerId!, 1)).outbound) {
        t1Commits.push({ from: slot.peerId!, msg: m });
      }
    }
    pumpMesh(sessions, activePeers, t1Commits);
    expect(bravo.getSnapshot().turn).toBe(2);

    // On Turn 2, Alpha commits and we prepare a Turn 2 reveal from Alpha
    const alphaT2Nonce = deterministicNonce("peer-alpha", 2);
    const alphaT2Step = alpha.submitLocalTurn([], alphaT2Nonce);
    expect(alphaT2Step.violation).toBeUndefined();
    const alphaT2Reveal: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 2,
      peerId: "peer-alpha",
      factionId: "clan-alf",
      commands: [],
      nonce: alphaT2Nonce
    };

    // Evict peer-delta (clan-dag) to BOT on Turn 2
    const activeABC = new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie"]);
    const voteQueue: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const voter of ["peer-alpha", "peer-bravo"] as const) {
      for (const m of sessions.get(voter)!.voteBotTakeover("clan-dag").outbound) {
        voteQueue.push({ from: voter, msg: m });
      }
    }
    pumpMesh(sessions, activeABC, voteQueue);
    expect(bravo.getSnapshot().slots.find((s) => s.factionId === "clan-dag")?.controller).toBe("BOT");

    // 1. In-flight STATE_HASH_ACK from evicted originalPeerId (peer-delta) -> silently ignored (0 violations, no DESYNCED)
    const evictedAck: StateHashAckMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-delta",
      stateHash: "a".repeat(64),
      chainHash: "b".repeat(64),
      slotsHash: "c".repeat(64)
    };
    const ackRes = bravo.handleMessage("peer-delta", evictedAck);
    expect(ackRes.violation).toBeUndefined();
    expect(ackRes.outbound).toEqual([]);
    expect(bravo.getSnapshot().phase).toBe("PLANNING");
    expect(bravo.getSnapshot().desyncInfo).toBeNull();

    // 2. In-flight relayed TURN_REVEAL sent by evicted originalPeerId (peer-delta) -> silently ignored (0 violations)
    const relayedRevealRes = bravo.handleMessage("peer-delta", alphaT2Reveal);
    expect(relayedRevealRes.violation).toBeUndefined();
    expect(relayedRevealRes.outbound).toEqual([]);

    // 3. Security boundaries preserved: spoofed peerId in STATE_HASH_ACK and truly unknown peer in both handlers still fail
    expect(
      bravo.handleMessage("peer-delta", { ...evictedAck, peerId: "peer-alpha" }).violation?.code
    ).toBe("SPOOFED_SENDER");
    expect(
      bravo.handleMessage("peer-intruder", { ...evictedAck, peerId: "peer-intruder" }).violation
        ?.code
    ).toBe("UNKNOWN_PEER");
    expect(bravo.handleMessage("peer-intruder", alphaT2Reveal).violation?.code).toBe(
      "UNKNOWN_PEER"
    );
  });

  it("Carbon Pass 7 MAJOR #2: rejects SNAPSHOT_SYNC with poisoned mapDefinition, mismatched mapId, or mismatched seed without mutating session map", () => {
    const { sessions, slots, initialState, hexMap } = make4PeerSessions(79810);
    const alpha = sessions.get("peer-alpha")!;
    const delta = sessions.get("peer-delta")!;

    // Capture a genuine Turn 1 SNAPSHOT_SYNC from coordinator peer-alpha
    const req = delta.requestReconnect().outbound[0]!;
    const genuineSnap = alpha
      .handleMessage("peer-delta", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(genuineSnap).toBeDefined();
    expect(genuineSnap.mapDefinition).toBeDefined();

    // Find a FARMLAND tile in TWIN_FJORDS_MAP to poison into LIGHT_FOREST (keeps map schema valid & same mapId)
    const targetTileIdx = TWIN_FJORDS_MAP.tiles.findIndex((t) => t.terrain === "FARMLAND");
    expect(targetTileIdx).toBeGreaterThanOrEqual(0);
    const poisonedTiles = TWIN_FJORDS_MAP.tiles.map((t, idx) =>
      idx === targetTileIdx ? { ...t, terrain: "LIGHT_FOREST" as const } : t
    );
    const poisonedMapDef = {
      ...TWIN_FJORDS_MAP,
      tiles: poisonedTiles
    };

    // 1. Poisoned mapDefinition (same mapId, mutated tile terrain) -> INVALID_SNAPSHOT, map unchanged
    const poisonedMapSnap: SnapshotSyncMessage = {
      ...genuineSnap,
      mapDefinition: poisonedMapDef
    };
    const poisonedRes = delta.handleMessage("peer-alpha", poisonedMapSnap);
    expect(poisonedRes.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(poisonedRes.snapshotApplied).toBeUndefined();
    expect(delta.getSnapshot().mapDefinition?.tiles[targetTileIdx]?.terrain).toBe("FARMLAND");

    // 2. Mismatched state.mapId -> INVALID_SNAPSHOT
    const wrongMapIdState: GameState = {
      ...genuineSnap.state,
      mapId: "north-sea-rim"
    };
    const { mapDefinition: _omittedMapDef, ...genuineSnapWithoutMap } = genuineSnap;
    const wrongMapIdSnap: SnapshotSyncMessage = {
      ...genuineSnapWithoutMap,
      state: wrongMapIdState,
      turnHashChain: [createGenesisHashChainEntry(wrongMapIdState)]
    };
    const wrongMapIdRes = delta.handleMessage("peer-alpha", wrongMapIdSnap);
    expect(wrongMapIdRes.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(wrongMapIdRes.snapshotApplied).toBeUndefined();
    expect(delta.getSnapshot().state.mapId).toBe(TWIN_FJORDS_MAP.id);

    // 3. Mismatched state.seed -> INVALID_SNAPSHOT
    const wrongSeedState: GameState = {
      ...genuineSnap.state,
      seed: initialState.seed + 1
    };
    const wrongSeedSnap: SnapshotSyncMessage = {
      ...genuineSnap,
      state: wrongSeedState,
      turnHashChain: [createGenesisHashChainEntry(wrongSeedState)]
    };
    const wrongSeedRes = delta.handleMessage("peer-alpha", wrongSeedSnap);
    expect(wrongSeedRes.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(wrongSeedRes.snapshotApplied).toBeUndefined();
    expect(delta.getSnapshot().state.seed).toBe(initialState.seed);

    // 4. Genuine unmodified SNAPSHOT_SYNC still succeeds afterwards
    const genuineRes = delta.handleMessage("peer-alpha", genuineSnap);
    expect(genuineRes.violation).toBeUndefined();
    expect(genuineRes.snapshotApplied).toBe(true);
    expect(delta.getSnapshot().mapDefinition?.tiles[targetTileIdx]?.terrain).toBe("FARMLAND");

    // 5. Even when DESYNCED, poisoned mapDefinition is still rejected without mutating the map
    const genesisEntry = createGenesisHashChainEntry(initialState);
    const divergedState: GameState = {
      ...initialState,
      turn: 2,
      factions: initialState.factions.map((f) =>
        f.id === "clan-dag" ? { ...f, renown: f.renown + 555 } : f
      )
    };
    const divergedEntry = appendTurnHashChainEntry([genesisEntry], divergedState, "9".repeat(64));
    const desyncedDelta = new P2PTurnSyncSession({
      roomId: ROOM_ID,
      localPeerId: "peer-delta",
      mapDefinition: TWIN_FJORDS_MAP,
      hexMap,
      slots,
      initialState: divergedState,
      turnHashChain: [genesisEntry, divergedEntry]
    });
    const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));
    const t1Queue: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const slot of slots) {
      for (const m of sessions
        .get(slot.peerId!)!
        .submitLocalTurn([], deterministicNonce(slot.peerId!, 1)).outbound) {
        t1Queue.push({ from: slot.peerId!, msg: m });
      }
    }
    pumpMesh(sessions, activePeers, t1Queue);
    const alphaSnapT2 = alpha.getSnapshot();
    const desyncTrigger = desyncedDelta.handleMessage("peer-alpha", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-alpha",
      stateHash: alphaSnapT2.stateHash,
      chainHash: alphaSnapT2.turnHashChain[1]!.chainHash,
      slotsHash: computeSlotsHash(alphaSnapT2.slots)
    });
    expect(desyncTrigger.violation?.code).toBe("DESYNC_DETECTED");
    expect(desyncedDelta.getSnapshot().phase).toBe("DESYNCED");

    const desyncReq = desyncedDelta.requestReconnect().outbound[0]!;
    const realT2Snap = alpha
      .handleMessage("peer-delta", desyncReq)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    const poisonedT2Res = desyncedDelta.handleMessage("peer-alpha", {
      ...realT2Snap,
      mapDefinition: poisonedMapDef
    });
    expect(poisonedT2Res.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(poisonedT2Res.snapshotApplied).toBeUndefined();
    expect(desyncedDelta.getSnapshot().mapDefinition?.tiles[targetTileIdx]?.terrain).toBe(
      "FARMLAND"
    );
  });

  it("Carbon Pass 7 MAJOR #3: forbids BOT -> HUMAN slot resurrection in SNAPSHOT_SYNC when phase !== DESYNCED", () => {
    const { sessions, slots, initialState, hexMap } = make4PeerSessions(79811);
    const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));
    const alpha = sessions.get("peer-alpha")!;
    const delta = sessions.get("peer-delta")!;

    // Evict peer-charlie (clan-cormac) to permanent BOT with majority votes (alpha + bravo)
    const voteQueue: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const voter of ["peer-alpha", "peer-bravo"] as const) {
      for (const m of sessions.get(voter)!.voteBotTakeover("clan-cormac").outbound) {
        voteQueue.push({ from: voter, msg: m });
      }
    }
    pumpMesh(sessions, activePeers, voteQueue);
    expect(delta.getSnapshot().phase).not.toBe("DESYNCED");
    expect(delta.getSnapshot().slots.find((s) => s.factionId === "clan-cormac")?.controller).toBe(
      "BOT"
    );

    // Delta requests reconnect; Alpha emits a genuine SNAPSHOT_SYNC (where clan-cormac is BOT)
    const req = delta.requestReconnect().outbound[0]!;
    const genuineSnap = alpha
      .handleMessage("peer-delta", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(genuineSnap.slots.find((s) => s.factionId === "clan-cormac")?.controller).toBe("BOT");

    // Tamper with slots to attempt resurrecting evicted BOT clan-cormac back to HUMAN
    const resurrectedSlots: PeerSlot[] = genuineSnap.slots.map((s) =>
      s.factionId === "clan-cormac"
        ? {
            ...s,
            controller: "HUMAN",
            peerId: "peer-charlie",
            connectionState: "CONNECTED",
            botPersonality: null,
            evictedAtTurn: null
          }
        : s
    );
    const resurrectSnap: SnapshotSyncMessage = {
      ...genuineSnap,
      slots: resurrectedSlots
    };

    const res = delta.handleMessage("peer-alpha", resurrectSnap);
    expect(res.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(res.snapshotApplied).toBeUndefined();
    expect(delta.getSnapshot().slots.find((s) => s.factionId === "clan-cormac")?.controller).toBe(
      "BOT"
    );

    // Verify recovery from DESYNCED still allows restoring an originally-human slot with strict-majority attestation
    const genesisEntry = createGenesisHashChainEntry(initialState);
    const canonicalT2State: GameState = {
      ...initialState,
      turn: 2
    };
    const canonicalT2Entry = appendTurnHashChainEntry([genesisEntry], canonicalT2State, "7".repeat(64));
    const canonicalT2Snap: SnapshotSyncMessage = {
      ...resurrectSnap,
      state: canonicalT2State,
      turnHashChain: [genesisEntry, canonicalT2Entry]
    };
    const canonicalT2StateHash = computeStateHash(canonicalT2State);
    const canonicalT2SlotsHash = computeSlotsHash(resurrectedSlots);
    const divergedState: GameState = {
      ...initialState,
      turn: 2,
      factions: initialState.factions.map((f) =>
        f.id === "clan-dag" ? { ...f, renown: f.renown + 333 } : f
      )
    };
    const divergedEntry = appendTurnHashChainEntry([genesisEntry], divergedState, "8".repeat(64));
    const localEvictedSlots: PeerSlot[] = slots.map((s) =>
      s.factionId === "clan-cormac"
        ? {
            ...s,
            controller: "BOT",
            peerId: null,
            connectionState: "DISCONNECTED",
            botPersonality: BOT_PERSONALITIES[s.slot % BOT_PERSONALITIES.length]!
          }
        : s
    );
    const desyncedDelta = new P2PTurnSyncSession({
      roomId: ROOM_ID,
      localPeerId: "peer-delta",
      mapDefinition: TWIN_FJORDS_MAP,
      hexMap,
      slots: localEvictedSlots,
      initialState: divergedState,
      turnHashChain: [genesisEntry, divergedEntry]
    });
    const desyncRes = desyncedDelta.handleMessage("peer-bravo", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-bravo",
      stateHash: canonicalT2StateHash,
      chainHash: canonicalT2Entry.chainHash,
      slotsHash: canonicalT2SlotsHash
    });
    expect(desyncRes.violation?.code).toBe("DESYNC_DETECTED");
    expect(desyncedDelta.getSnapshot().phase).toBe("DESYNCED");
    expect(
      desyncedDelta.handleMessage("peer-alpha", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: "peer-alpha",
        stateHash: canonicalT2StateHash,
        chainHash: canonicalT2Entry.chainHash,
        slotsHash: canonicalT2SlotsHash
      }).violation
    ).toBeUndefined();

    desyncedDelta.requestReconnect();
    const desyncRecoverRes = desyncedDelta.handleMessage("peer-alpha", canonicalT2Snap);
    expect(desyncRecoverRes.violation).toBeUndefined();
    expect(desyncRecoverRes.snapshotApplied).toBe(true);
    expect(
      desyncedDelta.getSnapshot().slots.find((s) => s.factionId === "clan-cormac")?.controller
    ).toBe("HUMAN");
  });

  it("Carbon Pass 7 MINOR #1: validateWireMessage rejects SNAPSHOT_SYNC with more than MAX_MP_PLAYERS keys in pendingBotTakeoverVotes", () => {
    const { sessions } = make4PeerSessions(79812);
    const alpha = sessions.get("peer-alpha")!;
    const delta = sessions.get("peer-delta")!;

    const req = delta.requestReconnect().outbound[0]!;
    const baseSnap = alpha
      .handleMessage("peer-delta", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;

    // At boundary (MAX_MP_PLAYERS keys) -> accepted by wire validator
    const atLimitVotes: Record<string, readonly PeerId[]> = {};
    for (let i = 0; i < MAX_MP_PLAYERS; i++) {
      atLimitVotes[`clan-${i}`] = ["peer-alpha"];
    }
    expect(
      validateWireMessage({
        ...baseSnap,
        pendingBotTakeoverVotes: atLimitVotes
      })
    ).not.toBeNull();

    // Above boundary (MAX_MP_PLAYERS + 1 keys) -> rejected by wire validator
    const overLimitVotes: Record<string, readonly PeerId[]> = {
      ...atLimitVotes,
      [`clan-${MAX_MP_PLAYERS}`]: ["peer-alpha"]
    };
    expect(
      validateWireMessage({
        ...baseSnap,
        pendingBotTakeoverVotes: overLimitVotes
      })
    ).toBeNull();
  });

  it("Carbon Pass 7 MINOR #2: markRemotePeerConnected restores DISCONNECTED HUMAN to CONNECTED and updates coordinator without building a SNAPSHOT_SYNC", () => {
    const { sessions, slots } = make4PeerSessions(79813);
    const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));
    const bravo = sessions.get("peer-bravo")!;

    // Disconnect peer-alpha on bravo -> coordinator migrates to peer-bravo
    const discRes = bravo.handlePeerDisconnected("peer-alpha");
    expect(discRes.violation).toBeUndefined();
    expect(discRes.migratedCoordinator).toBe("peer-bravo");
    expect(bravo.getSnapshot().coordinatorPeerId).toBe("peer-bravo");
    expect(
      bravo.getSnapshot().slots.find((s) => s.peerId === "peer-alpha")?.connectionState
    ).toBe("DISCONNECTED");

    // Lightweight reconnect mark restores CONNECTED and migrates coordinator back to peer-alpha
    const markRes = bravo.markRemotePeerConnected("peer-alpha");
    expect(markRes).toEqual({ migratedCoordinator: "peer-alpha" });
    expect("outbound" in markRes).toBe(false);
    expect(bravo.getSnapshot().coordinatorPeerId).toBe("peer-alpha");
    expect(
      bravo.getSnapshot().slots.find((s) => s.peerId === "peer-alpha")?.connectionState
    ).toBe("CONNECTED");

    // Idempotent when already CONNECTED -> no migration reported
    expect(bravo.markRemotePeerConnected("peer-alpha")).toEqual({});

    // Local peer or unknown peer -> no-op
    expect(bravo.markRemotePeerConnected("peer-bravo")).toEqual({});
    expect(bravo.markRemotePeerConnected("peer-unknown")).toEqual({});

    // Evicted BOT slot is never resurrected by markRemotePeerConnected
    const voteQueue: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const voter of ["peer-alpha", "peer-bravo"] as const) {
      for (const m of sessions.get(voter)!.voteBotTakeover("clan-dag").outbound) {
        voteQueue.push({ from: voter, msg: m });
      }
    }
    pumpMesh(sessions, activePeers, voteQueue);
    expect(bravo.getSnapshot().slots.find((s) => s.factionId === "clan-dag")?.controller).toBe(
      "BOT"
    );
    expect(bravo.markRemotePeerConnected("peer-delta")).toEqual({});
    expect(bravo.getSnapshot().slots.find((s) => s.factionId === "clan-dag")?.controller).toBe(
      "BOT"
    );
  });

  it("Carbon Pass 8 MAJOR #3: enforces BOT DISCONNECTED invariant, rejects all-BOT or self-evicted coordinator snapshots, and forbids same-turn local active HUMAN eviction", () => {
    const { sessions, slots, initialState, hexMap } = make4PeerSessions(79814);
    const alpha = sessions.get("peer-alpha")!;
    const delta = sessions.get("peer-delta")!;

    const req = delta.requestReconnect().outbound[0]!;
    const genuineSnap = alpha
      .handleMessage("peer-delta", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(genuineSnap).toBeDefined();
    expect(genuineSnap.state.turn).toBe(1);

    // 1. BOT slot with connectionState: "CONNECTED" is rejected in validateWireMessage, handleMessage, and constructor
    const connectedBotSlots: PeerSlot[] = genuineSnap.slots.map((s) =>
      s.factionId === "clan-cormac"
        ? {
            ...s,
            controller: "BOT",
            peerId: null,
            connectionState: "CONNECTED",
            botPersonality: BOT_PERSONALITIES[s.slot % BOT_PERSONALITIES.length]!
          }
        : s
    );
    expect(
      validateWireMessage({
        ...genuineSnap,
        slots: connectedBotSlots
      })
    ).toBeNull();
    expect(
      delta.handleMessage("peer-alpha", {
        ...genuineSnap,
        slots: connectedBotSlots
      }).violation?.code
    ).toBe("INVALID_MESSAGE");
    expect(
      () =>
        new P2PTurnSyncSession({
          roomId: ROOM_ID,
          localPeerId: "peer-alpha",
          mapDefinition: TWIN_FJORDS_MAP,
          hexMap,
          slots: connectedBotSlots,
          initialState
        })
    ).toThrow();

    // 2. All-BOT SNAPSHOT_SYNC is rejected with INVALID_SNAPSHOT
    const allBotSlots: PeerSlot[] = genuineSnap.slots.map((s) => ({
      ...s,
      controller: "BOT",
      peerId: null,
      connectionState: "DISCONNECTED",
      botPersonality: BOT_PERSONALITIES[s.slot % BOT_PERSONALITIES.length]!
    }));
    const allBotRes = delta.handleMessage("peer-alpha", {
      ...genuineSnap,
      slots: allBotSlots
    });
    expect(allBotRes.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(allBotRes.snapshotApplied).toBeUndefined();

    // 3. Self-evicted coordinator (fromCoordinatorId marked BOT or DISCONNECTED in msg.slots) is rejected with INVALID_SNAPSHOT
    const selfEvictedBotSlots: PeerSlot[] = genuineSnap.slots.map((s) =>
      s.factionId === "clan-alf"
        ? {
            ...s,
            controller: "BOT",
            peerId: null,
            connectionState: "DISCONNECTED",
            botPersonality: BOT_PERSONALITIES[s.slot % BOT_PERSONALITIES.length]!
          }
        : s
    );
    const selfEvictedBotRes = delta.handleMessage("peer-alpha", {
      ...genuineSnap,
      slots: selfEvictedBotSlots
    });
    expect(selfEvictedBotRes.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(selfEvictedBotRes.snapshotApplied).toBeUndefined();

    const selfDisconnectedCoordSlots: PeerSlot[] = genuineSnap.slots.map((s) =>
      s.factionId === "clan-alf" ? { ...s, connectionState: "DISCONNECTED" } : s
    );
    const selfDisconnectedRes = delta.handleMessage("peer-alpha", {
      ...genuineSnap,
      slots: selfDisconnectedCoordSlots
    });
    expect(selfDisconnectedRes.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(selfDisconnectedRes.snapshotApplied).toBeUndefined();

    // 4. Same-turn SNAPSHOT_SYNC trying to mark active local HUMAN peer (peer-delta) as BOT is rejected
    const sameTurnEvictLocalSlots: PeerSlot[] = genuineSnap.slots.map((s) =>
      s.factionId === "clan-dag"
        ? {
            ...s,
            controller: "BOT",
            peerId: null,
            connectionState: "DISCONNECTED",
            botPersonality: BOT_PERSONALITIES[s.slot % BOT_PERSONALITIES.length]!
          }
        : s
    );
    const sameTurnEvictRes = delta.handleMessage("peer-alpha", {
      ...genuineSnap,
      slots: sameTurnEvictLocalSlots
    });
    expect(sameTurnEvictRes.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(sameTurnEvictRes.snapshotApplied).toBeUndefined();
    expect(delta.getSnapshot().slots.find((s) => s.factionId === "clan-dag")?.controller).toBe(
      "HUMAN"
    );
    expect(slots.length).toBe(4);
  });

  it("Carbon Pass 8 NECESSARY #1 & MINOR #2: rejects turnHashChain [null] without TypeError and validates mapDefinition & turnHashChain before superseded/behind-turn early returns", () => {
    const { sessions, slots } = make4PeerSessions(79815);
    const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));
    const alpha = sessions.get("peer-alpha")!;
    const delta = sessions.get("peer-delta")!;

    // Prepare a poisoned mapDefinition (valid map schema, same mapId, mutated tile terrain)
    const targetTileIdx = TWIN_FJORDS_MAP.tiles.findIndex((t) => t.terrain === "FARMLAND");
    expect(targetTileIdx).toBeGreaterThanOrEqual(0);
    const poisonedMapDef = {
      ...TWIN_FJORDS_MAP,
      tiles: TWIN_FJORDS_MAP.tiles.map((t, idx) =>
        idx === targetTileIdx ? { ...t, terrain: "LIGHT_FOREST" as const } : t
      )
    };

    // Delta requests reconnect at Turn 1; Alpha generates in-flight SNAPSHOT_SYNC(1)
    const reqT1 = delta.requestReconnect().outbound[0]!;
    const inFlightSnapT1 = alpha
      .handleMessage("peer-delta", reqT1)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(inFlightSnapT1).toBeDefined();

    // 1. turnHashChain: [null] while awaitingReconnectSync -> rejected cleanly by wire validator without TypeError
    const nullChainRaw = {
      ...inFlightSnapT1,
      turnHashChain: [null]
    };
    expect(validateWireMessage(nullChainRaw)).toBeNull();
    expect(() => delta.handleMessage("peer-alpha", nullChainRaw)).not.toThrow();
    expect(delta.handleMessage("peer-alpha", nullChainRaw).violation?.code).toBe("INVALID_MESSAGE");

    // Fast-advance Turn 1 -> Turn 2 so delta enters superseded-reconnect state (!awaitingReconnectSync, lastSupersededReconnectFromTurn = 1)
    const q1: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const slot of slots) {
      for (const m of sessions
        .get(slot.peerId!)!
        .submitLocalTurn([], deterministicNonce(slot.peerId!, 1)).outbound) {
        q1.push({ from: slot.peerId!, msg: m });
      }
    }
    pumpMesh(sessions, activePeers, q1);
    expect(delta.getSnapshot().turn).toBe(2);

    // 2. turnHashChain: [null] during superseded-reconnect state -> rejected cleanly without TypeError or consuming superseded slot
    expect(() => delta.handleMessage("peer-alpha", nullChainRaw)).not.toThrow();
    expect(delta.handleMessage("peer-alpha", nullChainRaw).violation?.code).toBe("INVALID_MESSAGE");

    // 3. turnHashChain: [{}] (plain object, invalid chain entry) during superseded-reconnect state -> INVALID_SNAPSHOT without TypeError or consuming superseded slot
    const emptyObjChainRaw = {
      ...inFlightSnapT1,
      turnHashChain: [{}]
    };
    expect(() => delta.handleMessage("peer-alpha", emptyObjChainRaw)).not.toThrow();
    expect(delta.handleMessage("peer-alpha", emptyObjChainRaw).violation?.code).toBe(
      "INVALID_SNAPSHOT"
    );

    // 4. Tampered mapDefinition on superseded SNAPSHOT_SYNC(1) -> INVALID_SNAPSHOT, does NOT consume lastSupersededReconnectFromTurn!
    const tamperedSupersededRes = delta.handleMessage("peer-alpha", {
      ...inFlightSnapT1,
      mapDefinition: poisonedMapDef
    });
    expect(tamperedSupersededRes.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(tamperedSupersededRes.snapshotApplied).toBeUndefined();

    // 5. Genuine unmodified superseded SNAPSHOT_SYNC(1) arriving afterwards is STILL silently ignored (proves lastSupersededReconnectFromTurn was not consumed!)
    const genuineSupersededRes = delta.handleMessage("peer-alpha", inFlightSnapT1);
    expect(genuineSupersededRes.violation).toBeUndefined();
    expect(genuineSupersededRes.outbound).toEqual([]);
    expect(genuineSupersededRes.snapshotApplied).toBeUndefined();

    // 6. Tampered mapDefinition on behind-turn SNAPSHOT_SYNC while awaitingReconnectSync === true -> INVALID_SNAPSHOT without clearing awaitingReconnectSync
    const reqT2 = delta.requestReconnect().outbound[0]!;
    const genuineSnapT2 = alpha
      .handleMessage("peer-delta", reqT2)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    const tamperedBehindRes = delta.handleMessage("peer-alpha", {
      ...inFlightSnapT1,
      mapDefinition: poisonedMapDef
    });
    expect(tamperedBehindRes.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(tamperedBehindRes.snapshotApplied).toBeUndefined();

    // Genuine Turn 2 snapshot still applies cleanly afterwards
    const applyT2 = delta.handleMessage("peer-alpha", genuineSnapT2);
    expect(applyT2.violation).toBeUndefined();
    expect(applyT2.snapshotApplied).toBe(true);
  });

  it("Carbon Pass 8 NECESSARY #5A: syncConnectedPeers downgrades ghost remote CONNECTED slots to DISCONNECTED and updates coordinatorPeerId", () => {
    const { sessions, slots } = make4PeerSessions(79816);
    const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));
    const alpha = sessions.get("peer-alpha")!;
    const delta = sessions.get("peer-delta")!;

    // Delta receives a snapshot where alpha, bravo, charlie are all marked CONNECTED
    const req = delta.requestReconnect().outbound[0]!;
    const snap = alpha
      .handleMessage("peer-delta", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    const applyRes = delta.handleMessage("peer-alpha", snap);
    expect(applyRes.violation).toBeUndefined();
    expect(applyRes.snapshotApplied).toBe(true);
    expect(delta.getSnapshot().coordinatorPeerId).toBe("peer-alpha");

    // In reality, peer-alpha is a ghost (not in live WebRTC connectedPeerIds); only bravo & charlie are connected
    const syncRes1 = delta.syncConnectedPeers(new Set<PeerId>(["peer-bravo", "peer-charlie"]));
    expect(syncRes1).toEqual({ migratedCoordinator: "peer-bravo" });
    expect(delta.getSnapshot().coordinatorPeerId).toBe("peer-bravo");
    expect(
      delta.getSnapshot().slots.find((s) => s.peerId === "peer-alpha")?.connectionState
    ).toBe("DISCONNECTED");
    expect(
      delta.getSnapshot().slots.find((s) => s.peerId === "peer-bravo")?.connectionState
    ).toBe("CONNECTED");
    expect(
      delta.getSnapshot().slots.find((s) => s.peerId === "peer-charlie")?.connectionState
    ).toBe("CONNECTED");
    // Local peer stays CONNECTED even though not included in remote connectedPeerIds
    expect(
      delta.getSnapshot().slots.find((s) => s.peerId === "peer-delta")?.connectionState
    ).toBe("CONNECTED");

    // Idempotent when called again with the same connected set
    expect(delta.syncConnectedPeers(new Set<PeerId>(["peer-bravo", "peer-charlie"]))).toEqual({});

    // Re-adding peer-alpha restores CONNECTED and migrates coordinator back to peer-alpha
    const syncRes2 = delta.syncConnectedPeers(
      new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie"])
    );
    expect(syncRes2).toEqual({ migratedCoordinator: "peer-alpha" });
    expect(delta.getSnapshot().coordinatorPeerId).toBe("peer-alpha");
    expect(
      delta.getSnapshot().slots.find((s) => s.peerId === "peer-alpha")?.connectionState
    ).toBe("CONNECTED");

    // Evicted BOT slot is never flipped to CONNECTED even if its originalPeerId appears in connectedPeerIds
    const voteQueue: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const voter of ["peer-alpha", "peer-bravo"] as const) {
      for (const m of sessions.get(voter)!.voteBotTakeover("clan-cormac").outbound) {
        voteQueue.push({ from: voter, msg: m });
      }
    }
    pumpMesh(sessions, activePeers, voteQueue);
    expect(delta.getSnapshot().slots.find((s) => s.factionId === "clan-cormac")?.controller).toBe(
      "BOT"
    );
    delta.syncConnectedPeers(
      new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie", "peer-unknown"])
    );
    const cormacSlot = delta.getSnapshot().slots.find((s) => s.factionId === "clan-cormac")!;
    expect(cormacSlot.controller).toBe("BOT");
    expect(cormacSlot.connectionState).toBe("DISCONNECTED");
  });

  it("Carbon Pass 8 NECESSARY #5B + Pass 9 MAJOR #1/#2: BFT majority STATE_HASH_ACK attestation allows catch-up when lowest-ID peer A was evicted to BOT while staying WebRTC-connected, and rejects minority hijack", () => {
    const { sessions } = make4PeerSessions(79817);
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // Turn 1: bravo, charlie, delta submit commits (alpha stalls).
    const bCommit = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0]!;
    const cCommit = charlie.submitLocalTurn([], deterministicNonce("peer-charlie", 1)).outbound[0]!;
    const dCommit = delta.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0]!;

    expect(bravo.handleMessage("peer-charlie", cCommit).violation).toBeUndefined();
    expect(bravo.handleMessage("peer-delta", dCommit).violation).toBeUndefined();
    expect(delta.handleMessage("peer-bravo", bCommit).violation).toBeUndefined();
    expect(delta.handleMessage("peer-charlie", cCommit).violation).toBeUndefined();
    expect(charlie.handleMessage("peer-bravo", bCommit).violation).toBeUndefined();
    expect(charlie.handleMessage("peer-delta", dCommit).violation).toBeUndefined();

    // Charlie is stuck on Turn 1 still believing peer-alpha is CONNECTED HUMAN!
    // Meanwhile bravo & delta (2/3 strict majority of non-target humans) evict peer-alpha to BOT on Turn 1.
    const bVoteOut = bravo.voteBotTakeover("clan-alf").outbound;
    const dVoteOut = delta.voteBotTakeover("clan-alf").outbound;
    const bAfterDVote = bravo.handleMessage("peer-delta", dVoteOut[0]!);
    expect(bAfterDVote.violation).toBeUndefined();
    const dAfterBVote = delta.handleMessage("peer-bravo", bVoteOut[0]!);
    expect(dAfterBVote.violation).toBeUndefined();
    expect(bravo.getSnapshot().slots.find((s) => s.factionId === "clan-alf")?.controller).toBe(
      "BOT"
    );
    expect(delta.getSnapshot().slots.find((s) => s.factionId === "clan-alf")?.controller).toBe(
      "BOT"
    );

    // Exchange reveals on bravo & delta (including charlie's Turn 1 reveal) so bravo & delta advance to Turn 2
    const charlieReveal: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 1,
      peerId: "peer-charlie",
      factionId: "clan-cormac",
      commands: [],
      nonce: deterministicNonce("peer-charlie", 1)
    };
    const bdQueue: Array<{ from: PeerId; msg: P2PWireMessage }> = [
      ...bAfterDVote.outbound.map((msg) => ({ from: "peer-bravo" as PeerId, msg })),
      ...dAfterBVote.outbound.map((msg) => ({ from: "peer-delta" as PeerId, msg })),
      { from: "peer-charlie", msg: charlieReveal }
    ];
    pumpMesh(sessions, new Set<PeerId>(["peer-bravo", "peer-delta"]), bdQueue);
    expect(bravo.getSnapshot().turn).toBe(2);
    expect(delta.getSnapshot().turn).toBe(2);
    expect(bravo.getSnapshot().coordinatorPeerId).toBe("peer-bravo");

    const bravoSnapObj = bravo.getSnapshot();
    const deltaSnapObj = delta.getSnapshot();
    const t2ChainHash = bravoSnapObj.turnHashChain[bravoSnapObj.turnHashChain.length - 1]!.chainHash;

    // Charlie is still at Turn 1 and still thinks peer-alpha is CONNECTED HUMAN!
    expect(charlie.getSnapshot().turn).toBe(1);
    expect(charlie.getSnapshot().coordinatorPeerId).toBe("peer-alpha");
    expect(charlie.hasMajorityAheadAck()).toBe(false);
    expect(charlie.getMajorityAheadTurn()).toBeNull();
    expect(
      charlie.getSnapshot().slots.find((s) => s.factionId === "clan-alf")?.connectionState
    ).toBe("CONNECTED");

    // 1. Without ahead STATE_HASH_ACKs, bravo's Turn 2 SNAPSHOT_SYNC is rejected (charlie expects peer-alpha)
    const reqNoMaj = charlie.requestReconnect().outbound[0]!;
    const bravoSnapT2 = bravo
      .handleMessage("peer-charlie", reqNoMaj)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(bravoSnapT2).toBeDefined();
    expect(bravoSnapT2.fromCoordinatorId).toBe("peer-bravo");
    expect(bravoSnapT2.state.turn).toBe(2);
    expect(charlie.handleMessage("peer-bravo", bravoSnapT2).violation?.code).toBe(
      "INVALID_SNAPSHOT"
    );

    // 2. With minority ahead STATE_HASH_ACK (only 1 of 3 remote humans: peer-bravo), bravo's Turn 2 SNAPSHOT_SYNC is STILL rejected!
    const bravoAckT2: StateHashAckMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-bravo",
      stateHash: bravoSnapObj.stateHash,
      chainHash: t2ChainHash,
      slotsHash: computeSlotsHash(bravoSnapObj.slots)
    };
    expect(charlie.handleMessage("peer-bravo", bravoAckT2).violation).toBeUndefined();
    expect(charlie.hasMajorityAheadAck()).toBe(false);
    expect(charlie.getMajorityAheadTurn()).toBeNull();
    charlie.requestReconnect();
    expect(charlie.handleMessage("peer-bravo", bravoSnapT2).violation?.code).toBe(
      "INVALID_SNAPSHOT"
    );

    // 3. With strict majority ahead STATE_HASH_ACKs ({peer-bravo, peer-delta} = 2/3 remote humans agreeing on (turn, stateHash, chainHash, slotsHash)):
    const deltaAckT2: StateHashAckMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-delta",
      stateHash: deltaSnapObj.stateHash,
      chainHash: t2ChainHash,
      slotsHash: computeSlotsHash(deltaSnapObj.slots)
    };
    expect(charlie.handleMessage("peer-delta", deltaAckT2).violation).toBeUndefined();
    expect(charlie.hasMajorityAheadAck()).toBe(true);
    expect(charlie.getMajorityAheadTurn()).toBe(2);
    charlie.requestReconnect();

    // 3a. Forged snapshot from non-attesting peer (peer-alpha, not in {peer-bravo, peer-delta} majority) is rejected
    expect(
      charlie.handleMessage("peer-alpha", {
        ...bravoSnapT2,
        fromCoordinatorId: "peer-alpha"
      }).violation?.code
    ).toBe("INVALID_SNAPSHOT");

    // 3b. Forged snapshot from peer-bravo where peer-alpha is still CONNECTED HUMAN in msg.slots is rejected
    const forgedAlphaStillHumanSlots: PeerSlot[] = bravoSnapT2.slots.map((s) =>
      s.factionId === "clan-alf"
        ? {
            ...s,
            controller: "HUMAN",
            peerId: "peer-alpha",
            connectionState: "CONNECTED",
            botPersonality: null
          }
        : s
    );
    expect(
      charlie.handleMessage("peer-bravo", {
        ...bravoSnapT2,
        slots: forgedAlphaStillHumanSlots
      }).violation?.code
    ).toBe("INVALID_SNAPSHOT");

    // 3c. Same-turn (Turn 1) snapshot from peer-bravo is rejected even with majority attestation
    const charlieT1Snap = charlie.getSnapshot();
    const sameTurnBravoSnap: SnapshotSyncMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "SNAPSHOT_SYNC",
      fromCoordinatorId: "peer-bravo",
      targetPeerId: "peer-charlie",
      state: charlieT1Snap.state,
      mapDefinition: TWIN_FJORDS_MAP,
      slots: charlieT1Snap.slots.map((s) =>
        s.factionId === "clan-alf"
          ? {
              ...s,
              controller: "BOT",
              peerId: null,
              connectionState: "DISCONNECTED",
              botPersonality: BOT_PERSONALITIES[s.slot % BOT_PERSONALITIES.length]!
            }
          : s
      ),
      turnHashChain: charlieT1Snap.turnHashChain,
      pendingBotTakeoverVotes: {}
    };
    expect(charlie.handleMessage("peer-bravo", sameTurnBravoSnap).violation?.code).toBe(
      "INVALID_SNAPSHOT"
    );

    // 3d. Genuine Turn 2 SNAPSHOT_SYNC from live coordinator peer-bravo SUCCEEDS!
    const catchupRes = charlie.handleMessage("peer-bravo", bravoSnapT2);
    expect(catchupRes.violation).toBeUndefined();
    expect(catchupRes.snapshotApplied).toBe(true);
    expect(charlie.getSnapshot().turn).toBe(2);
    expect(charlie.getSnapshot().stateHash).toBe(bravo.getSnapshot().stateHash);
    expect(charlie.getSnapshot().coordinatorPeerId).toBe("peer-bravo");
    expect(charlie.getSnapshot().slots.find((s) => s.factionId === "clan-alf")?.controller).toBe(
      "BOT"
    );
    expect(charlie.hasMajorityAheadAck()).toBe(false);
    expect(charlie.getMajorityAheadTurn()).toBeNull();

    // 3e. Majority coordinator state is cleared after snapshot application:
    //     identical duplicate from any eligible remote peer is idempotently ignored (Pass 25 MINOR #1),
    //     while unsolicited snapshot from an unknown peer is rejected
    const dupBravoT2 = charlie.handleMessage("peer-bravo", bravoSnapT2);
    expect(dupBravoT2.violation).toBeUndefined();
    expect(dupBravoT2.snapshotApplied).toBeUndefined();
    const dupDeltaT2 = charlie.handleMessage("peer-delta", {
      ...bravoSnapT2,
      fromCoordinatorId: "peer-delta"
    });
    expect(dupDeltaT2.violation).toBeUndefined();
    expect(dupDeltaT2.snapshotApplied).toBeUndefined();
    expect(
      charlie.handleMessage("peer-intruder", { ...bravoSnapT2, fromCoordinatorId: "peer-intruder" })
        .violation?.code
    ).toBe("INVALID_SNAPSHOT");
  });

  it("Carbon Pass 9 MAJOR #1, MAJOR #2 & NECESSARY #1: BFT (turn, stateHash, chainHash) attestation blocks forged Turn T+2 hijack, resists evicted-A bogus turn-99 poison at Turn T+1, and preserves STALE_TURN / DESYNC_DETECTED", () => {
    // Subcase A: Malicious B forging Turn T+2 SNAPSHOT_SYNC is rejected even when B + honest D both sent Turn T+2 ACKs
    {
      const { sessions, slots, initialState, hexMap } = make4PeerSessions(79901);
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;
      const delta = sessions.get("peer-delta")!;

      // Evict alpha on Turn 1 and advance bravo & delta to Turn 3 (T+2 ahead of charlie who stays at Turn 1)
      const bCommit1 = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0]!;
      const cCommit1 = charlie.submitLocalTurn([], deterministicNonce("peer-charlie", 1)).outbound[0]!;
      const dCommit1 = delta.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0]!;
      bravo.handleMessage("peer-charlie", cCommit1);
      bravo.handleMessage("peer-delta", dCommit1);
      delta.handleMessage("peer-bravo", bCommit1);
      delta.handleMessage("peer-charlie", cCommit1);

      const bVote = bravo.voteBotTakeover("clan-alf").outbound[0]!;
      const dVote = delta.voteBotTakeover("clan-alf").outbound[0]!;
      const bAfterV = bravo.handleMessage("peer-delta", dVote);
      const dAfterV = delta.handleMessage("peer-bravo", bVote);
      const charlieReveal1: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-charlie",
        factionId: "clan-cormac",
        commands: [],
        nonce: deterministicNonce("peer-charlie", 1)
      };
      pumpMesh(sessions, new Set<PeerId>(["peer-bravo", "peer-delta"]), [
        ...bAfterV.outbound.map((msg) => ({ from: "peer-bravo" as PeerId, msg })),
        ...dAfterV.outbound.map((msg) => ({ from: "peer-delta" as PeerId, msg })),
        { from: "peer-charlie", msg: charlieReveal1 }
      ]);
      expect(bravo.getSnapshot().turn).toBe(2);
      expect(delta.getSnapshot().turn).toBe(2);

      // Evict charlie on Turn 2 on bravo & delta so bravo & delta advance to Turn 3 cleanly
      const bVoteC = bravo.voteBotTakeover("clan-cormac").outbound[0]!;
      const dVoteC = delta.voteBotTakeover("clan-cormac").outbound[0]!;
      bravo.handleMessage("peer-delta", dVoteC);
      delta.handleMessage("peer-bravo", bVoteC);
      // With 2 non-target humans (bravo, delta), 2/2 > 1 evicts charlie -> bravo & delta resolve Turn 2 -> Turn 3
      const q2: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const p of ["peer-bravo", "peer-delta"] as const) {
        for (const m of sessions.get(p)!.submitLocalTurn([], deterministicNonce(p, 2)).outbound) {
          q2.push({ from: p, msg: m });
        }
      }
      pumpMesh(sessions, new Set<PeerId>(["peer-bravo", "peer-delta"]), q2);
      expect(bravo.getSnapshot().turn).toBe(3);
      expect(delta.getSnapshot().turn).toBe(3);
      expect(charlie.getSnapshot().turn).toBe(1);

      const realT3Snap = bravo.getSnapshot();
      const realT3ChainHash = realT3Snap.turnHashChain[realT3Snap.turnHashChain.length - 1]!.chainHash;

      // Build a cryptographically self-consistent FORGED Turn 3 state & chain (same genesis, tampered Turn 3 renown)
      const forgedT3State: GameState = {
        ...realT3Snap.state,
        factions: realT3Snap.state.factions.map((f) =>
          f.id === "clan-bjorn" ? { ...f, renown: f.renown + 5000 } : f
        )
      };
      const forgedT3StateHash = computeStateHash(forgedT3State);
      const forgedT3Entry = appendTurnHashChainEntry(
        realT3Snap.turnHashChain.slice(0, 2),
        forgedT3State,
        "a".repeat(64),
        forgedT3StateHash
      );
      const forgedT3Chain = [...realT3Snap.turnHashChain.slice(0, 2), forgedT3Entry];
      const forgedSnapT3: SnapshotSyncMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "SNAPSHOT_SYNC",
        fromCoordinatorId: "peer-bravo",
        targetPeerId: "peer-charlie",
        state: forgedT3State,
        mapDefinition: TWIN_FJORDS_MAP,
        slots: realT3Snap.slots,
        turnHashChain: forgedT3Chain,
        pendingBotTakeoverVotes: {}
      };

      // A1: Malicious B sends forged Turn 3 ACK while honest D sends real Turn 3 ACK -> hashes disagree -> NO majority!
      const realT3SlotsHash = computeSlotsHash(realT3Snap.slots);
      expect(
        charlie.handleMessage("peer-bravo", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 3,
          peerId: "peer-bravo",
          stateHash: forgedT3StateHash,
          chainHash: forgedT3Entry.chainHash,
          slotsHash: realT3SlotsHash
        }).violation
      ).toBeUndefined();
      expect(
        charlie.handleMessage("peer-delta", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 3,
          peerId: "peer-delta",
          stateHash: realT3Snap.stateHash,
          chainHash: realT3ChainHash,
          slotsHash: realT3SlotsHash
        }).violation
      ).toBeUndefined();
      expect(charlie.hasMajorityAheadAck()).toBe(false);
      expect(charlie.getMajorityAheadTurn()).toBeNull();
      charlie.requestReconnect();
      expect(charlie.handleMessage("peer-bravo", forgedSnapT3).violation?.code).toBe(
        "INVALID_SNAPSHOT"
      );

      // A2: Pass 25 MAJOR #3 removes permanent first-seen lock so B's updated Turn 3 ACK joins D to form majority
      // for (3, realStateHash, realChainHash, realT3SlotsHash), yet B STILL cannot deliver forgedSnapT3
      // because computedStateHash/chainHash fail cryptographic binding!
      expect(
        charlie.handleMessage("peer-bravo", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 3,
          peerId: "peer-bravo",
          stateHash: realT3Snap.stateHash,
          chainHash: realT3ChainHash,
          slotsHash: realT3SlotsHash
        }).violation
      ).toBeUndefined();
      expect(charlie.hasMajorityAheadAck()).toBe(true);
      expect(charlie.handleMessage("peer-bravo", forgedSnapT3).violation?.code).toBe(
        "INVALID_SNAPSHOT"
      );

      const charlieFresh = new P2PTurnSyncSession({
        roomId: ROOM_ID,
        localPeerId: "peer-charlie",
        mapDefinition: TWIN_FJORDS_MAP,
        hexMap,
        slots,
        initialState
      });
      for (const pid of ["peer-bravo", "peer-delta"] as const) {
        expect(
          charlieFresh.handleMessage(pid, {
            protocolVersion: MP_PROTOCOL_VERSION,
            roomId: ROOM_ID,
            type: "STATE_HASH_ACK",
            turn: 3,
            peerId: pid,
            stateHash: realT3Snap.stateHash,
            chainHash: realT3ChainHash,
            slotsHash: realT3SlotsHash
          }).violation
        ).toBeUndefined();
      }
      expect(charlieFresh.hasMajorityAheadAck()).toBe(true);
      expect(charlieFresh.getMajorityAheadTurn()).toBe(3);
      charlieFresh.requestReconnect();
      expect(charlieFresh.handleMessage("peer-bravo", forgedSnapT3).violation?.code).toBe(
        "INVALID_SNAPSHOT"
      );
      expect(charlieFresh.getSnapshot().turn).toBe(1);
      // Unused helpers referenced cleanly
      expect(slots.length).toBe(4);
      expect(initialState.turn).toBe(1);
      expect(hexMap.id).toBe(TWIN_FJORDS_MAP.id);
    }

    // Subcase B: Evicted A sending bogus STATE_HASH_ACK(99, deadbeef) cannot poison honest {B, D}'s Turn T+1 attestation
    {
      const { sessions } = make4PeerSessions(79902);
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;
      const delta = sessions.get("peer-delta")!;

      // Evict alpha on Turn 1 on bravo & delta and advance bravo & delta to Turn 2 (T+1)
      const bCommit = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0]!;
      const cCommit = charlie.submitLocalTurn([], deterministicNonce("peer-charlie", 1)).outbound[0]!;
      const dCommit = delta.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0]!;
      bravo.handleMessage("peer-charlie", cCommit);
      bravo.handleMessage("peer-delta", dCommit);
      delta.handleMessage("peer-bravo", bCommit);
      delta.handleMessage("peer-charlie", cCommit);
      const bVote = bravo.voteBotTakeover("clan-alf").outbound[0]!;
      const dVote = delta.voteBotTakeover("clan-alf").outbound[0]!;
      const bAfterV = bravo.handleMessage("peer-delta", dVote);
      const dAfterV = delta.handleMessage("peer-bravo", bVote);
      const cReveal: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-charlie",
        factionId: "clan-cormac",
        commands: [],
        nonce: deterministicNonce("peer-charlie", 1)
      };
      pumpMesh(sessions, new Set<PeerId>(["peer-bravo", "peer-delta"]), [
        ...bAfterV.outbound.map((msg) => ({ from: "peer-bravo" as PeerId, msg })),
        ...dAfterV.outbound.map((msg) => ({ from: "peer-delta" as PeerId, msg })),
        { from: "peer-charlie", msg: cReveal }
      ]);
      expect(bravo.getSnapshot().turn).toBe(2);
      expect(charlie.getSnapshot().turn).toBe(1);

      const bSnap = bravo.getSnapshot();
      const t2ChainHash = bSnap.turnHashChain[bSnap.turnHashChain.length - 1]!.chainHash;

      // Evicted lowest-ID peer-alpha injects bogus Turn 99 ACK into charlie
      const bogusAlphaAck: StateHashAckMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 99,
        peerId: "peer-alpha",
        stateHash: "d".repeat(64),
        chainHash: "e".repeat(64),
        slotsHash: "f".repeat(64)
      };
      expect(charlie.handleMessage("peer-alpha", bogusAlphaAck).violation).toBeUndefined();
      expect(charlie.hasMajorityAheadAck()).toBe(false);

      // Honest {B, D} send genuine Turn 2 (T+1) ACKs -> strict majority (2/3) formed for (2, realStateHash, realChainHash, slotsHash)
      const bSlotsHash = computeSlotsHash(bSnap.slots);
      expect(
        charlie.handleMessage("peer-bravo", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 2,
          peerId: "peer-bravo",
          stateHash: bSnap.stateHash,
          chainHash: t2ChainHash,
          slotsHash: bSlotsHash
        }).violation
      ).toBeUndefined();
      expect(
        charlie.handleMessage("peer-delta", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 2,
          peerId: "peer-delta",
          stateHash: bSnap.stateHash,
          chainHash: t2ChainHash,
          slotsHash: bSlotsHash
        }).violation
      ).toBeUndefined();
      expect(charlie.hasMajorityAheadAck()).toBe(true);
      expect(charlie.getMajorityAheadTurn()).toBe(2);

      // Charlie calls requestReconnect() with 0 args and catches up from peer-bravo at Turn T+1!
      const req = charlie.requestReconnect().outbound[0]!;
      const bravoSnapT2 = bravo
        .handleMessage("peer-charlie", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      const res = charlie.handleMessage("peer-bravo", bravoSnapT2);
      expect(res.violation).toBeUndefined();
      expect(res.snapshotApplied).toBe(true);
      expect(charlie.getSnapshot().turn).toBe(2);
      expect(charlie.getSnapshot().stateHash).toBe(bSnap.stateHash);
      expect(charlie.hasMajorityAheadAck()).toBe(false);
    }

    // Subcase C: STALE_TURN for msg.turn < state.turn - 1, DESYNC_DETECTED for mismatched current turn, and pruning on resolveCurrentTurn / eviction
    {
      const { sessions, slots } = make4PeerSessions(79903);
      const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));
      const alpha = sessions.get("peer-alpha")!;

      // Inject Turn 2 ahead ACKs from bravo & delta while at Turn 1 -> hasMajorityAheadAck is true
      const fakeAheadHash = "1".repeat(64);
      const fakeAheadChain = "2".repeat(64);
      const fakeAheadSlots = "3".repeat(64);
      alpha.handleMessage("peer-bravo", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 5,
        peerId: "peer-bravo",
        stateHash: fakeAheadHash,
        chainHash: fakeAheadChain,
        slotsHash: fakeAheadSlots
      });
      alpha.handleMessage("peer-delta", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 5,
        peerId: "peer-delta",
        stateHash: fakeAheadHash,
        chainHash: fakeAheadChain,
        slotsHash: fakeAheadSlots
      });
      expect(alpha.hasMajorityAheadAck()).toBe(true);
      expect(alpha.getMajorityAheadTurn()).toBe(5);

      // Evicting peer-delta retains its aheadAckByPeer entry mid-turn (Pass 17 MAJOR #3/#4 split-vote recovery)
      // until resolveCurrentTurn commits the eviction into turnHashChain and prunes BOT peers from aheadAckByPeer.
      const vQueue: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const voter of ["peer-alpha", "peer-charlie"] as const) {
        for (const m of sessions.get(voter)!.voteBotTakeover("clan-dag").outbound) {
          vQueue.push({ from: voter, msg: m });
        }
      }
      pumpMesh(sessions, activePeers, vQueue);

      // Advance Turn 1 -> Turn 2 -> Turn 3 across remaining active humans (alpha, bravo, charlie)
      const activeABC = new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie"]);
      for (let t = 1; t <= 2; t++) {
        const q: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
        for (const p of activeABC) {
          for (const m of sessions.get(p)!.submitLocalTurn([], deterministicNonce(p, t)).outbound) {
            q.push({ from: p, msg: m });
          }
        }
        pumpMesh(sessions, activeABC, q);
        if (t === 1) {
          // Pass 28 MAJOR #1: delta (evictedAtTurn === 1 === turn - 1) remains eligible for rival-slotsHash forks during Turn 2
          expect(alpha.hasMajorityAheadAck()).toBe(true);
        }
        if (t === 2) {
          // Once Turn 3 is reached (evictedAtTurn === 1 < turn - 1), delta is pruned from aheadAckByPeer
          expect(alpha.hasMajorityAheadAck()).toBe(false);
        }
      }
      expect(alpha.getSnapshot().turn).toBe(3);

      // Turn 1 ACK at Turn 3 (< state.turn - 1) MUST fail with STALE_TURN
      const staleAckT1: StateHashAckMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 1,
        peerId: "peer-bravo",
        stateHash: alpha.getSnapshot().turnHashChain[0]!.stateHash,
        chainHash: alpha.getSnapshot().turnHashChain[0]!.chainHash,
        slotsHash: "0".repeat(64)
      };
      expect(alpha.handleMessage("peer-bravo", staleAckT1).violation?.code).toBe("STALE_TURN");

      // Mismatched Turn 3 ACK at Turn 3 MUST still fail with DESYNC_DETECTED
      expect(
        alpha.handleMessage("peer-bravo", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 3,
          peerId: "peer-bravo",
          stateHash: "f".repeat(64),
          chainHash: "f".repeat(64),
          slotsHash: "f".repeat(64)
        }).violation?.code
      ).toBe("DESYNC_DETECTED");
    }
  });

  it("Carbon Pass 9 NECESSARY #4: rejects SNAPSHOT_SYNC mutating state.factions metadata (isHuman/name/botPersonality) and plannerViewState never exposes HUMAN slots to TsBotPlanner", () => {
    // Part A: SNAPSHOT_SYNC with mutated state.factions[i].isHuman = false on a HUMAN slot is rejected
    {
      const { sessions } = make4PeerSessions(79904);
      const alpha = sessions.get("peer-alpha")!;
      const delta = sessions.get("peer-delta")!;

      const req = delta.requestReconnect().outbound[0]!;
      const genuineSnap = alpha
        .handleMessage("peer-delta", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      expect(genuineSnap).toBeDefined();

      // Mutate clan-dag (HUMAN slot) to isHuman: false with a recomputed valid genesis chainHash
      const mutatedState: GameState = {
        ...genuineSnap.state,
        factions: genuineSnap.state.factions.map((f) =>
          f.id === "clan-dag"
            ? { ...f, isHuman: false, botPersonality: BOT_PERSONALITIES[0]! }
            : f
        )
      };
      const mutatedGenesis = createGenesisHashChainEntry(mutatedState);
      const mutatedRes = delta.handleMessage("peer-alpha", {
        ...genuineSnap,
        state: mutatedState,
        turnHashChain: [mutatedGenesis]
      });
      expect(mutatedRes.violation?.code).toBe("INVALID_SNAPSHOT");
      expect(mutatedRes.snapshotApplied).toBeUndefined();

      // Also reject mutated faction name even when isHuman is unchanged
      const renamedState: GameState = {
        ...genuineSnap.state,
        factions: genuineSnap.state.factions.map((f) =>
          f.id === "clan-dag" ? { ...f, name: "Mutated Clan" } : f
        )
      };
      const renamedGenesis = createGenesisHashChainEntry(renamedState);
      const renamedRes = delta.handleMessage("peer-alpha", {
        ...genuineSnap,
        state: renamedState,
        turnHashChain: [renamedGenesis]
      });
      expect(renamedRes.violation?.code).toBe("INVALID_SNAPSHOT");
    }

    // Part B: resolveCurrentTurn explicitly maps EVERY faction in plannerViewState from this.slots so TsBotPlanner never runs on HUMAN slots
    {
      const { slots, initialState, hexMap } = make4PeerSessions(79905);
      // Evict clan-dag to BOT so planner executes on Turn 1 resolution
      const slotsWithOneBot: PeerSlot[] = slots.map((s) =>
        s.factionId === "clan-dag"
          ? {
              ...s,
              controller: "BOT",
              peerId: null,
              connectionState: "DISCONNECTED",
              botPersonality: BOT_PERSONALITIES[s.slot % BOT_PERSONALITIES.length]!
            }
          : s
      );

      let observedPlannerFactions: GameState["factions"] | null = null;
      const spyPlanner: IBotPlanner = {
        backend: "ts",
        planFactionTurn() {
          return [];
        },
        planAllBotsTurn(viewState) {
          observedPlannerFactions = viewState.factions;
          return [];
        }
      };

      const alpha = new P2PTurnSyncSession({
        roomId: ROOM_ID,
        localPeerId: "peer-alpha",
        mapDefinition: TWIN_FJORDS_MAP,
        hexMap,
        slots: slotsWithOneBot,
        initialState,
        planner: spyPlanner
      });

      // Even if internal state.factions had a corrupted isHuman: false on an active HUMAN slot, plannerViewState must override it to isHuman: true, botPersonality: null
      const alphaInternal = alpha as unknown as { state: GameState };
      alphaInternal.state = {
        ...alphaInternal.state,
        factions: alphaInternal.state.factions.map((f) =>
          f.id === "clan-bjorn"
            ? { ...f, isHuman: false, botPersonality: BOT_PERSONALITIES[1]! }
            : f
        )
      };

      const bNonce = deterministicNonce("peer-bravo", 1);
      const cNonce = deterministicNonce("peer-charlie", 1);
      const bCommitHash = computeTurnCommitHash(ROOM_ID, 1, "peer-bravo", "clan-bjorn", [], bNonce);
      const cCommitHash = computeTurnCommitHash(ROOM_ID, 1, "peer-charlie", "clan-cormac", [], cNonce);

      alpha.submitLocalTurn([], deterministicNonce("peer-alpha", 1));
      alpha.handleMessage("peer-bravo", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_COMMIT",
        turn: 1,
        peerId: "peer-bravo",
        factionId: "clan-bjorn",
        commitHash: bCommitHash
      });
      alpha.handleMessage("peer-charlie", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_COMMIT",
        turn: 1,
        peerId: "peer-charlie",
        factionId: "clan-cormac",
        commitHash: cCommitHash
      });
      alpha.handleMessage("peer-bravo", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-bravo",
        factionId: "clan-bjorn",
        commands: [],
        nonce: bNonce
      });
      const resolved = alpha.handleMessage("peer-charlie", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-charlie",
        factionId: "clan-cormac",
        commands: [],
        nonce: cNonce
      });
      expect(resolved.turnResolved).toBeDefined();
      expect(observedPlannerFactions).not.toBeNull();
      for (const f of observedPlannerFactions!) {
        const slot = slotsWithOneBot.find((s) => s.factionId === f.id)!;
        if (slot.controller === "HUMAN") {
          expect(f.isHuman).toBe(true);
          expect(f.botPersonality).toBeNull();
        } else {
          expect(f.isHuman).toBe(false);
          expect(f.botPersonality).toBe(slot.botPersonality);
        }
      }
    }
  });

  it("Carbon Pass 9 NECESSARY #5: unauthorized SNAPSHOT_SYNC fails in O(1) before heavy validation, and lastSupersededReconnectFromTurn clears on next resolved turn", () => {
    const { sessions, slots } = make4PeerSessions(79906);
    const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));
    const alpha = sessions.get("peer-alpha")!;
    const delta = sessions.get("peer-delta")!;

    // 1. While awaiting reconnect from peer-alpha, unauthorized peer-bravo sends a SNAPSHOT_SYNC with invalid GameState + broken mapDefinition + bad chain.
    // O(1) coordinator authorization MUST fire BEFORE isValidGameState / parseMapJson / computeStateHash / verifyTurnHashChain!
    const reqT1 = delta.requestReconnect().outbound[0]!;
    const genuineSnapT1 = alpha
      .handleMessage("peer-delta", reqT1)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(genuineSnapT1).toBeDefined();

    const heavyBogusUnauthorized = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "SNAPSHOT_SYNC",
      fromCoordinatorId: "peer-bravo",
      targetPeerId: "peer-delta",
      state: { turn: 2, mapId: "wrong-map", seed: 0 },
      mapDefinition: { broken: true },
      slots: genuineSnapT1.slots,
      turnHashChain: [{}],
      pendingBotTakeoverVotes: {}
    };
    const unauthRes = delta.handleMessage("peer-bravo", heavyBogusUnauthorized);
    expect(unauthRes.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(unauthRes.violation?.detail).toContain("not the elected Coordinator");

    // 2. Fast-advance Turn 1 -> Turn 2 so delta enters superseded-reconnect state (lastSupersededReconnectFromTurn = 1)
    const q1: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const slot of slots) {
      for (const m of sessions
        .get(slot.peerId!)!
        .submitLocalTurn([], deterministicNonce(slot.peerId!, 1)).outbound) {
        q1.push({ from: slot.peerId!, msg: m });
      }
    }
    pumpMesh(sessions, activePeers, q1);
    expect(delta.getSnapshot().turn).toBe(2);

    // Non-coordinator during superseded grace fails in O(1) with unsolicited rejection before heavy validation and does NOT consume grace
    const supersededUnauthRes = delta.handleMessage("peer-bravo", {
      ...heavyBogusUnauthorized,
      state: { turn: 1, mapId: "wrong-map", seed: 0 }
    });
    expect(supersededUnauthRes.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(supersededUnauthRes.violation?.detail).toContain("Unsolicited SNAPSHOT_SYNC");

    // 3. Advance Turn 2 -> Turn 3 without calling requestReconnect() -> clears lastSupersededReconnectFromTurn!
    const q2: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const slot of slots) {
      for (const m of sessions
        .get(slot.peerId!)!
        .submitLocalTurn([], deterministicNonce(slot.peerId!, 2)).outbound) {
        q2.push({ from: slot.peerId!, msg: m });
      }
    }
    pumpMesh(sessions, activePeers, q2);
    expect(delta.getSnapshot().turn).toBe(3);

    // Genuine Turn 1 snapshot from peer-alpha is now rejected as unsolicited in O(1)
    const expiredGraceRes = delta.handleMessage("peer-alpha", genuineSnapT1);
    expect(expiredGraceRes.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(expiredGraceRes.violation?.detail).toContain("Unsolicited SNAPSHOT_SYNC");
  });

  it("Carbon Pass 9 MINOR #2: isValidPeerSlot rejects BOT slot with botPersonality: null in both SNAPSHOT_SYNC and session constructor", () => {
    const { sessions, slots, initialState, hexMap } = make4PeerSessions(79907);
    const alpha = sessions.get("peer-alpha")!;
    const delta = sessions.get("peer-delta")!;

    const req = delta.requestReconnect().outbound[0]!;
    const genuineSnap = alpha
      .handleMessage("peer-delta", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(genuineSnap).toBeDefined();

    // Evicted BOT slot with botPersonality: null -> rejected by validateWireMessage and constructor
    const nullPersonalityEvictedBotSlots: PeerSlot[] = slots.map((s) =>
      s.factionId === "clan-cormac"
        ? {
            ...s,
            controller: "BOT",
            peerId: null,
            connectionState: "DISCONNECTED",
            botPersonality: null
          }
        : s
    );
    expect(
      validateWireMessage({
        ...genuineSnap,
        slots: nullPersonalityEvictedBotSlots
      })
    ).toBeNull();
    expect(
      delta.handleMessage("peer-alpha", {
        ...genuineSnap,
        slots: nullPersonalityEvictedBotSlots
      }).violation?.code
    ).toBe("INVALID_MESSAGE");

    expect(
      () =>
        new P2PTurnSyncSession({
          roomId: ROOM_ID,
          localPeerId: "peer-alpha",
          mapDefinition: TWIN_FJORDS_MAP,
          hexMap,
          slots: nullPersonalityEvictedBotSlots,
          initialState
        })
    ).toThrow();

    // Original BOT slot (originalPeerId: null) with botPersonality: null -> also rejected
    const nullPersonalityOriginalBotSlots: PeerSlot[] = slots.map((s) =>
      s.factionId === "clan-cormac"
        ? {
            ...s,
            controller: "BOT",
            peerId: null,
            originalPeerId: null,
            connectionState: "DISCONNECTED",
            botPersonality: null
          }
        : s
    );
    expect(
      validateWireMessage({
        ...genuineSnap,
        slots: nullPersonalityOriginalBotSlots
      })
    ).toBeNull();
  });

  it("Carbon Pass 9 MINOR #3: same-turn DESYNCED recovery does NOT re-commit diverged prevLocalPendingReveal or re-gossip diverged reveals", () => {
    const { sessions, slots, initialState, hexMap } = make4PeerSessions(79908);
    const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));

    // Resolve Turn 1 -> Turn 2 cleanly across all 4 canonical sessions
    const q1: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const slot of slots) {
      for (const m of sessions
        .get(slot.peerId!)!
        .submitLocalTurn([], deterministicNonce(slot.peerId!, 1)).outbound) {
        q1.push({ from: slot.peerId!, msg: m });
      }
    }
    pumpMesh(sessions, activePeers, q1);
    const alpha = sessions.get("peer-alpha")!;
    const alphaT2 = alpha.getSnapshot();
    expect(alphaT2.turn).toBe(2);

    // Construct a diverged peer-delta session at Turn 2 (same genesis, diverged Turn 2 state)
    const genesisEntry = createGenesisHashChainEntry(initialState);
    const divergedT2State: GameState = {
      ...alphaT2.state,
      factions: alphaT2.state.factions.map((f) =>
        f.id === "clan-dag" ? { ...f, renown: f.renown + 777 } : f
      )
    };
    const divergedT2Entry = appendTurnHashChainEntry(
      [genesisEntry],
      divergedT2State,
      "9".repeat(64)
    );
    const divergedDelta = new P2PTurnSyncSession({
      roomId: ROOM_ID,
      localPeerId: "peer-delta",
      mapDefinition: TWIN_FJORDS_MAP,
      hexMap,
      slots,
      initialState: divergedT2State,
      turnHashChain: [genesisEntry, divergedT2Entry]
    });

    // Diverged delta submits a Turn 2 command locally BEFORE discovering desync!
    const divergedSubmit = divergedDelta.submitLocalTurn(
      [{ type: "RECORD_DEED", factionId: "clan-dag", renownDelta: 5 }],
      deterministicNonce("peer-delta-diverged", 2)
    );
    expect(divergedSubmit.violation).toBeUndefined();
    expect(divergedDelta.getSnapshot().committedFactions).toContain("clan-dag");

    // Now alpha's genuine Turn 2 STATE_HASH_ACK arrives -> divergedDelta enters DESYNCED at Turn 2
    const desyncRes = divergedDelta.handleMessage("peer-alpha", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-alpha",
      stateHash: alphaT2.stateHash,
      chainHash: alphaT2.turnHashChain[1]!.chainHash,
      slotsHash: computeSlotsHash(alphaT2.slots)
    });
    expect(desyncRes.violation?.code).toBe("DESYNC_DETECTED");
    expect(divergedDelta.getSnapshot().phase).toBe("DESYNCED");

    // Diverged delta requests reconnect and receives canonical Turn 2 SNAPSHOT_SYNC from alpha (with bravo attesting Turn 2 majority!)
    const req = divergedDelta.requestReconnect().outbound[0]!;
    const bravoResp = sessions.get("peer-bravo")!.handleMessage("peer-delta", req);
    const bravoAck = bravoResp.outbound.find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    expect(divergedDelta.handleMessage("peer-bravo", bravoAck).violation).toBeUndefined();
    const canonicalSnapT2 = alpha
      .handleMessage("peer-delta", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(canonicalSnapT2).toBeDefined();
    expect(canonicalSnapT2.state.turn).toBe(2);

    const recoverRes = divergedDelta.handleMessage("peer-alpha", canonicalSnapT2);
    expect(recoverRes.violation).toBeUndefined();
    expect(recoverRes.snapshotApplied).toBe(true);
    expect(divergedDelta.getSnapshot().phase).toBe("PLANNING");
    expect(divergedDelta.getSnapshot().stateHash).toBe(alphaT2.stateHash);

    // Pass 17 MAJOR #1: preserves prevLocalPendingReveal and re-emits TURN_COMMIT (avoiding CONFLICTING_COMMIT deadlocks)
    // while NOT prematurely emitting TURN_REVEAL before all humans commit!
    expect(divergedDelta.getSnapshot().committedFactions).toContain("clan-dag");
    expect(recoverRes.outbound.some((m) => m.type === "TURN_COMMIT")).toBe(true);
    expect(recoverRes.outbound.some((m) => m.type === "TURN_REVEAL")).toBe(false);
    expect(recoverRes.outbound.some((m) => m.type === "STATE_HASH_ACK")).toBe(true);
  });

  it("Carbon Pass 10 MAJOR #1: majority attestation takes precedence over stale expectedCoordinator (blocks partitioned A's stale Turn 1 and forged Turn 2 snapshots without clearing reconnect/aheadAck state)", () => {
    const { sessions, slots, initialState, hexMap } = make4PeerSessions(79910);
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // Evict alpha on Turn 1 on {bravo, delta} and resolve Turn 1 -> Turn 2 while charlie & alpha stay at Turn 1
    const bCommit = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0]!;
    const cCommit = charlie.submitLocalTurn([], deterministicNonce("peer-charlie", 1)).outbound[0]!;
    const dCommit = delta.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0]!;
    bravo.handleMessage("peer-charlie", cCommit);
    bravo.handleMessage("peer-delta", dCommit);
    delta.handleMessage("peer-bravo", bCommit);
    delta.handleMessage("peer-charlie", cCommit);
    const bVote = bravo.voteBotTakeover("clan-alf").outbound[0]!;
    const dVote = delta.voteBotTakeover("clan-alf").outbound[0]!;
    const bAfterV = bravo.handleMessage("peer-delta", dVote);
    const dAfterV = delta.handleMessage("peer-bravo", bVote);
    const cReveal: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 1,
      peerId: "peer-charlie",
      factionId: "clan-cormac",
      commands: [],
      nonce: deterministicNonce("peer-charlie", 1)
    };
    pumpMesh(sessions, new Set<PeerId>(["peer-bravo", "peer-delta"]), [
      ...bAfterV.outbound.map((msg) => ({ from: "peer-bravo" as PeerId, msg })),
      ...dAfterV.outbound.map((msg) => ({ from: "peer-delta" as PeerId, msg })),
      { from: "peer-charlie", msg: cReveal }
    ]);
    expect(bravo.getSnapshot().turn).toBe(2);
    expect(delta.getSnapshot().turn).toBe(2);
    expect(alpha.getSnapshot().turn).toBe(1);
    expect(charlie.getSnapshot().turn).toBe(1);
    expect(charlie.getSnapshot().coordinatorPeerId).toBe("peer-alpha");

    // {bravo, delta} attest Turn 2 to charlie
    const bSnap = bravo.getSnapshot();
    const t2ChainHash = bSnap.turnHashChain[bSnap.turnHashChain.length - 1]!.chainHash;
    const bSlotsHash = computeSlotsHash(bSnap.slots);
    expect(
      charlie.handleMessage("peer-bravo", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: "peer-bravo",
        stateHash: bSnap.stateHash,
        chainHash: t2ChainHash,
        slotsHash: bSlotsHash
      }).violation
    ).toBeUndefined();
    expect(
      charlie.handleMessage("peer-delta", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: "peer-delta",
        stateHash: bSnap.stateHash,
        chainHash: t2ChainHash,
        slotsHash: bSlotsHash
      }).violation
    ).toBeUndefined();
    expect(charlie.hasMajorityAheadAck()).toBe(true);
    expect(charlie.getMajorityAheadTurn()).toBe(2);

    // Charlie requests reconnect while stale peer-alpha is still CONNECTED HUMAN in charlie's slots
    const req = charlie.requestReconnect().outbound[0]!;

    // 1. Partitioned alpha sends its stale Turn 1 SNAPSHOT_SYNC -> MUST be rejected without clearing awaitingReconnectSync or aheadAckByPeer
    const staleAlphaSnapT1 = alpha
      .handleMessage("peer-charlie", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(staleAlphaSnapT1).toBeDefined();
    expect(staleAlphaSnapT1.state.turn).toBe(1);

    const staleRes = charlie.handleMessage("peer-alpha", staleAlphaSnapT1);
    expect(staleRes.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(staleRes.snapshotApplied).toBeUndefined();
    expect(charlie.getSnapshot().turn).toBe(1);
    expect(charlie.hasMajorityAheadAck()).toBe(true);

    // 2. Partitioned alpha sends a forged Turn 2 SNAPSHOT_SYNC (different stateHash/chainHash from {B, D}) -> MUST be rejected without clearing reconnect state
    const forgedStateT2 = applyTurnBatch(
      initialState,
      {
        turn: 1,
        commands: [{ type: "RECORD_DEED", factionId: "clan-alf", renownDelta: 5 }]
      },
      hexMap
    ).state;
    const genesisEntry = createGenesisHashChainEntry(initialState);
    const forgedT2Entry = appendTurnHashChainEntry([genesisEntry], forgedStateT2, "a".repeat(64));
    const forgedAlphaSnapT2: SnapshotSyncMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "SNAPSHOT_SYNC",
      fromCoordinatorId: "peer-alpha",
      targetPeerId: "peer-charlie",
      state: forgedStateT2,
      mapDefinition: TWIN_FJORDS_MAP,
      slots,
      turnHashChain: [genesisEntry, forgedT2Entry],
      pendingBotTakeoverVotes: {}
    };
    const forgedRes = charlie.handleMessage("peer-alpha", forgedAlphaSnapT2);
    expect(forgedRes.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(forgedRes.snapshotApplied).toBeUndefined();
    expect(charlie.getSnapshot().turn).toBe(1);
    expect(charlie.hasMajorityAheadAck()).toBe(true);

    // 3. Honest bravo's Turn 2 SNAPSHOT_SYNC still succeeds because awaitingReconnectSync & aheadAckByPeer were preserved!
    const honestBravoSnapT2 = bravo
      .handleMessage("peer-charlie", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(honestBravoSnapT2).toBeDefined();
    const honestRes = charlie.handleMessage("peer-bravo", honestBravoSnapT2);
    expect(honestRes.violation).toBeUndefined();
    expect(honestRes.snapshotApplied).toBe(true);
    expect(charlie.getSnapshot().turn).toBe(2);
    expect(charlie.getSnapshot().stateHash).toBe(bSnap.stateHash);
    expect(charlie.getSnapshot().slots.find((s) => s.factionId === "clan-alf")?.controller).toBe(
      "BOT"
    );
  });

  it("Carbon Pass 10 MAJOR #2: getCurrentTurnMessages() and non-coordinator handleReconnectRequest emit current-turn STATE_HASH_ACK at Turn >= 2", () => {
    const { sessions } = make4PeerSessions(79911);
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // At Turn 1, getCurrentTurnMessages() emits STATE_HASH_ACK (Pass 12 MAJOR #2)
    expect(bravo.getCurrentTurnMessages().some((m) => m.type === "STATE_HASH_ACK")).toBe(true);

    // Evict alpha on {bravo, delta} and advance them to Turn 2 PLANNING (nobody submits Turn 2 yet)
    const bCommit = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0]!;
    const cCommit = charlie.submitLocalTurn([], deterministicNonce("peer-charlie", 1)).outbound[0]!;
    const dCommit = delta.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0]!;
    bravo.handleMessage("peer-charlie", cCommit);
    bravo.handleMessage("peer-delta", dCommit);
    delta.handleMessage("peer-bravo", bCommit);
    delta.handleMessage("peer-charlie", cCommit);
    const bVote = bravo.voteBotTakeover("clan-alf").outbound[0]!;
    const dVote = delta.voteBotTakeover("clan-alf").outbound[0]!;
    const bAfterV = bravo.handleMessage("peer-delta", dVote);
    const dAfterV = delta.handleMessage("peer-bravo", bVote);
    const cReveal: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 1,
      peerId: "peer-charlie",
      factionId: "clan-cormac",
      commands: [],
      nonce: deterministicNonce("peer-charlie", 1)
    };
    pumpMesh(sessions, new Set<PeerId>(["peer-bravo", "peer-delta"]), [
      ...bAfterV.outbound.map((msg) => ({ from: "peer-bravo" as PeerId, msg })),
      ...dAfterV.outbound.map((msg) => ({ from: "peer-delta" as PeerId, msg })),
      { from: "peer-charlie", msg: cReveal }
    ]);
    expect(bravo.getSnapshot().turn).toBe(2);
    expect(delta.getSnapshot().turn).toBe(2);
    expect(bravo.getSnapshot().phase).toBe("PLANNING");
    expect(delta.getSnapshot().phase).toBe("PLANNING");

    const bSnap = bravo.getSnapshot();
    const t2ChainHash = bSnap.turnHashChain[bSnap.turnHashChain.length - 1]!.chainHash;

    // 1. getCurrentTurnMessages() at Turn >= 2 includes current-turn STATE_HASH_ACK even in idle PLANNING
    const bravoCurrentAck = bravo
      .getCurrentTurnMessages()
      .find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK");
    const deltaCurrentAck = delta
      .getCurrentTurnMessages()
      .find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK");
    expect(bravoCurrentAck).toEqual({
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-bravo",
      stateHash: bSnap.stateHash,
      chainHash: t2ChainHash,
      slotsHash: computeSlotsHash(bSnap.slots)
    });
    expect(deltaCurrentAck).toEqual({
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-delta",
      stateHash: bSnap.stateHash,
      chainHash: t2ChainHash,
      slotsHash: computeSlotsHash(bSnap.slots)
    });

    // 2. Reconnecting charlie sends RECONNECT_REQUEST while {B, D} wait in Turn 2 PLANNING
    const req = charlie.requestReconnect().outbound[0]!;
    // Under Pass 25 MAJOR #4 (f+1 responders), both bravo & delta emit STATE_HASH_ACK(2) + SNAPSHOT_SYNC(2)
    const deltaResp = delta.handleMessage("peer-charlie", req);
    expect(deltaResp.violation).toBeUndefined();
    const deltaReqAck = deltaResp.outbound.find(
      (m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK"
    );
    expect(deltaReqAck).toEqual(deltaCurrentAck);

    // Coordinator bravo emits STATE_HASH_ACK(2) and SNAPSHOT_SYNC(2)
    const bravoResp = bravo.handleMessage("peer-charlie", req);
    expect(bravoResp.violation).toBeUndefined();
    expect(bravoResp.outbound.some((m) => m.type === "STATE_HASH_ACK")).toBe(true);
    expect(bravoResp.outbound.some((m) => m.type === "SNAPSHOT_SYNC")).toBe(true);

    // Delivering delta's ACK then bravo's response lets charlie collect majority attestation and sync to Turn 2 automatically
    expect(charlie.handleMessage("peer-delta", deltaReqAck!).violation).toBeUndefined();
    let applied = false;
    for (const m of bravoResp.outbound) {
      const r = charlie.handleMessage("peer-bravo", m);
      expect(r.violation).toBeUndefined();
      if (r.snapshotApplied) applied = true;
    }
    expect(applied).toBe(true);
    expect(charlie.getSnapshot().turn).toBe(2);
    expect(charlie.getSnapshot().stateHash).toBe(bSnap.stateHash);
  });

  it("Carbon Pass 10 NECESSARY #1: connected attestor failover migrates majority coordinator B -> D mid-resync, and 6-player room accepts B's snapshot when {C, D, E} attested before B's ACK", () => {
    // Part A: Majority coordinator B disconnects mid-resync -> coordinatorPeerId immediately migrates to connected D
    {
      const { sessions } = make4PeerSessions(79912);
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;
      const delta = sessions.get("peer-delta")!;

      const bCommit = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0]!;
      const cCommit = charlie.submitLocalTurn([], deterministicNonce("peer-charlie", 1)).outbound[0]!;
      const dCommit = delta.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0]!;
      bravo.handleMessage("peer-charlie", cCommit);
      bravo.handleMessage("peer-delta", dCommit);
      delta.handleMessage("peer-bravo", bCommit);
      delta.handleMessage("peer-charlie", cCommit);
      const bVote = bravo.voteBotTakeover("clan-alf").outbound[0]!;
      const dVote = delta.voteBotTakeover("clan-alf").outbound[0]!;
      const bAfterV = bravo.handleMessage("peer-delta", dVote);
      const dAfterV = delta.handleMessage("peer-bravo", bVote);
      const cReveal: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-charlie",
        factionId: "clan-cormac",
        commands: [],
        nonce: deterministicNonce("peer-charlie", 1)
      };
      pumpMesh(sessions, new Set<PeerId>(["peer-bravo", "peer-delta"]), [
        ...bAfterV.outbound.map((msg) => ({ from: "peer-bravo" as PeerId, msg })),
        ...dAfterV.outbound.map((msg) => ({ from: "peer-delta" as PeerId, msg })),
        { from: "peer-charlie", msg: cReveal }
      ]);

      const dSnap = delta.getSnapshot();
      const t2ChainHash = dSnap.turnHashChain[dSnap.turnHashChain.length - 1]!.chainHash;
      const dSlotsHash = computeSlotsHash(dSnap.slots);
      charlie.handleMessage("peer-bravo", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: "peer-bravo",
        stateHash: dSnap.stateHash,
        chainHash: t2ChainHash,
        slotsHash: dSlotsHash
      });
      charlie.handleMessage("peer-delta", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: "peer-delta",
        stateHash: dSnap.stateHash,
        chainHash: t2ChainHash,
        slotsHash: dSlotsHash
      });
      expect(charlie.getMajorityAheadAttestation()?.coordinatorPeerId).toBe("peer-bravo");

      // Bravo disconnects mid-resync on charlie & delta -> majority coordinator migrates immediately to connected peer-delta!
      charlie.handlePeerDisconnected("peer-bravo");
      delta.handlePeerDisconnected("peer-bravo");
      expect(charlie.getMajorityAheadAttestation()?.coordinatorPeerId).toBe("peer-delta");

      const req = charlie.requestReconnect().outbound[0]!;
      const deltaSnapT2 = delta
        .handleMessage("peer-charlie", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      expect(deltaSnapT2).toBeDefined();
      expect(deltaSnapT2.fromCoordinatorId).toBe("peer-delta");

      const res = charlie.handleMessage("peer-delta", deltaSnapT2);
      expect(res.violation).toBeUndefined();
      expect(res.snapshotApplied).toBe(true);
      expect(charlie.getSnapshot().turn).toBe(2);
      expect(charlie.getSnapshot().stateHash).toBe(dSnap.stateHash);
    }

    // Part B: 6-player room where {C, D, E} attest Turn 2 before B's ACK arrives -> local peer still accepts B's matching Turn 2 snapshot
    {
      const sixSlots: PeerSlot[] = [
        { slot: 0, factionId: "clan-a", factionName: "Clan A", controller: "HUMAN", peerId: "peer-a", originalPeerId: "peer-a", connectionState: "CONNECTED", botPersonality: null },
        { slot: 1, factionId: "clan-b", factionName: "Clan B", controller: "HUMAN", peerId: "peer-b", originalPeerId: "peer-b", connectionState: "CONNECTED", botPersonality: null },
        { slot: 2, factionId: "clan-c", factionName: "Clan C", controller: "HUMAN", peerId: "peer-c", originalPeerId: "peer-c", connectionState: "CONNECTED", botPersonality: null },
        { slot: 3, factionId: "clan-d", factionName: "Clan D", controller: "HUMAN", peerId: "peer-d", originalPeerId: "peer-d", connectionState: "CONNECTED", botPersonality: null },
        { slot: 4, factionId: "clan-e", factionName: "Clan E", controller: "HUMAN", peerId: "peer-e", originalPeerId: "peer-e", connectionState: "CONNECTED", botPersonality: null },
        { slot: 5, factionId: "clan-f", factionName: "Clan F", controller: "HUMAN", peerId: "peer-f", originalPeerId: "peer-f", connectionState: "CONNECTED", botPersonality: null }
      ];
      const hexMap6 = HexMap.fromDefinition(NORTH_SEA_RIM_MAP);
      const initialState6 = createInitialState(
        {
          seed: 79913,
          mapId: NORTH_SEA_RIM_MAP.id,
          factions: sixSlots.map((s) => ({
            id: s.factionId,
            name: s.factionName,
            isHuman: true
          }))
        },
        hexMap6
      );
      const sessions6 = new Map<PeerId, P2PTurnSyncSession>();
      for (const s of sixSlots) {
        sessions6.set(
          s.peerId!,
          new P2PTurnSyncSession({
            roomId: ROOM_ID,
            localPeerId: s.peerId!,
            mapDefinition: NORTH_SEA_RIM_MAP,
            hexMap: hexMap6,
            slots: sixSlots,
            initialState: initialState6
          })
        );
      }

      // Evict peer-a on {peer-b, peer-c, peer-d, peer-e} (3 votes > floor(5/2)=2) and advance {B, C, D, E} to Turn 2 while peer-f stays at Turn 1
      const bcde = new Set<PeerId>(["peer-b", "peer-c", "peer-d", "peer-e"]);
      const initQ: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const pid of ["peer-b", "peer-c", "peer-d"] as const) {
        for (const m of sessions6.get(pid)!.voteBotTakeover("clan-a").outbound) {
          initQ.push({ from: pid, msg: m });
        }
      }
      const fCommit = sessions6.get("peer-f")!.submitLocalTurn([], deterministicNonce("peer-f", 1)).outbound[0]!;
      const fReveal: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-f",
        factionId: "clan-f",
        commands: [],
        nonce: deterministicNonce("peer-f", 1)
      };
      for (const pid of bcde) {
        for (const m of sessions6.get(pid)!.submitLocalTurn([], deterministicNonce(pid, 1)).outbound) {
          initQ.push({ from: pid, msg: m });
        }
      }
      initQ.push({ from: "peer-f", msg: fCommit }, { from: "peer-f", msg: fReveal });
      pumpMesh(sessions6, bcde, initQ);

      const peerB = sessions6.get("peer-b")!;
      const peerF = sessions6.get("peer-f")!;
      expect(peerB.getSnapshot().turn).toBe(2);
      expect(peerF.getSnapshot().turn).toBe(1);

      const bSnap6 = peerB.getSnapshot();
      const t2ChainHash6 = bSnap6.turnHashChain[bSnap6.turnHashChain.length - 1]!.chainHash;

      // {C, D, E} attest Turn 2 (3/5 remote humans = strict majority) BEFORE B's ACK arrives at peer-f
      const bSlotsHash6 = computeSlotsHash(bSnap6.slots);
      for (const attestor of ["peer-c", "peer-d", "peer-e"] as const) {
        expect(
          peerF.handleMessage(attestor, {
            protocolVersion: MP_PROTOCOL_VERSION,
            roomId: ROOM_ID,
            type: "STATE_HASH_ACK",
            turn: 2,
            peerId: attestor,
            stateHash: bSnap6.stateHash,
            chainHash: t2ChainHash6,
            slotsHash: bSlotsHash6
          }).violation
        ).toBeUndefined();
      }
      expect(peerF.getMajorityAheadAttestation()?.coordinatorPeerId).toBe("peer-c");

      // peer-f requests reconnect; peer-b (elected coordinator in Turn 2 slots) sends ONLY its matching SNAPSHOT_SYNC(2)
      const req6 = peerF.requestReconnect().outbound[0]!;
      const peerBSnapT2 = peerB
        .handleMessage("peer-f", req6)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      expect(peerBSnapT2).toBeDefined();
      expect(peerBSnapT2.fromCoordinatorId).toBe("peer-b");

      const res6 = peerF.handleMessage("peer-b", peerBSnapT2);
      expect(res6.violation).toBeUndefined();
      expect(res6.snapshotApplied).toBe(true);
      expect(peerF.getSnapshot().turn).toBe(2);
      expect(peerF.getSnapshot().stateHash).toBe(bSnap6.stateHash);
    }
  });

  it("Carbon Pass 10 NECESSARY #2: DESYNCED same-turn recovery preserves localPendingReveal when incomingCommits already locked localFactionId and completes REVEALING cleanly", () => {
    const { sessions, slots } = make4PeerSessions(79914);
    const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // Advance Turn 1 -> Turn 2 cleanly across all 4 peers
    const q1: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const slot of slots) {
      for (const m of sessions
        .get(slot.peerId!)!
        .submitLocalTurn([], deterministicNonce(slot.peerId!, 1)).outbound) {
        q1.push({ from: slot.peerId!, msg: m });
      }
    }
    pumpMesh(sessions, activePeers, q1);
    expect(alpha.getSnapshot().turn).toBe(2);
    expect(delta.getSnapshot().turn).toBe(2);

    // On Turn 2, all 4 peers commit locally; alpha/bravo/charlie receive all 4 commits (including delta's) and exchange their 3 reveals
    const deltaCmds: GameCommand[] = [{ type: "RECORD_DEED", factionId: "clan-dag", renownDelta: 5 }];
    const deltaCommitStep = delta.submitLocalTurn(deltaCmds, deterministicNonce("peer-delta", 2));
    expect(deltaCommitStep.violation).toBeUndefined();
    const deltaCommitMsg = deltaCommitStep.outbound[0] as TurnCommitMessage;

    const abcQueue: Array<{ from: PeerId; msg: P2PWireMessage }> = [
      { from: "peer-delta", msg: deltaCommitMsg }
    ];
    for (const pid of ["peer-alpha", "peer-bravo", "peer-charlie"] as const) {
      const step = sessions.get(pid)!.submitLocalTurn([], deterministicNonce(pid, 2));
      expect(step.violation).toBeUndefined();
      for (const m of step.outbound) abcQueue.push({ from: pid, msg: m });
    }
    pumpMesh(sessions, new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie"]), abcQueue);
    expect(alpha.getSnapshot().phase).toBe("REVEALING");
    expect(alpha.getSnapshot().committedFactions).toContain("clan-dag");
    expect(alpha.getSnapshot().revealedFactions).not.toContain("clan-dag");

    // Before receiving commits/reveals, delta enters DESYNCED at Turn 2 (e.g. conflicting Turn 2 STATE_HASH_ACK)
    const desyncStep = delta.handleMessage("peer-bravo", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-bravo",
      stateHash: "f".repeat(64),
      chainHash: "e".repeat(64),
      slotsHash: "d".repeat(64)
    });
    expect(desyncStep.violation?.code).toBe("DESYNC_DETECTED");
    expect(delta.getSnapshot().phase).toBe("DESYNCED");

    // Delta requests reconnect and receives canonical Turn 2 SNAPSHOT_SYNC from alpha + DTLS current-turn messages from bravo & charlie
    const req = delta.requestReconnect().outbound[0]!;
    const canonicalSnapT2 = alpha
      .handleMessage("peer-delta", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    const bravoRespT2 = bravo.handleMessage("peer-delta", req);
    const charlieRespT2 = charlie.handleMessage("peer-delta", req);
    expect(canonicalSnapT2).toBeDefined();
    expect(canonicalSnapT2.pendingCommits?.["clan-dag"]).toBe(deltaCommitMsg.commitHash);

    const recoverRes = delta.handleMessage("peer-alpha", canonicalSnapT2);
    expect(recoverRes.violation).toBeUndefined();
    expect(recoverRes.snapshotApplied).toBe(true);

    const deltaOutboundT2: P2PWireMessage[] = [...recoverRes.outbound];
    for (const m of bravoRespT2.outbound) {
      const r = delta.handleMessage("peer-bravo", m);
      expect(r.violation).toBeUndefined();
      deltaOutboundT2.push(...r.outbound);
    }
    for (const m of charlieRespT2.outbound) {
      const r = delta.handleMessage("peer-charlie", m);
      expect(r.violation).toBeUndefined();
      deltaOutboundT2.push(...r.outbound);
    }

    // Delta preserved localPendingReveal, emitted its TURN_REVEAL, and resolved Turn 2 -> Turn 3 cleanly!
    const deltaRevealOut = deltaOutboundT2.find(
      (m): m is TurnRevealMessage => m.type === "TURN_REVEAL" && m.factionId === "clan-dag"
    );
    expect(deltaRevealOut).toBeDefined();
    expect(delta.getSnapshot().turn).toBe(3);

    // Deliver delta's outbound to alpha/bravo/charlie -> all 4 peers reach Turn 3 with identical stateHash
    pumpMesh(
      sessions,
      activePeers,
      deltaOutboundT2.map((msg) => ({ from: "peer-delta" as PeerId, msg }))
    );
    const expectedHashT3 = alpha.getSnapshot().stateHash;
    for (const pid of activePeers) {
      const snap = sessions.get(pid)!.getSnapshot();
      expect(snap.turn).toBe(3);
      expect(snap.phase).toBe("PLANNING");
      expect(snap.stateHash).toBe(expectedHashT3);
    }
  });

  it("Carbon Pass 10 NECESSARY #4: multi-turn bounded aheadAckByPeer preserves Turn T majority when D sends T+1 ACK, and handleSnapshotSync(T) preserves T+1 ACKs", () => {
    const { sessions } = make4PeerSessions(79915);
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // Evict alpha on Turn 1 and advance {B, D} from Turn 1 -> Turn 2 while charlie stays at Turn 1
    const bCommit1 = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0]!;
    const cCommit1 = charlie.submitLocalTurn([], deterministicNonce("peer-charlie", 1)).outbound[0]!;
    const dCommit1 = delta.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0]!;
    bravo.handleMessage("peer-charlie", cCommit1);
    bravo.handleMessage("peer-delta", dCommit1);
    delta.handleMessage("peer-bravo", bCommit1);
    delta.handleMessage("peer-charlie", cCommit1);
    const bVote = bravo.voteBotTakeover("clan-alf").outbound[0]!;
    const dVote = delta.voteBotTakeover("clan-alf").outbound[0]!;
    const bAfterV = bravo.handleMessage("peer-delta", dVote);
    const dAfterV = delta.handleMessage("peer-bravo", bVote);
    const cReveal1: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 1,
      peerId: "peer-charlie",
      factionId: "clan-cormac",
      commands: [],
      nonce: deterministicNonce("peer-charlie", 1)
    };
    pumpMesh(sessions, new Set<PeerId>(["peer-bravo", "peer-delta"]), [
      ...bAfterV.outbound.map((msg) => ({ from: "peer-bravo" as PeerId, msg })),
      ...dAfterV.outbound.map((msg) => ({ from: "peer-delta" as PeerId, msg })),
      { from: "peer-charlie", msg: cReveal1 }
    ]);
    expect(bravo.getSnapshot().turn).toBe(2);
    expect(delta.getSnapshot().turn).toBe(2);

    // Capture Turn 2 hashes and bravo's in-flight SNAPSHOT_SYNC(2) for charlie
    const bSnapT2 = bravo.getSnapshot();
    const t2ChainHash = bSnapT2.turnHashChain[bSnapT2.turnHashChain.length - 1]!.chainHash;
    const req1 = charlie.requestReconnect().outbound[0]!;
    const inFlightBravoSnapT2 = bravo
      .handleMessage("peer-charlie", req1)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(inFlightBravoSnapT2.state.turn).toBe(2);

    // Now advance {B, D} from Turn 2 -> Turn 3 (using charlie's Turn 2 commit+reveal so charlie stays HUMAN)
    const cNonce2 = deterministicNonce("peer-charlie", 2);
    const cCommitHash2 = computeTurnCommitHash(ROOM_ID, 2, "peer-charlie", "clan-cormac", [], cNonce2);
    const cCommit2: TurnCommitMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_COMMIT",
      turn: 2,
      peerId: "peer-charlie",
      factionId: "clan-cormac",
      commitHash: cCommitHash2
    };
    const cReveal2: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 2,
      peerId: "peer-charlie",
      factionId: "clan-cormac",
      commands: [],
      nonce: cNonce2
    };
    pumpMesh(sessions, new Set<PeerId>(["peer-bravo", "peer-delta"]), [
      ...bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 2)).outbound.map((msg) => ({
        from: "peer-bravo" as PeerId,
        msg
      })),
      ...delta.submitLocalTurn([], deterministicNonce("peer-delta", 2)).outbound.map((msg) => ({
        from: "peer-delta" as PeerId,
        msg
      })),
      { from: "peer-charlie", msg: cCommit2 },
      { from: "peer-charlie", msg: cReveal2 }
    ]);
    expect(bravo.getSnapshot().turn).toBe(3);
    expect(delta.getSnapshot().turn).toBe(3);
    const bSnapT3 = bravo.getSnapshot();
    const t3ChainHash = bSnapT3.turnHashChain[bSnapT3.turnHashChain.length - 1]!.chainHash;

    // 1. Charlie receives {B, D}'s Turn 2 ACKs AND D's Turn 3 ACK while B's SNAPSHOT_SYNC(2) is still in flight
    const bSlotsHashT2 = computeSlotsHash(bSnapT2.slots);
    const bSlotsHashT3 = computeSlotsHash(bSnapT3.slots);
    charlie.handleMessage("peer-bravo", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-bravo",
      stateHash: bSnapT2.stateHash,
      chainHash: t2ChainHash,
      slotsHash: bSlotsHashT2
    });
    charlie.handleMessage("peer-delta", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-delta",
      stateHash: bSnapT2.stateHash,
      chainHash: t2ChainHash,
      slotsHash: bSlotsHashT2
    });
    charlie.handleMessage("peer-delta", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 3,
      peerId: "peer-delta",
      stateHash: bSnapT3.stateHash,
      chainHash: t3ChainHash,
      slotsHash: bSlotsHashT3
    });

    // Turn 2 majority MUST still be intact even though D also sent Turn 3 ACK!
    expect(charlie.getMajorityAheadAttestationForTurn(2)?.turn).toBe(2);
    expect(charlie.getMajorityAheadTurn()).toBe(2);

    // 2. Charlie applies B's in-flight SNAPSHOT_SYNC(2) -> SUCCEEDS and preserves D's Turn 3 ACK!
    const snapT2Res = charlie.handleMessage("peer-bravo", inFlightBravoSnapT2);
    expect(snapT2Res.violation).toBeUndefined();
    expect(snapT2Res.snapshotApplied).toBe(true);
    expect(charlie.getSnapshot().turn).toBe(2);
    expect(charlie.hasMajorityAheadAck()).toBe(false);

    // 3. When B's Turn 3 ACK arrives (without D resending!), charlie immediately forms Turn 3 majority!
    expect(
      charlie.handleMessage("peer-bravo", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 3,
        peerId: "peer-bravo",
        stateHash: bSnapT3.stateHash,
        chainHash: t3ChainHash,
        slotsHash: bSlotsHashT3
      }).violation
    ).toBeUndefined();
    expect(charlie.hasMajorityAheadAck()).toBe(true);
    expect(charlie.getMajorityAheadTurn()).toBe(3);

    // 4. Boundedness: sending 12 ahead turns (4..15) retains only the 8 highest turns (8..15) per peer
    for (let t = 4; t <= 15; t++) {
      const h = t.toString(16).padStart(64, "a");
      const c = t.toString(16).padStart(64, "b");
      const s = t.toString(16).padStart(64, "c");
      charlie.handleMessage("peer-bravo", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: t,
        peerId: "peer-bravo",
        stateHash: h,
        chainHash: c,
        slotsHash: s
      });
      charlie.handleMessage("peer-delta", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: t,
        peerId: "peer-delta",
        stateHash: h,
        chainHash: c,
        slotsHash: s
      });
    }
    expect(charlie.getMajorityAheadTurn()).toBe(15);
    expect(charlie.getMajorityAheadAttestationForTurn(8)?.turn).toBe(8);
    expect(charlie.getMajorityAheadAttestationForTurn(7)).toBeNull();
  });

  it("Carbon Pass 10 MINOR #1: P2PTurnSyncSession constructor rejects evicted-human BOT slot whose initialState faction has isHuman: false or non-null botPersonality", () => {
    const { slots, initialState, hexMap } = make4PeerSessions(79916);
    const slotsWithEvictedDag: PeerSlot[] = slots.map((s) =>
      s.factionId === "clan-dag"
        ? {
            ...s,
            controller: "BOT",
            peerId: null,
            originalPeerId: "peer-delta",
            connectionState: "DISCONNECTED",
            botPersonality: BOT_PERSONALITIES[s.slot % BOT_PERSONALITIES.length]!
          }
        : s
    );

    // Valid: evicted-human BOT slot with initialState faction isHuman: true, botPersonality: null -> succeeds
    expect(
      () =>
        new P2PTurnSyncSession({
          roomId: ROOM_ID,
          localPeerId: "peer-alpha",
          mapDefinition: TWIN_FJORDS_MAP,
          hexMap,
          slots: slotsWithEvictedDag,
          initialState
        })
    ).not.toThrow();

    // Invalid A: initialState faction has isHuman: false, botPersonality: null -> throws
    const badStateIsHumanFalse: GameState = {
      ...initialState,
      factions: initialState.factions.map((f) =>
        f.id === "clan-dag" ? { ...f, isHuman: false, botPersonality: null } : f
      )
    };
    expect(
      () =>
        new P2PTurnSyncSession({
          roomId: ROOM_ID,
          localPeerId: "peer-alpha",
          mapDefinition: TWIN_FJORDS_MAP,
          hexMap,
          slots: slotsWithEvictedDag,
          initialState: badStateIsHumanFalse
        })
    ).toThrow();

    // Invalid B: initialState faction has isHuman: false, non-null botPersonality -> throws
    const badStateBotFaction: GameState = {
      ...initialState,
      factions: initialState.factions.map((f) =>
        f.id === "clan-dag"
          ? { ...f, isHuman: false, botPersonality: BOT_PERSONALITIES[3]! }
          : f
      )
    };
    expect(
      () =>
        new P2PTurnSyncSession({
          roomId: ROOM_ID,
          localPeerId: "peer-alpha",
          mapDefinition: TWIN_FJORDS_MAP,
          hexMap,
          slots: slotsWithEvictedDag,
          initialState: badStateBotFaction
        })
    ).toThrow();

    // Invalid C: initialState faction has isHuman: true, non-null botPersonality -> throws
    const badStatePersonality: GameState = {
      ...initialState,
      factions: initialState.factions.map((f) =>
        f.id === "clan-dag"
          ? { ...f, isHuman: true, botPersonality: BOT_PERSONALITIES[3]! }
          : f
      )
    };
    expect(
      () =>
        new P2PTurnSyncSession({
          roomId: ROOM_ID,
          localPeerId: "peer-alpha",
          mapDefinition: TWIN_FJORDS_MAP,
          hexMap,
          slots: slotsWithEvictedDag,
          initialState: badStatePersonality
        })
    ).toThrow();
  });

  it("Carbon Pass 11 MAJOR #1: STATE_HASH_ACK commits slotsHash and blocks forged msg.slots from evicted alpha or non-coordinator delta", () => {
    const { sessions } = make4PeerSessions(79921);
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // Turn 1: bravo & delta evict alpha and advance to Turn 2 while charlie stays at Turn 1
    const bCommit = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0]!;
    const cCommit = charlie.submitLocalTurn([], deterministicNonce("peer-charlie", 1)).outbound[0]!;
    const dCommit = delta.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0]!;
    bravo.handleMessage("peer-charlie", cCommit);
    bravo.handleMessage("peer-delta", dCommit);
    delta.handleMessage("peer-bravo", bCommit);
    delta.handleMessage("peer-charlie", cCommit);

    const bVote = bravo.voteBotTakeover("clan-alf").outbound[0]!;
    const dVote = delta.voteBotTakeover("clan-alf").outbound[0]!;
    const bAfterV = bravo.handleMessage("peer-delta", dVote);
    const dAfterV = delta.handleMessage("peer-bravo", bVote);
    const cReveal: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 1,
      peerId: "peer-charlie",
      factionId: "clan-cormac",
      commands: [],
      nonce: deterministicNonce("peer-charlie", 1)
    };
    pumpMesh(sessions, new Set<PeerId>(["peer-bravo", "peer-delta"]), [
      ...bAfterV.outbound.map((msg) => ({ from: "peer-bravo" as PeerId, msg })),
      ...dAfterV.outbound.map((msg) => ({ from: "peer-delta" as PeerId, msg })),
      { from: "peer-charlie", msg: cReveal }
    ]);

    expect(bravo.getSnapshot().turn).toBe(2);
    expect(delta.getSnapshot().turn).toBe(2);

    // Emitted STATE_HASH_ACKs MUST include canonical slotsHash matching computeSlotsHash(slots)
    const bravoAck = bravo
      .getCurrentTurnMessages()
      .find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    const deltaAck = delta
      .getCurrentTurnMessages()
      .find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    expect(bravoAck).toBeDefined();
    expect(deltaAck).toBeDefined();
    expect(bravoAck.slotsHash).toMatch(/^[0-9a-f]{64}$/);
    expect(deltaAck.slotsHash).toBe(bravoAck.slotsHash);
    expect(bravoAck.slotsHash).toBe(computeSlotsHash(bravo.getSnapshot().slots));

    // computeSlotsHash is order-independent and ignores transient connectionState, but changes on controller/identity changes
    const reversedWithFlippedConn = [...bravo.getSnapshot().slots]
      .reverse()
      .map((s) =>
        s.controller === "HUMAN" ? { ...s, connectionState: "DISCONNECTED" as const } : s
      );
    expect(computeSlotsHash(reversedWithFlippedConn)).toBe(bravoAck.slotsHash);

    // validateWireMessage rejects STATE_HASH_ACK missing slotsHash or invalid slotsHash
    const { slotsHash: _omitted, ...ackWithoutSlotsHash } = bravoAck;
    expect(validateWireMessage(ackWithoutSlotsHash)).toBeNull();
    expect(validateWireMessage({ ...bravoAck, slotsHash: "not-a-hex-hash" })).toBeNull();

    // Deliver {bravo, delta} Turn 2 ACKs to charlie -> strict majority with slotsHash
    expect(charlie.handleMessage("peer-bravo", bravoAck).violation).toBeUndefined();
    expect(charlie.handleMessage("peer-delta", deltaAck).violation).toBeUndefined();
    expect(charlie.getMajorityAheadAttestation()?.slotsHash).toBe(bravoAck.slotsHash);

    const req = charlie.requestReconnect().outbound[0]!;
    const genuineBravoSnap = bravo
      .handleMessage("peer-charlie", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(genuineBravoSnap).toBeDefined();

    // 1. Evicted peer-alpha takes genuine Turn 2 (state, turnHashChain) and forges msg.slots keeping alpha HUMAN -> REJECTED!
    const forgedAlphaHumanSlots: PeerSlot[] = genuineBravoSnap.slots.map((s) =>
      s.factionId === "clan-alf"
        ? {
            ...s,
            controller: "HUMAN",
            peerId: "peer-alpha",
            connectionState: "CONNECTED",
            botPersonality: null
          }
        : s
    );
    const alphaForgedSnap: SnapshotSyncMessage = {
      ...genuineBravoSnap,
      fromCoordinatorId: "peer-alpha",
      slots: forgedAlphaHumanSlots
    };
    const alphaForgedRes = charlie.handleMessage("peer-alpha", alphaForgedSnap);
    expect(alphaForgedRes.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(alphaForgedRes.snapshotApplied).toBeUndefined();
    expect(charlie.getSnapshot().turn).toBe(1);

    // 2. Non-coordinator peer-delta takes genuine Turn 2 (state, turnHashChain) and forges msg.slots evicting bravo to BOT -> REJECTED!
    const forgedBravoEvictedSlots: PeerSlot[] = genuineBravoSnap.slots.map((s) =>
      s.factionId === "clan-bjorn"
        ? {
            ...s,
            controller: "BOT",
            peerId: null,
            connectionState: "DISCONNECTED",
            botPersonality: BOT_PERSONALITIES[s.slot % BOT_PERSONALITIES.length]!
          }
        : s
    );
    const deltaForgedBotSnap: SnapshotSyncMessage = {
      ...genuineBravoSnap,
      fromCoordinatorId: "peer-delta",
      slots: forgedBravoEvictedSlots
    };
    const deltaForgedBotRes = charlie.handleMessage("peer-delta", deltaForgedBotSnap);
    expect(deltaForgedBotRes.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(deltaForgedBotRes.snapshotApplied).toBeUndefined();
    expect(charlie.getSnapshot().turn).toBe(1);

    // 3. Under Pass 24 MAJOR #3 (asymmetric-WebRTC liveness), attesting peer-delta sending an EXACT majority-attested
    //    ahead-turn Turn 2 snapshot with bravo.connectionState = "DISCONNECTED" is safe to accept on a clone ONLY because
    //    local connectionState ("CONNECTED") for bravo is preserved and coordinatorPeerId stays "peer-bravo" (never hijacked)!
    const forgedBravoDiscSlots: PeerSlot[] = genuineBravoSnap.slots.map((s) =>
      s.factionId === "clan-bjorn" ? { ...s, connectionState: "DISCONNECTED" } : s
    );
    const deltaForgedDiscSnap: SnapshotSyncMessage = {
      ...genuineBravoSnap,
      fromCoordinatorId: "peer-delta",
      slots: forgedBravoDiscSlots
    };
    const charlieClone = new P2PTurnSyncSession({
      roomId: ROOM_ID,
      localPeerId: "peer-charlie",
      mapDefinition: TWIN_FJORDS_MAP,
      hexMap: HexMap.fromDefinition(TWIN_FJORDS_MAP),
      slots: charlie.getSnapshot().slots,
      initialState: charlie.getSnapshot().state,
      turnHashChain: charlie.getSnapshot().turnHashChain
    });
    charlieClone.handleMessage("peer-bravo", bravoAck);
    charlieClone.handleMessage("peer-delta", deltaAck);
    charlieClone.requestReconnect();
    const deltaForgedDiscRes = charlieClone.handleMessage("peer-delta", deltaForgedDiscSnap);
    expect(deltaForgedDiscRes.violation).toBeUndefined();
    expect(deltaForgedDiscRes.snapshotApplied).toBe(true);
    expect(charlieClone.getSnapshot().turn).toBe(2);
    expect(
      charlieClone.getSnapshot().slots.find((s) => s.peerId === "peer-bravo")?.connectionState
    ).toBe("CONNECTED");
    expect(charlieClone.getSnapshot().coordinatorPeerId).toBe("peer-bravo");

    // 3b. Non-attesting peer (peer-alpha, not in {peer-bravo, peer-delta} majority) sending Turn 2 snapshot -> REJECTED!
    //     (Under Pass 25 MAJOR #4, attesting peer-delta sending exact majority-attested Turn 2 snapshot IS accepted!)
    const nonAttestorSnap: SnapshotSyncMessage = {
      ...genuineBravoSnap,
      fromCoordinatorId: "peer-alpha"
    };
    const nonAttestorRes = charlie.handleMessage("peer-alpha", nonAttestorSnap);
    expect(nonAttestorRes.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(nonAttestorRes.snapshotApplied).toBeUndefined();
    expect(charlie.getSnapshot().turn).toBe(1);

    // 4. Genuine Turn 2 SNAPSHOT_SYNC from honest coordinator peer-bravo still SUCCEEDS!
    const honestRes = charlie.handleMessage("peer-bravo", genuineBravoSnap);
    expect(honestRes.violation).toBeUndefined();
    expect(honestRes.snapshotApplied).toBe(true);
    expect(charlie.getSnapshot().turn).toBe(2);
    expect(charlie.getSnapshot().slots.find((s) => s.factionId === "clan-alf")?.controller).toBe(
      "BOT"
    );
  });

  it("Carbon Pass 11 MAJOR #2: rejects stale intermediate Turn 2 SNAPSHOT_SYNC when Turn 3 majority exists and preserves awaitingReconnectSync for Turn 3", () => {
    const { sessions } = make4PeerSessions(79922);
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // Turn 1 -> Turn 2 on {alpha, bravo, delta} using charlie's Turn 1 commit+reveal while charlie stays at Turn 1
    const cNonce1 = deterministicNonce("peer-charlie", 1);
    const cCommit1 = charlie.submitLocalTurn([], cNonce1).outbound[0]!;
    const cReveal1: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 1,
      peerId: "peer-charlie",
      factionId: "clan-cormac",
      commands: [],
      nonce: cNonce1
    };
    const q1: Array<{ from: PeerId; msg: P2PWireMessage }> = [
      { from: "peer-charlie", msg: cCommit1 },
      { from: "peer-charlie", msg: cReveal1 }
    ];
    for (const pid of ["peer-alpha", "peer-bravo", "peer-delta"] as const) {
      for (const m of sessions.get(pid)!.submitLocalTurn([], deterministicNonce(pid, 1)).outbound) {
        q1.push({ from: pid, msg: m });
      }
    }
    pumpMesh(sessions, new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-delta"]), q1);
    expect(alpha.getSnapshot().turn).toBe(2);
    expect(bravo.getSnapshot().turn).toBe(2);
    expect(delta.getSnapshot().turn).toBe(2);
    expect(charlie.getSnapshot().turn).toBe(1);

    // Deliver Turn 2 ACKs from {alpha, bravo, delta} to charlie -> charlie has Turn 2 majority!
    for (const pid of ["peer-alpha", "peer-bravo", "peer-delta"] as const) {
      const ack2 = sessions
        .get(pid)!
        .getCurrentTurnMessages()
        .find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      expect(charlie.handleMessage(pid, ack2).violation).toBeUndefined();
    }
    expect(charlie.getMajorityAheadTurn()).toBe(2);

    // Partition alpha at Turn 2; {bravo, delta} evict alpha on Turn 2 and advance to Turn 3!
    const bVote = bravo.voteBotTakeover("clan-alf").outbound[0]!;
    const dVote = delta.voteBotTakeover("clan-alf").outbound[0]!;
    bravo.handleMessage("peer-delta", dVote);
    delta.handleMessage("peer-bravo", bVote);
    expect(bravo.getSnapshot().slots.find((s) => s.factionId === "clan-alf")?.controller).toBe(
      "BOT"
    );

    const cNonce2 = deterministicNonce("peer-charlie", 2);
    const cCommitHash2 = computeTurnCommitHash(
      ROOM_ID,
      2,
      "peer-charlie",
      "clan-cormac",
      [],
      cNonce2
    );
    const cCommit2: TurnCommitMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_COMMIT",
      turn: 2,
      peerId: "peer-charlie",
      factionId: "clan-cormac",
      commitHash: cCommitHash2
    };
    const cReveal2: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 2,
      peerId: "peer-charlie",
      factionId: "clan-cormac",
      commands: [],
      nonce: cNonce2
    };
    pumpMesh(sessions, new Set<PeerId>(["peer-bravo", "peer-delta"]), [
      ...bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 2)).outbound.map((msg) => ({
        from: "peer-bravo" as PeerId,
        msg
      })),
      ...delta.submitLocalTurn([], deterministicNonce("peer-delta", 2)).outbound.map((msg) => ({
        from: "peer-delta" as PeerId,
        msg
      })),
      { from: "peer-charlie", msg: cCommit2 },
      { from: "peer-charlie", msg: cReveal2 }
    ]);
    expect(bravo.getSnapshot().turn).toBe(3);
    expect(delta.getSnapshot().turn).toBe(3);

    // Deliver Turn 3 ACKs from {bravo, delta} to charlie -> highestMajority.turn is now 3 (while Turn 2 majority is still stored!)
    for (const pid of ["peer-bravo", "peer-delta"] as const) {
      const ack3 = sessions
        .get(pid)!
        .getCurrentTurnMessages()
        .find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      expect(charlie.handleMessage(pid, ack3).violation).toBeUndefined();
    }
    expect(charlie.getMajorityAheadAttestationForTurn(2)?.turn).toBe(2);
    expect(charlie.getMajorityAheadTurn()).toBe(3);

    // Charlie requests reconnect
    const req = charlie.requestReconnect().outbound[0]!;
    const staleAlphaSnapT2 = alpha
      .handleMessage("peer-charlie", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(staleAlphaSnapT2.state.turn).toBe(2);

    // Stale Turn 2 SNAPSHOT_SYNC from partitioned alpha MUST be REJECTED because highestMajority.turn === 3!
    const staleRes = charlie.handleMessage("peer-alpha", staleAlphaSnapT2);
    expect(staleRes.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(staleRes.snapshotApplied).toBeUndefined();
    expect(charlie.getSnapshot().turn).toBe(1);

    // awaitingReconnectSync was preserved -> honest bravo's Turn 3 SNAPSHOT_SYNC succeeds!
    const honestBravoSnapT3 = bravo
      .handleMessage("peer-charlie", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(honestBravoSnapT3.state.turn).toBe(3);

    const honestRes = charlie.handleMessage("peer-bravo", honestBravoSnapT3);
    expect(honestRes.violation).toBeUndefined();
    expect(honestRes.snapshotApplied).toBe(true);
    expect(charlie.getSnapshot().turn).toBe(3);
    expect(charlie.getSnapshot().stateHash).toBe(bravo.getSnapshot().stateHash);
    expect(charlie.getSnapshot().slots.find((s) => s.factionId === "clan-alf")?.controller).toBe(
      "BOT"
    );
  });

  it("Carbon Pass 11 MAJOR #3: same-turn DESYNCED recovery at Turn T >= 2 uses {B, D} same-turn majority attestation to reject rogue A and recover from honest B", () => {
    const { sessions, slots } = make4PeerSessions(79923);
    const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // Advance all 4 peers cleanly from Turn 1 -> Turn 2
    const q1: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const slot of slots) {
      for (const m of sessions
        .get(slot.peerId!)!
        .submitLocalTurn([], deterministicNonce(slot.peerId!, 1)).outbound) {
        q1.push({ from: slot.peerId!, msg: m });
      }
    }
    pumpMesh(sessions, activePeers, q1);
    expect(charlie.getSnapshot().turn).toBe(2);

    // Rogue alpha forces charlie into DESYNCED at Turn 2 with a mismatched STATE_HASH_ACK(2)
    const bogusAlphaAck: StateHashAckMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-alpha",
      stateHash: "f".repeat(64),
      chainHash: "e".repeat(64),
      slotsHash: "d".repeat(64)
    };
    const desyncRes = charlie.handleMessage("peer-alpha", bogusAlphaAck);
    expect(desyncRes.violation?.code).toBe("DESYNC_DETECTED");
    expect(charlie.getSnapshot().phase).toBe("DESYNCED");

    // Honest {bravo, delta} evict rogue alpha on Turn 2
    const bVote = bravo.voteBotTakeover("clan-alf").outbound[0]!;
    const dVote = delta.voteBotTakeover("clan-alf").outbound[0]!;
    bravo.handleMessage("peer-delta", dVote);
    delta.handleMessage("peer-bravo", bVote);
    expect(bravo.getSnapshot().slots.find((s) => s.factionId === "clan-alf")?.controller).toBe(
      "BOT"
    );
    expect(delta.getSnapshot().slots.find((s) => s.factionId === "clan-alf")?.controller).toBe(
      "BOT"
    );

    // {bravo, delta} send same-turn Turn 2 STATE_HASH_ACKs (carrying post-eviction slotsHash) to DESYNCED charlie
    const bravoAck2 = bravo
      .getCurrentTurnMessages()
      .find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    const deltaAck2 = delta
      .getCurrentTurnMessages()
      .find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    expect(charlie.handleMessage("peer-bravo", bravoAck2).violation).toBeUndefined();
    expect(charlie.handleMessage("peer-delta", deltaAck2).violation).toBeUndefined();

    // Charlie now holds same-turn Turn 2 majority attestation from {bravo, delta}!
    expect(charlie.hasMajorityAheadAck()).toBe(true);
    expect(charlie.getMajorityAheadTurn()).toBe(2);
    expect(charlie.getMajorityAheadAttestation()?.slotsHash).toBe(bravoAck2.slotsHash);

    const req = charlie.requestReconnect().outbound[0]!;
    const rogueAlphaSnapT2 = alpha
      .handleMessage("peer-charlie", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    const honestBravoSnapT2 = bravo
      .handleMessage("peer-charlie", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;

    // Rogue alpha's same-turn Turn 2 snapshot MUST be REJECTED!
    const rogueRes = charlie.handleMessage("peer-alpha", rogueAlphaSnapT2);
    expect(rogueRes.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(rogueRes.snapshotApplied).toBeUndefined();
    expect(charlie.getSnapshot().phase).toBe("DESYNCED");

    // Honest bravo's same-turn Turn 2 snapshot SUCCEEDS and recovers charlie cleanly!
    const recoverRes = charlie.handleMessage("peer-bravo", honestBravoSnapT2);
    expect(recoverRes.violation).toBeUndefined();
    expect(recoverRes.snapshotApplied).toBe(true);
    expect(charlie.getSnapshot().phase).toBe("PLANNING");
    expect(charlie.getSnapshot().turn).toBe(2);
    expect(charlie.getSnapshot().stateHash).toBe(bravo.getSnapshot().stateHash);
    expect(charlie.getSnapshot().slots.find((s) => s.factionId === "clan-alf")?.controller).toBe(
      "BOT"
    );
    expect(charlie.hasMajorityAheadAck()).toBe(false);
  });

  it("Carbon Pass 11 MINOR #1: isValidPeerSlot and P2PTurnSyncSession reject evicted-human BOT slot with non-canonical botPersonality", () => {
    const { sessions, slots, initialState, hexMap } = make4PeerSessions(79924);
    const alpha = sessions.get("peer-alpha")!;
    const delta = sessions.get("peer-delta")!;

    const req = delta.requestReconnect().outbound[0]!;
    const genuineSnap = alpha
      .handleMessage("peer-delta", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;

    // Slot 3 canonical personality is BOT_PERSONALITIES[3 % BOT_PERSONALITIES.length]; pick a different valid personality
    const canonicalP3 = BOT_PERSONALITIES[3 % BOT_PERSONALITIES.length]!;
    const wrongP3 = BOT_PERSONALITIES.find((p) => p !== canonicalP3)!;
    const nonCanonicalEvictedSlots: PeerSlot[] = slots.map((s) =>
      s.factionId === "clan-dag"
        ? {
            ...s,
            controller: "BOT",
            peerId: null,
            originalPeerId: "peer-delta",
            connectionState: "DISCONNECTED",
            botPersonality: wrongP3
          }
        : s
    );

    expect(
      validateWireMessage({
        ...genuineSnap,
        slots: nonCanonicalEvictedSlots
      })
    ).toBeNull();
    expect(
      delta.handleMessage("peer-alpha", {
        ...genuineSnap,
        slots: nonCanonicalEvictedSlots
      }).violation?.code
    ).toBe("INVALID_MESSAGE");
    expect(
      () =>
        new P2PTurnSyncSession({
          roomId: ROOM_ID,
          localPeerId: "peer-alpha",
          mapDefinition: TWIN_FJORDS_MAP,
          hexMap,
          slots: nonCanonicalEvictedSlots,
          initialState
        })
    ).toThrow();
  });

  it("Carbon Pass 12 MAJOR #1: records same-turn ACKs, processes all buffered ACKs in resolveCurrentTurn, and blocks unattested offending-peer or minority-disagreeing SNAPSHOT_SYNC while DESYNCED", () => {
    // Subcase A: Matching same-turn ACKs from honest {bravo, delta} are preserved across DESYNCED and block rogue alpha's forged snapshot
    {
      const { sessions, slots } = make4PeerSessions(79931);
      const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;
      const delta = sessions.get("peer-delta")!;

      const q1: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const slot of slots) {
        for (const m of sessions
          .get(slot.peerId!)!
          .submitLocalTurn([], deterministicNonce(slot.peerId!, 1)).outbound) {
          q1.push({ from: slot.peerId!, msg: m });
        }
      }
      pumpMesh(sessions, activePeers, q1);
      expect(charlie.getSnapshot().turn).toBe(2);

      // Rogue alpha sends a single bogus Turn 2 ACK to charlie -> charlie enters DESYNCED
      const desyncRes = charlie.handleMessage("peer-alpha", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: "peer-alpha",
        stateHash: "f".repeat(64),
        chainHash: "e".repeat(64),
        slotsHash: computeSlotsHash(alpha.getSnapshot().slots)
      });
      expect(desyncRes.violation?.code).toBe("DESYNC_DETECTED");
      expect(charlie.getSnapshot().phase).toBe("DESYNCED");

      // Because {bravo, delta}'s matching Turn 2 ACKs from turn resolution were recorded in aheadAckByPeer,
      // charlie ALREADY holds Turn 2 majority attestation without needing them to resend!
      const att = charlie.getMajorityAheadAttestation();
      expect(att).not.toBeNull();
      expect(att?.turn).toBe(2);
      expect(att?.coordinatorPeerId).toBe("peer-bravo");
      expect(att?.attestors).toEqual(["peer-bravo", "peer-delta"]);

      // Rogue alpha sends a forged Turn 2 snapshot -> REJECTED!
      const req = charlie.requestReconnect().outbound[0]!;
      const baseSnap = alpha
        .handleMessage("peer-charlie", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      const forgedState: GameState = {
        ...baseSnap.state,
        factions: baseSnap.state.factions.map((f) =>
          f.id === "clan-alf" ? { ...f, renown: f.renown + 500 } : f
        )
      };
      const forgedEntry = appendTurnHashChainEntry(
        [baseSnap.turnHashChain[0]!],
        forgedState,
        "1".repeat(64)
      );
      const forgedSnap: SnapshotSyncMessage = {
        ...baseSnap,
        state: forgedState,
        turnHashChain: [baseSnap.turnHashChain[0]!, forgedEntry]
      };
      const forgedRes = charlie.handleMessage("peer-alpha", forgedSnap);
      expect(forgedRes.violation?.code).toBe("INVALID_SNAPSHOT");
      expect(forgedRes.snapshotApplied).toBeUndefined();
      expect(charlie.getSnapshot().phase).toBe("DESYNCED");
      expect(bravo.getSnapshot().turn).toBe(2);
      expect(delta.getSnapshot().turn).toBe(2);
    }

    // Subcase B: Even with ZERO honest ACKs received yet (turnMajority === null), rogue offending coordinator alpha is UNCONDITIONALLY blocked!
    {
      const { sessions, slots, initialState, hexMap } = make4PeerSessions(79932);
      const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));
      const alpha = sessions.get("peer-alpha")!;
      const q1: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const slot of slots) {
        for (const m of sessions
          .get(slot.peerId!)!
          .submitLocalTurn([], deterministicNonce(slot.peerId!, 1)).outbound) {
          q1.push({ from: slot.peerId!, msg: m });
        }
      }
      pumpMesh(sessions, activePeers, q1);
      const t2Snap = alpha.getSnapshot();

      // Fresh Turn 2 charlie session with zero prior remote ACKs
      const freshCharlie = new P2PTurnSyncSession({
        roomId: ROOM_ID,
        localPeerId: "peer-charlie",
        mapDefinition: TWIN_FJORDS_MAP,
        hexMap,
        slots,
        initialState: t2Snap.state,
        turnHashChain: t2Snap.turnHashChain
      });

      const desyncRes = freshCharlie.handleMessage("peer-alpha", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: "peer-alpha",
        stateHash: "a".repeat(64),
        chainHash: "b".repeat(64),
        slotsHash: computeSlotsHash(slots)
      });
      expect(desyncRes.violation?.code).toBe("DESYNC_DETECTED");
      expect(freshCharlie.getSnapshot().phase).toBe("DESYNCED");
      expect(freshCharlie.getMajorityAheadAttestation()).toBeNull();

      const req = freshCharlie.requestReconnect().outbound[0]!;
      const baseSnap = alpha
        .handleMessage("peer-charlie", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      const forgedState: GameState = {
        ...baseSnap.state,
        factions: baseSnap.state.factions.map((f) =>
          f.id === "clan-alf" ? { ...f, renown: f.renown + 777 } : f
        )
      };
      const forgedEntry = appendTurnHashChainEntry(
        [baseSnap.turnHashChain[0]!],
        forgedState,
        "2".repeat(64)
      );
      const forgedSnap: SnapshotSyncMessage = {
        ...baseSnap,
        state: forgedState,
        turnHashChain: [baseSnap.turnHashChain[0]!, forgedEntry]
      };
      const rejectRes = freshCharlie.handleMessage("peer-alpha", forgedSnap);
      expect(rejectRes.violation?.code).toBe("INVALID_SNAPSHOT");
      expect(rejectRes.snapshotApplied).toBeUndefined();
      expect(freshCharlie.getSnapshot().phase).toBe("DESYNCED");
      expect(initialState.turn).toBe(1);
    }

    // Subcase C: 3-human room (1 honest remote + self = 2/3 majority) blocks unattested disagreeing snapshot
    {
      const { sessions, slots, hexMap } = make4PeerSessions(79933);
      const slots3: PeerSlot[] = slots.map((s) =>
        s.factionId === "clan-dag"
          ? {
              ...s,
              controller: "BOT",
              peerId: null,
              originalPeerId: "peer-delta",
              connectionState: "DISCONNECTED",
              botPersonality: BOT_PERSONALITIES[s.slot % BOT_PERSONALITIES.length]!
            }
          : s
      );
      const alpha3 = new P2PTurnSyncSession({
        roomId: ROOM_ID,
        localPeerId: "peer-alpha",
        mapDefinition: TWIN_FJORDS_MAP,
        hexMap,
        slots: slots3,
        initialState: sessions.get("peer-alpha")!.getSnapshot().state
      });
      const bravo3 = new P2PTurnSyncSession({
        roomId: ROOM_ID,
        localPeerId: "peer-bravo",
        mapDefinition: TWIN_FJORDS_MAP,
        hexMap,
        slots: slots3,
        initialState: sessions.get("peer-alpha")!.getSnapshot().state
      });
      const charlie3 = new P2PTurnSyncSession({
        roomId: ROOM_ID,
        localPeerId: "peer-charlie",
        mapDefinition: TWIN_FJORDS_MAP,
        hexMap,
        slots: slots3,
        initialState: sessions.get("peer-alpha")!.getSnapshot().state
      });
      const map3 = new Map<PeerId, P2PTurnSyncSession>([
        ["peer-alpha", alpha3],
        ["peer-bravo", bravo3],
        ["peer-charlie", charlie3]
      ]);
      const active3 = new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie"]);
      const q3: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const pid of active3) {
        for (const m of map3.get(pid)!.submitLocalTurn([], deterministicNonce(pid, 1)).outbound) {
          q3.push({ from: pid, msg: m });
        }
      }
      pumpMesh(map3, active3, q3);
      expect(charlie3.getSnapshot().turn).toBe(2);

      // Rogue bravo sends bogus ACK to charlie3 (so desyncInfo.peerId = "peer-bravo", while honest alpha3 attested charlie3's state)
      // Then even if a non-offender coordinator alpha3 tried to send a DISAGREEING forged Turn 2 snapshot without majority -> REJECTED!
      expect(
        charlie3.handleMessage("peer-bravo", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 2,
          peerId: "peer-bravo",
          stateHash: "c".repeat(64),
          chainHash: "d".repeat(64),
          slotsHash: computeSlotsHash(slots3)
        }).violation?.code
      ).toBe("DESYNC_DETECTED");
      expect(charlie3.getMajorityAheadAttestation()).toBeNull();

      const req3 = charlie3.requestReconnect().outbound[0]!;
      const realSnap3 = alpha3
        .handleMessage("peer-charlie", req3)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      const forgedState3: GameState = {
        ...realSnap3.state,
        factions: realSnap3.state.factions.map((f) =>
          f.id === "clan-alf" ? { ...f, renown: f.renown + 321 } : f
        )
      };
      const forgedEntry3 = appendTurnHashChainEntry(
        [realSnap3.turnHashChain[0]!],
        forgedState3,
        "3".repeat(64)
      );
      const disagreeRes = charlie3.handleMessage("peer-alpha", {
        ...realSnap3,
        state: forgedState3,
        turnHashChain: [realSnap3.turnHashChain[0]!, forgedEntry3]
      });
      expect(disagreeRes.violation?.code).toBe("INVALID_SNAPSHOT");
      expect(disagreeRes.snapshotApplied).toBeUndefined();
    }

    // Subcase D: resolveCurrentTurn processes ALL buffered nextTurnAckBuffer entries (does not abort on first mismatch)
    {
      const { sessions, slots } = make4PeerSessions(79934);
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;
      const delta = sessions.get("peer-delta")!;

      // Exchange Turn 1 commits across all 4 peers
      const commits: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const slot of slots) {
        const pid = slot.peerId!;
        for (const m of sessions.get(pid)!.submitLocalTurn([], deterministicNonce(pid, 1)).outbound) {
          commits.push({ from: pid, msg: m });
        }
      }
      // Deliver commits to everyone; capture reveals; hold back delta's reveal from charlie
      const reveals: Array<{ from: PeerId; msg: TurnRevealMessage }> = [];
      for (const { from, msg } of commits) {
        for (const target of ["peer-alpha", "peer-bravo", "peer-charlie", "peer-delta"] as const) {
          if (target === from) continue;
          const r = sessions.get(target)!.handleMessage(from, msg);
          for (const out of r.outbound) {
            if (out.type === "TURN_REVEAL") {
              reveals.push({ from: target, msg: out });
            }
          }
        }
      }
      let heldDeltaReveal: TurnRevealMessage | undefined;
      for (const { from, msg } of reveals) {
        for (const target of ["peer-alpha", "peer-bravo", "peer-charlie", "peer-delta"] as const) {
          if (target === from) continue;
          if (target === "peer-charlie" && msg.factionId === "clan-dag") {
            heldDeltaReveal = msg;
            continue;
          }
          sessions.get(target)!.handleMessage(from, msg);
        }
      }
      expect(bravo.getSnapshot().turn).toBe(2);
      expect(delta.getSnapshot().turn).toBe(2);
      expect(charlie.getSnapshot().turn).toBe(1);
      expect(heldDeltaReveal).toBeDefined();

      // Buffer Turn 2 ACKs on charlie in worst-case order: FIRST rogue alpha's bogus ACK, THEN honest bravo & delta!
      const bSnapT2 = bravo.getSnapshot();
      const t2ChainHash = bSnapT2.turnHashChain[1]!.chainHash;
      const t2SlotsHash = computeSlotsHash(bSnapT2.slots);
      expect(
        charlie.handleMessage("peer-alpha", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 2,
          peerId: "peer-alpha",
          stateHash: "f".repeat(64),
          chainHash: "e".repeat(64),
          slotsHash: t2SlotsHash
        }).violation
      ).toBeUndefined();
      expect(
        charlie.handleMessage("peer-bravo", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 2,
          peerId: "peer-bravo",
          stateHash: bSnapT2.stateHash,
          chainHash: t2ChainHash,
          slotsHash: t2SlotsHash
        }).violation
      ).toBeUndefined();
      expect(
        charlie.handleMessage("peer-delta", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 2,
          peerId: "peer-delta",
          stateHash: bSnapT2.stateHash,
          chainHash: t2ChainHash,
          slotsHash: t2SlotsHash
        }).violation
      ).toBeUndefined();

      // Now deliver delta's Turn 1 reveal -> charlie resolves Turn 1 -> Turn 2 and replays ALL 3 buffered ACKs!
      const resolveRes = charlie.handleMessage("peer-delta", heldDeltaReveal!);
      expect(resolveRes.turnResolved).toBeDefined();
      expect(resolveRes.violation?.code).toBe("DESYNC_DETECTED");
      expect(resolveRes.violation?.fromPeerId).toBe("peer-alpha");
      expect(charlie.getSnapshot().phase).toBe("DESYNCED");

      // Both bravo and delta's Turn 2 ACKs MUST have been processed & preserved in aheadAckByPeer!
      expect(charlie.hasMajorityAheadAck()).toBe(true);
      const att = charlie.getMajorityAheadAttestation();
      expect(att?.turn).toBe(2);
      expect(att?.coordinatorPeerId).toBe("peer-bravo");
      expect(att?.attestors).toEqual(["peer-bravo", "peer-delta"]);
      expect(alpha.getSnapshot().turn).toBe(2);
    }
  });

  it("Carbon Pass 12 MAJOR #2: emits Turn 1 STATE_HASH_ACK including while DESYNCED so honest {B, D} evict rogue A at Turn 1 and C recovers from B while rejecting A", () => {
    const { sessions } = make4PeerSessions(79935);
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // At Turn 1 in PLANNING, getCurrentTurnMessages() ALREADY emits Turn 1 STATE_HASH_ACK
    const bInitAck = bravo
      .getCurrentTurnMessages()
      .find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK");
    expect(bInitAck).toBeDefined();
    expect(bInitAck?.turn).toBe(1);

    // Rogue alpha sends bogus Turn 1 STATE_HASH_ACK to bravo, charlie, delta -> all 3 enter DESYNCED at Turn 1!
    const bogusT1Ack: StateHashAckMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 1,
      peerId: "peer-alpha",
      stateHash: "f".repeat(64),
      chainHash: "e".repeat(64),
      slotsHash: computeSlotsHash(alpha.getSnapshot().slots)
    };
    for (const victim of [bravo, charlie, delta]) {
      expect(victim.handleMessage("peer-alpha", bogusT1Ack).violation?.code).toBe("DESYNC_DETECTED");
      expect(victim.getSnapshot().phase).toBe("DESYNCED");
    }

    // Even while DESYNCED at Turn 1, getCurrentTurnMessages() and handleReconnectRequest() STILL emit STATE_HASH_ACK(1)
    expect(
      bravo.getCurrentTurnMessages().some((m) => m.type === "STATE_HASH_ACK" && m.turn === 1)
    ).toBe(true);
    const preEvictReq = charlie.requestReconnect().outbound[0]!;
    expect(
      delta
        .handleMessage("peer-charlie", preEvictReq)
        .outbound.some((m) => m.type === "STATE_HASH_ACK" && m.turn === 1)
    ).toBe(true);

    // Honest {bravo, delta} vote to evict rogue peer-alpha while DESYNCED at Turn 1!
    const bVoteRes = bravo.voteBotTakeover("clan-alf");
    expect(bVoteRes.violation).toBeUndefined();
    const dVoteRes = delta.voteBotTakeover("clan-alf");
    expect(dVoteRes.violation).toBeUndefined();

    const bAfterDVote = bravo.handleMessage("peer-delta", dVoteRes.outbound[0]!);
    const dAfterBVote = delta.handleMessage("peer-bravo", bVoteRes.outbound[0]!);
    expect(bAfterDVote.violation).toBeUndefined();
    expect(dAfterBVote.violation).toBeUndefined();

    // Evicting rogue alpha automatically cleared DESYNCED on BOTH bravo and delta AND emitted updated Turn 1 STATE_HASH_ACKs!
    expect(bravo.getSnapshot().phase).toBe("PLANNING");
    expect(bravo.getSnapshot().desyncInfo).toBeNull();
    expect(delta.getSnapshot().phase).toBe("PLANNING");
    expect(delta.getSnapshot().desyncInfo).toBeNull();

    const bPostEvictAck = bAfterDVote.outbound.find(
      (m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK" && m.turn === 1
    );
    const dPostEvictAck = dAfterBVote.outbound.find(
      (m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK" && m.turn === 1
    );
    expect(bPostEvictAck).toBeDefined();
    expect(dPostEvictAck).toBeDefined();
    expect(bPostEvictAck!.slotsHash).toBe(computeSlotsHash(bravo.getSnapshot().slots));
    expect(dPostEvictAck!.slotsHash).toBe(bPostEvictAck!.slotsHash);

    // Deliver {bravo, delta}'s updated Turn 1 STATE_HASH_ACKs to DESYNCED charlie
    expect(charlie.handleMessage("peer-bravo", bPostEvictAck!).violation).toBeUndefined();
    expect(charlie.handleMessage("peer-delta", dPostEvictAck!).violation).toBeUndefined();
    expect(charlie.getMajorityAheadAttestation()?.turn).toBe(1);
    expect(charlie.getMajorityAheadAttestation()?.coordinatorPeerId).toBe("peer-bravo");

    const req = charlie.requestReconnect().outbound[0]!;
    const rogueAlphaSnap = alpha
      .handleMessage("peer-charlie", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    const honestBravoSnap = bravo
      .handleMessage("peer-charlie", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;

    // Rogue alpha's Turn 1 snapshot MUST be rejected, while honest bravo's Turn 1 snapshot recovers charlie cleanly!
    expect(charlie.handleMessage("peer-alpha", rogueAlphaSnap).violation?.code).toBe(
      "INVALID_SNAPSHOT"
    );
    const recoverRes = charlie.handleMessage("peer-bravo", honestBravoSnap);
    expect(recoverRes.violation).toBeUndefined();
    expect(recoverRes.snapshotApplied).toBe(true);
    expect(charlie.getSnapshot().phase).toBe("PLANNING");
    expect(charlie.getSnapshot().desyncInfo).toBeNull();
    expect(charlie.getSnapshot().slots.find((s) => s.factionId === "clan-alf")?.controller).toBe(
      "BOT"
    );
  });

  it("Carbon Pass 12 MAJOR #3: allows VOTE_BOT_TAKEOVER while DESYNCED, auto-clears DESYNCED when all offending peers are evicted, emits updated STATE_HASH_ACK, and resumes play", () => {
    // Part A: Rogue non-coordinator peer-delta forces all honest peers into DESYNCED at Turn 2; honest {alpha, bravo} evict delta and resume Turn 2 -> Turn 3
    {
      const { sessions, slots } = make4PeerSessions(79936);
      const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;
      const delta = sessions.get("peer-delta")!;

      const q1: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const slot of slots) {
        for (const m of sessions
          .get(slot.peerId!)!
          .submitLocalTurn([], deterministicNonce(slot.peerId!, 1)).outbound) {
          q1.push({ from: slot.peerId!, msg: m });
        }
      }
      pumpMesh(sessions, activePeers, q1);
      expect(alpha.getSnapshot().turn).toBe(2);

      // Rogue delta sends bogus Turn 2 ACK to all 3 honest peers -> all 3 enter DESYNCED!
      const bogusDeltaAck: StateHashAckMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: "peer-delta",
        stateHash: "9".repeat(64),
        chainHash: "8".repeat(64),
        slotsHash: computeSlotsHash(delta.getSnapshot().slots)
      };
      for (const honest of [alpha, bravo, charlie]) {
        expect(honest.handleMessage("peer-delta", bogusDeltaAck).violation?.code).toBe(
          "DESYNC_DETECTED"
        );
        expect(honest.getSnapshot().phase).toBe("DESYNCED");
      }

      // Honest {alpha, bravo} vote to evict clan-dag (peer-delta) while DESYNCED
      const activeABC = new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie"]);
      const aVote = alpha.voteBotTakeover("clan-dag");
      expect(aVote.violation).toBeUndefined();
      const bVote = bravo.voteBotTakeover("clan-dag");
      expect(bVote.violation).toBeUndefined();

      pumpMesh(sessions, activeABC, [
        ...aVote.outbound.map((msg) => ({ from: "peer-alpha" as PeerId, msg })),
        ...bVote.outbound.map((msg) => ({ from: "peer-bravo" as PeerId, msg }))
      ]);

      // All 3 honest peers automatically cleared DESYNCED back to PLANNING with clan-dag as BOT!
      for (const pid of activeABC) {
        const snap = sessions.get(pid)!.getSnapshot();
        expect(snap.phase).toBe("PLANNING");
        expect(snap.desyncInfo).toBeNull();
        expect(snap.slots.find((s) => s.factionId === "clan-dag")?.controller).toBe("BOT");
      }

      // Remaining honest peers cleanly play Turn 2 -> Turn 3!
      const q2: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const pid of activeABC) {
        const step = sessions.get(pid)!.submitLocalTurn([], deterministicNonce(pid, 2));
        expect(step.violation).toBeUndefined();
        for (const m of step.outbound) q2.push({ from: pid, msg: m });
      }
      pumpMesh(sessions, activeABC, q2);
      const expectedT3Hash = alpha.getSnapshot().stateHash;
      for (const pid of activeABC) {
        const snap = sessions.get(pid)!.getSnapshot();
        expect(snap.turn).toBe(3);
        expect(snap.phase).toBe("PLANNING");
        expect(snap.stateHash).toBe(expectedT3Hash);
      }
    }

    // Part B: Multi-offender tracking — if BOTH peer-charlie and peer-delta mismatch on alpha, evicting only peer-delta keeps alpha DESYNCED with desyncInfo.peerId === "peer-charlie", and evicting peer-charlie clears DESYNCED!
    {
      const { sessions, slots } = make4PeerSessions(79937);
      const alpha = sessions.get("peer-alpha")!;
      expect(
        alpha.handleMessage("peer-delta", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 1,
          peerId: "peer-delta",
          stateHash: "1".repeat(64),
          chainHash: "2".repeat(64),
          slotsHash: computeSlotsHash(slots)
        }).violation?.code
      ).toBe("DESYNC_DETECTED");
      expect(alpha.getSnapshot().desyncInfo?.peerId).toBe("peer-delta");

      // Second rogue peer-charlie ALSO sends a mismatched ACK while alpha is already DESYNCED
      alpha.handleMessage("peer-charlie", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 1,
        peerId: "peer-charlie",
        stateHash: "3".repeat(64),
        chainHash: "4".repeat(64),
        slotsHash: computeSlotsHash(slots)
      });

      // Evict peer-delta -> alpha MUST stay DESYNCED and update desyncInfo.peerId to "peer-charlie"!
      expect(alpha.voteBotTakeover("clan-dag").violation).toBeUndefined();
      expect(
        alpha.handleMessage("peer-bravo", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "VOTE_BOT_TAKEOVER",
          turn: 1,
          targetFactionId: "clan-dag",
          voterPeerId: "peer-bravo"
        }).violation
      ).toBeUndefined();
      expect(alpha.getSnapshot().phase).toBe("DESYNCED");
      expect(alpha.getSnapshot().desyncInfo?.peerId).toBe("peer-charlie");

      // Now evict peer-charlie (with 3 remaining humans: alpha, bravo, charlie -> 2/2 votes needed) -> clears DESYNCED!
      expect(alpha.voteBotTakeover("clan-cormac").violation).toBeUndefined();
      expect(
        alpha.handleMessage("peer-bravo", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "VOTE_BOT_TAKEOVER",
          turn: 1,
          targetFactionId: "clan-cormac",
          voterPeerId: "peer-bravo"
        }).violation
      ).toBeUndefined();
      expect(alpha.getSnapshot().phase).toBe("PLANNING");
      expect(alpha.getSnapshot().desyncInfo).toBeNull();
    }
  });

  it("Carbon Pass 12 NECESSARY #1: sole surviving majority coordinator peer-bravo extends past Turn 2 majority to resync lagging peer-charlie to Turn 3 via cryptographic turnHashChain anchor", () => {
    const { sessions } = make4PeerSessions(79938);
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // Turn 1 -> Turn 2 on {bravo, delta} (evicting alpha), while charlie stays at Turn 1
    const bCommit1 = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0]!;
    const cCommit1 = charlie.submitLocalTurn([], deterministicNonce("peer-charlie", 1)).outbound[0]!;
    const dCommit1 = delta.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0]!;
    bravo.handleMessage("peer-charlie", cCommit1);
    bravo.handleMessage("peer-delta", dCommit1);
    delta.handleMessage("peer-bravo", bCommit1);
    delta.handleMessage("peer-charlie", cCommit1);
    const bVote1 = bravo.voteBotTakeover("clan-alf").outbound[0]!;
    const dVote1 = delta.voteBotTakeover("clan-alf").outbound[0]!;
    const bAfterV = bravo.handleMessage("peer-delta", dVote1);
    const dAfterV = delta.handleMessage("peer-bravo", bVote1);
    const cReveal1: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 1,
      peerId: "peer-charlie",
      factionId: "clan-cormac",
      commands: [],
      nonce: deterministicNonce("peer-charlie", 1)
    };
    pumpMesh(sessions, new Set<PeerId>(["peer-bravo", "peer-delta"]), [
      ...bAfterV.outbound.map((msg) => ({ from: "peer-bravo" as PeerId, msg })),
      ...dAfterV.outbound.map((msg) => ({ from: "peer-delta" as PeerId, msg })),
      { from: "peer-charlie", msg: cReveal1 }
    ]);
    expect(bravo.getSnapshot().turn).toBe(2);
    expect(delta.getSnapshot().turn).toBe(2);
    expect(charlie.getSnapshot().turn).toBe(1);

    // Deliver Turn 2 ACKs from {bravo, delta} to charlie -> charlie holds Turn 2 majority with coordinator peer-bravo
    const bravoAck2 = bravo
      .getCurrentTurnMessages()
      .find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    const deltaAck2 = delta
      .getCurrentTurnMessages()
      .find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    expect(charlie.handleMessage("peer-bravo", bravoAck2).violation).toBeUndefined();
    expect(charlie.handleMessage("peer-delta", deltaAck2).violation).toBeUndefined();
    expect(charlie.getMajorityAheadAttestation()?.turn).toBe(2);
    expect(charlie.getMajorityAheadAttestation()?.coordinatorPeerId).toBe("peer-bravo");

    // {bravo, delta} resolve Turn 2 -> Turn 3, then delta disconnects before sending Turn 3 ACK to charlie!
    const cNonce2 = deterministicNonce("peer-charlie", 2);
    const cCommit2: TurnCommitMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_COMMIT",
      turn: 2,
      peerId: "peer-charlie",
      factionId: "clan-cormac",
      commitHash: computeTurnCommitHash(ROOM_ID, 2, "peer-charlie", "clan-cormac", [], cNonce2)
    };
    const cReveal2: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 2,
      peerId: "peer-charlie",
      factionId: "clan-cormac",
      commands: [],
      nonce: cNonce2
    };
    pumpMesh(sessions, new Set<PeerId>(["peer-bravo", "peer-delta"]), [
      ...bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 2)).outbound.map((msg) => ({
        from: "peer-bravo" as PeerId,
        msg
      })),
      ...delta.submitLocalTurn([], deterministicNonce("peer-delta", 2)).outbound.map((msg) => ({
        from: "peer-delta" as PeerId,
        msg
      })),
      { from: "peer-charlie", msg: cCommit2 },
      { from: "peer-charlie", msg: cReveal2 }
    ]);
    expect(bravo.getSnapshot().turn).toBe(3);

    // Alpha & delta disconnect from charlie (and delta from bravo); charlie only has Turn 2 majority (turnMajority for Turn 3 is null!)
    bravo.handlePeerDisconnected("peer-delta");
    charlie.handlePeerDisconnected("peer-delta");
    expect(charlie.getMajorityAheadAttestationForTurn(3)).toBeNull();
    expect(charlie.getMajorityAheadAttestation()?.turn).toBe(2);

    const req = charlie.requestReconnect().outbound[0]!;
    const bravoSnapT3 = bravo
      .handleMessage("peer-charlie", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(bravoSnapT3).toBeDefined();
    expect(bravoSnapT3.state.turn).toBe(3);

    // 0. While peer-alpha is STILL CONNECTED on charlie (>1 connected remote humans), unattested Turn 3 extension is BLOCKED!
    expect(charlie.handleMessage("peer-bravo", bravoSnapT3).violation?.code).toBe(
      "INVALID_SNAPSHOT"
    );
    expect(charlie.getSnapshot().turn).toBe(1);

    // Now alpha also disconnects on charlie, leaving peer-bravo as the sole-surviving connected remote human
    charlie.handlePeerDisconnected("peer-alpha");

    // 1. Tampered Turn 3 chain whose Turn 2 entry does NOT match Turn 2 majority anchor -> REJECTED!
    const forgedT2State: GameState = {
      ...bravoSnapT3.state,
      turn: 2,
      factions: bravoSnapT3.state.factions.map((f) =>
        f.id === "clan-bjorn" ? { ...f, renown: f.renown + 444 } : f
      )
    };
    const forgedT2Entry = appendTurnHashChainEntry(
      [bravoSnapT3.turnHashChain[0]!],
      forgedT2State,
      "5".repeat(64)
    );
    const forgedT3Entry = appendTurnHashChainEntry(
      [bravoSnapT3.turnHashChain[0]!, forgedT2Entry],
      bravoSnapT3.state,
      "6".repeat(64)
    );
    const tamperedT3Res = charlie.handleMessage("peer-bravo", {
      ...bravoSnapT3,
      turnHashChain: [bravoSnapT3.turnHashChain[0]!, forgedT2Entry, forgedT3Entry]
    });
    expect(tamperedT3Res.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(tamperedT3Res.snapshotApplied).toBeUndefined();
    expect(charlie.getSnapshot().turn).toBe(1);

    // 2. Non-coordinator peer-delta sending Turn 3 snapshot while bravo is majority coordinator -> REJECTED!
    const deltaSnapT3: SnapshotSyncMessage = {
      ...bravoSnapT3,
      fromCoordinatorId: "peer-delta",
      slots: bravoSnapT3.slots.map((s) =>
        s.peerId === "peer-delta" ? { ...s, connectionState: "CONNECTED" } : s
      )
    };
    expect(charlie.handleMessage("peer-delta", deltaSnapT3).violation?.code).toBe(
      "INVALID_SNAPSHOT"
    );

    // 3. Genuine Turn 3 SNAPSHOT_SYNC from sole surviving majority coordinator peer-bravo -> ACCEPTED!
    const extendRes = charlie.handleMessage("peer-bravo", bravoSnapT3);
    expect(extendRes.violation).toBeUndefined();
    expect(extendRes.snapshotApplied).toBe(true);
    expect(charlie.getSnapshot().turn).toBe(3);
    expect(charlie.getSnapshot().stateHash).toBe(bravo.getSnapshot().stateHash);
  });

  it("Carbon Pass 13 MAJOR #1: restricts majority extension strictly to sole-surviving connected remote human (even if outside disconnected majority subset) and blocks evicting active localPeerId to BOT", () => {
    const { sessions, slots } = make4PeerSessions(79941);
    const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // Turn 1 -> Turn 2 on {alpha, bravo, delta}, while charlie stays at Turn 1
    const cNonce1 = deterministicNonce("peer-charlie", 1);
    const cCommit1 = charlie.submitLocalTurn([], cNonce1).outbound[0]!;
    const cReveal1: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 1,
      peerId: "peer-charlie",
      factionId: "clan-cormac",
      commands: [],
      nonce: cNonce1
    };
    const q1: Array<{ from: PeerId; msg: P2PWireMessage }> = [
      { from: "peer-charlie", msg: cCommit1 },
      { from: "peer-charlie", msg: cReveal1 }
    ];
    for (const pid of ["peer-alpha", "peer-bravo", "peer-delta"] as const) {
      for (const m of sessions.get(pid)!.submitLocalTurn([], deterministicNonce(pid, 1)).outbound) {
        q1.push({ from: pid, msg: m });
      }
    }
    pumpMesh(sessions, new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-delta"]), q1);
    expect(alpha.getSnapshot().turn).toBe(2);
    expect(bravo.getSnapshot().turn).toBe(2);
    expect(delta.getSnapshot().turn).toBe(2);
    expect(charlie.getSnapshot().turn).toBe(1);

    // ONLY {alpha, delta} send Turn 2 ACKs to charlie (bravo is NOT in highestMajority.attestors!)
    const alphaAck2 = alpha
      .getCurrentTurnMessages()
      .find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    const deltaAck2 = delta
      .getCurrentTurnMessages()
      .find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    expect(charlie.handleMessage("peer-alpha", alphaAck2).violation).toBeUndefined();
    expect(charlie.handleMessage("peer-delta", deltaAck2).violation).toBeUndefined();
    expect(charlie.getMajorityAheadAttestation()?.turn).toBe(2);
    expect(charlie.getMajorityAheadAttestation()?.attestors).toEqual(["peer-alpha", "peer-delta"]);
    expect(charlie.getMajorityAheadAttestation()?.coordinatorPeerId).toBe("peer-alpha");

    // Advance {alpha, bravo, delta} Turn 2 -> Turn 3 (using charlie's Turn 2 commit/reveal)
    const cNonce2 = deterministicNonce("peer-charlie", 2);
    const cCommit2: TurnCommitMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_COMMIT",
      turn: 2,
      peerId: "peer-charlie",
      factionId: "clan-cormac",
      commitHash: computeTurnCommitHash(ROOM_ID, 2, "peer-charlie", "clan-cormac", [], cNonce2)
    };
    const cReveal2: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 2,
      peerId: "peer-charlie",
      factionId: "clan-cormac",
      commands: [],
      nonce: cNonce2
    };
    const q2: Array<{ from: PeerId; msg: P2PWireMessage }> = [
      { from: "peer-charlie", msg: cCommit2 },
      { from: "peer-charlie", msg: cReveal2 }
    ];
    for (const pid of ["peer-alpha", "peer-bravo", "peer-delta"] as const) {
      for (const m of sessions.get(pid)!.submitLocalTurn([], deterministicNonce(pid, 2)).outbound) {
        q2.push({ from: pid, msg: m });
      }
    }
    pumpMesh(sessions, new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-delta"]), q2);
    expect(bravo.getSnapshot().turn).toBe(3);

    // Alpha and delta disconnect from bravo; bravo is now sole surviving connected peer on bravo's side
    bravo.handlePeerDisconnected("peer-alpha");
    bravo.handlePeerDisconnected("peer-delta");

    // 1. On charlie, while >1 remote human is STILL CONNECTED (alpha + bravo + delta), bravo's Turn 3 extension MUST be rejected!
    const req = charlie.requestReconnect().outbound[0]!;
    const bravoSnapT3 = bravo
      .handleMessage("peer-charlie", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(bravoSnapT3).toBeDefined();
    expect(bravoSnapT3.state.turn).toBe(3);
    expect(charlie.handleMessage("peer-bravo", bravoSnapT3).violation?.code).toBe(
      "INVALID_SNAPSHOT"
    );
    expect(charlie.getSnapshot().turn).toBe(1);

    // Disconnect only delta (alpha and bravo still connected -> 2 remote humans) -> STILL blocked!
    charlie.handlePeerDisconnected("peer-delta");
    expect(charlie.handleMessage("peer-bravo", bravoSnapT3).violation?.code).toBe(
      "INVALID_SNAPSHOT"
    );

    // Now alpha ALSO disconnects -> peer-bravo is sole-surviving connected remote human (even though highestMajority was attested by disconnected {alpha, delta}!)
    charlie.handlePeerDisconnected("peer-alpha");
    expect(charlie.getMajorityAheadAttestation()?.coordinatorPeerId).toBe("peer-alpha");

    // 2. Unattested extension MUST NOT evict active localPeerId (peer-charlie) to BOT!
    const evictingCharlieSnapT3: SnapshotSyncMessage = {
      ...bravoSnapT3,
      slots: bravoSnapT3.slots.map((s) =>
        s.factionId === "clan-cormac"
          ? {
              ...s,
              controller: "BOT",
              peerId: null,
              connectionState: "DISCONNECTED",
              botPersonality: BOT_PERSONALITIES[s.slot % BOT_PERSONALITIES.length]!
            }
          : s
      )
    };
    const evictRes = charlie.handleMessage("peer-bravo", evictingCharlieSnapT3);
    expect(evictRes.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(evictRes.snapshotApplied).toBeUndefined();
    expect(charlie.getSnapshot().turn).toBe(1);

    // 3. Genuine Turn 3 extension from sole-surviving connected peer-bravo SUCCEEDS!
    const okRes = charlie.handleMessage("peer-bravo", bravoSnapT3);
    expect(okRes.violation).toBeUndefined();
    expect(okRes.snapshotApplied).toBe(true);
    expect(charlie.getSnapshot().turn).toBe(3);
    expect(charlie.getSnapshot().stateHash).toBe(bravo.getSnapshot().stateHash);
    expect(activePeers.size).toBe(4);
  });

  it("Carbon Pass 13 MAJOR #2: 2-human match single opponent ahead STATE_HASH_ACK(T+1) NEVER forms remote majority attestation", () => {
    const slots2: PeerSlot[] = make4PeerSlots().slice(0, 2);
    const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
    const initialState = createInitialState(
      {
        seed: 79942,
        mapId: TWIN_FJORDS_MAP.id,
        factions: slots2.map((s) => ({
          id: s.factionId,
          name: s.factionName,
          isHuman: true
        }))
      },
      hexMap
    );
    const alpha = new P2PTurnSyncSession({
      roomId: ROOM_ID,
      localPeerId: "peer-alpha",
      mapDefinition: TWIN_FJORDS_MAP,
      hexMap,
      slots: slots2,
      initialState
    });
    const bravo = new P2PTurnSyncSession({
      roomId: ROOM_ID,
      localPeerId: "peer-bravo",
      mapDefinition: TWIN_FJORDS_MAP,
      hexMap,
      slots: slots2,
      initialState
    });

    // Single remote human bravo sends Turn 2 (and Turn 3) STATE_HASH_ACK to alpha at Turn 1
    expect(
      alpha.handleMessage("peer-bravo", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: "peer-bravo",
        stateHash: "1".repeat(64),
        chainHash: "2".repeat(64),
        slotsHash: computeSlotsHash(bravo.getSnapshot().slots)
      }).violation
    ).toBeUndefined();
    expect(alpha.hasMajorityAheadAck()).toBe(false);
    expect(alpha.getMajorityAheadAttestation()).toBeNull();
    expect(alpha.getMajorityAheadAttestationForTurn(2)).toBeNull();

    expect(
      alpha.handleMessage("peer-bravo", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 3,
        peerId: "peer-bravo",
        stateHash: "3".repeat(64),
        chainHash: "4".repeat(64),
        slotsHash: computeSlotsHash(bravo.getSnapshot().slots)
      }).violation
    ).toBeUndefined();
    expect(alpha.hasMajorityAheadAck()).toBe(false);
    expect(alpha.getMajorityAheadAttestation()).toBeNull();
    expect(alpha.getMajorityAheadAttestationForTurn(3)).toBeNull();
  });

  it("Carbon Pass 13 MAJOR #3: preserves current-turn TURN_COMMITs and TURN_REVEALs while DESYNCED and re-emits local TURN_COMMIT on DESYNCED auto-clear to resolve Turn T cleanly without deadlock", () => {
    const { sessions, slots } = make4PeerSessions(79943);
    const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // Advance Turn 1 -> Turn 2
    const q1: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const slot of slots) {
      for (const m of sessions
        .get(slot.peerId!)!
        .submitLocalTurn([], deterministicNonce(slot.peerId!, 1)).outbound) {
        q1.push({ from: slot.peerId!, msg: m });
      }
    }
    pumpMesh(sessions, activePeers, q1);
    expect(alpha.getSnapshot().turn).toBe(2);

    // Alpha commits Turn 2 BEFORE getting desynced (its TURN_COMMIT hasn't reached charlie yet!)
    const alphaCommit2Step = alpha.submitLocalTurn([], deterministicNonce("peer-alpha", 2));
    expect(alphaCommit2Step.violation).toBeUndefined();
    const alphaCommit2 = alphaCommit2Step.outbound.find(
      (m): m is TurnCommitMessage => m.type === "TURN_COMMIT"
    )!;

    // Bravo also commits Turn 2 BEFORE getting desynced (only alpha gets bravo's commit initially)
    const bravoCommit2Step = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 2));
    expect(bravoCommit2Step.violation).toBeUndefined();
    const bravoCommit2 = bravoCommit2Step.outbound.find(
      (m): m is TurnCommitMessage => m.type === "TURN_COMMIT"
    )!;

    // Rogue delta puts alpha, bravo, AND charlie into DESYNCED at Turn 2!
    const bogusDeltaAck2: StateHashAckMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-delta",
      stateHash: "a".repeat(64),
      chainHash: "b".repeat(64),
      slotsHash: computeSlotsHash(delta.getSnapshot().slots)
    };
    for (const honest of [alpha, bravo, charlie]) {
      expect(honest.handleMessage("peer-delta", bogusDeltaAck2).violation?.code).toBe(
        "DESYNC_DETECTED"
      );
      expect(honest.getSnapshot().phase).toBe("DESYNCED");
    }

    // While alpha & bravo are DESYNCED, bravo's TURN_COMMIT arrives at alpha (MUST be recorded, NOT dropped, and NOT resolve!)
    expect(alpha.handleMessage("peer-bravo", bravoCommit2).violation).toBeUndefined();
    expect(alpha.getSnapshot().phase).toBe("DESYNCED");
    expect(alpha.getSnapshot().committedFactions).toContain("clan-bjorn");

    // While alpha is DESYNCED, a valid Turn 2 TURN_REVEAL from bravo (matching recorded commit) is verified & stored without resolving
    const bravoReveal2: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 2,
      peerId: "peer-bravo",
      factionId: "clan-bjorn",
      commands: [],
      nonce: deterministicNonce("peer-bravo", 2)
    };
    const alphaRevWhileDesync = alpha.handleMessage("peer-bravo", bravoReveal2);
    expect(alphaRevWhileDesync.violation).toBeUndefined();
    expect(alphaRevWhileDesync.turnResolved).toBeUndefined();
    expect(alpha.getSnapshot().phase).toBe("DESYNCED");
    expect(alpha.getSnapshot().revealedFactions).toContain("clan-bjorn");

    // Note: charlie has NOT received alphaCommit2 or bravoCommit2 yet!
    expect(charlie.getSnapshot().committedFactions).toEqual([]);
    // Deliver alphaCommit2 to bravo while bravo is DESYNCED -> recorded!
    expect(bravo.handleMessage("peer-alpha", alphaCommit2).violation).toBeUndefined();
    expect(bravo.getSnapshot().committedFactions).toContain("clan-alf");

    // Now honest {alpha, bravo} vote to evict rogue peer-delta while DESYNCED!
    // When DESYNCED auto-clears on alpha & bravo, BOTH MUST re-emit their local Turn 2 TURN_COMMITs to outbound so charlie learns them!
    const activeABC = new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie"]);
    const aVote = alpha.voteBotTakeover("clan-dag");
    const bVote = bravo.voteBotTakeover("clan-dag");
    expect(aVote.violation).toBeUndefined();
    expect(bVote.violation).toBeUndefined();

    // Deliver bravo's vote to alpha -> alpha auto-clears DESYNCED and MUST include alpha's Turn 2 TURN_COMMIT in outbound!
    const aAfterBVote = alpha.handleMessage("peer-bravo", bVote.outbound[0]!);
    expect(aAfterBVote.violation).toBeUndefined();
    expect(alpha.getSnapshot().phase).toBe("PLANNING");
    expect(
      aAfterBVote.outbound.some(
        (m) => m.type === "TURN_COMMIT" && m.peerId === "peer-alpha" && m.turn === 2
      )
    ).toBe(true);

    // Pump remaining votes + re-emitted commits across {alpha, bravo, charlie}
    pumpMesh(sessions, activeABC, [
      ...aVote.outbound.map((msg) => ({ from: "peer-alpha" as PeerId, msg })),
      ...bVote.outbound.map((msg) => ({ from: "peer-bravo" as PeerId, msg })),
      ...aAfterBVote.outbound.map((msg) => ({ from: "peer-alpha" as PeerId, msg }))
    ]);

    // Charlie now cleared DESYNCED AND received BOTH alpha's and bravo's Turn 2 commits!
    expect(charlie.getSnapshot().phase).toBe("PLANNING");
    expect(charlie.getSnapshot().committedFactions).toContain("clan-alf");
    expect(charlie.getSnapshot().committedFactions).toContain("clan-bjorn");

    // Now charlie submits Turn 2 -> ALL 3 honest peers resolve Turn 2 -> Turn 3 cleanly with identical stateHash!
    const cCommit2Step = charlie.submitLocalTurn([], deterministicNonce("peer-charlie", 2));
    expect(cCommit2Step.violation).toBeUndefined();
    pumpMesh(
      sessions,
      activeABC,
      cCommit2Step.outbound.map((msg) => ({ from: "peer-charlie" as PeerId, msg }))
    );

    const expectedT3Hash = alpha.getSnapshot().stateHash;
    for (const pid of activeABC) {
      const snap = sessions.get(pid)!.getSnapshot();
      expect(snap.turn).toBe(3);
      expect(snap.phase).toBe("PLANNING");
      expect(snap.stateHash).toBe(expectedT3Hash);
    }
  });

  it("Carbon Pass 13 NECESSARY #1: preserves replayed Turn T+1 botTakeoverVotes when nextTurnAckBuffer triggers DESYNCED in resolveCurrentTurn", () => {
    const { sessions, slots } = make4PeerSessions(79944);
    const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));
    const alpha = sessions.get("peer-alpha")!;

    // Exchange Turn 1 commits and capture reveals, holding back delta's reveal from alpha
    const commits: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const slot of slots) {
      const pid = slot.peerId!;
      for (const m of sessions.get(pid)!.submitLocalTurn([], deterministicNonce(pid, 1)).outbound) {
        commits.push({ from: pid, msg: m });
      }
    }
    const reveals: Array<{ from: PeerId; msg: TurnRevealMessage }> = [];
    for (const { from, msg } of commits) {
      for (const target of activePeers) {
        if (target === from) continue;
        const r = sessions.get(target)!.handleMessage(from, msg);
        for (const out of r.outbound) {
          if (out.type === "TURN_REVEAL") {
            reveals.push({ from: target, msg: out });
          }
        }
      }
    }
    let heldDeltaReveal: TurnRevealMessage | undefined;
    for (const { from, msg } of reveals) {
      if (msg.factionId === "clan-dag") {
        heldDeltaReveal = msg;
        continue;
      }
      if (from !== "peer-alpha") {
        alpha.handleMessage(from, msg);
      }
    }
    expect(alpha.getSnapshot().turn).toBe(1);
    expect(heldDeltaReveal).toBeDefined();

    // Buffer a rogue Turn 2 ACK from peer-delta AND an honest Turn 2 VOTE_BOT_TAKEOVER from peer-bravo against clan-dag
    expect(
      alpha.handleMessage("peer-delta", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: "peer-delta",
        stateHash: "d".repeat(64),
        chainHash: "e".repeat(64),
        slotsHash: computeSlotsHash(slots)
      }).violation
    ).toBeUndefined();
    expect(
      alpha.handleMessage("peer-bravo", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "VOTE_BOT_TAKEOVER",
        turn: 2,
        targetFactionId: "clan-dag",
        voterPeerId: "peer-bravo"
      }).violation
    ).toBeUndefined();

    // Deliver delta's Turn 1 reveal -> resolves Turn 1 -> Turn 2 and enters DESYNCED via buffered rogue ACK
    const resolveStep = alpha.handleMessage("peer-delta", heldDeltaReveal!);
    expect(resolveStep.turnResolved).toBeDefined();
    expect(resolveStep.violation?.code).toBe("DESYNC_DETECTED");
    expect(alpha.getSnapshot().phase).toBe("DESYNCED");
    // Replayed Turn 2 vote from peer-bravo MUST be preserved!
    expect(alpha.getSnapshot().botTakeoverVotes).toEqual({ "clan-dag": ["peer-bravo"] });

    // Alpha casting 1 more vote reaches 2/3 quorum immediately, evicting rogue delta and clearing DESYNCED!
    const alphaVote = alpha.voteBotTakeover("clan-dag");
    expect(alphaVote.violation).toBeUndefined();
    expect(alpha.getSnapshot().phase).toBe("PLANNING");
    expect(alpha.getSnapshot().desyncInfo).toBeNull();
    expect(alpha.getSnapshot().slots.find((s) => s.factionId === "clan-dag")?.controller).toBe(
      "BOT"
    );
  });

  it("Carbon Pass 13 NECESSARY #2: accepts majority-attested SNAPSHOT_SYNC from peer-bravo even when Byzantine peer-alpha is DISCONNECTED in msg.slots but still CONNECTED in peer-charlie's stale slots", () => {
    const { sessions } = make4PeerSessions(79945);
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // Turn 1 -> Turn 2 on {alpha, bravo, delta}, while charlie stays at Turn 1
    const cNonce1 = deterministicNonce("peer-charlie", 1);
    const cCommit1 = charlie.submitLocalTurn([], cNonce1).outbound[0]!;
    const cReveal1: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 1,
      peerId: "peer-charlie",
      factionId: "clan-cormac",
      commands: [],
      nonce: cNonce1
    };
    const q1: Array<{ from: PeerId; msg: P2PWireMessage }> = [
      { from: "peer-charlie", msg: cCommit1 },
      { from: "peer-charlie", msg: cReveal1 }
    ];
    for (const pid of ["peer-alpha", "peer-bravo", "peer-delta"] as const) {
      for (const m of sessions.get(pid)!.submitLocalTurn([], deterministicNonce(pid, 1)).outbound) {
        q1.push({ from: pid, msg: m });
      }
    }
    pumpMesh(sessions, new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-delta"]), q1);
    expect(bravo.getSnapshot().turn).toBe(2);
    expect(delta.getSnapshot().turn).toBe(2);
    expect(charlie.getSnapshot().turn).toBe(1);

    // Byzantine peer-alpha disconnects from {bravo, delta} (NOT evicted -> alpha is HUMAN/DISCONNECTED in bravo/delta slots!)
    // while keeping its WebRTC connection open to peer-charlie (alpha stays HUMAN/CONNECTED in charlie's slots!)
    bravo.handlePeerDisconnected("peer-alpha");
    delta.handlePeerDisconnected("peer-alpha");
    expect(
      bravo.getSnapshot().slots.find((s) => s.peerId === "peer-alpha")?.connectionState
    ).toBe("DISCONNECTED");
    expect(
      charlie.getSnapshot().slots.find((s) => s.peerId === "peer-alpha")?.connectionState
    ).toBe("CONNECTED");

    // {bravo, delta} attest Turn 2 STATE_HASH_ACK to charlie -> turnMajority.coordinatorPeerId === "peer-bravo"
    const bravoAck2 = bravo
      .getCurrentTurnMessages()
      .find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    const deltaAck2 = delta
      .getCurrentTurnMessages()
      .find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    expect(charlie.handleMessage("peer-bravo", bravoAck2).violation).toBeUndefined();
    expect(charlie.handleMessage("peer-delta", deltaAck2).violation).toBeUndefined();
    expect(charlie.getMajorityAheadAttestation()?.coordinatorPeerId).toBe("peer-bravo");
    expect(alpha.getSnapshot().turn).toBe(2);

    // Charlie requests reconnect -> bravo sees alpha as DISCONNECTED so bravo is elected coordinator excluding charlie and sends SNAPSHOT_SYNC
    const req = charlie.requestReconnect().outbound[0]!;
    const bravoSnapT2 = bravo
      .handleMessage("peer-charlie", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(bravoSnapT2).toBeDefined();
    expect(bravoSnapT2.fromCoordinatorId).toBe("peer-bravo");

    // Charlie MUST accept bravo's majority-attested Turn 2 snapshot despite peer-alpha still being CONNECTED in charlie's stale local slots!
    const res = charlie.handleMessage("peer-bravo", bravoSnapT2);
    expect(res.violation).toBeUndefined();
    expect(res.snapshotApplied).toBe(true);
    expect(charlie.getSnapshot().turn).toBe(2);
    expect(charlie.getSnapshot().stateHash).toBe(bravo.getSnapshot().stateHash);
  });

  it("Carbon Pass 13 NECESSARY #3 (engine): auto-clearing DESYNCED via VOTE_BOT_TAKEOVER disarms awaitingReconnectSync so subsequent unsolicited SNAPSHOT_SYNC is rejected", () => {
    const { sessions, slots } = make4PeerSessions(79946);
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;

    // Rogue delta forces bravo into DESYNCED at Turn 1
    expect(
      bravo.handleMessage("peer-delta", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 1,
        peerId: "peer-delta",
        stateHash: "f".repeat(64),
        chainHash: "e".repeat(64),
        slotsHash: computeSlotsHash(slots)
      }).violation?.code
    ).toBe("DESYNC_DETECTED");
    expect(bravo.getSnapshot().phase).toBe("DESYNCED");

    // Bravo arms awaitingReconnectSync via requestReconnect() while DESYNCED
    const req = bravo.requestReconnect().outbound[0]!;

    // Before snapshot arrives, honest {alpha, bravo} evict rogue delta on BOTH alpha and bravo -> DESYNCED auto-clears!
    const bVote = bravo.voteBotTakeover("clan-dag");
    expect(bVote.violation).toBeUndefined();
    const aVote = alpha.voteBotTakeover("clan-dag");
    expect(aVote.violation).toBeUndefined();
    expect(alpha.handleMessage("peer-bravo", bVote.outbound[0]!).violation).toBeUndefined();
    expect(bravo.handleMessage("peer-alpha", aVote.outbound[0]!).violation).toBeUndefined();
    expect(bravo.getSnapshot().phase).toBe("PLANNING");
    expect(bravo.getSnapshot().desyncInfo).toBeNull();

    // Now alpha responds to the earlier reconnect request with a post-eviction Turn 1 SNAPSHOT_SYNC (100% compatible slots!)
    const alphaSnapT1 = alpha
      .handleMessage("peer-bravo", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(alphaSnapT1).toBeDefined();

    // Subsequent unsolicited SNAPSHOT_SYNC from alpha MUST be rejected because awaitingReconnectSync was disarmed!
    const lateSnapRes = bravo.handleMessage("peer-alpha", alphaSnapT1);
    expect(lateSnapRes.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(lateSnapRes.snapshotApplied).toBeUndefined();
  });

  it("Carbon Pass 14 MAJOR #1 & NECESSARY #1: accepts honest majority-kept peer-alpha when DESYNCED charlie locally evicted peer-alpha to BOT, while rejecting non-coordinator peer-delta forging lower-ID DISCONNECTED", () => {
    const { sessions, slots } = make4PeerSessions(79951);
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // Turn 1 -> Turn 2 on honest {alpha, bravo, delta} (keeping alpha as HUMAN coordinator), while charlie stays at Turn 1
    const cNonce1 = deterministicNonce("peer-charlie", 1);
    const cCommit1 = charlie.submitLocalTurn([], cNonce1).outbound[0]!;
    const cReveal1: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 1,
      peerId: "peer-charlie",
      factionId: "clan-cormac",
      commands: [],
      nonce: cNonce1
    };
    const q1: Array<{ from: PeerId; msg: P2PWireMessage }> = [
      { from: "peer-charlie", msg: cCommit1 },
      { from: "peer-charlie", msg: cReveal1 }
    ];
    for (const pid of ["peer-alpha", "peer-bravo", "peer-delta"] as const) {
      for (const m of sessions.get(pid)!.submitLocalTurn([], deterministicNonce(pid, 1)).outbound) {
        q1.push({ from: pid, msg: m });
      }
    }
    pumpMesh(sessions, new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-delta"]), q1);
    expect(alpha.getSnapshot().turn).toBe(2);
    expect(bravo.getSnapshot().turn).toBe(2);
    expect(delta.getSnapshot().turn).toBe(2);
    expect(charlie.getSnapshot().turn).toBe(1);

    // Put charlie into DESYNCED at Turn 1 and locally evict peer-alpha to BOT (leaving bravo & delta HUMAN)
    expect(
      charlie.handleMessage("peer-bravo", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 1,
        peerId: "peer-bravo",
        stateHash: "a".repeat(64),
        chainHash: "b".repeat(64),
        slotsHash: computeSlotsHash(slots)
      }).violation?.code
    ).toBe("DESYNC_DETECTED");
    expect(charlie.getSnapshot().phase).toBe("DESYNCED");
    expect(charlie.voteBotTakeover("clan-alf").violation).toBeUndefined();
    expect(
      charlie.handleMessage("peer-delta", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "VOTE_BOT_TAKEOVER",
        turn: 1,
        targetFactionId: "clan-alf",
        voterPeerId: "peer-delta"
      }).violation
    ).toBeUndefined();
    expect(charlie.getSnapshot().slots.find((s) => s.factionId === "clan-alf")?.controller).toBe(
      "BOT"
    );
    expect(charlie.getSnapshot().phase).toBe("DESYNCED");

    // Honest {bravo, delta} send Turn 2 ACKs (whose slotsHash keeps peer-alpha as HUMAN coordinator!)
    const bravoAck2 = bravo
      .getCurrentTurnMessages()
      .find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    const deltaAck2 = delta
      .getCurrentTurnMessages()
      .find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    expect(charlie.handleMessage("peer-bravo", bravoAck2).violation).toBeUndefined();
    expect(charlie.handleMessage("peer-delta", deltaAck2).violation).toBeUndefined();
    expect(charlie.getMajorityAheadAttestation()?.turn).toBe(2);
    expect(charlie.getMajorityAheadAttestation()?.attestors).toEqual(["peer-bravo", "peer-delta"]);

    const req = charlie.requestReconnect().outbound[0]!;
    const alphaSnapT2 = alpha
      .handleMessage("peer-charlie", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(alphaSnapT2).toBeDefined();
    expect(alphaSnapT2.fromCoordinatorId).toBe("peer-alpha");

    // Non-elected peer-delta forging alpha & bravo as DISCONNECTED in msg.slots while bravo is CONNECTED locally:
    // under Pass 24 MAJOR #3, attesting peer-delta's exact majority-attested Turn 2 snapshot CANNOT spoof bravo as DISCONNECTED
    // or hijack coordinatorPeerId (tested on a clone so charlie also verifies honest peer-alpha below!).
    const deltaForgedSnap: SnapshotSyncMessage = {
      ...alphaSnapT2,
      fromCoordinatorId: "peer-delta",
      slots: alphaSnapT2.slots.map((s) =>
        s.factionId === "clan-alf" || s.factionId === "clan-bjorn"
          ? { ...s, connectionState: "DISCONNECTED" }
          : s
      )
    };
    const charlieClone = new P2PTurnSyncSession({
      roomId: ROOM_ID,
      localPeerId: "peer-charlie",
      mapDefinition: TWIN_FJORDS_MAP,
      hexMap: HexMap.fromDefinition(TWIN_FJORDS_MAP),
      slots: charlie.getSnapshot().slots,
      initialState: charlie.getSnapshot().state,
      turnHashChain: charlie.getSnapshot().turnHashChain
    });
    charlieClone.handleMessage("peer-bravo", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 1,
      peerId: "peer-bravo",
      stateHash: "a".repeat(64),
      chainHash: "b".repeat(64),
      slotsHash: computeSlotsHash(slots)
    });
    charlieClone.handleMessage("peer-bravo", bravoAck2);
    charlieClone.handleMessage("peer-delta", deltaAck2);
    charlieClone.requestReconnect();
    const deltaCloneRes = charlieClone.handleMessage("peer-delta", deltaForgedSnap);
    expect(deltaCloneRes.violation).toBeUndefined();
    expect(deltaCloneRes.snapshotApplied).toBe(true);
    expect(
      charlieClone.getSnapshot().slots.find((s) => s.peerId === "peer-bravo")?.connectionState
    ).toBe("CONNECTED");
    expect(charlieClone.getSnapshot().coordinatorPeerId).toBe("peer-bravo");

    // Honest coordinator peer-alpha (kept HUMAN by majority) MUST be ACCEPTED even though charlie locally evicted alpha to BOT!
    const alphaRes = charlie.handleMessage("peer-alpha", alphaSnapT2);
    expect(alphaRes.violation).toBeUndefined();
    expect(alphaRes.snapshotApplied).toBe(true);
    expect(charlie.getSnapshot().turn).toBe(2);
    expect(charlie.getSnapshot().phase).toBe("PLANNING");
    expect(charlie.getSnapshot().slots.find((s) => s.factionId === "clan-alf")?.controller).toBe(
      "HUMAN"
    );
  });

  it("Carbon Pass 14 MAJOR #2: binds unattested majority extension strictly to highestMajority.slotsHash (blocks evicted peer self-resurrection and unilateral peer eviction)", () => {
    const { sessions } = make4PeerSessions(79952);
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // Turn 1 -> Turn 2 on {bravo, delta} evicting alpha to BOT, while charlie stays at Turn 1 (alpha still HUMAN on charlie!)
    const bCommit1 = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0]!;
    const cCommit1 = charlie.submitLocalTurn([], deterministicNonce("peer-charlie", 1)).outbound[0]!;
    const dCommit1 = delta.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0]!;
    bravo.handleMessage("peer-charlie", cCommit1);
    bravo.handleMessage("peer-delta", dCommit1);
    delta.handleMessage("peer-bravo", bCommit1);
    delta.handleMessage("peer-charlie", cCommit1);
    const bVote1 = bravo.voteBotTakeover("clan-alf").outbound[0]!;
    const dVote1 = delta.voteBotTakeover("clan-alf").outbound[0]!;
    const bAfterV = bravo.handleMessage("peer-delta", dVote1);
    const dAfterV = delta.handleMessage("peer-bravo", bVote1);
    const cReveal1: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 1,
      peerId: "peer-charlie",
      factionId: "clan-cormac",
      commands: [],
      nonce: deterministicNonce("peer-charlie", 1)
    };
    pumpMesh(sessions, new Set<PeerId>(["peer-bravo", "peer-delta"]), [
      ...bAfterV.outbound.map((msg) => ({ from: "peer-bravo" as PeerId, msg })),
      ...dAfterV.outbound.map((msg) => ({ from: "peer-delta" as PeerId, msg })),
      { from: "peer-charlie", msg: cReveal1 }
    ]);
    expect(bravo.getSnapshot().turn).toBe(2);
    expect(delta.getSnapshot().turn).toBe(2);
    expect(charlie.getSnapshot().turn).toBe(1);

    // Deliver Turn 2 majority ACKs from {bravo, delta} to charlie (slotsHash has alpha = BOT!)
    const bravoAck2 = bravo
      .getCurrentTurnMessages()
      .find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    const deltaAck2 = delta
      .getCurrentTurnMessages()
      .find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    expect(charlie.handleMessage("peer-bravo", bravoAck2).violation).toBeUndefined();
    expect(charlie.handleMessage("peer-delta", deltaAck2).violation).toBeUndefined();

    // Advance {bravo, delta} to Turn 3 cleanly (keeping same slotsHash: alpha=BOT, bravo/charlie/delta=HUMAN)
    const cNonce2 = deterministicNonce("peer-charlie", 2);
    const cCommit2: TurnCommitMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_COMMIT",
      turn: 2,
      peerId: "peer-charlie",
      factionId: "clan-cormac",
      commitHash: computeTurnCommitHash(ROOM_ID, 2, "peer-charlie", "clan-cormac", [], cNonce2)
    };
    const cReveal2: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 2,
      peerId: "peer-charlie",
      factionId: "clan-cormac",
      commands: [],
      nonce: cNonce2
    };
    pumpMesh(sessions, new Set<PeerId>(["peer-bravo", "peer-delta"]), [
      ...bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 2)).outbound.map((msg) => ({
        from: "peer-bravo" as PeerId,
        msg
      })),
      ...delta.submitLocalTurn([], deterministicNonce("peer-delta", 2)).outbound.map((msg) => ({
        from: "peer-delta" as PeerId,
        msg
      })),
      { from: "peer-charlie", msg: cCommit2 },
      { from: "peer-charlie", msg: cReveal2 }
    ]);
    expect(bravo.getSnapshot().turn).toBe(3);

    bravo.handlePeerDisconnected("peer-delta");
    const req = charlie.requestReconnect().outbound[0]!;
    const bravoSnapT3 = bravo
      .handleMessage("peer-charlie", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(bravoSnapT3).toBeDefined();

    // Subcase A: Evicted peer-alpha (still sole connected peer on charlie if bravo & delta drop!) tries to resurrect itself to HUMAN in Turn 3 extension -> REJECTED!
    charlie.handlePeerDisconnected("peer-bravo");
    charlie.handlePeerDisconnected("peer-delta");
    const resurrectedAlphaSnapT3: SnapshotSyncMessage = {
      ...bravoSnapT3,
      fromCoordinatorId: "peer-alpha",
      slots: bravoSnapT3.slots.map((s) =>
        s.factionId === "clan-alf"
          ? {
              ...s,
              controller: "HUMAN",
              peerId: "peer-alpha",
              connectionState: "CONNECTED",
              botPersonality: null
            }
          : s.factionId === "clan-bjorn"
            ? { ...s, connectionState: "DISCONNECTED" }
            : s
      )
    };
    const resurrectRes = charlie.handleMessage("peer-alpha", resurrectedAlphaSnapT3);
    expect(resurrectRes.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(resurrectRes.snapshotApplied).toBeUndefined();
    expect(charlie.getSnapshot().turn).toBe(1);

    // Subcase B: Reconnect bravo & disconnect alpha so bravo is sole surviving connected remote human;
    // bravo tries to unilaterally evict peer-delta to BOT (different slotsHash from Turn 2 majority!) -> REJECTED!
    charlie.markRemotePeerConnected("peer-bravo");
    charlie.handlePeerDisconnected("peer-alpha");
    const unilateralEvictDeltaSnapT3: SnapshotSyncMessage = {
      ...bravoSnapT3,
      slots: bravoSnapT3.slots.map((s) =>
        s.factionId === "clan-dag"
          ? {
              ...s,
              controller: "BOT",
              peerId: null,
              connectionState: "DISCONNECTED",
              botPersonality: BOT_PERSONALITIES[s.slot % BOT_PERSONALITIES.length]!
            }
          : s
      )
    };
    const evictDeltaRes = charlie.handleMessage("peer-bravo", unilateralEvictDeltaSnapT3);
    expect(evictDeltaRes.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(evictDeltaRes.snapshotApplied).toBeUndefined();
    expect(charlie.getSnapshot().turn).toBe(1);

    // Subcase C: Genuine Turn 3 extension from honest sole-surviving peer-bravo with identical slotsHash -> ACCEPTED!
    const okRes = charlie.handleMessage("peer-bravo", bravoSnapT3);
    expect(okRes.violation).toBeUndefined();
    expect(okRes.snapshotApplied).toBe(true);
    expect(charlie.getSnapshot().turn).toBe(3);
    expect(alpha.getSnapshot().turn).toBe(1);
  });

  it("Carbon Pass 14 MAJOR #3: ignores unauthenticated third-party votes in SNAPSHOT_SYNC pendingBotTakeoverVotes so Byzantine coordinator cannot forge 2/3 takeover quorum", () => {
    const { sessions } = make4PeerSessions(79953);
    const alpha = sessions.get("peer-alpha")!;
    const delta = sessions.get("peer-delta")!;

    // Delta casts a genuine local vote against clan-cormac before reconnecting
    expect(delta.voteBotTakeover("clan-cormac").violation).toBeUndefined();
    const req = delta.requestReconnect().outbound[0]!;
    const validSnap = alpha
      .handleMessage("peer-delta", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(validSnap).toBeDefined();

    // Byzantine coordinator peer-alpha injects unauthenticated third-party vote ["peer-charlie"] for clan-bjorn,
    // along with authenticated coordinator vote ["peer-alpha"] for clan-cormac? Use separate target or include local vote!
    const snapWithThirdPartyVote: SnapshotSyncMessage = {
      ...validSnap,
      pendingBotTakeoverVotes: {
        "clan-bjorn": ["peer-charlie"],
        "clan-cormac": ["peer-delta"]
      }
    };
    const applyRes = delta.handleMessage("peer-alpha", snapWithThirdPartyVote);
    expect(applyRes.violation).toBeUndefined();
    expect(applyRes.snapshotApplied).toBe(true);

    // Unauthenticated third-party vote from peer-charlie MUST NOT be installed; verified local vote from peer-delta IS preserved!
    expect(delta.getSnapshot().botTakeoverVotes["clan-bjorn"]).toBeUndefined();
    expect(delta.getSnapshot().botTakeoverVotes["clan-cormac"]).toEqual(["peer-delta"]);

    // Now Byzantine peer-alpha sends its own VOTE_BOT_TAKEOVER against clan-bjorn -> only 1/3 votes (no eviction!)
    const alphaVoteRes = delta.handleMessage("peer-alpha", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "VOTE_BOT_TAKEOVER",
      turn: 1,
      targetFactionId: "clan-bjorn",
      voterPeerId: "peer-alpha"
    });
    expect(alphaVoteRes.violation).toBeUndefined();
    expect(delta.getSnapshot().botTakeoverVotes["clan-bjorn"]).toEqual(["peer-alpha"]);
    expect(delta.getSnapshot().slots.find((s) => s.factionId === "clan-bjorn")?.controller).toBe(
      "HUMAN"
    );

    // Also verify coordinator's OWN vote in pendingBotTakeoverVotes IS installed (authenticated by DTLS sender)
    delta.requestReconnect();
    const snapWithCoordVote: SnapshotSyncMessage = {
      ...validSnap,
      pendingBotTakeoverVotes: {
        "clan-bjorn": ["peer-alpha"]
      }
    };
    const applyCoordRes = delta.handleMessage("peer-alpha", snapWithCoordVote);
    expect(applyCoordRes.violation).toBeUndefined();
    expect(applyCoordRes.snapshotApplied).toBe(true);
    expect(delta.getSnapshot().botTakeoverVotes["clan-bjorn"]).toEqual(["peer-alpha"]);
  });

  it("Carbon Pass 14 MAJOR #5: same-turn DESYNCED recovery preserves localPendingReveal and re-emits TURN_COMMIT when local state and chain actually matched", () => {
    const { sessions, slots } = make4PeerSessions(79954);
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // Honest charlie submits Turn 1 commit H1 (delivered to delta, dropped before reaching alpha/bravo)
    const cNonce1 = deterministicNonce("peer-charlie", 1);
    const cSubmit1 = charlie.submitLocalTurn([], cNonce1);
    expect(cSubmit1.violation).toBeUndefined();
    const cCommit1 = cSubmit1.outbound[0] as TurnCommitMessage;
    expect(cCommit1.type).toBe("TURN_COMMIT");
    expect(delta.handleMessage("peer-charlie", cCommit1).violation).toBeUndefined();

    // Rogue delta sends bogus Turn 1 STATE_HASH_ACK -> charlie enters DESYNCED even though stateHash & chainHash match {alpha, bravo}!
    expect(
      charlie.handleMessage("peer-delta", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 1,
        peerId: "peer-delta",
        stateHash: "f".repeat(64),
        chainHash: "e".repeat(64),
        slotsHash: computeSlotsHash(slots)
      }).violation?.code
    ).toBe("DESYNC_DETECTED");
    expect(charlie.getSnapshot().phase).toBe("DESYNCED");

    // Honest {alpha, bravo} send Turn 1 STATE_HASH_ACKs (matching charlie's actual stateHash & chainHash)
    const alphaAck1 = alpha
      .getCurrentTurnMessages()
      .find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    const bravoAck1 = bravo
      .getCurrentTurnMessages()
      .find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    expect(charlie.handleMessage("peer-alpha", alphaAck1).violation).toBeUndefined();
    expect(charlie.handleMessage("peer-bravo", bravoAck1).violation).toBeUndefined();

    // Charlie requests reconnect -> alpha sends same-turn Turn 1 SNAPSHOT_SYNC (missing charlie's commit!)
    const req = charlie.requestReconnect().outbound[0]!;
    const alphaSnapT1 = alpha
      .handleMessage("peer-charlie", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(alphaSnapT1).toBeDefined();
    expect(alphaSnapT1.pendingCommits?.["clan-cormac"]).toBeUndefined();

    const recoverRes = charlie.handleMessage("peer-alpha", alphaSnapT1);
    expect(recoverRes.violation).toBeUndefined();
    expect(recoverRes.snapshotApplied).toBe(true);
    expect(charlie.getSnapshot().phase).toBe("PLANNING");
    expect(charlie.getSnapshot().committedFactions).toContain("clan-cormac");

    // MUST re-emit the exact same TURN_COMMIT(H1) so delta never sees CONFLICTING_COMMIT!
    const reEmittedCommit = recoverRes.outbound.find(
      (m): m is TurnCommitMessage => m.type === "TURN_COMMIT"
    );
    expect(reEmittedCommit).toBeDefined();
    expect(reEmittedCommit!.commitHash).toBe(cCommit1.commitHash);
    expect(delta.handleMessage("peer-charlie", reEmittedCommit!).violation).toBeUndefined();

    // Complete Turn 1 -> Turn 2 cleanly across all 4 peers without CONFLICTING_COMMIT!
    const q: Array<{ from: PeerId; msg: P2PWireMessage }> = [
      { from: "peer-charlie", msg: reEmittedCommit! }
    ];
    for (const pid of ["peer-alpha", "peer-bravo", "peer-delta"] as const) {
      for (const m of sessions.get(pid)!.submitLocalTurn([], deterministicNonce(pid, 1)).outbound) {
        q.push({ from: pid, msg: m });
      }
    }
    pumpMesh(sessions, new Set<PeerId>(slots.map((s) => s.peerId!)), q);
    for (const pid of ["peer-alpha", "peer-bravo", "peer-charlie", "peer-delta"] as const) {
      expect(sessions.get(pid)!.getSnapshot().turn).toBe(2);
    }
  });

  it("Carbon Pass 14 NECESSARY #2, NECESSARY #3 & MINOR #1: buffers T+1 commits & ACKs while DESYNCED, replays buffered commits on DESYNCED resolveCurrentTurn, and flushes ungossiped verified reveals on DESYNCED auto-clear", () => {
    // Part A (NECESSARY #2 + #3 + MINOR #1): while DESYNCED at Turn 1, buffer Turn 2 TURN_COMMIT + Turn 2 STATE_HASH_ACK + Turn 1 verified TURN_REVEAL,
    // then auto-clear DESYNCED via VOTE_BOT_TAKEOVER -> flushes ungossiped Turn 1 reveal AND replays Turn 2 commit + ACK after Turn 1 resolves!
    {
      const { sessions, slots } = make4PeerSessions(79955);
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;

      // Exchange Turn 1 commits for alpha, bravo, charlie
      const aNonce1 = deterministicNonce("peer-alpha", 1);
      const bNonce1 = deterministicNonce("peer-bravo", 1);
      const cNonce1 = deterministicNonce("peer-charlie", 1);
      const aCommit1 = alpha.submitLocalTurn([], aNonce1).outbound[0]!;
      const bCommit1 = bravo.submitLocalTurn([], bNonce1).outbound[0]!;
      const cCommit1 = charlie.submitLocalTurn([], cNonce1).outbound[0]!;
      expect(charlie.handleMessage("peer-alpha", aCommit1).violation).toBeUndefined();
      expect(charlie.handleMessage("peer-bravo", bCommit1).violation).toBeUndefined();

      // Rogue delta puts charlie into DESYNCED at Turn 1
      expect(
        charlie.handleMessage("peer-delta", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 1,
          peerId: "peer-delta",
          stateHash: "f".repeat(64),
          chainHash: "e".repeat(64),
          slotsHash: computeSlotsHash(slots)
        }).violation?.code
      ).toBe("DESYNC_DETECTED");
      expect(charlie.getSnapshot().phase).toBe("DESYNCED");

      // While DESYNCED at Turn 1, charlie receives:
      // 1) Bravo's verified Turn 1 TURN_REVEAL (stored in verifiedRevealsByFaction, NOT gossiped while DESYNCED)
      const bReveal1: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-bravo",
        factionId: "clan-bjorn",
        commands: [],
        nonce: bNonce1
      };
      const rRevealWhileDesynced = charlie.handleMessage("peer-bravo", bReveal1);
      expect(rRevealWhileDesynced.violation).toBeUndefined();
      expect(rRevealWhileDesynced.outbound).toEqual([]);

      // 2) Bravo's future Turn 2 TURN_COMMIT (NECESSARY #2: MUST be buffered while DESYNCED!)
      const bCommit2: TurnCommitMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_COMMIT",
        turn: 2,
        peerId: "peer-bravo",
        factionId: "clan-bjorn",
        commitHash: computeTurnCommitHash(
          ROOM_ID,
          2,
          "peer-bravo",
          "clan-bjorn",
          [],
          deterministicNonce("peer-bravo", 2)
        )
      };
      expect(charlie.handleMessage("peer-bravo", bCommit2).violation).toBeUndefined();

      // 3) Bravo's future Turn 2 STATE_HASH_ACK (NECESSARY #3: MUST be buffered while DESYNCED!)
      const bFakeAck2: StateHashAckMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: "peer-bravo",
        stateHash: "9".repeat(64),
        chainHash: "8".repeat(64),
        slotsHash: computeSlotsHash(slots)
      };
      expect(charlie.handleMessage("peer-bravo", bFakeAck2).violation).toBeUndefined();

      // Auto-clear DESYNCED on charlie via VOTE_BOT_TAKEOVER (first remote vote from alpha, then local vote from charlie)
      const aVote = alpha.voteBotTakeover("clan-dag").outbound[0]!;
      expect(charlie.handleMessage("peer-alpha", aVote).violation).toBeUndefined();
      expect(charlie.getSnapshot().phase).toBe("DESYNCED");

      const cVoteRes = charlie.voteBotTakeover("clan-dag");
      expect(cVoteRes.violation).toBeUndefined();
      expect(charlie.getSnapshot().phase).toBe("REVEALING");

      // MINOR #1: bravo's verified Turn 1 reveal MUST be flushed into outbound on DESYNCED auto-clear!
      const flushedBravoReveals = cVoteRes.outbound.filter(
        (m): m is TurnRevealMessage => m.type === "TURN_REVEAL" && m.factionId === "clan-bjorn"
      );
      expect(flushedBravoReveals).toHaveLength(1);
      expect(flushedBravoReveals[0]!.nonce).toBe(bNonce1);

      // Now deliver alpha's Turn 1 reveal -> charlie resolves Turn 1 -> Turn 2!
      const aReveal1: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-alpha",
        factionId: "clan-alf",
        commands: [],
        nonce: aNonce1
      };
      const resolveRes = charlie.handleMessage("peer-alpha", aReveal1);
      expect(resolveRes.turnResolved).toBeDefined();
      expect(charlie.getSnapshot().turn).toBe(2);
      // NECESSARY #3: buffered Turn 2 mismatched ACK from bravo MUST be replayed and trigger DESYNC_DETECTED!
      expect(resolveRes.violation?.code).toBe("DESYNC_DETECTED");
      expect(charlie.getSnapshot().phase).toBe("DESYNCED");
      // NECESSARY #2: buffered Turn 2 TURN_COMMIT from bravo MUST ALSO be preserved in Turn 2 commitsByFaction!
      expect(charlie.getSnapshot().committedFactions).toContain("clan-bjorn");
      expect(cCommit1.type).toBe("TURN_COMMIT");
    }

    // Part B (MINOR #1 via handleVoteBotTakeover): incoming VOTE_BOT_TAKEOVER auto-clearing DESYNCED also flushes ungossiped verified reveals!
    {
      const { sessions, slots } = make4PeerSessions(79956);
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;

      const aCommit1 = alpha.submitLocalTurn([], deterministicNonce("peer-alpha", 1)).outbound[0]!;
      const bNonce1 = deterministicNonce("peer-bravo", 1);
      const bCommit1 = bravo.submitLocalTurn([], bNonce1).outbound[0]!;
      charlie.submitLocalTurn([], deterministicNonce("peer-charlie", 1));
      charlie.handleMessage("peer-alpha", aCommit1);
      charlie.handleMessage("peer-bravo", bCommit1);

      expect(
        charlie.handleMessage("peer-delta", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 1,
          peerId: "peer-delta",
          stateHash: "f".repeat(64),
          chainHash: "e".repeat(64),
          slotsHash: computeSlotsHash(slots)
        }).violation?.code
      ).toBe("DESYNC_DETECTED");

      // Receive verified bravo Turn 1 reveal while DESYNCED (not gossiped yet)
      const bReveal1: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-bravo",
        factionId: "clan-bjorn",
        commands: [],
        nonce: bNonce1
      };
      expect(charlie.handleMessage("peer-bravo", bReveal1).outbound).toEqual([]);

      // Charlie votes first (still DESYNCED), then alpha's incoming vote auto-clears DESYNCED!
      expect(charlie.voteBotTakeover("clan-dag").violation).toBeUndefined();
      expect(charlie.getSnapshot().phase).toBe("DESYNCED");

      const aVote = alpha.voteBotTakeover("clan-dag").outbound[0]!;
      const clearRes = charlie.handleMessage("peer-alpha", aVote);
      expect(clearRes.violation).toBeUndefined();
      expect(charlie.getSnapshot().phase).toBe("REVEALING");

      const flushedBravoReveals = clearRes.outbound.filter(
        (m): m is TurnRevealMessage => m.type === "TURN_REVEAL" && m.factionId === "clan-bjorn"
      );
      expect(flushedBravoReveals).toHaveLength(1);
    }
  });

  it("Carbon Pass 15 MAJOR #1 & MAJOR #2: handleReconnectRequest emits getCurrentTurnMessages() for all active responders without duplicate STATE_HASH_ACK, and handleSnapshotSync installs only authenticated pending state while preserving direct DTLS state and T+1 buffers", () => {
    // Subcase A: Byzantine coordinator injects forged third-party pendingCommits/pendingReveals/pendingBotTakeoverVotes;
    // receiver ignores unauthenticated third-party entries, installs coordinator's own DTLS-authenticated entries,
    // and receives genuine third-party state directly from handleReconnectRequest responders!
    {
      const { sessions, slots } = make4PeerSessions(79961);
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;
      const delta = sessions.get("peer-delta")!;

      const aNonce = deterministicNonce("peer-alpha", 1);
      const bNonce = deterministicNonce("peer-bravo", 1);
      const aCommit = alpha.submitLocalTurn([], aNonce).outbound[0] as TurnCommitMessage;
      const bCommit = bravo.submitLocalTurn([], bNonce).outbound[0] as TurnCommitMessage;
      expect(bravo.voteBotTakeover("clan-cormac").violation).toBeUndefined();
      expect(alpha.voteBotTakeover("clan-cormac").violation).toBeUndefined();

      const req = delta.requestReconnect().outbound[0]!;

      // Coordinator alpha's handleReconnectRequest emits getCurrentTurnMessages() + SNAPSHOT_SYNC with exactly ONE STATE_HASH_ACK
      const alphaResp = alpha.handleMessage("peer-delta", req);
      expect(alphaResp.violation).toBeUndefined();
      expect(alphaResp.outbound.filter((m) => m.type === "STATE_HASH_ACK")).toHaveLength(1);
      expect(alphaResp.outbound.some((m) => m.type === "TURN_COMMIT")).toBe(true);
      expect(alphaResp.outbound.some((m) => m.type === "VOTE_BOT_TAKEOVER")).toBe(true);
      const baseSnap = alphaResp.outbound.find(
        (m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC"
      )!;
      expect(baseSnap).toBeDefined();

      // Under Pass 25 MAJOR #4 (f+1 = 2 responders in N=4), bravo (#2) emits its DTLS messages + SNAPSHOT_SYNC,
      // while charlie (#3) emits only its DTLS getCurrentTurnMessages() (NO SNAPSHOT_SYNC)
      const bravoResp = bravo.handleMessage("peer-delta", req);
      expect(bravoResp.violation).toBeUndefined();
      expect(bravoResp.outbound.map((m) => m.type)).toEqual([
        "STATE_HASH_ACK",
        "TURN_COMMIT",
        "VOTE_BOT_TAKEOVER",
        "SNAPSHOT_SYNC"
      ]);
      const charlieResp = charlie.handleMessage("peer-delta", req);
      expect(charlieResp.violation).toBeUndefined();
      expect(charlieResp.outbound.map((m) => m.type)).toEqual(["STATE_HASH_ACK"]);

      // Coordinator forges third-party commit+reveal for clan-bjorn (not matching bravo's real commit!)
      const forgedBravoNonce = "forged-bravo-nonce-0000000001";
      const forgedBravoCmds: GameCommand[] = [
        { type: "RECORD_DEED", factionId: "clan-bjorn", renownDelta: 5 }
      ];
      const forgedBravoHash = computeTurnCommitHash(
        ROOM_ID,
        1,
        "peer-bravo",
        "clan-bjorn",
        forgedBravoCmds,
        forgedBravoNonce
      );
      const forgedBravoReveal: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-bravo",
        factionId: "clan-bjorn",
        commands: forgedBravoCmds,
        nonce: forgedBravoNonce
      };
      const snapWithForgedThirdParty: SnapshotSyncMessage = {
        ...baseSnap,
        pendingCommits: {
          "clan-alf": aCommit.commitHash,
          "clan-bjorn": forgedBravoHash
        },
        pendingReveals: [forgedBravoReveal],
        pendingBotTakeoverVotes: {
          "clan-cormac": ["peer-alpha"],
          "clan-bjorn": ["peer-charlie"]
        }
      };

      const applyRes = delta.handleMessage("peer-alpha", snapWithForgedThirdParty);
      expect(applyRes.violation).toBeUndefined();
      expect(applyRes.snapshotApplied).toBe(true);

      // Coordinator's own commit & vote ARE installed; unauthenticated third-party commit/reveal/vote are NOT installed!
      expect(delta.getSnapshot().committedFactions).toEqual(["clan-alf"]);
      expect(delta.getSnapshot().revealedFactions).toEqual([]);
      expect(delta.getSnapshot().botTakeoverVotes).toEqual({ "clan-cormac": ["peer-alpha"] });

      // Delivering honest bravo's DTLS-authenticated RECONNECT_REQUEST response installs bravo's REAL commit with ZERO CONFLICTING_COMMIT!
      for (const msg of bravoResp.outbound) {
        if (msg.type === "TURN_COMMIT") {
          const r = delta.handleMessage("peer-bravo", msg);
          expect(r.violation).toBeUndefined();
        }
      }
      expect(delta.getSnapshot().committedFactions).toEqual(["clan-alf", "clan-bjorn"]);
      expect(bCommit.commitHash).not.toBe(forgedBravoHash);
      expect(charlie.getSnapshot().turn).toBe(1);
      expect(slots.length).toBe(4);
    }

    // Subcase B: sameVerifiedState preserves direct DTLS third-party commits, votes, SHA-256 preimage reveals, AND T+1 buffers!
    {
      const { sessions, slots } = make4PeerSessions(79962);
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;
      const delta = sessions.get("peer-delta")!;

      const aNonce = deterministicNonce("peer-alpha", 1);
      const bNonce = deterministicNonce("peer-bravo", 1);
      const cNonce = deterministicNonce("peer-charlie", 1);
      const dNonce = deterministicNonce("peer-delta", 1);

      const aCommit = alpha.submitLocalTurn([], aNonce).outbound[0] as TurnCommitMessage;
      const bCommit = bravo.submitLocalTurn([], bNonce).outbound[0] as TurnCommitMessage;
      const cCommit = charlie.submitLocalTurn([], cNonce).outbound[0] as TurnCommitMessage;
      delta.submitLocalTurn([], dNonce);

      // Delta receives bravo & charlie commits and bravo's vote directly over DTLS
      expect(delta.handleMessage("peer-bravo", bCommit).violation).toBeUndefined();
      expect(delta.handleMessage("peer-charlie", cCommit).violation).toBeUndefined();
      const bVote = bravo.voteBotTakeover("clan-cormac").outbound[0]!;
      expect(delta.handleMessage("peer-bravo", bVote).violation).toBeUndefined();

      // Put delta into DESYNCED at Turn 1 with matching state/chain
      expect(
        delta.handleMessage("peer-charlie", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 1,
          peerId: "peer-charlie",
          stateHash: "f".repeat(64),
          chainHash: "e".repeat(64),
          slotsHash: computeSlotsHash(slots)
        }).violation?.code
      ).toBe("DESYNC_DETECTED");

      // While DESYNCED, delta collects Turn 2 buffered commit, ACK, and vote from peer-bravo
      const bCommitT2: TurnCommitMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_COMMIT",
        turn: 2,
        peerId: "peer-bravo",
        factionId: "clan-bjorn",
        commitHash: computeTurnCommitHash(
          ROOM_ID,
          2,
          "peer-bravo",
          "clan-bjorn",
          [],
          deterministicNonce("peer-bravo", 2)
        )
      };
      const bVoteT2: VoteBotTakeoverMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "VOTE_BOT_TAKEOVER",
        turn: 2,
        targetFactionId: "clan-cormac",
        voterPeerId: "peer-bravo"
      };
      expect(delta.handleMessage("peer-bravo", bCommitT2).violation).toBeUndefined();
      expect(delta.handleMessage("peer-bravo", bVoteT2).violation).toBeUndefined();

      // Honest {alpha, bravo} attest same Turn 1 state/chain -> delta requests reconnect
      const alphaAck1 = alpha
        .getCurrentTurnMessages()
        .find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      const bravoAck1 = bravo
        .getCurrentTurnMessages()
        .find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      expect(delta.handleMessage("peer-alpha", alphaAck1).violation).toBeUndefined();
      expect(delta.handleMessage("peer-bravo", bravoAck1).violation).toBeUndefined();

      const req = delta.requestReconnect().outbound[0]!;
      const baseSnap = alpha
        .handleMessage("peer-delta", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;

      // Snapshot includes SHA-256 preimage-proven reveal for charlie (matching directly-received cCommit!)
      // and attempts to substitute forged hash for bravo, while omitting bravo's vote
      const forgedBravoHash = "a".repeat(64);
      const genuineCharlieReveal: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-charlie",
        factionId: "clan-cormac",
        commands: [],
        nonce: cNonce
      };
      const snapRes = delta.handleMessage("peer-alpha", {
        ...baseSnap,
        pendingCommits: {
          "clan-alf": aCommit.commitHash,
          "clan-bjorn": forgedBravoHash,
          "clan-cormac": cCommit.commitHash
        },
        pendingReveals: [genuineCharlieReveal],
        pendingBotTakeoverVotes: {}
      });
      expect(snapRes.violation).toBeUndefined();
      expect(snapRes.snapshotApplied).toBe(true);

      // Charlie's SHA-256 preimage reveal IS installed, bravo's direct DTLS vote IS preserved!
      expect(delta.getSnapshot().revealedFactions).toContain("clan-cormac");
      expect(delta.getSnapshot().botTakeoverVotes["clan-cormac"]).toEqual(["peer-bravo"]);

      // Delivering bravo's genuine reveal (matching directly-received bCommit, NOT forgedBravoHash!) and alpha's reveal resolves Turn 1 -> Turn 2!
      const bReveal: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-bravo",
        factionId: "clan-bjorn",
        commands: [],
        nonce: bNonce
      };
      const aReveal: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-alpha",
        factionId: "clan-alf",
        commands: [],
        nonce: aNonce
      };
      expect(delta.handleMessage("peer-bravo", bReveal).violation).toBeUndefined();
      const resolveRes = delta.handleMessage("peer-alpha", aReveal);
      expect(resolveRes.violation).toBeUndefined();
      expect(resolveRes.turnResolved).toBeDefined();
      expect(delta.getSnapshot().turn).toBe(2);
      // Preserved T+1 buffers from before sameVerifiedState snapshot MUST have replayed into Turn 2!
      expect(delta.getSnapshot().committedFactions).toContain("clan-bjorn");
      expect(delta.getSnapshot().botTakeoverVotes["clan-cormac"]).toEqual(["peer-bravo"]);
    }

    // Subcase C: Catch-up msg.state.turn === prevTurn + 1 preserves directly-buffered nextTurnCommitBuffer + SHA-256 reveal + nextTurnVoteBuffer,
    // while ignoring unauthenticated third-party commits/votes in snapshot!
    {
      const { sessions, slots } = make4PeerSessions(79963);
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;
      const delta = sessions.get("peer-delta")!;

      // Advance {alpha, bravo, charlie} Turn 1 -> Turn 2 using delta's Turn 1 commit+reveal while delta stays at Turn 1
      const dNonce1 = deterministicNonce("peer-delta", 1);
      const dCommit1 = delta.submitLocalTurn([], dNonce1).outbound[0]!;
      const dReveal1: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-delta",
        factionId: "clan-dag",
        commands: [],
        nonce: dNonce1
      };
      const q1: Array<{ from: PeerId; msg: P2PWireMessage }> = [
        { from: "peer-delta", msg: dCommit1 },
        { from: "peer-delta", msg: dReveal1 }
      ];
      for (const pid of ["peer-alpha", "peer-bravo", "peer-charlie"] as const) {
        for (const m of sessions.get(pid)!.submitLocalTurn([], deterministicNonce(pid, 1)).outbound) {
          q1.push({ from: pid, msg: m });
        }
      }
      pumpMesh(sessions, new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie"]), q1);
      expect(alpha.getSnapshot().turn).toBe(2);
      expect(delta.getSnapshot().turn).toBe(1);

      // On Turn 2, bravo commits and votes against clan-cormac; charlie commits; both send to alpha,
      // while ONLY bravo's Turn 2 commit & vote reach Turn-1 delta directly (buffered in nextTurn buffers!)
      const bNonce2 = deterministicNonce("peer-bravo", 2);
      const bCommit2 = bravo.submitLocalTurn([], bNonce2).outbound[0] as TurnCommitMessage;
      const bVote2 = bravo.voteBotTakeover("clan-cormac").outbound[0] as VoteBotTakeoverMessage;
      const cCommit2 = charlie
        .submitLocalTurn([], deterministicNonce("peer-charlie", 2))
        .outbound[0] as TurnCommitMessage;

      expect(delta.handleMessage("peer-bravo", bCommit2).violation).toBeUndefined();
      expect(delta.handleMessage("peer-bravo", bVote2).violation).toBeUndefined();

      // Deliver Turn 2 majority ACKs from {alpha, bravo} to delta
      for (const pid of ["peer-alpha", "peer-bravo"] as const) {
        const ack2 = sessions
          .get(pid)!
          .getCurrentTurnMessages()
          .find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
        expect(delta.handleMessage(pid, ack2).violation).toBeUndefined();
      }

      const req = delta.requestReconnect().outbound[0]!;
      const baseSnapT2 = alpha
        .handleMessage("peer-delta", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      const bReveal2: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 2,
        peerId: "peer-bravo",
        factionId: "clan-bjorn",
        commands: [],
        nonce: bNonce2
      };

      const catchupRes = delta.handleMessage("peer-alpha", {
        ...baseSnapT2,
        pendingCommits: {
          "clan-bjorn": bCommit2.commitHash,
          "clan-cormac": cCommit2.commitHash
        },
        pendingReveals: [bReveal2],
        pendingBotTakeoverVotes: {}
      });
      expect(catchupRes.violation).toBeUndefined();
      expect(catchupRes.snapshotApplied).toBe(true);
      expect(delta.getSnapshot().turn).toBe(2);
      // Bravo's buffered Turn 2 commit, SHA-256 preimage reveal, and buffered Turn 2 vote ARE preserved;
      // unauthenticated charlie Turn 2 commit is NOT installed!
      expect(delta.getSnapshot().committedFactions).toEqual(["clan-bjorn"]);
      expect(delta.getSnapshot().revealedFactions).toEqual(["clan-bjorn"]);
      expect(delta.getSnapshot().botTakeoverVotes).toEqual({ "clan-cormac": ["peer-bravo"] });
      expect(slots.length).toBe(4);
    }
  });

  it("Carbon Pass 15 MAJOR #3 (engine): transitioning into DESYNCED immediately disarms pre-DESYNCED awaitingReconnectSync and superseded reconnect grace", () => {
    // Part A: via handleStateHashAck
    {
      const { sessions, slots } = make4PeerSessions(79964);
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;

      // Pre-DESYNCED reconnect request arms awaitingReconnectSync
      const preReq = bravo.requestReconnect().outbound[0]!;
      const alphaSnap = alpha
        .handleMessage("peer-bravo", preReq)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      expect(alphaSnap).toBeDefined();

      // Transition from PLANNING -> DESYNCED via mismatching STATE_HASH_ACK -> MUST disarm awaitingReconnectSync!
      const desyncRes = bravo.handleMessage("peer-delta", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 1,
        peerId: "peer-delta",
        stateHash: "f".repeat(64),
        chainHash: "e".repeat(64),
        slotsHash: computeSlotsHash(slots)
      });
      expect(desyncRes.violation?.code).toBe("DESYNC_DETECTED");
      expect(bravo.getSnapshot().phase).toBe("DESYNCED");

      // Pre-DESYNCED in-flight SNAPSHOT_SYNC MUST now be REJECTED as unsolicited!
      const snapRes = bravo.handleMessage("peer-alpha", alphaSnap);
      expect(snapRes.violation?.code).toBe("INVALID_SNAPSHOT");
      expect(snapRes.violation?.detail).toContain("Unsolicited SNAPSHOT_SYNC");
      expect(snapRes.snapshotApplied).toBeUndefined();
      expect(bravo.getSnapshot().phase).toBe("DESYNCED");
    }

    // Part B: via resolveCurrentTurn buffered ACK entering DESYNCED (clears lastSupersededReconnectFromTurn too!)
    {
      const { sessions, slots } = make4PeerSessions(79965);
      const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;

      // Arm awaitingReconnectSync on Turn 1 and capture Turn 1 snapshot from alpha
      const reqT1 = bravo.requestReconnect().outbound[0]!;
      const snapT1 = alpha
        .handleMessage("peer-bravo", reqT1)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;

      // Exchange Turn 1 commits & reveals, holding back delta's reveal from bravo
      const commits: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const slot of slots) {
        const pid = slot.peerId!;
        for (const m of sessions.get(pid)!.submitLocalTurn([], deterministicNonce(pid, 1)).outbound) {
          commits.push({ from: pid, msg: m });
        }
      }
      const reveals: Array<{ from: PeerId; msg: TurnRevealMessage }> = [];
      for (const { from, msg } of commits) {
        for (const target of activePeers) {
          if (target === from) continue;
          const r = sessions.get(target)!.handleMessage(from, msg);
          for (const out of r.outbound) {
            if (out.type === "TURN_REVEAL") reveals.push({ from: target, msg: out });
          }
        }
      }
      let deltaReveal: TurnRevealMessage | undefined;
      for (const { from, msg } of reveals) {
        if (msg.factionId === "clan-dag") {
          deltaReveal = msg;
          continue;
        }
        if (from !== "peer-bravo") bravo.handleMessage(from, msg);
      }

      // Buffer rogue Turn 2 ACK on bravo -> when Turn 1 resolves, bravo transitions to Turn 2 DESYNCED
      expect(
        bravo.handleMessage("peer-delta", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 2,
          peerId: "peer-delta",
          stateHash: "d".repeat(64),
          chainHash: "e".repeat(64),
          slotsHash: computeSlotsHash(slots)
        }).violation
      ).toBeUndefined();

      const resolveRes = bravo.handleMessage("peer-delta", deltaReveal!);
      expect(resolveRes.turnResolved).toBeDefined();
      expect(resolveRes.violation?.code).toBe("DESYNC_DETECTED");
      expect(bravo.getSnapshot().phase).toBe("DESYNCED");

      // Stale Turn 1 snapshot MUST be rejected (not silently absorbed by superseded grace!)
      const lateSnapRes = bravo.handleMessage("peer-alpha", snapT1);
      expect(lateSnapRes.violation?.code).toBe("INVALID_SNAPSHOT");
      expect(lateSnapRes.violation?.detail).toContain("Unsolicited SNAPSHOT_SYNC");
    }
  });

  it("Carbon Pass 15 MAJOR #4 & NECESSARY #2: DESYNCED records originally-human ACKs for majority recovery, and forbids unattested extension when DESYNCED, offending, conflicting at majority turn, or another remote peer is CONNECTED", () => {
    // Part A (MAJOR #4): DESYNCED charlie locally evicted honest peer-alpha to BOT;
    // {peer-alpha, peer-bravo} (2/3 of originally-human remote peers) STILL form majority attestation and recover charlie!
    {
      const { sessions, slots } = make4PeerSessions(79966);
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;
      const delta = sessions.get("peer-delta")!;

      // Honest {alpha, bravo, delta} advance Turn 1 -> Turn 2 (alpha stays HUMAN coordinator), charlie stays at Turn 1
      const cNonce1 = deterministicNonce("peer-charlie", 1);
      const cCommit1 = charlie.submitLocalTurn([], cNonce1).outbound[0]!;
      const cReveal1: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-charlie",
        factionId: "clan-cormac",
        commands: [],
        nonce: cNonce1
      };
      const q1: Array<{ from: PeerId; msg: P2PWireMessage }> = [
        { from: "peer-charlie", msg: cCommit1 },
        { from: "peer-charlie", msg: cReveal1 }
      ];
      for (const pid of ["peer-alpha", "peer-bravo", "peer-delta"] as const) {
        for (const m of sessions.get(pid)!.submitLocalTurn([], deterministicNonce(pid, 1)).outbound) {
          q1.push({ from: pid, msg: m });
        }
      }
      pumpMesh(sessions, new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-delta"]), q1);
      expect(alpha.getSnapshot().turn).toBe(2);
      expect(bravo.getSnapshot().turn).toBe(2);

      // Charlie enters DESYNCED at Turn 1 and locally evicts honest peer-alpha to BOT
      expect(
        charlie.handleMessage("peer-delta", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 1,
          peerId: "peer-delta",
          stateHash: "f".repeat(64),
          chainHash: "e".repeat(64),
          slotsHash: computeSlotsHash(slots)
        }).violation?.code
      ).toBe("DESYNC_DETECTED");
      expect(charlie.voteBotTakeover("clan-alf").violation).toBeUndefined();
      expect(
        charlie.handleMessage("peer-bravo", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "VOTE_BOT_TAKEOVER",
          turn: 1,
          targetFactionId: "clan-alf",
          voterPeerId: "peer-bravo"
        }).violation
      ).toBeUndefined();
      expect(charlie.getSnapshot().slots.find((s) => s.factionId === "clan-alf")?.controller).toBe(
        "BOT"
      );
      expect(charlie.getSnapshot().phase).toBe("DESYNCED");

      // Now ONLY {peer-alpha (locally evicted BOT!), peer-bravo} send Turn 2 ACKs to DESYNCED charlie (delta is silent/Byzantine!)
      const alphaAck2 = alpha
        .getCurrentTurnMessages()
        .find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      const bravoAck2 = bravo
        .getCurrentTurnMessages()
        .find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      expect(charlie.handleMessage("peer-alpha", alphaAck2).violation).toBeUndefined();
      expect(charlie.handleMessage("peer-bravo", bravoAck2).violation).toBeUndefined();

      // Majority MUST be formed from {peer-alpha, peer-bravo} (2/3 originally-human remote peers)!
      const att = charlie.getMajorityAheadAttestation();
      expect(att?.turn).toBe(2);
      expect(att?.attestors).toEqual(["peer-alpha", "peer-bravo"]);

      // Charlie recovers cleanly from honest coordinator peer-alpha!
      const req = charlie.requestReconnect().outbound[0]!;
      const alphaSnapT2 = alpha
        .handleMessage("peer-charlie", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      const recoverRes = charlie.handleMessage("peer-alpha", alphaSnapT2);
      expect(recoverRes.violation).toBeUndefined();
      expect(recoverRes.snapshotApplied).toBe(true);
      expect(charlie.getSnapshot().turn).toBe(2);
      expect(charlie.getSnapshot().phase).toBe("PLANNING");
      expect(charlie.getSnapshot().slots.find((s) => s.factionId === "clan-alf")?.controller).toBe(
        "HUMAN"
      );
      expect(delta.getSnapshot().turn).toBe(2);
    }

    // Part B (NECESSARY #2): Strict unattested extension safety
    {
      const { sessions, slots } = make4PeerSessions(79967);
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;
      const delta = sessions.get("peer-delta")!;

      // Advance {alpha, bravo, delta} Turn 1 -> Turn 2 -> Turn 3 while charlie stays at Turn 1
      for (const turn of [1, 2] as const) {
        const cNonce = deterministicNonce("peer-charlie", turn);
        const cCommit: TurnCommitMessage =
          turn === 1
            ? (charlie.submitLocalTurn([], cNonce).outbound[0] as TurnCommitMessage)
            : {
                protocolVersion: MP_PROTOCOL_VERSION,
                roomId: ROOM_ID,
                type: "TURN_COMMIT",
                turn: 2,
                peerId: "peer-charlie",
                factionId: "clan-cormac",
                commitHash: computeTurnCommitHash(
                  ROOM_ID,
                  2,
                  "peer-charlie",
                  "clan-cormac",
                  [],
                  cNonce
                )
              };
        const cReveal: TurnRevealMessage = {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "TURN_REVEAL",
          turn,
          peerId: "peer-charlie",
          factionId: "clan-cormac",
          commands: [],
          nonce: cNonce
        };
        const q: Array<{ from: PeerId; msg: P2PWireMessage }> = [
          { from: "peer-charlie", msg: cCommit },
          { from: "peer-charlie", msg: cReveal }
        ];
        for (const pid of ["peer-alpha", "peer-bravo", "peer-delta"] as const) {
          for (const m of sessions.get(pid)!.submitLocalTurn([], deterministicNonce(pid, turn)).outbound) {
            q.push({ from: pid, msg: m });
          }
        }
        pumpMesh(sessions, new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-delta"]), q);
        if (turn === 1) {
          // Deliver Turn 2 majority ACKs from {alpha, delta} to charlie
          for (const pid of ["peer-alpha", "peer-delta"] as const) {
            const ack2 = sessions
              .get(pid)!
              .getCurrentTurnMessages()
              .find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
            expect(charlie.handleMessage(pid, ack2).violation).toBeUndefined();
          }
        }
      }
      expect(bravo.getSnapshot().turn).toBe(3);

      bravo.handlePeerDisconnected("peer-alpha");
      bravo.handlePeerDisconnected("peer-delta");
      const req0 = charlie.requestReconnect().outbound[0]!;
      const bravoSnapT3 = bravo
        .handleMessage("peer-charlie", req0)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      expect(bravoSnapT3).toBeDefined();

      // Condition 3: bravo sent a CONFLICTING Turn 2 ACK (disagreeing with {alpha, delta}'s Turn 2 majority!),
      // then alpha & delta disconnect so bravo is sole surviving connected peer -> unattested Turn 3 extension MUST be FORBIDDEN!
      expect(
        charlie.handleMessage("peer-bravo", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 2,
          peerId: "peer-bravo",
          stateHash: "9".repeat(64),
          chainHash: "8".repeat(64),
          slotsHash: computeSlotsHash(slots)
        }).violation
      ).toBeUndefined();
      charlie.handlePeerDisconnected("peer-alpha");
      charlie.handlePeerDisconnected("peer-delta");
      expect(charlie.handleMessage("peer-bravo", bravoSnapT3).violation?.code).toBe(
        "INVALID_SNAPSHOT"
      );
      expect(charlie.getSnapshot().turn).toBe(1);

      // Condition 1: Even when sender has NO conflicting Turn 2 ACK and is sole connected remote peer,
      // if charlie is DESYNCED, unattested Turn 3 extension MUST be FORBIDDEN!
      const bravoAck2Matches = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK" as const,
        turn: 2,
        peerId: "peer-bravo" as PeerId,
        stateHash: charlie.getMajorityAheadAttestation()!.stateHash,
        chainHash: charlie.getMajorityAheadAttestation()!.chainHash,
        slotsHash: charlie.getMajorityAheadAttestation()!.slotsHash
      };
      expect(charlie.handleMessage("peer-bravo", bravoAck2Matches).violation).toBeUndefined();
      expect(
        charlie.handleMessage("peer-delta", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 1,
          peerId: "peer-delta",
          stateHash: "f".repeat(64),
          chainHash: "e".repeat(64),
          slotsHash: computeSlotsHash(slots)
        }).violation?.code
      ).toBe("DESYNC_DETECTED");
      expect(charlie.getSnapshot().phase).toBe("DESYNCED");
      charlie.requestReconnect();
      expect(charlie.handleMessage("peer-bravo", bravoSnapT3).violation?.code).toBe(
        "INVALID_SNAPSHOT"
      );
      expect(charlie.getSnapshot().turn).toBe(1);

      // Condition 4: In PLANNING (non-DESYNCED), if msg.slots still claims another remote peer is CONNECTED,
      // unattested Turn 3 extension MUST be FORBIDDEN!
      const { sessions: s2 } = make4PeerSessions(79967);
      const a2 = s2.get("peer-alpha")!;
      const b2 = s2.get("peer-bravo")!;
      const c2 = s2.get("peer-charlie")!;
      const d2 = s2.get("peer-delta")!;
      // Deliver Turn 2 majority from {alpha, delta} to fresh c2
      c2.handleMessage("peer-alpha", {
        ...bravoAck2Matches,
        peerId: "peer-alpha"
      });
      c2.handleMessage("peer-delta", {
        ...bravoAck2Matches,
        peerId: "peer-delta"
      });
      c2.handlePeerDisconnected("peer-alpha");
      c2.handlePeerDisconnected("peer-delta");
      c2.requestReconnect();
      const snapWithDeltaConnectedInMsg: SnapshotSyncMessage = {
        ...bravoSnapT3,
        slots: bravoSnapT3.slots.map((s) =>
          s.peerId === "peer-delta" ? { ...s, connectionState: "CONNECTED" } : s
        )
      };
      expect(c2.handleMessage("peer-bravo", snapWithDeltaConnectedInMsg).violation?.code).toBe(
        "INVALID_SNAPSHOT"
      );
      expect(c2.getSnapshot().turn).toBe(1);
      expect(a2.getSnapshot().turn).toBe(1);
      expect(b2.getSnapshot().turn).toBe(1);
      expect(d2.getSnapshot().turn).toBe(1);
    }
  });

  it("Carbon Pass 15 NECESSARY #1 (engine): idempotently ignores duplicate SNAPSHOT_SYNC from same coordinator matching lastAppliedSnapshot, rejects tampered/foreign ones, and clears on resolveCurrentTurn/requestReconnect", () => {
    const { sessions, slots } = make4PeerSessions(79968);
    const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));
    const alpha = sessions.get("peer-alpha")!;
    const delta = sessions.get("peer-delta")!;

    // Delta requests reconnect and applies Turn 1 SNAPSHOT_SYNC from alpha
    const req = delta.requestReconnect().outbound[0]!;
    const alphaSnap = alpha
      .handleMessage("peer-delta", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    const firstRes = delta.handleMessage("peer-alpha", alphaSnap);
    expect(firstRes.violation).toBeUndefined();
    expect(firstRes.snapshotApplied).toBe(true);

    // 1. Duplicate identical SNAPSHOT_SYNC from SAME coordinator -> silently ignored (0 violations, snapshotApplied undefined!)
    const dupRes = delta.handleMessage("peer-alpha", alphaSnap);
    expect(dupRes.violation).toBeUndefined();
    expect(dupRes.snapshotApplied).toBeUndefined();
    expect(dupRes.outbound).toEqual([]);

    // 2. Identical duplicate SNAPSHOT_SYNC from another eligible remote peer (Pass 25 MINOR #1) is idempotently ignored,
    //    while unsolicited SNAPSHOT_SYNC from an unknown peer is still REJECTED!
    const dupOtherEligible = delta.handleMessage("peer-bravo", {
      ...alphaSnap,
      fromCoordinatorId: "peer-bravo"
    });
    expect(dupOtherEligible.violation).toBeUndefined();
    expect(dupOtherEligible.snapshotApplied).toBeUndefined();
    expect(dupOtherEligible.outbound).toEqual([]);
    const foreignRes = delta.handleMessage("peer-intruder", {
      ...alphaSnap,
      fromCoordinatorId: "peer-intruder"
    });
    expect(foreignRes.violation?.code).toBe("INVALID_SNAPSHOT");

    // 3. Modified SNAPSHOT_SYNC from same coordinator (different slotsHash) -> REJECTED!
    const modifiedRes = delta.handleMessage("peer-alpha", {
      ...alphaSnap,
      slots: alphaSnap.slots.map((s) =>
        s.factionId === "clan-cormac"
          ? {
              ...s,
              controller: "BOT",
              peerId: null,
              connectionState: "DISCONNECTED",
              botPersonality: BOT_PERSONALITIES[s.slot % BOT_PERSONALITIES.length]!
            }
          : s
      )
    });
    expect(modifiedRes.violation?.code).toBe("INVALID_SNAPSHOT");

    // 4. Advance Turn 1 -> Turn 2 (resolveCurrentTurn clears lastAppliedSnapshot!) -> replaying Turn 1 snapshot is REJECTED!
    const q: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const slot of slots) {
      const pid = slot.peerId!;
      for (const m of sessions.get(pid)!.submitLocalTurn([], deterministicNonce(pid, 1)).outbound) {
        q.push({ from: pid, msg: m });
      }
    }
    pumpMesh(sessions, activePeers, q);
    expect(delta.getSnapshot().turn).toBe(2);

    const postTurnRes = delta.handleMessage("peer-alpha", alphaSnap);
    expect(postTurnRes.violation?.code).toBe("INVALID_SNAPSHOT");
  });

  it("Carbon Pass 15 MINOR #1 & MINOR #2: silently ignores out-of-window VOTE_BOT_TAKEOVER while DESYNCED, and evicted BOT peer does not emit sub-quorum reveal rescue", () => {
    // MINOR #1: out-of-window VOTE_BOT_TAKEOVER while DESYNCED -> silently ignored (0 violations)
    {
      const { sessions, slots } = make4PeerSessions(79969);
      const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));
      const charlie = sessions.get("peer-charlie")!;

      // Advance Turn 1 -> Turn 2 -> Turn 3 so turn - 2 = 1 is valid positive out-of-window turn
      for (const turn of [1, 2] as const) {
        const q: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
        for (const slot of slots) {
          const pid = slot.peerId!;
          for (const m of sessions.get(pid)!.submitLocalTurn([], deterministicNonce(pid, turn)).outbound) {
            q.push({ from: pid, msg: m });
          }
        }
        pumpMesh(sessions, activePeers, q);
      }
      expect(charlie.getSnapshot().turn).toBe(3);

      // Put charlie into DESYNCED at Turn 3
      expect(
        charlie.handleMessage("peer-delta", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 3,
          peerId: "peer-delta",
          stateHash: "f".repeat(64),
          chainHash: "e".repeat(64),
          slotsHash: computeSlotsHash(slots)
        }).violation?.code
      ).toBe("DESYNC_DETECTED");

      // Out-of-window past (turn 1) and future (turn 6) VOTE_BOT_TAKEOVER while DESYNCED -> silently ignored!
      const pastVoteRes = charlie.handleMessage("peer-alpha", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "VOTE_BOT_TAKEOVER",
        turn: 1,
        targetFactionId: "clan-dag",
        voterPeerId: "peer-alpha"
      });
      expect(pastVoteRes.violation).toBeUndefined();
      expect(pastVoteRes.outbound).toEqual([]);

      const futureVoteRes = charlie.handleMessage("peer-alpha", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "VOTE_BOT_TAKEOVER",
        turn: 6,
        targetFactionId: "clan-dag",
        voterPeerId: "peer-alpha"
      });
      expect(futureVoteRes.violation).toBeUndefined();
      expect(futureVoteRes.outbound).toEqual([]);
    }

    // MINOR #2: evicted local BOT peer does NOT emit sub-quorum reveal rescue on incoming VOTE_BOT_TAKEOVER
    {
      const { sessions } = make4PeerSessions(79970);
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;
      const delta = sessions.get("peer-delta")!;

      // Charlie commits and reveals to delta (delta holds verified reveal for clan-cormac)
      const cNonce = deterministicNonce("peer-charlie", 1);
      const cCommit = charlie.submitLocalTurn([], cNonce).outbound[0]!;
      expect(delta.handleMessage("peer-charlie", cCommit).violation).toBeUndefined();
      const cReveal: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-charlie",
        factionId: "clan-cormac",
        commands: [],
        nonce: cNonce
      };
      expect(delta.handleMessage("peer-charlie", cReveal).violation).toBeUndefined();

      // Alpha & bravo evict local peer delta to BOT on delta's session
      const aEvictDelta = alpha.voteBotTakeover("clan-dag").outbound[0]!;
      const bEvictDelta = bravo.voteBotTakeover("clan-dag").outbound[0]!;
      expect(delta.handleMessage("peer-alpha", aEvictDelta).violation).toBeUndefined();
      expect(delta.handleMessage("peer-bravo", bEvictDelta).violation).toBeUndefined();
      expect(delta.getSnapshot().slots.find((s) => s.factionId === "clan-dag")?.controller).toBe(
        "BOT"
      );

      // Now alpha casts a sub-quorum vote against clan-cormac -> evicted delta MUST NOT emit heldReveal!
      const rescueRes = delta.handleMessage("peer-alpha", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "VOTE_BOT_TAKEOVER",
        turn: 1,
        targetFactionId: "clan-cormac",
        voterPeerId: "peer-alpha"
      });
      expect(rescueRes.violation).toBeUndefined();
      expect(rescueRes.outbound).toEqual([]);
    }
  });

  it("Carbon Pass 16 MAJOR #1: genuine same-turn DESYNCED recovery (sameVerifiedState === false) preserves directly-received DTLS third-party commits, reveals, takeover votes, and T+1 buffers while dropping diverged localPendingReveal", () => {
    const { sessions, slots, hexMap, initialState } = make4PeerSessions(79981);
    const activePeers = new Set<PeerId>(slots.map((s) => s.peerId!));
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // Advance {alpha, bravo, charlie, delta} from Turn 1 -> Turn 2 identically first,
    // except construct a diverged Turn 2 session for delta (different stateHash & chainHash at Turn 2!)
    const q1: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const slot of slots) {
      const pid = slot.peerId!;
      for (const m of sessions.get(pid)!.submitLocalTurn([], deterministicNonce(pid, 1)).outbound) {
        q1.push({ from: pid, msg: m });
      }
    }
    pumpMesh(sessions, activePeers, q1);
    expect(alpha.getSnapshot().turn).toBe(2);
    expect(delta.getSnapshot().turn).toBe(2);

    const divergedT2State = applyTurnBatch(
      initialState,
      {
        turn: 1,
        commands: [{ type: "RECORD_DEED", factionId: "clan-dag", renownDelta: 5 }]
      },
      hexMap
    ).state;
    const genesisEntry = createGenesisHashChainEntry(initialState);
    const divergedT2Entry = appendTurnHashChainEntry([genesisEntry], divergedT2State, "d".repeat(64));
    const divergedDelta = new P2PTurnSyncSession({
      roomId: ROOM_ID,
      localPeerId: "peer-delta",
      mapDefinition: TWIN_FJORDS_MAP,
      hexMap,
      slots,
      initialState: divergedT2State,
      turnHashChain: [genesisEntry, divergedT2Entry]
    });
    expect(divergedDelta.getSnapshot().turn).toBe(2);
    expect(divergedDelta.getSnapshot().stateHash).not.toBe(alpha.getSnapshot().stateHash);

    // Diverged delta commits locally on Turn 2 (NOT locked in canonical incomingCommits)
    const divergedLocalCommit = divergedDelta.submitLocalTurn(
      [{ type: "RECORD_DEED", factionId: "clan-dag", renownDelta: 5 }],
      deterministicNonce("peer-delta", 2)
    );
    expect(divergedLocalCommit.violation).toBeUndefined();

    // Canonical Turn 2 commits & reveals from alpha, bravo, charlie
    const aNonce2 = deterministicNonce("peer-alpha", 2);
    const bNonce2 = deterministicNonce("peer-bravo", 2);
    const cNonce2 = deterministicNonce("peer-charlie", 2);
    const aCommit2 = alpha.submitLocalTurn([], aNonce2).outbound[0] as TurnCommitMessage;
    const bCommit2 = bravo.submitLocalTurn([], bNonce2).outbound[0] as TurnCommitMessage;
    const cCommit2 = charlie.submitLocalTurn([], cNonce2).outbound[0] as TurnCommitMessage;
    const bReveal2: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 2,
      peerId: "peer-bravo",
      factionId: "clan-bjorn",
      commands: [],
      nonce: bNonce2
    };
    const cReveal2: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 2,
      peerId: "peer-charlie",
      factionId: "clan-cormac",
      commands: [],
      nonce: cNonce2
    };
    // Put bravo & charlie commits + charlie's reveal on alpha so alpha's SNAPSHOT_SYNC includes cReveal2 in pendingReveals
    alpha.handleMessage("peer-bravo", bCommit2);
    alpha.handleMessage("peer-charlie", cCommit2);
    alpha.handleMessage("peer-charlie", cReveal2);

    // Trigger genuine Turn 2 DESYNCED on divergedDelta via majority {alpha, bravo, charlie} Turn 2 ACKs
    const aAck2 = alpha.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    const bAck2 = bravo.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    const cAck2 = charlie.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    expect(divergedDelta.handleMessage("peer-alpha", aAck2).violation?.code).toBe("DESYNC_DETECTED");
    expect(divergedDelta.handleMessage("peer-bravo", bAck2).violation).toBeUndefined();
    expect(divergedDelta.handleMessage("peer-charlie", cAck2).violation).toBeUndefined();
    expect(divergedDelta.getSnapshot().phase).toBe("DESYNCED");

    // While DESYNCED at Turn 2, divergedDelta directly receives over DTLS:
    // - bravo's Turn 2 commit + reveal
    // - charlie's Turn 2 commit (reveal will come from alpha's SNAPSHOT_SYNC pendingReveals via SHA-256 preimage match!)
    // - bravo's Turn 2 sub-quorum takeover vote against clan-cormac
    // - bravo's Turn 3 (T+1) commit, ACK, and takeover vote
    expect(divergedDelta.handleMessage("peer-bravo", bCommit2).violation).toBeUndefined();
    expect(divergedDelta.handleMessage("peer-bravo", bReveal2).violation).toBeUndefined();
    expect(divergedDelta.handleMessage("peer-charlie", cCommit2).violation).toBeUndefined();
    expect(
      divergedDelta.handleMessage("peer-bravo", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "VOTE_BOT_TAKEOVER",
        turn: 2,
        targetFactionId: "clan-cormac",
        voterPeerId: "peer-bravo"
      }).violation
    ).toBeUndefined();
    const bNonce3 = deterministicNonce("peer-bravo", 3);
    const bCommit3: TurnCommitMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_COMMIT",
      turn: 3,
      peerId: "peer-bravo",
      factionId: "clan-bjorn",
      commitHash: computeTurnCommitHash(ROOM_ID, 3, "peer-bravo", "clan-bjorn", [], bNonce3)
    };
    expect(divergedDelta.handleMessage("peer-bravo", bCommit3).violation).toBeUndefined();
    expect(
      divergedDelta.handleMessage("peer-bravo", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "VOTE_BOT_TAKEOVER",
        turn: 3,
        targetFactionId: "clan-cormac",
        voterPeerId: "peer-bravo"
      }).violation
    ).toBeUndefined();

    // Recover divergedDelta via majority-attested Turn 2 SNAPSHOT_SYNC from alpha (sameVerifiedState === false!)
    const req = divergedDelta.requestReconnect().outbound[0]!;
    const alphaSnapT2 = alpha
      .handleMessage("peer-delta", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(alphaSnapT2.state.turn).toBe(2);
    // Pass 23 MINOR #1: alpha is still in PLANNING (delta hasn't committed on alpha), so buildSnapshotSyncMessage omits pendingReveals;
    // attach cReveal2 on the wire payload to keep exercising handleSnapshotSync's SHA-256 preimage matching of incomingReveals
    expect(alphaSnapT2.pendingReveals ?? []).toEqual([]);

    const recoverRes = divergedDelta.handleMessage("peer-alpha", {
      ...alphaSnapT2,
      pendingReveals: [cReveal2]
    });
    expect(recoverRes.violation).toBeUndefined();
    expect(recoverRes.snapshotApplied).toBe(true);

    const postSnap = divergedDelta.getSnapshot();
    expect(postSnap.turn).toBe(2);
    expect(postSnap.stateHash).toBe(alpha.getSnapshot().stateHash);
    // MUST preserve directly-received third-party Turn 2 commits, reveals (including SHA-256-matched incomingReveal), and votes!
    expect(postSnap.committedFactions).toContain("clan-alf");
    expect(postSnap.committedFactions).toContain("clan-bjorn");
    expect(postSnap.committedFactions).toContain("clan-cormac");
    expect(postSnap.revealedFactions).toContain("clan-bjorn");
    expect(postSnap.revealedFactions).toContain("clan-cormac");
    expect(postSnap.botTakeoverVotes["clan-cormac"]).toEqual(["peer-bravo"]);
    // Pass 17 MAJOR #1: preserves localPendingReveal and re-emits local TURN_COMMIT (and TURN_REVEAL since all 4 humans are committed!)
    expect(postSnap.committedFactions).toContain("clan-dag");
    expect(recoverRes.outbound.some((m) => m.type === "TURN_COMMIT")).toBe(true);
    expect(recoverRes.outbound.some((m) => m.type === "TURN_REVEAL" && m.factionId === "clan-dag")).toBe(true);

    // Now alpha reveals -> Turn 2 resolves to Turn 3 AND replays preserved Turn 3 buffers!
    const aReveal2: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 2,
      peerId: "peer-alpha",
      factionId: "clan-alf",
      commands: [],
      nonce: aNonce2
    };
    const resolveT2 = divergedDelta.handleMessage("peer-alpha", aReveal2);
    expect(resolveT2.violation).toBeUndefined();
    expect(resolveT2.turnResolved).toBeDefined();
    expect(divergedDelta.getSnapshot().turn).toBe(3);
    // Preserved T+1 (Turn 3) commit & takeover vote MUST have been replayed on Turn 3!
    expect(divergedDelta.getSnapshot().committedFactions).toContain("clan-bjorn");
    expect(divergedDelta.getSnapshot().botTakeoverVotes["clan-cormac"]).toEqual(["peer-bravo"]);
  });

  it("Carbon Pass 16 MAJOR #2: bounded pendingResyncMessages caches pre-snapshot T+1/T+2+ commits, reveals, and votes (no STALE_TURN), replays on SNAPSHOT_SYNC, preserves T+1 buffers, enforces max 4 turns/peer, and rejects equivocation", () => {
    const { sessions } = make4PeerSessions(79982);
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // Advance {alpha, bravo, delta} from Turn 1 -> Turn 2 -> Turn 3 while charlie stays at Turn 1
    for (const turn of [1, 2] as const) {
      const cNonce = deterministicNonce("peer-charlie", turn);
      const cCommit: TurnCommitMessage =
        turn === 1
          ? (charlie.submitLocalTurn([], cNonce).outbound[0] as TurnCommitMessage)
          : {
              protocolVersion: MP_PROTOCOL_VERSION,
              roomId: ROOM_ID,
              type: "TURN_COMMIT",
              turn: 2,
              peerId: "peer-charlie",
              factionId: "clan-cormac",
              commitHash: computeTurnCommitHash(ROOM_ID, 2, "peer-charlie", "clan-cormac", [], cNonce)
            };
      const cReveal: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn,
        peerId: "peer-charlie",
        factionId: "clan-cormac",
        commands: [],
        nonce: cNonce
      };
      const q: Array<{ from: PeerId; msg: P2PWireMessage }> = [
        { from: "peer-charlie", msg: cCommit },
        { from: "peer-charlie", msg: cReveal }
      ];
      for (const pid of ["peer-alpha", "peer-bravo", "peer-delta"] as const) {
        for (const m of sessions.get(pid)!.submitLocalTurn([], deterministicNonce(pid, turn)).outbound) {
          q.push({ from: pid, msg: m });
        }
      }
      pumpMesh(sessions, new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-delta"]), q);
    }
    expect(alpha.getSnapshot().turn).toBe(3);
    expect(bravo.getSnapshot().turn).toBe(3);
    expect(delta.getSnapshot().turn).toBe(3);
    expect(charlie.getSnapshot().turn).toBe(1);

    // On Turn 3: alpha, bravo, delta all commit; bravo casts sub-quorum vote against clan-dag; delta sends reveal to alpha
    const aNonce3 = deterministicNonce("peer-alpha", 3);
    const bNonce3 = deterministicNonce("peer-bravo", 3);
    const dNonce3 = deterministicNonce("peer-delta", 3);
    const aCommit3 = alpha.submitLocalTurn([], aNonce3).outbound[0] as TurnCommitMessage;
    const bCommit3 = bravo.submitLocalTurn([], bNonce3).outbound[0] as TurnCommitMessage;
    const dCommit3 = delta.submitLocalTurn([], dNonce3).outbound[0] as TurnCommitMessage;
    const bReveal3: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 3,
      peerId: "peer-bravo",
      factionId: "clan-bjorn",
      commands: [],
      nonce: bNonce3
    };
    const dReveal3: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 3,
      peerId: "peer-delta",
      factionId: "clan-dag",
      commands: [],
      nonce: dNonce3
    };
    const bVote3 = bravo.voteBotTakeover("clan-dag").outbound[0] as VoteBotTakeoverMessage;
    alpha.handleMessage("peer-bravo", bCommit3);
    alpha.handleMessage("peer-delta", dCommit3);
    alpha.handleMessage("peer-delta", dReveal3);
    alpha.handleMessage("peer-bravo", bVote3);

    // Charlie (at Turn 1) arms awaitingReconnectSync via requestReconnect() and receives Turn 3 majority ACKs
    const req = charlie.requestReconnect().outbound[0]!;
    for (const pid of ["peer-alpha", "peer-bravo", "peer-delta"] as const) {
      const ack3 = sessions
        .get(pid)!
        .getCurrentTurnMessages()
        .find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      expect(charlie.handleMessage(pid, ack3).violation).toBeUndefined();
    }

    // BEFORE SNAPSHOT_SYNC(3) arrives, charlie (still at Turn 1!) receives T+2 (Turn 3) messages directly over DTLS:
    // - bravo's Turn 3 commit, Turn 3 reveal, Turn 3 vote
    // - delta's Turn 3 commit (its Turn 3 reveal will be matched from alpha's SNAPSHOT_SYNC.pendingReveals!)
    // - bravo's Turn 4 commit & vote (msg.state.turn + 1 after snapshot!)
    expect(charlie.handleMessage("peer-bravo", bCommit3).violation).toBeUndefined();
    expect(charlie.handleMessage("peer-bravo", bReveal3).violation).toBeUndefined();
    expect(charlie.handleMessage("peer-bravo", bVote3).violation).toBeUndefined();
    expect(charlie.handleMessage("peer-delta", dCommit3).violation).toBeUndefined();

    // Conflicting Turn 3 commit from peer-bravo while cached MUST fail with CONFLICTING_COMMIT!
    expect(
      charlie.handleMessage("peer-bravo", {
        ...bCommit3,
        commitHash: "f".repeat(64)
      }).violation?.code
    ).toBe("CONFLICTING_COMMIT");

    const bCommit4: TurnCommitMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_COMMIT",
      turn: 4,
      peerId: "peer-bravo",
      factionId: "clan-bjorn",
      commitHash: computeTurnCommitHash(
        ROOM_ID,
        4,
        "peer-bravo",
        "clan-bjorn",
        [],
        deterministicNonce("peer-bravo", 4)
      )
    };
    const bVote4: VoteBotTakeoverMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "VOTE_BOT_TAKEOVER",
      turn: 4,
      targetFactionId: "clan-dag",
      voterPeerId: "peer-bravo"
    };
    expect(charlie.handleMessage("peer-bravo", bCommit4).violation).toBeUndefined();
    expect(charlie.handleMessage("peer-bravo", bVote4).violation).toBeUndefined();

    // Boundedness check: send 6 future turns (10..15) from peer-delta -> no error, bounded to max 4 turns per peer
    // (we also verify Turn 3 commit for delta is still cached? Wait: sending 4+ higher turns would evict Turn 3!
    //  So test boundedness on a separate peer or after snapshot!)

    // Now alpha's SNAPSHOT_SYNC(3) arrives at charlie
    const alphaSnapT3 = alpha
      .handleMessage("peer-charlie", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(alphaSnapT3.state.turn).toBe(3);
    // Pass 23 MINOR #1: alpha is still in PLANNING (charlie hasn't committed Turn 3), so buildSnapshotSyncMessage omits pendingReveals;
    // attach dReveal3 on the wire payload to keep exercising handleSnapshotSync's SHA-256 preimage matching of incomingReveals
    expect(alphaSnapT3.pendingReveals ?? []).toEqual([]);

    const syncRes = charlie.handleMessage("peer-alpha", {
      ...alphaSnapT3,
      pendingReveals: [dReveal3]
    });
    expect(syncRes.violation).toBeUndefined();
    expect(syncRes.snapshotApplied).toBe(true);

    const cSnap3 = charlie.getSnapshot();
    expect(cSnap3.turn).toBe(3);
    // MUST have replayed bravo's Turn 3 commit, reveal, vote AND delta's Turn 3 commit + SHA-256-matched incomingReveal!
    expect(cSnap3.committedFactions).toEqual(["clan-alf", "clan-bjorn", "clan-dag"]);
    expect(cSnap3.revealedFactions).toEqual(["clan-bjorn", "clan-dag"]);
    expect(cSnap3.botTakeoverVotes["clan-dag"]).toEqual(["peer-bravo"]);

    // Charlie submits Turn 3 + receives alpha's Turn 3 reveal -> Turn 3 resolves cleanly to Turn 4
    // and replays bravo's preserved Turn 4 commit & vote!
    expect(charlie.submitLocalTurn([], deterministicNonce("peer-charlie", 3)).violation).toBeUndefined();
    const aReveal3: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 3,
      peerId: "peer-alpha",
      factionId: "clan-alf",
      commands: [],
      nonce: aNonce3
    };
    const t3Res = charlie.handleMessage("peer-alpha", aReveal3);
    expect(t3Res.violation).toBeUndefined();
    expect(t3Res.turnResolved).toBeDefined();
    expect(charlie.getSnapshot().turn).toBe(4);
    expect(charlie.getSnapshot().committedFactions).toContain("clan-bjorn");
    expect(charlie.getSnapshot().botTakeoverVotes["clan-dag"]).toEqual(["peer-bravo"]);

    // Boundedness check (max 4 turns per peer): arm awaitingReconnectSync at Turn 4 and send commits for turns 6..11 (6 turns)
    charlie.requestReconnect();
    for (let t = 6; t <= 11; t++) {
      expect(
        charlie.handleMessage("peer-bravo", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "TURN_COMMIT",
          turn: t,
          peerId: "peer-bravo",
          factionId: "clan-bjorn",
          commitHash: t.toString(16).padStart(64, "a")
        }).violation
      ).toBeUndefined();
    }
    const internalCache = charlie as unknown as {
      pendingResyncCommits: Map<PeerId, Map<number, TurnCommitMessage>>;
    };
    const bravoCachedTurns = [...(internalCache.pendingResyncCommits.get("peer-bravo")?.keys() ?? [])].sort(
      (x, y) => x - y
    );
    // Pass 17 MAJOR #2: bounded to maxResyncCacheTurn() = 4 + 4 = 8 and never evicts lower-turn commits (keeps Turn 4, caches 6..8, ignores 9..11)
    expect(bravoCachedTurns).toEqual([4, 6, 7, 8]);
    expect(aCommit3.turn).toBe(3);
  });

  it("Carbon Pass 16 MAJOR #3: verifyAckAgainstChain keeps awaitingReconnectSync armed when majority ahead attestation already exists so in-flight majority SNAPSHOT_SYNC succeeds", () => {
    const { sessions, slots } = make4PeerSessions(79983);
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // Advance {bravo, delta} to Turn 2 (evicting alpha on Turn 1) while charlie stays at Turn 1
    const bCommit1 = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0]!;
    const cCommit1 = charlie.submitLocalTurn([], deterministicNonce("peer-charlie", 1)).outbound[0]!;
    const dCommit1 = delta.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0]!;
    bravo.handleMessage("peer-charlie", cCommit1);
    bravo.handleMessage("peer-delta", dCommit1);
    delta.handleMessage("peer-bravo", bCommit1);
    delta.handleMessage("peer-charlie", cCommit1);
    const bVote = bravo.voteBotTakeover("clan-alf").outbound[0]!;
    const dVote = delta.voteBotTakeover("clan-alf").outbound[0]!;
    const bAfterV = bravo.handleMessage("peer-delta", dVote);
    const dAfterV = delta.handleMessage("peer-bravo", bVote);
    const cReveal1: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 1,
      peerId: "peer-charlie",
      factionId: "clan-cormac",
      commands: [],
      nonce: deterministicNonce("peer-charlie", 1)
    };
    pumpMesh(sessions, new Set<PeerId>(["peer-bravo", "peer-delta"]), [
      ...bAfterV.outbound.map((msg) => ({ from: "peer-bravo" as PeerId, msg })),
      ...dAfterV.outbound.map((msg) => ({ from: "peer-delta" as PeerId, msg })),
      { from: "peer-charlie", msg: cReveal1 }
    ]);
    expect(bravo.getSnapshot().turn).toBe(2);

    // {bravo, delta} attest Turn 2 to charlie -> charlie calls requestReconnect() (awaitingReconnectSync = true)
    const bAck2 = bravo.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    const dAck2 = delta.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    expect(charlie.handleMessage("peer-bravo", bAck2).violation).toBeUndefined();
    expect(charlie.handleMessage("peer-delta", dAck2).violation).toBeUndefined();
    expect(charlie.hasMajorityAheadAck()).toBe(true);

    const req = charlie.requestReconnect().outbound[0]!;
    const inFlightBravoSnap = bravo
      .handleMessage("peer-charlie", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(inFlightBravoSnap.state.turn).toBe(2);

    // Before bravo's snapshot arrives, Byzantine alpha sends a mismatching Turn 1 STATE_HASH_ACK -> charlie enters DESYNCED!
    const desyncRes = charlie.handleMessage("peer-alpha", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 1,
      peerId: "peer-alpha",
      stateHash: "f".repeat(64),
      chainHash: "e".repeat(64),
      slotsHash: computeSlotsHash(slots)
    });
    expect(desyncRes.violation?.code).toBe("DESYNC_DETECTED");
    expect(charlie.getSnapshot().phase).toBe("DESYNCED");

    // In-flight majority-attested Turn 2 SNAPSHOT_SYNC from bravo MUST STILL SUCCEED!
    const snapRes = charlie.handleMessage("peer-bravo", inFlightBravoSnap);
    expect(snapRes.violation).toBeUndefined();
    expect(snapRes.snapshotApplied).toBe(true);
    expect(charlie.getSnapshot().turn).toBe(2);
    expect(charlie.getSnapshot().phase).toBe("PLANNING");
    expect(alpha.getSnapshot().turn).toBe(1);
  });

  it("Carbon Pass 16 MAJOR #4 & MAJOR #5: isolates desyncEvictedPeers from pre-desync BOTs across handleStateHashAck, getMajorityAheadAttestationForTurn (including connected coordinator eligibility), handleSnapshotSync offending-peer guard, and DESYNCED auto-clear pruning", () => {
    // Part A: Pre-desync legitimately evicted BOT at Turn 1 cannot inflate remoteHumanCount or spoof majority ACKs at Turn 2 DESYNCED
    {
      const { sessions } = make4PeerSessions(79984);
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;
      const delta = sessions.get("peer-delta")!;

      // Legitimately evict peer-alpha on Turn 1 and advance {bravo, charlie, delta} to Turn 2
      const q1: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const pid of ["peer-bravo", "peer-charlie"] as const) {
        for (const m of sessions.get(pid)!.voteBotTakeover("clan-alf").outbound) {
          q1.push({ from: pid, msg: m });
        }
      }
      for (const pid of ["peer-bravo", "peer-charlie", "peer-delta"] as const) {
        for (const m of sessions.get(pid)!.submitLocalTurn([], deterministicNonce(pid, 1)).outbound) {
          q1.push({ from: pid, msg: m });
        }
      }
      pumpMesh(sessions, new Set<PeerId>(["peer-bravo", "peer-charlie", "peer-delta"]), q1);
      expect(charlie.getSnapshot().turn).toBe(2);
      expect(charlie.getSnapshot().slots.find((s) => s.factionId === "clan-alf")?.controller).toBe("BOT");

      // At Turn 2, charlie enters DESYNCED via rogue delta ACK
      expect(
        charlie.handleMessage("peer-delta", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 2,
          peerId: "peer-delta",
          stateHash: "f".repeat(64),
          chainHash: "e".repeat(64),
          slotsHash: computeSlotsHash(charlie.getSnapshot().slots)
        }).violation?.code
      ).toBe("DESYNC_DETECTED");

      // Ancient pre-desync BOT peer-alpha + rogue peer-delta send fake Turn 3 ACKs -> MUST NOT form majority!
      const fakeState = "1".repeat(64);
      const fakeChain = "2".repeat(64);
      const fakeSlots = computeSlotsHash(charlie.getSnapshot().slots);
      expect(
        charlie.handleMessage("peer-alpha", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 3,
          peerId: "peer-alpha",
          stateHash: fakeState,
          chainHash: fakeChain,
          slotsHash: fakeSlots
        }).violation
      ).toBeUndefined();
      expect(
        charlie.handleMessage("peer-delta", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 3,
          peerId: "peer-delta",
          stateHash: fakeState,
          chainHash: fakeChain,
          slotsHash: fakeSlots
        }).violation
      ).toBeUndefined();
      expect(charlie.getMajorityAheadAttestation()).toBeNull();
      expect(bravo.getSnapshot().turn).toBe(2);
      expect(delta.getSnapshot().turn).toBe(2);
    }

    // Part B: Connected desync-evicted attestor peer-alpha stays eligible for coordinatorPeerId, and disconnecting fails over to peer-bravo
    {
      const { sessions, slots } = make4PeerSessions(79985);
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;

      // Charlie enters DESYNCED at Turn 1 and locally evicts CONNECTED peer-alpha
      expect(
        charlie.handleMessage("peer-delta", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 1,
          peerId: "peer-delta",
          stateHash: "f".repeat(64),
          chainHash: "e".repeat(64),
          slotsHash: computeSlotsHash(slots)
        }).violation?.code
      ).toBe("DESYNC_DETECTED");
      expect(charlie.voteBotTakeover("clan-alf").violation).toBeUndefined();
      expect(
        charlie.handleMessage("peer-bravo", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "VOTE_BOT_TAKEOVER",
          turn: 1,
          targetFactionId: "clan-alf",
          voterPeerId: "peer-bravo"
        }).violation
      ).toBeUndefined();
      expect(charlie.getSnapshot().slots.find((s) => s.factionId === "clan-alf")?.controller).toBe("BOT");

      // {peer-alpha (connected when desync-evicted), peer-bravo} attest Turn 2
      const t2State = "a".repeat(64);
      const t2Chain = "b".repeat(64);
      const t2Slots = computeSlotsHash(slots);
      charlie.handleMessage("peer-alpha", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: "peer-alpha",
        stateHash: t2State,
        chainHash: t2Chain,
        slotsHash: t2Slots
      });
      charlie.handleMessage("peer-bravo", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: "peer-bravo",
        stateHash: t2State,
        chainHash: t2Chain,
        slotsHash: t2Slots
      });
      // coordinatorPeerId MUST be connected desync-evicted "peer-alpha", NOT "peer-bravo"!
      expect(charlie.getMajorityAheadAttestation()?.coordinatorPeerId).toBe("peer-alpha");

      // When peer-alpha disconnects, coordinatorPeerId cleanly fails over to "peer-bravo"!
      charlie.handlePeerDisconnected("peer-alpha");
      expect(charlie.getMajorityAheadAttestation()?.coordinatorPeerId).toBe("peer-bravo");
      expect(alpha.getSnapshot().turn).toBe(1);
      expect(bravo.getSnapshot().turn).toBe(1);
    }

    // Part C: In a 3-human match, locally evicting a peer while DESYNCED does NOT drop remoteHumanCount to 1 or bypass offending-peer check in handleSnapshotSync!
    {
      const baseSlots = make4PeerSlots();
      const threeHumanSlots: PeerSlot[] = baseSlots.map((s) =>
        s.slot === 3
          ? {
              ...s,
              controller: "BOT",
              peerId: null,
              originalPeerId: null,
              connectionState: "DISCONNECTED",
              botPersonality: BOT_PERSONALITIES[3]!
            }
          : s
      );
      const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
      const initialState = createInitialState(
        {
          seed: 79986,
          mapId: TWIN_FJORDS_MAP.id,
          factions: threeHumanSlots.map((s) => ({
            id: s.factionId,
            name: s.factionName,
            isHuman: s.controller === "HUMAN"
          }))
        },
        hexMap
      );
      const alpha = new P2PTurnSyncSession({
        roomId: ROOM_ID,
        localPeerId: "peer-alpha",
        mapDefinition: TWIN_FJORDS_MAP,
        hexMap,
        slots: threeHumanSlots,
        initialState
      });
      const charlie = new P2PTurnSyncSession({
        roomId: ROOM_ID,
        localPeerId: "peer-charlie",
        mapDefinition: TWIN_FJORDS_MAP,
        hexMap,
        slots: threeHumanSlots,
        initialState
      });

      // Offending peer-alpha puts charlie into DESYNCED at Turn 1
      expect(
        charlie.handleMessage("peer-alpha", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 1,
          peerId: "peer-alpha",
          stateHash: "f".repeat(64),
          chainHash: "e".repeat(64),
          slotsHash: computeSlotsHash(threeHumanSlots)
        }).violation?.code
      ).toBe("DESYNC_DETECTED");

      // While DESYNCED, alpha & charlie evict peer-bravo locally (leaving only peer-alpha as HUMAN remote slot!)
      expect(charlie.voteBotTakeover("clan-bjorn").violation).toBeUndefined();
      expect(
        charlie.handleMessage("peer-alpha", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "VOTE_BOT_TAKEOVER",
          turn: 1,
          targetFactionId: "clan-bjorn",
          voterPeerId: "peer-alpha"
        }).violation
      ).toBeUndefined();
      expect(charlie.getSnapshot().slots.find((s) => s.factionId === "clan-bjorn")?.controller).toBe("BOT");
      expect(charlie.getSnapshot().phase).toBe("DESYNCED");

      // Charlie calls requestReconnect() and offending peer-alpha sends a SNAPSHOT_SYNC without strict majority -> MUST BE REJECTED!
      const req = charlie.requestReconnect().outbound[0]!;
      const offendingSnap = alpha
        .handleMessage("peer-charlie", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      const snapRes = charlie.handleMessage("peer-alpha", offendingSnap);
      expect(snapRes.violation?.code).toBe("INVALID_SNAPSHOT");
      expect(snapRes.violation?.detail).toContain("offending desync peer");
    }

    // Part D: Auto-clearing DESYNCED via tryApplyBotTakeover prunes offending evicted peers and confirmed permanent BOTs from aheadAckByPeer while preserving non-offending currentTurnEvictedPeers (Pass 20 NECESSARY #1)
    {
      const { sessions, slots } = make4PeerSessions(79987);
      const charlie = sessions.get("peer-charlie")!;

      // Charlie enters DESYNCED via peer-delta, evicts peer-alpha while DESYNCED, and receives peer-alpha's Turn 2 ACK
      expect(
        charlie.handleMessage("peer-delta", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 1,
          peerId: "peer-delta",
          stateHash: "f".repeat(64),
          chainHash: "e".repeat(64),
          slotsHash: computeSlotsHash(slots)
        }).violation?.code
      ).toBe("DESYNC_DETECTED");
      expect(charlie.voteBotTakeover("clan-alf").violation).toBeUndefined();
      expect(
        charlie.handleMessage("peer-bravo", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "VOTE_BOT_TAKEOVER",
          turn: 1,
          targetFactionId: "clan-alf",
          voterPeerId: "peer-bravo"
        }).violation
      ).toBeUndefined();
      const staleHash = "7".repeat(64);
      charlie.handleMessage("peer-alpha", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: "peer-alpha",
        stateHash: staleHash,
        chainHash: staleHash,
        slotsHash: staleHash
      });

      // Now evict offending peer-delta -> DESYNCED auto-clears!
      expect(charlie.voteBotTakeover("clan-dag").violation).toBeUndefined();
      expect(
        charlie.handleMessage("peer-bravo", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "VOTE_BOT_TAKEOVER",
          turn: 1,
          targetFactionId: "clan-dag",
          voterPeerId: "peer-bravo"
        }).violation
      ).toBeUndefined();
      expect(charlie.getSnapshot().phase).toBe("PLANNING");

      // Offending peer-delta MUST be pruned, while non-offending currentTurnEvicted peer-alpha is preserved!
      const internalCharlie = charlie as unknown as {
        aheadAckByPeer: Map<PeerId, Map<number, unknown>>;
      };
      expect(internalCharlie.aheadAckByPeer.has("peer-delta")).toBe(false);
      expect(internalCharlie.aheadAckByPeer.has("peer-alpha")).toBe(true);
    }
  });

  it("Carbon Pass 16 MAJOR #7: prevents coordinator commit equivocation (rejects with CONFLICTING_COMMIT before mutating state) and commit erasure (preserves prevCoordCommit) via SNAPSHOT_SYNC", () => {
    // Part A: Equivocation via SNAPSHOT_SYNC pendingCommits -> REJECT with CONFLICTING_COMMIT before mutating state!
    {
      const { sessions } = make4PeerSessions(79988);
      const alpha = sessions.get("peer-alpha")!;
      const delta = sessions.get("peer-delta")!;

      const alphaCommitA = alpha.submitLocalTurn([], deterministicNonce("peer-alpha", 1)).outbound[0] as TurnCommitMessage;
      expect(delta.handleMessage("peer-alpha", alphaCommitA).violation).toBeUndefined();
      expect(delta.getSnapshot().committedFactions).toContain("clan-alf");

      const req = delta.requestReconnect().outbound[0]!;
      const baseSnap = alpha
        .handleMessage("peer-delta", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      const equivocatingSnap: SnapshotSyncMessage = {
        ...baseSnap,
        pendingCommits: {
          ...(baseSnap.pendingCommits ?? {}),
          "clan-alf": "e".repeat(64)
        },
        pendingReveals: []
      };

      const res = delta.handleMessage("peer-alpha", equivocatingSnap);
      expect(res.violation?.code).toBe("CONFLICTING_COMMIT");
      expect(res.snapshotApplied).toBeUndefined();
      // State and awaitingReconnectSync must NOT have been mutated!
      expect(delta.getSnapshot().committedFactions).toContain("clan-alf");
      // Honest snapshot matching alphaCommitA still succeeds because awaitingReconnectSync was preserved!
      const honestRes = delta.handleMessage("peer-alpha", baseSnap);
      expect(honestRes.violation).toBeUndefined();
      expect(honestRes.snapshotApplied).toBe(true);
    }

    // Part B: Erasure via SNAPSHOT_SYNC omitting pendingCommits[coordFactionId] -> PRESERVES prevCoordCommit!
    {
      const { sessions } = make4PeerSessions(79989);
      const alpha = sessions.get("peer-alpha")!;
      const delta = sessions.get("peer-delta")!;

      const alphaCommitA = alpha.submitLocalTurn([], deterministicNonce("peer-alpha", 1)).outbound[0] as TurnCommitMessage;
      expect(delta.handleMessage("peer-alpha", alphaCommitA).violation).toBeUndefined();

      const req = delta.requestReconnect().outbound[0]!;
      const baseSnap = alpha
        .handleMessage("peer-delta", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      const erasingSnap: SnapshotSyncMessage = {
        ...baseSnap,
        pendingCommits: {},
        pendingReveals: []
      };

      const res = delta.handleMessage("peer-alpha", erasingSnap);
      expect(res.violation).toBeUndefined();
      expect(res.snapshotApplied).toBe(true);
      // Coordinator's previously broadcast commit MUST STILL be preserved!
      expect(delta.getSnapshot().committedFactions).toContain("clan-alf");

      // Coordinator attempting to commit a different hash now MUST fail with CONFLICTING_COMMIT!
      expect(
        delta.handleMessage("peer-alpha", {
          ...alphaCommitA,
          commitHash: "9".repeat(64)
        }).violation?.code
      ).toBe("CONFLICTING_COMMIT");
    }
  });

  it("Carbon Pass 16 NECESSARY #1: duplicate SNAPSHOT_SYNC check runs BEFORE areSnapshotSlotsImmutableCompatible so post-snapshot VOTE_BOT_TAKEOVER eviction does not trigger false INVALID_SNAPSHOT", () => {
    const { sessions } = make4PeerSessions(79990);
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const delta = sessions.get("peer-delta")!;

    // Delta requests reconnect and applies Turn 1 SNAPSHOT_SYNC #1 (where peer-charlie is HUMAN)
    const req = delta.requestReconnect().outbound[0]!;
    const alphaSnap1 = alpha
      .handleMessage("peer-delta", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    const applyRes = delta.handleMessage("peer-alpha", alphaSnap1);
    expect(applyRes.violation).toBeUndefined();
    expect(applyRes.snapshotApplied).toBe(true);

    // Immediately after on Turn 1, alpha & bravo evict peer-charlie to BOT on delta
    const aVote = alpha.voteBotTakeover("clan-cormac").outbound[0]!;
    const bVote = bravo.voteBotTakeover("clan-cormac").outbound[0]!;
    expect(delta.handleMessage("peer-alpha", aVote).violation).toBeUndefined();
    expect(delta.handleMessage("peer-bravo", bVote).violation).toBeUndefined();
    expect(delta.getSnapshot().slots.find((s) => s.factionId === "clan-cormac")?.controller).toBe("BOT");

    // In-flight duplicate SNAPSHOT_SYNC #2 (identical to #1, still listing peer-charlie as HUMAN) arrives -> MUST be idempotently ignored!
    const dupRes = delta.handleMessage("peer-alpha", alphaSnap1);
    expect(dupRes.violation).toBeUndefined();
    expect(dupRes.snapshotApplied).toBeUndefined();
    expect(dupRes.outbound).toEqual([]);
    expect(delta.getSnapshot().slots.find((s) => s.factionId === "clan-cormac")?.controller).toBe("BOT");
  });

  it("Carbon Pass 17 MAJOR #1: preserves prevLocalPendingReveal and re-emits TURN_COMMIT on same-turn genuine DESYNCED recovery when incomingCommits omits local faction", () => {
    const { sessions } = make4PeerSessions(79992);
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // Advance all 4 peers to Turn 2 first so Turn 2 has distinct state from Turn 1
    const allPeers = new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie", "peer-delta"]);
    {
      const q: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const p of allPeers) {
        for (const m of sessions.get(p)!.submitLocalTurn([], deterministicNonce(p, 1)).outbound) {
          q.push({ from: p, msg: m });
        }
      }
      pumpMesh(sessions, allPeers, q);
    }
    expect(delta.getSnapshot().turn).toBe(2);

    // Create a forked Turn 2 state on delta (different stateHash/chainHash at Turn 2) via a separate divergent session
    const divergent = make4PeerSessions(79992);
    const divDelta = divergent.sessions.get("peer-delta")!;
    // Advance divergent sessions with a valid RECORD_DEED command on Turn 1 so Turn 2 stateHash differs from alpha/bravo/charlie
    {
      const q: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const p of allPeers) {
        const cmds: GameCommand[] =
          p === "peer-alpha" ? [{ type: "RECORD_DEED", factionId: "clan-alf", renownDelta: 5 }] : [];
        for (const m of divergent.sessions.get(p)!.submitLocalTurn(cmds, deterministicNonce(p, 1)).outbound) {
          q.push({ from: p, msg: m });
        }
      }
      pumpMesh(divergent.sessions, allPeers, q);
    }
    expect(divDelta.getSnapshot().turn).toBe(2);
    expect(divDelta.getSnapshot().stateHash).not.toBe(alpha.getSnapshot().stateHash);

    // divDelta commits Turn 2 locally BEFORE detecting DESYNCED (so divDelta already broadcast its Turn 2 TURN_COMMIT)
    const localNonce2 = deterministicNonce("peer-delta", 2);
    const localCommit2 = divDelta.submitLocalTurn([], localNonce2).outbound[0] as TurnCommitMessage;
    expect(localCommit2.type).toBe("TURN_COMMIT");

    // Honest majority {alpha, bravo, charlie} send Turn 2 ACKs to divDelta -> divDelta enters DESYNCED with Turn 2 majority!
    for (const p of [alpha, bravo, charlie]) {
      const ack = p.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      divDelta.handleMessage(ack.peerId, ack);
    }
    expect(divDelta.getSnapshot().phase).toBe("DESYNCED");
    expect(divDelta.hasMajorityAheadAck()).toBe(true);

    // divDelta requests reconnect; honest alpha has NOT received divDelta's Turn 2 commit yet, so alpha's SNAPSHOT_SYNC omits clan-dag!
    const req = divDelta.requestReconnect().outbound[0]!;
    const alphaSnap = alpha
      .handleMessage("peer-delta", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(Object.hasOwn(alphaSnap.pendingCommits ?? {}, "clan-dag")).toBe(false);

    // Applying alpha's genuine DESYNCED recovery snapshot (sameVerifiedState === false!) MUST preserve localPendingReveal and re-emit TURN_COMMIT!
    const syncRes = divDelta.handleMessage("peer-alpha", alphaSnap);
    expect(syncRes.violation).toBeUndefined();
    expect(syncRes.snapshotApplied).toBe(true);
    expect(divDelta.getSnapshot().phase).toBe("PLANNING");
    expect(divDelta.getSnapshot().committedFactions).toContain("clan-dag");
    const reEmittedCommit = syncRes.outbound.find(
      (m): m is TurnCommitMessage => m.type === "TURN_COMMIT" && m.factionId === "clan-dag"
    );
    expect(reEmittedCommit).toBeDefined();
    expect(reEmittedCommit!.commitHash).toBe(localCommit2.commitHash);

    // Calling submitLocalTurn with a DIFFERENT nonce now MUST fail with CONFLICTING_COMMIT (preventing equivocation!)
    expect(divDelta.submitLocalTurn([], deterministicNonce("peer-delta", 99)).violation?.code).toBe(
      "CONFLICTING_COMMIT"
    );
  });

  it("Carbon Pass 17 MAJOR #2: bounds pendingResync* to maxResyncCacheTurn(), never evicts lower-turn commits, prunes upper out-of-window turns, and checks pendingResyncCommits even when !awaitingReconnectSync", () => {
    const { sessions } = make4PeerSessions(79993);
    const charlie = sessions.get("peer-charlie")!;

    charlie.requestReconnect();

    // At Turn 1 (no majority ahead turn), maxResyncCacheTurn() = 1 + 4 = 5
    // 1. Send valid Turn 2 commit from peer-bravo
    const turn2Hash = "2".repeat(64);
    expect(
      charlie.handleMessage("peer-bravo", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_COMMIT",
        turn: 2,
        peerId: "peer-bravo",
        factionId: "clan-bjorn",
        commitHash: turn2Hash
      }).violation
    ).toBeUndefined();

    // 2. Far-future DoS turns 1000..1003 MUST be ignored (NOT cached and MUST NOT evict Turn 2!)
    for (let t = 1000; t <= 1003; t++) {
      expect(
        charlie.handleMessage("peer-bravo", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "TURN_COMMIT",
          turn: t,
          peerId: "peer-bravo",
          factionId: "clan-bjorn",
          commitHash: t.toString(16).padStart(64, "b")
        }).violation
      ).toBeUndefined();
    }

    // 3. Fill remaining window slots (Turns 3, 4, 5 -> 4 entries total) and send Turn 6 (if majority ahead were at 2)
    for (let t = 3; t <= 5; t++) {
      expect(
        charlie.handleMessage("peer-bravo", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "TURN_COMMIT",
          turn: t,
          peerId: "peer-bravo",
          factionId: "clan-bjorn",
          commitHash: t.toString(16).padStart(64, "c")
        }).violation
      ).toBeUndefined();
    }

    // Even if majority ahead turn raises maxResyncCacheTurn() to 6, sending Turn 6 MUST NOT evict Turn 2!
    const fakeMaj = "8".repeat(64);
    for (const pid of ["peer-alpha", "peer-delta"] as const) {
      charlie.handleMessage(pid, {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: pid,
        stateHash: fakeMaj,
        chainHash: fakeMaj,
        slotsHash: fakeMaj
      });
    }
    expect(
      charlie.handleMessage("peer-bravo", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_COMMIT",
        turn: 6,
        peerId: "peer-bravo",
        factionId: "clan-bjorn",
        commitHash: "6".repeat(64)
      }).violation
    ).toBeUndefined();

    const internalCache = charlie as unknown as {
      pendingResyncCommits: Map<PeerId, Map<number, TurnCommitMessage>>;
      awaitingReconnectSync: boolean;
    };
    const cachedTurns = [...(internalCache.pendingResyncCommits.get("peer-bravo")?.keys() ?? [])].sort(
      (a, b) => a - b
    );
    expect(cachedTurns).toEqual([2, 3, 4, 5]);
    expect(internalCache.pendingResyncCommits.get("peer-bravo")?.get(2)?.commitHash).toBe(turn2Hash);

    // 4. Even when !awaitingReconnectSync, handleTurnCommit MUST check pendingResyncCommits for CONFLICTING_COMMIT!
    internalCache.awaitingReconnectSync = false;
    // Clear nextTurnCommitBuffer to isolate the pendingResyncCommits check
    (charlie as unknown as { nextTurnCommitBuffer: Map<PeerId, TurnCommitMessage> }).nextTurnCommitBuffer.clear();
    const equivRes = charlie.handleMessage("peer-bravo", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_COMMIT",
      turn: 2,
      peerId: "peer-bravo",
      factionId: "clan-bjorn",
      commitHash: "f".repeat(64)
    });
    expect(equivRes.violation?.code).toBe("CONFLICTING_COMMIT");
  });

  it("Carbon Pass 17 MAJOR #3 & MAJOR #4: archives current-turn evicted peer commits/reveals, retains aheadAckByPeer mid-turn, allows split-vote BOT->HUMAN recovery on turnMajority, and blocks permanent BOT resurrection", () => {
    // Part A: Current-turn eviction archives pre-eviction commit & blocks coordinator equivocation on DESYNCED restoration
    {
      const { sessions, slots } = make4PeerSessions(79994);
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;
      const delta = sessions.get("peer-delta")!;

      // alpha commits Turn 1 and sends it to delta
      const alphaCommit1 = alpha.submitLocalTurn([], deterministicNonce("peer-alpha", 1)).outbound[0] as TurnCommitMessage;
      expect(delta.handleMessage("peer-alpha", alphaCommit1).violation).toBeUndefined();

      // bravo & charlie evict peer-alpha on Turn 1 on delta!
      expect(delta.handleMessage("peer-bravo", bravo.voteBotTakeover("clan-alf").outbound[0]!).violation).toBeUndefined();
      expect(delta.handleMessage("peer-charlie", charlie.voteBotTakeover("clan-alf").outbound[0]!).violation).toBeUndefined();
      expect(delta.getSnapshot().slots.find((s) => s.factionId === "clan-alf")?.controller).toBe("BOT");

      // Now delta enters DESYNCED (e.g., via mismatching Turn 1 ACK from bravo) and receives a same-turn SNAPSHOT_SYNC from alpha
      // restoring alpha to HUMAN with an EQUIVOCATING commitHash -> MUST be rejected with CONFLICTING_COMMIT!
      const badAck: StateHashAckMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 1,
        peerId: "peer-bravo",
        stateHash: "e".repeat(64),
        chainHash: "d".repeat(64),
        slotsHash: computeSlotsHash(slots)
      };
      expect(delta.handleMessage("peer-bravo", badAck).violation?.code).toBe("DESYNC_DETECTED");

      // Both alpha and charlie attest honest Turn 1 stateHash/chainHash/slotsHash so alpha is majority-authorized to restore itself
      const aAck1 = alpha.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      const cAck1 = charlie.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      delta.handleMessage("peer-alpha", aAck1);
      delta.handleMessage("peer-charlie", cAck1);
      expect(delta.hasMajorityAheadAck()).toBe(true);

      const req = delta.requestReconnect().outbound[0]!;
      const honestSnap = alpha
        .handleMessage("peer-delta", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      const equivSnap: SnapshotSyncMessage = {
        ...honestSnap,
        pendingCommits: {
          ...(honestSnap.pendingCommits ?? {}),
          "clan-alf": "9".repeat(64)
        },
        pendingReveals: []
      };
      expect(delta.handleMessage("peer-alpha", equivSnap).violation?.code).toBe("CONFLICTING_COMMIT");
    }

    // Part B: Split-vote recovery while !DESYNCED — delta locally evicted alpha on Turn 1, while {alpha, bravo, charlie} resolved Turn 1 -> Turn 2 with alpha STILL HUMAN!
    {
      const { sessions } = make4PeerSessions(79995);
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;
      const delta = sessions.get("peer-delta")!;

      // Locally on delta, bravo & delta vote to evict alpha on Turn 1 (delta stays in PLANNING at Turn 1 with alpha=BOT)
      expect(delta.voteBotTakeover("clan-alf").violation).toBeUndefined();
      expect(
        delta.handleMessage("peer-bravo", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "VOTE_BOT_TAKEOVER",
          turn: 1,
          targetFactionId: "clan-alf",
          voterPeerId: "peer-bravo"
        }).violation
      ).toBeUndefined();
      expect(delta.getSnapshot().slots.find((s) => s.factionId === "clan-alf")?.controller).toBe("BOT");
      expect(delta.getSnapshot().phase).toBe("PLANNING");

      // Meanwhile {alpha, bravo, charlie} evict delta (or complete Turn 1 with all 4) and advance to Turn 2 with alpha STILL HUMAN!
      const abc = new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie"]);
      {
        const q: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
        // alpha, bravo, charlie commit Turn 1 and also receive delta's Turn 1 commit/reveal (or evict delta? Let's complete Turn 1 with all 4 on ABC!)
        const dCommit1 = delta.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0]!;
        const dReveal1: TurnRevealMessage = {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "TURN_REVEAL",
          turn: 1,
          peerId: "peer-delta",
          factionId: "clan-dag",
          commands: [],
          nonce: deterministicNonce("peer-delta", 1)
        };
        for (const p of abc) {
          for (const m of sessions.get(p)!.submitLocalTurn([], deterministicNonce(p, 1)).outbound) {
            q.push({ from: p, msg: m });
          }
        }
        q.push({ from: "peer-delta", msg: dCommit1 });
        q.push({ from: "peer-delta", msg: dReveal1 });
        pumpMesh(sessions, abc, q);
      }
      expect(alpha.getSnapshot().turn).toBe(2);
      expect(bravo.getSnapshot().turn).toBe(2);
      expect(charlie.getSnapshot().turn).toBe(2);

      // Now alpha (current-turn evicted on delta!) and bravo send Turn 2 STATE_HASH_ACKs to delta -> strict majority (2 of 3 remote peers!)
      const aAck2 = alpha.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      const bAck2 = bravo.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      expect(delta.handleMessage("peer-alpha", aAck2).violation).toBeUndefined();
      expect(delta.handleMessage("peer-bravo", bAck2).violation).toBeUndefined();
      expect(delta.hasMajorityAheadAck()).toBe(true);
      expect(delta.getMajorityAheadTurn()).toBe(2);

      // Delta requests reconnect and applies alpha's Turn 2 SNAPSHOT_SYNC -> MUST succeed and restore alpha to HUMAN!
      const req = delta.requestReconnect().outbound[0]!;
      const alphaSnap2 = alpha
        .handleMessage("peer-delta", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      const applyRes = delta.handleMessage("peer-alpha", alphaSnap2);
      expect(applyRes.violation).toBeUndefined();
      expect(applyRes.snapshotApplied).toBe(true);
      expect(delta.getSnapshot().turn).toBe(2);
      expect(delta.getSnapshot().slots.find((s) => s.factionId === "clan-alf")?.controller).toBe("HUMAN");
    }

    // Part C: Permanent pre-turn BOT (evicted on Turn 1, committed into Turn 2 chain) STILL cannot be resurrected while !DESYNCED even with majority!
    {
      const { sessions } = make4PeerSessions(79996);
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;
      const delta = sessions.get("peer-delta")!;

      // Evict charlie on Turn 1 and resolve Turn 1 -> Turn 2 across {alpha, bravo, delta}
      const abd = new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-delta"]);
      const q: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const voter of ["peer-alpha", "peer-bravo"] as const) {
        for (const m of sessions.get(voter)!.voteBotTakeover("clan-cormac").outbound) {
          q.push({ from: voter, msg: m });
        }
      }
      for (const p of abd) {
        for (const m of sessions.get(p)!.submitLocalTurn([], deterministicNonce(p, 1)).outbound) {
          q.push({ from: p, msg: m });
        }
      }
      pumpMesh(sessions, abd, q);
      expect(delta.getSnapshot().turn).toBe(2);
      expect(delta.getSnapshot().slots.find((s) => s.factionId === "clan-cormac")?.controller).toBe("BOT");

      // Advance alpha & bravo to Turn 3, then forge a Turn 3 snapshot resurrecting permanent BOT charlie -> MUST FAIL while !DESYNCED!
      const ab = new Set<PeerId>(["peer-alpha", "peer-bravo"]);
      const q2: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      const dCommit2 = delta.submitLocalTurn([], deterministicNonce("peer-delta", 2)).outbound[0]!;
      const dReveal2: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 2,
        peerId: "peer-delta",
        factionId: "clan-dag",
        commands: [],
        nonce: deterministicNonce("peer-delta", 2)
      };
      for (const p of ab) {
        for (const m of sessions.get(p)!.submitLocalTurn([], deterministicNonce(p, 2)).outbound) {
          q2.push({ from: p, msg: m });
        }
      }
      q2.push({ from: "peer-delta", msg: dCommit2 });
      q2.push({ from: "peer-delta", msg: dReveal2 });
      pumpMesh(sessions, ab, q2);
      expect(alpha.getSnapshot().turn).toBe(3);

      const req = delta.requestReconnect().outbound[0]!;
      const baseSnap3 = alpha
        .handleMessage("peer-delta", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      const resurrectedSlots: PeerSlot[] = baseSnap3.slots.map((s) =>
        s.factionId === "clan-cormac"
          ? {
              ...s,
              controller: "HUMAN",
              peerId: "peer-charlie",
              connectionState: "CONNECTED",
              botPersonality: null
            }
          : s
      );
      const resurrectedSnap: SnapshotSyncMessage = {
        ...baseSnap3,
        slots: resurrectedSlots
      };
      const forgedSlotsHash = computeSlotsHash(resurrectedSlots);
      const tip3 = baseSnap3.turnHashChain[baseSnap3.turnHashChain.length - 1]!;
      for (const pid of ["peer-alpha", "peer-bravo"] as const) {
        delta.handleMessage(pid, {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 3,
          peerId: pid,
          stateHash: tip3.stateHash,
          chainHash: tip3.chainHash,
          slotsHash: forgedSlotsHash
        });
      }
      expect(delta.handleMessage("peer-alpha", resurrectedSnap).violation?.code).toBe("INVALID_SNAPSHOT");
      expect(charlie.getSnapshot().turn).toBe(1);
    }
  });

  it("Carbon Pass 17 MAJOR #5: emits genesis-anchored RECONNECT_REQUEST(lastTurn=1) into outbound when transitioning PLANNING->DESYNCED while awaitingReconnectSync stays armed at turn >= 2", () => {
    const { sessions } = make4PeerSessions(79997);
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // Advance all 4 peers to Turn 2
    const allPeers = new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie", "peer-delta"]);
    {
      const q: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const p of allPeers) {
        for (const m of sessions.get(p)!.submitLocalTurn([], deterministicNonce(p, 1)).outbound) {
          q.push({ from: p, msg: m });
        }
      }
      pumpMesh(sessions, allPeers, q);
    }
    expect(delta.getSnapshot().turn).toBe(2);

    // Advance {alpha, bravo} to Turn 3 so delta receives Turn 3 majority ahead ACKs while still at Turn 2 (PLANNING)
    const ab = new Set<PeerId>(["peer-alpha", "peer-bravo"]);
    {
      const cCommit2 = charlie.submitLocalTurn([], deterministicNonce("peer-charlie", 2)).outbound[0]!;
      const cReveal2: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 2,
        peerId: "peer-charlie",
        factionId: "clan-cormac",
        commands: [],
        nonce: deterministicNonce("peer-charlie", 2)
      };
      const dCommit2 = delta.submitLocalTurn([], deterministicNonce("peer-delta", 2)).outbound[0]!;
      const dReveal2: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 2,
        peerId: "peer-delta",
        factionId: "clan-dag",
        commands: [],
        nonce: deterministicNonce("peer-delta", 2)
      };
      const q: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const p of ab) {
        for (const m of sessions.get(p)!.submitLocalTurn([], deterministicNonce(p, 2)).outbound) {
          q.push({ from: p, msg: m });
        }
      }
      q.push({ from: "peer-charlie", msg: cCommit2 }, { from: "peer-charlie", msg: cReveal2 });
      q.push({ from: "peer-delta", msg: dCommit2 }, { from: "peer-delta", msg: dReveal2 });
      pumpMesh(sessions, ab, q);
    }
    expect(alpha.getSnapshot().turn).toBe(3);

    const aAck3 = alpha.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    const bAck3 = bravo.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    delta.handleMessage("peer-alpha", aAck3);
    delta.handleMessage("peer-bravo", bAck3);
    expect(delta.hasMajorityAheadAck()).toBe(true);

    // Delta calls requestReconnect() while still PLANNING at Turn 2 -> sends RECONNECT_REQUEST(lastTurn=2)
    const reqT2 = delta.requestReconnect().outbound[0]!;
    expect(reqT2.type).toBe("RECONNECT_REQUEST");
    if (reqT2.type === "RECONNECT_REQUEST") {
      expect(reqT2.lastTurn).toBe(2);
    }

    // Now a mismatching Turn 2 STATE_HASH_ACK transitions delta PLANNING -> DESYNCED while awaitingReconnectSync stays armed!
    const desyncRes = delta.handleMessage("peer-charlie", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-charlie",
      stateHash: "f".repeat(64),
      chainHash: "e".repeat(64),
      slotsHash: computeSlotsHash(delta.getSnapshot().slots)
    });
    expect(desyncRes.violation?.code).toBe("DESYNC_DETECTED");
    expect(delta.getSnapshot().phase).toBe("DESYNCED");

    // MUST have emitted a fresh genesis-anchored RECONNECT_REQUEST(lastTurn: 1) into desyncRes.outbound!
    const genesisReq = desyncRes.outbound.find((m) => m.type === "RECONNECT_REQUEST");
    expect(genesisReq).toBeDefined();
    if (genesisReq && genesisReq.type === "RECONNECT_REQUEST") {
      expect(genesisReq.lastTurn).toBe(1);
      expect(genesisReq.lastChainHash).toBe(delta.getSnapshot().turnHashChain[0]!.chainHash);
    }
  });

  it("Carbon Pass 17 MAJOR #6: treats still-connected locally-evicted peers as connected in hasLowerIdHumanConnectedInLocalSlots and canAllowUnattestedMajorityExtension", () => {
    const { sessions } = make4PeerSessions(79998);
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // On delta (Turn 1, PLANNING), locally evict peer-alpha (who is STILL CONNECTED!) and disconnect peer-charlie
    expect(delta.voteBotTakeover("clan-alf").violation).toBeUndefined();
    expect(
      delta.handleMessage("peer-bravo", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "VOTE_BOT_TAKEOVER",
        turn: 1,
        targetFactionId: "clan-alf",
        voterPeerId: "peer-bravo"
      }).violation
    ).toBeUndefined();
    delta.handlePeerDisconnected("peer-charlie");

    // Advance {alpha, bravo, charlie} to Turn 2 (all 4 humans), then advance bravo to Turn 3 (unattested extension)
    const abc = new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie"]);
    {
      const dCommit1 = delta.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0]!;
      const dReveal1: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-delta",
        factionId: "clan-dag",
        commands: [],
        nonce: deterministicNonce("peer-delta", 1)
      };
      const q: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const p of abc) {
        for (const m of sessions.get(p)!.submitLocalTurn([], deterministicNonce(p, 1)).outbound) {
          q.push({ from: p, msg: m });
        }
      }
      q.push({ from: "peer-delta", msg: dCommit1 }, { from: "peer-delta", msg: dReveal1 });
      pumpMesh(sessions, abc, q);
    }
    expect(bravo.getSnapshot().turn).toBe(2);

    // {bravo, charlie} attest Turn 2 (note: peer-alpha did NOT attest Turn 2, so att.coordinatorPeerId is peer-bravo,
    // while in bravo's Turn 2 snapshot peer-alpha is HUMAN and locally on delta peer-alpha was evicted while CONNECTED!)
    const bAck2 = bravo.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    const cAck2 = charlie.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    delta.handleMessage("peer-bravo", bAck2);
    delta.handleMessage("peer-charlie", cAck2);
    expect(delta.hasMajorityAheadAck()).toBe(true);

    // 1. Check hasLowerIdHumanConnectedInLocalSlots: even though peer-alpha is BOT on delta, it is in currentTurnEvictedConnectedPeers,
    // so if bravo claims coordinator when alpha is HUMAN in msg.slots and connected in local slots, wait:
    // here att.coordinatorPeerId === "peer-bravo", so test with alpha+charlie attesting Turn 2 (att.coordinatorPeerId === "peer-alpha")
    // while bravo tries to send Turn 2 SNAPSHOT_SYNC claiming peer-alpha is disconnected in bravo's slots!
    const aAck2 = alpha.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    delta.handleMessage("peer-alpha", aAck2);
    expect(delta.getMajorityAheadAttestation()?.coordinatorPeerId).toBe("peer-alpha");

    const req = delta.requestReconnect().outbound[0]!;
    // Bravo marks alpha & charlie disconnected on bravo so electCoordinatorExcluding(bravo.slots, "peer-delta") === "peer-bravo"
    bravo.handlePeerDisconnected("peer-alpha");
    bravo.handlePeerDisconnected("peer-charlie");
    // 1. Check canAllowUnattestedMajorityExtension FIRST (while delta is still at Turn 1 with alpha in currentTurnEvictedConnectedPeers):
    //    bravo (only remaining HUMAN connected on delta!) tries to send Turn 3 unattested extension -> MUST STILL be REJECTED!
    const bravoSnap2 = bravo
      .handleMessage("peer-delta", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    {
      const q2: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const p of abc) {
        for (const m of sessions.get(p)!.submitLocalTurn([], deterministicNonce(p, 2)).outbound) {
          q2.push({ from: p, msg: m });
        }
      }
      const dC2: TurnCommitMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_COMMIT",
        turn: 2,
        peerId: "peer-delta",
        factionId: "clan-dag",
        commitHash: computeTurnCommitHash(ROOM_ID, 2, "peer-delta", "clan-dag", [], deterministicNonce("peer-delta", 2))
      };
      const dR2: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 2,
        peerId: "peer-delta",
        factionId: "clan-dag",
        commands: [],
        nonce: deterministicNonce("peer-delta", 2)
      };
      q2.push({ from: "peer-delta", msg: dC2 }, { from: "peer-delta", msg: dR2 });
      pumpMesh(sessions, abc, q2);
    }
    expect(bravo.getSnapshot().turn).toBe(3);
    const bravoSnap3 = bravo
      .handleMessage("peer-delta", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(delta.handleMessage("peer-bravo", bravoSnap3).violation?.code).toBe("INVALID_SNAPSHOT");

    // 2. Under Pass 24 MAJOR #3, exact majority-attested Turn 2 bravoSnap2 from attesting partition coordinator bravo
    //    IS accepted AND MUST preserve alpha.connectionState === "CONNECTED" (from currentTurnEvictedConnectedPeers)
    //    so delta.coordinatorPeerId stays "peer-alpha" (never hijacked to "peer-bravo")!
    const bravoSnap2Res = delta.handleMessage("peer-bravo", bravoSnap2);
    expect(bravoSnap2Res.violation).toBeUndefined();
    expect(bravoSnap2Res.snapshotApplied).toBe(true);
    expect(delta.getSnapshot().turn).toBe(2);
    expect(delta.getSnapshot().slots.find((s) => s.peerId === "peer-alpha")?.connectionState).toBe(
      "CONNECTED"
    );
    expect(delta.getSnapshot().coordinatorPeerId).toBe("peer-alpha");
  });

  it("Carbon Pass 17 MAJOR #8 & NECESSARY #1: silently ignores historical Turn T-1 SNAPSHOT_SYNC after Turn T BOT eviction, and adopts same-turn superseded SNAPSHOT_SYNC with missed HUMAN->BOT eviction", () => {
    // Part A (MAJOR #8): Historical Turn T-1 SNAPSHOT_SYNC arriving after Turn T evicted a slot to BOT is silently ignored (no false INVALID_SNAPSHOT)
    {
      const { sessions } = make4PeerSessions(79999);
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;
      const delta = sessions.get("peer-delta")!;

      // Delta requests reconnect at Turn 1, alpha produces Turn 1 SNAPSHOT_SYNC (in-flight, charlie is HUMAN)
      const req1 = delta.requestReconnect().outbound[0]!;
      const inFlightSnapT1 = alpha
        .handleMessage("peer-delta", req1)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;

      // Before inFlightSnapT1 arrives, all 4 peers resolve Turn 1 -> Turn 2 (superseded reconnect!)
      const allPeers = new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie", "peer-delta"]);
      const q: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const p of allPeers) {
        for (const m of sessions.get(p)!.submitLocalTurn([], deterministicNonce(p, 1)).outbound) {
          q.push({ from: p, msg: m });
        }
      }
      pumpMesh(sessions, allPeers, q);
      expect(delta.getSnapshot().turn).toBe(2);

      // On Turn 2, alpha & bravo evict charlie to BOT on delta
      expect(delta.handleMessage("peer-alpha", alpha.voteBotTakeover("clan-cormac").outbound[0]!).violation).toBeUndefined();
      expect(delta.handleMessage("peer-bravo", bravo.voteBotTakeover("clan-cormac").outbound[0]!).violation).toBeUndefined();
      expect(delta.getSnapshot().slots.find((s) => s.factionId === "clan-cormac")?.controller).toBe("BOT");

      // Now alpha's in-flight Turn 1 SNAPSHOT_SYNC (where charlie was still HUMAN) arrives -> MUST be silently ignored!
      const lateRes = delta.handleMessage("peer-alpha", inFlightSnapT1);
      expect(lateRes.violation).toBeUndefined();
      expect(lateRes.snapshotApplied).toBeUndefined();
      expect(lateRes.outbound).toEqual([]);
      expect(delta.getSnapshot().turn).toBe(2);
      expect(delta.getSnapshot().slots.find((s) => s.factionId === "clan-cormac")?.controller).toBe("BOT");
      expect(charlie.getSnapshot().turn).toBe(2);
    }

    // Part B (NECESSARY #1): Same-turn superseded SNAPSHOT_SYNC from lastSupersededReconnectCoordinator with missed Turn T HUMAN->BOT eviction is adopted cleanly!
    {
      const { sessions } = make4PeerSessions(80000);
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const delta = sessions.get("peer-delta")!;

      // Delta requests reconnect at Turn 1 (lastSupersededReconnectCoordinator = peer-alpha after Turn 1 resolves)
      const req1 = delta.requestReconnect().outbound[0]!;
      expect(req1.type).toBe("RECONNECT_REQUEST");

      // All 4 peers resolve Turn 1 -> Turn 2 locally (delta clears awaitingReconnectSync, sets lastSupersededReconnectFromTurn = 1, lastSupersededReconnectCoordinator = peer-alpha)
      const allPeers = new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie", "peer-delta"]);
      const q: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const p of allPeers) {
        for (const m of sessions.get(p)!.submitLocalTurn([], deterministicNonce(p, 1)).outbound) {
          q.push({ from: p, msg: m });
        }
      }
      pumpMesh(sessions, allPeers, q);
      expect(delta.getSnapshot().turn).toBe(2);

      // On Turn 2, alpha & bravo evict charlie to BOT on alpha (delta missed those votes!)
      const aVote = alpha.voteBotTakeover("clan-cormac").outbound[0]!;
      const bVote = bravo.voteBotTakeover("clan-cormac").outbound[0]!;
      const alphaEvictAck = alpha
        .handleMessage("peer-bravo", bVote)
        .outbound.find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      const bravoEvictAck = bravo
        .handleMessage("peer-alpha", aVote)
        .outbound.find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      expect(alpha.getSnapshot().slots.find((s) => s.factionId === "clan-cormac")?.controller).toBe("BOT");
      expect(delta.getSnapshot().slots.find((s) => s.factionId === "clan-cormac")?.controller).toBe("HUMAN");

      // Honest majority {alpha, bravo} attest Turn 2 with post-eviction slotsHash (Pass 18 MAJOR #4)
      expect(delta.handleMessage("peer-alpha", alphaEvictAck).violation).toBeUndefined();
      expect(delta.handleMessage("peer-bravo", bravoEvictAck).violation).toBeUndefined();

      // Alpha now handles delta's Turn 1 RECONNECT_REQUEST and sends its Turn 2 SNAPSHOT_SYNC (with charlie=BOT!)
      const alphaSnapT2 = alpha
        .handleMessage("peer-delta", req1)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;

      // Delta MUST adopt alphaSnapT2 cleanly so charlie updates to BOT immediately (no deadlock)!
      const adoptRes = delta.handleMessage("peer-alpha", alphaSnapT2);
      expect(adoptRes.violation).toBeUndefined();
      expect(adoptRes.snapshotApplied).toBe(true);
      expect(delta.getSnapshot().slots.find((s) => s.factionId === "clan-cormac")?.controller).toBe("BOT");
    }
  });

  it("Carbon Pass 17 NECESSARY #2: caches relayed ahead-turn TURN_REVEAL while awaitingReconnectSync or DESYNCED without false STALE_TURN and replays it on SNAPSHOT_SYNC", () => {
    const { sessions } = make4PeerSessions(80001);
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // Advance {alpha, bravo, delta} to Turn 2 while charlie stays at Turn 1 with awaitingReconnectSync = true
    const abd = new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-delta"]);
    {
      const cCommit1 = charlie.submitLocalTurn([], deterministicNonce("peer-charlie", 1)).outbound[0]!;
      const cReveal1: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-charlie",
        factionId: "clan-cormac",
        commands: [],
        nonce: deterministicNonce("peer-charlie", 1)
      };
      const q: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const p of abd) {
        for (const m of sessions.get(p)!.submitLocalTurn([], deterministicNonce(p, 1)).outbound) {
          q.push({ from: p, msg: m });
        }
      }
      q.push({ from: "peer-charlie", msg: cCommit1 }, { from: "peer-charlie", msg: cReveal1 });
      pumpMesh(sessions, abd, q);
    }
    expect(alpha.getSnapshot().turn).toBe(2);

    // Charlie gets Turn 2 majority ACKs and calls requestReconnect()
    const aAck2 = alpha.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    const bAck2 = bravo.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    charlie.handleMessage("peer-alpha", aAck2);
    charlie.handleMessage("peer-bravo", bAck2);
    const req = charlie.requestReconnect().outbound[0]!;

    // On Turn 2, bravo commits and delta relays bravo's Turn 2 TURN_REVEAL to charlie BEFORE SNAPSHOT_SYNC arrives!
    const bNonce2 = deterministicNonce("peer-bravo", 2);
    const bCommit2 = bravo.submitLocalTurn([], bNonce2).outbound[0] as TurnCommitMessage;
    const bReveal2: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 2,
      peerId: "peer-bravo",
      factionId: "clan-bjorn",
      commands: [],
      nonce: bNonce2
    };
    expect(charlie.handleMessage("peer-bravo", bCommit2).violation).toBeUndefined();
    // Relayed by peer-delta (isRelayed === true) for Turn 2 while charlie is at Turn 1 -> MUST NOT raise STALE_TURN!
    const relayRes = charlie.handleMessage("peer-delta", bReveal2);
    expect(relayRes.violation).toBeUndefined();

    // Now alpha sends Turn 2 SNAPSHOT_SYNC (which does NOT include bravo's reveal) -> charlie MUST replay cached relayed reveal!
    const alphaSnap2 = alpha
      .handleMessage("peer-charlie", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    const syncRes = charlie.handleMessage("peer-alpha", alphaSnap2);
    expect(syncRes.violation).toBeUndefined();
    expect(syncRes.snapshotApplied).toBe(true);
    expect(charlie.getSnapshot().committedFactions).toContain("clan-bjorn");
    expect(charlie.getSnapshot().revealedFactions).toContain("clan-bjorn");
  });

  it("Carbon Pass 18 MAJOR #1: same-turn SNAPSHOT_SYNC with local commit/reveal in snapshot always re-emits TURN_COMMIT and defers TURN_REVEAL until REVEALING", () => {
    const { sessions } = make4PeerSessions(80010);
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // Delta commits Turn 1 locally (say only alpha received delta's commit; bravo & charlie missed it!)
    const deltaNonce = deterministicNonce("peer-delta", 1);
    const deltaCmds: GameCommand[] = [{ type: "RECORD_DEED", factionId: "clan-dag", renownDelta: 5 }];
    const deltaCommit = delta.submitLocalTurn(deltaCmds, deltaNonce).outbound[0] as TurnCommitMessage;
    expect(alpha.handleMessage("peer-delta", deltaCommit).violation).toBeUndefined();

    // Alpha commits Turn 1; bravo and charlie have NOT committed yet (still PLANNING on delta & alpha)
    const alphaCommit = alpha.submitLocalTurn([], deterministicNonce("peer-alpha", 1)).outbound[0] as TurnCommitMessage;
    expect(delta.handleMessage("peer-alpha", alphaCommit).violation).toBeUndefined();

    // Delta enters DESYNCED via fake Turn 1 ACK from charlie, then requests reconnect from alpha
    expect(
      delta.handleMessage("peer-charlie", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 1,
        peerId: "peer-charlie",
        stateHash: "f".repeat(64),
        chainHash: "e".repeat(64),
        slotsHash: computeSlotsHash(delta.getSnapshot().slots)
      }).violation?.code
    ).toBe("DESYNC_DETECTED");

    const req = delta.requestReconnect().outbound[0]!;
    const baseSnap = alpha
      .handleMessage("peer-delta", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    // Simulate a snapshot where coordinator ALREADY holds BOTH delta's commit AND delta's reveal
    // while bravo & charlie have NOT committed yet on delta (delta will be in PLANNING!)
    const snapWithLocalCommitAndReveal: SnapshotSyncMessage = {
      ...baseSnap,
      pendingCommits: {
        ...(baseSnap.pendingCommits ?? {}),
        "clan-dag": deltaCommit.commitHash
      },
      pendingReveals: [
        ...(baseSnap.pendingReveals ?? []),
        {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "TURN_REVEAL",
          turn: 1,
          peerId: "peer-delta",
          factionId: "clan-dag",
          commands: deltaCmds,
          nonce: deltaNonce
        }
      ]
    };

    const syncRes = delta.handleMessage("peer-alpha", snapWithLocalCommitAndReveal);
    expect(syncRes.violation).toBeUndefined();
    expect(syncRes.snapshotApplied).toBe(true);
    expect(delta.getSnapshot().phase).toBe("PLANNING");

    // 1. MUST re-emit delta's TURN_COMMIT even though incomingCommits already contained clan-dag!
    const emittedCommit = syncRes.outbound.find(
      (m): m is TurnCommitMessage => m.type === "TURN_COMMIT" && m.factionId === "clan-dag"
    );
    expect(emittedCommit).toBeDefined();
    expect(emittedCommit!.commitHash).toBe(deltaCommit.commitHash);

    // 2. MUST NOT pre-populate local reveal or leak TURN_REVEAL while still in PLANNING!
    expect(delta.getSnapshot().revealedFactions).not.toContain("clan-dag");
    expect(
      syncRes.outbound.some((m) => m.type === "TURN_REVEAL" && m.factionId === "clan-dag")
    ).toBe(false);
    expect(
      delta.getCurrentTurnMessages().some((m) => m.type === "TURN_REVEAL" && m.factionId === "clan-dag")
    ).toBe(false);

    // 3. Once bravo & charlie commit, delta transitions to REVEALING and MUST emit its TURN_REVEAL!
    const bravoCommit = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0] as TurnCommitMessage;
    const charlieCommit = charlie.submitLocalTurn([], deterministicNonce("peer-charlie", 1)).outbound[0] as TurnCommitMessage;
    expect(delta.handleMessage("peer-bravo", bravoCommit).violation).toBeUndefined();
    const finalCommitRes = delta.handleMessage("peer-charlie", charlieCommit);
    expect(finalCommitRes.violation).toBeUndefined();
    expect(delta.getSnapshot().phase).toBe("REVEALING");
    expect(
      finalCommitRes.outbound.some((m) => m.type === "TURN_REVEAL" && m.factionId === "clan-dag")
    ).toBe(true);
  });

  it("Carbon Pass 18 MAJOR #2: isolates unverified relayed reveals per sender, enforces lowest-turn-wins against commit equivocation stuffing, and prunes obsolete turns across >4-turn lag", () => {
    // Part A: Cross-peer unverified relayed reveal stuffing cannot block direct reveal OR honest relayed reveal
    {
      const { sessions } = make4PeerSessions(80011);
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;
      const delta = sessions.get("peer-delta")!;

      // Advance {alpha, bravo, charlie} to Turn 2 while delta lags at Turn 1
      const abc = new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie"]);
      {
        const dC1 = delta.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0]!;
        const dR1: TurnRevealMessage = {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "TURN_REVEAL",
          turn: 1,
          peerId: "peer-delta",
          factionId: "clan-dag",
          commands: [],
          nonce: deterministicNonce("peer-delta", 1)
        };
        const q: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
        for (const p of abc) {
          for (const m of sessions.get(p)!.submitLocalTurn([], deterministicNonce(p, 1)).outbound) {
            q.push({ from: p, msg: m });
          }
        }
        q.push({ from: "peer-delta", msg: dC1 }, { from: "peer-delta", msg: dR1 });
        pumpMesh(sessions, abc, q);
      }

      const aAck2 = alpha.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      const bAck2 = bravo.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      delta.handleMessage("peer-alpha", aAck2);
      delta.handleMessage("peer-bravo", bAck2);
      const req = delta.requestReconnect().outbound[0]!;

      // Byzantine charlie stuffs 4 fake unverified relayed reveals claiming peerId="peer-bravo" for turns 2..5
      for (const fakeTurn of [2, 3, 4, 5]) {
        const fakeRelay: TurnRevealMessage = {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "TURN_REVEAL",
          turn: fakeTurn,
          peerId: "peer-bravo",
          factionId: "clan-bjorn",
          commands: [],
          nonce: deterministicNonce("fake-byzantine", fakeTurn)
        };
        expect(delta.handleMessage("peer-charlie", fakeRelay).violation).toBeUndefined();
      }

      // Honest bravo commits Turn 2 with real commands and honest alpha relays bravo's REAL Turn 2 reveal BEFORE bravo's commit arrives at delta
      const bNonce2 = deterministicNonce("peer-bravo", 2);
      const bCmds2: GameCommand[] = [{ type: "RECORD_DEED", factionId: "clan-bjorn", renownDelta: 5 }];
      const bCommit2 = bravo.submitLocalTurn(bCmds2, bNonce2).outbound[0] as TurnCommitMessage;
      const bRealReveal2: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 2,
        peerId: "peer-bravo",
        factionId: "clan-bjorn",
        commands: bCmds2,
        nonce: bNonce2
      };

      // Honest alpha relays bravo's real reveal (unverified yet because bravo's commit hasn't reached delta!)
      expect(delta.handleMessage("peer-alpha", bRealReveal2).violation).toBeUndefined();
      // Now bravo's direct commit arrives -> MUST promote alpha's honest relayed reveal and drop charlie's fake relay!
      expect(delta.handleMessage("peer-bravo", bCommit2).violation).toBeUndefined();

      // Now alpha sends Turn 2 SNAPSHOT_SYNC (omitting bravo's reveal) -> delta MUST have bravo's real reveal!
      const alphaSnap2 = alpha
        .handleMessage("peer-delta", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      const syncRes = delta.handleMessage("peer-alpha", alphaSnap2);
      expect(syncRes.violation).toBeUndefined();
      expect(syncRes.snapshotApplied).toBe(true);
      expect(delta.getSnapshot().committedFactions).toContain("clan-bjorn");
      expect(delta.getSnapshot().revealedFactions).toContain("clan-bjorn");
    }

    // Part B: Higher-turn commit stuffing (T+1..T+4) CANNOT drop Turn T commit and allow coordinator equivocation!
    {
      const { sessions } = make4PeerSessions(80012);
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;
      const delta = sessions.get("peer-delta")!;

      const abc = new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie"]);
      {
        const dC1 = delta.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0]!;
        const dR1: TurnRevealMessage = {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "TURN_REVEAL",
          turn: 1,
          peerId: "peer-delta",
          factionId: "clan-dag",
          commands: [],
          nonce: deterministicNonce("peer-delta", 1)
        };
        const q: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
        for (const p of abc) {
          for (const m of sessions.get(p)!.submitLocalTurn([], deterministicNonce(p, 1)).outbound) {
            q.push({ from: p, msg: m });
          }
        }
        q.push({ from: "peer-delta", msg: dC1 }, { from: "peer-delta", msg: dR1 });
        pumpMesh(sessions, abc, q);
      }

      const aAck2 = alpha.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      const bAck2 = bravo.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      delta.handleMessage("peer-alpha", aAck2);
      delta.handleMessage("peer-bravo", bAck2);
      const req = delta.requestReconnect().outbound[0]!;

      // Malicious coordinator alpha pre-fills Turn 3, 4, 5, 6 commits (filling 4-slot cap!)
      for (const futureTurn of [3, 4, 5, 6]) {
        expect(
          delta.handleMessage("peer-alpha", {
            protocolVersion: MP_PROTOCOL_VERSION,
            roomId: ROOM_ID,
            type: "TURN_COMMIT",
            turn: futureTurn,
            peerId: "peer-alpha",
            factionId: "clan-alf",
            commitHash: computeTurnCommitHash(ROOM_ID, futureTurn, "peer-alpha", "clan-alf", [], deterministicNonce("alpha-stuff", futureTurn))
          }).violation
        ).toBeUndefined();
      }

      // Now alpha sends Turn 2 commit hashA (at highestMajTurn = 2) -> lowest-turn-wins MUST evict Turn 6 and retain Turn 2!
      const alphaCommit2A = alpha.submitLocalTurn([], deterministicNonce("peer-alpha-A", 2)).outbound[0] as TurnCommitMessage;
      expect(delta.handleMessage("peer-alpha", alphaCommit2A).violation).toBeUndefined();

      // Now alpha tries to equivocate in Turn 2 SNAPSHOT_SYNC with hashB -> MUST reject with CONFLICTING_COMMIT!
      const baseSnap2 = alpha
        .handleMessage("peer-delta", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      const equivSnap2: SnapshotSyncMessage = {
        ...baseSnap2,
        pendingCommits: {
          ...(baseSnap2.pendingCommits ?? {}),
          "clan-alf": "c".repeat(64)
        },
        pendingReveals: []
      };
      const eqRes = delta.handleMessage("peer-alpha", equivSnap2);
      expect(eqRes.violation?.code).toBe("CONFLICTING_COMMIT");
      expect(eqRes.snapshotApplied).toBeUndefined();
    }

    // Part C: >4 turns of honest lag prunes obsolete turns (< highestMajTurn) so Turn 7 commit/reveal still caches & replays!
    {
      const { sessions } = make4PeerSessions(80013);
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;
      const delta = sessions.get("peer-delta")!;

      const req = delta.requestReconnect().outbound[0]!;
      const abc = new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie"]);

      // Advance {alpha, bravo, charlie} through Turns 1..6 (reaching Turn 7!) while feeding bravo's Turns 2..5 commits to delta at Turn 1
      for (let t = 1; t <= 6; t++) {
        const dNonce = deterministicNonce("peer-delta", t);
        const dC: TurnCommitMessage = {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "TURN_COMMIT",
          turn: t,
          peerId: "peer-delta",
          factionId: "clan-dag",
          commitHash: computeTurnCommitHash(ROOM_ID, t, "peer-delta", "clan-dag", [], dNonce)
        };
        const dR: TurnRevealMessage = {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "TURN_REVEAL",
          turn: t,
          peerId: "peer-delta",
          factionId: "clan-dag",
          commands: [],
          nonce: dNonce
        };
        const q: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
        for (const p of abc) {
          for (const m of sessions.get(p)!.submitLocalTurn([], deterministicNonce(p, t)).outbound) {
            q.push({ from: p, msg: m });
            // Feed bravo's Turn 2..5 commits to delta while delta is still at Turn 1 (fills 4 entries!)
            if (p === "peer-bravo" && m.type === "TURN_COMMIT" && t >= 2 && t <= 5) {
              expect(delta.handleMessage("peer-bravo", m).violation).toBeUndefined();
            }
          }
        }
        q.push({ from: "peer-delta", msg: dC }, { from: "peer-delta", msg: dR });
        pumpMesh(sessions, abc, q);
      }
      expect(alpha.getSnapshot().turn).toBe(7);

      // Now Turn 7 majority ACKs arrive at delta (highestMajTurn = 7)
      const aAck7 = alpha.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      const bAck7 = bravo.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      delta.handleMessage("peer-alpha", aAck7);
      delta.handleMessage("peer-bravo", bAck7);
      expect(delta.getMajorityAheadTurn()).toBe(7);

      // Bravo commits & reveals Turn 7 -> delta MUST prune obsolete Turns 2..5 and cache Turn 7!
      const bNonce7 = deterministicNonce("peer-bravo", 7);
      const bCommit7 = bravo.submitLocalTurn([], bNonce7).outbound[0] as TurnCommitMessage;
      const bReveal7: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 7,
        peerId: "peer-bravo",
        factionId: "clan-bjorn",
        commands: [],
        nonce: bNonce7
      };
      expect(delta.handleMessage("peer-bravo", bCommit7).violation).toBeUndefined();
      expect(delta.handleMessage("peer-bravo", bReveal7).violation).toBeUndefined();

      // Alpha sends Turn 7 SNAPSHOT_SYNC -> delta MUST replay bravo's Turn 7 commit & reveal!
      const alphaSnap7 = alpha
        .handleMessage("peer-delta", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      const syncRes = delta.handleMessage("peer-alpha", alphaSnap7);
      expect(syncRes.violation).toBeUndefined();
      expect(syncRes.snapshotApplied).toBe(true);
      expect(delta.getSnapshot().turn).toBe(7);
      expect(delta.getSnapshot().committedFactions).toContain("clan-bjorn");
      expect(delta.getSnapshot().revealedFactions).toContain("clan-bjorn");
    }
  });

  it("Carbon Pass 18 MAJOR #3: rotates currentTurnEvictedPeers into prevTurnEvictedPeers across T->T+1 so split-vote immediate turn resolution recovers cleanly from Turn T+1 majority without allowing solo evicted DoS", () => {
    // Helper: 3-peer session (alpha, bravo, delta)
    const make3Peer = (seed: number) => {
      const slots: PeerSlot[] = [
        {
          slot: 0,
          factionId: "clan-alf",
          factionName: "Clan Alf",
          controller: "HUMAN",
          peerId: "peer-alpha",
          originalPeerId: "peer-alpha",
          connectionState: "CONNECTED",
          botPersonality: null
        },
        {
          slot: 1,
          factionId: "clan-bjorn",
          factionName: "Clan Bjorn",
          controller: "HUMAN",
          peerId: "peer-bravo",
          originalPeerId: "peer-bravo",
          connectionState: "CONNECTED",
          botPersonality: null
        },
        {
          slot: 2,
          factionId: "clan-dag",
          factionName: "Clan Dag",
          controller: "HUMAN",
          peerId: "peer-delta",
          originalPeerId: "peer-delta",
          connectionState: "CONNECTED",
          botPersonality: null
        }
      ];
      const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
      const initialState = createInitialState(
        {
          seed,
          mapId: TWIN_FJORDS_MAP.id,
          factions: slots.map((s) => ({ id: s.factionId, name: s.factionName, isHuman: true }))
        },
        hexMap
      );
      const sessions = new Map<PeerId, P2PTurnSyncSession>();
      for (const s of slots) {
        sessions.set(
          s.peerId!,
          new P2PTurnSyncSession({
            roomId: ROOM_ID,
            localPeerId: s.peerId!,
            mapDefinition: TWIN_FJORDS_MAP,
            hexMap,
            slots,
            initialState
          })
        );
      }
      return sessions;
    };

    // Test BOTH Turn 2 ACK arrival orders: (bravo first -> alpha second) AND (alpha first -> bravo second)
    for (const alphaAckFirst of [false, true]) {
      const sessions = make3Peer(alphaAckFirst ? 80015 : 80014);
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const delta = sessions.get("peer-delta")!;

      // All 3 commit Turn 1 with alpha having a real command so Turn 2 state differs from bot-taken-over alpha
      const aCommit = alpha
        .submitLocalTurn([{ type: "RECORD_DEED", factionId: "clan-alf", renownDelta: 5 }], deterministicNonce("peer-alpha", 1))
        .outbound[0] as TurnCommitMessage;
      const bCommit = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0] as TurnCommitMessage;
      const dCommit = delta.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0] as TurnCommitMessage;

      // Deliver all 3 commits to alpha & bravo (they reveal and resolve Turn 1 -> Turn 2 with all 3 HUMANs!)
      const dReveal1: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-delta",
        factionId: "clan-dag",
        commands: [],
        nonce: deterministicNonce("peer-delta", 1)
      };
      const abQueue: Array<{ from: PeerId; msg: P2PWireMessage }> = [
        { from: "peer-alpha", msg: aCommit },
        { from: "peer-bravo", msg: bCommit },
        { from: "peer-delta", msg: dCommit },
        { from: "peer-delta", msg: dReveal1 }
      ];
      pumpMesh(sessions, new Set<PeerId>(["peer-alpha", "peer-bravo"]), abQueue);
      expect(alpha.getSnapshot().turn).toBe(2);
      expect(bravo.getSnapshot().turn).toBe(2);

      // Meanwhile on delta: delta gets bravo's commit & reveal, alpha's commit (NOT alpha's reveal),
      // and a split-vote evicts alpha on Turn 1 -> IMMEDIATELY resolves Turn 1 -> Turn 2 on delta with alpha=BOT!
      expect(delta.handleMessage("peer-alpha", aCommit).violation).toBeUndefined();
      expect(delta.handleMessage("peer-bravo", bCommit).violation).toBeUndefined();
      expect(
        delta.handleMessage("peer-bravo", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "TURN_REVEAL",
          turn: 1,
          peerId: "peer-bravo",
          factionId: "clan-bjorn",
          commands: [],
          nonce: deterministicNonce("peer-bravo", 1)
        }).violation
      ).toBeUndefined();
      expect(delta.voteBotTakeover("clan-alf").violation).toBeUndefined();
      const evictAndResolve = delta.handleMessage("peer-bravo", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "VOTE_BOT_TAKEOVER",
        turn: 1,
        targetFactionId: "clan-alf",
        voterPeerId: "peer-bravo"
      });
      expect(evictAndResolve.violation).toBeUndefined();
      expect(evictAndResolve.turnResolved).toBeDefined();
      expect(delta.getSnapshot().turn).toBe(2);
      expect(delta.getSnapshot().slots.find((s) => s.factionId === "clan-alf")?.controller).toBe("BOT");

      // Security invariant: while !DESYNCED at Turn 2, evicted alpha CANNOT submit Turn 2 commits/reveals/votes
      const alphaCommit2 = alpha.submitLocalTurn([], deterministicNonce("peer-alpha", 2)).outbound[0] as TurnCommitMessage;
      expect(delta.handleMessage("peer-alpha", alphaCommit2).violation).toBeUndefined();
      expect(delta.getSnapshot().committedFactions).not.toContain("clan-alf");

      const aAck2 = alpha.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      const bAck2 = bravo.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;

      if (alphaAckFirst) {
        // Alpha's Turn 2 ACK alone MUST NOT flip delta into DESYNCED or trigger solo majority!
        const aRes = delta.handleMessage("peer-alpha", aAck2);
        expect(aRes.violation).toBeUndefined();
        expect(delta.getSnapshot().phase).toBe("PLANNING");
        expect(delta.hasMajorityAheadAck()).toBe(false);

        // Now bravo's Turn 2 ACK arrives -> delta enters DESYNCED and IMMEDIATELY has majority ahead ACK from {alpha, bravo}!
        const bRes = delta.handleMessage("peer-bravo", bAck2);
        expect(bRes.violation?.code).toBe("DESYNC_DETECTED");
        expect(delta.getSnapshot().phase).toBe("DESYNCED");
        expect(delta.hasMajorityAheadAck()).toBe(true);
      } else {
        // Bravo's Turn 2 ACK arrives first -> delta enters DESYNCED with alpha copied into desyncEvictedPeers!
        const bRes = delta.handleMessage("peer-bravo", bAck2);
        expect(bRes.violation?.code).toBe("DESYNC_DETECTED");
        expect(delta.getSnapshot().phase).toBe("DESYNCED");
        // Alpha's Turn 2 ACK arrives next -> accepted into aheadAckByPeer -> hasMajorityAheadAck() becomes true!
        const aRes = delta.handleMessage("peer-alpha", aAck2);
        expect(aRes.violation).toBeUndefined();
        expect(delta.hasMajorityAheadAck()).toBe(true);
      }

      // Delta requests reconnect and MUST accept alpha's Turn 2 SNAPSHOT_SYNC, restoring alpha to HUMAN!
      const req = delta.requestReconnect().outbound[0]!;
      const alphaSnap2 = alpha
        .handleMessage("peer-delta", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      const syncRes = delta.handleMessage("peer-alpha", alphaSnap2);
      expect(syncRes.violation).toBeUndefined();
      expect(syncRes.snapshotApplied).toBe(true);
      expect(delta.getSnapshot().phase).toBe("PLANNING");
      expect(delta.getSnapshot().slots.find((s) => s.factionId === "clan-alf")?.controller).toBe("HUMAN");
      expect(delta.getSnapshot().stateHash).toBe(alpha.getSnapshot().stateHash);
    }
  });

  it("Carbon Pass 18 MAJOR #4: rejects unattested same-turn SNAPSHOT_SYNC with differing slotsHash (both awaitingReconnectSync and superseded paths), and accepts when strict-majority same-turn ACKs attest it", () => {
    // Subcase A: awaitingReconnectSync === true, phase !== DESYNCED -> 1 Byzantine coordinator tries to unilaterally evict charlie to BOT on same-turn SNAPSHOT_SYNC
    {
      const { sessions } = make4PeerSessions(80016);
      const alpha = sessions.get("peer-alpha")!;
      const delta = sessions.get("peer-delta")!;

      const req = delta.requestReconnect().outbound[0]!;
      const baseSnap = alpha
        .handleMessage("peer-delta", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      const forgedSlots: PeerSlot[] = baseSnap.slots.map((s) =>
        s.factionId === "clan-cormac"
          ? {
              ...s,
              controller: "BOT" as const,
              peerId: null,
              connectionState: "DISCONNECTED" as const,
              botPersonality: BOT_PERSONALITIES[s.slot % BOT_PERSONALITIES.length]!
            }
          : s
      );
      const forgedSnap: SnapshotSyncMessage = { ...baseSnap, slots: forgedSlots };
      const res = delta.handleMessage("peer-alpha", forgedSnap);
      expect(res.violation?.code).toBe("INVALID_SNAPSHOT");
      expect(res.snapshotApplied).toBeUndefined();
      expect(delta.getSnapshot().slots.find((s) => s.factionId === "clan-cormac")?.controller).toBe("HUMAN");
    }

    // Subcase B: superseded-reconnect path (!awaitingReconnectSync, phase !== DESYNCED) -> 1 Byzantine coordinator tries to unilaterally evict charlie to BOT WITHOUT majority ACKs -> REJECTED!
    // Then WITH strict-majority Turn 2 STATE_HASH_ACKs from {alpha, bravo} attesting charlie=BOT -> ACCEPTED!
    {
      const { sessions } = make4PeerSessions(80017);
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const delta = sessions.get("peer-delta")!;

      const req1 = delta.requestReconnect().outbound[0]!;
      const allPeers = new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie", "peer-delta"]);
      const q: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const p of allPeers) {
        for (const m of sessions.get(p)!.submitLocalTurn([], deterministicNonce(p, 1)).outbound) {
          q.push({ from: p, msg: m });
        }
      }
      pumpMesh(sessions, allPeers, q);
      expect(delta.getSnapshot().turn).toBe(2);

      // Alpha & bravo evict charlie to BOT on Turn 2
      const aVote = alpha.voteBotTakeover("clan-cormac").outbound[0]!;
      const bVote = bravo.voteBotTakeover("clan-cormac").outbound[0]!;
      const alphaEvictOut = alpha.handleMessage("peer-bravo", bVote).outbound;
      const bravoEvictOut = bravo.handleMessage("peer-alpha", aVote).outbound;
      const alphaAck2 = alphaEvictOut.find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      const bravoAck2 = bravoEvictOut.find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      expect(alphaAck2).toBeDefined();
      expect(bravoAck2).toBeDefined();

      const alphaSnapT2 = alpha
        .handleMessage("peer-delta", req1)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;

      // BEFORE receiving strict-majority Turn 2 ACKs with new slotsHash -> MUST reject!
      const unattestedRes = delta.handleMessage("peer-alpha", alphaSnapT2);
      expect(unattestedRes.violation?.code).toBe("INVALID_SNAPSHOT");
      expect(unattestedRes.snapshotApplied).toBeUndefined();
      expect(delta.getSnapshot().slots.find((s) => s.factionId === "clan-cormac")?.controller).toBe("HUMAN");

      // AFTER receiving strict-majority Turn 2 ACKs from {alpha, bravo} -> MUST accept!
      expect(delta.handleMessage("peer-alpha", alphaAck2).violation).toBeUndefined();
      expect(delta.handleMessage("peer-bravo", bravoAck2).violation).toBeUndefined();
      const attestedRes = delta.handleMessage("peer-alpha", alphaSnapT2);
      expect(attestedRes.violation).toBeUndefined();
      expect(attestedRes.snapshotApplied).toBe(true);
      expect(delta.getSnapshot().slots.find((s) => s.factionId === "clan-cormac")?.controller).toBe("BOT");
    }
  });

  it("Carbon Pass 18 NECESSARY #1: resolveCurrentTurn preserves awaitingReconnectSync and emits genesis RECONNECT_REQUEST(lastTurn=1) when bufferedAcks trigger DESYNCED", () => {
    const { sessions } = make4PeerSessions(80018);
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // Advance all 4 peers to Turn 2
    const allPeers = new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie", "peer-delta"]);
    {
      const q: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const p of allPeers) {
        for (const m of sessions.get(p)!.submitLocalTurn([], deterministicNonce(p, 1)).outbound) {
          q.push({ from: p, msg: m });
        }
      }
      pumpMesh(sessions, allPeers, q);
    }
    expect(delta.getSnapshot().turn).toBe(2);

    // Create a divergent Turn 3 majority state on {alpha, bravo, charlie} (e.g., alpha & bravo evicted charlie or played different commands on Turn 2 in a separate branch)
    // Simplest clean divergence: {alpha, bravo, charlie} advance Turn 2 -> Turn 3 with all 4 humans (delta's Turn 2 command is empty),
    // while on delta, delta's Turn 2 includes a RECORD_DEED command that alpha/bravo/charlie didn't have? No, commit hash enforces identical commands.
    // Instead, create a forked Turn 3 majority ACK with different stateHash/chainHash from {alpha, bravo} buffered on delta at Turn 2!
    const forkedStateHash = "a".repeat(64);
    const forkedChainHash = "b".repeat(64);
    const forkedSlotsHash = computeSlotsHash(delta.getSnapshot().slots);
    for (const pid of ["peer-alpha", "peer-bravo"] as const) {
      expect(
        delta.handleMessage(pid, {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 3,
          peerId: pid,
          stateHash: forkedStateHash,
          chainHash: forkedChainHash,
          slotsHash: forkedSlotsHash
        }).violation
      ).toBeUndefined();
    }
    expect(delta.hasMajorityAheadAck()).toBe(true);

    // Delta calls requestReconnect() at Turn 2 -> awaitingReconnectSync = true, lastTurn = 2
    const req2 = delta.requestReconnect().outbound[0]!;
    expect(req2.type).toBe("RECONNECT_REQUEST");
    if (req2.type === "RECONNECT_REQUEST") {
      expect(req2.lastTurn).toBe(2);
    }

    // Now all 4 peers complete Turn 2 locally on delta -> resolveCurrentTurn() advances 2 -> 3 and replays buffered Turn 3 ACKs!
    const dStep = delta.submitLocalTurn([], deterministicNonce("peer-delta", 2));
    expect(dStep.violation).toBeUndefined();
    for (const p of [alpha, bravo, charlie]) {
      const c = p.submitLocalTurn([], deterministicNonce(p.getSnapshot().localPeerId, 2)).outbound[0] as TurnCommitMessage;
      expect(delta.handleMessage(c.peerId, c).violation).toBeUndefined();
    }
    let resolveStep = delta.handleMessage("peer-alpha", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 2,
      peerId: "peer-alpha",
      factionId: "clan-alf",
      commands: [],
      nonce: deterministicNonce("peer-alpha", 2)
    });
    expect(resolveStep.violation).toBeUndefined();
    resolveStep = delta.handleMessage("peer-bravo", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 2,
      peerId: "peer-bravo",
      factionId: "clan-bjorn",
      commands: [],
      nonce: deterministicNonce("peer-bravo", 2)
    });
    expect(resolveStep.violation).toBeUndefined();
    resolveStep = delta.handleMessage("peer-charlie", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 2,
      peerId: "peer-charlie",
      factionId: "clan-cormac",
      commands: [],
      nonce: deterministicNonce("peer-charlie", 2)
    });

    // resolveCurrentTurn MUST have entered DESYNCED at Turn 3, KEPT awaitingReconnectSync armed,
    // and emitted a genesis RECONNECT_REQUEST(lastTurn: 1) in outbound!
    expect(resolveStep.violation?.code).toBe("DESYNC_DETECTED");
    expect(delta.getSnapshot().turn).toBe(3);
    expect(delta.getSnapshot().phase).toBe("DESYNCED");
    const genesisReq = resolveStep.outbound.find((m) => m.type === "RECONNECT_REQUEST");
    expect(genesisReq).toBeDefined();
    if (genesisReq && genesisReq.type === "RECONNECT_REQUEST") {
      expect(genesisReq.lastTurn).toBe(1);
      expect(genesisReq.lastChainHash).toBe(delta.getSnapshot().turnHashChain[0]!.chainHash);
    }
  });

  it("Carbon Pass 18 NECESSARY #2: caches same-turn relayed TURN_REVEAL during DESYNCED and promotes it on commit/SNAPSHOT_SYNC", () => {
    const { sessions } = make4PeerSessions(80019);
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // Delta enters DESYNCED at Turn 1 via fake ACK from charlie
    expect(
      delta.handleMessage("peer-charlie", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 1,
        peerId: "peer-charlie",
        stateHash: "f".repeat(64),
        chainHash: "e".repeat(64),
        slotsHash: computeSlotsHash(delta.getSnapshot().slots)
      }).violation?.code
    ).toBe("DESYNC_DETECTED");
    expect(delta.getSnapshot().phase).toBe("DESYNCED");

    // While delta is DESYNCED at Turn 1, bravo relays charlie's Turn 1 TURN_REVEAL BEFORE charlie's Turn 1 TURN_COMMIT reaches delta!
    const cNonce = deterministicNonce("peer-charlie", 1);
    const cCmds: GameCommand[] = [{ type: "RECORD_DEED", factionId: "clan-cormac", renownDelta: 5 }];
    const cCommit = charlie.submitLocalTurn(cCmds, cNonce).outbound[0] as TurnCommitMessage;
    const cReveal: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 1,
      peerId: "peer-charlie",
      factionId: "clan-cormac",
      commands: cCmds,
      nonce: cNonce
    };

    // Relayed same-turn reveal during DESYNCED MUST be cached (no violation)
    expect(delta.handleMessage("peer-bravo", cReveal).violation).toBeUndefined();
    // Now charlie's Turn 1 commit arrives at delta while still DESYNCED -> promotes cached relayed reveal!
    expect(delta.handleMessage("peer-charlie", cCommit).violation).toBeUndefined();

    // Delta recovers via same-turn Turn 1 SNAPSHOT_SYNC from alpha (which does NOT have charlie's reveal)
    const req = delta.requestReconnect().outbound[0]!;
    const alphaSnap1 = alpha
      .handleMessage("peer-delta", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    const syncRes = delta.handleMessage("peer-alpha", alphaSnap1);
    expect(syncRes.violation).toBeUndefined();
    expect(syncRes.snapshotApplied).toBe(true);
    expect(delta.getSnapshot().committedFactions).toContain("clan-cormac");
    expect(delta.getSnapshot().revealedFactions).toContain("clan-cormac");
  });

  it("Carbon Pass 18 MINOR #1: archives evicted peer votes into pendingResyncVotes and preserves currentTurnEvictedPeers on mid-turn DESYNCED auto-clear", () => {
    // Part A: Evicted peer's current-turn and next-turn bot takeover votes are archived and replayed if snapshot restores that peer
    {
      const { sessions } = make4PeerSessions(80020);
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const delta = sessions.get("peer-delta")!;

      // Alpha votes to evict charlie on Turn 1 on delta
      expect(
        delta.handleMessage("peer-alpha", alpha.voteBotTakeover("clan-cormac").outbound[0]!).violation
      ).toBeUndefined();
      // Alpha also sends a buffered Turn 2 vote to evict charlie
      expect(
        delta.handleMessage("peer-alpha", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "VOTE_BOT_TAKEOVER",
          turn: 2,
          targetFactionId: "clan-cormac",
          voterPeerId: "peer-alpha"
        }).violation
      ).toBeUndefined();

      // Delta locally evicts alpha on Turn 1 (archives alpha's Turn 1 & Turn 2 votes into pendingResyncVotes!)
      expect(delta.voteBotTakeover("clan-alf").violation).toBeUndefined();
      expect(
        delta.handleMessage("peer-bravo", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "VOTE_BOT_TAKEOVER",
          turn: 1,
          targetFactionId: "clan-alf",
          voterPeerId: "peer-bravo"
        }).violation
      ).toBeUndefined();
      expect(delta.getSnapshot().slots.find((s) => s.factionId === "clan-alf")?.controller).toBe("BOT");

      // Delta enters DESYNCED (Pass 28 MAJOR #3 forbids non-DESYNCED same-turn BOT->HUMAN restoration; DESYNCED majority restores alpha!)
      expect(
        delta.handleMessage("peer-charlie", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 1,
          peerId: "peer-charlie",
          stateHash: "f".repeat(64),
          chainHash: "e".repeat(64),
          slotsHash: computeSlotsHash(delta.getSnapshot().slots)
        }).violation?.code
      ).toBe("DESYNC_DETECTED");
      expect(delta.getSnapshot().phase).toBe("DESYNCED");

      // Honest majority {alpha, bravo} attest Turn 1 with alpha STILL HUMAN!
      const aAck1 = alpha.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      const bAck1 = bravo.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      expect(delta.handleMessage("peer-alpha", aAck1).violation).toBeUndefined();
      expect(delta.handleMessage("peer-bravo", bAck1).violation).toBeUndefined();

      // Delta requests reconnect and receives Turn 1 SNAPSHOT_SYNC from alpha (omitting pendingBotTakeoverVotes for charlie? No, alpha has it, so strip alpha's vote or test with bravo as coord; actually clear alpha's vote in snapshot copy to verify restoration comes from pendingResyncVotes!)
      const req = delta.requestReconnect().outbound[0]!;
      const alphaSnap1 = alpha
        .handleMessage("peer-delta", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      const snapWithoutVotes: SnapshotSyncMessage = {
        ...alphaSnap1,
        pendingBotTakeoverVotes: {}
      };
      const syncRes = delta.handleMessage("peer-alpha", snapWithoutVotes);
      expect(syncRes.violation).toBeUndefined();
      expect(syncRes.snapshotApplied).toBe(true);
      expect(delta.getSnapshot().botTakeoverVotes["clan-cormac"]).toContain("peer-alpha");
    }

    // Part B: Mid-turn DESYNCED auto-clear preserves currentTurnEvictedPeers / currentTurnEvictedConnectedPeers until Turn T resolves
    {
      const { sessions, slots } = make4PeerSessions(80021);
      const charlie = sessions.get("peer-charlie")!;

      expect(
        charlie.handleMessage("peer-delta", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 1,
          peerId: "peer-delta",
          stateHash: "f".repeat(64),
          chainHash: "e".repeat(64),
          slotsHash: computeSlotsHash(slots)
        }).violation?.code
      ).toBe("DESYNC_DETECTED");

      // Evict alpha while DESYNCED (alpha is still CONNECTED)
      expect(charlie.voteBotTakeover("clan-alf").violation).toBeUndefined();
      expect(
        charlie.handleMessage("peer-bravo", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "VOTE_BOT_TAKEOVER",
          turn: 1,
          targetFactionId: "clan-alf",
          voterPeerId: "peer-bravo"
        }).violation
      ).toBeUndefined();

      // Now evict offending peer-delta -> DESYNCED auto-clears mid-turn (still Turn 1!)
      expect(charlie.voteBotTakeover("clan-dag").violation).toBeUndefined();
      expect(
        charlie.handleMessage("peer-bravo", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "VOTE_BOT_TAKEOVER",
          turn: 1,
          targetFactionId: "clan-dag",
          voterPeerId: "peer-bravo"
        }).violation
      ).toBeUndefined();
      expect(charlie.getSnapshot().phase).toBe("PLANNING");

      expect(remoteRosterOf(charlie)).toEqual(new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-delta"]));
      expect(isRemotePeerConnectedOn(charlie, "peer-alpha")).toBe(true);
    }
  });

  it("Carbon Pass 19 MAJOR #1: promotes same-turn out-of-order TURN_REVEAL cached during DESYNCED across handleTurnCommit (any phase), preserves it across handleSnapshotSync, and promotes on resolveCurrentTurn bufferedCommits replay", () => {
    // Subcase A: direct out-of-order TURN_REVEAL(1) cached while DESYNCED -> promoted when TURN_COMMIT(1) arrives while still DESYNCED
    {
      const { sessions } = make4PeerSessions(80101);
      const bravo = sessions.get("peer-bravo")!;
      const delta = sessions.get("peer-delta")!;

      expect(
        delta.handleMessage("peer-charlie", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 1,
          peerId: "peer-charlie",
          stateHash: "f".repeat(64),
          chainHash: "e".repeat(64),
          slotsHash: computeSlotsHash(delta.getSnapshot().slots)
        }).violation?.code
      ).toBe("DESYNC_DETECTED");

      const bNonce = deterministicNonce("peer-bravo", 1);
      const bCmds: GameCommand[] = [{ type: "RECORD_DEED", factionId: "clan-bjorn", renownDelta: 5 }];
      const bCommit = bravo.submitLocalTurn(bCmds, bNonce).outbound[0] as TurnCommitMessage;
      const bReveal: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-bravo",
        factionId: "clan-bjorn",
        commands: bCmds,
        nonce: bNonce
      };

      expect(delta.handleMessage("peer-bravo", bReveal).violation).toBeUndefined();
      expect(delta.handleMessage("peer-bravo", bCommit).violation).toBeUndefined();
      expect(delta.getSnapshot().committedFactions).toContain("clan-bjorn");
      expect(delta.getSnapshot().revealedFactions).toContain("clan-bjorn");
    }

    // Subcase B: direct AND relayed out-of-order TURN_REVEAL(1) cached while DESYNCED -> same-turn SNAPSHOT_SYNC recovers to PLANNING before commits arrive -> TURN_COMMIT(1) in PLANNING promotes both reveals & gossips in REVEALING
    {
      const { sessions } = make4PeerSessions(80102);
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;
      const delta = sessions.get("peer-delta")!;

      expect(
        delta.handleMessage("peer-charlie", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 1,
          peerId: "peer-charlie",
          stateHash: "f".repeat(64),
          chainHash: "e".repeat(64),
          slotsHash: computeSlotsHash(delta.getSnapshot().slots)
        }).violation?.code
      ).toBe("DESYNC_DETECTED");

      const bNonce = deterministicNonce("peer-bravo", 1);
      const bCmds: GameCommand[] = [{ type: "RECORD_DEED", factionId: "clan-bjorn", renownDelta: 5 }];
      const bCommit = bravo.submitLocalTurn(bCmds, bNonce).outbound[0] as TurnCommitMessage;
      const bReveal: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-bravo",
        factionId: "clan-bjorn",
        commands: bCmds,
        nonce: bNonce
      };
      const cNonce = deterministicNonce("peer-charlie", 1);
      const cCmds: GameCommand[] = [{ type: "RECORD_DEED", factionId: "clan-cormac", renownDelta: 5 }];
      const cCommit = charlie.submitLocalTurn(cCmds, cNonce).outbound[0] as TurnCommitMessage;
      const cReveal: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-charlie",
        factionId: "clan-cormac",
        commands: cCmds,
        nonce: cNonce
      };

      // Cache direct bravo reveal and relayed charlie reveal while DESYNCED
      expect(delta.handleMessage("peer-bravo", bReveal).violation).toBeUndefined();
      expect(delta.handleMessage("peer-alpha", cReveal).violation).toBeUndefined();

      // Recover via same-turn SNAPSHOT_SYNC from alpha (no commits yet) -> PLANNING
      const req = delta.requestReconnect().outbound[0]!;
      const alphaSnap = alpha
        .handleMessage("peer-delta", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      const syncRes = delta.handleMessage("peer-alpha", alphaSnap);
      expect(syncRes.violation).toBeUndefined();
      expect(syncRes.snapshotApplied).toBe(true);
      expect(delta.getSnapshot().phase).toBe("PLANNING");

      // Commits arrive AFTER snapshot recovery while PLANNING -> MUST promote cached reveals!
      expect(delta.handleMessage("peer-bravo", bCommit).violation).toBeUndefined();
      expect(delta.handleMessage("peer-charlie", cCommit).violation).toBeUndefined();
      expect(delta.getSnapshot().revealedFactions).toContain("clan-bjorn");
      expect(delta.getSnapshot().revealedFactions).toContain("clan-cormac");

      // Alpha & delta commit -> transitions to REVEALING and gossips both promoted reveals!
      const aCommit = alpha.submitLocalTurn([], deterministicNonce("peer-alpha", 1)).outbound[0] as TurnCommitMessage;
      expect(delta.handleMessage("peer-alpha", aCommit).violation).toBeUndefined();
      const dStep = delta.submitLocalTurn([], deterministicNonce("peer-delta", 1));
      expect(dStep.violation).toBeUndefined();
      const gossipedFactions = dStep.outbound
        .filter((m): m is TurnRevealMessage => m.type === "TURN_REVEAL")
        .map((m) => m.factionId);
      expect(gossipedFactions).toContain("clan-bjorn");
      expect(gossipedFactions).toContain("clan-cormac");
    }

    // Subcase C: resolveCurrentTurn replays bufferedCommits for T+1 and promotes cached pendingResyncReveals
    {
      const { sessions } = make4PeerSessions(80103);
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;
      const delta = sessions.get("peer-delta")!;

      // Arm awaitingReconnectSync on delta at Turn 1 so Turn 2 reveals are cached
      expect(delta.requestReconnect().outbound[0]?.type).toBe("RECONNECT_REQUEST");

      // Advance alpha, bravo, charlie to Turn 2
      const aC1 = alpha.submitLocalTurn([], deterministicNonce("peer-alpha", 1)).outbound[0] as TurnCommitMessage;
      const bC1 = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0] as TurnCommitMessage;
      const cC1 = charlie.submitLocalTurn([], deterministicNonce("peer-charlie", 1)).outbound[0] as TurnCommitMessage;
      const dC1 = delta.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0] as TurnCommitMessage;
      const dR1: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-delta",
        factionId: "clan-dag",
        commands: [],
        nonce: deterministicNonce("peer-delta", 1)
      };
      pumpMesh(sessions, new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie"]), [
        { from: "peer-alpha", msg: aC1 },
        { from: "peer-bravo", msg: bC1 },
        { from: "peer-charlie", msg: cC1 },
        { from: "peer-delta", msg: dC1 },
        { from: "peer-delta", msg: dR1 }
      ]);
      expect(bravo.getSnapshot().turn).toBe(2);

      // Bravo submits Turn 2 commit & reveal and sends them to delta while delta is still at Turn 1
      const bNonce2 = deterministicNonce("peer-bravo", 2);
      const bC2 = bravo.submitLocalTurn([], bNonce2).outbound[0] as TurnCommitMessage;
      const bR2: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 2,
        peerId: "peer-bravo",
        factionId: "clan-bjorn",
        commands: [],
        nonce: bNonce2
      };
      expect(delta.handleMessage("peer-bravo", bC2).violation).toBeUndefined();
      expect(delta.handleMessage("peer-bravo", bR2).violation).toBeUndefined();

      // Now finish Turn 1 on delta -> resolveCurrentTurn replays buffered bC2 and MUST promote bR2!
      expect(delta.handleMessage("peer-alpha", aC1).violation).toBeUndefined();
      expect(delta.handleMessage("peer-bravo", bC1).violation).toBeUndefined();
      expect(delta.handleMessage("peer-charlie", cC1).violation).toBeUndefined();
      expect(
        delta.handleMessage("peer-alpha", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "TURN_REVEAL",
          turn: 1,
          peerId: "peer-alpha",
          factionId: "clan-alf",
          commands: [],
          nonce: deterministicNonce("peer-alpha", 1)
        }).violation
      ).toBeUndefined();
      expect(
        delta.handleMessage("peer-bravo", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "TURN_REVEAL",
          turn: 1,
          peerId: "peer-bravo",
          factionId: "clan-bjorn",
          commands: [],
          nonce: deterministicNonce("peer-bravo", 1)
        }).violation
      ).toBeUndefined();
      const resolveRes = delta.handleMessage("peer-charlie", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-charlie",
        factionId: "clan-cormac",
        commands: [],
        nonce: deterministicNonce("peer-charlie", 1)
      });
      expect(resolveRes.violation).toBeUndefined();
      expect(delta.getSnapshot().turn).toBe(2);
      expect(delta.getSnapshot().committedFactions).toContain("clan-bjorn");
      expect(delta.getSnapshot().revealedFactions).toContain("clan-bjorn");
    }
  });

  it("Carbon Pass 19 MAJOR #2: verifyAckAgainstChain includes currentTurnEvictedPeers.size so 2-of-4 peers cannot clear prevTurnEvictedPeers", () => {
    const { sessions } = make4PeerSessions(80104);
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // Turn 1: bravo & delta (with charlie's Turn 1 commit/reveal, WITHOUT charlie's Turn 2 ACK!) evict alpha and resolve Turn 1 -> Turn 2
    const bC1 = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0] as TurnCommitMessage;
    const cC1 = charlie.submitLocalTurn([], deterministicNonce("peer-charlie", 1)).outbound[0] as TurnCommitMessage;
    const dC1 = delta.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0] as TurnCommitMessage;
    const cR1: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 1,
      peerId: "peer-charlie",
      factionId: "clan-cormac",
      commands: [],
      nonce: deterministicNonce("peer-charlie", 1)
    };
    const bV1 = bravo.voteBotTakeover("clan-alf").outbound[0]!;
    const dV1 = delta.voteBotTakeover("clan-alf").outbound[0]!;
    pumpMesh(sessions, new Set<PeerId>(["peer-bravo", "peer-delta"]), [
      { from: "peer-bravo", msg: bC1 },
      { from: "peer-charlie", msg: cC1 },
      { from: "peer-charlie", msg: cR1 },
      { from: "peer-delta", msg: dC1 },
      { from: "peer-bravo", msg: bV1 },
      { from: "peer-delta", msg: dV1 }
    ]);
    expect(delta.getSnapshot().turn).toBe(2);
    expect(bravo.getSnapshot().turn).toBe(2);

    expect(remoteRosterOf(delta).has("peer-alpha")).toBe(true);

    // Turn 2: bravo and delta evict charlie (currentTurnEvictedPeers = { charlie })
    const bV2 = bravo.voteBotTakeover("clan-cormac").outbound[0]!;
    const dV2 = delta.voteBotTakeover("clan-cormac").outbound[0]!;
    const bravoEvictOut = bravo.handleMessage("peer-delta", dV2).outbound;
    expect(delta.handleMessage("peer-bravo", bV2).violation).toBeUndefined();
    const bravoAck2 = bravoEvictOut.find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    expect(bravoAck2).toBeDefined();

    // Bravo sends matching Turn 2 ACK to delta -> 2 of 4 peers (bravo + delta) MUST NOT clear prevTurnEvictedPeers!
    expect(delta.handleMessage("peer-bravo", bravoAck2).violation).toBeUndefined();
    expect(remoteRosterOf(delta)).toEqual(new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie"]));
    expect(alpha.getSnapshot().turn).toBe(1);
  });

  it("Carbon Pass 19 MAJOR #3: prevTurnEvictedPeers cache commits/reveals/votes for turn >= state.turn into pendingResync* without mutating active maps and detect CONFLICTING_COMMIT equivocation on Turn T and T+1", () => {
    const { sessions } = make4PeerSessions(80105);
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // Turn 1: alpha, bravo, charlie resolve Turn 1 -> Turn 2 with all 4 humans (alpha records a deed)
    const aC1 = alpha
      .submitLocalTurn([{ type: "RECORD_DEED", factionId: "clan-alf", renownDelta: 5 }], deterministicNonce("peer-alpha", 1))
      .outbound[0] as TurnCommitMessage;
    const bC1 = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0] as TurnCommitMessage;
    const cC1 = charlie.submitLocalTurn([], deterministicNonce("peer-charlie", 1)).outbound[0] as TurnCommitMessage;
    const dC1 = delta.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0] as TurnCommitMessage;
    const dR1: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 1,
      peerId: "peer-delta",
      factionId: "clan-dag",
      commands: [],
      nonce: deterministicNonce("peer-delta", 1)
    };
    pumpMesh(sessions, new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie"]), [
      { from: "peer-alpha", msg: aC1 },
      { from: "peer-bravo", msg: bC1 },
      { from: "peer-charlie", msg: cC1 },
      { from: "peer-delta", msg: dC1 },
      { from: "peer-delta", msg: dR1 }
    ]);
    expect(alpha.getSnapshot().turn).toBe(2);

    // On delta: evict alpha on Turn 1 and resolve Turn 1 -> Turn 2 (prevTurnEvictedPeers = { alpha }, phase = PLANNING, !awaitingReconnectSync)
    expect(delta.handleMessage("peer-bravo", bC1).violation).toBeUndefined();
    expect(delta.handleMessage("peer-charlie", cC1).violation).toBeUndefined();
    expect(delta.voteBotTakeover("clan-alf").violation).toBeUndefined();
    expect(
      delta.handleMessage("peer-bravo", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "VOTE_BOT_TAKEOVER",
        turn: 1,
        targetFactionId: "clan-alf",
        voterPeerId: "peer-bravo"
      }).violation
    ).toBeUndefined();
    expect(
      delta.handleMessage("peer-bravo", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-bravo",
        factionId: "clan-bjorn",
        commands: [],
        nonce: deterministicNonce("peer-bravo", 1)
      }).violation
    ).toBeUndefined();
    expect(
      delta.handleMessage("peer-charlie", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-charlie",
        factionId: "clan-cormac",
        commands: [],
        nonce: deterministicNonce("peer-charlie", 1)
      }).turnResolved
    ).toBeDefined();
    expect(delta.getSnapshot().turn).toBe(2);
    expect(delta.getSnapshot().phase).toBe("PLANNING");

    // While delta is !DESYNCED & !awaitingReconnectSync at Turn 2:
    // alpha (in prevTurnEvictedPeers) sends Turn 2 commit, reveal, vote, and Turn 3 commit
    const aNonce2 = deterministicNonce("peer-alpha", 2);
    const aCmds2: GameCommand[] = [{ type: "RECORD_DEED", factionId: "clan-alf", renownDelta: 5 }];
    const aCommit2: TurnCommitMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_COMMIT",
      turn: 2,
      peerId: "peer-alpha",
      factionId: "clan-alf",
      commitHash: computeTurnCommitHash(ROOM_ID, 2, "peer-alpha", "clan-alf", aCmds2, aNonce2)
    };
    const aReveal2: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 2,
      peerId: "peer-alpha",
      factionId: "clan-alf",
      commands: aCmds2,
      nonce: aNonce2
    };
    const aVote2: VoteBotTakeoverMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "VOTE_BOT_TAKEOVER",
      turn: 2,
      targetFactionId: "clan-cormac",
      voterPeerId: "peer-alpha"
    };
    const aCommit3Hash = computeTurnCommitHash(ROOM_ID, 3, "peer-alpha", "clan-alf", [], deterministicNonce("peer-alpha", 3));
    const aCommit3: TurnCommitMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_COMMIT",
      turn: 3,
      peerId: "peer-alpha",
      factionId: "clan-alf",
      commitHash: aCommit3Hash
    };

    expect(delta.handleMessage("peer-alpha", aCommit2).violation).toBeUndefined();
    expect(delta.handleMessage("peer-alpha", aReveal2).violation).toBeUndefined();
    expect(delta.handleMessage("peer-alpha", aVote2).violation).toBeUndefined();
    expect(delta.handleMessage("peer-alpha", aCommit3).violation).toBeUndefined();

    // Active current-turn maps MUST NOT be mutated while !DESYNCED
    expect(delta.getSnapshot().committedFactions).not.toContain("clan-alf");
    expect(delta.getSnapshot().revealedFactions).not.toContain("clan-alf");
    expect(delta.getSnapshot().botTakeoverVotes["clan-cormac"]).toBeUndefined();

    // Conflicting Turn 2 commit from prevTurnEvicted alpha MUST trigger CONFLICTING_COMMIT
    const equivCommit2: TurnCommitMessage = {
      ...aCommit2,
      commitHash: computeTurnCommitHash(ROOM_ID, 2, "peer-alpha", "clan-alf", [], "different-nonce-1234")
    };
    expect(delta.handleMessage("peer-alpha", equivCommit2).violation?.code).toBe("CONFLICTING_COMMIT");

    // Enter DESYNCED via majority Turn 2 ACKs from {alpha, bravo, charlie}, then alpha sends equivocating Turn 2 SNAPSHOT_SYNC -> MUST reject with CONFLICTING_COMMIT!
    for (const p of [alpha, bravo, charlie]) {
      const ack2 = p.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      delta.handleMessage(ack2.peerId, ack2);
    }
    expect(delta.getSnapshot().phase).toBe("DESYNCED");
    const req = delta.requestReconnect().outbound[0]!;
    // Alpha commits a DIFFERENT Turn 2 hash on its own session so SNAPSHOT_SYNC(2) equivocates against cached aCommit2!
    expect(alpha.submitLocalTurn([], "equivocating-nonce-1234").violation).toBeUndefined();
    const equivSnap2 = alpha
      .handleMessage("peer-delta", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(delta.handleMessage("peer-alpha", equivSnap2).violation?.code).toBe("CONFLICTING_COMMIT");

    // Also verify equivocation on Turn 3 (state.turn + 1) in SNAPSHOT_SYNC(3) triggers CONFLICTING_COMMIT!
    const bC2 = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 2)).outbound[0] as TurnCommitMessage;
    const cC2 = charlie.submitLocalTurn([], deterministicNonce("peer-charlie", 2)).outbound[0] as TurnCommitMessage;
    const dC2 = delta.submitLocalTurn([], deterministicNonce("peer-delta", 2));
    // Delta is DESYNCED so build a synthetic delta Turn 2 commit/reveal to advance alpha/bravo/charlie to Turn 3
    expect(dC2.violation?.code).toBe("DESYNC_DETECTED");
    const dNonce2 = deterministicNonce("peer-delta", 2);
    const dCommit2: TurnCommitMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_COMMIT",
      turn: 2,
      peerId: "peer-delta",
      factionId: "clan-dag",
      commitHash: computeTurnCommitHash(ROOM_ID, 2, "peer-delta", "clan-dag", [], dNonce2)
    };
    const dReveal2: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 2,
      peerId: "peer-delta",
      factionId: "clan-dag",
      commands: [],
      nonce: dNonce2
    };
    pumpMesh(sessions, new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie"]), [
      { from: "peer-alpha", msg: alpha.getCurrentTurnMessages().find((m) => m.type === "TURN_COMMIT")! },
      { from: "peer-bravo", msg: bC2 },
      { from: "peer-charlie", msg: cC2 },
      { from: "peer-delta", msg: dCommit2 },
      { from: "peer-delta", msg: dReveal2 }
    ]);
    expect(alpha.getSnapshot().turn).toBe(3);
    // Deliver majority Turn 3 ACKs to delta
    for (const p of [alpha, bravo, charlie]) {
      const ack3 = p.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      expect(delta.handleMessage(ack3.peerId, ack3).violation).toBeUndefined();
    }
    // Alpha commits a DIFFERENT Turn 3 hash than cached aCommit3 -> SNAPSHOT_SYNC(3) MUST reject with CONFLICTING_COMMIT!
    expect(alpha.submitLocalTurn([], "equivocating-t3-nonce-99").violation).toBeUndefined();
    const equivSnap3 = alpha
      .handleMessage("peer-delta", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(equivSnap3.state.turn).toBe(3);
    expect(delta.handleMessage("peer-alpha", equivSnap3).violation?.code).toBe("CONFLICTING_COMMIT");
  });

  it("Carbon Pass 19 MAJOR #4: enterDesyncedFromAck records triggering ACK before hasMajorityAheadAck() so alphaAckFirst keeps awaitingReconnectSync armed and emits genesis RECONNECT_REQUEST(lastTurn=1)", () => {
    const slots: PeerSlot[] = [
      {
        slot: 0,
        factionId: "clan-alf",
        factionName: "Clan Alf",
        controller: "HUMAN",
        peerId: "peer-alpha",
        originalPeerId: "peer-alpha",
        connectionState: "CONNECTED",
        botPersonality: null
      },
      {
        slot: 1,
        factionId: "clan-bjorn",
        factionName: "Clan Bjorn",
        controller: "HUMAN",
        peerId: "peer-bravo",
        originalPeerId: "peer-bravo",
        connectionState: "CONNECTED",
        botPersonality: null
      },
      {
        slot: 2,
        factionId: "clan-dag",
        factionName: "Clan Dag",
        controller: "HUMAN",
        peerId: "peer-delta",
        originalPeerId: "peer-delta",
        connectionState: "CONNECTED",
        botPersonality: null
      }
    ];
    const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
    const initialState = createInitialState(
      {
        seed: 80106,
        mapId: TWIN_FJORDS_MAP.id,
        factions: slots.map((s) => ({ id: s.factionId, name: s.factionName, isHuman: true }))
      },
      hexMap
    );
    const sessions = new Map<PeerId, P2PTurnSyncSession>();
    for (const s of slots) {
      sessions.set(
        s.peerId!,
        new P2PTurnSyncSession({
          roomId: ROOM_ID,
          localPeerId: s.peerId!,
          mapDefinition: TWIN_FJORDS_MAP,
          hexMap,
          slots,
          initialState
        })
      );
    }
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const delta = sessions.get("peer-delta")!;

    const aC1 = alpha
      .submitLocalTurn([{ type: "RECORD_DEED", factionId: "clan-alf", renownDelta: 5 }], deterministicNonce("peer-alpha", 1))
      .outbound[0] as TurnCommitMessage;
    const bC1 = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0] as TurnCommitMessage;
    const dC1 = delta.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0] as TurnCommitMessage;
    const dR1: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 1,
      peerId: "peer-delta",
      factionId: "clan-dag",
      commands: [],
      nonce: deterministicNonce("peer-delta", 1)
    };
    pumpMesh(sessions, new Set<PeerId>(["peer-alpha", "peer-bravo"]), [
      { from: "peer-alpha", msg: aC1 },
      { from: "peer-bravo", msg: bC1 },
      { from: "peer-delta", msg: dC1 },
      { from: "peer-delta", msg: dR1 }
    ]);

    // Delta evicts alpha on Turn 1 and resolves Turn 1 -> Turn 2 with alpha=BOT
    expect(delta.handleMessage("peer-alpha", aC1).violation).toBeUndefined();
    expect(delta.handleMessage("peer-bravo", bC1).violation).toBeUndefined();
    expect(
      delta.handleMessage("peer-bravo", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-bravo",
        factionId: "clan-bjorn",
        commands: [],
        nonce: deterministicNonce("peer-bravo", 1)
      }).violation
    ).toBeUndefined();
    expect(delta.voteBotTakeover("clan-alf").violation).toBeUndefined();
    expect(
      delta.handleMessage("peer-bravo", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "VOTE_BOT_TAKEOVER",
        turn: 1,
        targetFactionId: "clan-alf",
        voterPeerId: "peer-bravo"
      }).turnResolved
    ).toBeDefined();
    expect(delta.getSnapshot().turn).toBe(2);

    // Delta calls requestReconnect() at Turn 2 (lastTurn=2)
    const req2 = delta.requestReconnect().outbound[0]!;
    expect(req2.type).toBe("RECONNECT_REQUEST");

    const aAck2 = alpha.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    const bAck2 = bravo.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;

    // aAck2 arrives first (1 attestor -> still PLANNING)
    expect(delta.handleMessage("peer-alpha", aAck2).violation).toBeUndefined();
    expect(delta.getSnapshot().phase).toBe("PLANNING");

    // bAck2 arrives second -> triggers enterDesyncedFromAck! MUST see 2 attestors, keep awaitingReconnectSync armed, and emit genesis RECONNECT_REQUEST(lastTurn=1)!
    const bRes = delta.handleMessage("peer-bravo", bAck2);
    expect(bRes.violation?.code).toBe("DESYNC_DETECTED");
    expect(delta.getSnapshot().phase).toBe("DESYNCED");
    expect(delta.hasMajorityAheadAck()).toBe(true);
    const genesisReq = bRes.outbound.find((m) => m.type === "RECONNECT_REQUEST");
    expect(genesisReq).toBeDefined();
    if (genesisReq && genesisReq.type === "RECONNECT_REQUEST") {
      expect(genesisReq.lastTurn).toBe(1);
    }

    // Without calling requestReconnect() again, delta MUST accept alpha's Turn 2 SNAPSHOT_SYNC!
    const alphaSnap2 = alpha
      .handleMessage("peer-delta", genesisReq!)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    const syncRes = delta.handleMessage("peer-alpha", alphaSnap2);
    expect(syncRes.violation).toBeUndefined();
    expect(syncRes.snapshotApplied).toBe(true);
    expect(delta.getSnapshot().stateHash).toBe(alpha.getSnapshot().stateHash);
  });

  it("Carbon Pass 19 MAJOR #5: superseded same-turn SNAPSHOT_SYNC accepts majority-attested snapshot from new coordinator after former coordinator eviction", () => {
    const { sessions } = make4PeerSessions(80107);
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // Delta requests reconnect at Turn 1, then all 4 complete Turn 1 -> Turn 2 (delta supersedes reconnect with lastSupersededReconnectCoordinator = peer-alpha)
    const req1 = delta.requestReconnect().outbound[0]!;
    const allPeers = new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie", "peer-delta"]);
    const q: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const p of allPeers) {
      for (const m of sessions.get(p)!.submitLocalTurn([], deterministicNonce(p, 1)).outbound) {
        q.push({ from: p, msg: m });
      }
    }
    pumpMesh(sessions, allPeers, q);
    expect(delta.getSnapshot().turn).toBe(2);

    // On Turn 2, bravo & charlie evict former coordinator peer-alpha -> peer-bravo becomes new elected coordinator!
    const bV = bravo.voteBotTakeover("clan-alf").outbound[0]!;
    const cV = charlie.voteBotTakeover("clan-alf").outbound[0]!;
    const bravoEvictOut = bravo.handleMessage("peer-charlie", cV).outbound;
    const charlieEvictOut = charlie.handleMessage("peer-bravo", bV).outbound;
    const bravoAck2 = bravoEvictOut.find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    const charlieAck2 = charlieEvictOut.find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    expect(bravo.getSnapshot().coordinatorPeerId).toBe("peer-bravo");

    // Bravo builds Turn 2 SNAPSHOT_SYNC in response to delta's in-flight req1
    const bravoSnap2 = bravo
      .handleMessage("peer-delta", req1)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(bravoSnap2.fromCoordinatorId).toBe("peer-bravo");

    // BEFORE majority ACKs arrive: MUST reject unsolicited snapshot from bravo
    expect(delta.handleMessage("peer-bravo", bravoSnap2).violation?.code).toBe("INVALID_SNAPSHOT");

    // AFTER strict-majority Turn 2 ACKs from {bravo, charlie} attest alpha=BOT -> MUST accept bravo's superseded same-turn snapshot!
    expect(delta.handleMessage("peer-bravo", bravoAck2).violation).toBeUndefined();
    expect(delta.handleMessage("peer-charlie", charlieAck2).violation).toBeUndefined();
    const res = delta.handleMessage("peer-bravo", bravoSnap2);
    expect(res.violation).toBeUndefined();
    expect(res.snapshotApplied).toBe(true);
    expect(delta.getSnapshot().slots.find((s) => s.factionId === "clan-alf")?.controller).toBe("BOT");
    expect(delta.getSnapshot().coordinatorPeerId).toBe("peer-bravo");
  });

  it("Carbon Pass 19 MAJOR #6: handleSnapshotSync does not pre-mark unicast coordReveal or incReveal in gossipedReveals so flushUngossipedVerifiedReveals gossips them in REVEALING", () => {
    const { sessions } = make4PeerSessions(80108);
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // Alpha & bravo & charlie & delta all commit on alpha so alpha has coordReveal (clan-alf) and incReveal (clan-bjorn)
    const aNonce = deterministicNonce("peer-alpha", 1);
    const bNonce = deterministicNonce("peer-bravo", 1);
    const cNonce = deterministicNonce("peer-charlie", 1);
    const dNonce = deterministicNonce("peer-delta", 1);
    const aCommit = alpha.submitLocalTurn([], aNonce).outbound[0] as TurnCommitMessage;
    const bCommit = bravo.submitLocalTurn([], bNonce).outbound[0] as TurnCommitMessage;
    const cCommit = charlie.submitLocalTurn([], cNonce).outbound[0] as TurnCommitMessage;
    const dCommit = delta.submitLocalTurn([], dNonce).outbound[0] as TurnCommitMessage;
    expect(alpha.handleMessage("peer-bravo", bCommit).violation).toBeUndefined();
    expect(alpha.handleMessage("peer-charlie", cCommit).violation).toBeUndefined();
    expect(alpha.handleMessage("peer-delta", dCommit).violation).toBeUndefined();
    // Deliver bravo's reveal to alpha (alpha now has verified reveals for clan-alf and clan-bjorn)
    expect(
      alpha.handleMessage("peer-bravo", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-bravo",
        factionId: "clan-bjorn",
        commands: [],
        nonce: bNonce
      }).violation
    ).toBeUndefined();

    // On delta: delta has bravo's commit (so incReveal will verify against activeCommit), and alpha's & charlie's commits
    expect(delta.handleMessage("peer-bravo", bCommit).violation).toBeUndefined();
    expect(delta.handleMessage("peer-charlie", cCommit).violation).toBeUndefined();
    const req = delta.requestReconnect().outbound[0]!;
    const alphaSnap = alpha
      .handleMessage("peer-delta", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(alphaSnap.pendingReveals?.map((r) => r.factionId).sort()).toEqual(["clan-alf", "clan-bjorn"]);

    // Delta applies alpha's SNAPSHOT_SYNC -> enters REVEALING (all 4 committed) -> MUST gossip BOTH coordReveal (clan-alf) and incReveal (clan-bjorn)!
    const syncRes = delta.handleMessage("peer-alpha", alphaSnap);
    expect(syncRes.violation).toBeUndefined();
    expect(syncRes.snapshotApplied).toBe(true);
    const gossipedFactions = syncRes.outbound
      .filter((m): m is TurnRevealMessage => m.type === "TURN_REVEAL")
      .map((m) => m.factionId);
    expect(gossipedFactions).toContain("clan-alf");
    expect(gossipedFactions).toContain("clan-bjorn");
    expect(aCommit.type).toBe("TURN_COMMIT");
  });

  it("Carbon Pass 19 NECESSARY #1: resolveCurrentTurn detects pre-buffered prevTurnEvictedPeers majority ACKs, emits genesis RECONNECT_REQUEST, and never blames agreeing peer in mismatchingAckPeers", () => {
    // Subcase A: resolveCurrentTurn detects pre-buffered Turn 2 majority from prevTurnEvictedPeers {alpha, charlie}
    {
      const { sessions } = make4PeerSessions(80109);
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;
      const delta = sessions.get("peer-delta")!;

      const aC1 = alpha
        .submitLocalTurn([{ type: "RECORD_DEED", factionId: "clan-alf", renownDelta: 5 }], deterministicNonce("peer-alpha", 1))
        .outbound[0] as TurnCommitMessage;
      const bC1 = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0] as TurnCommitMessage;
      const cC1 = charlie.submitLocalTurn([], deterministicNonce("peer-charlie", 1)).outbound[0] as TurnCommitMessage;
      const dC1 = delta.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0] as TurnCommitMessage;
      const dR1: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-delta",
        factionId: "clan-dag",
        commands: [],
        nonce: deterministicNonce("peer-delta", 1)
      };

      // Alpha & charlie (with bravo on their branch) resolve Turn 1 -> Turn 2 with all 4 humans
      pumpMesh(sessions, new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie"]), [
        { from: "peer-alpha", msg: aC1 },
        { from: "peer-bravo", msg: bC1 },
        { from: "peer-charlie", msg: cC1 },
        { from: "peer-delta", msg: dC1 },
        { from: "peer-delta", msg: dR1 }
      ]);
      const aAck2 = alpha.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      const cAck2 = charlie.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;

      // On delta at Turn 1: delta + bravo evict alpha and charlie to BOT!
      expect(delta.voteBotTakeover("clan-alf").violation).toBeUndefined();
      expect(
        delta.handleMessage("peer-bravo", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "VOTE_BOT_TAKEOVER",
          turn: 1,
          targetFactionId: "clan-alf",
          voterPeerId: "peer-bravo"
        }).violation
      ).toBeUndefined();
      expect(delta.voteBotTakeover("clan-cormac").violation).toBeUndefined();
      expect(
        delta.handleMessage("peer-bravo", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "VOTE_BOT_TAKEOVER",
          turn: 1,
          targetFactionId: "clan-cormac",
          voterPeerId: "peer-bravo"
        }).violation
      ).toBeUndefined();

      // While delta is still on Turn 1, pre-buffer Turn 2 ACKs from evicted {alpha, charlie} and arm requestReconnect()
      expect(delta.handleMessage("peer-alpha", aAck2).violation).toBeUndefined();
      expect(delta.handleMessage("peer-charlie", cAck2).violation).toBeUndefined();
      expect(delta.requestReconnect().outbound[0]?.type).toBe("RECONNECT_REQUEST");

      // Now bravo commits & reveals Turn 1 on delta -> resolveCurrentTurn advances 1 -> 2!
      expect(delta.handleMessage("peer-bravo", bC1).violation).toBeUndefined();
      const resolveRes = delta.handleMessage("peer-bravo", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-bravo",
        factionId: "clan-bjorn",
        commands: [],
        nonce: deterministicNonce("peer-bravo", 1)
      });
      expect(resolveRes.violation?.code).toBe("DESYNC_DETECTED");
      expect(delta.getSnapshot().turn).toBe(2);
      expect(delta.getSnapshot().phase).toBe("DESYNCED");
      const genesisReq = resolveRes.outbound.find((m) => m.type === "RECONNECT_REQUEST");
      expect(genesisReq).toBeDefined();
      if (genesisReq && genesisReq.type === "RECONNECT_REQUEST") {
        expect(genesisReq.lastTurn).toBe(1);
      }
      const internal = delta as unknown as {
        mismatchingAckPeers: Map<PeerId, unknown>;
      };
      expect(internal.mismatchingAckPeers.has("peer-alpha")).toBe(true);
      expect(internal.mismatchingAckPeers.has("peer-charlie")).toBe(true);
      expect(internal.mismatchingAckPeers.has("peer-bravo")).toBe(false);
      expect(remoteRosterOf(delta)).toEqual(new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie"]));
    }

    // Subcase B: handleStateHashAck evicted branch does NOT blame an agreeing evicted peer when pre-existing sameTurnMaj mismatches
    {
      const { sessions } = make4PeerSessions(80110);
      const charlie = sessions.get("peer-charlie")!;
      const delta = sessions.get("peer-delta")!;

      // Evict alpha and charlie on delta at Turn 1 (each with 2/3 start-of-turn votes from delta + bravo)
      // so both alpha & charlie stay in delta's Turn 1 roster as evictees while bravo remains HUMAN
      expect(delta.voteBotTakeover("clan-alf").violation).toBeUndefined();
      expect(
        delta.handleMessage("peer-bravo", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "VOTE_BOT_TAKEOVER",
          turn: 1,
          targetFactionId: "clan-alf",
          voterPeerId: "peer-bravo"
        }).violation
      ).toBeUndefined();
      expect(delta.voteBotTakeover("clan-cormac").violation).toBeUndefined();
      expect(
        delta.handleMessage("peer-bravo", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "VOTE_BOT_TAKEOVER",
          turn: 1,
          targetFactionId: "clan-cormac",
          voterPeerId: "peer-bravo"
        }).violation
      ).toBeUndefined();

      // Pre-seed a mismatching same-turn majority from {alpha, bravo} in aheadAckByPeer while still !DESYNCED.
      const internal = delta as unknown as {
        aheadAckByPeer: Map<PeerId, Map<number, { stateHash: string; chainHash: string; slotsHash: string }>>;
        mismatchingAckPeers: Map<PeerId, unknown>;
      };
      const localSlotsHash = computeSlotsHash(delta.getSnapshot().slots);
      for (const pid of ["peer-alpha", "peer-bravo"] as const) {
        internal.aheadAckByPeer.set(
          pid,
          new Map([
            [
              1,
              {
                stateHash: "a".repeat(64),
                chainHash: "b".repeat(64),
                slotsHash: localSlotsHash
              }
            ]
          ])
        );
      }

      // Now evicted peer-charlie sends its REAL wire Turn 1 ACK (matches delta's stateHash & chainHash, differs on slotsHash!)
      const charlieAgreeingAck = charlie
        .getCurrentTurnMessages()
        .find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      expect(charlieAgreeingAck).toBeDefined();
      expect(charlieAgreeingAck.slotsHash).not.toBe(localSlotsHash);
      const res = delta.handleMessage("peer-charlie", charlieAgreeingAck);
      expect(res.violation?.code).toBe("DESYNC_DETECTED");
      expect(res.violation?.fromPeerId).not.toBe("peer-charlie");
      expect(delta.getSnapshot().desyncInfo?.peerId).not.toBe("peer-charlie");
      expect(internal.mismatchingAckPeers.has("peer-charlie")).toBe(false);
      expect(internal.mismatchingAckPeers.has("peer-alpha")).toBe(true);
      expect(internal.mismatchingAckPeers.has("peer-bravo")).toBe(true);
    }
  });

  it("Carbon Pass 20 MAJOR #1: does not trigger DESYNCED or blame agreeing peers solely on slotsHash mismatch (honest 4-peer disconnect race)", () => {
    const { sessions, slots } = make4PeerSessions(80201);
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // All 4 peers commit Turn 1
    const commits: Array<{ from: PeerId; msg: TurnCommitMessage }> = [];
    for (const s of slots) {
      const pid = s.peerId!;
      const c = sessions.get(pid)!.submitLocalTurn([], deterministicNonce(pid, 1)).outbound[0] as TurnCommitMessage;
      commits.push({ from: pid, msg: c });
    }
    const reveals: Array<{ from: PeerId; msg: TurnRevealMessage }> = [];
    for (const { from, msg } of commits) {
      for (const target of ["peer-alpha", "peer-bravo", "peer-charlie", "peer-delta"] as const) {
        if (target === from) continue;
        for (const out of sessions.get(target)!.handleMessage(from, msg).outbound) {
          if (out.type === "TURN_REVEAL") {
            reveals.push({ from: target, msg: out });
          }
        }
      }
    }

    // Deliver all Turn 1 reveals to alpha, bravo, charlie; hold back charlie's reveal from delta so delta stays at Turn 1
    let heldCharlieReveal: TurnRevealMessage | undefined;
    for (const { from, msg } of reveals) {
      for (const target of ["peer-alpha", "peer-bravo", "peer-charlie", "peer-delta"] as const) {
        if (target === from) continue;
        if (target === "peer-delta" && msg.factionId === "clan-cormac") {
          heldCharlieReveal = msg;
          continue;
        }
        sessions.get(target)!.handleMessage(from, msg);
      }
    }
    expect(alpha.getSnapshot().turn).toBe(2);
    expect(bravo.getSnapshot().turn).toBe(2);
    expect(charlie.getSnapshot().turn).toBe(2);
    expect(delta.getSnapshot().turn).toBe(1);
    expect(heldCharlieReveal).toBeDefined();

    // Honest alpha disconnects on Turn 2; honest {bravo, charlie} evict alpha on Turn 2 and send post-eviction Turn 2 ACKs to delta BEFORE votes arrive
    const bV2 = bravo.voteBotTakeover("clan-alf").outbound[0]!;
    const cV2 = charlie.voteBotTakeover("clan-alf").outbound[0]!;
    const bAfterEvict = bravo.handleMessage("peer-charlie", cV2);
    const cAfterEvict = charlie.handleMessage("peer-bravo", bV2);
    const bAck2 = bAfterEvict.outbound.find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    const cAck2 = cAfterEvict.outbound.find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    expect(bAck2).toBeDefined();
    expect(cAck2).toBeDefined();

    // Buffer bravo and charlie's Turn 2 ACKs (matching stateHash/chainHash, differing slotsHash) on delta while delta is still at Turn 1
    expect(delta.handleMessage("peer-bravo", bAck2).violation).toBeUndefined();
    expect(delta.handleMessage("peer-charlie", cAck2).violation).toBeUndefined();

    // Now charlie's Turn 1 reveal arrives at delta -> delta resolves Turn 1 -> Turn 2 with alpha still HUMAN!
    // MUST NOT falsely enter DESYNCED on slotsHash mismatch alone!
    const resolveRes = delta.handleMessage("peer-charlie", heldCharlieReveal!);
    expect(resolveRes.turnResolved).toBeDefined();
    expect(resolveRes.violation).toBeUndefined();
    expect(delta.getSnapshot().turn).toBe(2);
    expect(delta.getSnapshot().phase).toBe("PLANNING");
    expect(delta.getSnapshot().desyncInfo).toBeNull();

    // When the Turn 2 votes arrive slightly after the ACKs, delta evicts alpha cleanly and remains in PLANNING!
    expect(delta.handleMessage("peer-bravo", bV2).violation).toBeUndefined();
    expect(delta.handleMessage("peer-charlie", cV2).violation).toBeUndefined();
    expect(delta.getSnapshot().phase).toBe("PLANNING");
    expect(delta.getSnapshot().slots.find((s) => s.factionId === "clan-alf")?.controller).toBe("BOT");
    expect(computeSlotsHash(delta.getSnapshot().slots)).toBe(bAck2.slotsHash);
  });

  it("Carbon Pass 20 MAJOR #2: the turn roster drops a peer evicted at turn T from turn T+2 on regardless of confirmation history", () => {
    // Subcase A: 2-of-4 sub-majority (bravo + delta) resolves Turn 1->2 (evicting alpha) and Turn 2->3 (evicting charlie) -> at Turn 3 only charlie stays in the roster; alpha's buffered Turn 3 ACK and commit are pruned
    {
      const { sessions } = make4PeerSessions(80202);
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;
      const delta = sessions.get("peer-delta")!;

      const bC1 = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0] as TurnCommitMessage;
      const cC1 = charlie.submitLocalTurn([], deterministicNonce("peer-charlie", 1)).outbound[0] as TurnCommitMessage;
      const dC1 = delta.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0] as TurnCommitMessage;
      const cR1: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-charlie",
        factionId: "clan-cormac",
        commands: [],
        nonce: deterministicNonce("peer-charlie", 1)
      };
      const bV1 = bravo.voteBotTakeover("clan-alf").outbound[0]!;
      const dV1 = delta.voteBotTakeover("clan-alf").outbound[0]!;
      pumpMesh(sessions, new Set<PeerId>(["peer-bravo", "peer-delta"]), [
        { from: "peer-bravo", msg: bC1 },
        { from: "peer-charlie", msg: cC1 },
        { from: "peer-charlie", msg: cR1 },
        { from: "peer-delta", msg: dC1 },
        { from: "peer-bravo", msg: bV1 },
        { from: "peer-delta", msg: dV1 }
      ]);
      expect(delta.getSnapshot().turn).toBe(2);
      expect(bravo.getSnapshot().turn).toBe(2);

      // Buffer a Turn 3 ACK and Turn 3 commit from prevTurnEvicted alpha on delta BEFORE Turn 2 -> Turn 3 resolves
      const aCommit3: TurnCommitMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_COMMIT",
        turn: 3,
        peerId: "peer-alpha",
        factionId: "clan-alf",
        commitHash: computeTurnCommitHash(ROOM_ID, 3, "peer-alpha", "clan-alf", [], deterministicNonce("peer-alpha", 3))
      };
      const aAck3: StateHashAckMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 3,
        peerId: "peer-alpha",
        stateHash: "a".repeat(64),
        chainHash: "b".repeat(64),
        slotsHash: computeSlotsHash(alpha.getSnapshot().slots)
      };
      expect(delta.handleMessage("peer-alpha", aCommit3).violation).toBeUndefined();
      expect(delta.handleMessage("peer-alpha", aAck3).violation).toBeUndefined();

      // Turn 2: bravo + delta evict charlie and resolve Turn 2 -> Turn 3 WITHOUT 3-of-4 confirmation!
      const bV2 = bravo.voteBotTakeover("clan-cormac").outbound[0]!;
      const dV2 = delta.voteBotTakeover("clan-cormac").outbound[0]!;
      const bC2 = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 2)).outbound[0] as TurnCommitMessage;
      const dC2 = delta.submitLocalTurn([], deterministicNonce("peer-delta", 2)).outbound[0] as TurnCommitMessage;
      pumpMesh(sessions, new Set<PeerId>(["peer-bravo", "peer-delta"]), [
        { from: "peer-bravo", msg: bV2 },
        { from: "peer-delta", msg: dV2 },
        { from: "peer-bravo", msg: bC2 },
        { from: "peer-delta", msg: dC2 }
      ]);
      expect(delta.getSnapshot().turn).toBe(3);

      const internal = delta as unknown as {
        aheadAckByPeer: Map<PeerId, Map<number, unknown>>;
        pendingResyncCommits: Map<PeerId, Map<number, unknown>>;
      };
      expect(remoteRosterOf(delta)).toEqual(new Set<PeerId>(["peer-bravo", "peer-charlie"]));
      expect(internal.aheadAckByPeer.get("peer-alpha")?.has(3) ?? false).toBe(false);
      expect(internal.pendingResyncCommits.get("peer-alpha")?.has(3) ?? false).toBe(false);
    }

    // Subcase B: 3-of-4 confirmation at Turn 2 does not remove the Turn 1 evictee from the Turn 2 roster
    {
      const { sessions } = make4PeerSessions(80203);
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;
      const delta = sessions.get("peer-delta")!;

      const bV1 = bravo.voteBotTakeover("clan-alf").outbound[0]!;
      const cV1 = charlie.voteBotTakeover("clan-alf").outbound[0]!;
      const dV1 = delta.voteBotTakeover("clan-alf").outbound[0]!;
      const bC1 = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0] as TurnCommitMessage;
      const cC1 = charlie.submitLocalTurn([], deterministicNonce("peer-charlie", 1)).outbound[0] as TurnCommitMessage;
      const dC1 = delta.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0] as TurnCommitMessage;
      pumpMesh(sessions, new Set<PeerId>(["peer-bravo", "peer-charlie", "peer-delta"]), [
        { from: "peer-bravo", msg: bV1 },
        { from: "peer-charlie", msg: cV1 },
        { from: "peer-delta", msg: dV1 },
        { from: "peer-bravo", msg: bC1 },
        { from: "peer-charlie", msg: cC1 },
        { from: "peer-delta", msg: dC1 }
      ]);
      expect(delta.getSnapshot().turn).toBe(2);
      expect(remoteRosterOf(delta)).toEqual(new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie"]));
    }
  });

  it("Carbon Pass 20 MAJOR #3: recovers minority fork rolled ahead to T_local > T_maj via divergent historical majority attestation, caches T_maj resync messages, and blocks 1-Byzantine rollback or matching lagging ACK rollback", () => {
    // Subcase A: rogue bravo equivocates on Turn 1 so delta's Turn 2 diverges, then bravo + delta evict alpha and charlie on Turn 2 and roll ahead to Turn 3 while honest {alpha, charlie} wait at Turn 2 with pending Turn 2 commits/reveals/votes -> delta detects divergent Turn 2 majority, caches Turn 2 messages, rolls back 3->2, and replays Turn 2 cleanly
    {
      const { sessions } = make4PeerSessions(80204);
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;
      const delta = sessions.get("peer-delta")!;

      const aC1 = alpha.submitLocalTurn([], deterministicNonce("peer-alpha", 1)).outbound[0] as TurnCommitMessage;
      const bC1 = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0] as TurnCommitMessage;
      const cC1 = charlie.submitLocalTurn([], deterministicNonce("peer-charlie", 1)).outbound[0] as TurnCommitMessage;
      const dC1 = delta.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0] as TurnCommitMessage;
      const emptyReveal1 = (peerId: PeerId, factionId: string): TurnRevealMessage => ({
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId,
        factionId,
        commands: [],
        nonce: deterministicNonce(peerId, 1)
      });
      const bDeed: GameCommand[] = [{ type: "RECORD_DEED", factionId: "clan-bjorn", renownDelta: 5 }];
      const bC1Honest: TurnCommitMessage = {
        ...bC1,
        commitHash: computeTurnCommitHash(ROOM_ID, 1, "peer-bravo", "clan-bjorn", bDeed, deterministicNonce("peer-bravo", 1))
      };
      const bR1Honest: TurnRevealMessage = { ...emptyReveal1("peer-bravo", "clan-bjorn"), commands: bDeed };

      // Honest {alpha, charlie} resolve Turn 1 -> Turn 2 with bravo's deed commit
      pumpMesh(sessions, new Set<PeerId>(["peer-alpha", "peer-charlie"]), [
        { from: "peer-alpha", msg: aC1 },
        { from: "peer-bravo", msg: bC1Honest },
        { from: "peer-bravo", msg: bR1Honest },
        { from: "peer-charlie", msg: cC1 },
        { from: "peer-delta", msg: dC1 },
        { from: "peer-delta", msg: emptyReveal1("peer-delta", "clan-dag") }
      ]);
      expect(alpha.getSnapshot().turn).toBe(2);
      expect(charlie.getSnapshot().turn).toBe(2);

      // Minority fork: bravo + delta resolve Turn 1 with bravo's empty commit, then evict alpha and charlie on Turn 2 -> Turn 3!
      pumpMesh(sessions, new Set<PeerId>(["peer-bravo", "peer-delta"]), [
        { from: "peer-alpha", msg: aC1 },
        { from: "peer-alpha", msg: emptyReveal1("peer-alpha", "clan-alf") },
        { from: "peer-bravo", msg: bC1 },
        { from: "peer-charlie", msg: cC1 },
        { from: "peer-charlie", msg: emptyReveal1("peer-charlie", "clan-cormac") },
        { from: "peer-delta", msg: dC1 }
      ]);
      expect(delta.getSnapshot().turn).toBe(2);
      expect(delta.getSnapshot().stateHash).not.toBe(alpha.getSnapshot().stateHash);
      const bVa = bravo.voteBotTakeover("clan-alf").outbound[0]!;
      const dVa = delta.voteBotTakeover("clan-alf").outbound[0]!;
      const bVc = bravo.voteBotTakeover("clan-cormac").outbound[0]!;
      const dVc = delta.voteBotTakeover("clan-cormac").outbound[0]!;
      const bC2 = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 2)).outbound[0] as TurnCommitMessage;
      const dC2 = delta.submitLocalTurn([], deterministicNonce("peer-delta", 2)).outbound[0] as TurnCommitMessage;
      pumpMesh(sessions, new Set<PeerId>(["peer-bravo", "peer-delta"]), [
        { from: "peer-bravo", msg: bVa },
        { from: "peer-delta", msg: dVa },
        { from: "peer-bravo", msg: bVc },
        { from: "peer-delta", msg: dVc },
        { from: "peer-bravo", msg: bC2 },
        { from: "peer-delta", msg: dC2 }
      ]);
      expect(delta.getSnapshot().turn).toBe(3);
      expect(delta.getSnapshot().phase).toBe("PLANNING");
      expect(remoteRosterOf(delta)).toEqual(new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie"]));

      // Honest {alpha, charlie} are at Turn 2; alpha & charlie submit Turn 2 commits and charlie casts a Turn 2 vote against rogue bravo
      const aNonce2 = deterministicNonce("peer-alpha", 2);
      const cNonce2 = deterministicNonce("peer-charlie", 2);
      const aC2 = alpha.submitLocalTurn([], aNonce2).outbound[0] as TurnCommitMessage;
      const cC2 = charlie.submitLocalTurn([], cNonce2).outbound[0] as TurnCommitMessage;
      const cVote2 = charlie.voteBotTakeover("clan-bjorn").outbound[0] as VoteBotTakeoverMessage;
      const cR2: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 2,
        peerId: "peer-charlie",
        factionId: "clan-cormac",
        commands: [],
        nonce: cNonce2
      };

      const aAck2 = alpha.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      const cAck2 = charlie.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      expect(aAck2.turn).toBe(2);
      expect(cAck2.turn).toBe(2);

      // 1 evicted peer's Turn 2 divergent ACK alone MUST NOT flip delta into DESYNCED
      expect(delta.handleMessage("peer-alpha", aAck2).violation).toBeUndefined();
      expect(delta.getSnapshot().phase).toBe("PLANNING");
      expect(delta.hasMajorityAheadAck()).toBe(false);

      // 2nd evicted peer's Turn 2 divergent ACK forms strict majority at Turn 2 -> delta enters DESYNCED with Turn 2 majority attestation!
      const cAckRes = delta.handleMessage("peer-charlie", cAck2);
      expect(cAckRes.violation?.code).toBe("DESYNC_DETECTED");
      expect(delta.getSnapshot().phase).toBe("DESYNCED");
      expect(delta.hasMajorityAheadAck()).toBe(true);
      const att = delta.getMajorityAheadAttestation();
      expect(att?.turn).toBe(2);
      expect(att?.coordinatorPeerId).toBe("peer-alpha");

      // While DESYNCED at Turn 3 with Turn 2 majority: charlie's Turn 2 commit, reveal, and vote MUST be cached into pendingResync* (no STALE_TURN!)
      expect(delta.handleMessage("peer-charlie", cC2).violation).toBeUndefined();
      expect(delta.handleMessage("peer-charlie", cR2).violation).toBeUndefined();
      expect(delta.handleMessage("peer-charlie", cVote2).violation).toBeUndefined();

      // Delta requests reconnect -> alpha sends SNAPSHOT_SYNC(turn=2) -> delta rolls back 3 -> 2 and replays charlie's Turn 2 commit/reveal/vote!
      const req = delta.requestReconnect().outbound[0]!;
      expect(req.type).toBe("RECONNECT_REQUEST");
      const alphaSnap2 = alpha
        .handleMessage("peer-delta", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      expect(alphaSnap2.state.turn).toBe(2);

      const syncRes = delta.handleMessage("peer-alpha", alphaSnap2);
      expect(syncRes.violation).toBeUndefined();
      expect(syncRes.snapshotApplied).toBe(true);
      expect(delta.getSnapshot().turn).toBe(2);
      expect(delta.getSnapshot().phase).toBe("PLANNING");
      expect(delta.getSnapshot().stateHash).toBe(alpha.getSnapshot().stateHash);
      expect(delta.getSnapshot().slots.find((s) => s.factionId === "clan-alf")?.controller).toBe("HUMAN");
      expect(delta.getSnapshot().slots.find((s) => s.factionId === "clan-cormac")?.controller).toBe("HUMAN");
      expect(delta.getSnapshot().committedFactions).toContain("clan-alf");
      expect(delta.getSnapshot().committedFactions).toContain("clan-cormac");
      expect(delta.getSnapshot().revealedFactions).toContain("clan-cormac");
      expect(delta.getSnapshot().botTakeoverVotes["clan-bjorn"]).toEqual(["peer-charlie"]);
      expect(aC2.turn).toBe(2);
    }

    // Subcase B: Security — 1 Byzantine peer sending fake historical Turn 2 ACK CANNOT force rollback, and matching lagging ACKs never trigger DESYNCED/rollback
    {
      const { sessions, slots } = make4PeerSessions(80205);
      const alpha = sessions.get("peer-alpha")!;
      const delta = sessions.get("peer-delta")!;
      const allPeers = new Set<PeerId>(slots.map((s) => s.peerId!));

      // Advance all 4 honest peers to Turn 3
      for (let t = 1; t <= 2; t++) {
        const q: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
        for (const p of allPeers) {
          for (const m of sessions.get(p)!.submitLocalTurn([], deterministicNonce(p, t)).outbound) {
            q.push({ from: p, msg: m });
          }
        }
        pumpMesh(sessions, allPeers, q);
      }
      expect(delta.getSnapshot().turn).toBe(3);

      // Matching lagging Turn 2 ACK from active peer-bravo MUST NOT trigger DESYNCED or enter aheadAckByPeer
      const t2Entry = delta.getSnapshot().turnHashChain[1]!;
      expect(
        delta.handleMessage("peer-bravo", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 2,
          peerId: "peer-bravo",
          stateHash: t2Entry.stateHash,
          chainHash: t2Entry.chainHash,
          slotsHash: computeSlotsHash(delta.getSnapshot().slots)
        }).violation
      ).toBeUndefined();
      expect(delta.getSnapshot().phase).toBe("PLANNING");
      expect(delta.hasMajorityAheadAck()).toBe(false);

      // 1 Byzantine peer-charlie sends fake divergent Turn 2 ACK -> enters DESYNCED, but NO Turn 2 majority attestation forms!
      expect(
        delta.handleMessage("peer-charlie", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 2,
          peerId: "peer-charlie",
          stateHash: "e".repeat(64),
          chainHash: "f".repeat(64),
          slotsHash: computeSlotsHash(delta.getSnapshot().slots)
        }).violation?.code
      ).toBe("DESYNC_DETECTED");
      expect(delta.getMajorityAheadAttestationForTurn(2)).toBeNull();

      // Neither rogue charlie nor alpha can force a Turn 2 rollback without strict-majority Turn 2 attestation!
      const req = delta.requestReconnect().outbound[0]!;
      const alphaT3Snap = alpha
        .handleMessage("peer-delta", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      const forgedT2State: GameState = { ...alphaT3Snap.state, turn: 2 };
      const forgedT2Entry = appendTurnHashChainEntry(
        [alphaT3Snap.turnHashChain[0]!],
        forgedT2State,
        "1".repeat(64)
      );
      const rollbackAttempt: SnapshotSyncMessage = {
        ...alphaT3Snap,
        state: forgedT2State,
        turnHashChain: [alphaT3Snap.turnHashChain[0]!, forgedT2Entry],
        pendingCommits: {},
        pendingReveals: []
      };
      expect(delta.handleMessage("peer-charlie", { ...rollbackAttempt, fromCoordinatorId: "peer-charlie" }).violation?.code).toBe("INVALID_SNAPSHOT");
      const rbRes = delta.handleMessage("peer-alpha", rollbackAttempt);
      expect(rbRes.violation?.code).toBe("INVALID_SNAPSHOT");
      expect(rbRes.snapshotApplied).toBeUndefined();
      expect(delta.getSnapshot().turn).toBe(3);

      // Even if only 1 honest peer (bravo) attested Turn 3 (no Turn 3 majority, highestMajority === null), alpha STILL cannot roll delta back to Turn 2!
      const deltaInternal = delta as unknown as {
        aheadAckByPeer: Map<PeerId, Map<number, unknown>>;
      };
      deltaInternal.aheadAckByPeer.delete("peer-alpha");
      deltaInternal.aheadAckByPeer.delete("peer-charlie");
      expect(delta.getMajorityAheadAttestation()).toBeNull();
      expect(delta.handleMessage("peer-alpha", rollbackAttempt).violation?.code).toBe("INVALID_SNAPSHOT");
      expect(delta.getSnapshot().turn).toBe(3);
    }
  });

  it("Carbon Pass 20 MAJOR #4: rejects non-coordinator same-turn !DESYNCED SNAPSHOT_SYNC spoofing DISCONNECTED on live expectedCoordinator (both awaitingReconnectSync and superseded paths, and even when another slot changed)", () => {
    // Subcase A & B: same slotsHash (no eviction), bravo spoofs alpha as DISCONNECTED
    {
      const { sessions, slots } = make4PeerSessions(80206);
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;
      const delta = sessions.get("peer-delta")!;
      const allPeers = new Set<PeerId>(slots.map((s) => s.peerId!));

      // Arm reconnect on delta at Turn 1, then advance all 4 to Turn 2 (so delta has superseded reconnect state!)
      const req1 = delta.requestReconnect().outbound[0]!;
      const q: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const p of allPeers) {
        for (const m of sessions.get(p)!.submitLocalTurn([], deterministicNonce(p, 1)).outbound) {
          q.push({ from: p, msg: m });
        }
      }
      pumpMesh(sessions, allPeers, q);
      expect(delta.getSnapshot().turn).toBe(2);

      // Ensure bravo & charlie's Turn 2 ACKs are in aheadAckByPeer (and alpha's is NOT, so sameTurnMajority.coordinatorPeerId === "peer-bravo")
      const deltaInternal = delta as unknown as {
        aheadAckByPeer: Map<PeerId, Map<number, unknown>>;
        lastSupersededReconnectFromTurn: number | null;
        lastSupersededReconnectCoordinator: PeerId | null;
      };
      deltaInternal.aheadAckByPeer.delete("peer-alpha");
      const bAck2 = bravo.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      const cAck2 = charlie.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      expect(delta.handleMessage("peer-bravo", bAck2).violation).toBeUndefined();
      expect(delta.handleMessage("peer-charlie", cAck2).violation).toBeUndefined();

      // Build spoofed Turn 2 snapshot from peer-bravo marking live peer-alpha as DISCONNECTED (same slotsHash!)
      const alphaSnap2 = alpha
        .handleMessage("peer-delta", req1)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      const spoofedBravoSnap2: SnapshotSyncMessage = {
        ...alphaSnap2,
        fromCoordinatorId: "peer-bravo",
        slots: alphaSnap2.slots.map((s) =>
          s.peerId === "peer-alpha" ? { ...s, connectionState: "DISCONNECTED" } : s
        )
      };

      // Subcase B (superseded path, !awaitingReconnectSync): MUST reject spoofed bravo snapshot AND NOT clear lastSupersededReconnect*!
      expect(deltaInternal.lastSupersededReconnectFromTurn).toBe(1);
      expect(deltaInternal.lastSupersededReconnectCoordinator).toBe("peer-alpha");
      const supRes = delta.handleMessage("peer-bravo", spoofedBravoSnap2);
      expect(supRes.violation?.code).toBe("INVALID_SNAPSHOT");
      expect(deltaInternal.lastSupersededReconnectFromTurn).toBe(1);
      expect(deltaInternal.lastSupersededReconnectCoordinator).toBe("peer-alpha");
      // Genuine superseded snapshot from alpha still accepted cleanly
      expect(delta.handleMessage("peer-alpha", alphaSnap2).violation).toBeUndefined();

      // Subcase A (awaitingReconnectSync === true, !DESYNCED): MUST reject spoofed bravo snapshot and keep alpha CONNECTED & coordinator!
      expect(delta.requestReconnect().outbound[0]?.type).toBe("RECONNECT_REQUEST");
      const reqRes = delta.handleMessage("peer-bravo", spoofedBravoSnap2);
      expect(reqRes.violation?.code).toBe("INVALID_SNAPSHOT");
      expect(reqRes.snapshotApplied).toBeUndefined();
      expect(delta.getSnapshot().coordinatorPeerId).toBe("peer-alpha");
      expect(delta.getSnapshot().slots.find((s) => s.peerId === "peer-alpha")?.connectionState).toBe("CONNECTED");
    }

    // Subcase C: even when incomingSlotsHash !== localSlotsHash (a different peer was evicted), bravo STILL cannot override live CONNECTED expectedCoordinator alpha by spoofing alpha: DISCONNECTED
    {
      const slots5: PeerSlot[] = [
        ...make4PeerSlots(),
        {
          slot: 4,
          factionId: "clan-erik",
          factionName: "Clan Erik",
          controller: "HUMAN",
          peerId: "peer-echo",
          originalPeerId: "peer-echo",
          connectionState: "CONNECTED",
          botPersonality: null
        }
      ];
      const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
      const initialState = createInitialState(
        {
          seed: 80207,
          mapId: TWIN_FJORDS_MAP.id,
          factions: slots5.map((s) => ({ id: s.factionId, name: s.factionName, isHuman: true }))
        },
        hexMap
      );
      const alpha = new P2PTurnSyncSession({
        roomId: ROOM_ID,
        localPeerId: "peer-alpha",
        mapDefinition: TWIN_FJORDS_MAP,
        hexMap,
        slots: slots5,
        initialState
      });
      const bravo = new P2PTurnSyncSession({
        roomId: ROOM_ID,
        localPeerId: "peer-bravo",
        mapDefinition: TWIN_FJORDS_MAP,
        hexMap,
        slots: slots5,
        initialState
      });
      const charlie = new P2PTurnSyncSession({
        roomId: ROOM_ID,
        localPeerId: "peer-charlie",
        mapDefinition: TWIN_FJORDS_MAP,
        hexMap,
        slots: slots5,
        initialState
      });
      const delta = new P2PTurnSyncSession({
        roomId: ROOM_ID,
        localPeerId: "peer-delta",
        mapDefinition: TWIN_FJORDS_MAP,
        hexMap,
        slots: slots5,
        initialState
      });

      // {alpha, bravo, charlie} evict peer-echo (3/4 non-target votes) on Turn 1 -> slotsHash changes while alpha stays HUMAN & CONNECTED!
      const aV = alpha.voteBotTakeover("clan-erik").outbound[0]!;
      const bV = bravo.voteBotTakeover("clan-erik").outbound[0]!;
      const cV = charlie.voteBotTakeover("clan-erik").outbound[0]!;
      alpha.handleMessage("peer-bravo", bV);
      alpha.handleMessage("peer-charlie", cV);
      bravo.handleMessage("peer-alpha", aV);
      const bOut = bravo.handleMessage("peer-charlie", cV).outbound;
      charlie.handleMessage("peer-alpha", aV);
      const cOut = charlie.handleMessage("peer-bravo", bV).outbound;
      const bAck = bOut.find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      const cAck = cOut.find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      // Also have echo? No, delta has 4 remote humans (alpha, bravo, charlie, echo) -> minAttestors = Math.max(2, floor(4/2)+1) = 3!
      // Deliver {bravo, charlie, echo} ACKs with echo=BOT slotsHash so sameTurnMajority.coordinatorPeerId === "peer-bravo" (NOT alpha!)
      const echoFakeAck: StateHashAckMessage = { ...bAck, peerId: "peer-echo" };
      expect(delta.handleMessage("peer-bravo", bAck).violation).toBeUndefined();
      expect(delta.handleMessage("peer-charlie", cAck).violation).toBeUndefined();
      expect(delta.handleMessage("peer-echo", echoFakeAck).violation).toBeUndefined();

      const req = delta.requestReconnect().outbound[0]!;
      const alphaSnap = alpha
        .handleMessage("peer-delta", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      const spoofedBravoSnap: SnapshotSyncMessage = {
        ...alphaSnap,
        fromCoordinatorId: "peer-bravo",
        slots: alphaSnap.slots.map((s) =>
          s.peerId === "peer-alpha" ? { ...s, connectionState: "DISCONNECTED" } : s
        )
      };
      // Pass 25 MAJOR #4: bravo is an attesting peer in sameTurnMajority (echo=BOT, incomingSlotsHash !== localSlotsHash),
      // so delta accepts the exact majority-attested snapshot while strictly preserving local alpha: CONNECTED & coordinatorPeerId === "peer-alpha"!
      const res = delta.handleMessage("peer-bravo", spoofedBravoSnap);
      expect(res.violation).toBeUndefined();
      expect(res.snapshotApplied).toBe(true);
      expect(delta.getSnapshot().coordinatorPeerId).toBe("peer-alpha");
      expect(delta.getSnapshot().slots.find((s) => s.peerId === "peer-alpha")?.connectionState).toBe("CONNECTED");
    }
  });

  it("Carbon Pass 20 NECESSARY #1: mid-turn DESYNCED auto-clear deletes only offending evicted peers and confirmed permanent BOTs from aheadAckByPeer, preserving non-offending prevTurnEvictedPeers", () => {
    const { sessions } = make4PeerSessions(80208);
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // Turn 1: bravo + delta (with charlie's Turn 1 commit/reveal) evict alpha -> Turn 2 (prevTurnEvictedPeers = { alpha })
    const bC1 = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0] as TurnCommitMessage;
    const cC1 = charlie.submitLocalTurn([], deterministicNonce("peer-charlie", 1)).outbound[0] as TurnCommitMessage;
    const dC1 = delta.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0] as TurnCommitMessage;
    const cR1: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 1,
      peerId: "peer-charlie",
      factionId: "clan-cormac",
      commands: [],
      nonce: deterministicNonce("peer-charlie", 1)
    };
    const bV1 = bravo.voteBotTakeover("clan-alf").outbound[0]!;
    const dV1 = delta.voteBotTakeover("clan-alf").outbound[0]!;
    pumpMesh(sessions, new Set<PeerId>(["peer-bravo", "peer-delta"]), [
      { from: "peer-bravo", msg: bC1 },
      { from: "peer-charlie", msg: cC1 },
      { from: "peer-charlie", msg: cR1 },
      { from: "peer-delta", msg: dC1 },
      { from: "peer-bravo", msg: bV1 },
      { from: "peer-delta", msg: dV1 }
    ]);
    expect(delta.getSnapshot().turn).toBe(2);

    // Non-offending prevTurnEvicted peer-alpha sends a Turn 2 ACK -> cached in delta.aheadAckByPeer
    const aAck2: StateHashAckMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-alpha",
      stateHash: "1".repeat(64),
      chainHash: "2".repeat(64),
      slotsHash: computeSlotsHash(alpha.getSnapshot().slots)
    };
    expect(delta.handleMessage("peer-alpha", aAck2).violation).toBeUndefined();

    // Rogue peer-charlie sends bogus Turn 2 ACK -> delta enters DESYNCED (offender = peer-charlie)
    expect(
      delta.handleMessage("peer-charlie", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: "peer-charlie",
        stateHash: "9".repeat(64),
        chainHash: "8".repeat(64),
        slotsHash: computeSlotsHash(delta.getSnapshot().slots)
      }).violation?.code
    ).toBe("DESYNC_DETECTED");
    expect(delta.getSnapshot().phase).toBe("DESYNCED");

    // Mid-turn eviction of rogue charlie auto-clears DESYNCED on delta!
    expect(delta.voteBotTakeover("clan-cormac").violation).toBeUndefined();
    expect(
      delta.handleMessage("peer-bravo", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "VOTE_BOT_TAKEOVER",
        turn: 2,
        targetFactionId: "clan-cormac",
        voterPeerId: "peer-bravo"
      }).violation
    ).toBeUndefined();
    expect(delta.getSnapshot().phase).toBe("PLANNING");

    const internal = delta as unknown as {
      aheadAckByPeer: Map<PeerId, Map<number, unknown>>;
    };
    // Offending charlie MUST be deleted, while non-offending prevTurnEvicted alpha MUST be preserved!
    expect(internal.aheadAckByPeer.has("peer-charlie")).toBe(false);
    expect(internal.aheadAckByPeer.get("peer-alpha")?.has(2)).toBe(true);
  });

  it("Carbon Pass 20 MINOR #1: handleSnapshotSync verifies directCoordReveal commit hash before skipping consumeMatchingUnverifiedRelayedReveal fallback", () => {
    const { sessions } = make4PeerSessions(80209);
    const alpha = sessions.get("peer-alpha")!;
    const delta = sessions.get("peer-delta")!;

    // Put delta in DESYNCED at Turn 1 via rogue peer-charlie
    expect(
      delta.handleMessage("peer-charlie", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 1,
        peerId: "peer-charlie",
        stateHash: "c".repeat(64),
        chainHash: "d".repeat(64),
        slotsHash: computeSlotsHash(delta.getSnapshot().slots)
      }).violation?.code
    ).toBe("DESYNC_DETECTED");

    // Alpha commits Turn 1 with realNonce
    const realNonce = deterministicNonce("peer-alpha", 1);
    const aCommit = alpha.submitLocalTurn([], realNonce).outbound[0] as TurnCommitMessage;
    const realAlphaReveal: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 1,
      peerId: "peer-alpha",
      factionId: "clan-alf",
      commands: [],
      nonce: realNonce
    };
    const staleAlphaReveal: TurnRevealMessage = {
      ...realAlphaReveal,
      nonce: "stale-wrong-nonce-1234"
    };

    // Stale/mismatched direct reveal from alpha gets cached in pendingResyncReveals, while honest bravo relays alpha's REAL reveal into pendingUnverifiedRelayedReveals!
    expect(delta.handleMessage("peer-alpha", staleAlphaReveal).violation).toBeUndefined();
    expect(delta.handleMessage("peer-bravo", realAlphaReveal).violation).toBeUndefined();

    // Alpha sends SNAPSHOT_SYNC(1) containing aCommit in pendingCommits (and empty pendingReveals)
    const req = delta.requestReconnect().outbound[0]!;
    const alphaSnap = alpha
      .handleMessage("peer-delta", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(alphaSnap.pendingCommits?.["clan-alf"]).toBe(aCommit.commitHash);
    const snapWithoutReveals: SnapshotSyncMessage = {
      ...alphaSnap,
      pendingReveals: []
    };

    // Delta applies SNAPSHOT_SYNC(1) -> MUST fall through stale pendingResyncReveals entry and recover realAlphaReveal from pendingUnverifiedRelayedReveals!
    const syncRes = delta.handleMessage("peer-alpha", snapWithoutReveals);
    expect(syncRes.violation).toBeUndefined();
    expect(syncRes.snapshotApplied).toBe(true);
    expect(delta.getSnapshot().committedFactions).toContain("clan-alf");
    expect(delta.getSnapshot().revealedFactions).toContain("clan-alf");
  });

  it("Carbon Pass 21 MAJOR #1: caches first honest peer's divergent historical Turn T_maj commit/reveal/vote/relayed-reveal before strict majority forms and preserves them across pruning", () => {
    const { sessions, slots, hexMap, initialState } = make4PeerSessions(80210);
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;
    const allPeers = new Set<PeerId>(slots.map((s) => s.peerId!));

    // Advance all 4 peers Turn 1 -> Turn 2 identically
    const q1: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const slot of slots) {
      for (const m of sessions
        .get(slot.peerId!)!
        .submitLocalTurn(
          [{ type: "RECORD_DEED", factionId: slot.factionId, renownDelta: 5 }],
          deterministicNonce(slot.peerId!, 1)
        ).outbound) {
        q1.push({ from: slot.peerId!, msg: m });
      }
    }
    pumpMesh(sessions, allPeers, q1);
    expect(delta.getSnapshot().turn).toBe(2);

    // Build a diverged delta that rolled ahead to Turn 3 on a minority/divergent Turn 2 + Turn 3 fork
    const genesisEntry = createGenesisHashChainEntry(initialState);
    const divergedT2State: GameState = {
      ...delta.getSnapshot().state,
      factions: delta
        .getSnapshot()
        .state.factions.map((f) => (f.id === "clan-dag" ? { ...f, renown: f.renown + 111 } : f))
    };
    const divergedT2Entry = appendTurnHashChainEntry([genesisEntry], divergedT2State, "a".repeat(64));
    const divergedT3State: GameState = {
      ...divergedT2State,
      turn: 3
    };
    const divergedT3Entry = appendTurnHashChainEntry(
      [genesisEntry, divergedT2Entry],
      divergedT3State,
      "b".repeat(64)
    );
    const aheadDelta = new P2PTurnSyncSession({
      roomId: ROOM_ID,
      localPeerId: "peer-delta",
      mapDefinition: TWIN_FJORDS_MAP,
      hexMap,
      slots,
      initialState: divergedT3State,
      turnHashChain: [genesisEntry, divergedT2Entry, divergedT3Entry]
    });

    // On the real Turn 2 majority fork: bravo submits commit+reveal and votes bot takeover against clan-cormac,
    // and alpha also has charlie's Turn 2 commit/reveal? Let bravo commit, reveal, and vote against clan-cormac.
    const bNonce2 = deterministicNonce("peer-bravo", 2);
    const bCommit2 = bravo.submitLocalTurn([], bNonce2).outbound[0] as TurnCommitMessage;
    const bReveal2: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 2,
      peerId: "peer-bravo",
      factionId: "clan-bjorn",
      commands: [],
      nonce: bNonce2
    };
    const bVote2 = bravo.voteBotTakeover("clan-cormac").outbound[0] as VoteBotTakeoverMessage;
    const aCommit2 = alpha.submitLocalTurn([], deterministicNonce("peer-alpha", 2)).outbound[0] as TurnCommitMessage;
    const cCommit2 = charlie.submitLocalTurn([], deterministicNonce("peer-charlie", 2)).outbound[0] as TurnCommitMessage;
    // Feed bravo's commit into alpha & charlie and alpha's/charlie's commits so bravo's reveal is verified on bravo
    alpha.handleMessage("peer-bravo", bCommit2);
    bravo.handleMessage("peer-alpha", aCommit2);
    bravo.handleMessage("peer-charlie", cCommit2);
    // Feed bravo's reveal to alpha (bravo has it as localPendingReveal once committed; simulate bravo emitting all 4 Turn 2 msgs)
    const bravoSnap2 = bravo.getSnapshot();
    const bAck2: StateHashAckMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-bravo",
      stateHash: bravoSnap2.stateHash,
      chainHash: bravoSnap2.turnHashChain[1]!.chainHash,
      slotsHash: computeSlotsHash(bravoSnap2.slots)
    };

    // aheadDelta receives ONLY the first honest peer (bravo)'s Turn 2 messages before majority forms (minAttestors = 2)
    expect(aheadDelta.handleMessage("peer-bravo", bAck2).violation?.code).toBe("DESYNC_DETECTED");
    expect(aheadDelta.getSnapshot().phase).toBe("DESYNCED");
    expect(aheadDelta.getMajorityAheadAttestation()).toBeNull();

    const reconnReq = aheadDelta.requestReconnect().outbound[0]!;
    const cReveal2: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 2,
      peerId: "peer-charlie",
      factionId: "clan-cormac",
      commands: [],
      nonce: deterministicNonce("peer-charlie", 2)
    };
    expect(aheadDelta.handleMessage("peer-bravo", bCommit2).violation).toBeUndefined();
    expect(aheadDelta.handleMessage("peer-bravo", bReveal2).violation).toBeUndefined();
    expect(aheadDelta.handleMessage("peer-bravo", bVote2).violation).toBeUndefined();
    // Bravo also relays charlie's Turn 2 reveal before majority forms!
    expect(aheadDelta.handleMessage("peer-bravo", cReveal2).violation).toBeUndefined();

    // Security invariant: peer-charlie has NOT sent a divergent Turn 2 ACK, so bravo's divergent Turn 2 ACK
    // MUST NOT lower peer-charlie's resync cache floor!
    expect(aheadDelta.handleMessage("peer-charlie", cCommit2).violation).toBeUndefined();
    const internal = aheadDelta as unknown as {
      pendingResyncCommits: Map<PeerId, Map<number, TurnCommitMessage>>;
      pendingResyncReveals: Map<PeerId, Map<number, TurnRevealMessage>>;
      pendingResyncVotes: Map<PeerId, Map<number, Map<string, VoteBotTakeoverMessage>>>;
      pendingUnverifiedRelayedReveals: Map<PeerId, Map<PeerId, Map<number, TurnRevealMessage>>>;
      prunePendingResyncMessages: (maxTurnInclusive: number) => void;
    };
    expect(internal.pendingResyncCommits.get("peer-charlie")?.has(2)).toBeFalsy();
    expect(internal.pendingResyncCommits.get("peer-bravo")?.has(2)).toBe(true);
    expect(internal.pendingResyncReveals.get("peer-bravo")?.has(2)).toBe(true);
    expect(internal.pendingResyncVotes.get("peer-bravo")?.has(2)).toBe(true);
    expect(
      internal.pendingUnverifiedRelayedReveals.get("peer-bravo")?.get("peer-charlie")?.has(2)
    ).toBe(true);

    // Pruning up to turn - 1 (turn 2) MUST NOT drop bravo's divergent historical Turn 2 cache entries!
    internal.prunePendingResyncMessages(2);
    expect(internal.pendingResyncCommits.get("peer-bravo")?.has(2)).toBe(true);
    expect(internal.pendingResyncReveals.get("peer-bravo")?.has(2)).toBe(true);
    expect(internal.pendingResyncVotes.get("peer-bravo")?.has(2)).toBe(true);
    expect(
      internal.pendingUnverifiedRelayedReveals.get("peer-bravo")?.get("peer-charlie")?.has(2)
    ).toBe(true);

    // Now alpha replies to RECONNECT_REQUEST with STATE_HASH_ACK(2) + SNAPSHOT_SYNC(2), completing strict majority {alpha, bravo}!
    const alphaResp = alpha.handleMessage("peer-delta", reconnReq);
    const aAck2 = alphaResp.outbound.find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    const aSnap2 = alphaResp.outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(aheadDelta.handleMessage("peer-alpha", aAck2).violation).toBeUndefined();
    expect(aheadDelta.getMajorityAheadAttestation()?.turn).toBe(2);

    const adoptRes = aheadDelta.handleMessage("peer-alpha", aSnap2);
    expect(adoptRes.violation).toBeUndefined();
    expect(adoptRes.snapshotApplied).toBe(true);
    const recovered = aheadDelta.getSnapshot();
    expect(recovered.turn).toBe(2);
    expect(recovered.committedFactions).toContain("clan-bjorn");
    expect(recovered.revealedFactions).toContain("clan-bjorn");
    expect(recovered.botTakeoverVotes["clan-cormac"]).toContain("peer-bravo");
  });

  it("Carbon Pass 21 MAJOR #2: forbids unattested historical rollback, chain rewrite, or slotsHash mutation in DESYNCED when eligibleRemoteCount >= 2 and highestMajority === null, while keeping 2-player recovery working", () => {
    // Part A: 5-peer room (eligibleRemoteCount = 4 >= 2)
    {
      const slots5: PeerSlot[] = [
        ...make4PeerSlots(),
        {
          slot: 4,
          factionId: "clan-erik",
          factionName: "Clan Erik",
          controller: "HUMAN",
          peerId: "peer-echo",
          originalPeerId: "peer-echo",
          connectionState: "CONNECTED",
          botPersonality: null
        }
      ];
      const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
      const initialState = createInitialState(
        {
          seed: 80211,
          mapId: TWIN_FJORDS_MAP.id,
          factions: slots5.map((s) => ({ id: s.factionId, name: s.factionName, isHuman: true }))
        },
        hexMap
      );
      const sessions = new Map<PeerId, P2PTurnSyncSession>();
      for (const s of slots5) {
        sessions.set(
          s.peerId!,
          new P2PTurnSyncSession({
            roomId: ROOM_ID,
            localPeerId: s.peerId!,
            mapDefinition: TWIN_FJORDS_MAP,
            hexMap,
            slots: slots5,
            initialState
          })
        );
      }
      const allPeers = new Set<PeerId>(slots5.map((s) => s.peerId!));
      // Advance Turn 1 -> Turn 2 -> Turn 3
      for (const turn of [1, 2]) {
        const q: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
        for (const s of slots5) {
          for (const m of sessions.get(s.peerId!)!.submitLocalTurn([], deterministicNonce(s.peerId!, turn)).outbound) {
            q.push({ from: s.peerId!, msg: m });
          }
        }
        pumpMesh(sessions, allPeers, q);
      }
      const delta = sessions.get("peer-delta")!;
      expect(delta.getSnapshot().turn).toBe(3);

      // Clear any Turn 3 ACKs in aheadAckByPeer so hasRemoteLocalAttestor === false
      const deltaInternal = delta as unknown as {
        aheadAckByPeer: Map<PeerId, Map<number, unknown>>;
      };
      deltaInternal.aheadAckByPeer.clear();

      // Byzantine peer-echo triggers DESYNCED on Turn 3 (highestMajority === null)
      expect(
        delta.handleMessage("peer-echo", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 3,
          peerId: "peer-echo",
          stateHash: "e".repeat(64),
          chainHash: "f".repeat(64),
          slotsHash: computeSlotsHash(slots5)
        }).violation?.code
      ).toBe("DESYNC_DETECTED");
      expect(delta.getSnapshot().phase).toBe("DESYNCED");
      expect(delta.getMajorityAheadAttestation()).toBeNull();
      delta.requestReconnect();

      const genesisEntry = delta.getSnapshot().turnHashChain[0]!;
      const legitT2Entry = delta.getSnapshot().turnHashChain[1]!;
      const legitT3Entry = delta.getSnapshot().turnHashChain[2]!;

      // Attack 1: Byzantine coordinator alpha attempts unattested Turn 3 -> Turn 2 rollback with fabricated renown=500000 and exiling bravo/charlie to BOT
      const fakeT2State: GameState = {
        ...delta.getSnapshot().state,
        turn: 2,
        factions: delta
          .getSnapshot()
          .state.factions.map((f) => (f.id === "clan-alf" ? { ...f, renown: 500000 } : f))
      };
      const fakeT2Chain = [genesisEntry, appendTurnHashChainEntry([genesisEntry], fakeT2State, "1".repeat(64))];
      const exiledSlots: PeerSlot[] = slots5.map((s) =>
        s.peerId === "peer-bravo" || s.peerId === "peer-charlie"
          ? {
              ...s,
              controller: "BOT",
              peerId: null,
              connectionState: "DISCONNECTED",
              botPersonality: BOT_PERSONALITIES[s.slot % BOT_PERSONALITIES.length]!
            }
          : s
      );
      const rollbackAttack: SnapshotSyncMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "SNAPSHOT_SYNC",
        fromCoordinatorId: "peer-alpha",
        targetPeerId: "peer-delta",
        state: fakeT2State,
        slots: exiledSlots,
        turnHashChain: fakeT2Chain,
        pendingBotTakeoverVotes: {},
        pendingCommits: {},
        pendingReveals: []
      };
      expect(delta.handleMessage("peer-alpha", rollbackAttack).violation?.code).toBe("INVALID_SNAPSHOT");
      expect(delta.getSnapshot().turn).toBe(3);

      // Even a Turn 3 -> Turn 2 rollback with SAME slots and matching Turn 2 chain MUST be rejected without strict majority!
      const benignLookingRollback: SnapshotSyncMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "SNAPSHOT_SYNC",
        fromCoordinatorId: "peer-alpha",
        targetPeerId: "peer-delta",
        state: { ...delta.getSnapshot().state, turn: 2 },
        slots: slots5,
        turnHashChain: [genesisEntry, appendTurnHashChainEntry([genesisEntry], { ...delta.getSnapshot().state, turn: 2 }, "2".repeat(64))],
        pendingBotTakeoverVotes: {},
        pendingCommits: {},
        pendingReveals: []
      };
      expect(delta.handleMessage("peer-alpha", benignLookingRollback).violation?.code).toBe("INVALID_SNAPSHOT");

      // Attack 2: Unattested same-turn Turn 3 chain rewrite (renown = 500000, same slotsHash)
      const fakeT3State: GameState = {
        ...delta.getSnapshot().state,
        factions: delta
          .getSnapshot()
          .state.factions.map((f) => (f.id === "clan-alf" ? { ...f, renown: 500000 } : f))
      };
      const fakeT3Chain = [
        genesisEntry,
        legitT2Entry,
        appendTurnHashChainEntry([genesisEntry, legitT2Entry], fakeT3State, "3".repeat(64))
      ];
      const rewriteAttack: SnapshotSyncMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "SNAPSHOT_SYNC",
        fromCoordinatorId: "peer-alpha",
        targetPeerId: "peer-delta",
        state: fakeT3State,
        slots: slots5,
        turnHashChain: fakeT3Chain,
        pendingBotTakeoverVotes: {},
        pendingCommits: {},
        pendingReveals: []
      };
      expect(delta.handleMessage("peer-alpha", rewriteAttack).violation?.code).toBe("INVALID_SNAPSHOT");

      // Attack 3: Unattested ahead-turn Turn 4 slotsHash mutation (exiling bravo/charlie to BOT on valid prefix)
      const fakeT4State: GameState = {
        ...delta.getSnapshot().state,
        turn: 4
      };
      const fakeT4Chain = [
        genesisEntry,
        legitT2Entry,
        legitT3Entry,
        appendTurnHashChainEntry([genesisEntry, legitT2Entry, legitT3Entry], fakeT4State, "4".repeat(64))
      ];
      const slotMutAttack: SnapshotSyncMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "SNAPSHOT_SYNC",
        fromCoordinatorId: "peer-alpha",
        targetPeerId: "peer-delta",
        state: fakeT4State,
        slots: exiledSlots,
        turnHashChain: fakeT4Chain,
        pendingBotTakeoverVotes: {},
        pendingCommits: {},
        pendingReveals: []
      };
      expect(delta.handleMessage("peer-alpha", slotMutAttack).violation?.code).toBe("INVALID_SNAPSHOT");
      expect(delta.getSnapshot().turn).toBe(3);
    }

    // Part B: 2-player room (eligibleRemoteCount === 1 < 2) MUST still allow DESYNCED rollback recovery
    {
      const slots2: PeerSlot[] = make4PeerSlots().map((s, idx) =>
        idx < 2
          ? s
          : {
              ...s,
              controller: "BOT",
              peerId: null,
              originalPeerId: null,
              connectionState: "DISCONNECTED",
              botPersonality: BOT_PERSONALITIES[idx % BOT_PERSONALITIES.length]!
            }
      );
      const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
      const initialState = createInitialState(
        {
          seed: 80212,
          mapId: TWIN_FJORDS_MAP.id,
          factions: slots2.map((s) => ({
            id: s.factionId,
            name: s.factionName,
            isHuman: s.controller === "HUMAN"
          }))
        },
        hexMap
      );
      const alpha2 = new P2PTurnSyncSession({
        roomId: ROOM_ID,
        localPeerId: "peer-alpha",
        mapDefinition: TWIN_FJORDS_MAP,
        hexMap,
        slots: slots2,
        initialState
      });
      const bravo2 = new P2PTurnSyncSession({
        roomId: ROOM_ID,
        localPeerId: "peer-bravo",
        mapDefinition: TWIN_FJORDS_MAP,
        hexMap,
        slots: slots2,
        initialState
      });
      const sessions2 = new Map<PeerId, P2PTurnSyncSession>([
        ["peer-alpha", alpha2],
        ["peer-bravo", bravo2]
      ]);
      const peers2 = new Set<PeerId>(["peer-alpha", "peer-bravo"]);
      const q1: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const p of peers2) {
        for (const m of sessions2.get(p)!.submitLocalTurn([], deterministicNonce(p, 1)).outbound) {
          q1.push({ from: p, msg: m });
        }
      }
      pumpMesh(sessions2, peers2, q1);
      expect(alpha2.getSnapshot().turn).toBe(2);

      // Diverged bravo at Turn 3
      const genesis2 = createGenesisHashChainEntry(initialState);
      const divT2 = {
        ...bravo2.getSnapshot().state,
        factions: bravo2
          .getSnapshot()
          .state.factions.map((f) => (f.id === "clan-bjorn" ? { ...f, renown: f.renown + 50 } : f))
      };
      const divT2Entry = appendTurnHashChainEntry([genesis2], divT2, "5".repeat(64));
      const divT3 = { ...divT2, turn: 3 };
      const divT3Entry = appendTurnHashChainEntry([genesis2, divT2Entry], divT3, "6".repeat(64));
      const divergedBravo2 = new P2PTurnSyncSession({
        roomId: ROOM_ID,
        localPeerId: "peer-bravo",
        mapDefinition: TWIN_FJORDS_MAP,
        hexMap,
        slots: slots2,
        initialState: divT3,
        turnHashChain: [genesis2, divT2Entry, divT3Entry]
      });

      const aSnap2 = alpha2.getSnapshot();
      expect(
        divergedBravo2.handleMessage("peer-alpha", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 2,
          peerId: "peer-alpha",
          stateHash: aSnap2.stateHash,
          chainHash: aSnap2.turnHashChain[1]!.chainHash,
          slotsHash: computeSlotsHash(aSnap2.slots)
        }).violation?.code
      ).toBe("DESYNC_DETECTED");
      const req2 = divergedBravo2.requestReconnect().outbound[0]!;
      const sync2 = alpha2
        .handleMessage("peer-bravo", req2)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      const res2 = divergedBravo2.handleMessage("peer-alpha", sync2);
      expect(res2.violation).toBeUndefined();
      expect(res2.snapshotApplied).toBe(true);
      expect(divergedBravo2.getSnapshot().turn).toBe(2);
      expect(divergedBravo2.getSnapshot().stateHash).toBe(aSnap2.stateHash);
    }
  });

  it("Carbon Pass 21 NECESSARY #1: deletes offending evictedId from aheadAckByPeer in tryApplyBotTakeover even when evictedId !== desyncInfo.peerId", () => {
    const slots5: PeerSlot[] = [
      ...make4PeerSlots(),
      {
        slot: 4,
        factionId: "clan-erik",
        factionName: "Clan Erik",
        controller: "HUMAN",
        peerId: "peer-echo",
        originalPeerId: "peer-echo",
        connectionState: "CONNECTED",
        botPersonality: null
      }
    ];
    const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
    const initialState = createInitialState(
      {
        seed: 80213,
        mapId: TWIN_FJORDS_MAP.id,
        factions: slots5.map((s) => ({ id: s.factionId, name: s.factionName, isHuman: true }))
      },
      hexMap
    );
    const delta = new P2PTurnSyncSession({
      roomId: ROOM_ID,
      localPeerId: "peer-delta",
      mapDefinition: TWIN_FJORDS_MAP,
      hexMap,
      slots: slots5,
      initialState
    });

    // Charlie sends bogus Turn 1 ACK -> desyncInfo.peerId === "peer-charlie"
    expect(
      delta.handleMessage("peer-charlie", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 1,
        peerId: "peer-charlie",
        stateHash: "1".repeat(64),
        chainHash: "2".repeat(64),
        slotsHash: computeSlotsHash(slots5)
      }).violation?.code
    ).toBe("DESYNC_DETECTED");

    // Echo ALSO sends bogus Turn 1 ACK -> added to mismatchingAckPeers & aheadAckByPeer, while desyncInfo.peerId stays "peer-charlie"
    expect(
      delta.handleMessage("peer-echo", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 1,
        peerId: "peer-echo",
        stateHash: "3".repeat(64),
        chainHash: "4".repeat(64),
        slotsHash: computeSlotsHash(slots5)
      }).violation
    ).toBeUndefined();

    const internal = delta as unknown as {
      aheadAckByPeer: Map<PeerId, Map<number, unknown>>;
    };
    expect(internal.aheadAckByPeer.has("peer-echo")).toBe(true);
    expect(delta.getSnapshot().desyncInfo?.peerId).toBe("peer-charlie");

    // Evict peer-echo (3/4 non-target votes: delta, alpha, bravo) BEFORE peer-charlie is evicted!
    expect(delta.voteBotTakeover("clan-erik").violation).toBeUndefined();
    expect(
      delta.handleMessage("peer-alpha", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "VOTE_BOT_TAKEOVER",
        turn: 1,
        targetFactionId: "clan-erik",
        voterPeerId: "peer-alpha"
      }).violation
    ).toBeUndefined();
    expect(
      delta.handleMessage("peer-bravo", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "VOTE_BOT_TAKEOVER",
        turn: 1,
        targetFactionId: "clan-erik",
        voterPeerId: "peer-bravo"
      }).violation
    ).toBeUndefined();

    // Offending peer-echo MUST be removed from aheadAckByPeer immediately even though evictedId !== desyncInfo.peerId!
    expect(internal.aheadAckByPeer.has("peer-echo")).toBe(false);
    expect(delta.getSnapshot().phase).toBe("DESYNCED");
  });

  it("Carbon Pass 21 NECESSARY #2: ignores relayed TURN_REVEAL for localPeerId across all resync turns (ahead and rollback) without SPOOFED_SENDER while rejecting wrong faction", () => {
    const { sessions, slots, hexMap, initialState } = make4PeerSessions(80214);
    const delta = sessions.get("peer-delta")!;

    // Case A: Ahead reconnect (delta at Turn 1 awaiting reconnect; alpha relays delta's own Turn 2 reveal)
    delta.requestReconnect();
    const ownAheadReveal: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 2,
      peerId: "peer-delta",
      factionId: "clan-dag",
      commands: [],
      nonce: deterministicNonce("peer-delta", 2)
    };
    expect(delta.handleMessage("peer-alpha", ownAheadReveal).violation).toBeUndefined();

    // Wrong faction for localPeerId MUST still be rejected with WRONG_FACTION
    expect(
      delta.handleMessage("peer-alpha", {
        ...ownAheadReveal,
        factionId: "clan-bjorn"
      }).violation?.code
    ).toBe("WRONG_FACTION");

    // Case B: Historical rollback in DESYNCED (delta at Turn 3; alpha has divergent Turn 2 ACK and relays delta's own Turn 2 reveal)
    const genesisEntry = createGenesisHashChainEntry(initialState);
    const t2State: GameState = { ...initialState, turn: 2 };
    const t2Entry = appendTurnHashChainEntry([genesisEntry], t2State, "a".repeat(64));
    const t3State: GameState = { ...t2State, turn: 3 };
    const t3Entry = appendTurnHashChainEntry([genesisEntry, t2Entry], t3State, "b".repeat(64));
    const aheadDelta = new P2PTurnSyncSession({
      roomId: ROOM_ID,
      localPeerId: "peer-delta",
      mapDefinition: TWIN_FJORDS_MAP,
      hexMap,
      slots,
      initialState: t3State,
      turnHashChain: [genesisEntry, t2Entry, t3Entry]
    });
    expect(
      aheadDelta.handleMessage("peer-alpha", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: "peer-alpha",
        stateHash: "c".repeat(64),
        chainHash: "d".repeat(64),
        slotsHash: computeSlotsHash(slots)
      }).violation?.code
    ).toBe("DESYNC_DETECTED");
    aheadDelta.requestReconnect();
    expect(aheadDelta.handleMessage("peer-alpha", ownAheadReveal).violation).toBeUndefined();
  });

  it("Carbon Pass 21 MINOR #1: clears stale ackedPeersByTurn entries on handleSnapshotSync adoption/rollback", () => {
    const { sessions, slots, hexMap, initialState } = make4PeerSessions(80215);
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const allPeers = new Set<PeerId>(slots.map((s) => s.peerId!));

    // Advance all 4 peers Turn 1 -> Turn 2
    const q1: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const slot of slots) {
      for (const m of sessions.get(slot.peerId!)!.submitLocalTurn([], deterministicNonce(slot.peerId!, 1)).outbound) {
        q1.push({ from: slot.peerId!, msg: m });
      }
    }
    pumpMesh(sessions, allPeers, q1);

    // Build diverged delta at Turn 3 with stale ackedPeersByTurn entries for Turns 1, 2, 3
    const genesisEntry = createGenesisHashChainEntry(initialState);
    const divT2State: GameState = {
      ...sessions.get("peer-delta")!.getSnapshot().state,
      factions: sessions
        .get("peer-delta")!
        .getSnapshot()
        .state.factions.map((f) => (f.id === "clan-dag" ? { ...f, renown: f.renown + 77 } : f))
    };
    const divT2Entry = appendTurnHashChainEntry([genesisEntry], divT2State, "7".repeat(64));
    const divT3State: GameState = { ...divT2State, turn: 3 };
    const divT3Entry = appendTurnHashChainEntry([genesisEntry, divT2Entry], divT3State, "8".repeat(64));
    const aheadDelta = new P2PTurnSyncSession({
      roomId: ROOM_ID,
      localPeerId: "peer-delta",
      mapDefinition: TWIN_FJORDS_MAP,
      hexMap,
      slots,
      initialState: divT3State,
      turnHashChain: [genesisEntry, divT2Entry, divT3Entry]
    });

    const internal = aheadDelta as unknown as {
      ackedPeersByTurn: Map<number, Set<PeerId>>;
    };
    internal.ackedPeersByTurn.set(1, new Set<PeerId>(["peer-alpha", "peer-delta"]));
    internal.ackedPeersByTurn.set(2, new Set<PeerId>(["peer-charlie", "peer-delta"]));
    internal.ackedPeersByTurn.set(3, new Set<PeerId>(["peer-delta"]));

    // Establish Turn 2 strict majority {alpha, bravo} and adopt alpha's SNAPSHOT_SYNC(2)
    const aSnap2 = alpha.getSnapshot();
    const bSnap2 = bravo.getSnapshot();
    expect(
      aheadDelta.handleMessage("peer-alpha", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: "peer-alpha",
        stateHash: aSnap2.stateHash,
        chainHash: aSnap2.turnHashChain[1]!.chainHash,
        slotsHash: computeSlotsHash(aSnap2.slots)
      }).violation?.code
    ).toBe("DESYNC_DETECTED");
    expect(
      aheadDelta.handleMessage("peer-bravo", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: "peer-bravo",
        stateHash: bSnap2.stateHash,
        chainHash: bSnap2.turnHashChain[1]!.chainHash,
        slotsHash: computeSlotsHash(bSnap2.slots)
      }).violation
    ).toBeUndefined();
    const req = aheadDelta.requestReconnect().outbound[0]!;
    const sync2 = alpha
      .handleMessage("peer-delta", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    const adoptRes = aheadDelta.handleMessage("peer-alpha", sync2);
    expect(adoptRes.violation).toBeUndefined();
    expect(adoptRes.snapshotApplied).toBe(true);

    // Stale Turn 1 & Turn 3 ackedPeersByTurn entries MUST be cleared; Turn 2 contains ONLY localPeerId!
    expect([...internal.ackedPeersByTurn.keys()]).toEqual([2]);
    expect([...internal.ackedPeersByTurn.get(2)!]).toEqual(["peer-delta"]);
  });

  it("Carbon Pass 22 MAJOR #1: blocks unattested ahead-turn SNAPSHOT_SYNC in DESYNCED when remoteHumanCount >= 2 while preserving 2-player and attested recovery", () => {
    const { sessions, slots, hexMap, initialState } = make4PeerSessions(80221);
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const delta = sessions.get("peer-delta")!;
    const allPeers = new Set<PeerId>(slots.map((s) => s.peerId!));

    // Advance alpha, bravo, charlie (and a shadow copy of delta) to Turn 2
    const shadow = make4PeerSessions(80221);
    const q1: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const slot of slots) {
      for (const m of shadow.sessions
        .get(slot.peerId!)!
        .submitLocalTurn([], deterministicNonce(slot.peerId!, 1)).outbound) {
        q1.push({ from: slot.peerId!, msg: m });
      }
    }
    pumpMesh(shadow.sessions, allPeers, q1);
    const shadowAlpha = shadow.sessions.get("peer-alpha")!;
    const shadowBravo = shadow.sessions.get("peer-bravo")!;

    // Put real delta (at Turn 1) into DESYNCED via a single bogus Turn 1 ACK from peer-charlie (highestMajority === null)
    expect(
      delta.handleMessage("peer-charlie", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 1,
        peerId: "peer-charlie",
        stateHash: "e".repeat(64),
        chainHash: "f".repeat(64),
        slotsHash: computeSlotsHash(slots)
      }).violation?.code
    ).toBe("DESYNC_DETECTED");
    expect(delta.getSnapshot().phase).toBe("DESYNCED");
    expect(delta.getMajorityAheadAttestation()).toBeNull();

    // Delta requests reconnect; coordinator peer-alpha (not offending peer-charlie) sends an UNATTESTED Turn 2 SNAPSHOT_SYNC
    const req = delta.requestReconnect().outbound[0]!;
    const unattestedAheadSync = shadowAlpha
      .handleMessage("peer-delta", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(unattestedAheadSync.state.turn).toBe(2);

    const rejected = delta.handleMessage("peer-alpha", unattestedAheadSync);
    expect(rejected.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(rejected.snapshotApplied).toBeUndefined();
    expect(delta.getSnapshot().turn).toBe(1);
    expect(delta.getSnapshot().phase).toBe("DESYNCED");

    // Once strict majority {alpha, bravo} attests Turn 2, the same ahead-turn SNAPSHOT_SYNC MUST be accepted
    const saSnap = shadowAlpha.getSnapshot();
    const sbSnap = shadowBravo.getSnapshot();
    expect(
      delta.handleMessage("peer-alpha", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: "peer-alpha",
        stateHash: saSnap.stateHash,
        chainHash: saSnap.turnHashChain[1]!.chainHash,
        slotsHash: computeSlotsHash(saSnap.slots)
      }).violation
    ).toBeUndefined();
    expect(
      delta.handleMessage("peer-bravo", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: "peer-bravo",
        stateHash: sbSnap.stateHash,
        chainHash: sbSnap.turnHashChain[1]!.chainHash,
        slotsHash: computeSlotsHash(sbSnap.slots)
      }).violation
    ).toBeUndefined();

    const accepted = delta.handleMessage("peer-alpha", unattestedAheadSync);
    expect(accepted.violation).toBeUndefined();
    expect(accepted.snapshotApplied).toBe(true);
    expect(delta.getSnapshot().turn).toBe(2);
    expect(delta.getSnapshot().phase).toBe("PLANNING");

    // 2-player (remoteHumanCount < 2) ahead-turn recovery in DESYNCED MUST remain intact
    const slots2 = slots.slice(0, 2);
    const init2 = createInitialState(
      {
        seed: 80221,
        mapId: TWIN_FJORDS_MAP.id,
        factions: slots2.map((s) => ({ id: s.factionId, name: s.factionName, isHuman: true }))
      },
      hexMap
    );
    const p1 = new P2PTurnSyncSession({
      roomId: ROOM_ID,
      localPeerId: "peer-alpha",
      mapDefinition: TWIN_FJORDS_MAP,
      hexMap,
      slots: slots2,
      initialState: init2
    });
    const p2 = new P2PTurnSyncSession({
      roomId: ROOM_ID,
      localPeerId: "peer-bravo",
      mapDefinition: TWIN_FJORDS_MAP,
      hexMap,
      slots: slots2,
      initialState: init2
    });
    const p2Shadow = new P2PTurnSyncSession({
      roomId: ROOM_ID,
      localPeerId: "peer-bravo",
      mapDefinition: TWIN_FJORDS_MAP,
      hexMap,
      slots: slots2,
      initialState: init2
    });
    const s2Map = new Map<PeerId, P2PTurnSyncSession>([
      ["peer-alpha", p1],
      ["peer-bravo", p2Shadow]
    ]);
    const q2: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const s of slots2) {
      for (const m of s2Map
        .get(s.peerId!)!
        .submitLocalTurn([], deterministicNonce(s.peerId!, 1)).outbound) {
        q2.push({ from: s.peerId!, msg: m });
      }
    }
    pumpMesh(s2Map, new Set<PeerId>(["peer-alpha", "peer-bravo"]), q2);
    expect(p1.getSnapshot().turn).toBe(2);

    // Put p2 (at Turn 1) into DESYNCED via a Turn 1 mismatch, then recover to Turn 2 from p1
    expect(
      p2.handleMessage("peer-alpha", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 1,
        peerId: "peer-alpha",
        stateHash: "1".repeat(64),
        chainHash: "2".repeat(64),
        slotsHash: computeSlotsHash(slots2)
      }).violation?.code
    ).toBe("DESYNC_DETECTED");
    const req2p = p2.requestReconnect().outbound[0]!;
    const sync2p = p1
      .handleMessage("peer-bravo", req2p)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    const res2p = p2.handleMessage("peer-alpha", sync2p);
    expect(res2p.violation).toBeUndefined();
    expect(res2p.snapshotApplied).toBe(true);
    expect(p2.getSnapshot().turn).toBe(2);

    void alpha;
    void bravo;
    void initialState;
  });

  it("Carbon Pass 22 MAJOR #2: caches eligible evicted peer historical commits, direct/relayed reveals (with promotion), and votes before DESYNCED", () => {
    const { sessions, slots, hexMap, initialState } = make4PeerSessions(80222);
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const allPeers = new Set<PeerId>(slots.map((s) => s.peerId!));

    // Advance the honest room Turn 1 -> Turn 2
    const q1: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const slot of slots) {
      for (const m of sessions
        .get(slot.peerId!)!
        .submitLocalTurn([], deterministicNonce(slot.peerId!, 1)).outbound) {
        q1.push({ from: slot.peerId!, msg: m });
      }
    }
    pumpMesh(sessions, allPeers, q1);
    const honestTurn2Snap = alpha.getSnapshot();

    // Build a diverged delta at Turn 3 where peer-bravo was evicted on Turn 2 (still in the Turn 3 roster)
    const genesisEntry = createGenesisHashChainEntry(initialState);
    const divT2State: GameState = {
      ...honestTurn2Snap.state,
      factions: honestTurn2Snap.state.factions.map((f) =>
        f.id === "clan-dag" ? { ...f, renown: f.renown + 55 } : f
      )
    };
    const divT2Entry = appendTurnHashChainEntry([genesisEntry], divT2State, "5".repeat(64));
    const divT3State: GameState = { ...divT2State, turn: 3 };
    const divT3Entry = appendTurnHashChainEntry(
      [genesisEntry, divT2Entry],
      divT3State,
      "6".repeat(64)
    );
    const slotsBravoEvicted: PeerSlot[] = slots.map((s) =>
      s.peerId === "peer-bravo"
        ? {
            ...s,
            controller: "BOT",
            peerId: null,
            connectionState: "DISCONNECTED",
            botPersonality: BOT_PERSONALITIES[s.slot % BOT_PERSONALITIES.length]!,
            evictedAtTurn: 2
          }
        : { ...s }
    );
    const delta = new P2PTurnSyncSession({
      roomId: ROOM_ID,
      localPeerId: "peer-delta",
      mapDefinition: TWIN_FJORDS_MAP,
      hexMap,
      slots: slotsBravoEvicted,
      initialState: divT3State,
      turnHashChain: [genesisEntry, divT2Entry, divT3Entry]
    });
    delta.markRemotePeerConnected("peer-bravo");
    expect(remoteRosterOf(delta).has("peer-bravo")).toBe(true);
    const deltaInternal = delta as unknown as {
      pendingResyncCommits: Map<PeerId, Map<number, TurnCommitMessage>>;
      pendingResyncReveals: Map<PeerId, Map<number, TurnRevealMessage>>;
      pendingUnverifiedRelayedReveals: Map<PeerId, Map<PeerId, Map<number, TurnRevealMessage>>>;
      pendingResyncVotes: Map<PeerId, Map<number, Map<string, VoteBotTakeoverMessage>>>;
    };

    // Step 1: Eligible evicted peer-bravo sends its divergent historical Turn 2 ACK while delta is NOT DESYNCED and NOT awaitingReconnectSync
    expect(
      delta.handleMessage("peer-bravo", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: "peer-bravo",
        stateHash: honestTurn2Snap.stateHash,
        chainHash: honestTurn2Snap.turnHashChain[1]!.chainHash,
        slotsHash: computeSlotsHash(honestTurn2Snap.slots)
      }).violation
    ).toBeUndefined();
    expect(delta.getSnapshot().phase).toBe("PLANNING");

    // Step 2: While STILL !DESYNCED and !awaitingReconnectSync:
    // (a) Active HUMAN peer-charlie relays evicted peer-bravo's Turn 2 TURN_REVEAL BEFORE peer-bravo's Turn 2 TURN_COMMIT arrives!
    const bravoNonce2 = deterministicNonce("peer-bravo", 2);
    const bravoCommitHash2 = computeTurnCommitHash(
      ROOM_ID,
      2,
      "peer-bravo",
      "clan-bjorn",
      [],
      bravoNonce2
    );
    const bravoReveal2: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 2,
      peerId: "peer-bravo",
      factionId: "clan-bjorn",
      commands: [],
      nonce: bravoNonce2
    };
    expect(delta.handleMessage("peer-charlie", bravoReveal2).violation).toBeUndefined();
    expect(
      deltaInternal.pendingUnverifiedRelayedReveals.get("peer-charlie")?.get("peer-bravo")?.has(2)
    ).toBe(true);

    // (b) Evicted peer-bravo's Turn 2 TURN_COMMIT arrives -> MUST cache in pendingResyncCommits AND promote the relayed reveal into pendingResyncReveals!
    const bravoCommit2: TurnCommitMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_COMMIT",
      turn: 2,
      peerId: "peer-bravo",
      factionId: "clan-bjorn",
      commitHash: bravoCommitHash2
    };
    expect(delta.handleMessage("peer-bravo", bravoCommit2).violation).toBeUndefined();
    expect(deltaInternal.pendingResyncCommits.get("peer-bravo")?.get(2)?.commitHash).toBe(
      bravoCommitHash2
    );
    expect(deltaInternal.pendingResyncReveals.get("peer-bravo")?.get(2)?.nonce).toBe(bravoNonce2);

    // (c) Direct historical Turn 2 TURN_REVEAL from eligible evicted peer-bravo (also test directly by clearing first)
    deltaInternal.pendingResyncReveals.delete("peer-bravo");
    expect(delta.handleMessage("peer-bravo", bravoReveal2).violation).toBeUndefined();
    expect(deltaInternal.pendingResyncReveals.get("peer-bravo")?.get(2)?.nonce).toBe(bravoNonce2);

    // (d) Eligible evicted peer-bravo sends historical Turn 2 VOTE_BOT_TAKEOVER -> MUST cache in pendingResyncVotes!
    const bravoVote2: VoteBotTakeoverMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "VOTE_BOT_TAKEOVER",
      turn: 2,
      targetFactionId: "clan-cormac",
      voterPeerId: "peer-bravo"
    };
    expect(delta.handleMessage("peer-bravo", bravoVote2).violation).toBeUndefined();
    expect(deltaInternal.pendingResyncVotes.get("peer-bravo")?.get(2)?.has("clan-cormac")).toBe(
      true
    );

    // (e) Eligible evicted peer-bravo relays active HUMAN peer-charlie's Turn 2 TURN_REVEAL while !DESYNCED and !awaitingReconnectSync!
    const charlieNonce2 = deterministicNonce("peer-charlie", 2);
    const charlieReveal2: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 2,
      peerId: "peer-charlie",
      factionId: "clan-cormac",
      commands: [],
      nonce: charlieNonce2
    };
    expect(delta.handleMessage("peer-bravo", charlieReveal2).violation).toBeUndefined();
    expect(
      deltaInternal.pendingUnverifiedRelayedReveals.get("peer-bravo")?.get("peer-charlie")?.has(2)
    ).toBe(true);

    // Step 3: Now peer-alpha's Turn 2 ACK arrives -> forms strict majority {alpha, bravo}, enters DESYNCED, and Turn 2 snapshot adoption restores bravo's commit, reveal, and vote!
    expect(
      delta.handleMessage("peer-alpha", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: "peer-alpha",
        stateHash: honestTurn2Snap.stateHash,
        chainHash: honestTurn2Snap.turnHashChain[1]!.chainHash,
        slotsHash: computeSlotsHash(honestTurn2Snap.slots)
      }).violation?.code
    ).toBe("DESYNC_DETECTED");

    const req = delta.requestReconnect().outbound[0]!;
    const sync2 = alpha
      .handleMessage("peer-delta", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    const adopt = delta.handleMessage("peer-alpha", sync2);
    expect(adopt.violation).toBeUndefined();
    expect(adopt.snapshotApplied).toBe(true);
    expect(delta.getSnapshot().turn).toBe(2);
    expect(delta.getSnapshot().committedFactions).toContain("clan-bjorn");
    expect(delta.getSnapshot().revealedFactions).toContain("clan-bjorn");
    expect(delta.getSnapshot().botTakeoverVotes["clan-cormac"]).toContain("peer-bravo");

    void bravo;
    void charlie;
  });

  it("Carbon Pass 22 MAJOR #3: re-emits RECONNECT_REQUEST in handleStateHashAck when strict-majority attestation newly forms/changes while awaitingReconnectSync, and resists Byzantine spam", () => {
    // Part A: DESYNCED coordinator-before-2nd-ACK race
    const { sessions, slots, hexMap, initialState } = make4PeerSessions(80223);
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const allPeers = new Set<PeerId>(slots.map((s) => s.peerId!));

    const q1: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const slot of slots) {
      for (const m of sessions
        .get(slot.peerId!)!
        .submitLocalTurn([], deterministicNonce(slot.peerId!, 1)).outbound) {
        q1.push({ from: slot.peerId!, msg: m });
      }
    }
    pumpMesh(sessions, allPeers, q1);
    const aSnap2 = alpha.getSnapshot();
    const bSnap2 = bravo.getSnapshot();

    // Diverged delta at Turn 2
    const genesisEntry = createGenesisHashChainEntry(initialState);
    const divT2State: GameState = {
      ...aSnap2.state,
      factions: aSnap2.state.factions.map((f) =>
        f.id === "clan-dag" ? { ...f, renown: f.renown + 19 } : f
      )
    };
    const divT2Entry = appendTurnHashChainEntry([genesisEntry], divT2State, "9".repeat(64));
    const divDelta = new P2PTurnSyncSession({
      roomId: ROOM_ID,
      localPeerId: "peer-delta",
      mapDefinition: TWIN_FJORDS_MAP,
      hexMap,
      slots,
      initialState: divT2State,
      turnHashChain: [genesisEntry, divT2Entry]
    });

    // 1st ACK (alpha) -> DESYNCED, no majority yet
    expect(
      divDelta.handleMessage("peer-alpha", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: "peer-alpha",
        stateHash: aSnap2.stateHash,
        chainHash: aSnap2.turnHashChain[1]!.chainHash,
        slotsHash: computeSlotsHash(aSnap2.slots)
      }).violation?.code
    ).toBe("DESYNC_DETECTED");

    // Delta requests reconnect; alpha's SNAPSHOT_SYNC arrives BEFORE bravo's ACK -> rejected!
    const req1 = divDelta.requestReconnect().outbound[0]!;
    const earlySync = alpha
      .handleMessage("peer-delta", req1)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(divDelta.handleMessage("peer-alpha", earlySync).violation?.code).toBe(
      "INVALID_SNAPSHOT"
    );

    // Byzantine single peer (charlie) sending bogus ACKs MUST NOT trigger RECONNECT_REQUEST
    const byzRes = divDelta.handleMessage("peer-charlie", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-charlie",
      stateHash: "c".repeat(64),
      chainHash: "d".repeat(64),
      slotsHash: computeSlotsHash(slots)
    });
    expect(byzRes.outbound.some((m) => m.type === "RECONNECT_REQUEST")).toBe(false);

    // 2nd honest ACK (bravo) forms strict majority {alpha, bravo} -> MUST re-emit RECONNECT_REQUEST anchored at Turn 1!
    const majRes = divDelta.handleMessage("peer-bravo", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-bravo",
      stateHash: bSnap2.stateHash,
      chainHash: bSnap2.turnHashChain[1]!.chainHash,
      slotsHash: computeSlotsHash(bSnap2.slots)
    });
    expect(majRes.violation).toBeUndefined();
    const reEmittedReq = majRes.outbound.find(
      (m): m is ReconnectRequestMessage => m.type === "RECONNECT_REQUEST"
    );
    expect(reEmittedReq).toBeDefined();
    expect(reEmittedReq!.lastTurn).toBe(1);

    // Duplicate / 3rd matching ACK (charlie) after majority is unchanged MUST NOT spam another RECONNECT_REQUEST
    const dupRes = divDelta.handleMessage("peer-charlie", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-charlie",
      stateHash: bSnap2.stateHash,
      chainHash: bSnap2.turnHashChain[1]!.chainHash,
      slotsHash: computeSlotsHash(bSnap2.slots)
    });
    expect(dupRes.outbound.some((m) => m.type === "RECONNECT_REQUEST")).toBe(false);

    // Feeding re-emitted RECONNECT_REQUEST to alpha yields SNAPSHOT_SYNC that divDelta accepts
    const retrySync = alpha
      .handleMessage("peer-delta", reEmittedReq!)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    const finalAdopt = divDelta.handleMessage("peer-alpha", retrySync);
    expect(finalAdopt.violation).toBeUndefined();
    expect(finalAdopt.snapshotApplied).toBe(true);
    expect(divDelta.getSnapshot().stateHash).toBe(aSnap2.stateHash);

    // Part B: !DESYNCED old-coordinator-eviction race (same turn, differing slotsHash majority newly forms)
    const freshDelta = sessions.get("peer-delta")!;
    expect(freshDelta.getSnapshot().turn).toBe(2);
    expect(freshDelta.getSnapshot().phase).toBe("PLANNING");

    // On bravo & charlie, evict old coordinator alpha to BOT on Turn 2
    const vBravo = bravo.voteBotTakeover("clan-alf").outbound[0]!;
    const vCharlie = charlie.voteBotTakeover("clan-alf").outbound[0]!;
    bravo.handleMessage("peer-charlie", vCharlie);
    charlie.handleMessage("peer-bravo", vBravo);
    expect(bravo.getSnapshot().slots[0]!.controller).toBe("BOT");
    expect(charlie.getSnapshot().slots[0]!.controller).toBe("BOT");

    const bNewSnap = bravo.getSnapshot();
    const cNewSnap = charlie.getSnapshot();
    const newSlotsHash = computeSlotsHash(bNewSnap.slots);
    expect(newSlotsHash).not.toBe(computeSlotsHash(freshDelta.getSnapshot().slots));

    // freshDelta calls requestReconnect(); bravo sends ACK + SNAPSHOT_SYNC BEFORE charlie's ACK arrives -> rejected
    const reqB = freshDelta.requestReconnect().outbound[0]!;
    expect(
      freshDelta.handleMessage("peer-bravo", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 2,
        peerId: "peer-bravo",
        stateHash: bNewSnap.stateHash,
        chainHash: bNewSnap.turnHashChain[1]!.chainHash,
        slotsHash: newSlotsHash
      }).outbound.some((m) => m.type === "RECONNECT_REQUEST")
    ).toBe(false);
    const earlyEvictSync = bravo
      .handleMessage("peer-delta", reqB)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(freshDelta.handleMessage("peer-bravo", earlyEvictSync).violation?.code).toBe(
      "INVALID_SNAPSHOT"
    );

    // Now charlie's Turn 2 ACK (with newSlotsHash) arrives -> forms same-turn different-slots majority -> MUST re-emit RECONNECT_REQUEST anchored at Turn 2!
    const sameTurnMajRes = freshDelta.handleMessage("peer-charlie", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-charlie",
      stateHash: cNewSnap.stateHash,
      chainHash: cNewSnap.turnHashChain[1]!.chainHash,
      slotsHash: newSlotsHash
    });
    expect(sameTurnMajRes.violation).toBeUndefined();
    const reEmittedSameTurn = sameTurnMajRes.outbound.find(
      (m): m is ReconnectRequestMessage => m.type === "RECONNECT_REQUEST"
    );
    expect(reEmittedSameTurn).toBeDefined();
    expect(reEmittedSameTurn!.lastTurn).toBe(2);

    // Feeding re-emitted RECONNECT_REQUEST to new coordinator bravo allows freshDelta to adopt!
    const retryEvictSync = bravo
      .handleMessage("peer-delta", reEmittedSameTurn!)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    const adoptEvict = freshDelta.handleMessage("peer-bravo", retryEvictSync);
    expect(adoptEvict.violation).toBeUndefined();
    expect(adoptEvict.snapshotApplied).toBe(true);
    expect(freshDelta.getSnapshot().slots[0]!.controller).toBe("BOT");
  });

  it("Carbon Pass 22 MINOR #1: defers third-party TURN_REVEAL gossip until allHumanSlotsCommitted() in both handleTurnReveal and handleSnapshotSync", () => {
    const { sessions, slots } = make4PeerSessions(80224);
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // Part A: handleTurnReveal during PLANNING (only alpha committed; bravo, charlie, delta have NOT committed)
    const alphaNonce = deterministicNonce("peer-alpha", 1);
    const alphaCommit = alpha.submitLocalTurn([], alphaNonce).outbound[0] as TurnCommitMessage;
    const alphaReveal: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 1,
      peerId: "peer-alpha",
      factionId: "clan-alf",
      commands: [],
      nonce: alphaNonce
    };

    expect(delta.handleMessage("peer-alpha", alphaCommit).violation).toBeUndefined();
    const earlyRevealRes = delta.handleMessage("peer-alpha", alphaReveal);
    expect(earlyRevealRes.violation).toBeUndefined();
    expect(delta.getSnapshot().phase).toBe("PLANNING");
    // MUST NOT gossip alpha's plaintext reveal while still in PLANNING!
    expect(earlyRevealRes.outbound.some((m) => m.type === "TURN_REVEAL")).toBe(false);

    // Part B: handleSnapshotSync during PLANNING (delta already holds alpha's verified reveal; adopts Turn 1 snapshot while charlie still hasn't committed)
    const bravoNonce = deterministicNonce("peer-bravo", 1);
    const bravoCommit = bravo.submitLocalTurn([], bravoNonce).outbound[0] as TurnCommitMessage;
    const bravoReveal: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 1,
      peerId: "peer-bravo",
      factionId: "clan-bjorn",
      commands: [],
      nonce: bravoNonce
    };
    expect(delta.handleMessage("peer-bravo", bravoCommit).violation).toBeUndefined();
    expect(delta.handleMessage("peer-bravo", bravoReveal).outbound.some((m) => m.type === "TURN_REVEAL")).toBe(false);

    const req = delta.requestReconnect().outbound[0]!;
    const snap = alpha
      .handleMessage("peer-delta", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    const adoptPlanning = delta.handleMessage("peer-alpha", snap);
    expect(adoptPlanning.violation).toBeUndefined();
    expect(adoptPlanning.snapshotApplied).toBe(true);
    expect(delta.getSnapshot().phase).toBe("PLANNING");
    // MUST NOT gossip alpha's or bravo's reveals in SNAPSHOT_SYNC outbound while still in PLANNING!
    expect(adoptPlanning.outbound.some((m) => m.type === "TURN_REVEAL")).toBe(false);

    // Once charlie and delta commit (allHumanSlotsCommitted() === true -> REVEALING), BOTH alpha and bravo reveals ARE gossiped!
    const charlieCommit = charlie.submitLocalTurn([], deterministicNonce("peer-charlie", 1))
      .outbound[0] as TurnCommitMessage;
    expect(delta.handleMessage("peer-charlie", charlieCommit).violation).toBeUndefined();
    const deltaCommitRes = delta.submitLocalTurn([], deterministicNonce("peer-delta", 1));
    expect(deltaCommitRes.violation).toBeUndefined();
    expect(delta.getSnapshot().phase).toBe("REVEALING");
    const gossipedFactions = deltaCommitRes.outbound
      .filter((m): m is TurnRevealMessage => m.type === "TURN_REVEAL")
      .map((m) => m.factionId);
    expect(gossipedFactions).toContain("clan-alf");
    expect(gossipedFactions).toContain("clan-bjorn");
    expect(gossipedFactions).toContain("clan-dag");

    void slots;
  });

  it("Carbon Pass 23 MAJOR #1: rejects unattested ahead-turn SNAPSHOT_SYNC in !DESYNCED (PLANNING & REVEALING) when remoteHumanCount >= 2 && highestMajority === null, while preserving 2-player reconnect and attested 3+ player reconnect", () => {
    const { hexMap, slots, initialState, sessions } = make4PeerSessions(80231);
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // Build a forged Turn 2 state where Byzantine coordinator peer-alpha flips honest bravo & charlie to BOT
    const forgedState = applyTurnBatch(initialState, { turn: 1, commands: [] }, hexMap).state;
    const forgedSlots: PeerSlot[] = slots.map((s) =>
      s.peerId === "peer-bravo" || s.peerId === "peer-charlie"
        ? {
            ...s,
            controller: "BOT",
            peerId: null,
            connectionState: "DISCONNECTED",
            botPersonality: BOT_PERSONALITIES[s.slot % BOT_PERSONALITIES.length]!
          }
        : { ...s }
    );
    const genesisEntry = createGenesisHashChainEntry(initialState);
    const forgedChain: TurnHashChainEntry[] = [
      genesisEntry,
      appendTurnHashChainEntry([genesisEntry], forgedState, computeCommitsRootHash([]))
    ];
    const forgedAheadSnap: SnapshotSyncMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "SNAPSHOT_SYNC",
      fromCoordinatorId: "peer-alpha",
      targetPeerId: "peer-delta",
      state: forgedState,
      slots: forgedSlots,
      turnHashChain: forgedChain,
      pendingBotTakeoverVotes: {}
    };

    // Part A: PLANNING phase (!DESYNCED), awaitingReconnectSync = true, remoteHumanCount = 3 >= 2, highestMajority === null
    expect(delta.getSnapshot().phase).toBe("PLANNING");
    expect(delta.requestReconnect().outbound[0]!.type).toBe("RECONNECT_REQUEST");
    const planningRes = delta.handleMessage("peer-alpha", forgedAheadSnap);
    expect(planningRes.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(planningRes.snapshotApplied).not.toBe(true);
    expect(delta.getSnapshot().turn).toBe(1);
    expect(delta.getSnapshot().slots.every((s) => s.controller === "HUMAN")).toBe(true);

    // Part B: REVEALING phase (!DESYNCED), awaitingReconnectSync = true, remoteHumanCount = 3 >= 2, highestMajority === null
    const aC = alpha.submitLocalTurn([], deterministicNonce("peer-alpha", 1)).outbound[0]!;
    const bC = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0]!;
    const cC = charlie.submitLocalTurn([], deterministicNonce("peer-charlie", 1)).outbound[0]!;
    const dC = delta.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0]!;
    delta.handleMessage("peer-alpha", aC);
    delta.handleMessage("peer-bravo", bC);
    delta.handleMessage("peer-charlie", cC);
    expect(delta.getSnapshot().phase).toBe("REVEALING");
    expect(delta.requestReconnect().outbound[0]!.type).toBe("RECONNECT_REQUEST");
    const revealingRes = delta.handleMessage("peer-alpha", forgedAheadSnap);
    expect(revealingRes.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(revealingRes.snapshotApplied).not.toBe(true);
    expect(delta.getSnapshot().turn).toBe(1);

    // Part C: Once >= 2 honest Turn 2 STATE_HASH_ACKs arrive, honest Turn 2 SNAPSHOT_SYNC IS accepted
    // Advance alpha, bravo, charlie (with delta's commit/reveal) to Turn 2
    const peers4 = [alpha, bravo, charlie];
    const commits1 = [
      { from: "peer-alpha", msg: aC },
      { from: "peer-bravo", msg: bC },
      { from: "peer-charlie", msg: cC },
      { from: "peer-delta", msg: dC }
    ];
    const reveals1: Array<{ from: PeerId; msg: P2PWireMessage }> = [
      {
        from: "peer-delta",
        msg: {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "TURN_REVEAL",
          turn: 1,
          peerId: "peer-delta",
          factionId: "clan-dag",
          commands: [],
          nonce: deterministicNonce("peer-delta", 1)
        }
      }
    ];
    for (const p of peers4) {
      const pid = p.getSnapshot().localPeerId;
      for (const item of commits1) {
        if (item.from === pid) continue;
        const r = p.handleMessage(item.from, item.msg);
        for (const out of r.outbound) {
          if (out.type === "TURN_REVEAL") reveals1.push({ from: pid, msg: out });
        }
      }
    }
    for (const p of peers4) {
      const pid = p.getSnapshot().localPeerId;
      for (const item of reveals1) {
        if (item.from === pid) continue;
        p.handleMessage(item.from, item.msg);
      }
    }
    expect(alpha.getSnapshot().turn).toBe(2);
    expect(bravo.getSnapshot().turn).toBe(2);

    const aAck2 = alpha.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    const bAck2 = bravo.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    delta.handleMessage("peer-alpha", aAck2);
    delta.handleMessage("peer-bravo", bAck2);
    const req2 = delta.requestReconnect().outbound[0]!;
    const honestSnap2 = alpha
      .handleMessage("peer-delta", req2)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    const attestedRes = delta.handleMessage("peer-alpha", honestSnap2);
    expect(attestedRes.violation).toBeUndefined();
    expect(attestedRes.snapshotApplied).toBe(true);
    expect(delta.getSnapshot().turn).toBe(2);

    // Part D: 2-player match (remoteHumanCount === 1 < 2) ahead-turn reconnect STILL works without ACKs
    const slots2: PeerSlot[] = slots.slice(0, 2);
    const state2 = createInitialState(
      {
        seed: 80232,
        mapId: TWIN_FJORDS_MAP.id,
        factions: slots2.map((s) => ({ id: s.factionId, name: s.factionName, isHuman: true }))
      },
      hexMap
    );
    const p1 = new P2PTurnSyncSession({
      roomId: ROOM_ID,
      localPeerId: "peer-alpha",
      mapDefinition: TWIN_FJORDS_MAP,
      hexMap,
      slots: slots2,
      initialState: state2
    });
    const p2 = new P2PTurnSyncSession({
      roomId: ROOM_ID,
      localPeerId: "peer-bravo",
      mapDefinition: TWIN_FJORDS_MAP,
      hexMap,
      slots: slots2,
      initialState: state2
    });
    const c1 = p1.submitLocalTurn([], deterministicNonce("peer-alpha", 1)).outbound[0]!;
    const c2 = p2.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0]!;
    const r1 = p1.handleMessage("peer-bravo", c2).outbound.find((m) => m.type === "TURN_REVEAL")!;
    const r2 = p2.handleMessage("peer-alpha", c1).outbound.find((m) => m.type === "TURN_REVEAL")!;
    p1.handleMessage("peer-bravo", r2);
    expect(p1.getSnapshot().turn).toBe(2);
    expect(p2.getSnapshot().turn).toBe(1);
    const req2p = p2.requestReconnect().outbound[0]!;
    const snap2p = p1
      .handleMessage("peer-bravo", req2p)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    const adopt2p = p2.handleMessage("peer-alpha", snap2p);
    expect(adopt2p.violation).toBeUndefined();
    expect(adopt2p.snapshotApplied).toBe(true);
    expect(p2.getSnapshot().turn).toBe(2);
    void r1;
  });

  it("Carbon Pass 23 MAJOR #2: includes coordinatorPeerId in majority attestation keys so promoting coordinatorPeerId re-emits RECONNECT_REQUEST in 6-peer partition and same-turn different-slots races", () => {
    const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
    const slots6: PeerSlot[] = [
      { slot: 0, factionId: "clan-alf", factionName: "Clan Alf", controller: "HUMAN", peerId: "peer-alpha", originalPeerId: "peer-alpha", connectionState: "CONNECTED", botPersonality: null },
      { slot: 1, factionId: "clan-bjorn", factionName: "Clan Bjorn", controller: "HUMAN", peerId: "peer-bravo", originalPeerId: "peer-bravo", connectionState: "CONNECTED", botPersonality: null },
      { slot: 2, factionId: "clan-cormac", factionName: "Clan Cormac", controller: "HUMAN", peerId: "peer-charlie", originalPeerId: "peer-charlie", connectionState: "CONNECTED", botPersonality: null },
      { slot: 3, factionId: "clan-dag", factionName: "Clan Dag", controller: "HUMAN", peerId: "peer-delta", originalPeerId: "peer-delta", connectionState: "CONNECTED", botPersonality: null },
      { slot: 4, factionId: "clan-erik", factionName: "Clan Erik", controller: "HUMAN", peerId: "peer-echo", originalPeerId: "peer-echo", connectionState: "CONNECTED", botPersonality: null },
      { slot: 5, factionId: "clan-finn", factionName: "Clan Finn", controller: "HUMAN", peerId: "peer-foxtrot", originalPeerId: "peer-foxtrot", connectionState: "CONNECTED", botPersonality: null }
    ];
    const initialState = createInitialState(
      {
        seed: 80233,
        mapId: TWIN_FJORDS_MAP.id,
        factions: slots6.map((s) => ({ id: s.factionId, name: s.factionName, isHuman: true }))
      },
      hexMap
    );
    const sess6 = new Map<PeerId, P2PTurnSyncSession>();
    for (const s of slots6) {
      sess6.set(
        s.peerId!,
        new P2PTurnSyncSession({
          roomId: ROOM_ID,
          localPeerId: s.peerId!,
          mapDefinition: TWIN_FJORDS_MAP,
          hexMap,
          slots: slots6,
          initialState
        })
      );
    }

    // All 6 submit Turn 1 commits, {alpha..echo} resolve Turn 1->2 while foxtrot lags at Turn 1
    const commits = slots6.map((s) => ({
      from: s.peerId!,
      msg: sess6.get(s.peerId!)!.submitLocalTurn([], deterministicNonce(s.peerId!, 1)).outbound[0]!
    }));
    const reveals: Array<{ from: PeerId; msg: P2PWireMessage }> = [
      {
        from: "peer-foxtrot",
        msg: {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "TURN_REVEAL",
          turn: 1,
          peerId: "peer-foxtrot",
          factionId: "clan-finn",
          commands: [],
          nonce: deterministicNonce("peer-foxtrot", 1)
        }
      }
    ];
    const fivePeers: PeerId[] = ["peer-alpha", "peer-bravo", "peer-charlie", "peer-delta", "peer-echo"];
    for (const pid of fivePeers) {
      const p = sess6.get(pid)!;
      for (const c of commits) {
        if (c.from === pid) continue;
        const r = p.handleMessage(c.from, c.msg);
        for (const out of r.outbound) {
          if (out.type === "TURN_REVEAL") reveals.push({ from: pid, msg: out });
        }
      }
    }
    for (const pid of fivePeers) {
      const p = sess6.get(pid)!;
      for (const rev of reveals) {
        if (rev.from === pid) continue;
        p.handleMessage(rev.from, rev.msg);
      }
      expect(p.getSnapshot().turn).toBe(2);
    }

    // Partition alpha from {bravo..echo} (so bravo is coordinator of {bravo..echo}), while alpha remains connected to foxtrot
    for (const pid of ["peer-bravo", "peer-charlie", "peer-delta", "peer-echo"] as const) {
      sess6.get(pid)!.handlePeerDisconnected("peer-alpha");
    }

    const bravo = sess6.get("peer-bravo")!;
    const charlie = sess6.get("peer-charlie")!;
    const delta = sess6.get("peer-delta")!;
    const echo = sess6.get("peer-echo")!;
    const foxtrot = sess6.get("peer-foxtrot")!;

    // foxtrot requests reconnect at Turn 1
    const req1 = foxtrot.requestReconnect().outbound[0]!;
    // {charlie, delta, echo} send Turn 2 ACKs first -> 3/5 attestation with coordinatorPeerId = "peer-charlie"
    for (const [pid, peer] of [
      ["peer-charlie", charlie],
      ["peer-delta", delta],
      ["peer-echo", echo]
    ] as const) {
      const ack = peer.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      foxtrot.handleMessage(pid, ack);
    }
    expect(foxtrot.getMajorityAheadAttestation()?.coordinatorPeerId).toBe("peer-charlie");

    // bravo sends early Turn 2 SNAPSHOT_SYNC BEFORE bravo's Turn 2 ACK -> rejected because coordinatorPeerId is peer-charlie and alpha is connected locally
    const earlyBravoSnap = bravo
      .handleMessage("peer-foxtrot", req1)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(earlyBravoSnap).toBeDefined();
    expect(foxtrot.handleMessage("peer-bravo", earlyBravoSnap).violation?.code).toBe("INVALID_SNAPSHOT");

    // Now bravo's Turn 2 ACK arrives -> promotes coordinatorPeerId from "peer-charlie" to "peer-bravo" -> MUST re-emit RECONNECT_REQUEST!
    const bravoAck2 = bravo.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    const promoRes = foxtrot.handleMessage("peer-bravo", bravoAck2);
    expect(promoRes.violation).toBeUndefined();
    expect(foxtrot.getMajorityAheadAttestation()?.coordinatorPeerId).toBe("peer-bravo");
    const reEmittedReq = promoRes.outbound.find(
      (m): m is ReconnectRequestMessage => m.type === "RECONNECT_REQUEST"
    );
    expect(reEmittedReq).toBeDefined();

    // Feeding re-emitted RECONNECT_REQUEST to bravo now yields a SNAPSHOT_SYNC that foxtrot accepts!
    const retryBravoSnap = bravo
      .handleMessage("peer-foxtrot", reEmittedReq!)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    const adoptRes = foxtrot.handleMessage("peer-bravo", retryBravoSnap);
    expect(adoptRes.violation).toBeUndefined();
    expect(adoptRes.snapshotApplied).toBe(true);
    expect(foxtrot.getSnapshot().turn).toBe(2);

    // Part B: Same-turn different-slots majority coordinatorPeerId promotion also re-emits RECONNECT_REQUEST
    // On {bravo, charlie, delta, echo}, evict alpha to BOT on Turn 2 while foxtrot still has alpha HUMAN
    const evictVoters = [bravo, charlie, delta, echo];
    const votes = evictVoters.map((p) => ({
      from: p.getSnapshot().localPeerId,
      msg: p.voteBotTakeover("clan-alf").outbound[0]!
    }));
    for (const p of evictVoters) {
      const pid = p.getSnapshot().localPeerId;
      for (const v of votes) {
        if (v.from === pid) continue;
        p.handleMessage(v.from, v.msg);
      }
      expect(p.getSnapshot().slots[0]!.controller).toBe("BOT");
    }

    expect(foxtrot.requestReconnect().outbound[0]!.type).toBe("RECONNECT_REQUEST");
    for (const [pid, peer] of [
      ["peer-charlie", charlie],
      ["peer-delta", delta],
      ["peer-echo", echo]
    ] as const) {
      const ack = peer.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      foxtrot.handleMessage(pid, ack);
    }
    const bravoSameTurnAck = bravo
      .getCurrentTurnMessages()
      .find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    const sameTurnPromoRes = foxtrot.handleMessage("peer-bravo", bravoSameTurnAck);
    expect(sameTurnPromoRes.violation).toBeUndefined();
    expect(
      sameTurnPromoRes.outbound.some((m) => m.type === "RECONNECT_REQUEST")
    ).toBe(true);
  });

  it("Carbon Pass 23 MAJOR #3: recovers lagging !DESYNCED peer on split-vote diverged Turn >= 2 when honest majority is ahead at T' >= T + 1", () => {
    const { sessions } = make4PeerSessions(80234);
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // Turn 1: delta locally evicts bravo (2/3 votes from charlie + delta) and resolves Turn 1 -> 2 diverged!
    const aC1 = alpha.submitLocalTurn([{ type: "RECORD_DEED", factionId: "clan-alf", renownDelta: 5 }], deterministicNonce("peer-alpha", 1)).outbound[0]!;
    const bC1 = bravo.submitLocalTurn([{ type: "RECORD_DEED", factionId: "clan-bjorn", renownDelta: 5 }], deterministicNonce("peer-bravo", 1)).outbound[0]!;
    const cC1 = charlie.submitLocalTurn([{ type: "RECORD_DEED", factionId: "clan-cormac", renownDelta: 5 }], deterministicNonce("peer-charlie", 1)).outbound[0]!;
    const dC1 = delta.submitLocalTurn([{ type: "RECORD_DEED", factionId: "clan-dag", renownDelta: 5 }], deterministicNonce("peer-delta", 1)).outbound[0]!;

    // On delta: evict bravo (votes from delta + charlie), commit alpha & charlie, reveal alpha & charlie -> resolves Turn 1 -> 2 with bravo=BOT!
    delta.voteBotTakeover("clan-bjorn");
    delta.handleMessage("peer-charlie", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "VOTE_BOT_TAKEOVER",
      turn: 1,
      targetFactionId: "clan-bjorn",
      voterPeerId: "peer-charlie"
    });
    expect(delta.getSnapshot().slots[1]!.controller).toBe("BOT");
    delta.handleMessage("peer-alpha", aC1);
    delta.handleMessage("peer-charlie", cC1);
    delta.handleMessage("peer-alpha", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 1,
      peerId: "peer-alpha",
      factionId: "clan-alf",
      commands: [{ type: "RECORD_DEED", factionId: "clan-alf", renownDelta: 5 }],
      nonce: deterministicNonce("peer-alpha", 1)
    });
    delta.handleMessage("peer-charlie", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 1,
      peerId: "peer-charlie",
      factionId: "clan-cormac",
      commands: [{ type: "RECORD_DEED", factionId: "clan-cormac", renownDelta: 5 }],
      nonce: deterministicNonce("peer-charlie", 1)
    });
    expect(delta.getSnapshot().turn).toBe(2);
    expect(delta.getSnapshot().phase).toBe("PLANNING");

    // Meanwhile honest majority {alpha, bravo, charlie} evict lagging delta (or all resolve Turn 1->2 with bravo=HUMAN) and advance to Turn 3!
    const honest3 = [alpha, bravo, charlie];
    const commitsT1 = [
      { from: "peer-alpha", msg: aC1 },
      { from: "peer-bravo", msg: bC1 },
      { from: "peer-charlie", msg: cC1 },
      { from: "peer-delta", msg: dC1 }
    ];
    const revealsT1: Array<{ from: PeerId; msg: P2PWireMessage }> = [
      {
        from: "peer-delta",
        msg: {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "TURN_REVEAL",
          turn: 1,
          peerId: "peer-delta",
          factionId: "clan-dag",
          commands: [{ type: "RECORD_DEED", factionId: "clan-dag", renownDelta: 5 }],
          nonce: deterministicNonce("peer-delta", 1)
        }
      }
    ];
    for (const p of honest3) {
      const pid = p.getSnapshot().localPeerId;
      for (const c of commitsT1) {
        if (c.from === pid) continue;
        const r = p.handleMessage(c.from, c.msg);
        for (const out of r.outbound) {
          if (out.type === "TURN_REVEAL") revealsT1.push({ from: pid, msg: out });
        }
      }
    }
    for (const p of honest3) {
      const pid = p.getSnapshot().localPeerId;
      for (const rev of revealsT1) {
        if (rev.from === pid) continue;
        p.handleMessage(rev.from, rev.msg);
      }
      expect(p.getSnapshot().turn).toBe(2);
    }

    // Advance honest3 from Turn 2 -> Turn 3 (evicting lagging delta on Turn 2 so honest3 advance without delta)
    const evictDeltaVotes = honest3.map((p) => ({
      from: p.getSnapshot().localPeerId,
      msg: p.voteBotTakeover("clan-dag").outbound[0]!
    }));
    for (const p of honest3) {
      const pid = p.getSnapshot().localPeerId;
      for (const v of evictDeltaVotes) {
        if (v.from === pid) continue;
        p.handleMessage(v.from, v.msg);
      }
    }
    const commitsT2 = honest3.map((p) => ({
      from: p.getSnapshot().localPeerId,
      msg: p.submitLocalTurn([], deterministicNonce(p.getSnapshot().localPeerId, 2)).outbound[0]!
    }));
    const revealsT2: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const p of honest3) {
      const pid = p.getSnapshot().localPeerId;
      for (const c of commitsT2) {
        if (c.from === pid) continue;
        const r = p.handleMessage(c.from, c.msg);
        for (const out of r.outbound) {
          if (out.type === "TURN_REVEAL") revealsT2.push({ from: pid, msg: out });
        }
      }
    }
    for (const p of honest3) {
      const pid = p.getSnapshot().localPeerId;
      for (const rev of revealsT2) {
        if (rev.from === pid) continue;
        p.handleMessage(rev.from, rev.msg);
      }
      expect(p.getSnapshot().turn).toBe(3);
    }

    // Confirm Turn 2 chains actually diverged!
    const divergedC2 = delta.getSnapshot().turnHashChain[1]!.chainHash;
    const honestC2 = alpha.getSnapshot().turnHashChain[1]!.chainHash;
    expect(divergedC2).not.toBe(honestC2);

    // Subtest 1: handleReconnectRequest on honest peer at Turn 3 with diverged lastTurn=2 MUST return INVALID_SNAPSHOT,
    // MUST NOT send SNAPSHOT_SYNC, AND MUST emit a single historical STATE_HASH_ACK for Turn 2!
    const divergedReq: ReconnectRequestMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "RECONNECT_REQUEST",
      peerId: "peer-delta",
      factionId: "clan-dag",
      lastTurn: 2,
      lastChainHash: divergedC2
    };
    const alphaRejectRes = alpha.handleMessage("peer-delta", divergedReq);
    expect(alphaRejectRes.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(alphaRejectRes.outbound.some((m) => m.type === "SNAPSHOT_SYNC")).toBe(false);
    const histAck = alphaRejectRes.outbound.find(
      (m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK"
    );
    expect(histAck).toBeDefined();
    expect(histAck!.turn).toBe(2);
    expect(histAck!.stateHash).toBe(alpha.getSnapshot().turnHashChain[1]!.stateHash);
    expect(histAck!.chainHash).toBe(honestC2);

    // Subtest 1b (Carbon Pass 24 NECESSARY #1 & MINOR #1): deliver historical Turn 2 ACKs to a diverged Turn 3 peer
    // with awaitingReconnectSync=true -> 1st divergent historical ACK enters DESYNCED while keeping awaitingReconnectSync=true,
    // and 2nd divergent historical ACK auto-emits genesis RECONNECT_REQUEST(lastTurn=1)!
    const charlieRejectRes = charlie.handleMessage("peer-delta", divergedReq);
    const charlieHistAck = charlieRejectRes.outbound.find(
      (m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK"
    )!;
    expect(charlieHistAck).toBeDefined();

    // Advance a Turn 3 diverged clone of delta (with alpha & charlie active HUMAN, bravo BOT) so Turn 2 ACKs are historical (2 < 3)
    const hexMapRef = HexMap.fromDefinition(TWIN_FJORDS_MAP);
    const divT2State = delta.getSnapshot().state;
    const divT2Res = applyTurnBatch(
      divT2State,
      { turn: 2, commands: [] },
      hexMapRef,
      { skipInvalidCommands: true }
    );
    const divT3Entry = appendTurnHashChainEntry(
      delta.getSnapshot().turnHashChain,
      divT2Res.state,
      computeCommitsRootHash([]),
      divT2Res.stateHash
    );
    const divergedEcho = new P2PTurnSyncSession({
      roomId: ROOM_ID,
      localPeerId: "peer-delta",
      mapDefinition: TWIN_FJORDS_MAP,
      hexMap: hexMapRef,
      slots: delta.getSnapshot().slots,
      initialState: divT2Res.state,
      turnHashChain: [...delta.getSnapshot().turnHashChain, divT3Entry]
    });
    divergedEcho.requestReconnect();
    const echoDesync1 = divergedEcho.handleMessage("peer-alpha", histAck!);
    expect(echoDesync1.violation?.code).toBe("DESYNC_DETECTED");
    expect(divergedEcho.getSnapshot().phase).toBe("DESYNCED");
    const echoDesync2 = divergedEcho.handleMessage("peer-charlie", charlieHistAck);
    expect(echoDesync2.violation).toBeUndefined();
    const autoGenesisReq = echoDesync2.outbound.find(
      (m): m is ReconnectRequestMessage => m.type === "RECONNECT_REQUEST"
    );
    expect(autoGenesisReq).toBeDefined();
    expect(autoGenesisReq!.lastTurn).toBe(1);
    expect(autoGenesisReq!.lastChainHash).toBe(divergedEcho.getSnapshot().turnHashChain[0]!.chainHash);

    // Subtest 2: requestReconnect() on delta (prevTurnEvictedPeers.size > 0) MUST anchor at genesis (lastTurn = 1)!
    const deltaReq = delta.requestReconnect().outbound[0] as ReconnectRequestMessage;
    expect(deltaReq.type).toBe("RECONNECT_REQUEST");
    expect(deltaReq.lastTurn).toBe(1);
    expect(deltaReq.lastChainHash).toBe(delta.getSnapshot().turnHashChain[0]!.chainHash);

    // Deliver honest Turn 3 ACKs to delta -> majority ahead attestation at Turn 3
    for (const p of honest3) {
      const ack3 = p.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      delta.handleMessage(p.getSnapshot().localPeerId, ack3);
    }
    expect(delta.getMajorityAheadAttestation()?.turn).toBe(3);

    // Subtest 3: Direct SNAPSHOT_SYNC(3) to !DESYNCED delta (with prevTurnEvictedPeers > 0 & Turn 3 highestMajority) MUST succeed!
    const snap3 = alpha
      .handleMessage("peer-delta", deltaReq)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(snap3).toBeDefined();
    const adopt3 = delta.handleMessage("peer-alpha", snap3);
    expect(adopt3.violation).toBeUndefined();
    expect(adopt3.snapshotApplied).toBe(true);
    expect(delta.getSnapshot().turn).toBe(3);
    expect(delta.getSnapshot().stateHash).toBe(alpha.getSnapshot().stateHash);
    expect(delta.getSnapshot().slots[1]!.controller).toBe("HUMAN");
  });

  it("Carbon Pass 23 MINOR #1: gates handleVoteBotTakeover reveal rescue and buildSnapshotSyncMessage pendingReveals on allHumanSlotsCommitted()", () => {
    const { sessions } = make4PeerSessions(80235);
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // Only alpha and bravo commit; alpha & bravo send early verified TURN_REVEALs while charlie & delta have NOT committed (PLANNING)
    const alphaNonce = deterministicNonce("peer-alpha", 1);
    const bravoNonce = deterministicNonce("peer-bravo", 1);
    const alphaCommit = alpha.submitLocalTurn([], alphaNonce).outbound[0] as TurnCommitMessage;
    const bravoCommit = bravo.submitLocalTurn([], bravoNonce).outbound[0] as TurnCommitMessage;
    const alphaReveal: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 1,
      peerId: "peer-alpha",
      factionId: "clan-alf",
      commands: [],
      nonce: alphaNonce
    };
    const bravoReveal: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 1,
      peerId: "peer-bravo",
      factionId: "clan-bjorn",
      commands: [],
      nonce: bravoNonce
    };

    // bravo holds alpha's verified reveal in PLANNING; alpha (coordinator) holds bravo's verified reveal in PLANNING
    expect(bravo.handleMessage("peer-alpha", alphaCommit).violation).toBeUndefined();
    expect(bravo.handleMessage("peer-alpha", alphaReveal).violation).toBeUndefined();
    expect(bravo.getSnapshot().phase).toBe("PLANNING");

    expect(alpha.handleMessage("peer-bravo", bravoCommit).violation).toBeUndefined();
    expect(alpha.handleMessage("peer-bravo", bravoReveal).violation).toBeUndefined();
    expect(alpha.getSnapshot().phase).toBe("PLANNING");

    // 1. Sub-quorum VOTE_BOT_TAKEOVER targeting alpha on bravo during PLANNING MUST NOT leak alpha's verified reveal!
    const voteInPlanning = bravo.handleMessage("peer-charlie", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "VOTE_BOT_TAKEOVER",
      turn: 1,
      targetFactionId: "clan-alf",
      voterPeerId: "peer-charlie"
    });
    expect(voteInPlanning.violation).toBeUndefined();
    expect(voteInPlanning.outbound.some((m) => m.type === "TURN_REVEAL")).toBe(false);

    // 2. buildSnapshotSyncMessage on alpha during PLANNING MUST NOT include bravo's verified reveal in pendingReveals!
    const reqPlanning = delta.requestReconnect().outbound[0]!;
    const snapPlanning = alpha
      .handleMessage("peer-delta", reqPlanning)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(snapPlanning).toBeDefined();
    expect(snapPlanning.pendingReveals ?? []).toEqual([]);

    // 3. Once charlie and delta commit (allHumanSlotsCommitted() === true -> REVEALING), BOTH reveal rescue and snapshot pendingReveals work!
    const charlieCommit = charlie.submitLocalTurn([], deterministicNonce("peer-charlie", 1)).outbound[0]!;
    const deltaCommit = delta.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0]!;
    bravo.handleMessage("peer-charlie", charlieCommit);
    bravo.handleMessage("peer-delta", deltaCommit);
    expect(bravo.getSnapshot().phase).toBe("REVEALING");

    const voteInRevealing = bravo.handleMessage("peer-charlie", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "VOTE_BOT_TAKEOVER",
      turn: 1,
      targetFactionId: "clan-alf",
      voterPeerId: "peer-charlie"
    });
    expect(
      voteInRevealing.outbound.some((m) => m.type === "TURN_REVEAL" && m.factionId === "clan-alf")
    ).toBe(true);

    alpha.handleMessage("peer-charlie", charlieCommit);
    alpha.handleMessage("peer-delta", deltaCommit);
    expect(alpha.getSnapshot().phase).toBe("REVEALING");
    const snapRevealing = alpha
      .handleMessage("peer-delta", reqPlanning)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(snapRevealing.pendingReveals?.some((r) => r.factionId === "clan-bjorn")).toBe(true);
  });

  it("Carbon Pass 24 MAJOR #1 (Repro A & Repro B): honest-majority liveness in N=3 (f=1) & N=5 (f=2) via cryptographic T->T+1 snapshot verification and offline-evicted BOT denominator exclusion", () => {
    // Repro A: N=3 (alpha, bravo, charlie where charlie is Byzantine).
    // Charlie poisons bravo into DESYNCED at Turn 1 after all commits, while alpha resolves Turn 1 -> Turn 2
    // and bravo receives all verified Turn 1 reveals -> bravo cryptographically verifies & accepts alpha's SNAPSHOT_SYNC(2).
    {
      const slots3 = make4PeerSlots().slice(0, 3);
      const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
      const initialState = createInitialState(
        {
          seed: 80241,
          mapId: TWIN_FJORDS_MAP.id,
          factions: slots3.map((s) => ({ id: s.factionId, name: s.factionName, isHuman: true }))
        },
        hexMap
      );
      const sessions3 = new Map<PeerId, P2PTurnSyncSession>();
      for (const s of slots3) {
        sessions3.set(
          s.peerId!,
          new P2PTurnSyncSession({
            roomId: ROOM_ID,
            localPeerId: s.peerId!,
            mapDefinition: TWIN_FJORDS_MAP,
            hexMap,
            slots: slots3,
            initialState
          })
        );
      }
      const alpha = sessions3.get("peer-alpha")!;
      const bravo = sessions3.get("peer-bravo")!;
      const charlie = sessions3.get("peer-charlie")!;

      const aCommit = alpha.submitLocalTurn([], deterministicNonce("peer-alpha", 1)).outbound[0]!;
      const bCommit = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0]!;
      const cCommit = charlie.submitLocalTurn([], deterministicNonce("peer-charlie", 1)).outbound[0]!;

      // Exchange all commits so alpha & bravo enter REVEALING and emit their reveals
      const aRevOut = alpha.handleMessage("peer-bravo", bCommit).outbound.concat(
        alpha.handleMessage("peer-charlie", cCommit).outbound
      );
      const aReveal = aRevOut.find((m): m is TurnRevealMessage => m.type === "TURN_REVEAL")!;
      const bRevOut = bravo.handleMessage("peer-alpha", aCommit).outbound.concat(
        bravo.handleMessage("peer-charlie", cCommit).outbound
      );
      const bReveal = bRevOut.find((m): m is TurnRevealMessage => m.type === "TURN_REVEAL")!;
      const cRevOut = charlie.handleMessage("peer-alpha", aCommit).outbound.concat(
        charlie.handleMessage("peer-bravo", bCommit).outbound
      );
      const cReveal = cRevOut.find((m): m is TurnRevealMessage => m.type === "TURN_REVEAL")!;

      // Byzantine charlie sends a single bogus Turn 1 ACK to bravo -> freezes bravo in DESYNCED at Turn 1!
      const poisonRes = bravo.handleMessage("peer-charlie", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 1,
        peerId: "peer-charlie",
        stateHash: "f".repeat(64),
        chainHash: "e".repeat(64),
        slotsHash: computeSlotsHash(slots3)
      });
      expect(poisonRes.violation?.code).toBe("DESYNC_DETECTED");
      expect(bravo.getSnapshot().phase).toBe("DESYNCED");

      // Alpha receives bravo & charlie reveals -> resolves Turn 1 -> Turn 2
      alpha.handleMessage("peer-bravo", bReveal);
      alpha.handleMessage("peer-charlie", cReveal);
      expect(alpha.getSnapshot().turn).toBe(2);

      // Bravo also receives alpha & charlie's verified Turn 1 reveals (stored while DESYNCED)
      expect(bravo.handleMessage("peer-alpha", aReveal).violation).toBeUndefined();
      expect(bravo.handleMessage("peer-charlie", cReveal).violation).toBeUndefined();
      expect(bravo.getSnapshot().turn).toBe(1);
      expect(bravo.getSnapshot().phase).toBe("DESYNCED");

      const req = bravo.requestReconnect().outbound[0]!;
      const alphaSnap2 = alpha
        .handleMessage("peer-bravo", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      expect(alphaSnap2).toBeDefined();

      // Negative check: forged Turn 2 snapshot with altered slots (different slotsHash) MUST still be rejected!
      const forgedSlotsSnap: SnapshotSyncMessage = {
        ...alphaSnap2,
        slots: alphaSnap2.slots.map((s) =>
          s.factionId === "clan-cormac"
            ? {
                ...s,
                controller: "BOT",
                peerId: null,
                connectionState: "DISCONNECTED",
                botPersonality: BOT_PERSONALITIES[s.slot % BOT_PERSONALITIES.length]!
              }
            : s
        )
      };
      expect(bravo.handleMessage("peer-alpha", forgedSlotsSnap).violation?.code).toBe(
        "INVALID_SNAPSHOT"
      );

      // Genuine alpha Turn 2 snapshot MUST be cryptographically verified & ACCEPTED despite DESYNCED & no majority ACK!
      const res = bravo.handleMessage("peer-alpha", alphaSnap2);
      expect(res.violation).toBeUndefined();
      expect(res.snapshotApplied).toBe(true);
      expect(bravo.getSnapshot().turn).toBe(2);
      expect(bravo.getSnapshot().phase).toBe("PLANNING");
      expect(bravo.getSnapshot().stateHash).toBe(alpha.getSnapshot().stateHash);
    }

    // Repro B1 (N=3, 0 Byzantine peers): charlie disconnects & is evicted to BOT on Turn 1 (0 ACKs from charlie);
    // alpha advances to Turn 2, bravo lags at Turn 1 (!DESYNCED) -> bravo accepts alpha's SNAPSHOT_SYNC(2).
    {
      const slots3 = make4PeerSlots().slice(0, 3);
      const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
      const initialState = createInitialState(
        {
          seed: 80242,
          mapId: TWIN_FJORDS_MAP.id,
          factions: slots3.map((s) => ({ id: s.factionId, name: s.factionName, isHuman: true }))
        },
        hexMap
      );
      const alpha = new P2PTurnSyncSession({
        roomId: ROOM_ID,
        localPeerId: "peer-alpha",
        mapDefinition: TWIN_FJORDS_MAP,
        hexMap,
        slots: slots3,
        initialState
      });
      const bravo = new P2PTurnSyncSession({
        roomId: ROOM_ID,
        localPeerId: "peer-bravo",
        mapDefinition: TWIN_FJORDS_MAP,
        hexMap,
        slots: slots3,
        initialState
      });

      // Charlie disconnects from alpha & bravo, then alpha & bravo evict charlie to BOT on Turn 1
      alpha.handlePeerDisconnected("peer-charlie");
      bravo.handlePeerDisconnected("peer-charlie");
      const aV = alpha.voteBotTakeover("clan-cormac").outbound[0]!;
      const bV = bravo.voteBotTakeover("clan-cormac").outbound[0]!;
      alpha.handleMessage("peer-bravo", bV);
      bravo.handleMessage("peer-alpha", aV);
      expect(bravo.getSnapshot().slots[2]!.controller).toBe("BOT");

      // Alpha resolves Turn 1 -> Turn 2 while bravo lags at Turn 1 (missing alpha's reveal)
      const aC = alpha.submitLocalTurn([], deterministicNonce("peer-alpha", 1)).outbound[0]!;
      const bC = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0]!;
      const bRev = bravo
        .handleMessage("peer-alpha", aC)
        .outbound.find((m): m is TurnRevealMessage => m.type === "TURN_REVEAL")!;
      alpha.handleMessage("peer-bravo", bC);
      alpha.handleMessage("peer-bravo", bRev);
      expect(alpha.getSnapshot().turn).toBe(2);
      expect(bravo.getSnapshot().turn).toBe(1);
      expect(bravo.getSnapshot().phase).not.toBe("DESYNCED");

      const req = bravo.requestReconnect().outbound[0]!;
      const alphaReply = alpha.handleMessage("peer-bravo", req);
      const snap2 = alphaReply.outbound.find(
        (m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC"
      )!;
      expect(snap2).toBeDefined();
      // Pass 25 MAJOR #1: unattested snap2 alone (without rA) MUST be rejected, while delivering alpha's full reply
      // (including lastResolvedTurnReveals) advances bravo to Turn 2 via cryptographic reveal verification!
      expect(bravo.handleMessage("peer-alpha", snap2).violation?.code).toBe("INVALID_SNAPSHOT");
      for (const m of alphaReply.outbound) {
        expect(bravo.handleMessage("peer-alpha", m).violation).toBeUndefined();
      }
      expect(bravo.getSnapshot().turn).toBe(2);
      expect(bravo.getSnapshot().stateHash).toBe(alpha.getSnapshot().stateHash);
    }

    // Repro B2 (N=5, 0 Byzantine peers): delta & echo disconnect & are evicted to BOT on Turn 1 (0 ACKs from delta/echo);
    // {alpha, bravo} advance to Turn 2 while charlie lags at Turn 1 (!DESYNCED) -> {alpha, bravo} form 2/2 strict majority -> charlie accepts SNAPSHOT_SYNC(2).
    {
      const slots5: PeerSlot[] = [
        ...make4PeerSlots(),
        {
          slot: 4,
          factionId: "clan-erik",
          factionName: "Clan Erik",
          controller: "HUMAN",
          peerId: "peer-echo",
          originalPeerId: "peer-echo",
          connectionState: "CONNECTED",
          botPersonality: null
        }
      ];
      const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
      const initialState = createInitialState(
        {
          seed: 80243,
          mapId: TWIN_FJORDS_MAP.id,
          factions: slots5.map((s) => ({ id: s.factionId, name: s.factionName, isHuman: true }))
        },
        hexMap
      );
      const make5 = (pid: PeerId) =>
        new P2PTurnSyncSession({
          roomId: ROOM_ID,
          localPeerId: pid,
          mapDefinition: TWIN_FJORDS_MAP,
          hexMap,
          slots: slots5,
          initialState
        });
      const alpha = make5("peer-alpha");
      const bravo = make5("peer-bravo");
      const charlie = make5("peer-charlie");
      const trio = [alpha, bravo, charlie];

      // Disconnect delta & echo, then trio evicts BOTH delta and echo on Turn 1
      for (const p of trio) {
        p.handlePeerDisconnected("peer-delta");
        p.handlePeerDisconnected("peer-echo");
      }
      for (const target of ["clan-dag", "clan-erik"] as const) {
        const votes = trio.map((p) => ({
          from: p.getSnapshot().localPeerId,
          msg: p.voteBotTakeover(target).outbound[0]!
        }));
        for (const p of trio) {
          for (const v of votes) {
            if (v.from === p.getSnapshot().localPeerId) continue;
            p.handleMessage(v.from, v.msg);
          }
        }
      }
      expect(charlie.getSnapshot().slots[3]!.controller).toBe("BOT");
      expect(charlie.getSnapshot().slots[4]!.controller).toBe("BOT");

      // Alpha & bravo resolve Turn 1 -> Turn 2 while charlie lags at Turn 1
      const cC = charlie.submitLocalTurn([], deterministicNonce("peer-charlie", 1)).outbound[0]!;
      const aC = alpha.submitLocalTurn([], deterministicNonce("peer-alpha", 1)).outbound[0]!;
      const bC = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0]!;
      const cRev = charlie
        .handleMessage("peer-alpha", aC)
        .outbound.concat(charlie.handleMessage("peer-bravo", bC).outbound)
        .find((m): m is TurnRevealMessage => m.type === "TURN_REVEAL")!;
      const aRev = alpha
        .handleMessage("peer-bravo", bC)
        .outbound.concat(alpha.handleMessage("peer-charlie", cC).outbound)
        .find((m): m is TurnRevealMessage => m.type === "TURN_REVEAL")!;
      const bRev = bravo
        .handleMessage("peer-alpha", aC)
        .outbound.concat(bravo.handleMessage("peer-charlie", cC).outbound)
        .find((m): m is TurnRevealMessage => m.type === "TURN_REVEAL")!;
      alpha.handleMessage("peer-bravo", bRev);
      alpha.handleMessage("peer-charlie", cRev);
      bravo.handleMessage("peer-alpha", aRev);
      bravo.handleMessage("peer-charlie", cRev);
      expect(alpha.getSnapshot().turn).toBe(2);
      expect(bravo.getSnapshot().turn).toBe(2);
      expect(charlie.getSnapshot().turn).toBe(1);

      const aAck2 = alpha.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      const bAck2 = bravo.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      charlie.handleMessage("peer-alpha", aAck2);
      charlie.handleMessage("peer-bravo", bAck2);
      // Pass 25 MAJOR #1: unconfirmed Turn 1 evicted BOTs stay in BFT denominator (2/4 < 3 -> no majority),
      // and charlie instead advances Turn 1 -> Turn 2 via alpha's lastResolvedTurnReveals on RECONNECT_REQUEST(1)!
      expect(charlie.getMajorityAheadAttestation()).toBeNull();

      const req = charlie.requestReconnect().outbound[0]!;
      const alphaReply = alpha.handleMessage("peer-charlie", req);
      for (const m of alphaReply.outbound) {
        expect(charlie.handleMessage("peer-alpha", m).violation).toBeUndefined();
      }
      expect(charlie.getSnapshot().turn).toBe(2);
      expect(charlie.getSnapshot().stateHash).toBe(alpha.getSnapshot().stateHash);
    }
  });

  it("Carbon Pass 24 MAJOR #2 (engine): locks first-seen (stateHash, chainHash) per (peerId, turn) in recordAheadAck and deduplicates/caps RECONNECT_REQUEST emissions on oscillating slotsHash", () => {
    const { sessions } = make4PeerSessions(80244);
    const delta = sessions.get("peer-delta")!;

    const honestState = "a".repeat(64);
    const honestChain = "b".repeat(64);
    const honestSlots = "c".repeat(64);
    const bogusState = "1".repeat(64);
    const bogusChain = "2".repeat(64);

    // 1. {bravo, charlie} form Turn 2 majority (coordinator = peer-bravo)
    delta.handleMessage("peer-bravo", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-bravo",
      stateHash: honestState,
      chainHash: honestChain,
      slotsHash: honestSlots
    });
    delta.handleMessage("peer-charlie", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-charlie",
      stateHash: honestState,
      chainHash: honestChain,
      slotsHash: honestSlots
    });
    expect(delta.getMajorityAheadAttestation()?.coordinatorPeerId).toBe("peer-bravo");

    // Arm awaitingReconnectSync (emits initial RECONNECT_REQUEST for coord=peer-bravo)
    expect(delta.requestReconnect().outbound[0]?.type).toBe("RECONNECT_REQUEST");

    // 2. Byzantine alpha sends matching Turn 2 ACK -> promotes coordinator to peer-alpha (1 RECONNECT_REQUEST emitted)
    const r1 = delta.handleMessage("peer-alpha", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-alpha",
      stateHash: honestState,
      chainHash: honestChain,
      slotsHash: honestSlots
    });
    expect(delta.getMajorityAheadAttestation()?.coordinatorPeerId).toBe("peer-alpha");
    expect(r1.outbound.filter((m) => m.type === "RECONNECT_REQUEST").length).toBe(1);

    // 3. Pass 25 MAJOR #3 removes permanent first-seen lock, so Byzantine alpha sending bogus (stateHash, chainHash)
    //    drops out of {bravo, charlie} majority (coord flips back to peer-bravo, already in emittedReconnectMajKeys -> 0 RECONNECT_REQUESTs!)
    const r2 = delta.handleMessage("peer-alpha", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-alpha",
      stateHash: bogusState,
      chainHash: bogusChain,
      slotsHash: honestSlots
    });
    expect(delta.getMajorityAheadAttestation()?.coordinatorPeerId).toBe("peer-bravo");
    expect(r2.outbound.filter((m) => m.type === "RECONNECT_REQUEST").length).toBe(0);

    // 4. Even if Byzantine alpha oscillates slotsHash with SAME (stateHash, chainHash) (flipping coord alpha <-> bravo),
    //    emittedReconnectMajKeys prevents re-emitting RECONNECT_REQUEST for already-seen keys!
    const r3 = delta.handleMessage("peer-alpha", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-alpha",
      stateHash: honestState,
      chainHash: honestChain,
      slotsHash: "d".repeat(64)
    });
    expect(delta.getMajorityAheadAttestation()?.coordinatorPeerId).toBe("peer-bravo");
    expect(r3.outbound.filter((m) => m.type === "RECONNECT_REQUEST").length).toBe(0);

    const r4 = delta.handleMessage("peer-alpha", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-alpha",
      stateHash: honestState,
      chainHash: honestChain,
      slotsHash: honestSlots
    });
    expect(delta.getMajorityAheadAttestation()?.coordinatorPeerId).toBe("peer-alpha");
    expect(r4.outbound.filter((m) => m.type === "RECONNECT_REQUEST").length).toBe(0);
  });

  it("Carbon Pass 24 MAJOR #3: accepts exact majority-attested ahead-turn SNAPSHOT_SYNC from attesting partition coordinator even when lowest-ID Byzantine attestor stays CONNECTED locally, while preserving local connectionState", () => {
    const slots5: PeerSlot[] = [
      ...make4PeerSlots(),
      {
        slot: 4,
        factionId: "clan-erik",
        factionName: "Clan Erik",
        controller: "HUMAN",
        peerId: "peer-echo",
        originalPeerId: "peer-echo",
        connectionState: "CONNECTED",
        botPersonality: null
      }
    ];
    const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
    const initialState = createInitialState(
      {
        seed: 80245,
        mapId: TWIN_FJORDS_MAP.id,
        factions: slots5.map((s) => ({ id: s.factionId, name: s.factionName, isHuman: true }))
      },
      hexMap
    );
    const sessions5 = new Map<PeerId, P2PTurnSyncSession>();
    for (const s of slots5) {
      sessions5.set(
        s.peerId!,
        new P2PTurnSyncSession({
          roomId: ROOM_ID,
          localPeerId: s.peerId!,
          mapDefinition: TWIN_FJORDS_MAP,
          hexMap,
          slots: slots5,
          initialState
        })
      );
    }
    const alpha = sessions5.get("peer-alpha")!;
    const bravo = sessions5.get("peer-bravo")!;
    const charlie = sessions5.get("peer-charlie")!;
    const delta = sessions5.get("peer-delta")!;
    const echo = sessions5.get("peer-echo")!;

    // Advance {alpha, bravo, charlie, echo} to Turn 2 while delta stays at Turn 1
    const dNonce = deterministicNonce("peer-delta", 1);
    const dCommit = delta.submitLocalTurn([], dNonce).outbound[0]!;
    const dReveal: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 1,
      peerId: "peer-delta",
      factionId: "clan-dag",
      commands: [],
      nonce: dNonce
    };
    const q: Array<{ from: PeerId; msg: P2PWireMessage }> = [
      { from: "peer-delta", msg: dCommit },
      { from: "peer-delta", msg: dReveal }
    ];
    for (const pid of ["peer-alpha", "peer-bravo", "peer-charlie", "peer-echo"] as const) {
      for (const m of sessions5.get(pid)!.submitLocalTurn([], deterministicNonce(pid, 1)).outbound) {
        q.push({ from: pid, msg: m });
      }
    }
    pumpMesh(sessions5, new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie", "peer-echo"]), q);
    expect(bravo.getSnapshot().turn).toBe(2);
    expect(delta.getSnapshot().turn).toBe(1);

    // Asymmetric WebRTC partition: Byzantine alpha disconnects from {bravo, charlie} while staying CONNECTED to delta
    // and sending 1 matching Turn 2 ACK to pin turnMajority.coordinatorPeerId = "peer-alpha", then ignores RECONNECT_REQUEST!
    bravo.handlePeerDisconnected("peer-alpha");
    charlie.handlePeerDisconnected("peer-alpha");

    const aAck2 = alpha.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    const bAck2 = bravo.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    const cAck2 = charlie.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    delta.handleMessage("peer-alpha", aAck2);
    delta.handleMessage("peer-bravo", bAck2);
    delta.handleMessage("peer-charlie", cAck2);
    expect(delta.getMajorityAheadAttestation()?.coordinatorPeerId).toBe("peer-alpha");

    const req = delta.requestReconnect().outbound[0]!;

    // Negative check: non-attesting peer-echo forging lower peers as DISCONNECTED MUST still be rejected!
    echo.handlePeerDisconnected("peer-alpha");
    echo.handlePeerDisconnected("peer-bravo");
    echo.handlePeerDisconnected("peer-charlie");
    const echoSnap2 = echo
      .handleMessage("peer-delta", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(echoSnap2).toBeDefined();
    expect(delta.handleMessage("peer-echo", echoSnap2).violation?.code).toBe("INVALID_SNAPSHOT");

    // Honest attesting partition coordinator bravo sends exact majority-attested Turn 2 SNAPSHOT_SYNC -> ACCEPTED!
    const bravoSnap2 = bravo
      .handleMessage("peer-delta", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(bravoSnap2).toBeDefined();
    const res = delta.handleMessage("peer-bravo", bravoSnap2);
    expect(res.violation).toBeUndefined();
    expect(res.snapshotApplied).toBe(true);
    expect(delta.getSnapshot().turn).toBe(2);
    expect(delta.getSnapshot().stateHash).toBe(bravo.getSnapshot().stateHash);
    // Local connectionState ("CONNECTED") for alpha MUST be preserved so bravo cannot hijack coordinatorPeerId!
    expect(delta.getSnapshot().slots.find((s) => s.peerId === "peer-alpha")?.connectionState).toBe(
      "CONNECTED"
    );
    expect(delta.getSnapshot().coordinatorPeerId).toBe("peer-alpha");
  });

  it("Carbon Pass 24 MAJOR #4: prevents cascading same-turn tryApplyBotTakeover quorum shrinkage in N=5 (f=2) while allowing 3/4 honest peers to evict 2 offline peers", () => {
    const slots5: PeerSlot[] = [
      ...make4PeerSlots(),
      {
        slot: 4,
        factionId: "clan-erik",
        factionName: "Clan Erik",
        controller: "HUMAN",
        peerId: "peer-echo",
        originalPeerId: "peer-echo",
        connectionState: "CONNECTED",
        botPersonality: null
      }
    ];
    const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
    const initialState = createInitialState(
      {
        seed: 80246,
        mapId: TWIN_FJORDS_MAP.id,
        factions: slots5.map((s) => ({ id: s.factionId, name: s.factionName, isHuman: true }))
      },
      hexMap
    );

    // Part A: After {bravo, charlie, delta} evict alpha (3/4), 2 Byzantine peers {charlie, delta} MUST NOT evict honest bravo on the same turn!
    const echo = new P2PTurnSyncSession({
      roomId: ROOM_ID,
      localPeerId: "peer-echo",
      mapDefinition: TWIN_FJORDS_MAP,
      hexMap,
      slots: slots5,
      initialState
    });
    for (const voter of ["peer-bravo", "peer-charlie", "peer-delta"] as const) {
      expect(
        echo.handleMessage(voter, {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "VOTE_BOT_TAKEOVER",
          turn: 1,
          targetFactionId: "clan-alf",
          voterPeerId: voter
        }).violation
      ).toBeUndefined();
    }
    expect(echo.getSnapshot().slots[0]!.controller).toBe("BOT");

    // Now 2 Byzantine peers {charlie, delta} vote to evict honest bravo on Turn 1 -> MUST NOT evict (2 <= 4/2)!
    for (const voter of ["peer-charlie", "peer-delta"] as const) {
      expect(
        echo.handleMessage(voter, {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "VOTE_BOT_TAKEOVER",
          turn: 1,
          targetFactionId: "clan-bjorn",
          voterPeerId: voter
        }).violation
      ).toBeUndefined();
    }
    expect(echo.getSnapshot().slots[1]!.controller).toBe("HUMAN");

    // Part B: 3 honest peers {alpha, bravo, charlie} CAN evict BOTH offline delta AND echo on the same Turn 1 (3 > 4/2)!
    const alpha = new P2PTurnSyncSession({
      roomId: ROOM_ID,
      localPeerId: "peer-alpha",
      mapDefinition: TWIN_FJORDS_MAP,
      hexMap,
      slots: slots5,
      initialState
    });
    for (const target of ["clan-dag", "clan-erik"] as const) {
      expect(alpha.voteBotTakeover(target).violation).toBeUndefined();
      for (const voter of ["peer-bravo", "peer-charlie"] as const) {
        expect(
          alpha.handleMessage(voter, {
            protocolVersion: MP_PROTOCOL_VERSION,
            roomId: ROOM_ID,
            type: "VOTE_BOT_TAKEOVER",
            turn: 1,
            targetFactionId: target,
            voterPeerId: voter
          }).violation
        ).toBeUndefined();
      }
    }
    expect(alpha.getSnapshot().slots[3]!.controller).toBe("BOT");
    expect(alpha.getSnapshot().slots[4]!.controller).toBe("BOT");
  });

  it("Carbon Pass 24 NECESSARY #2: accepts same-turn SNAPSHOT_SYNC evicting local peer to BOT when backed by strict-majority attestation, while still rejecting unattested same-turn local eviction", () => {
    const { sessions } = make4PeerSessions(80247);
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;

    // Honest {alpha, bravo, charlie} evict delta to BOT on Turn 1
    const aV = alpha.voteBotTakeover("clan-dag").outbound[0]!;
    const bV = bravo.voteBotTakeover("clan-dag").outbound[0]!;
    const cV = charlie.voteBotTakeover("clan-dag").outbound[0]!;
    alpha.handleMessage("peer-bravo", bV);
    const aAck1 = alpha
      .handleMessage("peer-charlie", cV)
      .outbound.find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK") ??
      alpha.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    bravo.handleMessage("peer-alpha", aV);
    const bAck1 = bravo
      .handleMessage("peer-charlie", cV)
      .outbound.find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK") ??
      bravo.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    charlie.handleMessage("peer-alpha", aV);
    charlie.handleMessage("peer-bravo", bV);
    expect(alpha.getSnapshot().slots[3]!.controller).toBe("BOT");

    const req = delta.requestReconnect().outbound[0]!;
    const snapEvictingDelta = alpha
      .handleMessage("peer-delta", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(snapEvictingDelta).toBeDefined();
    expect(snapEvictingDelta.state.turn).toBe(1);
    expect(snapEvictingDelta.slots[3]!.controller).toBe("BOT");

    // 1. Before strict majority attests the same-turn eviction, delta MUST REJECT!
    expect(delta.handleMessage("peer-alpha", snapEvictingDelta).violation?.code).toBe(
      "INVALID_SNAPSHOT"
    );
    expect(delta.getSnapshot().slots[3]!.controller).toBe("HUMAN");

    // 2. Once strict majority {alpha, bravo} attest Turn 1 with updated slotsHash (evicting delta), delta MUST ACCEPT!
    delta.handleMessage("peer-alpha", aAck1);
    delta.handleMessage("peer-bravo", bAck1);
    const adopt = delta.handleMessage("peer-alpha", snapEvictingDelta);
    expect(adopt.violation).toBeUndefined();
    expect(adopt.snapshotApplied).toBe(true);
    expect(delta.getSnapshot().slots[3]!.controller).toBe("BOT");
  });

  it("Carbon Pass 25 MAJOR #1 (Repro A & B): restores BFT quorum safety via getEligibleRemotePeerSlots so evicted unconfirmed BOTs never shrink majority denominator", () => {
    // Repro A (N=5, f=2): 2 peers dead & evicted on Turn 1; 2 Byzantine peers forge Turn 10 GameState -> MUST NOT form majority & MUST reject SNAPSHOT_SYNC(10)
    {
      const slots5: PeerSlot[] = [
        ...make4PeerSlots(),
        {
          slot: 4,
          factionId: "clan-erik",
          factionName: "Clan Erik",
          controller: "HUMAN",
          peerId: "peer-echo",
          originalPeerId: "peer-echo",
          connectionState: "CONNECTED",
          botPersonality: null
        }
      ];
      const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
      const initialState = createInitialState(
        {
          seed: 80251,
          mapId: TWIN_FJORDS_MAP.id,
          factions: slots5.map((s) => ({ id: s.factionId, name: s.factionName, isHuman: true }))
        },
        hexMap
      );
      const charlie = new P2PTurnSyncSession({
        roomId: ROOM_ID,
        localPeerId: "peer-charlie",
        mapDefinition: TWIN_FJORDS_MAP,
        hexMap,
        slots: slots5,
        initialState
      });

      // Disconnect delta & echo, then {alpha, bravo, charlie} evict both on Turn 1
      charlie.handlePeerDisconnected("peer-delta");
      charlie.handlePeerDisconnected("peer-echo");
      for (const target of ["clan-dag", "clan-erik"] as const) {
        charlie.voteBotTakeover(target);
        for (const voter of ["peer-alpha", "peer-bravo"] as const) {
          charlie.handleMessage(voter, {
            protocolVersion: MP_PROTOCOL_VERSION,
            roomId: ROOM_ID,
            type: "VOTE_BOT_TAKEOVER",
            turn: 1,
            targetFactionId: target,
            voterPeerId: voter
          });
        }
      }
      expect(charlie.getSnapshot().slots[3]!.controller).toBe("BOT");
      expect(charlie.getSnapshot().slots[4]!.controller).toBe("BOT");

      // Construct forged Turn 10 chain & state
      const genesis = createGenesisHashChainEntry(initialState);
      const forgedChain: TurnHashChainEntry[] = [genesis];
      let curState = initialState;
      for (let t = 2; t <= 10; t++) {
        curState = {
          ...curState,
          turn: t,
          factions: curState.factions.map((f) =>
            f.id === "clan-alf" ? { ...f, renown: f.renown + 50 } : f
          )
        };
        forgedChain.push(appendTurnHashChainEntry(forgedChain, curState, computeCommitsRootHash([])));
      }
      const tip10 = forgedChain[forgedChain.length - 1]!;
      const forgedSlots = charlie.getSnapshot().slots.map((s) => ({ ...s }));
      const forgedSlotsHash = computeSlotsHash(forgedSlots);

      // 2 Byzantine peers {alpha, bravo} send Turn 10 ACKs -> 2/4 < 3 -> MUST NOT form strict majority!
      for (const pid of ["peer-alpha", "peer-bravo"] as const) {
        charlie.handleMessage(pid, {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 10,
          peerId: pid,
          stateHash: tip10.stateHash,
          chainHash: tip10.chainHash,
          slotsHash: forgedSlotsHash
        });
      }
      expect(charlie.getMajorityAheadAttestation()).toBeNull();

      // Even if charlie requests reconnect, forged Turn 10 SNAPSHOT_SYNC MUST be rejected!
      charlie.requestReconnect();
      const forgedSnap10: SnapshotSyncMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "SNAPSHOT_SYNC",
        fromCoordinatorId: "peer-alpha",
        targetPeerId: "peer-charlie",
        state: curState,
        mapDefinition: TWIN_FJORDS_MAP,
        slots: forgedSlots,
        turnHashChain: forgedChain,
        pendingBotTakeoverVotes: {}
      };
      const res = charlie.handleMessage("peer-alpha", forgedSnap10);
      expect(res.violation?.code).toBe("INVALID_SNAPSHOT");
      expect(res.snapshotApplied).toBeUndefined();
      expect(charlie.getSnapshot().turn).toBe(1);
    }

    // Repro B (N=3, f=1): charlie evicted on Turn 1 -> 1 Byzantine peer alpha forges Turn 99 GameState -> MUST reject!
    {
      const slots3 = make4PeerSlots().slice(0, 3);
      const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
      const initialState = createInitialState(
        {
          seed: 80252,
          mapId: TWIN_FJORDS_MAP.id,
          factions: slots3.map((s) => ({ id: s.factionId, name: s.factionName, isHuman: true }))
        },
        hexMap
      );
      const bravo = new P2PTurnSyncSession({
        roomId: ROOM_ID,
        localPeerId: "peer-bravo",
        mapDefinition: TWIN_FJORDS_MAP,
        hexMap,
        slots: slots3,
        initialState
      });

      bravo.handlePeerDisconnected("peer-charlie");
      bravo.voteBotTakeover("clan-cormac");
      bravo.handleMessage("peer-alpha", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "VOTE_BOT_TAKEOVER",
        turn: 1,
        targetFactionId: "clan-cormac",
        voterPeerId: "peer-alpha"
      });
      expect(bravo.getSnapshot().slots[2]!.controller).toBe("BOT");

      const genesis = createGenesisHashChainEntry(initialState);
      const forgedChain: TurnHashChainEntry[] = [genesis];
      let curState = initialState;
      for (let t = 2; t <= 99; t++) {
        curState = { ...curState, turn: t };
        forgedChain.push(appendTurnHashChainEntry(forgedChain, curState, computeCommitsRootHash([])));
      }
      const forgedSlots = bravo.getSnapshot().slots.map((s) => ({ ...s }));
      bravo.requestReconnect();
      const forgedSnap99: SnapshotSyncMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "SNAPSHOT_SYNC",
        fromCoordinatorId: "peer-alpha",
        targetPeerId: "peer-bravo",
        state: curState,
        mapDefinition: TWIN_FJORDS_MAP,
        slots: forgedSlots,
        turnHashChain: forgedChain,
        pendingBotTakeoverVotes: {}
      };
      const res = bravo.handleMessage("peer-alpha", forgedSnap99);
      expect(res.violation?.code).toBe("INVALID_SNAPSHOT");
      expect(res.snapshotApplied).toBeUndefined();
      expect(bravo.getSnapshot().turn).toBe(1);
    }
  });

  it("Carbon Pass 25 MAJOR #1 (lastResolvedTurnReveals & Repro C): emits lastResolvedTurnReveals on RECONNECT_REQUEST(T-1), auto-unfreezes DESYNCED via tryResolveVerifiedNextTurnFromDesync, and drops a pre-DESYNCED evictee from the Turn 3 roster", () => {
    // Part A: N=3 post-eviction !DESYNCED reconnect when bravo missed alpha's reveal -> alpha emits lastResolvedTurnReveals on RECONNECT_REQUEST(1) -> bravo locally resolves Turn 1 -> Turn 2
    {
      const slots3 = make4PeerSlots().slice(0, 3);
      const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
      const initialState = createInitialState(
        {
          seed: 80253,
          mapId: TWIN_FJORDS_MAP.id,
          factions: slots3.map((s) => ({ id: s.factionId, name: s.factionName, isHuman: true }))
        },
        hexMap
      );
      const alpha = new P2PTurnSyncSession({
        roomId: ROOM_ID,
        localPeerId: "peer-alpha",
        mapDefinition: TWIN_FJORDS_MAP,
        hexMap,
        slots: slots3,
        initialState
      });
      const bravo = new P2PTurnSyncSession({
        roomId: ROOM_ID,
        localPeerId: "peer-bravo",
        mapDefinition: TWIN_FJORDS_MAP,
        hexMap,
        slots: slots3,
        initialState
      });

      alpha.handlePeerDisconnected("peer-charlie");
      bravo.handlePeerDisconnected("peer-charlie");
      const aV = alpha.voteBotTakeover("clan-cormac").outbound[0]!;
      const bV = bravo.voteBotTakeover("clan-cormac").outbound[0]!;
      alpha.handleMessage("peer-bravo", bV);
      bravo.handleMessage("peer-alpha", aV);

      const aC = alpha.submitLocalTurn([], deterministicNonce("peer-alpha", 1)).outbound[0]!;
      const bC = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0]!;
      const bRev = bravo
        .handleMessage("peer-alpha", aC)
        .outbound.find((m): m is TurnRevealMessage => m.type === "TURN_REVEAL")!;
      alpha.handleMessage("peer-bravo", bC);
      alpha.handleMessage("peer-bravo", bRev);
      expect(alpha.getSnapshot().turn).toBe(2);
      expect(bravo.getSnapshot().turn).toBe(1);

      const req = bravo.requestReconnect().outbound[0]!;
      const alphaReply = alpha.handleMessage("peer-bravo", req);
      const revealedInReply = alphaReply.outbound.filter(
        (m): m is TurnRevealMessage => m.type === "TURN_REVEAL" && m.turn === 1
      );
      expect(revealedInReply.some((r) => r.peerId === "peer-alpha")).toBe(true);

      for (const m of alphaReply.outbound) {
        const step = bravo.handleMessage("peer-alpha", m);
        expect(step.violation).toBeUndefined();
      }
      expect(bravo.getSnapshot().turn).toBe(2);
      expect(bravo.getSnapshot().stateHash).toBe(alpha.getSnapshot().stateHash);
    }

    // Part B (Repro C): N=5, f=2: delta dead & evicted on Turn 1; echo poisons charlie into DESYNCED at Turn 1;
    // {alpha, bravo} advance to Turn 2 & vote to evict echo on Turn 2 -> charlie receives Turn 1 reveals + alpha's matching STATE_HASH_ACK(2)
    // -> charlie auto-unfreezes Turn 1 -> Turn 2 and joins {alpha, bravo} with 3/4 votes to evict echo!
    {
      const slots5: PeerSlot[] = [
        ...make4PeerSlots(),
        {
          slot: 4,
          factionId: "clan-erik",
          factionName: "Clan Erik",
          controller: "HUMAN",
          peerId: "peer-echo",
          originalPeerId: "peer-echo",
          connectionState: "CONNECTED",
          botPersonality: null
        }
      ];
      const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
      const initialState = createInitialState(
        {
          seed: 80254,
          mapId: TWIN_FJORDS_MAP.id,
          factions: slots5.map((s) => ({ id: s.factionId, name: s.factionName, isHuman: true }))
        },
        hexMap
      );
      const make5 = (pid: PeerId) =>
        new P2PTurnSyncSession({
          roomId: ROOM_ID,
          localPeerId: pid,
          mapDefinition: TWIN_FJORDS_MAP,
          hexMap,
          slots: slots5,
          initialState
        });
      const alpha = make5("peer-alpha");
      const bravo = make5("peer-bravo");
      const charlie = make5("peer-charlie");
      const echo = make5("peer-echo");
      const active = [alpha, bravo, charlie, echo];

      // Disconnect delta & evict delta on Turn 1 across {alpha, bravo, charlie, echo}
      for (const p of active) p.handlePeerDisconnected("peer-delta");
      const vDelta = [alpha, bravo, charlie].map((p) => ({
        from: p.getSnapshot().localPeerId,
        msg: p.voteBotTakeover("clan-dag").outbound[0]!
      }));
      for (const p of active) {
        for (const v of vDelta) {
          if (v.from === p.getSnapshot().localPeerId) continue;
          p.handleMessage(v.from, v.msg);
        }
      }
      expect(charlie.getSnapshot().slots[3]!.controller).toBe("BOT");

      // All 4 remaining humans commit Turn 1
      const commits = active.map((p) => ({
        from: p.getSnapshot().localPeerId,
        msg: p.submitLocalTurn([], deterministicNonce(p.getSnapshot().localPeerId, 1)).outbound[0]!
      }));
      const reveals = new Map<PeerId, TurnRevealMessage>();
      for (const p of active) {
        const pid = p.getSnapshot().localPeerId;
        for (const c of commits) {
          if (c.from === pid) continue;
          const out = p.handleMessage(c.from, c.msg).outbound;
          const rev = out.find((m): m is TurnRevealMessage => m.type === "TURN_REVEAL");
          if (rev && rev.peerId === pid) reveals.set(pid, rev);
        }
      }

      // Byzantine echo poisons charlie into DESYNCED at Turn 1
      expect(
        charlie.handleMessage("peer-echo", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 1,
          peerId: "peer-echo",
          stateHash: "e".repeat(64),
          chainHash: "f".repeat(64),
          slotsHash: computeSlotsHash(charlie.getSnapshot().slots)
        }).violation?.code
      ).toBe("DESYNC_DETECTED");
      expect(charlie.getSnapshot().phase).toBe("DESYNCED");

      // {alpha, bravo} resolve Turn 1 -> Turn 2 and vote to evict echo on Turn 2
      for (const p of [alpha, bravo]) {
        const pid = p.getSnapshot().localPeerId;
        for (const [from, rev] of reveals.entries()) {
          if (from === pid) continue;
          p.handleMessage(from, rev);
        }
      }
      expect(alpha.getSnapshot().turn).toBe(2);
      expect(bravo.getSnapshot().turn).toBe(2);

      const aVoteEcho = alpha.voteBotTakeover("clan-erik").outbound[0]!;
      const bVoteEcho = bravo.voteBotTakeover("clan-erik").outbound[0]!;
      alpha.handleMessage("peer-bravo", bVoteEcho);
      bravo.handleMessage("peer-alpha", aVoteEcho);
      // Buffer Turn 2 votes on charlie while still at Turn 1 DESYNCED
      charlie.handleMessage("peer-alpha", aVoteEcho);
      charlie.handleMessage("peer-bravo", bVoteEcho);

      // Charlie receives alpha's Turn 2 ACK + verified Turn 1 reveals (relayed by alpha or direct)
      const aAck2 = alpha
        .getCurrentTurnMessages()
        .find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      charlie.handleMessage("peer-alpha", aAck2);
      // Deliver reveals for alpha, bravo, echo (relayed via alpha)
      charlie.handleMessage("peer-alpha", reveals.get("peer-alpha")!);
      charlie.handleMessage("peer-alpha", reveals.get("peer-bravo")!);
      const autoRes = charlie.handleMessage("peer-alpha", reveals.get("peer-echo")!);
      expect(autoRes.violation).toBeUndefined();
      expect(autoRes.turnResolved?.state.turn).toBe(2);
      expect(charlie.getSnapshot().phase).toBe("PLANNING");
      expect(charlie.getSnapshot().turn).toBe(2);
      expect(charlie.getSnapshot().stateHash).toBe(alpha.getSnapshot().stateHash);

      // delta was evicted on Turn 1 before DESYNCED entry: it is on the Turn 2 roster but leaves the Turn 3 roster
      expect(remoteRosterOf(charlie)).toContain("peer-delta");
      const rivalTurn3 = (pid: PeerId): StateHashAckMessage => ({
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 3,
        peerId: pid,
        stateHash: "9".repeat(64),
        chainHash: "8".repeat(64),
        slotsHash: "7".repeat(64)
      });
      expect(charlie.handleMessage("peer-delta", rivalTurn3("peer-delta")).violation).toBeUndefined();
      expect(charlie.handleMessage("peer-alpha", rivalTurn3("peer-alpha")).violation).toBeUndefined();
      expect(charlie.handleMessage("peer-bravo", rivalTurn3("peer-bravo")).violation).toBeUndefined();
      expect(charlie.getMajorityAheadAttestation()?.attestors).toEqual(["peer-alpha", "peer-bravo"]);

      // Now charlie joins {alpha, bravo} with 3rd vote to evict echo on Turn 2 (3/3 -> BOT)!
      const cVoteEcho = charlie.voteBotTakeover("clan-erik").outbound[0]!;
      alpha.handleMessage("peer-charlie", cVoteEcho);
      bravo.handleMessage("peer-charlie", cVoteEcho);
      expect(charlie.getSnapshot().slots[4]!.controller).toBe("BOT");
      expect(alpha.getSnapshot().slots[4]!.controller).toBe("BOT");
      expect(bravo.getSnapshot().slots[4]!.controller).toBe("BOT");
    }
  });

  it("Carbon Pass 25 MAJOR #2 & NECESSARY #1: attests evictedAtTurn in PeerSlot & slotsHash, preserves same-turn takeover quorum across SNAPSHOT_SYNC, and prevents prior-turn BOTs from inflating Turn T pendingBotTakeoverVotes", () => {
    const slots5: PeerSlot[] = [
      ...make4PeerSlots(),
      {
        slot: 4,
        factionId: "clan-erik",
        factionName: "Clan Erik",
        controller: "HUMAN",
        peerId: "peer-echo",
        originalPeerId: "peer-echo",
        connectionState: "CONNECTED",
        botPersonality: null
      }
    ];
    const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
    const initialState = createInitialState(
      {
        seed: 80255,
        mapId: TWIN_FJORDS_MAP.id,
        factions: slots5.map((s) => ({ id: s.factionId, name: s.factionName, isHuman: true }))
      },
      hexMap
    );
    const make5 = (pid: PeerId) =>
      new P2PTurnSyncSession({
        roomId: ROOM_ID,
        localPeerId: pid,
        mapDefinition: TWIN_FJORDS_MAP,
        hexMap,
        slots: slots5,
        initialState
      });
    const alpha = make5("peer-alpha");
    const bravo = make5("peer-bravo");
    const charlie = make5("peer-charlie");
    const echo = make5("peer-echo");

    // Turn 1: {alpha, bravo, charlie} evict delta -> delta slot MUST record evictedAtTurn === 1
    const aV = alpha.voteBotTakeover("clan-dag").outbound[0] as VoteBotTakeoverMessage;
    const bV = bravo.voteBotTakeover("clan-dag").outbound[0] as VoteBotTakeoverMessage;
    const cV = charlie.voteBotTakeover("clan-dag").outbound[0] as VoteBotTakeoverMessage;
    for (const [p, votes] of [
      [alpha, [bV, cV]],
      [bravo, [aV, cV]],
      [charlie, [aV, bV]]
    ] as const) {
      for (const v of votes) p.handleMessage(v.voterPeerId, v);
    }
    expect(alpha.getSnapshot().slots[3]!.controller).toBe("BOT");
    expect(alpha.getSnapshot().slots[3]!.evictedAtTurn).toBe(1);

    // computeSlotsHash MUST include evictedAtTurn
    const slotsT1 = alpha.getSnapshot().slots;
    const slotsWithDiffEvictedTurn = slotsT1.map((s) =>
      s.factionId === "clan-dag" ? { ...s, evictedAtTurn: 2 } : s
    );
    expect(computeSlotsHash(slotsT1)).not.toBe(computeSlotsHash(slotsWithDiffEvictedTurn));

    // Echo receives majority-attested Turn 1 SNAPSHOT_SYNC
    for (const p of [alpha, bravo, charlie]) {
      const ack = p.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      echo.handleMessage(p.getSnapshot().localPeerId, ack);
    }
    const req1 = echo.requestReconnect().outbound[0]!;
    const snap1 = alpha
      .handleMessage("peer-echo", req1)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(snap1.slots[3]!.evictedAtTurn).toBe(1);

    // Negative validation: evictedAtTurn > msg.state.turn or missing evictedAtTurn on evicted BOT MUST be rejected
    expect(
      echo.handleMessage("peer-alpha", {
        ...snap1,
        slots: slotsT1.map((s) => (s.factionId === "clan-dag" ? { ...s, evictedAtTurn: 99 } : s))
      }).violation?.code
    ).toBe("INVALID_SNAPSHOT");
    expect(
      echo.handleMessage("peer-alpha", {
        ...snap1,
        slots: slotsT1.map((s) => (s.factionId === "clan-dag" ? { ...s, evictedAtTurn: null } : s))
      }).violation?.code
    ).toBe("INVALID_SNAPSHOT");

    // Apply genuine Turn 1 SNAPSHOT_SYNC on echo
    const applied1 = echo.handleMessage("peer-alpha", snap1);
    expect(applied1.violation).toBeUndefined();
    expect(applied1.snapshotApplied).toBe(true);
    expect(echo.getSnapshot().slots[3]!.evictedAtTurn).toBe(1);

    // MAJOR #2: After SNAPSHOT_SYNC, 2 Byzantine peers {alpha, bravo} voting to evict charlie on Turn 1
    // MUST STILL face start-of-turn denominator 4 (3 non-target humans + 1 evictedAtTurn===1) and MUST NOT evict charlie!
    for (const voter of ["peer-alpha", "peer-bravo"] as const) {
      echo.handleMessage(voter, {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "VOTE_BOT_TAKEOVER",
        turn: 1,
        targetFactionId: "clan-cormac",
        voterPeerId: voter
      });
    }
    expect(echo.getSnapshot().slots[2]!.controller).toBe("HUMAN");

    // NECESSARY #1: Advance {alpha, bravo, charlie, echo} to Turn 2.
    // On Turn 2, delta (evictedAtTurn: 1) can no longer vote and leaves the takeover denominator, so the denominator for charlie
    // is 3 (alpha, bravo, echo) and the quorum is 2. A Turn 2 SNAPSHOT_SYNC carrying 3 votes against charlie MUST be rejected,
    // while 1 vote stays below quorum and MUST NOT evict charlie.
    const active4 = new Map<PeerId, P2PTurnSyncSession>([
      ["peer-alpha", alpha],
      ["peer-bravo", bravo],
      ["peer-charlie", charlie],
      ["peer-echo", echo]
    ]);
    const q: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const [pid, sess] of active4.entries()) {
      for (const m of sess.submitLocalTurn([], deterministicNonce(pid, 1)).outbound) {
        q.push({ from: pid, msg: m });
      }
    }
    pumpMesh(active4, new Set(active4.keys()), q);
    expect(alpha.getSnapshot().turn).toBe(2);
    expect(echo.getSnapshot().turn).toBe(2);

    const req2 = echo.requestReconnect().outbound[0]!;
    const snap2 = alpha
      .handleMessage("peer-echo", req2)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(snap2.state.turn).toBe(2);
    expect(snap2.slots[3]!.evictedAtTurn).toBe(1);

    const inflatedVotesSnap2: SnapshotSyncMessage = {
      ...snap2,
      pendingBotTakeoverVotes: {
        "clan-cormac": ["peer-alpha", "peer-bravo", "peer-echo"]
      }
    };
    const resInflated = echo.handleMessage("peer-alpha", inflatedVotesSnap2);
    expect(resInflated.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(resInflated.violation?.detail).toContain("meets or exceeds takeover quorum (3/3)");
    expect(resInflated.snapshotApplied).toBeUndefined();

    const belowQuorumSnap2: SnapshotSyncMessage = {
      ...snap2,
      pendingBotTakeoverVotes: {
        "clan-cormac": ["peer-alpha"]
      }
    };
    const resBelowQuorum = echo.handleMessage("peer-alpha", belowQuorumSnap2);
    expect(resBelowQuorum.violation).toBeUndefined();
    expect(resBelowQuorum.snapshotApplied).toBe(true);
    expect(echo.getSnapshot().slots[2]!.controller).toBe("HUMAN");
  });

  it("Carbon Pass 25 MAJOR #3: removes permanent first-seen (stateHash, chainHash) lock in recordAheadAck so rolled-back honest peer's corrected ACK updates aheadAckByPeer", () => {
    const { sessions } = make4PeerSessions(80256);
    const delta = sessions.get("peer-delta")!;

    const wrongState = "1".repeat(64);
    const wrongChain = "2".repeat(64);
    const wrongSlots = "3".repeat(64);
    const realState = "a".repeat(64);
    const realChain = "b".repeat(64);
    const realSlots = "c".repeat(64);

    // 1. Honest peer-alpha initially had an unconfirmed local eviction and broadcast Turn 2 ACK with wrong hashes
    delta.handleMessage("peer-alpha", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-alpha",
      stateHash: wrongState,
      chainHash: wrongChain,
      slotsHash: wrongSlots
    });
    // Honest peer-bravo broadcasts Turn 2 ACK with real hashes (only 1/3 so far)
    delta.handleMessage("peer-bravo", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-bravo",
      stateHash: realState,
      chainHash: realChain,
      slotsHash: realSlots
    });
    expect(delta.getMajorityAheadAttestation()).toBeNull();

    // 2. Peer-alpha rolls back via SNAPSHOT_SYNC and broadcasts its corrected Turn 2 ACK (realState, realChain, realSlots)
    //    -> MUST overwrite aheadAckByPeer["peer-alpha"][2] and form 2/3 majority with peer-bravo!
    delta.handleMessage("peer-alpha", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId: "peer-alpha",
      stateHash: realState,
      chainHash: realChain,
      slotsHash: realSlots
    });
    const maj = delta.getMajorityAheadAttestation();
    expect(maj).not.toBeNull();
    expect(maj?.turn).toBe(2);
    expect(maj?.stateHash).toBe(realState);
    expect(maj?.chainHash).toBe(realChain);
    expect(maj?.coordinatorPeerId).toBe("peer-alpha");
  });

  it("Carbon Pass 25 MAJOR #4 & MINOR #1: f+1 responders eliminate connected lowest-ID Byzantine blackholing (ahead & same-turn), allow non-coordinator cryptographic T->T+1 snapshots, and suppress duplicate identical snapshots coordinator-agnostically", () => {
    // Part A: f+1 responders in N=4 (alpha & bravo respond, charlie does NOT) + connected lowest-ID blackholing on Turn 2 + MINOR #1 duplicate suppression
    {
      const { sessions, slots } = make4PeerSessions(80257);
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;
      const delta = sessions.get("peer-delta")!;

      // Advance {alpha, bravo, charlie} to Turn 2 while delta lags at Turn 1
      const dNonce = deterministicNonce("peer-delta", 1);
      const dCommit = delta.submitLocalTurn([], dNonce).outbound[0]!;
      const dReveal: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-delta",
        factionId: "clan-dag",
        commands: [],
        nonce: dNonce
      };
      const q: Array<{ from: PeerId; msg: P2PWireMessage }> = [
        { from: "peer-delta", msg: dCommit },
        { from: "peer-delta", msg: dReveal }
      ];
      for (const pid of ["peer-alpha", "peer-bravo", "peer-charlie"] as const) {
        for (const m of sessions.get(pid)!.submitLocalTurn([], deterministicNonce(pid, 1)).outbound) {
          q.push({ from: pid, msg: m });
        }
      }
      pumpMesh(sessions, new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie"]), q);
      expect(alpha.getSnapshot().turn).toBe(2);
      expect(bravo.getSnapshot().turn).toBe(2);
      expect(charlie.getSnapshot().turn).toBe(2);
      expect(delta.getSnapshot().turn).toBe(1);

      // Alpha stays CONNECTED to everyone (including bravo & delta!), sends Turn 2 ACK, then blackholes delta's RECONNECT_REQUEST!
      const aAck2 = alpha.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      const bAck2 = bravo.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      delta.handleMessage("peer-alpha", aAck2);
      delta.handleMessage("peer-bravo", bAck2);
      expect(delta.getMajorityAheadAttestation()?.coordinatorPeerId).toBe("peer-alpha");

      const req = delta.requestReconnect().outbound[0]!;
      const alphaSnap2 = alpha
        .handleMessage("peer-delta", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC");
      const bravoSnap2 = bravo
        .handleMessage("peer-delta", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC");
      const charlieSnap2 = charlie
        .handleMessage("peer-delta", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC");

      // In N=4 (otherEligibleCount=3), f+1 = 2 -> BOTH alpha and bravo emit SNAPSHOT_SYNC, charlie does NOT!
      expect(alphaSnap2).toBeDefined();
      expect(bravoSnap2).toBeDefined();
      expect(charlieSnap2).toBeUndefined();
      // Bravo STILL sees alpha as CONNECTED!
      expect(bravoSnap2!.slots.find((s) => s.peerId === "peer-alpha")?.connectionState).toBe("CONNECTED");

      // Delta accepts bravo's exact majority-attested Turn 2 snapshot even though alpha is CONNECTED everywhere!
      const adoptBravo = delta.handleMessage("peer-bravo", bravoSnap2!);
      expect(adoptBravo.violation).toBeUndefined();
      expect(adoptBravo.snapshotApplied).toBe(true);
      expect(delta.getSnapshot().turn).toBe(2);
      expect(delta.getSnapshot().stateHash).toBe(bravo.getSnapshot().stateHash);
      expect(delta.getSnapshot().slots.find((s) => s.peerId === "peer-alpha")?.connectionState).toBe("CONNECTED");

      // MINOR #1: Alpha's identical Turn 2 SNAPSHOT_SYNC arriving afterward is idempotently ignored (0 violations)!
      const dupAlpha = delta.handleMessage("peer-alpha", alphaSnap2!);
      expect(dupAlpha.violation).toBeUndefined();
      expect(dupAlpha.snapshotApplied).toBeUndefined();
      expect(dupAlpha.outbound).toEqual([]);
      expect(slots.length).toBe(4);
    }

    // Part B: Same-turn majority-attested partition snapshot from attesting peer-bravo when alpha is CONNECTED & blackholes RECONNECT_REQUEST
    {
      const { sessions } = make4PeerSessions(80258);
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;
      const delta = sessions.get("peer-delta")!;

      // {alpha, bravo, charlie} evict delta on Turn 1 -> same-turn slotsHash changes!
      const aV = alpha.voteBotTakeover("clan-dag").outbound[0]!;
      const bV = bravo.voteBotTakeover("clan-dag").outbound[0]!;
      const cV = charlie.voteBotTakeover("clan-dag").outbound[0]!;
      alpha.handleMessage("peer-bravo", bV);
      alpha.handleMessage("peer-charlie", cV);
      bravo.handleMessage("peer-alpha", aV);
      bravo.handleMessage("peer-charlie", cV);
      charlie.handleMessage("peer-alpha", aV);
      charlie.handleMessage("peer-bravo", bV);

      const aAck1 = alpha.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      const bAck1 = bravo.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      delta.handleMessage("peer-alpha", aAck1);
      delta.handleMessage("peer-bravo", bAck1);

      const req = delta.requestReconnect().outbound[0]!;
      // Alpha blackholes req; bravo (2nd responder, attestor in sameTurnMajority) replies with Turn 1 SNAPSHOT_SYNC!
      const bravoSnap1 = bravo
        .handleMessage("peer-delta", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      expect(bravoSnap1).toBeDefined();
      const adopt = delta.handleMessage("peer-bravo", bravoSnap1);
      expect(adopt.violation).toBeUndefined();
      expect(adopt.snapshotApplied).toBe(true);
      expect(delta.getSnapshot().slots[3]!.controller).toBe("BOT");
      expect(delta.getSnapshot().slots.find((s) => s.peerId === "peer-alpha")?.connectionState).toBe("CONNECTED");
    }

    // Part C: Cryptographically verified T -> T+1 snapshot accepted from non-coordinator eligible non-offending peer (bravo)
    {
      const slots3 = make4PeerSlots().slice(0, 3);
      const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
      const initialState = createInitialState(
        {
          seed: 80259,
          mapId: TWIN_FJORDS_MAP.id,
          factions: slots3.map((s) => ({ id: s.factionId, name: s.factionName, isHuman: true }))
        },
        hexMap
      );
      const make3 = (pid: PeerId) =>
        new P2PTurnSyncSession({
          roomId: ROOM_ID,
          localPeerId: pid,
          mapDefinition: TWIN_FJORDS_MAP,
          hexMap,
          slots: slots3,
          initialState
        });
      const alpha = make3("peer-alpha");
      const bravo = make3("peer-bravo");
      const charlie = make3("peer-charlie");

      const aC = alpha.submitLocalTurn([], deterministicNonce("peer-alpha", 1)).outbound[0]!;
      const bC = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0]!;
      const cC = charlie.submitLocalTurn([], deterministicNonce("peer-charlie", 1)).outbound[0]!;
      const aR = alpha.handleMessage("peer-bravo", bC).outbound.concat(alpha.handleMessage("peer-charlie", cC).outbound).find((m): m is TurnRevealMessage => m.type === "TURN_REVEAL")!;
      const bR = bravo.handleMessage("peer-alpha", aC).outbound.concat(bravo.handleMessage("peer-charlie", cC).outbound).find((m): m is TurnRevealMessage => m.type === "TURN_REVEAL")!;
      const cR = charlie.handleMessage("peer-alpha", aC).outbound.concat(charlie.handleMessage("peer-bravo", bC).outbound).find((m): m is TurnRevealMessage => m.type === "TURN_REVEAL")!;

      // Bravo resolves Turn 1 -> Turn 2
      bravo.handleMessage("peer-alpha", aR);
      bravo.handleMessage("peer-charlie", cR);
      expect(bravo.getSnapshot().turn).toBe(2);

      // Charlie is poisoned into DESYNCED by alpha, OR even by bravo? No, alpha poisons charlie while alpha is expectedCoordinator;
      // Wait: test when charlie is poisoned by someone else? In N=3, only alpha or bravo can poison charlie.
      // Test in N=4 where delta is poisoned by charlie (NOT expectedCoordinator alpha!), alpha blackholes, and bravo (non-coordinator!) sends Turn 2 snap!
      const { sessions: s4 } = make4PeerSessions(80260);
      const a4 = s4.get("peer-alpha")!;
      const b4 = s4.get("peer-bravo")!;
      const c4 = s4.get("peer-charlie")!;
      const d4 = s4.get("peer-delta")!;
      const commits4 = [a4, b4, c4, d4].map((p) => ({
        from: p.getSnapshot().localPeerId,
        msg: p.submitLocalTurn([], deterministicNonce(p.getSnapshot().localPeerId, 1)).outbound[0]!
      }));
      const rev4 = new Map<PeerId, TurnRevealMessage>();
      for (const p of [a4, b4, c4, d4]) {
        const pid = p.getSnapshot().localPeerId;
        for (const c of commits4) {
          if (c.from === pid) continue;
          const r = p.handleMessage(c.from, c.msg).outbound.find((m): m is TurnRevealMessage => m.type === "TURN_REVEAL");
          if (r && r.peerId === pid) rev4.set(pid, r);
        }
      }
      // Charlie poisons delta into DESYNCED (so expectedCoordinator is STILL alpha, NOT in mismatchingAckPeers!)
      d4.handleMessage("peer-charlie", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 1,
        peerId: "peer-charlie",
        stateHash: "e".repeat(64),
        chainHash: "f".repeat(64),
        slotsHash: computeSlotsHash(d4.getSnapshot().slots)
      });
      // Bravo resolves Turn 1 -> Turn 2; delta receives all verified Turn 1 reveals (no Turn 2 ACKs yet!)
      for (const [from, r] of rev4.entries()) {
        if (from !== "peer-bravo") b4.handleMessage(from, r);
        if (from !== "peer-delta") d4.handleMessage(from, r);
      }
      expect(b4.getSnapshot().turn).toBe(2);
      expect(d4.getSnapshot().phase).toBe("DESYNCED");

      const req4 = d4.requestReconnect().outbound[0]!;
      const bravoSnap4 = b4
        .handleMessage("peer-delta", req4)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      expect(bravoSnap4).toBeDefined();
      // Even though alpha is expectedCoordinator and NOT in mismatchingAckPeers, bravo's cryptographically verified Turn 2 snapshot MUST be accepted!
      const res4 = d4.handleMessage("peer-bravo", bravoSnap4);
      expect(res4.violation).toBeUndefined();
      expect(res4.snapshotApplied).toBe(true);
      expect(d4.getSnapshot().turn).toBe(2);
      expect(d4.getSnapshot().stateHash).toBe(b4.getSnapshot().stateHash);
      expect(aR.turn).toBe(1);
      expect(bR.turn).toBe(1);
      expect(cR.turn).toBe(1);
    }
  });

  it("Carbon Pass 26 M1 (Repro A & B): unattested same-turn and T+1 snapshots preserve eviction sets (no BFT quorum shrink) AND majority snapshots reconstruct currentTurnEvictedPeers from evictedAtTurn === turn for honest BOT->HUMAN restoration", () => {
    const make5Sessions = (seed: number) => {
      const slots5: PeerSlot[] = [
        ...make4PeerSlots(),
        {
          slot: 4,
          factionId: "clan-erik",
          factionName: "Clan Erik",
          controller: "HUMAN",
          peerId: "peer-echo",
          originalPeerId: "peer-echo",
          connectionState: "CONNECTED",
          botPersonality: null
        }
      ];
      const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
      const initialState = createInitialState(
        {
          seed,
          mapId: TWIN_FJORDS_MAP.id,
          factions: slots5.map((s) => ({ id: s.factionId, name: s.factionName, isHuman: true }))
        },
        hexMap
      );
      const sessions = new Map<PeerId, P2PTurnSyncSession>();
      for (const s of slots5) {
        sessions.set(
          s.peerId!,
          new P2PTurnSyncSession({
            roomId: ROOM_ID,
            localPeerId: s.peerId!,
            mapDefinition: TWIN_FJORDS_MAP,
            hexMap,
            slots: slots5,
            initialState
          })
        );
      }
      return { sessions, slots5 };
    };

    const make3Sessions = (seed: number) => {
      const slots3 = make4PeerSlots().slice(0, 3);
      const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
      const initialState = createInitialState(
        {
          seed,
          mapId: TWIN_FJORDS_MAP.id,
          factions: slots3.map((s) => ({ id: s.factionId, name: s.factionName, isHuman: true }))
        },
        hexMap
      );
      const sessions = new Map<PeerId, P2PTurnSyncSession>();
      for (const s of slots3) {
        sessions.set(
          s.peerId!,
          new P2PTurnSyncSession({
            roomId: ROOM_ID,
            localPeerId: s.peerId!,
            mapDefinition: TWIN_FJORDS_MAP,
            hexMap,
            slots: slots3,
            initialState
          })
        );
      }
      return { sessions, slots3 };
    };

    // Repro A1: N=5, f=2 unattested same-turn snapshot on Turn 2 MUST preserve prevTurnEvictedPeers so 2 Byzantine peers cannot form a Turn 3 majority!
    {
      const { sessions } = make5Sessions(80261);
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;
      const delta = sessions.get("peer-delta")!;
      const echo = sessions.get("peer-echo")!;
      const active4 = [alpha, bravo, delta, echo];

      // Disconnect & evict charlie on Turn 1 across {alpha, bravo, delta, echo}
      for (const p of active4) p.handlePeerDisconnected("peer-charlie");
      const votes = [alpha, bravo, delta].map((p) => ({
        from: p.getSnapshot().localPeerId,
        msg: p.voteBotTakeover("clan-cormac").outbound[0]!
      }));
      for (const p of active4) {
        for (const v of votes) {
          if (v.from === p.getSnapshot().localPeerId) continue;
          p.handleMessage(v.from, v.msg);
        }
      }
      expect(echo.getSnapshot().slots[2]!.controller).toBe("BOT");
      expect(echo.getSnapshot().slots[2]!.evictedAtTurn).toBe(1);

      // Advance Turn 1 -> Turn 2 without confirming Turn 2 ACKs (so charlie is in prevTurnEvictedPeers on echo!)
      const commits = active4.map((p) => ({
        from: p.getSnapshot().localPeerId,
        msg: p.submitLocalTurn([], deterministicNonce(p.getSnapshot().localPeerId, 1)).outbound[0]!
      }));
      const reveals: Array<{ from: PeerId; msg: TurnRevealMessage }> = [];
      for (const p of active4) {
        const pid = p.getSnapshot().localPeerId;
        for (const c of commits) {
          if (c.from === pid) continue;
          const rev = p.handleMessage(c.from, c.msg).outbound.find((m): m is TurnRevealMessage => m.type === "TURN_REVEAL");
          if (rev && rev.peerId === pid) reveals.push({ from: pid, msg: rev });
        }
      }
      for (const p of active4) {
        const pid = p.getSnapshot().localPeerId;
        for (const r of reveals) {
          if (r.from === pid) continue;
          p.handleMessage(r.from, r.msg);
        }
      }
      expect(alpha.getSnapshot().turn).toBe(2);
      expect(echo.getSnapshot().turn).toBe(2);
      expect(charlie.getSnapshot().turn).toBe(1);

      // Echo requests reconnect on Turn 2 and receives an UNATTESTED same-turn Turn 2 snapshot from alpha
      const req = echo.requestReconnect().outbound[0]!;
      const alphaSnap2 = alpha
        .handleMessage("peer-echo", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      expect(alphaSnap2).toBeDefined();
      const adopt = echo.handleMessage("peer-alpha", alphaSnap2);
      expect(adopt.violation).toBeUndefined();
      expect(adopt.snapshotApplied).toBe(true);

      // Turn 1 evictee charlie left the roster at Turn 3 (evictedAtTurn 1 = turn - 2), so its forged Turn 3 ACK MUST NOT count
      const fakeState = "a".repeat(64);
      const fakeChain = "b".repeat(64);
      const rivalSlots = "9".repeat(64);
      for (const pid of ["peer-alpha", "peer-charlie"] as const) {
        echo.handleMessage(pid, {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 3,
          peerId: pid,
          stateHash: fakeState,
          chainHash: fakeChain,
          slotsHash: rivalSlots
        });
      }
      expect(echo.getMajorityAheadAttestation()).toBeNull();
    }

    // Repro A2: N=4 unattested isLocallyVerifiedNextTurn (T -> T+1) snapshot MUST keep the Turn T evictee in the Turn T+1 roster!
    {
      const { sessions } = make4PeerSessions(80263);
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;
      const active3 = [alpha, bravo, charlie];

      // Disconnect & evict delta on Turn 1 across {alpha, bravo, charlie}
      for (const p of active3) p.handlePeerDisconnected("peer-delta");
      const vDelta = [alpha, bravo].map((p) => ({
        from: p.getSnapshot().localPeerId,
        msg: p.voteBotTakeover("clan-dag").outbound[0]!
      }));
      for (const p of active3) {
        for (const v of vDelta) {
          if (v.from === p.getSnapshot().localPeerId) continue;
          p.handleMessage(v.from, v.msg);
        }
      }
      expect(bravo.getSnapshot().slots[3]!.controller).toBe("BOT");
      expect(bravo.getSnapshot().slots[3]!.evictedAtTurn).toBe(1);

      // All 3 commit Turn 1; charlie poisons bravo into DESYNCED so bravo doesn't auto-resolve when receiving reveals
      const commits3 = active3.map((p) => ({
        from: p.getSnapshot().localPeerId,
        msg: p.submitLocalTurn([], deterministicNonce(p.getSnapshot().localPeerId, 1)).outbound[0]!
      }));
      const reveals3 = new Map<PeerId, TurnRevealMessage>();
      for (const p of [alpha, charlie]) {
        const pid = p.getSnapshot().localPeerId;
        for (const c of commits3) {
          if (c.from === pid) continue;
          const rev = p.handleMessage(c.from, c.msg).outbound.find((m): m is TurnRevealMessage => m.type === "TURN_REVEAL");
          if (rev && rev.peerId === pid) reveals3.set(pid, rev);
        }
      }
      bravo.handleMessage("peer-charlie", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 1,
        peerId: "peer-charlie",
        stateHash: "d".repeat(64),
        chainHash: "c".repeat(64),
        slotsHash: computeSlotsHash(bravo.getSnapshot().slots)
      });
      for (const c of commits3) {
        if (c.from !== "peer-bravo") bravo.handleMessage(c.from, c.msg);
      }
      const bR: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-bravo",
        factionId: "clan-bjorn",
        commands: [],
        nonce: deterministicNonce("peer-bravo", 1)
      };
      // Alpha resolves Turn 1 -> Turn 2; bravo holds all verified Turn 1 reveals while DESYNCED (no Turn 2 ACKs yet!)
      alpha.handleMessage("peer-bravo", bR);
      alpha.handleMessage("peer-charlie", reveals3.get("peer-charlie")!);
      bravo.handleMessage("peer-alpha", reveals3.get("peer-alpha")!);
      bravo.handleMessage("peer-charlie", reveals3.get("peer-charlie")!);
      expect(alpha.getSnapshot().turn).toBe(2);
      expect(bravo.getSnapshot().phase).toBe("DESYNCED");

      // Bravo requests reconnect and adopts alpha's unattested isLocallyVerifiedNextTurn Turn 2 snapshot!
      const req = bravo.requestReconnect().outbound[0]!;
      const alphaSnap2 = alpha
        .handleMessage("peer-bravo", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      expect(alphaSnap2).toBeDefined();
      const adopt = bravo.handleMessage("peer-alpha", alphaSnap2);
      expect(adopt.violation).toBeUndefined();
      expect(adopt.snapshotApplied).toBe(true);
      expect(bravo.getSnapshot().turn).toBe(2);

      // Delta (evicted at Turn 1) MUST stay in bravo's Turn 2 roster, so the eligible remote count is STILL 3 (alpha, charlie, delta)!
      expect(bravo.getSnapshot().slots[3]!.controller).toBe("BOT");
      expect(remoteRosterOf(bravo)).toEqual(new Set<PeerId>(["peer-alpha", "peer-charlie", "peer-delta"]));
      // An evicted peer's ACK only counts when it disputes the local slots, so the rival Turn 3 ACKs carry the all-HUMAN slotsHash.
      const fakeT3State = "9".repeat(64);
      const fakeT3Chain = "8".repeat(64);
      const fakeT3Slots = computeSlotsHash(make4PeerSlots());
      expect(fakeT3Slots).not.toBe(computeSlotsHash(bravo.getSnapshot().slots));
      bravo.handleMessage("peer-alpha", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 3,
        peerId: "peer-alpha",
        stateHash: fakeT3State,
        chainHash: fakeT3Chain,
        slotsHash: fakeT3Slots
      });
      // Delta (evicted at Turn 1) left the Turn 3 roster, so its matching Turn 3 ACK MUST NOT count
      bravo.handleMessage("peer-delta", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 3,
        peerId: "peer-delta",
        stateHash: fakeT3State,
        chainHash: fakeT3Chain,
        slotsHash: fakeT3Slots
      });
      expect(bravo.getMajorityAheadAttestation()).toBeNull();
      // Charlie (still in the Turn 3 roster) completes the 2/2 majority with alpha
      bravo.handleMessage("peer-charlie", {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "STATE_HASH_ACK",
        turn: 3,
        peerId: "peer-charlie",
        stateHash: fakeT3State,
        chainHash: fakeT3Chain,
        slotsHash: fakeT3Slots
      });
      expect(bravo.getMajorityAheadAttestation()?.turn).toBe(3);
    }

    // Repro B: Honest BOT -> HUMAN restoration after adopting a majority Turn 1 snapshot with evictedAtTurn: 1
    // (Pass 28 MAJOR #3: restoration occurs on ahead Turn 2 > 1 via reconstructed currentTurnEvictedPeers, NOT non-DESYNCED same Turn 1)
    {
      const { sessions } = make4PeerSessions(80264);
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const delta = sessions.get("peer-delta")!;

      // Build rival all-HUMAN Turn 2 fork with same seed where charlie was NOT evicted
      const { sessions: humanFork } = make4PeerSessions(80264);
      const hA = humanFork.get("peer-alpha")!;
      const hB = humanFork.get("peer-bravo")!;
      const hC = humanFork.get("peer-charlie")!;
      const hD = humanFork.get("peer-delta")!;
      pumpMesh(humanFork, new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie", "peer-delta"]), [
        { from: "peer-alpha", msg: hA.submitLocalTurn([], deterministicNonce("peer-alpha", 1)).outbound[0]! },
        { from: "peer-bravo", msg: hB.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0]! },
        { from: "peer-charlie", msg: hC.submitLocalTurn([], deterministicNonce("peer-charlie", 1)).outbound[0]! },
        { from: "peer-delta", msg: hD.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0]! }
      ]);
      expect(hB.getSnapshot().turn).toBe(2);
      const bAck2Human = hB.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      const cAck2Human = hC.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;

      // Evict charlie via alpha + bravo (2/3 of non-target {alpha, bravo, delta})!
      const aV = alpha.voteBotTakeover("clan-cormac").outbound[0]!;
      const bV = bravo.voteBotTakeover("clan-cormac").outbound[0]!;
      alpha.handleMessage("peer-bravo", bV);
      bravo.handleMessage("peer-alpha", aV);
      expect(alpha.getSnapshot().slots[2]!.controller).toBe("BOT");
      expect(alpha.getSnapshot().slots[2]!.evictedAtTurn).toBe(1);

      // Delta receives majority Turn 1 ACKs from {alpha, bravo} with charlie evicted (evictedAtTurn: 1) and adopts alpha's Turn 1 snapshot
      const aAckEvicted = alpha.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      const bAckEvicted = bravo.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      delta.handleMessage("peer-alpha", aAckEvicted);
      delta.handleMessage("peer-bravo", bAckEvicted);
      const req1 = delta.requestReconnect().outbound[0]!;
      const evictedSnap1 = alpha
        .handleMessage("peer-delta", req1)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      const adoptEvicted = delta.handleMessage("peer-alpha", evictedSnap1);
      expect(adoptEvicted.violation).toBeUndefined();
      expect(adoptEvicted.snapshotApplied).toBe(true);
      expect(delta.getSnapshot().slots[2]!.controller).toBe("BOT");
      expect(delta.getSnapshot().slots[2]!.evictedAtTurn).toBe(1);

      // Now rival majority {bravo, charlie} advances to Turn 2 with charlie still HUMAN!
      // Because currentTurnEvictedPeers was reconstructed from evictedAtTurn === 1, delta accepts charlie's Turn 2 ACK and restores charlie BOT -> HUMAN!
      expect(delta.handleMessage("peer-bravo", bAck2Human).violation).toBeUndefined();
      expect(delta.handleMessage("peer-charlie", cAck2Human).violation).toBeUndefined();
      expect(delta.getMajorityAheadAttestation()?.turn).toBe(2);
      const req2 = delta.requestReconnect().outbound[0]!;
      hB.handlePeerDisconnected("peer-alpha");
      const restoredSnap2 = hB
        .handleMessage("peer-delta", req2)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      expect(restoredSnap2).toBeDefined();
      const adoptRestored = delta.handleMessage("peer-bravo", restoredSnap2);
      expect(adoptRestored.violation).toBeUndefined();
      expect(adoptRestored.snapshotApplied).toBe(true);
      expect(delta.getSnapshot().turn).toBe(2);
      expect(delta.getSnapshot().slots[2]!.controller).toBe("HUMAN");
    }
  });

  it("Carbon Pass 26 M2: handleReconnectRequest emits lastResolvedTurnReveals when msg.lastTurn <= this.state.turn - 1 (anchored at genesis on Turn 2)", () => {
    const slots3 = make4PeerSlots().slice(0, 3);
    const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
    const initialState = createInitialState(
      {
        seed: 80265,
        mapId: TWIN_FJORDS_MAP.id,
        factions: slots3.map((s) => ({ id: s.factionId, name: s.factionName, isHuman: true }))
      },
      hexMap
    );
    const make3 = (pid: PeerId) =>
      new P2PTurnSyncSession({
        roomId: ROOM_ID,
        localPeerId: pid,
        mapDefinition: TWIN_FJORDS_MAP,
        hexMap,
        slots: slots3,
        initialState
      });
    const alpha = make3("peer-alpha");
    const bravo = make3("peer-bravo");
    const charlie = make3("peer-charlie");
    const sessions = new Map<PeerId, P2PTurnSyncSession>([
      ["peer-alpha", alpha],
      ["peer-bravo", bravo],
      ["peer-charlie", charlie]
    ]);

    // Advance all 3 peers from Turn 1 -> Turn 2 cleanly
    const q1: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const pid of ["peer-alpha", "peer-bravo", "peer-charlie"] as const) {
      for (const m of sessions.get(pid)!.submitLocalTurn([], deterministicNonce(pid, 1)).outbound) {
        q1.push({ from: pid, msg: m });
      }
    }
    pumpMesh(sessions, new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie"]), q1);
    expect(alpha.getSnapshot().turn).toBe(2);
    expect(bravo.getSnapshot().turn).toBe(2);

    // On Turn 2, charlie crashes; alpha and bravo evict charlie (currentTurnEvictedPeers has charlie)
    alpha.handlePeerDisconnected("peer-charlie");
    bravo.handlePeerDisconnected("peer-charlie");
    const aV = alpha.voteBotTakeover("clan-cormac").outbound[0]!;
    const bV = bravo.voteBotTakeover("clan-cormac").outbound[0]!;
    alpha.handleMessage("peer-bravo", bV);
    bravo.handleMessage("peer-alpha", aV);

    // Both commit Turn 2; alpha receives bravo's Turn 2 reveal and advances to Turn 3, while bravo misses alpha's Turn 2 reveal
    const aC2 = alpha.submitLocalTurn([], deterministicNonce("peer-alpha", 2)).outbound[0]!;
    const bC2 = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 2)).outbound[0]!;
    alpha.handleMessage("peer-bravo", bC2);
    const bR2 = bravo.handleMessage("peer-alpha", aC2).outbound.find((m): m is TurnRevealMessage => m.type === "TURN_REVEAL")!;
    alpha.handleMessage("peer-bravo", bR2);
    expect(alpha.getSnapshot().turn).toBe(3);
    expect(bravo.getSnapshot().turn).toBe(2);

    // Bravo calls requestReconnect() -> anchored at genesis (lastTurn: 1) because currentTurnEvictedPeers.size > 0!
    const req = bravo.requestReconnect().outbound[0]!;
    expect(req.type).toBe("RECONNECT_REQUEST");
    if (req.type === "RECONNECT_REQUEST") {
      expect(req.lastTurn).toBe(1);
    }

    // Alpha responds -> MUST include Turn 2 lastResolvedTurnReveals!
    const alphaReplies = alpha.handleMessage("peer-bravo", req).outbound;
    const turn2Reveals = alphaReplies.filter(
      (m): m is TurnRevealMessage => m.type === "TURN_REVEAL" && m.turn === 2
    );
    expect(turn2Reveals.length).toBeGreaterThanOrEqual(1);

    // Delivering alpha's replies to bravo MUST resolve bravo from Turn 2 -> Turn 3!
    for (const m of alphaReplies) {
      bravo.handleMessage("peer-alpha", m);
    }
    expect(bravo.getSnapshot().turn).toBe(3);
    expect(bravo.getSnapshot().stateHash).toBe(alpha.getSnapshot().stateHash);
  });

  it("Carbon Pass 26 M3: getCurrentTurnMessages preserves local peer's current-turn takeover votes even after local eviction clears botTakeoverVotes", () => {
    const slots3 = make4PeerSlots().slice(0, 3);
    const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
    const initialState = createInitialState(
      {
        seed: 80266,
        mapId: TWIN_FJORDS_MAP.id,
        factions: slots3.map((s) => ({ id: s.factionId, name: s.factionName, isHuman: true }))
      },
      hexMap
    );
    const make3 = (pid: PeerId) =>
      new P2PTurnSyncSession({
        roomId: ROOM_ID,
        localPeerId: pid,
        mapDefinition: TWIN_FJORDS_MAP,
        hexMap,
        slots: slots3,
        initialState
      });
    const alpha = make3("peer-alpha");
    const bravo = make3("peer-bravo");

    // Charlie crashes on Turn 1; alpha & bravo commit Turn 1 and vote to evict charlie,
    // EXCEPT bravo drops alpha's VOTE_BOT_TAKEOVER packet!
    alpha.handlePeerDisconnected("peer-charlie");
    bravo.handlePeerDisconnected("peer-charlie");
    const aC1 = alpha.submitLocalTurn([], deterministicNonce("peer-alpha", 1)).outbound[0]!;
    const bC1 = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0]!;
    alpha.handleMessage("peer-bravo", bC1);
    bravo.handleMessage("peer-alpha", aC1);

    alpha.voteBotTakeover("clan-cormac"); // Dropped before reaching bravo!
    const bV = bravo.voteBotTakeover("clan-cormac").outbound[0]!;
    // Alpha receives bravo's vote -> evicts charlie on Turn 1 (clearing botTakeoverVotes.get("clan-cormac")!) and reveals Turn 1
    const aAfterVote = alpha.handleMessage("peer-bravo", bV);
    expect(alpha.getSnapshot().slots[2]!.controller).toBe("BOT");
    expect(alpha.getSnapshot().slots[2]!.evictedAtTurn).toBe(1);
    expect(bravo.getSnapshot().slots[2]!.controller).toBe("HUMAN");

    // Alpha's getCurrentTurnMessages() MUST still include VOTE_BOT_TAKEOVER(1, "clan-cormac", "peer-alpha")!
    const alphaMsgs = alpha.getCurrentTurnMessages();
    expect(
      alphaMsgs.some(
        (m) =>
          m.type === "VOTE_BOT_TAKEOVER" &&
          m.turn === 1 &&
          m.targetFactionId === "clan-cormac" &&
          m.voterPeerId === "peer-alpha"
      )
    ).toBe(true);

    // Bravo calls requestReconnect() -> receives alpha's re-emitted VOTE_BOT_TAKEOVER & reveal -> evicts charlie & both advance Turn 1 -> Turn 2!
    const req = bravo.requestReconnect().outbound[0]!;
    const alphaReply = alpha.handleMessage("peer-bravo", req).outbound;
    const bravoOutbound: P2PWireMessage[] = [];
    for (const m of alphaReply) {
      if (m.type === "SNAPSHOT_SYNC") continue;
      bravoOutbound.push(...bravo.handleMessage("peer-alpha", m).outbound);
    }
    for (const m of aAfterVote.outbound) {
      if (m.type === "TURN_REVEAL") {
        bravoOutbound.push(...bravo.handleMessage("peer-alpha", m).outbound);
      }
    }
    for (const m of bravoOutbound) {
      alpha.handleMessage("peer-bravo", m);
    }

    expect(bravo.getSnapshot().slots[2]!.controller).toBe("BOT");
    expect(bravo.getSnapshot().turn).toBe(2);
    expect(alpha.getSnapshot().turn).toBe(2);
    expect(bravo.getSnapshot().stateHash).toBe(alpha.getSnapshot().stateHash);

    // On Turn 2, Turn 1's takeover vote MUST be cleared from getCurrentTurnMessages()
    expect(alpha.getCurrentTurnMessages().some((m) => m.type === "VOTE_BOT_TAKEOVER")).toBe(false);
  });

  it("Carbon Pass 26 N2: handleSnapshotSync derives HUMAN slot connectionState strictly from local connectivity (never trusts unhashed msg.slots CONNECTED for locally-DISCONNECTED third parties)", () => {
    const slots5: PeerSlot[] = [
      ...make4PeerSlots(),
      {
        slot: 4,
        factionId: "clan-erik",
        factionName: "Clan Erik",
        controller: "HUMAN",
        peerId: "peer-echo",
        originalPeerId: "peer-echo",
        connectionState: "CONNECTED",
        botPersonality: null
      }
    ];
    const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
    const initialState = createInitialState(
      {
        seed: 80267,
        mapId: TWIN_FJORDS_MAP.id,
        factions: slots5.map((s) => ({ id: s.factionId, name: s.factionName, isHuman: true }))
      },
      hexMap
    );
    const sessions = new Map<PeerId, P2PTurnSyncSession>();
    for (const s of slots5) {
      sessions.set(
        s.peerId!,
        new P2PTurnSyncSession({
          roomId: ROOM_ID,
          localPeerId: s.peerId!,
          mapDefinition: TWIN_FJORDS_MAP,
          hexMap,
          slots: slots5,
          initialState
        })
      );
    }
    const alpha = sessions.get("peer-alpha")!;
    const bravo = sessions.get("peer-bravo")!;
    const charlie = sessions.get("peer-charlie")!;
    const delta = sessions.get("peer-delta")!;
    const echo = sessions.get("peer-echo")!;

    // Advance {alpha, bravo, charlie, delta} to Turn 2 while echo stays on Turn 1
    const eNonce = deterministicNonce("peer-echo", 1);
    const eCommit = echo.submitLocalTurn([], eNonce).outbound[0]!;
    const eReveal: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 1,
      peerId: "peer-echo",
      factionId: "clan-erik",
      commands: [],
      nonce: eNonce
    };
    const q: Array<{ from: PeerId; msg: P2PWireMessage }> = [
      { from: "peer-echo", msg: eCommit },
      { from: "peer-echo", msg: eReveal }
    ];
    for (const pid of ["peer-alpha", "peer-bravo", "peer-charlie", "peer-delta"] as const) {
      for (const m of sessions.get(pid)!.submitLocalTurn([], deterministicNonce(pid, 1)).outbound) {
        q.push({ from: pid, msg: m });
      }
    }
    pumpMesh(sessions, new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie", "peer-delta"]), q);
    expect(bravo.getSnapshot().turn).toBe(2);
    expect(echo.getSnapshot().turn).toBe(1);

    // Alpha crashes locally on echo (DISCONNECTED) -> echo's coordinator is now peer-bravo!
    echo.handlePeerDisconnected("peer-alpha");
    expect(echo.getSnapshot().coordinatorPeerId).toBe("peer-bravo");

    // Majority {bravo, charlie, delta} attest Turn 2 (3/4 remote peers)
    for (const p of [bravo, charlie, delta]) {
      const ack = p.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      echo.handleMessage(p.getSnapshot().localPeerId, ack);
    }
    const req = echo.requestReconnect().outbound[0]!;
    // Bravo's Turn 2 snapshot still claims peer-alpha is CONNECTED in unhashed msg.slots!
    const bravoSnap2 = bravo
      .handleMessage("peer-echo", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(bravoSnap2.slots.find((s) => s.peerId === "peer-alpha")?.connectionState).toBe("CONNECTED");

    // Echo adopts bravo's Turn 2 snapshot -> peer-alpha MUST stay DISCONNECTED, coordinatorPeerId MUST stay peer-bravo, and NO bogus migratedCoordinator: "peer-alpha"!
    const res = echo.handleMessage("peer-bravo", bravoSnap2);
    expect(res.violation).toBeUndefined();
    expect(res.snapshotApplied).toBe(true);
    expect(echo.getSnapshot().slots.find((s) => s.peerId === "peer-alpha")?.connectionState).toBe("DISCONNECTED");
    expect(echo.getSnapshot().coordinatorPeerId).toBe("peer-bravo");
    expect(res.migratedCoordinator).not.toBe("peer-alpha");
    expect(alpha.getSnapshot().turn).toBe(2);
  });

  it("Carbon Pass 26 N3: tryResolveVerifiedNextTurnFromDesync flushes ungossiped verified reveals before resolveCurrentTurn", () => {
    const slots3 = make4PeerSlots().slice(0, 3);
    const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
    const initialState = createInitialState(
      {
        seed: 80268,
        mapId: TWIN_FJORDS_MAP.id,
        factions: slots3.map((s) => ({ id: s.factionId, name: s.factionName, isHuman: true }))
      },
      hexMap
    );
    const make3 = (pid: PeerId) =>
      new P2PTurnSyncSession({
        roomId: ROOM_ID,
        localPeerId: pid,
        mapDefinition: TWIN_FJORDS_MAP,
        hexMap,
        slots: slots3,
        initialState
      });
    const alpha = make3("peer-alpha");
    const bravo = make3("peer-bravo");
    const charlie = make3("peer-charlie");

    const aC = alpha.submitLocalTurn([], deterministicNonce("peer-alpha", 1)).outbound[0]!;
    const bC = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0]!;
    const cC = charlie.submitLocalTurn([], deterministicNonce("peer-charlie", 1)).outbound[0]!;

    // Alpha poisons bravo into DESYNCED BEFORE bravo receives commits/reveals so bravo does NOT gossip remote reveals while DESYNCED
    bravo.handleMessage("peer-alpha", {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 1,
      peerId: "peer-alpha",
      stateHash: "1".repeat(64),
      chainHash: "2".repeat(64),
      slotsHash: computeSlotsHash(bravo.getSnapshot().slots)
    });
    expect(bravo.getSnapshot().phase).toBe("DESYNCED");

    // Alpha & charlie exchange commits and emit reveals
    const aR = alpha
      .handleMessage("peer-bravo", bC)
      .outbound.concat(alpha.handleMessage("peer-charlie", cC).outbound)
      .find((m): m is TurnRevealMessage => m.type === "TURN_REVEAL")!;
    const cR = charlie
      .handleMessage("peer-alpha", aC)
      .outbound.concat(charlie.handleMessage("peer-bravo", bC).outbound)
      .find((m): m is TurnRevealMessage => m.type === "TURN_REVEAL")!;

    // Bravo receives commits & reveals while DESYNCED (so neither aR nor cR is gossiped yet!)
    bravo.handleMessage("peer-alpha", aC);
    bravo.handleMessage("peer-charlie", cC);
    const bOutOnAR = bravo.handleMessage("peer-alpha", aR).outbound;
    const bOutOnCR = bravo.handleMessage("peer-charlie", cR).outbound;
    expect(bOutOnAR.some((m) => m.type === "TURN_REVEAL" && m.peerId === "peer-alpha")).toBe(false);
    expect(bOutOnCR.some((m) => m.type === "TURN_REVEAL" && m.peerId === "peer-charlie")).toBe(false);

    // Charlie resolves Turn 1 -> Turn 2 using bravo's reveal (construct bravo's reveal deterministically)
    const bR: TurnRevealMessage = {
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "TURN_REVEAL",
      turn: 1,
      peerId: "peer-bravo",
      factionId: "clan-bjorn",
      commands: [],
      nonce: deterministicNonce("peer-bravo", 1)
    };
    charlie.handleMessage("peer-alpha", aR);
    charlie.handleMessage("peer-bravo", bR);
    expect(charlie.getSnapshot().turn).toBe(2);

    // Charlie sends Turn 2 STATE_HASH_ACK to bravo -> triggers tryResolveVerifiedNextTurnFromDesync!
    const cAck2 = charlie.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    const resolveRes = bravo.handleMessage("peer-charlie", cAck2);
    expect(resolveRes.violation).toBeUndefined();
    expect(bravo.getSnapshot().turn).toBe(2);

    // Outbound MUST flush ungossiped verified reveals (alpha & charlie) as well as bravo's own reveal!
    const flushedReveals = resolveRes.outbound.filter(
      (m): m is TurnRevealMessage => m.type === "TURN_REVEAL" && m.turn === 1
    );
    expect(flushedReveals.map((r) => r.peerId).sort()).toEqual(["peer-alpha", "peer-bravo", "peer-charlie"]);
  });

  it("Carbon Pass 26 m1: areSnapshotSlotsImmutableCompatible pins evictedAtTurn on BOT -> BOT slots when !hasTurnMajority", () => {
    const slots3 = make4PeerSlots().slice(0, 3);
    const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
    const initialState = createInitialState(
      {
        seed: 80269,
        mapId: TWIN_FJORDS_MAP.id,
        factions: slots3.map((s) => ({ id: s.factionId, name: s.factionName, isHuman: true }))
      },
      hexMap
    );
    const make3 = (pid: PeerId) =>
      new P2PTurnSyncSession({
        roomId: ROOM_ID,
        localPeerId: pid,
        mapDefinition: TWIN_FJORDS_MAP,
        hexMap,
        slots: slots3,
        initialState
      });
    const alpha = make3("peer-alpha");
    const bravo = make3("peer-bravo");

    // Evict charlie on Turn 1 across alpha & bravo (evictedAtTurn: 1), advance to Turn 2, and exchange Turn 2 ACKs so charlie's eviction is confirmed (remoteHumanCount === 1)
    alpha.handlePeerDisconnected("peer-charlie");
    bravo.handlePeerDisconnected("peer-charlie");
    const aV = alpha.voteBotTakeover("clan-cormac").outbound[0]!;
    const bV = bravo.voteBotTakeover("clan-cormac").outbound[0]!;
    alpha.handleMessage("peer-bravo", bV);
    bravo.handleMessage("peer-alpha", aV);

    const aC1 = alpha.submitLocalTurn([], deterministicNonce("peer-alpha", 1)).outbound[0]!;
    const bC1 = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0]!;
    const aR1 = alpha.handleMessage("peer-bravo", bC1).outbound.find((m): m is TurnRevealMessage => m.type === "TURN_REVEAL")!;
    const bR1 = bravo.handleMessage("peer-alpha", aC1).outbound.find((m): m is TurnRevealMessage => m.type === "TURN_REVEAL")!;
    const aT2Out = alpha.handleMessage("peer-bravo", bR1).outbound;
    const bT2Out = bravo.handleMessage("peer-alpha", aR1).outbound;
    for (const m of aT2Out) {
      if (m.type === "STATE_HASH_ACK") bravo.handleMessage("peer-alpha", m);
    }
    for (const m of bT2Out) {
      if (m.type === "STATE_HASH_ACK") alpha.handleMessage("peer-bravo", m);
    }
    expect(alpha.getSnapshot().turn).toBe(2);
    expect(bravo.getSnapshot().turn).toBe(2);
    expect(bravo.getSnapshot().slots[2]!.evictedAtTurn).toBe(1);

    // Alpha advances Turn 2 -> Turn 3 while bravo stays on Turn 2
    const aC2 = alpha.submitLocalTurn([], deterministicNonce("peer-alpha", 2)).outbound[0]!;
    const bC2 = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 2)).outbound[0]!;
    alpha.handleMessage("peer-bravo", bC2);
    const bR2 = bravo.handleMessage("peer-alpha", aC2).outbound.find((m): m is TurnRevealMessage => m.type === "TURN_REVEAL")!;
    alpha.handleMessage("peer-bravo", bR2);
    expect(alpha.getSnapshot().turn).toBe(3);

    // Bravo requests reconnect and receives an unattested Turn 3 snapshot (remoteHumanCount === 1, !hasTurnMajority) where alpha tampers charlie's BOT slot evictedAtTurn from 1 -> 3!
    const req = bravo.requestReconnect().outbound[0]!;
    const alphaSnap3 = alpha
      .handleMessage("peer-bravo", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    const tamperedSnap3: SnapshotSyncMessage = {
      ...alphaSnap3,
      slots: alphaSnap3.slots.map((s) =>
        s.factionId === "clan-cormac" ? { ...s, evictedAtTurn: 3 } : s
      )
    };
    const res = bravo.handleMessage("peer-alpha", tamperedSnap3);
    expect(res.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(bravo.getSnapshot().turn).toBe(2);
    expect(bravo.getSnapshot().slots[2]!.evictedAtTurn).toBe(1);
  });

  it("Carbon Pass 27 MAJOR #1: retains & re-admits evictedAtTurn === turn - 1 eligibility upon DESYNCED entry (Path A & Path B)", () => {
    const buildHumanTurn2Fork = (seed: number) => {
      const { sessions } = make4PeerSessions(seed);
      const a = sessions.get("peer-alpha")!;
      const b = sessions.get("peer-bravo")!;
      const c = sessions.get("peer-charlie")!;
      const d = sessions.get("peer-delta")!;
      const aC1 = a.submitLocalTurn([], deterministicNonce("peer-alpha", 1)).outbound[0] as TurnCommitMessage;
      const bC1 = b.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0] as TurnCommitMessage;
      const cC1 = c
        .submitLocalTurn([{ type: "RECORD_DEED", factionId: "clan-cormac", renownDelta: 5 }], deterministicNonce("peer-charlie", 1))
        .outbound[0] as TurnCommitMessage;
      const dC1 = d.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0] as TurnCommitMessage;
      pumpMesh(sessions, new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie", "peer-delta"]), [
        { from: "peer-alpha", msg: aC1 },
        { from: "peer-bravo", msg: bC1 },
        { from: "peer-charlie", msg: cC1 },
        { from: "peer-delta", msg: dC1 }
      ]);
      expect(b.getSnapshot().turn).toBe(2);
      expect(c.getSnapshot().turn).toBe(2);
      const bAck2 = b.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      const cAck2 = c.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      return { b, c, bAck2, cAck2 };
    };

    const advanceConfirmedBotTurn2 = (seed: number) => {
      const { sessions } = make4PeerSessions(seed);
      const a = sessions.get("peer-alpha")!;
      const b = sessions.get("peer-bravo")!;
      const d = sessions.get("peer-delta")!;
      const aV = a.voteBotTakeover("clan-cormac").outbound[0]!;
      const bV = b.voteBotTakeover("clan-cormac").outbound[0]!;
      const dV = d.voteBotTakeover("clan-cormac").outbound[0]!;
      const aC1 = a.submitLocalTurn([], deterministicNonce("peer-alpha", 1)).outbound[0] as TurnCommitMessage;
      const bC1 = b.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0] as TurnCommitMessage;
      const dC1 = d.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0] as TurnCommitMessage;
      pumpMesh(sessions, new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-delta"]), [
        { from: "peer-alpha", msg: aV },
        { from: "peer-bravo", msg: bV },
        { from: "peer-delta", msg: dV },
        { from: "peer-alpha", msg: aC1 },
        { from: "peer-bravo", msg: bC1 },
        { from: "peer-delta", msg: dC1 }
      ]);
      expect(d.getSnapshot().turn).toBe(2);
      expect(d.getSnapshot().phase).toBe("PLANNING");
      expect(d.getSnapshot().slots[2]!.controller).toBe("BOT");
      expect(d.getSnapshot().slots[2]!.evictedAtTurn).toBe(1);
      expect(remoteRosterOf(d)).toEqual(new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie"]));
      const internal = d as unknown as {
        aheadAckByPeer: Map<PeerId, Map<number, unknown>>;
      };
      return { a, b, d, internal };
    };

    // Path A — Order 1: confirmed PLANNING delta receives cAck2_human FIRST (cached without triggering DESYNCED/majority), then bAck2_human -> immediately forms {bravo, charlie} 2/3 majority and recovers S2_human!
    {
      const seed = 80271;
      const human = buildHumanTurn2Fork(seed);
      const { d } = advanceConfirmedBotTurn2(seed);
      expect(d.getSnapshot().stateHash).not.toBe(human.b.getSnapshot().stateHash);

      const cRes = d.handleMessage("peer-charlie", human.cAck2);
      expect(cRes.violation).toBeUndefined();
      expect(d.getSnapshot().phase).toBe("PLANNING");
      expect(d.hasMajorityAheadAck()).toBe(false);

      const bRes = d.handleMessage("peer-bravo", human.bAck2);
      expect(bRes.violation?.code).toBe("DESYNC_DETECTED");
      expect(d.getSnapshot().phase).toBe("DESYNCED");
      expect(isRemotePeerConnectedOn(d, "peer-charlie")).toBe(true);
      const maj = d.getMajorityAheadAttestation();
      expect(maj).not.toBeNull();
      expect(maj!.turn).toBe(2);
      expect(maj!.stateHash).toBe(human.b.getSnapshot().stateHash);
      expect(maj!.attestors).toEqual(["peer-bravo", "peer-charlie"]);

      const req = d.requestReconnect().outbound[0] as ReconnectRequestMessage;
      expect(req.lastTurn).toBe(1);
      const bSnap = human.b
        .handleMessage("peer-delta", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      const applyRes = d.handleMessage("peer-bravo", bSnap);
      expect(applyRes.violation).toBeUndefined();
      expect(applyRes.snapshotApplied).toBe(true);
      expect(d.getSnapshot().phase).toBe("PLANNING");
      expect(d.getSnapshot().stateHash).toBe(human.b.getSnapshot().stateHash);
      expect(d.getSnapshot().slots[2]!.controller).toBe("HUMAN");
    }

    // Path A — Order 2: bAck2_human arrives FIRST (enters DESYNCED), then cAck2_human arrives -> forms {bravo, charlie} 2/3 majority via the Turn 2 roster and recovers S2_human!
    {
      const seed = 80272;
      const human = buildHumanTurn2Fork(seed);
      const { d } = advanceConfirmedBotTurn2(seed);

      const bRes = d.handleMessage("peer-bravo", human.bAck2);
      expect(bRes.violation?.code).toBe("DESYNC_DETECTED");
      expect(d.getSnapshot().phase).toBe("DESYNCED");
      expect(d.hasMajorityAheadAck()).toBe(false);

      const cRes = d.handleMessage("peer-charlie", human.cAck2);
      expect(cRes.violation).toBeUndefined();
      const maj = d.getMajorityAheadAttestation();
      expect(maj).not.toBeNull();
      expect(maj!.stateHash).toBe(human.b.getSnapshot().stateHash);
      expect(maj!.attestors).toEqual(["peer-bravo", "peer-charlie"]);

      const req = d.requestReconnect().outbound[0] as ReconnectRequestMessage;
      human.c.handlePeerDisconnected("peer-alpha");
      const cSnap = human.c
        .handleMessage("peer-delta", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      expect(cSnap).toBeDefined();
      const applyRes = d.handleMessage("peer-charlie", cSnap);
      expect(applyRes.violation).toBeUndefined();
      expect(applyRes.snapshotApplied).toBe(true);
      expect(d.getSnapshot().stateHash).toBe(human.b.getSnapshot().stateHash);
      expect(d.getSnapshot().slots[2]!.controller).toBe("HUMAN");
    }

    // Path A — Pre-confirmation cached ACK: cAck2_human arrives BEFORE verifyAckAgainstChain confirms S2_bot -> confirmation MUST NOT delete charlie's Turn 2 ACK!
    {
      const seed = 80273;
      const human = buildHumanTurn2Fork(seed);
      const { sessions } = make4PeerSessions(seed);
      const a = sessions.get("peer-alpha")!;
      const b = sessions.get("peer-bravo")!;
      const d = sessions.get("peer-delta")!;
      const aV = a.voteBotTakeover("clan-cormac").outbound[0]!;
      const bV = b.voteBotTakeover("clan-cormac").outbound[0]!;
      const dV = d.voteBotTakeover("clan-cormac").outbound[0]!;
      const aC1 = a.submitLocalTurn([], deterministicNonce("peer-alpha", 1)).outbound[0] as TurnCommitMessage;
      const bC1 = b.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0] as TurnCommitMessage;
      const dC1 = d.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0] as TurnCommitMessage;
      for (const s of [a, b, d]) {
        for (const [from, msg] of [
          ["peer-alpha", aV],
          ["peer-bravo", bV],
          ["peer-delta", dV],
          ["peer-alpha", aC1],
          ["peer-bravo", bC1],
          ["peer-delta", dC1]
        ] as const) {
          if (from !== s.getSnapshot().localPeerId) s.handleMessage(from, msg);
        }
      }
      const aR1: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-alpha",
        factionId: "clan-alf",
        commands: [],
        nonce: deterministicNonce("peer-alpha", 1)
      };
      const bR1: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-bravo",
        factionId: "clan-bjorn",
        commands: [],
        nonce: deterministicNonce("peer-bravo", 1)
      };
      const dR1: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-delta",
        factionId: "clan-dag",
        commands: [],
        nonce: deterministicNonce("peer-delta", 1)
      };
      a.handleMessage("peer-bravo", bR1);
      a.handleMessage("peer-delta", dR1);
      b.handleMessage("peer-alpha", aR1);
      b.handleMessage("peer-delta", dR1);
      d.handleMessage("peer-alpha", aR1);
      d.handleMessage("peer-bravo", bR1);
      expect(d.getSnapshot().turn).toBe(2);

      // Charlie (evicted at Turn 1, still in the Turn 2 roster) sends cAck2_human
      expect(d.handleMessage("peer-charlie", human.cAck2).violation).toBeUndefined();
      // Now alpha & bravo confirm S2_bot -> confirmation MUST keep charlie's Turn 2 ACK!
      const aAck2Bot = a.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      const bAck2Bot = b.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      expect(d.handleMessage("peer-alpha", aAck2Bot).violation).toBeUndefined();
      expect(d.handleMessage("peer-bravo", bAck2Bot).violation).toBeUndefined();
      const internal = d as unknown as {
        aheadAckByPeer: Map<PeerId, Map<number, unknown>>;
      };
      expect(internal.aheadAckByPeer.get("peer-charlie")?.has(2)).toBe(true);

      // Now bravo sends rival bAck2_human -> enters DESYNCED & immediately forms {bravo, charlie} 2/3 majority!
      expect(d.handleMessage("peer-bravo", human.bAck2).violation?.code).toBe("DESYNC_DETECTED");
      expect(d.getMajorityAheadAttestation()?.stateHash).toBe(human.b.getSnapshot().stateHash);
    }

    // Path B: delta receives confirmed Turn 2 SNAPSHOT_SYNC(S2_bot) from alpha (hasTurnMajorityConfirmation === true),
    // retaining pre-snapshot cAck2_human AND charlie's connectedness -> bAck2_human triggers DESYNCED & immediately forms {bravo, charlie} 2/3 majority!
    {
      const seed = 80274;
      const human = buildHumanTurn2Fork(seed);
      const bot = advanceConfirmedBotTurn2(seed);
      const { sessions: lagSessions } = make4PeerSessions(seed);
      const lagDelta = lagSessions.get("peer-delta")!;

      // Pre-snapshot: charlie (still HUMAN at Turn 1 on lagDelta) sends cAck2_human; alpha & bravo send S2_bot Turn 2 ACKs
      expect(lagDelta.handleMessage("peer-charlie", human.cAck2).violation).toBeUndefined();
      const aAck2Bot = bot.a.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      const bAck2Bot = bot.b.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      expect(lagDelta.handleMessage("peer-alpha", aAck2Bot).violation).toBeUndefined();
      expect(lagDelta.handleMessage("peer-bravo", bAck2Bot).violation).toBeUndefined();
      expect(lagDelta.getMajorityAheadAttestation()?.stateHash).toBe(bot.a.getSnapshot().stateHash);

      const reqBot = lagDelta.requestReconnect().outbound[0] as ReconnectRequestMessage;
      const aSnap2Bot = bot.a
        .handleMessage("peer-delta", reqBot)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      const applyBot = lagDelta.handleMessage("peer-alpha", aSnap2Bot);
      expect(applyBot.violation).toBeUndefined();
      expect(applyBot.snapshotApplied).toBe(true);
      expect(lagDelta.getSnapshot().turn).toBe(2);
      expect(lagDelta.getSnapshot().phase).toBe("PLANNING");
      expect(lagDelta.getSnapshot().slots[2]!.controller).toBe("BOT");
      expect(lagDelta.getSnapshot().slots[2]!.evictedAtTurn).toBe(1);

      expect(remoteRosterOf(lagDelta)).toEqual(new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie"]));
      expect(lagDelta.hasMajorityAheadAck()).toBe(false);

      // Rival bAck2_human arrives -> enters DESYNCED, counts charlie via the Turn 2 roster (connected!), forms {bravo, charlie} 2/3 majority & recovers S2_human!
      expect(lagDelta.handleMessage("peer-bravo", human.bAck2).violation?.code).toBe("DESYNC_DETECTED");
      expect(isRemotePeerConnectedOn(lagDelta, "peer-charlie")).toBe(true);
      const maj = lagDelta.getMajorityAheadAttestation();
      expect(maj?.stateHash).toBe(human.b.getSnapshot().stateHash);
      expect(maj?.attestors).toEqual(["peer-bravo", "peer-charlie"]);

      const reqHuman = lagDelta.requestReconnect().outbound[0] as ReconnectRequestMessage;
      const bSnapHuman = human.b
        .handleMessage("peer-delta", reqHuman)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      const applyHuman = lagDelta.handleMessage("peer-bravo", bSnapHuman);
      expect(applyHuman.violation).toBeUndefined();
      expect(applyHuman.snapshotApplied).toBe(true);
      expect(lagDelta.getSnapshot().stateHash).toBe(human.b.getSnapshot().stateHash);
      expect(lagDelta.getSnapshot().slots[2]!.controller).toBe("HUMAN");
    }

    // Pruning check: once S2_bot advances to Turn 3 (evictedAtTurn === 1 < 3 - 1), pruneAheadAcks(3) drops charlie and DESYNCED at Turn 3 does NOT re-admit charlie!
    {
      const seed = 80275;
      const human = buildHumanTurn2Fork(seed);
      const { a, b, d, internal } = advanceConfirmedBotTurn2(seed);
      expect(d.handleMessage("peer-charlie", human.cAck2).violation).toBeUndefined();
      expect(internal.aheadAckByPeer.get("peer-charlie")?.has(2)).toBe(true);

      const aC2 = a.submitLocalTurn([], deterministicNonce("peer-alpha", 2)).outbound[0] as TurnCommitMessage;
      const bC2 = b.submitLocalTurn([], deterministicNonce("peer-bravo", 2)).outbound[0] as TurnCommitMessage;
      const dC2 = d.submitLocalTurn([], deterministicNonce("peer-delta", 2)).outbound[0] as TurnCommitMessage;
      const sessions3 = new Map<PeerId, P2PTurnSyncSession>([
        ["peer-alpha", a],
        ["peer-bravo", b],
        ["peer-delta", d]
      ]);
      pumpMesh(sessions3, new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-delta"]), [
        { from: "peer-alpha", msg: aC2 },
        { from: "peer-bravo", msg: bC2 },
        { from: "peer-delta", msg: dC2 }
      ]);
      expect(d.getSnapshot().turn).toBe(3);
      expect(internal.aheadAckByPeer.has("peer-charlie")).toBe(false);
    }
  });

  it("Carbon Pass 27 MAJOR #3: voteBotTakeover and handleVoteBotTakeover invoke tryResolveVerifiedNextTurnFromDesync to unfreeze DESYNCED peer on Turn 1 -> Turn 2", () => {
    const make5Sessions = (seed: number) => {
      const slots5: PeerSlot[] = [
        ...make4PeerSlots(),
        {
          slot: 4,
          factionId: "clan-erik",
          factionName: "Clan Erik",
          controller: "HUMAN",
          peerId: "peer-echo",
          originalPeerId: "peer-echo",
          connectionState: "CONNECTED",
          botPersonality: null
        }
      ];
      const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
      const initialState = createInitialState(
        {
          seed,
          mapId: TWIN_FJORDS_MAP.id,
          factions: slots5.map((s) => ({ id: s.factionId, name: s.factionName, isHuman: true }))
        },
        hexMap
      );
      const sessions = new Map<PeerId, P2PTurnSyncSession>();
      for (const s of slots5) {
        sessions.set(
          s.peerId!,
          new P2PTurnSyncSession({
            roomId: ROOM_ID,
            localPeerId: s.peerId!,
            mapDefinition: TWIN_FJORDS_MAP,
            hexMap,
            slots: slots5,
            initialState
          })
        );
      }
      return { sessions };
    };

    const runScenario = (seed: number, triggerViaLocalVote: boolean) => {
      const { sessions } = make5Sessions(seed);
      const alpha = sessions.get("peer-alpha")!;
      const bravo = sessions.get("peer-bravo")!;
      const charlie = sessions.get("peer-charlie")!;
      const echo = sessions.get("peer-echo")!;

      // 1. All 4 non-crashed peers {alpha, bravo, charlie, echo} submit Turn 1 commits; delta is crashed
      const aC1 = alpha.submitLocalTurn([], deterministicNonce("peer-alpha", 1)).outbound[0] as TurnCommitMessage;
      const bC1 = bravo.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0] as TurnCommitMessage;
      const cC1 = charlie.submitLocalTurn([], deterministicNonce("peer-charlie", 1)).outbound[0] as TurnCommitMessage;
      const eC1 = echo.submitLocalTurn([], deterministicNonce("peer-echo", 1)).outbound[0] as TurnCommitMessage;

      // 2. Byzantine echo poisons charlie into DESYNCED at Turn 1 before remote commits/reveals arrive
      expect(
        charlie.handleMessage("peer-echo", {
          protocolVersion: MP_PROTOCOL_VERSION,
          roomId: ROOM_ID,
          type: "STATE_HASH_ACK",
          turn: 1,
          peerId: "peer-echo",
          stateHash: "e".repeat(64),
          chainHash: "f".repeat(64),
          slotsHash: computeSlotsHash(charlie.getSnapshot().slots)
        }).violation?.code
      ).toBe("DESYNC_DETECTED");
      expect(charlie.getSnapshot().phase).toBe("DESYNCED");

      const aR1: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-alpha",
        factionId: "clan-alf",
        commands: [],
        nonce: deterministicNonce("peer-alpha", 1)
      };
      const bR1: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-bravo",
        factionId: "clan-bjorn",
        commands: [],
        nonce: deterministicNonce("peer-bravo", 1)
      };
      const cR1: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-charlie",
        factionId: "clan-cormac",
        commands: [],
        nonce: deterministicNonce("peer-charlie", 1)
      };
      const eR1: TurnRevealMessage = {
        protocolVersion: MP_PROTOCOL_VERSION,
        roomId: ROOM_ID,
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-echo",
        factionId: "clan-erik",
        commands: [],
        nonce: deterministicNonce("peer-echo", 1)
      };

      // 3. alpha & bravo evict crashed delta (with 3rd vote from echo) and advance to Turn 2
      const aVote = alpha.voteBotTakeover("clan-dag").outbound[0]!;
      const bVote = bravo.voteBotTakeover("clan-dag").outbound[0]!;
      const eVote = echo.voteBotTakeover("clan-dag").outbound[0]!;
      for (const peer of [alpha, bravo]) {
        const pid = peer.getSnapshot().localPeerId;
        for (const [from, msg] of [
          ["peer-alpha", aVote],
          ["peer-bravo", bVote],
          ["peer-echo", eVote],
          ["peer-alpha", aC1],
          ["peer-bravo", bC1],
          ["peer-charlie", cC1],
          ["peer-echo", eC1],
          ["peer-alpha", aR1],
          ["peer-bravo", bR1],
          ["peer-charlie", cR1],
          ["peer-echo", eR1]
        ] as const) {
          if (from !== pid) peer.handleMessage(from, msg);
        }
      }
      expect(alpha.getSnapshot().turn).toBe(2);
      expect(bravo.getSnapshot().turn).toBe(2);

      const aAck2 = alpha.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      const bAck2 = bravo.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;

      // 4. Charlie receives all 3 remote commits & reveals while DESYNCED (so none are gossiped yet) + Turn 2 ACKs from {alpha, bravo} (2/4 remote -> not 3/4 majority)
      charlie.handleMessage("peer-alpha", aC1);
      charlie.handleMessage("peer-bravo", bC1);
      charlie.handleMessage("peer-echo", eC1);
      expect(charlie.handleMessage("peer-alpha", aR1).outbound.some((m) => m.type === "TURN_REVEAL")).toBe(false);
      expect(charlie.handleMessage("peer-bravo", bR1).outbound.some((m) => m.type === "TURN_REVEAL")).toBe(false);
      expect(charlie.handleMessage("peer-echo", eR1).outbound.some((m) => m.type === "TURN_REVEAL")).toBe(false);
      charlie.handleMessage("peer-alpha", aAck2);
      charlie.handleMessage("peer-bravo", bAck2);
      expect(charlie.getSnapshot().phase).toBe("DESYNCED");
      expect(charlie.getSnapshot().turn).toBe(1);

      // 5. Deliver the 3 takeover votes evicting crashed delta; the 3rd vote triggers either voteBotTakeover or handleVoteBotTakeover!
      let finalRes: ReturnType<P2PTurnSyncSession["voteBotTakeover"]>;
      if (triggerViaLocalVote) {
        charlie.handleMessage("peer-alpha", aVote);
        charlie.handleMessage("peer-bravo", bVote);
        expect(charlie.getSnapshot().turn).toBe(1);
        finalRes = charlie.voteBotTakeover("clan-dag");
      } else {
        charlie.voteBotTakeover("clan-dag");
        charlie.handleMessage("peer-alpha", aVote);
        expect(charlie.getSnapshot().turn).toBe(1);
        finalRes = charlie.handleMessage("peer-bravo", bVote);
      }

      expect(finalRes.violation).toBeUndefined();
      expect(finalRes.turnResolved).toBeDefined();
      expect(charlie.getSnapshot().phase).toBe("PLANNING");
      expect(charlie.getSnapshot().turn).toBe(2);
      expect(charlie.getSnapshot().stateHash).toBe(alpha.getSnapshot().stateHash);

      const emittedAcks = finalRes.outbound.filter((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK");
      expect(emittedAcks).toHaveLength(1);
      expect(emittedAcks[0]!.turn).toBe(2);

      const flushedReveals = finalRes.outbound.filter(
        (m): m is TurnRevealMessage => m.type === "TURN_REVEAL" && m.turn === 1
      );
      expect(flushedReveals.map((r) => r.peerId).sort()).toEqual([
        "peer-alpha",
        "peer-bravo",
        "peer-charlie",
        "peer-echo"
      ]);
    };

    runScenario(80276, true);
    runScenario(80277, false);
  });

  it("Carbon Pass 28 MAJOR #1 (Subcases A & B): recovers non-DESYNCED ahead-turn rival fork across confirmed prev-turn eviction via prevTurnEvictedSlotPeers", () => {
    const make5PeerSlots = (): PeerSlot[] => [
      ...make4PeerSlots(),
      {
        slot: 4,
        factionId: "clan-erik",
        factionName: "Clan Erik",
        controller: "HUMAN",
        peerId: "peer-echo",
        originalPeerId: "peer-echo",
        connectionState: "CONNECTED",
        botPersonality: null
      }
    ];

    const make5PeerSessions = (seed: number) => {
      const slots = make5PeerSlots();
      const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
      const initialState = createInitialState(
        {
          seed,
          mapId: TWIN_FJORDS_MAP.id,
          factions: slots.map((s) => ({ id: s.factionId, name: s.factionName, isHuman: true }))
        },
        hexMap
      );
      const sessions = new Map<PeerId, P2PTurnSyncSession>();
      for (const s of slots) {
        sessions.set(
          s.peerId!,
          new P2PTurnSyncSession({
            roomId: ROOM_ID,
            localPeerId: s.peerId!,
            mapDefinition: TWIN_FJORDS_MAP,
            hexMap,
            slots,
            initialState
          })
        );
      }
      return { sessions, slots };
    };

    // Subcase A (N=4, f=1): delta is PLANNING at Turn 2 (charlie confirmed evicted at Turn 1, still in the Turn 2 roster).
    // Rival all-HUMAN fork {bravo, charlie} advances to Turn 3 -> delta MUST detect 2/3 majority in PLANNING, anchor at Turn 1, and adopt charlie's Turn 3 SNAPSHOT_SYNC!
    {
      const seed = 80281;
      const { sessions: humanSessions } = make4PeerSessions(seed);
      const hA = humanSessions.get("peer-alpha")!;
      const hB = humanSessions.get("peer-bravo")!;
      const hC = humanSessions.get("peer-charlie")!;
      const hD = humanSessions.get("peer-delta")!;
      const all4 = new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie", "peer-delta"]);
      for (const turn of [1, 2]) {
        const cA = hA.submitLocalTurn([], deterministicNonce("peer-alpha", turn)).outbound[0] as TurnCommitMessage;
        const cB = hB.submitLocalTurn([], deterministicNonce("peer-bravo", turn)).outbound[0] as TurnCommitMessage;
        const cC = hC
          .submitLocalTurn(
            turn === 1 ? [{ type: "RECORD_DEED", factionId: "clan-cormac", renownDelta: 5 }] : [],
            deterministicNonce("peer-charlie", turn)
          )
          .outbound[0] as TurnCommitMessage;
        const cD = hD.submitLocalTurn([], deterministicNonce("peer-delta", turn)).outbound[0] as TurnCommitMessage;
        pumpMesh(humanSessions, all4, [
          { from: "peer-alpha", msg: cA },
          { from: "peer-bravo", msg: cB },
          { from: "peer-charlie", msg: cC },
          { from: "peer-delta", msg: cD }
        ]);
      }
      expect(hB.getSnapshot().turn).toBe(3);
      expect(hC.getSnapshot().turn).toBe(3);
      const bAck3 = hB.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      const cAck3 = hC.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;

      const { sessions: botSessions } = make4PeerSessions(seed);
      const bA = botSessions.get("peer-alpha")!;
      const bB = botSessions.get("peer-bravo")!;
      const bD = botSessions.get("peer-delta")!;
      const botSet = new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-delta"]);
      pumpMesh(botSessions, botSet, [
        { from: "peer-alpha", msg: bA.voteBotTakeover("clan-cormac").outbound[0]! },
        { from: "peer-bravo", msg: bB.voteBotTakeover("clan-cormac").outbound[0]! },
        { from: "peer-delta", msg: bD.voteBotTakeover("clan-cormac").outbound[0]! },
        { from: "peer-alpha", msg: bA.submitLocalTurn([], deterministicNonce("peer-alpha", 1)).outbound[0]! },
        { from: "peer-bravo", msg: bB.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0]! },
        { from: "peer-delta", msg: bD.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0]! }
      ]);
      expect(bD.getSnapshot().turn).toBe(2);
      expect(bD.getSnapshot().phase).toBe("PLANNING");
      expect(bD.getSnapshot().slots[2]!.controller).toBe("BOT");
      expect(bD.getSnapshot().slots[2]!.evictedAtTurn).toBe(1);
      expect(remoteRosterOf(bD)).toEqual(new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie"]));

      // Receive Turn 3 ACKs while PLANNING (NOT DESYNCED!)
      expect(bD.handleMessage("peer-bravo", bAck3).violation).toBeUndefined();
      expect(bD.getSnapshot().phase).toBe("PLANNING");
      expect(bD.hasMajorityAheadAck()).toBe(false);

      // charlie left the Turn 3 roster (evictedAtTurn 1 = turn - 2), so its Turn 3 ACK MUST NOT count
      const cIgnored = bD.handleMessage("peer-charlie", cAck3);
      expect(cIgnored.violation).toBeUndefined();
      expect(bD.hasMajorityAheadAck()).toBe(false);

      // alpha's Turn 3 ACK completes the Turn 3 majority of {alpha, bravo} and re-emits the request anchored at Turn 1
      const aAck3 = hA.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      const preReq = bD.requestReconnect().outbound[0] as ReconnectRequestMessage;
      expect(preReq.lastTurn).toBe(2);
      const aAckRes = bD.handleMessage("peer-alpha", aAck3);
      expect(aAckRes.violation).toBeUndefined();
      expect(bD.getSnapshot().phase).toBe("PLANNING");
      const reemittedReq = aAckRes.outbound.find(
        (m): m is ReconnectRequestMessage => m.type === "RECONNECT_REQUEST"
      );
      expect(reemittedReq).toBeDefined();
      expect(reemittedReq!.lastTurn).toBe(1);

      const maj = bD.getMajorityAheadAttestation();
      expect(maj).not.toBeNull();
      expect(maj!.turn).toBe(3);
      expect(maj!.stateHash).toBe(hB.getSnapshot().stateHash);
      expect(maj!.attestors).toEqual(["peer-alpha", "peer-bravo"]);

      const req = bD.requestReconnect().outbound[0] as ReconnectRequestMessage;
      expect(req.lastTurn).toBe(1);

      // Alpha (rival-fork coordinator, still on the Turn 3 roster) responds with Turn 3 SNAPSHOT_SYNC -> MUST succeed!
      const cSnap3 = hA
        .handleMessage("peer-delta", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      expect(cSnap3).toBeDefined();
      const applyRes = bD.handleMessage("peer-alpha", cSnap3);
      expect(applyRes.violation).toBeUndefined();
      expect(applyRes.snapshotApplied).toBe(true);
      expect(bD.getSnapshot().turn).toBe(3);
      expect(bD.getSnapshot().phase).toBe("PLANNING");
      expect(bD.getSnapshot().stateHash).toBe(hB.getSnapshot().stateHash);
      expect(bD.getSnapshot().slots[2]!.controller).toBe("HUMAN");
    }

    // Subcase B (N=5, f=1): echo is PLANNING at Turn 2 (charlie confirmed evicted at Turn 1, still in the Turn 2 roster).
    // Rival all-HUMAN fork {bravo, charlie, delta} advances to Turn 3 -> echo MUST detect 3/4 majority in PLANNING, anchor at Turn 1, and adopt charlie's Turn 3 SNAPSHOT_SYNC!
    {
      const seed = 80282;
      const { sessions: humanSessions } = make5PeerSessions(seed);
      const hA = humanSessions.get("peer-alpha")!;
      const hB = humanSessions.get("peer-bravo")!;
      const hC = humanSessions.get("peer-charlie")!;
      const hD = humanSessions.get("peer-delta")!;
      const hE = humanSessions.get("peer-echo")!;
      const all5 = new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie", "peer-delta", "peer-echo"]);
      for (const turn of [1, 2]) {
        pumpMesh(humanSessions, all5, [
          { from: "peer-alpha", msg: hA.submitLocalTurn([], deterministicNonce("peer-alpha", turn)).outbound[0]! },
          { from: "peer-bravo", msg: hB.submitLocalTurn([], deterministicNonce("peer-bravo", turn)).outbound[0]! },
          {
            from: "peer-charlie",
            msg: hC.submitLocalTurn(
              turn === 1 ? [{ type: "RECORD_DEED", factionId: "clan-cormac", renownDelta: 5 }] : [],
              deterministicNonce("peer-charlie", turn)
            ).outbound[0]!
          },
          { from: "peer-delta", msg: hD.submitLocalTurn([], deterministicNonce("peer-delta", turn)).outbound[0]! },
          { from: "peer-echo", msg: hE.submitLocalTurn([], deterministicNonce("peer-echo", turn)).outbound[0]! }
        ]);
      }
      expect(hC.getSnapshot().turn).toBe(3);
      const bAck3 = hB.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      const cAck3 = hC.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      const dAck3 = hD.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;

      const { sessions: botSessions } = make5PeerSessions(seed);
      const bA = botSessions.get("peer-alpha")!;
      const bB = botSessions.get("peer-bravo")!;
      const bD = botSessions.get("peer-delta")!;
      const bE = botSessions.get("peer-echo")!;
      const botSet = new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-delta", "peer-echo"]);
      pumpMesh(botSessions, botSet, [
        { from: "peer-alpha", msg: bA.voteBotTakeover("clan-cormac").outbound[0]! },
        { from: "peer-bravo", msg: bB.voteBotTakeover("clan-cormac").outbound[0]! },
        { from: "peer-delta", msg: bD.voteBotTakeover("clan-cormac").outbound[0]! },
        { from: "peer-echo", msg: bE.voteBotTakeover("clan-cormac").outbound[0]! },
        { from: "peer-alpha", msg: bA.submitLocalTurn([], deterministicNonce("peer-alpha", 1)).outbound[0]! },
        { from: "peer-bravo", msg: bB.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0]! },
        { from: "peer-delta", msg: bD.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0]! },
        { from: "peer-echo", msg: bE.submitLocalTurn([], deterministicNonce("peer-echo", 1)).outbound[0]! }
      ]);
      expect(bE.getSnapshot().turn).toBe(2);
      expect(bE.getSnapshot().phase).toBe("PLANNING");
      expect(bE.getSnapshot().slots[2]!.controller).toBe("BOT");
      expect(bE.getSnapshot().slots[2]!.evictedAtTurn).toBe(1);
      expect(remoteRosterOf(bE)).toEqual(new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie", "peer-delta"]));

      expect(bE.handleMessage("peer-bravo", bAck3).violation).toBeUndefined();
      expect(bE.handleMessage("peer-charlie", cAck3).violation).toBeUndefined();
      expect(bE.hasMajorityAheadAck()).toBe(false);
      expect(bE.handleMessage("peer-delta", dAck3).violation).toBeUndefined();
      expect(bE.getSnapshot().phase).toBe("PLANNING");

      const maj = bE.getMajorityAheadAttestation();
      expect(maj).not.toBeNull();
      expect(maj!.turn).toBe(3);
      expect(maj!.stateHash).toBe(hC.getSnapshot().stateHash);
      expect(maj!.attestors).toEqual(["peer-bravo", "peer-delta"]);

      const req = bE.requestReconnect().outbound[0] as ReconnectRequestMessage;
      expect(req.lastTurn).toBe(1);

      const aSnap3 = hA
        .handleMessage("peer-echo", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      expect(aSnap3).toBeDefined();
      const applyRes = bE.handleMessage("peer-alpha", aSnap3);
      expect(applyRes.violation).toBeUndefined();
      expect(applyRes.snapshotApplied).toBe(true);
      expect(bE.getSnapshot().turn).toBe(3);
      expect(bE.getSnapshot().stateHash).toBe(hC.getSnapshot().stateHash);
      expect(bE.getSnapshot().slots[2]!.controller).toBe("HUMAN");
    }
  });

  it("Carbon Pass 28 MAJOR #2: confirmed prev-turn crashed BOT never inflates DESYNCED localSlotsHash quorum in N=5 f=2", () => {
    const make5PeerSlots = (): PeerSlot[] => [
      ...make4PeerSlots(),
      {
        slot: 4,
        factionId: "clan-erik",
        factionName: "Clan Erik",
        controller: "HUMAN",
        peerId: "peer-echo",
        originalPeerId: "peer-echo",
        connectionState: "CONNECTED",
        botPersonality: null
      }
    ];
    const make5Sessions = (seed: number) => {
      const slots = make5PeerSlots();
      const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
      const initialState = createInitialState(
        {
          seed,
          mapId: TWIN_FJORDS_MAP.id,
          factions: slots.map((s) => ({ id: s.factionId, name: s.factionName, isHuman: true }))
        },
        hexMap
      );
      const sessions = new Map<PeerId, P2PTurnSyncSession>();
      for (const s of slots) {
        sessions.set(
          s.peerId!,
          new P2PTurnSyncSession({
            roomId: ROOM_ID,
            localPeerId: s.peerId!,
            mapDefinition: TWIN_FJORDS_MAP,
            hexMap,
            slots,
            initialState
          })
        );
      }
      return { sessions };
    };

    const seed = 80283;
    const activeSet = new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-delta", "peer-echo"]);

    // Honest fork: charlie crashed & evicted at Turn 1, alpha plays RECORD_DEED(+5) on Turn 1 -> S2_honest (localSlotsHash)
    const { sessions: honest } = make5Sessions(seed);
    const hA = honest.get("peer-alpha")!;
    const hB = honest.get("peer-bravo")!;
    const hD = honest.get("peer-delta")!;
    const hE = honest.get("peer-echo")!;
    pumpMesh(honest, activeSet, [
      { from: "peer-alpha", msg: hA.voteBotTakeover("clan-cormac").outbound[0]! },
      { from: "peer-bravo", msg: hB.voteBotTakeover("clan-cormac").outbound[0]! },
      { from: "peer-delta", msg: hD.voteBotTakeover("clan-cormac").outbound[0]! },
      { from: "peer-echo", msg: hE.voteBotTakeover("clan-cormac").outbound[0]! },
      {
        from: "peer-alpha",
        msg: hA.submitLocalTurn([{ type: "RECORD_DEED", factionId: "clan-alf", renownDelta: 5 }], deterministicNonce("peer-alpha", 1)).outbound[0]!
      },
      { from: "peer-bravo", msg: hB.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0]! },
      { from: "peer-delta", msg: hD.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0]! },
      { from: "peer-echo", msg: hE.submitLocalTurn([], deterministicNonce("peer-echo", 1)).outbound[0]! }
    ]);
    const aAck2Honest = hA.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
    const bAck2Honest = hB.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;

    // Delta's local fork: charlie crashed & evicted at Turn 1, confirmed at Turn 2 (still in the Turn 2 roster), different S2_delta (same localSlotsHash!)
    const { sessions: local } = make5Sessions(seed);
    const lA = local.get("peer-alpha")!;
    const lB = local.get("peer-bravo")!;
    const lD = local.get("peer-delta")!;
    const lE = local.get("peer-echo")!;
    pumpMesh(local, activeSet, [
      { from: "peer-alpha", msg: lA.voteBotTakeover("clan-cormac").outbound[0]! },
      { from: "peer-bravo", msg: lB.voteBotTakeover("clan-cormac").outbound[0]! },
      { from: "peer-delta", msg: lD.voteBotTakeover("clan-cormac").outbound[0]! },
      { from: "peer-echo", msg: lE.voteBotTakeover("clan-cormac").outbound[0]! },
      { from: "peer-alpha", msg: lA.submitLocalTurn([], deterministicNonce("peer-alpha", 1)).outbound[0]! },
      { from: "peer-bravo", msg: lB.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0]! },
      { from: "peer-delta", msg: lD.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0]! },
      { from: "peer-echo", msg: lE.submitLocalTurn([], deterministicNonce("peer-echo", 1)).outbound[0]! }
    ]);
    expect(lD.getSnapshot().turn).toBe(2);
    expect(lD.getSnapshot().stateHash).not.toBe(hA.getSnapshot().stateHash);
    expect(computeSlotsHash(lD.getSnapshot().slots)).toBe(aAck2Honest.slotsHash);
    expect(remoteRosterOf(lD)).toEqual(new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie", "peer-echo"]));

    // 1. Safety check: Byzantine echo + charlie CANNOT form a rival-slotsHash majority (2 < 3) nor pollute localSlotsHash quorum!
    //    (Note: lD already has local lA/lB Turn 2 ACKs for S2_delta cached from pumpMesh, so clear alpha/bravo's Turn 2 ACKs to isolate {echo, charlie} first!)
    const lDInternal = lD as unknown as { aheadAckByPeer: Map<PeerId, Map<number, unknown>> };
    lDInternal.aheadAckByPeer.delete("peer-alpha");
    lDInternal.aheadAckByPeer.delete("peer-bravo");

    const fakeRivalSlotsHash = "9".repeat(64);
    expect(
      lD.handleMessage("peer-echo", {
        ...aAck2Honest,
        peerId: "peer-echo",
        stateHash: "7".repeat(64),
        chainHash: "8".repeat(64),
        slotsHash: fakeRivalSlotsHash
      }).violation?.code
    ).toBe("DESYNC_DETECTED");
    expect(
      lD.handleMessage("peer-charlie", {
        ...aAck2Honest,
        peerId: "peer-charlie",
        stateHash: "7".repeat(64),
        chainHash: "8".repeat(64),
        slotsHash: fakeRivalSlotsHash
      }).violation
    ).toBeUndefined();
    expect(lD.getMajorityAheadAttestation()).toBeNull();

    // Even if charlie sends localSlotsHash matching echo, charlie MUST NOT count for localSlotsHash!
    lD.handleMessage("peer-echo", {
      ...aAck2Honest,
      peerId: "peer-echo",
      stateHash: "5".repeat(64),
      chainHash: "6".repeat(64),
      slotsHash: aAck2Honest.slotsHash
    });
    lD.handleMessage("peer-charlie", {
      ...aAck2Honest,
      peerId: "peer-charlie",
      stateHash: "5".repeat(64),
      chainHash: "6".repeat(64),
      slotsHash: aAck2Honest.slotsHash
    });
    expect(lD.getMajorityAheadAttestation()).toBeNull();

    // 2. Liveness check (MAJOR #2): charlie stays in the Turn 2 roster, so the quorum is 3 of 4 and {alpha, bravo} alone is not enough.
    lD.handleMessage("peer-alpha", aAck2Honest);
    lD.handleMessage("peer-bravo", bAck2Honest);
    expect(lD.getMajorityAheadAttestation()).toBeNull();
    lD.handleMessage("peer-echo", { ...aAck2Honest, peerId: "peer-echo" });
    const maj = lD.getMajorityAheadAttestation();
    expect(maj).not.toBeNull();
    expect(maj!.turn).toBe(2);
    expect(maj!.stateHash).toBe(hA.getSnapshot().stateHash);
    expect(maj!.attestors).toEqual(["peer-alpha", "peer-bravo", "peer-echo"]);

    const req = lD.requestReconnect().outbound[0] as ReconnectRequestMessage;
    const aSnap = hA
      .handleMessage("peer-delta", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    const applyRes = lD.handleMessage("peer-alpha", aSnap);
    expect(applyRes.violation).toBeUndefined();
    expect(applyRes.snapshotApplied).toBe(true);
    expect(lD.getSnapshot().phase).toBe("PLANNING");
    expect(lD.getSnapshot().stateHash).toBe(hA.getSnapshot().stateHash);
  });

  it("Carbon Pass 28 MAJOR #3: forbids non-DESYNCED same-turn BOT->HUMAN restoration and ignores locally-superseded same-turn slotsHashes", () => {
    const { sessions } = make4PeerSessions(80284);
    const a = sessions.get("peer-alpha")!;
    const b = sessions.get("peer-bravo")!;
    const c = sessions.get("peer-charlie")!;
    const d = sessions.get("peer-delta")!;
    const all4 = new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie", "peer-delta"]);

    // 1. All 4 peers advance cleanly to Turn 2 and exchange start-of-turn STATE_HASH_ACK(2, S2, C2, H_all_4)
    pumpMesh(sessions, all4, [
      { from: "peer-alpha", msg: a.submitLocalTurn([], deterministicNonce("peer-alpha", 1)).outbound[0]! },
      { from: "peer-bravo", msg: b.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0]! },
      { from: "peer-charlie", msg: c.submitLocalTurn([], deterministicNonce("peer-charlie", 1)).outbound[0]! },
      { from: "peer-delta", msg: d.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0]! }
    ]);
    expect(d.getSnapshot().turn).toBe(2);
    expect(d.getSnapshot().phase).toBe("PLANNING");

    // Capture Byzantine alpha's pre-eviction Turn 2 SNAPSHOT_SYNC(slots_all_4)
    const preReq = d.requestReconnect().outbound[0] as ReconnectRequestMessage;
    const alphaPreEvictSnap = a
      .handleMessage("peer-delta", preReq)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(alphaPreEvictSnap).toBeDefined();
    expect(alphaPreEvictSnap.slots[0]!.controller).toBe("HUMAN");

    // 2. Honest {bravo, charlie, delta} evict Byzantine coordinator alpha on Turn 2
    const bV = b.voteBotTakeover("clan-alf").outbound[0]!;
    const cV = c.voteBotTakeover("clan-alf").outbound[0]!;
    d.voteBotTakeover("clan-alf");
    d.handleMessage("peer-bravo", bV);
    d.handleMessage("peer-charlie", cV);
    expect(d.getSnapshot().slots[0]!.controller).toBe("BOT");
    expect(d.getSnapshot().slots[0]!.evictedAtTurn).toBe(2);
    expect(d.getSnapshot().phase).toBe("PLANNING");

    // 3. Stale start-of-turn ACKs for H_all_4 cached in aheadAckByPeer MUST NOT form a same-turn majority!
    expect(d.getMajorityAheadAttestation()).toBeNull();
    expect(d.hasMajorityAheadAck()).toBe(false);

    // 4. Evicted Byzantine alpha sends pre-eviction SNAPSHOT_SYNC(turn: 2, slots_all_4) -> MUST be rejected with INVALID_SNAPSHOT, alpha stays BOT!
    d.requestReconnect();
    const res = d.handleMessage("peer-alpha", alphaPreEvictSnap);
    expect(res.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(res.snapshotApplied).toBeUndefined();
    expect(d.getSnapshot().slots[0]!.controller).toBe("BOT");

    // 5. Even if bravo sends a pre-eviction Turn 2 SNAPSHOT_SYNC(slots_all_4), BOT -> HUMAN is strictly forbidden on non-DESYNCED same turn!
    const bravoPreEvictSnap: SnapshotSyncMessage = {
      ...alphaPreEvictSnap,
      fromCoordinatorId: "peer-bravo"
    };
    const resB = d.handleMessage("peer-bravo", bravoPreEvictSnap);
    expect(resB.violation?.code).toBe("INVALID_SNAPSHOT");
    expect(d.getSnapshot().slots[0]!.controller).toBe("BOT");
  });

  it("Carbon Pass 28 MAJOR #4 (engine): detects non-DESYNCED same-turn monotonic differing-slotsHash strict majority via getMajorityAheadAttestation and prioritizes ahead turns", () => {
    const slots5: PeerSlot[] = [
      ...make4PeerSlots(),
      {
        slot: 4,
        factionId: "clan-erik",
        factionName: "Clan Erik",
        controller: "HUMAN",
        peerId: "peer-echo",
        originalPeerId: "peer-echo",
        connectionState: "CONNECTED",
        botPersonality: null
      }
    ];
    const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
    const initialState = createInitialState(
      {
        seed: 80285,
        mapId: TWIN_FJORDS_MAP.id,
        factions: slots5.map((s) => ({ id: s.factionId, name: s.factionName, isHuman: true }))
      },
      hexMap
    );
    const sessions = new Map<PeerId, P2PTurnSyncSession>();
    for (const s of slots5) {
      sessions.set(
        s.peerId!,
        new P2PTurnSyncSession({
          roomId: ROOM_ID,
          localPeerId: s.peerId!,
          mapDefinition: TWIN_FJORDS_MAP,
          hexMap,
          slots: slots5,
          initialState
        })
      );
    }
    const a = sessions.get("peer-alpha")!;
    const b = sessions.get("peer-bravo")!;
    const c = sessions.get("peer-charlie")!;
    const d = sessions.get("peer-delta")!;

    // {alpha, bravo, charlie} evict echo on Turn 1 (delta missed the votes)
    const aV = a.voteBotTakeover("clan-erik").outbound[0]!;
    const bV = b.voteBotTakeover("clan-erik").outbound[0]!;
    const cV = c.voteBotTakeover("clan-erik").outbound[0]!;
    for (const p of [a, b, c]) {
      const pid = p.getSnapshot().localPeerId;
      for (const [from, msg] of [
        ["peer-alpha", aV],
        ["peer-bravo", bV],
        ["peer-charlie", cV]
      ] as const) {
        if (from !== pid) p.handleMessage(from, msg);
      }
    }
    expect(a.getSnapshot().slots[4]!.controller).toBe("BOT");
    expect(d.getSnapshot().slots[4]!.controller).toBe("HUMAN");

    const noEchoSlotsHash = computeSlotsHash(a.getSnapshot().slots);
    const turn1Entry = a.getSnapshot().turnHashChain[0]!;
    const makeAck1 = (peerId: PeerId): StateHashAckMessage => ({
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 1,
      peerId,
      stateHash: turn1Entry.stateHash,
      chainHash: turn1Entry.chainHash,
      slotsHash: noEchoSlotsHash
    });

    // 2/4 remote peers is not yet strict majority (need 3/4)
    d.handleMessage("peer-alpha", makeAck1("peer-alpha"));
    d.handleMessage("peer-bravo", makeAck1("peer-bravo"));
    expect(d.getMajorityAheadAttestation()).toBeNull();
    expect(d.hasMajorityAheadAck()).toBe(false);

    // 3rd remote peer charlie completes 3/4 non-DESYNCED same-turn differing-slotsHash majority!
    d.handleMessage("peer-charlie", makeAck1("peer-charlie"));
    expect(d.getSnapshot().phase).toBe("PLANNING");
    expect(d.hasMajorityAheadAck()).toBe(true);
    const sameTurnAtt = d.getMajorityAheadAttestation();
    expect(sameTurnAtt).not.toBeNull();
    expect(sameTurnAtt!.turn).toBe(1);
    expect(sameTurnAtt!.slotsHash).toBe(noEchoSlotsHash);
    expect(sameTurnAtt!.attestors).toEqual(["peer-alpha", "peer-bravo", "peer-charlie"]);

    // Verify ahead-turn priority: if a Turn 2 majority also exists alongside same-turn Turn 1, Turn 2 wins!
    const aheadHash = "a".repeat(64);
    const aheadChain = "b".repeat(64);
    const makeAck2 = (peerId: PeerId): StateHashAckMessage => ({
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId,
      stateHash: aheadHash,
      chainHash: aheadChain,
      slotsHash: noEchoSlotsHash
    });
    const dPriority = new P2PTurnSyncSession({
      roomId: ROOM_ID,
      localPeerId: "peer-delta",
      mapDefinition: TWIN_FJORDS_MAP,
      hexMap,
      slots: slots5,
      initialState
    });
    for (const pid of ["peer-alpha", "peer-bravo", "peer-charlie"] as const) {
      dPriority.handleMessage(pid, makeAck1(pid));
      dPriority.handleMessage(pid, makeAck2(pid));
    }
    expect(dPriority.getMajorityAheadAttestation()?.turn).toBe(2);

    // Request reconnect & apply Turn 1 SNAPSHOT_SYNC(H_no_echo) from bravo
    const req = d.requestReconnect().outbound[0] as ReconnectRequestMessage;
    const bSnap = b
      .handleMessage("peer-delta", req)
      .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
    expect(bSnap).toBeDefined();
    const applyRes = d.handleMessage("peer-bravo", bSnap);
    expect(applyRes.violation).toBeUndefined();
    expect(applyRes.snapshotApplied).toBe(true);
    expect(d.getSnapshot().slots[4]!.controller).toBe("BOT");
    // Once local slotsHash matches, getMajorityAheadAttestation returns null!
    expect(d.getMajorityAheadAttestation()).toBeNull();
  });

  it("Carbon Pass 29 NECESSARY #1: untracked prev-turn-evicted peer's precomputed future-slotsHash ACK never counts toward DESYNCED localSlotsHash quorum", () => {
    const make5PeerSlots = (): PeerSlot[] => [
      ...make4PeerSlots(),
      {
        slot: 4,
        factionId: "clan-erik",
        factionName: "Clan Erik",
        controller: "HUMAN",
        peerId: "peer-echo",
        originalPeerId: "peer-echo",
        connectionState: "CONNECTED",
        botPersonality: null
      }
    ];
    const activeSet = new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-delta", "peer-echo"]);
    const buildLocalFork = () => {
      const slots = make5PeerSlots();
      const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
      const initialState = createInitialState(
        {
          seed: 80291,
          mapId: TWIN_FJORDS_MAP.id,
          factions: slots.map((s) => ({ id: s.factionId, name: s.factionName, isHuman: true }))
        },
        hexMap
      );
      const sessions = new Map<PeerId, P2PTurnSyncSession>();
      for (const s of slots) {
        sessions.set(
          s.peerId!,
          new P2PTurnSyncSession({
            roomId: ROOM_ID,
            localPeerId: s.peerId!,
            mapDefinition: TWIN_FJORDS_MAP,
            hexMap,
            slots,
            initialState
          })
        );
      }
      const lA = sessions.get("peer-alpha")!;
      const lB = sessions.get("peer-bravo")!;
      const lD = sessions.get("peer-delta")!;
      const lE = sessions.get("peer-echo")!;
      pumpMesh(sessions, activeSet, [
        { from: "peer-alpha", msg: lA.voteBotTakeover("clan-cormac").outbound[0]! },
        { from: "peer-bravo", msg: lB.voteBotTakeover("clan-cormac").outbound[0]! },
        { from: "peer-delta", msg: lD.voteBotTakeover("clan-cormac").outbound[0]! },
        { from: "peer-echo", msg: lE.voteBotTakeover("clan-cormac").outbound[0]! },
        { from: "peer-alpha", msg: lA.submitLocalTurn([], deterministicNonce("peer-alpha", 1)).outbound[0]! },
        { from: "peer-bravo", msg: lB.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0]! },
        { from: "peer-delta", msg: lD.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0]! },
        { from: "peer-echo", msg: lE.submitLocalTurn([], deterministicNonce("peer-echo", 1)).outbound[0]! }
      ]);
      return { lA, lD, lE };
    };

    // Charlie precomputes S_future: delta's slotsHash once bravo is also taken over on Turn 2
    const future = buildLocalFork();
    future.lD.voteBotTakeover("clan-bjorn");
    future.lD.handleMessage("peer-alpha", future.lA.voteBotTakeover("clan-bjorn").outbound[0]!);
    future.lD.handleMessage("peer-echo", future.lE.voteBotTakeover("clan-bjorn").outbound[0]!);
    expect(future.lD.getSnapshot().slots[1]!.controller).toBe("BOT");
    const futureSlotsHash = computeSlotsHash(future.lD.getSnapshot().slots);

    const { lA, lD, lE } = buildLocalFork();
    expect(lD.getSnapshot().turn).toBe(2);
    expect(lD.getSnapshot().phase).toBe("PLANNING");
    expect(lD.getSnapshot().slots[2]!.evictedAtTurn).toBe(1);
    expect(remoteRosterOf(lD)).toEqual(new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie", "peer-echo"]));
    expect(computeSlotsHash(lD.getSnapshot().slots)).not.toBe(futureSlotsHash);
    const lDInternal = lD as unknown as { aheadAckByPeer: Map<PeerId, Map<number, unknown>> };
    lDInternal.aheadAckByPeer.delete("peer-alpha");
    lDInternal.aheadAckByPeer.delete("peer-bravo");

    const turn2Entry = lD.getSnapshot().turnHashChain[1]!;
    const makeFakeAck = (peerId: PeerId): StateHashAckMessage => ({
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId,
      stateHash: "7".repeat(64),
      chainHash: "8".repeat(64),
      slotsHash: futureSlotsHash
    });
    expect(turn2Entry.turn).toBe(2);

    // 1. Untracked prev-turn-evicted charlie's ACK is recorded (S_future differs from local slotsHash at receipt time)
    expect(lD.handleMessage("peer-charlie", makeFakeAck("peer-charlie")).violation).toBeUndefined();
    expect(lD.getSnapshot().phase).toBe("PLANNING");

    // 2. Byzantine echo (still HUMAN) sends the same fake ACK -> delta enters DESYNCED
    expect(lD.handleMessage("peer-echo", makeFakeAck("peer-echo")).violation?.code).toBe("DESYNC_DETECTED");
    expect(lD.getSnapshot().phase).toBe("DESYNCED");

    // 3. {alpha, delta, echo} take over crashed bravo (3 of 4 non-target roster peers) -> local slotsHash becomes S_future, echo stays HUMAN & mismatching
    lD.voteBotTakeover("clan-bjorn");
    lD.handleMessage("peer-alpha", lA.voteBotTakeover("clan-bjorn").outbound[0]!);
    lD.handleMessage("peer-echo", lE.voteBotTakeover("clan-bjorn").outbound[0]!);
    expect(lD.getSnapshot().slots[1]!.controller).toBe("BOT");
    expect(lD.getSnapshot().slots[4]!.controller).toBe("HUMAN");
    expect(computeSlotsHash(lD.getSnapshot().slots)).toBe(futureSlotsHash);
    expect(lD.getSnapshot().phase).toBe("DESYNCED");

    // 4. {charlie, echo, alpha} MUST NOT form a localSlotsHash majority: charlie's ACK only counts while it disputes local slots, so {echo, alpha} stays below 3 of 4
    lD.handleMessage("peer-alpha", makeFakeAck("peer-alpha"));
    expect(lD.getMajorityAheadAttestation()).toBeNull();
    expect(lD.hasMajorityAheadAck()).toBe(false);
    expect(lD.getSnapshot().stateHash).toBe(turn2Entry.stateHash);
  });

  it("Carbon Pass 29 NECESSARY #2: untracked prev-turn-evicted peer's same-turn ACK completes non-DESYNCED rival-slotsHash majority and enters DESYNCED", () => {
    const { sessions } = make4PeerSessions(80292);
    const a = sessions.get("peer-alpha")!;
    const b = sessions.get("peer-bravo")!;
    const d = sessions.get("peer-delta")!;
    const botSet = new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-delta"]);
    pumpMesh(sessions, botSet, [
      { from: "peer-alpha", msg: a.voteBotTakeover("clan-cormac").outbound[0]! },
      { from: "peer-bravo", msg: b.voteBotTakeover("clan-cormac").outbound[0]! },
      { from: "peer-delta", msg: d.voteBotTakeover("clan-cormac").outbound[0]! },
      { from: "peer-alpha", msg: a.submitLocalTurn([], deterministicNonce("peer-alpha", 1)).outbound[0]! },
      { from: "peer-bravo", msg: b.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0]! },
      { from: "peer-delta", msg: d.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0]! }
    ]);
    expect(d.getSnapshot().turn).toBe(2);
    expect(d.getSnapshot().phase).toBe("PLANNING");
    expect(d.getSnapshot().slots[2]!.evictedAtTurn).toBe(1);
    expect(remoteRosterOf(d)).toEqual(new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-charlie"]));

    const preReq = d.requestReconnect().outbound[0] as ReconnectRequestMessage;
    expect(preReq.lastTurn).toBe(2);

    // {alpha, delta} take over bravo on Turn 2 -> bravo is a direct current-turn-evicted peer
    d.voteBotTakeover("clan-bjorn");
    d.handleMessage("peer-alpha", a.voteBotTakeover("clan-bjorn").outbound[0]!);
    expect(d.getSnapshot().slots[1]!.controller).toBe("BOT");
    expect(d.getSnapshot().slots[1]!.evictedAtTurn).toBe(2);
    expect(d.getSnapshot().phase).toBe("PLANNING");

    const turn2Entry = d.getSnapshot().turnHashChain[1]!;
    const genesisEntry = d.getSnapshot().turnHashChain[0]!;
    const rivalSlotsHash = "9".repeat(64);
    const makeRivalAck = (peerId: PeerId): StateHashAckMessage => ({
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn: 2,
      peerId,
      stateHash: "7".repeat(64),
      chainHash: "8".repeat(64),
      slotsHash: rivalSlotsHash
    });

    // 1. bravo alone (1 of 3 rival denominator {alpha, bravo, charlie}) is not a majority
    expect(d.handleMessage("peer-bravo", makeRivalAck("peer-bravo")).violation).toBeUndefined();
    expect(d.getSnapshot().phase).toBe("PLANNING");
    expect(d.getMajorityAheadAttestation()).toBeNull();

    // 2. Untracked prev-turn-evicted charlie completes the 2/3 rival-slotsHash majority -> DESYNCED + genesis-anchored RECONNECT_REQUEST
    const cRes = d.handleMessage("peer-charlie", makeRivalAck("peer-charlie"));
    expect(cRes.violation?.code).toBe("DESYNC_DETECTED");
    expect(cRes.violation?.turn).toBe(2);
    expect(d.getSnapshot().phase).toBe("DESYNCED");
    const reemittedReq = cRes.outbound.find(
      (m): m is ReconnectRequestMessage => m.type === "RECONNECT_REQUEST"
    );
    expect(reemittedReq).toBeDefined();
    expect(reemittedReq!.lastTurn).toBe(1);
    expect(reemittedReq!.lastChainHash).toBe(genesisEntry.chainHash);

    const maj = d.getMajorityAheadAttestation();
    expect(maj).not.toBeNull();
    expect(maj!.turn).toBe(2);
    expect(maj!.stateHash).toBe("7".repeat(64));
    expect(maj!.chainHash).toBe("8".repeat(64));
    expect(maj!.slotsHash).toBe(rivalSlotsHash);
    expect(maj!.attestors).toEqual(["peer-bravo", "peer-charlie"]);
    expect(d.getSnapshot().stateHash).toBe(turn2Entry.stateHash);
  });

  describe("single agreed roster per turn", () => {
    const active = new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-delta"]);
    const dropAcksToDelta = (target: PeerId, msg: P2PWireMessage): boolean =>
      target === "peer-delta" && msg.type === "STATE_HASH_ACK";
    const evictCharlieOnTurn1 = (seed: number, dropAcks: boolean) => {
      const { sessions } = make4PeerSessions(seed);
      const a = sessions.get("peer-alpha")!;
      const b = sessions.get("peer-bravo")!;
      const d = sessions.get("peer-delta")!;
      pumpMesh(
        sessions,
        active,
        [
          { from: "peer-alpha", msg: a.voteBotTakeover("clan-cormac").outbound[0]! },
          { from: "peer-bravo", msg: b.voteBotTakeover("clan-cormac").outbound[0]! },
          { from: "peer-delta", msg: d.voteBotTakeover("clan-cormac").outbound[0]! },
          { from: "peer-alpha", msg: a.submitLocalTurn([], deterministicNonce("peer-alpha", 1)).outbound[0]! },
          { from: "peer-bravo", msg: b.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0]! },
          { from: "peer-delta", msg: d.submitLocalTurn([], deterministicNonce("peer-delta", 1)).outbound[0]! }
        ],
        dropAcks ? dropAcksToDelta : undefined
      );
      expect(d.getSnapshot().turn).toBe(2);
      expect(d.getSnapshot().slots[2]!.controller).toBe("BOT");
      expect(d.getSnapshot().slots[2]!.evictedAtTurn).toBe(1);
      return { sessions, a, b, d };
    };
    const makeAck = (peerId: PeerId, turn: number, slotsHash: string): StateHashAckMessage => ({
      protocolVersion: MP_PROTOCOL_VERSION,
      roomId: ROOM_ID,
      type: "STATE_HASH_ACK",
      turn,
      peerId,
      stateHash: "7".repeat(64),
      chainHash: "8".repeat(64),
      slotsHash
    });

    it("a peer evicted at turn T stops counting toward the attestation majority at turn T+2 without a confirming majority", () => {
      const { sessions, a, b, d } = evictCharlieOnTurn1(80301, true);
      pumpMesh(
        sessions,
        active,
        [
          { from: "peer-alpha", msg: a.submitLocalTurn([], deterministicNonce("peer-alpha", 2)).outbound[0]! },
          { from: "peer-bravo", msg: b.submitLocalTurn([], deterministicNonce("peer-bravo", 2)).outbound[0]! },
          { from: "peer-delta", msg: d.submitLocalTurn([], deterministicNonce("peer-delta", 2)).outbound[0]! }
        ],
        dropAcksToDelta
      );
      expect(d.getSnapshot().turn).toBe(3);
      expect(d.getSnapshot().phase).toBe("PLANNING");

      const rivalSlotsHash = "9".repeat(64);
      expect(d.handleMessage("peer-bravo", makeAck("peer-bravo", 4, rivalSlotsHash)).violation).toBeUndefined();
      expect(d.handleMessage("peer-charlie", makeAck("peer-charlie", 4, rivalSlotsHash)).violation).toBeUndefined();

      expect(d.getMajorityAheadAttestation()).toBeNull();
      expect(d.hasMajorityAheadAck()).toBe(false);
    });

    it("sessions with identical slots and turn but different confirmation histories reach the same majority decision for the same acks", () => {
      const confirmed = evictCharlieOnTurn1(80302, false).d;
      const unconfirmed = evictCharlieOnTurn1(80302, true).d;
      expect(unconfirmed.getSnapshot().turn).toBe(confirmed.getSnapshot().turn);
      expect(unconfirmed.getSnapshot().stateHash).toBe(confirmed.getSnapshot().stateHash);
      const slotsHash = computeSlotsHash(confirmed.getSnapshot().slots);
      expect(computeSlotsHash(unconfirmed.getSnapshot().slots)).toBe(slotsHash);

      const decide = (d: P2PTurnSyncSession) => {
        expect(d.handleMessage("peer-bravo", makeAck("peer-bravo", 3, slotsHash)).violation).toBeUndefined();
        expect(d.handleMessage("peer-charlie", makeAck("peer-charlie", 3, slotsHash)).violation).toBeUndefined();
        return d.getMajorityAheadAttestation();
      };
      expect(decide(unconfirmed)).toEqual(decide(confirmed));
    });

    const make3PeerSessions = (seed: number) => {
      const slots3 = make4PeerSlots().slice(0, 3);
      const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
      const initialState = createInitialState(
        {
          seed,
          mapId: TWIN_FJORDS_MAP.id,
          factions: slots3.map((s) => ({ id: s.factionId, name: s.factionName, isHuman: true }))
        },
        hexMap
      );
      const sessions = new Map<PeerId, P2PTurnSyncSession>();
      for (const s of slots3) {
        sessions.set(
          s.peerId!,
          new P2PTurnSyncSession({
            roomId: ROOM_ID,
            localPeerId: s.peerId!,
            mapDefinition: TWIN_FJORDS_MAP,
            hexMap,
            slots: slots3,
            initialState
          })
        );
      }
      const a = sessions.get("peer-alpha")!;
      const b = sessions.get("peer-bravo")!;
      pumpMesh(sessions, new Set<PeerId>(["peer-alpha", "peer-bravo"]), [
        { from: "peer-alpha", msg: a.voteBotTakeover("clan-cormac").outbound[0]! },
        { from: "peer-bravo", msg: b.voteBotTakeover("clan-cormac").outbound[0]! },
        { from: "peer-alpha", msg: a.submitLocalTurn([], deterministicNonce("peer-alpha", 1)).outbound[0]! },
        { from: "peer-bravo", msg: b.submitLocalTurn([], deterministicNonce("peer-bravo", 1)).outbound[0]! }
      ]);
      expect(a.getSnapshot().turn).toBe(2);
      expect(a.getSnapshot().slots[2]!.controller).toBe("BOT");
      expect(a.getSnapshot().slots[2]!.evictedAtTurn).toBe(1);
      return { sessions, a, b };
    };

    it("bot takeover quorum ignores a peer evicted on the previous turn, so a sole remaining human can take over", () => {
      const { a } = make3PeerSessions(80310);
      expect(a.voteBotTakeover("clan-bjorn").violation).toBeUndefined();
      expect(a.getSnapshot().slots[1]!.controller).toBe("BOT");
    });

    it("snapshot takeover-vote validation uses the same quorum, so a vote that already meets it is rejected", () => {
      const { a, b } = make3PeerSessions(80311);
      const req = b.requestReconnect().outbound[0]!;
      const validSnap = a
        .handleMessage("peer-bravo", req)
        .outbound.find((m): m is SnapshotSyncMessage => m.type === "SNAPSHOT_SYNC")!;
      const res = b.handleMessage("peer-alpha", {
        ...validSnap,
        pendingBotTakeoverVotes: { "clan-bjorn": ["peer-alpha"] }
      });
      expect(res.violation?.code).toBe("INVALID_SNAPSHOT");
      expect(res.snapshotApplied).toBeUndefined();
    });

    it("ahead-turn attestation counts only the roster of the requested turn", () => {
      const { d } = evictCharlieOnTurn1(80303, false);
      const rival = "9".repeat(64);
      expect(d.handleMessage("peer-alpha", makeAck("peer-alpha", 3, rival)).violation).toBeUndefined();
      expect(d.handleMessage("peer-charlie", makeAck("peer-charlie", 3, rival)).violation).toBeUndefined();
      expect(d.getMajorityAheadAttestationForTurn(3)).toBeNull();

      expect(d.handleMessage("peer-bravo", makeAck("peer-bravo", 3, rival)).violation).toBeUndefined();
      const maj = d.getMajorityAheadAttestationForTurn(3);
      expect(maj?.attestors).toEqual(["peer-alpha", "peer-bravo"]);
    });

    it("a peer evicted on the current turn counts its matching-hash ACK toward the local-hash quorum", () => {
      const { sessions } = make4PeerSessions(80304);
      const a = sessions.get("peer-alpha")!;
      const b = sessions.get("peer-bravo")!;
      const d = sessions.get("peer-delta")!;
      pumpMesh(sessions, new Set<PeerId>(["peer-alpha", "peer-bravo", "peer-delta"]), [
        { from: "peer-alpha", msg: a.voteBotTakeover("clan-cormac").outbound[0]! },
        { from: "peer-bravo", msg: b.voteBotTakeover("clan-cormac").outbound[0]! },
        { from: "peer-delta", msg: d.voteBotTakeover("clan-cormac").outbound[0]! }
      ]);
      expect(d.getSnapshot().turn).toBe(1);
      expect(d.getSnapshot().slots[2]!.controller).toBe("BOT");
      expect(d.getSnapshot().slots[2]!.evictedAtTurn).toBe(1);

      const aAck = a.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      const dAck = d.getCurrentTurnMessages().find((m): m is StateHashAckMessage => m.type === "STATE_HASH_ACK")!;
      expect(aAck.slotsHash).toBe(dAck.slotsHash);
      expect(d.handleMessage("peer-alpha", aAck).violation).toBeUndefined();
      expect(d.handleMessage("peer-charlie", { ...dAck, peerId: "peer-charlie" }).violation).toBeUndefined();

      const sameTurnQuorum = (d as unknown as {
        getMajorityAttestationForTurn(turn: number): { attestors: PeerId[] } | null;
      }).getMajorityAttestationForTurn(1);
      expect(sameTurnQuorum?.attestors).toContain("peer-charlie");
    });
  });
});
