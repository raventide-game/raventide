import { describe, expect, it } from "vitest";
import { buildTurnReportLines, type TurnReportEvent } from "../ui/turnReportLines";

const flat = { timber: 0, iron: 0, stone: 0, silver: 0 };

describe("turn report events", () => {
  it("reports winter omens, sea ice, tribute and chained dilemmas", () => {
    const events: TurnReportEvent[] = [
      { kind: "WINTER_OMEN", message: "A hard winter is coming." },
      { kind: "SEA_ICE", message: "Sea ice closes the fjords." },
      { kind: "BLIZZARD", message: "Blizzard buries the roads.", factionId: "p1" },
      { kind: "HARD_FROST", message: "Hard frost kills the stores.", factionId: "p1" },
      { kind: "VILLAGE_TRIBUTARY", message: "Askby pays tribute." },
      { kind: "DILEMMA_CHAINED", message: "A follow-up dilemma arrives." }
    ];
    const lines = buildTurnReportLines(flat, flat, events, "p1");
    expect(lines).toEqual(expect.arrayContaining(events.map((e) => e.message)));
  });

  it("reports winter attrition losses per faction", () => {
    const message = "Clan One lost 12 men to winter attrition (2 warbands)";
    const lines = buildTurnReportLines(flat, flat, [{ kind: "WINTER_ATTRITION", message }]);
    expect(lines).toContain(message);
  });

  it("shows renown with its sources only for the local faction", () => {
    const events: TurnReportEvent[] = [
      {
        kind: "RENOWN_GAINED",
        message: "Clan Two gained renown.",
        factionId: "p2",
        amount: 9,
        sources: { BATTLE: 9 }
      },
      {
        kind: "RENOWN_GAINED",
        message: "Clan One gained renown.",
        factionId: "p1",
        amount: 7,
        sources: { HOLDINGS: 4, VILLAGES: 3 }
      }
    ];
    const lines = buildTurnReportLines(flat, flat, events, "p1");
    expect(lines).toContain("Renown +7 from holdings +4, villages +3");
    expect(lines.some((line) => line.includes("Clan Two"))).toBe(false);
  });

  it("names the single renown source in the turn report", () => {
    const lines = buildTurnReportLines(flat, flat, [
      { kind: "RENOWN_GAINED", message: "x", factionId: "p1", amount: 5, sources: { DEEDS: 5 } }
    ]);
    expect(lines).toContain("Renown +5 from deeds");
  });

  it("drops another faction's events and keeps battles and coalition changes", () => {
    const events: TurnReportEvent[] = [
      { kind: "COALITION_FORMED", message: "Coalition formed against Clan One.", factionId: "p2" },
      { kind: "BATTLE_RESOLVED", message: "Clan Two defeated Clan Three at the ford." },
      { kind: "BLIZZARD", message: "Blizzard hits Clan Two.", factionId: "p2" }
    ];
    const lines = buildTurnReportLines(flat, flat, events, "p1");
    expect(lines).toContain("Coalition formed against Clan One.");
    expect(lines).toContain("Clan Two defeated Clan Three at the ford.");
    expect(lines).not.toContain("Blizzard hits Clan Two.");
  });

  it("reports famine, delayed consequences, and treaties while filtering other factions' private economic events", () => {
    const events: TurnReportEvent[] = [
      { kind: "FAMINE", message: "Hrafnsvik suffered famine", factionId: "p1" },
      { kind: "FAMINE", message: "Ulfheim suffered famine", factionId: "p2" },
      { kind: "DELAYED_CONSEQUENCE", message: "Clan One: The oath comes due", factionId: "p1" },
      { kind: "CONSTRUCTION_COMPLETED", message: "Ulfheim completed Farmstead", factionId: "p2" },
      { kind: "TREATY_ACCEPTED", message: "Clan One and Clan Two signed a Trade Pact" },
      { kind: "EXPEDITION_DISCOVERY", message: "Hird made a discovery", factionId: "p1" }
    ];
    const lines = buildTurnReportLines(flat, flat, events, "p1");
    expect(lines).toContain("Hrafnsvik suffered famine");
    expect(lines).toContain("Clan One: The oath comes due");
    expect(lines).toContain("Clan One and Clan Two signed a Trade Pact");
    expect(lines).toContain("Hird made a discovery");
    expect(lines).not.toContain("Ulfheim suffered famine");
    expect(lines).not.toContain("Ulfheim completed Farmstead");
  });
});
