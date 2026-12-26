import type { HexMap } from "../maps/grid.js";
import { applyCommand } from "./reducer.js";
import type { GameCommand, GameState } from "./types.js";

type UndoClass = "UNDOABLE" | "REPLAYABLE" | "BARRIER";

const UNDO_CLASS_BY_TYPE: Record<GameCommand["type"], UndoClass> = {
  NOOP: "REPLAYABLE",
  RECORD_DEED: "REPLAYABLE",
  MOVE_WARBAND: "REPLAYABLE",
  START_CONSTRUCTION: "UNDOABLE",
  CANCEL_CONSTRUCTION: "UNDOABLE",
  RECRUIT_REGIMENT: "UNDOABLE",
  CANCEL_RECRUITMENT: "UNDOABLE",
  START_EXPEDITION: "UNDOABLE",
  CANCEL_EXPEDITION: "UNDOABLE",
  START_VOYAGE: "UNDOABLE",
  SELL_THRALLS: "UNDOABLE",
  FREE_THRALLS: "UNDOABLE",
  HOLD_FEAST: "UNDOABLE",
  START_SIEGE: "BARRIER",
  SET_SIEGE_RATIONS: "BARRIER",
  BUILD_SIEGE_EQUIPMENT: "BARRIER",
  LIFT_SIEGE: "BARRIER",
  RESOLVE_SIEGE_ASSAULT: "BARRIER",
  APPLY_WARBAND_BATTLE: "BARRIER",
  ATTACK_WARBAND: "BARRIER",
  UNLOCK_TRADITION: "UNDOABLE",
  UNLOCK_SCIENCE: "UNDOABLE",
  SET_WARBAND_DRILL: "UNDOABLE",
  SET_WARBAND_STANCE: "UNDOABLE",
  RECRUIT_LORD: "BARRIER",
  APPOINT_LORD: "BARRIER",
  UNLOCK_LORD_SKILL: "BARRIER",
  DISBAND_REGIMENT: "UNDOABLE",
  SPLIT_WARBAND: "REPLAYABLE",
  TRANSFER_REGIMENTS: "UNDOABLE",
  MERGE_WARBANDS: "UNDOABLE",
  PILLAGE_SETTLEMENT: "BARRIER",
  RAID_VILLAGE: "BARRIER",
  CAPTURE_VILLAGE: "BARRIER",
  RAZE_VILLAGE: "BARRIER",
  DEMAND_TRIBUTE: "BARRIER",
  FOUND_SETTLEMENT: "BARRIER",
  SET_CULT_FOCUS: "UNDOABLE",
  CHOOSE_FAITH_PATH: "BARRIER",
  RESOLVE_DILEMMA: "BARRIER",
  PROPOSE_TREATY: "BARRIER",
  RESPOND_TREATY: "BARRIER",
  DECLARE_WAR: "BARRIER",
  BREAK_TREATY: "BARRIER",
  EXECUTE_COVERT_OP: "BARRIER"
};

export interface UndoLog {
  readonly base: GameState;
  readonly commands: readonly GameCommand[];
  readonly state: GameState;
}

export interface UndoPlan {
  readonly removed: GameCommand;
  readonly commands: readonly GameCommand[];
  readonly state: GameState;
}

export function isUndoableCommand(command: GameCommand): boolean {
  return UNDO_CLASS_BY_TYPE[command.type] === "UNDOABLE";
}

export function replayCommands(
  base: GameState,
  commands: readonly GameCommand[],
  hexMap: HexMap,
  apply: (state: GameState, command: GameCommand) => GameState = (state, command) =>
    applyCommand(state, command, hexMap).state
): GameState {
  return commands.reduce(apply, base);
}

export function recordCommand(
  log: UndoLog | null,
  before: GameState,
  command: GameCommand,
  after: GameState
): UndoLog {
  if (UNDO_CLASS_BY_TYPE[command.type] === "BARRIER") {
    return { base: after, commands: [], state: after };
  }
  const current = log !== null && log.state === before ? log : { base: before, commands: [] };
  return { base: current.base, commands: [...current.commands, command], state: after };
}

export function planUndo(
  base: GameState,
  commands: readonly GameCommand[],
  hexMap: HexMap,
  apply?: (state: GameState, command: GameCommand) => GameState
): UndoPlan | null {
  for (let index = commands.length - 1; index >= 0; index--) {
    const command = commands[index]!;
    const undoClass = UNDO_CLASS_BY_TYPE[command.type];
    if (undoClass === "BARRIER") return null;
    if (undoClass !== "UNDOABLE") continue;
    const remaining = commands.filter((_, i) => i !== index);
    try {
      const state = replayCommands(base, remaining, hexMap, apply);
      return { removed: command, commands: remaining, state };
    } catch {
      return null;
    }
  }
  return null;
}

export function canUndoLastCommand(log: UndoLog | null, current: GameState, hexMap: HexMap): boolean {
  return log !== null && log.state === current && planUndo(log.base, log.commands, hexMap) !== null;
}

export function undoLastCommand(log: UndoLog, hexMap: HexMap): UndoLog | null {
  const plan = planUndo(log.base, log.commands, hexMap);
  if (plan === null) return null;
  return { base: log.base, commands: plan.commands, state: plan.state };
}
