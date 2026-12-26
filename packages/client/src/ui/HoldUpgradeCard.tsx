import {
  computeEffectiveBuildTurns,
  computeEffectiveBuildingCost,
  computeSettlementCapacity,
  computeSettlementYield,
  getMaxHallTier,
  HALL_TIER_SPECS,
  type FactionState,
  type FactionTreasury,
  type HallTier,
  type Settlement
} from "@raventide/engine";
import { TierPips, ChainArrow } from "./BuildingTile";
import { HallSymbol } from "./buildingSymbols";
import { CostList } from "./CostList";

export function describeHallUnlocks(settlement: Settlement, faction: FactionState | undefined): string[] {
  if (settlement.hallTier >= getMaxHallTier(settlement)) return [];
  const upgraded = { ...settlement, hallTier: (settlement.hallTier + 1) as HallTier };
  const now = computeSettlementCapacity(settlement, faction);
  const next = computeSettlementCapacity(upgraded, faction);
  const renownNow = computeSettlementYield(settlement, "Spring", null, faction).renown;
  const renownNext = computeSettlementYield(upgraded, "Spring", null, faction).renown;
  const lines: string[] = [];
  const add = (label: string, from: number, to: number, unit = ""): void => {
    if (to !== from) lines.push(`${label} ${from}${unit} → ${to}${unit}`);
  };
  add("Building slots", now.maxSlots, next.maxSlots);
  add("Population cap", now.popCap, next.popCap);
  add("Garrison cap", now.garrisonCap, next.garrisonCap);
  add("Granary cap", now.granaryCap, next.granaryCap);
  add("Defense", now.defenseBonusPct, next.defenseBonusPct, "%");
  add("Renown per season", renownNow, renownNext);
  return lines;
}

interface HoldUpgradeCardProps {
  readonly settlement: Settlement;
  readonly treasury: FactionTreasury;
  readonly faction?: FactionState | undefined;
  readonly disabledReasons: readonly string[];
  readonly onUpgrade: () => void;
}

export function HoldUpgradeCard({ settlement, treasury, faction, disabledReasons, onUpgrade }: HoldUpgradeCardProps) {
  const maxTier = getMaxHallTier(settlement);
  const current = HALL_TIER_SPECS[settlement.hallTier];
  const next = settlement.hallTier < maxTier ? HALL_TIER_SPECS[(settlement.hallTier + 1) as HallTier] : null;
  const tiers = Object.values(HALL_TIER_SPECS).filter((spec) => spec.tier <= maxTier);
  return (
    <div className="building-card hold-upgrade-card" data-testid="hold-upgrade-card">
      <ol className="chain-row hall-chain" aria-label="Hold tiers">
        {tiers.map((spec, index) => (
          <li key={spec.tier} className="hall-chain-item" aria-current={spec.tier === current.tier ? "step" : undefined}>
            {index > 0 && <ChainArrow />}
            <div className={`building-tile${spec.tier > current.tier + 1 ? " is-locked" : ""}`}>
              <div className="building-tile-frame">
                <HallSymbol tier={spec.tier} />
                <TierPips tier={spec.tier} />
              </div>
              <div className="building-name">{spec.label}</div>
            </div>
          </li>
        ))}
      </ol>
      {next === null ? (
        <div className="hud-muted">{current.label}: maximum settlement rank achieved</div>
      ) : (
        <>
          <div className="building-name">
            Upgrade to {next.label} (tier {next.tier})
          </div>
          <div className="building-meta">
            Build time {computeEffectiveBuildTurns(next.buildTurns, faction)} turns · Civil track
          </div>
          <CostList cost={computeEffectiveBuildingCost(next.upgradeCost, faction)} have={treasury} />
          <div className="building-meta">
            <strong>Unlocks:</strong>
            <ul className="hall-unlocks" data-testid="hall-unlocks">
              {describeHallUnlocks(settlement, faction).map((line) => (
                <li key={line}>{line}</li>
              ))}
              <li>No new building or unit types; extra slots let you build more of them</li>
            </ul>
          </div>
          {disabledReasons.length > 0 && <div className="building-requirement">{disabledReasons.join(" · ")}</div>}
          <button
            type="button"
            className="hud-btn-secondary"
            data-testid="upgrade-hall-btn"
            disabled={disabledReasons.length > 0}
            title={disabledReasons.length > 0 ? disabledReasons.join(" · ") : undefined}
            onClick={onUpgrade}
          >
            Upgrade Hold
          </button>
        </>
      )}
    </div>
  );
}
