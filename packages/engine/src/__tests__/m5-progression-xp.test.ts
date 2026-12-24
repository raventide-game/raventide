import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  applyCommand,
  applyTurnBatch,
  buildSiegeAssaultInput,
  canonicalStringify,
  computeFactionNavalMpBonus,
  computeFactionResearchPerTurn,
  computeFactionWarbandMpBonus,
  computeRegimentCombatRating,
  computeSeasonalWarbandMaxMp,
  computeSettlementCapacity,
  computeSettlementYield,
  computeSiegeFoodDrain,
  computeSlaveRevoltRiskPct,
  computeStateHash,
  computeWorkshopMasteryRank,
  createInitialState,
  decodeSaveFile,
  degradeBuildingMasteryOnPillage,
  encodeSaveFile,
  FIELD_DRILL_SILVER_UPKEEP,
  GAME_VERSION,
  getRegimentRank,
  getWarbandTrainingStatus,
  HexMap,
  hexNeighbors,
  INACTIVITY_GRACE_TURNS,
  isLandPassable,
  isWorkshopBuilding,
  loadSimWasm,
  MAP_SCHEMA_VERSION,
  MAX_WORKSHOP_MASTERY_XP,
  SAVE_FORMAT_VERSION,
  SCIENCE_SPECS,
  TRADITION_SPECS,
  TRAINING_CAP_FIELD_DRILL,
  TRAINING_CAP_MEAD_HALL,
  TRAINING_CAP_MEAD_HALL_DOCTRINE,
  TRAINING_CAP_YARD,
  WORKSHOP_BASE_MASTERY_GAIN,
  WORKSHOP_BUILDING_KINDS,
  WORKSHOP_IDLE_DECAY,
  WORKSHOP_IDLE_GRACE_TURNS,
  seasonalShare,
  type FactionState,
  type GameState,
  type ISimEngine,
  type LandBattleInput
} from "../index.js";
import { CLASSIC_TWIN_FJORDS_MAP as TWIN_FJORDS_MAP } from "./fixtures/classicTwinFjords.js";

const engineRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const wasmPath = path.join(engineRoot, "wasm", "raventide_sim_wasm.wasm");

function advanceTurns(state: GameState, count: number, map: HexMap): GameState {
  let cur = state;
  for (let i = 0; i < count; i++) {
    cur = applyTurnBatch(cur, { turn: cur.turn, commands: [] }, map).state;
  }
  return cur;
}

const enc = new TextEncoder();

function sealCustomState(
  sim: ISimEngine,
  state: GameState,
  salt = new Uint8Array(16).fill(0x11),
  nonce = new Uint8Array(12).fill(0x22)
): Uint8Array {
  const header = {
    formatVersion: SAVE_FORMAT_VERSION,
    gameVersion: GAME_VERSION,
    turn: state.turn,
    year: state.year,
    season: state.season,
    mapId: state.mapId,
    stateHash: computeStateHash(state),
    mode: "sp" as const
  };
  return sim.encryptSave(
    enc.encode(canonicalStringify(header)),
    enc.encode(canonicalStringify({ state })),
    salt,
    nonce
  );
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

    drillState = advanceTurns(drillState, 36, twinFjords);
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
    yardState = advanceTurns(yardState, 45, twinFjords);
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
    hallState = advanceTurns(hallState, 45, twinFjords);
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
    const doctrineHallAfter = advanceTurns(doctrineHallBase, 30, twinFjords);
    const doctrineHird = doctrineHallAfter.warbands.find((w) => w.id === "clan-bjorn-hird")!;
    expect(doctrineHird.regiments[0]!.xp).toBe(TRAINING_CAP_MEAD_HALL_DOCTRINE);
    expect(getRegimentRank(doctrineHird.regiments[0]!.xp)).toBe(3);
    expect(doctrineHird.regiments[0]!.xp).toBeLessThan(450);
  });

  it("decays idle units after the 24-turn grace period and halts decay completely (delta == 0) for Rank 5 veterans while training", () => {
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

    // Next turn (first idle turn after grace): both decay by this month share (-4 for Rank 5, -3 for Rank 3)
    const afterDecay1 = advanceTurns(afterGrace, 1, twinFjords);
    expect(afterDecay1.warbands.find((w) => w.id === "clan-bjorn-hird")!.regiments[0]!.xp).toBe(746);
    expect(afterDecay1.warbands.find((w) => w.id === "clan-bjorn-scout")!.regiments[0]!.xp).toBe(297);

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
    expect(afterProtectedTurns.warbands.find((w) => w.id === "clan-bjorn-hird")!.regiments[0]!.xp).toBe(746);
    expect(afterProtectedTurns.warbands.find((w) => w.id === "clan-bjorn-scout")!.regiments[0]!.xp).toBe(297);

    // Muscle-memory floor: Rank 5 veteran decaying indefinitely stops at 50 XP, Rank 3 stops at 0 XP
    const longIdle = advanceTurns(afterDecay1, 300, twinFjords);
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

    // Unlock Tradition AXE_1 -> AXE_MARCH_CADENCE + AXE_IRON_SPOILS -> AXE_2
    let state = applyCommand(
      richState,
      { type: "UNLOCK_TRADITION", factionId: "clan-bjorn", nodeId: "AXE_1" },
      twinFjords
    ).state;
    state = applyCommand(
      state,
      { type: "UNLOCK_TRADITION", factionId: "clan-bjorn", nodeId: "AXE_MARCH_CADENCE" },
      twinFjords
    ).state;
    state = applyCommand(
      state,
      { type: "UNLOCK_TRADITION", factionId: "clan-bjorn", nodeId: "AXE_IRON_SPOILS" },
      twinFjords
    ).state;
    state = applyCommand(
      state,
      { type: "UNLOCK_TRADITION", factionId: "clan-bjorn", nodeId: "AXE_2" },
      twinFjords
    ).state;
    expect(state.factions[0]!.unlockedTraditions).toEqual([
      "AXE_1",
      "AXE_2",
      "AXE_IRON_SPOILS",
      "AXE_MARCH_CADENCE"
    ]);
    expect(state.factions[0]!.renown).toBe(
      200 -
        TRADITION_SPECS.AXE_1.renownCost -
        TRADITION_SPECS.AXE_MARCH_CADENCE.renownCost -
        TRADITION_SPECS.AXE_IRON_SPOILS.renownCost -
        TRADITION_SPECS.AXE_2.renownCost
    );

    const hirdBefore = state.warbands.find((w) => w.id === "clan-bjorn-hird")!;
    expect(hirdBefore.regiments[0]!.gearTier).toBe(0);
    expect(hirdBefore.fleetMode).toBe("naval_shallow");
    const ratingBefore = computeRegimentCombatRating(hirdBefore.regiments[0]!);

    // Unlock Metallurgy: Charcoal -> Bog Iron + Ore Washing -> Steel
    state = applyCommand(
      state,
      { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "METAL_CHARCOAL" },
      twinFjords
    ).state;
    state = applyCommand(
      state,
      { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "METAL_BOG_IRON" },
      twinFjords
    ).state;
    state = applyCommand(
      state,
      { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "METAL_ORE_WASHING" },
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
          { id: "a1", kind: "HIRD_WARRIORS", count: 80, maxCount: 80, xp: 0, gearTier, order: "FLANK" }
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

    // Unlock Shipbuilding: Karve -> Knarr -> Drakkar -> enables naval_ocean and boosts embarked naval MP without inflating land MP
    const mpBeforeDrakkar = hirdSteel.maxMp;
    const coastTile = twinFjords.tiles.find((t) => t.terrain === "COAST")!;
    state = {
      ...state,
      warbands: state.warbands.map((w) =>
        w.id === "clan-bjorn-scout"
          ? { ...w, coord: { q: coastTile.q, r: coastTile.r }, embarked: true }
          : w
      )
    };
    const scoutMpBeforeShips = state.warbands.find((w) => w.id === "clan-bjorn-scout")!.maxMp;
    for (const nodeId of [
      "SHIP_CLINKER",
      "SHIP_KARVE",
      "SHIP_HARBOR_CRANES",
      "SHIP_OAR_DRILL",
      "SHIP_KNARR",
      "SHIP_PINE_TAR",
      "SHIP_WOOL_SAILS",
      "SHIP_CARGO_HOLDS",
      "SHIP_DRAKKAR"
    ] as const) {
      state = applyCommand(
        state,
        { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId },
        twinFjords
      ).state;
    }

    const hirdDrakkar = state.warbands.find((w) => w.id === "clan-bjorn-hird")!;
    const scoutDrakkar = state.warbands.find((w) => w.id === "clan-bjorn-scout")!;
    expect(state.factions[0]!.unlockedShipClass).toBe("DRAKKAR");
    expect(hirdDrakkar.fleetMode).toBe("naval_ocean");
    expect(hirdDrakkar.maxMp).toBe(mpBeforeDrakkar);
    expect(scoutDrakkar.maxMp).toBe(scoutMpBeforeShips + 19);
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

    // Advance 30 peaceful turns -> Lumber Camp gains mastery XP & rank >= 3, increasing timber yield
    state = advanceTurns(state, 30, twinFjords);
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

  it("rejects duplicate tradition/science unlocks and insufficient renown or research", () => {
    const base = createInitialState(
      {
        seed: 50505,
        mapId: "twin-fjords",
        factions: [{ id: "clan-bjorn", name: "Clan Bjorn", isHuman: true }]
      },
      twinFjords
    );

    const lowCurrency: GameState = {
      ...base,
      factions: base.factions.map((f) => ({
        ...f,
        renown: TRADITION_SPECS.AXE_1.renownCost - 1,
        research: SCIENCE_SPECS.METAL_CHARCOAL.researchCost - 1
      }))
    };

    expect(() =>
      applyCommand(
        lowCurrency,
        { type: "UNLOCK_TRADITION", factionId: "clan-bjorn", nodeId: "AXE_1" },
        twinFjords
      )
    ).toThrow(/insufficient renown/i);

    expect(() =>
      applyCommand(
        lowCurrency,
        { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "METAL_CHARCOAL" },
        twinFjords
      )
    ).toThrow(/insufficient research/i);

    const rich: GameState = {
      ...base,
      factions: base.factions.map((f) => ({
        ...f,
        renown: 200,
        research: 200
      }))
    };

    let state = applyCommand(
      rich,
      { type: "UNLOCK_TRADITION", factionId: "clan-bjorn", nodeId: "AXE_1" },
      twinFjords
    ).state;
    expect(() =>
      applyCommand(
        state,
        { type: "UNLOCK_TRADITION", factionId: "clan-bjorn", nodeId: "AXE_1" },
        twinFjords
      )
    ).toThrow(/already unlocked/i);

    state = applyCommand(
      state,
      { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "METAL_CHARCOAL" },
      twinFjords
    ).state;
    expect(() =>
      applyCommand(
        state,
        { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "METAL_CHARCOAL" },
        twinFjords
      )
    ).toThrow(/already unlocked/i);
  });

  it("consumes silver upkeep & 100% MP during Field Drill, blocks MOVE_WARBAND, and halts with TRAINING_HALTED when silver < the monthly upkeep", () => {
    const base = createInitialState(
      {
        seed: 50506,
        mapId: "twin-fjords",
        factions: [{ id: "clan-bjorn", name: "Clan Bjorn", isHuman: true }]
      },
      twinFjords
    );

    const drilling = applyCommand(
      base,
      {
        type: "SET_WARBAND_DRILL",
        factionId: "clan-bjorn",
        warbandId: "clan-bjorn-scout",
        enabled: true
      },
      twinFjords
    ).state;

    // Blocks MOVE_WARBAND while Field Drill is active
    const scout = drilling.warbands.find((w) => w.id === "clan-bjorn-scout")!;
    const neighbor = hexNeighbors(scout.coord).find((c) => {
      const tile = twinFjords.getTile(c);
      return tile !== undefined && isLandPassable(tile);
    });
    expect(neighbor).toBeDefined();
    expect(() =>
      applyCommand(
        drilling,
        {
          type: "MOVE_WARBAND",
          factionId: "clan-bjorn",
          warbandId: "clan-bjorn-scout",
          path: [scout.coord, neighbor!]
        },
        twinFjords
      )
    ).toThrow(/Field Drill is active/i);

    // Normal turn with settlement: deducts exactly FIELD_DRILL_SILVER_UPKEEP after yield and sets remainingMp to 0
    const settlement = drilling.settlements.find((s) => s.factionId === "clan-bjorn")!;
    const yieldBefore = computeSettlementYield(settlement, drilling.season, null, drilling.factions[0]!);
    const silverBefore = drilling.factions[0]!.treasury.silver;
    const afterDrillTurn = applyTurnBatch(
      drilling,
      { turn: drilling.turn, commands: [] },
      twinFjords
    );
    expect(afterDrillTurn.state.factions[0]!.treasury.silver).toBe(
      silverBefore + seasonalShare(yieldBefore.silver, 0) - seasonalShare(FIELD_DRILL_SILVER_UPKEEP, 0)
    );
    const scoutAfterDrill = afterDrillTurn.state.warbands.find((w) => w.id === "clan-bjorn-scout")!;
    expect(scoutAfterDrill.remainingMp).toBe(0);
    expect(scoutAfterDrill.fieldDrill).toBe(true);

    // Low-silver faction (no settlement income so silver remains < 5): emits TRAINING_HALTED, clears fieldDrill, and decay resumes after grace turns
    const brokeState: GameState = {
      ...base,
      settlements: [],
      ownedSettlements: { "clan-bjorn": [] },
      factions: base.factions.map((f) => ({
        ...f,
        treasury: { ...f.treasury, silver: seasonalShare(FIELD_DRILL_SILVER_UPKEEP, 0) - 1 }
      })),
      warbands: base.warbands
        .filter((w) => w.id === "clan-bjorn-scout")
        .map((w) => ({
          ...w,
          fieldDrill: true,
          regiments: w.regiments.map((r) => ({
            ...r,
            xp: 300,
            peakRank: 3 as const,
            turnsSinceCombat: INACTIVITY_GRACE_TURNS
          }))
        }))
    };

    const halted = applyTurnBatch(brokeState, { turn: brokeState.turn, commands: [] }, twinFjords);
    expect(halted.events.some((e) => e.kind === "TRAINING_HALTED")).toBe(true);
    expect(halted.state.factions[0]!.treasury.silver).toBe(seasonalShare(FIELD_DRILL_SILVER_UPKEEP, 0) - 1);
    const haltedScout = halted.state.warbands.find((w) => w.id === "clan-bjorn-scout")!;
    expect(haltedScout.fieldDrill).toBe(false);
    // Because turnsSinceCombat crossed INACTIVITY_GRACE_TURNS on the halted turn, decay resumes immediately
    expect(haltedScout.regiments[0]!.xp).toBeLessThan(300);
    expect(halted.events.some((e) => e.kind === "XP_DECAY")).toBe(true);
  });

  it("resets turnsSinceCombat to 0 and updates peakRank after combat, preventing decay for another 8 turns", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));
    const base = createInitialState(
      {
        seed: 50507,
        mapId: "twin-fjords",
        factions: [
          { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
          { id: "clan-astrid", name: "Clan Astrid", isHuman: false }
        ]
      },
      twinFjords
    );

    const bjornHird = base.warbands.find((w) => w.id === "clan-bjorn-hird")!;
    const adjTile = hexNeighbors(bjornHird.coord).find((c) => {
      const tile = twinFjords.getTile(c);
      return tile !== undefined && isLandPassable(tile);
    });
    expect(adjTile).toBeDefined();

    // Seed attacker near Rank 4 threshold (445 XP, peakRank 3) and 7 turns since combat
    const preBattle: GameState = {
      ...base,
      warbands: base.warbands.map((w) => {
        if (w.id === "clan-bjorn-hird") {
          return {
            ...w,
            regiments: w.regiments.map((r) => ({
              ...r,
              xp: 445,
              peakRank: 3 as const,
              turnsSinceCombat: 7,
              gearTier: 2
            }))
          };
        }
        if (w.id === "clan-astrid-hird") {
          return {
            ...w,
            coord: adjTile!,
            regiments: [
              {
                ...w.regiments[0]!,
                count: 40,
                xp: 100,
                peakRank: 2 as const,
                turnsSinceCombat: 7
              }
            ]
          };
        }
        return w;
      })
    };

    const attacker = preBattle.warbands.find((w) => w.id === "clan-bjorn-hird")!;
    const defender = preBattle.warbands.find((w) => w.id === "clan-astrid-hird")!;
    const battleResult = sim.simulateLandBattle({
      seed: 9101,
      terrain: "FARMLAND",
      season: preBattle.season,
      attackerElevation: 1,
      defenderElevation: 1,
      riverCrossing: false,
      fortificationPct: 0,
      defenderRationPenaltyPct: 0,
      attackerDoctrine: "WEDGE_CHARGE",
      defenderDoctrine: "SHIELD_WALL",
      attackers: attacker.regiments.map((r) => ({
        id: r.id,
        kind: r.kind,
        count: r.count,
        maxCount: r.maxCount,
        xp: r.xp,
        gearTier: r.gearTier,
        order: "FLANK"
      })),
      defenders: defender.regiments.map((r) => ({
        id: r.id,
        kind: r.kind,
        count: r.count,
        maxCount: r.maxCount,
        xp: r.xp,
        gearTier: r.gearTier,
        order: "HOLD"
      }))
    });

    const postBattle = applyCommand(
      preBattle,
      {
        type: "APPLY_WARBAND_BATTLE",
        factionId: "clan-bjorn",
        attackerWarbandId: "clan-bjorn-hird",
        defenderWarbandId: "clan-astrid-hird",
        result: battleResult
      },
      twinFjords
    ).state;

    const postHird = postBattle.warbands.find((w) => w.id === "clan-bjorn-hird")!;
    const postReg = postHird.regiments[0]!;
    expect(postReg.turnsSinceCombat).toBe(0);
    expect(postReg.xp).toBeGreaterThan(445);
    expect(postReg.peakRank).toBe(getRegimentRank(postReg.xp));
    expect(postReg.peakRank).toBeGreaterThanOrEqual(4);

    // No decay for another full INACTIVITY_GRACE_TURNS (8) turns
    const afterGrace = advanceTurns(postBattle, INACTIVITY_GRACE_TURNS, twinFjords);
    const afterGraceReg = afterGrace.warbands.find((w) => w.id === "clan-bjorn-hird")!.regiments[0]!;
    expect(afterGraceReg.xp).toBe(postReg.xp);
    expect(afterGraceReg.turnsSinceCombat).toBe(INACTIVITY_GRACE_TURNS);

    // Turn 9 post-combat decays XP
    const afterDecay = advanceTurns(afterGrace, 1, twinFjords);
    const afterDecayReg = afterDecay.warbands.find((w) => w.id === "clan-bjorn-hird")!.regiments[0]!;
    expect(afterDecayReg.xp).toBeLessThan(postReg.xp);
  });

  it("decays workshop mastery after 4 idle turns under siege and accelerates gain by +50% with HEARTH_2", () => {
    const base = createInitialState(
      {
        seed: 50508,
        mapId: "twin-fjords",
        factions: [
          { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
          { id: "clan-astrid", name: "Clan Astrid", isHuman: false }
        ]
      },
      twinFjords
    );

    const bjornHold = base.settlements.find((s) => s.factionId === "clan-bjorn")!;
    const siegeCoord = hexNeighbors(bjornHold.coord).find((c) => {
      const tile = twinFjords.getTile(c);
      return tile !== undefined && isLandPassable(tile);
    });
    expect(siegeCoord).toBeDefined();

    // 1. Besieged settlement workshop idle decay (> WORKSHOP_IDLE_GRACE_TURNS)
    let besieged = applyCommand(
      {
        ...base,
        settlements: base.settlements.map((s) =>
          s.id === bjornHold.id
            ? {
                ...s,
                food: 2000,
                buildings: [{ kind: "LUMBER_CAMP", tier: 1, masteryXp: 200, idleTurns: 0 }]
              }
            : s
        ),
        warbands: base.warbands.map((w) =>
          w.id === "clan-astrid-hird" ? { ...w, coord: siegeCoord! } : w
        )
      },
      {
        type: "START_SIEGE",
        factionId: "clan-astrid",
        warbandId: "clan-astrid-hird",
        settlementId: bjornHold.id
      },
      twinFjords
    ).state;

    besieged = advanceTurns(besieged, WORKSHOP_IDLE_GRACE_TURNS, twinFjords);
    const campAtGrace = besieged.settlements
      .find((s) => s.id === bjornHold.id)!
      .buildings.find((b) => b.kind === "LUMBER_CAMP")!;
    expect(campAtGrace.masteryXp).toBe(200);
    expect(campAtGrace.idleTurns).toBe(WORKSHOP_IDLE_GRACE_TURNS);

    besieged = advanceTurns(besieged, 1, twinFjords);
    const campAfterDecay = besieged.settlements
      .find((s) => s.id === bjornHold.id)!
      .buildings.find((b) => b.kind === "LUMBER_CAMP")!;
    expect(campAfterDecay.masteryXp).toBe(200 - seasonalShare(WORKSHOP_IDLE_DECAY, 0));
    expect(campAfterDecay.idleTurns).toBe(WORKSHOP_IDLE_GRACE_TURNS + 1);

    // 2. HEARTH_2 (Master Guilds) accelerates mastery XP gain by +50%
    const peacefulBase: GameState = {
      ...base,
      factions: base.factions.map((f) =>
        f.id === "clan-bjorn" ? { ...f, renown: 200 } : f
      ),
      settlements: base.settlements.map((s) =>
        s.id === bjornHold.id
          ? {
              ...s,
              buildings: [{ kind: "LUMBER_CAMP", tier: 1, masteryXp: 0, idleTurns: 0 }]
            }
          : s
      )
    };

    const withoutGuilds = advanceTurns(peacefulBase, 3, twinFjords);
    const xpWithout = withoutGuilds.settlements
      .find((s) => s.id === bjornHold.id)!
      .buildings.find((b) => b.kind === "LUMBER_CAMP")!.masteryXp;
    expect(xpWithout).toBe(WORKSHOP_BASE_MASTERY_GAIN);

    let withGuildsState = applyCommand(
      peacefulBase,
      { type: "UNLOCK_TRADITION", factionId: "clan-bjorn", nodeId: "HEARTH_1" },
      twinFjords
    ).state;
    withGuildsState = applyCommand(
      withGuildsState,
      { type: "UNLOCK_TRADITION", factionId: "clan-bjorn", nodeId: "HEARTH_SALT_CURING" },
      twinFjords
    ).state;
    withGuildsState = applyCommand(
      withGuildsState,
      { type: "UNLOCK_TRADITION", factionId: "clan-bjorn", nodeId: "HEARTH_APPRENTICE_BENCH" },
      twinFjords
    ).state;
    withGuildsState = applyCommand(
      withGuildsState,
      { type: "UNLOCK_TRADITION", factionId: "clan-bjorn", nodeId: "HEARTH_2" },
      twinFjords
    ).state;
    const withGuildsAfter = advanceTurns(withGuildsState, 3, twinFjords);
    const xpWith = withGuildsAfter.settlements
      .find((s) => s.id === bjornHold.id)!
      .buildings.find((b) => b.kind === "LUMBER_CAMP")!.masteryXp;
    // HEARTH_APPRENTICE_BENCH (+20%) + HEARTH_2 (+50%) => 170% mastery XP gain
    expect(xpWith).toBe(Math.floor((WORKSHOP_BASE_MASTERY_GAIN * 170) / 100));
  });

  it("rejects tampered saves with invalid M5 progression, regiment, or workshop mastery fields", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));
    const base = createInitialState(
      {
        seed: 50509,
        mapId: "twin-fjords",
        factions: [{ id: "clan-bjorn", name: "Clan Bjorn", isHuman: true }]
      },
      twinFjords
    );

    const valid: GameState = {
      ...base,
      settlements: base.settlements.map((s) => ({
        ...s,
        buildings: [{ kind: "LUMBER_CAMP", tier: 1, masteryXp: 50, idleTurns: 0 }]
      }))
    };

    // Baseline valid state passes decodeSaveFile
    expect(decodeSaveFile(sim, sealCustomState(sim, valid)).state.turn).toBe(valid.turn);

    const tamperedCases: Array<{ label: string; mutate: (s: GameState) => GameState }> = [
      {
        label: "unlockedTraditions missing prerequisite AXE_1",
        mutate: (s) => ({
          ...s,
          factions: s.factions.map((f) => ({ ...f, unlockedTraditions: ["AXE_2"] }))
        })
      },
      {
        label: "unlockedSciences mismatched unlockedGearTier (too low)",
        mutate: (s) => ({
          ...s,
          factions: s.factions.map((f) => ({
            ...f,
            unlockedSciences: ["METAL_BOG_IRON"],
            unlockedGearTier: 0
          }))
        })
      },
      {
        label: "unlockedSciences mismatched unlockedGearTier (too high)",
        mutate: (s) => ({
          ...s,
          factions: s.factions.map((f) => ({
            ...f,
            unlockedSciences: [],
            unlockedGearTier: 2
          }))
        })
      },
      {
        label: "unlockedSciences mismatched unlockedShipClass (missing)",
        mutate: (s) => ({
          ...s,
          factions: s.factions.map((f) => ({
            ...f,
            unlockedSciences: ["SHIP_KARVE"],
            unlockedShipClass: "COASTAL"
          }))
        })
      },
      {
        label: "unlockedSciences mismatched unlockedShipClass (spoofed DRAKKAR)",
        mutate: (s) => ({
          ...s,
          factions: s.factions.map((f) => ({
            ...f,
            unlockedSciences: [],
            unlockedShipClass: "DRAKKAR"
          }))
        })
      },
      {
        label: "regiment.gearTier > 3",
        mutate: (s) => ({
          ...s,
          warbands: s.warbands.map((w, i) =>
            i === 0
              ? { ...w, regiments: w.regiments.map((r, j) => (j === 0 ? { ...r, gearTier: 4 } : r)) }
              : w
          )
        })
      },
      {
        label: "regiment.peakRank > 5",
        mutate: (s) => ({
          ...s,
          warbands: s.warbands.map((w, i) =>
            i === 0
              ? {
                  ...w,
                  regiments: w.regiments.map((r, j) =>
                    j === 0 ? { ...r, peakRank: 6 as 5 } : r
                  )
                }
              : w
          )
        })
      },
      {
        label: "regiment.turnsSinceCombat < 0",
        mutate: (s) => ({
          ...s,
          warbands: s.warbands.map((w, i) =>
            i === 0
              ? {
                  ...w,
                  regiments: w.regiments.map((r, j) =>
                    j === 0 ? { ...r, turnsSinceCombat: -1 } : r
                  )
                }
              : w
          )
        })
      },
      {
        label: "building.masteryXp > MAX_WORKSHOP_MASTERY_XP",
        mutate: (s) => ({
          ...s,
          settlements: s.settlements.map((st, i) =>
            i === 0
              ? {
                  ...st,
                  buildings: st.buildings.map((b, j) =>
                    j === 0 ? { ...b, masteryXp: MAX_WORKSHOP_MASTERY_XP + 1 } : b
                  )
                }
              : st
          )
        })
      },
      {
        label: "building.idleTurns < 0",
        mutate: (s) => ({
          ...s,
          settlements: s.settlements.map((st, i) =>
            i === 0
              ? {
                  ...st,
                  buildings: st.buildings.map((b, j) =>
                    j === 0 ? { ...b, idleTurns: -1 } : b
                  )
                }
              : st
          )
        })
      }
    ];

    for (const tc of tamperedCases) {
      const sealed = sealCustomState(sim, tc.mutate(valid));
      expect(() => decodeSaveFile(sim, sealed), tc.label).toThrow(/unsupported game state schema/i);
    }
  });

  it("produces identical stateHash across two 15-turn runs with unlocks, field drill, and workshop mastery", () => {
    const runScenario = (): string[] => {
      const base = createInitialState(
        {
          seed: 50510,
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
        factions: base.factions.map((f) => ({
          ...f,
          renown: 200,
          research: 200
        })),
        settlements: base.settlements.map((s) =>
          s.factionId === "clan-bjorn"
            ? {
                ...s,
                buildings: [
                  { kind: "LUMBER_CAMP", tier: 1, masteryXp: 0, idleTurns: 0 },
                  { kind: "FARMSTEAD", tier: 1, masteryXp: 0, idleTurns: 0 }
                ]
              }
            : s
        )
      };

      const hashes: string[] = [];
      for (let t = 0; t < 15; t++) {
        const commands = [];
        if (t === 0) {
          commands.push(
            { type: "UNLOCK_TRADITION" as const, factionId: "clan-bjorn", nodeId: "AXE_1" as const },
            { type: "UNLOCK_SCIENCE" as const, factionId: "clan-bjorn", nodeId: "METAL_CHARCOAL" as const },
            {
              type: "SET_WARBAND_DRILL" as const,
              factionId: "clan-bjorn",
              warbandId: "clan-bjorn-scout",
              enabled: true
            }
          );
        } else if (t === 3) {
          commands.push(
            { type: "UNLOCK_TRADITION" as const, factionId: "clan-bjorn", nodeId: "HEARTH_1" as const },
            { type: "UNLOCK_SCIENCE" as const, factionId: "clan-bjorn", nodeId: "METAL_BOG_IRON" as const },
            { type: "UNLOCK_SCIENCE" as const, factionId: "clan-bjorn", nodeId: "SHIP_CLINKER" as const }
          );
        } else if (t === 5) {
          commands.push(
            { type: "UNLOCK_TRADITION" as const, factionId: "clan-bjorn", nodeId: "HEARTH_SALT_CURING" as const },
            { type: "UNLOCK_TRADITION" as const, factionId: "clan-bjorn", nodeId: "HEARTH_APPRENTICE_BENCH" as const },
            { type: "UNLOCK_TRADITION" as const, factionId: "clan-bjorn", nodeId: "HEARTH_2" as const },
            { type: "UNLOCK_SCIENCE" as const, factionId: "clan-bjorn", nodeId: "SHIP_KARVE" as const }
          );
        } else if (t === 8) {
          commands.push({
            type: "SET_WARBAND_DRILL" as const,
            factionId: "clan-bjorn",
            warbandId: "clan-bjorn-scout",
            enabled: false
          });
        }
        const res = applyTurnBatch(state, { turn: state.turn, commands }, twinFjords);
        state = res.state;
        hashes.push(res.stateHash);
      }
      return hashes;
    };

    const runA = runScenario();
    const runB = runScenario();
    expect(runA).toHaveLength(15);
    expect(runB).toEqual(runA);
  });

  it("MAJOR #1 & #2: awards capture renown (+10 / +25 with SEA_3) and combat/pillage renown (+8/+10 win, +4/+5 draw, +5/+6 pillage with AXE_3)", () => {
    const base = createInitialState(
      {
        seed: 50511,
        mapId: "twin-fjords",
        factions: [
          { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
          { id: "clan-astrid", name: "Clan Astrid", isHuman: false }
        ]
      },
      twinFjords
    );

    const astridHold = base.settlements.find((s) => s.factionId === "clan-astrid")!;
    const adjLand = hexNeighbors(astridHold.coord).find((c) => {
      const t = twinFjords.getTile(c);
      return t !== undefined && isLandPassable(t);
    })!;

    // 1. Storm capture: base (+8 combat + 10 capture = +18), SEA_3 (+8 + 25 = +33), AXE_3 + SEA_3 (+10 + 25 = +35)
    const setupStorm = (traditions: FactionState["unlockedTraditions"]) => {
      const seeded: GameState = {
        ...base,
        factions: base.factions.map((f) =>
          f.id === "clan-bjorn" ? { ...f, renown: 100, unlockedTraditions: traditions } : { ...f, renown: 50 }
        ),
        warbands: base.warbands
          .filter((w) => w.id !== "clan-astrid-hird")
          .map((w) => (w.id === "clan-bjorn-hird" ? { ...w, coord: adjLand } : w))
      };
      const sieging = applyCommand(
        seeded,
        {
          type: "START_SIEGE",
          factionId: "clan-bjorn",
          warbandId: "clan-bjorn-hird",
          settlementId: astridHold.id
        },
        twinFjords
      ).state;
      const siege = sieging.sieges[0]!;
      const assaultIn = buildSiegeAssaultInput(sieging, siege, twinFjords, "WEDGE_CHARGE", "SHIELD_WALL");
      const result = {
        winner: "ATTACKER" as const,
        ticks: 3,
        attackerCasualties: 10,
        defenderCasualties: assaultIn.defenders.reduce((s, d) => s + d.count, 0),
        skippedOpeningVolley: false,
        attackers: assaultIn.attackers.map((a) => ({
          id: a.id,
          remainingCount: a.count - 3,
          kills: 10,
          xpGained: 20,
          routed: false,
          remainingStaminaBp: 7000,
          remainingMoraleBp: 8000
        })),
        defenders: assaultIn.defenders.map((d) => ({
          id: d.id,
          remainingCount: 0,
          kills: 3,
          xpGained: 5,
          routed: true,
          remainingStaminaBp: 0,
          remainingMoraleBp: 0
        })),
        frames: []
      };
      return applyCommand(
        sieging,
        {
          type: "RESOLVE_SIEGE_ASSAULT",
          factionId: "clan-bjorn",
          siegeId: siege.id,
          result
        },
        twinFjords
      ).state;
    };

    expect(setupStorm([]).factions.find((f) => f.id === "clan-bjorn")!.renown).toBe(118);
    expect(setupStorm(["SEA_1", "SEA_2", "SEA_3"]).factions.find((f) => f.id === "clan-bjorn")!.renown).toBe(133);
    expect(
      setupStorm([
        "SEA_1",
        "SEA_2",
        "SEA_3",
        "AXE_1",
        "AXE_SKALD_BOASTS",
        "AXE_2",
        "AXE_3"
      ]).factions.find((f) => f.id === "clan-bjorn")!.renown
    ).toBe(135);

    // 2. Starvation surrender in resolveSiegesForTurn awards +10 base vs +25 with SEA_3
    const setupStarve = (traditions: FactionState["unlockedTraditions"]) => {
      const seeded: GameState = {
        ...base,
        factions: base.factions.map((f) =>
          f.id === "clan-bjorn" ? { ...f, renown: 100, unlockedTraditions: traditions } : f
        ),
        settlements: base.settlements.map((s) =>
          s.id === astridHold.id ? { ...s, food: 0, cohesion: 0 } : s
        ),
        warbands: base.warbands.map((w) => (w.id === "clan-bjorn-hird" ? { ...w, coord: adjLand } : w))
      };
      const sieging = applyCommand(
        seeded,
        {
          type: "START_SIEGE",
          factionId: "clan-bjorn",
          warbandId: "clan-bjorn-hird",
          settlementId: astridHold.id
        },
        twinFjords
      ).state;
      return applyTurnBatch(sieging, { turn: sieging.turn, commands: [] }, twinFjords).state;
    };

    expect(setupStarve([]).factions.find((f) => f.id === "clan-bjorn")!.renown).toBe(110);
    expect(setupStarve(["SEA_1", "SEA_2", "SEA_3"]).factions.find((f) => f.id === "clan-bjorn")!.renown).toBe(125);

    // 3. Field battle renown: winner +8 (+10 with AXE_3), draw +4 (+5 with AXE_3) to both
    const bjornHird = base.warbands.find((w) => w.id === "clan-bjorn-hird")!;
    const adjBattleTile = hexNeighbors(bjornHird.coord).find((c) => {
      const t = twinFjords.getTile(c);
      return t !== undefined && isLandPassable(t);
    })!;
    const fieldSetup = (bjornTrad: FactionState["unlockedTraditions"], astridTrad: FactionState["unlockedTraditions"]): GameState => ({
      ...base,
      factions: base.factions.map((f) =>
        f.id === "clan-bjorn"
          ? { ...f, renown: 100, unlockedTraditions: bjornTrad }
          : { ...f, renown: 100, unlockedTraditions: astridTrad }
      ),
      warbands: base.warbands.map((w) => (w.id === "clan-astrid-hird" ? { ...w, coord: adjBattleTile } : w))
    });

    const runField = (stateIn: GameState, winner: "ATTACKER" | "DEFENDER" | "DRAW") => {
      const atk = stateIn.warbands.find((w) => w.id === "clan-bjorn-hird")!;
      const def = stateIn.warbands.find((w) => w.id === "clan-astrid-hird")!;
      return applyCommand(
        stateIn,
        {
          type: "APPLY_WARBAND_BATTLE",
          factionId: "clan-bjorn",
          attackerWarbandId: atk.id,
          defenderWarbandId: def.id,
          result: {
            winner,
            ticks: 2,
            attackerCasualties: 5,
            defenderCasualties: 5,
            skippedOpeningVolley: false,
            attackers: atk.regiments.map((r) => ({
              id: r.id,
              remainingCount: r.count - 1,
              kills: 1,
              xpGained: 15,
              routed: false,
              remainingStaminaBp: 8000,
              remainingMoraleBp: 8000
            })),
            defenders: def.regiments.map((r) => ({
              id: r.id,
              remainingCount: r.count - 1,
              kills: 1,
              xpGained: 15,
              routed: false,
              remainingStaminaBp: 8000,
              remainingMoraleBp: 8000
            })),
            frames: []
          }
        },
        twinFjords
      ).state;
    };

    const atkWinBase = runField(fieldSetup([], []), "ATTACKER");
    expect(atkWinBase.factions.find((f) => f.id === "clan-bjorn")!.renown).toBe(108);
    expect(atkWinBase.factions.find((f) => f.id === "clan-astrid")!.renown).toBe(100);

    const atkWinAxe3 = runField(
      fieldSetup(["AXE_1", "AXE_SKALD_BOASTS", "AXE_2", "AXE_3"], []),
      "ATTACKER"
    );
    expect(atkWinAxe3.factions.find((f) => f.id === "clan-bjorn")!.renown).toBe(110);

    const drawMixed = runField(
      fieldSetup(["AXE_1", "AXE_SKALD_BOASTS", "AXE_2", "AXE_3"], []),
      "DRAW"
    );
    expect(drawMixed.factions.find((f) => f.id === "clan-bjorn")!.renown).toBe(105);
    expect(drawMixed.factions.find((f) => f.id === "clan-astrid")!.renown).toBe(104);

    // 4. Pillage renown: +5 base, +6 with AXE_3
    const pillageBase = applyCommand(
      {
        ...base,
        factions: base.factions.map((f) =>
          f.id === "clan-bjorn" ? { ...f, renown: 100 } : f
        ),
        warbands: base.warbands.map((w) => (w.id === "clan-bjorn-hird" ? { ...w, coord: adjLand } : w))
      },
      {
        type: "PILLAGE_SETTLEMENT",
        factionId: "clan-bjorn",
        warbandId: "clan-bjorn-hird",
        settlementId: astridHold.id
      },
      twinFjords
    ).state;
    expect(pillageBase.factions.find((f) => f.id === "clan-bjorn")!.renown).toBe(105);

    const pillageAxe3 = applyCommand(
      {
        ...base,
        factions: base.factions.map((f) =>
          f.id === "clan-bjorn" ? { ...f, renown: 100, unlockedTraditions: ["AXE_1", "AXE_2", "AXE_3"] } : f
        ),
        warbands: base.warbands.map((w) => (w.id === "clan-bjorn-hird" ? { ...w, coord: adjLand } : w))
      },
      {
        type: "PILLAGE_SETTLEMENT",
        factionId: "clan-bjorn",
        warbandId: "clan-bjorn-hird",
        settlementId: astridHold.id
      },
      twinFjords
    ).state;
    expect(pillageAxe3.factions.find((f) => f.id === "clan-bjorn")!.renown).toBe(106);
  });

  it("MAJOR #3: applies naval MP bonuses strictly to embarked warbands and clamps MP on coastal embark/disembark", () => {
    const base = createInitialState(
      {
        seed: 50512,
        mapId: "twin-fjords",
        factions: [{ id: "clan-bjorn", name: "Clan Bjorn", isHuman: true }]
      },
      twinFjords
    );

    const navalFaction: FactionState = {
      ...base.factions[0]!,
      unlockedTraditions: ["SEA_1", "SEA_2", "SEA_3"],
      unlockedSciences: ["SHIP_KARVE", "SHIP_KNARR", "SHIP_DRAKKAR", "AGRI_IRON_PLOW", "AGRI_SUNSTONE"],
      unlockedShipClass: "DRAKKAR"
    };

    expect(computeFactionNavalMpBonus(navalFaction)).toBe(35); // SEA 2+5+8 + KARVE 3 + DRAKKAR 7 + SUNSTONE 10
    expect(computeFactionWarbandMpBonus(navalFaction, false)).toBe(0);
    expect(computeFactionWarbandMpBonus(navalFaction, true)).toBe(35);

    // Find an adjacent land <-> coast pair
    let landTile = twinFjords.tiles[0]!;
    let coastTile = twinFjords.tiles[0]!;
    for (const tile of twinFjords.tiles) {
      if (!isLandPassable(tile)) continue;
      const adjCoast = hexNeighbors(tile).find((c) => twinFjords.getTile(c)?.terrain === "COAST");
      if (adjCoast) {
        landTile = tile;
        coastTile = twinFjords.getTile(adjCoast)!;
        break;
      }
    }

    // Embarking from land to coast raises maxMp by +40 but does NOT grant free remainingMp
    const onLand: GameState = {
      ...base,
      factions: [navalFaction],
      warbands: base.warbands.map((w) =>
        w.id === "clan-bjorn-scout"
          ? { ...w, coord: { q: landTile.q, r: landTile.r }, embarked: false, maxMp: 60, remainingMp: 60, fleetMode: "naval_ocean" }
          : w
      )
    };
    const embarkedState = applyCommand(
      onLand,
      {
        type: "MOVE_WARBAND",
        factionId: "clan-bjorn",
        warbandId: "clan-bjorn-scout",
        path: [
          { q: landTile.q, r: landTile.r },
          { q: coastTile.q, r: coastTile.r }
        ]
      },
      twinFjords
    ).state;
    const embarkedScout = embarkedState.warbands.find((w) => w.id === "clan-bjorn-scout")!;
    expect(embarkedScout.embarked).toBe(true);
    expect(embarkedScout.maxMp).toBe(95); // 60 base + 35 naval bonus
    expect(embarkedScout.remainingMp).toBeLessThan(60); // no free MP on embark

    // After turn end while embarked, scout replenishes full naval maxMp (95 + seasonal)
    const nextTurnEmbarked = applyTurnBatch(
      embarkedState,
      { turn: embarkedState.turn, commands: [] },
      twinFjords
    ).state;
    const embarkedNextScout = nextTurnEmbarked.warbands.find((w) => w.id === "clan-bjorn-scout")!;
    const landHirdNext = nextTurnEmbarked.warbands.find((w) => w.id === "clan-bjorn-hird")!;
    expect(embarkedNextScout.maxMp).toBe(95);
    expect(embarkedNextScout.remainingMp).toBe(
      computeSeasonalWarbandMaxMp(embarkedNextScout, nextTurnEmbarked.season)
    );
    expect(landHirdNext.maxMp).toBe(40); // land unit never inflated

    // Disembarking back to land drops maxMp back to 60 and clamps remainingMp <= 60
    const disembarked = applyCommand(
      nextTurnEmbarked,
      {
        type: "MOVE_WARBAND",
        factionId: "clan-bjorn",
        warbandId: "clan-bjorn-scout",
        path: [
          { q: coastTile.q, r: coastTile.r },
          { q: landTile.q, r: landTile.r }
        ]
      },
      twinFjords
    ).state;
    const disembarkedScout = disembarked.warbands.find((w) => w.id === "clan-bjorn-scout")!;
    expect(disembarkedScout.embarked).toBe(false);
    expect(disembarkedScout.maxMp).toBe(60);
    expect(disembarkedScout.remainingMp).toBeLessThanOrEqual(60);
  });

  it("MAJOR #4: excludes TRAINING_YARD from workshops and never scales negative building upkeep by mastery", () => {
    expect(isWorkshopBuilding("TRAINING_YARD")).toBe(false);
    expect(WORKSHOP_BUILDING_KINDS).not.toContain("TRAINING_YARD");

    const base = createInitialState(
      {
        seed: 50513,
        mapId: "twin-fjords",
        factions: [{ id: "clan-bjorn", name: "Clan Bjorn", isHuman: true }]
      },
      twinFjords
    );
    const hold = base.settlements[0]!;
    const withYard: GameState = {
      ...base,
      settlements: [
        {
          ...hold,
          buildings: [{ kind: "TRAINING_YARD", tier: 2, masteryXp: 0, idleTurns: 0 }]
        }
      ]
    };

    const after5 = advanceTurns(withYard, 5, twinFjords);
    const yard = after5.settlements[0]!.buildings.find((b) => b.kind === "TRAINING_YARD")!;
    expect(yard.masteryXp).toBe(0);
    expect(yard.idleTurns).toBe(0);

    // Negative silver upkeep (-12) must remain exact and never become -15 even if masteryXp were forced
    const y0 = computeSettlementYield(
      { ...hold, buildings: [{ kind: "TRAINING_YARD", tier: 2, masteryXp: 0, idleTurns: 0 }] },
      "Spring"
    );
    const yMax = computeSettlementYield(
      { ...hold, buildings: [{ kind: "TRAINING_YARD", tier: 2, masteryXp: 400, idleTurns: 0 }] },
      "Spring"
    );
    expect(yMax.silver).toBe(y0.silver);
  });

  it("MAJOR #5 & #6: enforces 1-for-1 Field Drill MP, toggle restoration, embarked/siege/action guards", () => {
    const base = createInitialState(
      {
        seed: 50514,
        mapId: "twin-fjords",
        factions: [
          { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
          { id: "clan-astrid", name: "Clan Astrid", isHuman: false }
        ]
      },
      twinFjords
    );

    const scout = base.warbands.find((w) => w.id === "clan-bjorn-scout")!;
    const seasonalFull = computeSeasonalWarbandMaxMp(scout, base.season);

    // 1. Enabling drill consumes MP immediately (remainingMp -> 0) and rejects duplicate enable
    const drilling = applyCommand(
      base,
      { type: "SET_WARBAND_DRILL", factionId: "clan-bjorn", warbandId: scout.id, enabled: true },
      twinFjords
    ).state;
    expect(drilling.warbands.find((w) => w.id === scout.id)!.remainingMp).toBe(0);
    expect(() =>
      applyCommand(
        drilling,
        { type: "SET_WARBAND_DRILL", factionId: "clan-bjorn", warbandId: scout.id, enabled: true },
        twinFjords
      )
    ).toThrow(/already/i);

    // 2. Disabling drill on same turn restores full seasonal MP; disabling when not drilling does NOT refill spent MP
    const disabledSameTurn = applyCommand(
      drilling,
      { type: "SET_WARBAND_DRILL", factionId: "clan-bjorn", warbandId: scout.id, enabled: false },
      twinFjords
    ).state;
    expect(disabledSameTurn.warbands.find((w) => w.id === scout.id)!.remainingMp).toBe(seasonalFull);

    const spentState: GameState = {
      ...base,
      warbands: base.warbands.map((w) => (w.id === scout.id ? { ...w, remainingMp: 10 } : w))
    };
    expect(() =>
      applyCommand(
        spentState,
        { type: "SET_WARBAND_DRILL", factionId: "clan-bjorn", warbandId: scout.id, enabled: true },
        twinFjords
      )
    ).toThrow(/full movement points/i);

    expect(() =>
      applyCommand(
        spentState,
        { type: "SET_WARBAND_DRILL", factionId: "clan-bjorn", warbandId: scout.id, enabled: false },
        twinFjords
      )
    ).toThrow(/Field Drill is already disabled/i);

    // 3. 1-for-1 across turn end: Turn 1 drill -> Turn 2 starts with fieldDrill=true, remainingMp=0 -> disable restores full Turn 2 MP!
    const turn2Drilling = applyTurnBatch(drilling, { turn: drilling.turn, commands: [] }, twinFjords).state;
    const t2Scout = turn2Drilling.warbands.find((w) => w.id === scout.id)!;
    expect(t2Scout.fieldDrill).toBe(true);
    expect(t2Scout.remainingMp).toBe(0);
    expect(t2Scout.regiments[0]!.xp).toBeGreaterThan(0);

    const turn2Released = applyCommand(
      turn2Drilling,
      { type: "SET_WARBAND_DRILL", factionId: "clan-bjorn", warbandId: scout.id, enabled: false },
      twinFjords
    ).state;
    const t2ReleasedScout = turn2Released.warbands.find((w) => w.id === scout.id)!;
    expect(t2ReleasedScout.fieldDrill).toBe(false);
    expect(t2ReleasedScout.remainingMp).toBe(
      computeSeasonalWarbandMaxMp(t2ReleasedScout, turn2Released.season)
    );

    // 4. Reject embarked warbands from Field Drill
    const coastTile = twinFjords.tiles.find((t) => t.terrain === "COAST")!;
    const embarkedState: GameState = {
      ...base,
      warbands: base.warbands.map((w) =>
        w.id === scout.id ? { ...w, coord: { q: coastTile.q, r: coastTile.r }, embarked: true } : w
      )
    };
    expect(() =>
      applyCommand(
        embarkedState,
        { type: "SET_WARBAND_DRILL", factionId: "clan-bjorn", warbandId: scout.id, enabled: true },
        twinFjords
      )
    ).toThrow(/Embarked warbands cannot perform Field Drill/i);

    // 5. Reject besieging warbands from Field Drill AND reject PILLAGE/BATTLE/START_SIEGE/RESOLVE_SIEGE_ASSAULT while drilling
    const astridHold = base.settlements.find((s) => s.factionId === "clan-astrid")!;
    const adjLand = hexNeighbors(astridHold.coord).find((c) => {
      const t = twinFjords.getTile(c);
      return t !== undefined && isLandPassable(t);
    })!;
    const nearAstrid: GameState = {
      ...base,
      warbands: base.warbands.map((w) =>
        w.id === "clan-bjorn-hird" ? { ...w, coord: adjLand } : w
      )
    };
    const besieging = applyCommand(
      nearAstrid,
      {
        type: "START_SIEGE",
        factionId: "clan-bjorn",
        warbandId: "clan-bjorn-hird",
        settlementId: astridHold.id
      },
      twinFjords
    ).state;
    expect(() =>
      applyCommand(
        besieging,
        { type: "SET_WARBAND_DRILL", factionId: "clan-bjorn", warbandId: "clan-bjorn-hird", enabled: true },
        twinFjords
      )
    ).toThrow(/Besieging warbands cannot perform Field Drill/i);

    const drillingNearAstrid = applyCommand(
      nearAstrid,
      { type: "SET_WARBAND_DRILL", factionId: "clan-bjorn", warbandId: "clan-bjorn-hird", enabled: true },
      twinFjords
    ).state;
    // Give artificial remainingMp > 0 to confirm explicit fieldDrill guard triggers before MP guard
    const drillingWithMp: GameState = {
      ...drillingNearAstrid,
      warbands: drillingNearAstrid.warbands.map((w) =>
        w.id === "clan-bjorn-hird" ? { ...w, remainingMp: 40 } : w
      )
    };
    expect(() =>
      applyCommand(
        drillingWithMp,
        {
          type: "PILLAGE_SETTLEMENT",
          factionId: "clan-bjorn",
          warbandId: "clan-bjorn-hird",
          settlementId: astridHold.id
        },
        twinFjords
      )
    ).toThrow(/Field Drill/i);
    expect(() =>
      applyCommand(
        drillingWithMp,
        {
          type: "START_SIEGE",
          factionId: "clan-bjorn",
          warbandId: "clan-bjorn-hird",
          settlementId: astridHold.id
        },
        twinFjords
      )
    ).toThrow(/Field Drill/i);

    const astridHird = drillingWithMp.warbands.find((w) => w.id === "clan-astrid-hird")!;
    const bjornDrillingHird = drillingWithMp.warbands.find((w) => w.id === "clan-bjorn-hird")!;
    expect(() =>
      applyCommand(
        drillingWithMp,
        {
          type: "APPLY_WARBAND_BATTLE",
          factionId: "clan-bjorn",
          attackerWarbandId: bjornDrillingHird.id,
          defenderWarbandId: astridHird.id,
          result: {
            winner: "ATTACKER",
            ticks: 1,
            attackerCasualties: 0,
            defenderCasualties: 0,
            skippedOpeningVolley: false,
            attackers: bjornDrillingHird.regiments.map((r) => ({
              id: r.id,
              remainingCount: r.count,
              kills: 0,
              xpGained: 0,
              routed: false,
              remainingStaminaBp: 10000,
              remainingMoraleBp: 10000
            })),
            defenders: astridHird.regiments.map((r) => ({
              id: r.id,
              remainingCount: r.count,
              kills: 0,
              xpGained: 0,
              routed: false,
              remainingStaminaBp: 10000,
              remainingMoraleBp: 10000
            })),
            frames: []
          }
        },
        twinFjords
      )
    ).toThrow(/Field Drill/i);

    const forgedBesiegingDrill: GameState = {
      ...besieging,
      warbands: besieging.warbands.map((w) =>
        w.id === "clan-bjorn-hird" ? { ...w, fieldDrill: true, remainingMp: 40 } : w
      )
    };
    expect(() =>
      applyCommand(
        forgedBesiegingDrill,
        {
          type: "RESOLVE_SIEGE_ASSAULT",
          factionId: "clan-bjorn",
          siegeId: forgedBesiegingDrill.sieges[0]!.id,
          result: {
            winner: "ATTACKER",
            ticks: 1,
            attackerCasualties: 0,
            defenderCasualties: 0,
            skippedOpeningVolley: false,
            attackers: [],
            defenders: [],
            frames: []
          }
        },
        twinFjords
      )
    ).toThrow(/Field Drill/i);

    // 6. Embarked/besieging warbands with forced fieldDrill=true have fieldDrill cleared and gain 0 XP on turn end
    const forcedTurnEnd = applyTurnBatch(
      forgedBesiegingDrill,
      { turn: forgedBesiegingDrill.turn, commands: [] },
      twinFjords
    ).state;
    const hirdAfterForced = forcedTurnEnd.warbands.find((w) => w.id === "clan-bjorn-hird")!;
    expect(hirdAfterForced.fieldDrill).toBe(false);
    expect(hirdAfterForced.regiments[0]!.xp).toBe(0);
  });

  it("MAJOR #7: enforces PILLAGE_SETTLEMENT 6-turn cooldown, active-siege exclusion, victim treasury deduction, and 0 loot on broke holds", () => {
    const base = createInitialState(
      {
        seed: 50515,
        mapId: "twin-fjords",
        factions: [
          { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
          { id: "clan-astrid", name: "Clan Astrid", isHuman: false }
        ]
      },
      twinFjords
    );

    const astridHold = base.settlements.find((s) => s.factionId === "clan-astrid")!;
    const adjLand = hexNeighbors(astridHold.coord).find((c) => {
      const t = twinFjords.getTile(c);
      return t !== undefined && isLandPassable(t);
    })!;
    const positioned: GameState = {
      ...base,
      warbands: base.warbands.map((w) =>
        w.id === "clan-bjorn-hird" ? { ...w, coord: adjLand } : w
      )
    };

    // 1. Reject pillaging a settlement under active siege
    const underSiege = applyCommand(
      positioned,
      {
        type: "START_SIEGE",
        factionId: "clan-bjorn",
        warbandId: "clan-bjorn-hird",
        settlementId: astridHold.id
      },
      twinFjords
    ).state;
    expect(() =>
      applyCommand(
        underSiege,
        {
          type: "PILLAGE_SETTLEMENT",
          factionId: "clan-bjorn",
          warbandId: "clan-bjorn-hird",
          settlementId: astridHold.id
        },
        twinFjords
      )
    ).toThrow(/under siege/i);

    // 2. Normal pillage steals from victim treasury + local food plunder and records lastPillagedTurn
    const bjornSilver0 = positioned.factions.find((f) => f.id === "clan-bjorn")!.treasury.silver;
    const astridSilver0 = positioned.factions.find((f) => f.id === "clan-astrid")!.treasury.silver;
    const afterPillage = applyCommand(
      positioned,
      {
        type: "PILLAGE_SETTLEMENT",
        factionId: "clan-bjorn",
        warbandId: "clan-bjorn-hird",
        settlementId: astridHold.id
      },
      twinFjords
    ).state;
    const baseLoot = 20 + astridHold.hallTier * 10 + astridHold.buildings.length * 6;
    const stolen = Math.min(astridSilver0, baseLoot);
    const localPlunder = Math.min(10, astridHold.food);
    expect(afterPillage.factions.find((f) => f.id === "clan-astrid")!.treasury.silver).toBe(astridSilver0 - stolen);
    expect(afterPillage.factions.find((f) => f.id === "clan-bjorn")!.treasury.silver).toBe(
      bjornSilver0 + stolen + localPlunder
    );
    expect(afterPillage.settlements.find((s) => s.id === astridHold.id)!.lastPillagedTurn).toBe(1);

    // 3. Cooldown: blocked at turn 6 (6 - 1 === 5 < 6), allowed at turn 7 (7 - 1 === 6)
    const turn6 = advanceTurns(afterPillage, 5, twinFjords);
    expect(() =>
      applyCommand(
        turn6,
        {
          type: "PILLAGE_SETTLEMENT",
          factionId: "clan-bjorn",
          warbandId: "clan-bjorn-hird",
          settlementId: astridHold.id
        },
        twinFjords
      )
    ).toThrow(/recently pillaged/i);

    const turn7 = applyTurnBatch(turn6, { turn: turn6.turn, commands: [] }, twinFjords).state;
    const pillagedTurn7 = applyCommand(
      turn7,
      {
        type: "PILLAGE_SETTLEMENT",
        factionId: "clan-bjorn",
        warbandId: "clan-bjorn-hird",
        settlementId: astridHold.id
      },
      twinFjords
    ).state;
    expect(pillagedTurn7.settlements.find((s) => s.id === astridHold.id)!.lastPillagedTurn).toBe(7);

    // 4. Broke settlement (0 victim silver, 0 food) yields 0 silver
    const brokeState: GameState = {
      ...positioned,
      factions: positioned.factions.map((f) =>
        f.id === "clan-astrid" ? { ...f, treasury: { ...f.treasury, silver: 0 } } : f
      ),
      settlements: positioned.settlements.map((s) =>
        s.id === astridHold.id ? { ...s, food: 0 } : s
      )
    };
    const afterBrokePillage = applyCommand(
      brokeState,
      {
        type: "PILLAGE_SETTLEMENT",
        factionId: "clan-bjorn",
        warbandId: "clan-bjorn-hird",
        settlementId: astridHold.id
      },
      twinFjords
    ).state;
    expect(afterBrokePillage.factions.find((f) => f.id === "clan-bjorn")!.treasury.silver).toBe(bjornSilver0);
    expect(afterBrokePillage.factions.find((f) => f.id === "clan-astrid")!.treasury.silver).toBe(0);
  });

  it("NECESSARY #1, #4, #5, #6 & MINOR #2-#5: capacity ENG_* bonuses, HEARTH_3 all yields, TurnBatch ordering, besieged training yard, winter siege food relief, THING_3 revolt risk, pillage idleTurns, METAL_STEEL copy", () => {
    const base = createInitialState(
      {
        seed: 50516,
        mapId: "twin-fjords",
        factions: [
          { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
          { id: "clan-astrid", name: "Clan Astrid", isHuman: false }
        ]
      },
      twinFjords
    );

    const hold = base.settlements.find((s) => s.factionId === "clan-bjorn")!;

    // NECESSARY #1: computeSettlementCapacity incorporates ENG_PALISADES and ENG_STONE_KEEPS
    const baseCap = computeSettlementCapacity(hold);
    const engFaction: FactionState = {
      ...base.factions[0]!,
      unlockedSciences: ["ENG_PALISADES", "ENG_SIEGE_CRAFT", "ENG_STONE_KEEPS"]
    };
    const engCap = computeSettlementCapacity(hold, engFaction);
    expect(engCap.granaryCap).toBe(baseCap.granaryCap + 60);
    expect(engCap.defenseBonusPct).toBe(baseCap.defenseBonusPct + 15);

    // NECESSARY #4: HEARTH_3 boosts fishBase, thrallCrop, thrallTimber, and renown (+10%)
    const richHold = {
      ...hold,
      hasHarbor: true,
      thralls: 100,
      buildings: [
        { kind: "WHARF" as const, tier: 2, masteryXp: 0, idleTurns: 0 },
        { kind: "RUNESTONE" as const, tier: 2, masteryXp: 0, idleTurns: 0 }
      ]
    };
    const plainFaction = base.factions[0]!;
    const hearth3Faction: FactionState = {
      ...plainFaction,
      unlockedTraditions: ["HEARTH_1", "HEARTH_2", "HEARTH_3"]
    };
    const yPlain = computeSettlementYield(richHold, "Spring", null, plainFaction);
    const yHearth3 = computeSettlementYield(richHold, "Spring", null, hearth3Faction);
    expect(yHearth3.renown).toBe(Math.floor((yPlain.renown * 110) / 100));
    expect(yHearth3.renown).toBeGreaterThan(yPlain.renown);
    expect(yHearth3.timber).toBeGreaterThan(Math.floor((yPlain.timber * 105) / 100));
    expect(yHearth3.foodProduced).toBeGreaterThan(yPlain.foodProduced);

    // NECESSARY #5: applyTurnBatch orders SET_WARBAND_DRILL(false) before MOVE_WARBAND and chained unlocks by tier
    const scout = base.warbands.find((w) => w.id === "clan-bjorn-scout")!;
    const stepNeighbor = hexNeighbors(scout.coord).find((c) => {
      const t = twinFjords.getTile(c);
      return t !== undefined && isLandPassable(t);
    })!;
    const chainedBase: GameState = {
      ...base,
      factions: base.factions.map((f) =>
        f.id === "clan-bjorn" ? { ...f, renown: 500, research: 500 } : f
      ),
      warbands: base.warbands.map((w) =>
        w.id === scout.id ? { ...w, fieldDrill: true, remainingMp: 0 } : w
      )
    };
    const batchRes = applyTurnBatch(
      chainedBase,
      {
        turn: chainedBase.turn,
        commands: [
          // Intentionally scrambled reverse order across full 9-node DAG trees
          { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "SHIP_DRAKKAR" },
          { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "SHIP_CARGO_HOLDS" },
          { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "SHIP_WOOL_SAILS" },
          { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "SHIP_PINE_TAR" },
          { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "SHIP_KNARR" },
          { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "SHIP_OAR_DRILL" },
          { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "SHIP_HARBOR_CRANES" },
          { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "SHIP_KARVE" },
          { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "SHIP_CLINKER" },
          { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "METAL_MAIL_DANE_AXE" },
          { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "METAL_ANVIL_GUILDS" },
          { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "METAL_RIVETED_BOSSES" },
          { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "METAL_BELLOWS" },
          { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "METAL_STEEL" },
          { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "METAL_PATTERN_WELD" },
          { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "METAL_ORE_WASHING" },
          { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "METAL_BOG_IRON" },
          { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "METAL_CHARCOAL" },
          { type: "UNLOCK_TRADITION", factionId: "clan-bjorn", nodeId: "AXE_3" },
          { type: "UNLOCK_TRADITION", factionId: "clan-bjorn", nodeId: "AXE_WERGILD_BOOTY" },
          { type: "UNLOCK_TRADITION", factionId: "clan-bjorn", nodeId: "AXE_VETERAN_MEMORY" },
          { type: "UNLOCK_TRADITION", factionId: "clan-bjorn", nodeId: "AXE_SKALD_BOASTS" },
          { type: "UNLOCK_TRADITION", factionId: "clan-bjorn", nodeId: "AXE_2" },
          { type: "UNLOCK_TRADITION", factionId: "clan-bjorn", nodeId: "AXE_SPEAR_WALL_DRILL" },
          { type: "UNLOCK_TRADITION", factionId: "clan-bjorn", nodeId: "AXE_IRON_SPOILS" },
          { type: "UNLOCK_TRADITION", factionId: "clan-bjorn", nodeId: "AXE_MARCH_CADENCE" },
          { type: "UNLOCK_TRADITION", factionId: "clan-bjorn", nodeId: "AXE_1" },
          {
            type: "MOVE_WARBAND",
            factionId: "clan-bjorn",
            warbandId: scout.id,
            path: [scout.coord, stepNeighbor]
          },
          { type: "SET_WARBAND_DRILL", factionId: "clan-bjorn", warbandId: scout.id, enabled: false }
        ]
      },
      twinFjords
    ).state;
    const bjornAfterBatch = batchRes.factions.find((f) => f.id === "clan-bjorn")!;
    expect(bjornAfterBatch.unlockedShipClass).toBe("DRAKKAR");
    expect(bjornAfterBatch.unlockedGearTier).toBe(3);
    expect(bjornAfterBatch.unlockedTraditions).toEqual([
      "AXE_1",
      "AXE_2",
      "AXE_3",
      "AXE_IRON_SPOILS",
      "AXE_MARCH_CADENCE",
      "AXE_SKALD_BOASTS",
      "AXE_SPEAR_WALL_DRILL",
      "AXE_VETERAN_MEMORY",
      "AXE_WERGILD_BOOTY"
    ]);
    const movedScout = batchRes.warbands.find((w) => w.id === scout.id)!;
    expect(movedScout.coord).toEqual(stepNeighbor);
    expect(movedScout.fieldDrill).toBe(false);

    // NECESSARY #6: Besieged settlement Training Yard provides no training
    const holdWithYard = {
      ...hold,
      buildings: [{ kind: "TRAINING_YARD" as const, tier: 2, masteryXp: 0, idleTurns: 0 }]
    };
    const hird = base.warbands.find((w) => w.id === "clan-bjorn-hird")!;
    const activeSiege = {
      id: "siege-test",
      settlementId: hold.id,
      besiegerFactionId: "clan-astrid",
      besiegerWarbandId: "clan-astrid-hird",
      turnsUnderSiege: 1,
      rationing: "FULL" as const,
      coastalBlockaded: false,
      rams: 0,
      towers: 0
    };
    expect(getWarbandTrainingStatus(hird, plainFaction, [holdWithYard], []).source).toBe("MEAD_HALL");
    expect(getWarbandTrainingStatus(hird, plainFaction, [holdWithYard], [activeSiege]).source).toBe("NONE");

    // MINOR #2: computeSiegeFoodDrain applies HEARTH_1 -8% winter food relief
    const drainNormal = computeSiegeFoodDrain(hold, "FULL", true, "Winter", plainFaction);
    const drainHearth1 = computeSiegeFoodDrain(hold, "FULL", true, "Winter", {
      ...plainFaction,
      unlockedTraditions: ["HEARTH_1"]
    });
    expect(drainHearth1).toBeLessThan(drainNormal);

    // MINOR #3: computeSlaveRevoltRiskPct applies THING_3 -8% directly
    const highThrallHold = { ...hold, karls: 60, thralls: 120, cohesion: 50 };
    const riskPlain = computeSlaveRevoltRiskPct(highThrallHold, plainFaction);
    const riskThing3 = computeSlaveRevoltRiskPct(highThrallHold, {
      ...plainFaction,
      unlockedTraditions: ["THING_1", "THING_2", "THING_3"]
    });
    expect(riskThing3).toBe(Math.max(0, riskPlain - 8));

    // MINOR #4: degradeBuildingMasteryOnPillage preserves idleTurns unless resetAll === true
    const degraded = degradeBuildingMasteryOnPillage(
      [{ kind: "LUMBER_CAMP", tier: 1, masteryXp: 150, idleTurns: 3 }],
      false
    );
    expect(degraded[0]!.masteryXp).toBe(50);
    expect(degraded[0]!.idleTurns).toBe(3);
    const reset = degradeBuildingMasteryOnPillage(
      [{ kind: "LUMBER_CAMP", tier: 1, masteryXp: 150, idleTurns: 3 }],
      true
    );
    expect(reset[0]!.masteryXp).toBe(0);
    expect(reset[0]!.idleTurns).toBe(0);

    // MINOR #5: METAL_STEEL description matches implemented behavior
    expect(SCIENCE_SPECS.METAL_STEEL.description).toBe(
      "Upgrades regiments to Gear Tier 2 (Tempered Steel weapons & shields)"
    );
  });

  it("NECESSARY #2, #3 & MINOR #1: saveCodec rejects non-workshop mastery, peakRank < rank(xp), invalid lastPillagedTurn, mismatched gearTier/fleetMode, and embarked/besieging fieldDrill", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));
    const base = createInitialState(
      {
        seed: 50517,
        mapId: "twin-fjords",
        factions: [
          { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
          { id: "clan-astrid", name: "Clan Astrid", isHuman: false }
        ]
      },
      twinFjords
    );
    const astridHold = base.settlements.find((s) => s.factionId === "clan-astrid")!;
    const adjLand = hexNeighbors(astridHold.coord).find((c) => {
      const t = twinFjords.getTile(c);
      return t !== undefined && isLandPassable(t);
    })!;
    const coastTile = twinFjords.tiles.find((t) => t.terrain === "COAST")!;

    const cases: Array<{ label: string; mutate: (s: GameState) => GameState }> = [
      {
        label: "non-workshop TRAINING_YARD with masteryXp > 0",
        mutate: (s) => ({
          ...s,
          settlements: s.settlements.map((st, i) =>
            i === 0
              ? { ...st, buildings: [{ kind: "TRAINING_YARD", tier: 1, masteryXp: 10, idleTurns: 0 }] }
              : st
          )
        })
      },
      {
        label: "non-workshop PALISADE with idleTurns > 0",
        mutate: (s) => ({
          ...s,
          settlements: s.settlements.map((st, i) =>
            i === 0
              ? { ...st, buildings: [{ kind: "PALISADE", tier: 1, masteryXp: 0, idleTurns: 1 }] }
              : st
          )
        })
      },
      {
        label: "regiment peakRank < getRegimentRank(xp)",
        mutate: (s) => ({
          ...s,
          warbands: s.warbands.map((w, i) =>
            i === 0
              ? {
                  ...w,
                  regiments: w.regiments.map((r, j) =>
                    j === 0 ? { ...r, xp: 300, peakRank: 2 as const } : r
                  )
                }
              : w
          )
        })
      },
      {
        label: "settlement lastPillagedTurn < 0",
        mutate: (s) => ({
          ...s,
          settlements: s.settlements.map((st, i) => (i === 0 ? { ...st, lastPillagedTurn: -1 } : st))
        })
      },
      {
        label: "settlement lastPillagedTurn > state.turn",
        mutate: (s) => ({
          ...s,
          settlements: s.settlements.map((st, i) =>
            i === 0 ? { ...st, lastPillagedTurn: s.turn + 1 } : st
          )
        })
      },
      {
        label: "warband naval_ocean without DRAKKAR unlocked",
        mutate: (s) => ({
          ...s,
          warbands: s.warbands.map((w, i) => (i === 0 ? { ...w, fleetMode: "naval_ocean" } : w))
        })
      },
      {
        label: "regiment gearTier > owner.unlockedGearTier",
        mutate: (s) => ({
          ...s,
          warbands: s.warbands.map((w, i) =>
            i === 0
              ? { ...w, regiments: w.regiments.map((r, j) => (j === 0 ? { ...r, gearTier: 1 } : r)) }
              : w
          )
        })
      },
      {
        label: "warband fieldDrill && embarked",
        mutate: (s) => ({
          ...s,
          warbands: s.warbands.map((w, i) =>
            i === 0
              ? { ...w, coord: { q: coastTile.q, r: coastTile.r }, embarked: true, fieldDrill: true }
              : w
          )
        })
      },
      {
        label: "warband fieldDrill && besieging",
        mutate: (s) => ({
          ...s,
          warbands: s.warbands.map((w) =>
            w.id === "clan-bjorn-hird" ? { ...w, coord: adjLand, fieldDrill: true } : w
          ),
          sieges: [
            {
              id: "siege-1",
              settlementId: astridHold.id,
              besiegerFactionId: "clan-bjorn",
              besiegerWarbandId: "clan-bjorn-hird",
              turnsUnderSiege: 0,
              rationing: "FULL",
              coastalBlockaded: false,
              rams: 0,
              towers: 0
            }
          ]
        })
      }
    ];

    for (const tc of cases) {
      const sealed = sealCustomState(sim, tc.mutate(base));
      expect(() => decodeSaveFile(sim, sealed), tc.label).toThrow(/unsupported game state schema/i);
    }
  });

  it("Pass 2 MAJOR #1 & #2: caps amphibious land steps to seasonalLandMaxMp and caps disembark MP across seasons", () => {
    const stripMap = HexMap.fromDefinition({
      schemaVersion: MAP_SCHEMA_VERSION,
      id: "amphib-strip",
      name: "Amphibious Strip",
      description: "Test strip for coastal embark/disembark MP budgets",
      minPlayers: 1,
      maxPlayers: 1,
      tiles: [
        { q: 0, r: 0, terrain: "COAST", elevation: 0, riverEdges: 0 },
        { q: 1, r: 0, terrain: "COAST", elevation: 0, riverEdges: 0 },
        { q: 2, r: 0, terrain: "FARMLAND", elevation: 1, riverEdges: 0 },
        { q: 3, r: 0, terrain: "FARMLAND", elevation: 1, riverEdges: 0 },
        { q: 4, r: 0, terrain: "FARMLAND", elevation: 1, riverEdges: 0 },
        { q: 5, r: 0, terrain: "FARMLAND", elevation: 1, riverEdges: 0 },
        { q: 6, r: 0, terrain: "FARMLAND", elevation: 1, riverEdges: 0 },
        { q: 7, r: 0, terrain: "FARMLAND", elevation: 1, riverEdges: 0 },
        { q: 8, r: 0, terrain: "FARMLAND", elevation: 1, riverEdges: 0 },
        { q: 9, r: 0, terrain: "COAST", elevation: 0, riverEdges: 0 },
        { q: 10, r: 0, terrain: "SETTLEMENT", elevation: 1, riverEdges: 0, settlementName: "Vika", hasHarbor: true }
      ],
      starts: [{ slot: 0, q: 10, r: 0, name: "Vika" }]
    });

    const base = createInitialState(
      {
        seed: 50520,
        mapId: "amphib-strip",
        factions: [{ id: "clan-bjorn", name: "Clan Bjorn", isHuman: true }]
      },
      stripMap
    );

    const navalFaction: FactionState = {
      ...base.factions[0]!,
      unlockedTraditions: ["SEA_1", "SEA_2", "SEA_3"],
      unlockedSciences: ["SHIP_KARVE", "SHIP_KNARR", "SHIP_DRAKKAR", "AGRI_IRON_PLOW", "AGRI_SUNSTONE"],
      unlockedShipClass: "DRAKKAR"
    };

    const makeScoutState = (
      seasonIndex: 0 | 1 | 2 | 3,
      season: "Spring" | "Summer" | "Autumn" | "Winter",
      coord: { q: number; r: number },
      embarked: boolean,
      remainingMp: number
    ): GameState => ({
      ...base,
      seasonIndex,
      season,
      factions: [navalFaction],
      warbands: base.warbands.map((w) =>
        w.id === "clan-bjorn-scout"
          ? {
              ...w,
              coord,
              embarked,
              maxMp: embarked ? 95 : 60,
              remainingMp,
              fleetMode: "naval_ocean"
            }
          : w
      )
    });

    // 1. Spring (seasonalLandMaxMp = 60): COAST -> 7 FARMLAND steps (70 land MP > 60) rejected
    const springEmbarked = makeScoutState(0, "Spring", { q: 1, r: 0 }, true, 95);
    expect(() =>
      applyCommand(
        springEmbarked,
        {
          type: "MOVE_WARBAND",
          factionId: "clan-bjorn",
          warbandId: "clan-bjorn-scout",
          path: [
            { q: 1, r: 0 },
            { q: 2, r: 0 },
            { q: 3, r: 0 },
            { q: 4, r: 0 },
            { q: 5, r: 0 },
            { q: 6, r: 0 },
            { q: 7, r: 0 },
            { q: 8, r: 0 }
          ]
        },
        stripMap
      )
    ).toThrow(/Insufficient land MP/i);

    // 2. Spring: COAST -> 7 FARMLAND steps -> COAST (ends embarked, total 80 <= 100, but landStepsCost 70 > 60) rejected
    expect(() =>
      applyCommand(
        springEmbarked,
        {
          type: "MOVE_WARBAND",
          factionId: "clan-bjorn",
          warbandId: "clan-bjorn-scout",
          path: [
            { q: 1, r: 0 },
            { q: 2, r: 0 },
            { q: 3, r: 0 },
            { q: 4, r: 0 },
            { q: 5, r: 0 },
            { q: 6, r: 0 },
            { q: 7, r: 0 },
            { q: 8, r: 0 },
            { q: 9, r: 0 }
          ]
        },
        stripMap
      )
    ).toThrow(/Insufficient land MP/i);

    // 3. Summer (seasonalLandMaxMp = 70): sailing 1 coast + disembarking 1 land (landStepsCost = 10) -> remainingMp = min(85, 70 - 10) = 60 (preserves Summer +10, blocks Field Drill)
    const summerEmbarked = makeScoutState(1, "Summer", { q: 0, r: 0 }, true, 105);
    const summerDisembarked = applyCommand(
      summerEmbarked,
      {
        type: "MOVE_WARBAND",
        factionId: "clan-bjorn",
        warbandId: "clan-bjorn-scout",
        path: [
          { q: 0, r: 0 },
          { q: 1, r: 0 },
          { q: 2, r: 0 }
        ]
      },
      stripMap
    ).state;
    const summerScout = summerDisembarked.warbands.find((w) => w.id === "clan-bjorn-scout")!;
    expect(summerScout.embarked).toBe(false);
    expect(summerScout.maxMp).toBe(60);
    expect(summerScout.remainingMp).toBe(60);
    expect(() =>
      applyCommand(
        summerDisembarked,
        { type: "SET_WARBAND_DRILL", factionId: "clan-bjorn", warbandId: "clan-bjorn-scout", enabled: true },
        stripMap
      )
    ).toThrow(/full movement points/i);

    // 4. Winter (seasonalLandMaxMp = 50): disembarking 1 land step -> remainingMp = min(75, 50 - 10) = 40; 6 land steps (60 > 50) rejected
    const winterEmbarked = makeScoutState(3, "Winter", { q: 1, r: 0 }, true, 85);
    const winterDisembarked = applyCommand(
      winterEmbarked,
      {
        type: "MOVE_WARBAND",
        factionId: "clan-bjorn",
        warbandId: "clan-bjorn-scout",
        path: [
          { q: 1, r: 0 },
          { q: 2, r: 0 }
        ]
      },
      stripMap
    ).state;
    expect(winterDisembarked.warbands.find((w) => w.id === "clan-bjorn-scout")!.remainingMp).toBe(40);
    expect(() =>
      applyCommand(
        winterEmbarked,
        {
          type: "MOVE_WARBAND",
          factionId: "clan-bjorn",
          warbandId: "clan-bjorn-scout",
          path: [
            { q: 1, r: 0 },
            { q: 2, r: 0 },
            { q: 3, r: 0 },
            { q: 4, r: 0 },
            { q: 5, r: 0 },
            { q: 6, r: 0 },
            { q: 7, r: 0 }
          ]
        },
        stripMap
      )
    ).toThrow(/Insufficient land MP/i);

    // 5. Embarking from land does not grant free MP
    const springLand = makeScoutState(0, "Spring", { q: 2, r: 0 }, false, 60);
    const embarked = applyCommand(
      springLand,
      {
        type: "MOVE_WARBAND",
        factionId: "clan-bjorn",
        warbandId: "clan-bjorn-scout",
        path: [
          { q: 2, r: 0 },
          { q: 1, r: 0 }
        ]
      },
      stripMap
    ).state;
    const embarkedScout = embarked.warbands.find((w) => w.id === "clan-bjorn-scout")!;
    expect(embarkedScout.embarked).toBe(true);
    expect(embarkedScout.maxMp).toBe(95);
    expect(embarkedScout.remainingMp).toBe(50);
  });

  it("Pass 2 MAJOR #3 & MINOR #1: blocks LIFT_SIEGE -> PILLAGE -> START_SIEGE exploit, requires MP to lay siege, and blocks besieging warband from pillaging another hold", () => {
    const base = createInitialState(
      {
        seed: 50521,
        mapId: "twin-fjords",
        factions: [
          { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
          { id: "clan-astrid", name: "Clan Astrid", isHuman: false }
        ]
      },
      twinFjords
    );

    const astridHold = base.settlements.find((s) => s.factionId === "clan-astrid")!;
    const adjLandTiles = hexNeighbors(astridHold.coord).filter((c) => {
      const t = twinFjords.getTile(c);
      return t !== undefined && isLandPassable(t);
    });
    expect(adjLandTiles.length).toBeGreaterThanOrEqual(2);
    const adj1 = adjLandTiles[0]!;
    const adj2 = adjLandTiles[1]!;

    // 1. startSiege rejects warband with 0 remainingMp
    const exhausted: GameState = {
      ...base,
      warbands: base.warbands.map((w) =>
        w.id === "clan-bjorn-hird" ? { ...w, coord: adj1, remainingMp: 0 } : w
      )
    };
    expect(() =>
      applyCommand(
        exhausted,
        {
          type: "START_SIEGE",
          factionId: "clan-bjorn",
          warbandId: "clan-bjorn-hird",
          settlementId: astridHold.id
        },
        twinFjords
      )
    ).toThrow(/no remaining MP to lay siege/i);

    // 2. LIFT_SIEGE -> PILLAGE -> START_SIEGE blocked for both the pillager (0 MP) AND a fresh second warband (same turn pillaged)
    const twoAdj: GameState = {
      ...base,
      warbands: base.warbands.map((w) => {
        if (w.id === "clan-bjorn-hird") return { ...w, coord: adj1 };
        if (w.id === "clan-bjorn-scout") return { ...w, coord: adj2, embarked: false };
        return w;
      })
    };
    const sieged = applyCommand(
      twoAdj,
      {
        type: "START_SIEGE",
        factionId: "clan-bjorn",
        warbandId: "clan-bjorn-hird",
        settlementId: astridHold.id
      },
      twinFjords
    ).state;
    const lifted = applyCommand(
      sieged,
      {
        type: "LIFT_SIEGE",
        factionId: "clan-bjorn",
        siegeId: sieged.sieges[0]!.id
      },
      twinFjords
    ).state;
    const pillaged = applyCommand(
      lifted,
      {
        type: "PILLAGE_SETTLEMENT",
        factionId: "clan-bjorn",
        warbandId: "clan-bjorn-hird",
        settlementId: astridHold.id
      },
      twinFjords
    ).state;

    expect(() =>
      applyCommand(
        pillaged,
        {
          type: "START_SIEGE",
          factionId: "clan-bjorn",
          warbandId: "clan-bjorn-hird",
          settlementId: astridHold.id
        },
        twinFjords
      )
    ).toThrow(/no remaining MP to lay siege/i);

    expect(() =>
      applyCommand(
        pillaged,
        {
          type: "START_SIEGE",
          factionId: "clan-bjorn",
          warbandId: "clan-bjorn-scout",
          settlementId: astridHold.id
        },
        twinFjords
      )
    ).toThrow(/same turn it was pillaged/i);

    // 3. MINOR #1: besieging warband cannot pillage a DIFFERENT unbesieged adjacent hostile settlement
    const secondHostileCoord = hexNeighbors(adj1).find((c) => {
      const t = twinFjords.getTile(c);
      return (
        t !== undefined &&
        isLandPassable(t) &&
        !(c.q === astridHold.coord.q && c.r === astridHold.coord.r) &&
        !(c.q === adj2.q && c.r === adj2.r)
      );
    })!;
    const secondHostileHold = {
      ...astridHold,
      id: "clan-astrid-outpost",
      name: "Astrid Outpost",
      coord: secondHostileCoord,
      isCapital: false
    };
    const twoHoldsSieging: GameState = {
      ...sieged,
      settlements: [...sieged.settlements, secondHostileHold],
      ownedSettlements: {
        ...sieged.ownedSettlements,
        "clan-astrid": [...sieged.ownedSettlements["clan-astrid"]!, secondHostileCoord]
      }
    };
    expect(() =>
      applyCommand(
        twoHoldsSieging,
        {
          type: "PILLAGE_SETTLEMENT",
          factionId: "clan-bjorn",
          warbandId: "clan-bjorn-hird",
          settlementId: secondHostileHold.id
        },
        twinFjords
      )
    ).toThrow(/Besieging warbands cannot pillage/i);
  });

  it("Pass 2 NECESSARY #1 & MINOR #2-#5: saveCodec fieldDrill/MP invariant, Summer defender MP after combat, AGRI_IRON_PLOW thrall crop scaling, SET_WARBAND_DRILL(false) guard, and Training Yard clearing fieldDrill", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));
    const base = createInitialState(
      {
        seed: 50522,
        mapId: "twin-fjords",
        factions: [
          { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
          { id: "clan-astrid", name: "Clan Astrid", isHuman: false }
        ]
      },
      twinFjords
    );

    // NECESSARY #1: saveCodec rejects fieldDrill=true with remainingMp !== 0, accepts remainingMp === 0
    const badDrillSave = sealCustomState(sim, {
      ...base,
      warbands: base.warbands.map((w) =>
        w.id === "clan-bjorn-scout" ? { ...w, fieldDrill: true, remainingMp: 20 } : w
      )
    });
    expect(() => decodeSaveFile(sim, badDrillSave)).toThrow(/unsupported game state schema/i);

    const goodDrillSave = sealCustomState(sim, {
      ...base,
      warbands: base.warbands.map((w) =>
        w.id === "clan-bjorn-scout" ? { ...w, fieldDrill: true, remainingMp: 0 } : w
      )
    });
    expect(decodeSaveFile(sim, goodDrillSave).state.turn).toBe(base.turn);

    // MINOR #2: surviving defender in Summer retains seasonal +10 MP after field battle AND siege assault
    const astridHold = base.settlements.find((s) => s.factionId === "clan-astrid")!;
    const adjLand = hexNeighbors(astridHold.coord).find((c) => {
      const t = twinFjords.getTile(c);
      return t !== undefined && isLandPassable(t);
    })!;
    const summerBattleState: GameState = {
      ...base,
      monthIndex: 3,
      seasonIndex: 1,
      season: "Summer",
      warbands: base.warbands.map((w) => {
        if (w.id === "clan-bjorn-hird") return { ...w, coord: adjLand, maxMp: 40, remainingMp: 50 };
        if (w.id === "clan-astrid-hird") return { ...w, maxMp: 40, remainingMp: 50 };
        return w;
      })
    };
    const bjornAtk = summerBattleState.warbands.find((w) => w.id === "clan-bjorn-hird")!;
    const astridDef = summerBattleState.warbands.find((w) => w.id === "clan-astrid-hird")!;
    const afterFieldBattle = applyCommand(
      summerBattleState,
      {
        type: "APPLY_WARBAND_BATTLE",
        factionId: "clan-bjorn",
        attackerWarbandId: bjornAtk.id,
        defenderWarbandId: astridDef.id,
        result: {
          winner: "DEFENDER",
          ticks: 2,
          attackerCasualties: 5,
          defenderCasualties: 3,
          skippedOpeningVolley: false,
          attackers: bjornAtk.regiments.map((r) => ({
            id: r.id,
            remainingCount: r.count - 1,
            kills: 1,
            xpGained: 10,
            routed: false,
            remainingStaminaBp: 8000,
            remainingMoraleBp: 8000
          })),
          defenders: astridDef.regiments.map((r) => ({
            id: r.id,
            remainingCount: r.count - 1,
            kills: 1,
            xpGained: 10,
            routed: false,
            remainingStaminaBp: 8000,
            remainingMoraleBp: 8000
          })),
          frames: []
        }
      },
      twinFjords
    ).state;
    expect(afterFieldBattle.warbands.find((w) => w.id === "clan-astrid-hird")!.remainingMp).toBe(50);

    const summerSiege = applyCommand(
      summerBattleState,
      {
        type: "START_SIEGE",
        factionId: "clan-bjorn",
        warbandId: "clan-bjorn-hird",
        settlementId: astridHold.id
      },
      twinFjords
    ).state;
    const assaultIn = buildSiegeAssaultInput(
      summerSiege,
      summerSiege.sieges[0]!,
      twinFjords,
      "WEDGE_CHARGE",
      "SHIELD_WALL"
    );
    const afterAssault = applyCommand(
      summerSiege,
      {
        type: "RESOLVE_SIEGE_ASSAULT",
        factionId: "clan-bjorn",
        siegeId: summerSiege.sieges[0]!.id,
        result: {
          winner: "DEFENDER",
          ticks: 2,
          attackerCasualties: 5,
          defenderCasualties: 2,
          skippedOpeningVolley: false,
          attackers: assaultIn.attackers.map((a) => ({
            id: a.id,
            remainingCount: a.count - 1,
            kills: 1,
            xpGained: 10,
            routed: false,
            remainingStaminaBp: 8000,
            remainingMoraleBp: 8000
          })),
          defenders: assaultIn.defenders.map((d) => ({
            id: d.id,
            remainingCount: d.count - 1,
            kills: 1,
            xpGained: 10,
            routed: false,
            remainingStaminaBp: 8000,
            remainingMoraleBp: 8000
          })),
          frames: []
        }
      },
      twinFjords
    ).state;
    expect(afterAssault.warbands.find((w) => w.id === "clan-astrid-hird")!.remainingMp).toBe(50);

    // MINOR #3: AGRI_IRON_PLOW scales both Karl and Thrall crop output consistently with HEARTH_3
    const testHold = {
      ...base.settlements[0]!,
      hasHarbor: false,
      karls: 80,
      thralls: 200,
      buildings: []
    };
    const plainFaction = base.factions[0]!;
    const plowFaction: FactionState = {
      ...plainFaction,
      unlockedSciences: ["AGRI_IRON_PLOW"]
    };
    const plowHearth3Faction: FactionState = {
      ...plainFaction,
      unlockedSciences: ["AGRI_IRON_PLOW"],
      unlockedTraditions: ["HEARTH_1", "HEARTH_2", "HEARTH_3"]
    };
    // cropBase = 24 + 10 = 34, thrallCrop = floor(200*3*100/1000) = 60 -> combined 94
    expect(computeSettlementYield(testHold, "Spring", null, plainFaction).foodProduced).toBe(94);
    expect(computeSettlementYield(testHold, "Spring", null, plowFaction).foodProduced).toBe(
      Math.floor((94 * 112) / 100)
    );
    expect(computeSettlementYield(testHold, "Spring", null, plowHearth3Faction).foodProduced).toBe(
      Math.floor((94 * 122) / 100)
    );

    // MINOR #4: SET_WARBAND_DRILL(false) throws when already disabled
    expect(() =>
      applyCommand(
        base,
        { type: "SET_WARBAND_DRILL", factionId: "clan-bjorn", warbandId: "clan-bjorn-scout", enabled: false },
        twinFjords
      )
    ).toThrow(/Field Drill is already disabled/i);

    // MINOR #5: Training Yard / Mead Hall overriding fieldDrill clears fieldDrill and does not lock next-turn MP at 0
    const yardOverrideState: GameState = {
      ...base,
      settlements: base.settlements.map((s) =>
        s.factionId === "clan-bjorn"
          ? { ...s, buildings: [{ kind: "TRAINING_YARD", tier: 1, masteryXp: 0, idleTurns: 0 }] }
          : s
      ),
      warbands: base.warbands.map((w) =>
        w.id === "clan-bjorn-hird" ? { ...w, fieldDrill: true, remainingMp: 0 } : w
      )
    };
    const afterYardTurn = applyTurnBatch(
      yardOverrideState,
      { turn: yardOverrideState.turn, commands: [] },
      twinFjords
    ).state;
    const hirdAfterYard = afterYardTurn.warbands.find((w) => w.id === "clan-bjorn-hird")!;
    expect(hirdAfterYard.fieldDrill).toBe(false);
    expect(hirdAfterYard.remainingMp).toBe(
      computeSeasonalWarbandMaxMp(hirdAfterYard, afterYardTurn.season)
    );
    expect(hirdAfterYard.regiments[0]!.xp).toBe(seasonalShare(25, 0));
  });

  it("Pass 3 MAJOR & MINOR #2: multi-command COAST -> LAND -> COAST -> LAND in one turn cannot exceed seasonalLandMaxMp", () => {
    const stripMap = HexMap.fromDefinition({
      schemaVersion: MAP_SCHEMA_VERSION,
      id: "amphib-reembark-strip",
      name: "Amphibious Re-embark Strip",
      description: "Test strip for multi-command coastal disembark and re-embark MP clamping",
      minPlayers: 1,
      maxPlayers: 1,
      tiles: [
        { q: 0, r: 0, terrain: "COAST", elevation: 0, riverEdges: 0 },
        { q: 1, r: 0, terrain: "FARMLAND", elevation: 1, riverEdges: 0 },
        { q: 2, r: 0, terrain: "FARMLAND", elevation: 1, riverEdges: 0 },
        { q: 3, r: 0, terrain: "FARMLAND", elevation: 1, riverEdges: 0 },
        { q: 4, r: 0, terrain: "FARMLAND", elevation: 1, riverEdges: 0 },
        { q: 5, r: 0, terrain: "COAST", elevation: 0, riverEdges: 0 },
        { q: 6, r: 0, terrain: "FARMLAND", elevation: 1, riverEdges: 0 },
        { q: 7, r: 0, terrain: "FARMLAND", elevation: 1, riverEdges: 0 },
        { q: 8, r: 0, terrain: "FARMLAND", elevation: 1, riverEdges: 0 },
        {
          q: 9,
          r: 0,
          terrain: "SETTLEMENT",
          elevation: 1,
          riverEdges: 0,
          settlementName: "Vika",
          hasHarbor: true
        }
      ],
      starts: [{ slot: 0, q: 9, r: 0, name: "Vika" }]
    });

    const base = createInitialState(
      {
        seed: 50523,
        mapId: "amphib-reembark-strip",
        factions: [{ id: "clan-bjorn", name: "Clan Bjorn", isHuman: true }]
      },
      stripMap
    );

    const navalFaction: FactionState = {
      ...base.factions[0]!,
      unlockedTraditions: ["SEA_1", "SEA_2", "SEA_3"],
      unlockedSciences: ["SHIP_KARVE", "SHIP_KNARR", "SHIP_DRAKKAR", "AGRI_IRON_PLOW", "AGRI_SUNSTONE"],
      unlockedShipClass: "DRAKKAR"
    };

    const makeScoutState = (
      seasonIndex: 0 | 1 | 2 | 3,
      season: "Spring" | "Summer" | "Autumn" | "Winter",
      remainingMp: number
    ): GameState => ({
      ...base,
      seasonIndex,
      season,
      factions: [navalFaction],
      warbands: base.warbands.map((w) =>
        w.id === "clan-bjorn-scout"
          ? {
              ...w,
              coord: { q: 0, r: 0 },
              embarked: true,
              maxMp: 100,
              remainingMp,
              fleetMode: "naval_ocean"
            }
          : w
      )
    });

    // Spring (seasonalLandMaxMp = 60): COAST (0,0) -> 4 FARMLAND (40) -> COAST (5,0) (10), total 50, rawRemainingMp = 50
    // Must clamp remainingMp to min(50, 60 - 40) = 20 so a second COAST -> LAND leg cannot exceed 60 total land MP.
    const springStart = makeScoutState(0, "Spring", 100);
    const afterLeg1 = applyCommand(
      springStart,
      {
        type: "MOVE_WARBAND",
        factionId: "clan-bjorn",
        warbandId: "clan-bjorn-scout",
        path: [
          { q: 0, r: 0 },
          { q: 1, r: 0 },
          { q: 2, r: 0 },
          { q: 3, r: 0 },
          { q: 4, r: 0 },
          { q: 5, r: 0 }
        ]
      },
      stripMap
    ).state;

    const leg1Scout = afterLeg1.warbands.find((w) => w.id === "clan-bjorn-scout")!;
    expect(leg1Scout.embarked).toBe(true);
    expect(leg1Scout.remainingMp).toBe(20);

    // Second leg requesting 3 FARMLAND steps (30 land MP -> 70 total > 60) must be rejected
    expect(() =>
      applyCommand(
        afterLeg1,
        {
          type: "MOVE_WARBAND",
          factionId: "clan-bjorn",
          warbandId: "clan-bjorn-scout",
          path: [
            { q: 5, r: 0 },
            { q: 6, r: 0 },
            { q: 7, r: 0 },
            { q: 8, r: 0 }
          ]
        },
        stripMap
      )
    ).toThrow(/Insufficient MP/i);

    // Second leg requesting 2 FARMLAND steps (20 land MP -> 60 total === seasonalLandMaxMp) succeeds with 0 MP left
    const afterLeg2 = applyCommand(
      afterLeg1,
      {
        type: "MOVE_WARBAND",
        factionId: "clan-bjorn",
        warbandId: "clan-bjorn-scout",
        path: [
          { q: 5, r: 0 },
          { q: 6, r: 0 },
          { q: 7, r: 0 }
        ]
      },
      stripMap
    ).state;
    const leg2Scout = afterLeg2.warbands.find((w) => w.id === "clan-bjorn-scout")!;
    expect(leg2Scout.embarked).toBe(false);
    expect(leg2Scout.remainingMp).toBe(0);

    // Summer (seasonalLandMaxMp = 70): leg 1 (40 land MP) clamps remainingMp to min(60, 70 - 40) = 30
    const summerStart = makeScoutState(1, "Summer", 110);
    const afterSummerLeg1 = applyCommand(
      summerStart,
      {
        type: "MOVE_WARBAND",
        factionId: "clan-bjorn",
        warbandId: "clan-bjorn-scout",
        path: [
          { q: 0, r: 0 },
          { q: 1, r: 0 },
          { q: 2, r: 0 },
          { q: 3, r: 0 },
          { q: 4, r: 0 },
          { q: 5, r: 0 }
        ]
      },
      stripMap
    ).state;
    expect(afterSummerLeg1.warbands.find((w) => w.id === "clan-bjorn-scout")!.remainingMp).toBe(30);
  });

  it("Pass 3 MINOR #1: saveCodec rejects active siege whose target settlement was pillaged on the current turn", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));
    const base = createInitialState(
      {
        seed: 50524,
        mapId: "twin-fjords",
        factions: [
          { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
          { id: "clan-astrid", name: "Clan Astrid", isHuman: false }
        ]
      },
      twinFjords
    );

    const astridHold = base.settlements.find((s) => s.factionId === "clan-astrid")!;
    const adjLand = hexNeighbors(astridHold.coord).find((c) => {
      const t = twinFjords.getTile(c);
      return t !== undefined && isLandPassable(t);
    })!;

    const makeSiegedSave = (lastPillagedTurn: number) =>
      sealCustomState(sim, {
        ...base,
        turn: 3,
        settlements: base.settlements.map((s) =>
          s.id === astridHold.id ? { ...s, lastPillagedTurn } : s
        ),
        warbands: base.warbands.map((w) =>
          w.id === "clan-bjorn-hird" ? { ...w, coord: adjLand } : w
        ),
        sieges: [
          {
            id: "siege-pillage-tamper",
            settlementId: astridHold.id,
            besiegerFactionId: "clan-bjorn",
            besiegerWarbandId: "clan-bjorn-hird",
            turnsUnderSiege: 0,
            rationing: "FULL",
            coastalBlockaded: false,
            rams: 0,
            towers: 0
          }
        ]
      });

    // Tampered: lastPillagedTurn === state.turn (3) must be rejected
    expect(() => decodeSaveFile(sim, makeSiegedSave(3))).toThrow(/unsupported game state schema/i);

    // Valid: lastPillagedTurn < state.turn (2) is accepted
    expect(decodeSaveFile(sim, makeSiegedSave(2)).state.sieges).toHaveLength(1);
  });
});
