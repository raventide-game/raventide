import {
  computeRegimentCombatRating,
  describeRankProgress,
  RANK_SPECS,
  REGIMENT_SPECS,
  type Regiment
} from "@raventide/engine";
import type { ReactNode } from "react";
import { UnitGlyph } from "./battleIcons";
import { Tooltip } from "./Tooltip";

const TIER_ROMAN: Readonly<Record<1 | 2 | 3, string>> = { 1: "I", 2: "II", 3: "III" };

function RegimentDetails({ regiment }: { readonly regiment: Regiment }) {
  const spec = REGIMENT_SPECS[regiment.kind];
  const progress = describeRankProgress(regiment.xp);
  const rank = RANK_SPECS[progress.rank];
  return (
    <>
      <span className="band-tip-meaning">
        {spec.label} (Tier {TIER_ROMAN[spec.evolutionTier]}) · {rank.label}
      </span>
      <span>
        Men {regiment.count}/{regiment.maxCount} · Gear tier {regiment.gearTier}
      </span>
      <span>
        {progress.label} ({regiment.xp} XP total)
      </span>
      <span>Combat rating {computeRegimentCombatRating(regiment)}</span>
      <span>
        Attack +{rank.attackBonusPct}% · Defense +{rank.defenseBonusPct}% · Morale +{rank.moraleBonusPct}%
      </span>
      {spec.upkeepSilver > 0 && <span>Upkeep {spec.upkeepSilver} silver/turn</span>}
      {rank.trait !== null && <span>Trait: {rank.trait}</span>}
    </>
  );
}

export function RegimentRow({ regiment, selector }: { readonly regiment: Regiment; readonly selector?: ReactNode }) {
  const spec = REGIMENT_SPECS[regiment.kind];
  const { label } = spec;
  const progress = describeRankProgress(regiment.xp);
  const atCap = progress.needed === 0;
  return (
    <div className="hud-regiment-item" data-testid={`warband-regiment-${regiment.id}`}>
      {selector}
      <Tooltip content={<RegimentDetails regiment={regiment} />}>
        <span className="panel-regiment" tabIndex={0} aria-label={`${label} ${regiment.count}/${regiment.maxCount}, ${progress.label}`}>
          <span className="hud-regiment-top">
            <span className="hud-regiment-label-wrap">
              <UnitGlyph kind={regiment.kind} />
              <span>{label}</span>
            </span>
            <span>
              {regiment.count}/{regiment.maxCount}
            </span>
          </span>
          <span className="hud-regiment-meta">
            <span>{progress.label}</span>
            <progress
              className="panel-rank-bar"
              aria-hidden="true"
              max={atCap ? 1 : progress.needed}
              value={atCap ? 1 : progress.current}
            />
          </span>
        </span>
      </Tooltip>
    </div>
  );
}
