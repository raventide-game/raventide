import type { HexMap } from "../maps/grid.js";
import { applyCommand } from "./reducer.js";
import type { GameCommand, GameState } from "./types.js";

const UNDOABLE_BY_TYPE: Record<GameCommand["type"], boolean> = {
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

export interface UndoLog {
  readonly base: GameState;
  readonly commands: readonly GameCommand[];
  readonly state: GameState;
}

export function isUndoableCommand(command: GameCommand): boolean {
  return UNDOABLE_BY_TYPE[command.type];
}

export function replayCommands(
  base: GameState,
  commands: readonly GameCommand[],
  hexMap: HexMap
): GameState {
  return commands.reduce((state, command) => applyCommand(state, command, hexMap).state, base);
}

export function recordCommand(
  log: UndoLog | null,
  before: GameState,
  command: GameCommand,
  after: GameState
): UndoLog {
  if (!isUndoableCommand(command)) {
    return { base: after, commands: [], state: after };
  }
  const current = log !== null && log.state === before ? log : { base: before, commands: [] };
  return { base: current.base, commands: [...current.commands, command], state: after };
}

export function canUndoLastCommand(log: UndoLog | null, current: GameState): boolean {
  return log !== null && log.state === current && log.commands.length > 0;
}

export function undoLastCommand(log: UndoLog, hexMap: HexMap): UndoLog {
  const commands = log.commands.slice(0, -1);
  return {
    base: log.base,
    commands,
    state: replayCommands(log.base, commands, hexMap)
  };
}
