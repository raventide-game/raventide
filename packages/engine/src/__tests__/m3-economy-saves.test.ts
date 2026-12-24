import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  applyCommand,
  applyTurnBatch,
  BUILDING_SPECS,
  canonicalStringify,
  computeFactionVisibility,
  computeSeasonalWarbandMaxMp,
  computeSettlementCapacity,
  computeSlaveRevoltRiskPct,
  computeStateHash,
  createInitialState,
  decodeSaveFile,
  encodeSaveFile,
  getFactionObservers,
  HALL_TIER_SPECS,
  HexMap,
  loadSimWasm,
  MAX_HEADER_BYTES,
  MAX_PAYLOAD_BYTES,
  MAX_SAVE_BYTES,
  SEASON_MODIFIERS,
  TWIN_FJORDS_MAP,
  type BuildingKind,
  type GameState,
  type SaveFileHeader
} from "../index.js";

const engineRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const wasmPath = path.join(engineRoot, "wasm", "raventide_sim_wasm.wasm");

function assertEconomyInvariants(state: GameState): void {
  for (const faction of state.factions) {
    expect(Number.isSafeInteger(faction.treasury.timber)).toBe(true);
    expect(Number.isSafeInteger(faction.treasury.iron)).toBe(true);
    expect(Number.isSafeInteger(faction.treasury.stone)).toBe(true);
    expect(Number.isSafeInteger(faction.treasury.silver)).toBe(true);
    expect(faction.treasury.timber).toBeGreaterThanOrEqual(0);
    expect(faction.treasury.iron).toBeGreaterThanOrEqual(0);
    expect(faction.treasury.stone).toBeGreaterThanOrEqual(0);
    expect(faction.treasury.silver).toBeGreaterThanOrEqual(0);
  }

  for (const s of state.settlements) {
    const cap = computeSettlementCapacity(s);
    expect(Number.isSafeInteger(s.food)).toBe(true);
    expect(s.food).toBeGreaterThanOrEqual(0);
    expect(s.food).toBeLessThanOrEqual(cap.granaryCap);
    expect(s.karls).toBeGreaterThanOrEqual(10);
    expect(s.thralls).toBeGreaterThanOrEqual(0);
    expect(s.refugees).toBeGreaterThanOrEqual(0);
    expect(s.karls + s.thralls + s.refugees).toBeLessThanOrEqual(cap.popCap);
    expect(s.cohesion).toBeGreaterThanOrEqual(0);
    expect(s.cohesion).toBeLessThanOrEqual(100);
    expect(s.buildings.length).toBeLessThanOrEqual(cap.maxSlots);
    const risk = computeSlaveRevoltRiskPct(s);
    expect(risk).toBeGreaterThanOrEqual(0);
    expect(risk).toBeLessThanOrEqual(100);
  }
}

describe("M3 Settlements, Economy, 4-Season Cycle & Encrypted Saves", () => {
  const twinFjords = HexMap.fromDefinition(TWIN_FJORDS_MAP);

  const advanceMonths = (state: GameState, months: number): GameState => {
    let next = state;
    for (let i = 0; i < months; i++) {
      next = applyTurnBatch(next, { turn: next.turn, commands: [] }, twinFjords).state;
    }
    return next;
  };

  it("initializes starting capital settlements with treasury, social strata, and Total War-style slots", () => {
    const state = createInitialState(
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

    expect(state.settlements.length).toBeGreaterThanOrEqual(2);
    const capital = state.settlements.find(
      (s) => s.factionId === "clan-bjorn" && s.isCapital
    );
    expect(capital).toBeDefined();
    expect(capital!.hallTier).toBe(1);
    expect(computeSettlementCapacity(capital!).maxSlots).toBe(HALL_TIER_SPECS[1].capitalSlots);
    expect(capital!.karls).toBeGreaterThan(0);
    expect(capital!.food).toBeGreaterThan(0);

    const bjorn = state.factions.find((f) => f.id === "clan-bjorn")!;
    expect(bjorn.treasury.timber).toBeGreaterThan(0);
    expect(bjorn.treasury.silver).toBeGreaterThan(0);
    assertEconomyInvariants(state);
  });

  it("supports building, upgrading, and cancelling settlement structures within slot & treasury limits", () => {
    const initial = createInitialState(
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
    const capital = initial.settlements.find((s) => s.factionId === "clan-bjorn" && s.isCapital)!;
    const timberBefore = initial.factions.find((f) => f.id === "clan-bjorn")!.treasury.timber;

    // Queue a Lumber Camp (Tier 1)
    const queued = applyCommand(
      initial,
      {
        type: "START_CONSTRUCTION",
        factionId: "clan-bjorn",
        settlementId: capital.id,
        action: "BUILD",
        buildingKind: "LUMBER_CAMP"
      },
      twinFjords
    );

    const capitalQueued = queued.state.settlements.find((s) => s.id === capital.id)!;
    expect(capitalQueued.constructions).not.toEqual([]);
    expect(capitalQueued.constructions[0]!.buildingKind).toBe("LUMBER_CAMP");
    const timberAfterQueue = queued.state.factions.find((f) => f.id === "clan-bjorn")!.treasury.timber;
    expect(timberAfterQueue).toBe(timberBefore - BUILDING_SPECS.LUMBER_CAMP.tiers[0]!.cost.timber);

    // Reject a second concurrent construction in the same settlement
    expect(() =>
      applyCommand(
        queued.state,
        {
          type: "START_CONSTRUCTION",
          factionId: "clan-bjorn",
          settlementId: capital.id,
          action: "BUILD",
          buildingKind: "GRANARY"
        },
        twinFjords
      )
    ).toThrow(/construction/i);

    // Cancel refunds 50% of cost and clears queue
    const cancelled = applyCommand(
      queued.state,
      {
        type: "CANCEL_CONSTRUCTION",
        factionId: "clan-bjorn",
        settlementId: capital.id,
        buildingKind: "LUMBER_CAMP"
      },
      twinFjords
    );
    expect(cancelled.state.settlements.find((s) => s.id === capital.id)!.constructions).toEqual([]);
    const timberAfterCancel = cancelled.state.factions.find((f) => f.id === "clan-bjorn")!.treasury.timber;
    expect(timberAfterCancel).toBeGreaterThan(timberAfterQueue);

    // Re-queue on the next turn and advance turns until Lumber Camp completes
    const nextTurn = applyTurnBatch(cancelled.state, { turn: cancelled.state.turn, commands: [] }, twinFjords).state;
    let cur = applyCommand(
      nextTurn,
      {
        type: "START_CONSTRUCTION",
        factionId: "clan-bjorn",
        settlementId: capital.id,
        action: "BUILD",
        buildingKind: "LUMBER_CAMP"
      },
      twinFjords
    ).state;

    const buildTurns = BUILDING_SPECS.LUMBER_CAMP.tiers[0]!.buildTurns;
    for (let t = 0; t < buildTurns; t++) {
      cur = applyTurnBatch(cur, { turn: cur.turn, commands: [] }, twinFjords).state;
    }

    const builtSettlement = cur.settlements.find((s) => s.id === capital.id)!;
    expect(builtSettlement.constructions).toEqual([]);
    expect(builtSettlement.buildings.some((b) => b.kind === "LUMBER_CAMP" && b.tier === 1)).toBe(true);
  });

  it("models non-linear Slave Revolt Risk rising quadratically with thrall share", () => {
    const base = createInitialState(
      {
        seed: 79301,
        mapId: "twin-fjords",
        factions: [{ id: "clan-bjorn", name: "Clan Bjorn", isHuman: true }]
      },
      twinFjords
    ).settlements[0]!;

    const lowThralls = computeSlaveRevoltRiskPct({ ...base, karls: 100, thralls: 10, cohesion: 75 });
    const midThralls = computeSlaveRevoltRiskPct({ ...base, karls: 100, thralls: 60, cohesion: 75 });
    const highThralls = computeSlaveRevoltRiskPct({ ...base, karls: 60, thralls: 120, cohesion: 75 });

    expect(lowThralls).toBe(0);
    expect(midThralls).toBeGreaterThan(lowThralls);
    expect(highThralls).toBeGreaterThan(midThralls * 2);
  });

  it("applies 4-season modifiers: Autumn harvest bumper, Winter food burn & outside-settlement attrition", () => {
    expect(SEASON_MODIFIERS.Autumn.cropYieldPct).toBeGreaterThan(SEASON_MODIFIERS.Spring.cropYieldPct);
    expect(SEASON_MODIFIERS.Winter.foodBurnPct).toBeGreaterThan(SEASON_MODIFIERS.Spring.foodBurnPct);
    expect(SEASON_MODIFIERS.Winter.mpDelta).toBeLessThan(0);
    expect(SEASON_MODIFIERS.Summer.mpDelta).toBeGreaterThan(0);

    let state = createInitialState(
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

    // Advance three months per season: Spring -> Summer -> Autumn -> Winter
    state = advanceMonths(state, 3); // Summer
    expect(state.season).toBe("Summer");
    const scoutSummer = state.warbands.find((w) => w.id === "clan-bjorn-scout")!;
    expect(scoutSummer.remainingMp).toBe(scoutSummer.maxMp + SEASON_MODIFIERS.Summer.mpDelta);

    state = advanceMonths(state, 3); // Autumn
    expect(state.season).toBe("Autumn");

    state = advanceMonths(state, 3); // Winter
    expect(state.season).toBe("Winter");
    const scoutWinterBefore = state.warbands.find((w) => w.id === "clan-bjorn-scout")!;
    const hirdWinterBefore = state.warbands.find((w) => w.id === "clan-bjorn-hird")!;
    expect(scoutWinterBefore.remainingMp).toBe(scoutWinterBefore.maxMp + SEASON_MODIFIERS.Winter.mpDelta);

    // Resolve one Winter month (Early Winter):
    // Scout is outside settlement -> suffers winter attrition; Hird is inside Hrafnsvik -> sheltered (0 attrition)
    const afterWinter = applyTurnBatch(state, { turn: state.turn, commands: [] }, twinFjords);
    const scoutAfter = afterWinter.state.warbands.find((w) => w.id === "clan-bjorn-scout")!;
    const hirdAfter = afterWinter.state.warbands.find((w) => w.id === "clan-bjorn-hird")!;
    expect(scoutAfter.regiments[0]!.count).toBeLessThan(scoutWinterBefore.regiments[0]!.count);
    expect(hirdAfter.regiments[0]!.count).toBe(hirdWinterBefore.regiments[0]!.count);
    expect(afterWinter.events.some((e) => e.kind === "WINTER_ATTRITION")).toBe(true);
  });

  it("satisfies all economy & population invariants across a deterministic 20-turn headless simulation", () => {
    const runSim = (): GameState => {
      let state = createInitialState(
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
      const capitalId = state.settlements.find((s) => s.factionId === "clan-bjorn" && s.isCapital)!.id;
      const buildOrder = ["FARMSTEAD", "LUMBER_CAMP", "GRANARY", "TRADING_POST"] as const;
      let buildCursor = 0;

      for (let turn = 1; turn <= 20; turn++) {
        const cap = state.settlements.find((s) => s.id === capitalId)!;
        const bjorn = state.factions.find((f) => f.id === "clan-bjorn")!;
        const commands = [];

        if (cap.constructions.length === 0 && buildCursor < buildOrder.length) {
          const kind = buildOrder[buildCursor]!;
          const cost = BUILDING_SPECS[kind].tiers[0]!.cost;
          if (
            bjorn.treasury.timber >= cost.timber &&
            bjorn.treasury.iron >= cost.iron &&
            bjorn.treasury.stone >= cost.stone &&
            bjorn.treasury.silver >= cost.silver
          ) {
            commands.push({
              type: "START_CONSTRUCTION" as const,
              factionId: "clan-bjorn",
              settlementId: capitalId,
              action: "BUILD" as const,
              buildingKind: kind
            });
            buildCursor += 1;
          }
        }

        state = applyTurnBatch(state, { turn: state.turn, commands }, twinFjords).state;
        assertEconomyInvariants(state);
      }
      return state;
    };

    const runA = runSim();
    const runB = runSim();
    expect(runA.turn).toBe(21);
    expect(runA.year).toBe(794);
    expect(computeStateHash(runA)).toBe(computeStateHash(runB));
  });

  it("encrypts, compresses, decrypts, and bit-identically restores GameState via Rust/WASM AES-256-GCM and rejects any 1-byte tamper", async () => {
    const wasmBytes = readFileSync(wasmPath);
    const sim = await loadSimWasm(wasmBytes);

    let state = createInitialState(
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
    const capId = state.settlements.find((s) => s.factionId === "clan-bjorn" && s.isCapital)!.id;
    state = applyCommand(
      state,
      {
        type: "START_CONSTRUCTION",
        factionId: "clan-bjorn",
        settlementId: capId,
        action: "BUILD",
        buildingKind: "FARMSTEAD"
      },
      twinFjords
    ).state;
    state = applyTurnBatch(state, { turn: 1, commands: [] }, twinFjords).state;

    const originalHash = computeStateHash(state);
    const salt = new Uint8Array(16).fill(0x3c);
    const nonce = new Uint8Array(12).fill(0x9a);

    const sealed = encodeSaveFile(sim, state, { mode: "sp", salt, nonce });
    expect(sealed[0]).toBe(0x52); // 'R'
    expect(sealed[1]).toBe(0x56); // 'V'
    expect(sealed[2]).toBe(0x54); // 'T'
    expect(sealed[3]).toBe(0x44); // 'D'

    const decoded: { header: SaveFileHeader; state: GameState } = decodeSaveFile(sim, sealed);
    expect(decoded.header.turn).toBe(state.turn);
    expect(decoded.header.stateHash).toBe(originalHash);
    expect(computeStateHash(decoded.state)).toBe(originalHash);

    // Negative tamper test: flipping 1 byte in header, ciphertext, or GCM tag cleanly rejects load
    const tamperOffsets = [0, 6, 22, 42, Math.floor(sealed.length / 2), sealed.length - 1];
    for (const offset of tamperOffsets) {
      const tampered = sealed.slice();
      tampered[offset] = tampered[offset]! ^ 0x01;
      expect(() => decodeSaveFile(sim, tampered)).toThrow(/corrupted or tampered/i);
    }
  });

  it("handles UPGRADE_HALL, UPGRADE_BUILDING, harbor/slot/resource/owner guards, and rejects invalid actions or prototype keys", () => {
    const base = createInitialState(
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

    // Give clan-bjorn abundant treasury for multi-tier testing
    let state: GameState = {
      ...base,
      factions: base.factions.map((f) =>
        f.id === "clan-bjorn"
          ? { ...f, treasury: { timber: 2000, iron: 500, stone: 1000, silver: 2500 } }
          : f
      )
    };
    const cap = state.settlements.find((s) => s.factionId === "clan-bjorn" && s.isCapital)!;

    // Non-owner rejection for START_CONSTRUCTION
    expect(() =>
      applyCommand(
        state,
        {
          type: "START_CONSTRUCTION",
          factionId: "clan-astrid",
          settlementId: cap.id,
          action: "BUILD",
          buildingKind: "FARMSTEAD"
        },
        twinFjords
      )
    ).toThrow(/does not own settlement/i);

    // Prototype key ("toString", "__proto__") and invalid runtime action rejection
    expect(() =>
      applyCommand(
        state,
        {
          type: "START_CONSTRUCTION",
          factionId: "clan-bjorn",
          settlementId: cap.id,
          action: "BUILD",
          buildingKind: "toString" as unknown as BuildingKind
        },
        twinFjords
      )
    ).toThrow(/Unknown buildingKind/i);

    expect(() =>
      applyCommand(
        state,
        {
          type: "START_CONSTRUCTION",
          factionId: "clan-bjorn",
          settlementId: cap.id,
          action: "DEMOLISH" as unknown as "BUILD",
          buildingKind: "FARMSTEAD"
        },
        twinFjords
      )
    ).toThrow(/Unknown construction action/i);

    // Spurious buildingKind on UPGRADE_HALL must be rejected
    expect(() =>
      applyCommand(
        state,
        {
          type: "START_CONSTRUCTION",
          factionId: "clan-bjorn",
          settlementId: cap.id,
          action: "UPGRADE_HALL",
          buildingKind: "FARMSTEAD"
        },
        twinFjords
      )
    ).toThrow(/buildingKind/i);

    // requiresHarbor rejection on a landlocked settlement
    const landlockedState: GameState = {
      ...state,
      settlements: state.settlements.map((s) =>
        s.id === cap.id ? { ...s, hasHarbor: false } : s
      )
    };
    expect(() =>
      applyCommand(
        landlockedState,
        {
          type: "START_CONSTRUCTION",
          factionId: "clan-bjorn",
          settlementId: cap.id,
          action: "BUILD",
          buildingKind: "WHARF"
        },
        twinFjords
      )
    ).toThrow(/requires a coastal harbor/i);

    // Insufficient resources rejection
    const brokeState: GameState = {
      ...state,
      factions: state.factions.map((f) =>
        f.id === "clan-bjorn"
          ? { ...f, treasury: { timber: 0, iron: 0, stone: 0, silver: 0 } }
          : f
      )
    };
    expect(() =>
      applyCommand(
        brokeState,
        {
          type: "START_CONSTRUCTION",
          factionId: "clan-bjorn",
          settlementId: cap.id,
          action: "BUILD",
          buildingKind: "FARMSTEAD"
        },
        twinFjords
      )
    ).toThrow(/Insufficient resources/i);

    // UPGRADE_HALL completes after buildTurns and increases hallTier & slot cap without storing buildingKind
    let hallQueued = applyCommand(
      state,
      {
        type: "START_CONSTRUCTION",
        factionId: "clan-bjorn",
        settlementId: cap.id,
        action: "UPGRADE_HALL"
      },
      twinFjords
    ).state;
    const activeHall = hallQueued.settlements.find((s) => s.id === cap.id)!.constructions[0]!;
    expect(activeHall.action).toBe("UPGRADE_HALL");
    expect(activeHall.buildingKind).toBeUndefined();

    // Non-owner cannot cancel active construction
    expect(() =>
      applyCommand(
        hallQueued,
        {
          type: "CANCEL_CONSTRUCTION",
          factionId: "clan-astrid",
          settlementId: cap.id
        },
        twinFjords
      )
    ).toThrow(/does not own settlement/i);

    for (let t = 0; t < HALL_TIER_SPECS[2].buildTurns; t++) {
      hallQueued = applyTurnBatch(hallQueued, { turn: hallQueued.turn, commands: [] }, twinFjords).state;
    }
    const upgradedCap = hallQueued.settlements.find((s) => s.id === cap.id)!;
    expect(upgradedCap.hallTier).toBe(2);
    expect(computeSettlementCapacity(upgradedCap).maxSlots).toBe(HALL_TIER_SPECS[2].capitalSlots);

    // Build FARMSTEAD Tier 1 then UPGRADE_BUILDING to Tier 2
    let built = applyCommand(
      hallQueued,
      {
        type: "START_CONSTRUCTION",
        factionId: "clan-bjorn",
        settlementId: cap.id,
        action: "BUILD",
        buildingKind: "FARMSTEAD"
      },
      twinFjords
    ).state;
    for (let t = 0; t < BUILDING_SPECS.FARMSTEAD.tiers[0]!.buildTurns; t++) {
      built = applyTurnBatch(built, { turn: built.turn, commands: [] }, twinFjords).state;
    }
    let upgradedFarm = applyCommand(
      built,
      {
        type: "START_CONSTRUCTION",
        factionId: "clan-bjorn",
        settlementId: cap.id,
        action: "UPGRADE_BUILDING",
        buildingKind: "FARMSTEAD"
      },
      twinFjords
    ).state;
    for (let t = 0; t < BUILDING_SPECS.FARMSTEAD.tiers[1]!.buildTurns; t++) {
      upgradedFarm = applyTurnBatch(upgradedFarm, { turn: upgradedFarm.turn, commands: [] }, twinFjords).state;
    }
    const farmEntry = upgradedFarm.settlements
      .find((s) => s.id === cap.id)!
      .buildings.find((b) => b.kind === "FARMSTEAD");
    expect(farmEntry?.tier).toBe(2);

    // Reject upgrading past max tier
    expect(() =>
      applyCommand(
        upgradedFarm,
        {
          type: "START_CONSTRUCTION",
          factionId: "clan-bjorn",
          settlementId: cap.id,
          action: "UPGRADE_BUILDING",
          buildingKind: "FARMSTEAD"
        },
        twinFjords
      )
    ).toThrow(/already at max tier/i);

    // Slot exhaustion rejection
    const fullSlotState: GameState = {
      ...state,
      settlements: state.settlements.map((s) =>
        s.id === cap.id
          ? {
              ...s,
              hallTier: 1,
              buildings: [
                { kind: "FARMSTEAD", tier: 1, masteryXp: 0, idleTurns: 0 },
                { kind: "GRANARY", tier: 1, masteryXp: 0, idleTurns: 0 },
                { kind: "LUMBER_CAMP", tier: 1, masteryXp: 0, idleTurns: 0 },
                { kind: "IRON_MINE", tier: 1, masteryXp: 0, idleTurns: 0 }
              ]
            }
          : s
      )
    };
    expect(() =>
      applyCommand(
        fullSlotState,
        {
          type: "START_CONSTRUCTION",
          factionId: "clan-bjorn",
          settlementId: cap.id,
          action: "BUILD",
          buildingKind: "PALISADE"
        },
        twinFjords
      )
    ).toThrow(/no free building slots/i);
  });

  it("handles famine (without increasing karls < 10), refugee assimilation, popCap clamping, and safe-integer treasury overflow", () => {
    const base = createInitialState(
      {
        seed: 79301,
        mapId: "twin-fjords",
        factions: [{ id: "clan-bjorn", name: "Clan Bjorn", isHuman: true }]
      },
      twinFjords
    );
    const cap = base.settlements[0]!;

    // 1. Famine in Winter with food=0 and karls=7 must emit generalized famine message and never increase karls above 7
    const winterFamineState: GameState = {
      ...base,
      turn: 4,
      monthIndex: 11,
      seasonIndex: 3,
      season: "Winter",
      settlements: [
        {
          ...cap,
          hasHarbor: false,
          food: 0,
          karls: 7,
          thralls: 10,
          refugees: 400, // huge burn -> guaranteed famine
          cohesion: 40
        }
      ]
    };
    const famineRes = applyTurnBatch(winterFamineState, { turn: 4, commands: [] }, twinFjords);
    const famineEvent = famineRes.events.find((e) => e.kind === "FAMINE");
    expect(famineEvent?.message).toBe(`${cap.name} suffered famine (empty granary)`);
    const afterFamine = famineRes.state.settlements[0]!;
    expect(afterFamine.karls).toBeLessThanOrEqual(7);
    expect(afterFamine.food).toBe(0);
    expect(afterFamine.karls + afterFamine.thralls + afterFamine.refugees).toBeLessThanOrEqual(
      computeSettlementCapacity(afterFamine).popCap
    );

    // 2. Refugee assimilation and strict popCap clamping
    const popCap = HALL_TIER_SPECS[1].popCap;
    const refugeeState: GameState = {
      ...base,
      settlements: [
        {
          ...cap,
          food: 180,
          karls: 180,
          thralls: 30,
          refugees: 80, // total 290 > 240 popCap
          cohesion: 75
        }
      ]
    };
    const refRes = applyTurnBatch(refugeeState, { turn: 1, commands: [] }, twinFjords);
    const afterRef = refRes.state.settlements[0]!;
    expect(afterRef.refugees).toBeLessThan(80);
    expect(afterRef.karls + afterRef.thralls + afterRef.refugees).toBeLessThanOrEqual(popCap);

    // 3. Treasury safe-integer overflow must throw RangeError
    const overflowState: GameState = {
      ...base,
      factions: [
        {
          ...base.factions[0]!,
          treasury: {
            timber: Number.MAX_SAFE_INTEGER,
            iron: 10,
            stone: 10,
            silver: 10
          }
        }
      ]
    };
    expect(() =>
      applyTurnBatch(overflowState, { turn: 1, commands: [] }, twinFjords)
    ).toThrow(RangeError);
  });

  it("deterministically orders simultaneous CANCEL_CONSTRUCTION and START_CONSTRUCTION in a TurnBatch", () => {
    const initial = createInitialState(
      {
        seed: 79301,
        mapId: "twin-fjords",
        factions: [{ id: "clan-bjorn", name: "Clan Bjorn", isHuman: true }]
      },
      twinFjords
    );
    const capId = initial.settlements[0]!.id;

    // Queue LUMBER_CAMP first
    const queued = advanceMonths(
      applyCommand(
        initial,
        {
          type: "START_CONSTRUCTION",
          factionId: "clan-bjorn",
          settlementId: capId,
          action: "BUILD",
          buildingKind: "LUMBER_CAMP"
        },
        twinFjords
      ).state,
      1
    );

    // Submitting START_CONSTRUCTION + CANCEL_CONSTRUCTION in either array order resolves identically:
    // canonical sort executes CANCEL_CONSTRUCTION before START_CONSTRUCTION
    const cmdStart = {
      type: "START_CONSTRUCTION" as const,
      factionId: "clan-bjorn",
      settlementId: capId,
      action: "BUILD" as const,
      buildingKind: "GRANARY" as const
    };
    const cmdCancel = {
      type: "CANCEL_CONSTRUCTION" as const,
      factionId: "clan-bjorn",
      settlementId: capId,
      buildingKind: "LUMBER_CAMP" as const
    };

    const resAB = applyTurnBatch(queued, { turn: queued.turn, commands: [cmdStart, cmdCancel] }, twinFjords);
    const resBA = applyTurnBatch(queued, { turn: queued.turn, commands: [cmdCancel, cmdStart] }, twinFjords);

    expect(resAB.stateHash).toBe(resBA.stateHash);
    const granaryBuildTurns = BUILDING_SPECS.GRANARY.tiers[0]!.buildTurns;
    const built = advanceMonths(resAB.state, granaryBuildTurns - 1);
    expect(built.settlements[0]!.buildings.some((b) => b.kind === "GRANARY")).toBe(true);
    expect(built.settlements[0]!.buildings.some((b) => b.kind === "LUMBER_CAMP")).toBe(false);
  });

  it("computes seasonal warband max MP consistently across all seasons", () => {
    expect(computeSeasonalWarbandMaxMp({ maxMp: 60 }, "Spring")).toBe(60);
    expect(computeSeasonalWarbandMaxMp({ maxMp: 60 }, "Summer")).toBe(70);
    expect(computeSeasonalWarbandMaxMp({ maxMp: 60 }, "Autumn")).toBe(60);
    expect(computeSeasonalWarbandMaxMp({ maxMp: 60 }, "Winter")).toBe(50);
    expect(computeSeasonalWarbandMaxMp({ maxMp: 20 }, "Winter")).toBe(20);
  });

  it("rejects malformed, header-mismatched, prototype-polluting, invalid-UTF8, and oversized save payloads", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));
    const enc = new TextEncoder();
    const salt = new Uint8Array(16).fill(0x21);
    const nonce = new Uint8Array(12).fill(0x43);

    const validState = createInitialState(
      {
        seed: 79301,
        mapId: "twin-fjords",
        factions: [{ id: "clan-bjorn", name: "Clan Bjorn", isHuman: true }]
      },
      twinFjords
    );
    const validHash = computeStateHash(validState);
    const validHeader: SaveFileHeader = {
      formatVersion: 4,
      gameVersion: "0.3.0",
      turn: validState.turn,
      year: validState.year,
      season: validState.season,
      mapId: validState.mapId,
      stateHash: validHash,
      mode: "sp"
    };

    // 1. Header-vs-state parity mismatch (header.turn differs from state.turn)
    const mismatchedHeader = { ...validHeader, turn: 99 };
    const sealedMismatch = sim.encryptSave(
      enc.encode(canonicalStringify(mismatchedHeader)),
      enc.encode(canonicalStringify({ state: validState })),
      salt,
      nonce
    );
    expect(() => decodeSaveFile(sim, sealedMismatch)).toThrow(/corrupted or tampered/i);

    // 2. Prototype-polluting keys (__proto__, constructor, prototype) in payload or header
    for (const badKey of ["__proto__", "constructor", "prototype"]) {
      const poisonedPayload = `{"${badKey}":{"polluted":true},${canonicalStringify(validState).slice(1)}`;
      const sealedPoison = sim.encryptSave(
        enc.encode(canonicalStringify(validHeader)),
        enc.encode(poisonedPayload),
        salt,
        nonce
      );
      expect(() => decodeSaveFile(sim, sealedPoison)).toThrow(/corrupted or tampered|forbidden/i);

      const poisonedHeader = `{"${badKey}":{"polluted":true},${canonicalStringify(validHeader).slice(1)}`;
      const sealedPoisonH = sim.encryptSave(
        enc.encode(poisonedHeader),
        enc.encode(canonicalStringify({ state: validState })),
        salt,
        nonce
      );
      expect(() => decodeSaveFile(sim, sealedPoisonH)).toThrow(/corrupted or tampered|forbidden/i);
    }

    // 3. Invalid UTF-8 bytes in payload
    const badUtf8 = new Uint8Array([0x7b, 0xff, 0xfe, 0x7d]);
    const sealedBadUtf8 = sim.encryptSave(
      enc.encode(canonicalStringify(validHeader)),
      badUtf8,
      salt,
      nonce
    );
    expect(() => decodeSaveFile(sim, sealedBadUtf8)).toThrow(/corrupted or tampered|utf-8/i);

    // 4. Malformed GameState fields (e.g., all-zero prngState or invalid hallTier) even with matching hash
    const badPrngState = {
      ...validState,
      prngState: [0, 0, 0, 0] as unknown as GameState["prngState"]
    };
    const badPrngHeader: SaveFileHeader = {
      ...validHeader,
      stateHash: computeStateHash(badPrngState)
    };
    const sealedBadPrng = sim.encryptSave(
      enc.encode(canonicalStringify(badPrngHeader)),
      enc.encode(canonicalStringify({ state: badPrngState })),
      salt,
      nonce
    );
    expect(() => decodeSaveFile(sim, sealedBadPrng)).toThrow(/corrupted or tampered/i);

    const badHallState = {
      ...validState,
      settlements: [{ ...validState.settlements[0]!, hallTier: 99 as unknown as 1 }]
    };
    const badHallHeader: SaveFileHeader = {
      ...validHeader,
      stateHash: computeStateHash(badHallState)
    };
    const sealedBadHall = sim.encryptSave(
      enc.encode(canonicalStringify(badHallHeader)),
      enc.encode(canonicalStringify({ state: badHallState })),
      salt,
      nonce
    );
    expect(() => decodeSaveFile(sim, sealedBadHall)).toThrow(/corrupted or tampered/i);

    // 5. Bridge size-limit enforcement before WASM allocation
    expect(() =>
      sim.encryptSave(new Uint8Array(MAX_HEADER_BYTES + 1), enc.encode("{}"), salt, nonce)
    ).toThrow(RangeError);
    expect(() =>
      sim.encryptSave(enc.encode("{}"), new Uint8Array(MAX_PAYLOAD_BYTES + 1), salt, nonce)
    ).toThrow(RangeError);
    expect(() => sim.decryptSave(new Uint8Array(MAX_SAVE_BYTES + 1))).toThrow(
      /exceeds maximum|too large|corrupted/i
    );
  });

  it("rejects saves with excessive commander bonusVision/bonusMp, duplicate or over-slot buildings, and contradictory constructions", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));
    const enc = new TextEncoder();
    const salt = new Uint8Array(16).fill(0x55);
    const nonce = new Uint8Array(12).fill(0x77);

    const validState = createInitialState(
      {
        seed: 79301,
        mapId: "twin-fjords",
        factions: [{ id: "clan-bjorn", name: "Clan Bjorn", isHuman: true }]
      },
      twinFjords
    );
    const sealState = (mutated: GameState): Uint8Array => {
      const header: SaveFileHeader = {
        formatVersion: 4,
        gameVersion: "0.3.0",
        turn: mutated.turn,
        year: mutated.year,
        season: mutated.season,
        mapId: mutated.mapId,
        stateHash: computeStateHash(mutated),
        mode: "sp"
      };
      return sim.encryptSave(
        enc.encode(canonicalStringify(header)),
        enc.encode(canonicalStringify({ state: mutated })),
        salt,
        nonce
      );
    };

    const hird = validState.warbands.find((w) => w.commander !== undefined)!;
    const cap = validState.settlements[0]!;
    const zeroCost = { timber: 0, iron: 0, stone: 0, silver: 0 };

    // 1. Excessive commander.bonusVision (CPU DoS vector) & out-of-range bonusMp
    const hugeVisionState: GameState = {
      ...validState,
      warbands: validState.warbands.map((w) =>
        w.id === hird.id
          ? { ...w, commander: { ...w.commander!, bonusVision: 1_000_000 } }
          : w
      )
    };
    expect(() => decodeSaveFile(sim, sealState(hugeVisionState))).toThrow(/corrupted or tampered/i);

    const negativeVisionState: GameState = {
      ...validState,
      warbands: validState.warbands.map((w) =>
        w.id === hird.id ? { ...w, commander: { ...w.commander!, bonusVision: -1 } } : w
      )
    };
    expect(() => decodeSaveFile(sim, sealState(negativeVisionState))).toThrow(/corrupted or tampered/i);

    const hugeMpState: GameState = {
      ...validState,
      warbands: validState.warbands.map((w) =>
        w.id === hird.id ? { ...w, commander: { ...w.commander!, bonusMp: 201 } } : w
      )
    };
    expect(() => decodeSaveFile(sim, sealState(hugeMpState))).toThrow(/corrupted or tampered/i);

    // 2. Duplicate settlement buildings
    const dupBuildingsState: GameState = {
      ...validState,
      settlements: [
        {
          ...cap,
          buildings: [
            { kind: "FARMSTEAD", tier: 1, masteryXp: 0, idleTurns: 0 },
            { kind: "FARMSTEAD", tier: 1, masteryXp: 0, idleTurns: 0 }
          ]
        }
      ]
    };
    expect(() => decodeSaveFile(sim, sealState(dupBuildingsState))).toThrow(/corrupted or tampered/i);

    // 3. Buildings exceeding maxSlots (Tier 1 capital has 4 slots)
    const overSlotsState: GameState = {
      ...validState,
      settlements: [
        {
          ...cap,
          hallTier: 1,
          buildings: [
            { kind: "FARMSTEAD", tier: 1, masteryXp: 0, idleTurns: 0 },
            { kind: "GRANARY", tier: 1, masteryXp: 0, idleTurns: 0 },
            { kind: "LUMBER_CAMP", tier: 1, masteryXp: 0, idleTurns: 0 },
            { kind: "IRON_MINE", tier: 1, masteryXp: 0, idleTurns: 0 },
            { kind: "PALISADE", tier: 1, masteryXp: 0, idleTurns: 0 }
          ]
        }
      ]
    };
    expect(() => decodeSaveFile(sim, sealState(overSlotsState))).toThrow(/corrupted or tampered/i);

    // 4. Contradictory constructions: UPGRADE_HALL with targetTier <= hallTier
    const badHallUpgradeState: GameState = {
      ...validState,
      settlements: [
        {
          ...cap,
          hallTier: 2,
          constructions: [
            {
              action: "UPGRADE_HALL",
              targetTier: 2,
              turnsRemaining: 1,
              costPaid: zeroCost,
              startedTurn: 0
            }
          ]
        }
      ]
    };
    expect(() => decodeSaveFile(sim, sealState(badHallUpgradeState))).toThrow(/corrupted or tampered/i);

    // 5. Contradictory constructions: BUILD for already-built kind or when slots full or targetTier !== 1
    const dupBuildState: GameState = {
      ...validState,
      settlements: [
        {
          ...cap,
          buildings: [{ kind: "FARMSTEAD", tier: 1, masteryXp: 0, idleTurns: 0 }],
          constructions: [
            {
              action: "BUILD",
              buildingKind: "FARMSTEAD",
              targetTier: 1,
              turnsRemaining: 1,
              costPaid: zeroCost,
              startedTurn: 0
            }
          ]
        }
      ]
    };
    expect(() => decodeSaveFile(sim, sealState(dupBuildState))).toThrow(/corrupted or tampered/i);

    const fullSlotBuildState: GameState = {
      ...validState,
      settlements: [
        {
          ...cap,
          hallTier: 1,
          buildings: [
            { kind: "FARMSTEAD", tier: 1, masteryXp: 0, idleTurns: 0 },
            { kind: "GRANARY", tier: 1, masteryXp: 0, idleTurns: 0 },
            { kind: "LUMBER_CAMP", tier: 1, masteryXp: 0, idleTurns: 0 },
            { kind: "IRON_MINE", tier: 1, masteryXp: 0, idleTurns: 0 }
          ],
          constructions: [
            {
              action: "BUILD",
              buildingKind: "PALISADE",
              targetTier: 1,
              turnsRemaining: 1,
              costPaid: zeroCost,
              startedTurn: 0
            }
          ]
        }
      ]
    };
    expect(() => decodeSaveFile(sim, sealState(fullSlotBuildState))).toThrow(/corrupted or tampered/i);

    // 6. Contradictory constructions: UPGRADE_BUILDING missing existing building or wrong targetTier
    const missingUpgradeState: GameState = {
      ...validState,
      settlements: [
        {
          ...cap,
          buildings: [],
          constructions: [
            {
              action: "UPGRADE_BUILDING",
              buildingKind: "FARMSTEAD",
              targetTier: 2,
              turnsRemaining: 1,
              costPaid: zeroCost,
              startedTurn: 0
            }
          ]
        }
      ]
    };
    expect(() => decodeSaveFile(sim, sealState(missingUpgradeState))).toThrow(/corrupted or tampered/i);
  });

  it("safely bounds extreme observer clearRange without freezing in computeFactionVisibility", () => {
    const origin = twinFjords.starts[0]!;
    const startMs = Date.now();
    const vis = computeFactionVisibility(twinFjords, [], [
      {
        coord: { q: origin.q, r: origin.r },
        clearRange: 1_000_000,
        fogRange: 1_000_001,
        detectsStealth: true,
        elevation: 2
      }
    ]);
    const elapsedMs = Date.now() - startMs;

    expect(elapsedMs).toBeLessThan(2000);
    expect(vis.exploredIndices.length).toBeGreaterThan(0);
    expect(vis.exploredIndices.length).toBeLessThanOrEqual(twinFjords.tiles.length);
  });

  it("handles a faction with id 'toString' cleanly in createInitialState, applyTurnBatch, and getFactionObservers", () => {
    const initial = createInitialState(
      {
        seed: 79301,
        mapId: "twin-fjords",
        factions: [{ id: "toString", name: "Clan Prototype", isHuman: true }]
      },
      twinFjords
    );

    expect(getFactionObservers(initial, twinFjords, "toString").length).toBeGreaterThan(0);

    // Also verify resilience when dictionary entries are absent (must not fall back to Object.prototype.toString)
    const strippedState: GameState = {
      ...initial,
      ownedSettlements: {},
      exploredByFaction: {}
    };
    expect(() => getFactionObservers(strippedState, twinFjords, "toString")).not.toThrow();
    const afterTurn = applyTurnBatch(strippedState, { turn: 1, commands: [] }, twinFjords);
    expect(afterTurn.state.turn).toBe(2);
    expect(Array.isArray(afterTurn.state.exploredByFaction["toString"])).toBe(true);
  });
});
