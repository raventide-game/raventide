import { useEffect, useRef } from "react";
import {
  CHRISTIAN_ARRIVAL_TURN,
  CHRISTIAN_EARLY_CONTACT_TURN,
  CONVERSION_UNREST_COHESION_PENALTY,
  CULT_SPECS,
  FAITH_PATH_SPECS,
  type ChosenFaithPath,
  type FactionState,
  type NorseCultFocus
} from "@raventide/engine";

export interface ReligionModalProps {
  readonly faction: FactionState;
  readonly currentTurn: number;
  readonly statusMessage?: { readonly kind: "ok" | "err" | ""; readonly message: string } | undefined;
  readonly onSelectCult: (cult: Exclude<NorseCultFocus, "NONE">) => void;
  readonly onChooseFaithPath: (path: ChosenFaithPath) => void;
  readonly onClose: () => void;
}

const SELECTABLE_CULTS: readonly Exclude<NorseCultFocus, "NONE">[] = ["ODIN", "THOR", "FREYR"];

const STRATEGIC_FAITH_PATHS: readonly ChosenFaithPath[] = [
  "CHRISTIAN",
  "RESIST_NORSE",
  "SYNCRETIC"
];

const FOCUSABLE_SELECTOR = [
  'button:not([disabled]):not([tabindex="-1"])',
  'a[href]:not([tabindex="-1"])',
  'input:not([disabled]):not([tabindex="-1"])',
  'select:not([disabled]):not([tabindex="-1"])',
  'textarea:not([disabled]):not([tabindex="-1"])',
  '[tabindex]:not([tabindex="-1"]):not([disabled])'
].join(", ");

const CAMERA_BLOCKED_KEYS = new Set([
  "arrowleft",
  "arrowright",
  "arrowup",
  "arrowdown",
  "w",
  "a",
  "s",
  "d",
  "q",
  "e",
  "+",
  "=",
  "-",
  "_",
  "g"
]);

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el.offsetParent !== null
  );
}

function formatSigned(val: number): string {
  return val > 0 ? `+${val}` : `${val}`;
}

function standingTone(val: number): string {
  if (val > 0) return "ok";
  if (val < 0) return "err";
  return "";
}

export function ReligionModal({
  faction,
  currentTurn,
  statusMessage,
  onSelectCult,
  onChooseFaithPath,
  onClose
}: ReligionModalProps) {
  const { religion } = faction;
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.focus();
    return () => {
      if (previousFocus && previousFocus.isConnected) {
        previousFocus.focus();
      }
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent): void => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        onClose();
        return;
      }
      if (ev.key === "Tab") {
        const dialog = dialogRef.current;
        if (!dialog) return;
        const focusables = getFocusableElements(dialog);
        if (focusables.length === 0) {
          ev.preventDefault();
          dialog.focus();
          return;
        }
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        const active = document.activeElement;
        if (!dialog.contains(active)) {
          ev.preventDefault();
          (ev.shiftKey ? last : first).focus();
        } else if (ev.shiftKey) {
          if (active === first || active === dialog) {
            ev.preventDefault();
            last.focus();
          }
        } else if (active === last) {
          ev.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  useEffect(() => {
    const onDocumentKeyDown = (ev: KeyboardEvent): void => {
      if (
        !ev.metaKey &&
        !ev.ctrlKey &&
        !ev.altKey &&
        CAMERA_BLOCKED_KEYS.has(ev.key.toLowerCase())
      ) {
        ev.stopPropagation();
      }
    };
    document.addEventListener("keydown", onDocumentKeyDown);
    return () => document.removeEventListener("keydown", onDocumentKeyDown);
  }, []);

  useEffect(() => {
    if (dialogRef.current && !dialogRef.current.contains(document.activeElement)) {
      dialogRef.current.focus({ preventScroll: true });
    }
  }, [religion.cultFocus, religion.faithPath]);

  const activeFaithSpec = FAITH_PATH_SPECS[religion.faithPath];
  const activeCultSpec = CULT_SPECS[religion.cultFocus];
  const isChristian = religion.faithPath === "CHRISTIAN";
  const cultCooldownRemaining =
    religion.cultFocus !== "NONE" && currentTurn < religion.cultSwitchCooldownUntilTurn
      ? religion.cultSwitchCooldownUntilTurn - currentTurn
      : 0;

  return (
    <div className="settlement-overlay" data-testid="religion-modal">
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="settlement-modal religion-modal-box"
        role="dialog"
        aria-modal="true"
        aria-labelledby="religion-modal-title"
      >
        <div className="settlement-header">
          <div>
            <div
              id="religion-modal-title"
              className="hud-title"
              data-testid="religion-modal-title"
            >
              Religion &amp; Faith
            </div>
            <div className="hud-subtitle" data-testid="religion-subtitle">
              {activeFaithSpec.label} · {activeCultSpec.label} · Christian{" "}
              {formatSigned(religion.christianStanding)} · Norse{" "}
              {formatSigned(religion.norseStanding)}
            </div>
          </div>
          <button
            type="button"
            className="cam-btn"
            data-testid="close-religion-btn"
            onClick={onClose}
          >
            Close
          </button>
        </div>

        {statusMessage?.message && (
          <div
            className={`hud-save-status ${statusMessage.kind}`}
            data-testid="religion-status"
          >
            {statusMessage.message}
          </div>
        )}

        <div className="religion-status-bar">
          <div className="metric-card" data-testid="religion-standing-christian">
            <div className="metric-label">Christian Standing</div>
            <div className="metric-val">
              <span className={standingTone(religion.christianStanding)}>
                {formatSigned(religion.christianStanding)}
              </span>
            </div>
          </div>
          <div className="metric-card" data-testid="religion-standing-norse">
            <div className="metric-label">Norse Standing</div>
            <div className="metric-val">
              <span className={standingTone(religion.norseStanding)}>
                {formatSigned(religion.norseStanding)}
              </span>
            </div>
          </div>
          <div className="metric-card" data-testid="religion-foreign-contact">
            <div className="metric-label">Foreign Contact</div>
            <div className="metric-val">{religion.foreignContactCount}</div>
          </div>
          {religion.religiousUnrestTurns > 0 && (
            <div
              className="drill-pill decay religion-unrest-pill"
              data-testid="religion-unrest-pill"
            >
              Religious Unrest: {religion.religiousUnrestTurns}{" "}
              {religion.religiousUnrestTurns === 1 ? "turn" : "turns"} remaining (-
              {CONVERSION_UNREST_COHESION_PENALTY} cohesion target)
            </div>
          )}
        </div>

        <section className="settlement-section">
          <div className="hud-section-title">Early Norse Cult Focus</div>
          <div className="religion-card-grid" data-testid="cult-grid">
            {SELECTABLE_CULTS.map((cult) => {
              const spec = CULT_SPECS[cult];
              const isActive = religion.cultFocus === cult;
              const isDisabled = isChristian || cultCooldownRemaining > 0;
              const disabledReason = isChristian
                ? "Christian realms cannot adopt a Norse cult focus"
                : cultCooldownRemaining > 0
                  ? `Cult switch on cooldown: ${cultCooldownRemaining} ${
                      cultCooldownRemaining === 1 ? "turn" : "turns"
                    } remaining until Turn ${religion.cultSwitchCooldownUntilTurn}`
                  : undefined;

              return (
                <div
                  key={cult}
                  className={`building-card religion-card ${isActive ? "built active" : ""}`}
                  data-testid={`cult-card-${cult}`}
                >
                  <div>
                    <div className="building-name">{spec.label}</div>
                    <div className="building-meta">{spec.title}</div>
                    <p className="hud-muted">{spec.description}</p>
                    <ul className="religion-bonus-list">
                      {spec.bonuses.map((bonus) => (
                        <li key={bonus}>{bonus}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="tree-node-footer">
                    {isActive ? (
                      <span
                        className="tree-unlocked-badge"
                        data-testid={`cult-active-${cult}`}
                      >
                        Active Cult
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="hud-btn-secondary"
                        data-testid={`select-cult-${cult}`}
                        disabled={isDisabled}
                        title={disabledReason}
                        onClick={() => onSelectCult(cult)}
                      >
                        Devote
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="settlement-section">
          <div className="hud-section-title">
            Coming of Christianity &amp; Strategic Faith Path
          </div>

          {!religion.christianArrivalTriggered && (
            <div className="construction-banner" data-testid="christian-arrival-pending">
              <span>
                Christianity arrives at Turn {CHRISTIAN_ARRIVAL_TURN}, or as early as Turn{" "}
                {CHRISTIAN_EARLY_CONTACT_TURN} with foreign contact or raids (Current: Turn{" "}
                {currentTurn} · Foreign Contact: {religion.foreignContactCount}).
              </span>
            </div>
          )}

          <div className="religion-card-grid" data-testid="faith-path-grid">
            {STRATEGIC_FAITH_PATHS.map((path) => {
              const spec = FAITH_PATH_SPECS[path];
              const isActive = religion.faithPath === path;
              const isTraditional = religion.faithPath === "NORSE_TRADITIONAL";
              const isBeforeArrival = !religion.christianArrivalTriggered;
              const disabledReason = isBeforeArrival
                ? `Awaiting the Coming of Christianity (Turn ${CHRISTIAN_ARRIVAL_TURN}, or Turn ${CHRISTIAN_EARLY_CONTACT_TURN} with foreign contact)`
                : undefined;

              return (
                <div
                  key={path}
                  className={`building-card religion-card ${isActive ? "built active" : ""}`}
                  data-testid={`faith-card-${path}`}
                >
                  <div>
                    <div className="building-name">{spec.label}</div>
                    <div className="building-meta">{spec.subtitle}</div>
                    <p className="hud-muted">{spec.description}</p>
                    <div className="hud-section-label">Pros</div>
                    <ul className="faith-pros">
                      {spec.pros.map((pro) => (
                        <li key={pro}>{pro}</li>
                      ))}
                    </ul>
                    <div className="hud-section-label">Cons</div>
                    <ul className="faith-cons">
                      {spec.cons.map((con) => (
                        <li key={con}>{con}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="tree-node-footer">
                    {isActive ? (
                      <span
                        className="tree-unlocked-badge"
                        data-testid={`faith-active-${path}`}
                      >
                        Active Faith
                      </span>
                    ) : isTraditional ? (
                      <button
                        type="button"
                        className="hud-btn-secondary"
                        data-testid={`choose-faith-${path}`}
                        disabled={isBeforeArrival}
                        title={disabledReason}
                        onClick={() => onChooseFaithPath(path)}
                      >
                        Choose Path
                      </button>
                    ) : (
                      <span className="building-meta">Path Closed</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
