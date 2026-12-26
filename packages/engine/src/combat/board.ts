import type { RegimentKind } from "../systems/warbands.js";
import { cellAt, cellPassable, generateBattleMap } from "./boardMap.js";
import type {
  BattleDoctrine,
  CombatRegimentInput,
  CombatTerrainKind,
  LandBattleInput,
  UnitFrame
} from "./types.js";

export const BOARD_W = 24;
export const BOARD_H = 12;
export const ATK_ZONE_MAX_X = 3;
export const DEF_ZONE_MIN_X = 20;
export const MAX_WAYPOINTS = 4;
const ROW_ORDER = [5, 6, 4, 7, 3, 8, 2, 9, 1, 10, 0, 11] as const;

export type BoardSide = 0 | 1;

export interface BoardUnitStats {
  readonly range: number;
  readonly speed: number;
  readonly ranged: boolean;
}

export const BOARD_UNIT_STATS: Readonly<Record<RegimentKind, BoardUnitStats>> = {
  HIRD_WARRIORS: { range: 0, speed: 34, ranged: false },
  SPEARMEN: { range: 0, speed: 30, ranged: false },
  SHIELDMAIDENS: { range: 0, speed: 38, ranged: false },
  VALKYRIE_GUARD: { range: 0, speed: 40, ranged: false },
  AXEMEN: { range: 0, speed: 35, ranged: false },
  HUSKARLS: { range: 0, speed: 28, ranged: false },
  BERSERKERS: { range: 0, speed: 44, ranged: false },
  ARCHERS: { range: 7, speed: 54, ranged: true },
  HUNTERS: { range: 8, speed: 54, ranged: true },
  OUTRIDERS: { range: 4, speed: 68, ranged: true },
  HEAVY_CAVALRY: { range: 0, speed: 64, ranged: false },
  SLEIPNIR_RIDERS: { range: 0, speed: 70, ranged: false },
  SCOUTS: { range: 4, speed: 62, ranged: true },
  SHIP_CREW: { range: 0, speed: 36, ranged: false },
  DRAKKAR_MARINES: { range: 0, speed: 40, ranged: false }
};

export function cellsPerTick(kind: RegimentKind): number {
  return Math.round((BOARD_UNIT_STATS[kind].speed * 6) / 10) / 10;
}

export function cellDistance(ax: number, ay: number, bx: number, by: number): number {
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
}

export function isAmbushing(
  terrain: CombatTerrainKind,
  doctrine: BattleDoctrine,
  fromAmbushStance = false
): boolean {
  if (doctrine !== "FOREST_AMBUSH") return false;
  if (terrain === "DENSE_FOREST") return true;
  return fromAmbushStance && (terrain === "LIGHT_FOREST" || terrain === "HILLS");
}

function ambushFlags(input: LandBattleInput): readonly [boolean, boolean] {
  return [
    isAmbushing(input.terrain, input.attackerDoctrine, input.attackerAmbushStance === true),
    isAmbushing(input.terrain, input.defenderDoctrine, false)
  ];
}

export function inDeployZone(side: BoardSide, ambush: boolean, x: number, y: number): boolean {
  if (!Number.isInteger(x) || !Number.isInteger(y)) return false;
  if (x < 0 || x >= BOARD_W || y < 0 || y >= BOARD_H) return false;
  const frameX = side === 0 ? x : BOARD_W - 1 - x;
  return frameX <= (ambush ? DEF_ZONE_MIN_X - 1 : ATK_ZONE_MAX_X);
}

export function startsHidden(input: LandBattleInput, side: BoardSide): boolean {
  const enemies = side === 0 ? input.defenders : input.attackers;
  return ambushFlags(input)[side] && !enemies.some((r) => r.kind === "SCOUTS");
}

export function deployLandBattle(input: LandBattleInput): LandBattleInput {
  const map = generateBattleMap(input);
  const occupied = new Set<number>();
  const ambush = ambushFlags(input);
  const sides = [input.attackers, input.defenders] as const;
  for (const side of [0, 1] as const) {
    for (const r of sides[side]) {
      if (r.targetId !== undefined && (r.targetId.length === 0 || r.targetId.length > 64)) {
        throw new Error(`Regiment ${r.id} has an invalid targetId length`);
      }
      if (r.waypoints) {
        if (r.waypoints.length > MAX_WAYPOINTS) {
          throw new Error(`Regiment ${r.id} has more than ${MAX_WAYPOINTS} waypoints`);
        }
        for (const wp of r.waypoints) {
          if (
            !Number.isInteger(wp.x) ||
            !Number.isInteger(wp.y) ||
            wp.x < 0 ||
            wp.x >= BOARD_W ||
            wp.y < 0 ||
            wp.y >= BOARD_H
          ) {
            throw new Error(`Regiment ${r.id} has an out-of-bounds waypoint`);
          }
          if (!cellPassable(cellAt(map, wp.x, wp.y))) {
            throw new Error(`Regiment ${r.id} has a waypoint on an impassable cell`);
          }
        }
      }
      if (r.x === undefined && r.y === undefined) continue;
      if (r.x === undefined || r.y === undefined) throw new Error(`Regiment ${r.id} needs both x and y`);
      if (!inDeployZone(side, ambush[side], r.x, r.y)) {
        throw new Error(`Regiment ${r.id} deploys outside its zone`);
      }
      if (!cellPassable(cellAt(map, r.x, r.y))) {
        throw new Error(`Regiment ${r.id} deploys on an impassable cell`);
      }
      const key = r.y * BOARD_W + r.x;
      if (occupied.has(key)) throw new Error(`Regiment ${r.id} shares a cell`);
      occupied.add(key);
    }
  }
  const placed = sides.map((regs, side) => {
    const pending = regs.filter((r) => r.x === undefined);
    const hasMelee = pending.some((r) => !BOARD_UNIT_STATS[r.kind].ranged);
    const front = ambush[side] ? DEF_ZONE_MIN_X - 1 : ATK_ZONE_MAX_X;
    return regs.map((r): CombatRegimentInput => {
      if (r.x !== undefined) return r;
      const start = hasMelee && BOARD_UNIT_STATS[r.kind].ranged ? front - 1 : front;
      for (let c = start; c >= 0; c--) {
        const x = side === 0 ? c : BOARD_W - 1 - c;
        const y = ROW_ORDER.find(
          (row) => !occupied.has(row * BOARD_W + x) && cellPassable(cellAt(map, x, row))
        );
        if (y !== undefined) {
          occupied.add(y * BOARD_W + x);
          return { ...r, x, y };
        }
      }
      throw new Error(`No free cell for regiment ${r.id}`);
    });
  });
  return { ...input, attackers: placed[0]!, defenders: placed[1]! };
}

export function visibleBoardUnits(
  units: readonly UnitFrame[],
  ownIds: ReadonlySet<string>
): readonly UnitFrame[] {
  return units.filter((u) => !u.fled && (ownIds.has(u.id) || !u.hidden));
}
