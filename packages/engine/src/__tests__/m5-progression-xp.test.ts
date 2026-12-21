import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  applyCommand,
  applyTurnBatch,
  buildSiegeAssaultInput,
  computeFactionResearchPerTurn,
  computeRegimentCombatRating,
  computeSettlementYield,
  computeStateHash,
  computeWorkshopMasteryRank,
  createInitialState,
  decodeSaveFile,
  encodeSaveFile,
  getRegimentRank,
  HexMap,
  INACTIVITY_GRACE_TURNS,
  loadSimWasm,
  SCIENCE_SPECS,
  TRADITION_SPECS,
  TRAINING_CAP_FIELD_DRILL,
  TRAINING_CAP_MEAD_HALL,
  TRAINING_CAP_MEAD_HALL_DOCTRINE,
  TRAINING_CAP_YARD,
  TWIN_FJORDS_MAP,
  type FactionState,
  type GameState,
  type LandBattleInput
} from "../index.js";

const engineRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const wasmPath = path.join(engineRoot, "wasm", "raventide_sim_wasm.wasm");

function advanceTurns(state: GameState, count: number, map: HexMap): GameState {
  let cur = state;
  for (let i = 0; i < count; i++) {
    cur = applyTurnBatch(cur, { turn: cur.turn, commands: [] }, map).state;
  }
  return cur;
}

describe("M5 Dual Progression Trees, Gear & XP Training/Decay", () => {
  const twinFjords = HexMap.fromDefinition(TWIN_FJORDS_MAP);

  it("stops training strictly at facility caps (Field Drill 120, Yard 200, Mead Hall 260/300) and never reaches Rank 4-5", () => {
    const base = createInitialState(
      {
        seed: 50501,
        mapId: "twin-fjords",
        factions: [{ id: "clan-bjorn", name: "Clan Bjorn", isHuman: true }]
      },
      twinFjords
    );

    // 1. Field Drill on Scout outside settlement caps strictly at TRAINING_CAP_FIELD_DRILL (120, Rank 2)
    let drillState = applyCommand(
      base,
      {
        type: "SET_WARBAND_DRILL",
        factionId: "clan-bjorn",
        warbandId: "clan-bjorn-scout",
        enabled: true
      },
      twinFjords
    ).state;

    drillState = advanceTurns(drillState, 12, twinFjords);
    const drilledScout = drillState.warbands.find((w) => w.id === "clan-bjorn-scout")!;
    expect(drilledScout.regiments[0]!.xp).toBe(TRAINING_CAP_FIELD_DRILL);
    expect(getRegimentRank(drilledScout.regiments[0]!.xp)).toBe(2);

    // 2. Training Yard Tier 1 at Hrafnsvik caps Hird strictly at TRAINING_CAP_YARD (200)
    let yardState: GameState = {
      ...base,
      settlements: base.settlements.map((s) =>
        s.factionId === "clan-bjorn"
          ? {
              ...s,
              buildings: [
                ...s.buildings,
                { kind: "TRAINING_YARD", tier: 1, masteryXp: 0, idleTurns: 0 }
              ]
            }
          : s
      )
    };
    yardState = advanceTurns(yardState, 15, twinFjords);
    const yardHird = yardState.warbands.find((w) => w.id === "clan-bjorn-hird")!;
    expect(yardHird.regiments[0]!.xp).toBe(TRAINING_CAP_YARD);
    expect(getRegimentRank(yardHird.regiments[0]!.xp)).toBe(2);

    // 3. Huskarl Mead Hall (Tier 2) without AXE_2 caps at 260; with AXE_2 caps at 300 (Rank 3), still < Rank 4 (450)
    let hallState: GameState = {
      ...base,
      settlements: base.settlements.map((s) =>
        s.factionId === "clan-bjorn"
          ? {
              ...s,
              buildings: [
                ...s.buildings,
                { kind: "TRAINING_YARD", tier: 2, masteryXp: 0, idleTurns: 0 }
              ]
            }
          : s
      )
    };
    hallState = advanceTurns(hallState, 15, twinFjords);
    const hallHird = hallState.warbands.find((w) => w.id === "clan-bjorn-hird")!;
    expect(hallHird.regiments[0]!.xp).toBe(TRAINING_CAP_MEAD_HALL);
    expect(getRegimentRank(hallHird.regiments[0]!.xp)).toBe(3);

    const doctrineHallBase: GameState = {
      ...hallState,
      factions: hallState.factions.map((f) =>
        f.id === "clan-bjorn"
          ? { ...f, unlockedTraditions: ["AXE_1", "AXE_2"] }
          : f
      )
    };
    const doctrineHallAfter = advanceTurns(doctrineHallBase, 10, twinFjords);
    const doctrineHird = doctrineHallAfter.warbands.find((w) => w.id === "clan-bjorn-hird")!;
    expect(doctrineHird.regiments[0]!.xp).toBe(TRAINING_CAP_MEAD_HALL_DOCTRINE);
    expect(getRegimentRank(doctrineHird.regiments[0]!.xp)).toBe(3);
    expect(doctrineHird.regiments[0]!.xp).toBeLessThan(450);
  });

  it("decays idle units after the 8-turn grace period and halts decay completely (delta == 0) for Rank 5 veterans while training", () => {
    const base = createInitialState(
      {
        seed: 50502,
        mapId: "twin-fjords",
        factions: [{ id: "clan-bjorn", name: "Clan Bjorn", isHuman: true }]
      },
      twinFjords
    );

    // Seed Hird at Rank 5 (750 XP, peakRank 5) and Scout at Rank 3 (300 XP, peakRank 3)
    const veteranState: GameState = {
      ...base,
      warbands: base.warbands.map((w) =>
        w.id === "clan-bjorn-hird"
          ? {
              ...w,
              regiments: w.regiments.map((r) => ({
                ...r,
                xp: 750,
                peakRank: 5 as const,
                turnsSinceCombat: 0
              }))
            }
          : {
              ...w,
              regiments: w.regiments.map((r) => ({
                ...r,
                xp: 300,
                peakRank: 3 as const,
                turnsSinceCombat: 0
              }))
            }
      )
    };

    // During 8-turn grace period: zero decay even while idle
    const afterGrace = advanceTurns(veteranState, INACTIVITY_GRACE_TURNS, twinFjords);
    expect(afterGrace.warbands.find((w) => w.id === "clan-bjorn-hird")!.regiments[0]!.xp).toBe(750);
    expect(afterGrace.warbands.find((w) => w.id === "clan-bjorn-scout")!.regiments[0]!.xp).toBe(300);

    // Next turn (turn 9 idle): both decay (-12 for Rank 5, -9 for Rank 3)
    const afterDecay1 = advanceTurns(afterGrace, 1, twinFjords);
    expect(afterDecay1.warbands.find((w) => w.id === "clan-bjorn-hird")!.regiments[0]!.xp).toBe(738);
    expect(afterDecay1.warbands.find((w) => w.id === "clan-bjorn-scout")!.regiments[0]!.xp).toBe(291);

    // Now place Training Yard at Hrafnsvik (for Hird) and enable Field Drill (for Scout): decay halts (delta == 0)
    let protectedState: GameState = {
      ...afterDecay1,
      settlements: afterDecay1.settlements.map((s) =>
        s.factionId === "clan-bjorn"
          ? {
              ...s,
              buildings: [
                ...s.buildings,
                { kind: "TRAINING_YARD", tier: 1, masteryXp: 0, idleTurns: 0 }
              ]
            }
          : s
      )
    };
    protectedState = applyCommand(
      protectedState,
      {
        type: "SET_WARBAND_DRILL",
        factionId: "clan-bjorn",
        warbandId: "clan-bjorn-scout",
        enabled: true
      },
      twinFjords
    ).state;

    const afterProtectedTurns = advanceTurns(protectedState, 6, twinFjords);
    expect(afterProtectedTurns.warbands.find((w) => w.id === "clan-bjorn-hird")!.regiments[0]!.xp).toBe(738);
    expect(afterProtectedTurns.warbands.find((w) => w.id === "clan-bjorn-scout")!.regiments[0]!.xp).toBe(291);

    // Muscle-memory floor: Rank 5 veteran decaying indefinitely stops at 50 XP, Rank 3 stops at 0 XP
    const longIdle = advanceTurns(afterDecay1, 100, twinFjords);
    expect(longIdle.warbands.find((w) => w.id === "clan-bjorn-hird")!.regiments[0]!.xp).toBe(50);
    expect(longIdle.warbands.find((w) => w.id === "clan-bjorn-scout")!.regiments[0]!.xp).toBe(0);
  });

  it("unlocks Tradition and Craft/Science trees, upgrading unit gear stats (Steel) and ocean naval range (Drakkar)", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));
    const base = createInitialState(
      {
        seed: 50503,
        mapId: "twin-fjords",
        factions: [{ id: "clan-bjorn", name: "Clan Bjorn", isHuman: true }]
      },
      twinFjords
    );

    // Scholars generate research each turn; Runestone boosts research output
    const baseResPerTurn = computeFactionResearchPerTurn(base.factions[0]!, base.settlements);
    expect(baseResPerTurn).toBeGreaterThan(0);

    const richState: GameState = {
      ...base,
      factions: base.factions.map((f): FactionState =>
        f.id === "clan-bjorn" ? { ...f, renown: 200, research: 300 } : f
      )
    };

    // Prerequisite enforcement: cannot skip directly to METAL_STEEL or SHIP_DRAKKAR
    expect(() =>
      applyCommand(
        richState,
        { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "METAL_STEEL" },
        twinFjords
      )
    ).toThrow(/prerequisite/i);

    expect(() =>
      applyCommand(
        richState,
        { type: "UNLOCK_TRADITION", factionId: "clan-bjorn", nodeId: "AXE_2" },
        twinFjords
      )
    ).toThrow(/prerequisite/i);

    // Unlock Tradition AXE_1 -> AXE_2
    let state = applyCommand(
      richState,
      { type: "UNLOCK_TRADITION", factionId: "clan-bjorn", nodeId: "AXE_1" },
      twinFjords
    ).state;
    state = applyCommand(
      state,
      { type: "UNLOCK_TRADITION", factionId: "clan-bjorn", nodeId: "AXE_2" },
      twinFjords
    ).state;
    expect(state.factions[0]!.unlockedTraditions).toEqual(["AXE_1", "AXE_2"]);
    expect(state.factions[0]!.renown).toBe(
      200 - TRADITION_SPECS.AXE_1.renownCost - TRADITION_SPECS.AXE_2.renownCost
    );

    const hirdBefore = state.warbands.find((w) => w.id === "clan-bjorn-hird")!;
    expect(hirdBefore.regiments[0]!.gearTier).toBe(0);
    expect(hirdBefore.fleetMode).toBe("naval_shallow");
    const ratingBefore = computeRegimentCombatRating(hirdBefore.regiments[0]!);

    // Unlock Metallurgy: Bog Iron -> Steel
    state = applyCommand(
      state,
      { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "METAL_BOG_IRON" },
      twinFjords
    ).state;
    state = applyCommand(
      state,
      { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "METAL_STEEL" },
      twinFjords
    ).state;

    const hirdSteel = state.warbands.find((w) => w.id === "clan-bjorn-hird")!;
    expect(state.factions[0]!.unlockedGearTier).toBe(2);
    expect(hirdSteel.regiments[0]!.gearTier).toBe(2);
    expect(computeRegimentCombatRating(hirdSteel.regiments[0]!)).toBeGreaterThan(ratingBefore);

    // Prove Steel gear tier materially improves Rust/WASM battle outcome
    const runGearBattle = (gearTier: number) => {
      const req: LandBattleInput = {
        seed: 7771,
        terrain: "FARMLAND",
        season: "Summer",
        attackerElevation: 1,
        defenderElevation: 1,
        riverCrossing: false,
        fortificationPct: 0,
        defenderRationPenaltyPct: 0,
        attackerDoctrine: "SHIELD_WALL",
        defenderDoctrine: "SHIELD_WALL",
        attackers: [
          { id: "a1", kind: "HIRD_WARRIORS", count: 80, maxCount: 80, xp: 0, gearTier, order: "HOLD" }
        ],
        defenders: [
          { id: "d1", kind: "HIRD_WARRIORS", count: 80, maxCount: 80, xp: 0, gearTier: 0, order: "HOLD" }
        ]
      };
      return sim.simulateLandBattle(req);
    };
    const primitiveRes = runGearBattle(0);
    const steelRes = runGearBattle(hirdSteel.regiments[0]!.gearTier);
    expect(steelRes.winner).toBe("ATTACKER");
    expect(steelRes.attackerCasualties).toBeLessThan(primitiveRes.attackerCasualties);

    // Unlock Shipbuilding: Karve -> Knarr -> Drakkar -> enables naval_ocean & increases maxMp
    const mpBeforeDrakkar = hirdSteel.maxMp;
    state = applyCommand(
      state,
      { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "SHIP_KARVE" },
      twinFjords
    ).state;
    state = applyCommand(
      state,
      { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "SHIP_KNARR" },
      twinFjords
    ).state;
    state = applyCommand(
      state,
      { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "SHIP_DRAKKAR" },
      twinFjords
    ).state;

    const hirdDrakkar = state.warbands.find((w) => w.id === "clan-bjorn-hird")!;
    expect(state.factions[0]!.unlockedShipClass).toBe("DRAKKAR");
    expect(hirdDrakkar.fleetMode).toBe("naval_ocean");
    expect(hirdDrakkar.maxMp).toBeGreaterThan(mpBeforeDrakkar);
    expect(SCIENCE_SPECS.SHIP_DRAKKAR.researchCost).toBeGreaterThan(0);

    // Save/load roundtrip preserves all M5 progression & XP fields bit-identically
    const sealed = encodeSaveFile(sim, state, {
      mode: "sp",
      salt: new Uint8Array(16).fill(5),
      nonce: new Uint8Array(12).fill(9)
    });
    const decoded = decodeSaveFile(sim, sealed);
    expect(computeStateHash(decoded.state)).toBe(computeStateHash(state));
    expect(decoded.state.factions[0]!.unlockedSciences).toContain("SHIP_DRAKKAR");
    expect(decoded.state.factions[0]!.unlockedGearTier).toBe(2);
  });

  it("accumulates Workshop Craftsman Mastery over active turns, boosts yields, and degrades on pillage/capture", () => {
    const base = createInitialState(
      {
        seed: 50504,
        mapId: "twin-fjords",
        factions: [
          { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
          { id: "clan-astrid", name: "Clan Astrid", isHuman: false }
        ]
      },
      twinFjords
    );

    let state: GameState = {
      ...base,
      settlements: base.settlements.map((s) =>
        s.factionId === "clan-bjorn"
          ? {
              ...s,
              buildings: [
                { kind: "LUMBER_CAMP", tier: 1, masteryXp: 0, idleTurns: 0 }
              ]
            }
          : s
      )
    };

    const initialYield = computeSettlementYield(
      state.settlements.find((s) => s.factionId === "clan-bjorn")!,
      "Spring"
    );

    // Advance 10 peaceful turns -> Lumber Camp gains mastery XP & rank >= 3, increasing timber yield
    state = advanceTurns(state, 10, twinFjords);
    const bjornSettlement = state.settlements.find((s) => s.factionId === "clan-bjorn")!;
    const lumberCamp = bjornSettlement.buildings.find((b) => b.kind === "LUMBER_CAMP")!;
    expect(lumberCamp.masteryXp).toBeGreaterThanOrEqual(120);
    expect(computeWorkshopMasteryRank(lumberCamp.masteryXp)).toBeGreaterThanOrEqual(3);

    const masteredYield = computeSettlementYield(bjornSettlement, "Spring");
    expect(masteredYield.timber).toBeGreaterThan(initialYield.timber);

    // Pillage degrades workshop mastery sharply
    const pillaged = applyCommand(
      {
        ...state,
        warbands: state.warbands.map((w) =>
          w.id === "clan-astrid-hird" ? { ...w, coord: { q: 1, r: 4 } } : w
        )
      },
      {
        type: "PILLAGE_SETTLEMENT",
        factionId: "clan-astrid",
        warbandId: "clan-astrid-hird",
        settlementId: bjornSettlement.id
      },
      twinFjords
    ).state;

    const pillagedCamp = pillaged.settlements
      .find((s) => s.id === bjornSettlement.id)!
      .buildings.find((b) => b.kind === "LUMBER_CAMP")!;
    expect(pillagedCamp.masteryXp).toBeLessThan(lumberCamp.masteryXp);

    // Siege assault input propagates regiment gearTier
    const withSiege = applyCommand(
      {
        ...state,
        warbands: state.warbands.map((w) =>
          w.id === "clan-bjorn-hird"
            ? {
                ...w,
                coord: { q: 17, r: 4 },
                regiments: w.regiments.map((r) => ({ ...r, gearTier: 2 }))
              }
            : w
        )
      },
      {
        type: "START_SIEGE",
        factionId: "clan-bjorn",
        warbandId: "clan-bjorn-hird",
        settlementId: state.settlements.find((s) => s.factionId === "clan-astrid")!.id
      },
      twinFjords
    ).state;
    const assaultInput = buildSiegeAssaultInput(
      withSiege,
      withSiege.sieges[0]!,
      twinFjords,
      "WEDGE_CHARGE",
      "SHIELD_WALL"
    );
    expect(assaultInput.attackers[0]!.gearTier).toBe(2);
  });
});
