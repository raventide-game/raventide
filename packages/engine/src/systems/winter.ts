import { hexDistance } from "../hex/coords.js";
import { Xoshiro128StarStar } from "../prng.js";
import { seasonIndexForMonth, MONTHS_PER_SEASON } from "../state/calendar.js";
import { SEASONS, type FactionState, type GameState, type TurnEvent } from "../state/types.js";
import type { Settlement } from "./economy.js";
import { applyRegimentLosses } from "./expeditions.js";
import { computeFactionWinterDisasterBonuses } from "./progression.js";
import { getWarbandStance, WARBAND_STANCE_SPECS, type Warband } from "./warbands.js";

export const WINTER_DISASTERS = ["BLIZZARD", "SEA_ICE", "HARD_FROST"] as const;
export type WinterDisaster = (typeof WINTER_DISASTERS)[number];
export type WinterSeverity = "MILD" | "HARSH";

export const WINTER_CONSTANTS = {
  harshChancePct: 35,
  mildDisasterChancePct: 60,
  blizzardLossPct: 8,
  frostFoodLossPct: 15,
  shelterRadius: 2
} as const;

export const AUTUMN_START_MONTH = SEASONS.indexOf("Autumn") * MONTHS_PER_SEASON;
const WINTER_START_MONTH = SEASONS.indexOf("Winter") * MONTHS_PER_SEASON;

function winterPlan(seed: number, year: number): { severity: WinterSeverity; byMonth: Map<number, WinterDisaster> } {
  const rng = Xoshiro128StarStar.fromSeed((seed ^ Math.imul(year + 1, 0x9e3779b1) ^ 0x57494e54) >>> 0);
  const severity: WinterSeverity = rng.nextInt(100) < WINTER_CONSTANTS.harshChancePct ? "HARSH" : "MILD";
  const count = severity === "HARSH" ? 2 : rng.nextInt(100) < WINTER_CONSTANTS.mildDisasterChancePct ? 1 : 0;
  const kinds = [...WINTER_DISASTERS];
  const months = [0, 1, 2].map((m) => WINTER_START_MONTH + m);
  const byMonth = new Map<number, WinterDisaster>();
  for (let i = 0; i < count; i++) {
    byMonth.set(months.splice(rng.nextInt(months.length), 1)[0]!, kinds.splice(rng.nextInt(kinds.length), 1)[0]!);
  }
  return { severity, byMonth };
}

export function getWinterSeverity(seed: number, year: number): WinterSeverity {
  return winterPlan(seed, year).severity;
}

export function getWinterDisaster(seed: number, year: number, monthIndex: number): WinterDisaster | null {
  if (SEASONS[seasonIndexForMonth(monthIndex)] !== "Winter") return null;
  return winterPlan(seed, year).byMonth.get(monthIndex) ?? null;
}

/** True when no voyage or expedition can depart this month. Also used by the client UI. */
export function isSeaIced(state: Pick<GameState, "seed" | "year" | "monthIndex">): boolean {
  return getWinterDisaster(state.seed, state.year, state.monthIndex) === "SEA_ICE";
}

export function applyWinterDisaster(
  state: Pick<GameState, "seed" | "year" | "monthIndex" | "turn">,
  factionMap: ReadonlyMap<string, FactionState>,
  settlements: Settlement[],
  warbands: Warband[],
  sieges: readonly { readonly settlementId: string }[],
  events: TurnEvent[]
): void {
  const disaster = getWinterDisaster(state.seed, state.year, state.monthIndex);
  if (disaster === "BLIZZARD") {
    const lost = new Map<string, number>();
    for (let i = warbands.length - 1; i >= 0; i--) {
      const w = warbands[i]!;
      if (WARBAND_STANCE_SPECS[getWarbandStance(w)].winterAttritionImmune) continue;
      const wbFaction = factionMap.get(w.factionId);
      const wbWinter = wbFaction ? computeFactionWinterDisasterBonuses(wbFaction) : null;
      const shelterRadius = WINTER_CONSTANTS.shelterRadius + (wbWinter?.shelterRadiusBonus ?? 0);
      const sheltered = settlements.some(
        (s) => s.factionId === w.factionId && hexDistance(s.coord, w.coord) <= shelterRadius
      );
      if (sheltered) continue;
      const lossPct = Math.max(
        1,
        Math.floor((WINTER_CONSTANTS.blizzardLossPct * (wbWinter?.blizzardLossScalePct ?? 100)) / 100)
      );
      const next = applyRegimentLosses(w, lossPct);
      const men = w.regiments.reduce((n, r, j) => n + r.count - next.regiments[j]!.count, 0);
      if (men === 0) continue;
      const surviving = next.regiments.filter((r) => r.count > 0);
      if (surviving.length === 0) {
        warbands.splice(i, 1);
      } else {
        warbands[i] = { ...next, regiments: surviving };
      }
      lost.set(w.factionId, (lost.get(w.factionId) ?? 0) + men);
    }
    for (const [factionId, men] of lost) {
      events.push({
        turn: state.turn,
        kind: "BLIZZARD",
        factionId,
        message: `${factionMap.get(factionId)!.name} lost ${men} men to a blizzard`
      });
    }
  } else if (disaster === "HARD_FROST") {
    const spoiledByFaction = new Map<string, number>();
    for (let i = 0; i < settlements.length; i++) {
      const s = settlements[i]!;
      if (s.buildings.some((b) => b.kind === "GRANARY")) continue;
      if (sieges.some((g) => g.settlementId === s.id)) continue;
      const spoiled = Math.floor((s.food * WINTER_CONSTANTS.frostFoodLossPct) / 100);
      if (spoiled === 0) continue;
      settlements[i] = { ...s, food: s.food - spoiled };
      spoiledByFaction.set(s.factionId, (spoiledByFaction.get(s.factionId) ?? 0) + spoiled);
    }
    for (const [factionId, spoiled] of spoiledByFaction) {
      events.push({
        turn: state.turn,
        kind: "HARD_FROST",
        factionId,
        message: `${factionMap.get(factionId)!.name} lost ${spoiled} food to a hard frost`
      });
    }
  }
}

export function announceWinter(
  seed: number,
  year: number,
  monthIndex: number,
  turn: number,
  events: TurnEvent[]
): void {
  if (monthIndex === AUTUMN_START_MONTH) {
    const harsh = getWinterSeverity(seed, year) === "HARSH";
    events.push({
      turn,
      kind: "WINTER_OMEN",
      message: harsh ? "The omens foretell a harsh winter" : "The omens foretell a mild winter"
    });
  }
  if (getWinterDisaster(seed, year, monthIndex) === "SEA_ICE") {
    events.push({ turn, kind: "SEA_ICE", message: "Sea ice locks the harbours: no ship can depart" });
  }
}
