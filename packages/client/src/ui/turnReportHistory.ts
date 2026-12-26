export interface TurnReportEntry {
  readonly turn: number;
  readonly lines: readonly string[];
}

export interface TurnReportLog {
  readonly entries: readonly TurnReportEntry[];
  readonly open: number | null;
}

export const MAX_TURN_REPORTS = 50;
export const EMPTY_TURN_REPORT_LOG: TurnReportLog = { entries: [], open: null };

export function recordTurnReport(log: TurnReportLog, entry: TurnReportEntry): TurnReportLog {
  const entries = [...log.entries, entry].slice(-MAX_TURN_REPORTS);
  return { entries, open: entries.length - 1 };
}

export function openLatestTurnReport(log: TurnReportLog): TurnReportLog {
  return { entries: log.entries, open: log.entries.length > 0 ? log.entries.length - 1 : null };
}

export function stepTurnReport(log: TurnReportLog, delta: -1 | 1): TurnReportLog {
  if (log.open === null) return log;
  return { entries: log.entries, open: Math.max(0, Math.min(log.entries.length - 1, log.open + delta)) };
}

export function closeTurnReport(log: TurnReportLog): TurnReportLog {
  return { entries: log.entries, open: null };
}
