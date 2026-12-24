import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  applyCommand,
  applyDilemmaEffectBundle,
  applySiegeAssaultOutcome,
  applyTurnBatch,
  BUILDING_SPECS,
  seasonalShare,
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
  CONVERSION_UNREST_COHESION_PENALTY,
  CONVERSION_UNREST_TURNS,
  createInitialState,
  CULT_SWITCH_COOLDOWN_TURNS,
  decodeSaveFile,
  DILEMMA_BY_ID,
  DILEMMA_CATALOG,
  DILEMMA_DEADLINE_TURNS,
  dilemmaTurnsRemaining,
  encodeSaveFile,
  FAITH_PATH_SPECS,
  getFactionCropBonusPct,
  getFactionWinterAttritionScalePct,
  HexMap,
  isLandPassable,
  isValidDilemmaEffectBundle,
  isValidReligionState,
  loadSimWasm,
  resolveDelayedConsequencesForTurn,
  resolveEconomyAndSeasonTurn,
  resolveReligionAndDilemmasForTurn,
  resolveSiegesForTurn,
  TWIN_FJORDS_MAP,
  Xoshiro128StarStar,
  type FactionState,
  type GameState,
  type ScheduledConsequence,
  type Settlement,
  type TurnEvent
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
  it("provides 40 well-formed dilemmas across all categories with transparent costs and delayed consequences", () => {
    expect(DILEMMA_CATALOG.length).toBeGreaterThanOrEqual(25);
    expect(DILEMMA_CATALOG).toHaveLength(40);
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
          expect(del.delayTurns).toBeGreaterThanOrEqual(3);
          expect(del.delayTurns).toBeLessThanOrEqual(18);
        }
      }
    }
    expect(delayedCount).toBeGreaterThanOrEqual(18);
  });

  it("applies early Norse Cult Focus (Odin/Thor/Freyr) bonuses and enforces 12-turn switch cooldown", () => {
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

    // Early arrival path: foreignContactCount >= 1 triggers at turn 18
    const contacted = withFaction(state, {
      religion: { ...state.factions.find((f) => f.id === "clan-bjorn")!.religion, foreignContactCount: 1 }
    });
    const turn6 = advanceTurns(contacted, CHRISTIAN_EARLY_CONTACT_TURN - 1, map);
    const bjornT6 = turn6.factions.find((f) => f.id === "clan-bjorn")!;
    expect(turn6.turn).toBe(CHRISTIAN_EARLY_CONTACT_TURN);
    expect(bjornT6.religion.christianArrivalTriggered).toBe(true);
    expect(bjornT6.pendingDilemmas.some((d) => d.dilemmaId === "CHRISTIAN_ARRIVAL")).toBe(true);

    // Default arrival path (no prior contact) triggers at CHRISTIAN_ARRIVAL_TURN (36)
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
    expect(chrFaction.religion.religiousUnrestTurns).toBe(CONVERSION_UNREST_TURNS);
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
    const afterChurch = advanceTurns(buildChurch, BUILDING_SPECS.CHURCH.tiers[0]!.buildTurns, map);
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

  it("emancipates exactly 20% of the season-start thrall pool across each season", () => {
    const { state, map } = makeBaseState();
    const christian = withFaction(state, {
      religion: { ...state.factions.find((f) => f.id === "clan-bjorn")!.religion, faithPath: "CHRISTIAN" }
    });
    const capitalId = christian.settlements.find((s) => s.factionId === "clan-bjorn" && s.isCapital)!.id;
    const withThralls: GameState = {
      ...christian,
      settlements: christian.settlements.map((s) => (s.id === capitalId ? { ...s, thralls: 100 } : s))
    };
    const thralls = (g: GameState) => g.settlements.find((s) => s.id === capitalId)!.thralls;

    const freedPerMonth: number[] = [];
    let cur = withThralls;
    for (let month = 0; month < 6; month++) {
      const next = applyTurnBatch(cur, { turn: cur.turn, commands: [] }, map).state;
      freedPerMonth.push(thralls(cur) - thralls(next));
      cur = next;
    }

    expect(freedPerMonth.slice(0, 3).reduce((a, b) => a + b, 0)).toBe(20);
    expect(freedPerMonth.slice(3, 6).reduce((a, b) => a + b, 0)).toBe(16);
  });

  it("frees only the remaining monthly shares when converting mid-season and says so in the Christian path text", () => {
    const { state, map } = makeBaseState();
    const capitalId = state.settlements.find((s) => s.factionId === "clan-bjorn" && s.isCapital)!.id;
    const seasonStart: GameState = {
      ...state,
      monthIndex: 1,
      settlements: state.settlements.map((s) =>
        s.id === capitalId ? { ...s, thralls: 100, thrallSeasonPool: 100 } : s
      )
    };
    const converted = withFaction(seasonStart, {
      religion: { ...seasonStart.factions.find((f) => f.id === "clan-bjorn")!.religion, faithPath: "CHRISTIAN" }
    });
    const thralls = (g: GameState) => g.settlements.find((s) => s.id === capitalId)!.thralls;

    const month1 = applyTurnBatch(converted, { turn: converted.turn, commands: [] }, map).state;
    const month2 = applyTurnBatch(month1, { turn: month1.turn, commands: [] }, map).state;

    expect(thralls(converted) - thralls(month2)).toBe(14);
    expect(FAITH_PATH_SPECS.CHRISTIAN.cons.join(" ")).toContain("mid-season");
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

    // Option A: WELCOME -> adds refugees, reduces food & cohesion, schedules delayed craftsmen boom in 9 turns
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
    expect(welcomed.state.delayedConsequences[0]!.triggerTurn).toBe(staged.turn + 9);

    // Advance 9 turns so the delayed consequence fires deterministically
    let cur = welcomed.state;
    let delayedFired = false;
    for (let i = 0; i < 9; i++) {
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
      for (let i = 0; i < 38; i++) {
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

  it("clamps dilemma garrisonCasualties to maxIntrinsicGarrison so saves remain valid", async () => {
    const wasm = await loadSimWasm(readFileSync(wasmPath));
    const { state } = makeBaseState(6101);
    const bjorn = state.factions.find((f) => f.id === "clan-bjorn")!;
    const hold = state.settlements.find((s) => s.factionId === "clan-bjorn")!;
    const cap = computeSettlementCapacity(hold, bjorn);
    const maxIntrinsicGarrison = Math.max(20, Math.floor(cap.garrisonCap / 2));

    const settlements: Settlement[] = state.settlements.map((s) =>
      s.id === hold.id ? { ...s, garrisonCasualties: maxIntrinsicGarrison - 2 } : s
    );
    const events: TurnEvent[] = [];
    applyDilemmaEffectBundle(
      bjorn,
      settlements,
      hold.id,
      { garrisonCasualties: 50 },
      state.turn,
      events
    );
    const updatedHold = settlements.find((s) => s.id === hold.id)!;
    expect(updatedHold.garrisonCasualties).toBe(maxIntrinsicGarrison);

    const nextState: GameState = { ...state, settlements };
    const decoded = decodeSaveFile(wasm, encodeSaveFile(wasm, nextState));
    expect(decoded.state.settlements.find((s) => s.id === hold.id)!.garrisonCasualties).toBe(
      maxIntrinsicGarrison
    );
  });

  it("cancels disallowed constructions on faith conversion (CHOOSE_FAITH_PATH, RESOLVE_DILEMMA, and turn completion guard)", () => {
    const { state, map } = makeBaseState(6102);
    const contacted = withFaction(state, {
      treasury: { timber: 400, iron: 200, stone: 200, silver: 400 },
      religion: {
        ...state.factions.find((f) => f.id === "clan-bjorn")!.religion,
        foreignContactCount: 1
      }
    });
    const turn6 = advanceTurns(contacted, CHRISTIAN_EARLY_CONTACT_TURN - 1, map);
    const hold = turn6.settlements.find((s) => s.factionId === "clan-bjorn")!;

    // Case A: CHOOSE_FAITH_PATH(CHRISTIAN) cancels in-progress SHRINE construction with 50% refund
    const buildingShrine = applyCommand(
      turn6,
      {
        type: "START_CONSTRUCTION",
        factionId: "clan-bjorn",
        settlementId: hold.id,
        action: "BUILD",
        buildingKind: "SHRINE"
      },
      map
    ).state;
    const shrineCost = BUILDING_SPECS.SHRINE.tiers[0]!.cost;
    const treasuryBeforeConvert = buildingShrine.factions.find((f) => f.id === "clan-bjorn")!.treasury;

    const convertedDirect = applyCommand(
      buildingShrine,
      { type: "CHOOSE_FAITH_PATH", factionId: "clan-bjorn", faithPath: "CHRISTIAN" },
      map
    );
    const holdAfterDirect = convertedDirect.state.settlements.find((s) => s.id === hold.id)!;
    const treasuryAfterDirect = convertedDirect.state.factions.find((f) => f.id === "clan-bjorn")!.treasury;
    expect(holdAfterDirect.constructions).toEqual([]);
    expect(convertedDirect.events.some((e) => e.kind === "CONSTRUCTION_CANCELLED")).toBe(true);
    expect(treasuryAfterDirect.timber).toBe(
      treasuryBeforeConvert.timber + Math.floor(shrineCost.timber / 2)
    );
    expect(treasuryAfterDirect.silver).toBe(
      treasuryBeforeConvert.silver + Math.floor(shrineCost.silver / 2)
    );

    // Case B: RESOLVE_DILEMMA(CHRISTIAN_ARRIVAL -> CONVERT) cancels in-progress THRALL_QUARTERS with 50% refund
    const buildingThralls = applyCommand(
      turn6,
      {
        type: "START_CONSTRUCTION",
        factionId: "clan-bjorn",
        settlementId: hold.id,
        action: "BUILD",
        buildingKind: "THRALL_QUARTERS"
      },
      map
    ).state;
    const tqCost = BUILDING_SPECS.THRALL_QUARTERS.tiers[0]!.cost;
    const tBeforeDilemma = buildingThralls.factions.find((f) => f.id === "clan-bjorn")!.treasury;
    const arrivalPending = buildingThralls.factions
      .find((f) => f.id === "clan-bjorn")!
      .pendingDilemmas.find((p) => p.dilemmaId === "CHRISTIAN_ARRIVAL")!;

    const convertedViaDilemma = applyCommand(
      buildingThralls,
      {
        type: "RESOLVE_DILEMMA",
        factionId: "clan-bjorn",
        instanceId: arrivalPending.instanceId,
        optionId: "CONVERT"
      },
      map
    );
    const holdAfterDilemma = convertedViaDilemma.state.settlements.find((s) => s.id === hold.id)!;
    const tAfterDilemma = convertedViaDilemma.state.factions.find((f) => f.id === "clan-bjorn")!.treasury;
    expect(holdAfterDilemma.constructions).toEqual([]);
    expect(convertedViaDilemma.events.some((e) => e.kind === "CONSTRUCTION_CANCELLED")).toBe(true);
    expect(tAfterDilemma.timber).toBe(tBeforeDilemma.timber + Math.floor(tqCost.timber / 2));
    expect(tAfterDilemma.silver).toBe(tBeforeDilemma.silver + Math.floor(tqCost.silver / 2));

    // Case C: resolveEconomyAndSeasonTurn refuses to complete a disallowed building and refunds 50%
    const chrFaction: FactionState = {
      ...turn6.factions.find((f) => f.id === "clan-bjorn")!,
      religion: {
        ...turn6.factions.find((f) => f.id === "clan-bjorn")!.religion,
        faithPath: "CHRISTIAN",
        faithChosenTurn: turn6.turn,
        cultFocus: "NONE",
        cultSwitchCooldownUntilTurn: 0
      }
    };
    const forcedSettlement: Settlement = {
      ...hold,
      constructions: [
        {
          action: "BUILD",
          buildingKind: "SHRINE",
          targetTier: 1,
          turnsRemaining: 1,
          costPaid: shrineCost,
          startedTurn: 0
        }
      ]
    };
    const fMap = new Map<string, FactionState>([[chrFaction.id, chrFaction]]);
    const econEvents: TurnEvent[] = [];
    const econYield = computeSettlementYield(forcedSettlement, "Spring", null, chrFaction);
    const econRes = resolveEconomyAndSeasonTurn(
      turn6.turn,
      "Spring",
      0,
      "Summer",
      fMap,
      [forcedSettlement],
      [],
      econEvents
    );
    expect(econRes.settlements[0]!.constructions).toEqual([]);
    expect(econRes.settlements[0]!.buildings.some((b) => b.kind === "SHRINE")).toBe(false);
    expect(econEvents.some((e) => e.kind === "CONSTRUCTION_CANCELLED")).toBe(true);
    expect(econEvents.some((e) => e.kind === "CONSTRUCTION_COMPLETED")).toBe(false);
    expect(fMap.get(chrFaction.id)!.treasury.timber).toBe(
      chrFaction.treasury.timber + Math.floor(shrineCost.timber / 2) + seasonalShare(econYield.timber, 0)
    );
  });

  it("blocks setFaithPath in delayed consequences (both saveCodec and runtime)", async () => {
    const wasm = await loadSimWasm(readFileSync(wasmPath));
    const { state } = makeBaseState(6103);
    const hold = state.settlements.find((s) => s.factionId === "clan-bjorn")!;

    expect(isValidDilemmaEffectBundle({ setFaithPath: "CHRISTIAN" }, { allowSetFaithPath: false })).toBe(
      false
    );
    expect(isValidDilemmaEffectBundle({ setFaithPath: "CHRISTIAN" })).toBe(true);

    const tampered: GameState = {
      ...state,
      delayedConsequences: [
        {
          id: "c-bad-faith",
          factionId: "clan-bjorn",
          settlementId: hold.id,
          sourceDilemmaId: "CHRISTIAN_ARRIVAL",
          triggerTurn: state.turn + 2,
          headline: "Sneaky Conversion",
          effects: { setFaithPath: "CHRISTIAN", silver: 10 }
        }
      ]
    };
    expect(() => decodeSaveFile(wasm, encodeSaveFile(wasm, tampered))).toThrow();

    // Runtime defense-in-depth: resolveDelayedConsequencesForTurn ignores setFaithPath
    const arrivalBjorn: FactionState = {
      ...state.factions.find((f) => f.id === "clan-bjorn")!,
      religion: {
        ...state.factions.find((f) => f.id === "clan-bjorn")!.religion,
        christianArrivalTriggered: true,
        christianArrivalTurn: 1
      }
    };
    const fMap = new Map<string, FactionState>([[arrivalBjorn.id, arrivalBjorn]]);
    const mutableSettlements = state.settlements.map((s) => ({ ...s }));
    const events: TurnEvent[] = [];
    const due: ScheduledConsequence[] = [
      {
        id: "c-runtime-faith",
        factionId: "clan-bjorn",
        settlementId: hold.id,
        sourceDilemmaId: "CHRISTIAN_ARRIVAL",
        triggerTurn: 2,
        headline: "Delayed Conversion Attempt",
        effects: { setFaithPath: "CHRISTIAN", silver: 15 }
      }
    ];
    resolveDelayedConsequencesForTurn(2, fMap, mutableSettlements, due, events);
    expect(fMap.get("clan-bjorn")!.religion.faithPath).toBe("NORSE_TRADITIONAL");
    expect(fMap.get("clan-bjorn")!.treasury.silver).toBe(arrivalBjorn.treasury.silver + 15);
    expect(events.some((e) => e.kind === "FAITH_PATH_CHOSEN")).toBe(false);
  });

  it("enforces pendingDilemma integrity, CHRISTIAN_ARRIVAL eligibility, and unique delayed consequence IDs", async () => {
    const wasm = await loadSimWasm(readFileSync(wasmPath));
    const { state, map } = makeBaseState(6104);
    const hold = state.settlements.find((s) => s.factionId === "clan-bjorn")!;

    // Duplicate dilemmaId in pendingDilemmas rejected by saveCodec
    const dupPending = withFaction(state, {
      pendingDilemmas: [
        {
          instanceId: "d-1-a",
          dilemmaId: "REFUGEE_BOATS",
          factionId: "clan-bjorn",
          settlementId: hold.id,
          createdTurn: 1
        },
        {
          instanceId: "d-1-b",
          dilemmaId: "REFUGEE_BOATS",
          factionId: "clan-bjorn",
          settlementId: hold.id,
          createdTurn: 1
        }
      ]
    });
    expect(() => decodeSaveFile(wasm, encodeSaveFile(wasm, dupPending))).toThrow();

    // CHRISTIAN_ARRIVAL in pendingDilemmas when !christianArrivalTriggered rejected by saveCodec
    const prematureArrival = withFaction(state, {
      pendingDilemmas: [
        {
          instanceId: "d-1-chr",
          dilemmaId: "CHRISTIAN_ARRIVAL",
          factionId: "clan-bjorn",
          settlementId: hold.id,
          createdTurn: 1
        }
      ]
    });
    expect(() => decodeSaveFile(wasm, encodeSaveFile(wasm, prematureArrival))).toThrow();

    // CHRISTIAN_ARRIVAL in pendingDilemmas when faithPath already chosen rejected by saveCodec
    const alreadyChosenArrival = withFaction(state, {
      religion: {
        ...state.factions.find((f) => f.id === "clan-bjorn")!.religion,
        christianArrivalTriggered: true,
        christianArrivalTurn: 1,
        faithPath: "RESIST_NORSE",
        faithChosenTurn: 1
      },
      pendingDilemmas: [
        {
          instanceId: "d-1-chr-done",
          dilemmaId: "CHRISTIAN_ARRIVAL",
          factionId: "clan-bjorn",
          settlementId: hold.id,
          createdTurn: 1
        }
      ]
    });
    expect(() => decodeSaveFile(wasm, encodeSaveFile(wasm, alreadyChosenArrival))).toThrow();

    // resolveDilemmaChoice rejects setFaithPath when !christianArrivalTriggered or already chosen
    expect(() =>
      applyCommand(
        prematureArrival,
        {
          type: "RESOLVE_DILEMMA",
          factionId: "clan-bjorn",
          instanceId: "d-1-chr",
          optionId: "CONVERT"
        },
        map
      )
    ).toThrow(/faith path/i);
    expect(() =>
      applyCommand(
        alreadyChosenArrival,
        {
          type: "RESOLVE_DILEMMA",
          factionId: "clan-bjorn",
          instanceId: "d-1-chr-done",
          optionId: "CONVERT"
        },
        map
      )
    ).toThrow(/faith path/i);

    // Two pending dilemmas sharing dilemmaId resolved on same turn get distinct delayed consequence IDs keyed by instanceId
    const res1 = applyCommand(
      dupPending,
      {
        type: "RESOLVE_DILEMMA",
        factionId: "clan-bjorn",
        instanceId: "d-1-a",
        optionId: "WELCOME"
      },
      map
    ).state;
    const res2 = applyCommand(
      res1,
      {
        type: "RESOLVE_DILEMMA",
        factionId: "clan-bjorn",
        instanceId: "d-1-b",
        optionId: "WELCOME"
      },
      map
    ).state;
    expect(res2.delayedConsequences).toHaveLength(2);
    const ids = res2.delayedConsequences.map((c) => c.id);
    expect(ids[0]).not.toBe(ids[1]);
    expect(ids).toContain("c-1-d-1-a-0");
    expect(ids).toContain("c-1-d-1-b-0");
  });

  it("rejects disallowed constructions and invalid religion invariants in saveCodec", async () => {
    const wasm = await loadSimWasm(readFileSync(wasmPath));
    const { state } = makeBaseState(6105);
    const hold = state.settlements.find((s) => s.factionId === "clan-bjorn")!;
    const baseRel = state.factions.find((f) => f.id === "clan-bjorn")!.religion;

    // Disallowed constructions: NORSE_TRADITIONAL building CHURCH
    const badChurchBuild: GameState = {
      ...state,
      settlements: state.settlements.map((s) =>
        s.id === hold.id
          ? {
              ...s,
              constructions: [
                {
                  action: "BUILD",
                  buildingKind: "CHURCH",
                  targetTier: 1,
                  turnsRemaining: 1,
                  costPaid: BUILDING_SPECS.CHURCH.tiers[0]!.cost,
                  startedTurn: 0
                }
              ]
            }
          : s
      )
    };
    expect(() => decodeSaveFile(wasm, encodeSaveFile(wasm, badChurchBuild))).toThrow();

    // Disallowed constructions: CHRISTIAN building SHRINE
    const badShrineBuild: GameState = {
      ...withFaction(state, {
        religion: {
          ...baseRel,
          christianArrivalTriggered: true,
          christianArrivalTurn: 1,
          faithPath: "CHRISTIAN",
          faithChosenTurn: 1
        }
      }),
      settlements: state.settlements.map((s) =>
        s.id === hold.id
          ? {
              ...s,
              constructions: [
                {
                  action: "BUILD",
                  buildingKind: "SHRINE",
                  targetTier: 1,
                  turnsRemaining: 1,
                  costPaid: BUILDING_SPECS.SHRINE.tiers[0]!.cost,
                  startedTurn: 0
                }
              ]
            }
          : s
      )
    };
    expect(() => decodeSaveFile(wasm, encodeSaveFile(wasm, badShrineBuild))).toThrow();

    // Tightened isValidReligionState invariants
    expect(
      isValidReligionState(
        {
          ...baseRel,
          christianArrivalTriggered: true,
          christianArrivalTurn: 1,
          faithPath: "CHRISTIAN",
          faithChosenTurn: 1,
          religiousUnrestTurns: CONVERSION_UNREST_TURNS + 1
        },
        5
      )
    ).toBe(false);

    expect(
      isValidReligionState(
        {
          ...baseRel,
          christianArrivalTriggered: true,
          christianArrivalTurn: 1,
          faithPath: "SYNCRETIC",
          faithChosenTurn: 1,
          religiousUnrestTurns: 2
        },
        5
      )
    ).toBe(false);

    expect(
      isValidReligionState(
        {
          ...baseRel,
          cultFocus: "ODIN",
          cultSwitchCooldownUntilTurn: 0
        },
        5
      )
    ).toBe(false);

    const tamperedUnrest = withFaction(state, {
      religion: { ...baseRel, religiousUnrestTurns: 2 }
    });
    expect(() => decodeSaveFile(wasm, encodeSaveFile(wasm, tamperedUnrest))).toThrow();
  });

  it("sanitizes conquered faith buildings on siege capture (strip disallowed, clamp T2 to T1 for SYNCRETIC)", () => {
    const { state, map } = makeBaseState(6106);
    const bjornHold = state.settlements.find((s) => s.factionId === "clan-bjorn")!;
    const astridHold = state.settlements.find((s) => s.factionId === "clan-astrid")!;
    const bjornHird = state.warbands.find((w) => w.id === "clan-bjorn-hird")!;

    // Find a passable land neighbor of astridHold for the besieger
    const astridIdx = map.getTileIndex(astridHold.coord.q, astridHold.coord.r);
    let siegeCoord = bjornHird.coord;
    for (let d = 0; d < 6; d++) {
      const nIdx = map.getNeighborIndex(astridIdx, d as 0 | 1 | 2 | 3 | 4 | 5);
      if (nIdx !== -1 && isLandPassable(map.tiles[nIdx]!)) {
        siegeCoord = { q: map.tiles[nIdx]!.q, r: map.tiles[nIdx]!.r };
        break;
      }
    }

    // Scenario A: CHRISTIAN victor storms settlement with SHRINE + THRALL_QUARTERS + FARMSTEAD
    const christianBjorn: FactionState = {
      ...state.factions.find((f) => f.id === "clan-bjorn")!,
      religion: {
        ...state.factions.find((f) => f.id === "clan-bjorn")!.religion,
        christianArrivalTriggered: true,
        christianArrivalTurn: 1,
        faithPath: "CHRISTIAN",
        faithChosenTurn: 1
      }
    };
    const astridTargetA: Settlement = {
      ...astridHold,
      buildings: [
        { kind: "SHRINE", tier: 2, masteryXp: 0, idleTurns: 0 },
        { kind: "THRALL_QUARTERS", tier: 1, masteryXp: 0, idleTurns: 0 },
        { kind: "FARMSTEAD", tier: 1, masteryXp: 0, idleTurns: 0 }
      ]
    };
    const besiegerA = { ...bjornHird, coord: siegeCoord, embarked: false };
    const settlementsA: Settlement[] = [bjornHold, astridTargetA];
    const warbandsA = [besiegerA];
    const siegesA = [
      {
        id: "sg-1",
        settlementId: astridTargetA.id,
        besiegerFactionId: "clan-bjorn",
        besiegerWarbandId: besiegerA.id,
        turnsUnderSiege: 1,
        rationing: "FULL" as const,
        coastalBlockaded: false,
        rams: 0,
        towers: 0
      }
    ];
    const fMapA = new Map<string, FactionState>([
      ["clan-bjorn", christianBjorn],
      ["clan-astrid", state.factions.find((f) => f.id === "clan-astrid")!]
    ]);
    applySiegeAssaultOutcome(
      2,
      settlementsA,
      warbandsA,
      siegesA,
      map,
      "clan-bjorn",
      "sg-1",
      {
        winner: "ATTACKER",
        ticks: 10,
        attackerCasualties: 0,
        defenderCasualties: 30,
        skippedOpeningVolley: false,
        attackers: besiegerA.regiments.map((r) => ({
          id: r.id,
          remainingCount: r.count,
          kills: 10,
          xpGained: 10,
          routed: false,
          remainingStaminaBp: 8000,
          remainingMoraleBp: 9000
        })),
        defenders: [
          {
            id: `${astridTargetA.id}::garrison-1`,
            remainingCount: 0,
            kills: 0,
            xpGained: 0,
            routed: true,
            remainingStaminaBp: 0,
            remainingMoraleBp: 0
          }
        ],
        frames: []
      },
      false,
      [],
      fMapA
    );
    const capturedA = settlementsA.find((s) => s.id === astridTargetA.id)!;
    expect(capturedA.factionId).toBe("clan-bjorn");
    expect(capturedA.buildings.map((b) => b.kind)).toEqual(["FARMSTEAD"]);

    // Scenario B: SYNCRETIC victor captures undefended hold with T2 CHURCH & T2 SHRINE -> clamped to T1
    const syncreticBjorn: FactionState = {
      ...state.factions.find((f) => f.id === "clan-bjorn")!,
      religion: {
        ...state.factions.find((f) => f.id === "clan-bjorn")!.religion,
        christianArrivalTriggered: true,
        christianArrivalTurn: 1,
        faithPath: "SYNCRETIC",
        faithChosenTurn: 1
      }
    };
    const astridTargetB: Settlement = {
      ...astridHold,
      garrisonCasualties: Math.max(20, Math.floor(computeSettlementCapacity(astridHold).garrisonCap / 2)),
      buildings: [
        { kind: "CHURCH", tier: 2, masteryXp: 0, idleTurns: 0 },
        { kind: "SHRINE", tier: 2, masteryXp: 0, idleTurns: 0 }
      ]
    };
    const fMapB = new Map<string, FactionState>([
      ["clan-bjorn", syncreticBjorn],
      ["clan-astrid", state.factions.find((f) => f.id === "clan-astrid")!]
    ]);
    const resB = resolveSiegesForTurn(
      2,
      "Spring",
      0,
      map,
      [bjornHold, astridTargetB],
      [besiegerA],
      [
        {
          id: "sg-2",
          settlementId: astridTargetB.id,
          besiegerFactionId: "clan-bjorn",
          besiegerWarbandId: besiegerA.id,
          turnsUnderSiege: 1,
          rationing: "FULL",
          coastalBlockaded: false,
          rams: 0,
          towers: 0
        }
      ],
      [],
      fMapB
    );
    const capturedB = resB.settlements.find((s) => s.id === astridTargetB.id)!;
    expect(capturedB.factionId).toBe("clan-bjorn");
    expect(capturedB.buildings.find((b) => b.kind === "CHURCH")?.tier).toBe(1);
    expect(capturedB.buildings.find((b) => b.kind === "SHRINE")?.tier).toBe(1);
  });

  it("caps manumission Karl gain to actual thralls freed so phantom Karls are never spawned", () => {
    const { state, map } = makeBaseState(6107);
    const hold = state.settlements.find((s) => s.factionId === "clan-bjorn")!;
    const staged: GameState = {
      ...withFaction(state, {
        pendingDilemmas: [
          {
            instanceId: "d-1-manumit",
            dilemmaId: "THRALL_RUNAWAYS",
            factionId: "clan-bjorn",
            settlementId: hold.id,
            createdTurn: 1
          }
        ]
      }),
      settlements: state.settlements.map((s) =>
        s.id === hold.id ? { ...s, karls: 100, thralls: 2 } : s
      )
    };

    const res = applyCommand(
      staged,
      {
        type: "RESOLVE_DILEMMA",
        factionId: "clan-bjorn",
        instanceId: "d-1-manumit",
        optionId: "OFFER_AMNESTY"
      },
      map
    );
    const after = res.state.settlements.find((s) => s.id === hold.id)!;
    expect(after.thralls).toBe(0);
    expect(after.karls).toBe(102); // Only 2 freed, NOT +6!
  });

  it("resolves all 3 CHRISTIAN_ARRIVAL options, clamps THOR naval MP on conversion, and ticks 12-turn unrest penalty", () => {
    const { state, map } = makeBaseState(6108);
    const hold = state.settlements.find((s) => s.factionId === "clan-bjorn")!;
    const baseRel = state.factions.find((f) => f.id === "clan-bjorn")!.religion;

    // Give clan-bjorn THOR cult + embarked warband + CHRISTIAN_ARRIVAL pending
    const withThor = applyCommand(
      state,
      { type: "SET_CULT_FOCUS", factionId: "clan-bjorn", cult: "THOR" },
      map
    ).state;
    const embarkedState: GameState = {
      ...withFaction(withThor, {
        religion: {
          ...withThor.factions.find((f) => f.id === "clan-bjorn")!.religion,
          christianArrivalTriggered: true,
          christianArrivalTurn: 1
        },
        pendingDilemmas: [
          {
            instanceId: "d-1-arrival",
            dilemmaId: "CHRISTIAN_ARRIVAL",
            factionId: "clan-bjorn",
            settlementId: hold.id,
            createdTurn: 1
          }
        ]
      }),
      warbands: withThor.warbands.map((w) =>
        w.id === "clan-bjorn-hird"
          ? { ...w, embarked: true, maxMp: w.maxMp + 4, remainingMp: w.maxMp + 4 }
          : w
      )
    };
    const thorEmbarkedBefore = embarkedState.warbands.find((w) => w.id === "clan-bjorn-hird")!;

    // Option 1: CONVERT via RESOLVE_DILEMMA -> clamps THOR naval MP, uses label in event, starts 4-turn unrest
    const convRes = applyCommand(
      embarkedState,
      {
        type: "RESOLVE_DILEMMA",
        factionId: "clan-bjorn",
        instanceId: "d-1-arrival",
        optionId: "CONVERT"
      },
      map
    );
    const convFaction = convRes.state.factions.find((f) => f.id === "clan-bjorn")!;
    const convWarband = convRes.state.warbands.find((w) => w.id === "clan-bjorn-hird")!;
    expect(convFaction.religion.faithPath).toBe("CHRISTIAN");
    expect(convFaction.religion.cultFocus).toBe("NONE");
    expect(convFaction.research).toBe(12);
    expect(convWarband.maxMp).toBe(thorEmbarkedBefore.maxMp - 4);
    expect(convWarband.remainingMp).toBeLessThanOrEqual(convWarband.maxMp);
    const faithEvent = convRes.events.find((e) => e.kind === "FAITH_PATH_CHOSEN");
    expect(faithEvent?.message).toContain(FAITH_PATH_SPECS.CHRISTIAN.label);

    // 4-turn religiousUnrestTurns countdown & -8 cohesion penalty in computeSettlementYield
    const convHold = convRes.state.settlements.find((s) => s.id === hold.id)!;
    const yieldWithUnrest = computeSettlementYield(convHold, "Spring", null, convFaction);
    const yieldNoUnrest = computeSettlementYield(convHold, "Spring", null, {
      ...convFaction,
      religion: { ...convFaction.religion, religiousUnrestTurns: 0 }
    });
    expect(yieldNoUnrest.cohesionTarget - yieldWithUnrest.cohesionTarget).toBe(
      CONVERSION_UNREST_COHESION_PENALTY
    );

    let cur = convRes.state;
    for (let expected = CONVERSION_UNREST_TURNS - 1; expected >= 0; expected--) {
      cur = advanceTurns(cur, 1, map);
      expect(cur.factions.find((f) => f.id === "clan-bjorn")!.religion.religiousUnrestTurns).toBe(
        expected
      );
    }

    // Option 2: RESIST via RESOLVE_DILEMMA
    const resistRes = applyCommand(
      embarkedState,
      {
        type: "RESOLVE_DILEMMA",
        factionId: "clan-bjorn",
        instanceId: "d-1-arrival",
        optionId: "RESIST"
      },
      map
    );
    const resistFaction = resistRes.state.factions.find((f) => f.id === "clan-bjorn")!;
    expect(resistFaction.religion.faithPath).toBe("RESIST_NORSE");
    expect(resistFaction.religion.cultFocus).toBe("THOR");
    expect(resistFaction.renown).toBe(12);
    expect(resistRes.events.find((e) => e.kind === "FAITH_PATH_CHOSEN")?.message).toContain(
      FAITH_PATH_SPECS.RESIST_NORSE.label
    );

    // Option 3: SYNCRETIC via RESOLVE_DILEMMA
    const synRes = applyCommand(
      embarkedState,
      {
        type: "RESOLVE_DILEMMA",
        factionId: "clan-bjorn",
        instanceId: "d-1-arrival",
        optionId: "SYNCRETIC"
      },
      map
    );
    const synFaction = synRes.state.factions.find((f) => f.id === "clan-bjorn")!;
    expect(synFaction.religion.faithPath).toBe("SYNCRETIC");
    expect(synFaction.treasury.silver).toBe(embarkedState.factions[1]!.treasury.silver + 15);
    expect(synRes.events.find((e) => e.kind === "FAITH_PATH_CHOSEN")?.message).toContain(
      FAITH_PATH_SPECS.SYNCRETIC.label
    );
    expect(baseRel.faithPath).toBe("NORSE_TRADITIONAL");
  });

  it("handles simultaneous TurnBatch phase ordering, 0-settlement dilemma resolution, inland capital colonies, and costSilver rejection", () => {
    const { state, map } = makeBaseState(6109);
    const hold = state.settlements.find((s) => s.factionId === "clan-bjorn")!;
    const baseRel = state.factions.find((f) => f.id === "clan-bjorn")!.religion;

    // 1. Simultaneous TurnBatch ordering: START_CONSTRUCTION(CHURCH) listed BEFORE CHOOSE_FAITH_PATH(CHRISTIAN)
    const arrivalReady = withFaction(state, {
      treasury: { timber: 300, iron: 100, stone: 200, silver: 300 },
      religion: { ...baseRel, christianArrivalTriggered: true, christianArrivalTurn: 1 }
    });
    const batchRes = applyTurnBatch(
      arrivalReady,
      {
        turn: arrivalReady.turn,
        commands: [
          {
            type: "START_CONSTRUCTION",
            factionId: "clan-bjorn",
            settlementId: hold.id,
            action: "BUILD",
            buildingKind: "CHURCH"
          },
          {
            type: "CHOOSE_FAITH_PATH",
            factionId: "clan-bjorn",
            faithPath: "CHRISTIAN"
          }
        ]
      },
      map
    );
    expect(batchRes.state.factions.find((f) => f.id === "clan-bjorn")!.religion.faithPath).toBe(
      "CHRISTIAN"
    );
    expect(
      advanceTurns(batchRes.state, BUILDING_SPECS.CHURCH.tiers[0]!.buildTurns, map).settlements
        .find((s) => s.id === hold.id)!
        .buildings.some((b) => b.kind === "CHURCH")
    ).toBe(true);

    // 2. 0-settlement dilemma resolution still succeeds and applies faction-level effects
    const zeroHoldState: GameState = {
      ...withFaction(state, {
        pendingDilemmas: [
          {
            instanceId: "d-1-zero",
            dilemmaId: "SILVER_HOARD",
            factionId: "clan-bjorn",
            settlementId: hold.id,
            createdTurn: 1
          }
        ]
      }),
      settlements: state.settlements.filter((s) => s.factionId !== "clan-bjorn"),
      ownedSettlements: { ...state.ownedSettlements, "clan-bjorn": [] }
    };
    const zeroRes = applyCommand(
      zeroHoldState,
      {
        type: "RESOLVE_DILEMMA",
        factionId: "clan-bjorn",
        instanceId: "d-1-zero",
        optionId: "FUND_SCHOLARSHIP"
      },
      map
    );
    const zeroBjorn = zeroRes.state.factions.find((f) => f.id === "clan-bjorn")!;
    expect(zeroBjorn.pendingDilemmas).toHaveLength(0);
    expect(zeroBjorn.research).toBe(14);
    expect(zeroBjorn.renown).toBe(4);

    // 3. costSilver insufficiency rejection
    const brokeState = withFaction(state, {
      treasury: { timber: 100, iron: 50, stone: 50, silver: 5 },
      pendingDilemmas: [
        {
          instanceId: "d-1-broke",
          dilemmaId: "TRAVELING_SKALD",
          factionId: "clan-bjorn",
          settlementId: hold.id,
          createdTurn: 1
        }
      ]
    });
    expect(() =>
      applyCommand(
        brokeState,
        {
          type: "RESOLVE_DILEMMA",
          factionId: "clan-bjorn",
          instanceId: "d-1-broke",
          optionId: "COMMISSION_RUNES"
        },
        map
      )
    ).toThrow(/insufficient silver/i);

    // 4. Inland capital with coastal & thrall colony can still trigger harbor/thrall dilemmas
    const inlandCapital: Settlement = {
      ...hold,
      id: "clan-bjorn-cap-inland",
      isCapital: true,
      hasHarbor: false,
      thralls: 0
    };
    const coastalThrallColony: Settlement = {
      ...hold,
      id: "clan-bjorn-colony-coast",
      name: "Coastal Colony",
      isCapital: false,
      hasHarbor: true,
      thralls: 12,
      coord: { q: hold.coord.q + 1, r: hold.coord.r }
    };
    // Put all other dilemmas on cooldown so only harbor/thrall dilemmas remain eligible
    const fullHistory = DILEMMA_CATALOG.filter(
      (d) => d.id !== "WHALE_BEACHING" && d.id !== "THRALL_RUNAWAYS"
    ).map((d) => ({ dilemmaId: d.id, lastTriggeredTurn: 10 }));
    const colonyFaction: FactionState = {
      ...state.factions.find((f) => f.id === "clan-bjorn")!,
      dilemmaHistory: fullHistory
    };
    let triggeredTargetId: string | null = null;
    for (let seed = 1; seed <= 40; seed++) {
      const fMap = new Map<string, FactionState>([[colonyFaction.id, { ...colonyFaction }]]);
      const sList: Settlement[] = [{ ...inlandCapital }, { ...coastalThrallColony }];
      resolveReligionAndDilemmasForTurn(
        20,
        "Spring",
        0,
        Xoshiro128StarStar.fromSeed(seed),
        fMap,
        sList,
        []
      );
      const pd = fMap.get(colonyFaction.id)!.pendingDilemmas[0];
      if (pd) {
        triggeredTargetId = pd.settlementId;
        break;
      }
    }
    expect(triggeredTargetId).toBe(coastalThrallColony.id);
  });
});

describe("M6 dilemma deadline", () => {
  it("lapses a pending dilemma after the deadline without effects and frees the inbox", () => {
    const { state } = makeBaseState(6101);
    const bjorn = state.factions.find((f) => f.id === "clan-bjorn")!;
    const capital = state.settlements.find((s) => s.factionId === "clan-bjorn")!;
    const pending = {
      instanceId: "d-3-clan-bjorn-REFUGEE_BOATS",
      dilemmaId: "REFUGEE_BOATS",
      factionId: "clan-bjorn",
      settlementId: capital.id,
      createdTurn: 3
    };
    const factionMap = new Map<string, FactionState>([
      [bjorn.id, { ...bjorn, pendingDilemmas: [pending] }]
    ]);
    const settlements: Settlement[] = [{ ...capital }];
    const events: TurnEvent[] = [];
    const rng = Xoshiro128StarStar.fromSeed(6101);

    resolveReligionAndDilemmasForTurn(8, "Spring", 0, rng, factionMap, settlements, events);
    expect(factionMap.get(bjorn.id)!.pendingDilemmas).toEqual([pending]);
    expect(events.some((e) => e.kind === "DILEMMA_EXPIRED")).toBe(false);

    const silverBefore = factionMap.get(bjorn.id)!.treasury.silver;
    resolveReligionAndDilemmasForTurn(9, "Spring", 0, rng, factionMap, settlements, events);
    const after = factionMap.get(bjorn.id)!;
    expect(after.pendingDilemmas.some((p) => p.instanceId === pending.instanceId)).toBe(false);
    expect(after.treasury.silver).toBe(silverBefore);
    expect(after.religion.faithPath).toBe(bjorn.religion.faithPath);
    expect(events.filter((e) => e.kind === "DILEMMA_EXPIRED")).toHaveLength(1);
  });
});

describe("M6 dilemma deadline countdown", () => {
  it("counts down turns until the pending dilemma lapses", () => {
    const pending = { instanceId: "d-4-x", dilemmaId: "REFUGEE_BOATS", factionId: "clan-bjorn", settlementId: "s", createdTurn: 4 };
    expect(dilemmaTurnsRemaining(pending, 4)).toBe(DILEMMA_DEADLINE_TURNS);
    expect(dilemmaTurnsRemaining(pending, 9)).toBe(1);
    expect(dilemmaTurnsRemaining(pending, 10)).toBe(0);
  });
});
