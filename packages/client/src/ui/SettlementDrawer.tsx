import { Fragment, useEffect, useRef } from "react";
import { Tooltip } from "./Tooltip";
import { onBackdropClose, trapTabFocus } from "./modalShared";
import { describeBuildingTier, garrisonStrength } from "./summaries";
import { CostList } from "./CostList";
import { HoldUpgradeCard } from "./HoldUpgradeCard";
import { RecruitLordPanel } from "./RecruitLordPanel";
import { SettlementTabs } from "./SettlementTabs";
import {
  BUILDING_KINDS,
  BUILDING_SPECS,
  canAfford,
  computeEffectiveBuildTurns,
  computeEffectiveBuildingCost,
  computeEffectiveFeastCooldown,
  computeEffectiveFeastRewards,
  computeEffectiveFreeThrallsRenown,
  computeEffectiveThrallSaleSilver,
  computeFactionWorkshopIdleGraceBonus,
  computeFactionWorkshopOutputBonusPct,
  computeFeastCost,
  getMaxHallTier,
  canBuildFaithBuilding,
  computeSettlementCapacity,
  countPendingBuilds,
  getBuildingTrack,
  hasTrackStartedThisTurn,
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
  type LordArchetype,
  type RationingPolicy,
  type Season,
  type Settlement,
  type SiegeState,
  type Warband
} from "@raventide/engine";
import { formatStarvationCountdown } from "./turnReportLines";
import { BUILDING_FLAVOUR, BuildingTile, ChainArrow } from "./BuildingTile";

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
  readonly nearbyArmies?: readonly Warband[] | undefined;
  readonly constructionMessage?: { readonly kind: "ok" | "err" | ""; readonly message: string };
  readonly onBuild: (kind: BuildingKind) => void;
  readonly onUpgradeBuilding: (kind: BuildingKind) => void;
  readonly onUpgradeHall: () => void;
  readonly onCancelConstruction: (buildingKind: BuildingKind | undefined) => void;
  readonly onRecruitLord: (archetype: LordArchetype) => void;
  readonly onOpenArmyRecruit?: ((warbandId: string) => void) | undefined;
  readonly onHoldFeast: () => void;
  readonly onSellThrall: () => void;
  readonly onFreeThrall: (count?: number) => void;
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
  nearbyArmies = [],
  constructionMessage,
  onBuild,
  onUpgradeBuilding,
  onUpgradeHall,
  onCancelConstruction,
  onRecruitLord,
  onOpenArmyRecruit,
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

  const palisade = settlement.buildings.find((b) => b.kind === "PALISADE");
  const hallDisabledReasons: string[] = [];
  if (nextHallSpec) {
    const civilBusy = trackBusyReason("CIVIL");
    if (civilBusy) hallDisabledReasons.push(civilBusy);
    if (hallUpgradeInProgress) hallDisabledReasons.push("Already under construction");
    const effectiveHallCost = computeEffectiveBuildingCost(nextHallSpec.upgradeCost, faction);
    if (!canAfford(treasury, effectiveHallCost)) hallDisabledReasons.push("Insufficient resources");
  }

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
    <div
      className="settlement-overlay"
      data-testid="settlement-drawer"
      onClick={onBackdropClose(onClose)}
    >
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

        <SettlementTabs
          panels={{
            overview: (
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
            ),
            build: (
              <>
                <div className="settlement-section">
                  <div className="hud-section-label">Central Hold Chain</div>
                  <HoldUpgradeCard
                    settlement={settlement}
                    treasury={treasury}
                    faction={faction}
                    disabledReasons={hallDisabledReasons}
                    onUpgrade={onUpgradeHall}
                  />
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
                const workshopExtraPct = faction ? computeFactionWorkshopOutputBonusPct(faction) : 0;
                const masteryBonusPct = workshop
                  ? computeWorkshopMasteryBonusPct(b.masteryXp) + workshopExtraPct
                  : 0;
                const idleGraceTurns =
                  WORKSHOP_IDLE_GRACE_TURNS +
                  (faction ? computeFactionWorkshopIdleGraceBonus(faction) : 0);
                const scholarCount = b.kind === "RUNESTONE" || b.kind === "CHURCH" ? b.tier : 0;
                const nextCost = nextSpec ? computeEffectiveBuildingCost(nextSpec.cost, faction) : null;
                const faithCheck: FaithBuildingCheckResult =
                  nextSpec && faction
                    ? canBuildFaithBuilding(faction.religion, b.kind, nextSpec.tier)
                    : { allowed: true };
                const upgradeDisabledReasons: string[] = [];
                if (nextSpec && nextCost) {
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
                  if (!canAfford(treasury, nextCost)) {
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
                        {b.idleTurns > idleGraceTurns && b.masteryXp > 0
                          ? " · (Decaying)"
                          : b.idleTurns > 0 && b.idleTurns <= idleGraceTurns
                            ? ` · (Idle ${b.idleTurns}/${idleGraceTurns}t)`
                            : ""}
                      </div>
                    )}
                    {nextSpec && nextCost ? (
                      <>
                        {!faithCheck.allowed && faithCheck.reason && (
                          <div className="building-meta" style={{ color: "#ff9c94" }}>
                            {faithCheck.reason}
                          </div>
                        )}
                        <CostList cost={nextCost} have={treasury} />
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
                          Upgrade: {nextSpec.label}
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
                    const effectiveSpecCost = computeEffectiveBuildingCost(spec.cost, faction);
                    const effectiveBuildTurns = computeEffectiveBuildTurns(spec.buildTurns, faction);
                    const affordable = canAfford(treasury, effectiveSpecCost);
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
                                    <span>Build time {computeEffectiveBuildTurns(tierSpec.buildTurns, faction)} turns</span>
                                    {index === 0 && disabledReasons.length > 0 && (
                                      <span className="building-requirement">{disabledReasons[0]}</span>
                                    )}
                                  </>
                                }
                              >
                                <div className="building-tile-trigger" tabIndex={0}>
                                  <BuildingTile
                                    kind={kind}
                                    label={tierSpec.label}
                                    tier={tierSpec.tier}
                                    cost={computeEffectiveBuildingCost(tierSpec.cost, faction)}
                                    have={treasury}
                                    locked={index > 0 || !faithCheck.allowed}
                                    unavailable={index === 0 && faithCheck.allowed && disabledReasons.length > 0}
                                    yieldSummary={index === 0 ? describeBuildingTier(tierSpec)[0] : undefined}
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
                          {chain.category} · {effectiveBuildTurns}t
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
              </>
            ),
            recruit: (
              <RecruitLordPanel
                key={settlement.id}
                settlement={settlement}
                treasury={treasury}
                nearbyArmies={nearbyArmies}
                besieged={activeSiege !== null}
                onSelectArchetype={onRecruitLord}
                onOpenArmyRecruit={onOpenArmyRecruit}
              />
            ),
            population: (
        <div className="settlement-section" data-testid="hold-section">
          <div className="hud-section-label">Hold</div>
          <div className="building-meta" data-testid="hold-thralls">Thralls: {settlement.thralls}</div>
          <div className="hud-chip-row">
            <button
              type="button"
              className="hud-btn-secondary"
              data-testid="sell-thrall-btn"
              disabled={settlement.thralls < 1 || faction?.religion.faithPath === "CHRISTIAN"}
              title={
                faction?.religion.faithPath === "CHRISTIAN"
                  ? "Christian doctrine forbids selling thralls"
                  : undefined
              }
              onClick={onSellThrall}
            >
              Sell 1 thrall for {computeEffectiveThrallSaleSilver(faction)} Silver
            </button>
            <button
              type="button"
              className="hud-btn-secondary"
              data-testid="free-thrall-btn"
              disabled={settlement.thralls < 1}
              onClick={() => onFreeThrall(1)}
            >
              Free 1 thrall for {computeEffectiveFreeThrallsRenown(1, faction)} renown
            </button>
            {settlement.thralls >= 4 && (
              <button
                type="button"
                className="hud-btn-secondary"
                data-testid="free-thralls-4-btn"
                onClick={() => onFreeThrall(4)}
              >
                Free 4 thralls for {computeEffectiveFreeThrallsRenown(4, faction)} renown
              </button>
            )}
          </div>
          {settlement.kind === undefined && (() => {
            const feastCost = computeFeastCost(settlement.karls, faction);
            const feastCooldown = computeEffectiveFeastCooldown(faction);
            const feastRewards = computeEffectiveFeastRewards(faction);
            const feastReasons: string[] = [];
            if (
              settlement.lastFeastTurn > 0 &&
              currentTurn - settlement.lastFeastTurn < feastCooldown
            ) {
              feastReasons.push(
                `Feasted recently; wait ${feastCooldown - (currentTurn - settlement.lastFeastTurn)} more turns`
              );
            }
            if (settlement.food < feastCost.food) feastReasons.push("Insufficient food");
            if (!canAfford(treasury, { timber: 0, iron: 0, stone: 0, silver: feastCost.silver })) {
              feastReasons.push("Insufficient Silver");
            }
            return (
              <>
                <div className="building-meta" data-testid="feast-cost">
                  Feast:{" "}
                  <CostList
                    cost={{ food: feastCost.food, silver: feastCost.silver }}
                    have={{ food: settlement.food, silver: treasury.silver }}
                  />{" "}
                  · +{feastRewards.renown} renown · +{feastRewards.cohesionGain} cohesion · once every{" "}
                  {feastCooldown} turns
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
            ),
            defense: (
              <div className="settlement-section" data-testid="defense-section">
                <div className="hud-section-label">Defense</div>
                <div className="building-meta">Fortification bonus +{effectiveDefenseBonusPct}%</div>
                <div className="building-meta">
                  Garrison {garrisonStrength(settlement)} / {capacity.garrisonCap}
                </div>
                <div className="building-meta">
                  {palisade ? `${BUILDING_SPECS.PALISADE.tiers[palisade.tier - 1]!.label} (tier ${palisade.tier})` : "No wall built"}
                </div>
              </div>
            )
          }}
        />
      </div>
    </div>
  );
}
