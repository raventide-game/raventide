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
        <img
          className="main-menu-emblem"
          src={`${import.meta.env.BASE_URL}logo.png`}
          alt=""
          aria-hidden="true"
          width={120}
          height={120}
          decoding="async"
        />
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
