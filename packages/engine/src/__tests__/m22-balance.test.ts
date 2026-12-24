import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  BATTLE_DOCTRINES,
  GROUP_ORDERS,
  autoResolveLandBattle,
  deployLandBattle,
  loadSimWasm,
  Xoshiro128StarStar,
  type CombatRegimentInput,
  type LandBattleInput,
  type RegimentKind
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
const TERRAINS = ["FARMLAND", "LIGHT_FOREST", "DENSE_FOREST", "HILLS"] as const;

describe("M22 board sim balance", () => {
  it("agrees with auto-resolve on the winner in at least 75% of seeded matchups", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));
    const rng = Xoshiro128StarStar.fromSeed(2222);
    const pick = <T>(xs: readonly T[]): T => xs[rng.nextU32() % xs.length]!;
    const side = (prefix: string): CombatRegimentInput[] =>
      Array.from({ length: 1 + (rng.nextU32() % 6) }, (_, i) => ({
        id: `${prefix}${i}`,
        kind: pick(KINDS),
        count: 10 + (rng.nextU32() % 51),
        maxCount: 60,
        xp: rng.nextU32() % 101,
        gearTier: rng.nextU32() % 3,
        order: pick(GROUP_ORDERS)
      }));
    const total = 300;
    let agree = 0;
    for (let i = 0; i < total; i++) {
      const input: LandBattleInput = {
        seed: rng.nextU32(),
        terrain: pick(TERRAINS),
        season: "Summer",
        attackerElevation: 1,
        defenderElevation: 1,
        riverCrossing: false,
        fortificationPct: 0,
        defenderRationPenaltyPct: 0,
        attackerDoctrine: pick(BATTLE_DOCTRINES),
        defenderDoctrine: pick(BATTLE_DOCTRINES),
        attackers: side("a"),
        defenders: side("d")
      };
      if (sim.simulateLandBattle(deployLandBattle(input)).winner === autoResolveLandBattle(input).winner) agree++;
    }
    console.log(`board/auto-resolve agreement ${agree}/${total}`);
    expect(agree / total).toBeGreaterThanOrEqual(0.75);
  });
});
