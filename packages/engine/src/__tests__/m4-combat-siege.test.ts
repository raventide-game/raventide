import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  applyCommand,
  applyTurnBatch,
  buildSiegeAssaultInput,
  computeSiegeSurvivalTurns,
  computeStateHash,
  createInitialState,
  decodeSaveFile,
  encodeSaveFile,
  HexMap,
  loadSimWasm,
  RATIONING_SPECS,
  sha256Hex,
  canonicalStringify,
  TWIN_FJORDS_MAP,
  Xoshiro128StarStar,
  type BattleDoctrine,
  type LandBattleInput,
  type NavalBattleInput,
  type RationingPolicy
} from "../index.js";

const engineRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const wasmPath = path.join(engineRoot, "wasm", "raventide_sim_wasm.wasm");

describe("M4 Rust/WASM Combat, Naval & Multi-Turn Siege Engine", () => {
  const twinFjords = HexMap.fromDefinition(TWIN_FJORDS_MAP);

  it("proves Hit-and-Run fast archers outperform static stand-and-fight vs slow heavy infantry via WASM", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));

    const makeReq = (doctrine: BattleDoctrine, order: "SKIRMISH" | "HOLD"): LandBattleInput => ({
      seed: 1337,
      terrain: "FARMLAND",
      season: "Summer",
      attackerElevation: 1,
      defenderElevation: 1,
      riverCrossing: false,
      fortificationPct: 0,
      defenderRationPenaltyPct: 0,
      attackerDoctrine: doctrine,
      defenderDoctrine: "SHIELD_WALL",
      attackers: [
        { id: "a1", kind: "ARCHERS", count: 60, maxCount: 60, xp: 0, gearTier: 0, order },
        { id: "a2", kind: "ARCHERS", count: 60, maxCount: 60, xp: 0, gearTier: 0, order }
      ],
      defenders: [
        { id: "d1", kind: "HUSKARLS", count: 60, maxCount: 60, xp: 0, gearTier: 0, order: "HOLD" }
      ]
    });

    const hitAndRun = sim.simulateLandBattle(makeReq("HIT_AND_RUN", "SKIRMISH"));
    const standAndFight = sim.simulateLandBattle(makeReq("SHIELD_WALL", "HOLD"));

    expect(hitAndRun.winner).toBe("ATTACKER");
    expect(hitAndRun.attackerCasualties).toBeLessThan(standAndFight.attackerCasualties);
    expect(hitAndRun.frames.length).toBeGreaterThan(3);
  });

  it("proves Forest Ambush skips the opening volley and starts immediately in Melee via WASM", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));
    const res = sim.simulateLandBattle({
      seed: 793,
      terrain: "DENSE_FOREST",
      season: "Autumn",
      attackerElevation: 1,
      defenderElevation: 1,
      riverCrossing: false,
      fortificationPct: 0,
      defenderRationPenaltyPct: 0,
      attackerDoctrine: "FOREST_AMBUSH",
      defenderDoctrine: "SHIELD_WALL",
      attackers: [
        { id: "a1", kind: "HIRD_WARRIORS", count: 80, maxCount: 80, xp: 100, gearTier: 1, order: "FLANK" }
      ],
      defenders: [
        { id: "d1", kind: "ARCHERS", count: 60, maxCount: 60, xp: 0, gearTier: 0, order: "HOLD" }
      ]
    });

    expect(res.skippedOpeningVolley).toBe(true);
    expect(res.frames[0]!.band).toBe("MELEE");
    expect(res.frames[0]!.distanceBp).toBe(0);
    expect(res.frames[0]!.phase).toBe("ForestAmbush");
  });

  it("simulates deterministic Naval battles (Arrow Exchange, Ram, Grapple & Board) via WASM", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));
    const req: NavalBattleInput = {
      seed: 9988,
      environment: "COASTAL_FJORD",
      season: "Summer",
      attackerTactic: "RAM",
      defenderTactic: "ARROW_EXCHANGE",
      attackers: [
        {
          id: "drakkar-1",
          shipClass: "DRAKKAR",
          hullHp: 140,
          maxHullHp: 140,
          crewCount: 60,
          crewMax: 60,
          crewXp: 120,
          gearTier: 1
        }
      ],
      defenders: [
        {
          id: "knarr-1",
          shipClass: "KNARR",
          hullHp: 110,
          maxHullHp: 110,
          crewCount: 35,
          crewMax: 35,
          crewXp: 0,
          gearTier: 0
        }
      ]
    };

    const r1 = sim.simulateNavalBattle(req);
    const r2 = sim.simulateNavalBattle(req);
    expect(r1.winner).toBe("ATTACKER");
    expect(r1.frames.some((f) => f.phase === "RamImpact")).toBe(true);
    expect(sha256Hex(canonicalStringify(r1))).toBe(sha256Hex(canonicalStringify(r2)));
  });

  it("produces bit-identical hashes across 100 random WASM land battles", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));
    const rng = Xoshiro128StarStar.fromSeed(202604);
    const terrains = ["FARMLAND", "LIGHT_FOREST", "DENSE_FOREST", "HILLS", "SETTLEMENT"] as const;
    const doctrines: readonly BattleDoctrine[] = [
      "SHIELD_WALL",
      "HIT_AND_RUN",
      "WEDGE_CHARGE",
      "FOREST_AMBUSH",
      "FEIGNED_RETREAT"
    ];
    const kinds = ["HIRD_WARRIORS", "SPEARMEN", "ARCHERS", "SCOUTS", "HUSKARLS"] as const;

    for (let i = 0; i < 100; i++) {
      const req: LandBattleInput = {
        seed: rng.nextU32() + i * 31,
        terrain: terrains[rng.nextInt(terrains.length)]!,
        season: "Summer",
        attackerElevation: 1 + rng.nextInt(3),
        defenderElevation: 1 + rng.nextInt(3),
        riverCrossing: rng.nextInt(2) === 1,
        fortificationPct: rng.nextInt(25),
        defenderRationPenaltyPct: rng.nextInt(30),
        attackerDoctrine: doctrines[rng.nextInt(doctrines.length)]!,
        defenderDoctrine: doctrines[rng.nextInt(doctrines.length)]!,
        attackers: [
          {
            id: "a1",
            kind: kinds[rng.nextInt(kinds.length)]!,
            count: 50,
            maxCount: 60,
            xp: rng.nextInt(500),
            gearTier: rng.nextInt(4),
            order: "SKIRMISH"
          }
        ],
        defenders: [
          {
            id: "d1",
            kind: kinds[rng.nextInt(kinds.length)]!,
            count: 50,
            maxCount: 60,
            xp: rng.nextInt(500),
            gearTier: rng.nextInt(4),
            order: "HOLD"
          }
        ]
      };
      const h1 = sha256Hex(canonicalStringify(sim.simulateLandBattle(req)));
      const h2 = sha256Hex(canonicalStringify(sim.simulateLandBattle(req)));
      expect(h1).toBe(h2);
    }
  });

  it("proves Half and Starvation rations extend siege duration while lowering garrison combat power", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));
    const baseState = createInitialState(
      {
        seed: 79301,
        mapId: "twin-fjords",
        factions: [
          { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
          { id: "clan-astrid", name: "Clan Astrid", isHuman: false }
        ]
      },
      twinFjords
    );

    const enemySettlement = baseState.settlements.find((s) => s.factionId === "clan-astrid")!;
    const bjornHird = baseState.warbands.find((w) => w.id === "clan-bjorn-hird")!;

    // Place besieger adjacent to Ulfheim (16, 4) -> (15, 4)
    const stagedState = {
      ...baseState,
      warbands: baseState.warbands.map((w) =>
        w.id === bjornHird.id ? { ...w, coord: { q: enemySettlement.coord.q - 1, r: enemySettlement.coord.r } } : w
      )
    };

    const besieged = applyCommand(
      stagedState,
      {
        type: "START_SIEGE",
        factionId: "clan-bjorn",
        warbandId: bjornHird.id,
        settlementId: enemySettlement.id
      },
      twinFjords
    ).state;

    expect(besieged.sieges).toHaveLength(1);
    const siege = besieged.sieges[0]!;

    // Compare survival duration under FULL vs HALF vs STARVATION rationing (blockaded)
    const fullTurns = computeSiegeSurvivalTurns(enemySettlement, "FULL", true, "Spring");
    const halfTurns = computeSiegeSurvivalTurns(enemySettlement, "HALF", true, "Spring");
    const starveTurns = computeSiegeSurvivalTurns(enemySettlement, "STARVATION", true, "Spring");

    expect(halfTurns).toBeGreaterThan(fullTurns);
    expect(starveTurns).toBeGreaterThan(halfTurns);

    // Coastal smuggling without naval blockade extends survival compared to full blockade
    const unblockedTurns = computeSiegeSurvivalTurns(enemySettlement, "FULL", false, "Spring");
    expect(unblockedTurns).toBeGreaterThanOrEqual(fullTurns);

    // Compare actual WASM Wall Assault combat outcomes across rationing policies
    const runAssault = (policy: RationingPolicy) => {
      const updated = applyCommand(
        besieged,
        {
          type: "SET_SIEGE_RATIONS",
          factionId: "clan-astrid",
          settlementId: enemySettlement.id,
          policy
        },
        twinFjords
      ).state;
      const activeSiege = updated.sieges.find((s) => s.id === siege.id)!;
      const req = buildSiegeAssaultInput(updated, activeSiege, twinFjords, "WEDGE_CHARGE", "SHIELD_WALL");
      expect(req.defenderRationPenaltyPct).toBe(RATIONING_SPECS[policy].garrisonCombatPenaltyPct);
      return sim.simulateLandBattle(req);
    };

    const assaultFull = runAssault("FULL");
    const assaultHalf = runAssault("HALF");
    const assaultStarve = runAssault("STARVATION");

    expect(assaultStarve.attackerCasualties).toBeLessThan(assaultFull.attackerCasualties);
    expect(assaultHalf.attackerCasualties).toBeLessThanOrEqual(assaultFull.attackerCasualties);

    // Siege equipment reduces fortification bonus and saves roundtrip cleanly
    const withRam = applyCommand(
      besieged,
      {
        type: "BUILD_SIEGE_EQUIPMENT",
        factionId: "clan-bjorn",
        siegeId: siege.id,
        equipment: "RAM"
      },
      twinFjords
    ).state;
    expect(withRam.sieges[0]!.rams).toBe(1);

    const afterTurn = applyTurnBatch(withRam, { turn: 1, commands: [] }, twinFjords).state;
    expect(afterTurn.sieges[0]!.turnsUnderSiege).toBe(1);

    const sealed = encodeSaveFile(sim, afterTurn, {
      mode: "sp",
      salt: new Uint8Array(16).fill(1),
      nonce: new Uint8Array(12).fill(2)
    });
    const decoded = decodeSaveFile(sim, sealed);
    expect(computeStateHash(decoded.state)).toBe(computeStateHash(afterTurn));
    expect(decoded.state.sieges).toHaveLength(1);
  });
});
