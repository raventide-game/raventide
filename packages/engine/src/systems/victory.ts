import type { FactionId, FactionState } from "../state/types.js";
import type { Settlement } from "./economy.js";
import type { DiplomaticRelation } from "./diplomacy.js";
import { FAITH_PATHS } from "./religion.js";

export const VICTORY_PATHS = ["HIGH_KING", "FAITH_HEGEMONY", "SAGA_OF_RENOWN"] as const;
export type VictoryPath = (typeof VICTORY_PATHS)[number];

export const VICTORY_PATH_LABELS: Readonly<Record<VictoryPath, string>> = {
  HIGH_KING: "High King",
  FAITH_HEGEMONY: "Faith Hegemony",
  SAGA_OF_RENOWN: "Saga of Renown"
};

export const DEFAULT_RENOWN_TARGET = 3000;
const SMALL_GAME_RENOWN_TARGET = 2000;
export const VICTORY_TURN_LIMIT = 480;

export interface VictoryRules {
  readonly highKing: boolean;
  readonly faithHegemony: boolean;
  readonly sagaOfRenown: boolean;
  readonly renownTarget: number;
}

export interface VictoryConfig {
  readonly highKing?: boolean;
  readonly faithHegemony?: boolean;
  readonly sagaOfRenown?: boolean;
  readonly renownTarget?: number;
}

export interface VictoryResult {
  readonly factionId: FactionId;
  readonly path: VictoryPath;
  readonly turn: number;
}

export interface VictoryInput {
  readonly turn: number;
  readonly rules: VictoryRules;
  readonly factions: readonly FactionState[];
  readonly settlements: readonly Settlement[];
  readonly relations: readonly DiplomaticRelation[];
}

export function defaultRenownTarget(factionCount: number): number {
  return factionCount < 4 ? SMALL_GAME_RENOWN_TARGET : DEFAULT_RENOWN_TARGET;
}

function winsByHolds(count: number, total: number): boolean {
  return 2 * count > total && count >= Math.min(3, total);
}

export function resolveVictoryRules(
  config: VictoryConfig | undefined,
  factionCount: number
): VictoryRules {
  const rules: VictoryRules = {
    highKing: config?.highKing ?? true,
    faithHegemony: config?.faithHegemony ?? true,
    sagaOfRenown: config?.sagaOfRenown ?? true,
    renownTarget: config?.renownTarget ?? defaultRenownTarget(factionCount)
  };
  if (!Number.isSafeInteger(rules.renownTarget) || rules.renownTarget < 1) {
    throw new RangeError(
      `renownTarget must be a positive safe integer, got ${rules.renownTarget}`
    );
  }
  if (!rules.highKing && !rules.faithHegemony && !rules.sagaOfRenown) {
    throw new Error("At least one victory path must be enabled");
  }
  return rules;
}

export function evaluateVictory(input: VictoryInput): VictoryResult | null {
  const { turn, rules, factions, settlements, relations } = input;
  const owned = new Map<FactionId, number>();
  const settled = new Set<FactionId>();
  for (const f of factions) owned.set(f.id, 0);
  let total = 0;
  for (const s of settlements) {
    settled.add(s.factionId);
    if (s.kind !== undefined) continue;
    total += 1;
    owned.set(s.factionId, (owned.get(s.factionId) ?? 0) + 1);
  }

  if (rules.highKing && total > 0) {
    for (const f of factions) {
      let count = owned.get(f.id) ?? 0;
      for (const rel of relations) {
        if (rel.status !== "WAR" && rel.overlordId === f.id && rel.vassalId !== null) {
          count += owned.get(rel.vassalId) ?? 0;
        }
      }
      if (winsByHolds(count, total)) {
        return { factionId: f.id, path: "HIGH_KING", turn };
      }
    }
  }

  if (rules.faithHegemony && total > 0) {
    for (const faithPath of FAITH_PATHS) {
      if (faithPath === "NORSE_TRADITIONAL" || faithPath === "SYNCRETIC") continue;
      const members = factions.filter((f) => f.religion.faithPath === faithPath);
      const held = members.reduce((sum, f) => sum + (owned.get(f.id) ?? 0), 0);
      if (!winsByHolds(held, total)) continue;
      let leader: FactionState | null = null;
      let leaderCount = -1;
      let tied = false;
      for (const f of members) {
        const count = owned.get(f.id) ?? 0;
        if (count > leaderCount) {
          leader = f;
          leaderCount = count;
          tied = false;
        } else if (count === leaderCount) {
          tied = true;
        }
      }
      if (leader !== null && !tied && 2 * (owned.get(leader.id) ?? 0) > held) {
        return { factionId: leader.id, path: "FAITH_HEGEMONY", turn };
      }
    }
  }

  if (rules.sagaOfRenown) {
    let leader: FactionState | null = null;
    for (const f of factions) {
      if (!settled.has(f.id)) continue;
      if (leader === null || f.renown > leader.renown) leader = f;
    }
    if (leader !== null && (leader.renown >= rules.renownTarget || turn >= VICTORY_TURN_LIMIT)) {
      return { factionId: leader.id, path: "SAGA_OF_RENOWN", turn };
    }
  }

  return null;
}

export const COALITION_HOLD_SHARE_PCT = 40;
export const COALITION_RENOWN_PCT = 70;
const COALITION_MIN_FACTIONS = 3;

export function getCoalitionLeader(state: {
  readonly factions: readonly { readonly id: FactionId; readonly renown: number }[];
  readonly settlements: readonly Settlement[];
  readonly victoryRules: VictoryRules;
}): FactionId | null {
  const full = state.settlements.filter((s) => s.kind === undefined);
  if (new Set(full.map((s) => s.factionId)).size < COALITION_MIN_FACTIONS) return null;
  const { sagaOfRenown, renownTarget } = state.victoryRules;
  const ranked = state.factions
    .map((f) => ({ id: f.id, renown: f.renown, holds: full.filter((s) => s.factionId === f.id).length }))
    .filter(
      (f) =>
        f.holds * 100 >= full.length * COALITION_HOLD_SHARE_PCT ||
        (sagaOfRenown && f.renown * 100 >= renownTarget * COALITION_RENOWN_PCT)
    )
    .sort((a, b) => b.holds - a.holds || b.renown - a.renown || (a.id < b.id ? -1 : 1));
  return ranked[0]?.id ?? null;
}
