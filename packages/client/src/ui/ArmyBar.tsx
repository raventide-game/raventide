import { useState } from "react";
import {
  computeLordCombatBonuses,
  computeLordReplenishmentBonusPct,
  computeRegimentCombatRating,
  computeSeasonalWarbandMaxMp,
  computeWarbandPower,
  computeWarbandUpkeepSilver,
  describeLordXpProgress,
  describeRankProgress,
  getWarbandRecruitQuarterTurnsPerTurn,
  getWarbandStance,
  LORD_ARCHETYPE_SPECS,
  MAX_REGIMENTS_PER_WARBAND,
  MOVE_COST_SCALE,
  QUARTER_TURNS_PER_TURN,
  RANK_SPECS,
  REGIMENT_SPECS,
  WARBAND_STANCES,
  WARBAND_STANCE_SPECS,
  type Commander,
  type FactionState,
  type FactionTreasury,
  type LordArchetype,
  type RecruitableRegimentKind,
  type Regiment,
  type Season,
  type Settlement,
  type Warband,
  type WarbandStance
} from "@raventide/engine";
import { ArmyRecruitPanel } from "./ArmyRecruitPanel";
import { UnitGlyph } from "./battleIcons";
import { LordPortraitGlyph } from "./LordSkillTreeModal";
import { RecruitLordPanel } from "./RecruitLordPanel";
import { Tooltip } from "./Tooltip";

const TIER_ROMAN: Readonly<Record<1 | 2 | 3, string>> = { 1: "I", 2: "II", 3: "III" };

export interface ArmyBarProps {
  readonly warband: Warband;
  readonly supplyingSettlements: readonly Settlement[];
  readonly treasury: FactionTreasury;
  readonly faction?: FactionState | undefined;
  readonly season: Season;
  readonly currentTurn: number;
  readonly isBesieging: boolean;
  readonly hasTrainingFacilityAtCoord?: boolean | undefined;
  readonly recruitOpen: boolean;
  readonly statusMessage?: { readonly kind: "ok" | "err"; readonly message: string } | undefined;
  readonly busy?: boolean | undefined;
  readonly onClearStatus?: (() => void) | undefined;
  readonly onToggleRecruit: () => void;
  readonly onOpenLordSkills: () => void;
  readonly onRecruit: (settlementId: string, regimentType: RecruitableRegimentKind, count: number) => void;
  readonly onCancelRecruitment: (orderId: string) => void;
  readonly onSetStance: (stance: WarbandStance) => void;
  readonly onDisbandRegiment: (regimentId: string) => void;
  readonly onAppointLord: (settlementId: string, archetype: LordArchetype) => void;
}

function UnitCardTooltip({
  regiment,
  lord,
  isVanguard
}: {
  readonly regiment: Regiment;
  readonly lord?: Commander | undefined;
  readonly isVanguard: boolean;
}) {
  const spec = REGIMENT_SPECS[regiment.kind];
  const progress = describeRankProgress(regiment.xp);
  const rank = RANK_SPECS[progress.rank];
  const lordBonuses = computeLordCombatBonuses(lord, regiment.kind, isVanguard, regiment.xp);
  const lordParts: string[] = [];
  if (lordBonuses.attackBonusPct > 0) lordParts.push(`+${lordBonuses.attackBonusPct}% Atk`);
  if (lordBonuses.defenseBonusPct > 0) lordParts.push(`+${lordBonuses.defenseBonusPct}% Def`);
  if (lordBonuses.rangedBonusPct > 0) lordParts.push(`+${lordBonuses.rangedBonusPct}% Rng`);
  if (lordBonuses.chargeBonusPct > 0) lordParts.push(`+${lordBonuses.chargeBonusPct}% Chg`);
  if (lordBonuses.moraleBonusBp > 0) lordParts.push(`+${Math.round(lordBonuses.moraleBonusBp / 100)} Morale`);
  if (lordBonuses.casualtyReductionPct > 0) lordParts.push(`-${lordBonuses.casualtyReductionPct}% Ward`);

  return (
    <>
      <span className="band-tip-title">
        {spec.label} (Tier {TIER_ROMAN[spec.evolutionTier]})
        {isVanguard && lord ? " · Lord's Vanguard" : ""}
      </span>
      <span className="band-tip-meaning">
        Men {regiment.count}/{regiment.maxCount} · {rank.label} ({progress.label})
      </span>
      <span>
        Gear tier {regiment.gearTier} · Combat rating {computeRegimentCombatRating(regiment)}
      </span>
      <span>
        Rank: Atk +{rank.attackBonusPct}% · Def +{rank.defenseBonusPct}% · Morale +{rank.moraleBonusPct}%
      </span>
      {lord && lordParts.length > 0 && (
        <span className="ok">Lord ({lord.name}): {lordParts.join(" · ")}</span>
      )}
      <span>Upkeep {spec.upkeepSilver > 0 ? `${spec.upkeepSilver} silver/turn` : "None"}</span>
      {rank.trait !== null && <span>Trait: {rank.trait}</span>}
    </>
  );
}

export function ArmyBar({
  warband,
  supplyingSettlements,
  treasury,
  faction,
  season,
  currentTurn,
  isBesieging,
  hasTrainingFacilityAtCoord = false,
  recruitOpen,
  statusMessage,
  busy = false,
  onClearStatus,
  onToggleRecruit,
  onOpenLordSkills,
  onRecruit,
  onCancelRecruitment,
  onSetStance,
  onDisbandRegiment,
  onAppointLord
}: ArmyBarProps) {
  const [appointOpen, setAppointOpen] = useState(false);
  const [confirmDisbandId, setConfirmDisbandId] = useState<string | null>(null);

  const lord = warband.commander;
  const stance = getWarbandStance(warband);
  const stanceSpec = WARBAND_STANCE_SPECS[stance];
  const queue = warband.recruitments ?? [];
  const totalSoldiers = warband.regiments.reduce((s, r) => s + r.count, 0);
  const power = computeWarbandPower(warband);
  const upkeep = computeWarbandUpkeepSilver(warband);
  const maxMp = computeSeasonalWarbandMaxMp(warband, season, faction);
  const primaryHold = supplyingSettlements[0] ?? null;
  const qtRate = getWarbandRecruitQuarterTurnsPerTurn(warband, primaryHold ?? undefined);

  const forcedBonus = Math.floor((maxMp * 35) / 100);
  const effectiveBaseMp = stance === "FORCED_MARCH" ? warband.remainingMp - forcedBonus : warband.remainingMp;

  const sheltered =
    stanceSpec.winterAttritionImmune ||
    supplyingSettlements.some(
      (s) => s.coord.q === warband.coord.q && s.coord.r === warband.coord.r
    );
  const canReplenish =
    !warband.embarked &&
    stance !== "FORCED_MARCH" &&
    (stance === "ENCAMP" ||
      (primaryHold !== null && primaryHold.food > 0 && (season !== "Winter" || sheltered)));
  const replenishPct = canReplenish
    ? (primaryHold !== null ? 12 : 0) +
      stanceSpec.encampReplenishPct +
      computeLordReplenishmentBonusPct(lord)
    : 0;
  const winterExposed = season === "Winter" && !sheltered && !warband.embarked;

  const stanceBlocked = (target: WarbandStance): string | null => {
    if (warband.embarked) return "Not available while embarked at sea";
    if (warband.expedition) return "Not available during an expedition";
    if (isBesieging) return "Cannot change stance while besieging";
    if (stance === "FORCED_MARCH" && target !== "FORCED_MARCH" && warband.remainingMp < forcedBonus) {
      return "Forced March bonus movement already spent this turn";
    }
    if (target === "FIELD_DRILL" && stance !== "FIELD_DRILL") {
      if (hasTrainingFacilityAtCoord) return "Already training at a local Training Yard / Mead Hall";
      if (effectiveBaseMp < maxMp) return "Requires full movement points";
    }
    if (target === "FORCED_MARCH" && stance !== "FORCED_MARCH" && stance !== "FIELD_DRILL" && effectiveBaseMp <= 0) {
      return "Requires remaining movement points";
    }
    if (target === "ENCAMP" && stance !== "ENCAMP" && stance !== "FIELD_DRILL" && effectiveBaseMp < Math.floor((maxMp * 50) / 100)) {
      return "Requires at least 50% movement points";
    }
    if (target === "AMBUSH" && stance !== "AMBUSH" && stance !== "FIELD_DRILL" && effectiveBaseMp < Math.floor((maxMp * 25) / 100)) {
      return "Requires at least 25% movement points";
    }
    return null;
  };

  let cumulativeQt = 0;

  return (
    <section className="army-bar-shell" data-testid="army-bar" aria-label={`Army view for ${warband.name}`}>
      {statusMessage?.message && (
        <div
          className={`army-status-toast hud-save-status ${statusMessage.kind}`}
          data-testid="army-status-toast"
          role="status"
        >
          <span>{statusMessage.message}</span>
          {onClearStatus && (
            <button
              type="button"
              className="army-toast-close"
              aria-label="Dismiss army status"
              onClick={onClearStatus}
            >
              ×
            </button>
          )}
        </div>
      )}

      {recruitOpen && (
        <ArmyRecruitPanel
          key={warband.id}
          warband={warband}
          supplyingSettlements={supplyingSettlements}
          treasury={treasury}
          faction={faction}
          isBesieging={isBesieging}
          canSwitchToEncamp={stanceBlocked("ENCAMP") === null}
          busy={busy}
          onSwitchToEncamp={() => onSetStance("ENCAMP")}
          onRecruit={onRecruit}
          onClose={onToggleRecruit}
        />
      )}

      {appointOpen && !lord && primaryHold && (
        <div className="army-appoint-drawer" data-testid="appoint-lord-drawer">
          <div className="army-recruit-header">
            <strong>Appoint a Lord from {primaryHold.name}</strong>
            <button type="button" className="cam-btn" onClick={() => setAppointOpen(false)}>
              Close
            </button>
          </div>
          <RecruitLordPanel
            settlement={primaryHold}
            treasury={treasury}
            mode="appoint"
            targetWarbandName={warband.name}
            busy={busy}
            onSelectArchetype={(arch) => {
              onAppointLord(primaryHold.id, arch);
              setAppointOpen(false);
            }}
          />
        </div>
      )}

      <div className="army-bar-main">
        {/* Lord Portrait + Level + Stances */}
        <div className="army-bar-lord">
          {lord ? (
            <>
              <div className="army-lord-top">
                <div className={`lord-portrait-frame arch-${lord.archetype.toLowerCase()}`}>
                  <LordPortraitGlyph archetype={lord.archetype} />
                  <span className="army-lord-lvl" data-testid="army-lord-level">
                    {lord.level}
                  </span>
                </div>
                <div className="army-lord-info">
                  <div className="army-lord-name" data-testid="army-lord-name">
                    {lord.name}
                  </div>
                  <div className="army-lord-title">
                    {LORD_ARCHETYPE_SPECS[lord.archetype].title}
                  </div>
                  {(() => {
                    const xp = describeLordXpProgress(lord);
                    return (
                      <progress
                        className="army-lord-xp-bar"
                        max={xp.atMax ? 1 : xp.needed}
                        value={xp.atMax ? 1 : xp.current}
                        title={xp.atMax ? "Max level" : `${xp.current}/${xp.needed} XP`}
                      />
                    );
                  })()}
                </div>
              </div>
              <button
                type="button"
                className={`army-skills-btn${lord.skillPoints > 0 ? " has-points" : ""}`}
                data-testid="open-lord-skills-btn"
                onClick={onOpenLordSkills}
              >
                Lord Skills
                {lord.skillPoints > 0 && (
                  <span className="army-sp-pill" data-testid="army-lord-sp-badge">
                    +{lord.skillPoints}
                  </span>
                )}
              </button>
            </>
          ) : (
            <div className="army-no-lord">
              <div className="army-lord-name">Scout / Leaderless Band</div>
              <div className="army-lord-title">No Lord leading</div>
              <button
                type="button"
                className="hud-btn-secondary"
                data-testid="appoint-lord-toggle-btn"
                disabled={busy || !primaryHold || warband.embarked}
                title={
                  !primaryHold
                    ? "Move in or adjacent to a friendly Hold to appoint a Lord"
                    : "Appoint a Lord to lead this warband and enable army recruitment"
                }
                onClick={() => setAppointOpen((v) => !v)}
              >
                Appoint Lord
              </button>
            </div>
          )}

          <div className="army-stance-row" role="group" aria-label="Army stance">
            {WARBAND_STANCES.map((st) => {
              const spec = WARBAND_STANCE_SPECS[st];
              const blocked = stanceBlocked(st);
              return (
                <Tooltip
                  key={st}
                  content={
                    <>
                      <span className="band-tip-title">{spec.label}</span>
                      <span>{spec.summary}</span>
                      {blocked && <span className="building-requirement">{blocked}</span>}
                    </>
                  }
                >
                  <button
                    type="button"
                    className={`army-stance-btn${stance === st ? " is-active" : ""}`}
                    data-testid={`stance-btn-${st}`}
                    aria-pressed={stance === st}
                    disabled={busy || (blocked !== null && stance !== st)}
                    onClick={() => onSetStance(st)}
                  >
                    {spec.shortLabel}
                  </button>
                </Tooltip>
              );
            })}
          </div>
        </div>

        {/* Unit Cards + Recruitment Queue */}
        <div className="army-bar-roster-wrap">
          <div className="army-bar-meta-strip">
            <span className="army-meta-name">{warband.name}</span>
            <span>
              <strong>{warband.regiments.length}</strong>/{MAX_REGIMENTS_PER_WARBAND} Units
            </span>
            <span>
              <strong>{totalSoldiers}</strong> Men
            </span>
            <span>
              Power <strong>{power}</strong>
            </span>
            <span>
              MP <strong>{(warband.remainingMp / MOVE_COST_SCALE).toFixed(1)}</strong>/
              {(maxMp / MOVE_COST_SCALE).toFixed(1)}
            </span>
            <span data-testid="army-upkeep">
              Upkeep <strong>{upkeep}s</strong>/t
            </span>
            <span className={primaryHold ? "ok" : "hud-muted"} data-testid="army-supply-status">
              {primaryHold
                ? `In Supply: ${primaryHold.name} (${(qtRate / QUARTER_TURNS_PER_TURN).toFixed(2)}t/t)`
                : "Out of Muster Range"}
            </span>
            {winterExposed ? (
              <span className="army-meta-warn" data-testid="army-replenish-status">
                Winter Exposed (0% · Attrition!)
              </span>
            ) : replenishPct > 0 ? (
              <span className="ok" data-testid="army-replenish-status">
                Replenish +{replenishPct}%/t
              </span>
            ) : null}
          </div>

          <div className="army-unit-cards" data-testid="army-unit-cards">
            {warband.regiments.map((reg, idx) => {
              const spec = REGIMENT_SPECS[reg.kind];
              const progress = describeRankProgress(reg.xp);
              const isVanguard = idx === 0 && lord !== undefined;
              const hpPct = Math.round((reg.count / Math.max(1, reg.maxCount)) * 100);
              const projectedHeal =
                replenishPct > 0 && reg.count < reg.maxCount
                  ? Math.min(reg.maxCount, reg.count + Math.max(1, Math.floor((reg.maxCount * replenishPct) / 100)))
                  : reg.count;
              const projectedPct = Math.round((projectedHeal / Math.max(1, reg.maxCount)) * 100);
              const hpClass = hpPct >= 75 ? "hp-high" : hpPct >= 40 ? "hp-mid" : "hp-low";
              const confirming = confirmDisbandId === reg.id;
              const isLastRegiment = warband.regiments.length === 1;
              return (
                <div
                  key={reg.id}
                  className={`army-unit-card family-${spec.family.toLowerCase()}${isVanguard ? " is-vanguard" : ""}`}
                  data-testid={`army-unit-card-${reg.id}`}
                >
                  <Tooltip content={<UnitCardTooltip regiment={reg} lord={lord} isVanguard={isVanguard} />}>
                    <div className="army-unit-card-body" tabIndex={0}>
                      <div className="army-unit-card-top">
                        <span className="army-card-tier">T{TIER_ROMAN[spec.evolutionTier]}</span>
                        {isVanguard && (
                          <span className="army-card-vanguard" title="Lord's Vanguard (receives Iron Sinew & Chosen of Tyr bonuses)">
                            VG
                          </span>
                        )}
                        <span className="army-card-rank" title={`Rank ${progress.rank}`}>
                          ★{progress.rank}
                        </span>
                      </div>
                      <div className="army-unit-card-icon">
                        <UnitGlyph kind={reg.kind} />
                        {reg.gearTier > 0 && (
                          <span className="army-card-gear" title={`Gear Tier ${reg.gearTier}`}>
                            G{reg.gearTier}
                          </span>
                        )}
                      </div>
                      <div className="army-unit-card-name">{spec.label}</div>
                      <div className="army-unit-hp-track">
                        {projectedPct > hpPct && (
                          <div
                            className="army-unit-hp-preview"
                            style={{ width: `${projectedPct}%` }}
                            title={`Next turn: ${projectedHeal}/${reg.maxCount}`}
                          />
                        )}
                        <div className={`army-unit-hp-fill ${hpClass}`} style={{ width: `${hpPct}%` }} />
                      </div>
                      <div className="army-unit-card-count">
                        {reg.count}/{reg.maxCount}
                      </div>
                    </div>
                  </Tooltip>
                  {!isBesieging && !warband.expedition && !confirming && (
                    <button
                      type="button"
                      className="army-card-disband"
                      data-testid={`disband-regiment-${reg.id}`}
                      aria-label={`Disband ${spec.label}`}
                      title={`Disband ${spec.label}`}
                      disabled={busy}
                      onClick={() => setConfirmDisbandId(reg.id)}
                    >
                      ×
                    </button>
                  )}
                  {confirming && (
                    <div className="army-disband-confirm" data-testid={`confirm-disband-${reg.id}`}>
                      <span className="army-disband-warn">
                        {isLastRegiment && lord ? "Loses Lord!" : "Disband?"}
                      </span>
                      <div className="army-disband-actions">
                        <button
                          type="button"
                          className="army-disband-yes"
                          data-testid={`confirm-disband-yes-${reg.id}`}
                          disabled={busy}
                          onClick={() => {
                            setConfirmDisbandId(null);
                            onDisbandRegiment(reg.id);
                          }}
                        >
                          Yes
                        </button>
                        <button
                          type="button"
                          className="army-disband-no"
                          onClick={() => setConfirmDisbandId(null)}
                        >
                          No
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {queue.map((order) => {
              const spec = REGIMENT_SPECS[order.regimentKind];
              cumulativeQt += order.quarterTurnsLeft;
              const turnsLeft = Math.round((cumulativeQt / Math.max(1, qtRate)) * 100) / 100;
              const doneQt = order.totalQuarterTurns - order.quarterTurnsLeft;
              return (
                <div
                  key={order.id}
                  className="army-unit-card is-recruiting"
                  data-testid={`recruitment-banner-${order.regimentKind}`}
                >
                  <div className="army-unit-card-top">
                    <span className="army-card-tier">T{TIER_ROMAN[spec.evolutionTier]}</span>
                    <span className="army-card-turns">
                      {turnsLeft} {turnsLeft === 1 ? "turn" : "turns"} left
                    </span>
                  </div>
                  <div className="army-unit-card-icon">
                    <UnitGlyph kind={order.regimentKind} />
                  </div>
                  <div className="army-unit-card-name">{spec.label}</div>
                  <progress
                    className="army-card-progress"
                    max={order.totalQuarterTurns}
                    value={doneQt}
                    aria-label={`${spec.label} training progress`}
                  />
                  <button
                    type="button"
                    className="army-card-cancel"
                    data-testid={`cancel-recruit-${order.regimentKind}`}
                    disabled={busy}
                    onClick={() => onCancelRecruitment(order.id)}
                  >
                    Cancel ({order.startedTurn === currentTurn ? "Full Refund" : "50% Refund"})
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Action Trigger: Recruit Units */}
        <div className="army-bar-actions">
          <button
            type="button"
            className={`hud-btn army-recruit-toggle${recruitOpen ? " is-open" : ""}`}
            data-testid="toggle-army-recruit-btn"
            onClick={onToggleRecruit}
          >
            {recruitOpen ? "Close Muster" : "Recruit Units"}
            {queue.length > 0 && <span className="army-queue-pill">{queue.length}</span>}
          </button>
        </div>
      </div>
    </section>
  );
}
