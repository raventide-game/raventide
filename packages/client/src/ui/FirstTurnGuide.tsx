import { useState } from "react";

export const FIRST_TURN_GUIDE_STORAGE_KEY = "raventide.firstTurnGuide.dismissed";

function readDismissed(): boolean {
  try {
    return window.localStorage.getItem(FIRST_TURN_GUIDE_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export interface FirstTurnGuideProps {
  readonly turn: number;
  readonly holdName: string;
  readonly renownTarget: number;
}

export function FirstTurnGuide({ turn, holdName, renownTarget }: FirstTurnGuideProps) {
  const [dismissed, setDismissed] = useState<boolean>(readDismissed);
  if (dismissed || turn > 1) return null;

  const dismiss = () => {
    try {
      window.localStorage.setItem(FIRST_TURN_GUIDE_STORAGE_KEY, "1");
    } catch {
      setDismissed(true);
    }
    setDismissed(true);
  };

  return (
    <section className="first-turn-guide" data-testid="first-turn-guide" aria-label="First turn guide">
      <h2 className="hud-title">Your first turn</h2>
      <ol className="first-turn-steps">
        <li>Recruit a warband or pick a building at {holdName}.</li>
        <li>Select a warband, tap or click a highlighted hex to preview the march, then press Confirm.</li>
        <li>Press End turn to finish the turn.</li>
      </ol>
      <p className="first-turn-goal" data-testid="first-turn-goal">
        Ways to win: High King (strict majority of holds, at least 3 or all if fewer), Faith Hegemony (same rule for one faith group), or Saga of Renown ({renownTarget} renown, or the most renown at turn 480).
      </p>
      <button
        type="button"
        className="hud-btn-secondary"
        data-testid="dismiss-first-turn-guide"
        onClick={dismiss}
      >
        Got it
      </button>
    </section>
  );
}
