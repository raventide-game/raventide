import { useEffect } from "react";
import {
  BUILDING_KINDS,
  BUILDING_SPECS,
  canAfford,
  canBuildFaithBuilding,
  computeSettlementCapacity,
  computeMonthlySettlementYield,
  computeSettlementYield,
  seasonalShare,
  computeSiegeFoodDrain,
  computeSiegeSurvivalTurns,
  computeWorkshopMasteryBonusPct,
  computeWorkshopMasteryRank,
  CONVERSION_UNREST_COHESION_PENALTY,
  GATE_SABOTAGE_FORT_PENALTY_PCT,
  getSiegeYieldModifier,
  HALL_TIER_SPECS,
  isWorkshopBuilding,
  MAX_WORKSHOP_MASTERY_XP,
  RATIONING_POLICIES,
  RATIONING_SPECS,
  WORKSHOP_IDLE_GRACE_TURNS,
  type BuildingKind,
  type DiplomaticRelation,
  type FactionState,
  type FactionTreasury,
  type FaithBuildingCheckResult,
  type HallTier,
  type RationingPolicy,
  type ResourceBundle,
  type Season,
  type Settlement,
  type SiegeState
} from "@raventide/engine";

export interface SettlementDrawerProps {
  readonly settlement: Settlement;
  readonly treasury: FactionTreasury;
  readonly faction?: FactionState | undefined;
  readonly diplomaticRelations?: readonly DiplomaticRelation[] | undefined;
  readonly season: Season;
  readonly monthInSeason: number;
  readonly currentTurn: number;
  readonly activeSiege?: SiegeState | null;
  readonly hasSiegeDefenders?: boolean | undefined;
  readonly constructionMessage?: { readonly kind: "ok" | "err" | ""; readonly message: string };
  readonly onBuild: (kind: BuildingKind) => void;
  readonly onUpgradeBuilding: (kind: BuildingKind) => void;
  readonly onUpgradeHall: () => void;
  readonly onCancelConstruction: () => void;
  readonly onSetRations?: ((policy: RationingPolicy) => void) | undefined;
  readonly onSallyOut?: (() => void) | undefined;
  readonly onClose: () => void;
}

function formatCost(cost: ResourceBundle): string {
  const parts: string[] = [];
  if (cost.timber > 0) parts.push(`${cost.timber}T`);
  if (cost.iron > 0) parts.push(`${cost.iron}I`);
  if (cost.stone > 0) parts.push(`${cost.stone}St`);
  if (cost.silver > 0) parts.push(`${cost.silver}Ag`);
  return parts.join(" · ");
}

function formatSigned(val: number): string {
  return val >= 0 ? `+${val}` : `${val}`;
}

export function SettlementDrawer({
  settlement,
  treasury,
  faction,
  diplomaticRelations,
  season,
  monthInSeason,
  currentTurn,
  activeSiege = null,
  hasSiegeDefenders = true,
  constructionMessage,
  onBuild,
  onUpgradeBuilding,
  onUpgradeHall,
  onCancelConstruction,
  onSetRations,
  onSallyOut,
  onClose
}: SettlementDrawerProps) {
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent): void => {
      if (ev.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const capacity = computeSettlementCapacity(settlement, faction);
  const siegeModifier = activeSiege
    ? getSiegeYieldModifier(settlement, activeSiege, season, faction)
    : null;
  const yieldInfo = computeMonthlySettlementYield(
    computeSettlementYield(settlement, season, siegeModifier, faction, diplomaticRelations),
    monthInSeason
  );
  const hallSpec = HALL_TIER_SPECS[settlement.hallTier];
  const nextHallSpec =
    settlement.hallTier < 5 ? HALL_TIER_SPECS[(settlement.hallTier + 1) as HallTier] : null;
  const hasActiveBuild = settlement.activeConstruction !== null;

  const builtKinds = new Set(settlement.buildings.map((b) => b.kind));
  const buildableKinds = BUILDING_KINDS.filter(
    (k) => !builtKinds.has(k) && (!BUILDING_SPECS[k].requiresHarbor || settlement.hasHarbor)
  );

  const activeBuildLabel = (() => {
    const active = settlement.activeConstruction;
    if (!active) return null;
    if (active.action === "UPGRADE_HALL") {
      return HALL_TIER_SPECS[active.targetTier as HallTier].label;
    }
    if (active.buildingKind) {
      return BUILDING_SPECS[active.buildingKind].tiers[active.targetTier - 1]?.label ?? active.buildingKind;
    }
    return "Construction";
  })();

  const totalPop = settlement.karls + settlement.thralls + settlement.refugees;
  const isGateSabotaged = settlement.gateSabotagedUntilTurn > currentTurn;
  const effectiveDefenseBonusPct = isGateSabotaged
    ? Math.max(0, capacity.defenseBonusPct - GATE_SABOTAGE_FORT_PENALTY_PCT)
    : capacity.defenseBonusPct;

  return (
    <div className="settlement-overlay" data-testid="settlement-drawer">
      <div className="settlement-modal">
        <div className="settlement-header">
          <div>
            <div className="hud-title" data-testid="settlement-drawer-title">
              {settlement.name}
            </div>
            <div className="hud-subtitle">
              {hallSpec.label} (Tier {settlement.hallTier}/5) · Slots{" "}
              {settlement.buildings.length}/{capacity.maxSlots} · Defense +
              {effectiveDefenseBonusPct}%{settlement.hasHarbor ? " · Harbor" : ""}
            </div>
            {isGateSabotaged && (
              <div
                className="drill-pill decay"
                data-testid="settlement-gate-sabotaged"
                style={{ marginTop: 4, textAlign: "left" }}
              >
                Gates Sabotaged (-{GATE_SABOTAGE_FORT_PENALTY_PCT}% Fort until T
                {settlement.gateSabotagedUntilTurn})
              </div>
            )}
          </div>
          <button
            type="button"
            className="cam-btn"
            data-testid="close-settlement-btn"
            onClick={onClose}
          >
            Close
          </button>
        </div>

        <div className="settlement-metrics">
          <div className="metric-card">
            <div className="metric-label">Granary Food</div>
            <div className="metric-val" data-testid="settlement-food">
              {settlement.food} / {capacity.granaryCap}{" "}
              <span className={yieldInfo.netFood >= 0 ? "ok" : "err"}>
                ({formatSigned(yieldInfo.netFood)}/t)
              </span>
            </div>
          </div>
          <div className="metric-card">
            <div className="metric-label">Population</div>
            <div className="metric-val" data-testid="settlement-pop">
              {totalPop} / {capacity.popCap} (K:{settlement.karls} T:{settlement.thralls} R:
              {settlement.refugees})
            </div>
          </div>
          <div className="metric-card">
            <div className="metric-label">Cohesion / Revolt Risk</div>
            <div className="metric-val">
              {settlement.cohesion}/100 ·{" "}
              <span className={yieldInfo.slaveRevoltRiskPct >= 25 ? "err" : "ok"}>
                {yieldInfo.slaveRevoltRiskPct}% Risk
              </span>
            </div>
            {faction && faction.religion.religiousUnrestTurns > 0 && (
              <div
                className="drill-pill decay"
                data-testid="settlement-religious-unrest"
                style={{ marginTop: 4, textAlign: "left" }}
              >
                Religious Unrest ({faction.religion.religiousUnrestTurns}t · -
                {CONVERSION_UNREST_COHESION_PENALTY} Coh)
              </div>
            )}
          </div>
          <div className="metric-card">
            <div className="metric-label">Turn Output</div>
            <div className="metric-val" data-testid="settlement-output">
              +{yieldInfo.timber}T · +{yieldInfo.iron}I · +{yieldInfo.stone}St · +{yieldInfo.silver}Ag
            </div>
          </div>
        </div>

        {activeSiege && (
          <div className="siege-banner" data-testid="settlement-siege-banner">
            <div className="hud-section-label">
              Under Siege (Turn {activeSiege.turnsUnderSiege}) ·{" "}
              {activeSiege.coastalBlockaded ? "Coastal Blockaded" : "Harbor Smuggling Active"} ·{" "}
              Est.{" "}
              {computeSiegeSurvivalTurns(
                settlement,
                activeSiege.rationing,
                activeSiege.coastalBlockaded,
                season,
                monthInSeason,
                faction
              )}{" "}
              turn(s) of provisions left (-
              {seasonalShare(
                computeSiegeFoodDrain(
                  settlement,
                  activeSiege.rationing,
                  activeSiege.coastalBlockaded,
                  season,
                  faction
                ),
                monthInSeason
              )}
              /t)
            </div>
            <div className="hud-chip-row">
              {onSetRations &&
                RATIONING_POLICIES.map((pol) => {
                  const spec = RATIONING_SPECS[pol];
                  return (
                    <button
                      key={pol}
                      type="button"
                      className={`hud-chip ${activeSiege.rationing === pol ? "active" : ""}`}
                      data-testid={`ration-btn-${pol}`}
                      onClick={() => onSetRations(pol)}
                    >
                      {spec.label} (-{spec.garrisonCombatPenaltyPct}% Combat)
                    </button>
                  );
                })}
              {onSallyOut && (() => {
                const salliedThisTurn = settlement.lastSalliedTurn === currentTurn;
                return (
                  <button
                    type="button"
                    className="hud-btn-secondary"
                    data-testid="sally-out-btn"
                    disabled={salliedThisTurn || !hasSiegeDefenders}
                    title={
                      salliedThisTurn
                        ? "Garrison has already sallied out this turn"
                        : !hasSiegeDefenders
                          ? "No active defenders remain"
                          : undefined
                    }
                    onClick={onSallyOut}
                  >
                    Sally Out
                  </button>
                );
              })()}
            </div>
          </div>
        )}

        {constructionMessage?.message && (
          <div
            className={`hud-save-status ${constructionMessage.kind}`}
            data-testid="construction-status"
          >
            {constructionMessage.message}
          </div>
        )}

        {settlement.activeConstruction && (
          <div className="construction-banner" data-testid="active-construction-banner">
            <div>
              <strong>Building:</strong> {activeBuildLabel} (
              {settlement.activeConstruction.turnsRemaining} turn(s) remaining)
            </div>
            <button
              type="button"
              className="cam-btn"
              data-testid="cancel-construction-btn"
              onClick={onCancelConstruction}
            >
              Cancel (50% Refund)
            </button>
          </div>
        )}

        <div className="settlement-section">
          <div className="hud-section-label">Central Hold Chain</div>
          <div className="building-row">
            <div>
              <div className="building-name">
                {hallSpec.label} → {nextHallSpec ? nextHallSpec.label : "Max Tier"}
              </div>
              <div className="building-meta">
                {nextHallSpec
                  ? `Unlocks ${settlement.isCapital ? nextHallSpec.capitalSlots : nextHallSpec.colonySlots} slots, ${nextHallSpec.popCap} pop, ${nextHallSpec.granaryCap} granary · ${formatCost(nextHallSpec.upgradeCost)} (${nextHallSpec.buildTurns}t)`
                  : "Maximum settlement rank achieved"}
              </div>
            </div>
            {nextHallSpec && (
              <button
                type="button"
                className="hud-btn-secondary"
                data-testid="upgrade-hall-btn"
                disabled={hasActiveBuild || !canAfford(treasury, nextHallSpec.upgradeCost)}
                onClick={onUpgradeHall}
              >
                Upgrade Hold
              </button>
            )}
          </div>
        </div>

        {settlement.buildings.length > 0 && (
          <div className="settlement-section">
            <div className="hud-section-label">
              Built Structures ({settlement.buildings.length}/{capacity.maxSlots})
            </div>
            <div className="building-grid" data-testid="built-structures-list">
              {settlement.buildings.map((b) => {
                const chain = BUILDING_SPECS[b.kind];
                const curSpec = chain.tiers[b.tier - 1]!;
                const nextSpec = chain.tiers[b.tier];
                const workshop = isWorkshopBuilding(b.kind);
                const masteryRank = workshop ? computeWorkshopMasteryRank(b.masteryXp) : 1;
                const masteryBonusPct = workshop ? computeWorkshopMasteryBonusPct(b.masteryXp) : 0;
                const scholarCount = b.kind === "RUNESTONE" || b.kind === "CHURCH" ? b.tier : 0;
                const faithCheck: FaithBuildingCheckResult =
                  nextSpec && faction
                    ? canBuildFaithBuilding(faction.religion, b.kind, nextSpec.tier)
                    : { allowed: true };
                const upgradeDisabledReasons: string[] = [];
                if (nextSpec) {
                  if (!faithCheck.allowed) {
                    upgradeDisabledReasons.push(faithCheck.reason ?? "Restricted by faith path");
                  }
                  if (hasActiveBuild) {
                    upgradeDisabledReasons.push("Construction already in progress");
                  }
                  if (!canAfford(treasury, nextSpec.cost)) {
                    upgradeDisabledReasons.push("Insufficient resources");
                  }
                }
                return (
                  <div key={b.kind} className="building-card built" data-testid={`built-${b.kind}`}>
                    <div className="building-name">
                      {curSpec.label} (Tier {b.tier})
                    </div>
                    <div className="building-meta">
                      {chain.category}
                      {scholarCount > 0
                        ? ` · +${scholarCount} ${scholarCount === 1 ? "Scholar" : "Scholars"}`
                        : ""}
                    </div>
                    {workshop && (
                      <div className="mastery-badge" data-testid={`mastery-${b.kind}`}>
                        M{masteryRank} · +{masteryBonusPct}% Output · {b.masteryXp}/
                        {MAX_WORKSHOP_MASTERY_XP} XP
                        {b.idleTurns > WORKSHOP_IDLE_GRACE_TURNS && b.masteryXp > 0
                          ? " · (Decaying)"
                          : b.idleTurns > 0 && b.idleTurns <= WORKSHOP_IDLE_GRACE_TURNS
                            ? ` · (Idle ${b.idleTurns}/${WORKSHOP_IDLE_GRACE_TURNS}t)`
                            : ""}
                      </div>
                    )}
                    {nextSpec ? (
                      <>
                        {!faithCheck.allowed && faithCheck.reason && (
                          <div className="building-meta" style={{ color: "#ff9c94" }}>
                            {faithCheck.reason}
                          </div>
                        )}
                        <button
                          type="button"
                          className="hud-btn-secondary"
                          data-testid={`upgrade-building-${b.kind}`}
                          disabled={upgradeDisabledReasons.length > 0}
                          title={
                            upgradeDisabledReasons.length > 0
                              ? upgradeDisabledReasons.join(" · ")
                              : undefined
                          }
                          onClick={() => onUpgradeBuilding(b.kind)}
                        >
                          Upgrade: {nextSpec.label} ({formatCost(nextSpec.cost)})
                        </button>
                      </>
                    ) : (
                      <div className="hud-muted">Max Tier</div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="settlement-section">
          <div className="hud-section-label">Construct New Building</div>
          <div className="building-grid">
            {buildableKinds.map((kind) => {
              const chain = BUILDING_SPECS[kind];
              const spec = chain.tiers[0]!;
              const affordable = canAfford(treasury, spec.cost);
              const slotsFull = settlement.buildings.length >= capacity.maxSlots;
              const faithCheck: FaithBuildingCheckResult = faction
                ? canBuildFaithBuilding(faction.religion, kind, 1)
                : { allowed: true };
              const disabledReasons: string[] = [];
              if (!faithCheck.allowed) {
                disabledReasons.push(faithCheck.reason ?? "Restricted by faith path");
              }
              if (hasActiveBuild) {
                disabledReasons.push("Construction already in progress");
              }
              if (slotsFull) {
                disabledReasons.push("No free building slots");
              }
              if (!affordable) {
                disabledReasons.push("Insufficient resources");
              }
              return (
                <div key={kind} className="building-card">
                  <div className="building-name">{spec.label}</div>
                  <div className="building-meta">
                    {chain.category} · {formatCost(spec.cost)} · {spec.buildTurns}t
                  </div>
                  {!faithCheck.allowed && faithCheck.reason && (
                    <div className="building-meta" style={{ color: "#ff9c94" }}>
                      {faithCheck.reason}
                    </div>
                  )}
                  <button
                    type="button"
                    className="hud-btn-secondary"
                    data-testid={`build-${kind}`}
                    disabled={disabledReasons.length > 0}
                    title={disabledReasons.length > 0 ? disabledReasons.join(" · ") : undefined}
                    onClick={() => onBuild(kind)}
                  >
                    Build
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
