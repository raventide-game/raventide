import { describe, expect, it } from "vitest";
import { formatVillagePreview } from "../ui/villageView";

describe("village action preview text", () => {
  it("lists only the changes the action makes, with a payment worded as a payment", () => {
    expect(
      formatVillagePreview({ block: null, silver: -50, food: 3, thralls: 0, renown: 0, menLost: 0, karls: 0 })
    ).toBe("you pay 50 Silver, food +3");
  });

  it("names renown, thralls, lost men and karls", () => {
    expect(
      formatVillagePreview({ block: null, silver: 40, food: 0, thralls: 2, renown: 12, menLost: 3, karls: 4 })
    ).toBe("Silver +40, thralls +2, renown +12, men lost 3, karls +4");
  });

  it("returns the block reason when the action is blocked", () => {
    expect(
      formatVillagePreview({ block: "Warband Eirik has no remaining MP", silver: 0, food: 0, thralls: 0, renown: 0, menLost: 0, karls: 0 })
    ).toBe("Warband Eirik has no remaining MP");
  });
});
