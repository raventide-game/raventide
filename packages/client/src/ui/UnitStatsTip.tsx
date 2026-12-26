import {
  BOARD_UNIT_STATS,
  MOVE_COST_SCALE,
  QUARTER_TURNS_PER_TURN,
  REGIMENT_RECRUIT_SPECS,
  REGIMENT_SPECS,
  type RecruitableRegimentKind
} from "@raventide/engine";
import { buildRegimentTypeSummary } from "./summaries";
import { UNIT_COMBAT_STATS } from "./unitCombatStats";

export function UnitStatsTip({
  kind,
  recruitRateQuarterTurns = QUARTER_TURNS_PER_TURN
}: {
  readonly kind: RecruitableRegimentKind;
  readonly recruitRateQuarterTurns?: number | undefined;
}) {
  const detail = buildRegimentTypeSummary(kind);
  const combat = UNIT_COMBAT_STATS[kind];
  const board = BOARD_UNIT_STATS[kind];
  const spec = REGIMENT_SPECS[kind];
  const recSpec = REGIMENT_RECRUIT_SPECS[kind];
  const vision = spec.visionBonus;
  const effectiveTurns = Math.round((recSpec.quarterTurns / Math.max(1, recruitRateQuarterTurns)) * 100) / 100;
  const rows: (readonly [string, string])[] = [
    ["Role", combat.role],
    [
      "Attack",
      combat.rangedAttack > 0
        ? `${combat.meleeAttack} melee · ${combat.rangedAttack} ranged · ${combat.pierce} pierce`
        : `${combat.meleeAttack} melee · ${combat.pierce} armor pierce`
    ],
    ["Defense", `${combat.defense} · armor ${combat.armor} · morale ${combat.morale}`]
  ];
  if (combat.charge > 0) {
    rows.push(["Charge", `+${combat.charge}% charge impact`]);
  }
  if (combat.antiMounted > 0) {
    rows.push(["Anti-Large", `+${combat.antiMounted}% vs. Mounted (braces vs. charge)`]);
  }
  rows.push(
    ["Men", `${detail.maxCount} per regiment`],
    ["Speed", `${(detail.baseMp / MOVE_COST_SCALE).toFixed(1)} march points · ${board.speed} in battle`],
    ["Range", board.ranged ? `${board.range} cells` : "Melee only"],
    ["Vision", vision > 0 ? `+${vision}` : "Normal"],
    ["Upkeep", spec.upkeepSilver > 0 ? `${spec.upkeepSilver} silver/turn` : "None"],
    ["Training", `${effectiveTurns} turns at ${detail.building}`],
    ["Strong", combat.strengths],
    ["Weak", combat.weaknesses]
  );
  return (
    <>
      <span className="band-tip-title">{detail.label}</span>
      {rows.map(([label, value]) => (
        <span key={label} className="unit-stat-row">
          <span className="unit-stat-label">{label}</span> {value}
        </span>
      ))}
    </>
  );
}
