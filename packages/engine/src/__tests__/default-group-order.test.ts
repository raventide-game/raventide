import { describe, expect, it } from "vitest";
import {
  BOARD_UNIT_STATS,
  defaultGroupOrder,
  REGIMENT_SPECS,
  withDefaultOrders,
  type CombatRegimentInput,
  type RegimentKind
} from "../index.js";

const reg = (kind: RegimentKind): CombatRegimentInput => ({
  id: kind,
  kind,
  count: 50,
  maxCount: 50,
  xp: 0,
  gearTier: 0,
  order: "HOLD"
});

describe("default group orders", () => {
  it("gives each unit type a default order", () => {
    const orders = Object.fromEntries(
      (Object.keys(REGIMENT_SPECS) as RegimentKind[]).map((k) => [k, defaultGroupOrder(k)])
    );
    expect(orders).toEqual({
      HIRD_WARRIORS: "FLANK",
      SPEARMEN: "HOLD",
      SHIELDMAIDENS: "HOLD",
      VALKYRIE_GUARD: "HOLD",
      AXEMEN: "FLANK",
      HUSKARLS: "FLANK",
      BERSERKERS: "FLANK",
      ARCHERS: "SKIRMISH",
      HUNTERS: "SKIRMISH",
      OUTRIDERS: "SKIRMISH",
      HEAVY_CAVALRY: "FLANK",
      SLEIPNIR_RIDERS: "FLANK",
      SCOUTS: "SKIRMISH",
      SHIP_CREW: "FLANK",
      DRAKKAR_MARINES: "FLANK"
    });
  });

  it("makes every bow unit skirmish", () => {
    for (const kind of Object.keys(BOARD_UNIT_STATS) as RegimentKind[]) {
      if (BOARD_UNIT_STATS[kind].ranged) expect(defaultGroupOrder(kind)).toBe("SKIRMISH");
    }
  });

  it("applies the defaults to a mixed army", () => {
    expect(withDefaultOrders([reg("SPEARMEN"), reg("HUSKARLS"), reg("ARCHERS")]).map((r) => r.order)).toEqual([
      "HOLD",
      "FLANK",
      "SKIRMISH"
    ]);
  });

  it("engages with an army that would only hold, so an attack cannot stall", () => {
    expect(withDefaultOrders([reg("SPEARMEN"), reg("SPEARMEN")]).map((r) => r.order)).toEqual(["FLANK", "FLANK"]);
  });

  it("keeps an explicit order", () => {
    expect(withDefaultOrders([reg("ARCHERS")], "HOLD").map((r) => r.order)).toEqual(["HOLD"]);
  });
});
