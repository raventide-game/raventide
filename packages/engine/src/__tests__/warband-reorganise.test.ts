import { describe, expect, it } from "vitest";
import {
  applyCommand,
  applyTurnBatch,
  commandPhase,
  createInitialState,
  HexMap,
  hexDistance,
  hexNeighbors,
  isLandPassable,
  isUndoableCommand,
  MAX_REGIMENTS_PER_WARBAND,
  orderTurnCommands,
  TWIN_FJORDS_MAP,
  validateWireMessage,
  type AxialCoord,
  type GameCommand,
  type GameState,
  type Warband
} from "../index.js";

const twinFjords = HexMap.fromDefinition(TWIN_FJORDS_MAP);
const BJORN = "clan-bjorn";
const ASTRID = "clan-astrid";
const HIRD = "clan-bjorn-hird";
const SCOUT = "clan-bjorn-scout";

function newState(): GameState {
  return createInitialState(
    {
      seed: 4242,
      mapId: "twin-fjords",
      factions: [
        { id: BJORN, name: "Clan Bjorn", isHuman: true },
        { id: ASTRID, name: "Clan Astrid", isHuman: false, botPersonality: "BERSERKER_RAIDER" }
      ]
    },
    twinFjords
  );
}

function apply(state: GameState, command: GameCommand): GameState {
  return applyCommand(state, command, twinFjords).state;
}

function wb(state: GameState, id: string): Warband {
  return state.warbands.find((w) => w.id === id)!;
}

function patch(state: GameState, id: string, changes: Partial<Warband>): GameState {
  return { ...state, warbands: state.warbands.map((w) => (w.id === id ? { ...w, ...changes } : w)) };
}

function freeNeighbors(state: GameState, warbandId = HIRD): AxialCoord[] {
  return hexNeighbors(wb(state, warbandId).coord).filter((c) => {
    const tile = twinFjords.getTile(c);
    return (
      tile !== undefined &&
      isLandPassable(tile) &&
      !state.warbands.some((w) => hexDistance(w.coord, c) === 0) &&
      !state.settlements.some((s) => hexDistance(s.coord, c) === 0)
    );
  });
}

function split(state: GameState, regimentIds: string[], to?: AxialCoord, warbandId = HIRD): GameCommand {
  const target = to ?? freeNeighbors(state, warbandId)[0];
  if (!target) throw new Error(`No free neighbour around ${warbandId}`);
  return { type: "SPLIT_WARBAND", factionId: BJORN, warbandId, regimentIds, to: target };
}

function transfer(fromWarbandId: string, toWarbandId: string, regimentIds: string[]): GameCommand {
  return { type: "TRANSFER_REGIMENTS", factionId: BJORN, fromWarbandId, toWarbandId, regimentIds };
}

describe("warband reorganisation", () => {
  it("splits regiments into a new warband on a free adjacent land tile", () => {
    const base = newState();
    const result = applyCommand(base, split(base, [`${HIRD}-r3`]), twinFjords);
    const after = result.state;
    const hird = wb(after, HIRD);
    const created = after.warbands.filter(
      (w) => w.factionId === BJORN && !base.warbands.some((b) => b.id === w.id)
    );

    expect(created).toHaveLength(1);
    const fresh = created[0]!;
    expect(hird.regiments.map((r) => r.id)).toEqual([`${HIRD}-r1`, `${HIRD}-r2`]);
    expect(hird.commander).toBeDefined();
    expect(fresh.regiments.map((r) => r.id)).toEqual([`${HIRD}-r3`]);
    expect(fresh.commander).toBeUndefined();
    expect(hexDistance(fresh.coord, hird.coord)).toBe(1);
    expect(isLandPassable(twinFjords.getTile(fresh.coord)!)).toBe(true);
    expect(after.warbands.filter((w) => w.id !== fresh.id).some((w) => hexDistance(w.coord, fresh.coord) === 0)).toBe(false);
    expect(fresh.remainingMp).toBeLessThan(wb(base, HIRD).remainingMp);
    expect(fresh.remainingMp).toBeLessThanOrEqual(fresh.maxMp);
    expect(result.events.some((e) => e.kind === "WARBAND_SPLIT")).toBe(true);
    expect(isUndoableCommand(split(base, [`${HIRD}-r3`]))).toBe(false);
    expect(isUndoableCommand(transfer(SCOUT, HIRD, [`${BJORN}-scout-r1`]))).toBe(true);
  });

  it("gives repeated splits distinct ids", () => {
    const first = newState();
    const once = apply(first, split(first, [`${HIRD}-r3`]));
    const twice = apply(once, split(once, [`${HIRD}-r2`]));
    const ids = twice.warbands.map((w) => w.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(twice.warbands.filter((w) => w.factionId === BJORN)).toHaveLength(4);
  });

  it("does not move regiments without movement points", () => {
    const tired = patch(newState(), HIRD, { remainingMp: 0 });
    expect(() => apply(tired, split(tired, [`${HIRD}-r3`]))).toThrow(/movement points/);
    expect(() => apply(tired, transfer(HIRD, SCOUT, [`${HIRD}-r3`]))).toThrow();

    let state = newState();
    const start = wb(state, HIRD).coord;
    const startMp = wb(state, HIRD).remainingMp;
    for (let i = 0; i < 6; i++) {
      const before = new Set(state.warbands.map((w) => w.id));
      try {
        state = apply(state, split(state, [`${HIRD}-r3`]));
      } catch {
        break;
      }
      const fresh = state.warbands.find((w) => !before.has(w.id))!;
      state = apply(state, transfer(HIRD, fresh.id, [`${HIRD}-r1`, `${HIRD}-r2`]));
      state = patch(state, fresh.id, { id: HIRD, regiments: wb(state, fresh.id).regiments });
    }
    const walked = hexDistance(wb(state, HIRD).coord, start);
    expect(walked).toBeGreaterThan(0);
    expect(wb(state, HIRD).remainingMp).toBeLessThanOrEqual(startMp - walked);
  });

  it("applies reorganisation before moves in a turn batch", () => {
    const base = newState();
    const afterSplit = apply(base, split(base, [`${HIRD}-r3`]));
    const fresh = afterSplit.warbands.find((w) => !base.warbands.some((b) => b.id === w.id))!;
    const target = hexNeighbors(fresh.coord).find((c) => {
      const tile = twinFjords.getTile(c);
      return tile !== undefined && isLandPassable(tile) && !afterSplit.warbands.some((w) => hexDistance(w.coord, c) === 0);
    })!;
    const move: GameCommand = { type: "MOVE_WARBAND", factionId: BJORN, warbandId: fresh.id, path: [fresh.coord, target] };
    expect(apply(afterSplit, move).warbands.find((w) => w.id === fresh.id)!.coord).toEqual(target);

    expect(orderTurnCommands([move, split(base, [`${HIRD}-r3`])]).map((c) => c.type)).toEqual(["SPLIT_WARBAND", "MOVE_WARBAND"]);
    expect(commandPhase(split(base, [`${HIRD}-r3`]))).toBeLessThanOrEqual(1);
    expect(commandPhase(move)).toBeGreaterThan(1);
    const batch = applyTurnBatch(base, { turn: base.turn, commands: [move, split(base, [`${HIRD}-r3`])] }, twinFjords);
    expect(batch.state.warbands.find((w) => w.id === fresh.id)!.coord).toEqual(target);
  });

  it("resolves same-phase reorganisation in canonical order, not click order", () => {
    const base = newState();
    const scoutTile = wb(base, SCOUT).coord;
    const absorb = transfer(SCOUT, HIRD, [`${BJORN}-scout-r1`]);
    const splitOntoScout = split(base, [`${HIRD}-r3`], scoutTile);
    expect(() => apply(apply(base, absorb), splitOntoScout)).not.toThrow();
    expect(orderTurnCommands([absorb, splitOntoScout])).toEqual([splitOntoScout, absorb]);
    expect(() => apply(base, splitOntoScout)).toThrow(/transfer regiments instead/);
  });

  it("rejects invalid splits", () => {
    const base = newState();
    expect(() => apply(base, split(base, []))).toThrow();
    expect(() => apply(base, split(base, [`${HIRD}-r1`, `${HIRD}-r2`, `${HIRD}-r3`]))).toThrow();
    expect(() => apply(base, split(base, [`${HIRD}-r3`, `${HIRD}-r3`]))).toThrow();
    expect(() => apply(base, split(base, ["missing"]))).toThrow();
    expect(() =>
      apply(base, { ...split(base, [`${HIRD}-r3`]), factionId: ASTRID })
    ).toThrow();
    expect(() => apply(patch(base, HIRD, { embarked: true }), split(base, [`${HIRD}-r3`]))).toThrow();
    expect(() => apply(patch(base, HIRD, { fieldDrill: true }), split(base, [`${HIRD}-r3`]))).toThrow();
    expect(() =>
      apply(patch(base, HIRD, { expedition: { kind: "EXPLORE", startedTurn: 1 } }), split(base, [`${HIRD}-r3`]))
    ).toThrow();
  });

  it("merges a warband into an adjacent one when all regiments move", () => {
    const base = newState();
    expect(hexDistance(wb(base, SCOUT).coord, wb(base, HIRD).coord)).toBe(1);
    const result = applyCommand(base, transfer(SCOUT, HIRD, [`${BJORN}-scout-r1`]), twinFjords);
    expect(result.state.warbands.some((w) => w.id === SCOUT)).toBe(false);
    expect(wb(result.state, HIRD).regiments).toHaveLength(4);
    expect(result.events.some((e) => e.kind === "REGIMENTS_TRANSFERRED")).toBe(true);
  });

  it("moves part of a warband without raising movement points", () => {
    const base = patch(newState(), HIRD, { remainingMp: 0 });
    const after = apply(base, transfer(SCOUT, HIRD, [`${BJORN}-scout-r1`]));
    expect(wb(after, HIRD).remainingMp).toBe(0);

    const partial = apply(newState(), transfer(HIRD, SCOUT, [`${HIRD}-r3`]));
    expect(wb(partial, HIRD).regiments).toHaveLength(2);
    expect(wb(partial, SCOUT).regiments.map((r) => r.id)).toEqual([`${BJORN}-scout-r1`, `${HIRD}-r3`]);
    expect(wb(partial, SCOUT).remainingMp).toBeLessThanOrEqual(wb(partial, SCOUT).maxMp);
  });

  it("rejects invalid transfers", () => {
    const base = newState();
    const far = patch(base, SCOUT, { coord: { q: wb(base, HIRD).coord.q + 3, r: wb(base, HIRD).coord.r } });
    expect(() => apply(far, transfer(SCOUT, HIRD, [`${BJORN}-scout-r1`]))).toThrow();
    expect(() => apply(base, transfer(HIRD, HIRD, [`${HIRD}-r1`]))).toThrow();
    expect(() => apply(base, transfer(HIRD, SCOUT, []))).toThrow();
    expect(() => apply(base, transfer(HIRD, SCOUT, ["missing"]))).toThrow();
    expect(() => apply(base, transfer(HIRD, "clan-astrid-hird", [`${HIRD}-r1`]))).toThrow();
    expect(() => apply(patch(base, SCOUT, { embarked: true }), transfer(HIRD, SCOUT, [`${HIRD}-r3`]))).toThrow();
    expect(() => apply(patch(base, SCOUT, { fieldDrill: true }), transfer(HIRD, SCOUT, [`${HIRD}-r3`]))).toThrow();

    const hird = wb(base, HIRD);
    const fullRegiments = Array.from({ length: MAX_REGIMENTS_PER_WARBAND }, (_, i) => ({
      ...hird.regiments[0]!,
      id: `${HIRD}-full-${i}`
    }));
    const full = patch(base, HIRD, { regiments: fullRegiments });
    expect(() => apply(full, transfer(SCOUT, HIRD, [`${BJORN}-scout-r1`]))).toThrow();

    const besieging: GameState = {
      ...base,
      sieges: [{ ...({} as GameState["sieges"][number]), id: "siege-x", besiegerWarbandId: HIRD }]
    };
    expect(() => apply(besieging, transfer(SCOUT, HIRD, [`${BJORN}-scout-r1`]))).toThrow();
  });

  it("accepts reorganisation commands on the wire and rejects malformed ones", () => {
    const base = newState();
    const reveal = (command: unknown): unknown => ({
      protocolVersion: 6,
      roomId: "ROOM01",
      type: "TURN_REVEAL",
      turn: 1,
      peerId: "peer-alpha",
      factionId: BJORN,
      commands: [command],
      nonce: "nonce-0123456789abcdef"
    });
    expect(validateWireMessage(reveal(split(base, [`${HIRD}-r3`])))).not.toBeNull();
    expect(validateWireMessage(reveal(transfer(SCOUT, HIRD, [`${BJORN}-scout-r1`])))).not.toBeNull();
    expect(validateWireMessage(reveal(split(base, [])))).toBeNull();
    expect(validateWireMessage(reveal({ ...split(base, [`${HIRD}-r3`]), extra: 1 }))).toBeNull();
    expect(validateWireMessage(reveal(split(base, [1 as unknown as string])))).toBeNull();
    expect(
      validateWireMessage(reveal(split(base, Array.from({ length: MAX_REGIMENTS_PER_WARBAND + 1 }, (_, i) => `r${i}`))))
    ).toBeNull();
    expect(validateWireMessage(reveal({ ...transfer(SCOUT, HIRD, ["x"]), toWarbandId: undefined }))).toBeNull();
    expect(validateWireMessage(reveal({ ...split(base, [`${HIRD}-r3`]), to: undefined }))).toBeNull();
    expect(validateWireMessage(reveal({ ...split(base, [`${HIRD}-r3`]), to: { q: 1.5, r: 0 } }))).toBeNull();
    expect(validateWireMessage(reveal({ ...split(base, [`${HIRD}-r3`]), to: { q: 1, r: 0, s: -1 } }))).toBeNull();
  });

  it("places the new warband on the tile the player chooses", () => {
    const base = newState();
    expect(freeNeighbors(base).length).toBeGreaterThanOrEqual(2);
    for (const to of freeNeighbors(base)) {
      const fresh = apply(base, split(base, [`${HIRD}-r3`], to)).warbands.find(
        (w) => !base.warbands.some((b) => b.id === w.id)
      )!;
      expect(fresh.coord).toEqual(to);
    }
  });

  it("rejects split tiles that are not free adjacent land", () => {
    const base = newState();
    const hird = wb(base, HIRD).coord;
    const sea = hexNeighbors(hird).find((c) => {
      const tile = twinFjords.getTile(c);
      return tile === undefined || !isLandPassable(tile);
    });
    expect(sea).toBeDefined();
    expect(() => apply(base, split(base, [`${HIRD}-r3`], sea))).toThrow(/not a passable land tile/);
    expect(() => apply(base, split(base, [`${HIRD}-r3`], { q: hird.q + 2, r: hird.r }))).toThrow(/not a passable land tile/);
    expect(() => apply(base, split(base, [`${HIRD}-r3`], hird))).toThrow(/transfer/);
    expect(() => apply(base, split(base, [`${HIRD}-r3`], wb(base, SCOUT).coord))).toThrow(/transfer/);
    const enemyHold = base.settlements.find((s) => s.factionId !== BJORN)!;
    const nearHold = patch(base, HIRD, {
      coord: hexNeighbors(enemyHold.coord).find((c) => {
        const tile = twinFjords.getTile(c);
        return tile !== undefined && isLandPassable(tile) && !base.warbands.some((w) => hexDistance(w.coord, c) === 0);
      })!
    });
    expect(() => apply(nearHold, split(nearHold, [`${HIRD}-r3`], enemyHold.coord))).toThrow(/foreign settlement/);
  });

  it("does not let other warbands change where a split lands", () => {
    const base = newState();
    const [hiddenAt, chosen] = freeNeighbors(base) as [AxialCoord, AxialCoord];
    const enemy = base.warbands.find((w) => w.factionId === ASTRID)!;
    const ambushed = patch(base, enemy.id, { coord: hiddenAt });

    const clear = apply(base, split(base, [`${HIRD}-r3`], chosen));
    const withHidden = apply(ambushed, split(ambushed, [`${HIRD}-r3`], chosen));
    const created = (s: GameState) => s.warbands.find((w) => !base.warbands.some((b) => b.id === w.id))!;
    expect(created(withHidden)).toEqual(created(clear));
    expect(() => apply(ambushed, split(ambushed, [`${HIRD}-r3`], hiddenAt))).toThrow(/Blocked by a warband/);
  });
});
