export function CoalitionBanner({ leaderName }: { leaderName: string }) {
  return (
    <div className="coalition-banner" data-testid="coalition-banner" role="status">
      Coalition led by {leaderName}
    </div>
  );
}
