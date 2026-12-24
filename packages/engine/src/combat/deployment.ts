import type { BotPersonality } from "../state/types.js";
import { BOARD_UNIT_STATS, deployLandBattle, type BoardSide } from "./board.js";
import type {
  BattleDoctrine,
  CombatRegimentInput,
  CombatTerrainKind,
  GroupOrder,
  LandBattleInput
} from "./types.js";

interface BattleStyle {
  readonly doctrine: BattleDoctrine;
  readonly melee: GroupOrder;
  readonly ranged: GroupOrder;
}

const BATTLE_STYLES: Readonly<Record<BotPersonality, BattleStyle>> = {
  BERSERKER_RAIDER: { doctrine: "WEDGE_CHARGE", melee: "FLANK", ranged: "SKIRMISH" },
  CUNNING_OPPORTUNIST: { doctrine: "FEIGNED_RETREAT", melee: "FLANK", ranged: "FOCUS_RANGED" },
  MERCHANT_JARL: { doctrine: "HIT_AND_RUN", melee: "HOLD", ranged: "SKIRMISH" },
  STEADFAST_BUILDER: { doctrine: "SHIELD_WALL", melee: "HOLD", ranged: "FOCUS_RANGED" },
  FAITH_ZEALOT: { doctrine: "WEDGE_CHARGE", melee: "FLANK", ranged: "FOCUS_RANGED" }
};

export function botBattleDoctrine(
  personality: BotPersonality,
  terrain: CombatTerrainKind,
  regiments: readonly CombatRegimentInput[]
): BattleDoctrine {
  if (terrain === "DENSE_FOREST" && personality === "CUNNING_OPPORTUNIST") return "FOREST_AMBUSH";
  const { doctrine } = BATTLE_STYLES[personality];
  if (doctrine === "HIT_AND_RUN" && !regiments.some((r) => BOARD_UNIT_STATS[r.kind].ranged)) {
    return "SHIELD_WALL";
  }
  return doctrine;
}

export function applyBotBattlePlan(
  input: LandBattleInput,
  side: BoardSide,
  personality: BotPersonality
): LandBattleInput {
  const style = BATTLE_STYLES[personality];
  const own = side === 0 ? input.attackers : input.defenders;
  const planned = own.map(({ x: _x, y: _y, ...r }) => ({
    ...r,
    order: BOARD_UNIT_STATS[r.kind].ranged ? style.ranged : style.melee
  }));
  const doctrine = botBattleDoctrine(personality, input.terrain, own);
  return deployLandBattle(
    side === 0
      ? { ...input, attackerDoctrine: doctrine, attackers: planned }
      : { ...input, defenderDoctrine: doctrine, defenders: planned }
  );
}
