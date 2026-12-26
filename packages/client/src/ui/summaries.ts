import {
  BUILDING_SPECS,
  computeIntrinsicGarrisonBase,
  computeRegimentCombatRating,
  computeSeasonalWarbandMaxMp,
  computeSettlementCapacity,
  computeWarbandPower,
  getRegimentRank,
  getWarbandStance,
  isScoutWarband,
  MOVE_COST_SCALE,
  QUARTER_TURNS_PER_TURN,
  RANK_SPECS,
  REGIMENT_RECRUIT_SPECS,
  HALF_TURNS_PER_TURN,
  REGIMENT_SPECS,
  type ActiveConstruction,
  type BuildingTierSpec,
  type ExpeditionKind,
  type FactionId,
  type FactionState,
  type RecruitableRegimentKind,
  type Regiment,
  type RegimentRank,
  type ResourceBundle,
  type Season,
  type Settlement,
  type Warband
} from "@raventide/engine";

export interface SummaryView {
  readonly owner: string;
  readonly viewerFactionId: FactionId;
  readonly visible: boolean;
  readonly faction?: FactionState | undefined;
}

export interface RegimentTrait {
  readonly name: string;
  readonly effect: string;
}

export interface RegimentStats {
  readonly id: string;
  readonly label: string;
  readonly count: number;
  readonly maxCount: number;
  readonly rank: number | null;
  readonly xp: number | null;
  readonly gearTier: number | null;
  readonly combatRating: number | null;
  readonly trait: RegimentTrait | null;
}

export interface WarbandStats {
  readonly id: string;
  readonly name: string;
  readonly owner: string;
  readonly factionId: FactionId;
  readonly lordLabel: string | null;
  readonly regiments: readonly RegimentStats[];
  readonly soldiers: number;
  readonly power: number | null;
  readonly remainingMp: number | null;
  readonly maxMp: number | null;
  readonly status: string | null;
  readonly expedition: string | null;
}

export interface SettlementStats {
  readonly id: string;
  readonly name: string;
  readonly owner: string;
  readonly factionId: FactionId;
  readonly hallTier: number;
  readonly population: number;
  readonly popCap: number;
  readonly cohesion: number;
  readonly garrison: number | null;
  readonly religiousUnrestTurns: number | null;
  readonly constructions: readonly QueueLine[] | null;
  readonly recruitments: readonly QueueLine[] | null;
}

export interface QueueLine {
  readonly label: string;
  readonly turnsRemaining: number;
}

export interface RegimentTypeDetail {
  readonly label: string;
  readonly baseMp: number;
  readonly maxCount: number;
  readonly visionBonus: number;
  readonly building: string;
  readonly karls: number;
  readonly food: number;
  readonly iron: number;
  readonly silver: number;
  readonly turns: number;
}

const EXPEDITION_LABEL: Readonly<Record<ExpeditionKind, string>> = {
  RAID: "Raid",
  EXPLORE: "Explore"
};

export function describeWarbandStatus(warband: Warband, stealthed: boolean): string {
  const stance = getWarbandStance(warband);
  if (warband.fieldDrill || stance === "FIELD_DRILL") return "Field Drilling (Locked)";
  if (warband.embarked) {
    return warband.fleetMode === "naval_ocean" ? "Embarked (Ocean Ship)" : "Embarked (Fjord Boat)";
  }
  if (stance === "FORCED_MARCH") return "Forced March (+35% MP)";
  if (stance === "ENCAMP") return "Encamped & Mustering";
  if (stealthed) return stance === "AMBUSH" ? "Ambush (Hidden)" : "Hidden in Dense Forest";
  if (stance === "AMBUSH") return "Ambush Stance";
  if (isScoutWarband(warband)) return "Scout · Detects Stealth";
  return "March Ready";
}

function buildRegimentTrait(rank: RegimentRank): RegimentTrait | null {
  const spec = RANK_SPECS[rank];
  if (spec.trait === null) return null;
  return {
    name: spec.trait,
    effect: `${spec.label}: +${spec.attackBonusPct}% attack, +${spec.defenseBonusPct}% defense, +${spec.moraleBonusPct}% morale`
  };
}

export function buildRegimentStats(reg: Regiment): RegimentStats {
  const rank = getRegimentRank(reg.xp);
  return {
    id: reg.id,
    label: REGIMENT_SPECS[reg.kind].label,
    count: reg.count,
    maxCount: reg.maxCount,
    rank,
    xp: reg.xp,
    gearTier: reg.gearTier,
    combatRating: computeRegimentCombatRating(reg),
    trait: buildRegimentTrait(rank)
  };
}

function buildHiddenRegimentStats(reg: Regiment): RegimentStats {
  return {
    id: reg.id,
    label: REGIMENT_SPECS[reg.kind].label,
    count: reg.count,
    maxCount: reg.maxCount,
    rank: null,
    xp: null,
    gearTier: null,
    combatRating: null,
    trait: null
  };
}

export function buildWarbandSummary(
  warband: Warband,
  view: SummaryView & { readonly stealthed: boolean; readonly season: Season }
): WarbandStats | null {
  if (warband.factionId !== view.viewerFactionId && !view.visible) {
    return null;
  }
  const isOwn = warband.factionId === view.viewerFactionId;
  return {
    id: warband.id,
    name: warband.name,
    owner: view.owner,
    factionId: warband.factionId,
    lordLabel: isOwn && warband.commander ? `${warband.commander.name} (Lv ${warband.commander.level})` : null,
    regiments: warband.regiments.map(isOwn ? buildRegimentStats : buildHiddenRegimentStats),
    soldiers: warband.regiments.reduce((sum, reg) => sum + reg.count, 0),
    power: isOwn ? computeWarbandPower(warband) : null,
    remainingMp: isOwn ? warband.remainingMp / MOVE_COST_SCALE : null,
    maxMp: isOwn ? computeSeasonalWarbandMaxMp(warband, view.season, view.faction) / MOVE_COST_SCALE : null,
    status: isOwn ? describeWarbandStatus(warband, view.stealthed) : null,
    expedition: isOwn && warband.expedition ? EXPEDITION_LABEL[warband.expedition.kind] : null
  };
}

function describeConstruction(construction: ActiveConstruction): string {
  if (!construction.buildingKind) return `Hall tier ${construction.targetTier}`;
  const tier = BUILDING_SPECS[construction.buildingKind].tiers[construction.targetTier - 1];
  return `${tier?.label ?? construction.buildingKind} (Tier ${construction.targetTier})`;
}

export function buildSettlementSummary(
  settlement: Settlement,
  view: SummaryView & { readonly religiousUnrestTurns: number }
): SettlementStats | null {
  if (settlement.factionId !== view.viewerFactionId && !view.visible) {
    return null;
  }
  const capacity = computeSettlementCapacity(settlement, view.faction);
  const isOwn = settlement.factionId === view.viewerFactionId;
  return {
    id: settlement.id,
    name: settlement.name,
    owner: view.owner,
    factionId: settlement.factionId,
    hallTier: settlement.hallTier,
    population: settlement.karls + settlement.thralls + settlement.refugees,
    popCap: capacity.popCap,
    cohesion: settlement.cohesion,
    garrison: isOwn ? garrisonStrength(settlement) : null,
    religiousUnrestTurns: isOwn ? view.religiousUnrestTurns : null,
    constructions: isOwn
      ? settlement.constructions.map((c) => ({
          label: describeConstruction(c),
          turnsRemaining: c.turnsRemaining
        }))
      : null,
    recruitments: isOwn
      ? settlement.recruitments.map((order) => ({
          label: REGIMENT_SPECS[order.regimentKind].label,
          turnsRemaining: order.halfTurnsLeft / HALF_TURNS_PER_TURN
        }))
      : null
  };
}

export function garrisonStrength(settlement: Settlement): number {
  return Math.max(0, computeIntrinsicGarrisonBase(settlement) - settlement.garrisonCasualties);
}

export function describeBuildingTier(spec: BuildingTierSpec): string[] {
  const lines: string[] = [];
  const add = (value: number, unit: string): void => {
    if (value !== 0) lines.push(`${value > 0 ? "+" : ""}${value}${unit}`);
  };
  add(spec.cropFood, " crop food");
  add(spec.fishingFood, " fishing food");
  add(spec.granaryCapBonus, " granary cap");
  add(spec.timber, " timber");
  add(spec.iron, " iron");
  add(spec.stone, " stone");
  add(spec.silver, " silver");
  add(spec.renown, " renown");
  add(spec.cohesionBonus, " cohesion");
  add(spec.defenseBonusPct, "% defense");
  add(spec.thrallOutputBonusPct, "% thrall output");
  add(spec.revoltRiskDelta, " revolt risk");
  add(spec.thrallCap ?? 0, " thrall housing");
  add(spec.thrallGrowth ?? 0, " thralls per season");
  return lines;
}

export function formatCost(cost: ResourceBundle): string {
  const parts: string[] = [];
  if (cost.timber > 0) parts.push(`${cost.timber} timber`);
  if (cost.iron > 0) parts.push(`${cost.iron} iron`);
  if (cost.stone > 0) parts.push(`${cost.stone} stone`);
  if (cost.silver > 0) parts.push(`${cost.silver} silver`);
  return parts.join(", ");
}

export function buildRegimentTypeSummary(kind: RecruitableRegimentKind): RegimentTypeDetail {
  const spec = REGIMENT_RECRUIT_SPECS[kind];
  const regiment = REGIMENT_SPECS[kind];
  const building =
    spec.buildingKind === null
      ? "the Hall"
      : (BUILDING_SPECS[spec.buildingKind].tiers[spec.buildingMinTier - 1]?.label ?? spec.buildingKind);
  return {
    label: regiment.label,
    baseMp: regiment.baseMp,
    maxCount: regiment.maxCount,
    visionBonus: regiment.visionBonus,
    building,
    karls: spec.karls,
    food: spec.food,
    iron: spec.iron,
    silver: spec.silver,
    turns: spec.quarterTurns / QUARTER_TURNS_PER_TURN
  };
}
