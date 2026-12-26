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

export function defaultGroupOrder(kind: CombatRegimentInput["kind"]): GroupOrder {
  if (BOARD_UNIT_STATS[kind].ranged) return "SKIRMISH";
  return kind === "SPEARMEN" || kind === "SHIELDMAIDENS" || kind === "VALKYRIE_GUARD" ? "HOLD" : "FLANK";
}

export function withDefaultOrders(
  regiments: readonly CombatRegimentInput[],
  order?: GroupOrder
): CombatRegimentInput[] {
  const stalls = regiments.every((r) => defaultGroupOrder(r.kind) === "HOLD");
  return regiments.map((r) => ({ ...r, order: order ?? (stalls ? "FLANK" : defaultGroupOrder(r.kind)) }));
}

export function isAggressiveBot(personality: BotPersonality): boolean {
  return personality === "BERSERKER_RAIDER" || personality === "FAITH_ZEALOT";
}

function battleStyle(personality: BotPersonality, side: BoardSide): BattleStyle {
  return side === 1 && !isAggressiveBot(personality)
    ? BATTLE_STYLES.STEADFAST_BUILDER
    : BATTLE_STYLES[personality];
}

export function botBattleDoctrine(
  personality: BotPersonality,
  terrain: CombatTerrainKind,
  regiments: readonly CombatRegimentInput[],
  side: BoardSide = 0
): BattleDoctrine {
  if (terrain === "DENSE_FOREST" && personality === "CUNNING_OPPORTUNIST") return "FOREST_AMBUSH";
  const { doctrine } = battleStyle(personality, side);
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
  const style = battleStyle(personality, side);
  const own = side === 0 ? input.attackers : input.defenders;
  const planned = own.map(({ x: _x, y: _y, ...r }) => ({
    ...r,
    order: BOARD_UNIT_STATS[r.kind].ranged ? style.ranged : style.melee
  }));
  const doctrine = botBattleDoctrine(personality, input.terrain, own, side);
  return deployLandBattle(
    side === 0
      ? { ...input, attackerDoctrine: doctrine, attackers: planned }
      : { ...input, defenderDoctrine: doctrine, defenders: planned }
  );
}
