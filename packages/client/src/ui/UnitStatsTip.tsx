import {
  BOARD_UNIT_STATS,
  MOVE_COST_SCALE,
  REGIMENT_SPECS,
  type RecruitableRegimentKind
} from "@raventide/engine";
import { buildRegimentTypeSummary } from "./summaries";
import { UNIT_COMBAT_STATS } from "./unitCombatStats";

export function UnitStatsTip({ kind }: { readonly kind: RecruitableRegimentKind }) {
  const detail = buildRegimentTypeSummary(kind);
  const combat = UNIT_COMBAT_STATS[kind];
  const board = BOARD_UNIT_STATS[kind];
  const spec = REGIMENT_SPECS[kind];
  const vision = spec.visionBonus;
  const rows: readonly (readonly [string, string])[] = [
    ["Role", combat.role],
    ["Attack", combat.rangedAttack > 0 ? `${combat.meleeAttack} melee · ${combat.rangedAttack} ranged` : `${combat.meleeAttack} melee`],
    ["Defense", `${combat.defense} · armor ${combat.armor}`],
    ["Men", `${detail.maxCount} per regiment`],
    ["Speed", `${(detail.baseMp / MOVE_COST_SCALE).toFixed(1)} march points · ${board.speed} in battle`],
    ["Range", board.ranged ? `${board.range} cells` : "Melee only"],
    ["Vision", vision > 0 ? `+${vision}` : "Normal"],
    ["Upkeep", spec.upkeepSilver > 0 ? `${spec.upkeepSilver} silver/turn` : "None"],
    ["Training", `${detail.turns} turns at ${detail.building}`],
    ["Strong", combat.strengths],
    ["Weak", combat.weaknesses]
  ];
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
