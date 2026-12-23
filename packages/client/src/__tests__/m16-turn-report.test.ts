import { describe, expect, it } from "vitest";
import { buildTurnReportLines } from "../ui/turnReportLines.js";

const before = { timber: 100, iron: 20, stone: 40, silver: 300 };
const after = { timber: 112, iron: 20, stone: 35, silver: 296 };

describe("turn report lines", () => {
  it("lists signed resource changes for the turn", () => {
    const lines = buildTurnReportLines(before, after, []);
    expect(lines).toEqual(["Resources: +12 timber, +0 iron, -5 stone, -4 silver"]);
  });

  it("adds only the events that change the player's situation", () => {
    const lines = buildTurnReportLines(before, after, [
      { kind: "MONTH_ADVANCED", message: "Mid Summer" },
      { kind: "CONSTRUCTION_COMPLETED", message: "Hrafnsvik completed Farmstead" },
      { kind: "RECRUITMENT_COMPLETED", message: "Hird regiment recruited" },
      { kind: "SETTLEMENT_PILLAGED", message: "Ulfheim pillaged for 84 Silver" },
      { kind: "WAR_DECLARED", message: "bot1 declared war on bot0" },
      { kind: "XP_DECAY", message: "Regiment lost XP" }
    ]);
    expect(lines).toEqual([
      "Resources: +12 timber, +0 iron, -5 stone, -4 silver",
      "Hrafnsvik completed Farmstead",
      "Hird regiment recruited",
      "Ulfheim pillaged for 84 Silver",
      "bot1 declared war on bot0"
    ]);
  });
});
