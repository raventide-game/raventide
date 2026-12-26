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
  START_VOYAGE: true,
  SELL_THRALLS: true,
  FREE_THRALLS: true,
  HOLD_FEAST: true,
  START_SIEGE: false,
  SET_SIEGE_RATIONS: false,
  BUILD_SIEGE_EQUIPMENT: false,
  LIFT_SIEGE: false,
  RESOLVE_SIEGE_ASSAULT: false,
  APPLY_WARBAND_BATTLE: false,
  ATTACK_WARBAND: false,
  UNLOCK_TRADITION: true,
  UNLOCK_SCIENCE: true,
  SET_WARBAND_DRILL: true,
  SET_WARBAND_STANCE: true,
  RECRUIT_LORD: false,
  APPOINT_LORD: false,
  UNLOCK_LORD_SKILL: false,
  DISBAND_REGIMENT: true,
  SPLIT_WARBAND: false,
  TRANSFER_REGIMENTS: true,
  MERGE_WARBANDS: true,
  PILLAGE_SETTLEMENT: false,
  RAID_VILLAGE: false,
  CAPTURE_VILLAGE: false,
  RAZE_VILLAGE: false,
  DEMAND_TRIBUTE: false,
  FOUND_SETTLEMENT: false,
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
  const next = undoLastCommand(log, twinFjords)!;
  return { log: next, state: next.state };
}

function hashOf(state: GameState): string {
  return computeStateHash(state);
}

describe("isUndoableCommand", () => {
  for (const [type, expected] of Object.entries(EXPECTED_UNDOABLE)) {
    it(`classifies ${type} as ${expected ? "undoable" : "not undoable"}`, () => {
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

    expect(canUndoLastCommand(log, after, twinFjords)).toBe(true);
    const undone = undoOnce(log);
    expect(hashOf(undone.state)).toBe(hashOf(before));
    expect(canUndoLastCommand(undone.log, undone.state, twinFjords)).toBe(false);
  });

  it("restores the exact pre-action hash after a started recruitment", () => {
    const before = builtTrainingYard();
    const command: GameCommand = {
      type: "RECRUIT_REGIMENT",
      factionId: BJORN,
      warbandId: BJORN_HIRD,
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
    expect(canUndoLastCommand(step1.log, step1.state, twinFjords)).toBe(false);
  });

  it("replayCommands with no commands returns the snapshot", () => {
    const base = newState();
    expect(hashOf(replayCommands(base, [], twinFjords))).toBe(hashOf(base));
  });
});

function firstLegalMove(state: GameState): GameCommand {
  const hird = state.warbands.find((w: Warband) => w.id === BJORN_HIRD)!;
  for (const coord of hexNeighbors(hird.coord)) {
    const tile = twinFjords.getTile(coord);
    if (tile === undefined || isWaterTerrain(tile.terrain)) continue;
    const command: GameCommand = {
      type: "MOVE_WARBAND",
      factionId: BJORN,
      warbandId: BJORN_HIRD,
      path: [hird.coord, coord]
    };
    try {
      applyCommand(state, command, twinFjords);
      return command;
    } catch {
      continue;
    }
  }
  throw new Error("hird has no legal move");
}

describe("undo past replayable commands", () => {
  it("reopens the track when undoing a construction start", () => {
    const s0 = newState();
    const build = buildCommand("FARMSTEAD", s0);
    const s1 = apply(s0, build);
    const log = recordCommand(null, s0, build, s1);

    const undone = undoOnce(log);
    expect(hashOf(undone.state)).toBe(hashOf(s0));
    expect(() => apply(undone.state, buildCommand("FARMSTEAD", undone.state))).not.toThrow();
  });

  it("removes an earlier construction and keeps a later move", () => {
    const s0 = newState();
    const build = buildCommand("FARMSTEAD", s0);
    const s1 = apply(s0, build);
    const move = firstLegalMove(s1);
    const s2 = apply(s1, move);

    const log = recordCommand(recordCommand(null, s0, build, s1), s1, move, s2);
    expect(log.commands).toEqual([build, move]);

    const undone = undoOnce(log);
    expect(hashOf(undone.state)).toBe(hashOf(apply(s0, move)));
    expect(undone.log.commands).toEqual([move]);
    expect(canUndoLastCommand(undone.log, undone.state, twinFjords)).toBe(false);
  });

  it("undoes the newest undoable command first and then reaches the earlier one past the move", () => {
    const s0 = newState();
    const build = buildCommand("FARMSTEAD", s0);
    const s1 = apply(s0, build);
    const move = firstLegalMove(s1);
    const s2 = apply(s1, move);
    const training = buildCommand("TRAINING_YARD", s2);
    const s3 = apply(s2, training);

    let log = recordCommand(null, s0, build, s1);
    log = recordCommand(log, s1, move, s2);
    log = recordCommand(log, s2, training, s3);

    const undoneTraining = undoOnce(log);
    expect(hashOf(undoneTraining.state)).toBe(hashOf(s2));
    const undoneBuild = undoOnce(undoneTraining.log);
    expect(hashOf(undoneBuild.state)).toBe(hashOf(apply(s0, move)));
  });

  it("refuses the undo when replaying the remaining commands throws", () => {
    const s0 = newState();
    const drillOn: GameCommand = { type: "SET_WARBAND_DRILL", factionId: BJORN, warbandId: BJORN_HIRD, enabled: true };
    const base = apply(s0, drillOn);
    const drillOff: GameCommand = { type: "SET_WARBAND_DRILL", factionId: BJORN, warbandId: BJORN_HIRD, enabled: false };
    const s1 = apply(base, drillOff);
    const move = firstLegalMove(s1);
    const s2 = apply(s1, move);

    const log = recordCommand(recordCommand(null, base, drillOff, s1), s1, move, s2);
    expect(canUndoLastCommand(log, s2, twinFjords)).toBe(false);
    expect(undoLastCommand(log, twinFjords)).toBeNull();
    expect(log.state).toBe(s2);
  });
});

describe("undo stack barriers", () => {
  it("empties the stack when a barrier command is applied", () => {
    const s0 = newState();
    const c1 = buildCommand("FARMSTEAD", s0);
    const s1 = apply(s0, c1);
    const barrier: GameCommand = { type: "DECLARE_WAR", factionId: BJORN, targetFactionId: "clan-astrid" };
    const s2 = apply(s1, barrier);

    const log = recordCommand(recordCommand(null, s0, c1, s1), s1, barrier, s2);
    expect(log.commands).toHaveLength(0);
    expect(canUndoLastCommand(log, s2, twinFjords)).toBe(false);
  });

  it("does not undo past a barrier when an undoable command follows it", () => {
    const s0 = newState();
    const c1 = buildCommand("FARMSTEAD", s0);
    const s1 = apply(s0, c1);
    const barrier: GameCommand = { type: "DECLARE_WAR", factionId: BJORN, targetFactionId: "clan-astrid" };
    const s2 = apply(s1, barrier);
    const c3 = buildCommand("TRAINING_YARD", s2);
    const s3 = apply(s2, c3);

    const log = recordCommand(recordCommand(recordCommand(null, s0, c1, s1), s1, barrier, s2), s2, c3, s3);
    expect(log.commands).toEqual([c3]);
    const undone = undoOnce(log);
    expect(hashOf(undone.state)).toBe(hashOf(s2));
    expect(canUndoLastCommand(undone.log, undone.state, twinFjords)).toBe(false);
  });
});

describe("undo log staleness", () => {
  it("disables undo when the state changed without a recorded command", () => {
    const s0 = newState();
    const c1 = buildCommand("FARMSTEAD", s0);
    const s1 = apply(s0, c1);
    const log = recordCommand(null, s0, c1, s1);

    const endOfTurn = advance(s1, 1);
    expect(canUndoLastCommand(log, endOfTurn, twinFjords)).toBe(false);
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
