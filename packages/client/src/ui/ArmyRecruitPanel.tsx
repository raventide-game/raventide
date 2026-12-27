import { useState } from "react";
import {
  canAfford,
  computeArmyRecruitCost,
  computeFactionRecruitCostDiscountPct,
  computeFactionRecruitStartXp,
  computeLordRecruitQuarterTurnBonus,
  computeLordRecruitSilverDiscountPct,
  getRecruitmentLock,
  getWarbandRecruitQuarterTurnsPerTurn,
  getWarbandStance,
  MAX_RECRUIT_BATCH,
  MAX_RECRUIT_QUEUE,
  MAX_REGIMENTS_PER_WARBAND,
  QUARTER_TURNS_PER_TURN,
  RECRUITABLE_REGIMENT_KINDS,
  REGIMENT_FAMILIES,
  REGIMENT_FAMILY_LABELS,
  REGIMENT_RECRUIT_SPECS,
  REGIMENT_SPECS,
  WARBAND_STANCE_SPECS,
  type FactionState,
  type FactionTreasury,
  type RecruitableRegimentKind,
  type RegimentFamily,
  type Settlement,
  type Warband
} from "@raventide/engine";
import { UnitGlyph } from "./battleIcons";
import { CostList } from "./CostList";
import { describeRecruitGear } from "./recruitGear";
import { Tooltip } from "./Tooltip";
import { UnitStatsTip } from "./UnitStatsTip";

const QUANTITIES = Array.from({ length: MAX_RECRUIT_BATCH }, (_, i) => i + 1);
const QUICK_SCOUT_COUNTS = [1, 3] as const;
const TIER_ROMAN: Readonly<Record<1 | 2 | 3, string>> = { 1: "I", 2: "II", 3: "III" };

export interface ArmyRecruitPanelProps {
  readonly warband: Warband;
  readonly supplyingSettlements: readonly Settlement[];
  readonly treasury: FactionTreasury;
  readonly faction?: FactionState | undefined;
  readonly isBesieging?: boolean | undefined;
  readonly canSwitchToEncamp?: boolean | undefined;
  readonly busy?: boolean | undefined;
  readonly onSwitchToEncamp?: (() => void) | undefined;
  readonly onRecruit: (settlementId: string, regimentType: RecruitableRegimentKind, count: number) => void;
  readonly onClose: () => void;
}

function formatTurns(quarterTurns: number, ratePerTurn: number): string {
  const turns = quarterTurns / Math.max(1, ratePerTurn);
  const rounded = Math.round(turns * 100) / 100;
  return `${rounded}t`;
}

export function ArmyRecruitPanel({
  warband,
  supplyingSettlements,
  treasury,
  faction,
  isBesieging = false,
  canSwitchToEncamp = false,
  busy = false,
  onSwitchToEncamp,
  onRecruit,
  onClose
}: ArmyRecruitPanelProps) {
  const [selectedSettlementId, setSelectedSettlementId] = useState<string>(
    supplyingSettlements[0]?.id ?? ""
  );
  const [counts, setCounts] = useState<Partial<Record<RecruitableRegimentKind, number>>>({});
  const [familyFilter, setFamilyFilter] = useState<RegimentFamily | "ALL">("ALL");
  const [availableOnly, setAvailableOnly] = useState(false);

  const activeSettlement =
    supplyingSettlements.find((s) => s.id === selectedSettlementId) ??
    supplyingSettlements[0] ??
    null;

  const hasLord = warband.commander !== undefined;
  const stance = getWarbandStance(warband);
  const stanceSpec = WARBAND_STANCE_SPECS[stance];
  const existingQueue = warband.recruitments ?? [];
  const usedSlots = warband.regiments.length + existingQueue.length;
  const freeSlots = Math.max(0, MAX_REGIMENTS_PER_WARBAND - usedSlots);
  const qtRate = getWarbandRecruitQuarterTurnsPerTurn(warband, activeSettlement ?? undefined);
  const lordQtBonus = computeLordRecruitQuarterTurnBonus(warband.commander);
  const hallQtBonus =
    activeSettlement === null ? 0 : activeSettlement.hallTier >= 5 ? 2 : activeSettlement.hallTier >= 3 ? 1 : 0;
  const silverDiscountPct = computeLordRecruitSilverDiscountPct(warband.commander);
  const clanRecruitDiscount = faction
    ? computeFactionRecruitCostDiscountPct(faction)
    : { silverPct: 0, ironPct: 0 };
  const clanStartXp = faction ? computeFactionRecruitStartXp(faction) : 0;

  const rateParts: string[] = ["Base 1.0t"];
  if (lordQtBonus > 0) rateParts.push(`Lord +${(lordQtBonus / 4).toFixed(2)}t`);
  if (stanceSpec.bonusRecruitQuarterTurns > 0) {
    rateParts.push(`Encamp +${(stanceSpec.bonusRecruitQuarterTurns / 4).toFixed(2)}t`);
  }
  if (hallQtBonus > 0) rateParts.push(`Hall T${activeSettlement!.hallTier} +${(hallQtBonus / 4).toFixed(2)}t`);

  const blockersFor = (kind: RecruitableRegimentKind, count: number): string[] => {
    const reasons: string[] = [];
    if (!hasLord) reasons.push("Requires a Lord leading this army");
    if (warband.embarked) reasons.push("Disembark onto land to recruit");
    if (warband.expedition) reasons.push("Cannot recruit while on an expedition");
    if (isBesieging) reasons.push("Cannot recruit while maintaining a siege");
    if (!stanceSpec.canRecruit) reasons.push(`Cannot recruit in ${stanceSpec.label} stance`);
    if (!activeSettlement) {
      reasons.push("Move in or adjacent to a friendly unbesieged Hold");
      return reasons;
    }
    const lock = getRecruitmentLock(activeSettlement, kind);
    if (lock !== null) reasons.push(`Requires ${lock}`);
    if (usedSlots + count > MAX_REGIMENTS_PER_WARBAND) {
      reasons.push(`Army capacity full (${usedSlots}/${MAX_REGIMENTS_PER_WARBAND})`);
    }
    if (existingQueue.length + count > MAX_RECRUIT_QUEUE) {
      reasons.push("Recruit queue is full");
    }
    const unitCost = computeArmyRecruitCost(kind, warband.commander, faction);
    if (activeSettlement.karls < unitCost.karls * count) reasons.push("Insufficient Karls");
    if (activeSettlement.food < unitCost.food * count) reasons.push("Insufficient food");
    if (
      !canAfford(treasury, {
        timber: 0,
        iron: unitCost.iron * count,
        stone: 0,
        silver: unitCost.silver * count
      })
    ) {
      reasons.push("Insufficient treasury resources");
    }
    return reasons;
  };

  const costPropsFor = (kind: RecruitableRegimentKind, count: number) => {
    const unitCost = computeArmyRecruitCost(kind, warband.commander, faction);
    return {
      cost: {
        karls: unitCost.karls * count,
        food: unitCost.food * count,
        iron: unitCost.iron * count,
        silver: unitCost.silver * count
      },
      have: activeSettlement
        ? {
            karls: activeSettlement.karls,
            food: activeSettlement.food,
            iron: treasury.iron,
            silver: treasury.silver
          }
        : {
            iron: treasury.iron,
            silver: treasury.silver
          }
    };
  };

  const unitsByFamily = (family: RegimentFamily): readonly RecruitableRegimentKind[] =>
    RECRUITABLE_REGIMENT_KINDS.filter((k) => {
      if (REGIMENT_SPECS[k].family !== family) return false;
      if (!availableOnly) return true;
      return activeSettlement !== null && getRecruitmentLock(activeSettlement, k) === null;
    }).sort((a, b) => REGIMENT_SPECS[a].evolutionTier - REGIMENT_SPECS[b].evolutionTier);

  const visibleFamilies =
    familyFilter === "ALL" ? REGIMENT_FAMILIES : ([familyFilter] as const);

  return (
    <div className="army-recruit-drawer" data-testid="army-recruit-panel">
      <div className="army-recruit-header">
        <div className="army-recruit-title-wrap">
          <strong>Muster Units into {warband.name}</strong>
          <span className="army-recruit-sub">
            Slots {usedSlots}/{MAX_REGIMENTS_PER_WARBAND} · Rate {(qtRate / QUARTER_TURNS_PER_TURN).toFixed(2)}t/turn (
            {rateParts.join(" + ")})
            {silverDiscountPct > 0 ? ` · Lord -${silverDiscountPct}% silver` : ""}
            {clanRecruitDiscount.silverPct > 0 ? ` · Clan -${clanRecruitDiscount.silverPct}% silver` : ""}
            {clanRecruitDiscount.ironPct > 0 ? ` · Clan -${clanRecruitDiscount.ironPct}% iron` : ""}
            {clanStartXp > 0 ? ` · +${clanStartXp} starting XP` : ""}
            {activeSettlement
              ? ` · Supply: ${activeSettlement.name} (Karls ${activeSettlement.karls}, Food ${activeSettlement.food})`
              : ""}
          </span>
        </div>
        <div className="army-recruit-header-controls">
          {stance !== "ENCAMP" && canSwitchToEncamp && onSwitchToEncamp && (
            <button
              type="button"
              className="hud-btn-secondary army-quick-btn"
              data-testid="recruit-switch-encamp-btn"
              disabled={busy}
              onClick={onSwitchToEncamp}
            >
              Encamp (+0.25t/t)
            </button>
          )}
          {supplyingSettlements.length > 1 && (
            <select
              aria-label="Supplying hold"
              data-testid="supplying-settlement-select"
              value={activeSettlement?.id ?? ""}
              onChange={(e) => setSelectedSettlementId(e.target.value)}
            >
              {supplyingSettlements.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} (Hall T{s.hallTier})
                </option>
              ))}
            </select>
          )}
          <div className="recruit-actions">
            {QUICK_SCOUT_COUNTS.map((count) => {
              const reasons = blockersFor("SCOUTS", count);
              return (
                <button
                  key={count}
                  type="button"
                  className="hud-btn-secondary army-quick-btn"
                  data-testid={`hire-scouts-${count}`}
                  disabled={busy || reasons.length > 0 || !activeSettlement}
                  title={reasons.length > 0 ? reasons.join(" · ") : undefined}
                  onClick={() => activeSettlement && onRecruit(activeSettlement.id, "SCOUTS", count)}
                >
                  Scouts ×{count} <CostList {...costPropsFor("SCOUTS", count)} />
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className="cam-btn"
            data-testid="close-army-recruit-btn"
            onClick={onClose}
          >
            Hide
          </button>
        </div>
      </div>

      <div className="army-recruit-filters" role="group" aria-label="Filter unit families">
        <button
          type="button"
          className={`army-filter-chip${familyFilter === "ALL" ? " is-active" : ""}`}
          data-testid="recruit-filter-ALL"
          aria-pressed={familyFilter === "ALL"}
          onClick={() => setFamilyFilter("ALL")}
        >
          All
        </button>
        {REGIMENT_FAMILIES.map((family) => (
          <button
            key={family}
            type="button"
            className={`army-filter-chip${familyFilter === family ? " is-active" : ""}`}
            data-testid={`recruit-filter-${family}`}
            aria-pressed={familyFilter === family}
            onClick={() => setFamilyFilter(family)}
          >
            {REGIMENT_FAMILY_LABELS[family]}
          </button>
        ))}
        <label className="army-available-toggle">
          <input
            type="checkbox"
            data-testid="recruit-available-only"
            checked={availableOnly}
            onChange={(e) => setAvailableOnly(e.target.checked)}
          />
          Unlocked only
        </label>
      </div>

      {(!hasLord || !activeSettlement || !stanceSpec.canRecruit || isBesieging) && (
        <div className="army-recruit-notice" data-testid="army-recruit-blocker">
          {!hasLord
            ? "Appoint a Lord at a nearby Hold before recruiting troops into this warband."
            : isBesieging
              ? "Cannot recruit troops while maintaining a siege."
              : !stanceSpec.canRecruit
                ? `Cannot recruit in ${stanceSpec.label} stance. Switch to Standard March or Encamp.`
                : "March this army into or adjacent to a friendly unbesieged Hold to recruit units."}
        </div>
      )}

      <div className="army-recruit-families">
        {visibleFamilies.map((family) => {
          const kinds = unitsByFamily(family);
          if (kinds.length === 0) return null;
          return (
            <div key={family} className={`army-family-row family-${family.toLowerCase()}`}>
              <div className="army-family-label">{REGIMENT_FAMILY_LABELS[family]}</div>
              <div className="army-evolution-chain">
                {kinds.map((kind, idx) => {
                  const regSpec = REGIMENT_SPECS[kind];
                  const recSpec = REGIMENT_RECRUIT_SPECS[kind];
                  const prevTier = idx > 0 ? REGIMENT_SPECS[kinds[idx - 1]!].evolutionTier : 0;
                  const showArrow = idx > 0 && regSpec.evolutionTier > prevTier;
                  const lock = activeSettlement ? getRecruitmentLock(activeSettlement, kind) : null;
                  const maxAllowed = Math.min(MAX_RECRUIT_BATCH, Math.max(1, freeSlots));
                  const effectiveCount = Math.min(counts[kind] ?? 1, maxAllowed);
                  const reasons = blockersFor(kind, effectiveCount);
                  return (
                    <div key={kind} className="army-evo-step">
                      {showArrow && (
                        <span className="army-evo-arrow" aria-hidden="true">
                          →
                        </span>
                      )}
                      <div
                        className={`army-recruit-card${lock ? " is-locked" : ""}`}
                        data-testid={`recruit-card-${kind}`}
                      >
                        <div className="army-recruit-card-top">
                          <span className="army-tier-badge">T{TIER_ROMAN[regSpec.evolutionTier]}</span>
                          <UnitGlyph kind={kind} />
                          <Tooltip content={<UnitStatsTip kind={kind} recruitRateQuarterTurns={qtRate} />}>
                            <button
                              type="button"
                              className="building-name unit-name-btn"
                              data-testid={`unit-stats-${kind}`}
                            >
                              {regSpec.label}
                            </button>
                          </Tooltip>
                          <span className="army-time-pill" title="Estimated recruitment time">
                            {formatTurns(recSpec.quarterTurns, qtRate)}
                          </span>
                        </div>
                        <CostList {...costPropsFor(kind, effectiveCount)} />
                        <div className="army-recruit-card-meta">
                          <span>
                            {regSpec.maxCount} men
                            {regSpec.upkeepSilver > 0 ? ` · ${regSpec.upkeepSilver}s/t upkeep` : " · 0 upkeep"}
                          </span>
                          {activeSettlement && (
                            <span data-testid={`recruit-gear-${kind}`}>
                              {describeRecruitGear(activeSettlement, faction, kind).text}
                            </span>
                          )}
                        </div>
                        {lock !== null && (
                          <div className="building-requirement" data-testid={`recruit-locked-${kind}`}>
                            Requires {lock}
                          </div>
                        )}
                        <div className="recruit-actions">
                          <select
                            data-testid={`recruit-qty-${kind}`}
                            aria-label={`Quantity of ${regSpec.label}`}
                            value={effectiveCount}
                            onChange={(e) => setCounts({ ...counts, [kind]: Number(e.target.value) })}
                          >
                            {QUANTITIES.map((n) => (
                              <option key={n} value={n} disabled={n > maxAllowed}>
                                ×{n}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            className="hud-btn-secondary"
                            data-testid={`recruit-${kind}`}
                            disabled={busy || reasons.length > 0 || !activeSettlement}
                            title={reasons.length > 0 ? reasons.join(" · ") : undefined}
                            onClick={() =>
                              activeSettlement && onRecruit(activeSettlement.id, kind, effectiveCount)
                            }
                          >
                            Recruit
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
