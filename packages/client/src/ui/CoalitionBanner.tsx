export interface CoalitionBannerProps {
  readonly leaderName: string;
  readonly isActivePlayer?: boolean;
  readonly onClick?: (() => void) | undefined;
}

export function CoalitionBanner({ leaderName, isActivePlayer = false, onClick }: CoalitionBannerProps) {
  const label = isActivePlayer
    ? "Coalition against your clan!"
    : `Coalition against ${leaderName}`;
  const hint = isActivePlayer
    ? "Your clan holds a commanding lead — rival jarls are uniting against you. Open Diplomacy to inspect relations."
    : `Rival clans have banded together against ${leaderName}'s dominance. Open Diplomacy to inspect relations.`;
  if (onClick) {
    return (
      <div className="coalition-banner-wrap" role="status">
        <button
          type="button"
          className="coalition-banner coalition-banner-btn"
          data-testid="coalition-banner"
          title={hint}
          onClick={onClick}
        >
          {label}
        </button>
      </div>
    );
  }
  return (
    <div className="coalition-banner" data-testid="coalition-banner" role="status" title={hint}>
      {label}
    </div>
  );
}
