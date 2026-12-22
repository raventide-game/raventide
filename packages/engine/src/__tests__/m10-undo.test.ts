import { describe, expect, it } from "vitest";
import {
  applyCommand,
  applyTurnBatch,
  canUndoLastCommand,
  computeStateHash,
  createInitialState,
  HexMap,
  hexNeighbors,
  isUndoableCommand,
  isWaterTerrain,
  recordCommand,
  replayCommands,
  TWIN_FJORDS_MAP,
  undoLastCommand,
  type AxialCoord,
  type GameCommand,
  type GameState,
  type Settlement,
  type UndoLog,
  type Warband
} from "../index.js";

const twinFjords = HexMap.fromDefinition(TWIN_FJORDS_MAP);
const BJORN = "clan-bjorn";
const BJORN_HIRD = "clan-bjorn-hird";

const EXPECTED_UNDOABLE: Record<GameCommand["type"], boolean> = {
  NOOP: false,
  RECORD_DEED: false,
  MOVE_WARBAND: false,
  START_CONSTRUCTION: true,
  CANCEL_CONSTRUCTION: true,
  RECRUIT_REGIMENT: true,
  CANCEL_RECRUITMENT: true,
  START_EXPEDITION: true,
  CANCEL_EXPEDITION: true,
  START_SIEGE: false,
  SET_SIEGE_RATIONS: false,
  BUILD_SIEGE_EQUIPMENT: false,
  LIFT_SIEGE: false,
  RESOLVE_SIEGE_ASSAULT: false,
  APPLY_WARBAND_BATTLE: false,
  UNLOCK_TRADITION: true,
  UNLOCK_SCIENCE: true,
  SET_WARBAND_DRILL: true,
  PILLAGE_SETTLEMENT: false,
  SET_CULT_FOCUS: true,
  CHOOSE_FAITH_PATH: false,
  RESOLVE_DILEMMA: false,
  PROPOSE_TREATY: false,
  RESPOND_TREATY: false,
  DECLARE_WAR: false,
  BREAK_TREATY: false,
  EXECUTE_COVERT_OP: false
};

function newState(): GameState {
  return createInitialState(
    {
      seed: 79301,
      mapId: "twin-fjords",
      factions: [
        { id: BJORN, name: "Clan Bjorn", isHuman: true },
        { id: "clan-astrid", name: "Clan Astrid", isHuman: false, botPersonality: "BERSERKER_RAIDER" }
      ]
    },
    twinFjords
  );
}

function capitalOf(state: GameState): Settlement {
  return state.settlements.find((s) => s.factionId === BJORN && s.isCapital)!;
}

function advance(state: GameState, count: number): GameState {
  let next = state;
  for (let i = 0; i < count; i++) {
    next = applyTurnBatch(next, { turn: next.turn, commands: [] }, twinFjords).state;
  }
  return next;
}

function apply(state: GameState, command: GameCommand): GameState {
  return applyCommand(state, command, twinFjords).state;
}

function buildCommand(kind: "FARMSTEAD" | "TRAINING_YARD", state: GameState): GameCommand {
  return {
    type: "START_CONSTRUCTION",
    factionId: BJORN,
    settlementId: capitalOf(state).id,
    action: "BUILD",
    buildingKind: kind
  };
}

function builtTrainingYard(): GameState {
  const base = newState();
  return advance(apply(base, buildCommand("TRAINING_YARD", base)), 3);
}

function coastalLanding(state: GameState): AxialCoord {
  const hostile = capitalOf(state).coord;
  const landing = hexNeighbors(hostile).find((c) => {
    const tile = twinFjords.getTile(c);
    return tile !== undefined && isWaterTerrain(tile.terrain);
  });
  if (!landing) throw new Error("capital has no adjacent water");
  return landing;
}

function embarkedHird(): GameState {
  const base = newState();
  const landing = coastalLanding(base);
  return {
    ...base,
    warbands: base.warbands.map((w: Warband) =>
      w.id === BJORN_HIRD ? { ...w, coord: landing, embarked: true, fleetMode: "naval_shallow" } : w
    )
  };
}

function undoOnce(log: UndoLog): { log: UndoLog; state: GameState } {
  const next = undoLastCommand(log, twinFjords);
  return { log: next, state: next.state };
}

function hashOf(state: GameState): string {
  return computeStateHash(state);
}

describe("isUndoableCommand", () => {
  for (const [type, expected] of Object.entries(EXPECTED_UNDOABLE)) {
    it(`classifies ${type} as ${expected ? "undoable" : "barrier"}`, () => {
      expect(isUndoableCommand({ type, factionId: BJORN } as GameCommand)).toBe(expected);
    });
  }
});

describe("undo by replay", () => {
  it("restores the exact pre-action hash after a started construction", () => {
    const before = newState();
    const command = buildCommand("TRAINING_YARD", before);
    const after = apply(before, command);
    const log = recordCommand(null, before, command, after);

    expect(canUndoLastCommand(log, after)).toBe(true);
    const undone = undoOnce(log);
    expect(hashOf(undone.state)).toBe(hashOf(before));
    expect(canUndoLastCommand(undone.log, undone.state)).toBe(false);
  });

  it("restores the exact pre-action hash after a started recruitment", () => {
    const before = builtTrainingYard();
    const command: GameCommand = {
      type: "RECRUIT_REGIMENT",
      factionId: BJORN,
      settlementId: capitalOf(before).id,
      regimentType: "SPEARMEN"
    };
    const after = apply(before, command);
    expect(hashOf(after)).not.toBe(hashOf(before));

    const undone = undoOnce(recordCommand(null, before, command, after));
    expect(hashOf(undone.state)).toBe(hashOf(before));
  });

  it("restores the exact pre-action hash after a started expedition", () => {
    const before = embarkedHird();
    const command: GameCommand = {
      type: "START_EXPEDITION",
      factionId: BJORN,
      warbandId: BJORN_HIRD,
      kind: "EXPLORE"
    };
    const after = apply(before, command);
    expect(hashOf(after)).not.toBe(hashOf(before));

    const undone = undoOnce(recordCommand(null, before, command, after));
    expect(hashOf(undone.state)).toBe(hashOf(before));
  });

  it("undoes three undoable commands one by one through each earlier hash", () => {
    const s0 = newState();
    const c1 = buildCommand("FARMSTEAD", s0);
    const s1 = apply(s0, c1);
    const c2 = buildCommand("TRAINING_YARD", s1);
    const s2 = apply(s1, c2);
    const c3: GameCommand = {
      type: "SET_WARBAND_DRILL",
      factionId: BJORN,
      warbandId: BJORN_HIRD,
      enabled: true
    };
    const s3 = apply(s2, c3);

    let log = recordCommand(null, s0, c1, s1);
    log = recordCommand(log, s1, c2, s2);
    log = recordCommand(log, s2, c3, s3);
    expect(log.commands).toHaveLength(3);

    const step3 = undoOnce(log);
    expect(hashOf(step3.state)).toBe(hashOf(s2));
    const step2 = undoOnce(step3.log);
    expect(hashOf(step2.state)).toBe(hashOf(s1));
    const step1 = undoOnce(step2.log);
    expect(hashOf(step1.state)).toBe(hashOf(s0));
    expect(canUndoLastCommand(step1.log, step1.state)).toBe(false);
  });

  it("replayCommands with no commands returns the snapshot", () => {
    const base = newState();
    expect(hashOf(replayCommands(base, [], twinFjords))).toBe(hashOf(base));
  });
});

describe("undo stack barriers", () => {
  it("empties the stack when a barrier command is applied", () => {
    const s0 = newState();
    const c1 = buildCommand("FARMSTEAD", s0);
    const s1 = apply(s0, c1);
    const barrier: GameCommand = { type: "RECORD_DEED", factionId: BJORN, renownDelta: 1 };
    const s2 = apply(s1, barrier);

    const log = recordCommand(recordCommand(null, s0, c1, s1), s1, barrier, s2);
    expect(log.commands).toHaveLength(0);
    expect(canUndoLastCommand(log, s2)).toBe(false);
  });

  it("does not undo past a barrier when an undoable command follows it", () => {
    const s0 = newState();
    const barrier: GameCommand = { type: "MOVE_WARBAND", factionId: BJORN, warbandId: BJORN_HIRD, path: [] };
    const s1 = { ...s0 };
    const c2 = buildCommand("FARMSTEAD", s1);
    const s2 = apply(s1, c2);

    const withBarrier = recordCommand(null, s0, barrier, s1);
    const log = recordCommand(withBarrier, s1, c2, s2);
    expect(log.commands).toEqual([c2]);
    const undone = undoOnce(log);
    expect(hashOf(undone.state)).toBe(hashOf(s1));
    expect(canUndoLastCommand(undone.log, undone.state)).toBe(false);
  });
});

describe("undo log staleness", () => {
  it("disables undo when the state changed without a recorded command", () => {
    const s0 = newState();
    const c1 = buildCommand("FARMSTEAD", s0);
    const s1 = apply(s0, c1);
    const log = recordCommand(null, s0, c1, s1);

    const endOfTurn = advance(s1, 1);
    expect(canUndoLastCommand(log, endOfTurn)).toBe(false);
  });

  it("restarts the log from the new turn state after End Turn", () => {
    const s0 = newState();
    const c1 = buildCommand("FARMSTEAD", s0);
    const s1 = apply(s0, c1);
    const log = recordCommand(null, s0, c1, s1);

    const newTurn = advance(s1, 1);
    const c2: GameCommand = {
      type: "SET_WARBAND_DRILL",
      factionId: BJORN,
      warbandId: BJORN_HIRD,
      enabled: true
    };
    const s2 = apply(newTurn, c2);
    const next = recordCommand(log, newTurn, c2, s2);

    expect(next.commands).toEqual([c2]);
    const undone = undoOnce(next);
    expect(hashOf(undone.state)).toBe(hashOf(newTurn));
  });
});
