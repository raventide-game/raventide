import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  applyCommand,
  applyTurnBatch,
  buildSiegeAssaultInput,
  canonicalStringify,
  computeFactionResearchPerTurn,
  computeRegimentCombatRating,
  computeSettlementYield,
  computeStateHash,
  computeWorkshopMasteryRank,
  createInitialState,
  decodeSaveFile,
  encodeSaveFile,
  FIELD_DRILL_SILVER_UPKEEP,
  GAME_VERSION,
  getRegimentRank,
  HexMap,
  hexNeighbors,
  INACTIVITY_GRACE_TURNS,
  isLandPassable,
  loadSimWasm,
  MAX_WORKSHOP_MASTERY_XP,
  SAVE_FORMAT_VERSION,
  SCIENCE_SPECS,
  TRADITION_SPECS,
  TRAINING_CAP_FIELD_DRILL,
  TRAINING_CAP_MEAD_HALL,
  TRAINING_CAP_MEAD_HALL_DOCTRINE,
  TRAINING_CAP_YARD,
  TWIN_FJORDS_MAP,
  WORKSHOP_BASE_MASTERY_GAIN,
  WORKSHOP_IDLE_DECAY,
  WORKSHOP_IDLE_GRACE_TURNS,
  type FactionState,
  type GameState,
  type ISimEngine,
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
    enc.encode(canonicalStringify(state)),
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
        research: SCIENCE_SPECS.METAL_BOG_IRON.researchCost - 1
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
        { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "METAL_BOG_IRON" },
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
      { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "METAL_BOG_IRON" },
      twinFjords
    ).state;
    expect(() =>
      applyCommand(
        state,
        { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "METAL_BOG_IRON" },
        twinFjords
      )
    ).toThrow(/already unlocked/i);
  });

  it("consumes silver upkeep & 100% MP during Field Drill, blocks MOVE_WARBAND, and halts with TRAINING_HALTED when silver < 5", () => {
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
          path: [neighbor!]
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
      silverBefore + yieldBefore.silver - FIELD_DRILL_SILVER_UPKEEP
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
        treasury: { ...f.treasury, silver: FIELD_DRILL_SILVER_UPKEEP - 1 }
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
    expect(halted.state.factions[0]!.treasury.silver).toBe(FIELD_DRILL_SILVER_UPKEEP - 1);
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
    expect(campAfterDecay.masteryXp).toBe(200 - WORKSHOP_IDLE_DECAY);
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
    expect(xpWithout).toBe(3 * WORKSHOP_BASE_MASTERY_GAIN);

    let withGuildsState = applyCommand(
      peacefulBase,
      { type: "UNLOCK_TRADITION", factionId: "clan-bjorn", nodeId: "HEARTH_1" },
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
    expect(xpWith).toBe(3 * Math.floor((WORKSHOP_BASE_MASTERY_GAIN * 150) / 100));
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
            { type: "UNLOCK_SCIENCE" as const, factionId: "clan-bjorn", nodeId: "METAL_BOG_IRON" as const },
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
            { type: "UNLOCK_SCIENCE" as const, factionId: "clan-bjorn", nodeId: "SHIP_KARVE" as const }
          );
        } else if (t === 5) {
          commands.push({
            type: "UNLOCK_TRADITION" as const,
            factionId: "clan-bjorn",
            nodeId: "HEARTH_2" as const
          });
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
});
