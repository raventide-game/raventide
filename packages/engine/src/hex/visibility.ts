import { hexDistanceCoords, type AxialCoord } from "./coords.js";
import { TERRAIN_SPECS } from "./terrain.js";
import type { HexMap } from "../maps/grid.js";
import type { ElevationTier } from "../maps/schema.js";
import type { FactionId } from "../state/types.js";
import type { Warband } from "../systems/warbands.js";

export const VISIBILITY_UNEXPLORED = 0 as const;
export const VISIBILITY_FOG = 1 as const;
export const VISIBILITY_VISIBLE = 2 as const;

export type VisibilityTier =
  | typeof VISIBILITY_UNEXPLORED
  | typeof VISIBILITY_FOG
  | typeof VISIBILITY_VISIBLE;

export type VisibilityLabel = "UNEXPLORED" | "FOG" | "VISIBLE";

export function visibilityTierLabel(tier: number): VisibilityLabel {
  if (tier === VISIBILITY_VISIBLE) return "VISIBLE";
  if (tier === VISIBILITY_FOG) return "FOG";
  return "UNEXPLORED";
}

export interface ObserverSpec {
  readonly coord: AxialCoord;
  readonly clearRange: number;
  readonly fogRange: number;
  readonly detectsStealth: boolean;
  readonly elevation: ElevationTier;
}

export interface FactionVisibility {
  /** Per-tile tier (0 = UNEXPLORED, 1 = FOG, 2 = VISIBLE), indexed by map.tiles index. */
  readonly tiers: Uint8Array;
  /** Per-tile stealth detection flag (1 = hidden units in Dense Forest are revealed). */
  readonly stealthDetected: Uint8Array;
  /** Canonical sorted tile indices of all explored tiles (FOG or VISIBLE). */
  readonly exploredIndices: readonly number[];
}

/** Swappable hot-path interface for 3-tier Fog of War & LoS (M2). */
export interface IVisibilityEngine {
  readonly backend: "ts" | "wasm";
  computeVisibility(
    map: HexMap,
    prevExploredIndices: readonly number[],
    observers: readonly ObserverSpec[]
  ): FactionVisibility;
}

/**
 * Rounds an exact integer numerator `n` divided by positive even denominator `d`
 * to the nearest integer (deterministic, zero float).
 */
function roundIntDiv(n: number, d: number): number {
  const half = d >> 1;
  return Math.trunc((n + (n >= 0 ? half : -half)) / d);
}

/**
 * Checks whether an exact-integer cube-lerped hex line with symmetric tie-break
 * nudge (`nudgeSign` in {+1, -1}) is unobstructed from `from` to `to`.
 *
 * Uses exact integer denominator `12 * d` with nudge `(+1, +2, -3) * nudgeSign`
 * so `Q + R + S === 0` holds identically and no coordinate ever lands on an exact
 * half-integer tie, guaranteeing cross-platform bit-exact determinism.
 */
function isNudgedLineClear(
  map: HexMap,
  q0: number,
  r0: number,
  s0: number,
  dq: number,
  dr: number,
  ds: number,
  dist: number,
  observerElevation: ElevationTier,
  nudgeSign: 1 | -1
): boolean {
  const denom = 12 * dist;
  const nq = nudgeSign;
  const nr = 2 * nudgeSign;
  const ns = -3 * nudgeSign;

  for (let k = 1; k < dist; k++) {
    const numQ = 12 * (q0 * dist + dq * k) + nq;
    const numR = 12 * (r0 * dist + dr * k) + nr;
    const numS = 12 * (s0 * dist + ds * k) + ns;

    let rq = roundIntDiv(numQ, denom);
    let rr = roundIntDiv(numR, denom);
    const rs = roundIntDiv(numS, denom);

    if (rq + rr + rs !== 0) {
      const errQ = Math.abs(rq * denom - numQ);
      const errR = Math.abs(rr * denom - numR);
      const errS = Math.abs(rs * denom - numS);
      if (errQ > errR && errQ > errS) {
        rq = -rr - rs;
      } else if (errR > errS) {
        rr = -rq - rs;
      }
    }

    const idx = map.getTileIndex(rq, rr);
    if (idx === -1) {
      continue;
    }
    const tile = map.tiles[idx]!;
    if (TERRAIN_SPECS[tile.terrain].blocksLos && tile.elevation >= observerElevation) {
      return false;
    }
  }
  return true;
}

/**
 * Pure exact-integer Line-of-Sight check between two tile indices.
 * Adjacent tiles (dist <= 1) are always visible. Blocking tiles (Dense Forest,
 * Mountains) are visible themselves but block LoS to tiles beyond them unless
 * the observer stands at a strictly higher elevation tier (e.g., Hills over Dense Forest).
 */
export function hasLineOfSight(
  map: HexMap,
  fromIdx: number,
  toIdx: number,
  observerElevation?: ElevationTier
): boolean {
  if (fromIdx < 0 || toIdx < 0 || fromIdx >= map.tiles.length || toIdx >= map.tiles.length) {
    return false;
  }
  if (fromIdx === toIdx) {
    return true;
  }
  const q0 = map.tileQ[fromIdx]!;
  const r0 = map.tileR[fromIdx]!;
  const q1 = map.tileQ[toIdx]!;
  const r1 = map.tileR[toIdx]!;

  const dist = hexDistanceCoords(q0, r0, q1, r1);
  if (dist <= 1) {
    return true;
  }

  const elev = observerElevation ?? map.tiles[fromIdx]!.elevation;
  const s0 = -q0 - r0;
  const s1 = -q1 - r1;
  const dq = q1 - q0;
  const dr = r1 - r0;
  const ds = s1 - s0;

  return (
    isNudgedLineClear(map, q0, r0, s0, dq, dr, ds, dist, elev, 1) ||
    isNudgedLineClear(map, q0, r0, s0, dq, dr, ds, dist, elev, -1)
  );
}

export function computeFactionVisibility(
  map: HexMap,
  prevExploredIndices: readonly number[],
  observers: readonly ObserverSpec[]
): FactionVisibility {
  const tileCount = map.tiles.length;
  const tiers = new Uint8Array(tileCount);
  const stealthDetected = new Uint8Array(tileCount);

  for (let i = 0; i < prevExploredIndices.length; i++) {
    const idx = prevExploredIndices[i]!;
    if (idx >= 0 && idx < tileCount) {
      tiers[idx] = VISIBILITY_FOG;
    }
  }

  const mapMaxSpan = Math.max(0, map.maxQ - map.minQ + (map.maxR - map.minR));

  for (let o = 0; o < observers.length; o++) {
    const obs = observers[o]!;
    const originIdx = map.getTileIndex(obs.coord.q, obs.coord.r);
    if (originIdx === -1) continue;

    const clearRange = Number.isFinite(obs.clearRange)
      ? obs.clearRange
      : obs.clearRange === Number.POSITIVE_INFINITY
        ? mapMaxSpan
        : -1;
    const fogRange = Number.isFinite(obs.fogRange)
      ? obs.fogRange
      : obs.fogRange === Number.POSITIVE_INFINITY
        ? mapMaxSpan
        : -1;
    const rawMaxRange = Math.max(clearRange, fogRange);
    if (rawMaxRange < 0) continue;

    const maxRange = Math.max(0, Math.min(mapMaxSpan, Math.floor(rawMaxRange)));
    const oq = obs.coord.q;
    const or = obs.coord.r;

    for (let dq = -maxRange; dq <= maxRange; dq++) {
      const rMin = Math.max(-maxRange, -dq - maxRange);
      const rMax = Math.min(maxRange, -dq + maxRange);
      for (let dr = rMin; dr <= rMax; dr++) {
        const targetIdx = map.getTileIndex(oq + dq, or + dr);
        if (targetIdx === -1) continue;

        const dist = (Math.abs(dq) + Math.abs(dq + dr) + Math.abs(dr)) >> 1;
        if (dist > maxRange) continue;

        if (!hasLineOfSight(map, originIdx, targetIdx, obs.elevation)) {
          continue;
        }

        if (dist <= clearRange) {
          tiers[targetIdx] = VISIBILITY_VISIBLE;
          if (obs.detectsStealth || dist <= 1) {
            stealthDetected[targetIdx] = 1;
          }
        } else if (dist <= fogRange && tiers[targetIdx] === VISIBILITY_UNEXPLORED) {
          tiers[targetIdx] = VISIBILITY_FOG;
        }
      }
    }
  }

  const exploredIndices: number[] = [];
  for (let i = 0; i < tileCount; i++) {
    if (tiers[i]! >= VISIBILITY_FOG) {
      exploredIndices.push(i);
    }
  }

  return {
    tiers,
    stealthDetected,
    exploredIndices
  };
}

export function isWarbandVisibleToFaction(
  map: HexMap,
  warband: Warband,
  viewerFactionId: FactionId,
  visibility: FactionVisibility
): boolean {
  if (warband.factionId === viewerFactionId) {
    return true;
  }
  const tileIdx = map.getTileIndex(warband.coord.q, warband.coord.r);
  if (tileIdx === -1) {
    return false;
  }
  if (visibility.tiers[tileIdx] !== VISIBILITY_VISIBLE) {
    return false;
  }
  const tile = map.tiles[tileIdx]!;
  if (!warband.embarked && TERRAIN_SPECS[tile.terrain].hidesUnits) {
    return visibility.stealthDetected[tileIdx] === 1;
  }
  return true;
}

export class TsVisibilityEngine implements IVisibilityEngine {
  readonly backend = "ts" as const;

  computeVisibility(
    map: HexMap,
    prevExploredIndices: readonly number[],
    observers: readonly ObserverSpec[]
  ): FactionVisibility {
    return computeFactionVisibility(map, prevExploredIndices, observers);
  }
}
