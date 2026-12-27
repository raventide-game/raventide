import {
  ATK_ZONE_MAX_X,
  BOARD_H,
  BOARD_W,
  DEF_ZONE_MIN_X,
  cellAt,
  cellDistance,
  computeBattleStrengths,
  describeCellFeature,
  type BattleMap,
  type BattleWinner,
  type CombatRegimentInput,
  type CombatTerrainKind,
  type LandBattleInput,
  type Season,
  type UnitReaction
} from "@raventide/engine";

export const REACTION_LABELS: Readonly<
  Record<UnitReaction, { readonly name: string; readonly short: string; readonly hint: string }>
> = {
  ENGAGE_NEAREST: {
    name: "Target Closest",
    short: "Closest",
    hint: "Follows route until an enemy gets close (3 cells or bow range), then engages the nearest threat."
  },
  PRESS_TARGET: {
    name: "Push to Target",
    short: "Push Target",
    hint: "Pushes through toward its main target (or enemy bows), ignoring side foes unless blocked. +10% morale steadiness, -10% vs flankers."
  },
  CHARGE_IN_REACH: {
    name: "Charge in Reach",
    short: "Charge",
    hint: "Melee stance: surges into a 3-tick charge (+25% speed, +25% first hit, +160 shock) as soon as a visible enemy comes within 5 cells."
  },
  RETREAT_ON_CONTACT: {
    name: "Retreat on Contact",
    short: "Retreat",
    hint: "Falls back when an enemy closes within 3 cells. Bows shoot while retreating; melee pulls back up to 3 steps then fights."
  },
  HOLD_GROUND: {
    name: "Hold Ground",
    short: "Hold Ground",
    hint: "Moves to its final waypoint and holds position braced (+18% defense, halves enemy charges). Retaliates if shelled unanswered."
  },
  AMBUSH_WAIT: {
    name: "Lie in Wait",
    short: "Ambush Wait",
    hint: "Holds still and holds fire in woods until an enemy comes within 3–4 cells, then springs out (+25% first strike, +200 shock)."
  }
};

export function terrainSummaryLine(
  map: BattleMap,
  x: number,
  y: number,
  terrain: CombatTerrainKind
): string {
  const f = cellAt(map, x, y);
  const info = describeCellFeature(f, terrain);
  return `Col ${x + 1}, Row ${y + 1} · ${info.label}: ${info.summary}`;
}

export function boardPaletteClass(terrain: CombatTerrainKind, season?: Season): string {
  const biome = terrain.toLowerCase().replace(/_/g, "-");
  const seasonCls = season ? `season-${season.toLowerCase()}` : "season-summer";
  return `biome-${biome} ${seasonCls}`;
}

export type SceneryType = "tree" | "hill" | "peak" | "field" | "shore" | "house" | "snow" | "river" | "wall";

export interface SceneryFeature {
  readonly type: SceneryType;
  readonly x: number;
  readonly y: number;
}

export interface SceneryContext {
  readonly riverCrossing: boolean;
  readonly walls: boolean;
  readonly river?: boolean | undefined;
  readonly elevation: readonly [number, number];
}

const TERRAIN_SCENERY: Readonly<Record<CombatTerrainKind, readonly (readonly [SceneryType, number])[]>> = {
  COAST: [["shore", 7], ["hill", 2]],
  FARMLAND: [["field", 7], ["tree", 4]],
  LIGHT_FOREST: [["tree", 16]],
  DENSE_FOREST: [["tree", 40]],
  HILLS: [["hill", 11], ["tree", 3]],
  MOUNTAINS: [["peak", 9], ["hill", 4]],
  TUNDRA: [["snow", 12], ["hill", 2]],
  SETTLEMENT: [["house", 6], ["field", 3]]
};

function spread(type: SceneryType, count: number, from: number, width: number, salt: number): SceneryFeature[] {
  return Array.from({ length: count }, (_, i) => ({
    type,
    x: from + (((i * 37 + salt * 11) % 97) / 97) * width,
    y: 0.6 + (((i * 61 + salt * 29) % 89) / 89) * (BOARD_H - 1.2)
  }));
}

export function sceneryFor(terrain: CombatTerrainKind, context: SceneryContext): readonly SceneryFeature[] {
  const features = TERRAIN_SCENERY[terrain].flatMap(([type, count], i) =>
    spread(type, count, 0.6, BOARD_W - 1.2, i + 1)
  );
  const [attacker, defender] = context.elevation;
  if (attacker !== defender) {
    const side = attacker > defender ? 0 : 1;
    features.push(...spread("hill", 4, side === 0 ? 0.8 : BOARD_W - 4.8, 4, side + 7));
  }
  if (context.riverCrossing || context.river) {
    const bed = context.riverCrossing ? BOARD_W / 2 : BOARD_W - 1;
    const bend = context.riverCrossing ? 0.7 : 0.4;
    for (let y = 0; y <= BOARD_H; y++) features.push({ type: "river", x: bed + (y % 4 < 2 ? 0 : bend), y });
  }
  if (context.walls) {
    for (let y = 0; y < BOARD_H; y++) features.push({ type: "wall", x: DEF_ZONE_MIN_X - 0.5, y: y + 0.5 });
  }
  return features;
}

export interface FrontLine {
  readonly side: 0 | 1;
  readonly x: number;
}

export function frontLines(attackerAmbush: boolean, defenderAmbush: boolean, enemyVisible: boolean): readonly FrontLine[] {
  const depth = (ambush: boolean) => (ambush ? DEF_ZONE_MIN_X - 1 : ATK_ZONE_MAX_X) + 1;
  const own: FrontLine = { side: 0, x: depth(attackerAmbush) };
  return enemyVisible ? [own, { side: 1, x: BOARD_W - depth(defenderAmbush) }] : [own];
}

export function lineGap(
  markers: readonly { readonly side: 0 | 1; readonly x: number; readonly y: number }[]
): number | null {
  let best: number | null = null;
  for (const a of markers) {
    if (a.side !== 0) continue;
    for (const b of markers) {
      if (b.side !== 1) continue;
      const cells = cellDistance(a.x, a.y, b.x, b.y);
      if (best === null || cells < best) best = cells;
    }
  }
  return best;
}

export function concealHidden<T extends { readonly id: string }>(
  rows: readonly T[],
  hidden: ReadonlySet<string>
): { readonly shown: readonly T[]; readonly concealed: boolean } {
  const shown = rows.filter((r) => !hidden.has(r.id));
  return { shown, concealed: shown.length < rows.length };
}

export function battleHeadline(winner: BattleWinner): { readonly title: string; readonly tone: "win" | "loss" | "draw" } {
  if (winner === "ATTACKER") return { title: "Victory!", tone: "win" };
  if (winner === "DEFENDER") return { title: "Defeat!", tone: "loss" };
  return { title: "Stalemate!", tone: "draw" };
}

export interface OutcomePreview {
  readonly verdict: "Likely victory" | "Even fight" | "Likely defeat" | "Unknown";
  readonly why: string;
}

export function outcomePreview(input: LandBattleInput, enemyHidden: boolean): OutcomePreview {
  if (enemyHidden) return { verdict: "Unknown", why: "The enemy is hidden, so there is nothing to compare." };
  const unscouted = (rows: readonly CombatRegimentInput[]) => rows.map((r) => ({ ...r, xp: 0, gearTier: 0 }));
  const { attacker, defender } = computeBattleStrengths({
    ...input,
    attackers: input.attackers,
    defenders: unscouted(input.defenders)
  });
  const share = Math.round((attacker / defender) * 100);
  const modifiers = [
    input.fortificationPct > 0 ? "enemy walls" : "",
    input.riverCrossing ? "your river crossing" : "",
    input.defenderElevation > input.attackerElevation ? "enemy high ground" : "",
    input.defenderRationPenaltyPct > 0 ? "enemy hunger" : ""
  ].filter(Boolean);
  return {
    verdict: share >= 125 ? "Likely victory" : share <= 80 ? "Likely defeat" : "Even fight",
    why:
      `Your strength is about ${share}% of the enemy's, from soldiers, your gear & veterans, and unit types` +
      (modifiers.length > 0 ? `, with ${modifiers.join(", ")}` : "") +
      ". Enemy experience, gear, doctrine and orders are not counted."
  };
}

export function percent(part: number, total: number): number {
  return total > 0 ? Math.min(100, Math.round((part / total) * 100)) : 0;
}
