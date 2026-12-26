import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { collectTribute } from "../systems/villages.js";
import {
  applyCommand,
  applyTurnBatch,
  buildSiegeAssaultInput,
  buildSiegeEquipment,
  computeEffectiveBuildTurns,
  pillageSettlement,
  TsBotPlanner,
  computeEffectiveBuildingCost,
  computeEffectiveCovertCooldown,
  computeEffectiveCovertCost,
  computeEffectiveFoundingCooldown,
  computeEffectivePillageCooldown,
  computeEffectiveRecruitCost,
  computeEffectiveSiegeEquipmentCost,
  computeFactionCaptureRenownBonus,
  computeFactionCombatRenownBonusPct,
  computeFactionCovertBonuses,
  computeFactionDecayGraceTurns,
  computeFactionDefenseBonusPct,
  computeFactionDiplomacyBonuses,
  computeFactionDiplomacyTradeBonusPct,
  computeFactionExpeditionBonuses,
  computeFactionFeastBonuses,
  computeFactionFieldDrillUpkeep,
  computeFactionFishingBonusPct,
  computeFactionGranaryCapBonus,
  computeFactionGarrisonRecoveryPerTurn,
  computeFactionHoldRenownBonus,
  computeFactionIronBonusPct,
  computeFactionLandMpBonus,
  computeFactionNavalMpBonus,
  computeFactionPopCapBonus,
  computeFactionPopGrowthBonusPct,
  computeFactionPostBattleXpBonusPct,
  computeFactionRaidLootBonusPct,
  computeFactionRecruitCostDiscountPct,
  computeFactionRecruitStartXp,
  computeFactionResearchPerTurn,
  computeFactionSiegeBonuses,
  computeFactionSiegeRamBonus,
  computeFactionStoneBonusPct,
  computeFactionThrallRevoltRelief,
  computeFactionTimberBonusPct,
  computeFactionTradeSilverBonusPct,
  computeFactionTrainingCap,
  computeFactionTrainingSpeedBonus,
  computeFactionVillageBonuses,
  computeFactionVisionBonus,
  computeFactionVoyageBonuses,
  computeFactionWarbandMpBonus,
  computeFactionWinterDisasterBonuses,
  computeFactionWorkshopOutputBonusPct,
  computeFeastCost,
  computeSettlementCapacity,
  computeSettlementYield,
  computeSiegeFoodDrain,
  computeVoyageDuration,
  computeVoyageLostPct,
  countUnlockableSciencesInTree,
  countUnlockableTraditionsInTree,
  createInitialState,
  decodeSaveFile,
  encodeSaveFile,
  getEffectiveSiegeEquipmentMaxCount,
  getExpeditionRange,
  getFactionAllYieldBonusPct,
  getFactionCohesionBonus,
  getFactionCropBonusPct,
  getFactionMasteryGainPct,
  getFactionWinterAttritionScalePct,
  getFactionWinterFoodReliefPct,
  getFoundingCost,
  getRequiredPrereqCount,
  getScienceIdForShipClass,
  getSciencePrereqsMet,
  getTraditionPrereqsMet,
  getWarbandTrainingStatus,
  hasFastAssimilation,
  HexMap,
  hexNeighbors,
  isLandPassable,
  isSeaIced,
  loadSimWasm,
  resolveEconomyAndSeasonTurn,
  resolveWarbandExperienceTurn,
  SCIENCE_IDS,
  SCIENCE_SPECS,
  SCIENCE_TREES,
  seasonalShare,
  SHIP_CLASS_RANK,
  startRecruitment,
  startSettlementConstruction,
  TRADITION_IDS,
  TRADITION_SPECS,
  TRADITION_TREES,
  TWIN_FJORDS_MAP,
  unlockScienceNode,
  unlockTraditionNode,
  type FactionState,
  type GameState,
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

function minNodesToUnlock<T extends string>(
  target: T,
  specs: Readonly<Record<T, { readonly prereqs: readonly T[]; readonly minPrereqs?: number }>>
): number {
  const memo = new Map<T, Set<T>>();
  const solve = (id: T): Set<T> => {
    const cached = memo.get(id);
    if (cached) return cached;
    const spec = specs[id];
    const req = getRequiredPrereqCount(spec);
    if (req === 0) {
      const s = new Set<T>([id]);
      memo.set(id, s);
      return s;
    }
    // Enumerate combinations of size `req` from spec.prereqs and pick smallest union
    const parentSets = spec.prereqs.map((p) => solve(p));
    let best: Set<T> | null = null;
    const choose = (start: number, picked: Set<T>[]) => {
      if (picked.length === req) {
        const union = new Set<T>([id]);
        for (const ps of picked) for (const x of ps) union.add(x);
        if (!best || union.size < best.size) best = union;
        return;
      }
      for (let i = start; i < parentSets.length; i++) {
        picked.push(parentSets[i]!);
        choose(i + 1, picked);
        picked.pop();
      }
    };
    choose(0, []);
    memo.set(id, best!);
    return best!;
  };
  return solve(target).size;
}

describe("Redesigned 6-Tree Vertical Multi-Path Progression System (102 nodes across 6 deep trees)", () => {
  it("defines 3 Tradition trees and 3 Science trees (17 nodes each, 102 total) with strict adjacent-tier 7x3 DAGs", () => {
    expect(TRADITION_TREES).toHaveLength(3);
    expect(SCIENCE_TREES).toHaveLength(3);
    expect(TRADITION_TREES.map((t) => t.id)).toEqual(["RAIDER", "THING", "HEARTH"]);
    expect(SCIENCE_TREES.map((t) => t.id)).toEqual(["SEAFARING", "WARCRAFT", "STEWARDSHIP"]);
    expect(TRADITION_IDS).toHaveLength(51);
    expect(SCIENCE_IDS).toHaveLength(51);
    expect(TRADITION_IDS.length + SCIENCE_IDS.length).toBe(102);

    const checkTrees = <T extends string>(
      trees: readonly {
        readonly id: string;
        readonly lanes: readonly { readonly id: string; readonly label: string }[];
        readonly nodeIds: readonly T[];
      }[],
      specs: Readonly<
        Record<
          T,
          {
            readonly branch: string;
            readonly tier: number;
            readonly col: number;
            readonly prereqs: readonly T[];
            readonly minPrereqs?: number;
            readonly nodeRole: string;
            readonly isKeystone: boolean;
          }
        >
      >
    ) => {
      for (const tree of trees) {
        expect(tree.lanes).toHaveLength(3);
        expect(tree.nodeIds).toHaveLength(17);
        const seenSlots = new Set<string>();
        let keystones = 0;
        let branchCapstones = 0;
        let apexCapstones = 0;
        let apexId: T | null = null;

        for (const id of tree.nodeIds) {
          const spec = specs[id];
          expect(spec.branch).toBe(tree.id);
          expect(spec.tier).toBeGreaterThanOrEqual(1);
          expect(spec.tier).toBeLessThanOrEqual(7);
          expect(spec.col).toBeGreaterThanOrEqual(0);
          expect(spec.col).toBeLessThanOrEqual(2);
          const slot = `${spec.tier}:${spec.col}`;
          expect(seenSlots.has(slot)).toBe(false);
          seenSlots.add(slot);

          if (spec.tier === 1) {
            expect(spec.col).toBe(1);
            expect(spec.prereqs).toHaveLength(0);
          } else {
            expect(spec.prereqs.length).toBeGreaterThanOrEqual(1);
          }
          const req = getRequiredPrereqCount(spec);
          if (spec.prereqs.length > 0) {
            expect(req).toBeGreaterThanOrEqual(1);
            expect(req).toBeLessThanOrEqual(spec.prereqs.length);
          }

          // Strict adjacent-tier edges: no tier-skipping arrows behind cards
          for (const p of spec.prereqs) {
            const pSpec = specs[p];
            expect(pSpec.branch).toBe(tree.id);
            expect(pSpec.tier).toBe(spec.tier - 1);
          }

          if (spec.nodeRole === "keystone") keystones++;
          if (spec.nodeRole === "branch_capstone") {
            branchCapstones++;
            expect(spec.tier).toBe(6);
            expect(minNodesToUnlock(id, specs)).toBe(6);
          }
          if (spec.nodeRole === "apex_capstone") {
            apexCapstones++;
            apexId = id;
            expect(spec.tier).toBe(7);
            expect(spec.col).toBe(1);
            expect(spec.prereqs).toHaveLength(3);
            expect(req).toBe(2);
          }
          expect(spec.isKeystone).toBe(spec.nodeRole !== "standard");
        }

        expect(keystones).toBe(3);
        expect(branchCapstones).toBe(3);
        expect(apexCapstones).toBe(1);
        // Reaching Tier 7 Apex genuinely requires committing down 2 full lanes (>= 10 nodes)
        expect(minNodesToUnlock(apexId!, specs)).toBeGreaterThanOrEqual(10);
      }
    };

    checkTrees(TRADITION_TREES, TRADITION_SPECS);
    checkTrees(SCIENCE_TREES, SCIENCE_SPECS);
  });

  it("enforces minPrereqs OR-pivots at Tier 4, 2-of-3 Tier 7 Apex gating, and strict Gear/Ship tier ordering", () => {
    const { state } = makeBaseState();
    let f: FactionState = { ...state.factions[0]!, renown: 1000, research: 1000 };

    // 1. Flexible Tier 3 -> Tier 4 OR-pivot in Way of the Raider:
    // Unlocking RAID_HUSKARL_OATH via Col 1 (RAID_SKALD_BOASTS) works WITHOUT Col 0!
    f = unlockTraditionNode(f, "RAID_SHIELD_DRILL");
    f = unlockTraditionNode(f, "RAID_IRON_SPOILS");
    f = unlockTraditionNode(f, "RAID_SKALD_BOASTS");
    expect(getTraditionPrereqsMet(f, "RAID_HUSKARL_OATH")).toBe(true);
    expect(getTraditionPrereqsMet(f, "RAID_DRAGON_PROWS")).toBe(true);
    expect(getTraditionPrereqsMet(f, "RAID_OPEN_WATERS")).toBe(true);
    f = unlockTraditionNode(f, "RAID_HUSKARL_OATH");
    f = unlockTraditionNode(f, "RAID_VETERAN_MEMORY");
    f = unlockTraditionNode(f, "RAID_IMMORTAL_HIRD");

    // 1 branch capstone is NOT enough for Tier 7 Apex (requires ANY 2 of 3)
    expect(getTraditionPrereqsMet(f, "RAID_GREAT_HEATHEN_ARMY")).toBe(false);
    expect(() => unlockTraditionNode(f, "RAID_GREAT_HEATHEN_ARMY")).toThrow(/any 2 of/i);

    // Complete a 2nd branch capstone -> Tier 7 Apex becomes unlockable WITHOUT the 3rd branch!
    f = unlockTraditionNode(f, "RAID_DRAGON_PROWS");
    f = unlockTraditionNode(f, "RAID_PLUNDER_PACT");
    f = unlockTraditionNode(f, "RAID_COASTAL_TERROR");
    expect(getTraditionPrereqsMet(f, "RAID_GREAT_HEATHEN_ARMY")).toBe(true);
    f = unlockTraditionNode(f, "RAID_GREAT_HEATHEN_ARMY");
    expect(f.unlockedTraditions).toContain("RAID_GREAT_HEATHEN_ARMY");
    expect(f.unlockedTraditions).not.toContain("RAID_SEA_KING_FURY");

    // 2. Strict Gear T1 -> T2 -> T3 gating: cannot unlock METAL_STEEL via Col 1 (METAL_BELLOWS)
    let g: FactionState = { ...state.factions[0]!, research: 1000 };
    g = unlockScienceNode(g, "METAL_CHARCOAL");
    g = unlockScienceNode(g, "METAL_ORE_WASHING");
    g = unlockScienceNode(g, "METAL_BELLOWS");
    expect(getSciencePrereqsMet(g, "METAL_STEEL")).toBe(false);
    expect(() => unlockScienceNode(g, "METAL_STEEL")).toThrow(/prerequisite/i);

    // 3. Strict Ship Karve -> Drakkar gating: cannot unlock SHIP_WOOL_SAILS via Col 1 (SHIP_PINE_TAR)
    g = unlockScienceNode(g, "SHIP_CLINKER");
    g = unlockScienceNode(g, "SHIP_HARBOR_CRANES");
    g = unlockScienceNode(g, "SHIP_PINE_TAR");
    expect(getSciencePrereqsMet(g, "SHIP_WOOL_SAILS")).toBe(false);
    expect(getScienceIdForShipClass("KARVE")).toBe("SHIP_KARVE");
    expect(getScienceIdForShipClass("KNARR")).toBe("SHIP_KNARR");
    expect(getScienceIdForShipClass("DRAKKAR")).toBe("SHIP_DRAKKAR");
  });

  it("preserves exact M0-M4 neutral baseline helper outputs when no nodes are unlocked", () => {
    const { state } = makeBaseState();
    const empty = state.factions[0]!;
    expect(computeFactionLandMpBonus(empty)).toBe(0);
    expect(computeFactionNavalMpBonus(empty)).toBe(0);
    expect(computeFactionWarbandMpBonus(empty, false)).toBe(0);
    expect(computeFactionWarbandMpBonus(empty, true)).toBe(0);
    expect(computeFactionVisionBonus(empty)).toBe(0);
    expect(computeFactionRecruitStartXp(empty)).toBe(0);
    expect(computeFactionRecruitCostDiscountPct(empty)).toEqual({ silverPct: 0, ironPct: 0 });
    expect(computeFactionPostBattleXpBonusPct(empty)).toBe(0);
    expect(computeFactionTrainingSpeedBonus(empty)).toBe(0);
    expect(computeFactionTrainingCap(empty, "FIELD_DRILL")).toBe(120);
    expect(computeFactionTrainingCap(empty, "TRAINING_YARD")).toBe(200);
    expect(computeFactionTrainingCap(empty, "MEAD_HALL")).toBe(260);
    expect(computeFactionFieldDrillUpkeep(empty)).toBe(5);
    expect(computeFactionDecayGraceTurns(empty)).toBe(24);
    expect(computeFactionRaidLootBonusPct(empty)).toBe(0);
    expect(computeFactionCombatRenownBonusPct(empty)).toBe(0);
    expect(computeFactionCaptureRenownBonus(empty)).toBe(0);
    expect(getFactionCohesionBonus(empty)).toBe(0);
    expect(computeFactionHoldRenownBonus(empty, true)).toBe(0);
    expect(computeFactionThrallRevoltRelief(empty)).toBe(0);
    expect(getFactionWinterFoodReliefPct(empty)).toBe(0);
    expect(getFactionMasteryGainPct(empty)).toBe(100);
    expect(computeFactionWorkshopOutputBonusPct(empty)).toBe(0);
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
    expect(computeFactionPopGrowthBonusPct(empty)).toBe(0);
    expect(computeFactionResearchPerTurn(empty, state.settlements)).toBe(12);
    expect(hasFastAssimilation(empty)).toBe(false);
    expect(computeFactionExpeditionBonuses(empty).ignoreSeaIce).toBe(false);
    expect(computeFactionVoyageBonuses(empty).noLosses).toBe(false);
    expect(computeFactionSiegeBonuses(empty).extraEquipmentCap).toBe(0);
    expect(computeFactionWinterDisasterBonuses(empty).shelterRadiusBonus).toBe(0);
    expect(computeFactionCovertBonuses(empty).successBonusPct).toBe(0);
    expect(computeFactionDiplomacyBonuses(empty).raisedTradeCaps).toBe(false);
    expect(computeFactionFeastBonuses(empty).cooldownReduction).toBe(0);
    expect(computeFactionVillageBonuses(empty).tributeBonusPct).toBe(0);
  });

  it("applies bounded, non-overflowing totals even if every single node in all 6 trees is unlocked", () => {
    const { state } = makeBaseState();
    const maxed: FactionState = {
      ...state.factions[0]!,
      unlockedTraditions: [...TRADITION_IDS],
      unlockedSciences: [...SCIENCE_IDS],
      unlockedGearTier: 3,
      unlockedShipClass: "DRAKKAR"
    };

    expect(computeFactionLandMpBonus(maxed)).toBe(10);
    expect(computeFactionNavalMpBonus(maxed)).toBe(35);
    expect(computeFactionVisionBonus(maxed)).toBe(1);
    expect(computeFactionRecruitStartXp(maxed)).toBe(50);
    expect(computeFactionRecruitCostDiscountPct(maxed).silverPct).toBeLessThanOrEqual(30);
    expect(computeFactionRecruitCostDiscountPct(maxed).ironPct).toBeLessThanOrEqual(40);
    expect(computeFactionRaidLootBonusPct(maxed)).toBeLessThanOrEqual(45);
    expect(computeFactionSiegeRamBonus(maxed)).toBeLessThanOrEqual(10);
    expect(computeFactionDefenseBonusPct(maxed)).toBeLessThanOrEqual(34);
    expect(getFactionAllYieldBonusPct(maxed)).toBeLessThanOrEqual(20);
    expect(getFactionWinterFoodReliefPct(maxed)).toBeLessThanOrEqual(33);
    expect(computeFactionCovertBonuses(maxed).successBonusPct).toBeLessThanOrEqual(25);
    expect(getFactionCohesionBonus(maxed)).toBeLessThanOrEqual(20);
    expect(computeFactionThrallRevoltRelief(maxed)).toBeLessThanOrEqual(16);
    expect(computeFactionHoldRenownBonus(maxed, false)).toBeLessThanOrEqual(4);

    // Founding cost discount NEVER reduces karls (prevents infinite population printing)
    const baseFound = getFoundingCost({ settlementsFounded: 0 });
    const maxedFound = getFoundingCost(maxed);
    expect(maxedFound.karls).toBe(baseFound.karls);
    expect(maxedFound.silver).toBeLessThan(baseFound.silver);
    expect(maxedFound.timber).toBeLessThan(baseFound.timber);
    expect(maxedFound.food).toBeLessThan(baseFound.food);

    // Winter food burn never drops below normal 100% rate
    const hold = state.settlements.find((s) => s.factionId === "clan-bjorn")!;
    const winterYield = computeSettlementYield(hold, "Winter", null, maxed);
    const springYield = computeSettlementYield(hold, "Spring", null, maxed);
    expect(winterYield.foodConsumed).toBeGreaterThanOrEqual(springYield.foodConsumed);

    // All-yield bonus excludes renown (protects Saga of Renown balance)
    const holdNoAllYield = computeSettlementYield(
      { ...hold, hallTier: 3, buildings: [] },
      "Summer",
      null,
      { ...state.factions[0]!, unlockedTraditions: [] }
    );
    const holdWithHearth = computeSettlementYield(
      { ...hold, hallTier: 3, buildings: [] },
      "Summer",
      null,
      { ...state.factions[0]!, unlockedTraditions: [...TRADITION_TREES[2]!.nodeIds] }
    );
    expect(holdWithHearth.renown).toBe(holdNoAllYield.renown);
    expect(holdWithHearth.timber).toBeGreaterThan(holdNoAllYield.timber);
  });

  it("delivers all 6 rule-bending Tier 7 Supreme Apex mechanics and Land MP movement", async () => {
    const wasm = await loadSimWasm(readFileSync(wasmPath));
    const { state, map } = makeBaseState();
    const baseFaction = state.factions.find((f) => f.id === "clan-bjorn")!;
    const hold = state.settlements.find((s) => s.factionId === "clan-bjorn")!;
    const astridHold = state.settlements.find((s) => s.factionId === "clan-astrid")!;

    // 1. RAIDER T7 (RAID_GREAT_HEATHEN_ARMY): Hit-and-Run 50% MP refund on pillage + ignore Winter MP penalty + free Field Drill
    const fullRaider: FactionState = {
      ...baseFaction,
      unlockedTraditions: [...TRADITION_TREES[0]!.nodeIds]
    };
    expect(computeFactionFieldDrillUpkeep(fullRaider)).toBe(0);
    const adjPillageTile = hexNeighbors(astridHold.coord).find((c) => {
      const t = map.getTile(c);
      return t !== undefined && isLandPassable(t);
    })!;
    const pillaged = applyCommand(
      {
        ...withFaction(state, { unlockedTraditions: fullRaider.unlockedTraditions }),
        warbands: state.warbands.map((w) =>
          w.id === "clan-bjorn-hird" ? { ...w, coord: adjPillageTile, remainingMp: w.maxMp } : w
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
    const raiderHird = pillaged.warbands.find((w) => w.id === "clan-bjorn-hird")!;
    expect(raiderHird.remainingMp).toBe(Math.floor(raiderHird.maxMp / 2));
    expect(raiderHird.remainingMp).toBeGreaterThan(0);

    // 2. THING T7 (THING_HIGH_KING_PEACE): +1 max building slot + raised Trade Pact/Alliance caps + save round-trip
    const fullThing: FactionState = {
      ...baseFaction,
      unlockedTraditions: [...TRADITION_TREES[1]!.nodeIds]
    };
    const baseCap = computeSettlementCapacity(hold, baseFaction);
    const thingCap = computeSettlementCapacity(hold, fullThing);
    expect(thingCap.maxSlots).toBe(baseCap.maxSlots + 1);
    const thingDip = computeFactionDiplomacyBonuses(fullThing);
    expect(thingDip.raisedTradeCaps).toBe(true);
    const pactTrade = computeFactionDiplomacyTradeBonusPct(
      [
        {
          pairKey: "clan-astrid::clan-bjorn",
          factionA: "clan-astrid",
          factionB: "clan-bjorn",
          status: "PEACE",
          trust: 40,
          treaties: ["NAP", "TRADE_PACT", "DEFENSIVE_PACT", "ALLIANCE"],
          vassalId: null,
          overlordId: null,
          peaceUntilTurn: 0,
          warStartedTurn: 0,
          lastActionTurn: 1
        }
      ],
      "clan-bjorn",
      undefined,
      thingDip
    );
    expect(pactTrade).toBeGreaterThan(13);

    // 3. HEARTH T7 (HEARTH_GOLDEN_AGE): 1:1 granary overflow silver + 3-hex shelter + +10% flat Workshop output at Rank 5
    const fullHearth: FactionState = {
      ...baseFaction,
      unlockedTraditions: [...TRADITION_TREES[2]!.nodeIds]
    };
    expect(computeFactionWorkshopOutputBonusPct(fullHearth)).toBe(10);
    const workshopHold = {
      ...hold,
      buildings: [{ kind: "LUMBER_CAMP" as const, tier: 1 as const, masteryXp: 400, idleTurns: 0 }]
    };
    const yBase = computeSettlementYield(workshopHold, "Spring", null, baseFaction);
    const yHearth = computeSettlementYield(workshopHold, "Spring", null, fullHearth);
    expect(yHearth.timber).toBeGreaterThan(yBase.timber);
    // 1:1 overflow test: hold full of food produces extra food -> sells 1:1 silver vs 2:1
    const fullFoodHold = {
      ...hold,
      food: computeSettlementCapacity(hold, fullHearth).granaryCap
    };
    const hearthFMap = new Map([[fullHearth.id, fullHearth]]);
    resolveEconomyAndSeasonTurn(
      2,
      "Summer",
      0,
      "Summer",
      hearthFMap,
      [fullFoodHold],
      [],
      []
    );
    const baseFMap = new Map([[baseFaction.id, baseFaction]]);
    resolveEconomyAndSeasonTurn(
      2,
      "Summer",
      0,
      "Summer",
      baseFMap,
      [{ ...hold, food: computeSettlementCapacity(hold, baseFaction).granaryCap }],
      [],
      []
    );
    expect(hearthFMap.get(fullHearth.id)!.treasury.silver).toBeGreaterThan(
      baseFMap.get(baseFaction.id)!.treasury.silver
    );

    // 4. SEAFARING T7 (SHIP_OCEAN_SOVEREIGNS): ignores SEA_ICE + zero voyage losses + sea range
    const fullSea: FactionState = {
      ...baseFaction,
      unlockedSciences: [...SCIENCE_TREES[0]!.nodeIds],
      unlockedShipClass: "DRAKKAR"
    };
    expect(computeFactionExpeditionBonuses(fullSea).ignoreSeaIce).toBe(true);
    expect(computeFactionVoyageBonuses(fullSea).noLosses).toBe(true);
    expect(getExpeditionRange(fullSea, "Winter")).toBe(getExpeditionRange(fullSea, "Summer"));
    expect(computeVoyageDuration("IRISH_MONASTERIES", "DRAKKAR", fullSea)).toBe(1);
    const scoutWb = state.warbands.find((w) => w.id === "clan-bjorn-scout")!;
    expect(computeVoyageLostPct(scoutWb, "UNKNOWN_WEST", "DRAKKAR", "Winter", fullSea)).toBe(0);

    // 5. WARCRAFT T7 (WAR_IRON_STONE_HEGEMONY): full gearTier on recruit + +1 max Ram & Tower + discounted recruit saveCodec round-trip
    const fullWar: FactionState = {
      ...baseFaction,
      treasury: { timber: 500, iron: 500, stone: 500, silver: 500 },
      unlockedSciences: [...SCIENCE_TREES[1]!.nodeIds],
      unlockedGearTier: 3
    };
    expect(getEffectiveSiegeEquipmentMaxCount("RAM", fullWar)).toBe(4);
    expect(getEffectiveSiegeEquipmentMaxCount("TOWER", fullWar)).toBe(3);
    const discountedCost = computeEffectiveRecruitCost("SPEARMEN", fullWar);
    expect(discountedCost.silver).toBeLessThan(computeEffectiveRecruitCost("SPEARMEN", baseFaction).silver);
    const yardHold = {
      ...hold,
      buildings: [...hold.buildings, { kind: "TRAINING_YARD" as const, tier: 1 as const, masteryXp: 0, idleTurns: 0 }]
    };
    const recRes = startRecruitment(fullWar, yardHold, "SPEARMEN", 1, 1);
    const warSiege = {
      id: "siege-apex",
      settlementId: astridHold.id,
      besiegerFactionId: "clan-bjorn",
      besiegerWarbandId: "clan-bjorn-hird",
      turnsUnderSiege: 0,
      rationing: "FULL" as const,
      rams: 3,
      towers: 2,
      coastalBlockaded: false
    };
    const built4thRam = buildSiegeEquipment(fullWar, warSiege, "RAM");
    expect(built4thRam.siege.rams).toBe(4);
    // Verify saveCodec accepts discounted recruitment costPaid AND 4th siege ram!
    const apexSaveState: GameState = {
      ...withFaction(state, {
        ...recRes.faction,
        unlockedSciences: fullWar.unlockedSciences,
        unlockedGearTier: 3
      }),
      warbands: state.warbands.map((w) =>
        w.id === "clan-bjorn-hird" ? { ...w, coord: adjPillageTile } : w
      ),
      settlements: state.settlements.map((s) => (s.id === hold.id ? recRes.settlement : s)),
      sieges: [built4thRam.siege]
    };
    const decodedApex = decodeSaveFile(wasm, encodeSaveFile(wasm, apexSaveState));
    expect(decodedApex.state.sieges[0]!.rams).toBe(4);
    expect(decodedApex.state.settlements.find((s) => s.id === hold.id)!.recruitments).toHaveLength(1);

    // 6. STEWARDSHIP T7 (AGRI_ALLFATHER_WISDOM): besieged fed hold recovers 50% garrison + +1 Scholar + -1 build turn
    const fullStew: FactionState = {
      ...baseFaction,
      treasury: { timber: 500, iron: 500, stone: 500, silver: 500 },
      unlockedSciences: [...SCIENCE_TREES[2]!.nodeIds]
    };
    expect(computeFactionResearchPerTurn(fullStew, state.settlements)).toBeGreaterThan(24);
    expect(computeEffectiveBuildTurns(2, fullStew)).toBe(1);
    const buildRes = startSettlementConstruction(fullStew, hold, "BUILD", "FARMSTEAD", 1);
    expect(buildRes.settlement.constructions[0]!.turnsRemaining).toBe(
      computeEffectiveBuildTurns(buildRes.settlement.constructions[0]!.turnsRemaining + 1, fullStew)
    );
    const besiegedHold = { ...hold, food: 120, garrisonCasualties: 60 };
    const stewEco = resolveEconomyAndSeasonTurn(
      2,
      "Summer",
      0,
      "Summer",
      new Map([[fullStew.id, fullStew]]),
      [besiegedHold],
      [],
      [],
      new Map([[besiegedHold.id, { foodDrain: 10, workerOutputPenaltyPct: 50 }]])
    );
    expect(stewEco.settlements[0]!.garrisonCasualties).toBeLessThan(60);

    // Verify Land MP bonus works cleanly in MOVE_WARBAND without throwing Insufficient land MP
    const roadState = withFaction(state, {
      unlockedSciences: [
        "AGRI_CROP_ROTATION",
        "AGRI_HERB_GARDENS",
        "AGRI_SUPPLY_WAGONS",
        "AGRI_GREAT_ROADS"
      ]
    });
    const wbBefore = roadState.warbands.find((w) => w.id === "clan-bjorn-hird")!;
    const boostedWb = { ...wbBefore, maxMp: wbBefore.maxMp + 5, remainingMp: wbBefore.maxMp + 5 };
    const adjLand = hexNeighbors(boostedWb.coord).find((c) => {
      const t = map.getTile(c);
      return t !== undefined && isLandPassable(t);
    })!;
    expect(() =>
      applyCommand(
        {
          ...roadState,
          warbands: roadState.warbands.map((w) => (w.id === boostedWb.id ? boostedWb : w))
        },
        {
          type: "MOVE_WARBAND",
          factionId: "clan-bjorn",
          warbandId: boostedWb.id,
          path: [boostedWb.coord, adjLand]
        },
        map
      )
    ).not.toThrow();

    // Suppress unused helper warnings while asserting effective helpers return sane values
    expect(computeEffectiveBuildingCost({ timber: 100, iron: 0, stone: 0, silver: 100 }, fullHearth).silver).toBeLessThan(100);
    expect(computeEffectiveSiegeEquipmentCost("RAM", fullWar).timber).toBeLessThan(
      computeEffectiveSiegeEquipmentCost("RAM", baseFaction).timber
    );
    expect(computeEffectiveCovertCost("BRIBE_GATEKEEPER", fullThing)).toBeLessThan(
      computeEffectiveCovertCost("BRIBE_GATEKEEPER", baseFaction)
    );
    expect(computeEffectiveCovertCooldown(fullThing)).toBeLessThan(computeEffectiveCovertCooldown(baseFaction));
    expect(computeEffectivePillageCooldown(fullRaider)).toBeLessThan(computeEffectivePillageCooldown(baseFaction));
    expect(computeEffectiveFoundingCooldown(fullThing)).toBeLessThan(computeEffectiveFoundingCooldown(baseFaction));
    expect(computeFeastCost(100, fullThing).silver).toBeLessThan(computeFeastCost(100, baseFaction).silver);
    expect(computeSiegeFoodDrain(hold, "FULL", false, "Winter", fullStew)).toBeLessThan(
      computeSiegeFoodDrain(hold, "FULL", false, "Winter", baseFaction)
    );
    expect(typeof isSeaIced(state)).toBe("boolean");
  });

  it("rejects tampered saves missing required minPrereqs and accepts valid OR-gate & 2-of-3 Apex saves", async () => {
    const wasm = await loadSimWasm(readFileSync(wasmPath));
    const { state } = makeBaseState();

    // Valid OR-gate Tier 4 + 2-of-3 Tier 7 Apex round-trip
    const validState = withFaction(state, {
      unlockedTraditions: [
        "RAID_SHIELD_DRILL",
        "RAID_IRON_SPOILS",
        "RAID_SKALD_BOASTS",
        "RAID_HUSKARL_OATH",
        "RAID_VETERAN_MEMORY",
        "RAID_IMMORTAL_HIRD",
        "RAID_DRAGON_PROWS",
        "RAID_PLUNDER_PACT",
        "RAID_COASTAL_TERROR",
        "RAID_GREAT_HEATHEN_ARMY"
      ]
    });
    const decoded = decodeSaveFile(wasm, encodeSaveFile(wasm, validState));
    expect(decoded.state.factions.find((f) => f.id === "clan-bjorn")!.unlockedTraditions).toContain(
      "RAID_GREAT_HEATHEN_ARMY"
    );

    // Tampered save with only 1 of 3 branch capstones + Tier 7 Apex -> MUST fail!
    const badApex = withFaction(state, {
      unlockedTraditions: [
        "RAID_SHIELD_DRILL",
        "RAID_IRON_SPOILS",
        "RAID_SKALD_BOASTS",
        "RAID_HUSKARL_OATH",
        "RAID_VETERAN_MEMORY",
        "RAID_IMMORTAL_HIRD",
        "RAID_GREAT_HEATHEN_ARMY"
      ]
    });
    expect(() => decodeSaveFile(wasm, encodeSaveFile(wasm, badApex))).toThrow();

    // Tampered save skipping Bog Iron to get Steel -> MUST fail!
    const badGear = withFaction(state, {
      unlockedSciences: ["METAL_CHARCOAL", "METAL_ORE_WASHING", "METAL_BELLOWS", "METAL_STEEL"],
      unlockedGearTier: 2
    });
    expect(() => decodeSaveFile(wasm, encodeSaveFile(wasm, badGear))).toThrow();
  });

  it("counts unlockable traditions and sciences per tree accurately across the 3x3 structure", () => {
    const { state } = makeBaseState();
    const baseFaction = state.factions.find((f) => f.id === "clan-bjorn")!;

    expect(countUnlockableTraditionsInTree({ ...baseFaction, renown: 0 }, "RAIDER")).toBe(0);
    expect(countUnlockableSciencesInTree({ ...baseFaction, research: 0 }, "SEAFARING")).toBe(0);

    const tier1Ready = { ...baseFaction, renown: 10, research: 10 };
    expect(countUnlockableTraditionsInTree(tier1Ready, "RAIDER")).toBe(1);
    expect(countUnlockableTraditionsInTree(tier1Ready, "THING")).toBe(1);
    expect(countUnlockableTraditionsInTree(tier1Ready, "HEARTH")).toBe(1);
    expect(countUnlockableSciencesInTree(tier1Ready, "SEAFARING")).toBe(1);
    expect(countUnlockableSciencesInTree(tier1Ready, "WARCRAFT")).toBe(1);
    expect(countUnlockableSciencesInTree(tier1Ready, "STEWARDSHIP")).toBe(1);

    // After unlocking root -> all 3 Tier-2 lane starters become unlockable!
    const afterRoot: FactionState = {
      ...baseFaction,
      renown: 50,
      research: 50,
      unlockedTraditions: ["RAID_SHIELD_DRILL"],
      unlockedSciences: ["SHIP_CLINKER"]
    };
    expect(countUnlockableTraditionsInTree(afterRoot, "RAIDER")).toBe(3);
    expect(countUnlockableSciencesInTree(afterRoot, "SEAFARING")).toBe(3);

    // Preserve unused imports sanity
    expect(SHIP_CLASS_RANK.DRAKKAR).toBe(3);
    expect(typeof buildSiegeAssaultInput).toBe("function");
    expect(typeof getWarbandTrainingStatus).toBe("function");
    expect(typeof resolveWarbandExperienceTurn).toBe("function");
    expect(typeof applyTurnBatch).toBe("function");
    expect(seasonalShare(12, 0)).toBe(4);
    const dummyEvent: TurnEvent[] = [];
    const dummyWb: Warband[] = [];
    expect(dummyEvent.length + dummyWb.length).toBe(0);
  });

  it("enforces order-independent modifiers, 1/turn hit-and-run cap, winter drill MP immunity, tribute food rounding, and bot lane saving", () => {
    const { map, state } = makeBaseState();
    const baseFaction = state.factions.find((f) => f.id === "clan-bjorn")!;

    // 1. Order-independent modifiers (storm scale & winter shelter radius)
    const tradA = ["HEARTH_GOLDEN_AGE", "HEARTH_SNOWSHOE_TRAILS", "RAID_STORM_HELMSMEN"] as const;
    const tradB = [...tradA].reverse();
    const sciA = ["SHIP_KARVE", "SHIP_OAR_DRILL", "SHIP_PINE_TAR", "SHIP_WHALE_ROAD"] as const;
    const sciB = [...sciA].reverse();
    const fA: FactionState = { ...baseFaction, unlockedTraditions: tradA, unlockedSciences: sciA };
    const fB: FactionState = { ...baseFaction, unlockedTraditions: tradB, unlockedSciences: sciB };
    expect(computeFactionExpeditionBonuses(fA)).toEqual(computeFactionExpeditionBonuses(fB));
    expect(computeFactionWinterDisasterBonuses(fA)).toEqual(computeFactionWinterDisasterBonuses(fB));
    expect(computeFactionWinterDisasterBonuses(fA).shelterRadiusBonus).toBe(1);
    expect(computeFactionWinterDisasterBonuses(fA).winterAttritionShelterRadius).toBe(3);

    // 2. RAID_GREAT_HEATHEN_ARMY: 1/turn hit-and-run cap & Winter drill toggle preserves full MP
    const raiderFaction: FactionState = {
      ...baseFaction,
      unlockedTraditions: ["RAID_GREAT_HEATHEN_ARMY"]
    };
    const bjornWb = state.warbands.find((w) => w.factionId === "clan-bjorn")!;
    const astridHold = state.settlements.find((s) => s.factionId === "clan-astrid")!;
    const winterState: GameState = {
      ...state,
      season: "Winter",
      seasonIndex: 3,
      monthIndex: 9,
      factions: state.factions.map((f) => (f.id === "clan-bjorn" ? raiderFaction : f)),
      warbands: state.warbands.map((w) =>
        w.id === bjornWb.id ? { ...w, remainingMp: w.maxMp, fieldDrill: false } : w
      )
    };
    const drilledOn = applyCommand(
      winterState,
      { type: "SET_WARBAND_DRILL", factionId: "clan-bjorn", warbandId: bjornWb.id, enabled: true },
      map
    ).state;
    const drilledOff = applyCommand(
      drilledOn,
      { type: "SET_WARBAND_DRILL", factionId: "clan-bjorn", warbandId: bjornWb.id, enabled: false },
      map
    ).state;
    expect(drilledOff.warbands.find((w) => w.id === bjornWb.id)!.remainingMp).toBe(bjornWb.maxMp);

    // Hit-and-run: 1st pillage refunds 50% maxMp & sets lastHitAndRunTurn; 2nd pillage in same turn ends at 0 MP
    const adjCoord = { q: astridHold.coord.q + 1, r: astridHold.coord.r };
    const raidingWb: Warband = { ...bjornWb, coord: adjCoord, remainingMp: bjornWb.maxMp, fieldDrill: false };
    const pillage1 = pillageSettlement(5, raiderFaction, raidingWb, astridHold, null);
    expect(pillage1.warband.remainingMp).toBe(Math.floor(raidingWb.maxMp / 2));
    expect(pillage1.warband.lastHitAndRunTurn).toBe(5);
    const pillage2 = pillageSettlement(
      5,
      pillage1.faction,
      pillage1.warband,
      { ...astridHold, lastPillagedTurn: 0 },
      null
    );
    expect(pillage2.warband.remainingMp).toBe(0);

    // Split/merge must propagate lastHitAndRunTurn so splitting cannot reset the 1/turn cap
    const splitTarget = hexNeighbors(bjornWb.coord).find((c) => {
      const tile = map.getTile(c);
      return (
        tile !== undefined &&
        tile.terrain !== "DEEP_SEA" &&
        tile.terrain !== "COAST" &&
        tile.terrain !== "MOUNTAINS" &&
        !state.warbands.some((w) => w.coord.q === c.q && w.coord.r === c.r) &&
        !state.settlements.some((s) => s.coord.q === c.q && s.coord.r === c.r)
      );
    })!;
    const hitAndRunState: GameState = {
      ...state,
      factions: state.factions.map((f) => (f.id === "clan-bjorn" ? raiderFaction : f)),
      warbands: state.warbands.map((w) =>
        w.id === bjornWb.id ? { ...w, remainingMp: w.maxMp, lastHitAndRunTurn: state.turn } : w
      )
    };
    const afterSplit = applyCommand(
      hitAndRunState,
      {
        type: "SPLIT_WARBAND",
        factionId: "clan-bjorn",
        warbandId: bjornWb.id,
        regimentIds: [bjornWb.regiments[0]!.id],
        to: splitTarget
      },
      map
    ).state;
    const splitBand = afterSplit.warbands.find(
      (w) => w.factionId === "clan-bjorn" && w.coord.q === splitTarget.q && w.coord.r === splitTarget.r
    )!;
    expect(splitBand.lastHitAndRunTurn).toBe(state.turn);

    // 3. THING_FREEHOLDER_THING (+25% tribute) yields +1 food (4 instead of 3) on its own
    const freeholder: FactionState = {
      ...baseFaction,
      unlockedTraditions: ["THING_FREEHOLDER_THING"]
    };
    const home = state.settlements.find((s) => s.factionId === "clan-bjorn")!;
    const fMap = new Map([[freeholder.id, freeholder]]);
    const sList = [{ ...home, food: 10 }];
    collectTribute(
      [
        {
          id: "v-test",
          name: "Testby",
          coord: { q: 0, r: 0 },
          population: 20,
          militia: 10,
          lastRaidedTurn: 0,
          tributaryOf: freeholder.id
        }
      ],
      fMap,
      sList,
      []
    );
    expect(sList[0]!.food).toBe(14); // 10 + 4 (not 13)

    // 4. BotPlanner saves for its preferred-lane Tier 3 node (20 Res) instead of spending 14 Res on an off-lane Tier 2 node
    const botFaction: FactionState = {
      ...state.factions.find((f) => f.id === "clan-astrid")!,
      isHuman: false,
      botPersonality: "BERSERKER_RAIDER",
      research: 14, // Enough for off-lane METAL_ORE_WASHING (14) or ENG_PALISADES (14), NOT enough for preferred col-0 METAL_PATTERN_WELD (20)
      unlockedSciences: ["METAL_CHARCOAL", "METAL_BOG_IRON"]
    };
    const botState: GameState = {
      ...state,
      factions: state.factions.map((f) => (f.id === botFaction.id ? botFaction : f))
    };
    const planner = new TsBotPlanner();
    const cmds = planner.planFactionTurn(botState, map, botFaction.id);
    expect(cmds.filter((c) => c.type === "UNLOCK_SCIENCE")).toHaveLength(0);
  });
});
