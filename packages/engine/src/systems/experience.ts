import { seasonalShare } from "../state/calendar.js";
import type { FactionState, TurnEvent } from "../state/types.js";
import type { BuildingKind, Settlement, SettlementBuilding } from "./economy.js";
import {
  computeFactionDecayGraceTurns,
  computeFactionFieldDrillUpkeep,
  computeFactionTrainingCap,
  computeFactionTrainingSpeedBonus,
  computeFactionXpDecayScalePct,
  TRAINING_CAP_YARD
} from "./progression.js";
import type { SiegeState } from "./siege.js";
import { computeLordPassiveCampaignXp, computeLordTrainingXpBonus } from "./lords.js";
import { MAX_REGIMENT_XP, type Regiment, type Warband } from "./warbands.js";

export type RegimentRank = 1 | 2 | 3 | 4 | 5;
export type WorkshopMasteryRank = 1 | 2 | 3 | 4 | 5;

export {
  FIELD_DRILL_SILVER_UPKEEP,
  INACTIVITY_GRACE_TURNS,
  TRAINING_CAP_FIELD_DRILL,
  TRAINING_CAP_MEAD_HALL,
  TRAINING_CAP_MEAD_HALL_DOCTRINE,
  TRAINING_CAP_YARD
} from "./progression.js";

export const TRAINING_GAIN_FIELD_DRILL = 20;
export const TRAINING_GAIN_YARD = 25;
export const TRAINING_GAIN_MEAD_HALL = 35;

export const VETERAN_MUSCLE_MEMORY_FLOOR_XP = 50;

export interface RankSpec {
  readonly rank: RegimentRank;
  readonly label: string;
  readonly minXp: number;
  readonly attackBonusPct: number;
  readonly defenseBonusPct: number;
  readonly moraleBonusPct: number;
  readonly trait: string | null;
  readonly decayPerTurn: number;
}

export const RANK_SPECS: Readonly<Record<RegimentRank, RankSpec>> = {
  1: {
    rank: 1,
    label: "Levy",
    minXp: 0,
    attackBonusPct: 0,
    defenseBonusPct: 0,
    moraleBonusPct: 0,
    trait: null,
    decayPerTurn: 8
  },
  2: {
    rank: 2,
    label: "Seasoned",
    minXp: 100,
    attackBonusPct: 8,
    defenseBonusPct: 8,
    moraleBonusPct: 6,
    trait: null,
    decayPerTurn: 8
  },
  3: {
    rank: 3,
    label: "Blooded",
    minXp: 250,
    attackBonusPct: 16,
    defenseBonusPct: 16,
    moraleBonusPct: 12,
    trait: "Shield-Hardened",
    decayPerTurn: 9
  },
  4: {
    rank: 4,
    label: "Hird-Veteran",
    minXp: 450,
    attackBonusPct: 26,
    defenseBonusPct: 24,
    moraleBonusPct: 20,
    trait: "Shield-Hardened",
    decayPerTurn: 10
  },
  5: {
    rank: 5,
    label: "Einherjar",
    minXp: 700,
    attackBonusPct: 38,
    defenseBonusPct: 34,
    moraleBonusPct: 30,
    trait: "Einherjar Veteran",
    decayPerTurn: 12
  }
};

export function getRegimentRank(xp: number): RegimentRank {
  if (xp >= 700) return 5;
  if (xp >= 450) return 4;
  if (xp >= 250) return 3;
  if (xp >= 100) return 2;
  return 1;
}

export interface RankProgress {
  readonly rank: RegimentRank;
  readonly current: number;
  readonly needed: number;
  readonly label: string;
}

export function describeRankProgress(xp: number): RankProgress {
  const rank = getRegimentRank(xp);
  if (rank === 5) return { rank, current: 0, needed: 0, label: `Rank ${rank} · Max rank` };
  const floor = RANK_SPECS[rank].minXp;
  const current = xp - floor;
  const needed = RANK_SPECS[(rank + 1) as RegimentRank].minXp - floor;
  return { rank, current, needed, label: `Rank ${rank} · ${current}/${needed} XP` };
}

export function computeRegimentCombatRating(regiment: Regiment): number {
  const rank = getRegimentRank(regiment.xp);
  const rankSpec = RANK_SPECS[rank];
  const baseByKind: Readonly<Record<Regiment["kind"], number>> = {
    HIRD_WARRIORS: 100,
    SPEARMEN: 95,
    SHIELDMAIDENS: 125,
    VALKYRIE_GUARD: 165,
    AXEMEN: 120,
    HUSKARLS: 160,
    BERSERKERS: 155,
    ARCHERS: 90,
    HUNTERS: 130,
    OUTRIDERS: 115,
    HEAVY_CAVALRY: 155,
    SLEIPNIR_RIDERS: 195,
    SCOUTS: 80,
    SHIP_CREW: 95,
    DRAKKAR_MARINES: 140
  };
  const base = baseByKind[regiment.kind];
  const gearMultPct = 100 + regiment.gearTier * 15;
  const rankMultPct = 100 + Math.floor((rankSpec.attackBonusPct + rankSpec.defenseBonusPct) / 2);
  const strengthRatio = Math.floor((regiment.count * 100) / Math.max(1, regiment.maxCount));
  return Math.floor((base * gearMultPct * rankMultPct * strengthRatio) / 1_000_000);
}

export interface WarbandTrainingStatus {
  readonly isTraining: boolean;
  readonly source: "NONE" | "FIELD_DRILL" | "TRAINING_YARD" | "MEAD_HALL";
  readonly capXp: number;
  readonly gainPerTurn: number;
  readonly silverUpkeep: number;
}

export function getWarbandTrainingStatus(
  warband: Warband,
  faction: FactionState,
  settlements: readonly Settlement[],
  sieges: readonly SiegeState[] = []
): WarbandTrainingStatus {
  const drillBonus =
    computeFactionTrainingSpeedBonus(faction) + computeLordTrainingXpBonus(warband.commander);

  // Check if stationed inside an unbesieged friendly settlement with a Training Yard / Mead Hall
  if (!warband.embarked) {
    const home = settlements.find(
      (s) =>
        s.factionId === warband.factionId &&
        s.coord.q === warband.coord.q &&
        s.coord.r === warband.coord.r
    );
    const homeBesieged = home !== undefined && sieges.some((s) => s.settlementId === home.id);
    if (home && !homeBesieged) {
      const yard = home.buildings.find((b) => b.kind === "TRAINING_YARD");
      if (yard) {
        if (yard.tier >= 2) {
          return {
            isTraining: true,
            source: "MEAD_HALL",
            capXp: computeFactionTrainingCap(faction, "MEAD_HALL"),
            gainPerTurn: TRAINING_GAIN_MEAD_HALL + drillBonus,
            silverUpkeep: 0
          };
        }
        return {
          isTraining: true,
          source: "TRAINING_YARD",
          capXp: computeFactionTrainingCap(faction, "TRAINING_YARD"),
          gainPerTurn: TRAINING_GAIN_YARD + drillBonus,
          silverUpkeep: 0
        };
      }
    }
  }

  const isBesieging = sieges.some((s) => s.besiegerWarbandId === warband.id);
  if (warband.fieldDrill && !warband.embarked && !isBesieging) {
    return {
      isTraining: true,
      source: "FIELD_DRILL",
      capXp: computeFactionTrainingCap(faction, "FIELD_DRILL"),
      gainPerTurn: TRAINING_GAIN_FIELD_DRILL + drillBonus,
      silverUpkeep: computeFactionFieldDrillUpkeep(faction)
    };
  }

  return {
    isTraining: false,
    source: "NONE",
    capXp: 0,
    gainPerTurn: 0,
    silverUpkeep: 0
  };
}

export function resolveWarbandExperienceTurn(
  turn: number,
  factionMap: Map<string, FactionState>,
  settlements: readonly Settlement[],
  warbands: readonly Warband[],
  events: TurnEvent[],
  monthInSeason: number,
  sieges: readonly SiegeState[] = []
): Warband[] {
  const nextWarbands: Warband[] = [];

  for (const wb of warbands) {
    const faction = factionMap.get(wb.factionId);
    if (!faction) {
      nextWarbands.push(wb);
      continue;
    }

    const isBesieging = sieges.some((s) => s.besiegerWarbandId === wb.id);
    const training = getWarbandTrainingStatus(wb, faction, settlements, sieges);
    const monthlyUpkeep = seasonalShare(training.silverUpkeep, monthInSeason);
    const monthlyGain = seasonalShare(training.gainPerTurn, monthInSeason);
    let canTrain = training.isTraining;
    let nextFieldDrill = wb.fieldDrill;

    if (
      wb.embarked ||
      isBesieging ||
      training.source === "TRAINING_YARD" ||
      training.source === "MEAD_HALL"
    ) {
      nextFieldDrill = false;
      if (training.source === "FIELD_DRILL") {
        canTrain = false;
      }
    }

    if (canTrain && training.source === "FIELD_DRILL") {
      if (faction.treasury.silver >= monthlyUpkeep) {
        factionMap.set(faction.id, {
          ...faction,
          treasury: {
            ...faction.treasury,
            silver: faction.treasury.silver - monthlyUpkeep
          }
        });
      } else {
        canTrain = false;
        nextFieldDrill = false;
        events.push({
          turn,
          kind: "TRAINING_HALTED",
          message: `${wb.name} halted Field Drill (insufficient silver upkeep)`
        });
      }
    }

    const decayGraceTurns = computeFactionDecayGraceTurns(faction);
    const passiveMonthlyXp = seasonalShare(computeLordPassiveCampaignXp(wb.commander), monthInSeason);
    const passiveCapXp = TRAINING_CAP_YARD;
    let anyDecayed = false;
    const nextRegiments: Regiment[] = wb.regiments.map((reg) => {
      const nextTurnsSinceCombat = reg.turnsSinceCombat + 1;
      const currentRank = getRegimentRank(reg.xp);
      const nextPeakRank = (Math.max(reg.peakRank, currentRank) as RegimentRank);

      if (canTrain) {
        // Training raises XP strictly up to capXp, and halts decay completely (delta == 0) above cap
        const trainedXp =
          reg.xp < training.capXp
            ? Math.min(training.capXp, Math.min(MAX_REGIMENT_XP, reg.xp + monthlyGain))
            : reg.xp;
        const passiveXp =
          passiveMonthlyXp > 0 && reg.xp < passiveCapXp
            ? Math.min(passiveCapXp, Math.min(MAX_REGIMENT_XP, reg.xp + passiveMonthlyXp))
            : reg.xp;
        const gainedXp = Math.max(trainedXp, passiveXp);
        const postRank = getRegimentRank(gainedXp);
        return {
          ...reg,
          xp: gainedXp,
          turnsSinceCombat: nextTurnsSinceCombat,
          peakRank: Math.max(nextPeakRank, postRank) as RegimentRank
        };
      }

      if (computeLordPassiveCampaignXp(wb.commander) > 0) {
        // Lord passive drill raises XP up to passiveCapXp and halts peacetime decay above it
        const gainedXp =
          reg.xp < passiveCapXp
            ? Math.min(passiveCapXp, Math.min(MAX_REGIMENT_XP, reg.xp + passiveMonthlyXp))
            : reg.xp;
        const postRank = getRegimentRank(gainedXp);
        return {
          ...reg,
          xp: gainedXp,
          turnsSinceCombat: nextTurnsSinceCombat,
          peakRank: Math.max(nextPeakRank, postRank) as RegimentRank
        };
      }

      // Not training: apply inactivity decay strictly after decayGraceTurns
      if (nextTurnsSinceCombat > decayGraceTurns) {
        const floorXp = nextPeakRank >= 4 ? VETERAN_MUSCLE_MEMORY_FLOOR_XP : 0;
        const decayScalePct = computeFactionXpDecayScalePct(faction);
        const scaledAnnualDecay = Math.max(
          1,
          Math.floor((RANK_SPECS[currentRank].decayPerTurn * decayScalePct) / 100)
        );
        const decay = seasonalShare(scaledAnnualDecay, monthInSeason);
        const nextXp = Math.max(floorXp, reg.xp - decay);
        if (nextXp < reg.xp) {
          anyDecayed = true;
        }
        return {
          ...reg,
          xp: nextXp,
          turnsSinceCombat: nextTurnsSinceCombat,
          peakRank: nextPeakRank
        };
      }

      return {
        ...reg,
        turnsSinceCombat: nextTurnsSinceCombat,
        peakRank: nextPeakRank
      };
    });

    if (anyDecayed) {
      events.push({
        turn,
        kind: "XP_DECAY",
        message: `${wb.name} lost combat sharpness from prolonged peace`
      });
    }

    // Keep remainingMp at 0 while Field Drill remains active across turn end (1-for-1 MP restored on toggle off)
    const nextRemainingMp = nextFieldDrill ? 0 : wb.remainingMp;
    const nextStance = !nextFieldDrill && wb.stance === "FIELD_DRILL" ? "MARCH" : wb.stance;

    nextWarbands.push({
      ...wb,
      fieldDrill: nextFieldDrill,
      ...(nextStance !== undefined ? { stance: nextStance } : {}),
      regiments: nextRegiments,
      remainingMp: nextRemainingMp
    });
  }

  return nextWarbands;
}

// --- Workshop Craftsman Mastery (Ranks 1-5) ---

export const WORKSHOP_BUILDING_KINDS: readonly BuildingKind[] = [
  "FARMSTEAD",
  "WHARF",
  "LUMBER_CAMP",
  "IRON_MINE",
  "TRADING_POST"
];

export const MAX_WORKSHOP_MASTERY_XP = 400;
export const WORKSHOP_MASTERY_BONUS_PCT: Readonly<Record<WorkshopMasteryRank, number>> = {
  1: 0,
  2: 5,
  3: 10,
  4: 18,
  5: 25
};
export const WORKSHOP_IDLE_GRACE_TURNS = 12;
export const WORKSHOP_BASE_MASTERY_GAIN = 15;
export const WORKSHOP_IDLE_DECAY = 10;

export function isWorkshopBuilding(kind: BuildingKind): boolean {
  return WORKSHOP_BUILDING_KINDS.includes(kind);
}

export function computeWorkshopMasteryRank(masteryXp: number): WorkshopMasteryRank {
  if (masteryXp >= 350) return 5;
  if (masteryXp >= 220) return 4;
  if (masteryXp >= 120) return 3;
  if (masteryXp >= 50) return 2;
  return 1;
}

export function computeWorkshopMasteryBonusPct(masteryXp: number): number {
  return WORKSHOP_MASTERY_BONUS_PCT[computeWorkshopMasteryRank(masteryXp)];
}

export function advanceBuildingMastery(
  building: SettlementBuilding,
  activeProduction: boolean,
  masteryGainPct: number,
  monthInSeason: number,
  idleGraceBonus = 0,
  idleDecayScalePct = 100
): SettlementBuilding {
  if (!isWorkshopBuilding(building.kind)) {
    return building;
  }
  if (activeProduction) {
    const gain = seasonalShare(
      Math.max(1, Math.floor((WORKSHOP_BASE_MASTERY_GAIN * masteryGainPct) / 100)),
      monthInSeason
    );
    return {
      ...building,
      masteryXp: Math.min(MAX_WORKSHOP_MASTERY_XP, building.masteryXp + gain),
      idleTurns: 0
    };
  }
  const nextIdle = building.idleTurns + 1;
  if (nextIdle > WORKSHOP_IDLE_GRACE_TURNS + idleGraceBonus) {
    const scaledDecay = Math.max(1, Math.floor((WORKSHOP_IDLE_DECAY * idleDecayScalePct) / 100));
    return {
      ...building,
      masteryXp: Math.max(
        0,
        building.masteryXp - seasonalShare(scaledDecay, monthInSeason)
      ),
      idleTurns: nextIdle
    };
  }
  return {
    ...building,
    idleTurns: nextIdle
  };
}

export function degradeBuildingMasteryOnPillage(
  buildings: readonly SettlementBuilding[],
  resetAll: boolean
): SettlementBuilding[] {
  return buildings.map((b) => {
    if (!isWorkshopBuilding(b.kind)) return b;
    return {
      ...b,
      masteryXp: resetAll ? 0 : Math.floor(b.masteryXp / 3),
      idleTurns: resetAll ? 0 : b.idleTurns
    };
  });
}
