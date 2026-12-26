import { describeRankProgress } from "@raventide/engine";
import { FactionBadge } from "./FactionBadge";
import type { RegimentStats, SettlementStats, WarbandStats } from "./summaries";

export function RegimentSummary({ summary }: { summary: RegimentStats }) {
  return (
    <span>
      {summary.label} {summary.count}/{summary.maxCount}
      {summary.rank !== null && summary.xp !== null && summary.gearTier !== null && summary.combatRating !== null && (
        <>
          {" "}· {describeRankProgress(summary.xp).label} · Gear tier {summary.gearTier} · Combat rating {summary.combatRating}
        </>
      )}
    </span>
  );
}

export function WarbandSummary({ summary }: { summary: WarbandStats }) {
  return (
    <>
      <span className="band-tip-meaning">
        {summary.name} · <FactionBadge factionId={summary.factionId} name={summary.owner} />
      </span>
      {summary.lordLabel && <span>Lord: {summary.lordLabel}</span>}
      <span>Soldiers {summary.soldiers}</span>
      {summary.power !== null && summary.remainingMp !== null && summary.maxMp !== null && (
        <span>
          Strength {summary.power} · MP {summary.remainingMp.toFixed(1)}/{summary.maxMp.toFixed(1)}
        </span>
      )}
      {summary.status !== null && (
        <span>
          {summary.status}
          {summary.expedition ? ` · ${summary.expedition} expedition` : ""}
        </span>
      )}      {summary.regiments.map((reg) => (
        <RegimentSummary key={reg.id} summary={reg} />
      ))}
    </>
  );
}

export function SettlementSummary({ summary }: { summary: SettlementStats }) {
  return (
    <>
      <span className="band-tip-meaning">
        {summary.name} · <FactionBadge factionId={summary.factionId} name={summary.owner} />
      </span>
      <span>
        Hall tier {summary.hallTier} · Pop {summary.population}/{summary.popCap}
        {summary.garrison !== null && <> · Garrison {summary.garrison}</>}
      </span>
      <span>Cohesion {summary.cohesion}/100</span>
      {summary.religiousUnrestTurns !== null && summary.religiousUnrestTurns > 0 && (
        <span>Religious unrest ({summary.religiousUnrestTurns}t)</span>
      )}
      {summary.constructions?.map((line, idx) => (
        <span key={`c-${idx}`}>
          Building: {line.label} · {line.turnsRemaining}t
        </span>
      ))}
      {summary.recruitments?.map((line, idx) => (
        <span key={`r-${idx}`}>
          Training: {line.label} · {line.turnsRemaining}t
        </span>
      ))}
    </>
  );
}
