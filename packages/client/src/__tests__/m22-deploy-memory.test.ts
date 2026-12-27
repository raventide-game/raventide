import { describe, expect, it } from "vitest";
import type { CombatRegimentInput, LandBattleInput } from "@raventide/engine";
import { recallDeployment, rememberDeployment } from "../ui/deployMemory";

function memoryStore() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
}

const reg = (id: string, x?: number, y?: number): CombatRegimentInput =>
  ({ id, kind: "HUSKARLS", count: 50, maxCount: 50, xp: 0, gearTier: 0, order: "HOLD", ...(x === undefined ? {} : { x, y }) }) as CombatRegimentInput;

const input = (attackers: CombatRegimentInput[]): LandBattleInput => ({
  seed: 1,
  terrain: "FARMLAND",
  season: "Summer",
  attackerElevation: 1,
  defenderElevation: 1,
  riverCrossing: false,
  fortificationPct: 0,
  defenderRationPenaltyPct: 0,
  attackerDoctrine: "SHIELD_WALL",
  defenderDoctrine: "SHIELD_WALL",
  attackers,
  defenders: []
});

describe("deployment memory", () => {
  it("restores the last committed cells of the same regiments", () => {
    const store = memoryStore();
    rememberDeployment([reg("a", 1, 2), reg("b", 3, 4)], store);
    const out = recallDeployment(input([reg("a"), reg("b"), reg("c")]), store);
    expect(out.attackers.map((r) => [r.id, r.x, r.y])).toEqual([
      ["a", 1, 2],
      ["b", 3, 4],
      ["c", undefined, undefined]
    ]);
  });

  it("drops cells outside the deploy zone and duplicate cells", () => {
    const store = memoryStore();
    rememberDeployment([reg("a", 19, 2), reg("b", 1, 1), reg("c", 1, 1)], store);
    const out = recallDeployment(input([reg("a"), reg("b"), reg("c")]), store);
    expect(out.attackers.map((r) => r.x)).toEqual([undefined, 1, undefined]);
  });

  it("keeps the newest cells when long ids would overflow storage", () => {
    const store = memoryStore();
    const longId = (i: number) => `${"r".repeat(200)}-${i}`;
    rememberDeployment(Array.from({ length: 400 }, (_, i) => reg(longId(i), 1, 1)), store);
    rememberDeployment([reg("newest", 2, 3)], store);
    expect(store.getItem("raventide.deployMemory")!.length).toBeLessThanOrEqual(64_000);
    const out = recallDeployment(input([reg(longId(399)), reg("newest")]), store);
    expect(out.attackers.map((r) => r.x)).toEqual([1, 2]);
  });

  it("ignores corrupt storage", () => {
    const store = memoryStore();
    store.setItem("raventide.deployMemory", "{not json");
    expect(recallDeployment(input([reg("a")]), store).attackers[0]!.x).toBeUndefined();
    store.setItem("raventide.deployMemory", JSON.stringify({ a: ["1", 2] }));
    expect(recallDeployment(input([reg("a")]), store).attackers[0]!.x).toBeUndefined();
    store.setItem("raventide.deployMemory", JSON.stringify({ a: [1, 2], pad: "x".repeat(70_000) }));
    expect(recallDeployment(input([reg("a")]), store).attackers[0]!.x).toBeUndefined();
  });

  it("recalls forward ambush cells in LIGHT_FOREST when attackerAmbushStance is active", () => {
    const store = memoryStore();
    rememberDeployment([reg("a", 10, 4)], store);
    const out = recallDeployment(
      {
        ...input([reg("a")]),
        terrain: "LIGHT_FOREST",
        attackerDoctrine: "FOREST_AMBUSH",
        attackerAmbushStance: true
      },
      store
    );
    expect(out.attackers[0]!.x).toBe(10);
    expect(out.attackers[0]!.y).toBe(4);
  });
});
