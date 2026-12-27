import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import {
  BOT_PERSONALITY_SPECS,
  COVERT_MISSIONS,
  COVERT_MISSION_SPECS,
  FAITH_PATH_SPECS,
  TREATY_SPECS,
  computeCovertSuccessPct,
  computeEffectiveCovertCost,
  computeFactionCovertBonuses,
  computeFactionDiplomacyBonuses,
  computeFactionDiplomacyTradeBonusPct,
  computeReligionSpyBonusPct,
  findRelation,
  getCovertCooldownReadyTurn,
  type BreakableTreatyKind,
  type CovertMissionKind,
  type DiplomaticRelation,
  type FactionId,
  type FactionState,
  type GameState,
  type ProposalTreatyKind,
  type Settlement
} from "@raventide/engine";
import { CAMERA_BLOCKED_KEYS, formatSigned, getFocusableElements, onBackdropClose } from "./modalShared";

export interface DiplomacyModalProps {
  readonly state: GameState;
  readonly humanFaction: FactionState;
  readonly statusMessage?: { readonly kind: "ok" | "err" | ""; readonly message: string } | undefined;
  readonly onProposeTreaty: (targetFactionId: FactionId, treaty: ProposalTreatyKind) => void;
  readonly onRespondTreaty: (proposalId: string, accept: boolean) => void;
  readonly onDeclareWar: (targetFactionId: FactionId) => void;
  readonly onBreakTreaty: (targetFactionId: FactionId, treaty: BreakableTreatyKind) => void;
  readonly onExecuteCovertOp: (
    targetFactionId: FactionId,
    targetSettlementId: string,
    mission: CovertMissionKind,
    thirdFactionId?: FactionId
  ) => void;
  readonly onClearStatus?: (() => void) | undefined;
  readonly onClose: () => void;
  readonly knownHolds?: readonly Settlement[] | undefined;
}

type DiplomacyTab = "treaties" | "covert";

const DIPLOMACY_TABS: readonly DiplomacyTab[] = ["treaties", "covert"];

const PEACE_PROPOSAL_BUTTONS: ReadonlyArray<{
  readonly treaty: Exclude<ProposalTreatyKind, "PEACE_TREATY">;
  readonly label: string;
}> = [
  { treaty: "NAP", label: "Propose non-aggression pact" },
  { treaty: "TRADE_PACT", label: "Trade Pact" },
  { treaty: "DEFENSIVE_PACT", label: "Defensive Pact" },
  { treaty: "ALLIANCE", label: "Alliance" },
  { treaty: "VASSALAGE", label: "Demand Vassalage" }
];

function trustTone(val: number): string {
  if (val > 0) return "ok";
  if (val < 0) return "err";
  return "";
}

function hasExistingOverlord(
  relations: readonly DiplomaticRelation[],
  factionId: FactionId
): boolean {
  for (const rel of relations) {
    if (rel.status !== "WAR" && rel.vassalId === factionId && rel.overlordId !== null) {
      return true;
    }
  }
  return false;
}

function hasAnyVassals(
  relations: readonly DiplomaticRelation[],
  factionId: FactionId
): boolean {
  for (const rel of relations) {
    if (rel.status !== "WAR" && rel.overlordId === factionId && rel.vassalId !== null) {
      return true;
    }
  }
  return false;
}

function scaleTreacheryRenown(base: number, scalePct: number): number {
  return Math.floor((base * scalePct) / 100);
}

function getBreakTreatyTooltip(treaty: BreakableTreatyKind, treacheryScalePct = 100): string {
  switch (treaty) {
    case "ALLIANCE":
      return `Break Alliance (-20 Trust, -${scaleTreacheryRenown(10, treacheryScalePct)} Renown)`;
    case "NAP":
      return `Break Non-Aggression Pact (-15 Trust, -${scaleTreacheryRenown(5, treacheryScalePct)} Renown)`;
    case "VASSALAGE":
      return `Break Vassalage (-15 Trust, -${scaleTreacheryRenown(5, treacheryScalePct)} Renown)`;
    case "TRADE_PACT":
      return "Break Trade Pact (-8 Trust)";
    case "DEFENSIVE_PACT":
      return "Break Defensive Pact (-8 Trust)";
  }
}

export function covertTargetHolds(
  settlements: readonly Settlement[],
  knownHolds: readonly Settlement[] | undefined,
  targetFactionId: FactionId
): Settlement[] {
  return (knownHolds ?? settlements).filter((s) => s.factionId === targetFactionId);
}

export function truceUntil(rel: DiplomaticRelation | undefined, currentTurn: number): number | null {
  if (rel && rel.status === "PEACE" && currentTurn < rel.peaceUntilTurn) return rel.peaceUntilTurn;
  return null;
}

function getDeclareWarTooltip(
  rel: DiplomaticRelation | undefined,
  rivalName: string,
  currentTurn: number,
  treacheryScalePct = 100
): string {
  if (!rel) {
    return "No diplomatic relation established";
  }
  const truceEnds = truceUntil(rel, currentTurn);
  if (truceEnds !== null) {
    return `Truce until turn ${truceEnds}`;
  }
  if (rel.treaties.includes("ALLIANCE")) {
    return `Warning: Breaking active Alliance with ${rivalName} incurs treachery penalty (-${scaleTreacheryRenown(15, treacheryScalePct)} Renown, -35 Trust) and terminates all treaties`;
  }
  const brokenTerms: string[] = [];
  if (rel.treaties.includes("NAP")) {
    brokenTerms.push("Non-Aggression Pact");
  }
  if (rel.vassalId !== null) {
    brokenTerms.push("Vassalage");
  }
  if (brokenTerms.length > 0) {
    return `Warning: Breaking ${brokenTerms.join(" & ")} incurs treachery penalty (-${scaleTreacheryRenown(10, treacheryScalePct)} Renown, -30 Trust)`;
  }
  return `Declare War on ${rivalName} (-20 Trust; defensive allies may answer the call to arms)`;
}

function getDeclareWarInlineNote(
  rel: DiplomaticRelation | undefined,
  currentTurn: number,
  treacheryScalePct = 100
): string {
  const truceEnds = truceUntil(rel, currentTurn);
  if (truceEnds !== null) {
    return `Truce until turn ${truceEnds}`;
  }
  if (rel?.treaties.includes("ALLIANCE")) {
    return `Treachery: -${scaleTreacheryRenown(15, treacheryScalePct)} Renown, -35 Trust.`;
  }
  if (rel && (rel.treaties.includes("NAP") || rel.vassalId !== null)) {
    return `Treachery: -${scaleTreacheryRenown(10, treacheryScalePct)} Renown, -30 Trust.`;
  }
  return "-20 Trust. Allies may join.";
}

export function DiplomacyModal({
  state,
  humanFaction,
  statusMessage,
  onProposeTreaty,
  onRespondTreaty,
  onDeclareWar,
  onBreakTreaty,
  onExecuteCovertOp,
  onClearStatus,
  onClose,
  knownHolds
}: DiplomacyModalProps) {
  const [activeTab, setActiveTab] = useState<DiplomacyTab>("treaties");
  const [selectedTargetFactionId, setSelectedTargetFactionId] = useState<FactionId>("");
  const [selectedTargetSettlementId, setSelectedTargetSettlementId] = useState<string>("");
  const [selectedThirdFactionId, setSelectedThirdFactionId] = useState<FactionId>("");

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Record<DiplomacyTab, HTMLButtonElement | null>>({
    treaties: null,
    covert: null
  });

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
    const dialog = dialogRef.current;
    if (!dialog) return;
    const active = document.activeElement;
    const isDisabledButton = active instanceof HTMLButtonElement && active.disabled;
    if (!dialog.contains(active) || isDisabledButton) {
      dialog.focus({ preventScroll: true });
    }
  }, [
    state.diplomaticRelations,
    state.diplomaticProposals,
    state.covertCooldowns,
    state.covertLog,
    humanFaction.treasury.silver
  ]);

  const factionById = useMemo(
    () => new Map<FactionId, FactionState>(state.factions.map((f) => [f.id, f])),
    [state.factions]
  );

  const settlementById = useMemo(
    () => new Map<string, Settlement>(state.settlements.map((s) => [s.id, s])),
    [state.settlements]
  );

  const rivalFactions = useMemo(
    () => state.factions.filter((f) => f.id !== humanFaction.id),
    [state.factions, humanFaction.id]
  );

  const incomingProposals = useMemo(
    () => state.diplomaticProposals.filter((p) => p.toFactionId === humanFaction.id),
    [state.diplomaticProposals, humanFaction.id]
  );

  const activeFactionIds = useMemo(
    () => new Set<FactionId>(state.settlements.map((s) => s.factionId)),
    [state.settlements]
  );

  const humanIsVassal = useMemo(
    () => hasExistingOverlord(state.diplomaticRelations, humanFaction.id),
    [state.diplomaticRelations, humanFaction.id]
  );

  const religionSpyBonusPct = computeReligionSpyBonusPct(humanFaction.religion);
  const covertBonuses = computeFactionCovertBonuses(humanFaction);
  const dipBonuses = computeFactionDiplomacyBonuses(humanFaction);
  const tradeBonusPct = computeFactionDiplomacyTradeBonusPct(
    state.diplomaticRelations,
    humanFaction.id,
    activeFactionIds,
    dipBonuses
  );

  const spyBonusLabels: string[] = [];
  if (religionSpyBonusPct > 0) {
    spyBonusLabels.push(`+${religionSpyBonusPct}% Cult of Odin`);
  }
  if (covertBonuses.successBonusPct > 0) {
    spyBonusLabels.push(`+${covertBonuses.successBonusPct}% Tradition`);
  }
  const spySummaryText =
    spyBonusLabels.length > 0 ? `Spy ${spyBonusLabels.join(" · ")}` : "Spy +0%";

  const effectiveTargetFactionId: FactionId = rivalFactions.some(
    (f) => f.id === selectedTargetFactionId
  )
    ? selectedTargetFactionId
    : (rivalFactions[0]?.id ?? "");

  const targetSettlements = useMemo(
    () => covertTargetHolds(state.settlements, knownHolds, effectiveTargetFactionId),
    [state.settlements, knownHolds, effectiveTargetFactionId]
  );

  const effectiveTargetSettlementId: string = targetSettlements.some(
    (s) => s.id === selectedTargetSettlementId
  )
    ? selectedTargetSettlementId
    : (targetSettlements[0]?.id ?? "");

  const targetSettlement = targetSettlements.find((s) => s.id === effectiveTargetSettlementId);

  const latestTargetIntel = useMemo(() => {
    if (!targetSettlement) return null;
    for (let i = state.covertLog.length - 1; i >= 0; i--) {
      const report = state.covertLog[i]!;
      if (
        report.actorFactionId === humanFaction.id &&
        report.targetSettlementId === targetSettlement.id &&
        report.mission === "GATHER_INTEL" &&
        report.succeeded &&
        report.intel !== undefined
      ) {
        return { turn: report.turn, cohesion: report.intel.cohesion };
      }
    }
    return null;
  }, [state.covertLog, humanFaction.id, targetSettlement]);

  const thirdPartyRivals = useMemo(
    () => rivalFactions.filter((f) => f.id !== effectiveTargetFactionId),
    [rivalFactions, effectiveTargetFactionId]
  );

  const effectiveThirdFactionId: FactionId = thirdPartyRivals.some(
    (f) => f.id === selectedThirdFactionId
  )
    ? selectedThirdFactionId
    : (thirdPartyRivals[0]?.id ?? "");

  const covertReadyTurn = effectiveTargetFactionId
    ? getCovertCooldownReadyTurn(state.covertCooldowns, humanFaction.id, effectiveTargetFactionId)
    : 0;
  const isCovertOnCooldown = covertReadyTurn > state.turn;

  const visibleCovertReports = useMemo(() => {
    return state.covertLog
      .filter(
        (r) =>
          r.actorFactionId === humanFaction.id ||
          (r.targetFactionId === humanFaction.id && r.detected)
      )
      .slice()
      .reverse();
  }, [state.covertLog, humanFaction.id]);

  const handleSelectTab = (nextTab: DiplomacyTab): void => {
    if (nextTab !== activeTab) {
      setActiveTab(nextTab);
      onClearStatus?.();
    }
  };

  const handleTabKeyDown = (ev: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
    const currentIdx = DIPLOMACY_TABS.indexOf(activeTab);
    let nextIdx: number | null = null;
    if (ev.key === "ArrowRight") {
      nextIdx = (currentIdx + 1) % DIPLOMACY_TABS.length;
    } else if (ev.key === "ArrowLeft") {
      nextIdx = (currentIdx - 1 + DIPLOMACY_TABS.length) % DIPLOMACY_TABS.length;
    } else if (ev.key === "Home") {
      nextIdx = 0;
    } else if (ev.key === "End") {
      nextIdx = DIPLOMACY_TABS.length - 1;
    }
    if (nextIdx !== null) {
      ev.preventDefault();
      ev.stopPropagation();
      ev.nativeEvent.stopPropagation();
      const nextTab = DIPLOMACY_TABS[nextIdx]!;
      handleSelectTab(nextTab);
      tabRefs.current[nextTab]?.focus();
    }
  };

  return (
    <div
      className="settlement-overlay"
      data-testid="diplomacy-modal"
      onClick={onBackdropClose(onClose)}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="settlement-modal diplomacy-modal-box"
        role="dialog"
        aria-modal="true"
        aria-labelledby="diplomacy-modal-title"
      >
        <div className="settlement-header">
          <div>
            <div
              id="diplomacy-modal-title"
              className="hud-title"
              data-testid="diplomacy-modal-title"
            >
              Diplomacy &amp; Covert Politics
            </div>
            <div className="hud-subtitle" data-testid="diplomacy-subtitle">
              {humanFaction.treasury.silver} Silver · {spySummaryText} · +{tradeBonusPct}% Trade ·{" "}
              {incomingProposals.length} Incoming{" "}
              {incomingProposals.length === 1 ? "Proposal" : "Proposals"}
            </div>
          </div>
          <div className="battle-header-actions">
            <div
              role="tablist"
              aria-label="Diplomacy Views"
              className="hud-chip-row"
              onKeyDown={handleTabKeyDown}
            >
              <button
                ref={(el) => {
                  tabRefs.current.treaties = el;
                }}
                id="dip-tab-treaties"
                type="button"
                role="tab"
                aria-selected={activeTab === "treaties"}
                aria-controls={activeTab === "treaties" ? "dip-panel-treaties" : undefined}
                tabIndex={activeTab === "treaties" ? 0 : -1}
                className={`hud-chip prog-category-tab ${activeTab === "treaties" ? "active" : ""}`}
                data-testid="dip-tab-treaties"
                onClick={() => handleSelectTab("treaties")}
              >
                <span>Treaties &amp; Realms</span>
                {incomingProposals.length > 0 && (
                  <span
                    className="tree-ready-pill"
                    data-testid="dip-incoming-badge"
                    title={`${incomingProposals.length} incoming diplomatic proposal(s)`}
                  >
                    {incomingProposals.length}
                  </span>
                )}
              </button>
              <button
                ref={(el) => {
                  tabRefs.current.covert = el;
                }}
                id="dip-tab-covert"
                type="button"
                role="tab"
                aria-selected={activeTab === "covert"}
                aria-controls={activeTab === "covert" ? "dip-panel-covert" : undefined}
                tabIndex={activeTab === "covert" ? 0 : -1}
                className={`hud-chip prog-category-tab ${activeTab === "covert" ? "active" : ""}`}
                data-testid="dip-tab-covert"
                onClick={() => handleSelectTab("covert")}
              >
                <span>Covert Ops</span>
              </button>
            </div>
            <button
              type="button"
              className="cam-btn"
              data-testid="close-diplomacy-btn"
              onClick={onClose}
            >
              Close
            </button>
          </div>
        </div>

        {statusMessage?.message && (
          <div
            className={`hud-save-status ${statusMessage.kind}`}
            data-testid="diplomacy-status"
          >
            {statusMessage.message}
          </div>
        )}

        {activeTab === "treaties" ? (
          <div
            role="tabpanel"
            id="dip-panel-treaties"
            aria-labelledby="dip-tab-treaties"
            data-testid="diplomacy-treaties-panel"
            className="dip-panel"
          >
            {incomingProposals.length > 0 && (
              <section className="settlement-section">
                <div className="hud-section-title">Incoming Proposals</div>
                <div className="dip-proposals-list" data-testid="incoming-proposals-list">
                  {incomingProposals.map((proposal) => {
                    const proposerName =
                      factionById.get(proposal.fromFactionId)?.name ?? proposal.fromFactionId;
                    const treatySpec = TREATY_SPECS[proposal.treaty];
                    return (
                      <div
                        key={proposal.id}
                        className="construction-banner dip-proposal-card"
                        data-testid={`incoming-proposal-${proposal.id}`}
                      >
                        <div className="dip-proposal-info">
                          <div className="building-name">
                            {proposerName} proposes {treatySpec.label}
                          </div>
                          <div className="building-meta">
                            Expires Turn {proposal.expiresTurn} · {treatySpec.description}
                          </div>
                        </div>
                        <div className="hud-chip-row">
                          <button
                            type="button"
                            className="hud-btn-secondary"
                            data-testid={`accept-proposal-${proposal.id}`}
                            onClick={() => onRespondTreaty(proposal.id, true)}
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            className="cam-btn"
                            data-testid={`reject-proposal-${proposal.id}`}
                            onClick={() => onRespondTreaty(proposal.id, false)}
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            <section className="settlement-section">
              <div className="hud-section-title">Rival Realms</div>
              <div className="dip-factions-list" data-testid="diplomacy-factions-list">
                {rivalFactions.length === 0 ? (
                  <div className="dilemma-empty-state">No rival realms in this realm.</div>
                ) : (
                  rivalFactions.map((rival) => {
                    const rel = findRelation(state.diplomaticRelations, humanFaction.id, rival.id);
                    const status = rel?.status ?? "NEUTRAL";
                    const trust = rel?.trust ?? 0;
                    const personalitySpec = rival.botPersonality
                      ? BOT_PERSONALITY_SPECS[rival.botPersonality]
                      : null;
                    const faithSpec = FAITH_PATH_SPECS[rival.religion.faithPath];
                    const outgoingProposals = state.diplomaticProposals.filter(
                      (p) => p.fromFactionId === humanFaction.id && p.toFactionId === rival.id
                    );
                    const outgoingTreaties = new Set<ProposalTreatyKind>(
                      outgoingProposals.map((p) => p.treaty)
                    );
                    const rivalHasOverlord = hasExistingOverlord(
                      state.diplomaticRelations,
                      rival.id
                    );
                    const rivalHasVassals = hasAnyVassals(state.diplomaticRelations, rival.id);
                    const hasVassalage =
                      rel !== undefined && rel.vassalId !== null && rel.overlordId !== null;
                    const activeTreaties = rel?.treaties ?? [];
                    const hasAnyActiveTreaty = activeTreaties.length > 0 || hasVassalage;

                    const statusBadgeClass =
                      status === "WAR"
                        ? "drill-pill decay dip-status-badge war"
                        : status === "PEACE"
                          ? "drill-pill active dip-status-badge peace"
                          : "drill-pill dip-status-badge neutral";
                    const statusLabel =
                      status === "WAR"
                        ? "WAR"
                        : status === "PEACE" && rel && rel.peaceUntilTurn > state.turn
                          ? `PEACE (Truce until Turn ${rel.peaceUntilTurn})`
                          : status;

                    const peacePending = outgoingTreaties.has("PEACE_TREATY");

                    return (
                      <div
                        key={rival.id}
                        className="building-card dip-faction-card"
                        data-testid={`diplomacy-faction-${rival.id}`}
                      >
                        <div className="dip-faction-header">
                          <div className="dip-faction-identity">
                            <span className="building-name">{rival.name}</span>
                            {personalitySpec && (
                              <span
                                className="mastery-badge dip-personality-badge"
                                title={personalitySpec.summary}
                              >
                                {personalitySpec.label}
                              </span>
                            )}
                            <span className="drill-pill dip-faith-badge">{faithSpec.label}</span>
                          </div>
                          <div className="dip-faction-meta">
                            <span className={statusBadgeClass}>{statusLabel}</span>
                            <span
                              className={`hud-value ${trustTone(trust)}`}
                              data-testid={`dip-trust-${rival.id}`}
                            >
                              Trust {formatSigned(trust)}
                            </span>
                          </div>
                        </div>

                        <div className="dip-treaties-row">
                          {hasAnyActiveTreaty ? (
                            <div className="dilemma-effect-chips">
                              {activeTreaties.map((treaty) => (
                                <span
                                  key={treaty}
                                  className="dilemma-effect-chip pos dip-treaty-chip"
                                >
                                  <span>{TREATY_SPECS[treaty].label}</span>
                                  <button
                                    type="button"
                                    className="tree-action-btn dip-break-btn"
                                    data-testid={`break-treaty-${rival.id}-${treaty}`}
                                    title={getBreakTreatyTooltip(treaty, dipBonuses.treacheryPenaltyScalePct)}
                                    onClick={() => onBreakTreaty(rival.id, treaty)}
                                  >
                                    Break
                                  </button>
                                </span>
                              ))}
                              {hasVassalage && rel && (
                                <span className="dilemma-effect-chip neu dip-treaty-chip">
                                  <span>
                                    {rel.vassalId === rival.id
                                      ? "Vassalage (Your Vassal)"
                                      : "Vassalage (Your Overlord)"}
                                  </span>
                                  <button
                                    type="button"
                                    className="tree-action-btn dip-break-btn"
                                    data-testid={`break-treaty-${rival.id}-VASSALAGE`}
                                    title={getBreakTreatyTooltip("VASSALAGE", dipBonuses.treacheryPenaltyScalePct)}
                                    onClick={() => onBreakTreaty(rival.id, "VASSALAGE")}
                                  >
                                    Break
                                  </button>
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="building-meta">No active treaties</span>
                          )}
                        </div>

                        {outgoingProposals.length > 0 && (
                          <div className="dip-pending-row">
                            <span className="building-meta">
                              Pending outgoing:{" "}
                              {outgoingProposals
                                .map(
                                  (p) =>
                                    `${TREATY_SPECS[p.treaty].label} (until Turn ${p.expiresTurn})`
                                )
                                .join(", ")}
                            </span>
                          </div>
                        )}

                        <div className="hud-chip-row dip-action-row">
                          {status === "WAR" ? (
                            <button
                              type="button"
                              className="hud-btn-secondary"
                              data-testid={`propose-${rival.id}-PEACE_TREATY`}
                              disabled={!rel || peacePending}
                              title={
                                !rel
                                  ? "No diplomatic relation established"
                                  : peacePending
                                    ? "Peace Treaty proposal already pending"
                                    : TREATY_SPECS.PEACE_TREATY.description
                              }
                              onClick={() => onProposeTreaty(rival.id, "PEACE_TREATY")}
                            >
                              Offer Peace
                            </button>
                          ) : (
                            <>
                              {PEACE_PROPOSAL_BUTTONS.map(({ treaty, label }) => {
                                let disabledReason: string | undefined;
                                if (!rel) {
                                  disabledReason = "No diplomatic relation established";
                                } else if (outgoingTreaties.has(treaty)) {
                                  disabledReason = `${TREATY_SPECS[treaty].label} proposal already pending`;
                                } else if (treaty === "VASSALAGE") {
                                  if (hasVassalage) {
                                    disabledReason = "Vassalage is already active between your realms";
                                  } else if (humanIsVassal) {
                                    disabledReason =
                                      "Vassals cannot demand vassalage from other realms";
                                  } else if (rivalHasOverlord) {
                                    disabledReason = `${rival.name} is already a vassal of another realm`;
                                  } else if (rivalHasVassals) {
                                    disabledReason = "Cannot vassalize an existing overlord";
                                  }
                                } else {
                                  if (activeTreaties.includes(treaty)) {
                                    disabledReason = `${TREATY_SPECS[treaty].label} is already active`;
                                  } else if (
                                    (treaty === "NAP" || treaty === "DEFENSIVE_PACT") &&
                                    activeTreaties.includes("ALLIANCE")
                                  ) {
                                    disabledReason = `Active Alliance already supersedes ${TREATY_SPECS[treaty].label}`;
                                  }
                                }

                                return (
                                  <button
                                    key={treaty}
                                    type="button"
                                    className="hud-btn-secondary"
                                    data-testid={`propose-${rival.id}-${treaty}`}
                                    disabled={disabledReason !== undefined}
                                    title={disabledReason ?? TREATY_SPECS[treaty].description}
                                    onClick={() => onProposeTreaty(rival.id, treaty)}
                                  >
                                    {label}
                                  </button>
                                );
                              })}
                              <button
                                type="button"
                                className="cam-btn dip-war-btn"
                                data-testid={`declare-war-${rival.id}`}
                                disabled={!rel || truceUntil(rel, state.turn) !== null}
                                title={getDeclareWarTooltip(rel, rival.name, state.turn, dipBonuses.treacheryPenaltyScalePct)}
                                onClick={() => onDeclareWar(rival.id)}
                              >
                                Declare War
                              </button>
                              <span className="hud-muted" data-testid={`declare-war-note-${rival.id}`}>
                                {getDeclareWarInlineNote(rel, state.turn, dipBonuses.treacheryPenaltyScalePct)}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          </div>
        ) : (
          <div
            role="tabpanel"
            id="dip-panel-covert"
            aria-labelledby="dip-tab-covert"
            data-testid="diplomacy-covert-panel"
            className="dip-panel"
          >
            <section className="settlement-section">
              <div className="hud-section-title">Target &amp; Agent Readiness</div>
              <div className="religion-status-bar dip-covert-controls">
                <label className="dip-select-group">
                  <span className="metric-label">Rival Realm</span>
                  <select
                    className="dip-select"
                    data-testid="covert-target-faction"
                    value={effectiveTargetFactionId}
                    disabled={rivalFactions.length === 0}
                    onChange={(ev) => {
                      setSelectedTargetFactionId(ev.target.value);
                      setSelectedTargetSettlementId("");
                      setSelectedThirdFactionId("");
                    }}
                  >
                    {rivalFactions.length === 0 ? (
                      <option value="">No rival realms</option>
                    ) : (
                      rivalFactions.map((rival) => (
                        <option key={rival.id} value={rival.id}>
                          {rival.name}
                        </option>
                      ))
                    )}
                  </select>
                </label>

                <label className="dip-select-group">
                  <span className="metric-label">Target Hold</span>
                  <select
                    className="dip-select"
                    data-testid="covert-target-settlement"
                    value={effectiveTargetSettlementId}
                    disabled={targetSettlements.length === 0}
                    onChange={(ev) => setSelectedTargetSettlementId(ev.target.value)}
                  >
                    {targetSettlements.length === 0 ? (
                      <option value="">No known holds</option>
                    ) : (
                      targetSettlements.map((settlement) => (
                        <option key={settlement.id} value={settlement.id}>
                          {settlement.name}
                        </option>
                      ))
                    )}
                  </select>
                </label>

                {rivalFactions.length >= 2 && (
                  <label className="dip-select-group">
                    <span className="metric-label">Third-Party Rival (Sow Discord)</span>
                    <select
                      className="dip-select"
                      data-testid="covert-third-faction"
                      value={effectiveThirdFactionId}
                      onChange={(ev) => setSelectedThirdFactionId(ev.target.value)}
                    >
                      {thirdPartyRivals.map((third) => (
                        <option key={third.id} value={third.id}>
                          {third.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <span
                  className={`drill-pill ${isCovertOnCooldown ? "decay" : "active"}`}
                  data-testid="covert-cooldown-badge"
                >
                  {isCovertOnCooldown
                    ? `On Cooldown until Turn ${covertReadyTurn}`
                    : "Agents Ready"}
                </span>
              </div>

              {effectiveTargetFactionId && targetSettlements.length === 0 && (
                <div className="dilemma-empty-state" data-testid="covert-no-settlement-msg">
                  No known holds of the selected rival to target with covert operations.
                </div>
              )}
            </section>

            <section className="settlement-section">
              <div className="hud-section-title">Covert Missions</div>
              <div className="building-grid dip-covert-grid" data-testid="covert-missions-grid">
                {COVERT_MISSIONS.map((mission) => {
                  const spec = COVERT_MISSION_SPECS[mission];
                  const effectiveCost = computeEffectiveCovertCost(mission, humanFaction);
                  const successPct = targetSettlement
                    ? computeCovertSuccessPct(
                        mission,
                        humanFaction.religion,
                        covertBonuses.successBonusPct,
                        latestTargetIntel ? latestTargetIntel.cohesion : 70
                      )
                    : null;
                  const oddsLabel =
                    successPct === null
                      ? "No target hold"
                      : latestTargetIntel
                        ? `${successPct}% Success (Intel T${latestTargetIntel.turn})`
                        : `~${successPct}% Est. (Gather Intel for exact odds)`;

                  const disabledReasons: string[] = [];
                  if (!effectiveTargetFactionId) {
                    disabledReasons.push("No rival realm available");
                  } else if (!targetSettlement) {
                    disabledReasons.push("No known holds of the selected rival");
                  }
                  if (mission === "SOW_DISCORD" && thirdPartyRivals.length === 0) {
                    disabledReasons.push("Requires at least two rival realms");
                  }
                  if (isCovertOnCooldown) {
                    disabledReasons.push(`On cooldown until Turn ${covertReadyTurn}`);
                  }
                  if (humanFaction.treasury.silver < effectiveCost) {
                    disabledReasons.push(
                      `Requires ${effectiveCost} Silver (have ${humanFaction.treasury.silver})`
                    );
                  }
                  const isDisabled = disabledReasons.length > 0;
                  const tooltip = isDisabled ? disabledReasons.join(" · ") : spec.description;

                  return (
                    <div
                      key={mission}
                      className="building-card dip-covert-card"
                      data-testid={`covert-mission-${mission}`}
                    >
                      <div>
                        <div className="tree-node-header">
                          <span className="building-name">{spec.label}</span>
                          <span className="tree-cost-pill">{effectiveCost} Silver</span>
                        </div>
                        <p className="hud-muted">{spec.description}</p>
                      </div>
                      <div className="tree-node-footer">
                        <span className="building-meta">{oddsLabel}</span>
                        <button
                          type="button"
                          className="hud-btn-secondary"
                          data-testid={`execute-covert-${mission}`}
                          disabled={isDisabled}
                          title={tooltip}
                          onClick={() => {
                            if (!effectiveTargetFactionId || !effectiveTargetSettlementId) return;
                            if (mission === "SOW_DISCORD" && !effectiveThirdFactionId) return;
                            onExecuteCovertOp(
                              effectiveTargetFactionId,
                              effectiveTargetSettlementId,
                              mission,
                              mission === "SOW_DISCORD" ? effectiveThirdFactionId : undefined
                            );
                          }}
                        >
                          Dispatch
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="settlement-section">
              <div className="hud-section-title">Spy &amp; Intel Chronicle</div>
              <div className="dip-covert-log" data-testid="covert-log-list">
                {visibleCovertReports.length === 0 ? (
                  <div className="dilemma-empty-state">
                    No covert reports or intercepted intrigues recorded yet.
                  </div>
                ) : (
                  visibleCovertReports.map((report) => {
                    const missionSpec = COVERT_MISSION_SPECS[report.mission];
                    const actorName =
                      factionById.get(report.actorFactionId)?.name ?? report.actorFactionId;
                    const targetName =
                      factionById.get(report.targetFactionId)?.name ?? report.targetFactionId;
                    const targetHoldName =
                      settlementById.get(report.targetSettlementId)?.name ??
                      report.targetSettlementId;

                    return (
                      <div
                        key={report.id}
                        className="dilemma-consequence-card dip-report-card"
                        data-testid={`covert-report-${report.id}`}
                      >
                        <div className="dilemma-consequence-header">
                          <span className="dilemma-consequence-headline">
                            {missionSpec.label} · {actorName} → {targetName} ({targetHoldName})
                          </span>
                          <div className="hud-chip-row">
                            <span className="dilemma-consequence-timing">Turn {report.turn}</span>
                            <span
                              className={`drill-pill ${report.succeeded ? "active" : "decay"}`}
                            >
                              {report.succeeded ? "Succeeded" : "Failed"}
                            </span>
                            {report.detected && (
                              <span className="dilemma-crisis-badge">Detected</span>
                            )}
                          </div>
                        </div>
                        <div className="dilemma-consequence-meta">{report.summary}</div>
                        {report.intel && (
                          <div className="dilemma-effect-chips">
                            <span className="dilemma-effect-chip neu">
                              Food: {report.intel.food}
                            </span>
                            <span className="dilemma-effect-chip neu">
                              Cohesion: {report.intel.cohesion}
                            </span>
                            <span className="dilemma-effect-chip neu">
                              Karls: {report.intel.karls}
                            </span>
                            <span className="dilemma-effect-chip neu">
                              Thralls: {report.intel.thralls}
                            </span>
                            <span className="dilemma-effect-chip neu">
                              Buildings: {report.intel.buildingCount}
                            </span>
                            <span className="dilemma-effect-chip neu">
                              Treasury Silver: {report.intel.treasurySilver}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
