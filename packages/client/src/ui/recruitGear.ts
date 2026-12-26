import {
  BUILDING_SPECS,
  hasRoyalArmories,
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
  faction: Pick<FactionState, "unlockedGearTier"> & Partial<FactionState> | undefined,
  kind: RecruitableRegimentKind
): RecruitGearSummary {
  const spec = REGIMENT_RECRUIT_SPECS[kind];
  const unlocked = faction?.unlockedGearTier ?? 0;
  const royal =
    faction && Array.isArray(faction.unlockedSciences) && Array.isArray(faction.unlockedTraditions)
      ? hasRoyalArmories(faction as FactionState)
      : false;
  if (spec.buildingKind === null) {
    const gearTier = royal ? unlocked : 0;
    return {
      gearTier,
      text:
        royal && gearTier > 0
          ? `Gear tier ${gearTier} (Iron & Stone Hegemony)`
          : "Gear tier 0, no building needed"
    };
  }
  const building = settlement.buildings.find((b) => b.kind === spec.buildingKind);
  const tier = building?.tier ?? spec.buildingMinTier;
  const gearTier = royal
    ? unlocked
    : Math.min(unlocked, (tier - spec.buildingMinTier) * RECRUIT_GEAR_PER_BUILDING_TIER);
  const label = BUILDING_SPECS[spec.buildingKind].tiers[tier - 1]?.label ?? spec.buildingKind;
  return {
    gearTier,
    text:
      royal && gearTier > 0
        ? `Gear tier ${gearTier} (Iron & Stone Hegemony)`
        : `Gear tier ${gearTier} from ${label} (tier ${tier})`
  };
}
