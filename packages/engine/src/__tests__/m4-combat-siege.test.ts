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
  seasonalShare,
  computeStateHash,
  createInitialState,
  decodeSaveFile,
  encodeSaveFile,
  getSiegeYieldModifier,
  hasSiegeDefenders,
  HexMap,
  loadSimWasm,
  MAX_REGIMENT_XP,
  monthInSeasonFor,
  RATIONING_SPECS,
  SEASONS,
  seasonIndexForMonth,
  setRiverOnEdge,
  sha256Hex,
  canonicalStringify,
  TsPathfinder,
  Xoshiro128StarStar,
  type BattleDoctrine,
  type GameState,
  type LandBattleInput,
  type NavalBattleInput,
  type RationingPolicy
} from "../index.js";
import { CLASSIC_TWIN_FJORDS_MAP as TWIN_FJORDS_MAP } from "./fixtures/classicTwinFjords.js";

const engineRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const wasmPath = path.join(engineRoot, "wasm", "raventide_sim_wasm.wasm");

describe("M4 Rust/WASM Combat, Naval & Multi-Turn Siege Engine", () => {
  const twinFjords = HexMap.fromDefinition(TWIN_FJORDS_MAP);

  it("proves Hit-and-Run fast archers outperform static stand-and-fight vs slow heavy infantry via WASM", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));

    const makeReq = (doctrine: BattleDoctrine, order: "SKIRMISH" | "FLANK"): LandBattleInput => ({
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
    const standAndFight = sim.simulateLandBattle(makeReq("SHIELD_WALL", "FLANK"));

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

  it("matches the provisions estimate to the turns that real siege ticks take to exhaust food in every month", () => {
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
    const enemy = baseState.settlements.find((s) => s.factionId === "clan-astrid")!;
    const bjornHird = baseState.warbands.find((w) => w.id === "clan-bjorn-hird")!;

    for (let monthIndex = 0; monthIndex < 12; monthIndex++) {
      const staged = {
        ...baseState,
        monthIndex,
        season: SEASONS[seasonIndexForMonth(monthIndex)]!,
        warbands: baseState.warbands.map((w) =>
          w.id === bjornHird.id ? { ...w, coord: { q: enemy.coord.q + 1, r: enemy.coord.r } } : w
        )
      };
      let state = applyCommand(
        staged,
        { type: "START_SIEGE", factionId: "clan-bjorn", warbandId: bjornHird.id, settlementId: enemy.id },
        twinFjords
      ).state;
      state = {
        ...state,
        settlements: state.settlements.map((s) => (s.id === enemy.id ? { ...s, food: 120 } : s))
      };
      const siege = state.sieges[0]!;
      const estimate = computeSiegeSurvivalTurns(
        state.settlements.find((s) => s.id === enemy.id)!,
        siege.rationing,
        siege.coastalBlockaded,
        state.season,
        monthInSeasonFor(state.monthIndex),
        state.factions.find((f) => f.id === "clan-astrid")!
      );

      let actual = 0;
      while (state.settlements.find((s) => s.id === enemy.id)!.food > 0 && actual < 120) {
        state = applyTurnBatch(state, { turn: state.turn, commands: [] }, twinFjords).state;
        actual++;
      }
      expect(actual, `start month ${monthIndex}`).toBe(estimate);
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

    // Place besieger on valid land adjacent to Ulfheim (16, 4) -> (17, 4) FARMLAND
    const stagedState = {
      ...baseState,
      warbands: baseState.warbands.map((w) =>
        w.id === bjornHird.id ? { ...w, coord: { q: enemySettlement.coord.q + 1, r: enemySettlement.coord.r } } : w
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
    const fullTurns = computeSiegeSurvivalTurns(enemySettlement, "FULL", true, "Spring", 0);
    const halfTurns = computeSiegeSurvivalTurns(enemySettlement, "HALF", true, "Spring", 0);
    const starveTurns = computeSiegeSurvivalTurns(enemySettlement, "STARVATION", true, "Spring", 0);

    expect(halfTurns).toBeGreaterThan(fullTurns);
    expect(starveTurns).toBeGreaterThan(halfTurns);

    // Coastal smuggling without naval blockade extends survival compared to full blockade
    const unblockedTurns = computeSiegeSurvivalTurns(enemySettlement, "FULL", false, "Spring", 0);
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
          ? { ...w, coord: { q: enemySettlement.coord.q + 1, r: enemySettlement.coord.r } }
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
    const expectedDrain = seasonalShare(
      computeSiegeFoodDrain(enemySettlement, "HALF", siege.coastalBlockaded, halfRationState.season),
      0
    );

    const turnRes = applyTurnBatch(halfRationState, { turn: 1, commands: [] }, twinFjords);
    const afterSettlement = turnRes.state.settlements.find((s) => s.id === enemySettlement.id)!;
    const astridAfter = turnRes.state.factions.find((f) => f.id === "clan-astrid")!;

    // Food must decrease by exact siege drain (no external harvest added, no double-drain)
    expect(afterSettlement.food).toBe(Math.max(0, enemySettlement.food - expectedDrain));
    // Population growth must halt while under siege
    expect(afterSettlement.karls).toBe(enemySettlement.karls);
    // Worker output penalty must reduce treasury income
    expect(astridAfter.treasury.timber - astridBefore.treasury.timber).toBe(seasonalShare(siegeYield.timber, 0));
    expect(astridAfter.treasury.silver - astridBefore.treasury.silver).toBe(seasonalShare(siegeYield.silver, 0));

    // Starve Out: settlement at 0 food and low cohesion surrenders and transfers ownership
    const starvingState: GameState = {
      ...halfRationState,
      settlements: halfRationState.settlements.map((s) =>
        s.id === enemySettlement.id ? { ...s, food: 0, cohesion: 2 } : s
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
            ? { ...w, coord: { q: enemySettlement.coord.q + 1, r: enemySettlement.coord.r } }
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
              coord: { q: enemySettlement.coord.q + 1, r: enemySettlement.coord.r },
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

    // Field warband battle commits regiment counts & XP and removes wiped warbands (adjacent + same embarked domain)
    const bjornWb = baseState.warbands.find((w) => w.id === "clan-bjorn-hird")!;
    const astridScout = baseState.warbands.find((w) => w.id === "clan-astrid-scout")!;
    const adjacentFieldState: GameState = {
      ...baseState,
      warbands: baseState.warbands.map((w) =>
        w.id === astridScout.id
          ? { ...w, coord: { q: bjornWb.coord.q - 1, r: bjornWb.coord.r }, embarked: false }
          : w
      )
    };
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
      adjacentFieldState,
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
    const atkCoord = { q: enemySettlement.coord.q + 1, r: enemySettlement.coord.r };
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

    // Build custom map with a river edge on direction 3 (West) from atkCoord (17,4) -> settlement.coord (16,4)
    const riverMapDef = {
      ...TWIN_FJORDS_MAP,
      tiles: TWIN_FJORDS_MAP.tiles.map((t) =>
        t.q === atkCoord.q && t.r === atkCoord.r
          ? { ...t, riverEdges: setRiverOnEdge(t.riverEdges, 3) }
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

    const adjLand = { q: enemySettlement.coord.q + 1, r: enemySettlement.coord.r };
    const retreatLand = { q: enemySettlement.coord.q + 2, r: enemySettlement.coord.r };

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
          ? { ...w, coord: { q: enemySettlement.coord.q + 1, r: enemySettlement.coord.r } }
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

  it("MAJOR #1: trims buildings to colonySlots and clears constructions when demoting captured or starved capital, roundtripping cleanly through saveCodec", async () => {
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

    // Tier 1 capital has capitalSlots=4, colonySlots=2. Give it 3 buildings + constructions.
    const threeBuildings = [
      { kind: "FARMSTEAD" as const, tier: 1, masteryXp: 0, idleTurns: 0 },
      { kind: "GRANARY" as const, tier: 1, masteryXp: 0, idleTurns: 0 },
      { kind: "LUMBER_CAMP" as const, tier: 1, masteryXp: 0, idleTurns: 0 }
    ];
    const activeBuild = {
      action: "BUILD" as const,
      buildingKind: "PALISADE" as const,
      targetTier: 1,
      turnsRemaining: 2,
      costPaid: { timber: 40, iron: 0, stone: 10, silver: 30 },
      startedTurn: 0
    };

    const makeStaged = (cohesion: number): GameState => ({
      ...baseState,
      settlements: baseState.settlements.map((s) =>
        s.id === enemySettlement.id
          ? {
              ...s,
              isCapital: true,
              hallTier: 1,
              food: 0,
              cohesion,
              buildings: threeBuildings,
              constructions: [activeBuild]
            }
          : s
      ),
      warbands: baseState.warbands
        .filter((w) => w.id !== "clan-astrid-hird")
        .map((w) =>
          w.id === bjornHird.id
            ? { ...w, coord: { q: enemySettlement.coord.q + 1, r: enemySettlement.coord.r }, embarked: false }
            : w
        )
    });

    // 1) Storm capture path
    const stormBesieged = applyCommand(
      makeStaged(60),
      {
        type: "START_SIEGE",
        factionId: "clan-bjorn",
        warbandId: bjornHird.id,
        settlementId: enemySettlement.id
      },
      twinFjords
    ).state;
    const stormSiege = stormBesieged.sieges[0]!;
    const stormInput = buildSiegeAssaultInput(
      stormBesieged,
      stormSiege,
      twinFjords,
      "WEDGE_CHARGE",
      "SHIELD_WALL"
    );
    const stormBattle = sim.simulateLandBattle(stormInput);
    expect(stormBattle.winner).toBe("ATTACKER");

    const afterStorm = applyCommand(
      stormBesieged,
      {
        type: "RESOLVE_SIEGE_ASSAULT",
        factionId: "clan-bjorn",
        siegeId: stormSiege.id,
        result: stormBattle
      },
      twinFjords
    ).state;
    const capturedStorm = afterStorm.settlements.find((s) => s.id === enemySettlement.id)!;
    expect(capturedStorm.isCapital).toBe(false);
    expect(capturedStorm.buildings).toHaveLength(2);
    expect(capturedStorm.constructions).toEqual([]);
    const stormSave = encodeSaveFile(sim, afterStorm, {
      mode: "sp",
      salt: new Uint8Array(16).fill(11),
      nonce: new Uint8Array(12).fill(12)
    });
    expect(decodeSaveFile(sim, stormSave).state.settlements.find((s) => s.id === enemySettlement.id)!.buildings).toHaveLength(2);

    // 2) Starve-out surrender path
    const starveBesieged = applyCommand(
      makeStaged(2),
      {
        type: "START_SIEGE",
        factionId: "clan-bjorn",
        warbandId: bjornHird.id,
        settlementId: enemySettlement.id
      },
      twinFjords
    ).state;
    const afterStarve = applyTurnBatch(starveBesieged, { turn: 1, commands: [] }, twinFjords).state;
    const capturedStarve = afterStarve.settlements.find((s) => s.id === enemySettlement.id)!;
    expect(capturedStarve.factionId).toBe("clan-bjorn");
    expect(capturedStarve.isCapital).toBe(false);
    expect(capturedStarve.buildings).toHaveLength(2);
    expect(capturedStarve.constructions).toEqual([]);
    const starveSave = encodeSaveFile(sim, afterStarve, {
      mode: "sp",
      salt: new Uint8Array(16).fill(13),
      nonce: new Uint8Array(12).fill(14)
    });
    expect(decodeSaveFile(sim, starveSave).state.settlements.find((s) => s.id === enemySettlement.id)!.buildings).toHaveLength(2);
  });

  it("MAJOR #2: enforces once-per-turn assault & sally gates, consumes besieger MP, and persists intrinsic garrison casualties across turns", async () => {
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

    // Weak besieger (1 small archer regiment) vs intrinsic garrison (remove astrid-hird so only intrinsic levy fights)
    const staged: GameState = {
      ...baseState,
      warbands: baseState.warbands
        .filter((w) => w.id !== "clan-astrid-hird")
        .map((w) =>
          w.id === bjornHird.id
            ? {
                ...w,
                coord: { q: enemySettlement.coord.q + 1, r: enemySettlement.coord.r },
                embarked: false,
                regiments: [{ ...w.regiments[2]!, count: 25 }]
              }
            : w
        )
    };

    const besieged = applyCommand(
      staged,
      {
        type: "START_SIEGE",
        factionId: "clan-bjorn",
        warbandId: bjornHird.id,
        settlementId: enemySettlement.id
      },
      twinFjords
    ).state;
    const siege = besieged.sieges[0]!;
    const besiegedSettlement = besieged.settlements.find((s) => s.id === enemySettlement.id)!;
    expect(besiegedSettlement.lastAssaultedTurn).toBe(0);
    expect(besiegedSettlement.lastSalliedTurn).toBe(0);
    expect(besiegedSettlement.garrisonCasualties).toBe(0);

    // Assault fails if besieger has 0 remaining MP
    const zeroMpState: GameState = {
      ...besieged,
      warbands: besieged.warbands.map((w) => (w.id === bjornHird.id ? { ...w, remainingMp: 0 } : w))
    };
    expect(() =>
      buildSiegeAssaultInput(zeroMpState, siege, twinFjords, "WEDGE_CHARGE", "SHIELD_WALL")
    ).toThrow(/remaining MP|movement/i);

    const firstInput = buildSiegeAssaultInput(
      besieged,
      siege,
      twinFjords,
      "WEDGE_CHARGE",
      "SHIELD_WALL"
    );
    const initialGarrisonCount = firstInput.defenders.reduce((sum, r) => sum + r.count, 0);
    expect(initialGarrisonCount).toBeGreaterThan(0);

    // Craft a repulsed assault result where garrison takes 10 casualties and besieger survives with 15
    const repulsedResult = {
      winner: "DEFENDER" as const,
      ticks: 5,
      skippedOpeningVolley: false,
      attackerCasualties: 10,
      defenderCasualties: 10,
      attackers: firstInput.attackers.map((r) => ({
        id: r.id,
        remainingCount: Math.max(1, r.count - 10),
        remainingStaminaBp: 7000,
        remainingMoraleBp: 3000,
        kills: 10,
        xpGained: 15,
        routed: true
      })),
      defenders: firstInput.defenders.map((r, idx) => ({
        id: r.id,
        remainingCount: idx === 0 ? Math.max(0, r.count - 10) : r.count,
        remainingStaminaBp: 8000,
        remainingMoraleBp: 7500,
        kills: 10,
        xpGained: 20,
        routed: false
      })),
      frames: []
    };

    const afterAssault1 = applyCommand(
      besieged,
      {
        type: "RESOLVE_SIEGE_ASSAULT",
        factionId: "clan-bjorn",
        siegeId: siege.id,
        result: repulsedResult
      },
      twinFjords
    ).state;

    const siegeAfter1 = afterAssault1.sieges[0]!;
    const settAfter1 = afterAssault1.settlements.find((s) => s.id === enemySettlement.id)!;
    const hirdAfter1 = afterAssault1.warbands.find((w) => w.id === bjornHird.id)!;
    expect(settAfter1.lastAssaultedTurn).toBe(afterAssault1.turn);
    expect(settAfter1.garrisonCasualties).toBe(10);
    expect(hirdAfter1.remainingMp).toBe(0);

    // Second assault in same turn must throw
    expect(() =>
      applyCommand(
        afterAssault1,
        {
          type: "RESOLVE_SIEGE_ASSAULT",
          factionId: "clan-bjorn",
          siegeId: siegeAfter1.id,
          result: repulsedResult
        },
        twinFjords
      )
    ).toThrow(/already been assaulted/i);

    // Sally out once on same turn: garrison has initialGarrisonCount - 10 troops (NO respawn!)
    const sallyInput = buildSiegeSallyOutInput(
      afterAssault1,
      siegeAfter1,
      twinFjords,
      "WEDGE_CHARGE",
      "SHIELD_WALL"
    );
    expect(sallyInput.attackers.reduce((sum, r) => sum + r.count, 0)).toBe(
      initialGarrisonCount - 10
    );

    const repulsedSally = {
      winner: "DEFENDER" as const,
      ticks: 4,
      skippedOpeningVolley: false,
      attackerCasualties: 5,
      defenderCasualties: 2,
      attackers: sallyInput.attackers.map((r, idx) => ({
        id: r.id,
        remainingCount: idx === 0 ? Math.max(0, r.count - 5) : r.count,
        remainingStaminaBp: 7000,
        remainingMoraleBp: 3000,
        kills: 2,
        xpGained: 10,
        routed: true
      })),
      defenders: sallyInput.defenders.map((r) => ({
        id: r.id,
        remainingCount: Math.max(1, r.count - 2),
        remainingStaminaBp: 8000,
        remainingMoraleBp: 7500,
        kills: 5,
        xpGained: 15,
        routed: false
      })),
      frames: []
    };

    const afterSally1 = applyCommand(
      afterAssault1,
      {
        type: "RESOLVE_SIEGE_ASSAULT",
        factionId: "clan-astrid",
        siegeId: siegeAfter1.id,
        result: repulsedSally,
        isSallyOut: true
      },
      twinFjords
    ).state;
    const siegeAfterSally = afterSally1.sieges[0]!;
    const settAfterSally = afterSally1.settlements.find((s) => s.id === enemySettlement.id)!;
    expect(settAfterSally.lastSalliedTurn).toBe(afterSally1.turn);
    expect(settAfterSally.garrisonCasualties).toBe(15);

    // Second sally in same turn must throw
    expect(() =>
      buildSiegeSallyOutInput(afterSally1, siegeAfterSally, twinFjords, "WEDGE_CHARGE", "SHIELD_WALL")
    ).toThrow(/already sallied/i);

    // Save/decode roundtrip preserves Settlement siege tracking fields
    const sealed = encodeSaveFile(sim, afterSally1, {
      mode: "sp",
      salt: new Uint8Array(16).fill(15),
      nonce: new Uint8Array(12).fill(16)
    });
    const decoded = decodeSaveFile(sim, sealed).state;
    const decodedSett = decoded.settlements.find((s) => s.id === enemySettlement.id)!;
    expect(decodedSett.lastAssaultedTurn).toBe(afterSally1.turn);
    expect(decodedSett.lastSalliedTurn).toBe(afterSally1.turn);
    expect(decodedSett.garrisonCasualties).toBe(15);

    // Turn advance unlocks next turn assault/sally gates while keeping garrisonCasualties = 15 under siege
    const nextTurn = applyTurnBatch(afterSally1, { turn: 1, commands: [] }, twinFjords).state;
    const nextSiege = nextTurn.sieges[0]!;
    const nextSett = nextTurn.settlements.find((s) => s.id === enemySettlement.id)!;
    expect(nextSett.lastAssaultedTurn).toBeLessThan(nextTurn.turn);
    expect(nextSett.lastSalliedTurn).toBeLessThan(nextTurn.turn);
    expect(nextSett.garrisonCasualties).toBe(15);

    const nextInput = buildSiegeAssaultInput(
      nextTurn,
      nextSiege,
      twinFjords,
      "WEDGE_CHARGE",
      "SHIELD_WALL"
    );
    expect(nextInput.defenders.reduce((sum, r) => sum + r.count, 0)).toBe(
      initialGarrisonCount - 15
    );
  });

  it("MAJOR #3: strictly validates LandBattleResult (rejects empty/missing/NaN/resurrection/invalid winner) and requires besiegerAlive to capture", () => {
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
    const staged: GameState = {
      ...baseState,
      warbands: baseState.warbands
        .filter((w) => w.id !== "clan-astrid-hird")
        .map((w) =>
          w.id === bjornHird.id
            ? { ...w, coord: { q: enemySettlement.coord.q + 1, r: enemySettlement.coord.r }, embarked: false }
            : w
        )
    };
    const besieged = applyCommand(
      staged,
      {
        type: "START_SIEGE",
        factionId: "clan-bjorn",
        warbandId: bjornHird.id,
        settlementId: enemySettlement.id
      },
      twinFjords
    ).state;
    const siege = besieged.sieges[0]!;
    const req = buildSiegeAssaultInput(besieged, siege, twinFjords, "WEDGE_CHARGE", "SHIELD_WALL");

    // Intrinsic garrison IDs must use disjoint ::garrison- prefix
    expect(req.defenders.some((d) => d.id.includes(`${enemySettlement.id}::garrison-`))).toBe(true);

    // 1. Empty attackers/defenders -> throws (no free hold!)
    expect(() =>
      applyCommand(
        besieged,
        {
          type: "RESOLVE_SIEGE_ASSAULT",
          factionId: "clan-bjorn",
          siegeId: siege.id,
          result: {
            winner: "ATTACKER",
            ticks: 1,
            skippedOpeningVolley: false,
            attackerCasualties: 0,
            defenderCasualties: 0,
            attackers: [],
            defenders: [],
            frames: []
          }
        },
        twinFjords
      )
    ).toThrow();

    // 2. Resurrection (remainingCount > reg.count) -> throws
    expect(() =>
      applyCommand(
        besieged,
        {
          type: "RESOLVE_SIEGE_ASSAULT",
          factionId: "clan-bjorn",
          siegeId: siege.id,
          result: {
            winner: "ATTACKER",
            ticks: 1,
            skippedOpeningVolley: false,
            attackerCasualties: 0,
            defenderCasualties: 0,
            attackers: req.attackers.map((r) => ({
              id: r.id,
              remainingCount: r.count + 1,
              remainingStaminaBp: 8000,
              remainingMoraleBp: 7500,
              kills: 0,
              xpGained: 10,
              routed: false
            })),
            defenders: req.defenders.map((r) => ({
              id: r.id,
              remainingCount: 0,
              remainingStaminaBp: 0,
              remainingMoraleBp: 0,
              kills: 0,
              xpGained: 0,
              routed: true
            })),
            frames: []
          }
        },
        twinFjords
      )
    ).toThrow();

    // 3. NaN / non-integer remainingCount or xpGained -> throws
    expect(() =>
      applyCommand(
        besieged,
        {
          type: "RESOLVE_SIEGE_ASSAULT",
          factionId: "clan-bjorn",
          siegeId: siege.id,
          result: {
            winner: "ATTACKER",
            ticks: 1,
            skippedOpeningVolley: false,
            attackerCasualties: 0,
            defenderCasualties: 0,
            attackers: req.attackers.map((r) => ({
              id: r.id,
              remainingCount: Number.NaN,
              remainingStaminaBp: 8000,
              remainingMoraleBp: 7500,
              kills: 0,
              xpGained: 10,
              routed: false
            })),
            defenders: req.defenders.map((r) => ({
              id: r.id,
              remainingCount: 0,
              remainingStaminaBp: 0,
              remainingMoraleBp: 0,
              kills: 0,
              xpGained: 0,
              routed: true
            })),
            frames: []
          }
        },
        twinFjords
      )
    ).toThrow();

    // 4. Invalid winner string -> throws
    expect(() =>
      applyCommand(
        besieged,
        {
          type: "RESOLVE_SIEGE_ASSAULT",
          factionId: "clan-bjorn",
          siegeId: siege.id,
          result: {
            winner: "BOGUS" as unknown as "ATTACKER",
            ticks: 1,
            skippedOpeningVolley: false,
            attackerCasualties: 0,
            defenderCasualties: 0,
            attackers: req.attackers.map((r) => ({
              id: r.id,
              remainingCount: r.count,
              remainingStaminaBp: 8000,
              remainingMoraleBp: 7500,
              kills: 0,
              xpGained: 10,
              routed: false
            })),
            defenders: req.defenders.map((r) => ({
              id: r.id,
              remainingCount: 0,
              remainingStaminaBp: 0,
              remainingMoraleBp: 0,
              kills: 0,
              xpGained: 0,
              routed: true
            })),
            frames: []
          }
        },
        twinFjords
      )
    ).toThrow();

    // 5a. ATTACKER winner with 0 surviving attackers must throw
    expect(() =>
      applyCommand(
        besieged,
        {
          type: "RESOLVE_SIEGE_ASSAULT",
          factionId: "clan-bjorn",
          siegeId: siege.id,
          result: {
            winner: "ATTACKER",
            ticks: 10,
            skippedOpeningVolley: false,
            attackerCasualties: 220,
            defenderCasualties: 30,
            attackers: req.attackers.map((r) => ({
              id: r.id,
              remainingCount: 0,
              remainingStaminaBp: 0,
              remainingMoraleBp: 0,
              kills: 10,
              xpGained: 0,
              routed: false
            })),
            defenders: req.defenders.map((r) => ({
              id: r.id,
              remainingCount: 0,
              remainingStaminaBp: 0,
              remainingMoraleBp: 0,
              kills: 70,
              xpGained: 0,
              routed: false
            })),
            frames: []
          }
        },
        twinFjords
      )
    ).toThrow(/ATTACKER cannot win/i);

    // 5b. True mutual wipe (winner === "DRAW", 0 remaining troops on both sides) must NOT transfer settlement
    const mutualWipe = applyCommand(
      besieged,
      {
        type: "RESOLVE_SIEGE_ASSAULT",
        factionId: "clan-bjorn",
        siegeId: siege.id,
        result: {
          winner: "DRAW",
          ticks: 10,
          skippedOpeningVolley: false,
          attackerCasualties: 220,
          defenderCasualties: 30,
          attackers: req.attackers.map((r) => ({
            id: r.id,
            remainingCount: 0,
            remainingStaminaBp: 0,
            remainingMoraleBp: 0,
            kills: 10,
            xpGained: 0,
            routed: false
          })),
          defenders: req.defenders.map((r) => ({
            id: r.id,
            remainingCount: 0,
            remainingStaminaBp: 0,
            remainingMoraleBp: 0,
            kills: 70,
            xpGained: 0,
            routed: false
          })),
          frames: []
        }
      },
      twinFjords
    );
    expect(
      mutualWipe.state.settlements.find((s) => s.id === enemySettlement.id)!.factionId
    ).toBe("clan-astrid");
    expect(mutualWipe.state.sieges).toHaveLength(0);
    expect(mutualWipe.events.some((e) => e.kind === "SIEGE_LIFTED")).toBe(true);
  });

  it("MAJOR #4: prunes dangling siege when starve-out surrender deletes a warband simultaneously besieging an adjacent hold", async () => {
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
    const bjornHold = baseState.settlements.find((s) => s.factionId === "clan-bjorn")!;
    const astridHold = baseState.settlements.find((s) => s.factionId === "clan-astrid")!;

    // Place Bjorn's starving hold adjacent to Astrid's hold so Bjorn's stationed warband at Bjorn's hold
    // is simultaneously besieging Astrid's hold (whose siege ID sorts FIRST: settlement-16-4 < settlement-2-8),
    // while Astrid's warband besieges Bjorn's starving hold (processed SECOND).
    const adjacentBjornCoord = { q: astridHold.coord.q + 1, r: astridHold.coord.r };
    const astridBesiegerCoord = { q: astridHold.coord.q + 2, r: astridHold.coord.r };

    const staged: GameState = {
      ...baseState,
      settlements: baseState.settlements.map((s) =>
        s.id === bjornHold.id
          ? { ...s, coord: adjacentBjornCoord, food: 0, cohesion: 2 }
          : s
      ),
      ownedSettlements: {
        "clan-bjorn": [adjacentBjornCoord],
        "clan-astrid": [astridHold.coord]
      },
      warbands: baseState.warbands.map((w) => {
        if (w.id === "clan-bjorn-hird") {
          return { ...w, coord: adjacentBjornCoord, embarked: false };
        }
        if (w.id === "clan-astrid-hird") {
          return { ...w, coord: astridBesiegerCoord, embarked: false };
        }
        return w;
      })
    };

    // Start Bjorn's siege of Astrid's hold (processed FIRST in resolveSiegesForTurn)
    let state = applyCommand(
      staged,
      {
        type: "START_SIEGE",
        factionId: "clan-bjorn",
        warbandId: "clan-bjorn-hird",
        settlementId: astridHold.id
      },
      twinFjords
    ).state;

    // Start Astrid's siege of Bjorn's starving hold (processed SECOND in resolveSiegesForTurn)
    state = applyCommand(
      state,
      {
        type: "START_SIEGE",
        factionId: "clan-astrid",
        warbandId: "clan-astrid-hird",
        settlementId: bjornHold.id
      },
      twinFjords
    ).state;
    expect(state.sieges).toHaveLength(2);
    // Confirm the surviving siege sorts before the starving siege so the final cleanup pass is exercised!
    expect(state.sieges[0]!.settlementId).toBe(astridHold.id);
    expect(state.sieges[1]!.settlementId).toBe(bjornHold.id);

    // Turn advance starves out Bjorn's hold, deleting clan-bjorn-hird -> Bjorn's siege of Astrid's hold MUST be pruned!
    const res = applyTurnBatch(state, { turn: 1, commands: [] }, twinFjords);
    expect(res.state.warbands.some((w) => w.id === "clan-bjorn-hird")).toBe(false);
    expect(res.state.sieges).toHaveLength(0);
    expect(res.events.some((e) => e.kind === "SIEGE_SURRENDER")).toBe(true);
    expect(res.events.some((e) => e.kind === "SIEGE_LIFTED")).toBe(true);

    // Must encode & decode cleanly without dangling besiegerWarbandId error
    const sealed = encodeSaveFile(sim, res.state, {
      mode: "sp",
      salt: new Uint8Array(16).fill(17),
      nonce: new Uint8Array(12).fill(18)
    });
    const decoded = decodeSaveFile(sim, sealed);
    expect(decoded.state.sieges).toHaveLength(0);
  });

  it("NECESSARY #1: enforces full saveCodec referential integrity & ownedSettlements parity", async () => {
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
    const seal = (s: GameState) =>
      encodeSaveFile(sim, s, {
        mode: "sp",
        salt: new Uint8Array(16).fill(21),
        nonce: new Uint8Array(12).fill(22)
      });

    // 1. Unknown settlement.factionId
    expect(() =>
      decodeSaveFile(
        sim,
        seal({
          ...baseState,
          settlements: baseState.settlements.map((s, i) =>
            i === 0 ? { ...s, factionId: "ghost-clan" } : s
          )
        })
      )
    ).toThrow();

    // 2. Unknown warband.factionId
    expect(() =>
      decodeSaveFile(
        sim,
        seal({
          ...baseState,
          warbands: baseState.warbands.map((w, i) =>
            i === 0 ? { ...w, factionId: "ghost-clan" } : w
          )
        })
      )
    ).toThrow();

    // 3. Duplicate settlement coordinates
    const s0 = baseState.settlements[0]!;
    expect(() =>
      decodeSaveFile(
        sim,
        seal({
          ...baseState,
          settlements: baseState.settlements.map((s, i) => (i === 1 ? { ...s, coord: s0.coord } : s))
        })
      )
    ).toThrow();

    // 4. Duplicate regiment.id across warbands
    const dupRegId = baseState.warbands[0]!.regiments[0]!.id;
    expect(() =>
      decodeSaveFile(
        sim,
        seal({
          ...baseState,
          warbands: baseState.warbands.map((w, i) =>
            i === 1
              ? { ...w, regiments: w.regiments.map((r, ri) => (ri === 0 ? { ...r, id: dupRegId } : r)) }
              : w
          )
        })
      )
    ).toThrow();

    // 5. Regiment XP above MAX_REGIMENT_XP (850)
    expect(() =>
      decodeSaveFile(
        sim,
        seal({
          ...baseState,
          warbands: baseState.warbands.map((w, i) =>
            i === 0
              ? { ...w, regiments: w.regiments.map((r, ri) => (ri === 0 ? { ...r, xp: 999 } : r)) }
              : w
          )
        })
      )
    ).toThrow();

    // 6. Zero-troop ghost warband (all regiments count === 0)
    expect(() =>
      decodeSaveFile(
        sim,
        seal({
          ...baseState,
          warbands: baseState.warbands.map((w, i) =>
            i === 0 ? { ...w, regiments: w.regiments.map((r) => ({ ...r, count: 0 })) } : w
          )
        })
      )
    ).toThrow();

    // 7. Unknown key in exploredByFaction
    expect(() =>
      decodeSaveFile(
        sim,
        seal({
          ...baseState,
          exploredByFaction: { ...baseState.exploredByFaction, "unknown-clan": [0] }
        })
      )
    ).toThrow();

    // 8. ownedSettlements mismatch (missing or stale coord)
    expect(() =>
      decodeSaveFile(
        sim,
        seal({
          ...baseState,
          ownedSettlements: { "clan-bjorn": [], "clan-astrid": [] }
        })
      )
    ).toThrow();

    // 9. ownedSettlements unknown faction key
    expect(() =>
      decodeSaveFile(
        sim,
        seal({
          ...baseState,
          ownedSettlements: { ...baseState.ownedSettlements, "unknown-clan": [] }
        })
      )
    ).toThrow();
  });

  it("NECESSARY #2: applyWarbandBattleOutcome rejects distant or land-vs-embarked warbands", () => {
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
    const bjornWb = baseState.warbands.find((w) => w.id === "clan-bjorn-hird")!;
    const astridScout = baseState.warbands.find((w) => w.id === "clan-astrid-scout")!;
    const dummyResult = {
      winner: "ATTACKER" as const,
      ticks: 3,
      skippedOpeningVolley: false,
      attackerCasualties: 5,
      defenderCasualties: 30,
      attackers: bjornWb.regiments.map((r) => ({
        id: r.id,
        remainingCount: r.count,
        remainingStaminaBp: 8000,
        remainingMoraleBp: 7500,
        kills: 10,
        xpGained: 20,
        routed: false
      })),
      defenders: astridScout.regiments.map((r) => ({
        id: r.id,
        remainingCount: 0,
        remainingStaminaBp: 0,
        remainingMoraleBp: 0,
        kills: 5,
        xpGained: 0,
        routed: true
      })),
      frames: []
    };

    // Distant warbands must throw
    expect(() =>
      applyCommand(
        baseState,
        {
          type: "APPLY_WARBAND_BATTLE",
          factionId: "clan-bjorn",
          attackerWarbandId: bjornWb.id,
          defenderWarbandId: astridScout.id,
          result: dummyResult
        },
        twinFjords
      )
    ).toThrow(/adjacent|distance/i);

    // Adjacent but embarked mismatch (land vs embarked) must throw
    const embarkedMismatch: GameState = {
      ...baseState,
      warbands: baseState.warbands.map((w) =>
        w.id === astridScout.id
          ? { ...w, coord: { q: bjornWb.coord.q + 1, r: bjornWb.coord.r }, embarked: true }
          : w
      )
    };
    expect(() =>
      applyCommand(
        embarkedMismatch,
        {
          type: "APPLY_WARBAND_BATTLE",
          factionId: "clan-bjorn",
          attackerWarbandId: bjornWb.id,
          defenderWarbandId: astridScout.id,
          result: dummyResult
        },
        twinFjords
      )
    ).toThrow(/embarked|domain|land/i);
  });

  it("NECESSARY #3 & MINOR #2: blocks marching onto hostile settlements and interpolates settlement names in SIEGE_STARTED/SIEGE_LIFTED events", () => {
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
    const adjCoord = { q: enemySettlement.coord.q + 1, r: enemySettlement.coord.r };

    // Remove enemy garrison warband so ONLY the hostile settlement occupies the target tile
    const staged: GameState = {
      ...baseState,
      warbands: baseState.warbands
        .filter((w) => w.id !== "clan-astrid-hird")
        .map((w) => (w.id === bjornHird.id ? { ...w, coord: adjCoord, embarked: false } : w))
    };

    // Marching onto a hostile settlement must throw in applyCommand
    expect(() =>
      applyCommand(
        staged,
        {
          type: "MOVE_WARBAND",
          factionId: "clan-bjorn",
          warbandId: bjornHird.id,
          path: [adjCoord, enemySettlement.coord]
        },
        twinFjords
      )
    ).toThrow(/hostile settlement/i);

    // Batch move halts before hostile settlement instead of stepping onto it
    const batchRes = applyTurnBatch(
      staged,
      {
        turn: 1,
        commands: [
          {
            type: "MOVE_WARBAND",
            factionId: "clan-bjorn",
            warbandId: bjornHird.id,
            path: [adjCoord, enemySettlement.coord]
          }
        ]
      },
      twinFjords
    );
    const hirdAfterBatch = batchRes.state.warbands.find((w) => w.id === bjornHird.id)!;
    expect(hirdAfterBatch.coord).toEqual(adjCoord);
    expect(batchRes.events.some((e) => e.kind === "WARBAND_MOVE_BLOCKED")).toBe(true);

    const haltRes = applyCommand(
      staged,
      {
        type: "MOVE_WARBAND",
        factionId: "clan-bjorn",
        warbandId: bjornHird.id,
        path: [adjCoord, enemySettlement.coord]
      },
      twinFjords,
      true
    );
    expect(haltRes.state.warbands.find((w) => w.id === bjornHird.id)!.coord).toEqual(adjCoord);
    expect(haltRes.events.some((e) => e.kind === "WARBAND_MOVE_BLOCKED")).toBe(true);

    // MINOR #2: SIEGE_STARTED and SIEGE_LIFTED must use settlement.name, not raw IDs
    const startRes = applyCommand(
      staged,
      {
        type: "START_SIEGE",
        factionId: "clan-bjorn",
        warbandId: bjornHird.id,
        settlementId: enemySettlement.id
      },
      twinFjords
    );
    const startedEvent = startRes.events.find((e) => e.kind === "SIEGE_STARTED")!;
    expect(startedEvent.message).toContain(enemySettlement.name);
    expect(startedEvent.message).not.toContain(enemySettlement.id);

    const siegeId = startRes.state.sieges[0]!.id;
    const liftRes = applyCommand(
      startRes.state,
      {
        type: "LIFT_SIEGE",
        factionId: "clan-bjorn",
        siegeId
      },
      twinFjords
    );
    const liftedEvent = liftRes.events.find((e) => e.kind === "SIEGE_LIFTED")!;
    expect(liftedEvent.message).toContain(enemySettlement.name);
    expect(liftedEvent.message).not.toContain(siegeId);
  });

  it("Pass 3 MAJOR #1: undefended besieged hold falls immediately on failed sally/assault, allows unopposed capture, and surrenders at end of turn", () => {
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
    const adjLand = { q: enemySettlement.coord.q + 1, r: enemySettlement.coord.r }; // (17, 4) FARMLAND

    // 1) Failed sally-out wiping out all defenders immediately transfers settlement to surviving besieger
    const sallyStaged: GameState = {
      ...baseState,
      warbands: baseState.warbands
        .filter((w) => w.id !== "clan-astrid-hird")
        .map((w) => (w.id === bjornHird.id ? { ...w, coord: adjLand, embarked: false } : w))
    };
    const besieged = applyCommand(
      sallyStaged,
      {
        type: "START_SIEGE",
        factionId: "clan-bjorn",
        warbandId: bjornHird.id,
        settlementId: enemySettlement.id
      },
      twinFjords
    ).state;
    const siege = besieged.sieges[0]!;
    const sallyReq = buildSiegeSallyOutInput(
      besieged,
      siege,
      twinFjords,
      "WEDGE_CHARGE",
      "SHIELD_WALL"
    );
    const wipedSallyResult = {
      winner: "DEFENDER" as const,
      ticks: 4,
      skippedOpeningVolley: false,
      attackerCasualties: sallyReq.attackers.reduce((s, r) => s + r.count, 0),
      defenderCasualties: 5,
      attackers: sallyReq.attackers.map((r) => ({
        id: r.id,
        remainingCount: 0,
        remainingStaminaBp: 0,
        remainingMoraleBp: 0,
        kills: 0,
        xpGained: 0,
        routed: true
      })),
      defenders: sallyReq.defenders.map((r, i) => ({
        id: r.id,
        remainingCount: i === 0 ? Math.max(1, r.count - 5) : r.count,
        remainingStaminaBp: 8000,
        remainingMoraleBp: 7500,
        kills: 10,
        xpGained: 20,
        routed: false
      })),
      frames: []
    };
    const afterWipedSally = applyCommand(
      besieged,
      {
        type: "RESOLVE_SIEGE_ASSAULT",
        factionId: "clan-astrid",
        siegeId: siege.id,
        result: wipedSallyResult,
        isSallyOut: true
      },
      twinFjords
    );
    expect(
      afterWipedSally.state.settlements.find((s) => s.id === enemySettlement.id)!.factionId
    ).toBe("clan-bjorn");
    expect(afterWipedSally.state.sieges).toHaveLength(0);
    expect(afterWipedSally.events.some((e) => e.kind === "SETTLEMENT_CAPTURED")).toBe(true);

    // 2) Undefended hold (intrinsic levy already 0, stationed warband marched out):
    //    both unopposed RESOLVE_SIEGE_ASSAULT and resolveSiegesForTurn capture it cleanly!
    const undefendedBesieged: GameState = {
      ...besieged,
      settlements: besieged.settlements.map((s) =>
        s.id === enemySettlement.id ? { ...s, garrisonCasualties: 30 } : s
      )
    };
    expect(hasSiegeDefenders(undefendedBesieged, siege)).toBe(false);

    // 2a) Unopposed RESOLVE_SIEGE_ASSAULT with defenders: [] consumes MP and captures hold
    const activeBesiegerRegs = undefendedBesieged.warbands
      .find((w) => w.id === bjornHird.id)!
      .regiments.filter((r) => r.count > 0);
    const claimed = applyCommand(
      undefendedBesieged,
      {
        type: "RESOLVE_SIEGE_ASSAULT",
        factionId: "clan-bjorn",
        siegeId: siege.id,
        result: {
          winner: "ATTACKER",
          ticks: 0,
          skippedOpeningVolley: false,
          attackerCasualties: 0,
          defenderCasualties: 0,
          attackers: activeBesiegerRegs.map((r) => ({
            id: r.id,
            remainingCount: r.count,
            remainingStaminaBp: 10_000,
            remainingMoraleBp: 10_000,
            kills: 0,
            xpGained: 0,
            routed: false
          })),
          defenders: [],
          frames: []
        }
      },
      twinFjords
    );
    expect(claimed.state.settlements.find((s) => s.id === enemySettlement.id)!.factionId).toBe(
      "clan-bjorn"
    );
    expect(claimed.state.sieges).toHaveLength(0);
    expect(claimed.state.warbands.find((w) => w.id === bjornHird.id)!.remainingMp).toBe(0);
    expect(claimed.events.some((e) => e.kind === "SETTLEMENT_CAPTURED")).toBe(true);

    // 2b) End-of-turn resolveSiegesForTurn surrenders undefended hold immediately
    const endTurnRes = applyTurnBatch(
      undefendedBesieged,
      { turn: 1, commands: [] },
      twinFjords
    );
    expect(endTurnRes.state.settlements.find((s) => s.id === enemySettlement.id)!.factionId).toBe(
      "clan-bjorn"
    );
    expect(endTurnRes.state.sieges).toHaveLength(0);
    expect(endTurnRes.events.some((e) => e.kind === "SIEGE_SURRENDER")).toBe(true);
  });

  it("Pass 3 MAJOR #2: storm capture displacing defender warband from its own siege lifts that non-adjacent siege cleanly and roundtrips save", async () => {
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
    const bjornHold = baseState.settlements.find((s) => s.factionId === "clan-bjorn")!;
    const astridHold = baseState.settlements.find((s) => s.factionId === "clan-astrid")!;

    // Place Bjorn's hold on (17, 4) FARMLAND adjacent to Ulfheim (16, 4); Astrid's besieger on (17, 3) FARMLAND.
    // When Astrid storm-captures (17, 4), Bjorn's surviving warband retreats to (18, 4) (dist 2 from Ulfheim).
    const bjornHoldCoord = { q: 17, r: 4 };
    const astridBesiegerCoord = { q: 17, r: 3 };
    const staged: GameState = {
      ...baseState,
      settlements: baseState.settlements.map((s) =>
        s.id === bjornHold.id ? { ...s, coord: bjornHoldCoord } : s
      ),
      ownedSettlements: {
        "clan-bjorn": [bjornHoldCoord],
        "clan-astrid": [astridHold.coord]
      },
      warbands: baseState.warbands.map((w) => {
        if (w.id === "clan-bjorn-hird") {
          return { ...w, coord: bjornHoldCoord, embarked: false };
        }
        if (w.id === "clan-astrid-hird") {
          return { ...w, coord: astridBesiegerCoord, embarked: false };
        }
        return w;
      })
    };

    let state = applyCommand(
      staged,
      {
        type: "START_SIEGE",
        factionId: "clan-bjorn",
        warbandId: "clan-bjorn-hird",
        settlementId: astridHold.id
      },
      twinFjords
    ).state;
    state = applyCommand(
      state,
      {
        type: "START_SIEGE",
        factionId: "clan-astrid",
        warbandId: "clan-astrid-hird",
        settlementId: bjornHold.id
      },
      twinFjords
    ).state;
    const astridSiege = state.sieges.find((s) => s.settlementId === bjornHold.id)!;
    const req = buildSiegeAssaultInput(state, astridSiege, twinFjords, "WEDGE_CHARGE", "SHIELD_WALL");

    // Astrid wins storm capture while clan-bjorn-hird survives with 10 men and retreats to (18, 4)
    const stormWin = {
      winner: "ATTACKER" as const,
      ticks: 6,
      skippedOpeningVolley: false,
      attackerCasualties: 20,
      defenderCasualties: 50,
      attackers: req.attackers.map((r) => ({
        id: r.id,
        remainingCount: Math.max(1, r.count - 5),
        remainingStaminaBp: 8000,
        remainingMoraleBp: 7500,
        kills: 15,
        xpGained: 25,
        routed: false
      })),
      defenders: req.defenders.map((r) => ({
        id: r.id,
        remainingCount: r.id.startsWith("clan-bjorn-hird") ? Math.min(10, r.count) : 0,
        remainingStaminaBp: 5000,
        remainingMoraleBp: 2000,
        kills: 5,
        xpGained: 10,
        routed: true
      })),
      frames: []
    };

    const afterStorm = applyCommand(
      state,
      {
        type: "RESOLVE_SIEGE_ASSAULT",
        factionId: "clan-astrid",
        siegeId: astridSiege.id,
        result: stormWin
      },
      twinFjords
    );
    const retreated = afterStorm.state.warbands.find((w) => w.id === "clan-bjorn-hird")!;
    expect(retreated.coord).toEqual({ q: 18, r: 4 });
    expect(afterStorm.state.sieges).toHaveLength(0);
    expect(
      afterStorm.events.some((e) => e.kind === "SIEGE_LIFTED" && e.message.includes(astridHold.name))
    ).toBe(true);

    const sealed = encodeSaveFile(sim, afterStorm.state, {
      mode: "sp",
      salt: new Uint8Array(16).fill(31),
      nonce: new Uint8Array(12).fill(32)
    });
    expect(decodeSaveFile(sim, sealed).state.sieges).toHaveLength(0);
  });

  it("Pass 3 MAJOR #3: Lift + Re-Siege preserves garrisonCasualties and lastAssaultedTurn on Settlement, and garrison recovers only when not under siege", async () => {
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
    const staged: GameState = {
      ...baseState,
      warbands: baseState.warbands
        .filter((w) => w.id !== "clan-astrid-hird")
        .map((w) => {
          if (w.id === "clan-bjorn-hird") return { ...w, coord: { q: 17, r: 4 }, embarked: false };
          if (w.id === "clan-bjorn-scout") return { ...w, coord: { q: 16, r: 3 }, embarked: false };
          return w;
        })
    };

    const s1 = applyCommand(
      staged,
      {
        type: "START_SIEGE",
        factionId: "clan-bjorn",
        warbandId: "clan-bjorn-hird",
        settlementId: enemySettlement.id
      },
      twinFjords
    ).state;
    const siege1 = s1.sieges[0]!;
    const req1 = buildSiegeAssaultInput(s1, siege1, twinFjords, "WEDGE_CHARGE", "SHIELD_WALL");
    const repulsed = {
      winner: "DEFENDER" as const,
      ticks: 5,
      skippedOpeningVolley: false,
      attackerCasualties: 10,
      defenderCasualties: 12,
      attackers: req1.attackers.map((r) => ({
        id: r.id,
        remainingCount: Math.max(1, r.count - 3),
        remainingStaminaBp: 7000,
        remainingMoraleBp: 3000,
        kills: 4,
        xpGained: 10,
        routed: true
      })),
      defenders: req1.defenders.map((r, i) => ({
        id: r.id,
        remainingCount: i === 0 ? Math.max(1, r.count - 12) : r.count,
        remainingStaminaBp: 8000,
        remainingMoraleBp: 7500,
        kills: 3,
        xpGained: 15,
        routed: false
      })),
      frames: []
    };

    const afterAssault = applyCommand(
      s1,
      {
        type: "RESOLVE_SIEGE_ASSAULT",
        factionId: "clan-bjorn",
        siegeId: siege1.id,
        result: repulsed
      },
      twinFjords
    ).state;
    expect(
      afterAssault.settlements.find((s) => s.id === enemySettlement.id)!.garrisonCasualties
    ).toBe(12);
    expect(
      afterAssault.settlements.find((s) => s.id === enemySettlement.id)!.lastAssaultedTurn
    ).toBe(afterAssault.turn);

    // Lift siege and immediately re-siege with 2nd adjacent warband on the SAME turn
    const lifted = applyCommand(
      afterAssault,
      { type: "LIFT_SIEGE", factionId: "clan-bjorn", siegeId: siege1.id },
      twinFjords
    ).state;
    const resieged = applyCommand(
      lifted,
      {
        type: "START_SIEGE",
        factionId: "clan-bjorn",
        warbandId: "clan-bjorn-scout",
        settlementId: enemySettlement.id
      },
      twinFjords
    ).state;
    const siege2 = resieged.sieges[0]!;
    expect(
      resieged.settlements.find((s) => s.id === enemySettlement.id)!.garrisonCasualties
    ).toBe(12);
    // Same-turn re-assault via 2nd warband MUST throw!
    expect(() =>
      buildSiegeAssaultInput(resieged, siege2, twinFjords, "WEDGE_CHARGE", "SHIELD_WALL")
    ).toThrow(/already been assaulted/i);

    // While under siege, advancing a turn does NOT recover garrisonCasualties
    const nextTurnUnderSiege = applyTurnBatch(resieged, { turn: 1, commands: [] }, twinFjords).state;
    expect(
      nextTurnUnderSiege.settlements.find((s) => s.id === enemySettlement.id)!.garrisonCasualties
    ).toBe(12);

    const nextTurnPeace = applyTurnBatch(lifted, { turn: 1, commands: [] }, twinFjords).state;
    expect(
      nextTurnPeace.settlements.find((s) => s.id === enemySettlement.id)!.garrisonCasualties
    ).toBe(12 - seasonalShare(20, 0));

    // saveCodec rejects invalid settlement garrisonCasualties / future lastAssaultedTurn
    const seal = (st: GameState) =>
      encodeSaveFile(sim, st, {
        mode: "sp",
        salt: new Uint8Array(16).fill(33),
        nonce: new Uint8Array(12).fill(34)
      });
    expect(() =>
      decodeSaveFile(
        sim,
        seal({
          ...afterAssault,
          settlements: afterAssault.settlements.map((s) =>
            s.id === enemySettlement.id ? { ...s, garrisonCasualties: 9999 } : s
          )
        })
      )
    ).toThrow();
    expect(() =>
      decodeSaveFile(
        sim,
        seal({
          ...afterAssault,
          settlements: afterAssault.settlements.map((s) =>
            s.id === enemySettlement.id ? { ...s, lastAssaultedTurn: afterAssault.turn + 5 } : s
          )
        })
      )
    ).toThrow();
  });

  it("Pass 3 NECESSARY #2: TsPathfinder respects blockedTiles for choke points and detours", () => {
    const pf = new TsPathfinder();
    // On Twin Fjords, (17, 4) -> (18, 4) has a direct step, and (17, 4) -> (17, 3) -> (18, 3) -> (18, 4) is a bypass.
    const start = { q: 17, r: 4 };
    const mid = { q: 18, r: 4 };
    const blocked = new Set<number>([twinFjords.getTileIndex(mid.q, mid.r)]);

    // Goal itself blocked -> not found
    const directBlocked = pf.findPath(twinFjords, start, mid, "land", blocked);
    expect(directBlocked.found).toBe(false);

    // Blocking a neighbor tile forces a clean detour around it
    const bypassTarget = { q: 19, r: 4 };
    if (twinFjords.getTile(bypassTarget)) {
      const detour = pf.findPath(twinFjords, start, bypassTarget, "land", blocked);
      expect(detour.found).toBe(true);
      expect(detour.path.some((c) => c.q === mid.q && c.r === mid.r)).toBe(false);
    }

    // Blocking a 1-hex choke point prevents findReachable & findPath from leaking past it
    const chokeMap = HexMap.fromDefinition({
      ...TWIN_FJORDS_MAP,
      id: "choke-test",
      name: "Choke Test",
      starts: [],
      tiles: [
        { q: 0, r: 0, terrain: "FARMLAND", elevation: 1, riverEdges: 0 },
        { q: 1, r: 0, terrain: "FARMLAND", elevation: 1, riverEdges: 0 },
        { q: 2, r: 0, terrain: "FARMLAND", elevation: 1, riverEdges: 0 }
      ]
    });
    const chokeIdx = chokeMap.getTileIndex(1, 0);
    const chokeBlocked = new Set<number>([chokeIdx]);
    const reachable = pf.findReachable(chokeMap, { q: 0, r: 0 }, 100, "land", chokeBlocked);
    expect(reachable.map((t) => t.coord)).toEqual([{ q: 0, r: 0 }]);
    expect(pf.findPath(chokeMap, { q: 0, r: 0 }, { q: 2, r: 0 }, "land", chokeBlocked).found).toBe(
      false
    );
  });

  it("Pass 3 NECESSARY #3, #4 & MINOR #1, #3: startSiege rejects water tiles, battle result validates survivors & XP, field battle consumes MP, and events use faction names", () => {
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
    const astridScout = baseState.warbands.find((w) => w.id === "clan-astrid-scout")!;

    // NECESSARY #3: startSiege rejects non-land-passable tile (15, 4 is COAST!)
    const onWaterTile: GameState = {
      ...baseState,
      warbands: baseState.warbands.map((w) =>
        w.id === bjornHird.id ? { ...w, coord: { q: 15, r: 4 }, embarked: false } : w
      )
    };
    expect(() =>
      applyCommand(
        onWaterTile,
        {
          type: "START_SIEGE",
          factionId: "clan-bjorn",
          warbandId: bjornHird.id,
          settlementId: enemySettlement.id
        },
        twinFjords
      )
    ).toThrow(/passable land/i);

    // Stage on genuine land (17, 4) for NECESSARY #4 & MINOR #3 checks
    const staged: GameState = {
      ...baseState,
      warbands: baseState.warbands
        .filter((w) => w.id !== "clan-astrid-hird")
        .map((w) =>
          w.id === bjornHird.id ? { ...w, coord: { q: 17, r: 4 }, embarked: false } : w
        )
    };
    const besieged = applyCommand(
      staged,
      {
        type: "START_SIEGE",
        factionId: "clan-bjorn",
        warbandId: bjornHird.id,
        settlementId: enemySettlement.id
      },
      twinFjords
    ).state;
    const siege = besieged.sieges[0]!;
    const req = buildSiegeAssaultInput(besieged, siege, twinFjords, "WEDGE_CHARGE", "SHIELD_WALL");

    // NECESSARY #4a: xpGained > MAX_REGIMENT_XP rejected
    expect(() =>
      applyCommand(
        besieged,
        {
          type: "RESOLVE_SIEGE_ASSAULT",
          factionId: "clan-bjorn",
          siegeId: siege.id,
          result: {
            winner: "ATTACKER",
            ticks: 3,
            skippedOpeningVolley: false,
            attackerCasualties: 0,
            defenderCasualties: 30,
            attackers: req.attackers.map((r) => ({
              id: r.id,
              remainingCount: r.count,
              remainingStaminaBp: 8000,
              remainingMoraleBp: 7500,
              kills: 10,
              xpGained: MAX_REGIMENT_XP + 1,
              routed: false
            })),
            defenders: req.defenders.map((r) => ({
              id: r.id,
              remainingCount: 0,
              remainingStaminaBp: 0,
              remainingMoraleBp: 0,
              kills: 0,
              xpGained: 0,
              routed: true
            })),
            frames: []
          }
        },
        twinFjords
      )
    ).toThrow(/xpGained/i);

    // NECESSARY #4b: DEFENDER winner with 0 defender survivors rejected
    expect(() =>
      applyCommand(
        besieged,
        {
          type: "RESOLVE_SIEGE_ASSAULT",
          factionId: "clan-bjorn",
          siegeId: siege.id,
          result: {
            winner: "DEFENDER",
            ticks: 3,
            skippedOpeningVolley: false,
            attackerCasualties: 10,
            defenderCasualties: 30,
            attackers: req.attackers.map((r) => ({
              id: r.id,
              remainingCount: Math.max(1, r.count - 3),
              remainingStaminaBp: 8000,
              remainingMoraleBp: 7500,
              kills: 10,
              xpGained: 15,
              routed: true
            })),
            defenders: req.defenders.map((r) => ({
              id: r.id,
              remainingCount: 0,
              remainingStaminaBp: 0,
              remainingMoraleBp: 0,
              kills: 10,
              xpGained: 0,
              routed: false
            })),
            frames: []
          }
        },
        twinFjords
      )
    ).toThrow(/DEFENDER cannot win/i);

    // MINOR #3: SETTLEMENT_CAPTURED and SIEGE_SURRENDER interpolate human-readable faction name
    const stormCapture = applyCommand(
      besieged,
      {
        type: "RESOLVE_SIEGE_ASSAULT",
        factionId: "clan-bjorn",
        siegeId: siege.id,
        result: {
          winner: "ATTACKER",
          ticks: 4,
          skippedOpeningVolley: false,
          attackerCasualties: 0,
          defenderCasualties: 30,
          attackers: req.attackers.map((r) => ({
            id: r.id,
            remainingCount: r.count,
            remainingStaminaBp: 8000,
            remainingMoraleBp: 7500,
            kills: 10,
            xpGained: 20,
            routed: false
          })),
          defenders: req.defenders.map((r) => ({
            id: r.id,
            remainingCount: 0,
            remainingStaminaBp: 0,
            remainingMoraleBp: 0,
            kills: 0,
            xpGained: 0,
            routed: true
          })),
          frames: []
        }
      },
      twinFjords
    );
    const capEvt = stormCapture.events.find((e) => e.kind === "SETTLEMENT_CAPTURED")!;
    expect(capEvt.message).toContain("Clan Bjorn");
    expect(capEvt.message).not.toContain("clan-bjorn");

    const starvingRes = applyTurnBatch(
      {
        ...besieged,
        settlements: besieged.settlements.map((s) =>
          s.id === enemySettlement.id ? { ...s, food: 0, cohesion: 0 } : s
        )
      },
      { turn: 1, commands: [] },
      twinFjords
    );
    const surEvt = starvingRes.events.find((e) => e.kind === "SIEGE_SURRENDER")!;
    expect(surEvt.message).toContain("Clan Bjorn");
    expect(surEvt.message).not.toContain("clan-bjorn");

    // MINOR #1: applyWarbandBattleOutcome requires attacker remainingMp > 0, active regiments, and consumes MP
    const fieldAdj: GameState = {
      ...baseState,
      warbands: baseState.warbands.map((w) =>
        w.id === astridScout.id ? { ...w, coord: { q: 1, r: 4 }, embarked: false } : w
      )
    };
    const fieldOutcome = {
      winner: "ATTACKER" as const,
      ticks: 2,
      skippedOpeningVolley: false,
      attackerCasualties: 0,
      defenderCasualties: 30,
      attackers: bjornHird.regiments.map((r) => ({
        id: r.id,
        remainingCount: r.count,
        remainingStaminaBp: 8000,
        remainingMoraleBp: 7500,
        kills: 10,
        xpGained: 20,
        routed: false
      })),
      defenders: astridScout.regiments.map((r) => ({
        id: r.id,
        remainingCount: 0,
        remainingStaminaBp: 0,
        remainingMoraleBp: 0,
        kills: 0,
        xpGained: 0,
        routed: true
      })),
      frames: []
    };
    const zeroMpField: GameState = {
      ...fieldAdj,
      warbands: fieldAdj.warbands.map((w) => (w.id === bjornHird.id ? { ...w, remainingMp: 0 } : w))
    };
    expect(() =>
      applyCommand(
        zeroMpField,
        {
          type: "APPLY_WARBAND_BATTLE",
          factionId: "clan-bjorn",
          attackerWarbandId: bjornHird.id,
          defenderWarbandId: astridScout.id,
          result: fieldOutcome
        },
        twinFjords
      )
    ).toThrow(/remaining MP/i);

    const fieldDone = applyCommand(
      fieldAdj,
      {
        type: "APPLY_WARBAND_BATTLE",
        factionId: "clan-bjorn",
        attackerWarbandId: bjornHird.id,
        defenderWarbandId: astridScout.id,
        result: fieldOutcome
      },
      twinFjords
    );
    expect(fieldDone.state.warbands.find((w) => w.id === bjornHird.id)!.remainingMp).toBe(0);
  });
});
