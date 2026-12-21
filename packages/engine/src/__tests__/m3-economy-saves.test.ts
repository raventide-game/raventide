import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  applyCommand,
  applyTurnBatch,
  BUILDING_SPECS,
  computeSettlementCapacity,
  computeSlaveRevoltRiskPct,
  computeStateHash,
  createInitialState,
  decodeSaveFile,
  encodeSaveFile,
  HALL_TIER_SPECS,
  HexMap,
  loadSimWasm,
  SEASON_MODIFIERS,
  TWIN_FJORDS_MAP,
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
    expect(capitalQueued.activeConstruction).not.toBeNull();
    expect(capitalQueued.activeConstruction!.buildingKind).toBe("LUMBER_CAMP");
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
        settlementId: capital.id
      },
      twinFjords
    );
    expect(cancelled.state.settlements.find((s) => s.id === capital.id)!.activeConstruction).toBeNull();
    const timberAfterCancel = cancelled.state.factions.find((f) => f.id === "clan-bjorn")!.treasury.timber;
    expect(timberAfterCancel).toBeGreaterThan(timberAfterQueue);

    // Re-queue and advance turns until Lumber Camp completes
    let cur = applyCommand(
      cancelled.state,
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
    expect(builtSettlement.activeConstruction).toBeNull();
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

    // Advance Spring (1) -> Summer (2) -> Autumn (3) -> Winter (4)
    state = applyTurnBatch(state, { turn: 1, commands: [] }, twinFjords).state; // Summer
    expect(state.season).toBe("Summer");
    const scoutSummer = state.warbands.find((w) => w.id === "clan-bjorn-scout")!;
    expect(scoutSummer.remainingMp).toBe(scoutSummer.maxMp + SEASON_MODIFIERS.Summer.mpDelta);

    state = applyTurnBatch(state, { turn: 2, commands: [] }, twinFjords).state; // Autumn
    expect(state.season).toBe("Autumn");

    state = applyTurnBatch(state, { turn: 3, commands: [] }, twinFjords).state; // Winter
    expect(state.season).toBe("Winter");
    const scoutWinterBefore = state.warbands.find((w) => w.id === "clan-bjorn-scout")!;
    const hirdWinterBefore = state.warbands.find((w) => w.id === "clan-bjorn-hird")!;
    expect(scoutWinterBefore.remainingMp).toBe(scoutWinterBefore.maxMp + SEASON_MODIFIERS.Winter.mpDelta);

    // Resolve Winter turn (Turn 4 -> Turn 5 Spring):
    // Scout is outside settlement -> suffers winter attrition; Hird is inside Hrafnsvik -> sheltered (0 attrition)
    const afterWinter = applyTurnBatch(state, { turn: 4, commands: [] }, twinFjords);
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

        if (!cap.activeConstruction && buildCursor < buildOrder.length) {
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
    expect(runA.year).toBe(798);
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
});
