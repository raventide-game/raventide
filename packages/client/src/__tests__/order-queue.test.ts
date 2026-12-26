import { describe, expect, it } from "vitest";
import {
  applyCommand,
  computeFactionVisibility,
  computeStateHash,
  createInitialState,
  getFactionObservers,
  HexMap,
  planUndo,
  recordCommand,
  TWIN_FJORDS_MAP,
  undoLastCommand,
  type GameCommand,
  type GameState
} from "@raventide/engine";
import { applySeenCommand, queuedOrderBlock, viewerState, walkedCommand } from "../ui/orderQueue.js";

const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);
const BJORN = "clan-bjorn";
const HIRD = "clan-bjorn-hird";
const HIDDEN = { q: 4, r: 23 };

function initial(): GameState {
  return createInitialState(
    {
      seed: 4242,
      mapId: "twin-fjords",
      factions: [
        { id: BJORN, name: "Clan Bjorn", isHuman: true },
        { id: "clan-astrid", name: "Clan Astrid", isHuman: false, botPersonality: "BERSERKER_RAIDER" }
      ]
    },
    map
  );
}

function withEnemyAt(): GameState {
  const base = initial();
  const enemy = base.warbands.find((w) => w.factionId !== BJORN)!;
  return { ...base, warbands: base.warbands.map((w) => (w.id === enemy.id ? { ...w, coord: HIDDEN } : w)) };
}

const march: GameCommand = {
  type: "MOVE_WARBAND",
  factionId: BJORN,
  warbandId: HIRD,
  path: [
    { q: 3, r: 27 },
    { q: 3, r: 26 },
    { q: 4, r: 25 },
    { q: 4, r: 24 },
    HIDDEN,
    { q: 5, r: 22 }
  ]
};

function build(state: GameState): GameCommand {
  const capital = state.settlements.find((s) => s.factionId === BJORN && s.isCapital)!;
  return { type: "START_CONSTRUCTION", factionId: BJORN, settlementId: capital.id, action: "BUILD", buildingKind: "FARMSTEAD" };
}

function withHoldAt(): GameState {
  const base = initial();
  const hold = base.settlements.find((s) => s.factionId !== BJORN)!;
  return { ...base, settlements: base.settlements.map((s) => (s.id === hold.id ? { ...s, coord: HIDDEN } : s)) };
}

function seenBy(state: GameState): GameState {
  const visibility = computeFactionVisibility(
    map,
    state.exploredByFaction[BJORN] ?? [],
    getFactionObservers(state, map, BJORN)
  );
  return viewerState(state, map, BJORN, visibility);
}

describe("queued order dry run", () => {
  it("does not reveal an enemy the viewer cannot see", () => {
    const state = withEnemyAt();
    const seen = seenBy(state);

    expect(queuedOrderBlock(state, [march], map, new Set())).toMatch(/enemy warband/);
    expect(seen.warbands.some((w) => w.factionId !== BJORN)).toBe(false);
    expect(queuedOrderBlock(seen, [march], map, new Set())).toBeUndefined();
  });

  it("does not reveal a hold the viewer has not seen", () => {
    const state = withHoldAt();
    const holdTile = map.getTileIndex(HIDDEN.q, HIDDEN.r);

    expect(queuedOrderBlock(seenBy(state), [march], map, new Set())).toBeUndefined();
    expect(queuedOrderBlock(seenBy(state), [march], map, new Set([holdTile]))).toMatch(/hostile settlement/);
  });

  it("keeps unseen holds and their sieges after a dry-run march", () => {
    const base = withHoldAt();
    const hold = base.settlements.find((s) => s.factionId !== BJORN)!;
    const state: GameState = {
      ...base,
      sieges: [
        {
          id: "siege-third",
          settlementId: hold.id,
          besiegerFactionId: "clan-third",
          besiegerWarbandId: "clan-third-hird",
          turnsUnderSiege: 1,
          rationing: "FULL",
          coastalBlockaded: false,
          rams: 0,
          towers: 0
        }
      ]
    };
    const next = applySeenCommand(seenBy(state), march, map, new Set());

    expect(next.warbands.find((w) => w.id === HIRD)!.coord).toEqual({ q: 5, r: 22 });
    expect(next.settlements.map((s) => s.id)).toEqual(state.settlements.map((s) => s.id).sort());
    expect(next.sieges).toEqual(state.sieges);
  });

  it("offers multiplayer undo past a march through an unseen hold", () => {
    const state = withHoldAt();
    const queue: GameCommand[] = [build(state), march];

    expect(planUndo(state, queue, map)).toBeNull();
    expect(
      planUndo(seenBy(state), queue, map, (sim, command) => applySeenCommand(sim, command, map, new Set()))?.commands
    ).toEqual([march]);
  });

  it("halts a local march at a hidden blocker and spends the MP walked", () => {
    for (const state of [withEnemyAt(), withHoldAt()]) {
      const before = state.warbands.find((w) => w.id === HIRD)!;
      const res = applyCommand(state, march, map, true);
      const after = res.state.warbands.find((w) => w.id === HIRD)!;

      expect(after.coord).toEqual({ q: 4, r: 24 });
      expect(after.remainingMp).toBeLessThan(before.remainingMp);
      expect(res.events.some((e) => e.kind === "WARBAND_MOVE_BLOCKED")).toBe(true);
    }
  });

  it("undoes an earlier order past a halted march, keeping only the walked steps", () => {
    const s0 = withEnemyAt();
    const s1 = applyCommand(s0, build(s0), map).state;
    const res = applyCommand(s1, march, map, true);
    const walked = walkedCommand(march, res);
    const log = recordCommand(recordCommand(null, s0, build(s0), s1), s1, walked, res.state);

    expect(walked.type === "MOVE_WARBAND" && walked.path).toEqual(march.type === "MOVE_WARBAND" && march.path.slice(0, 4));
    expect(walkedCommand(march, applyCommand(initial(), march, map, true))).toBe(march);
    expect(computeStateHash(undoLastCommand(log, map)!.state)).toBe(
      computeStateHash(applyCommand(s0, march, map, true).state)
    );
  });
});
