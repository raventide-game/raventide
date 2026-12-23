import {
  computeSettlementCapacity,
  computeSiegeStarvationTurns,
  computeSiegeSurvivalTurns,
  countPendingBuilds,
  DILEMMA_BY_ID,
  dilemmaTurnsRemaining,
  type GameState,
  hasTrackStartedThisTurn,
  MONTHS_PER_SEASON,
  monthInSeasonFor,
  VOYAGE_DESTINATION_SPECS
} from "@raventide/engine";

export interface TurnReportResources {
  readonly timber: number;
  readonly iron: number;
  readonly stone: number;
  readonly silver: number;
}

export interface TurnReportEvent {
  readonly kind: string;
  readonly message: string;
}

const REPORTED_EVENT_KINDS: ReadonlySet<string> = new Set([
  "CONSTRUCTION_COMPLETED",
  "RECRUITMENT_COMPLETED",
  "SETTLEMENT_PILLAGED",
  "SIEGE_STARTED",
  "SIEGE_SURRENDER",
  "SETTLEMENT_CAPTURED",
  "DILEMMA_TRIGGERED",
  "DILEMMA_EXPIRED",
  "WAR_DECLARED",
  "PEACE_SIGNED",
  "VICTORY_ACHIEVED",
  "EXPEDITION_RESOLVED",
  "VOYAGE_DEPARTED",
  "VOYAGE_RETURNED",
  "VOYAGE_LOST",
  "FEAST_HELD",
  "THRALLS_SOLD",
  "THRALLS_EMANCIPATED",
  "VILLAGE_RAIDED",
  "VILLAGE_CAPTURED",
  "VILLAGE_RAZED",
  "SETTLEMENT_FOUNDED"
]);

const RESOURCE_KEYS = ["timber", "iron", "stone", "silver"] as const;

function signed(value: number): string {
  return value >= 0 ? `+${value}` : `${value}`;
}

export function formatTurnsLeft(turns: number): string {
  return `expires in ${turns} ${turns === 1 ? "turn" : "turns"}`;
}

export function buildTurnReportLines(
  before: TurnReportResources,
  after: TurnReportResources,
  events: readonly TurnReportEvent[]
): string[] {
  const resourceLine = `Resources: ${RESOURCE_KEYS.map((key) => `${signed(after[key] - before[key])} ${key}`).join(", ")}`;
  const eventLines = events.filter((e) => REPORTED_EVENT_KINDS.has(e.kind)).map((e) => e.message);
  return [resourceLine, ...eventLines];
}

export function buildVoyageLines(state: GameState, factionId: string): string[] {
  return state.voyages
    .filter((v) => v.factionId === factionId)
    .map((v) => {
      const turns = v.returnTurn - state.turn;
      return `${v.warband.name} is at sea to ${VOYAGE_DESTINATION_SPECS[v.destination].label}, back in ${turns} ${turns === 1 ? "turn" : "turns"}.`;
    });
}

export function formatStarvationCountdown(turns: number): string {
  return `starving: falls when cohesion reaches 0 (${turns} ${turns === 1 ? "turn" : "turns"})`;
}

export function buildProvisionLines(state: GameState, factionId: string): string[] {
  const faction = state.factions.find((f) => f.id === factionId);
  if (!faction) return [];
  const monthInSeason = monthInSeasonFor(state.monthIndex);
  return state.sieges.flatMap((siege) => {
    const hold = state.settlements.find((s) => s.id === siege.settlementId);
    if (!hold || hold.factionId !== factionId) return [];
    if (hold.food <= 0) {
      const starvationTurns = computeSiegeStarvationTurns(
        hold,
        siege.rationing,
        state.season,
        monthInSeason
      );
      return [`${hold.name} ${formatStarvationCountdown(starvationTurns)}.`];
    }
    const turns = computeSiegeSurvivalTurns(
      hold,
      siege.rationing,
      siege.coastalBlockaded,
      state.season,
      monthInSeason,
      faction
    );
    if (turns > MONTHS_PER_SEASON) return [];
    return [`${hold.name} has ${turns} ${turns === 1 ? "turn" : "turns"} of provisions left.`];
  });
}

export function buildNextHint(state: GameState, factionId: string): string {
  if (state.victory !== null) return "";
  const faction = state.factions.find((f) => f.id === factionId);
  const holds = state.settlements.filter((s) => s.factionId === factionId);
  const pending = faction?.pendingDilemmas[0];
  if (pending) {
    const title = DILEMMA_BY_ID[pending.dilemmaId]?.title ?? pending.dilemmaId;
    return `Next: Resolve '${title}', ${formatTurnsLeft(dilemmaTurnsRemaining(pending, state.turn))}.`;
  }
  const besieged = holds.find((s) => state.sieges.some((sg) => sg.settlementId === s.id));
  if (besieged) {
    return `Next: Set rations for the siege of ${besieged.name}.`;
  }
  const open = holds.find(
    (s) =>
      computeSettlementCapacity(s, faction).maxSlots >
        s.buildings.length + countPendingBuilds(s) &&
      (!hasTrackStartedThisTurn(s, "CIVIL", state.turn) ||
        !hasTrackStartedThisTurn(s, "MILITARY", state.turn))
  );
  if (open) {
    return `Next: Start a building at ${open.name}.`;
  }
  return "Next: Move a warband or end the turn.";
}
