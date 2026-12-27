import { compareCodeUnits } from "../hash.js";
import { hexDistance, type AxialCoord } from "../hex/coords.js";
import type { HexMap } from "../maps/grid.js";
import type { Xoshiro128StarStar } from "../prng.js";
import { seasonalShare } from "../state/calendar.js";
import type { FactionId, FactionState, GameState, Season, TurnEvent } from "../state/types.js";
import {
  DILEMMA_BY_ID,
  DILEMMA_CATALOG,
  type DilemmaEffectBundle,
  type DilemmaSpec
} from "./dilemmaCatalog.js";
import {
  cancelDisallowedFaithConstructions,
  computeSettlementCapacity,
  computeSlaveRevoltRiskPct,
  type Settlement
} from "./economy.js";
import {
  chooseFaithPathState,
  clampStanding,
  computeThrallEmancipationCount,
  FAITH_PATH_SPECS,
  shouldTriggerChristianArrival
} from "./religion.js";

export interface PendingDilemma {
  readonly instanceId: string;
  readonly dilemmaId: string;
  readonly factionId: FactionId;
  readonly settlementId: string;
  readonly createdTurn: number;
}

export interface ScheduledConsequence {
  readonly id: string;
  readonly factionId: FactionId;
  readonly settlementId: string;
  readonly sourceDilemmaId: string;
  readonly triggerTurn: number;
  readonly headline: string;
  readonly effects: DilemmaEffectBundle;
  readonly followUpDilemmaId?: string;
}

export interface DilemmaHistoryEntry {
  readonly dilemmaId: string;
  readonly lastTriggeredTurn: number;
}

export const DILEMMA_TRIGGER_CHANCE_PCT = 14;
export const DILEMMA_DEADLINE_TURNS = 6;
export const DILEMMA_MIN_GAP_TURNS = 6;

function assertSafeInt(val: number, label: string): number {
  if (!Number.isSafeInteger(val)) {
    throw new RangeError(`${label} overflow: ${val}`);
  }
  return val;
}

export function computeDilemmaWeight(
  spec: DilemmaSpec,
  faction: FactionState,
  settlement: Settlement,
  state: Pick<GameState, "turn" | "season">
): number {
  if (spec.baseWeight <= 0) {
    return 0;
  }

  const history = faction.dilemmaHistory.find((h) => h.dilemmaId === spec.id);
  if (spec.unique && history) {
    return 0;
  }
  if (history && state.turn - history.lastTriggeredTurn < spec.cooldownTurns) {
    return 0;
  }

  const prereqs = spec.prereqs;
  let slaveRisk = -1;
  if (prereqs) {
    if (prereqs.minTurn !== undefined && state.turn < prereqs.minTurn) {
      return 0;
    }
    if (prereqs.seasons && !prereqs.seasons.includes(state.season)) {
      return 0;
    }
    if (prereqs.requiresHarbor && !settlement.hasHarbor) {
      return 0;
    }
    if (prereqs.requiresThralls && settlement.thralls <= 0) {
      return 0;
    }
    if (prereqs.minSlaveRevoltRiskPct !== undefined) {
      slaveRisk = computeSlaveRevoltRiskPct(settlement, faction);
      if (slaveRisk < prereqs.minSlaveRevoltRiskPct) {
        return 0;
      }
    }
    if (prereqs.maxFoodRatioPct !== undefined) {
      const cap = computeSettlementCapacity(settlement, faction);
      const ratioPct = Math.floor((settlement.food * 100) / Math.max(1, cap.granaryCap));
      if (ratioPct > prereqs.maxFoodRatioPct) {
        return 0;
      }
    }
    if (prereqs.faithPaths && !prereqs.faithPaths.includes(faction.religion.faithPath)) {
      return 0;
    }
    if (prereqs.requireChristianArrival && !faction.religion.christianArrivalTriggered) {
      return 0;
    }
    if (prereqs.forbidChristianArrival && faction.religion.christianArrivalTriggered) {
      return 0;
    }
  }

  let weight = spec.baseWeight;
  if (spec.id === "THRALL_UPRISING") {
    const risk = slaveRisk >= 0 ? slaveRisk : computeSlaveRevoltRiskPct(settlement, faction);
    if (risk <= 0) return 0;
    // Quadratic weighting mirrors the non-linear thrall-share revolt probability curve
    weight = Math.max(1, Math.floor((spec.baseWeight * risk) / 10) + Math.floor((risk * risk) / 20));
  } else if (spec.id === "WINTER_FAMINE" && settlement.food < 60) {
    weight = Math.floor(weight * 2);
  } else if (spec.id === "PAGAN_BACKLASH" && faction.religion.religiousUnrestTurns > 0) {
    weight = Math.floor(weight * 2);
  }

  return weight;
}

export function applyDilemmaEffectBundle(
  faction: FactionState,
  settlements: Settlement[],
  targetSettlementId: string,
  effects: DilemmaEffectBundle,
  currentTurn: number,
  events: TurnEvent[],
  allowSetFaithPath = true
): FactionState {
  let nextReligion = faction.religion;
  let cohesionShock = 0;
  let faithPathChanged = false;

  if (
    allowSetFaithPath &&
    effects.setFaithPath &&
    nextReligion.christianArrivalTriggered &&
    nextReligion.faithPath === "NORSE_TRADITIONAL"
  ) {
    const chosen = chooseFaithPathState(nextReligion, effects.setFaithPath, currentTurn);
    nextReligion = chosen.religion;
    cohesionShock = chosen.cohesionShock;
    faithPathChanged = true;
    events.push({
      turn: currentTurn,
      kind: "FAITH_PATH_CHOSEN",
      message: `${faction.name} chose ${FAITH_PATH_SPECS[effects.setFaithPath].label}`
    });
  }

  if (
    effects.christianStanding !== undefined ||
    effects.norseStanding !== undefined ||
    effects.foreignContactDelta !== undefined
  ) {
    nextReligion = {
      ...nextReligion,
      christianStanding: clampStanding(
        nextReligion.christianStanding + (effects.christianStanding ?? 0)
      ),
      norseStanding: clampStanding(nextReligion.norseStanding + (effects.norseStanding ?? 0)),
      foreignContactCount: Math.max(
        0,
        assertSafeInt(
          nextReligion.foreignContactCount + (effects.foreignContactDelta ?? 0),
          "foreignContactCount"
        )
      )
    };
  }

  const nextTreasury = {
    timber: Math.max(
      0,
      assertSafeInt(faction.treasury.timber + (effects.timber ?? 0), "treasury.timber")
    ),
    iron: Math.max(
      0,
      assertSafeInt(faction.treasury.iron + (effects.iron ?? 0), "treasury.iron")
    ),
    stone: Math.max(
      0,
      assertSafeInt(faction.treasury.stone + (effects.stone ?? 0), "treasury.stone")
    ),
    silver: Math.max(
      0,
      assertSafeInt(faction.treasury.silver + (effects.silver ?? 0), "treasury.silver")
    )
  };

  let nextFaction: FactionState = {
    ...faction,
    renown: assertSafeInt(faction.renown + (effects.renown ?? 0), `renown (${faction.id})`),
    research: Math.max(
      0,
      assertSafeInt(faction.research + (effects.research ?? 0), `research (${faction.id})`)
    ),
    treasury: nextTreasury,
    religion: nextReligion
  };

  // Apply conversion cohesion shock to all owned settlements if faith conversion happened
  if (cohesionShock > 0) {
    for (let i = 0; i < settlements.length; i++) {
      const s = settlements[i]!;
      if (s.factionId !== faction.id) continue;
      settlements[i] = {
        ...s,
        cohesion: Math.max(0, s.cohesion - cohesionShock)
      };
    }
  }

  if (faithPathChanged) {
    nextFaction = cancelDisallowedFaithConstructions(nextFaction, settlements, currentTurn, events);
  }

  // Locate target settlement (fallback to first owned settlement if target was lost)
  let targetIdx = settlements.findIndex(
    (s) => s.id === targetSettlementId && s.factionId === faction.id
  );
  if (targetIdx === -1) {
    targetIdx = settlements.findIndex((s) => s.factionId === faction.id);
  }
  if (targetIdx !== -1) {
    const s = settlements[targetIdx]!;
    const cap = computeSettlementCapacity(s, nextFaction);
    const karlFloor = Math.min(s.karls, 10);
    const maxIntrinsicGarrison = Math.max(20, Math.floor(cap.garrisonCap / 2));

    const nextFood = Math.max(
      0,
      Math.min(cap.granaryCap, assertSafeInt(s.food + (effects.food ?? 0), "settlement.food"))
    );
    const nextCohesion = Math.max(
      0,
      Math.min(100, assertSafeInt(s.cohesion + (effects.cohesion ?? 0), "settlement.cohesion"))
    );
    const nextGarrisonCasualties = Math.max(
      0,
      Math.min(
        maxIntrinsicGarrison,
        assertSafeInt(
          s.garrisonCasualties + (effects.garrisonCasualties ?? 0),
          "settlement.garrisonCasualties"
        )
      )
    );

    const isManumission =
      effects.thralls !== undefined &&
      effects.thralls < 0 &&
      effects.karls === -effects.thralls;
    const effectiveKarlDelta = isManumission
      ? Math.min(s.thralls, -effects.thralls!)
      : (effects.karls ?? 0);

    let nextKarls = Math.max(
      karlFloor,
      assertSafeInt(s.karls + effectiveKarlDelta, "settlement.karls")
    );
    const rawThrallDelta = effects.thralls ?? 0;
    const effectiveThrallDelta =
      rawThrallDelta > 0 && nextFaction.religion.faithPath === "CHRISTIAN" ? 0 : rawThrallDelta;
    let nextThralls = Math.max(
      0,
      assertSafeInt(s.thralls + effectiveThrallDelta, "settlement.thralls")
    );
    let nextRefugees = Math.max(
      0,
      assertSafeInt(s.refugees + (effects.refugees ?? 0), "settlement.refugees")
    );

    const overflow = nextKarls + nextThralls + nextRefugees - cap.popCap;
    if (overflow > 0) {
      const trimRef = Math.min(nextRefugees, overflow);
      nextRefugees -= trimRef;
      const rem1 = overflow - trimRef;
      const trimThralls = Math.min(nextThralls, rem1);
      nextThralls -= trimThralls;
      const rem2 = rem1 - trimThralls;
      nextKarls = Math.max(karlFloor, nextKarls - rem2);
    }

    settlements[targetIdx] = {
      ...s,
      food: nextFood,
      cohesion: nextCohesion,
      karls: nextKarls,
      thralls: nextThralls,
      refugees: nextRefugees,
      garrisonCasualties: nextGarrisonCasualties
    };
  }

  return nextFaction;
}

export function dilemmaTurnsRemaining(pending: PendingDilemma, currentTurn: number): number {
  return Math.max(0, pending.createdTurn + DILEMMA_DEADLINE_TURNS - currentTurn);
}

export function resolveDilemmaChoice(
  faction: FactionState,
  settlements: Settlement[],
  delayedConsequences: ScheduledConsequence[],
  instanceId: string,
  optionId: string,
  currentTurn: number,
  events: TurnEvent[]
): FactionState {
  const pendingIdx = faction.pendingDilemmas.findIndex((p) => p.instanceId === instanceId);
  if (pendingIdx === -1) {
    throw new Error(`No pending dilemma with instanceId '${instanceId}' for faction ${faction.id}`);
  }
  const pending = faction.pendingDilemmas[pendingIdx]!;
  const spec = Object.hasOwn(DILEMMA_BY_ID, pending.dilemmaId)
    ? DILEMMA_BY_ID[pending.dilemmaId]
    : undefined;
  if (!spec) {
    throw new Error(`Unknown dilemmaId '${pending.dilemmaId}'`);
  }
  const option = spec.options.find((o) => o.id === optionId);
  if (!option) {
    throw new Error(`Unknown option '${optionId}' for dilemma '${spec.id}'`);
  }
  if (option.requiresNonChristian && faction.religion.faithPath === "CHRISTIAN") {
    throw new Error(`Christian doctrine forbids choosing '${option.label}'`);
  }
  if (
    option.immediate.setFaithPath &&
    (!faction.religion.christianArrivalTriggered ||
      faction.religion.faithPath !== "NORSE_TRADITIONAL")
  ) {
    throw new Error(
      `Cannot choose faith path '${option.immediate.setFaithPath}' in current religious state`
    );
  }
  if (option.costSilver !== undefined && faction.treasury.silver < option.costSilver) {
    throw new Error(
      `Insufficient silver for '${option.label}': need ${option.costSilver}, have ${faction.treasury.silver}`
    );
  }

  const nextFaction = applyDilemmaEffectBundle(
    faction,
    settlements,
    pending.settlementId,
    option.immediate,
    currentTurn,
    events
  );

  if (option.delayed && option.delayed.length > 0) {
    for (let idx = 0; idx < option.delayed.length; idx++) {
      const d = option.delayed[idx]!;
      delayedConsequences.push({
        id: `c-${currentTurn}-${pending.instanceId}-${idx}`,
        factionId: faction.id,
        settlementId: pending.settlementId,
        sourceDilemmaId: spec.id,
        triggerTurn: currentTurn + d.delayTurns,
        headline: d.headline,
        effects: d.effects
      });
    }
  }

  if (option.followUp) {
    delayedConsequences.push({
      id: `c-${currentTurn}-${pending.instanceId}-next`,
      factionId: faction.id,
      settlementId: pending.settlementId,
      sourceDilemmaId: spec.id,
      followUpDilemmaId: option.followUp.dilemmaId,
      triggerTurn: currentTurn + option.followUp.delayTurns,
      headline: DILEMMA_BY_ID[option.followUp.dilemmaId]!.title,
      effects: {}
    });
  }

  const remainingPending = nextFaction.pendingDilemmas.filter((p) => p.instanceId !== instanceId);

  events.push({
    turn: currentTurn,
    kind: "DILEMMA_RESOLVED",
    message: `${faction.name} resolved '${spec.title}': ${option.label}`
  });

  return {
    ...nextFaction,
    pendingDilemmas: remainingPending
  };
}

export function resolveDelayedConsequencesForTurn(
  nextTurn: number,
  factionMap: Map<string, FactionState>,
  settlements: Settlement[],
  delayedConsequences: readonly ScheduledConsequence[],
  events: TurnEvent[]
): ScheduledConsequence[] {
  const due: ScheduledConsequence[] = [];
  const remaining: ScheduledConsequence[] = [];

  for (const c of delayedConsequences) {
    if (c.triggerTurn <= nextTurn) {
      due.push(c);
    } else {
      remaining.push(c);
    }
  }

  due.sort((a, b) => compareCodeUnits(a.id, b.id));
  for (const c of due) {
    const faction = factionMap.get(c.factionId);
    if (!faction) continue;
    if (c.followUpDilemmaId !== undefined) {
      const hold =
        settlements.find((s) => s.id === c.settlementId && s.factionId === faction.id) ??
        settlements.find((s) => s.factionId === faction.id && s.isCapital) ??
        settlements.find((s) => s.factionId === faction.id);
      const queued = hold && queueDilemma(faction, c.followUpDilemmaId, hold.id, nextTurn);
      if (queued) {
        factionMap.set(c.factionId, queued);
        events.push({ turn: nextTurn, kind: "DILEMMA_CHAINED", message: `${faction.name}: ${c.headline}` });
      }
      continue;
    }
    const updated = applyDilemmaEffectBundle(
      faction,
      settlements,
      c.settlementId,
      c.effects,
      nextTurn,
      events,
      false
    );
    factionMap.set(c.factionId, updated);
    events.push({
      turn: nextTurn,
      kind: "DELAYED_CONSEQUENCE",
      factionId: c.factionId,
      message: `${faction.name}: ${c.headline}`
    });
  }

  remaining.sort((a, b) => a.triggerTurn - b.triggerTurn || compareCodeUnits(a.id, b.id));
  return remaining;
}

function recordHistory(
  history: readonly DilemmaHistoryEntry[],
  dilemmaId: string,
  turn: number
): DilemmaHistoryEntry[] {
  const filtered = history.filter((h) => h.dilemmaId !== dilemmaId);
  filtered.push({ dilemmaId, lastTriggeredTurn: turn });
  filtered.sort((a, b) => compareCodeUnits(a.dilemmaId, b.dilemmaId));
  return filtered;
}

/** Returns null when the faction already has this dilemma open. */
export function queueDilemma(
  faction: FactionState,
  dilemmaId: string,
  settlementId: string,
  turn: number
): FactionState | null {
  if (faction.pendingDilemmas.some((p) => p.dilemmaId === dilemmaId)) return null;
  return {
    ...faction,
    pendingDilemmas: [
      ...faction.pendingDilemmas,
      { instanceId: `d-${turn}-${faction.id}-${dilemmaId}`, dilemmaId, factionId: faction.id, settlementId, createdTurn: turn }
    ],
    dilemmaHistory: recordHistory(faction.dilemmaHistory, dilemmaId, turn)
  };
}

export const DISCOVERY_REVEAL_RADIUS = 5;

export function revealUnexploredSite(
  map: HexMap,
  explored: readonly number[],
  origin: AxialCoord,
  sites: readonly AxialCoord[]
): readonly number[] {
  const known = new Set(explored);
  const unknown = (c: AxialCoord): boolean => !known.has(map.getTileIndex(c.q, c.r));
  const nearest = (list: readonly AxialCoord[]): AxialCoord | undefined =>
    list.filter(unknown).sort((a, b) => hexDistance(origin, a) - hexDistance(origin, b) || a.q - b.q || a.r - b.r)[0];
  const target = nearest(sites) ?? nearest(map.tiles);
  if (!target) return explored;
  for (const tile of map.tiles) {
    if (hexDistance(tile, target) <= DISCOVERY_REVEAL_RADIUS) known.add(map.getTileIndex(tile.q, tile.r));
  }
  return [...known].sort((a, b) => a - b);
}

export function resolveReligionAndDilemmasForTurn(
  nextTurn: number,
  nextSeason: Season,
  monthInSeason: number,
  rng: Xoshiro128StarStar,
  factionMap: Map<string, FactionState>,
  settlements: Settlement[],
  events: TurnEvent[]
): void {
  const factionIds = [...factionMap.keys()].sort(compareCodeUnits);

  for (const factionId of factionIds) {
    let faction = factionMap.get(factionId)!;
    let nextReligion = faction.religion;

    // 1. Decrement religious unrest turns
    if (nextReligion.religiousUnrestTurns > 0) {
      nextReligion = {
        ...nextReligion,
        religiousUnrestTurns: nextReligion.religiousUnrestTurns - 1
      };
    }

    // 2. Christian gradual thrall emancipation into Karls
    for (let i = 0; i < settlements.length; i++) {
      const s = settlements[i]!;
      if (s.factionId !== factionId) continue;
      const seasonPool = monthInSeason === 0 ? s.thralls : s.thrallSeasonPool;
      const freed =
        nextReligion.faithPath === "CHRISTIAN"
          ? Math.min(
              s.thralls,
              seasonalShare(computeThrallEmancipationCount(nextReligion, seasonPool), monthInSeason)
            )
          : 0;
      if (freed === 0 && seasonPool === s.thrallSeasonPool) continue;
      settlements[i] = {
        ...s,
        thrallSeasonPool: seasonPool,
        thralls: s.thralls - freed,
        karls: s.karls + freed
      };
      if (freed > 0) {
        events.push({
          turn: nextTurn,
          kind: "THRALLS_EMANCIPATED",
          factionId,
          message: `${s.name} emancipated ${freed} thralls into freemen under Christian law`
        });
      }
    }

    let pendingDilemmas = [...faction.pendingDilemmas];
    let dilemmaHistory = [...faction.dilemmaHistory];

    const ownedSettlements = settlements
      .filter((s) => s.factionId === factionId)
      .sort((a, b) => compareCodeUnits(a.id, b.id));
    const primaryHold =
      ownedSettlements.find((s) => s.isCapital) ?? ownedSettlements[0];

    // 3. Mid-game Christian Arrival trigger
    if (shouldTriggerChristianArrival(nextReligion, nextTurn)) {
      nextReligion = {
        ...nextReligion,
        christianArrivalTriggered: true,
        christianArrivalTurn: nextTurn
      };
      events.push({
        turn: nextTurn,
        kind: "CHRISTIAN_ARRIVAL",
        factionId,
        message: `Christian missionaries and envoys have reached ${faction.name}'s fjords!`
      });
      if (
        primaryHold &&
        !pendingDilemmas.some((p) => p.dilemmaId === "CHRISTIAN_ARRIVAL") &&
        !dilemmaHistory.some((h) => h.dilemmaId === "CHRISTIAN_ARRIVAL")
      ) {
        const crisisPending: PendingDilemma = {
          instanceId: `d-${nextTurn}-${factionId}-CHRISTIAN_ARRIVAL`,
          dilemmaId: "CHRISTIAN_ARRIVAL",
          factionId,
          settlementId: primaryHold.id,
          createdTurn: nextTurn
        };
        pendingDilemmas = [crisisPending, ...pendingDilemmas];
        dilemmaHistory = recordHistory(dilemmaHistory, "CHRISTIAN_ARRIVAL", nextTurn);
        events.push({
          turn: nextTurn,
          kind: "DILEMMA_TRIGGERED",
          factionId,
          message: `${faction.name} faces a crisis: The Coming of the White Christ`
        });
      }
    }

    pendingDilemmas = pendingDilemmas.filter((p) => {
      if (nextTurn - p.createdTurn < DILEMMA_DEADLINE_TURNS) return true;
      const title = Object.hasOwn(DILEMMA_BY_ID, p.dilemmaId)
        ? DILEMMA_BY_ID[p.dilemmaId]!.title
        : p.dilemmaId;
      events.push({
        turn: nextTurn,
        kind: "DILEMMA_EXPIRED",
        message: `${faction.name} let '${title}' lapse unanswered`
      });
      return false;
    });

    faction = {
      ...faction,
      religion: nextReligion,
      pendingDilemmas,
      dilemmaHistory
    };

    // 4. Weighted seeded-RNG dilemma roll when inbox is clear (Turn 2+)
    const lastDilemmaTurn = Math.max(-DILEMMA_MIN_GAP_TURNS, ...dilemmaHistory.map((h) => h.lastTriggeredTurn));
    if (
      nextTurn >= 6 &&
      pendingDilemmas.length === 0 &&
      primaryHold &&
      nextTurn - lastDilemmaTurn >= DILEMMA_MIN_GAP_TURNS
    ) {
      const roll = rng.nextInt(100);
      if (roll < DILEMMA_TRIGGER_CHANCE_PCT) {
        // Choose highest thrall-risk settlement if evaluating THRALL_UPRISING, otherwise capital/primary hold
        let highestRiskHold = primaryHold;
        let highestRisk = computeSlaveRevoltRiskPct(primaryHold, faction);
        for (const s of ownedSettlements) {
          const r = computeSlaveRevoltRiskPct(s, faction);
          if (r > highestRisk) {
            highestRisk = r;
            highestRiskHold = s;
          }
        }

        const weighted: Array<{ spec: DilemmaSpec; target: Settlement; weight: number }> = [];
        let totalWeight = 0;
        const turnContext = { turn: nextTurn, season: nextSeason };
        for (const spec of DILEMMA_CATALOG) {
          let target = primaryHold;
          if (spec.id === "THRALL_UPRISING") {
            target = highestRiskHold;
          } else if (
            (spec.prereqs?.requiresHarbor && !target.hasHarbor) ||
            (spec.prereqs?.requiresThralls && target.thralls <= 0)
          ) {
            const matchingHold = ownedSettlements.find(
              (s) =>
                (!spec.prereqs?.requiresHarbor || s.hasHarbor) &&
                (!spec.prereqs?.requiresThralls || s.thralls > 0)
            );
            if (matchingHold) {
              target = matchingHold;
            }
          }
          const weight = computeDilemmaWeight(spec, faction, target, turnContext);
          if (weight > 0) {
            weighted.push({ spec, target, weight });
            totalWeight += weight;
          }
        }

        if (totalWeight > 0) {
          let cursor = rng.nextInt(totalWeight);
          let chosen = weighted[weighted.length - 1]!;
          for (const entry of weighted) {
            if (cursor < entry.weight) {
              chosen = entry;
              break;
            }
            cursor -= entry.weight;
          }
          const nextPending: PendingDilemma = {
            instanceId: `d-${nextTurn}-${factionId}-${chosen.spec.id}`,
            dilemmaId: chosen.spec.id,
            factionId,
            settlementId: chosen.target.id,
            createdTurn: nextTurn
          };
          pendingDilemmas = [nextPending];
          dilemmaHistory = recordHistory(dilemmaHistory, chosen.spec.id, nextTurn);
          events.push({
            turn: nextTurn,
            kind: "DILEMMA_TRIGGERED",
            factionId,
            message: `${faction.name} encountered '${chosen.spec.title}' at ${chosen.target.name}`
          });
          faction = {
            ...faction,
            pendingDilemmas,
            dilemmaHistory
          };
        }
      }
    }

    factionMap.set(factionId, faction);
  }
}

export function isValidDilemmaEffectBundle(
  value: unknown,
  options?: { readonly allowSetFaithPath?: boolean }
): value is DilemmaEffectBundle {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const allowSetFaithPath = options?.allowSetFaithPath ?? true;
  const obj = value as Record<string, unknown>;
  const numericKeys = [
    "food",
    "silver",
    "timber",
    "iron",
    "stone",
    "renown",
    "research",
    "karls",
    "thralls",
    "refugees",
    "cohesion",
    "garrisonCasualties",
    "christianStanding",
    "norseStanding",
    "foreignContactDelta"
  ];
  const allowedKeys = new Set([...numericKeys, "setFaithPath"]);
  for (const key of Object.keys(obj)) {
    if (!allowedKeys.has(key)) return false;
    const v = obj[key];
    if (key === "setFaithPath") {
      if (!allowSetFaithPath) return false;
      if (v !== "CHRISTIAN" && v !== "RESIST_NORSE" && v !== "SYNCRETIC") return false;
    } else if (typeof v !== "number" || !Number.isSafeInteger(v)) {
      return false;
    }
  }
  return true;
}
