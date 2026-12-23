import { describe, expect, it } from "vitest";
import { VILLAGE_CONSTANTS, type Village } from "@raventide/engine";
import { buildVillageSummary, isVillageRaided, villageActionPreview } from "../ui/villageView.js";

const village: Village = {
  id: "village-1_2",
  name: "Askby",
  coord: { q: 1, r: 2 },
  population: 60,
  militia: 40,
  lastRaidedTurn: 0
};

describe("village view", () => {
  it("reports population, militia and a ready raid for an untouched village", () => {
    expect(buildVillageSummary(village, 10)).toEqual({
      name: "Askby",
      population: 60,
      militia: 40,
      raidReadyInTurns: 0
    });
    expect(isVillageRaided(village, 10)).toBe(false);
  });

  it("counts down the raid cooldown after a raid", () => {
    const raided = { ...village, lastRaidedTurn: 10, militia: 20 };
    expect(buildVillageSummary(raided, 12).raidReadyInTurns).toBe(VILLAGE_CONSTANTS.raidCooldownTurns - 2);
    expect(isVillageRaided(raided, 12)).toBe(true);
    expect(isVillageRaided(raided, 10 + VILLAGE_CONSTANTS.raidCooldownTurns)).toBe(false);
  });

  it("names the ruins outcome of a raze in its preview", () => {
    expect(villageActionPreview("RAZE", village)).toContain("ruins");
    expect(villageActionPreview("RAID", village)).toContain("up to");
    expect(villageActionPreview("CAPTURE", village)).toContain(String(VILLAGE_CONSTANTS.captureMinKarls));
  });
});
