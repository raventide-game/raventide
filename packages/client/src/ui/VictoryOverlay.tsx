import { useEffect, useRef, type JSX, type KeyboardEvent as ReactKeyboardEvent } from "react";
import {
  VICTORY_PATH_LABELS,
  type VictoryPath,
  type VictoryResult
} from "@raventide/engine";
import { trapTabFocus } from "./modalShared";

const VICTORY_CAUSES: Readonly<Record<VictoryPath, string>> = {
  HIGH_KING: "Cause: held a strict majority of holds, and at least 3 (or all, if fewer exist).",
  FAITH_HEGEMONY: "Cause: led one faith bloc with a strict majority of holds, and at least 3 (or all, if fewer exist).",
  SAGA_OF_RENOWN: "Cause: most renown when the renown target or the turn limit was reached."
};

const VICTORY_EPILOGUES: Readonly<Record<VictoryPath, string>> = {
  HIGH_KING: "The skalds sing of one throne above the fjords; jarls from sea to fell swear oath to the High King.",
  FAITH_HEGEMONY: "Bells and rune-stones alike echo a single creed across the northern coasts.",
  SAGA_OF_RENOWN: "Your deeds outlive iron and timber — the saga of this age will be told beside every winter hearth."
};

export interface VictoryStanding {
  readonly name: string;
  readonly holds: number;
  readonly renown: number;
  readonly isPlayer: boolean;
}

export interface VictoryCampaignSummary {
  readonly yearsReigned: number;
  readonly holdsHeld: number;
  readonly renown: number;
  readonly faithLabel: string;
  readonly standings: readonly VictoryStanding[];
}

export interface VictoryOverlayProps {
  readonly victory: VictoryResult;
  readonly winnerName: string;
  readonly playerWon: boolean;
  readonly capitalLost?: boolean;
  readonly summary?: VictoryCampaignSummary | undefined;
  readonly onKeepPlaying: () => void;
  readonly onMainMenu: () => void;
}

export function VictoryOverlay({
  victory,
  winnerName,
  playerWon,
  capitalLost = false,
  summary,
  onKeepPlaying,
  onMainMenu
}: VictoryOverlayProps): JSX.Element {
  const panelRef = useRef<HTMLDivElement>(null);
  const keepRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    keepRef.current?.focus();
    return () => {
      if (previous?.isConnected) previous.focus();
    };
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
    trapTabFocus(event.nativeEvent, panelRef.current);
  };

  const label = VICTORY_PATH_LABELS[victory.path];
  const body = playerWon
    ? `Your clan wins the ${label} at the end of turn ${victory.turn}.`
    : `${winnerName} wins the ${label} at the end of turn ${victory.turn}.`;

  return (
    <div className="victory-overlay" data-testid="victory-overlay">
      <div
        ref={panelRef}
        className="victory-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="victory-title"
        aria-describedby="victory-body"
        tabIndex={-1}
        onKeyDown={onPanelKeyDown}
      >
        <h2 id="victory-title" data-testid="victory-title">
          {playerWon ? "Victory" : "Defeat"}
        </h2>
        <p id="victory-body" data-testid="victory-body">
          {body}
        </p>
        <p className="victory-epilogue">{VICTORY_EPILOGUES[victory.path]}</p>
        <p id="victory-cause" data-testid="victory-cause">
          {`${VICTORY_CAUSES[victory.path]}${!playerWon && capitalLost ? " Your capital fell." : ""}`}
        </p>
        {summary && (
          <div className="victory-summary" data-testid="victory-summary">
            <div className="victory-stats-grid">
              <span>Years reigned: <strong>{summary.yearsReigned}</strong></span>
              <span>Holds: <strong>{summary.holdsHeld}</strong></span>
              <span>Renown: <strong>{summary.renown}</strong></span>
              <span>Faith: <strong>{summary.faithLabel}</strong></span>
            </div>
            {summary.standings.length > 0 && (
              <ul className="victory-standings">
                {summary.standings.map((row) => (
                  <li key={row.name} className={row.isPlayer ? "is-player" : ""}>
                    <span>{row.name}</span>
                    <span>{row.holds} {row.holds === 1 ? "hold" : "holds"} · {row.renown} renown</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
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
