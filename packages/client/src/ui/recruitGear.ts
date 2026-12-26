import {
  BUILDING_SPECS,
  RECRUIT_GEAR_PER_BUILDING_TIER,
  REGIMENT_RECRUIT_SPECS,
  type FactionState,
  type RecruitableRegimentKind,
  type Settlement
} from "@raventide/engine";

export interface RecruitGearSummary {
  readonly gearTier: number;
  readonly text: string;
}

export function describeRecruitGear(
  settlement: Pick<Settlement, "buildings">,
  faction: Pick<FactionState, "unlockedGearTier"> | undefined,
  kind: RecruitableRegimentKind
): RecruitGearSummary {
  const spec = REGIMENT_RECRUIT_SPECS[kind];
  if (spec.buildingKind === null) {
    return { gearTier: 0, text: "Gear tier 0, no building needed" };
  }
  const building = settlement.buildings.find((b) => b.kind === spec.buildingKind);
  const tier = building?.tier ?? spec.buildingMinTier;
  const unlocked = faction?.unlockedGearTier ?? 0;
  const gearTier = Math.min(unlocked, (tier - spec.buildingMinTier) * RECRUIT_GEAR_PER_BUILDING_TIER);
  const label = BUILDING_SPECS[spec.buildingKind].tiers[tier - 1]?.label ?? spec.buildingKind;
  return { gearTier, text: `Gear tier ${gearTier} from ${label} (tier ${tier})` };
}
