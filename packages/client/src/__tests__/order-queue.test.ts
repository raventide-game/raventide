import { describe, expect, it } from "vitest";
import {
  applyCommand,
  computeFactionVisibility,
  computeStateHash,
  createInitialState,
  getFactionObservers,
  hexDistance,
  HexMap,
  isLandPassable,
  planUndo,
  recordCommand,
  TWIN_FJORDS_MAP,
  undoLastCommand,
  VISIBILITY_VISIBLE,
  type AxialCoord,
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
    const next = applySeenCommand(seenBy(state), march, map, new Set(), seenBy(state));

    expect(next.warbands.find((w) => w.id === HIRD)!.coord).toEqual({ q: 5, r: 22 });
    expect(next.settlements.map((s) => s.id)).toEqual(state.settlements.map((s) => s.id).sort());
    expect(next.sieges).toEqual(state.sieges);
  });

  it("offers multiplayer undo past a march through an unseen hold", () => {
    const state = withHoldAt();
    const queue: GameCommand[] = [build(state), march];

    expect(planUndo(state, queue, map)).toBeNull();
    expect(
      planUndo(seenBy(state), queue, map, (sim, command) => applySeenCommand(sim, command, map, new Set(), seenBy(state)))?.commands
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

  it("judges a queued founding by what the faction saw when the turn began, not after queued moves of the founder or others", () => {
    const base = initial();
    const state: GameState = {
      ...base,
      factions: base.factions.map((f) => ({ ...f, treasury: { timber: 5000, iron: 5000, stone: 5000, silver: 5000 } })),
      settlements: base.settlements.map((s) => ({ ...s, karls: 200, food: 200 }))
    };
    const village = state.villages[0]!;
    const villageIdx = map.getTileIndex(village.coord.q, village.coord.r);
    const hird = state.warbands.find((w) => w.id === HIRD)!;
    const capital = state.settlements.find((s) => s.factionId === BJORN && s.isCapital)!;
    const placed = (coords: Record<string, AxialCoord>): GameState => ({
      ...state,
      warbands: [
        ...state.warbands.filter((w) => w.factionId !== BJORN),
        ...Object.entries(coords).map(([id, coord]) => ({ ...hird, id, coord, embarked: false }))
      ]
    });
    const sees = (coords: Record<string, AxialCoord>) =>
      computeFactionVisibility(map, [], getFactionObservers(placed(coords), map, BJORN)).tiers[villageIdx] ===
      VISIBILITY_VISIBLE;
    const free = (t: AxialCoord) =>
      isLandPassable(map.getTile(t)!) &&
      !state.warbands.some((w) => hexDistance(w.coord, t) === 0) &&
      !state.settlements.some((s) => hexDistance(s.coord, t) < 4);
    const ring = (d: number) => map.tiles.filter((t) => hexDistance(t, village.coord) === d && free(t));
    const setup = ring(2)
      .flatMap((site) =>
        ring(2).flatMap((away) =>
          ring(1)
            .filter((near) => hexDistance(near, away) === 1 && hexDistance(near, site) > 1 && hexDistance(away, site) > 1)
            .map((near) => ({ site, away, near }))
        )
      )
      .find(({ site, away }) => !sees({ [HIRD]: site, watch: away }))!;
    const found: GameCommand = { type: "FOUND_SETTLEMENT", factionId: BJORN, warbandId: HIRD, settlementId: capital.id };
    const moveIn: GameCommand = {
      type: "MOVE_WARBAND",
      factionId: BJORN,
      warbandId: "watch",
      path: [setup.away, setup.near]
    };

    expect(queuedOrderBlock(placed({ [HIRD]: setup.site, watch: setup.away }), [found, moveIn], map, new Set())).toBeUndefined();
    expect(queuedOrderBlock(placed({ [HIRD]: setup.site, watch: setup.near }), [found], map, new Set())).toMatch(/close/);
    const afterFound = applySeenCommand(placed({ [HIRD]: setup.site }), found, map, new Set(), placed({ [HIRD]: setup.site }));
    expect(afterFound.ownedSettlements).toMatchObject(
      Object.fromEntries(Object.entries(state.ownedSettlements).filter(([id]) => id !== BJORN))
    );
    const founderMovesIn: GameCommand = { ...moveIn, warbandId: HIRD };
    expect(queuedOrderBlock(placed({ [HIRD]: setup.away }), [founderMovesIn, found], map, new Set())).toBeUndefined();
  });
});
