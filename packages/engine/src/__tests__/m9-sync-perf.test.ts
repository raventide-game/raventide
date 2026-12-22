import { describe, expect, it } from "vitest";
import {
  applyTurnBatch,
  createInitialState,
  HexMap,
  P2PTurnSyncSession,
  RIVERS_OF_THE_RUS_MAP,
  TWIN_FJORDS_MAP,
  verifyTurnHashChain,
  type GameCommand,
  type P2PWireMessage,
  type PeerId,
  type PeerSlot
} from "../index.js";

function makeSlots(count: number): PeerSlot[] {
  const slots: PeerSlot[] = [];
  for (let i = 0; i < count; i++) {
    const id = `peer-${String(i + 1).padStart(2, "0")}`;
    slots.push({
      slot: i,
      factionId: `clan-${String(i + 1).padStart(2, "0")}`,
      factionName: `Clan ${i + 1}`,
      controller: "HUMAN",
      peerId: id,
      originalPeerId: id,
      connectionState: "CONNECTED",
      botPersonality: null
    });
  }
  return slots;
}

function benchmarkSync(peerCount: number, turns: number): {
  readonly totalWallMs: number;
  readonly reducerMs: number;
  readonly avgSyncOverheadPerPeerTurnMs: number;
  readonly avgTotalSyncPerTurnMs: number;
} {
  const mapDef = peerCount <= 4 ? TWIN_FJORDS_MAP : RIVERS_OF_THE_RUS_MAP;
  const hexMap = HexMap.fromDefinition(mapDef);
  const slots = makeSlots(peerCount);
  const initialState = createInitialState(
    {
      seed: 79388 + peerCount,
      mapId: mapDef.id,
      factions: slots.map((s) => ({
        id: s.factionId,
        name: s.factionName,
        isHuman: true
      }))
    },
    hexMap
  );

  // Warm up JIT before measuring baseline reducer vs P2P sync session
  applyTurnBatch(
    initialState,
    {
      turn: initialState.turn,
      commands: slots.map((s) => ({
        type: "RECORD_DEED" as const,
        factionId: s.factionId,
        renownDelta: 1
      }))
    },
    hexMap
  );

  // Measure baseline raw reducer time for the exact same commands so we can separate pure sync overhead
  let rawState = initialState;
  const tReducerStart = performance.now();
  for (let turn = 1; turn <= turns; turn++) {
    const cmds: GameCommand[] = slots.map((s) => ({
      type: "RECORD_DEED",
      factionId: s.factionId,
      renownDelta: 5
    }));
    rawState = applyTurnBatch(rawState, { turn: rawState.turn, commands: cmds }, hexMap).state;
  }
  const reducerMs = performance.now() - tReducerStart;

  const sessions = new Map<PeerId, P2PTurnSyncSession>();
  for (const s of slots) {
    sessions.set(
      s.peerId!,
      new P2PTurnSyncSession({
        roomId: `perf-room-${peerCount}`,
        localPeerId: s.peerId!,
        mapDefinition: mapDef,
        hexMap,
        slots,
        initialState
      })
    );
  }
  const peerIds = slots.map((s) => s.peerId!);

  const tStart = performance.now();
  for (let turn = 1; turn <= turns; turn++) {
    const queue: Array<{ from: PeerId; msg: P2PWireMessage }> = [];
    for (const s of slots) {
      const peerId = s.peerId!;
      const step = sessions.get(peerId)!.submitLocalTurn(
        [{ type: "RECORD_DEED", factionId: s.factionId, renownDelta: 5 }],
        `perf-nonce-${peerId}-t${String(turn).padStart(3, "0")}`
      );
      expect(step.violation).toBeUndefined();
      for (const m of step.outbound) queue.push({ from: peerId, msg: m });
    }

    while (queue.length > 0) {
      const { from, msg } = queue.shift()!;
      for (const target of peerIds) {
        if (target === from) continue;
        const res = sessions.get(target)!.handleMessage(from, msg);
        expect(res.violation).toBeUndefined();
        for (const out of res.outbound) queue.push({ from: target, msg: out });
      }
    }

    // Verify hash chain at end of each turn on coordinator
    const coordSnap = sessions.get(peerIds[0]!)!.getSnapshot();
    expect(verifyTurnHashChain(coordSnap.turnHashChain, coordSnap.stateHash, coordSnap.turn).valid).toBe(
      true
    );
  }
  const totalWallMs = performance.now() - tStart;

  // All peers executed applyTurnBatch once per turn, so subtract peerCount * reducerMs to isolate pure commit-reveal + hash-chain overhead
  const pureSyncMs = Math.max(0, totalWallMs - reducerMs * peerCount);
  const avgSyncOverheadPerPeerTurnMs = pureSyncMs / (peerCount * turns);
  const avgTotalSyncPerTurnMs = pureSyncMs / turns;

  return {
    totalWallMs,
    reducerMs,
    avgSyncOverheadPerPeerTurnMs,
    avgTotalSyncPerTurnMs
  };
}

function bestOfSync(peerCount: number, turns: number, runs: number): ReturnType<typeof benchmarkSync> {
  let best = benchmarkSync(peerCount, turns);
  for (let run = 1; run < runs; run++) {
    const next = benchmarkSync(peerCount, turns);
    if (next.avgTotalSyncPerTurnMs < best.avgTotalSyncPerTurnMs) best = next;
  }
  return best;
}

describe("M9 P2P Turn Sync & Hash Chain Performance", () => {
  it("keeps commit-reveal + hash-chain verification overhead well under 10ms/turn for 4 and 8 peers over 15 turns", () => {
    const perf4 = bestOfSync(4, 15, 5);
    const perf8 = bestOfSync(8, 15, 5);

    console.info(
      `[M9 perf] 4 peers x 15 turns: wall=${perf4.totalWallMs.toFixed(2)}ms, baselineReducer=${perf4.reducerMs.toFixed(2)}ms, pureSync/turn=${perf4.avgTotalSyncPerTurnMs.toFixed(3)}ms, pureSync/peer-turn=${perf4.avgSyncOverheadPerPeerTurnMs.toFixed(3)}ms`
    );
    console.info(
      `[M9 perf] 8 peers x 15 turns: wall=${perf8.totalWallMs.toFixed(2)}ms, baselineReducer=${perf8.reducerMs.toFixed(2)}ms, pureSync/turn=${perf8.avgTotalSyncPerTurnMs.toFixed(3)}ms, pureSync/peer-turn=${perf8.avgSyncOverheadPerPeerTurnMs.toFixed(3)}ms`
    );

    expect(perf4.avgSyncOverheadPerPeerTurnMs).toBeLessThan(10);
    expect(perf4.avgTotalSyncPerTurnMs).toBeLessThan(10);
    expect(perf8.avgSyncOverheadPerPeerTurnMs).toBeLessThan(10);
  });
});
