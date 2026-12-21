import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  applyCommand,
  applyTurnBatch,
  buildSiegeAssaultInput,
  computeFactionCaptureRenownBonus,
  computeFactionCombatRenownBonusPct,
  computeFactionDecayGraceTurns,
  computeFactionDefenseBonusPct,
  computeFactionFieldDrillUpkeep,
  computeFactionFishingBonusPct,
  computeFactionGranaryCapBonus,
  computeFactionGarrisonRecoveryPerTurn,
  computeFactionHoldRenownBonus,
  computeFactionIronBonusPct,
  computeFactionNavalMpBonus,
  computeFactionPopCapBonus,
  computeFactionRaidLootBonusPct,
  computeFactionResearchPerTurn,
  computeFactionSiegeRamBonus,
  computeFactionStoneBonusPct,
  computeFactionThrallRevoltRelief,
  computeFactionTimberBonusPct,
  computeFactionTradeSilverBonusPct,
  computeFactionTrainingCap,
  computeFactionTrainingSpeedBonus,
  computeSettlementCapacity,
  computeSettlementYield,
  countUnlockableSciencesInTree,
  countUnlockableTraditionsInTree,
  createInitialState,
  decodeSaveFile,
  encodeSaveFile,
  getFactionAllYieldBonusPct,
  getFactionCohesionBonus,
  getFactionCropBonusPct,
  getFactionMasteryGainPct,
  getFactionWinterAttritionScalePct,
  getFactionWinterFoodReliefPct,
  getSciencePrereqsMet,
  getTraditionPrereqsMet,
  getWarbandTrainingStatus,
  HexMap,
  hexNeighbors,
  isLandPassable,
  loadSimWasm,
  resolveEconomyAndSeasonTurn,
  resolveWarbandExperienceTurn,
  SCIENCE_IDS,
  SCIENCE_SPECS,
  SCIENCE_TREES,
  SHIP_CLASS_RANK,
  TRADITION_IDS,
  TRADITION_SPECS,
  TRADITION_TREES,
  TWIN_FJORDS_MAP,
  unlockScienceNode,
  unlockTraditionNode,
  type FactionState,
  type GameState,
  type ScienceId,
  type TraditionId,
  type TurnEvent,
  type Warband
} from "../index.js";

const engineRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const wasmPath = path.join(engineRoot, "wasm", "raventide_sim_wasm.wasm");

function makeBaseState(): { state: GameState; map: HexMap } {
  const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);
  const state = createInitialState(
    {
      seed: 5501,
      mapId: TWIN_FJORDS_MAP.id,
      factions: [
        { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
        { id: "clan-astrid", name: "Clan Astrid", isHuman: false }
      ]
    },
    map
  );
  return { state, map };
}

function withFaction(
  state: GameState,
  patch: Partial<FactionState>,
  factionId = "clan-bjorn"
): GameState {
  return {
    ...state,
    factions: state.factions.map((f) => (f.id === factionId ? { ...f, ...patch } : f))
  };
}

describe("M5.5 Expanded Multi-Tree Progression System (72 nodes across 8 real trees)", () => {
  it("defines 72 total nodes across 8 distinct branching/converging trees with valid acyclic DAGs", () => {
    expect(TRADITION_TREES).toHaveLength(4);
    expect(SCIENCE_TREES).toHaveLength(4);
    expect(TRADITION_IDS).toHaveLength(36);
    expect(SCIENCE_IDS).toHaveLength(36);
    const totalNodes = TRADITION_IDS.length + SCIENCE_IDS.length;
    expect(totalNodes).toBeGreaterThanOrEqual(50);
    expect(totalNodes).toBeLessThanOrEqual(100);
    expect(totalNodes).toBe(72);

    let keystoneCount = 0;

    for (const tree of TRADITION_TREES) {
      expect(tree.nodeIds).toHaveLength(9);
      const seenSlots = new Set<string>();
      const childCount = new Map<TraditionId, number>();
      let convergenceNodes = 0;
      let treeKeystones = 0;

      for (const id of tree.nodeIds) {
        const spec = TRADITION_SPECS[id];
        expect(spec.branch).toBe(tree.id);
        expect(spec.tier).toBeGreaterThanOrEqual(1);
        expect(spec.tier).toBeLessThanOrEqual(5);
        expect(spec.row).toBeGreaterThanOrEqual(0);
        expect(spec.row).toBeLessThanOrEqual(2);
        const slotKey = `${spec.tier}:${spec.row}`;
        expect(seenSlots.has(slotKey)).toBe(false);
        seenSlots.add(slotKey);

        if (spec.tier === 1) {
          expect(spec.prereqs).toHaveLength(0);
          expect(spec.renownCost).toBeLessThanOrEqual(8);
        } else {
          expect(spec.prereqs.length).toBeGreaterThanOrEqual(1);
        }
        if (spec.prereqs.length >= 2) {
          convergenceNodes++;
        }
        if (spec.isKeystone) {
          keystoneCount++;
          treeKeystones++;
        }
        for (const p of spec.prereqs) {
          const pSpec = TRADITION_SPECS[p];
          expect(pSpec.branch).toBe(tree.id);
          expect(pSpec.tier).toBeLessThan(spec.tier);
          childCount.set(p, (childCount.get(p) ?? 0) + 1);
        }
      }

      expect(Math.max(...childCount.values())).toBeGreaterThanOrEqual(2);
      expect(convergenceNodes).toBeGreaterThanOrEqual(2);
      expect(treeKeystones).toBeGreaterThanOrEqual(2);
    }

    for (const tree of SCIENCE_TREES) {
      expect(tree.nodeIds).toHaveLength(9);
      const seenSlots = new Set<string>();
      const childCount = new Map<ScienceId, number>();
      let convergenceNodes = 0;
      let treeKeystones = 0;

      for (const id of tree.nodeIds) {
        const spec = SCIENCE_SPECS[id];
        expect(spec.branch).toBe(tree.id);
        expect(spec.tier).toBeGreaterThanOrEqual(1);
        expect(spec.tier).toBeLessThanOrEqual(5);
        expect(spec.row).toBeGreaterThanOrEqual(0);
        expect(spec.row).toBeLessThanOrEqual(2);
        const slotKey = `${spec.tier}:${spec.row}`;
        expect(seenSlots.has(slotKey)).toBe(false);
        seenSlots.add(slotKey);

        if (spec.tier === 1) {
          expect(spec.prereqs).toHaveLength(0);
          expect(spec.researchCost).toBeLessThanOrEqual(10);
        } else {
          expect(spec.prereqs.length).toBeGreaterThanOrEqual(1);
        }
        if (spec.prereqs.length >= 2) {
          convergenceNodes++;
        }
        if (spec.isKeystone) {
          keystoneCount++;
          treeKeystones++;
        }
        for (const p of spec.prereqs) {
          const pSpec = SCIENCE_SPECS[p];
          expect(pSpec.branch).toBe(tree.id);
          expect(pSpec.tier).toBeLessThan(spec.tier);
          childCount.set(p, (childCount.get(p) ?? 0) + 1);
        }
      }

      expect(Math.max(...childCount.values())).toBeGreaterThanOrEqual(2);
      expect(convergenceNodes).toBeGreaterThanOrEqual(2);
      expect(treeKeystones).toBeGreaterThanOrEqual(2);
    }

    expect(keystoneCount).toBeGreaterThanOrEqual(20);
  });

  it("enforces multi-prerequisite convergence unlocks and supports out-of-order batch unlocking", () => {
    const { state, map } = makeBaseState();
    const baseFaction = state.factions[0]!;

    // Unlocking SEA_2 requires BOTH SEA_TIDAL_LORE and SEA_FJORD_TOLLS
    let f = { ...baseFaction, renown: 500, research: 500 };
    f = unlockTraditionNode(f, "SEA_1");
    f = unlockTraditionNode(f, "SEA_TIDAL_LORE");
    expect(getTraditionPrereqsMet(f, "SEA_2")).toBe(false);
    expect(() => unlockTraditionNode(f, "SEA_2")).toThrow(/prerequisite/i);

    f = unlockTraditionNode(f, "SEA_FJORD_TOLLS");
    expect(getTraditionPrereqsMet(f, "SEA_2")).toBe(true);
    f = unlockTraditionNode(f, "SEA_2");
    expect(f.unlockedTraditions).toContain("SEA_2");

    // Unlocking SHIP_KNARR requires BOTH SHIP_KARVE and SHIP_HARBOR_CRANES
    f = unlockScienceNode(f, "SHIP_CLINKER");
    f = unlockScienceNode(f, "SHIP_KARVE");
    expect(getSciencePrereqsMet(f, "SHIP_KNARR")).toBe(false);
    expect(() => unlockScienceNode(f, "SHIP_KNARR")).toThrow(/prerequisite/i);
    f = unlockScienceNode(f, "SHIP_HARBOR_CRANES");
    expect(getSciencePrereqsMet(f, "SHIP_KNARR")).toBe(true);
    f = unlockScienceNode(f, "SHIP_KNARR");
    expect(f.unlockedShipClass).toBe("KNARR");

    // Out-of-order full 9-node tree unlock in a single simultaneous turn batch succeeds deterministically
    const richState = withFaction(state, { renown: 500, research: 500 });
    const res = applyTurnBatch(
      richState,
      {
        turn: 1,
        commands: [
          { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "METAL_MAIL_DANE_AXE" },
          { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "METAL_RIVETED_BOSSES" },
          { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "METAL_ANVIL_GUILDS" },
          { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "METAL_STEEL" },
          { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "METAL_PATTERN_WELD" },
          { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "METAL_BELLOWS" },
          { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "METAL_BOG_IRON" },
          { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "METAL_ORE_WASHING" },
          { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId: "METAL_CHARCOAL" }
        ]
      },
      map
    );
    const bjorn = res.state.factions.find((x) => x.id === "clan-bjorn")!;
    expect(bjorn.unlockedSciences).toHaveLength(9);
    expect(bjorn.unlockedGearTier).toBe(3);
  });

  it("allows unlocking a Tier 1 Tradition and Tier 1 Science after just 1 season", () => {
    const { state, map } = makeBaseState();
    const afterT1 = applyTurnBatch(
      state,
      {
        turn: 1,
        commands: [{ type: "RECORD_DEED", factionId: "clan-bjorn", renownDelta: 5 }]
      },
      map
    ).state;
    const f = afterT1.factions.find((x) => x.id === "clan-bjorn")!;
    expect(f.renown).toBeGreaterThanOrEqual(TRADITION_SPECS.SEA_1.renownCost);
    expect(f.research).toBeGreaterThanOrEqual(SCIENCE_SPECS.SHIP_CLINKER.researchCost);

    const unlocked = unlockScienceNode(unlockTraditionNode(f, "SEA_1"), "SHIP_CLINKER");
    expect(unlocked.unlockedTraditions).toEqual(["SEA_1"]);
    expect(unlocked.unlockedSciences).toEqual(["SHIP_CLINKER"]);
  });

  it("preserves exact M0-M4 baseline helper outputs when no nodes are unlocked", () => {
    const { state } = makeBaseState();
    const empty = state.factions[0]!;
    expect(computeFactionNavalMpBonus(empty)).toBe(0);
    expect(computeFactionTrainingSpeedBonus(empty)).toBe(0);
    expect(computeFactionTrainingCap(empty, "FIELD_DRILL")).toBe(120);
    expect(computeFactionTrainingCap(empty, "TRAINING_YARD")).toBe(200);
    expect(computeFactionTrainingCap(empty, "MEAD_HALL")).toBe(260);
    expect(computeFactionFieldDrillUpkeep(empty)).toBe(5);
    expect(computeFactionDecayGraceTurns(empty)).toBe(8);
    expect(computeFactionRaidLootBonusPct(empty)).toBe(0);
    expect(computeFactionCombatRenownBonusPct(empty)).toBe(0);
    expect(computeFactionCaptureRenownBonus(empty)).toBe(0);
    expect(getFactionCohesionBonus(empty)).toBe(0);
    expect(computeFactionHoldRenownBonus(empty, true)).toBe(0);
    expect(computeFactionThrallRevoltRelief(empty)).toBe(0);
    expect(getFactionWinterFoodReliefPct(empty)).toBe(0);
    expect(getFactionMasteryGainPct(empty)).toBe(100);
    expect(getFactionWinterAttritionScalePct(empty)).toBe(100);
    expect(getFactionAllYieldBonusPct(empty)).toBe(0);
    expect(getFactionCropBonusPct(empty)).toBe(0);
    expect(computeFactionFishingBonusPct(empty)).toBe(0);
    expect(computeFactionTimberBonusPct(empty)).toBe(0);
    expect(computeFactionIronBonusPct(empty)).toBe(0);
    expect(computeFactionStoneBonusPct(empty)).toBe(0);
    expect(computeFactionTradeSilverBonusPct(empty, true)).toBe(0);
    expect(computeFactionDefenseBonusPct(empty)).toBe(0);
    expect(computeFactionGranaryCapBonus(empty)).toBe(0);
    expect(computeFactionSiegeRamBonus(empty)).toBe(0);
    expect(computeFactionGarrisonRecoveryPerTurn(empty)).toBe(20);
    expect(computeFactionPopCapBonus(empty)).toBe(0);
    expect(computeFactionResearchPerTurn(empty, state.settlements)).toBe(12);
  });

  it("applies real incremental and keystone bonuses from every single one of the 8 trees", () => {
    const { state, map } = makeBaseState();
    const baseFaction = state.factions[0]!;
    const hold = state.settlements.find((s) => s.factionId === "clan-bjorn")!;

    // 1. Way of the Sea
    const fullSea: FactionState = {
      ...baseFaction,
      unlockedTraditions: [...TRADITION_TREES.find((t) => t.id === "SEA")!.nodeIds]
    };
    expect(computeFactionNavalMpBonus(fullSea)).toBe(24);
    expect(computeFactionTradeSilverBonusPct(fullSea, true)).toBe(15);
    expect(computeFactionTradeSilverBonusPct(fullSea, false)).toBe(0);
    expect(computeFactionFishingBonusPct(fullSea)).toBe(15);
    expect(computeFactionRaidLootBonusPct(fullSea)).toBe(5);
    expect(computeFactionCaptureRenownBonus(fullSea)).toBe(20);

    // 2. Way of the Axe
    const fullAxe: FactionState = {
      ...baseFaction,
      unlockedTraditions: [...TRADITION_TREES.find((t) => t.id === "AXE")!.nodeIds]
    };
    expect(computeFactionTrainingSpeedBonus(fullAxe)).toBe(8);
    expect(computeFactionFieldDrillUpkeep(fullAxe)).toBe(3);
    expect(computeFactionTrainingCap(fullAxe, "FIELD_DRILL")).toBe(135);
    expect(computeFactionTrainingCap(fullAxe, "TRAINING_YARD")).toBe(215);
    expect(computeFactionTrainingCap(fullAxe, "MEAD_HALL")).toBe(300);
    expect(computeFactionDecayGraceTurns(fullAxe)).toBe(10);
    expect(computeFactionRaidLootBonusPct(fullAxe)).toBe(25);
    expect(computeFactionCombatRenownBonusPct(fullAxe)).toBe(30);
    expect(computeFactionCaptureRenownBonus(fullAxe)).toBe(5);

    const wb = state.warbands.find((w) => w.id === "clan-bjorn-scout")!;
    const drillStatus = getWarbandTrainingStatus(
      { ...wb, fieldDrill: true },
      fullAxe,
      state.settlements
    );
    expect(drillStatus.capXp).toBe(135);
    expect(drillStatus.silverUpkeep).toBe(3);
    expect(drillStatus.gainPerTurn).toBe(28);

    // 3. Way of the Thing
    const fullThing: FactionState = {
      ...baseFaction,
      unlockedTraditions: [...TRADITION_TREES.find((t) => t.id === "THING")!.nodeIds]
    };
    expect(getFactionCohesionBonus(fullThing)).toBe(24);
    expect(computeFactionHoldRenownBonus(fullThing, true)).toBe(4);
    expect(computeFactionHoldRenownBonus(fullThing, false)).toBe(3);
    expect(computeFactionThrallRevoltRelief(fullThing)).toBe(15);
    expect(computeFactionPopCapBonus(fullThing)).toBe(10);
    expect(computeFactionTradeSilverBonusPct(fullThing, false)).toBe(5);
    expect(computeFactionResearchPerTurn(fullThing, state.settlements)).toBeGreaterThan(12);

    // 4. Way of the Hearth
    const fullHearth: FactionState = {
      ...baseFaction,
      unlockedTraditions: [...TRADITION_TREES.find((t) => t.id === "HEARTH")!.nodeIds]
    };
    expect(getFactionWinterFoodReliefPct(fullHearth)).toBe(25);
    expect(computeFactionGranaryCapBonus(fullHearth)).toBe(20);
    expect(getFactionMasteryGainPct(fullHearth)).toBe(190);
    expect(getFactionWinterAttritionScalePct(fullHearth)).toBe(37);
    expect(computeFactionPopCapBonus(fullHearth)).toBe(15);
    expect(computeFactionTimberBonusPct(fullHearth)).toBe(8);
    expect(getFactionCropBonusPct(fullHearth)).toBe(15);
    expect(getFactionAllYieldBonusPct(fullHearth)).toBe(10);

    // 5. Shipbuilding
    const fullShip: FactionState = {
      ...baseFaction,
      unlockedSciences: [...SCIENCE_TREES.find((t) => t.id === "SHIPBUILDING")!.nodeIds],
      unlockedShipClass: "DRAKKAR"
    };
    expect(computeFactionNavalMpBonus(fullShip)).toBe(19);
    expect(computeFactionTradeSilverBonusPct(fullShip, true)).toBe(21);
    expect(computeFactionTradeSilverBonusPct(fullShip, false)).toBe(14);
    expect(computeFactionTimberBonusPct(fullShip)).toBe(5);
    expect(computeFactionGranaryCapBonus(fullShip)).toBe(20);

    // 6. Metallurgy
    const fullMetal: FactionState = {
      ...baseFaction,
      unlockedSciences: [...SCIENCE_TREES.find((t) => t.id === "METALLURGY")!.nodeIds],
      unlockedGearTier: 3
    };
    expect(computeFactionIronBonusPct(fullMetal)).toBe(36);
    expect(computeFactionStoneBonusPct(fullMetal)).toBe(5);
    expect(getFactionMasteryGainPct(fullMetal)).toBe(135);
    expect(computeFactionTrainingSpeedBonus(fullMetal)).toBe(2);
    expect(computeFactionDefenseBonusPct(fullMetal)).toBe(4);
    expect(getFactionAllYieldBonusPct(fullMetal)).toBe(3);

    // 7. Engineering
    const fullEng: FactionState = {
      ...baseFaction,
      unlockedSciences: [...SCIENCE_TREES.find((t) => t.id === "ENGINEERING")!.nodeIds]
    };
    expect(computeFactionDefenseBonusPct(fullEng)).toBe(26);
    expect(computeFactionTimberBonusPct(fullEng)).toBe(5);
    expect(computeFactionStoneBonusPct(fullEng)).toBe(27);
    expect(computeFactionGranaryCapBonus(fullEng)).toBe(80);
    expect(computeFactionSiegeRamBonus(fullEng)).toBe(8);
    expect(computeFactionGarrisonRecoveryPerTurn(fullEng)).toBe(25);

    const engCap = computeSettlementCapacity(hold, fullEng);
    const baseCap = computeSettlementCapacity(hold, baseFaction);
    expect(engCap.defenseBonusPct - baseCap.defenseBonusPct).toBe(26);
    expect(engCap.granaryCap - baseCap.granaryCap).toBe(80);

    // 8. Agriculture & Lore
    const fullAgri: FactionState = {
      ...baseFaction,
      unlockedSciences: [...SCIENCE_TREES.find((t) => t.id === "AGRICULTURE")!.nodeIds]
    };
    expect(getFactionCropBonusPct(fullAgri)).toBe(25);
    expect(computeFactionResearchPerTurn(fullAgri, state.settlements)).toBeGreaterThan(15);
    expect(computeFactionGranaryCapBonus(fullAgri)).toBe(50);
    expect(computeFactionPopCapBonus(fullAgri)).toBe(15);
    expect(computeFactionNavalMpBonus(fullAgri)).toBe(10);
    expect(computeFactionGarrisonRecoveryPerTurn(fullAgri)).toBe(48);
    expect(computeFactionHoldRenownBonus(fullAgri, false)).toBe(1);
    expect(getFactionWinterAttritionScalePct(fullAgri)).toBe(50);

    const agriYield = computeSettlementYield(hold, "Summer", null, fullAgri);
    const baseYield = computeSettlementYield(hold, "Summer", null, baseFaction);
    expect(agriYield.foodProduced).toBeGreaterThan(baseYield.foodProduced);
    expect(agriYield.renown).toBeGreaterThan(baseYield.renown);

    // Siege assault integrates full ENG_SIEGE_CRAFT + ENG_HEAVY_RAMS (+8) reduction
    const enemyHold = state.settlements.find((s) => s.factionId === "clan-astrid")!;
    const testSiege = {
      id: "siege-test",
      settlementId: enemyHold.id,
      besiegerFactionId: "clan-bjorn",
      besiegerWarbandId: "clan-bjorn-hird",
      turnsUnderSiege: 0,
      rationing: "FULL" as const,
      rams: 1,
      towers: 0,
      coastalBlockaded: false
    };
    const siegeInput = buildSiegeAssaultInput(
      {
        ...withFaction(state, { unlockedSciences: fullEng.unlockedSciences }),
        sieges: [testSiege]
      },
      testSiege,
      map,
      "SHIELD_WALL",
      "SHIELD_WALL"
    );
    const baseSiegeInput = buildSiegeAssaultInput(
      {
        ...state,
        sieges: [testSiege]
      },
      testSiege,
      map,
      "SHIELD_WALL",
      "SHIELD_WALL"
    );
    expect(siegeInput.fortificationPct).toBeLessThan(baseSiegeInput.fortificationPct);
  });

  it("rejects tampered saves missing one of multiple prerequisites on convergence nodes", async () => {
    const wasm = await loadSimWasm(readFileSync(wasmPath));
    const { state } = makeBaseState();

    // Valid convergence unlock round-trips cleanly
    const validState = withFaction(state, {
      unlockedTraditions: ["SEA_1", "SEA_TIDAL_LORE", "SEA_FJORD_TOLLS", "SEA_2"],
      unlockedSciences: ["SHIP_CLINKER", "SHIP_KARVE", "SHIP_HARBOR_CRANES", "SHIP_KNARR"],
      unlockedShipClass: "KNARR"
    });
    const encoded = encodeSaveFile(wasm, validState);
    const decoded = decodeSaveFile(wasm, encoded);
    const decodedBjorn = decoded.state.factions.find((f) => f.id === "clan-bjorn")!;
    expect(decodedBjorn.unlockedTraditions).toContain("SEA_2");
    expect(decodedBjorn.unlockedSciences).toContain("SHIP_KNARR");

    // Tampered save missing SEA_FJORD_TOLLS (second prereq of SEA_2)
    const missingTradPrereq = withFaction(state, {
      unlockedTraditions: ["SEA_1", "SEA_TIDAL_LORE", "SEA_2"]
    });
    const encBadTrad = encodeSaveFile(wasm, missingTradPrereq);
    expect(() => decodeSaveFile(wasm, encBadTrad)).toThrow();

    // Tampered save missing SHIP_HARBOR_CRANES (second prereq of SHIP_KNARR)
    const missingSciPrereq = withFaction(state, {
      unlockedSciences: ["SHIP_CLINKER", "SHIP_KARVE", "SHIP_KNARR"],
      unlockedShipClass: "KNARR"
    });
    const encBadSci = encodeSaveFile(wasm, missingSciPrereq);
    expect(() => decodeSaveFile(wasm, encBadSci)).toThrow();

    // Tampered save with duplicate tradition IDs
    const dupTrad = withFaction(state, {
      unlockedTraditions: ["SEA_1", "SEA_1"] as TraditionId[]
    });
    expect(() => decodeSaveFile(wasm, encodeSaveFile(wasm, dupTrad))).toThrow();

    // Tampered save with unknown tradition ID
    const unknownTrad = withFaction(state, {
      unlockedTraditions: ["SEA_UNKNOWN_NODE" as TraditionId]
    });
    expect(() => decodeSaveFile(wasm, encodeSaveFile(wasm, unknownTrad))).toThrow();

    // Tampered save with duplicate science IDs
    const dupSci = withFaction(state, {
      unlockedSciences: ["SHIP_CLINKER", "SHIP_CLINKER"] as ScienceId[]
    });
    expect(() => decodeSaveFile(wasm, encodeSaveFile(wasm, dupSci))).toThrow();

    // Tampered save with unknown science ID
    const unknownSci = withFaction(state, {
      unlockedSciences: ["SHIP_UNKNOWN_NODE" as ScienceId]
    });
    expect(() => decodeSaveFile(wasm, encodeSaveFile(wasm, unknownSci))).toThrow();

    // Tampered save with mismatched unlockedGearTier (too low for METAL_BOG_IRON)
    const badGearLow = withFaction(state, {
      unlockedSciences: ["METAL_CHARCOAL", "METAL_BOG_IRON"],
      unlockedGearTier: 0
    });
    expect(() => decodeSaveFile(wasm, encodeSaveFile(wasm, badGearLow))).toThrow();

    // Tampered save with mismatched unlockedGearTier (spoofed higher than unlocked sciences)
    const badGearHigh = withFaction(state, {
      unlockedSciences: ["METAL_CHARCOAL"],
      unlockedGearTier: 2
    });
    expect(() => decodeSaveFile(wasm, encodeSaveFile(wasm, badGearHigh))).toThrow();

    // Tampered save with mismatched unlockedShipClass (too low for SHIP_KARVE)
    const badShipLow = withFaction(state, {
      unlockedSciences: ["SHIP_CLINKER", "SHIP_KARVE"],
      unlockedShipClass: "COASTAL"
    });
    expect(() => decodeSaveFile(wasm, encodeSaveFile(wasm, badShipLow))).toThrow();

    // Tampered save with mismatched unlockedShipClass (spoofed DRAKKAR without SHIP_DRAKKAR)
    const badShipHigh = withFaction(state, {
      unlockedSciences: ["SHIP_CLINKER", "SHIP_KARVE", "SHIP_HARBOR_CRANES", "SHIP_KNARR"],
      unlockedShipClass: "DRAKKAR"
    });
    expect(() => decodeSaveFile(wasm, encodeSaveFile(wasm, badShipHigh))).toThrow();
  });

  it("awards non-zero combat and pillage renown bonuses for solo AXE_SKALD_BOASTS (+10%) without AXE_3", () => {
    const { state, map } = makeBaseState();
    const bjornHird = state.warbands.find((w) => w.id === "clan-bjorn-hird")!;
    const astridHold = state.settlements.find((s) => s.factionId === "clan-astrid")!;
    const adjBattleTile = hexNeighbors(bjornHird.coord).find((c) => {
      const t = map.getTile(c);
      return t !== undefined && isLandPassable(t);
    })!;
    const adjPillageTile = hexNeighbors(astridHold.coord).find((c) => {
      const t = map.getTile(c);
      return t !== undefined && isLandPassable(t);
    })!;

    const soloSkaldTrads: readonly TraditionId[] = [
      "AXE_1",
      "AXE_IRON_SPOILS",
      "AXE_SKALD_BOASTS"
    ];
    const stackedAxeTrads: readonly TraditionId[] = [
      ...TRADITION_TREES.find((t) => t.id === "AXE")!.nodeIds
    ];

    const runBattle = (
      trads: readonly TraditionId[],
      winner: "ATTACKER" | "DEFENDER" | "DRAW"
    ): GameState => {
      const battleState: GameState = {
        ...withFaction(state, { renown: 100, unlockedTraditions: trads }),
        warbands: state.warbands.map((w) =>
          w.id === "clan-astrid-hird" ? { ...w, coord: adjBattleTile } : w
        )
      };
      const atk = battleState.warbands.find((w) => w.id === "clan-bjorn-hird")!;
      const def = battleState.warbands.find((w) => w.id === "clan-astrid-hird")!;
      return applyCommand(
        battleState,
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
        map
      ).state;
    };

    // Solo AXE_SKALD_BOASTS (+10%): win 8 -> 9, draw 4 -> 5
    const soloWin = runBattle(soloSkaldTrads, "ATTACKER");
    expect(soloWin.factions.find((f) => f.id === "clan-bjorn")!.renown).toBe(109);
    const soloDraw = runBattle(soloSkaldTrads, "DRAW");
    expect(soloDraw.factions.find((f) => f.id === "clan-bjorn")!.renown).toBe(105);

    // Stacked AXE_SKALD_BOASTS + AXE_3 (+30%): win 8 -> 10, draw 4 -> 5
    const stackedWin = runBattle(stackedAxeTrads, "ATTACKER");
    expect(stackedWin.factions.find((f) => f.id === "clan-bjorn")!.renown).toBe(110);
    const stackedDraw = runBattle(stackedAxeTrads, "DRAW");
    expect(stackedDraw.factions.find((f) => f.id === "clan-bjorn")!.renown).toBe(105);

    // Solo AXE_SKALD_BOASTS pillage renown: 5 -> 6
    const pillageSolo = applyCommand(
      {
        ...withFaction(state, { renown: 100, unlockedTraditions: soloSkaldTrads }),
        warbands: state.warbands.map((w) =>
          w.id === "clan-bjorn-hird" ? { ...w, coord: adjPillageTile } : w
        )
      },
      {
        type: "PILLAGE_SETTLEMENT",
        factionId: "clan-bjorn",
        warbandId: "clan-bjorn-hird",
        settlementId: astridHold.id
      },
      map
    ).state;
    expect(pillageSolo.factions.find((f) => f.id === "clan-bjorn")!.renown).toBe(106);
  });

  it("scales solo THING_BOND_COURTS (+5%) scholar research from 12 to 13 via rounding", () => {
    const { state } = makeBaseState();
    const baseFaction = state.factions[0]!;

    const soloBondCourts: FactionState = {
      ...baseFaction,
      unlockedTraditions: ["THING_1", "THING_OATH_RINGS", "THING_BOND_COURTS"]
    };
    expect(computeFactionResearchPerTurn(soloBondCourts, state.settlements)).toBe(13);

    const bondAndChronicles: FactionState = {
      ...baseFaction,
      unlockedTraditions: [
        "THING_1",
        "THING_OATH_RINGS",
        "THING_FREEMAN_CHARTER",
        "THING_BOND_COURTS",
        "THING_2",
        "THING_SKALD_CHRONICLES"
      ]
    };
    expect(computeFactionResearchPerTurn(bondAndChronicles, state.settlements)).toBe(14);

    const fullAgri: FactionState = {
      ...baseFaction,
      unlockedSciences: [...SCIENCE_TREES.find((t) => t.id === "AGRICULTURE")!.nodeIds]
    };
    expect(computeFactionResearchPerTurn(fullAgri, state.settlements)).toBe(16);
  });

  it("enforces monotonic unlockedShipClass rank in unlockScienceNode", () => {
    expect(SHIP_CLASS_RANK).toEqual({
      COASTAL: 0,
      KARVE: 1,
      KNARR: 2,
      DRAKKAR: 3
    });
    const { state } = makeBaseState();
    const factionWithHigherShip: FactionState = {
      ...state.factions.find((f) => f.id === "clan-bjorn")!,
      research: 100,
      unlockedSciences: ["SHIP_CLINKER"],
      unlockedShipClass: "DRAKKAR"
    };
    const afterKarve = unlockScienceNode(factionWithHigherShip, "SHIP_KARVE");
    expect(afterKarve.unlockedShipClass).toBe("DRAKKAR");
  });

  it("integrates AXE_VETERAN_MEMORY 10-turn decay grace and 4/3-silver Field Drill upkeep in resolveWarbandExperienceTurn", () => {
    const { state } = makeBaseState();
    const baseFaction = state.factions.find((f) => f.id === "clan-bjorn")!;
    const scout = state.warbands.find((w) => w.id === "clan-bjorn-scout")!;

    // 1. AXE_VETERAN_MEMORY extends grace to 10 turns: no decay on turns 9 & 10, decays on turn 11
    const veteranMemoryFaction: FactionState = {
      ...baseFaction,
      unlockedTraditions: [
        "AXE_1",
        "AXE_MARCH_CADENCE",
        "AXE_IRON_SPOILS",
        "AXE_SPEAR_WALL_DRILL",
        "AXE_2",
        "AXE_VETERAN_MEMORY"
      ]
    };
    let wb: Warband = {
      ...scout,
      fieldDrill: false,
      regiments: scout.regiments.map((r) => ({
        ...r,
        xp: 200,
        peakRank: 2 as const,
        turnsSinceCombat: 8
      }))
    };

    // Turn 9 (turnsSinceCombat 8 -> 9): no decay
    const events9: TurnEvent[] = [];
    const fMap9 = new Map([[veteranMemoryFaction.id, veteranMemoryFaction]]);
    wb = resolveWarbandExperienceTurn(9, fMap9, state.settlements, [wb], events9)[0]!;
    expect(wb.regiments[0]!.turnsSinceCombat).toBe(9);
    expect(wb.regiments[0]!.xp).toBe(200);
    expect(events9.some((e) => e.kind === "XP_DECAY")).toBe(false);

    // Turn 10 (turnsSinceCombat 9 -> 10): still within 10-turn grace, no decay
    const events10: TurnEvent[] = [];
    const fMap10 = new Map([[veteranMemoryFaction.id, veteranMemoryFaction]]);
    wb = resolveWarbandExperienceTurn(10, fMap10, state.settlements, [wb], events10)[0]!;
    expect(wb.regiments[0]!.turnsSinceCombat).toBe(10);
    expect(wb.regiments[0]!.xp).toBe(200);
    expect(events10.some((e) => e.kind === "XP_DECAY")).toBe(false);

    // Turn 11 (turnsSinceCombat 10 -> 11): exceeds 10-turn grace, decays by 8
    const events11: TurnEvent[] = [];
    const fMap11 = new Map([[veteranMemoryFaction.id, veteranMemoryFaction]]);
    wb = resolveWarbandExperienceTurn(11, fMap11, state.settlements, [wb], events11)[0]!;
    expect(wb.regiments[0]!.turnsSinceCombat).toBe(11);
    expect(wb.regiments[0]!.xp).toBe(192);
    expect(events11.some((e) => e.kind === "XP_DECAY")).toBe(true);

    // 2. Field Drill upkeep: 4 silver with AXE_MARCH_CADENCE alone, 3 silver with AXE_MARCH_CADENCE + AXE_VETERAN_MEMORY
    const cadenceFaction: FactionState = {
      ...baseFaction,
      treasury: { ...baseFaction.treasury, silver: 50 },
      unlockedTraditions: ["AXE_1", "AXE_MARCH_CADENCE"]
    };
    const drillingScout = { ...scout, fieldDrill: true };
    const fMapCadence = new Map([[cadenceFaction.id, cadenceFaction]]);
    resolveWarbandExperienceTurn(1, fMapCadence, state.settlements, [drillingScout], []);
    expect(fMapCadence.get(cadenceFaction.id)!.treasury.silver).toBe(46);

    const bothFaction: FactionState = {
      ...veteranMemoryFaction,
      treasury: { ...baseFaction.treasury, silver: 50 }
    };
    const fMapBoth = new Map([[bothFaction.id, bothFaction]]);
    resolveWarbandExperienceTurn(1, fMapBoth, state.settlements, [drillingScout], []);
    expect(fMapBoth.get(bothFaction.id)!.treasury.silver).toBe(47);
  });

  it("integrates popCap bonus, garrison recovery, and non-zero stacked winter attrition in resolveEconomyAndSeasonTurn", () => {
    const { state } = makeBaseState();
    const baseFaction = state.factions.find((f) => f.id === "clan-bjorn")!;
    const hold = state.settlements.find((s) => s.factionId === "clan-bjorn")!;
    const scout = state.warbands.find((w) => w.id === "clan-bjorn-scout")!;

    // Stacked winter attrition: HEARTH_PEAT_FIRES + HEARTH_3 + AGRI_HERBAL_MED (scale = 18%)
    // Base winter attrition = 5% -> scaledBp = 90 (0.9%) -> still inflicts >= 1 casualty (not 0 immunity)
    const maxWinterResFaction: FactionState = {
      ...baseFaction,
      unlockedTraditions: [
        ...TRADITION_TREES.find((t) => t.id === "HEARTH")!.nodeIds,
        "THING_1",
        "THING_OATH_RINGS",
        "THING_FREEMAN_CHARTER",
        "THING_2",
        "THING_THRALL_MANUMISSION"
      ],
      unlockedSciences: [
        ...SCIENCE_TREES.find((t) => t.id === "AGRICULTURE")!.nodeIds,
        "ENG_EARTHWORKS",
        "ENG_PALISADES",
        "ENG_GATEHOUSES",
        "ENG_WATCH_BEACONS"
      ]
    };

    // PopCap: base Longhouse 240 + THING_THRALL_MANUMISSION (10) + HEARTH_PEAT_FIRES (15) + AGRI_BARN_CELLARS (15) = 280
    expect(computeFactionPopCapBonus(maxWinterResFaction)).toBe(40);
    // Garrison recovery: base 20 + ENG_WATCH_BEACONS (5) + AGRI_HERB_GARDENS (8) + AGRI_HERBAL_MED (20) = 53
    expect(computeFactionGarrisonRecoveryPerTurn(maxWinterResFaction)).toBe(53);

    const testHold = {
      ...hold,
      karls: 255,
      thralls: 0,
      refugees: 0,
      food: 180,
      cohesion: 80,
      garrisonCasualties: 60
    };
    const outsideScout = {
      ...scout,
      regiments: scout.regiments.map((r) => ({ ...r, count: 80, maxCount: 100 }))
    };

    const events: TurnEvent[] = [];
    const fMap = new Map([[maxWinterResFaction.id, maxWinterResFaction]]);
    const resolved = resolveEconomyAndSeasonTurn(
      4,
      "Winter",
      "Spring",
      fMap,
      [testHold],
      [outsideScout],
      events
    );

    const nextHold = resolved.settlements[0]!;
    // Without popCap bonus, karls would be clamped down to 240; with +40 bonus (cap 280), karls grows above 255!
    expect(nextHold.karls).toBeGreaterThan(255);
    expect(nextHold.karls).toBeLessThanOrEqual(280);
    // Garrison casualties reduced by 53 (60 -> 7)
    expect(nextHold.garrisonCasualties).toBe(7);

    // Stacked winter attrition still inflicts >= 1 casualty and emits WINTER_ATTRITION
    const nextScout = resolved.warbands[0]!;
    expect(nextScout.regiments[0]!.count).toBe(79);
    expect(events.some((e) => e.kind === "WINTER_ATTRITION")).toBe(true);

    // HEARTH_PEAT_FIRES alone (scale = 75 -> 3.75%): on 120 count -> floor(120 * 375 / 10000) = 4 (not double-truncated 3)
    const peatOnlyFaction: FactionState = {
      ...baseFaction,
      unlockedTraditions: ["HEARTH_1", "HEARTH_SALT_CURING", "HEARTH_PEAT_FIRES"]
    };
    const bigWb = {
      ...scout,
      regiments: [{ ...scout.regiments[0]!, count: 120, maxCount: 120 }]
    };
    const peatEvents: TurnEvent[] = [];
    const peatResolved = resolveEconomyAndSeasonTurn(
      4,
      "Winter",
      "Spring",
      new Map([[peatOnlyFaction.id, peatOnlyFaction]]),
      [hold],
      [bigWb],
      peatEvents
    );
    expect(peatResolved.warbands[0]!.regiments[0]!.count).toBe(116);
  });

  it("counts unlockable traditions and sciences per tree accurately", () => {
    const { state } = makeBaseState();
    const baseFaction = state.factions[0]!;

    // Zero resources -> 0 unlockable
    const poor = { ...baseFaction, renown: 0, research: 0 };
    expect(countUnlockableTraditionsInTree(poor, "SEA")).toBe(0);
    expect(countUnlockableSciencesInTree(poor, "SHIPBUILDING")).toBe(0);

    // Enough for Tier 1 -> 1 unlockable in each branch
    const tier1Ready = { ...baseFaction, renown: 10, research: 10 };
    expect(countUnlockableTraditionsInTree(tier1Ready, "SEA")).toBe(1);
    expect(countUnlockableTraditionsInTree(tier1Ready, "AXE")).toBe(1);
    expect(countUnlockableSciencesInTree(tier1Ready, "SHIPBUILDING")).toBe(1);
    expect(countUnlockableSciencesInTree(tier1Ready, "METALLURGY")).toBe(1);

    // After unlocking root SEA_1 & SHIP_CLINKER with rich resources -> 2 Tier-2 branch children unlockable
    const richBranching: FactionState = {
      ...baseFaction,
      renown: 50,
      research: 50,
      unlockedTraditions: ["SEA_1"],
      unlockedSciences: ["SHIP_CLINKER"]
    };
    expect(countUnlockableTraditionsInTree(richBranching, "SEA")).toBe(2);
    expect(countUnlockableSciencesInTree(richBranching, "SHIPBUILDING")).toBe(2);

    // Full tree unlocked -> 0 unlockable
    const fullSeaAndShip: FactionState = {
      ...baseFaction,
      renown: 999,
      research: 999,
      unlockedTraditions: [...TRADITION_TREES.find((t) => t.id === "SEA")!.nodeIds],
      unlockedSciences: [...SCIENCE_TREES.find((t) => t.id === "SHIPBUILDING")!.nodeIds],
      unlockedShipClass: "DRAKKAR"
    };
    expect(countUnlockableTraditionsInTree(fullSeaAndShip, "SEA")).toBe(0);
    expect(countUnlockableSciencesInTree(fullSeaAndShip, "SHIPBUILDING")).toBe(0);
  });

  it("sums timber + thrallTimber before scaling and applies allYieldPct + tradeBonusPct additively to silver", () => {
    const { state } = makeBaseState();
    const baseFaction = state.factions.find((f) => f.id === "clan-bjorn")!;
    const hold = state.settlements.find((s) => s.factionId === "clan-bjorn")!;

    const comboFaction: FactionState = {
      ...baseFaction,
      unlockedTraditions: [
        ...TRADITION_TREES.find((t) => t.id === "HEARTH")!.nodeIds,
        ...TRADITION_TREES.find((t) => t.id === "SEA")!.nodeIds
      ]
    };
    const comboHold = { ...hold, karls: 192, thralls: 25, hasHarbor: true, buildings: [] };
    const preview = computeSettlementYield(comboHold, "Spring", null, comboFaction);
    expect(preview.timber).toBe(34);
    expect(preview.silver).toBe(65);
  });
});
