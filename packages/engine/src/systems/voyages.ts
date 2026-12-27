import { hexDistance } from "../hex/coords.js";
import type { Xoshiro128StarStar } from "../prng.js";
import type { FactionId, FactionState, Season, TurnEvent, UnlockedShipClass } from "../state/types.js";
import { canAfford, computeSeasonalWarbandMaxMp, type ResourceBundle, type Settlement } from "./economy.js";
import { applyRegimentLosses, assertWarbandCanSail, pruneDeadRegiments } from "./expeditions.js";
import { awardLordXp, computeLordRaidLootBonusPct, LORD_XP_AWARDS } from "./lords.js";
import { computeFactionVoyageBonuses } from "./progression.js";
import { computeWarbandPower, type Warband } from "./warbands.js";

export const VOYAGE_DESTINATIONS = [
  "FRANKISH_COAST",
  "IRISH_MONASTERIES",
  "EASTERN_RIVERS",
  "UNKNOWN_WEST"
] as const;
export type VoyageDestination = (typeof VOYAGE_DESTINATIONS)[number];

export const VOYAGE_OUTCOMES = ["TREASURE", "GOODS", "THRALLS", "RENOWN", "LOSSES"] as const;
export type VoyageOutcome = (typeof VOYAGE_OUTCOMES)[number];

export const VOYAGE_PROVISIONS: ResourceBundle & { readonly food: number } = {
  timber: 0,
  iron: 0,
  stone: 0,
  silver: 30,
  food: 20
};
export const VOYAGE_MIN_TURNS = 2;
export const VOYAGE_MAX_TURNS = 6;
export const VOYAGE_WINTER_LOST_PCT = 10;
export const VOYAGE_SHIP_CREW_SAFETY_PCT = 5;
export const VOYAGE_CREW_POWER_PER_SAFETY_PCT = 20;
export const VOYAGE_CREW_SAFETY_CAP_PCT = 10;
export const VOYAGE_LOST_CAP_PCT = 90;
export const VOYAGE_LOSS_PCT = 30;

export const VOYAGE_SHIP_SPECS: Readonly<
  Record<UnlockedShipClass, { readonly turnDelta: number; readonly safetyPct: number; readonly lootPct: number }>
> = {
  COASTAL: { turnDelta: 1, safetyPct: 0, lootPct: 80 },
  KARVE: { turnDelta: 0, safetyPct: 5, lootPct: 100 },
  KNARR: { turnDelta: 0, safetyPct: 10, lootPct: 120 },
  DRAKKAR: { turnDelta: -1, safetyPct: 15, lootPct: 140 }
};

export interface VoyageDestinationSpec {
  readonly label: string;
  readonly turns: number;
  readonly lostPct: number;
  readonly outcomeWeights: Readonly<Record<VoyageOutcome, number>>;
  readonly silver: number;
  readonly goods: number;
  readonly thralls: { readonly min: number; readonly max: number };
  readonly renown: number;
}

export const VOYAGE_DESTINATION_SPECS: Readonly<Record<VoyageDestination, VoyageDestinationSpec>> = {
  FRANKISH_COAST: {
    label: "the Frankish coast",
    turns: 3,
    lostPct: 25,
    outcomeWeights: { TREASURE: 40, GOODS: 15, THRALLS: 10, RENOWN: 10, LOSSES: 25 },
    silver: 120,
    goods: 40,
    thralls: { min: 1, max: 2 },
    renown: 2
  },
  IRISH_MONASTERIES: {
    label: "the Irish monasteries",
    turns: 2,
    lostPct: 10,
    outcomeWeights: { TREASURE: 45, GOODS: 20, THRALLS: 20, RENOWN: 5, LOSSES: 10 },
    silver: 80,
    goods: 30,
    thralls: { min: 2, max: 3 },
    renown: 2
  },
  EASTERN_RIVERS: {
    label: "the eastern rivers and Miklagard",
    turns: 6,
    lostPct: 8,
    outcomeWeights: { TREASURE: 15, GOODS: 55, THRALLS: 10, RENOWN: 10, LOSSES: 10 },
    silver: 60,
    goods: 90,
    thralls: { min: 1, max: 1 },
    renown: 3
  },
  UNKNOWN_WEST: {
    label: "the Unknown West",
    turns: 5,
    lostPct: 30,
    outcomeWeights: { TREASURE: 10, GOODS: 10, THRALLS: 10, RENOWN: 50, LOSSES: 20 },
    silver: 40,
    goods: 20,
    thralls: { min: 1, max: 1 },
    renown: 10
  }
};

export interface Voyage {
  readonly id: string;
  readonly factionId: FactionId;
  readonly destination: VoyageDestination;
  readonly homeSettlementId: string;
  readonly departedTurn: number;
  readonly returnTurn: number;
  readonly warband: Warband;
}

export function computeVoyageProvisions(
  faction?: FactionState
): ResourceBundle & { readonly food: number } {
  const discount = faction ? computeFactionVoyageBonuses(faction).provisionDiscountPct : 0;
  if (discount <= 0) return VOYAGE_PROVISIONS;
  const mult = 100 - discount;
  return {
    timber: 0,
    iron: 0,
    stone: 0,
    silver: Math.max(1, Math.floor((VOYAGE_PROVISIONS.silver * mult) / 100)),
    food: Math.max(1, Math.floor((VOYAGE_PROVISIONS.food * mult) / 100))
  };
}

export function computeVoyageDuration(
  destination: VoyageDestination,
  ship: UnlockedShipClass,
  faction?: FactionState
): number {
  const reduction = faction ? computeFactionVoyageBonuses(faction).durationReduction : 0;
  const minTurns = reduction > 0 ? 1 : VOYAGE_MIN_TURNS;
  const base = VOYAGE_DESTINATION_SPECS[destination].turns + VOYAGE_SHIP_SPECS[ship].turnDelta - reduction;
  return Math.min(VOYAGE_MAX_TURNS, Math.max(minTurns, base));
}

export function computeVoyageLostPct(
  warband: Warband,
  destination: VoyageDestination,
  ship: UnlockedShipClass,
  season: Season,
  faction?: FactionState
): number {
  const bonuses = faction ? computeFactionVoyageBonuses(faction) : null;
  if (bonuses?.noLosses) return 0;
  const crewBonus = Math.min(
    VOYAGE_CREW_SAFETY_CAP_PCT,
    Math.floor(computeWarbandPower(warband) / VOYAGE_CREW_POWER_PER_SAFETY_PCT)
  );
  const shipCrew = warband.regiments.some((r) => r.kind === "DRAKKAR_MARINES")
    ? VOYAGE_SHIP_CREW_SAFETY_PCT * 2
    : warband.regiments.some((r) => r.kind === "SHIP_CREW")
      ? VOYAGE_SHIP_CREW_SAFETY_PCT
      : 0;
  const storm = season === "Winter" ? VOYAGE_WINTER_LOST_PCT : 0;
  const raw =
    VOYAGE_DESTINATION_SPECS[destination].lostPct + storm - VOYAGE_SHIP_SPECS[ship].safetyPct - shipCrew - crewBonus;
  const clamped = Math.min(VOYAGE_LOST_CAP_PCT, Math.max(0, raw));
  const scale = bonuses?.lostRiskScalePct ?? 100;
  return scale === 100 ? clamped : Math.floor((clamped * scale) / 100);
}

export function beginVoyage(input: {
  readonly faction: FactionState;
  readonly settlements: readonly Settlement[];
  readonly warband: Warband;
  readonly destination: VoyageDestination;
  readonly turn: number;
}): { faction: FactionState; settlement: Settlement; voyage: Voyage } {
  const { faction, settlements, warband, destination, turn } = input;
  assertWarbandCanSail(warband);
  if (!Object.hasOwn(VOYAGE_DESTINATION_SPECS, destination)) {
    throw new Error(`Unknown voyage destination ${destination}`);
  }
  const home = settlements.find(
    (s) => s.factionId === faction.id && s.hasHarbor && hexDistance(s.coord, warband.coord) === 1
  );
  if (!home) {
    throw new Error(`${warband.name} must sail from a friendly coastal hold`);
  }
  const provisions = computeVoyageProvisions(faction);
  if (home.food < provisions.food) {
    throw new Error(`Insufficient food for voyage provisions at ${home.name}`);
  }
  if (!canAfford(faction.treasury, provisions)) {
    throw new Error(`Insufficient silver for voyage provisions`);
  }
  const duration = computeVoyageDuration(destination, faction.unlockedShipClass, faction);
  return {
    faction: {
      ...faction,
      treasury: { ...faction.treasury, silver: faction.treasury.silver - provisions.silver }
    },
    settlement: { ...home, food: home.food - provisions.food },
    voyage: {
      id: `voyage-${warband.id}`,
      factionId: faction.id,
      destination,
      homeSettlementId: home.id,
      departedTurn: turn,
      returnTurn: turn + duration,
      warband
    }
  };
}

function rollOutcome(weights: Readonly<Record<VoyageOutcome, number>>, roll: number): VoyageOutcome {
  let cumulative = 0;
  for (const outcome of VOYAGE_OUTCOMES) {
    cumulative += weights[outcome];
    if (roll < cumulative) return outcome;
  }
  return "LOSSES";
}

const GOODS_RESOURCES = ["timber", "iron", "stone"] as const;

export function resolveVoyagesForTurn(input: {
  readonly turn: number;
  readonly season: Season;
  readonly nextSeason: Season;
  readonly factionMap: Map<FactionId, FactionState>;
  readonly settlements: readonly Settlement[];
  readonly warbands: readonly Warband[];
  readonly voyages: readonly Voyage[];
  readonly rng: Xoshiro128StarStar;
  readonly events: TurnEvent[];
}): { settlements: Settlement[]; warbands: Warband[]; voyages: Voyage[] } {
  const { turn, season, factionMap, rng, events } = input;
  const settlements: Settlement[] = [...input.settlements];
  const warbands: Warband[] = [...input.warbands];
  const voyages: Voyage[] = [];

  for (const voyage of input.voyages) {
    if (turn + 1 < voyage.returnTurn) {
      voyages.push(voyage);
      continue;
    }
    const faction = factionMap.get(voyage.factionId);
    const homeIndex = settlements.findIndex(
      (s) => s.id === voyage.homeSettlementId && s.factionId === voyage.factionId
    );
    const spec = VOYAGE_DESTINATION_SPECS[voyage.destination];
    const ship = faction?.unlockedShipClass ?? "COASTAL";
    const voyBonuses = faction ? computeFactionVoyageBonuses(faction) : null;
    const lostPct = computeVoyageLostPct(voyage.warband, voyage.destination, ship, season, faction);
    const lostAtSea = rng.nextInt(100) < lostPct;
    const lostName = voyage.warband.name;

    if (!faction || homeIndex === -1 || lostAtSea) {
      events.push({
        turn,
        kind: "VOYAGE_LOST",
        message: `${lostName} was lost at sea on the voyage to ${spec.label}`
      });
      continue;
    }

    const lootPct =
      VOYAGE_SHIP_SPECS[ship].lootPct +
      (voyBonuses?.lootBonusPct ?? 0) +
      computeLordRaidLootBonusPct(voyage.warband.commander);
    const rolledOutcome = rollOutcome(spec.outcomeWeights, rng.nextInt(100));
    const outcome: VoyageOutcome =
      rolledOutcome === "LOSSES" && voyBonuses?.noLosses ? "GOODS" : rolledOutcome;
    const returnMp = computeSeasonalWarbandMaxMp(voyage.warband, input.nextSeason, faction);
    let returned: Warband = { ...voyage.warband, remainingMp: returnMp };
    let message: string;

    if (outcome === "TREASURE") {
      const silver = Math.floor((spec.silver * lootPct) / 100);
      factionMap.set(faction.id, {
        ...faction,
        treasury: { ...faction.treasury, silver: faction.treasury.silver + silver }
      });
      message = `${lostName} returned with treasure: ${silver} Silver`;
    } else if (outcome === "GOODS") {
      const amount = Math.floor((spec.goods * lootPct) / 100);
      const resource = GOODS_RESOURCES[rng.nextInt(GOODS_RESOURCES.length)]!;
      factionMap.set(faction.id, {
        ...faction,
        treasury: { ...faction.treasury, [resource]: faction.treasury[resource] + amount }
      });
      message = `${lostName} returned with goods: ${amount} ${resource}`;
    } else if (outcome === "THRALLS") {
      const count = spec.thralls.min + rng.nextInt(spec.thralls.max - spec.thralls.min + 1);
      const home = settlements[homeIndex]!;
      settlements[homeIndex] = { ...home, thralls: home.thralls + count };
      message = `${lostName} returned with thralls: ${count} for ${home.name}`;
    } else if (outcome === "RENOWN") {
      factionMap.set(faction.id, { ...faction, renown: faction.renown + spec.renown });
      message = `${lostName} returned with renown: ${spec.renown}`;
    } else {
      const survived = pruneDeadRegiments(applyRegimentLosses(returned, VOYAGE_LOSS_PCT));
      if (survived === null) {
        events.push({
          turn,
          kind: "VOYAGE_LOST",
          factionId: faction.id,
          message: `${lostName} was lost to attrition on the voyage to ${spec.label}`
        });
        continue;
      }
      returned = { ...survived, remainingMp: returnMp };
      message = `${lostName} returned with losses: ${VOYAGE_LOSS_PCT}% of its strength lost`;
    }

    if (returned.commander) {
      const awarded = awardLordXp(returned.commander, LORD_XP_AWARDS.EXPEDITION_OR_VOYAGE);
      returned = { ...returned, commander: awarded.lord };
      if (awarded.levelsGained > 0) {
        events.push({
          turn,
          kind: "LORD_LEVELED_UP",
          factionId: faction.id,
          message: `${awarded.lord.name} reached Level ${awarded.lord.level} (+${awarded.levelsGained} skill ${awarded.levelsGained === 1 ? "point" : "points"})`
        });
      }
    }

    warbands.push({ ...returned, coord: voyage.warband.coord, embarked: true });
    events.push({ turn, kind: "VOYAGE_RETURNED", message });
  }

  return { settlements, warbands, voyages };
}
