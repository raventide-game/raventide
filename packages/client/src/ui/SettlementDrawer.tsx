import { describeRecruitGear } from "./recruitGear";
import { Fragment, useEffect, useRef } from "react";
import { Tooltip } from "./Tooltip";
import { trapTabFocus } from "./modalShared";
import { buildRegimentTypeSummary, describeBuildingTier, formatCost } from "./summaries";
import {
  BUILDING_KINDS,
  BUILDING_SPECS,
  canAfford,
  computeFeastCost,
  FEAST_CONSTANTS,
  getMaxHallTier,
  getRecruitmentLock,
  THRALL_CONSTANTS,
  canBuildFaithBuilding,
  computeSettlementCapacity,
  countPendingBuilds,
  getBuildingTrack,
  hasTrackStartedThisTurn,
  RECRUITABLE_REGIMENT_KINDS,
  REGIMENT_RECRUIT_SPECS,
  REGIMENT_SPECS,
  computeMonthlySettlementYield,
  computeSettlementYield,
  seasonalShare,
  computeSiegeFoodDrain,
  computeSiegeStarvationTurns,
  computeSiegeSurvivalTurns,
  computeWorkshopMasteryBonusPct,
  computeWorkshopMasteryRank,
  CONVERSION_UNREST_COHESION_PENALTY,
  GATE_SABOTAGE_FORT_PENALTY_PCT,
  getSiegeYieldModifier,
  HALL_TIER_SPECS,
  isWorkshopBuilding,
  MAX_WORKSHOP_MASTERY_XP,
  MOVE_COST_SCALE,
  RATIONING_POLICIES,
  RATIONING_SPECS,
  WORKSHOP_IDLE_GRACE_TURNS,
  type ActiveConstruction,
  type BuildingKind,
  type ConstructionTrack,
  type DiplomaticRelation,
  type FactionState,
  type FactionTreasury,
  type FaithBuildingCheckResult,
  type HallTier,
  type RationingPolicy,
  type RecruitableRegimentKind,
  type ResourceBundle,
  type Season,
  type Settlement,
  type SiegeState
} from "@raventide/engine";
import { formatStarvationCountdown } from "./turnReportLines";
import { BUILDING_FLAVOUR, BuildingTile, ChainArrow } from "./BuildingTile";

function regimentTypeTip(kind: RecruitableRegimentKind) {
  const detail = buildRegimentTypeSummary(kind);
  const cost = formatCost({
    timber: 0,
    iron: detail.iron,
    stone: 0,
    silver: detail.silver
  });
  return (
    <>
      <span className="band-tip-meaning">{detail.label}</span>
      <span>
        Base MP {(detail.baseMp / MOVE_COST_SCALE).toFixed(1)} · Max {detail.maxCount} · Vision{" "}
        {detail.visionBonus >= 0 ? `+${detail.visionBonus}` : detail.visionBonus}
      </span>
      <span>
        Cost {detail.karls} Karls · {detail.food} Food · {cost}
      </span>
      <span>
        Build time {detail.turns} turns at {detail.building}
      </span>
    </>
  );
}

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
  readonly onCancelConstruction: (buildingKind: BuildingKind | undefined) => void;
  readonly onRecruit: (regimentType: RecruitableRegimentKind) => void;
  readonly onCancelRecruitment: (regimentType: RecruitableRegimentKind) => void;
  readonly onHoldFeast: () => void;
  readonly onSellThrall: () => void;
  readonly onFreeThrall: () => void;
  readonly onSetRations?: ((policy: RationingPolicy) => void) | undefined;
  readonly onSallyOut?: (() => void) | undefined;
  readonly onClose: () => void;
}

function formatSigned(val: number): string {
  return val >= 0 ? `+${val}` : `${val}`;
}

const CONSTRUCTION_TRACKS: readonly ConstructionTrack[] = ["CIVIL", "MILITARY"];
const TRACK_LABEL: Record<ConstructionTrack, string> = { CIVIL: "Civil", MILITARY: "Military" };
export const SETTLEMENT_KIND_LABEL: Record<NonNullable<Settlement["kind"]>, string> = {
  VILLAGE: "Captured village",
  FOUNDED: "Founded"
};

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
  onRecruit,
  onCancelRecruitment,
  onHoldFeast,
  onSellThrall,
  onFreeThrall,
  onSetRations,
  onSallyOut,
  onClose
}: SettlementDrawerProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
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
        onClose();
      }
      trapTabFocus(ev, dialogRef.current);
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
    settlement.hallTier < getMaxHallTier(settlement)
      ? HALL_TIER_SPECS[(settlement.hallTier + 1) as HallTier]
      : null;
  const constructionsOnTrack = (track: ConstructionTrack): readonly ActiveConstruction[] =>
    settlement.constructions.filter((c) => getBuildingTrack(c.buildingKind) === track);
  const trackBusyReason = (track: ConstructionTrack): string | null =>
    hasTrackStartedThisTurn(settlement, track, currentTurn)
      ? `${TRACK_LABEL[track]} track already used this turn`
      : null;
  const trackStatus = (track: ConstructionTrack): string => {
    const builds = constructionsOnTrack(track);
    if (hasTrackStartedThisTurn(settlement, track, currentTurn)) return "slot used this turn";
    return builds.length === 0 ? "free" : `${builds.length} in progress`;
  };
  const hallUpgradeInProgress = settlement.constructions.some((c) => c.action === "UPGRADE_HALL");
  const describeBuild = (active: ActiveConstruction): string => {
    if (active.action === "UPGRADE_HALL") {
      return HALL_TIER_SPECS[active.targetTier as HallTier].label;
    }
    if (active.buildingKind) {
      return BUILDING_SPECS[active.buildingKind].tiers[active.targetTier - 1]?.label ?? active.buildingKind;
    }
    return "Construction";
  };
  const cancelRefundLabel = (active: ActiveConstruction): string =>
    active.startedTurn === currentTurn ? "Full Refund" : "50% Refund";

  const builtKinds = new Set(settlement.buildings.map((b) => b.kind));
  const buildableKinds = BUILDING_KINDS.filter(
    (k) => !builtKinds.has(k) && (!BUILDING_SPECS[k].requiresHarbor || settlement.hasHarbor)
  );

  const totalPop = settlement.karls + settlement.thralls + settlement.refugees;
  const isGateSabotaged = settlement.gateSabotagedUntilTurn > currentTurn;
  const effectiveDefenseBonusPct = isGateSabotaged
    ? Math.max(0, capacity.defenseBonusPct - GATE_SABOTAGE_FORT_PENALTY_PCT)
    : capacity.defenseBonusPct;

  return (
    <div className="settlement-overlay" data-testid="settlement-drawer">
      <div
        className="settlement-modal"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settlement-drawer-title"
        tabIndex={-1}
      >
        <div className="settlement-header">
          <div>
            <div
              className="hud-title"
              id="settlement-drawer-title"
              data-testid="settlement-drawer-title"
            >
              {settlement.name}
            </div>
            <div className="hud-subtitle">
              {settlement.kind !== undefined && `${SETTLEMENT_KIND_LABEL[settlement.kind]} · `}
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
              +{yieldInfo.timber} timber · +{yieldInfo.iron} iron · +{yieldInfo.stone} stone · +{yieldInfo.silver} silver
            </div>
          </div>
        </div>

        {activeSiege && (
          <div className="siege-banner" data-testid="settlement-siege-banner">
            <div className="hud-section-label">
              Under Siege (Turn {activeSiege.turnsUnderSiege}) ·{" "}
              {activeSiege.coastalBlockaded ? "Coastal Blockaded" : "Harbor Smuggling Active"} ·{" "}
              {settlement.food <= 0 ? (
                formatStarvationCountdown(
                  computeSiegeStarvationTurns(settlement, activeSiege.rationing, season, monthInSeason)
                )
              ) : (
                <>
                  Est.{" "}
                  {computeSiegeSurvivalTurns(
                    settlement,
                    activeSiege.rationing,
                    activeSiege.coastalBlockaded,
                    season,
                    monthInSeason,
                    faction
                  )}{" "}
                  turn(s) of provisions left
                </>
              )}{" "}
              (-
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

        {CONSTRUCTION_TRACKS.flatMap((track) =>
          constructionsOnTrack(track).map((active) => (
            <div
              key={`${track}-${active.buildingKind ?? "HALL"}`}
              className="construction-banner"
              data-testid={track === "CIVIL" ? "active-construction-banner" : "active-military-banner"}
            >
              <div>
                <strong>{TRACK_LABEL[track]} track:</strong> {describeBuild(active)} (
                {active.turnsRemaining} turn(s) remaining)
              </div>
              <button
                type="button"
                className="cam-btn"
                data-testid={track === "CIVIL" ? "cancel-construction-btn" : "cancel-military-btn"}
                onClick={() => onCancelConstruction(active.buildingKind)}
              >
                Cancel ({cancelRefundLabel(active)})
              </button>
            </div>
          ))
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
                disabled={
                  trackBusyReason("CIVIL") !== null ||
                  hallUpgradeInProgress ||
                  !canAfford(treasury, nextHallSpec.upgradeCost)
                }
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
                  const trackBusy = trackBusyReason(getBuildingTrack(b.kind));
                  if (trackBusy) {
                    upgradeDisabledReasons.push(trackBusy);
                  }
                  if (settlement.constructions.some((c) => c.buildingKind === b.kind)) {
                    upgradeDisabledReasons.push("Already under construction");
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
          {CONSTRUCTION_TRACKS.map((track) => {
            const trackKinds = buildableKinds.filter((k) => getBuildingTrack(k) === track);
            const busy = trackBusyReason(track);
            return (
              <div key={track} data-testid={`track-section-${track}`}>
                <div className="building-meta" data-testid={`track-status-${track}`}>
                  {TRACK_LABEL[track]} track: {trackStatus(track)}
                </div>
                <div className="building-grid">
                  {trackKinds.map((kind) => {
                    const chain = BUILDING_SPECS[kind];
                    const spec = chain.tiers[0]!;
                    const affordable = canAfford(treasury, spec.cost);
                    const slotsFull =
                      settlement.buildings.length + countPendingBuilds(settlement) >= capacity.maxSlots;
                    const faithCheck: FaithBuildingCheckResult = faction
                      ? canBuildFaithBuilding(faction.religion, kind, 1)
                      : { allowed: true };
                    const disabledReasons: string[] = [];
                    if (!faithCheck.allowed) {
                      disabledReasons.push(faithCheck.reason ?? "Restricted by faith path");
                    }
                    if (busy) {
                      disabledReasons.push(busy);
                    }
                    if (settlement.constructions.some((c) => c.buildingKind === kind)) {
                      disabledReasons.push("Already under construction");
                    }
                    if (slotsFull) {
                      disabledReasons.push("No free building slots");
                    }
                    if (!affordable) {
                      disabledReasons.push("Insufficient resources");
                    }
                    return (
                      <div key={kind} className="building-card">
                        <div className="chain-row">
                          {chain.tiers.map((tierSpec, index) => (
                            <Fragment key={tierSpec.tier}>
                              {index > 0 && <ChainArrow />}
                              <Tooltip
                                content={
                                  <>
                                    <span className="band-tip-title">{tierSpec.label}</span>
                                    <span className="band-tip-meaning">
                                      {chain.category} · {TRACK_LABEL[track]} track
                                    </span>
                                    <span className="band-tip-meaning">{BUILDING_FLAVOUR[kind]}</span>
                                    {describeBuildingTier(tierSpec).map((line) => (
                                      <span key={line}>{line}</span>
                                    ))}
                                    <span>Build time {tierSpec.buildTurns} turns</span>
                                    {index === 0 && disabledReasons.length > 0 && (
                                      <span className="building-requirement">{disabledReasons[0]}</span>
                                    )}
                                  </>
                                }
                              >
                                <div className="building-tile-trigger">
                                  <BuildingTile
                                    kind={kind}
                                    label={tierSpec.label}
                                    tier={tierSpec.tier}
                                    cost={tierSpec.cost}
                                    locked={index > 0 || !faithCheck.allowed}
                                    unavailable={index === 0 && faithCheck.allowed && disabledReasons.length > 0}
                                    requirement={
                                      index > 0
                                        ? `Upgrade from ${chain.tiers[index - 1]!.label}`
                                        : !faithCheck.allowed
                                          ? faithCheck.reason
                                          : disabledReasons[0]
                                    }
                                  />
                                </div>
                              </Tooltip>
                            </Fragment>
                          ))}
                        </div>
                        <div className="building-meta">
                          {chain.category} · {spec.buildTurns}t
                        </div>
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
            );
          })}
        </div>

        <div className="settlement-section" data-testid="hold-section">
          <div className="hud-section-label">Hold</div>
          <div className="building-meta" data-testid="hold-thralls">Thralls: {settlement.thralls}</div>
          <div className="hud-chip-row">
            <button
              type="button"
              className="hud-btn-secondary"
              data-testid="sell-thrall-btn"
              disabled={settlement.thralls < 1}
              onClick={onSellThrall}
            >
              Sell 1 thrall for {THRALL_CONSTANTS.saleSilver} Silver
            </button>
            <button
              type="button"
              className="hud-btn-secondary"
              data-testid="free-thrall-btn"
              disabled={settlement.thralls < 1}
              onClick={onFreeThrall}
            >
              Free 1 thrall for {THRALL_CONSTANTS.freeRenown} renown
            </button>
          </div>
          {settlement.kind === undefined && (() => {
            const feastCost = computeFeastCost(settlement.karls);
            const feastReasons: string[] = [];
            if (
              settlement.lastFeastTurn > 0 &&
              currentTurn - settlement.lastFeastTurn < FEAST_CONSTANTS.cooldownTurns
            ) {
              feastReasons.push(
                `Feasted recently; wait ${FEAST_CONSTANTS.cooldownTurns - (currentTurn - settlement.lastFeastTurn)} more turns`
              );
            }
            if (settlement.food < feastCost.food) feastReasons.push("Insufficient food");
            if (!canAfford(treasury, { timber: 0, iron: 0, stone: 0, silver: feastCost.silver })) {
              feastReasons.push("Insufficient Silver");
            }
            return (
              <>
                <div className="building-meta" data-testid="feast-cost">
                  Feast: {feastCost.food} Food, {feastCost.silver} Silver · +{FEAST_CONSTANTS.renown} renown · +
                  {FEAST_CONSTANTS.cohesionGain} cohesion · once every {FEAST_CONSTANTS.cooldownTurns} turns
                </div>
                <button
                  type="button"
                  className="hud-btn-secondary"
                  data-testid="hold-feast-btn"
                  disabled={feastReasons.length > 0}
                  title={feastReasons.length > 0 ? feastReasons.join(" · ") : undefined}
                  onClick={onHoldFeast}
                >
                  Hold a feast
                </button>
              </>
            );
          })()}
        </div>

        <div className="settlement-section" data-testid="recruitment-section">
          <div className="hud-section-label">Recruit Regiments</div>
          <div className="building-grid">
            {RECRUITABLE_REGIMENT_KINDS.map((kind) => {
              const spec = REGIMENT_RECRUIT_SPECS[kind];
              const buildingLabel =
                BUILDING_SPECS[spec.buildingKind].tiers[spec.buildingMinTier - 1]!.label;
              const lock = getRecruitmentLock(settlement, kind);
              const buildingTraining = settlement.recruitments.some(
                (r) => r.buildingKind === spec.buildingKind
              );
              const cost: ResourceBundle = {
                timber: 0,
                iron: spec.iron,
                stone: 0,
                silver: spec.silver
              };
              const disabledReasons: string[] = [];
              if (lock !== null) {
                disabledReasons.push(`Requires ${lock}`);
              }
              if (buildingTraining) {
                disabledReasons.push("Building already training a regiment");
              }
              if (settlement.karls < spec.karls) {
                disabledReasons.push("Insufficient Karls");
              }
              if (settlement.food < spec.food) {
                disabledReasons.push("Insufficient food");
              }
              if (!canAfford(treasury, cost)) {
                disabledReasons.push("Insufficient resources");
              }
              return (
                <div key={kind} className="building-card" data-testid={`recruit-card-${kind}`}>
                  <Tooltip content={regimentTypeTip(kind)}>
                    <div className="building-name">{REGIMENT_SPECS[kind].label}</div>
                  </Tooltip>
                  <div className="building-meta">
                    {buildingLabel} · {spec.karls} Karls · {spec.food} Food · {formatCost(cost)} ·{" "}
                    {spec.turns}t
                  </div>
                  <div className="building-meta" data-testid={`recruit-gear-${kind}`}>
                    {describeRecruitGear(settlement, faction, kind).text}
                  </div>
                  {lock !== null && (
                    <div className="building-requirement" data-testid={`recruit-locked-${kind}`}>
                      Requires {lock}
                    </div>
                  )}
                  <button
                    type="button"
                    className="hud-btn-secondary"
                    data-testid={`recruit-${kind}`}
                    disabled={disabledReasons.length > 0}
                    title={disabledReasons.length > 0 ? disabledReasons.join(" · ") : undefined}
                    onClick={() => onRecruit(kind)}
                  >
                    Recruit
                  </button>
                </div>
              );
            })}
          </div>
          {settlement.recruitments.map((order) => (
            <div
              key={order.regimentKind}
              className="construction-banner"
              data-testid={`recruitment-banner-${order.regimentKind}`}
            >
              <div>
                <strong>Training:</strong> {REGIMENT_SPECS[order.regimentKind].label} (
                {order.turnsRemaining} turn(s) remaining)
              </div>
              <button
                type="button"
                className="cam-btn"
                data-testid={`cancel-recruit-${order.regimentKind}`}
                onClick={() => onCancelRecruitment(order.regimentKind)}
              >
                Cancel ({order.startedTurn === currentTurn ? "Full Refund" : "50% Refund"})
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
