import { useEffect, useState } from "react";
import {
  computeFactionResearchPerTurn,
  computeFactionScholars,
  hasScience,
  hasTradition,
  SCIENCE_IDS,
  SCIENCE_SPECS,
  TRADITION_IDS,
  TRADITION_SPECS,
  type FactionState,
  type ScienceBranch,
  type ScienceId,
  type Settlement,
  type TraditionBranch,
  type TraditionId
} from "@raventide/engine";

export interface ProgressionModalProps {
  readonly faction: FactionState;
  readonly settlements: readonly Settlement[];
  readonly statusMessage?: { readonly kind: "ok" | "err" | ""; readonly message: string } | undefined;
  readonly onUnlockTradition: (nodeId: TraditionId) => void;
  readonly onUnlockScience: (nodeId: ScienceId) => void;
  readonly onClearStatus?: (() => void) | undefined;
  readonly onClose: () => void;
}

const TRADITION_BRANCHES: ReadonlyArray<{ readonly id: TraditionBranch; readonly label: string }> = [
  { id: "SEA", label: "Way of the Sea" },
  { id: "AXE", label: "Way of the Axe" },
  { id: "THING", label: "Way of the Thing" },
  { id: "HEARTH", label: "Way of the Hearth" }
];

const SCIENCE_BRANCHES: ReadonlyArray<{ readonly id: ScienceBranch; readonly label: string }> = [
  { id: "SHIPBUILDING", label: "Shipbuilding" },
  { id: "METALLURGY", label: "Metallurgy" },
  { id: "ENGINEERING", label: "Engineering" },
  { id: "AGRICULTURE", label: "Agriculture" }
];

export function ProgressionModal({
  faction,
  settlements,
  statusMessage,
  onUnlockTradition,
  onUnlockScience,
  onClearStatus,
  onClose
}: ProgressionModalProps) {
  const [activeTab, setActiveTab] = useState<"tradition" | "science">("tradition");

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent): void => {
      if (ev.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const scholars = computeFactionScholars(faction, settlements);
  const researchPerTurn = computeFactionResearchPerTurn(faction, settlements);

  const handleSelectTab = (nextTab: "tradition" | "science"): void => {
    if (nextTab !== activeTab) {
      setActiveTab(nextTab);
      onClearStatus?.();
    }
  };

  return (
    <div className="settlement-overlay" data-testid="progression-modal">
      <div
        className="settlement-modal progression-modal-box"
        role="dialog"
        aria-modal="true"
        aria-labelledby="progression-modal-title"
      >
        <div className="settlement-header">
          <div>
            <div
              id="progression-modal-title"
              className="hud-title"
              data-testid="progression-modal-title"
            >
              Clan Progression · Dual Trees
            </div>
            <div className="hud-subtitle" data-testid="progression-subtitle">
              {faction.renown} Renown · {faction.research} Res (+{researchPerTurn}/t · {scholars}{" "}
              {scholars === 1 ? "Scholar" : "Scholars"}) · Gear T{faction.unlockedGearTier} · Ship{" "}
              {faction.unlockedShipClass}
            </div>
          </div>
          <div className="battle-header-actions">
            <div role="tablist" aria-label="Progression Trees" className="hud-chip-row">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "tradition"}
                className={`hud-chip ${activeTab === "tradition" ? "active" : ""}`}
                data-testid="prog-tab-tradition"
                onClick={() => handleSelectTab("tradition")}
              >
                Tradition &amp; Legacy Tree
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "science"}
                className={`hud-chip ${activeTab === "science" ? "active" : ""}`}
                data-testid="prog-tab-science"
                onClick={() => handleSelectTab("science")}
              >
                Craft &amp; Science Tree
              </button>
            </div>
            <button
              type="button"
              className="cam-btn"
              data-testid="close-progression-btn"
              onClick={onClose}
            >
              Close
            </button>
          </div>
        </div>

        {statusMessage?.message && (
          <div
            className={`hud-save-status ${statusMessage.kind}`}
            data-testid="progression-status"
          >
            {statusMessage.message}
          </div>
        )}

        {activeTab === "tradition" ? (
          <div className="tree-branch-grid" data-testid="tradition-tree-grid">
            {TRADITION_BRANCHES.map((branch) => {
              const branchNodes = TRADITION_IDS.filter(
                (id) => TRADITION_SPECS[id].branch === branch.id
              ).sort((a, b) => TRADITION_SPECS[a].tier - TRADITION_SPECS[b].tier);

              return (
                <div key={branch.id} className="tree-branch-col">
                  <div className="hud-section-label">{branch.label}</div>
                  {branchNodes.map((id) => {
                    const spec = TRADITION_SPECS[id];
                    const unlocked = hasTradition(faction, id);
                    const prereqMet = spec.prereq === null || hasTradition(faction, spec.prereq);
                    const canAffordRenown = faction.renown >= spec.renownCost;
                    const disabledReason =
                      !prereqMet && spec.prereq
                        ? `Requires ${TRADITION_SPECS[spec.prereq].label}`
                        : !canAffordRenown
                          ? `Requires ${spec.renownCost} Renown (have ${faction.renown})`
                          : undefined;

                    return (
                      <div
                        key={id}
                        className={`tree-node-card ${unlocked ? "unlocked" : !prereqMet ? "locked" : ""}`}
                        data-testid={`tradition-node-${id}`}
                      >
                        <div className="tree-node-header">
                          <span className="building-name">{spec.label}</span>
                          <span className="tree-node-tier">Tier {spec.tier}</span>
                        </div>
                        <div className="tree-node-desc">{spec.description}</div>
                        <div className="building-meta">
                          Cost: {spec.renownCost} Renown ·{" "}
                          {spec.prereq
                            ? `Req: ${TRADITION_SPECS[spec.prereq].label}${prereqMet ? " ✓" : " (Locked)"}`
                            : "Tier 1 Root"}
                        </div>
                        <div className="tree-node-footer">
                          {unlocked ? (
                            <span
                              className="tree-unlocked-badge"
                              data-testid={`tradition-unlocked-${id}`}
                            >
                              Unlocked
                            </span>
                          ) : (
                            <button
                              type="button"
                              className="hud-btn-secondary"
                              data-testid={`unlock-tradition-${id}`}
                              disabled={!prereqMet || !canAffordRenown}
                              title={disabledReason}
                              onClick={() => onUnlockTradition(id)}
                            >
                              Unlock
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="tree-branch-grid" data-testid="science-tree-grid">
            {SCIENCE_BRANCHES.map((branch) => {
              const branchNodes = SCIENCE_IDS.filter(
                (id) => SCIENCE_SPECS[id].branch === branch.id
              ).sort((a, b) => SCIENCE_SPECS[a].tier - SCIENCE_SPECS[b].tier);

              return (
                <div key={branch.id} className="tree-branch-col">
                  <div className="hud-section-label">{branch.label}</div>
                  {branchNodes.map((id) => {
                    const spec = SCIENCE_SPECS[id];
                    const unlocked = hasScience(faction, id);
                    const prereqMet = spec.prereq === null || hasScience(faction, spec.prereq);
                    const canAffordResearch = faction.research >= spec.researchCost;
                    const disabledReason =
                      !prereqMet && spec.prereq
                        ? `Requires ${SCIENCE_SPECS[spec.prereq].label}`
                        : !canAffordResearch
                          ? `Requires ${spec.researchCost} Research (have ${faction.research})`
                          : undefined;

                    return (
                      <div
                        key={id}
                        className={`tree-node-card ${unlocked ? "unlocked" : !prereqMet ? "locked" : ""}`}
                        data-testid={`science-node-${id}`}
                      >
                        <div className="tree-node-header">
                          <span className="building-name">{spec.label}</span>
                          <span className="tree-node-tier">Tier {spec.tier}</span>
                        </div>
                        <div className="tree-node-desc">{spec.description}</div>
                        <div className="building-meta">
                          Cost: {spec.researchCost} Res ·{" "}
                          {spec.prereq
                            ? `Req: ${SCIENCE_SPECS[spec.prereq].label}${prereqMet ? " ✓" : " (Locked)"}`
                            : "Tier 1 Root"}
                        </div>
                        <div className="tree-node-footer">
                          {unlocked ? (
                            <span
                              className="tree-unlocked-badge"
                              data-testid={`science-unlocked-${id}`}
                            >
                              Unlocked
                            </span>
                          ) : (
                            <button
                              type="button"
                              className="hud-btn-secondary"
                              data-testid={`unlock-science-${id}`}
                              disabled={!prereqMet || !canAffordResearch}
                              title={disabledReason}
                              onClick={() => onUnlockScience(id)}
                            >
                              Research
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
