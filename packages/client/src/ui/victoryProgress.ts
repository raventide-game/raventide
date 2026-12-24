import {
  VICTORY_PATH_LABELS,
  type GameState,
  type VictoryPath
} from "@raventide/engine";

export interface VictoryProgressRow {
  readonly path: VictoryPath;
  readonly label: string;
  readonly detail: string;
}

const RENOWN_TOOLTIP_BASE = "Renown is gained from events and battles and spent to unlock traditions.";

export function renownTooltipText(renownTarget: number | null): string {
  if (renownTarget === null) return RENOWN_TOOLTIP_BASE;
  return `${RENOWN_TOOLTIP_BASE} Saga of Renown is won at ${renownTarget} renown, or by the most renown at turn 480. The winner must hold a settlement.`;
}

export function buildVictoryProgressRows(state: GameState, factionId: string): VictoryProgressRow[] {
  const { victoryRules: rules } = state;
  const holds = state.settlements.filter((s) => s.kind === undefined);
  const total = holds.length;
  const needed = Math.max(Math.floor(total / 2) + 1, Math.min(3, total));
  const owned = (id: string): number => holds.filter((s) => s.factionId === id).length;
  const player = state.factions.find((f) => f.id === factionId);
  const rows: VictoryProgressRow[] = [];
  let held = owned(factionId);
  for (const rel of state.diplomaticRelations) {
    if (rel.status !== "WAR" && rel.overlordId === factionId && rel.vassalId !== null) {
      held += owned(rel.vassalId);
    }
  }

  if (rules.highKing) {
    rows.push({
      path: "HIGH_KING",
      label: VICTORY_PATH_LABELS.HIGH_KING,
      detail: `${held}/${needed} settlements, vassals included`
    });
  }

  if (rules.faithHegemony) {
    const faithPath = player?.religion.faithPath ?? "NORSE_TRADITIONAL";
    let detail: string;
    if (faithPath === "NORSE_TRADITIONAL") {
      detail = "Choose a faith path to qualify";
    } else {
      detail = `${held}/${needed} settlements held by you and your vassals; your faith needs a majority and you must hold the most`;
    }
    rows.push({ path: "FAITH_HEGEMONY", label: VICTORY_PATH_LABELS.FAITH_HEGEMONY, detail });
  }

  if (rules.sagaOfRenown) {
    rows.push({
      path: "SAGA_OF_RENOWN",
      label: VICTORY_PATH_LABELS.SAGA_OF_RENOWN,
      detail: `${player?.renown ?? 0}/${rules.renownTarget} renown, or the most at turn 480`
    });
  }

  return rows;
}
