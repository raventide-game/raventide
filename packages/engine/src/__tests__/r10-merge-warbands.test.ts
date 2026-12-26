import { describe, expect, it } from "vitest";
import {
  applyCommand,
  applyTurnBatch,
  createInitialState,
  describeRankProgress,
  HexMap,
  isUndoableCommand,
  MAX_REGIMENTS_PER_WARBAND,
  orderTurnCommands,
  RANK_SPECS,
  recordCommand,
  TWIN_FJORDS_MAP,
  undoLastCommand,
  validateWireMessage,
  type GameCommand,
  type GameState,
  type Warband
} from "../index.js";

const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);
const BJORN = "clan-bjorn";
const HIRD = "clan-bjorn-hird";
const SCOUT = "clan-bjorn-scout";

function newState(): GameState {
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

const wb = (state: GameState, id: string): Warband => state.warbands.find((w) => w.id === id)!;
const patch = (state: GameState, id: string, changes: Partial<Warband>): GameState => ({
  ...state,
  warbands: state.warbands.map((w) => (w.id === id ? { ...w, ...changes } : w))
});
const merge = (fromWarbandId = SCOUT, toWarbandId = HIRD): GameCommand => ({
  type: "MERGE_WARBANDS",
  factionId: BJORN,
  fromWarbandId,
  toWarbandId
});
const apply = (state: GameState, command: GameCommand) => applyCommand(state, command, map);

describe("MERGE_WARBANDS", () => {
  it("moves every regiment into the target and removes the source", () => {
    const base = newState();
    const result = apply(base, merge());
    expect(result.state.warbands.some((w) => w.id === SCOUT)).toBe(false);
    expect(wb(result.state, HIRD).regiments).toEqual([...wb(base, HIRD).regiments, ...wb(base, SCOUT).regiments]);
    expect(wb(result.state, HIRD).remainingMp).toBeLessThan(wb(base, SCOUT).remainingMp);
    expect(result.events.map((e) => e.kind)).toContain("REGIMENTS_TRANSFERRED");
    expect(apply(base, merge()).state).toEqual(result.state);
  });

  it("rejects a union over the regiment cap", () => {
    const base = newState();
    const full = patch(base, HIRD, {
      regiments: Array.from({ length: MAX_REGIMENTS_PER_WARBAND }, (_, i) => ({
        ...wb(base, HIRD).regiments[0]!,
        id: `full-${i}`
      }))
    });
    expect(() => apply(full, merge())).toThrow(/at most 12 regiments/);
  });

  it("follows the exchange rules", () => {
    const base = newState();
    const far = patch(base, SCOUT, { coord: { q: wb(base, HIRD).coord.q + 3, r: wb(base, HIRD).coord.r } });
    expect(() => apply(far, merge())).toThrow(/same or adjacent/);
    expect(() => apply(patch(base, SCOUT, { remainingMp: 0 }), merge())).toThrow(/movement points/);
    expect(() => apply(patch(base, HIRD, { fieldDrill: true }), merge())).toThrow(/Field Drill/);
    expect(() => apply(base, merge(HIRD, HIRD))).toThrow();
    expect(() => apply(base, merge(SCOUT, "clan-astrid-hird"))).toThrow(/does not own/);
  });

  it("can be undone, orders before moves and passes the wire check", () => {
    const base = newState();
    const after = apply(base, merge()).state;
    expect(isUndoableCommand(merge())).toBe(true);
    const log = recordCommand(null, base, merge(), after);
    expect(undoLastCommand(log, map)!.state).toEqual(base);

    const move: GameCommand = { type: "MOVE_WARBAND", factionId: BJORN, warbandId: HIRD, path: [] };
    expect(orderTurnCommands([move, merge()])[0]!.type).toBe("MERGE_WARBANDS");
    expect(applyTurnBatch(base, { turn: base.turn, commands: [merge()] }, map).state.warbands.some((w) => w.id === SCOUT)).toBe(false);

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
    expect(validateWireMessage(reveal(merge()))).not.toBeNull();
    expect(validateWireMessage(reveal({ ...merge(), toWarbandId: undefined }))).toBeNull();
    expect(validateWireMessage(reveal({ ...merge(), regimentIds: ["x"] }))).toBeNull();
  });
});

describe("describeRankProgress", () => {
  it("counts XP inside the current rank", () => {
    const span = RANK_SPECS[3].minXp - RANK_SPECS[2].minXp;
    expect(describeRankProgress(RANK_SPECS[2].minXp + 12)).toEqual({
      rank: 2,
      current: 12,
      needed: span,
      label: `Rank 2 · 12/${span} XP`
    });
    expect(describeRankProgress(0).label).toBe(`Rank 1 · 0/${RANK_SPECS[2].minXp} XP`);
    expect(describeRankProgress(RANK_SPECS[2].minXp - 1).rank).toBe(1);
  });

  it("reports the cap", () => {
    expect(describeRankProgress(RANK_SPECS[5].minXp + 40)).toEqual({
      rank: 5,
      current: 0,
      needed: 0,
      label: "Rank 5 · Max rank"
    });
  });
});
