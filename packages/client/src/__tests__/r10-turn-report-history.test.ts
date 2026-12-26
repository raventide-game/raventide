import { describe, expect, it } from "vitest";
import {
  closeTurnReport,
  EMPTY_TURN_REPORT_LOG,
  MAX_TURN_REPORTS,
  openLatestTurnReport,
  recordTurnReport,
  stepTurnReport,
  type TurnReportLog
} from "../ui/turnReportHistory.js";

const record = (count: number): TurnReportLog =>
  Array.from({ length: count }, (_, i) => i + 1).reduce<TurnReportLog>(
    (log, turn) => recordTurnReport(log, { turn, lines: [`turn ${turn}`] }),
    EMPTY_TURN_REPORT_LOG
  );

describe("turn report history", () => {
  it("opens the newest report and keeps only the last reports", () => {
    const log = record(MAX_TURN_REPORTS + 3);
    expect(log.entries.length).toBe(MAX_TURN_REPORTS);
    expect(log.entries[0]!.turn).toBe(4);
    expect(log.open).toBe(MAX_TURN_REPORTS - 1);
  });

  it("steps within the history and stops at both ends", () => {
    const log = record(2);
    expect(stepTurnReport(log, 1).open).toBe(1);
    const first = stepTurnReport(log, -1);
    expect(first.open).toBe(0);
    expect(stepTurnReport(first, -1).open).toBe(0);
  });

  it("reopens the latest report after closing", () => {
    const closed = closeTurnReport(stepTurnReport(record(3), -1));
    expect(closed.open).toBeNull();
    expect(openLatestTurnReport(closed).open).toBe(2);
    expect(openLatestTurnReport(EMPTY_TURN_REPORT_LOG).open).toBeNull();
  });
});
