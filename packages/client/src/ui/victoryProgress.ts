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
  return `${RENOWN_TOOLTIP_BASE} Saga of Renown is won at ${renownTarget} renown, or by the most renown at turn 480.`;
}

export function buildVictoryProgressRows(state: GameState, factionId: string): VictoryProgressRow[] {
  const { victoryRules: rules } = state;
  const total = state.settlements.length;
  const needed = Math.floor(total / 2) + 1;
  const owned = (id: string): number => state.settlements.filter((s) => s.factionId === id).length;
  const player = state.factions.find((f) => f.id === factionId);
  const rows: VictoryProgressRow[] = [];

  if (rules.highKing) {
    let held = owned(factionId);
    for (const rel of state.diplomaticRelations) {
      if (rel.status !== "WAR" && rel.overlordId === factionId && rel.vassalId !== null) {
        held += owned(rel.vassalId);
      }
    }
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
      const members = state.factions.filter((f) => f.religion.faithPath === faithPath);
      const held = members.reduce((sum, f) => sum + owned(f.id), 0);
      const leads = members.every((m) => m.id === factionId || owned(m.id) < owned(factionId));
      detail = `${held}/${needed} settlements of your faith, ${leads ? "you hold the most" : "you do not hold the most"}`;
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
