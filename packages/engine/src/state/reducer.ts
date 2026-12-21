import { canonicalStringify, computeStateHash } from "../hash.js";
import { Xoshiro128StarStar } from "../prng.js";
import {
  SEASONS,
  type FactionState,
  type GameCommand,
  type GameState,
  type NewGameConfig,
  type TurnBatch,
  type TurnEvent,
  type TurnResult
} from "./types.js";

const DEFAULT_START_YEAR = 793;

function compareCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function createInitialState(config: NewGameConfig): GameState {
  const startYear = config.startYear ?? DEFAULT_START_YEAR;
  if (!Number.isSafeInteger(startYear)) {
    throw new RangeError(`startYear must be a safe integer, got ${startYear}`);
  }

  const seenIds = new Set<string>();
  for (const f of config.factions) {
    if (seenIds.has(f.id)) {
      throw new Error(`Duplicate faction id: ${f.id}`);
    }
    seenIds.add(f.id);
  }

  const seed = config.seed >>> 0;
  const rng = Xoshiro128StarStar.fromSeed(seed);
  const factions: FactionState[] = [...config.factions]
    .sort((a, b) => compareCodeUnits(a.id, b.id))
    .map((f) => ({
      id: f.id,
      name: f.name,
      isHuman: f.isHuman,
      renown: 0
    }));

  return {
    schemaVersion: 1,
    seed,
    mapId: config.mapId,
    turn: 1,
    year: startYear,
    seasonIndex: 0,
    season: SEASONS[0],
    prngState: rng.state(),
    factions
  };
}

function compareCommands(a: GameCommand, b: GameCommand): number {
  const byFaction = compareCodeUnits(a.factionId, b.factionId);
  if (byFaction !== 0) {
    return byFaction;
  }
  const byType = compareCodeUnits(a.type, b.type);
  if (byType !== 0) {
    return byType;
  }
  return compareCodeUnits(canonicalStringify(a), canonicalStringify(b));
}

export function applyTurnBatch(state: GameState, batch: TurnBatch): TurnResult {
  if (batch.turn !== state.turn) {
    throw new Error(`Turn mismatch: expected turn ${state.turn}, received ${batch.turn}`);
  }

  const events: TurnEvent[] = [];
  const factionMap = new Map<string, FactionState>(
    state.factions.map((f) => [f.id, { ...f }])
  );

  const sortedCommands = [...batch.commands].sort(compareCommands);
  for (const cmd of sortedCommands) {
    const faction = factionMap.get(cmd.factionId);
    if (!faction) {
      throw new Error(`Unknown factionId in command: ${cmd.factionId}`);
    }
    if (cmd.type === "RECORD_DEED") {
      if (!Number.isSafeInteger(cmd.renownDelta)) {
        throw new RangeError(`renownDelta must be a safe integer, got ${cmd.renownDelta}`);
      }
      const nextRenown = faction.renown + cmd.renownDelta;
      if (!Number.isSafeInteger(nextRenown)) {
        throw new RangeError(
          `renown overflow for faction ${cmd.factionId}: ${faction.renown} + ${cmd.renownDelta}`
        );
      }
      factionMap.set(cmd.factionId, {
        ...faction,
        renown: nextRenown
      });
      events.push({
        turn: state.turn,
        kind: "DEED_RECORDED",
        message: `${faction.name} gained ${cmd.renownDelta} renown`
      });
    }
  }

  const rng = Xoshiro128StarStar.fromState(state.prngState);
  // Advance deterministic turn entropy once per resolved turn.
  rng.nextU32();

  const nextSeasonIndex = (state.seasonIndex + 1) % SEASONS.length;
  const nextYear = nextSeasonIndex === 0 ? state.year + 1 : state.year;
  const nextSeason = SEASONS[nextSeasonIndex]!;

  const nextFactions = [...factionMap.values()].sort((a, b) => compareCodeUnits(a.id, b.id));

  const nextState: GameState = {
    ...state,
    turn: state.turn + 1,
    year: nextYear,
    seasonIndex: nextSeasonIndex,
    season: nextSeason,
    prngState: rng.state(),
    factions: nextFactions
  };

  events.push({
    turn: nextState.turn,
    kind: "SEASON_ADVANCED",
    message: `${nextSeason}, Year ${nextYear}`
  });

  return {
    state: nextState,
    events,
    stateHash: computeStateHash(nextState)
  };
}
