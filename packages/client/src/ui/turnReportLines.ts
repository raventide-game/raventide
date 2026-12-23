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
  "SIEGE_SURRENDER",
  "SETTLEMENT_CAPTURED",
  "DILEMMA_TRIGGERED",
  "WAR_DECLARED",
  "PEACE_SIGNED",
  "VICTORY_ACHIEVED"
]);

const RESOURCE_KEYS = ["timber", "iron", "stone", "silver"] as const;

function signed(value: number): string {
  return value >= 0 ? `+${value}` : `${value}`;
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
