import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  applyCommand,
  applyTurnBatch,
  buildSiegeAssaultInput,
  buildSiegeSallyOutInput,
  computeSettlementYield,
  computeSiegeFoodDrain,
  computeSiegeSurvivalTurns,
  computeStateHash,
  createInitialState,
  decodeSaveFile,
  encodeSaveFile,
  getSiegeYieldModifier,
  HexMap,
  loadSimWasm,
  RATIONING_SPECS,
  setRiverOnEdge,
  sha256Hex,
  canonicalStringify,
  TWIN_FJORDS_MAP,
  Xoshiro128StarStar,
  type BattleDoctrine,
  type GameState,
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

  it("cuts off food harvest, applies rationing worker penalty, halts pop growth, and starves out besieged settlements (MAJOR #1 & #2 & MINOR #2)", () => {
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

    // MINOR #2: Unblockaded coastal smuggling is proportional so FULL > HALF > STARVATION even on small harbors
    const smallHarbor = { ...enemySettlement, hasHarbor: true, karls: 20, thralls: 0, refugees: 0 };
    const drainFull = computeSiegeFoodDrain(smallHarbor, "FULL", false, "Spring");
    const drainHalf = computeSiegeFoodDrain(smallHarbor, "HALF", false, "Spring");
    const drainStarve = computeSiegeFoodDrain(smallHarbor, "STARVATION", false, "Spring");
    expect(drainFull).toBeGreaterThan(drainHalf);
    expect(drainHalf).toBeGreaterThan(drainStarve);

    const stagedState: GameState = {
      ...baseState,
      warbands: baseState.warbands.map((w) =>
        w.id === bjornHird.id
          ? { ...w, coord: { q: enemySettlement.coord.q - 1, r: enemySettlement.coord.r } }
          : w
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

    // Set HALF rations (-25% worker output)
    const halfRationState = applyCommand(
      besieged,
      {
        type: "SET_SIEGE_RATIONS",
        factionId: "clan-astrid",
        settlementId: enemySettlement.id,
        policy: "HALF"
      },
      twinFjords
    ).state;

    const siege = halfRationState.sieges[0]!;
    const normalYield = computeSettlementYield(enemySettlement, halfRationState.season);
    const siegeYield = computeSettlementYield(
      enemySettlement,
      halfRationState.season,
      getSiegeYieldModifier(enemySettlement, siege, halfRationState.season)
    );
    expect(siegeYield.foodProduced).toBe(0);
    expect(siegeYield.netFood).toBeLessThan(0);
    expect(siegeYield.timber).toBeLessThan(normalYield.timber);
    expect(siegeYield.silver).toBeLessThan(normalYield.silver);

    const astridBefore = halfRationState.factions.find((f) => f.id === "clan-astrid")!;
    const expectedDrain = computeSiegeFoodDrain(
      enemySettlement,
      "HALF",
      siege.coastalBlockaded,
      halfRationState.season
    );

    const turnRes = applyTurnBatch(halfRationState, { turn: 1, commands: [] }, twinFjords);
    const afterSettlement = turnRes.state.settlements.find((s) => s.id === enemySettlement.id)!;
    const astridAfter = turnRes.state.factions.find((f) => f.id === "clan-astrid")!;

    // Food must decrease by exact siege drain (no external harvest added, no double-drain)
    expect(afterSettlement.food).toBe(Math.max(0, enemySettlement.food - expectedDrain));
    // Population growth must halt while under siege
    expect(afterSettlement.karls).toBe(enemySettlement.karls);
    // Worker output penalty must reduce treasury income
    expect(astridAfter.treasury.timber - astridBefore.treasury.timber).toBe(siegeYield.timber);
    expect(astridAfter.treasury.silver - astridBefore.treasury.silver).toBe(siegeYield.silver);

    // Starve Out: settlement at 0 food and low cohesion surrenders and transfers ownership
    const starvingState: GameState = {
      ...halfRationState,
      settlements: halfRationState.settlements.map((s) =>
        s.id === enemySettlement.id ? { ...s, food: 0, cohesion: 5 } : s
      )
    };
    const starveRes = applyTurnBatch(starvingState, { turn: 1, commands: [] }, twinFjords);
    const surrendered = starveRes.state.settlements.find((s) => s.id === enemySettlement.id)!;
    expect(surrendered.factionId).toBe("clan-bjorn");
    expect(starveRes.state.sieges).toHaveLength(0);
    expect(starveRes.events.some((e) => e.kind === "SIEGE_SURRENDER")).toBe(true);
    expect(
      starveRes.state.ownedSettlements["clan-bjorn"]!.some(
        (c) => c.q === enemySettlement.coord.q && c.r === enemySettlement.coord.r
      )
    ).toBe(true);
  });

  it("commits siege assault victory (capture + casualties + XP) and defender sally-out lift to GameState (MAJOR #2)", async () => {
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

    // Stage overwhelming attacker and depleted defender so assault wins cleanly
    const stagedState: GameState = {
      ...baseState,
      settlements: baseState.settlements.map((s) =>
        s.id === enemySettlement.id ? { ...s, food: 0 } : s
      ),
      warbands: baseState.warbands
        .filter((w) => w.id !== "clan-astrid-hird")
        .map((w) =>
          w.id === bjornHird.id
            ? { ...w, coord: { q: enemySettlement.coord.q - 1, r: enemySettlement.coord.r } }
            : w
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
    const siege = besieged.sieges[0]!;
    const input = buildSiegeAssaultInput(besieged, siege, twinFjords, "WEDGE_CHARGE", "SHIELD_WALL");
    const battleRes = sim.simulateLandBattle(input);
    expect(battleRes.winner).toBe("ATTACKER");

    const committed = applyCommand(
      besieged,
      {
        type: "RESOLVE_SIEGE_ASSAULT",
        factionId: "clan-bjorn",
        siegeId: siege.id,
        result: battleRes
      },
      twinFjords
    );

    const capturedSettlement = committed.state.settlements.find((s) => s.id === enemySettlement.id)!;
    expect(capturedSettlement.factionId).toBe("clan-bjorn");
    expect(capturedSettlement.isCapital).toBe(false);
    expect(committed.state.sieges).toHaveLength(0);
    expect(committed.events.some((e) => e.kind === "SETTLEMENT_CAPTURED")).toBe(true);
    const updatedHird = committed.state.warbands.find((w) => w.id === bjornHird.id)!;
    const totalXp = updatedHird.regiments.reduce((sum, r) => sum + r.xp, 0);
    expect(totalXp).toBeGreaterThan(0);

    // Now test Sally Out: defender sallies out and lifts the siege
    const sallyStaged: GameState = {
      ...baseState,
      warbands: baseState.warbands.map((w) =>
        w.id === bjornHird.id
          ? {
              ...w,
              coord: { q: enemySettlement.coord.q - 1, r: enemySettlement.coord.r },
              regiments: [{ ...w.regiments[0]!, count: 15 }]
            }
          : w
      )
    };
    const sallyBesieged = applyCommand(
      sallyStaged,
      {
        type: "START_SIEGE",
        factionId: "clan-bjorn",
        warbandId: bjornHird.id,
        settlementId: enemySettlement.id
      },
      twinFjords
    ).state;
    const sallySiege = sallyBesieged.sieges[0]!;
    const sallyInput = buildSiegeSallyOutInput(
      sallyBesieged,
      sallySiege,
      twinFjords,
      "WEDGE_CHARGE",
      "SHIELD_WALL"
    );
    const sallyResult = sim.simulateLandBattle(sallyInput);
    expect(sallyResult.winner).toBe("ATTACKER");

    const sallyCommitted = applyCommand(
      sallyBesieged,
      {
        type: "RESOLVE_SIEGE_ASSAULT",
        factionId: "clan-astrid",
        siegeId: sallySiege.id,
        result: sallyResult,
        isSallyOut: true
      },
      twinFjords
    );
    expect(sallyCommitted.state.sieges).toHaveLength(0);
    expect(sallyCommitted.events.some((e) => e.kind === "SIEGE_LIFTED")).toBe(true);

    // Field warband battle commits regiment counts & XP and removes wiped warbands
    const bjornWb = baseState.warbands.find((w) => w.id === "clan-bjorn-hird")!;
    const astridScout = baseState.warbands.find((w) => w.id === "clan-astrid-scout")!;
    const fieldRes = sim.simulateLandBattle({
      seed: 12345,
      terrain: "FARMLAND",
      season: "Summer",
      attackerElevation: 1,
      defenderElevation: 1,
      riverCrossing: false,
      fortificationPct: 0,
      defenderRationPenaltyPct: 0,
      attackerDoctrine: "WEDGE_CHARGE",
      defenderDoctrine: "SHIELD_WALL",
      attackers: bjornWb.regiments.map((r) => ({
        id: r.id,
        kind: r.kind,
        count: r.count,
        maxCount: r.maxCount,
        xp: r.xp,
        gearTier: 0,
        order: "FLANK"
      })),
      defenders: astridScout.regiments.map((r) => ({
        id: r.id,
        kind: r.kind,
        count: r.count,
        maxCount: r.maxCount,
        xp: r.xp,
        gearTier: 0,
        order: "HOLD"
      }))
    });
    const afterField = applyCommand(
      baseState,
      {
        type: "APPLY_WARBAND_BATTLE",
        factionId: "clan-bjorn",
        attackerWarbandId: bjornWb.id,
        defenderWarbandId: astridScout.id,
        result: fieldRes
      },
      twinFjords
    );
    expect(afterField.events.some((e) => e.kind === "BATTLE_RESOLVED")).toBe(true);
    const bjornAfterField = afterField.state.warbands.find((w) => w.id === bjornWb.id)!;
    expect(bjornAfterField.regiments.reduce((s, r) => s + r.xp, 0)).toBeGreaterThan(0);
  });

  it("filters zero-count regiments, stacks all stationed defenders + scaled intrinsic garrison, detects river crossings, and uses distinct seeds (MAJOR #3 & NECESSARY #6)", () => {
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

    // Reject distance 0 in startSiege
    const onSameHex: GameState = {
      ...baseState,
      warbands: baseState.warbands.map((w) =>
        w.id === bjornHird.id ? { ...w, coord: enemySettlement.coord } : w
      )
    };
    expect(() =>
      applyCommand(
        onSameHex,
        {
          type: "START_SIEGE",
          factionId: "clan-bjorn",
          warbandId: bjornHird.id,
          settlementId: enemySettlement.id
        },
        twinFjords
      )
    ).toThrow();

    // Create a Tier 5 settlement with TWO stationed defender warbands + a 0-count attacker regiment
    const atkCoord = { q: enemySettlement.coord.q - 1, r: enemySettlement.coord.r };
    const stackedState: GameState = {
      ...baseState,
      settlements: baseState.settlements.map((s) =>
        s.id === enemySettlement.id ? { ...s, hallTier: 5 } : s
      ),
      warbands: baseState.warbands.map((w) => {
        if (w.id === bjornHird.id) {
          return {
            ...w,
            coord: atkCoord,
            regiments: [
              { ...w.regiments[0]!, count: 0 },
              w.regiments[1]!,
              w.regiments[2]!
            ]
          };
        }
        if (w.id === "clan-astrid-scout") {
          return { ...w, coord: enemySettlement.coord, embarked: false };
        }
        return w;
      })
    };

    const besieged = applyCommand(
      stackedState,
      {
        type: "START_SIEGE",
        factionId: "clan-bjorn",
        warbandId: bjornHird.id,
        settlementId: enemySettlement.id
      },
      twinFjords
    ).state;

    // Build custom map with a river edge on direction 0 (East) from atkCoord -> settlement.coord
    const riverMapDef = {
      ...TWIN_FJORDS_MAP,
      tiles: TWIN_FJORDS_MAP.tiles.map((t) =>
        t.q === atkCoord.q && t.r === atkCoord.r
          ? { ...t, riverEdges: setRiverOnEdge(t.riverEdges, 0) }
          : t
      )
    };
    const riverMap = HexMap.fromDefinition(riverMapDef);

    const siege = besieged.sieges[0]!;
    const req = buildSiegeAssaultInput(besieged, siege, riverMap, "WEDGE_CHARGE", "SHIELD_WALL");

    // Zero-count attacker regiment must be filtered out
    expect(req.attackers.every((r) => r.count > 0)).toBe(true);
    expect(req.attackers).toHaveLength(2);

    // Both stationed defender warbands (3 + 1 = 4) PLUS multi-regiment Tier 5 intrinsic garrison (>1 reg)
    expect(req.defenders.length).toBeGreaterThanOrEqual(6);
    expect(req.defenders.some((r) => r.id === "clan-astrid-hird-r1")).toBe(true);
    expect(req.defenders.some((r) => r.id === "clan-astrid-scout-r1")).toBe(true);

    // River crossing detected
    expect(req.riverCrossing).toBe(true);

    // Concurrent sieges on the same turn get distinct seeds
    const reqAlt = buildSiegeAssaultInput(
      besieged,
      { ...siege, id: "siege-other-t1" },
      riverMap,
      "WEDGE_CHARGE",
      "SHIELD_WALL"
    );
    expect(reqAlt.seed).not.toBe(req.seed);
  });

  it("lifts siege immediately when besieger moves away and updates coastalBlockaded live on MOVE_WARBAND (MAJOR #4)", () => {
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
    const bjornScout = baseState.warbands.find((w) => w.id === "clan-bjorn-scout")!;

    // Find a coast tile adjacent to Ulfheim and a neighbor coast tile 1 step away from it
    const sIdx = twinFjords.getTileIndex(enemySettlement.coord.q, enemySettlement.coord.r);
    let adjCoast: { q: number; r: number } | null = null;
    let nearbyCoast: { q: number; r: number } | null = null;
    for (let d = 0; d < 6; d++) {
      const nIdx = twinFjords.getNeighborIndex(sIdx, d as 0 | 1 | 2 | 3 | 4 | 5);
      if (nIdx !== -1 && twinFjords.tiles[nIdx]!.terrain === "COAST") {
        adjCoast = { q: twinFjords.tiles[nIdx]!.q, r: twinFjords.tiles[nIdx]!.r };
        for (let d2 = 0; d2 < 6; d2++) {
          const n2 = twinFjords.getNeighborIndex(nIdx, d2 as 0 | 1 | 2 | 3 | 4 | 5);
          if (
            n2 !== -1 &&
            twinFjords.tiles[n2]!.terrain === "COAST" &&
            (twinFjords.tiles[n2]!.q !== enemySettlement.coord.q ||
              twinFjords.tiles[n2]!.r !== enemySettlement.coord.r)
          ) {
            const distToSett =
              (Math.abs(twinFjords.tiles[n2]!.q - enemySettlement.coord.q) +
                Math.abs(
                  twinFjords.tiles[n2]!.q +
                    twinFjords.tiles[n2]!.r -
                    enemySettlement.coord.q -
                    enemySettlement.coord.r
                ) +
                Math.abs(twinFjords.tiles[n2]!.r - enemySettlement.coord.r)) /
              2;
            if (distToSett >= 2) {
              nearbyCoast = { q: twinFjords.tiles[n2]!.q, r: twinFjords.tiles[n2]!.r };
              break;
            }
          }
        }
        if (nearbyCoast) break;
      }
    }

    const adjLand = { q: enemySettlement.coord.q - 1, r: enemySettlement.coord.r };
    const retreatLand = { q: enemySettlement.coord.q - 2, r: enemySettlement.coord.r };

    const stagedState: GameState = {
      ...baseState,
      warbands: baseState.warbands.map((w) => {
        if (w.id === bjornHird.id) return { ...w, coord: adjLand, embarked: false, remainingMp: 40 };
        if (w.id === bjornScout.id && nearbyCoast) {
          return { ...w, coord: nearbyCoast, embarked: true, remainingMp: 60 };
        }
        return w;
      })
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

    if (enemySettlement.hasHarbor && adjCoast && nearbyCoast) {
      expect(besieged.sieges[0]!.coastalBlockaded).toBe(false);
      // Sail scout into adjacent coast -> coastalBlockaded becomes true immediately mid-turn!
      const blockaded = applyCommand(
        besieged,
        {
          type: "MOVE_WARBAND",
          factionId: "clan-bjorn",
          warbandId: bjornScout.id,
          path: [nearbyCoast, adjCoast]
        },
        twinFjords
      ).state;
      expect(blockaded.sieges[0]!.coastalBlockaded).toBe(true);
    }

    // Move besieger away to distance 2 -> siege lifts immediately!
    const movedAway = applyCommand(
      besieged,
      {
        type: "MOVE_WARBAND",
        factionId: "clan-bjorn",
        warbandId: bjornHird.id,
        path: [adjLand, retreatLand]
      },
      twinFjords
    );
    expect(movedAway.state.sieges).toHaveLength(0);
    expect(movedAway.events.some((e) => e.kind === "SIEGE_LIFTED")).toBe(true);
  });

  it("rejects tampered saves with invalid siege referential integrity or regiment bounds (MAJOR #6)", async () => {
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

    const encodeTampered = (mutated: GameState) =>
      encodeSaveFile(sim, mutated, {
        mode: "sp",
        salt: new Uint8Array(16).fill(3),
        nonce: new Uint8Array(12).fill(4)
      });

    // 1. Regiment count > maxCount
    const badRegState: GameState = {
      ...baseState,
      warbands: baseState.warbands.map((w, idx) =>
        idx === 0
          ? {
              ...w,
              regiments: w.regiments.map((r, ri) => (ri === 0 ? { ...r, count: r.maxCount + 5 } : r))
            }
          : w
      )
    };
    expect(() => decodeSaveFile(sim, encodeTampered(badRegState))).toThrow();

    // 2. Siege referencing non-adjacent warband
    const enemySettlement = baseState.settlements.find((s) => s.factionId === "clan-astrid")!;
    const badSiegeDist: GameState = {
      ...baseState,
      sieges: [
        {
          id: "siege-bad-dist",
          settlementId: enemySettlement.id,
          besiegerFactionId: "clan-bjorn",
          besiegerWarbandId: "clan-bjorn-hird",
          turnsUnderSiege: 0,
          rationing: "FULL",
          coastalBlockaded: false,
          rams: 0,
          towers: 0
        }
      ]
    };
    expect(() => decodeSaveFile(sim, encodeTampered(badSiegeDist))).toThrow();

    // 3. Duplicate siege on same settlement
    const adjState: GameState = {
      ...baseState,
      warbands: baseState.warbands.map((w) =>
        w.id === "clan-bjorn-hird"
          ? { ...w, coord: { q: enemySettlement.coord.q - 1, r: enemySettlement.coord.r } }
          : w
      ),
      sieges: [
        {
          id: "siege-1",
          settlementId: enemySettlement.id,
          besiegerFactionId: "clan-bjorn",
          besiegerWarbandId: "clan-bjorn-hird",
          turnsUnderSiege: 0,
          rationing: "FULL",
          coastalBlockaded: false,
          rams: 0,
          towers: 0
        },
        {
          id: "siege-2",
          settlementId: enemySettlement.id,
          besiegerFactionId: "clan-bjorn",
          besiegerWarbandId: "clan-bjorn-hird",
          turnsUnderSiege: 0,
          rationing: "FULL",
          coastalBlockaded: false,
          rams: 0,
          towers: 0
        }
      ]
    };
    expect(() => decodeSaveFile(sim, encodeTampered(adjState))).toThrow();
  });
});
