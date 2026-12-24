import { describe, expect, it } from "vitest";
import { REGIMENT_RECRUIT_SPECS, RECRUITABLE_REGIMENT_KINDS, type Settlement } from "@raventide/engine";
import { describeRecruitGear } from "../ui/recruitGear";

const kind = RECRUITABLE_REGIMENT_KINDS[0]!;
const spec = REGIMENT_RECRUIT_SPECS[kind];

function hallWithTier(tier: number | null): Pick<Settlement, "buildings"> {
  return {
    buildings: tier === null ? [] : [{ kind: spec.buildingKind, tier } as Settlement["buildings"][number]]
  };
}

describe("recruit gear preview", () => {
  it("shows no gear when the building is at its minimum tier", () => {
    const summary = describeRecruitGear(hallWithTier(spec.buildingMinTier), { unlockedGearTier: 3 }, kind);
    expect(summary.gearTier).toBe(0);
    expect(summary.text).toContain("Gear tier 0");
  });

  it("raises gear with each building tier above the minimum, capped by the faction", () => {
    const higher = hallWithTier(spec.buildingMinTier + 2);
    expect(describeRecruitGear(higher, { unlockedGearTier: 5 }, kind).gearTier).toBe(2);
    expect(describeRecruitGear(higher, { unlockedGearTier: 1 }, kind).gearTier).toBe(1);
  });

  it("falls back to no gear when the building is missing", () => {
    expect(describeRecruitGear(hallWithTier(null), { unlockedGearTier: 4 }, kind).gearTier).toBe(0);
  });
});
