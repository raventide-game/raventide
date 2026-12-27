import { useEffect, useRef } from "react";
import {
  computeLordFortReductionPct,
  computeLordPassiveCampaignXp,
  computeLordRaidLootBonusPct,
  computeLordRecruitQuarterTurnBonus,
  computeLordRecruitSilverDiscountPct,
  computeLordReplenishmentBonusPct,
  computeLordUpkeepDiscountPct,
  describeLordXpProgress,
  getLordLinePoints,
  getLordSkillRank,
  getLordSkillUnlockBlock,
  LORD_ARCHETYPE_SPECS,
  LORD_SKILL_IDS,
  LORD_SKILL_LINE_META,
  LORD_SKILL_LINES,
  LORD_SKILL_SPECS,
  MOVE_COST_SCALE,
  type Commander,
  type LordSkillId,
  type LordSkillLine
} from "@raventide/engine";
import { trapTabFocus } from "./modalShared";

export interface LordSkillTreeModalProps {
  readonly lord: Commander;
  readonly warbandName: string;
  readonly statusMessage?: { readonly kind: "ok" | "err"; readonly message: string } | undefined;
  readonly busy?: boolean | undefined;
  readonly onUnlockSkill: (skillId: LordSkillId) => void;
  readonly onClose: () => void;
}

const TIERS = [1, 2, 3] as const;

export function LordPortraitGlyph({ archetype }: { readonly archetype: Commander["archetype"] }) {
  const paths: Readonly<Record<Commander["archetype"], string>> = {
    WARLORD: "M4 11c0-4 3-7 6-7s6 3 6 7v5H4ZM3 8L1 4l3 2M17 8l2-4-3 2M7 11h6M10 8v7",
    SHIELDMAIDEN_CAPTAIN: "M10 2l7 3v5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V5ZM10 5v10M7 9h6",
    SEIDR_SKALD: "M10 2v16M6 6l4-3 4 3M6 12l4 3 4-3M4 9h12",
    RAIDER_CAPTAIN: "M3 13q7 6 14 0ZM10 13V3l5 6h-5M4 9l-2-3M16 9l2-3"
  };
  return (
    <svg className="lord-portrait-svg" viewBox="0 0 20 20" aria-hidden="true">
      <path d={paths[archetype]} />
    </svg>
  );
}

export function LordSkillTreeModal({
  lord,
  warbandName,
  statusMessage,
  busy = false,
  onUnlockSkill,
  onClose
}: LordSkillTreeModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.focus();
    return () => {
      if (prev && prev.isConnected) prev.focus();
    };
  }, []);
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent): void => {
      if (ev.key === "Escape") onClose();
      trapTabFocus(ev, dialogRef.current);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const arch = LORD_ARCHETYPE_SPECS[lord.archetype];
  const xp = describeLordXpProgress(lord);

  const bonusChips: string[] = [];
  if (lord.bonusMp > 0) bonusChips.push(`+${(lord.bonusMp / MOVE_COST_SCALE).toFixed(1)} MP`);
  if (lord.bonusVision > 0) bonusChips.push(`+${lord.bonusVision} Vision`);
  const musterBonus = computeLordRecruitQuarterTurnBonus(lord);
  if (musterBonus > 0) bonusChips.push(`+${(musterBonus / 4).toFixed(2)}t Muster`);
  const upkeepDisc = computeLordUpkeepDiscountPct(lord);
  if (upkeepDisc > 0) bonusChips.push(`-${upkeepDisc}% Upkeep`);
  const silverDisc = computeLordRecruitSilverDiscountPct(lord);
  if (silverDisc > 0) bonusChips.push(`-${silverDisc}% Recruit Silver`);
  const replBonus = computeLordReplenishmentBonusPct(lord);
  if (replBonus > 0) bonusChips.push(`+${replBonus}% Replenish`);
  const lootBonus = computeLordRaidLootBonusPct(lord);
  if (lootBonus > 0) bonusChips.push(`+${lootBonus}% Raid Loot`);
  const fortRed = computeLordFortReductionPct(lord);
  if (fortRed > 0) bonusChips.push(`-${fortRed}% Enemy Forts`);
  const passiveXp = computeLordPassiveCampaignXp(lord);
  if (passiveXp > 0) bonusChips.push(`+${passiveXp} Unit XP/t`);

  const skillsIn = (line: LordSkillLine, tier: 1 | 2 | 3): readonly LordSkillId[] =>
    LORD_SKILL_IDS.filter(
      (id) => LORD_SKILL_SPECS[id].line === line && LORD_SKILL_SPECS[id].tier === tier
    );

  return (
    <div
      className="settlement-overlay"
      data-testid="lord-skill-tree-modal"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) onClose();
      }}
    >
      <div
        className="settlement-modal lord-tree-modal"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="lord-tree-title"
        tabIndex={-1}
      >
        <div className="lord-tree-header">
          <div className="lord-tree-identity">
            <div className={`lord-portrait-frame arch-${lord.archetype.toLowerCase()}`}>
              <LordPortraitGlyph archetype={lord.archetype} />
            </div>
            <div>
              <h2 className="hud-title" id="lord-tree-title" data-testid="lord-tree-name">
                {lord.name}
              </h2>
              <div className="hud-subtitle">
                {arch.title} · Leading {warbandName} · Level {lord.level}
              </div>
              <div className="lord-tree-trait">
                <strong>{arch.traitName}:</strong> {arch.traitSummary}
              </div>
              <div className="lord-tree-xp-row">
                <span>
                  {xp.atMax ? "Max Level" : `XP ${xp.current}/${xp.needed} to Level ${lord.level + 1}`}
                </span>
                <progress max={xp.atMax ? 1 : xp.needed} value={xp.atMax ? 1 : xp.current} />
              </div>
            </div>
          </div>
          <div className="lord-tree-header-right">
            <div
              className={`lord-tree-sp-badge${lord.skillPoints > 0 ? " has-points" : ""}`}
              data-testid="lord-skill-points"
            >
              {lord.skillPoints} Skill {lord.skillPoints === 1 ? "Point" : "Points"}
            </div>
            <button
              type="button"
              className="cam-btn"
              data-testid="close-lord-tree-btn"
              onClick={onClose}
            >
              Close
            </button>
          </div>
        </div>

        {bonusChips.length > 0 && (
          <div className="lord-active-bonuses" data-testid="lord-active-bonuses">
            <span className="lord-bonus-label">Active Campaign Bonuses:</span>
            {bonusChips.map((chip) => (
              <span key={chip} className="lord-bonus-chip">
                {chip}
              </span>
            ))}
          </div>
        )}

        {statusMessage?.message && (
          <div
            className={`hud-save-status ${statusMessage.kind}`}
            data-testid="lord-tree-status"
          >
            {statusMessage.message}
          </div>
        )}

        {/* Top-to-bottom 3-column vertical skill tree aligned with Warhammer 3 style */}
        <div className="lord-tree-columns">
          {LORD_SKILL_LINES.map((line) => {
            const lineMeta = LORD_SKILL_LINE_META[line];
            const invested = getLordLinePoints(lord, line);
            return (
              <section
                key={line}
                className={`lord-tree-col lord-line-${line.toLowerCase()}`}
                data-testid={`lord-line-${line}`}
              >
                <header className="lord-tree-col-head">
                  <div className="lord-tree-col-title">{lineMeta.label}</div>
                  <div className="lord-tree-col-sub">{lineMeta.subtitle}</div>
                  <div className="lord-tree-col-pts">{invested} pts invested</div>
                </header>

                <div className="lord-tree-tiers">
                  {TIERS.map((tier) => {
                    const tierSkills = skillsIn(line, tier);
                    const reqPts = tier === 1 ? 0 : tier === 2 ? 2 : 4;
                    const tierUnlocked = invested >= reqPts;
                    return (
                      <div key={tier} className="lord-tree-tier-wrap">
                        {tier > 1 && (
                          <div className={`lord-tree-connector${tierUnlocked ? " is-unlocked" : ""}`}>
                            <span>{tier === 3 ? "Capstone" : `Tier ${tier}`} · {reqPts}+ pts</span>
                          </div>
                        )}
                        <div className="lord-tree-tier-nodes">
                          {tierSkills.map((skillId) => {
                            const spec = LORD_SKILL_SPECS[skillId];
                            const rank = getLordSkillRank(lord, skillId);
                            const maxed = rank >= spec.maxRank;
                            const tierLocked = invested < spec.requiredLinePoints;
                            const block = getLordSkillUnlockBlock(lord, skillId);
                            const displayBlock = tierLocked
                              ? `Requires ${spec.requiredLinePoints} pts in ${lineMeta.label} (${invested}/${spec.requiredLinePoints})`
                              : block;
                            const canLearn = block === null;
                            return (
                              <button
                                key={skillId}
                                type="button"
                                className={`lord-tree-node${rank > 0 ? " is-learned" : ""}${maxed ? " is-maxed" : ""}${canLearn ? " is-available" : ""}${tier === 3 ? " is-capstone" : ""}`}
                                data-testid={`lord-skill-${skillId}`}
                                disabled={busy || !canLearn}
                                title={displayBlock ?? `Click to learn ${spec.label} (Rank ${rank + 1}/${spec.maxRank})`}
                                onClick={() => onUnlockSkill(skillId)}
                              >
                                <div className="lord-tree-node-top">
                                  <span className="lord-tree-node-name">
                                    {tier === 3 && <span className="lord-capstone-tag">Capstone</span>}
                                    {spec.label}
                                  </span>
                                  <span className="lord-tree-pips" aria-label={`Rank ${rank} of ${spec.maxRank}`}>
                                    {Array.from({ length: spec.maxRank }, (_, i) => (
                                      <span
                                        key={i}
                                        className={`lord-tree-pip${i < rank ? " is-filled" : ""}`}
                                      />
                                    ))}
                                  </span>
                                </div>
                                <div className="lord-tree-node-summary">{spec.summary}</div>
                                <div className="lord-tree-node-desc">{spec.perRankDescription}</div>
                                {maxed ? (
                                  <div className="lord-tree-node-maxed">Mastered ({rank}/{spec.maxRank})</div>
                                ) : displayBlock ? (
                                  <div className="lord-tree-node-lock">{displayBlock}</div>
                                ) : (
                                  <div className="lord-tree-node-next">
                                    Click to learn Rank {rank + 1}/{spec.maxRank}
                                  </div>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
