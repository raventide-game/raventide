import { describe, expect, it } from "vitest";
import type { AxialCoord } from "@raventide/engine";
import { planMarchTurns, type MarchRoute } from "../ui/marchPlanning.js";

const line = (n: number): AxialCoord[] => Array.from({ length: n }, (_, q) => ({ q, r: 0 }));

function lineRoutes(stepCost: number) {
  return (from: AxialCoord, to: AxialCoord): MarchRoute | null => {
    if (from.r !== 0 || to.r !== 0) return null;
    const path = line(20).filter((c) =>
      from.q <= to.q ? c.q >= from.q && c.q <= to.q : c.q <= from.q && c.q >= to.q
    );
    const ordered = from.q <= to.q ? path : [...path].reverse();
    return { path: ordered, cost: (ordered.length - 1) * stepCost };
  };
}

describe("march planning", () => {
  it("plans a one-turn march when the whole route fits the remaining MP", () => {
    const plan = planMarchTurns({ q: 0, r: 0 }, { q: 3, r: 0 }, 30, 30, lineRoutes(10));
    expect(plan).toEqual({ turns: 1, stops: [{ q: 3, r: 0 }] });
  });

  it("splits a longer route into turns of at most the full MP and drops unused MP at turn end", () => {
    const plan = planMarchTurns({ q: 0, r: 0 }, { q: 7, r: 0 }, 25, 20, lineRoutes(10));
    expect(plan?.turns).toBe(4);
    expect(plan?.stops.map((s) => s.q)).toEqual([2, 4, 6, 7]);
  });

  it("returns null when one step costs more than a full turn of MP", () => {
    expect(planMarchTurns({ q: 0, r: 0 }, { q: 2, r: 0 }, 10, 10, lineRoutes(15))).toBeNull();
  });
});
