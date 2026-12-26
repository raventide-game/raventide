import {
  applyCommand,
  isWarbandVisibleToFaction,
  orderTurnCommands,
  type FactionId,
  type FactionVisibility,
  type GameCommand,
  type GameState,
  type HexMap
} from "@raventide/engine";

export function viewerState(
  state: GameState,
  hexMap: HexMap,
  viewerFactionId: FactionId,
  visibility: FactionVisibility
): GameState {
  return {
    ...state,
    warbands: state.warbands.filter((wb) => isWarbandVisibleToFaction(hexMap, wb, viewerFactionId, visibility))
  };
}

export function queuedOrderBlock(state: GameState, queue: readonly GameCommand[], hexMap: HexMap): string | undefined {
  let sim = state;
  try {
    for (const command of orderTurnCommands(queue)) sim = applyCommand(sim, command, hexMap).state;
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
  return undefined;
}
