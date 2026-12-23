import { describe, expect, it } from "vitest";
import { buildTurnReportLines, buildVoyageLines } from "../ui/turnReportLines.js";

const RESOURCES = { timber: 0, iron: 0, stone: 0, silver: 0 };

describe("M14 turn report reports voyages, feasts, thralls and expeditions", () => {
  it("lists departure, return, loss, feast, thrall sale, and expedition events", () => {
    const events = [
      { kind: "VOYAGE_DEPARTED", message: "Hird sailed for the Irish monasteries, back in 2 turns" },
      { kind: "VOYAGE_RETURNED", message: "Hird returned with treasure: 80 Silver" },
      { kind: "VOYAGE_LOST", message: "Hird was lost at sea on the voyage to the Frankish coast" },
      { kind: "FEAST_HELD", message: "Hjalmhold held a feast" },
      { kind: "THRALLS_SOLD", message: "Hjalmhold sold 2 thralls for 40 Silver" },
      { kind: "EXPEDITION_RESOLVED", message: "Hird raided Ulfheim" },
      { kind: "XP_DECAY", message: "unrelated" }
    ];
    const lines = buildTurnReportLines(RESOURCES, RESOURCES, events);
    expect(lines).toEqual([
      "Resources: +0 timber, +0 iron, +0 stone, +0 silver",
      ...events.slice(0, 6).map((e) => e.message)
    ]);
  });

  it("describes each active voyage with its turns left", () => {
    const state = {
      turn: 5,
      voyages: [
        {
          factionId: "clan-bjorn",
          returnTurn: 7,
          destination: "IRISH_MONASTERIES",
          warband: { name: "Bjorn Hird" }
        },
        { factionId: "clan-astrid", returnTurn: 9, destination: "UNKNOWN_WEST", warband: { name: "Astrid Hird" } }
      ]
    } as unknown as Parameters<typeof buildVoyageLines>[0];
    expect(buildVoyageLines(state, "clan-bjorn")).toEqual([
      "Bjorn Hird is at sea to the Irish monasteries, back in 2 turns."
    ]);
  });
});
