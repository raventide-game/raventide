import { useState } from "react";
import { computeSeasonalWarbandMaxMp, type GameState } from "@raventide/engine";

export const FIRST_TURN_GUIDE_STORAGE_KEY = "raventide.firstTurnGuide.dismissed";

function readDismissed(): boolean {
  try {
    return window.localStorage.getItem(FIRST_TURN_GUIDE_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export type FirstTurnStep = 1 | 2 | 3;

export function firstTurnStep(progress: {
  readonly holdOpen: boolean;
  readonly warbandSelected: boolean;
  readonly hasOrders: boolean;
  readonly hasMarched: boolean;
}): FirstTurnStep {
  if (progress.hasMarched) return 3;
  if (progress.hasOrders) return 2;
  return progress.warbandSelected && !progress.holdOpen ? 2 : 1;
}

export function factionHasMarched(state: GameState, factionId: string): boolean {
  return state.warbands.some(
    (w) => w.factionId === factionId && !w.fieldDrill && w.remainingMp < computeSeasonalWarbandMaxMp(w, state.season)
  );
}

export interface FirstTurnGuideProps {
  readonly turn: number;
  readonly step: FirstTurnStep;
  readonly holdName: string;
  readonly renownTarget: number;
}

export function FirstTurnGuide({ turn, step, holdName, renownTarget }: FirstTurnGuideProps) {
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

  const steps = [
    `Recruit a warband or pick a building at ${holdName}.`,
    "Select a warband, tap or click a highlighted hex to preview the march, then press Confirm.",
    "Press End turn to finish the turn."
  ];

  return (
    <section className="first-turn-guide" data-testid="first-turn-guide" aria-label="First turn guide">
      <h2 className="hud-title">Your first turn</h2>
      <ol className="first-turn-steps">
        {steps.map((text, index) => (
          <li key={index} value={index + 1} aria-current={index + 1 === step ? "step" : undefined}>
            {text}
          </li>
        ))}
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
