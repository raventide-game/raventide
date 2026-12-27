import {
  closeTurnReport,
  openLatestTurnReport,
  stepTurnReport,
  type TurnReportLog
} from "./turnReportHistory";

export function TurnReport({
  log,
  onChange,
  onResolveDilemma
}: {
  readonly log: TurnReportLog;
  readonly onChange: (next: TurnReportLog) => void;
  readonly onResolveDilemma?: (() => void) | undefined;
}) {
  if (log.entries.length === 0) return null;
  const entry = log.open === null ? undefined : log.entries[log.open];
  const atFirst = log.open === 0;
  const atLast = log.open === log.entries.length - 1;
  return (
    <>
      <button
        type="button"
        className="hud-btn-secondary turn-report-reopen"
        data-testid="turn-report-reopen"
        aria-label="Show latest turn report"
        aria-expanded={entry !== undefined}
        onClick={() => onChange(openLatestTurnReport(log))}
      >
        Turn report
      </button>
      {entry && (
        <section className="turn-report" data-testid="turn-report" aria-label="Turn report">
          <div className="turn-report-head">
            <span className="hud-title">Turn report</span>
            <button
              type="button"
              className="hud-btn-secondary"
              data-testid="dismiss-turn-report"
              aria-label="Close turn report"
              onClick={() => onChange(closeTurnReport(log))}
            >
              Close
            </button>
          </div>
          <div className="turn-report-nav">
            <button
              type="button"
              className="hud-btn-secondary"
              data-testid="turn-report-prev"
              aria-label="Previous turn report"
              aria-disabled={atFirst}
              onClick={() => onChange(stepTurnReport(log, -1))}
            >
              Previous
            </button>
            <span data-testid="turn-report-turn">Turn {entry.turn}</span>
            <button
              type="button"
              className="hud-btn-secondary"
              data-testid="turn-report-next"
              aria-label="Next turn report"
              aria-disabled={atLast}
              onClick={() => onChange(stepTurnReport(log, 1))}
            >
              Next
            </button>
          </div>
          <ul className="turn-report-lines" aria-live="polite">
            {entry.lines.map((line, index) => (
              <li key={index}>{line}</li>
            ))}
          </ul>
          {atLast && onResolveDilemma && (
            <button
              type="button"
              className="hud-btn-secondary turn-report-resolve"
              data-testid="turn-report-resolve-dilemma"
              onClick={onResolveDilemma}
            >
              Resolve now
            </button>
          )}
        </section>
      )}
    </>
  );
}
