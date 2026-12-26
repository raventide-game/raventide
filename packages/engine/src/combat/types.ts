import type { TerrainType } from "../hex/terrain.js";
import type { Season } from "../state/types.js";
import type { RegimentKind } from "../systems/warbands.js";

export type CombatTerrainKind = Exclude<TerrainType, "DEEP_SEA">;

export const BATTLE_DOCTRINES = [
  "SHIELD_WALL",
  "HIT_AND_RUN",
  "WEDGE_CHARGE",
  "FOREST_AMBUSH",
  "FEIGNED_RETREAT"
] as const;

export type BattleDoctrine = (typeof BATTLE_DOCTRINES)[number];

export const GROUP_ORDERS = ["SKIRMISH", "FOCUS_RANGED", "HOLD", "FLANK"] as const;
export type GroupOrder = (typeof GROUP_ORDERS)[number];

export const UNIT_REACTIONS = [
  "ENGAGE_NEAREST",
  "PRESS_TARGET",
  "CHARGE_IN_REACH",
  "RETREAT_ON_CONTACT",
  "HOLD_GROUND",
  "AMBUSH_WAIT"
] as const;
export type UnitReaction = (typeof UNIT_REACTIONS)[number];

export const CELL_FEATURES = [
  "OPEN",
  "ROAD",
  "WOODS",
  "DENSE_WOODS",
  "HIGH_GROUND",
  "BOG",
  "FORD",
  "DEEP_WATER",
  "OBSTACLE",
  "WALL",
  "GATE"
] as const;
export type CellFeature = (typeof CELL_FEATURES)[number];

export interface BoardPoint {
  readonly x: number;
  readonly y: number;
}

export interface BattleMap {
  readonly width: number;
  readonly height: number;
  readonly cells: readonly CellFeature[];
}

export type DistanceBand = "FAR" | "MID" | "SKIRMISH" | "MELEE";
export type BattleWinner = "ATTACKER" | "DEFENDER" | "DRAW";

export interface CombatRegimentInput {
  readonly id: string;
  readonly kind: RegimentKind;
  readonly count: number;
  readonly maxCount: number;
  readonly xp: number;
  readonly gearTier: number;
  readonly order: GroupOrder;
  readonly x?: number;
  readonly y?: number;
  readonly attackBonusPct?: number;
  readonly defenseBonusPct?: number;
  readonly rangedBonusPct?: number;
  readonly moraleBonusBp?: number;
  readonly speedBonusPct?: number;
  readonly chargeBonusPct?: number;
  readonly casualtyReductionPct?: number;
  readonly reaction?: UnitReaction;
  readonly waypoints?: readonly BoardPoint[];
  readonly targetId?: string;
}

export interface LandBattleInput {
  readonly seed: number;
  readonly terrain: CombatTerrainKind;
  readonly season: Season;
  readonly attackerElevation: number;
  readonly defenderElevation: number;
  readonly riverCrossing: boolean;
  readonly fortificationPct: number;
  readonly defenderRationPenaltyPct: number;
  readonly attackerDoctrine: BattleDoctrine;
  readonly defenderDoctrine: BattleDoctrine;
  readonly attackers: readonly CombatRegimentInput[];
  readonly defenders: readonly CombatRegimentInput[];
  readonly defenderExhausted?: boolean;
  readonly attackerAmbushStance?: boolean;
  readonly attackerTerrain?: CombatTerrainKind;
  readonly hasRoad?: boolean;
  readonly riverBehindDefender?: boolean;
}

export interface ReplayFrame {
  readonly tick: number;
  readonly band: DistanceBand;
  readonly distanceBp: number;
  readonly phase: string;
  readonly attackerAlive: number;
  readonly defenderAlive: number;
  readonly attackerMoraleBp: number;
  readonly defenderMoraleBp: number;
  readonly attackerArrows: number;
  readonly defenderArrows: number;
  readonly attackerLosses: number;
  readonly defenderLosses: number;
  readonly summary: string;
  readonly units?: readonly UnitFrame[];
}

export type UnitAction = "IDLE" | "MOVE" | "SHOOT" | "MELEE" | "FLEE";

export interface UnitFrame {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly count: number;
  readonly routed: boolean;
  readonly fled: boolean;
  readonly hidden: boolean;
  readonly concealed?: boolean;
  readonly charging?: boolean;
  readonly action: UnitAction;
  readonly target?: string;
}

export interface RegimentOutcome {
  readonly id: string;
  readonly remainingCount: number;
  readonly kills: number;
  readonly xpGained: number;
  readonly routed: boolean;
  readonly remainingStaminaBp: number;
  readonly remainingMoraleBp: number;
}

export interface LandBattleResult {
  readonly winner: BattleWinner;
  readonly ticks: number;
  readonly attackerCasualties: number;
  readonly defenderCasualties: number;
  readonly skippedOpeningVolley: boolean;
  readonly attackers: readonly RegimentOutcome[];
  readonly defenders: readonly RegimentOutcome[];
  readonly frames: readonly ReplayFrame[];
}

// --- Naval Battle Types ---

export const SHIP_CLASSES = ["KARVE", "KNARR", "DRAKKAR"] as const;
export type ShipClass = (typeof SHIP_CLASSES)[number];

export const NAVAL_TACTICS = ["ARROW_EXCHANGE", "RAM", "GRAPPLE_AND_BOARD"] as const;
export type NavalTactic = (typeof NAVAL_TACTICS)[number];

export type NavalEnvironment = "COASTAL_FJORD" | "OPEN_SEA";

export interface NavalShipInput {
  readonly id: string;
  readonly shipClass: ShipClass;
  readonly hullHp: number;
  readonly maxHullHp: number;
  readonly crewCount: number;
  readonly crewMax: number;
  readonly crewXp: number;
  readonly gearTier: number;
}

export interface NavalBattleInput {
  readonly seed: number;
  readonly environment: NavalEnvironment;
  readonly season: Season;
  readonly attackerTactic: NavalTactic;
  readonly defenderTactic: NavalTactic;
  readonly attackers: readonly NavalShipInput[];
  readonly defenders: readonly NavalShipInput[];
}

export interface NavalShipOutcome {
  readonly id: string;
  readonly remainingHullHp: number;
  readonly remainingCrew: number;
  readonly sunk: boolean;
  readonly derelict: boolean;
  readonly xpGained: number;
}

export interface NavalBattleResult {
  readonly winner: BattleWinner;
  readonly ticks: number;
  readonly attackerShipsLost: number;
  readonly defenderShipsLost: number;
  readonly attackerCrewLost: number;
  readonly defenderCrewLost: number;
  readonly attackers: readonly NavalShipOutcome[];
  readonly defenders: readonly NavalShipOutcome[];
  readonly frames: readonly ReplayFrame[];
}
