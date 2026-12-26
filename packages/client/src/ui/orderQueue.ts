import {
  applyCommand,
  compareCodeUnits,
  computeFactionVisibility,
  getFactionObservers,
  isWarbandVisibleToFaction,
  VISIBILITY_VISIBLE,
  orderTurnCommands,
  type FactionId,
  type FactionVisibility,
  type GameCommand,
  type GameState,
  type HexMap,
  type TurnResult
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

function byId(a: { readonly id: string }, b: { readonly id: string }): number {
  return compareCodeUnits(a.id, b.id);
}

export function walkedCommand(command: GameCommand, result: TurnResult): GameCommand {
  if (command.type !== "MOVE_WARBAND" || !result.events.some((e) => e.kind === "WARBAND_MOVE_BLOCKED")) return command;
  const end = result.state.warbands.find((w) => w.id === command.warbandId)?.coord;
  const index = end ? command.path.findIndex((step) => step.q === end.q && step.r === end.r) : -1;
  return index < 0 ? command : { ...command, path: command.path.slice(0, index + 1) };
}

export function applySeenCommand(
  state: GameState,
  command: GameCommand,
  hexMap: HexMap,
  knownHoldTiles: ReadonlySet<number>,
  turnStart: GameState
): GameState {
  if (command.type === "FOUND_SETTLEMENT") {
    if (turnStart.fogOfWar === false) return applyCommand(state, command, hexMap, false, turnStart).state;
    const tiers = computeFactionVisibility(hexMap, [], getFactionObservers(turnStart, hexMap, command.factionId)).tiers;
    const seen = (x: GameState["villages"][number] | GameState["settlements"][number]): boolean =>
      tiers[hexMap.getTileIndex(x.coord.q, x.coord.r)] === VISIBILITY_VISIBLE;
    const next = applyCommand(
      { ...state, settlements: state.settlements.filter(seen), villages: state.villages.filter(seen) },
      command,
      hexMap,
      false,
      turnStart
    ).state;
    return {
      ...next,
      settlements: [...next.settlements, ...state.settlements.filter((s) => !seen(s))].sort(byId),
      ownedSettlements: { ...state.ownedSettlements, [command.factionId]: next.ownedSettlements[command.factionId] ?? [] },
      villages: [...next.villages, ...state.villages.filter((v) => !seen(v))].sort(byId)
    };
  }
  if (command.type !== "MOVE_WARBAND") return applyCommand(state, command, hexMap).state;
  const unseen = new Set(
    state.settlements
      .filter(
        (s) => s.factionId !== command.factionId && !knownHoldTiles.has(hexMap.getTileIndex(s.coord.q, s.coord.r))
      )
      .map((s) => s.id)
  );
  if (unseen.size === 0) return applyCommand(state, command, hexMap).state;
  const next = applyCommand(
    { ...state, settlements: state.settlements.filter((s) => !unseen.has(s.id)) },
    command,
    hexMap
  ).state;
  return {
    ...next,
    settlements: [...next.settlements, ...state.settlements.filter((s) => unseen.has(s.id))].sort(byId),
    sieges: [
      ...next.sieges.filter((sg) => !unseen.has(sg.settlementId)),
      ...state.sieges.filter((sg) => unseen.has(sg.settlementId))
    ].sort(byId)
  };
}

export function queuedOrderBlock(
  state: GameState,
  queue: readonly GameCommand[],
  hexMap: HexMap,
  knownHoldTiles: ReadonlySet<number>
): string | undefined {
  let sim = state;
  try {
    for (const command of orderTurnCommands(queue)) sim = applySeenCommand(sim, command, hexMap, knownHoldTiles, state);
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
  return undefined;
}
