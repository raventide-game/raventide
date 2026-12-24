export function TurnReport({
  lines,
  onDismiss,
  onResolveDilemma
}: {
  readonly lines: readonly string[];
  readonly onDismiss: () => void;
  readonly onResolveDilemma?: (() => void) | undefined;
}) {
  return (
    <section className="turn-report" data-testid="turn-report" role="status" aria-label="Turn report">
      <div className="turn-report-head">
        <span className="hud-title">Turn report</span>
        <button
          type="button"
          className="hud-btn-secondary"
          data-testid="dismiss-turn-report"
          aria-label="Close turn report"
          onClick={onDismiss}
        >
          Close
        </button>
      </div>
      <ul className="turn-report-lines">
        {lines.map((line, index) => (
          <li key={index}>{line}</li>
        ))}
      </ul>
      {onResolveDilemma && (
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
  );
}
