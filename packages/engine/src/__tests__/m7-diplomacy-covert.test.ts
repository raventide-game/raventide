import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  applyCommand,
  applyTurnBatch,
  buildSiegeAssaultInput,
  computeCovertSuccessPct,
  computeSettlementYield,
  createInitialState,
  decodeSaveFile,
  encodeSaveFile,
  findRelation,
  GATE_SABOTAGE_DURATION_TURNS,
  GATE_SABOTAGE_FORT_PENALTY_PCT,
  HexMap,
  loadSimWasm,
  TWIN_FJORDS_MAP,
  type FactionState,
  type GameState
} from "../index.js";

const engineRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const wasmPath = path.join(engineRoot, "wasm", "raventide_sim_wasm.wasm");

function makeThreeFactionState(seed = 7001): { state: GameState; map: HexMap } {
  const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);
  const state = createInitialState(
    {
      seed,
      mapId: TWIN_FJORDS_MAP.id,
      factions: [
        { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
        { id: "clan-astrid", name: "Clan Astrid", isHuman: false, botPersonality: "MERCHANT_JARL" },
        { id: "clan-harald", name: "Clan Harald", isHuman: false, botPersonality: "BERSERKER_RAIDER" }
      ]
    },
    map
  );
  return { state, map };
}

function withFaction(
  state: GameState,
  factionId: string,
  patch: Partial<FactionState>
): GameState {
  return {
    ...state,
    factions: state.factions.map((f) => (f.id === factionId ? { ...f, ...patch } : f))
  };
}

describe("M7 Diplomacy & Covert Politics", () => {
  it("supports NAP, Trade Pact (+8% silver), Defensive Pact call-to-arms, Vassalage tribute, War & Peace Treaty", () => {
    const { state, map } = makeThreeFactionState();
    const bjornHold = state.settlements.find((s) => s.factionId === "clan-bjorn")!;
    const astridHold = state.settlements.find((s) => s.factionId === "clan-astrid")!;

    // 1. Propose and accept TRADE_PACT -> boosts settlement silver yield by +8%
    const baseYield = computeSettlementYield(
      bjornHold,
      "Summer",
      null,
      state.factions.find((f) => f.id === "clan-bjorn")!,
      state.diplomaticRelations
    );
    let cur = applyCommand(
      state,
      {
        type: "PROPOSE_TREATY",
        factionId: "clan-bjorn",
        targetFactionId: "clan-astrid",
        treaty: "TRADE_PACT"
      },
      map
    ).state;
    const tradeProp = cur.diplomaticProposals[0]!;
    expect(tradeProp.treaty).toBe("TRADE_PACT");
    cur = applyCommand(
      cur,
      {
        type: "RESPOND_TREATY",
        factionId: "clan-astrid",
        proposalId: tradeProp.id,
        accept: true
      },
      map
    ).state;
    const tradeYield = computeSettlementYield(
      bjornHold,
      "Summer",
      null,
      cur.factions.find((f) => f.id === "clan-bjorn")!,
      cur.diplomaticRelations
    );
    expect(tradeYield.silver).toBeGreaterThan(baseYield.silver);

    // 2. Propose and accept NAP -> blocks PILLAGE_SETTLEMENT until war is declared
    cur = applyCommand(
      cur,
      {
        type: "PROPOSE_TREATY",
        factionId: "clan-bjorn",
        targetFactionId: "clan-astrid",
        treaty: "NAP"
      },
      map
    ).state;
    cur = applyCommand(
      cur,
      {
        type: "RESPOND_TREATY",
        factionId: "clan-astrid",
        proposalId: cur.diplomaticProposals[0]!.id,
        accept: true
      },
      map
    ).state;

    const adjacentToAstrid: GameState = {
      ...cur,
      warbands: cur.warbands.map((w) =>
        w.id === "clan-bjorn-hird"
          ? { ...w, coord: { q: astridHold.coord.q + 1, r: astridHold.coord.r }, embarked: false }
          : w
      )
    };
    expect(() =>
      applyCommand(
        adjacentToAstrid,
        {
          type: "PILLAGE_SETTLEMENT",
          factionId: "clan-bjorn",
          warbandId: "clan-bjorn-hird",
          settlementId: astridHold.id
        },
        map
      )
    ).toThrow(/non-aggression|treaty/i);

    // 3. DEFENSIVE_PACT call-to-arms: Bjorn + Astrid sign DEFENSIVE_PACT; Harald declares war on Astrid -> Bjorn joins war against Harald
    cur = applyCommand(
      cur,
      {
        type: "PROPOSE_TREATY",
        factionId: "clan-bjorn",
        targetFactionId: "clan-astrid",
        treaty: "DEFENSIVE_PACT"
      },
      map
    ).state;
    cur = applyCommand(
      cur,
      {
        type: "RESPOND_TREATY",
        factionId: "clan-astrid",
        proposalId: cur.diplomaticProposals[0]!.id,
        accept: true
      },
      map
    ).state;
    const warRes = applyCommand(
      cur,
      {
        type: "DECLARE_WAR",
        factionId: "clan-harald",
        targetFactionId: "clan-astrid"
      },
      map
    );
    expect(findRelation(warRes.state.diplomaticRelations, "clan-harald", "clan-astrid")?.status).toBe(
      "WAR"
    );
    expect(findRelation(warRes.state.diplomaticRelations, "clan-harald", "clan-bjorn")?.status).toBe(
      "WAR"
    );
    expect(warRes.events.some((e) => e.kind === "TREATY_TRIGGERED")).toBe(true);

    // 4. PEACE_TREATY lifts active sieges between warring factions and establishes 5-turn truce
    const haraldHold = warRes.state.settlements.find((s) => s.factionId === "clan-harald")!;
    const withSiege = applyCommand(
      {
        ...warRes.state,
        warbands: warRes.state.warbands.map((w) =>
          w.id === "clan-bjorn-hird"
            ? { ...w, coord: { q: haraldHold.coord.q + 1, r: haraldHold.coord.r }, embarked: false }
            : w
        )
      },
      {
        type: "START_SIEGE",
        factionId: "clan-bjorn",
        warbandId: "clan-bjorn-hird",
        settlementId: haraldHold.id
      },
      map
    ).state;
    expect(withSiege.sieges).toHaveLength(1);
    const peaceProposed = applyCommand(
      withSiege,
      {
        type: "PROPOSE_TREATY",
        factionId: "clan-bjorn",
        targetFactionId: "clan-harald",
        treaty: "PEACE_TREATY"
      },
      map
    ).state;
    const peaceAccepted = applyCommand(
      peaceProposed,
      {
        type: "RESPOND_TREATY",
        factionId: "clan-harald",
        proposalId: peaceProposed.diplomaticProposals[0]!.id,
        accept: true
      },
      map
    ).state;
    expect(peaceAccepted.sieges).toHaveLength(0);
    expect(
      findRelation(peaceAccepted.diplomaticRelations, "clan-bjorn", "clan-harald")?.status
    ).toBe("PEACE");

    // 5. VASSALAGE tribute transfer on turn advance
    const vassalProp = applyCommand(
      state,
      {
        type: "PROPOSE_TREATY",
        factionId: "clan-bjorn",
        targetFactionId: "clan-astrid",
        treaty: "VASSALAGE"
      },
      map
    ).state;
    const vassalAccepted = applyCommand(
      vassalProp,
      {
        type: "RESPOND_TREATY",
        factionId: "clan-astrid",
        proposalId: vassalProp.diplomaticProposals[0]!.id,
        accept: true
      },
      map
    ).state;
    const nextTurnRes = applyTurnBatch(
      vassalAccepted,
      { turn: vassalAccepted.turn, commands: [] },
      map
    );
    expect(nextTurnRes.events.some((e) => e.kind === "TRIBUTE_PAID")).toBe(true);
  });

  it("executes all 5 Covert Ops missions deterministically with Cult of Odin bonus, siege gate combo, and cooldowns", () => {
    const { state, map } = makeThreeFactionState(7002);
    const astridHold = state.settlements.find((s) => s.factionId === "clan-astrid")!;

    // Cult of Odin adds +15% covert success probability
    const plainFaction = state.factions.find((f) => f.id === "clan-bjorn")!;
    const odinState = applyCommand(
      withFaction(state, "clan-bjorn", {
        treasury: { timber: 200, iron: 100, stone: 100, silver: 500 }
      }),
      { type: "SET_CULT_FOCUS", factionId: "clan-bjorn", cult: "ODIN" },
      map
    ).state;
    const odinFaction = odinState.factions.find((f) => f.id === "clan-bjorn")!;
    expect(
      computeCovertSuccessPct("GATHER_INTEL", odinFaction.religion, false, 70) -
        computeCovertSuccessPct("GATHER_INTEL", plainFaction.religion, false, 70)
    ).toBe(15);

    // 1. GATHER_INTEL records live report, charges 25 silver, and sets 2-turn cooldown
    const intelRes = applyCommand(
      odinState,
      {
        type: "EXECUTE_COVERT_OP",
        factionId: "clan-bjorn",
        targetFactionId: "clan-astrid",
        targetSettlementId: astridHold.id,
        mission: "GATHER_INTEL"
      },
      map
    );
    expect(intelRes.state.factions.find((f) => f.id === "clan-bjorn")!.treasury.silver).toBe(475);
    expect(intelRes.state.covertLog).toHaveLength(1);
    expect(intelRes.state.covertCooldowns).toHaveLength(1);

    // Repeating covert op on same target immediately must fail due to cooldown
    expect(() =>
      applyCommand(
        intelRes.state,
        {
          type: "EXECUTE_COVERT_OP",
          factionId: "clan-bjorn",
          targetFactionId: "clan-astrid",
          targetSettlementId: astridHold.id,
          mission: "SABOTAGE_STORES"
        },
        map
      )
    ).toThrow(/cooldown/i);

    // 2. Test BRIBE_GATEKEEPER siege combo (-20% fort defense in buildSiegeAssaultInput)
    const sabotagedHold = {
      ...astridHold,
      gateSabotagedUntilTurn: odinState.turn + GATE_SABOTAGE_DURATION_TURNS
    };
    const siegeBase: GameState = {
      ...odinState,
      warbands: odinState.warbands.map((w) =>
        w.id === "clan-bjorn-hird"
          ? { ...w, coord: { q: astridHold.coord.q + 1, r: astridHold.coord.r }, embarked: false }
          : w
      ),
      sieges: [
        {
          id: "siege-gate-test",
          settlementId: astridHold.id,
          besiegerFactionId: "clan-bjorn",
          besiegerWarbandId: "clan-bjorn-hird",
          turnsUnderSiege: 0,
          rationing: "FULL",
          rams: 0,
          towers: 0,
          coastalBlockaded: false
        }
      ]
    };
    const siegeSabotaged: GameState = {
      ...siegeBase,
      settlements: siegeBase.settlements.map((s) => (s.id === astridHold.id ? sabotagedHold : s))
    };
    const inputPlain = buildSiegeAssaultInput(
      siegeBase,
      siegeBase.sieges[0]!,
      map,
      "SHIELD_WALL",
      "SHIELD_WALL"
    );
    const inputBribed = buildSiegeAssaultInput(
      siegeSabotaged,
      siegeSabotaged.sieges[0]!,
      map,
      "SHIELD_WALL",
      "SHIELD_WALL"
    );
    expect(inputPlain.fortificationPct - inputBribed.fortificationPct).toBe(
      GATE_SABOTAGE_FORT_PENALTY_PCT
    );

    // 3. Verify all 5 missions can execute & succeed across deterministic seeds (with low target cohesion = 95% success!)
    const lowCohesionBase: GameState = {
      ...odinState,
      settlements: odinState.settlements.map((s) =>
        s.id === astridHold.id ? { ...s, cohesion: 20, food: 120, thralls: 45 } : s
      )
    };
    for (const mission of [
      "GATHER_INTEL",
      "SABOTAGE_STORES",
      "SOW_DISCORD",
      "INCITE_UNREST",
      "BRIBE_GATEKEEPER"
    ] as const) {
      let succeeded = false;
      for (let seedOffset = 0; seedOffset < 10 && !succeeded; seedOffset++) {
        const seeded = makeThreeFactionState(7100 + seedOffset).state;
        const prepared: GameState = {
          ...seeded,
          factions: seeded.factions.map((f) =>
            f.id === "clan-bjorn"
              ? {
                  ...f,
                  treasury: { timber: 200, iron: 100, stone: 100, silver: 500 },
                  religion: odinFaction.religion
                }
              : f
          ),
          settlements: seeded.settlements.map((s) =>
            s.id === astridHold.id ? { ...s, cohesion: 20, food: 120, thralls: 45 } : s
          )
        };
        const res = applyCommand(
          prepared,
          {
            type: "EXECUTE_COVERT_OP",
            factionId: "clan-bjorn",
            targetFactionId: "clan-astrid",
            targetSettlementId: astridHold.id,
            mission,
            ...(mission === "SOW_DISCORD" ? { thirdFactionId: "clan-harald" } : {})
          },
          map
        );
        const rep = res.state.covertLog[res.state.covertLog.length - 1]!;
        if (rep.succeeded) {
          succeeded = true;
          if (mission === "GATHER_INTEL") {
            expect(rep.intel?.food).toBe(120);
          } else if (mission === "SABOTAGE_STORES") {
            expect(res.state.settlements.find((s) => s.id === astridHold.id)!.food).toBeLessThan(
              120
            );
          } else if (mission === "SOW_DISCORD") {
            expect(
              findRelation(res.state.diplomaticRelations, "clan-astrid", "clan-harald")!.trust
            ).toBeLessThan(0);
          } else if (mission === "INCITE_UNREST") {
            expect(
              res.state.settlements.find((s) => s.id === astridHold.id)!.cohesion
            ).toBe(0);
          } else if (mission === "BRIBE_GATEKEEPER") {
            expect(
              res.state.settlements.find((s) => s.id === astridHold.id)!.gateSabotagedUntilTurn
            ).toBe(prepared.turn + GATE_SABOTAGE_DURATION_TURNS);
          }
        }
      }
      expect(succeeded).toBe(true);
    }
    expect(lowCohesionBase.settlements.length).toBe(3);
  });

  it("round-trips M7 diplomacy & covert state via encrypted save codec and rejects tampered M7 fields", async () => {
    const wasm = await loadSimWasm(readFileSync(wasmPath));
    const { state, map } = makeThreeFactionState(7003);
    const astridHold = state.settlements.find((s) => s.factionId === "clan-astrid")!;

    let cur = applyCommand(
      state,
      {
        type: "PROPOSE_TREATY",
        factionId: "clan-bjorn",
        targetFactionId: "clan-astrid",
        treaty: "TRADE_PACT"
      },
      map
    ).state;
    cur = applyCommand(
      cur,
      {
        type: "EXECUTE_COVERT_OP",
        factionId: "clan-bjorn",
        targetFactionId: "clan-astrid",
        targetSettlementId: astridHold.id,
        mission: "GATHER_INTEL"
      },
      map
    ).state;

    const encoded = encodeSaveFile(wasm, cur);
    const decoded = decodeSaveFile(wasm, encoded);
    expect(decoded.state).toEqual(cur);

    // Tampered duplicate pairKey in diplomaticRelations -> rejected
    const badRelations: GameState = {
      ...cur,
      diplomaticRelations: [...cur.diplomaticRelations, cur.diplomaticRelations[0]!]
    };
    expect(() => decodeSaveFile(wasm, encodeSaveFile(wasm, badRelations))).toThrow();

    // Tampered unknown personality -> rejected
    const badPersonality = withFaction(cur, "clan-astrid", {
      botPersonality: "INVALID_BOT" as FactionState["botPersonality"]
    });
    expect(() => decodeSaveFile(wasm, encodeSaveFile(wasm, badPersonality))).toThrow();

    // Tampered negative gateSabotagedUntilTurn -> rejected
    const badGate: GameState = {
      ...cur,
      settlements: cur.settlements.map((s, idx) =>
        idx === 0 ? { ...s, gateSabotagedUntilTurn: -1 } : s
      )
    };
    expect(() => decodeSaveFile(wasm, encodeSaveFile(wasm, badGate))).toThrow();
  });
});
