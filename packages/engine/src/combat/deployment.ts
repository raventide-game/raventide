import type { BotPersonality } from "../state/types.js";
import {
  ATK_ZONE_MAX_X,
  BOARD_H,
  BOARD_UNIT_STATS,
  BOARD_W,
  DEF_ZONE_MIN_X,
  deployLandBattle,
  isAmbushing,
  type BoardSide
} from "./board.js";
import { cellAt, cellBlocksLos, cellPassable, generateBattleMap } from "./boardMap.js";
import type {
  BattleDoctrine,
  BattleMap,
  CombatRegimentInput,
  CombatTerrainKind,
  GroupOrder,
  LandBattleInput,
  UnitReaction
} from "./types.js";

interface BattleStyle {
  readonly doctrine: BattleDoctrine;
  readonly melee: GroupOrder;
  readonly ranged: GroupOrder;
  readonly meleeReaction: UnitReaction;
  readonly rangedReaction: UnitReaction;
}

const BATTLE_STYLES: Readonly<Record<BotPersonality, BattleStyle>> = {
  BERSERKER_RAIDER: {
    doctrine: "WEDGE_CHARGE",
    melee: "FLANK",
    ranged: "SKIRMISH",
    meleeReaction: "CHARGE_IN_REACH",
    rangedReaction: "ENGAGE_NEAREST"
  },
  CUNNING_OPPORTUNIST: {
    doctrine: "FEIGNED_RETREAT",
    melee: "FLANK",
    ranged: "FOCUS_RANGED",
    meleeReaction: "PRESS_TARGET",
    rangedReaction: "RETREAT_ON_CONTACT"
  },
  MERCHANT_JARL: {
    doctrine: "HIT_AND_RUN",
    melee: "HOLD",
    ranged: "SKIRMISH",
    meleeReaction: "HOLD_GROUND",
    rangedReaction: "RETREAT_ON_CONTACT"
  },
  STEADFAST_BUILDER: {
    doctrine: "SHIELD_WALL",
    melee: "HOLD",
    ranged: "FOCUS_RANGED",
    meleeReaction: "HOLD_GROUND",
    rangedReaction: "HOLD_GROUND"
  },
  FAITH_ZEALOT: {
    doctrine: "WEDGE_CHARGE",
    melee: "FLANK",
    ranged: "FOCUS_RANGED",
    meleeReaction: "CHARGE_IN_REACH",
    rangedReaction: "ENGAGE_NEAREST"
  }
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
  side: BoardSide = 0,
  fromAmbushStance = false
): BattleDoctrine {
  if (
    (terrain === "DENSE_FOREST" && personality === "CUNNING_OPPORTUNIST") ||
    (side === 0 && fromAmbushStance && isAmbushing(terrain, "FOREST_AMBUSH", true))
  ) {
    return "FOREST_AMBUSH";
  }
  const { doctrine } = battleStyle(personality, side);
  if (doctrine === "HIT_AND_RUN" && !regiments.some((r) => BOARD_UNIT_STATS[r.kind].ranged)) {
    return "SHIELD_WALL";
  }
  return doctrine;
}

function findFordRows(map: BattleMap): ReadonlySet<number> {
  const rows = new Set<number>();
  for (let y = 0; y < BOARD_H; y++) {
    for (let x = 8; x <= 15; x++) {
      const f = cellAt(map, x, y);
      if (f === "FORD" || f === "ROAD") {
        rows.add(y);
        break;
      }
    }
  }
  return rows;
}

function scoreDeployCell(
  map: BattleMap,
  side: BoardSide,
  ranged: boolean,
  x: number,
  y: number,
  fortified: boolean,
  riverCrossing: boolean,
  fordRows: ReadonlySet<number>
): number {
  const f = cellAt(map, x, y);
  let score = 0;
  // Prefer centered rows slightly for cohesive lines
  score -= Math.abs(y - 5.5) * 2;
  const frontX = side === 0 ? ATK_ZONE_MAX_X : DEF_ZONE_MIN_X;
  const distFromFront = Math.abs(x - frontX);

  if (ranged) {
    // Ranged prefers one column back, high ground, or woods cover
    score -= Math.abs(distFromFront - 1) * 5;
    if (f === "HIGH_GROUND") score += 28;
    if (f === "WOODS" || f === "DENSE_WOODS") score += 16;
    if (fortified && side === 1 && x === DEF_ZONE_MIN_X && cellAt(map, 19, y) === "WALL") score += 20;
    // Penalize ranged cells whose forward neighbor blocks line of sight
    const fwdX = side === 0 ? x + 1 : x - 1;
    if (fwdX >= 0 && fwdX < BOARD_W && cellBlocksLos(cellAt(map, fwdX, y))) {
      score -= 30;
    }
    if (riverCrossing && fordRows.has(y)) score += 12;
  } else {
    // Melee prefers front column, high ground, woods, or directly backing a gate
    score -= distFromFront * 8;
    if (f === "HIGH_GROUND") score += 22;
    if (f === "WOODS" || f === "DENSE_WOODS") score += 14;
    if (fortified && side === 1 && x === DEF_ZONE_MIN_X && cellAt(map, 19, y) === "GATE") score += 35;
    if (riverCrossing && fordRows.has(y)) score += 20;
  }
  if (f === "BOG" || f === "FORD") score -= 25;
  return score;
}

export function applyBotBattlePlan(
  input: LandBattleInput,
  side: BoardSide,
  personality: BotPersonality
): LandBattleInput {
  const style = battleStyle(personality, side);
  const own = side === 0 ? input.attackers : input.defenders;
  const fromAmbushStance = side === 0 && input.attackerAmbushStance === true;
  const doctrine = botBattleDoctrine(personality, input.terrain, own, side, fromAmbushStance);
  const ambush = isAmbushing(input.terrain, doctrine, fromAmbushStance);

  const map = generateBattleMap(input);
  const fordRows = input.riverCrossing ? findFordRows(map) : new Set<number>();
  const used = new Set<number>();
  const others = side === 0 ? input.defenders : input.attackers;
  for (const r of others) {
    if (r.x !== undefined && r.y !== undefined) {
      used.add(r.y * BOARD_W + r.x);
    }
  }

  const pickCell = (ranged: boolean): { x: number; y: number } | null => {
    if (ambush) return null; // Let deployLandBattle place ambushers near front line cleanly
    const xLo = side === 0 ? 0 : DEF_ZONE_MIN_X;
    const xHi = side === 0 ? ATK_ZONE_MAX_X : BOARD_W - 1;
    let best: { x: number; y: number; score: number } | null = null;
    for (let x = xLo; x <= xHi; x++) {
      for (let y = 0; y < BOARD_H; y++) {
        const key = y * BOARD_W + x;
        if (used.has(key) || !cellPassable(cellAt(map, x, y))) continue;
        const score = scoreDeployCell(
          map,
          side,
          ranged,
          x,
          y,
          input.fortificationPct > 0,
          input.riverCrossing,
          fordRows
        );
        if (!best || score > best.score) {
          best = { x, y, score };
        }
      }
    }
    if (best) {
      used.add(best.y * BOARD_W + best.x);
      return { x: best.x, y: best.y };
    }
    return null;
  };

  const planned = own.map(({ x: _x, y: _y, reaction: _rx, waypoints: _wp, targetId: _tid, ...r }) => {
    const ranged = BOARD_UNIT_STATS[r.kind].ranged;
    const order = ranged ? style.ranged : style.melee;
    let reaction: UnitReaction;
    if (ambush && side === 1) {
      // Hidden forest ambush defenders hold in place until enemy walks into them
      reaction = "AMBUSH_WAIT";
    } else if (side === 1 && input.fortificationPct > 0) {
      // Defenders behind walls hold gates and parapets instead of charging blindly outside
      reaction = "HOLD_GROUND";
    } else if (side === 1 && input.riverCrossing && !ranged) {
      // Melee defenders hold river fords rather than wading across into attackers
      reaction = "HOLD_GROUND";
    } else {
      reaction = ranged ? style.rangedReaction : style.meleeReaction;
      // Attackers without waypoints must never stall in HOLD_GROUND or AMBUSH_WAIT
      if (side === 0 && (reaction === "HOLD_GROUND" || reaction === "AMBUSH_WAIT")) {
        reaction = ranged ? "RETREAT_ON_CONTACT" : "ENGAGE_NEAREST";
      }
    }
    const pos = pickCell(ranged);
    return {
      ...r,
      order,
      reaction,
      ...(pos ? pos : {})
    };
  });

  return deployLandBattle(
    side === 0
      ? { ...input, attackerDoctrine: doctrine, attackers: planned }
      : { ...input, defenderDoctrine: doctrine, defenders: planned }
  );
}
