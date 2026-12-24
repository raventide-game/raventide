import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  BATTLE_DOCTRINES,
  GROUP_ORDERS,
  deployLandBattle,
  inDeployZone,
  loadSimWasm,
  startsHidden,
  visibleBoardUnits,
  Xoshiro128StarStar,
  type CombatRegimentInput,
  type LandBattleInput,
  type RegimentKind,
  type UnitFrame
} from "../index.js";

const engineRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const wasmPath = path.join(engineRoot, "wasm", "raventide_sim_wasm.wasm");

const KINDS: readonly RegimentKind[] = [
  "HIRD_WARRIORS",
  "SPEARMEN",
  "ARCHERS",
  "SCOUTS",
  "HUSKARLS",
  "AXEMEN",
  "SHIP_CREW"
];

function reg(id: string, kind: RegimentKind, extra: Partial<CombatRegimentInput> = {}): CombatRegimentInput {
  return { id, kind, count: 50, maxCount: 60, xp: 40, gearTier: 0, order: "FLANK", ...extra };
}

function battle(extra: Partial<LandBattleInput> = {}): LandBattleInput {
  return {
    seed: 7,
    terrain: "FARMLAND",
    season: "Summer",
    attackerElevation: 1,
    defenderElevation: 1,
    riverCrossing: false,
    fortificationPct: 0,
    defenderRationPenaltyPct: 0,
    attackerDoctrine: "WEDGE_CHARGE",
    defenderDoctrine: "SHIELD_WALL",
    attackers: [reg("a1", "ARCHERS"), reg("a2", "HIRD_WARRIORS"), reg("a3", "SPEARMEN")],
    defenders: [reg("d1", "HUSKARLS"), reg("d2", "ARCHERS")],
    ...extra
  };
}

describe("M21 battle board helpers", () => {
  it("places melee in front and bows one column back like the sim", () => {
    const deployed = deployLandBattle(battle());
    const cells = [...deployed.attackers, ...deployed.defenders].map((r) => [r.id, r.x, r.y]);
    expect(cells).toEqual([
      ["a1", 2, 5],
      ["a2", 3, 5],
      ["a3", 3, 6],
      ["d1", 20, 5],
      ["d2", 21, 5]
    ]);
  });

  it("keeps explicit cells and rejects bad ones", () => {
    const moved = deployLandBattle(battle({ attackers: [reg("a1", "ARCHERS", { x: 0, y: 0 }), reg("a2", "HIRD_WARRIORS")] }));
    expect(moved.attackers[0]).toMatchObject({ x: 0, y: 0 });
    expect(moved.attackers[1]).toMatchObject({ x: 3, y: 5 });
    expect(() => deployLandBattle(battle({ attackers: [reg("a1", "ARCHERS", { x: 4, y: 0 })] }))).toThrow(/outside its zone/);
    expect(() => deployLandBattle(battle({ attackers: [reg("a1", "ARCHERS", { x: 1 })] }))).toThrow(/both x and y/);
    expect(() =>
      deployLandBattle(
        battle({ attackers: [reg("a1", "ARCHERS", { x: 1, y: 1 }), reg("a2", "SCOUTS", { x: 1, y: 1 })] })
      )
    ).toThrow(/shares a cell/);
  });

  it("lets forest ambushers deploy up to the enemy line", () => {
    expect(inDeployZone(0, false, 3, 0)).toBe(true);
    expect(inDeployZone(0, false, 4, 0)).toBe(false);
    expect(inDeployZone(0, true, 19, 11)).toBe(true);
    expect(inDeployZone(0, true, 20, 11)).toBe(false);
    expect(inDeployZone(1, false, 20, 0)).toBe(true);
    expect(inDeployZone(1, false, 19, 0)).toBe(false);
    expect(inDeployZone(1, true, 4, 0)).toBe(true);
    expect(inDeployZone(0, false, -1, 0)).toBe(false);
    expect(inDeployZone(0, false, 1.5, 0)).toBe(false);
  });

  it("hides ambushers unless the other side has scouts", () => {
    const ambush = battle({ terrain: "DENSE_FOREST", defenderDoctrine: "FOREST_AMBUSH" });
    expect(startsHidden(ambush, 1)).toBe(true);
    expect(startsHidden(ambush, 0)).toBe(false);
    expect(startsHidden({ ...ambush, attackers: [...ambush.attackers, reg("a9", "SCOUTS")] }, 1)).toBe(false);
    expect(startsHidden({ ...ambush, terrain: "FARMLAND" }, 1)).toBe(false);
  });

  it("shows own units always and enemy units only when not hidden or fled", () => {
    const unit = (id: string, hidden: boolean, fled = false): UnitFrame => ({
      id,
      x: 0,
      y: 0,
      count: 1,
      routed: false,
      fled,
      hidden,
      action: "IDLE"
    });
    const shown = visibleBoardUnits(
      [unit("a1", true), unit("d1", true), unit("d2", false), unit("d3", false, true)],
      new Set(["a1"])
    );
    expect(shown.map((u) => u.id)).toEqual(["a1", "d2"]);
  });

  it("matches the sim's own deployment in random battles with every unit kind", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));
    const rng = Xoshiro128StarStar.fromSeed(2121);
    const pick = <T>(xs: readonly T[]): T => xs[rng.nextU32() % xs.length]!;
    const side = (prefix: string): CombatRegimentInput[] =>
      Array.from({ length: 1 + (rng.nextU32() % 6) }, (_, i) =>
        reg(`${prefix}${i}`, pick(KINDS), { order: pick(GROUP_ORDERS) })
      );
    for (let i = 0; i < 60; i++) {
      const input = battle({
        seed: rng.nextU32(),
        terrain: i % 2 === 0 ? "DENSE_FOREST" : "FARMLAND",
        attackerDoctrine: pick(BATTLE_DOCTRINES),
        defenderDoctrine: pick(BATTLE_DOCTRINES),
        attackers: side("a"),
        defenders: side("d")
      });
      expect(sim.simulateLandBattle(deployLandBattle(input))).toEqual(sim.simulateLandBattle(input));
    }
  });
});
