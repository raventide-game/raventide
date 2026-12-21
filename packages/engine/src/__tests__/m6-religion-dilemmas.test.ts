import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  applyCommand,
  applyTurnBatch,
  BUILDING_SPECS,
  canBuildFaithBuilding,
  CHRISTIAN_ARRIVAL_TURN,
  CHRISTIAN_EARLY_CONTACT_TURN,
  computeDilemmaWeight,
  computeFactionDefenseBonusPct,
  computeFactionNavalMpBonus,
  computeFactionPopCapBonus,
  computeFactionRaidLootBonusPct,
  computeFactionResearchPerTurn,
  computeFactionScholars,
  computeFactionTrainingSpeedBonus,
  computeSettlementCapacity,
  computeSettlementYield,
  computeSlaveRevoltRiskPct,
  createInitialState,
  CULT_SWITCH_COOLDOWN_TURNS,
  decodeSaveFile,
  DILEMMA_BY_ID,
  DILEMMA_CATALOG,
  encodeSaveFile,
  getFactionCropBonusPct,
  getFactionWinterAttritionScalePct,
  HexMap,
  loadSimWasm,
  TWIN_FJORDS_MAP,
  type FactionState,
  type GameState
} from "../index.js";

const engineRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const wasmPath = path.join(engineRoot, "wasm", "raventide_sim_wasm.wasm");

function makeBaseState(seed = 6001): { state: GameState; map: HexMap } {
  const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);
  const state = createInitialState(
    {
      seed,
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

function advanceTurns(state: GameState, count: number, map: HexMap): GameState {
  let cur = state;
  for (let i = 0; i < count; i++) {
    cur = applyTurnBatch(cur, { turn: cur.turn, commands: [] }, map).state;
  }
  return cur;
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

describe("M6 Religion & Dynamic Event Dilemmas", () => {
  it("provides 28 well-formed dilemmas across all categories with transparent costs and delayed consequences", () => {
    expect(DILEMMA_CATALOG.length).toBeGreaterThanOrEqual(25);
    expect(DILEMMA_CATALOG).toHaveLength(28);
    expect(DILEMMA_BY_ID.CHRISTIAN_ARRIVAL?.isCrisis).toBe(true);
    expect(DILEMMA_BY_ID.REFUGEE_BOATS?.options).toHaveLength(3);
    expect(DILEMMA_BY_ID.THRALL_UPRISING?.isCrisis).toBe(true);
    expect(DILEMMA_BY_ID.WINTER_FAMINE?.isCrisis).toBe(true);

    let delayedCount = 0;
    for (const d of DILEMMA_CATALOG) {
      expect(d.options.length).toBeGreaterThanOrEqual(2);
      if (d.options.some((o) => (o.delayed?.length ?? 0) > 0)) {
        delayedCount++;
      }
      for (const opt of d.options) {
        if (opt.costSilver !== undefined) {
          expect(opt.immediate.silver).toBe(-opt.costSilver);
        }
        for (const del of opt.delayed ?? []) {
          expect(del.delayTurns).toBeGreaterThanOrEqual(1);
          expect(del.delayTurns).toBeLessThanOrEqual(6);
        }
      }
    }
    expect(delayedCount).toBeGreaterThanOrEqual(18);
  });

  it("applies early Norse Cult Focus (Odin/Thor/Freyr) bonuses and enforces 4-turn switch cooldown", () => {
    const { state, map } = makeBaseState();
    const hold = state.settlements.find((s) => s.factionId === "clan-bjorn")!;
    const baseFaction = state.factions.find((f) => f.id === "clan-bjorn")!;

    // Pick ODIN immediately on Turn 1
    const odinRes = applyCommand(
      state,
      { type: "SET_CULT_FOCUS", factionId: "clan-bjorn", cult: "ODIN" },
      map
    );
    const odinFaction = odinRes.state.factions.find((f) => f.id === "clan-bjorn")!;
    expect(odinFaction.religion.cultFocus).toBe("ODIN");
    expect(odinFaction.religion.cultSwitchCooldownUntilTurn).toBe(1 + CULT_SWITCH_COOLDOWN_TURNS);
    expect(computeFactionResearchPerTurn(odinFaction, odinRes.state.settlements)).toBeGreaterThan(
      computeFactionResearchPerTurn(baseFaction, state.settlements)
    );
    expect(computeFactionTrainingSpeedBonus(odinFaction)).toBe(2);

    // Switching before cooldown expires must throw
    expect(() =>
      applyCommand(
        odinRes.state,
        { type: "SET_CULT_FOCUS", factionId: "clan-bjorn", cult: "THOR" },
        map
      )
    ).toThrow(/cooldown/i);

    // Advance 4 turns -> cooldown expires -> switch to THOR
    const turn5 = advanceTurns(odinRes.state, CULT_SWITCH_COOLDOWN_TURNS, map);
    const thorRes = applyCommand(
      turn5,
      { type: "SET_CULT_FOCUS", factionId: "clan-bjorn", cult: "THOR" },
      map
    );
    const thorFaction = thorRes.state.factions.find((f) => f.id === "clan-bjorn")!;
    expect(thorFaction.religion.cultFocus).toBe("THOR");
    expect(computeFactionDefenseBonusPct(thorFaction)).toBe(8);
    expect(computeFactionNavalMpBonus(thorFaction)).toBe(4);
    expect(getFactionWinterAttritionScalePct(thorFaction)).toBe(80);

    // Advance 4 more turns -> switch to FREYR
    const turn9 = advanceTurns(thorRes.state, CULT_SWITCH_COOLDOWN_TURNS, map);
    const freyrRes = applyCommand(
      turn9,
      { type: "SET_CULT_FOCUS", factionId: "clan-bjorn", cult: "FREYR" },
      map
    );
    const freyrFaction = freyrRes.state.factions.find((f) => f.id === "clan-bjorn")!;
    expect(freyrFaction.religion.cultFocus).toBe("FREYR");
    expect(getFactionCropBonusPct(freyrFaction)).toBe(10);
    expect(computeFactionPopCapBonus(freyrFaction)).toBe(10);
    const freyrYield = computeSettlementYield(hold, "Summer", null, freyrFaction);
    const baseYield = computeSettlementYield(hold, "Summer", null, baseFaction);
    expect(freyrYield.foodProduced).toBeGreaterThan(baseYield.foodProduced);
    expect(freyrYield.silver).toBeGreaterThan(baseYield.silver);
  });

  it("triggers Christian Arrival at turn threshold or early via foreign contact, and applies 3-way Faith Path shifts", () => {
    const { state, map } = makeBaseState(6002);

    // Cannot choose faith path before Christian Arrival
    expect(() =>
      applyCommand(
        state,
        { type: "CHOOSE_FAITH_PATH", factionId: "clan-bjorn", faithPath: "CHRISTIAN" },
        map
      )
    ).toThrow(/not yet/i);

    // Early arrival path: foreignContactCount >= 1 triggers at turn 6
    const contacted = withFaction(state, {
      religion: { ...state.factions.find((f) => f.id === "clan-bjorn")!.religion, foreignContactCount: 1 }
    });
    const turn6 = advanceTurns(contacted, CHRISTIAN_EARLY_CONTACT_TURN - 1, map);
    const bjornT6 = turn6.factions.find((f) => f.id === "clan-bjorn")!;
    expect(turn6.turn).toBe(CHRISTIAN_EARLY_CONTACT_TURN);
    expect(bjornT6.religion.christianArrivalTriggered).toBe(true);
    expect(bjornT6.pendingDilemmas.some((d) => d.dilemmaId === "CHRISTIAN_ARRIVAL")).toBe(true);

    // Default arrival path (no prior contact) triggers at CHRISTIAN_ARRIVAL_TURN (12)
    const turn12 = advanceTurns(state, CHRISTIAN_ARRIVAL_TURN - 1, map);
    const bjornT12 = turn12.factions.find((f) => f.id === "clan-bjorn")!;
    expect(bjornT12.religion.christianArrivalTriggered).toBe(true);
    expect(bjornT12.pendingDilemmas.some((d) => d.dilemmaId === "CHRISTIAN_ARRIVAL")).toBe(true);

    // Path 1: Convert to CHRISTIAN (via CHOOSE_FAITH_PATH directly, dismissing pending CHRISTIAN_ARRIVAL)
    const withOdin = applyCommand(
      turn6,
      { type: "SET_CULT_FOCUS", factionId: "clan-bjorn", cult: "ODIN" },
      map
    ).state;
    const holdBefore = withOdin.settlements.find((s) => s.factionId === "clan-bjorn")!;
    const chrRes = applyCommand(
      withOdin,
      { type: "CHOOSE_FAITH_PATH", factionId: "clan-bjorn", faithPath: "CHRISTIAN" },
      map
    );
    const chrFaction = chrRes.state.factions.find((f) => f.id === "clan-bjorn")!;
    const chrHold = chrRes.state.settlements.find((s) => s.factionId === "clan-bjorn")!;
    expect(chrFaction.religion.faithPath).toBe("CHRISTIAN");
    expect(chrFaction.religion.cultFocus).toBe("NONE");
    expect(chrFaction.religion.christianStanding).toBe(25);
    expect(chrFaction.religion.norseStanding).toBe(-20);
    expect(chrFaction.religion.religiousUnrestTurns).toBe(4);
    expect(chrHold.cohesion).toBe(holdBefore.cohesion - 10);
    expect(chrFaction.pendingDilemmas.some((d) => d.dilemmaId === "CHRISTIAN_ARRIVAL")).toBe(false);

    // Building permissions & Scholar boost from Stave Church / Abbey
    expect(BUILDING_SPECS.CHURCH.tiers).toHaveLength(2);
    expect(canBuildFaithBuilding(chrFaction.religion, "CHURCH", 1).allowed).toBe(true);
    expect(canBuildFaithBuilding(chrFaction.religion, "CHURCH", 2).allowed).toBe(true);
    expect(canBuildFaithBuilding(chrFaction.religion, "SHRINE", 1).allowed).toBe(false);
    expect(canBuildFaithBuilding(chrFaction.religion, "THRALL_QUARTERS", 1).allowed).toBe(false);
    expect(() =>
      applyCommand(
        chrRes.state,
        {
          type: "START_CONSTRUCTION",
          factionId: "clan-bjorn",
          settlementId: chrHold.id,
          action: "BUILD",
          buildingKind: "THRALL_QUARTERS"
        },
        map
      )
    ).toThrow(/christian/i);
    // Start Stave Church construction -> succeeds & adds Scholars on completion
    const buildChurch = applyCommand(
      withFaction(chrRes.state, {
        treasury: { timber: 300, iron: 100, stone: 200, silver: 300 }
      }),
      {
        type: "START_CONSTRUCTION",
        factionId: "clan-bjorn",
        settlementId: chrHold.id,
        action: "BUILD",
        buildingKind: "CHURCH"
      },
      map
    ).state;
    const afterChurch = advanceTurns(buildChurch, 1, map);
    const chrAfterChurch = afterChurch.factions.find((f) => f.id === "clan-bjorn")!;
    const holdAfterChurch = afterChurch.settlements.find((s) => s.id === chrHold.id)!;
    expect(computeFactionScholars(chrAfterChurch, afterChurch.settlements)).toBe(2);
    // Thralls emancipated into Karls after conversion!
    expect(holdAfterChurch.thralls).toBeLessThan(chrHold.thralls);
    expect(holdAfterChurch.karls).toBeGreaterThan(chrHold.karls);

    // Path 2: RESIST_NORSE
    const resRes = applyCommand(
      turn6,
      { type: "CHOOSE_FAITH_PATH", factionId: "clan-bjorn", faithPath: "RESIST_NORSE" },
      map
    );
    const resFaction = resRes.state.factions.find((f) => f.id === "clan-bjorn")!;
    expect(resFaction.religion.faithPath).toBe("RESIST_NORSE");
    expect(resFaction.religion.norseStanding).toBe(20);
    expect(resFaction.religion.christianStanding).toBe(-25);
    expect(computeFactionRaidLootBonusPct(resFaction)).toBe(15);
    expect(computeFactionTrainingSpeedBonus(resFaction)).toBe(5);
    expect(canBuildFaithBuilding(resFaction.religion, "SHRINE", 2).allowed).toBe(true);
    expect(canBuildFaithBuilding(resFaction.religion, "CHURCH", 1).allowed).toBe(false);

    // Path 3: SYNCRETIC (Freedom of Faith)
    const synRes = applyCommand(
      turn6,
      { type: "CHOOSE_FAITH_PATH", factionId: "clan-bjorn", faithPath: "SYNCRETIC" },
      map
    );
    const synFaction = synRes.state.factions.find((f) => f.id === "clan-bjorn")!;
    const synHold = synRes.state.settlements.find((s) => s.factionId === "clan-bjorn")!;
    expect(synFaction.religion.faithPath).toBe("SYNCRETIC");
    expect(synFaction.religion.religiousUnrestTurns).toBe(0);
    expect(synHold.cohesion).toBe(
      turn6.settlements.find((s) => s.factionId === "clan-bjorn")!.cohesion
    );
    expect(synFaction.religion.christianStanding).toBe(8);
    expect(synFaction.religion.norseStanding).toBe(8);
    expect(canBuildFaithBuilding(synFaction.religion, "CHURCH", 1).allowed).toBe(true);
    expect(canBuildFaithBuilding(synFaction.religion, "CHURCH", 2).allowed).toBe(false);
    expect(canBuildFaithBuilding(synFaction.religion, "SHRINE", 1).allowed).toBe(true);
    expect(canBuildFaithBuilding(synFaction.religion, "SHRINE", 2).allowed).toBe(false);
  });

  it("resolves Refugee Boats with quadratic thrall-revolt scaling and multi-turn delayed consequences", () => {
    const { state, map } = makeBaseState(6003);
    const hold = state.settlements.find((s) => s.factionId === "clan-bjorn")!;
    const pendingRefugee = {
      instanceId: "d-1-clan-bjorn-REFUGEE_BOATS",
      dilemmaId: "REFUGEE_BOATS",
      factionId: "clan-bjorn",
      settlementId: hold.id,
      createdTurn: 1
    };
    const staged = withFaction(state, { pendingDilemmas: [pendingRefugee] });

    // Option A: WELCOME -> adds refugees, reduces food & cohesion, schedules delayed craftsmen boom in 3 turns
    const welcomed = applyCommand(
      staged,
      {
        type: "RESOLVE_DILEMMA",
        factionId: "clan-bjorn",
        instanceId: pendingRefugee.instanceId,
        optionId: "WELCOME"
      },
      map
    );
    const wHold = welcomed.state.settlements.find((s) => s.id === hold.id)!;
    const wFaction = welcomed.state.factions.find((f) => f.id === "clan-bjorn")!;
    expect(wHold.refugees).toBe(hold.refugees + 22);
    expect(wHold.food).toBe(hold.food - 15);
    expect(wHold.cohesion).toBe(hold.cohesion - 5);
    expect(wFaction.renown).toBe(6);
    expect(wFaction.pendingDilemmas).toHaveLength(0);
    expect(welcomed.state.delayedConsequences).toHaveLength(1);
    expect(welcomed.state.delayedConsequences[0]!.triggerTurn).toBe(4);

    // Advance 3 turns so turn reaches 4 and delayed consequence fires deterministically
    let cur = welcomed.state;
    let delayedFired = false;
    for (let i = 0; i < 3; i++) {
      const res = applyTurnBatch(cur, { turn: cur.turn, commands: [] }, map);
      if (res.events.some((e) => e.kind === "DELAYED_CONSEQUENCE")) {
        delayedFired = true;
      }
      cur = res.state;
    }
    expect(delayedFired).toBe(true);
    expect(cur.delayedConsequences).toHaveLength(0);

    // Option B: ENSLAVE -> raises thralls and drives quadratic thrall revolt risk & THRALL_UPRISING weight
    const enslaved = applyCommand(
      staged,
      {
        type: "RESOLVE_DILEMMA",
        factionId: "clan-bjorn",
        instanceId: pendingRefugee.instanceId,
        optionId: "ENSLAVE"
      },
      map
    );
    const eHold = enslaved.state.settlements.find((s) => s.id === hold.id)!;
    const eFaction = enslaved.state.factions.find((f) => f.id === "clan-bjorn")!;
    expect(eHold.thralls).toBe(hold.thralls + 22);
    const lowThrallHold = { ...hold, karls: 100, thralls: 15 };
    const midThrallHold = { ...hold, karls: 100, thralls: 50 };
    const highThrallHold = { ...hold, karls: 100, thralls: 120 };
    const riskLow = computeSlaveRevoltRiskPct(lowThrallHold, eFaction);
    const riskMid = computeSlaveRevoltRiskPct(midThrallHold, eFaction);
    const riskHigh = computeSlaveRevoltRiskPct(highThrallHold, eFaction);
    expect(riskLow).toBe(0);
    expect(riskMid).toBeGreaterThan(0);
    expect(riskHigh).toBeGreaterThan(riskMid * 2);

    const wLow = computeDilemmaWeight(
      DILEMMA_BY_ID.THRALL_UPRISING!,
      eFaction,
      lowThrallHold,
      enslaved.state
    );
    const wMid = computeDilemmaWeight(
      DILEMMA_BY_ID.THRALL_UPRISING!,
      eFaction,
      midThrallHold,
      enslaved.state
    );
    const wHigh = computeDilemmaWeight(
      DILEMMA_BY_ID.THRALL_UPRISING!,
      eFaction,
      highThrallHold,
      enslaved.state
    );
    expect(wLow).toBe(0);
    expect(wHigh).toBeGreaterThan(wMid);

    // Christian faction CANNOT pick ENSLAVE on REFUGEE_BOATS
    const chrStaged = withFaction(staged, {
      religion: {
        ...state.factions.find((f) => f.id === "clan-bjorn")!.religion,
        christianArrivalTriggered: true,
        christianArrivalTurn: 1,
        faithPath: "CHRISTIAN",
        faithChosenTurn: 1
      }
    });
    expect(() =>
      applyCommand(
        chrStaged,
        {
          type: "RESOLVE_DILEMMA",
          factionId: "clan-bjorn",
          instanceId: pendingRefugee.instanceId,
          optionId: "ENSLAVE"
        },
        map
      )
    ).toThrow(/christian/i);
  });

  it("maintains bit-identical determinism across seeded runs with dilemmas and validates M6 saveCodec fields", async () => {
    const wasm = await loadSimWasm(readFileSync(wasmPath));

    const runScenario = (): { state: GameState; hash: string } => {
      const { state, map } = makeBaseState(6099);
      let cur = applyCommand(
        state,
        { type: "SET_CULT_FOCUS", factionId: "clan-bjorn", cult: "ODIN" },
        map
      ).state;
      let lastHash = "";
      for (let i = 0; i < 14; i++) {
        const bjorn = cur.factions.find((f) => f.id === "clan-bjorn")!;
        const cmds = [];
        const pending = bjorn.pendingDilemmas[0];
        if (pending) {
          const spec = DILEMMA_BY_ID[pending.dilemmaId]!;
          const affordable =
            spec.options.find(
              (o) =>
                (o.costSilver === undefined || bjorn.treasury.silver >= o.costSilver) &&
                (!o.requiresNonChristian || bjorn.religion.faithPath !== "CHRISTIAN")
            ) ?? spec.options[0]!;
          cmds.push({
            type: "RESOLVE_DILEMMA" as const,
            factionId: "clan-bjorn",
            instanceId: pending.instanceId,
            optionId: affordable.id
          });
        }
        const res = applyTurnBatch(cur, { turn: cur.turn, commands: cmds }, map);
        cur = res.state;
        lastHash = res.stateHash;
      }
      return { state: cur, hash: lastHash };
    };

    const runA = runScenario();
    const runB = runScenario();
    expect(runA.hash).toBe(runB.hash);
    expect(runA.state.factions[1]!.religion.christianArrivalTriggered).toBe(true);

    // Encrypted save roundtrip preserves full M6 religion, pendingDilemmas, history & delayedConsequences
    const encoded = encodeSaveFile(wasm, runA.state);
    const decoded = decodeSaveFile(wasm, encoded);
    expect(decoded.state).toEqual(runA.state);

    // Tampered M6 fields must be rejected by decodeSaveFile
    const bjorn = runA.state.factions.find((f) => f.id === "clan-bjorn")!;
    const badCultChristian = withFaction(runA.state, {
      religion: { ...bjorn.religion, faithPath: "CHRISTIAN", cultFocus: "ODIN" }
    });
    expect(() => decodeSaveFile(wasm, encodeSaveFile(wasm, badCultChristian))).toThrow();

    const badDilemmaId = withFaction(runA.state, {
      pendingDilemmas: [
        {
          instanceId: "d-fake",
          dilemmaId: "NON_EXISTENT_DILEMMA",
          factionId: "clan-bjorn",
          settlementId: runA.state.settlements[0]!.id,
          createdTurn: runA.state.turn
        }
      ]
    });
    expect(() => decodeSaveFile(wasm, encodeSaveFile(wasm, badDilemmaId))).toThrow();

    const badDelayedTurn: GameState = {
      ...runA.state,
      delayedConsequences: [
        {
          id: "c-bad",
          factionId: "clan-bjorn",
          settlementId: runA.state.settlements.find((s) => s.factionId === "clan-bjorn")!.id,
          sourceDilemmaId: "REFUGEE_BOATS",
          triggerTurn: 1, // < current turn!
          headline: "Past Consequence",
          effects: { silver: 10 }
        }
      ]
    };
    expect(() => decodeSaveFile(wasm, encodeSaveFile(wasm, badDelayedTurn))).toThrow();
  });

  it("computes capacity with Freyr pop cap bonus cleanly", () => {
    const { state, map } = makeBaseState(6004);
    const hold = state.settlements.find((s) => s.factionId === "clan-bjorn")!;
    const baseCap = computeSettlementCapacity(
      hold,
      state.factions.find((f) => f.id === "clan-bjorn")!
    );
    const freyrState = applyCommand(
      state,
      { type: "SET_CULT_FOCUS", factionId: "clan-bjorn", cult: "FREYR" },
      map
    ).state;
    const freyrCap = computeSettlementCapacity(
      hold,
      freyrState.factions.find((f) => f.id === "clan-bjorn")!
    );
    expect(freyrCap.popCap - baseCap.popCap).toBe(10);
  });
});
