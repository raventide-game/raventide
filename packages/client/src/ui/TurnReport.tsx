export function TurnReport({
  lines,
  onDismiss
}: {
  readonly lines: readonly string[];
  readonly onDismiss: () => void;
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
    </section>
  );
}
