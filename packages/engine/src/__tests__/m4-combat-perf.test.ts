import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  loadSimWasm,
  Xoshiro128StarStar,
  type BattleDoctrine,
  type LandBattleInput,
  type NavalBattleInput
} from "../index.js";

const engineRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const wasmPath = path.join(engineRoot, "wasm", "raventide_sim_wasm.wasm");

describe("M4 Rust/WASM Combat Performance Guard", () => {
  it("resolves 100 full land battles and 50 naval battles through WASM under 250ms", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));
    const rng = Xoshiro128StarStar.fromSeed(424242);
    const doctrines: readonly BattleDoctrine[] = [
      "SHIELD_WALL",
      "HIT_AND_RUN",
      "WEDGE_CHARGE",
      "FOREST_AMBUSH",
      "FEIGNED_RETREAT"
    ];

    // Warm up JIT / WASM linear memory allocator
    sim.simulateLandBattle({
      seed: 1,
      terrain: "FARMLAND",
      season: "Summer",
      attackerElevation: 1,
      defenderElevation: 1,
      riverCrossing: false,
      fortificationPct: 0,
      defenderRationPenaltyPct: 0,
      attackerDoctrine: "HIT_AND_RUN",
      defenderDoctrine: "SHIELD_WALL",
      attackers: [
        { id: "w1", kind: "ARCHERS", count: 60, maxCount: 60, xp: 0, gearTier: 0, order: "SKIRMISH" }
      ],
      defenders: [
        { id: "w2", kind: "HUSKARLS", count: 60, maxCount: 60, xp: 0, gearTier: 0, order: "HOLD" }
      ]
    });

    const t0 = performance.now();
    let totalFrames = 0;

    for (let i = 0; i < 100; i++) {
      const req: LandBattleInput = {
        seed: rng.nextU32() + i,
        terrain: i % 3 === 0 ? "DENSE_FOREST" : i % 2 === 0 ? "HILLS" : "FARMLAND",
        season: "Summer",
        attackerElevation: 1,
        defenderElevation: 2,
        riverCrossing: i % 4 === 0,
        fortificationPct: i % 5 === 0 ? 15 : 0,
        defenderRationPenaltyPct: i % 5 === 0 ? 20 : 0,
        attackerDoctrine: doctrines[i % doctrines.length]!,
        defenderDoctrine: doctrines[(i + 2) % doctrines.length]!,
        attackers: [
          { id: "a1", kind: "HIRD_WARRIORS", count: 80, maxCount: 80, xp: 100, gearTier: 1, order: "FLANK" },
          { id: "a2", kind: "ARCHERS", count: 60, maxCount: 60, xp: 80, gearTier: 1, order: "SKIRMISH" }
        ],
        defenders: [
          { id: "d1", kind: "HUSKARLS", count: 60, maxCount: 60, xp: 120, gearTier: 1, order: "HOLD" },
          { id: "d2", kind: "SPEARMEN", count: 70, maxCount: 70, xp: 60, gearTier: 0, order: "HOLD" }
        ]
      };
      const res = sim.simulateLandBattle(req);
      totalFrames += res.frames.length;
    }

    for (let i = 0; i < 50; i++) {
      const req: NavalBattleInput = {
        seed: rng.nextU32() + 10_000 + i,
        environment: i % 2 === 0 ? "COASTAL_FJORD" : "OPEN_SEA",
        season: "Summer",
        attackerTactic: i % 3 === 0 ? "RAM" : i % 3 === 1 ? "GRAPPLE_AND_BOARD" : "ARROW_EXCHANGE",
        defenderTactic: "ARROW_EXCHANGE",
        attackers: [
          { id: "s1", shipClass: "DRAKKAR", hullHp: 140, maxHullHp: 140, crewCount: 60, crewMax: 60, crewXp: 100, gearTier: 1 },
          { id: "s2", shipClass: "KARVE", hullHp: 85, maxHullHp: 85, crewCount: 30, crewMax: 30, crewXp: 50, gearTier: 0 }
        ],
        defenders: [
          { id: "e1", shipClass: "KNARR", hullHp: 110, maxHullHp: 110, crewCount: 35, crewMax: 35, crewXp: 50, gearTier: 0 },
          { id: "e2", shipClass: "KARVE", hullHp: 85, maxHullHp: 85, crewCount: 30, crewMax: 30, crewXp: 50, gearTier: 0 }
        ]
      };
      const res = sim.simulateNavalBattle(req);
      totalFrames += res.frames.length;
    }

    const elapsedMs = performance.now() - t0;
    expect(totalFrames).toBeGreaterThan(300);
    expect(elapsedMs).toBeLessThan(250);
  });
});
