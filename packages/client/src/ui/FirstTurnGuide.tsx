import { useState } from "react";
import type { GameState, VictoryRules } from "@raventide/engine";
import { Tooltip } from "./Tooltip";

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

export function factionHasMarched(state: GameState, turnStart: GameState, factionId: string): boolean {
  return state.warbands.some((w) => {
    if (w.factionId !== factionId) return false;
    const before = turnStart.warbands.find((b) => b.id === w.id);
    return before !== undefined && (before.coord.q !== w.coord.q || before.coord.r !== w.coord.r);
  });
}

function victoryGoal(rules: VictoryRules): string {
  const paths = [
    rules.highKing && "High King (strict majority of holds, at least 3 or all if fewer)",
    rules.faithHegemony && "Faith Hegemony (same rule for one faith group)",
    rules.sagaOfRenown && `Saga of Renown (${rules.renownTarget} renown, or the most renown at turn 480)`
  ].filter((path) => path !== false);
  if (paths.length === 0) return "No victory path is on.";
  const list = new Intl.ListFormat("en", { type: "disjunction" }).format(paths);
  return `${paths.length === 1 ? "Way" : "Ways"} to win: ${list}.`;
}

function shortGoal(rules: VictoryRules): string {
  const paths = [
    rules.highKing && "High King",
    rules.faithHegemony && "Faith Hegemony",
    rules.sagaOfRenown && "Saga of Renown"
  ].filter((path) => path !== false);
  if (paths.length === 0) return "No victory path is on.";
  return `Goal: ${new Intl.ListFormat("en", { type: "disjunction" }).format(paths)}`;
}

export interface FirstTurnGuideProps {
  readonly turn: number;
  readonly step: FirstTurnStep;
  readonly holdName: string;
  readonly victoryRules: VictoryRules;
}

export function FirstTurnGuide({ turn, step, holdName, victoryRules }: FirstTurnGuideProps) {
  const [dismissed, setDismissed] = useState<boolean>(readDismissed);
  const [expanded, setExpanded] = useState(false);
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
          <li
            key={index}
            value={index + 1}
            aria-current={index + 1 === step ? "step" : undefined}
            hidden={!expanded && index + 1 !== step}
          >
            {text}
          </li>
        ))}
      </ol>
      <p className="first-turn-goal" data-testid="first-turn-goal">
        <Tooltip description={victoryGoal(victoryRules)} content={victoryGoal(victoryRules)}>
          <button type="button" className="first-turn-goal-btn">
            {shortGoal(victoryRules)}
          </button>
        </Tooltip>
      </p>
      <div className="first-turn-actions">
        <button
          type="button"
          className="hud-btn-secondary first-turn-more"
          data-testid="first-turn-more"
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
        >
          {expanded ? "Less" : "More"}
        </button>
        <button
          type="button"
          className="hud-btn-secondary"
          data-testid="dismiss-first-turn-guide"
          onClick={dismiss}
        >
          Got it
        </button>
      </div>
    </section>
  );
}
