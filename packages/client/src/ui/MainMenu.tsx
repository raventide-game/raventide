import type { JSX } from "react";

export interface MainMenuProps {
  readonly open: boolean;
  readonly continueLabel: string | null;
  readonly status: string;
  readonly onNewGame: () => void;
  readonly onContinue: () => void;
  readonly onLoadGame: () => void;
  readonly onMultiplayer: () => void;
  readonly onMapEditor: () => void;
}

export function MainMenu({
  open,
  continueLabel,
  status,
  onNewGame,
  onContinue,
  onLoadGame,
  onMultiplayer,
  onMapEditor
}: MainMenuProps): JSX.Element | null {
  if (!open) return null;
  return (
    <div className="settlement-overlay main-menu" data-testid="main-menu">
      <div className="main-menu-box" role="dialog" aria-modal="true" aria-labelledby="main-menu-title">
        <div id="main-menu-title" className="hud-title main-menu-title">
          Raventide
        </div>
        <div className="main-menu-actions">
          <button
            type="button"
            className="hud-btn"
            data-testid="main-menu-new-game-btn"
            onClick={onNewGame}
          >
            New Game
          </button>
          <button
            type="button"
            className="hud-btn-secondary"
            data-testid="main-menu-continue-btn"
            disabled={continueLabel === null}
            onClick={onContinue}
          >
            {continueLabel ? `Continue · ${continueLabel}` : "Continue"}
          </button>
          <button
            type="button"
            className="hud-btn-secondary"
            data-testid="main-menu-load-btn"
            onClick={onLoadGame}
          >
            Load Game
          </button>
          <button
            type="button"
            className="hud-btn-secondary"
            data-testid="main-menu-multiplayer-btn"
            onClick={onMultiplayer}
          >
            Multiplayer (P2P)
          </button>
          <button
            type="button"
            className="hud-btn-secondary"
            data-testid="main-menu-map-editor-btn"
            onClick={onMapEditor}
          >
            Map Editor
          </button>
        </div>
        {status && (
          <div className="hud-save-status err" role="alert" data-testid="main-menu-status">
            {status}
          </div>
        )}
      </div>
    </div>
  );
}
