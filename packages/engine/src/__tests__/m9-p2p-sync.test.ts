import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  BUILDING_SPECS,
  canonicalStringify,
  computeStateHash,
  createInitialState,
  decodeSaveFile,
  encodeSaveFile,
  HexMap,
  loadSimWasm,
  TWIN_FJORDS_MAP,
  type GameCommand,
  type GameState,
  type SaveFileHeader
} from "../index.js";
import {
  appendTurnHashChainEntry,
  buildLobbyStartMessage,
  computeCommitsRootHash,
  computeTurnCommitHash,
  createGenesisHashChainEntry,
  electCoordinator,
  electLowestPeerId,
  P2PTurnSyncSession,
  validateWireMessage,
  verifyAndConstructLobbyStart,
  verifyTurnHashChain
} from "../net/turnSync.js";
import {
  GENESIS_HASH,
  MP_PROTOCOL_VERSION,
  type P2PWireMessage,
  type PeerId,
  type PeerSlot,
  type SnapshotSyncMessage,
  type StateHashAckMessage,
  type TurnCommitMessage,
  type TurnRevealMessage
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

function pickRealCommandsForFaction(state: GameState, factionId: string, turn: number): GameCommand[] {
  const cmds: GameCommand[] = [{ type: "RECORD_DEED", factionId, renownDelta: (turn % 3) + 1 }];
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
  initialQueue: Array<{ from: PeerId; msg: P2PWireMessage }>
): void {
  const queue = [...initialQueue];
  while (queue.length > 0) {
    const { from, msg } = queue.shift()!;
    for (const targetPeerId of activePeers) {
      if (targetPeerId === from) continue;
      if (msg.type === "SNAPSHOT_SYNC" && msg.targetPeerId !== targetPeerId) continue;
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
      [{ type: "RECORD_DEED", factionId: "clan-bjorn", renownDelta: 2 }],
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
      { type: "RECORD_DEED", factionId: "clan-alf", renownDelta: -50 }
    ];
    const charlieNonce = deterministicNonce("peer-charlie", 1);
    const charlieCommitHash = computeTurnCommitHash(
      ROOM_ID,
      1,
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
          [{ type: "RECORD_DEED", factionId: s.factionId, renownDelta: 1 }],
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
      [{ type: "RECORD_DEED", factionId: "clan-bjorn", renownDelta: 4 }],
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
      chainHash: "e".repeat(64)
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
        [{ type: "RECORD_DEED", factionId: s.getSnapshot().localFactionId, renownDelta: 3 }],
        deterministicNonce(peerId, 1)
      );
      for (const m of step.outbound) queue.push({ from: peerId, msg: m });
    }
    pumpMesh(sessions, activePeers, queue);

    // Alpha sends its commit ONLY to bravo, then abruptly disconnects before charlie/delta get it!
    const alphaStep = sessions
      .get("peer-alpha")!
      .submitLocalTurn(
        [{ type: "RECORD_DEED", factionId: "clan-alf", renownDelta: 7 }],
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
          ? { ...s, controller: "HUMAN", peerId: "peer-alpha", connectionState: "CONNECTED" }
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

    // Legitimate reconnect: Alpha rejoins mesh and emits RECONNECT_REQUEST
    activePeers.add("peer-alpha");
    const reconStep = alpha.handlePeerReconnected("peer-alpha");
    expect(reconStep.outbound).toHaveLength(1);
    expect(reconStep.outbound[0]!.type).toBe("RECONNECT_REQUEST");

    pumpMesh(sessions, activePeers, [{ from: "peer-alpha", msg: reconStep.outbound[0]! }]);

    // Alpha has caught up to Turn 4 with identical stateHash & turnHashChain, and reclaimed HUMAN control!
    expect(alpha.getSnapshot().turn).toBe(4);
    expect(alpha.getSnapshot().stateHash).toBe(bravo.getSnapshot().stateHash);
    expect(canonicalStringify(alpha.getSnapshot().turnHashChain)).toBe(
      canonicalStringify(bravo.getSnapshot().turnHashChain)
    );
    expect(
      alpha.getSnapshot().slots.find((s) => s.factionId === "clan-alf")!.controller
    ).toBe("HUMAN");

    // All 4 peers now play Turn 4 and Turn 5 together with bit-identical stateHash
    for (let turn = 4; turn <= 5; turn++) {
      const q: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
      for (const peerId of activePeers) {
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

  it("round-trips MP .raventide saves with verified turnHashChain via Rust/WASM AES-256-GCM and rejects tampered chains", async () => {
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

    // 1. Valid MP save with turnHashChain round-trips cleanly
    const sealedMp = encodeSaveFile(sim, alphaSnap.state, {
      mode: "mp",
      turnHashChain: alphaSnap.turnHashChain,
      salt,
      nonce
    });
    const decodedMp = decodeSaveFile(sim, sealedMp);
    expect(decodedMp.header.mode).toBe("mp");
    expect(decodedMp.header.turnHashChain).toHaveLength(4);
    expect(canonicalStringify(decodedMp.header.turnHashChain)).toBe(
      canonicalStringify(alphaSnap.turnHashChain)
    );
    expect(computeStateHash(decodedMp.state)).toBe(alphaSnap.stateHash);

    // 2. SP save remains 100% backward compatible (no turnHashChain in header)
    const sealedSp = encodeSaveFile(sim, alphaSnap.state, { mode: "sp", salt, nonce });
    const decodedSp = decodeSaveFile(sim, sealedSp);
    expect(decodedSp.header.mode).toBe("sp");
    expect(decodedSp.header.turnHashChain).toBeUndefined();

    // 3. Passing turnHashChain to an SP save is rejected
    expect(() =>
      encodeSaveFile(sim, alphaSnap.state, {
        mode: "sp",
        turnHashChain: alphaSnap.turnHashChain,
        salt,
        nonce
      })
    ).toThrow(/mp|multiplayer/i);

    // 4. Tampered turnHashChain encrypted inside a valid AES-GCM container is rejected by decodeSaveFile
    const enc = new TextEncoder();
    const tamperedHeader: SaveFileHeader = {
      formatVersion: 1,
      gameVersion: "0.3.0",
      turn: alphaSnap.state.turn,
      year: alphaSnap.state.year,
      season: alphaSnap.state.season,
      mapId: alphaSnap.state.mapId,
      stateHash: alphaSnap.stateHash,
      mode: "mp",
      turnHashChain: alphaSnap.turnHashChain.map((entry, idx) =>
        idx === alphaSnap.turnHashChain.length - 1
          ? { ...entry, commitsHash: "9".repeat(64) }
          : entry
      )
    };
    const sealedTamperedChain = sim.encryptSave(
      enc.encode(canonicalStringify(tamperedHeader)),
      enc.encode(canonicalStringify(alphaSnap.state)),
      salt,
      nonce
    );
    expect(() => decodeSaveFile(sim, sealedTamperedChain)).toThrow(/corrupted or tampered|hash chain/i);
  });
});
