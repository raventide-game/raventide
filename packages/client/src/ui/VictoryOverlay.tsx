import { useEffect, useRef, type JSX, type KeyboardEvent as ReactKeyboardEvent } from "react";
import {
  VICTORY_PATH_LABELS,
  type VictoryPath,
  type VictoryResult
} from "@raventide/engine";

const VICTORY_CAUSES: Readonly<Record<VictoryPath, string>> = {
  HIGH_KING: "Cause: held a strict majority of holds, and at least 3 (or all, if fewer exist).",
  FAITH_HEGEMONY: "Cause: led one faith bloc with a strict majority of holds, and at least 3 (or all, if fewer exist).",
  SAGA_OF_RENOWN: "Cause: most renown when the renown target or the turn limit was reached."
};

export interface VictoryOverlayProps {
  readonly victory: VictoryResult;
  readonly winnerName: string;
  readonly playerWon: boolean;
  readonly capitalLost?: boolean;
  readonly onKeepPlaying: () => void;
  readonly onMainMenu: () => void;
}

export function VictoryOverlay({
  victory,
  winnerName,
  playerWon,
  capitalLost = false,
  onKeepPlaying,
  onMainMenu
}: VictoryOverlayProps): JSX.Element {
  const keepRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    keepRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onKeepPlaying();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onKeepPlaying]);

  const onPanelKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Tab") return;
    const active = document.activeElement;
    if (event.shiftKey && active === keepRef.current) {
      event.preventDefault();
      menuRef.current?.focus();
    } else if (!event.shiftKey && active === menuRef.current) {
      event.preventDefault();
      keepRef.current?.focus();
    }
  };

  const label = VICTORY_PATH_LABELS[victory.path];
  const body = playerWon
    ? `Your clan wins the ${label} at the end of turn ${victory.turn}.`
    : `${winnerName} wins the ${label} at the end of turn ${victory.turn}.`;

  return (
    <div className="victory-overlay" data-testid="victory-overlay">
      <div
        className="victory-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="victory-title"
        aria-describedby="victory-body"
        onKeyDown={onPanelKeyDown}
      >
        <h2 id="victory-title" data-testid="victory-title">
          {playerWon ? "Victory" : "Defeat"}
        </h2>
        <p id="victory-body" data-testid="victory-body">
          {body}
        </p>
        <p id="victory-cause" data-testid="victory-cause">
          {`${VICTORY_CAUSES[victory.path]}${!playerWon && capitalLost ? " Your capital fell." : ""}`}
        </p>
        <div className="victory-actions">
          <button
            ref={keepRef}
            type="button"
            className="band-btn band-btn-primary"
            data-testid="victory-keep-playing"
            onClick={onKeepPlaying}
          >
            {playerWon ? "Keep playing" : "Spectate"}
          </button>
          <button
            ref={menuRef}
            type="button"
            className="band-btn"
            data-testid="victory-main-menu"
            onClick={onMainMenu}
          >
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
}
