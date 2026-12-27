import { useEffect, useRef, type JSX } from "react";
import { MusicSettingsPanel } from "./MusicSettingsPanel";

export interface MainMenuProps {
  readonly open: boolean;
  readonly continueLabel: string | null;
  readonly status: string;
  readonly onNewGame: () => void;
  readonly onContinue: () => void;
  readonly onLoadGame: () => void;
  readonly onMultiplayer: () => void;
  readonly onMapEditor: () => void;
  readonly onClose?: (() => void) | undefined;
}

export function MainMenu({
  open,
  continueLabel,
  status,
  onNewGame,
  onContinue,
  onLoadGame,
  onMultiplayer,
  onMapEditor,
  onClose
}: MainMenuProps): JSX.Element | null {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || !onClose) return;
    const onEscape = (ev: KeyboardEvent): void => {
      if (ev.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const buttons = (): HTMLElement[] =>
      Array.from(
        dialog?.querySelectorAll<HTMLElement>(
          "button:not([disabled]), input:not([disabled]), summary, details[open] a[href]"
        ) ?? []
      ).filter(
        (el) =>
          el.checkVisibility?.() ??
          (!el.closest("details:not([open]) > :not(summary)") && el.getClientRects().length > 0)
      );
    buttons()[0]?.focus();
    const onKeyDown = (ev: KeyboardEvent): void => {
      if (ev.key !== "Tab" || !dialog) return;
      const items = buttons();
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      const active = document.activeElement;
      if (!dialog.contains(active)) {
        ev.preventDefault();
        (ev.shiftKey ? last : first).focus();
      } else if (ev.shiftKey && active === first) {
        ev.preventDefault();
        last.focus();
      } else if (!ev.shiftKey && active === last) {
        ev.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      previous?.focus();
    };
  }, [open]);

  if (!open) return null;
  return (
    <div className="settlement-overlay main-menu" data-testid="main-menu">
      <div
        ref={dialogRef}
        className="main-menu-box"
        role="dialog"
        aria-modal="true"
        aria-labelledby="main-menu-title"
      >
        <svg className="main-menu-emblem" viewBox="0 0 120 120" aria-hidden="true" focusable="false">
          <circle cx="60" cy="60" r="55" fill="#1d2b3a" stroke="#c49e5e" strokeWidth="4" />
          <circle cx="60" cy="60" r="47" fill="none" stroke="#c49e5e" strokeWidth="1.5" strokeDasharray="3 5" />
          <circle cx="76" cy="42" r="17" fill="#efe2bd" />
          <path
            d="M22 66C34 50 46 46 58 50C62 38 74 34 82 40L98 44L84 49C86 66 74 78 58 80L44 98L45 80C35 79 27 74 22 66ZM40 66C50 64 58 66 66 58C60 72 50 74 40 66Z"
            fill="#0d1116"
            fillRule="evenodd"
          />
          <circle cx="77" cy="44" r="2" fill="#efe2bd" />
          <path d="M20 96Q34 86 48 96T76 96T104 92" fill="none" stroke="#8fb0c8" strokeWidth="3" />
        </svg>
        <div id="main-menu-title" className="hud-title main-menu-title">
          Raventide
        </div>
        <div className="hud-subtitle main-menu-tagline">
          Settle, raid, and rule the Viking Age fjords
        </div>
        <div className="main-menu-actions">
          {onClose && (
            <button
              type="button"
              className="hud-btn"
              data-testid="main-menu-resume-btn"
              onClick={onClose}
            >
              Resume Game
            </button>
          )}
          <button
            type="button"
            className={onClose ? "hud-btn-secondary" : "hud-btn"}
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
        <details className="main-menu-music" data-testid="main-menu-music">
          <summary>Music</summary>
          <MusicSettingsPanel />
        </details>
        {status && (
          <div className="hud-save-status err" role="alert" data-testid="main-menu-status">
            {status}
          </div>
        )}
      </div>
    </div>
  );
}
