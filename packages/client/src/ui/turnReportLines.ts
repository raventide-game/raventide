import {
  computeSettlementCapacity,
  computeSiegeStarvationTurns,
  computeSiegeSurvivalTurns,
  DILEMMA_BY_ID,
  dilemmaTurnsRemaining,
  type GameState,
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
  readonly factionId?: string;
  readonly amount?: number;
  readonly sources?: Readonly<Partial<Record<string, number>>>;
}

const REPORTED_EVENT_KINDS: ReadonlySet<string> = new Set([
  "CONSTRUCTION_COMPLETED",
  "RECRUITMENT_COMPLETED",
  "FAMINE",
  "DELAYED_CONSEQUENCE",
  "CHRISTIAN_ARRIVAL",
  "SETTLEMENT_PILLAGED",
  "SIEGE_STARTED",
  "SIEGE_SURRENDER",
  "SETTLEMENT_CAPTURED",
  "DILEMMA_TRIGGERED",
  "DILEMMA_EXPIRED",
  "WAR_DECLARED",
  "PEACE_SIGNED",
  "TREATY_PROPOSED",
  "TREATY_ACCEPTED",
  "TREATY_REJECTED",
  "TREATY_BROKEN",
  "COVERT_OP_DETECTED",
  "VICTORY_ACHIEVED",
  "EXPEDITION_RESOLVED",
  "EXPEDITION_DISCOVERY",
  "VOYAGE_DEPARTED",
  "VOYAGE_RETURNED",
  "VOYAGE_LOST",
  "FEAST_HELD",
  "THRALLS_SOLD",
  "THRALLS_EMANCIPATED",
  "VILLAGE_RAIDED",
  "VILLAGE_CAPTURED",
  "VILLAGE_RAZED",
  "SETTLEMENT_FOUNDED",
  "BATTLE_RESOLVED",
  "VILLAGE_TRIBUTARY",
  "DILEMMA_CHAINED",
  "WINTER_OMEN",
  "WINTER_ATTRITION",
  "SEA_ICE",
  "BLIZZARD",
  "HARD_FROST",
  "COALITION_FORMED",
  "COALITION_DISSOLVED",
  "LORD_LEVELED_UP",
  "RENOWN_GAINED"
]);

const LOCAL_ONLY_KINDS: ReadonlySet<string> = new Set([
  "RENOWN_GAINED",
  "BLIZZARD",
  "HARD_FROST",
  "FAMINE",
  "DELAYED_CONSEQUENCE",
  "WINTER_ATTRITION",
  "CONSTRUCTION_COMPLETED",
  "RECRUITMENT_COMPLETED",
  "DILEMMA_TRIGGERED",
  "FEAST_HELD",
  "THRALLS_SOLD",
  "THRALLS_EMANCIPATED",
  "EXPEDITION_DISCOVERY",
  "LORD_LEVELED_UP"
]);

const RENOWN_SOURCE_LABEL: Record<string, string> = {
  HOLDINGS: "holdings",
  DEEDS: "deeds",
  BATTLE: "battle",
  CONQUEST: "conquest",
  VILLAGES: "villages",
  FEAST: "feasts",
  THRALLS: "thralls",
  VOYAGE: "voyages",
  EXPEDITION: "expeditions",
  DILEMMA: "dilemmas",
  OTHER: "other"
};

function formatRenownGain(event: TurnReportEvent): string {
  const gain = signed(event.amount ?? 0);
  const parts = Object.entries(event.sources ?? {})
    .filter(([, value]) => (value ?? 0) > 0)
    .map(([key, value]) => ({ label: RENOWN_SOURCE_LABEL[key] ?? key.toLowerCase(), value: value ?? 0 }));
  if (parts.length === 0) return `Renown ${gain}`;
  if (parts.length === 1) return `Renown ${gain} from ${parts[0]!.label}`;
  return `Renown ${gain} from ${parts.map((p) => `${p.label} ${signed(p.value)}`).join(", ")}`;
}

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
  events: readonly TurnReportEvent[],
  factionId?: string
): string[] {
  const resourceLine = `Resources: ${RESOURCE_KEYS.map((key) => `${signed(after[key] - before[key])} ${key}`).join(", ")}`;
  const eventLines = events
    .filter((e) => REPORTED_EVENT_KINDS.has(e.kind))
    .filter((e) => factionId === undefined || !LOCAL_ONLY_KINDS.has(e.kind) || e.factionId === factionId)
    .map((e) => (e.kind === "RENOWN_GAINED" ? formatRenownGain(e) : e.message));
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

const IDLE_TURNS_BEFORE_NUDGE = 3;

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
      computeSettlementCapacity(s, faction).maxSlots > s.buildings.length &&
      s.constructions.length === 0 &&
      state.turn - Math.max(s.lastCivilStartTurn, s.lastMilitaryStartTurn) >= IDLE_TURNS_BEFORE_NUDGE
  );
  if (open) {
    return `Next: Start a building at ${open.name}.`;
  }
  return "Next: Move a warband or end the turn.";
}
