import { useEffect, useMemo, useRef } from "react";
import { formatTurnsLeft } from "./turnReportLines";
import {
  DILEMMA_BY_ID,
  dilemmaTurnsRemaining,
  FAITH_PATH_SPECS,
  type DilemmaCategory,
  type DilemmaEffectBundle,
  type FactionState,
  type ScheduledConsequence,
  type Settlement
} from "@raventide/engine";

export interface DilemmaModalProps {
  readonly faction: FactionState;
  readonly settlements: readonly Settlement[];
  readonly delayedConsequences: readonly ScheduledConsequence[];
  readonly currentTurn: number;
  readonly statusMessage?: { readonly kind: "ok" | "err" | ""; readonly message: string } | undefined;
  readonly onResolveDilemma: (instanceId: string, optionId: string) => void;
  readonly onClose: () => void;
}

export interface EffectChip {
  readonly key: string;
  readonly label: string;
  readonly tone: "pos" | "neg" | "neu";
}

const CATEGORY_LABELS: Readonly<Record<DilemmaCategory, string>> = {
  DEMOGRAPHICS: "Demographics",
  THRALLS: "Thralls",
  RELIGION: "Religion",
  ECONOMY: "Economy",
  WARFARE: "Warfare",
  SEASONAL: "Seasonal",
  CULTURE: "Culture"
};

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

function formatSigned(value: number): string {
  return value > 0 ? `+${value}` : `${value}`;
}

const SIGNED_EFFECT_METRICS: ReadonlyArray<{
  readonly key: keyof Omit<DilemmaEffectBundle, "setFaithPath" | "garrisonCasualties">;
  readonly label: string;
  readonly neutral?: boolean;
}> = [
  { key: "food", label: "Food" },
  { key: "silver", label: "Silver" },
  { key: "timber", label: "Timber" },
  { key: "iron", label: "Iron" },
  { key: "stone", label: "Stone" },
  { key: "renown", label: "Renown" },
  { key: "research", label: "Research" },
  { key: "karls", label: "Karls" },
  { key: "thralls", label: "Thralls", neutral: true },
  { key: "refugees", label: "Refugees" },
  { key: "cohesion", label: "Cohesion" },
  { key: "christianStanding", label: "Christian Standing" },
  { key: "norseStanding", label: "Norse Standing" },
  { key: "foreignContactDelta", label: "Foreign Contact", neutral: true }
];

export function formatEffectChips(
  effects: DilemmaEffectBundle,
  isChristian = false
): EffectChip[] {
  const chips: EffectChip[] = [];

  if (effects.setFaithPath !== undefined) {
    chips.push({
      key: "setFaithPath",
      label: `Faith: ${FAITH_PATH_SPECS[effects.setFaithPath].label}`,
      tone: "neu"
    });
  }

  for (const metric of SIGNED_EFFECT_METRICS) {
    const val = effects[metric.key];
    if (val === undefined || val === 0) continue;
    if (metric.key === "thralls" && val > 0 && isChristian) {
      chips.push({
        key: metric.key,
        label: `${formatSigned(val)} ${metric.label} (Blocked: Christian)`,
        tone: "neg"
      });
      continue;
    }
    chips.push({
      key: metric.key,
      label: `${formatSigned(val)} ${metric.label}`,
      tone: metric.neutral ? "neu" : val > 0 ? "pos" : "neg"
    });
  }

  if (effects.garrisonCasualties !== undefined && effects.garrisonCasualties !== 0) {
    const casualties = effects.garrisonCasualties;
    chips.push({
      key: "garrisonCasualties",
      label:
        casualties > 0
          ? `${casualties} Garrison ${casualties === 1 ? "Casualty" : "Casualties"}`
          : `+${Math.abs(casualties)} Garrison`,
      tone: casualties > 0 ? "neg" : "pos"
    });
  }

  return chips;
}

export function DilemmaModal({
  faction,
  settlements,
  delayedConsequences,
  currentTurn,
  statusMessage,
  onResolveDilemma,
  onClose
}: DilemmaModalProps) {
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
      if (!ev.metaKey && !ev.ctrlKey && !ev.altKey && CAMERA_BLOCKED_KEYS.has(ev.key.toLowerCase())) {
        ev.stopPropagation();
      }
    };
    document.addEventListener("keydown", onDocumentKeyDown);
    return () => document.removeEventListener("keydown", onDocumentKeyDown);
  }, []);

  const activePending = faction.pendingDilemmas[0];
  const activeInstanceId = activePending?.instanceId ?? null;
  const activeSpec = activePending ? DILEMMA_BY_ID[activePending.dilemmaId] : undefined;

  useEffect(() => {
    if (dialogRef.current && !dialogRef.current.contains(document.activeElement)) {
      dialogRef.current.focus({ preventScroll: true });
    }
  }, [activeInstanceId]);

  const ownedSettlements = useMemo(
    () => settlements.filter((s) => s.factionId === faction.id),
    [settlements, faction.id]
  );

  const settlementById = useMemo(
    () => new Map<string, Settlement>(ownedSettlements.map((s) => [s.id, s])),
    [ownedSettlements]
  );

  const fallbackHoldName = ownedSettlements[0]?.name ?? faction.name;

  const factionConsequences = useMemo(() => {
    return delayedConsequences
      .filter((c) => c.factionId === faction.id)
      .sort((a, b) => a.triggerTurn - b.triggerTurn || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  }, [delayedConsequences, faction.id]);

  const targetHoldName = activePending
    ? (settlementById.get(activePending.settlementId)?.name ?? fallbackHoldName)
    : faction.name;
  const isChristian = faction.religion.faithPath === "CHRISTIAN";

  return (
    <div className="settlement-overlay" data-testid="dilemma-modal">
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="settlement-modal dilemma-modal-box"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dilemma-modal-title"
      >
        <div className="settlement-header dilemma-header">
          <div className="dilemma-header-info">
            <div className="dilemma-title-row">
              <div id="dilemma-modal-title" className="hud-title" data-testid="dilemma-title">
                {activeSpec ? activeSpec.title : "Realm Chronicle & Dilemmas"}
              </div>
              {activeSpec && (
                <span className="hud-badge dilemma-category-pill" data-testid="dilemma-category">
                  {CATEGORY_LABELS[activeSpec.category]}
                </span>
              )}
              {activeSpec?.isCrisis && (
                <span className="dilemma-crisis-badge" data-testid="dilemma-crisis-badge">
                  Crisis
                </span>
              )}
            </div>
            <div className="hud-subtitle" data-testid="dilemma-subtitle">
              {targetHoldName} · Turn {currentTurn} · {faction.pendingDilemmas.length} Pending ·{" "}
              {faction.treasury.silver} Silver
              {activePending && (
                <span data-testid="dilemma-deadline">
                  {" "}· {formatTurnsLeft(dilemmaTurnsRemaining(activePending, currentTurn))}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            className="cam-btn"
            data-testid="close-dilemma-btn"
            onClick={onClose}
          >
            Close
          </button>
        </div>

        {statusMessage?.message && (
          <div
            className={`hud-save-status ${statusMessage.kind}`}
            data-testid="dilemma-status"
          >
            {statusMessage.message}
          </div>
        )}

        {activePending && activeSpec ? (
          <div className="dilemma-active-panel">
            <div className="dilemma-prompt-box" data-testid="dilemma-prompt">
              {activeSpec.prompt}
            </div>

            <div className="dilemma-options-list" data-testid="dilemma-options">
              {activeSpec.options.map((opt) => {
                const disabledReasons: string[] = [];
                if (opt.requiresNonChristian && isChristian) {
                  disabledReasons.push("Forbidden by Christian doctrine");
                }
                if (opt.costSilver !== undefined && faction.treasury.silver < opt.costSilver) {
                  disabledReasons.push(
                    `Requires ${opt.costSilver} Silver (have ${faction.treasury.silver})`
                  );
                }
                const isDisabled = disabledReasons.length > 0;
                const disabledTooltip = isDisabled ? disabledReasons.join(" · ") : undefined;
                const immediateChips = formatEffectChips(opt.immediate, isChristian);

                return (
                  <div
                    key={opt.id}
                    className={`dilemma-option-card ${isDisabled ? "disabled" : ""}`}
                    data-testid={`dilemma-option-${opt.id}`}
                  >
                    <div className="dilemma-option-top">
                      <div className="dilemma-option-text">
                        <div className="dilemma-option-label">{opt.label}</div>
                        <div className="dilemma-option-summary">{opt.summary}</div>
                      </div>
                      <button
                        type="button"
                        className="hud-btn-secondary"
                        data-testid={`choose-dilemma-${opt.id}`}
                        aria-label={
                          opt.costSilver !== undefined
                            ? `Choose: ${opt.label} (${opt.costSilver} Silver)`
                            : `Choose: ${opt.label}`
                        }
                        disabled={isDisabled}
                        title={disabledTooltip}
                        onClick={() => onResolveDilemma(activePending.instanceId, opt.id)}
                      >
                        {opt.costSilver !== undefined
                          ? `Choose (${opt.costSilver} Silver)`
                          : "Choose"}
                      </button>
                    </div>

                    {immediateChips.length > 0 && (
                      <div className="dilemma-effect-chips">
                        {immediateChips.map((chip) => (
                          <span key={chip.key} className={`dilemma-effect-chip ${chip.tone}`}>
                            {chip.label}
                          </span>
                        ))}
                      </div>
                    )}

                    {opt.delayed && opt.delayed.length > 0 && (
                      <div className="dilemma-delayed-preview">
                        {opt.delayed.map((d, idx) => {
                          const delayedChips = formatEffectChips(d.effects, isChristian);
                          return (
                            <div key={`${opt.id}-delayed-${idx}`} className="dilemma-delayed-entry">
                              <div className="dilemma-delayed-headline">
                                In {d.delayTurns} {d.delayTurns === 1 ? "turn" : "turns"}:{" "}
                                {d.headline}
                              </div>
                              {delayedChips.length > 0 && (
                                <div className="dilemma-effect-chips">
                                  {delayedChips.map((chip) => (
                                    <span
                                      key={chip.key}
                                      className={`dilemma-effect-chip ${chip.tone}`}
                                    >
                                      {chip.label}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {disabledTooltip && (
                      <div className="dilemma-option-guard">{disabledTooltip}</div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="dilemma-empty-state" data-testid="dilemma-empty">
            No active dilemmas await your council this season.
          </div>
        )}

        {factionConsequences.length > 0 && (
          <section
            className="dilemma-consequences-section"
            data-testid="delayed-consequences-list"
            aria-label="Upcoming Scheduled Consequences"
          >
            <div className="hud-section-label">
              Upcoming Scheduled Consequences ({factionConsequences.length})
            </div>
            <div className="dilemma-consequences-items">
              {factionConsequences.map((consequence) => {
                const turnsRemaining = Math.max(1, consequence.triggerTurn - currentTurn);
                const holdName =
                  settlementById.get(consequence.settlementId)?.name ?? fallbackHoldName;
                const chips = formatEffectChips(consequence.effects, isChristian);
                return (
                  <div
                    key={consequence.id}
                    className="dilemma-consequence-card"
                    data-testid={`delayed-consequence-${consequence.id}`}
                  >
                    <div className="dilemma-consequence-header">
                      <span className="dilemma-consequence-headline">{consequence.headline}</span>
                      <span className="dilemma-consequence-timing">
                        In {turnsRemaining} {turnsRemaining === 1 ? "turn" : "turns"} (Turn{" "}
                        {consequence.triggerTurn})
                      </span>
                    </div>
                    <div className="dilemma-consequence-meta">{holdName}</div>
                    {chips.length > 0 && (
                      <div className="dilemma-effect-chips">
                        {chips.map((chip) => (
                          <span key={chip.key} className={`dilemma-effect-chip ${chip.tone}`}>
                            {chip.label}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
