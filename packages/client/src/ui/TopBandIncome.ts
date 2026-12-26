import {
  isWarbandVisibleToFaction,
  type FactionId,
  type FactionVisibility,
  type GameState,
  type HexMap,
  type ResourceBundle
} from "@raventide/engine";

const UNKNOWN_RIVAL_TREASURY: ResourceBundle = { timber: 0, iron: 0, stone: 0, silver: 0 };

export function incomeProjectionState(
  state: GameState,
  viewerFactionId: FactionId,
  hexMap: HexMap,
  visibility: FactionVisibility | null
): GameState {
  return {
    ...state,
    factions: state.factions.map((f) =>
      f.id === viewerFactionId ? f : { ...f, treasury: UNKNOWN_RIVAL_TREASURY }
    ),
    warbands: visibility
      ? state.warbands.filter((w) => isWarbandVisibleToFaction(hexMap, w, viewerFactionId, visibility))
      : state.warbands,
    voyages: state.voyages.filter((v) => v.factionId === viewerFactionId),
    delayedConsequences: state.delayedConsequences.filter((c) => c.factionId === viewerFactionId)
  };
}

export function excludesTribute(state: GameState, viewerFactionId: FactionId): boolean {
  return state.diplomaticRelations.some(
    (r) => r.overlordId === viewerFactionId && r.vassalId !== null && r.status !== "WAR"
  );
}
