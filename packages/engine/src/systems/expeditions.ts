import { axialKey, hexDistance, hexNeighbors, type AxialCoord } from "../hex/coords.js";
import { isWaterTerrain } from "../hex/terrain.js";
import { computeFactionVisibility, type ObserverSpec } from "../hex/visibility.js";
import type { HexMap } from "../maps/grid.js";
import type { Xoshiro128StarStar } from "../prng.js";
import type {
  FactionId,
  FactionState,
  GameState,
  Season,
  TurnEvent,
  UnlockedShipClass
} from "../state/types.js";
import { DILEMMA_BY_ID, DISCOVERY_DILEMMA_IDS } from "./dilemmaCatalog.js";
import { queueDilemma } from "./dilemmas.js";
import { applyPillageLoot, computePillageBaseLoot, type Settlement } from "./economy.js";
import { isHostileActionBlockedByTreaty, type DiplomaticRelation } from "./diplomacy.js";
import {
  computeFactionExpeditionBonuses,
  computeFactionRaidLootBonusPct,
  computeFactionVisionBonus
} from "./progression.js";
import { awardLordXp, computeLordRaidLootBonusPct, LORD_XP_AWARDS } from "./lords.js";
import { computeIntrinsicGarrisonBase, type SiegeState } from "./siege.js";
import {
  computeWarbandObserver,
  computeWarbandPower,
  type ExpeditionKind,
  type Warband,
  type WarbandExpedition
} from "./warbands.js";

export const EXPEDITION_RANGE_BY_SHIP: Readonly<Record<UnlockedShipClass, number>> = {
  COASTAL: 2,
  KARVE: 3,
  KNARR: 4,
  DRAKKAR: 5
};
export const WINTER_EXPEDITION_RANGE_PENALTY = 2;
export const PILLAGE_COOLDOWN_TURNS = 6;
export const RAID_REPEL_LOSS_PCT = 30;
export const STORM_LOSS_PCT = 20;
export const RAID_THRALLS_RANGE = { min: 1, max: 3 } as const;
export const EXPLORE_TREASURE_SILVER = 40;
export const EXPLORE_TREASURE_RENOWN = 2;

export const EXPLORE_OUTCOMES = ["TREASURE", "DISCOVERY", "NOTHING", "STORM"] as const;
export type ExploreOutcome = (typeof EXPLORE_OUTCOMES)[number];

export const EXPLORE_OUTCOME_WEIGHTS: Readonly<Record<Season, Readonly<Record<ExploreOutcome, number>>>> = {
  Spring: { TREASURE: 35, DISCOVERY: 20, NOTHING: 35, STORM: 10 },
  Summer: { TREASURE: 35, DISCOVERY: 20, NOTHING: 35, STORM: 10 },
  Autumn: { TREASURE: 30, DISCOVERY: 20, NOTHING: 35, STORM: 15 },
  Winter: { TREASURE: 20, DISCOVERY: 15, NOTHING: 35, STORM: 30 }
};

const REPEL_BASE_PCT = 25;
const REPEL_MAX_PCT = 85;

export interface ExpeditionView {
  readonly turn: number;
  readonly season: Season;
  readonly map: HexMap;
  readonly factionMap: ReadonlyMap<FactionId, FactionState>;
  readonly settlements: readonly Settlement[];
  readonly warbands: readonly Warband[];
  readonly sieges: readonly SiegeState[];
  readonly relations: readonly DiplomaticRelation[];
}

export interface RaidOption {
  readonly settlementId: string;
  readonly landing: AxialCoord;
  readonly seaDistance: number;
  readonly repelPct: number;
  readonly lootEstimate: number;
  readonly lootCap: number;
}

export interface SeaNode {
  readonly coord: AxialCoord;
  readonly depth: number;
  readonly parent: number;
}

export interface ExpeditionResolution {
  readonly settlements: Settlement[];
  readonly warbands: Warband[];
  readonly raids: readonly { readonly factionId: FactionId; readonly targetFactionId: FactionId }[];
}

export function nextExpeditionShipClass(current: UnlockedShipClass): UnlockedShipClass | null {
  const classes = Object.keys(EXPEDITION_RANGE_BY_SHIP) as UnlockedShipClass[];
  return classes[classes.indexOf(current) + 1] ?? null;
}

export function computeEffectivePillageCooldown(faction?: FactionState): number {
  const reduction = faction ? computeFactionExpeditionBonuses(faction).pillageCooldownReduction : 0;
  return Math.max(1, PILLAGE_COOLDOWN_TURNS - reduction);
}

export function getExpeditionRange(faction: FactionState, season: Season): number {
  const bonuses = computeFactionExpeditionBonuses(faction);
  const base = EXPEDITION_RANGE_BY_SHIP[faction.unlockedShipClass] + bonuses.rangeBonus;
  const winterPenalty =
    season === "Winter" && !bonuses.ignoreWinterRangePenalty ? WINTER_EXPEDITION_RANGE_PENALTY : 0;
  return Math.max(1, base - winterPenalty);
}

function viewOfState(state: GameState, map: HexMap): ExpeditionView {
  return {
    turn: state.turn,
    season: state.season,
    map,
    factionMap: new Map(state.factions.map((f) => [f.id, f])),
    settlements: state.settlements,
    warbands: state.warbands,
    sieges: state.sieges,
    relations: state.diplomaticRelations
  };
}

export function withoutExpedition(warband: Warband): Warband {
  const { expedition: _expedition, ...rest } = warband;
  return rest;
}

export function computeSeaReach(map: HexMap, origin: AxialCoord, range: number): SeaNode[] {
  const nodes: SeaNode[] = [{ coord: origin, depth: 0, parent: -1 }];
  const seen = new Set<string>([axialKey(origin)]);
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i]!;
    if (node.depth >= range) continue;
    for (const next of hexNeighbors(node.coord)) {
      const key = axialKey(next);
      if (seen.has(key)) continue;
      const tile = map.getTile(next);
      if (!tile || !isWaterTerrain(tile.terrain)) continue;
      seen.add(key);
      nodes.push({ coord: next, depth: node.depth + 1, parent: i });
    }
  }
  return nodes;
}

function seaPathTo(nodes: readonly SeaNode[], index: number): AxialCoord[] {
  const path: AxialCoord[] = [];
  for (let i = index; i >= 0; i = nodes[i]!.parent) {
    path.push(nodes[i]!.coord);
  }
  return path.reverse();
}

function computeGarrisonPower(view: ExpeditionView, settlement: Settlement): number {
  const stationed = view.warbands.filter(
    (w) =>
      w.factionId === settlement.factionId &&
      !w.embarked &&
      w.coord.q === settlement.coord.q &&
      w.coord.r === settlement.coord.r
  );
  return (
    computeIntrinsicGarrisonBase(settlement) +
    stationed.reduce((sum, w) => sum + computeWarbandPower(w), 0)
  );
}

function computeRepelPct(garrisonPower: number, raiderPower: number): number {
  const share = Math.floor((garrisonPower * 100) / (garrisonPower + raiderPower));
  return Math.min(REPEL_MAX_PCT, Math.max(0, share - REPEL_BASE_PCT));
}

function findRaidOption(
  view: ExpeditionView,
  warband: Warband,
  settlement: Settlement,
  reach: readonly SeaNode[]
): RaidOption | string {
  if (settlement.factionId === warband.factionId) {
    return "Cannot raid your own settlement";
  }
  if (!settlement.hasHarbor) {
    return "Only coastal settlements can be raided from the sea";
  }
  if (view.sieges.some((s) => s.settlementId === settlement.id)) {
    return "Cannot raid a settlement currently under siege";
  }
  const treaty = isHostileActionBlockedByTreaty(
    view.relations,
    warband.factionId,
    settlement.factionId,
    view.turn
  );
  if (treaty.blocked) {
    return treaty.reason ?? "Cannot raid due to active treaty";
  }
  const raiderForCd = view.factionMap.get(warband.factionId);
  const pillageCd = computeEffectivePillageCooldown(raiderForCd);
  if (settlement.lastPillagedTurn > 0 && view.turn - settlement.lastPillagedTurn < pillageCd) {
    return "Settlement was recently pillaged";
  }
  const landingIndex = reach.findIndex((node) => hexDistance(node.coord, settlement.coord) === 1);
  if (landingIndex === -1) {
    return `${settlement.name} is out of expedition range over water`;
  }
  const victim = view.factionMap.get(settlement.factionId);
  const raider = view.factionMap.get(warband.factionId);
  const raiderPower = computeWarbandPower(warband);
  const garrisonPower = computeGarrisonPower(view, settlement);
  return {
    settlementId: settlement.id,
    landing: reach[landingIndex]!.coord,
    seaDistance: reach[landingIndex]!.depth,
    repelPct: computeRepelPct(garrisonPower, raiderPower),
    lootEstimate: victim
      ? Math.min(victim.treasury.silver, computePillageBaseLoot(settlement)) +
        Math.min(10, settlement.food)
      : Math.min(10, settlement.food),
    lootCap: Math.floor(
      ((victim ? computePillageBaseLoot(settlement) + 10 : 10) *
        (100 +
          (raider ? computeFactionRaidLootBonusPct(raider) : 0) +
          computeLordRaidLootBonusPct(warband.commander))) /
        100
    )
  };
}

export function listRaidOptions(
  state: GameState,
  map: HexMap,
  warband: Warband,
  knownSettlementIds?: ReadonlySet<string>
): RaidOption[] {
  const view = viewOfState(state, map);
  const faction = view.factionMap.get(warband.factionId);
  if (!faction || !warband.embarked || warband.expedition) {
    return [];
  }
  const reach = computeSeaReach(view.map, warband.coord, getExpeditionRange(faction, view.season));
  const options: RaidOption[] = [];
  for (const settlement of view.settlements) {
    if (knownSettlementIds && !knownSettlementIds.has(settlement.id)) continue;
    const option = findRaidOption(view, warband, settlement, reach);
    if (typeof option !== "string") options.push(option);
  }
  return options;
}

export function canExplore(state: GameState, map: HexMap, warband: Warband): boolean {
  const faction = state.factions.find((f) => f.id === warband.factionId);
  return (
    faction !== undefined &&
    computeSeaReach(map, warband.coord, getExpeditionRange(faction, state.season)).length >= 2
  );
}

export function assertWarbandCanSail(warband: Warband): void {
  if (!warband.embarked) {
    throw new Error(`${warband.name} must embark at the coast before starting an expedition`);
  }
  if (warband.expedition) {
    throw new Error(`${warband.name} already has an expedition set; cancel it first`);
  }
  if (warband.fieldDrill) {
    throw new Error(`Disable Field Drill before sailing with ${warband.name}`);
  }
}

export function beginExpedition(
  view: ExpeditionView,
  warband: Warband,
  kind: ExpeditionKind,
  targetSettlementId: string | undefined
): WarbandExpedition {
  assertWarbandCanSail(warband);
  const faction = view.factionMap.get(warband.factionId);
  if (!faction) {
    throw new Error(`Unknown faction ${warband.factionId}`);
  }
  const reach = computeSeaReach(view.map, warband.coord, getExpeditionRange(faction, view.season));
  if (kind === "RAID") {
    if (targetSettlementId === undefined) {
      throw new Error("RAID expedition requires a target settlement");
    }
    const settlement = view.settlements.find((s) => s.id === targetSettlementId);
    if (!settlement) {
      throw new Error(`Unknown target settlement ${targetSettlementId}`);
    }
    const option = findRaidOption(view, warband, settlement, reach);
    if (typeof option === "string") {
      throw new Error(option);
    }
    return { kind, startedTurn: view.turn, targetSettlementId };
  }
  if (targetSettlementId !== undefined) {
    throw new Error("EXPLORE expedition takes no target settlement");
  }
  if (reach.length < 2) {
    throw new Error(`No open sea within expedition range of ${warband.name}`);
  }
  return { kind, startedTurn: view.turn };
}

export function pruneDeadRegiments(warband: Warband): Warband | null {
  const surviving = warband.regiments.filter((r) => r.count > 0);
  return surviving.length === 0 ? null : { ...warband, regiments: surviving };
}

export function applyRegimentLosses(warband: Warband, pct: number): Warband {
  if (pct <= 0) return warband;
  return {
    ...warband,
    regiments: warband.regiments.map((r) => {
      if (r.count <= 0) return r;
      const loss = Math.max(1, Math.floor((r.count * pct) / 100));
      return {
        ...r,
        count: Math.max(0, r.count - loss)
      };
    })
  };
}

function rollOutcome(weights: Readonly<Record<ExploreOutcome, number>>, roll: number): ExploreOutcome {
  let cumulative = 0;
  for (const outcome of EXPLORE_OUTCOMES) {
    cumulative += weights[outcome];
    if (roll < cumulative) return outcome;
  }
  return "NOTHING";
}

export function resolveExpeditionsForTurn(input: {
  readonly turn: number;
  readonly season: Season;
  readonly map: HexMap | null;
  readonly factionMap: Map<FactionId, FactionState>;
  readonly settlements: readonly Settlement[];
  readonly warbands: readonly Warband[];
  readonly sieges: readonly SiegeState[];
  readonly relations: readonly DiplomaticRelation[];
  readonly exploredByFaction: Record<FactionId, readonly number[]>;
  readonly rng: Xoshiro128StarStar;
  readonly events: TurnEvent[];
}): ExpeditionResolution {
  const settlements: Settlement[] = [...input.settlements];
  const warbands: Warband[] = [...input.warbands];
  const raids: { factionId: FactionId; targetFactionId: FactionId }[] = [];
  const { map, factionMap, events, rng } = input;

  for (let i = 0; i < warbands.length; i++) {
    const warband = warbands[i]!;
    if (!warband.expedition) continue;
    const faction = factionMap.get(warband.factionId);
    if (!map || !faction) {
      warbands[i] = withoutExpedition(warband);
      continue;
    }
    const view: ExpeditionView = {
      turn: input.turn,
      season: input.season,
      map,
      factionMap,
      settlements,
      warbands,
      sieges: input.sieges,
      relations: input.relations
    };

    if (warband.expedition.kind === "RAID") {
      const target = settlements.findIndex((s) => s.id === warband.expedition!.targetSettlementId);
      const reach = computeSeaReach(map, warband.coord, getExpeditionRange(faction, input.season));
      const option =
        target === -1 ? "Target settlement no longer exists" : findRaidOption(view, warband, settlements[target]!, reach);
      if (typeof option === "string") {
        warbands[i] = withoutExpedition(warband);
        events.push({ turn: input.turn, kind: "EXPEDITION_CANCELLED", message: `${warband.name} abandoned its raid: ${option}` });
        continue;
      }
      const settlement = settlements[target]!;
      const victimId = settlement.factionId;
      raids.push({ factionId: warband.factionId, targetFactionId: victimId });
      const landed: Warband = { ...warband, coord: option.landing, embarked: true };
      if (rng.nextInt(100) < option.repelPct) {
        const repelScale = computeFactionExpeditionBonuses(faction).repelLossScalePct;
        const repelLossPct = Math.max(1, Math.floor((RAID_REPEL_LOSS_PCT * repelScale) / 100));
        const bloodied = pruneDeadRegiments(applyRegimentLosses(landed, repelLossPct));
        if (bloodied === null) {
          warbands.splice(i, 1);
          i -= 1;
          events.push({
            turn: input.turn,
            kind: "EXPEDITION_RESOLVED",
            factionId: faction.id,
            message: `${settlement.name} repelled ${warband.name}'s raid and wiped out the raiders`
          });
        } else {
          warbands[i] = withoutExpedition(bloodied);
          events.push({
            turn: input.turn,
            kind: "EXPEDITION_RESOLVED",
            factionId: faction.id,
            message: `${settlement.name} repelled ${warband.name}'s raid; the raiders lost regiment strength`
          });
        }
        continue;
      }
      const victim = factionMap.get(victimId);
      const prevLevel = landed.commander?.level ?? 0;
      const result = applyPillageLoot(input.turn, factionMap.get(faction.id)!, landed, settlement, victim);
      factionMap.set(faction.id, result.faction);
      if (result.victimFaction) {
        factionMap.set(result.victimFaction.id, result.victimFaction);
      }
      settlements[target] = result.settlement;
      warbands[i] = withoutExpedition({ ...result.warband, coord: option.landing, embarked: true });
      if (result.warband.commander && result.warband.commander.level > prevLevel) {
        const gained = result.warband.commander.level - prevLevel;
        events.push({
          turn: input.turn,
          kind: "LORD_LEVELED_UP",
          factionId: faction.id,
          message: `${result.warband.commander.name} reached Level ${result.warband.commander.level} (+${gained} skill ${gained === 1 ? "point" : "points"})`
        });
      }
      const rolledThralls = RAID_THRALLS_RANGE.min + rng.nextInt(RAID_THRALLS_RANGE.max - RAID_THRALLS_RANGE.min + 1);
      const capitalIndex = settlements.findIndex((s) => s.factionId === faction.id && s.isCapital);
      const thralls = capitalIndex === -1 ? 0 : rolledThralls;
      if (capitalIndex !== -1) {
        const capital = settlements[capitalIndex]!;
        settlements[capitalIndex] = { ...capital, thralls: capital.thralls + thralls };
      }
      events.push({
        turn: input.turn,
        kind: "EXPEDITION_RESOLVED",
        message: `${warband.name} raided ${settlement.name} for ${result.silverLooted} Silver and ${thralls} thralls`
      });
      continue;
    }

    const reach = computeSeaReach(map, warband.coord, getExpeditionRange(faction, input.season));
    const maxDepth = Math.max(...reach.map((n) => n.depth));
    const candidates = reach.flatMap((node, index) => (node.depth === maxDepth ? [index] : []));
    const destinationIndex = candidates[rng.nextInt(candidates.length)]!;
    const path = seaPathTo(reach, destinationIndex);
    const visionBonus = computeFactionVisionBonus(faction);
    const observers: ObserverSpec[] = [];
    for (const coord of path) {
      const observer = computeWarbandObserver(map, { ...warband, coord, embarked: true }, visionBonus);
      if (observer) observers.push(observer);
    }
    const prev = input.exploredByFaction[faction.id] ?? [];
    const nextExplored = computeFactionVisibility(map, prev, observers).exploredIndices;
    const discoveredNewTile = nextExplored.length > prev.length;
    input.exploredByFaction[faction.id] = nextExplored;
    const destination = reach[destinationIndex]!.coord;

    const expBonuses = computeFactionExpeditionBonuses(faction);
    const rawOutcome = rollOutcome(EXPLORE_OUTCOME_WEIGHTS[input.season], rng.nextInt(100));
    const outcome: ExploreOutcome =
      !discoveredNewTile && (rawOutcome === "TREASURE" || rawOutcome === "DISCOVERY")
        ? "NOTHING"
        : rawOutcome;
    let moved: Warband = { ...warband, coord: destination };
    if (outcome === "TREASURE") {
      const live = factionMap.get(faction.id)!;
      const silver = Math.floor(
        (EXPLORE_TREASURE_SILVER * (100 + expBonuses.exploreTreasureBonusPct)) / 100
      );
      factionMap.set(faction.id, {
        ...live,
        renown: live.renown + EXPLORE_TREASURE_RENOWN,
        treasury: { ...live.treasury, silver: live.treasury.silver + silver }
      });
      events.push({
        turn: input.turn,
        kind: "EXPEDITION_RESOLVED",
        factionId: faction.id,
        message: `${warband.name} returned with treasure: ${silver} Silver and ${EXPLORE_TREASURE_RENOWN} renown`
      });
    } else if (outcome === "DISCOVERY") {
      const dilemmaId = DISCOVERY_DILEMMA_IDS[rng.nextInt(DISCOVERY_DILEMMA_IDS.length)]!;
      const hold =
        settlements.find((s) => s.factionId === faction.id && s.isCapital) ??
        settlements.find((s) => s.factionId === faction.id);
      const queued = hold && queueDilemma(factionMap.get(faction.id)!, dilemmaId, hold.id, input.turn + 1);
      if (queued) factionMap.set(faction.id, queued);
      events.push({
        turn: input.turn,
        kind: "EXPEDITION_DISCOVERY",
        factionId: faction.id,
        message: queued
          ? `${warband.name} made a discovery: ${DILEMMA_BY_ID[dilemmaId]!.title}`
          : `${warband.name} sighted an uncharted coast`
      });
    } else if (outcome === "STORM") {
      const stormLossPct = Math.max(
        1,
        Math.floor((STORM_LOSS_PCT * expBonuses.stormLossScalePct) / 100)
      );
      const survived = pruneDeadRegiments(applyRegimentLosses(moved, stormLossPct));
      events.push({
        turn: input.turn,
        kind: "EXPEDITION_RESOLVED",
        factionId: faction.id,
        message:
          survived === null
            ? `${warband.name} was lost in a fierce storm at sea`
            : `${warband.name} weathered a storm and lost regiment strength`
      });
      if (survived === null) {
        warbands.splice(i, 1);
        i -= 1;
        continue;
      }
      moved = survived;
    } else {
      events.push({
        turn: input.turn,
        kind: "EXPEDITION_RESOLVED",
        factionId: faction.id,
        message: `${warband.name} sailed the coast and found nothing of note`
      });
    }
    if (moved.commander && discoveredNewTile) {
      const awarded = awardLordXp(moved.commander, Math.floor(LORD_XP_AWARDS.EXPEDITION_OR_VOYAGE / 3));
      moved = { ...moved, commander: awarded.lord };
      if (awarded.levelsGained > 0) {
        events.push({
          turn: input.turn,
          kind: "LORD_LEVELED_UP",
          factionId: faction.id,
          message: `${awarded.lord.name} reached Level ${awarded.lord.level} (+${awarded.levelsGained} skill ${awarded.levelsGained === 1 ? "point" : "points"})`
        });
      }
    }
    warbands[i] = withoutExpedition(moved);
  }

  return { settlements, warbands, raids };
}
