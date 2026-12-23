import { describe, expect, it } from "vitest";
import { HALL_TIER_SPECS, type HallTier } from "../index.js";

describe("M14 hall building slots", () => {
  it("gives capitals 4, 6, 7, 8, and 9 slots across hall tiers 1 to 5", () => {
    const capitalSlots = ([1, 2, 3, 4, 5] as HallTier[]).map((tier) => HALL_TIER_SPECS[tier].capitalSlots);
    expect(capitalSlots).toEqual([4, 6, 7, 8, 9]);
  });

  it("keeps colony slots at 2, 3, 3, 4, and 4", () => {
    const colonySlots = ([1, 2, 3, 4, 5] as HallTier[]).map((tier) => HALL_TIER_SPECS[tier].colonySlots);
    expect(colonySlots).toEqual([2, 3, 3, 4, 4]);
  });
});
