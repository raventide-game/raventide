import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  applyCommand,
  applyTurnBatch,
  buildSiegeAssaultInput,
  computeCovertSuccessPct,
  computeFactionDiplomacyTradeBonusPct,
  computeSettlementYield,
  COVERT_COOLDOWN_TURNS,
  createInitialState,
  decodeSaveFile,
  encodeSaveFile,
  findRelation,
  GATE_SABOTAGE_DURATION_TURNS,
  GATE_SABOTAGE_FORT_PENALTY_PCT,
  hasAnyVassals,
  hasExistingOverlord,
  hexDistance,
  HexMap,
  hexNeighbors,
  isLandPassable,
  isValidCovertReport,
  isValidDiplomaticRelation,
  loadSimWasm,
  TsBotPlanner,
  TWIN_FJORDS_MAP,
  type FactionState,
  type GameCommand,
  type GameState,
  type LandBattleResult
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

    // Tampered future gateSabotagedUntilTurn beyond duration -> rejected
    const badFutureGate: GameState = {
      ...cur,
      settlements: cur.settlements.map((s, idx) =>
        idx === 0
          ? { ...s, gateSabotagedUntilTurn: cur.turn + GATE_SABOTAGE_DURATION_TURNS + 1 }
          : s
      )
    };
    expect(() => decodeSaveFile(wasm, encodeSaveFile(wasm, badFutureGate))).toThrow();

    // Tampered expired or overly distant covert cooldown readyTurn -> rejected
    const badCooldownExpired: GameState = {
      ...cur,
      covertCooldowns: [
        { actorFactionId: "clan-bjorn", targetFactionId: "clan-astrid", readyTurn: cur.turn }
      ]
    };
    expect(() => decodeSaveFile(wasm, encodeSaveFile(wasm, badCooldownExpired))).toThrow();

    const badCooldownFar: GameState = {
      ...cur,
      covertCooldowns: [
        {
          actorFactionId: "clan-bjorn",
          targetFactionId: "clan-astrid",
          readyTurn: cur.turn + COVERT_COOLDOWN_TURNS + 1
        }
      ]
    };
    expect(() => decodeSaveFile(wasm, encodeSaveFile(wasm, badCooldownFar))).toThrow();

    // Tampered extra keys in DiplomaticRelation & DiplomaticProposal -> rejected
    const badRelExtraKey: GameState = {
      ...cur,
      diplomaticRelations: cur.diplomaticRelations.map((r, idx) =>
        idx === 0 ? ({ ...r, extraField: 1 } as typeof r) : r
      )
    };
    expect(() => decodeSaveFile(wasm, encodeSaveFile(wasm, badRelExtraKey))).toThrow();

    const badPropExtraKey: GameState = {
      ...cur,
      diplomaticProposals: cur.diplomaticProposals.map((p, idx) =>
        idx === 0 ? ({ ...p, extraField: 1 } as typeof p) : p
      )
    };
    expect(() => decodeSaveFile(wasm, encodeSaveFile(wasm, badPropExtraKey))).toThrow();

    // Tampered ALLIANCE paired with NAP or DEFENSIVE_PACT -> rejected
    const badAlliancePair: GameState = {
      ...cur,
      diplomaticRelations: cur.diplomaticRelations.map((r, idx) =>
        idx === 0 ? { ...r, treaties: ["ALLIANCE", "NAP"] } : r
      )
    };
    expect(() => decodeSaveFile(wasm, encodeSaveFile(wasm, badAlliancePair))).toThrow();

    // Tampered vassalage chain (astrid vassal of bjorn, harald vassal of astrid) -> rejected
    const badVassalChain: GameState = {
      ...cur,
      diplomaticProposals: [],
      diplomaticRelations: cur.diplomaticRelations.map((r) => {
        if (r.pairKey === "clan-astrid::clan-bjorn") {
          return { ...r, overlordId: "clan-bjorn", vassalId: "clan-astrid" };
        }
        if (r.pairKey === "clan-astrid::clan-harald") {
          return { ...r, overlordId: "clan-astrid", vassalId: "clan-harald" };
        }
        return r;
      })
    };
    expect(() => decodeSaveFile(wasm, encodeSaveFile(wasm, badVassalChain))).toThrow();

    // Tampered multi-overlord (astrid vassal of both bjorn and harald) -> rejected
    const badMultiOverlord: GameState = {
      ...cur,
      diplomaticProposals: [],
      diplomaticRelations: cur.diplomaticRelations.map((r) => {
        if (r.pairKey === "clan-astrid::clan-bjorn") {
          return { ...r, overlordId: "clan-bjorn", vassalId: "clan-astrid" };
        }
        if (r.pairKey === "clan-astrid::clan-harald") {
          return { ...r, overlordId: "clan-harald", vassalId: "clan-astrid" };
        }
        return r;
      })
    };
    expect(() => decodeSaveFile(wasm, encodeSaveFile(wasm, badMultiOverlord))).toThrow();

    // Tampered inconsistent proposal (PEACE_TREATY while not at WAR) -> rejected
    const badPeaceProp: GameState = {
      ...cur,
      diplomaticProposals: [
        {
          id: "prop-bad-peace",
          fromFactionId: "clan-bjorn",
          toFactionId: "clan-astrid",
          treaty: "PEACE_TREATY",
          createdTurn: cur.turn,
          expiresTurn: cur.turn + 3
        }
      ]
    };
    expect(() => decodeSaveFile(wasm, encodeSaveFile(wasm, badPeaceProp))).toThrow();

    // Tampered duplicate (fromFactionId, toFactionId, treaty) proposals with distinct IDs -> rejected
    const badDupProp: GameState = {
      ...cur,
      diplomaticProposals: [
        cur.diplomaticProposals[0]!,
        { ...cur.diplomaticProposals[0]!, id: `${cur.diplomaticProposals[0]!.id}-dup` }
      ]
    };
    expect(() => decodeSaveFile(wasm, encodeSaveFile(wasm, badDupProp))).toThrow();

    // Tampered active siege violating NAP -> rejected
    const badSiegeWithNap: GameState = {
      ...cur,
      diplomaticProposals: [],
      diplomaticRelations: cur.diplomaticRelations.map((r) =>
        r.pairKey === "clan-astrid::clan-bjorn" ? { ...r, treaties: ["NAP"] } : r
      ),
      warbands: cur.warbands.map((w) =>
        w.id === "clan-bjorn-hird"
          ? { ...w, coord: { q: astridHold.coord.q + 1, r: astridHold.coord.r }, embarked: false }
          : w
      ),
      sieges: [
        {
          id: "siege-illegal-nap",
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
    };
    expect(() => decodeSaveFile(wasm, encodeSaveFile(wasm, badSiegeWithNap))).toThrow();
  });

  it("enforces treaty blocks on APPLY_WARBAND_BATTLE and auto-declares war with call-to-arms on unblocked hostile actions", () => {
    const { state, map } = makeThreeFactionState(7201);
    const bjornWb = state.warbands.find((w) => w.id === "clan-bjorn-hird")!;
    const astridWb = state.warbands.find((w) => w.id === "clan-astrid-hird")!;
    const astridHold = state.settlements.find((s) => s.factionId === "clan-astrid")!;

    const makeBattleResult = (
      atk: typeof bjornWb,
      def: typeof astridWb
    ): LandBattleResult => ({
      winner: "ATTACKER",
      ticks: 10,
      attackerCasualties: 0,
      defenderCasualties: 15,
      skippedOpeningVolley: false,
      attackers: atk.regiments.map((r) => ({
        id: r.id,
        remainingCount: r.count,
        kills: 5,
        routed: false,
        remainingStaminaBp: 8000,
        remainingMoraleBp: 9000,
        xpGained: 10
      })),
      defenders: def.regiments.map((r) => ({
        id: r.id,
        remainingCount: Math.max(1, r.count - 5),
        kills: 0,
        routed: true,
        remainingStaminaBp: 4000,
        remainingMoraleBp: 2000,
        xpGained: 5
      })),
      frames: []
    });

    // Sign NAP between Bjorn and Astrid -> APPLY_WARBAND_BATTLE must throw
    let withNap = applyCommand(
      state,
      { type: "PROPOSE_TREATY", factionId: "clan-bjorn", targetFactionId: "clan-astrid", treaty: "NAP" },
      map
    ).state;
    withNap = applyCommand(
      withNap,
      { type: "RESPOND_TREATY", factionId: "clan-astrid", proposalId: withNap.diplomaticProposals[0]!.id, accept: true },
      map
    ).state;
    const adjNap: GameState = {
      ...withNap,
      warbands: withNap.warbands.map((w) =>
        w.id === "clan-bjorn-hird"
          ? { ...w, coord: { q: astridWb.coord.q + 1, r: astridWb.coord.r }, embarked: false }
          : w
      )
    };
    expect(() =>
      applyCommand(
        adjNap,
        {
          type: "APPLY_WARBAND_BATTLE",
          factionId: "clan-bjorn",
          attackerWarbandId: "clan-bjorn-hird",
          defenderWarbandId: "clan-astrid-hird",
          result: makeBattleResult(bjornWb, astridWb)
        },
        map
      )
    ).toThrow(/non-aggression|treaty/i);

    // Setup: Astrid has TRADE_PACT with Bjorn and DEFENSIVE_PACT with Harald (not at war, not blocked)
    let setup = applyCommand(
      state,
      { type: "PROPOSE_TREATY", factionId: "clan-bjorn", targetFactionId: "clan-astrid", treaty: "TRADE_PACT" },
      map
    ).state;
    setup = applyCommand(
      setup,
      { type: "RESPOND_TREATY", factionId: "clan-astrid", proposalId: setup.diplomaticProposals[0]!.id, accept: true },
      map
    ).state;
    setup = applyCommand(
      setup,
      { type: "PROPOSE_TREATY", factionId: "clan-harald", targetFactionId: "clan-astrid", treaty: "DEFENSIVE_PACT" },
      map
    ).state;
    setup = applyCommand(
      setup,
      { type: "RESPOND_TREATY", factionId: "clan-astrid", proposalId: setup.diplomaticProposals[0]!.id, accept: true },
      map
    ).state;

    const adjacentBase: GameState = {
      ...setup,
      warbands: setup.warbands.map((w) =>
        w.id === "clan-bjorn-hird"
          ? { ...w, coord: { q: astridHold.coord.q + 1, r: astridHold.coord.r }, embarked: false }
          : w
      )
    };

    // 1. START_SIEGE on non-WAR faction auto-transitions to WAR, clears TRADE_PACT, triggers Harald's call-to-arms
    const siegeRes = applyCommand(
      adjacentBase,
      {
        type: "START_SIEGE",
        factionId: "clan-bjorn",
        warbandId: "clan-bjorn-hird",
        settlementId: astridHold.id
      },
      map
    );
    const siegeRel = findRelation(siegeRes.state.diplomaticRelations, "clan-bjorn", "clan-astrid")!;
    expect(siegeRel.status).toBe("WAR");
    expect(siegeRel.treaties).toEqual([]);
    expect(findRelation(siegeRes.state.diplomaticRelations, "clan-bjorn", "clan-harald")!.status).toBe("WAR");
    expect(siegeRes.events.some((e) => e.kind === "WAR_DECLARED")).toBe(true);
    expect(siegeRes.events.some((e) => e.kind === "TREATY_TRIGGERED")).toBe(true);

    // 2. PILLAGE_SETTLEMENT on non-WAR faction auto-transitions to WAR and triggers call-to-arms
    const pillageRes = applyCommand(
      adjacentBase,
      {
        type: "PILLAGE_SETTLEMENT",
        factionId: "clan-bjorn",
        warbandId: "clan-bjorn-hird",
        settlementId: astridHold.id
      },
      map
    );
    expect(findRelation(pillageRes.state.diplomaticRelations, "clan-bjorn", "clan-astrid")!.status).toBe("WAR");
    expect(findRelation(pillageRes.state.diplomaticRelations, "clan-bjorn", "clan-harald")!.status).toBe("WAR");

    // 3. APPLY_WARBAND_BATTLE on non-WAR faction auto-transitions to WAR and triggers call-to-arms
    const battleRes = applyCommand(
      adjacentBase,
      {
        type: "APPLY_WARBAND_BATTLE",
        factionId: "clan-bjorn",
        attackerWarbandId: "clan-bjorn-hird",
        defenderWarbandId: "clan-astrid-hird",
        result: makeBattleResult(bjornWb, astridWb)
      },
      map
    );
    expect(findRelation(battleRes.state.diplomaticRelations, "clan-bjorn", "clan-astrid")!.status).toBe("WAR");
    expect(findRelation(battleRes.state.diplomaticRelations, "clan-bjorn", "clan-harald")!.status).toBe("WAR");
  });

  it("prevents vassalage chains and 3-faction cycles on proposal and acceptance, and prunes invalidated vassalage proposals", () => {
    const { state, map } = makeThreeFactionState(7202);

    // Propose cycle candidates before any acceptance: Bjorn->Astrid, Astrid->Harald, Harald->Bjorn
    let cur = applyCommand(
      state,
      { type: "PROPOSE_TREATY", factionId: "clan-bjorn", targetFactionId: "clan-astrid", treaty: "VASSALAGE" },
      map
    ).state;
    cur = applyCommand(
      cur,
      { type: "PROPOSE_TREATY", factionId: "clan-astrid", targetFactionId: "clan-harald", treaty: "VASSALAGE" },
      map
    ).state;
    cur = applyCommand(
      cur,
      { type: "PROPOSE_TREATY", factionId: "clan-harald", targetFactionId: "clan-bjorn", treaty: "VASSALAGE" },
      map
    ).state;

    // Astrid accepts Bjorn's vassalage -> Astrid is now a vassal, Bjorn is now an overlord
    const bjornToAstrid = cur.diplomaticProposals.find(
      (p) => p.fromFactionId === "clan-bjorn" && p.toFactionId === "clan-astrid"
    )!;
    cur = applyCommand(
      cur,
      { type: "RESPOND_TREATY", factionId: "clan-astrid", proposalId: bjornToAstrid.id, accept: true },
      map
    ).state;

    // Both Astrid->Harald (vassal taking vassal) and Harald->Bjorn (overlord becoming vassal) must be pruned!
    expect(cur.diplomaticProposals.filter((p) => p.treaty === "VASSALAGE")).toHaveLength(0);

    // Direct proposals that would form a chain or cycle must now be rejected
    expect(() =>
      applyCommand(
        cur,
        { type: "PROPOSE_TREATY", factionId: "clan-astrid", targetFactionId: "clan-harald", treaty: "VASSALAGE" },
        map
      )
    ).toThrow(/vassal|overlord/i);

    expect(() =>
      applyCommand(
        cur,
        { type: "PROPOSE_TREATY", factionId: "clan-harald", targetFactionId: "clan-bjorn", treaty: "VASSALAGE" },
        map
      )
    ).toThrow(/vassal|overlord/i);

    // Overlord Bjorn CAN still take a second vassal (star topology: Bjorn -> Harald)
    const starProp = applyCommand(
      cur,
      { type: "PROPOSE_TREATY", factionId: "clan-bjorn", targetFactionId: "clan-harald", treaty: "VASSALAGE" },
      map
    ).state;
    expect(starProp.diplomaticProposals).toHaveLength(1);
  });

  it("rejects SOW_DISCORD in 2-faction matches or with invalid thirdFactionId before charging silver or rolling RNG", () => {
    const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);
    const twoFaction = createInitialState(
      {
        seed: 7203,
        mapId: TWIN_FJORDS_MAP.id,
        factions: [
          { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
          { id: "clan-astrid", name: "Clan Astrid", isHuman: false, botPersonality: "MERCHANT_JARL" }
        ]
      },
      map
    );
    const astridHold = twoFaction.settlements.find((s) => s.factionId === "clan-astrid")!;

    expect(() =>
      applyCommand(
        twoFaction,
        {
          type: "EXECUTE_COVERT_OP",
          factionId: "clan-bjorn",
          targetFactionId: "clan-astrid",
          targetSettlementId: astridHold.id,
          mission: "SOW_DISCORD"
        },
        map
      )
    ).toThrow("Sow Discord requires at least one third-party faction");

    const { state: threeFaction } = makeThreeFactionState(7204);
    const astridHold3 = threeFaction.settlements.find((s) => s.factionId === "clan-astrid")!;
    for (const badThird of ["clan-bjorn", "clan-astrid", "non-existent"]) {
      expect(() =>
        applyCommand(
          threeFaction,
          {
            type: "EXECUTE_COVERT_OP",
            factionId: "clan-bjorn",
            targetFactionId: "clan-astrid",
            targetSettlementId: astridHold3.id,
            mission: "SOW_DISCORD",
            thirdFactionId: badThird
          },
          map
        )
      ).toThrow(/thirdFactionId|third-party/i);
    }
  });

  it("handles simultaneous cross-faction TurnBatch conflicts cleanly while rejecting single-faction illegal commands", () => {
    const { state, map } = makeThreeFactionState(7205);
    const haraldHold = state.settlements.find((s) => s.factionId === "clan-harald")!;

    // 1. Mutual DECLARE_WAR in same batch -> succeeds without throwing
    const mutualWar = applyTurnBatch(
      state,
      {
        turn: state.turn,
        commands: [
          { type: "DECLARE_WAR", factionId: "clan-bjorn", targetFactionId: "clan-harald" },
          { type: "DECLARE_WAR", factionId: "clan-harald", targetFactionId: "clan-bjorn" }
        ]
      },
      map
    );
    expect(findRelation(mutualWar.state.diplomaticRelations, "clan-bjorn", "clan-harald")!.status).toBe("WAR");

    // 2. Single-faction duplicate DECLARE_WAR in same batch -> MUST still throw
    expect(() =>
      applyTurnBatch(
        state,
        {
          turn: state.turn,
          commands: [
            { type: "DECLARE_WAR", factionId: "clan-bjorn", targetFactionId: "clan-harald" },
            { type: "DECLARE_WAR", factionId: "clan-bjorn", targetFactionId: "clan-harald" }
          ]
        },
        map
      )
    ).toThrow(/already at war/i);

    // 3. Bjorn DECLARE_WAR + Harald RESPOND_TREATY & PROPOSE_TREATY in same batch -> skips invalidated bot commands cleanly
    const withProp = applyCommand(
      state,
      { type: "PROPOSE_TREATY", factionId: "clan-bjorn", targetFactionId: "clan-harald", treaty: "TRADE_PACT" },
      map
    ).state;
    const warVsTreaty = applyTurnBatch(
      withProp,
      {
        turn: withProp.turn,
        commands: [
          { type: "DECLARE_WAR", factionId: "clan-bjorn", targetFactionId: "clan-harald" },
          {
            type: "RESPOND_TREATY",
            factionId: "clan-harald",
            proposalId: withProp.diplomaticProposals[0]!.id,
            accept: true
          },
          { type: "PROPOSE_TREATY", factionId: "clan-harald", targetFactionId: "clan-bjorn", treaty: "NAP" }
        ]
      },
      map
    );
    expect(findRelation(warVsTreaty.state.diplomaticRelations, "clan-bjorn", "clan-harald")!.status).toBe("WAR");

    // 4. Bjorn accepts PEACE_TREATY + Harald BUILD_SIEGE_EQUIPMENT & START_SIEGE in same batch -> skips cleanly
    let atWar = applyCommand(
      state,
      { type: "DECLARE_WAR", factionId: "clan-harald", targetFactionId: "clan-bjorn" },
      map
    ).state;
    const bjornHold = atWar.settlements.find((s) => s.factionId === "clan-bjorn")!;
    const bjornLandAdj = hexNeighbors(bjornHold.coord).find((c) => {
      const tile = map.getTile(c);
      return tile !== undefined && isLandPassable(tile);
    })!;
    atWar = {
      ...atWar,
      warbands: atWar.warbands.map((w) =>
        w.id === "clan-harald-hird"
          ? { ...w, coord: bjornLandAdj, embarked: false }
          : w
      )
    };
    atWar = applyCommand(
      atWar,
      { type: "START_SIEGE", factionId: "clan-harald", warbandId: "clan-harald-hird", settlementId: bjornHold.id },
      map
    ).state;
    atWar = applyCommand(
      atWar,
      { type: "PROPOSE_TREATY", factionId: "clan-harald", targetFactionId: "clan-bjorn", treaty: "PEACE_TREATY" },
      map
    ).state;
    const peaceBatch = applyTurnBatch(
      atWar,
      {
        turn: atWar.turn,
        commands: [
          {
            type: "RESPOND_TREATY",
            factionId: "clan-bjorn",
            proposalId: atWar.diplomaticProposals[0]!.id,
            accept: true
          },
          {
            type: "BUILD_SIEGE_EQUIPMENT",
            factionId: "clan-harald",
            siegeId: atWar.sieges[0]!.id,
            equipment: "RAM"
          }
        ]
      },
      map
    );
    expect(peaceBatch.state.sieges).toHaveLength(0);
    expect(findRelation(peaceBatch.state.diplomaticRelations, "clan-bjorn", "clan-harald")!.status).toBe("PEACE");

    // 5. Two different factions pillaging/sieging the same hold in the same batch -> second skipped cleanly
    const haraldLandAdjs = hexNeighbors(haraldHold.coord).filter((c) => {
      const tile = map.getTile(c);
      return tile !== undefined && isLandPassable(tile);
    });
    const dualRaidState: GameState = {
      ...state,
      warbands: state.warbands.map((w) => {
        if (w.id === "clan-astrid-hird") {
          return { ...w, coord: haraldLandAdjs[0]!, embarked: false };
        }
        if (w.id === "clan-bjorn-hird") {
          return { ...w, coord: haraldLandAdjs[1]!, embarked: false };
        }
        return w;
      })
    };
    const dualRaidCommands = [
      { type: "PILLAGE_SETTLEMENT" as const, factionId: "clan-astrid", warbandId: "clan-astrid-hird", settlementId: haraldHold.id },
      { type: "START_SIEGE" as const, factionId: "clan-bjorn", warbandId: "clan-bjorn-hird", settlementId: haraldHold.id }
    ];
    const dualRaid = applyTurnBatch(dualRaidState, { turn: dualRaidState.turn, commands: dualRaidCommands }, map);
    const dualRaidReversed = applyTurnBatch(
      dualRaidState,
      { turn: dualRaidState.turn, commands: [...dualRaidCommands].reverse() },
      map
    );
    expect(dualRaidReversed.stateHash).toBe(dualRaid.stateHash);
    expect(
      dualRaid.events.some((e) => e.kind === "SETTLEMENT_PILLAGED" || e.kind === "SIEGE_STARTED")
    ).toBe(true);

    // 6. TsBotPlanner.planAllBotsTurn accepts preQueuedCommands and avoids conflicting commands
    const planner = new TsBotPlanner();
    const preQueued: GameCommand[] = [
      { type: "DECLARE_WAR", factionId: "clan-bjorn", targetFactionId: "clan-astrid" }
    ];
    const botCmds = planner.planAllBotsTurn(withProp, map, preQueued);
    expect(
      botCmds.some(
        (c) =>
          c.factionId === "clan-astrid" &&
          (c.type === "PROPOSE_TREATY" || c.type === "DECLARE_WAR") &&
          c.targetFactionId === "clan-bjorn"
      )
    ).toBe(false);
    const combined = applyTurnBatch(
      withProp,
      { turn: withProp.turn, commands: [...preQueued, ...botCmds] },
      map
    );
    expect(findRelation(combined.state.diplomaticRelations, "clan-bjorn", "clan-astrid")!.status).toBe("WAR");
  });

  it("expires BRIBE_GATEKEEPER after exactly GATE_SABOTAGE_DURATION_TURNS turns and clears it on settlement capture", () => {
    const { state, map } = makeThreeFactionState(7206);
    const astridHold = state.settlements.find((s) => s.factionId === "clan-astrid")!;
    const siegeState: GameState = {
      ...state,
      turn: 5,
      warbands: state.warbands.map((w) =>
        w.id === "clan-bjorn-hird"
          ? { ...w, coord: { q: astridHold.coord.q + 1, r: astridHold.coord.r }, embarked: false }
          : w
      ),
      settlements: state.settlements.map((s) =>
        s.id === astridHold.id ? { ...s, gateSabotagedUntilTurn: 5 + GATE_SABOTAGE_DURATION_TURNS } : s
      ),
      sieges: [
        {
          id: "siege-gate-expiry",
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

    const plainFort = buildSiegeAssaultInput(
      { ...siegeState, settlements: state.settlements },
      siegeState.sieges[0]!,
      map,
      "SHIELD_WALL",
      "SHIELD_WALL"
    ).fortificationPct;

    // Active on turn T (5) and turn T+1 (6)
    expect(
      buildSiegeAssaultInput(siegeState, siegeState.sieges[0]!, map, "SHIELD_WALL", "SHIELD_WALL")
        .fortificationPct
    ).toBe(plainFort - GATE_SABOTAGE_FORT_PENALTY_PCT);
    expect(
      buildSiegeAssaultInput(
        { ...siegeState, turn: 5 + GATE_SABOTAGE_DURATION_TURNS - 1 },
        siegeState.sieges[0]!,
        map,
        "SHIELD_WALL",
        "SHIELD_WALL"
      ).fortificationPct
    ).toBe(plainFort - GATE_SABOTAGE_FORT_PENALTY_PCT);

    // Expired on turn T+2 (7)
    expect(
      buildSiegeAssaultInput(
        { ...siegeState, turn: 5 + GATE_SABOTAGE_DURATION_TURNS },
        siegeState.sieges[0]!,
        map,
        "SHIELD_WALL",
        "SHIELD_WALL"
      ).fortificationPct
    ).toBe(plainFort);

    // Capturing the settlement resets gateSabotagedUntilTurn to 0
    const assaultInput = buildSiegeAssaultInput(
      siegeState,
      siegeState.sieges[0]!,
      map,
      "SHIELD_WALL",
      "SHIELD_WALL"
    );
    const captured = applyCommand(
      siegeState,
      {
        type: "RESOLVE_SIEGE_ASSAULT",
        factionId: "clan-bjorn",
        siegeId: siegeState.sieges[0]!.id,
        result: {
          winner: "ATTACKER",
          ticks: 12,
          attackerCasualties: 0,
          defenderCasualties: 100,
          skippedOpeningVolley: false,
          attackers: assaultInput.attackers.map((r) => ({
            id: r.id,
            remainingCount: r.count,
            kills: 10,
            routed: false,
            remainingStaminaBp: 8000,
            remainingMoraleBp: 9000,
            xpGained: 10
          })),
          defenders: assaultInput.defenders.map((r) => ({
            id: r.id,
            remainingCount: 0,
            kills: 0,
            routed: true,
            remainingStaminaBp: 0,
            remainingMoraleBp: 0,
            xpGained: 0
          })),
          frames: []
        }
      },
      map
    ).state;
    const capturedHold = captured.settlements.find((s) => s.id === astridHold.id)!;
    expect(capturedHold.factionId).toBe("clan-bjorn");
    expect(capturedHold.gateSabotagedUntilTurn).toBe(0);
  });

  it("does not pull an aggressor's own vassal into war against its overlord via defensive call-to-arms", () => {
    const { state, map } = makeThreeFactionState(7207);

    // Astrid becomes Bjorn's vassal AND also has a DEFENSIVE_PACT with Harald
    let cur = applyCommand(
      state,
      { type: "PROPOSE_TREATY", factionId: "clan-bjorn", targetFactionId: "clan-astrid", treaty: "VASSALAGE" },
      map
    ).state;
    cur = applyCommand(
      cur,
      { type: "RESPOND_TREATY", factionId: "clan-astrid", proposalId: cur.diplomaticProposals[0]!.id, accept: true },
      map
    ).state;
    cur = applyCommand(
      cur,
      { type: "PROPOSE_TREATY", factionId: "clan-astrid", targetFactionId: "clan-harald", treaty: "DEFENSIVE_PACT" },
      map
    ).state;
    cur = applyCommand(
      cur,
      { type: "RESPOND_TREATY", factionId: "clan-harald", proposalId: cur.diplomaticProposals[0]!.id, accept: true },
      map
    ).state;

    // Bjorn (overlord) declares war on Harald -> Astrid (Bjorn's vassal) must NOT be pulled into war against Bjorn
    const warRes = applyCommand(
      cur,
      { type: "DECLARE_WAR", factionId: "clan-bjorn", targetFactionId: "clan-harald" },
      map
    );
    const bjornAstrid = findRelation(warRes.state.diplomaticRelations, "clan-bjorn", "clan-astrid")!;
    expect(bjornAstrid.status).not.toBe("WAR");
    expect(bjornAstrid.vassalId).toBe("clan-astrid");
    expect(bjornAstrid.overlordId).toBe("clan-bjorn");
  });

  it("checks war trust deltas, covert log unique IDs past 24, safe-int bounds, and eliminated faction trade exclusion", () => {
    const { state, map } = makeThreeFactionState(7208);

    // 1. Trust deltas: NEUTRAL = -20, breaking NAP = -30, breaking ALLIANCE = -35
    const neutralWar = applyCommand(
      state,
      { type: "DECLARE_WAR", factionId: "clan-bjorn", targetFactionId: "clan-harald" },
      map
    ).state;
    expect(findRelation(neutralWar.diplomaticRelations, "clan-bjorn", "clan-harald")!.trust).toBe(-20);

    let withNap = applyCommand(
      state,
      { type: "PROPOSE_TREATY", factionId: "clan-bjorn", targetFactionId: "clan-harald", treaty: "NAP" },
      map
    ).state;
    withNap = applyCommand(
      withNap,
      { type: "RESPOND_TREATY", factionId: "clan-harald", proposalId: withNap.diplomaticProposals[0]!.id, accept: true },
      map
    ).state;
    const napTrustBefore = findRelation(withNap.diplomaticRelations, "clan-bjorn", "clan-harald")!.trust;
    const napWar = applyCommand(
      withNap,
      { type: "DECLARE_WAR", factionId: "clan-bjorn", targetFactionId: "clan-harald" },
      map
    ).state;
    expect(findRelation(napWar.diplomaticRelations, "clan-bjorn", "clan-harald")!.trust).toBe(
      napTrustBefore - 30
    );

    let withAlliance = applyCommand(
      state,
      { type: "PROPOSE_TREATY", factionId: "clan-bjorn", targetFactionId: "clan-harald", treaty: "ALLIANCE" },
      map
    ).state;
    withAlliance = applyCommand(
      withAlliance,
      { type: "RESPOND_TREATY", factionId: "clan-harald", proposalId: withAlliance.diplomaticProposals[0]!.id, accept: true },
      map
    ).state;
    const allyTrustBefore = findRelation(withAlliance.diplomaticRelations, "clan-bjorn", "clan-harald")!.trust;
    const allyWar = applyCommand(
      withAlliance,
      { type: "DECLARE_WAR", factionId: "clan-bjorn", targetFactionId: "clan-harald" },
      map
    ).state;
    expect(findRelation(allyWar.diplomaticRelations, "clan-bjorn", "clan-harald")!.trust).toBe(
      allyTrustBefore - 35
    );

    // 2. assertSafeInt guards on M7 renown deduction & vassal tribute silver addition
    const minRenownNap = withFaction(withNap, "clan-bjorn", { renown: Number.MIN_SAFE_INTEGER });
    expect(() =>
      applyCommand(
        minRenownNap,
        { type: "DECLARE_WAR", factionId: "clan-bjorn", targetFactionId: "clan-harald" },
        map
      )
    ).toThrow(RangeError);

    let vassalState = applyCommand(
      state,
      { type: "PROPOSE_TREATY", factionId: "clan-bjorn", targetFactionId: "clan-astrid", treaty: "VASSALAGE" },
      map
    ).state;
    vassalState = applyCommand(
      vassalState,
      { type: "RESPOND_TREATY", factionId: "clan-astrid", proposalId: vassalState.diplomaticProposals[0]!.id, accept: true },
      map
    ).state;
    const maxSilverOverlord = withFaction(vassalState, "clan-bjorn", {
      treasury: { timber: 100, iron: 100, stone: 100, silver: Number.MAX_SAFE_INTEGER }
    });
    expect(() =>
      applyTurnBatch(maxSilverOverlord, { turn: maxSilverOverlord.turn, commands: [] }, map)
    ).toThrow(RangeError);

    // 3. Covert report ID does not freeze at -24 when log is full
    const astridHold = state.settlements.find((s) => s.factionId === "clan-astrid")!;
    const fullLog = Array.from({ length: 24 }, (_, idx) => ({
      id: `cov-${idx + 1}-clan-bjorn-clan-astrid-GATHER_INTEL`,
      turn: idx + 1,
      actorFactionId: "clan-bjorn",
      targetFactionId: "clan-astrid",
      targetSettlementId: astridHold.id,
      mission: "GATHER_INTEL" as const,
      succeeded: true,
      detected: false,
      summary: "Intel gathered"
    }));
    const fullLogState: GameState = {
      ...state,
      turn: 30,
      covertLog: fullLog
    };
    const nextCov = applyCommand(
      fullLogState,
      {
        type: "EXECUTE_COVERT_OP",
        factionId: "clan-bjorn",
        targetFactionId: "clan-astrid",
        targetSettlementId: astridHold.id,
        mission: "GATHER_INTEL"
      },
      map
    ).state;
    expect(nextCov.covertLog[nextCov.covertLog.length - 1]!.id).toBe(
      "cov-30-clan-bjorn-clan-astrid-GATHER_INTEL"
    );

    // 4. Eliminated 0-settlement faction excluded from diplomacy trade bonus
    let tradeState = applyCommand(
      state,
      { type: "PROPOSE_TREATY", factionId: "clan-bjorn", targetFactionId: "clan-astrid", treaty: "TRADE_PACT" },
      map
    ).state;
    tradeState = applyCommand(
      tradeState,
      { type: "RESPOND_TREATY", factionId: "clan-astrid", proposalId: tradeState.diplomaticProposals[0]!.id, accept: true },
      map
    ).state;
    expect(
      computeFactionDiplomacyTradeBonusPct(
        tradeState.diplomaticRelations,
        "clan-bjorn",
        new Set(["clan-bjorn", "clan-harald"])
      )
    ).toBe(0);
    expect(
      computeFactionDiplomacyTradeBonusPct(
        tradeState.diplomaticRelations,
        "clan-bjorn",
        new Set(["clan-bjorn", "clan-astrid", "clan-harald"])
      )
    ).toBe(8);
  });

  it("caps embarked bot MP when switching cult away from THOR, sorts pendingDilemmas by instanceId, and skips eliminated factions in bot treaty proposals", () => {
    const { state, map } = makeThreeFactionState(7209);
    const planner = new TsBotPlanner();
    const astridHold = state.settlements.find((s) => s.factionId === "clan-astrid")!;

    // Give clan-astrid (MERCHANT_JARL -> desires FREYR) current cult THOR, an embarked warband at full THOR naval MP,
    // two pending dilemmas out of instanceId order, and remove clan-harald's settlements (eliminated).
    const coastTile = map.tiles.find((t) => t.terrain === "COAST")!;
    const botState: GameState = {
      ...state,
      turn: 10,
      factions: state.factions.map((f) =>
        f.id === "clan-astrid"
          ? {
              ...f,
              religion: {
                ...f.religion,
                cultFocus: "THOR",
                cultSwitchCooldownUntilTurn: 0
              },
              pendingDilemmas: [
                {
                  instanceId: "dil-10-b",
                  dilemmaId: "REFUGEE_BOATS",
                  factionId: "clan-astrid",
                  settlementId: astridHold.id,
                  createdTurn: 10
                },
                {
                  instanceId: "dil-10-a",
                  dilemmaId: "WINTER_FAMINE",
                  factionId: "clan-astrid",
                  settlementId: astridHold.id,
                  createdTurn: 10
                }
              ]
            }
          : f
      ),
      settlements: state.settlements.filter((s) => s.factionId !== "clan-harald"),
      ownedSettlements: {
        ...state.ownedSettlements,
        "clan-harald": []
      },
      warbands: state.warbands.map((w) =>
        w.id === "clan-astrid-scout"
          ? {
              ...w,
              coord: { q: coastTile.q, r: coastTile.r },
              embarked: true,
              maxMp: w.maxMp + 4,
              remainingMp: w.maxMp + 4
            }
          : w
      )
    };

    const cmds = planner.planFactionTurn(botState, map, "clan-astrid");

    // 1. RESOLVE_DILEMMA commands must be emitted in ascending instanceId order
    const dilemmaCmds = cmds.filter((c) => c.type === "RESOLVE_DILEMMA");
    expect(dilemmaCmds.map((c) => c.instanceId)).toEqual(["dil-10-a", "dil-10-b"]);

    // 2. No PROPOSE_TREATY targeting eliminated 0-settlement clan-harald
    expect(
      cmds.some((c) => c.type === "PROPOSE_TREATY" && c.targetFactionId === "clan-harald")
    ).toBe(false);

    // 3. Switching from THOR -> FREYR + moving embarked scout must execute in applyTurnBatch without exceeding MP
    const res = applyTurnBatch(botState, { turn: botState.turn, commands: cmds }, map);
    expect(res.state.factions.find((f) => f.id === "clan-astrid")!.religion.cultFocus).toBe("FREYR");
  });

  it("records lifted sieges when MOVE_WARBAND withdraws besieger and prunes shadow sieges in botPlanner", () => {
    const { state, map } = makeThreeFactionState(7210);
    const bjornHold = state.settlements.find((s) => s.factionId === "clan-bjorn")!;

    // Find a land neighbor adjacent to bjornHold, and a second land neighbor stepping off adjacency
    const adjLand = hexNeighbors(bjornHold.coord).find((c) => {
      const t = map.getTile(c);
      return (
        t !== undefined &&
        isLandPassable(t) &&
        !state.settlements.some((s) => s.coord.q === c.q && s.coord.r === c.r) &&
        !state.warbands.some((w) => w.coord.q === c.q && w.coord.r === c.r)
      );
    })!;
    const retreatTile = hexNeighbors(adjLand).find((c) => {
      const t = map.getTile(c);
      return (
        t !== undefined &&
        isLandPassable(t) &&
        hexDistance(c, bjornHold.coord) > 1 &&
        !state.settlements.some((s) => s.coord.q === c.q && s.coord.r === c.r) &&
        !state.warbands.some((w) => w.coord.q === c.q && w.coord.r === c.r)
      );
    })!;

    const siegeState: GameState = {
      ...state,
      turn: 5,
      factions: state.factions.map((f) =>
        f.id === "clan-bjorn" ? { ...f, isHuman: false, botPersonality: "STEADFAST_BUILDER" } : f
      ),
      settlements: state.settlements.map((s) =>
        s.id === bjornHold.id ? { ...s, food: 50 } : s
      ),
      warbands: state.warbands.map((w) =>
        w.id === "clan-astrid-hird"
          ? { ...w, coord: { q: adjLand.q, r: adjLand.r }, embarked: false, remainingMp: w.maxMp }
          : w
      ),
      sieges: [
        {
          id: "siege-move-lift",
          settlementId: bjornHold.id,
          besiegerFactionId: "clan-astrid",
          besiegerWarbandId: "clan-astrid-hird",
          turnsUnderSiege: 1,
          rationing: "FULL",
          rams: 0,
          towers: 0,
          coastalBlockaded: false
        }
      ]
    };

    const withdrawCmd: GameCommand = {
      type: "MOVE_WARBAND",
      factionId: "clan-astrid",
      warbandId: "clan-astrid-hird",
      path: [adjLand, retreatTile]
    };

    const staleRations: GameCommand = {
      type: "SET_SIEGE_RATIONS",
      factionId: "clan-bjorn",
      settlementId: bjornHold.id,
      policy: "HALF"
    };

    // Part A: clan-astrid lifts siege by moving off adjacency; clan-bjorn's SET_SIEGE_RATIONS must skip cleanly
    const batchRes = applyTurnBatch(
      siegeState,
      {
        turn: siegeState.turn,
        commands: [withdrawCmd, staleRations]
      },
      map
    );
    expect(batchRes.state.sieges).toHaveLength(0);

    const reported: GameCommand[] = [];
    const skipRes = applyTurnBatch(
      siegeState,
      { turn: siegeState.turn, commands: [withdrawCmd, staleRations] },
      map,
      { skipInvalidCommands: true, onCommandSkipped: (cmd) => reported.push(cmd) }
    );
    expect(reported).toEqual([staleRations]);
    expect(skipRes.events.some((e) => e.kind === "COMMAND_SKIPPED")).toBe(false);

    // Part B: botPlanner shadow prunes the lifted siege on pre-queued MOVE_WARBAND so clan-bjorn does not emit SET_SIEGE_RATIONS
    const plannerState: GameState = {
      ...siegeState,
      factions: siegeState.factions.map((f) =>
        f.id === "clan-astrid" ? { ...f, isHuman: true } : f
      )
    };
    const planner = new TsBotPlanner();
    const plannedWithoutWithdraw = planner.planAllBotsTurn(plannerState, map, []);
    expect(
      plannedWithoutWithdraw.some(
        (c) =>
          c.type === "SET_SIEGE_RATIONS" &&
          c.factionId === "clan-bjorn" &&
          c.settlementId === bjornHold.id
      )
    ).toBe(true);
    const planned = planner.planAllBotsTurn(plannerState, map, [withdrawCmd]);
    expect(
      planned.some(
        (c) =>
          c.type === "SET_SIEGE_RATIONS" &&
          c.factionId === "clan-bjorn" &&
          c.settlementId === bjornHold.id
      )
    ).toBe(false);
  });

  it("fails EXECUTE_COVERT_OP as an ordinary paid attempt and skips START_CONSTRUCTION and CANCEL_CONSTRUCTION when another faction captured the settlement in the same batch", () => {
    const { state, map } = makeThreeFactionState(7211);
    const bjornHold = state.settlements.find((s) => s.factionId === "clan-bjorn")!;
    const haraldHold = state.settlements.find((s) => s.factionId === "clan-harald")!;

    const adjLand = hexNeighbors(bjornHold.coord).find((c) => {
      const t = map.getTile(c);
      return (
        t !== undefined &&
        isLandPassable(t) &&
        !state.settlements.some((s) => s.coord.q === c.q && s.coord.r === c.r)
      );
    })!;

    const baseSiegeState: GameState = {
      ...state,
      turn: 5,
      warbands: state.warbands.map((w) =>
        w.id === "clan-astrid-hird"
          ? { ...w, coord: { q: adjLand.q, r: adjLand.r }, embarked: false }
          : w
      ),
      sieges: [
        {
          id: "siege-capture-conflict",
          settlementId: bjornHold.id,
          besiegerFactionId: "clan-astrid",
          besiegerWarbandId: "clan-astrid-hird",
          turnsUnderSiege: 1,
          rationing: "FULL",
          rams: 0,
          towers: 0,
          coastalBlockaded: false
        }
      ]
    };

    const assaultInput = buildSiegeAssaultInput(
      baseSiegeState,
      baseSiegeState.sieges[0]!,
      map,
      "SHIELD_WALL",
      "SHIELD_WALL"
    );
    const winResult: LandBattleResult = {
      winner: "ATTACKER",
      ticks: 10,
      attackerCasualties: 0,
      defenderCasualties: 100,
      skippedOpeningVolley: false,
      attackers: assaultInput.attackers.map((r) => ({
        id: r.id,
        remainingCount: r.count,
        kills: 10,
        routed: false,
        remainingStaminaBp: 8000,
        remainingMoraleBp: 9000,
        xpGained: 10
      })),
      defenders: assaultInput.defenders.map((r) => ({
        id: r.id,
        remainingCount: 0,
        kills: 0,
        routed: true,
        remainingStaminaBp: 0,
        remainingMoraleBp: 0,
        xpGained: 0
      })),
      frames: []
    };
    const captureCmd: GameCommand = {
      type: "RESOLVE_SIEGE_ASSAULT",
      factionId: "clan-astrid",
      siegeId: "siege-capture-conflict",
      result: winResult
    };

    // 1. clan-astrid captures bjornHold; clan-bjorn START_CONSTRUCTION and clan-harald EXECUTE_COVERT_OP skip cleanly
    const res1 = applyTurnBatch(
      baseSiegeState,
      {
        turn: baseSiegeState.turn,
        commands: [
          captureCmd,
          {
            type: "START_CONSTRUCTION",
            factionId: "clan-bjorn",
            settlementId: bjornHold.id,
            action: "BUILD",
            buildingKind: "PALISADE"
          },
          {
            type: "EXECUTE_COVERT_OP",
            factionId: "clan-harald",
            targetFactionId: "clan-bjorn",
            targetSettlementId: bjornHold.id,
            mission: "GATHER_INTEL"
          }
        ]
      },
      map
    );
    expect(res1.state.settlements.find((s) => s.id === bjornHold.id)!.factionId).toBe("clan-astrid");
    const covertAfterCapture = { ...baseSiegeState, turn: 6 };
    const covertCmd: GameCommand = {
      type: "EXECUTE_COVERT_OP",
      factionId: "clan-harald",
      targetFactionId: "clan-bjorn",
      targetSettlementId: bjornHold.id,
      mission: "GATHER_INTEL"
    };
    const resCovert = applyTurnBatch(
      covertAfterCapture,
      { turn: 6, commands: [covertCmd, captureCmd] },
      map
    );
    const haraldBefore = covertAfterCapture.factions.find((f) => f.id === "clan-harald")!;
    const haraldAfter = resCovert.state.factions.find((f) => f.id === "clan-harald")!;
    expect(resCovert.state.settlements.find((s) => s.id === bjornHold.id)!.factionId).toBe("clan-astrid");
    expect(haraldAfter.treasury.silver).toBeLessThan(haraldBefore.treasury.silver);
    expect(resCovert.state.covertLog.find((e) => e.actorFactionId === "clan-harald")?.succeeded).toBe(false);

    // 2. clan-astrid captures bjornHold (with active construction); clan-bjorn CANCEL_CONSTRUCTION skips cleanly
    const withActiveConstruction: GameState = {
      ...baseSiegeState,
      settlements: baseSiegeState.settlements.map((s) =>
        s.id === bjornHold.id
          ? {
              ...s,
              constructions: [
                {
                  action: "BUILD",
                  buildingKind: "PALISADE",
                  targetTier: 1,
                  turnsRemaining: 1,
                  costPaid: { timber: 65, iron: 5, stone: 20, silver: 55 },
                  startedTurn: 0
                }
              ]
            }
          : s
      )
    };
    const res2 = applyTurnBatch(
      withActiveConstruction,
      {
        turn: withActiveConstruction.turn,
        commands: [
          captureCmd,
          {
            type: "CANCEL_CONSTRUCTION",
            factionId: "clan-bjorn",
            settlementId: bjornHold.id
          }
        ]
      },
      map
    );
    expect(res2.state.settlements.find((s) => s.id === bjornHold.id)!.factionId).toBe("clan-astrid");

    // 3. Unrelated non-captured ownership error still throws
    expect(() =>
      applyTurnBatch(
        baseSiegeState,
        {
          turn: baseSiegeState.turn,
          commands: [
            {
              type: "START_CONSTRUCTION",
              factionId: "clan-bjorn",
              settlementId: haraldHold.id,
              action: "BUILD",
              buildingKind: "PALISADE"
            }
          ]
        },
        map
      )
    ).toThrow(/does not own settlement/i);
  });

  it("scopes vassalage hostile-action conflict checks to the specific faction pair", () => {
    const { state, map } = makeThreeFactionState(7212);
    const bjornHold = state.settlements.find((s) => s.factionId === "clan-bjorn")!;
    const astridHold = state.settlements.find((s) => s.factionId === "clan-astrid")!;

    // Establish pre-existing NAP between clan-bjorn and clan-harald
    let cur = applyCommand(
      state,
      { type: "PROPOSE_TREATY", factionId: "clan-bjorn", targetFactionId: "clan-harald", treaty: "NAP" },
      map
    ).state;
    cur = applyCommand(
      cur,
      { type: "RESPOND_TREATY", factionId: "clan-harald", proposalId: cur.diplomaticProposals[0]!.id, accept: true },
      map
    ).state;

    // Pending VASSALAGE proposal from clan-bjorn to clan-astrid
    cur = applyCommand(
      cur,
      { type: "PROPOSE_TREATY", factionId: "clan-bjorn", targetFactionId: "clan-astrid", treaty: "VASSALAGE" },
      map
    ).state;
    const vassalPropId = cur.diplomaticProposals[0]!.id;

    const adjToBjorn = hexNeighbors(bjornHold.coord).find((c) => {
      const t = map.getTile(c);
      return t !== undefined && isLandPassable(t);
    })!;
    const adjToAstrid = hexNeighbors(astridHold.coord).find((c) => {
      const t = map.getTile(c);
      return t !== undefined && isLandPassable(t);
    })!;

    const positioned: GameState = {
      ...cur,
      warbands: cur.warbands.map((w) => {
        if (w.id === "clan-harald-hird") {
          return { ...w, coord: { q: adjToBjorn.q, r: adjToBjorn.r }, embarked: false };
        }
        if (w.id === "clan-bjorn-hird") {
          return { ...w, coord: { q: adjToAstrid.q, r: adjToAstrid.r }, embarked: false };
        }
        return w;
      })
    };

    // Unrelated pair: Astrid accepting Bjorn's vassalage must NOT excuse Harald illegally pillaging Bjorn under pre-existing NAP
    expect(() =>
      applyTurnBatch(
        positioned,
        {
          turn: positioned.turn,
          commands: [
            { type: "RESPOND_TREATY", factionId: "clan-astrid", proposalId: vassalPropId, accept: true },
            {
              type: "PILLAGE_SETTLEMENT",
              factionId: "clan-harald",
              warbandId: "clan-harald-hird",
              settlementId: bjornHold.id
            }
          ]
        },
        map
      )
    ).toThrow(/non-aggression|treaty/i);

    // Same pair: Astrid accepting Bjorn's vassalage DOES excuse Bjorn's queued pillage against Astrid
    const samePairCommands: GameCommand[] = [
      { type: "RESPOND_TREATY", factionId: "clan-astrid", proposalId: vassalPropId, accept: true },
      {
        type: "PILLAGE_SETTLEMENT",
        factionId: "clan-bjorn",
        warbandId: "clan-bjorn-hird",
        settlementId: astridHold.id
      }
    ];
    const samePairRes = applyTurnBatch(positioned, { turn: positioned.turn, commands: samePairCommands }, map);
    const samePairReversed = applyTurnBatch(
      positioned,
      { turn: positioned.turn, commands: [...samePairCommands].reverse() },
      map
    );
    expect(samePairReversed.stateHash).toBe(samePairRes.stateHash);
  });

  it("skips BREAK_TREATY for NAP or DEFENSIVE_PACT cleanly when another faction accepted ALLIANCE earlier in the same batch", () => {
    const { state, map } = makeThreeFactionState(7213);

    // Establish NAP and DEFENSIVE_PACT between clan-astrid and clan-bjorn
    let cur = applyCommand(
      state,
      { type: "PROPOSE_TREATY", factionId: "clan-bjorn", targetFactionId: "clan-astrid", treaty: "NAP" },
      map
    ).state;
    cur = applyCommand(
      cur,
      { type: "RESPOND_TREATY", factionId: "clan-astrid", proposalId: cur.diplomaticProposals[0]!.id, accept: true },
      map
    ).state;
    cur = applyCommand(
      cur,
      { type: "PROPOSE_TREATY", factionId: "clan-bjorn", targetFactionId: "clan-astrid", treaty: "DEFENSIVE_PACT" },
      map
    ).state;
    cur = applyCommand(
      cur,
      { type: "RESPOND_TREATY", factionId: "clan-astrid", proposalId: cur.diplomaticProposals[0]!.id, accept: true },
      map
    ).state;

    // Pending ALLIANCE proposal from clan-bjorn to clan-astrid
    cur = applyCommand(
      cur,
      { type: "PROPOSE_TREATY", factionId: "clan-bjorn", targetFactionId: "clan-astrid", treaty: "ALLIANCE" },
      map
    ).state;
    const alliancePropId = cur.diplomaticProposals[0]!.id;

    // Breaking NAP after Astrid accepts ALLIANCE skips cleanly
    const resNap = applyTurnBatch(
      cur,
      {
        turn: cur.turn,
        commands: [
          { type: "RESPOND_TREATY", factionId: "clan-astrid", proposalId: alliancePropId, accept: true },
          {
            type: "BREAK_TREATY",
            factionId: "clan-bjorn",
            targetFactionId: "clan-astrid",
            treaty: "NAP"
          }
        ]
      },
      map
    );
    expect(
      findRelation(resNap.state.diplomaticRelations, "clan-astrid", "clan-bjorn")!.treaties
    ).toContain("ALLIANCE");

    // Breaking DEFENSIVE_PACT after Astrid accepts ALLIANCE skips cleanly
    const resDef = applyTurnBatch(
      cur,
      {
        turn: cur.turn,
        commands: [
          { type: "RESPOND_TREATY", factionId: "clan-astrid", proposalId: alliancePropId, accept: true },
          {
            type: "BREAK_TREATY",
            factionId: "clan-bjorn",
            targetFactionId: "clan-astrid",
            treaty: "DEFENSIVE_PACT"
          }
        ]
      },
      map
    );
    expect(
      findRelation(resDef.state.diplomaticRelations, "clan-astrid", "clan-bjorn")!.treaties
    ).toContain("ALLIANCE");
  });

  it("skips silver-dependent victim commands cleanly when earlier PILLAGE_SETTLEMENT drained their silver in the same batch", () => {
    const { state, map } = makeThreeFactionState(7214);
    const bjornHold = state.settlements.find((s) => s.factionId === "clan-bjorn")!;
    const haraldHold = state.settlements.find((s) => s.factionId === "clan-harald")!;

    const adjToBjorn = hexNeighbors(bjornHold.coord).find((c) => {
      const t = map.getTile(c);
      return t !== undefined && isLandPassable(t);
    })!;
    const adjToHarald = hexNeighbors(haraldHold.coord).find((c) => {
      const t = map.getTile(c);
      return t !== undefined && isLandPassable(t);
    })!;

    const pillageCmd: GameCommand = {
      type: "PILLAGE_SETTLEMENT",
      factionId: "clan-astrid",
      warbandId: "clan-astrid-hird",
      settlementId: bjornHold.id
    };

    const makeBase = (bjornTreasury: FactionState["treasury"]): GameState => ({
      ...state,
      turn: 5,
      factions: state.factions.map((f) =>
        f.id === "clan-bjorn"
          ? {
              ...f,
              treasury: bjornTreasury,
              pendingDilemmas: [
                {
                  instanceId: "dil-5-bjorn-thrall",
                  dilemmaId: "THRALL_UPRISING",
                  factionId: "clan-bjorn",
                  settlementId: bjornHold.id,
                  createdTurn: 5
                }
              ]
            }
          : f
      ),
      warbands: state.warbands.map((w) => {
        if (w.id === "clan-astrid-hird") {
          return { ...w, coord: { q: adjToBjorn.q, r: adjToBjorn.r }, embarked: false };
        }
        if (w.id === "clan-bjorn-hird") {
          return { ...w, coord: { q: adjToHarald.q, r: adjToHarald.r }, embarked: false };
        }
        return w;
      }),
      sieges: [
        {
          id: "siege-bjorn-on-harald",
          settlementId: haraldHold.id,
          besiegerFactionId: "clan-bjorn",
          besiegerWarbandId: "clan-bjorn-hird",
          turnsUnderSiege: 1,
          rationing: "FULL",
          rams: 0,
          towers: 0,
          coastalBlockaded: false
        }
      ]
    });

    // 1. EXECUTE_COVERT_OP (needs 25 silver)
    const sCovert = makeBase({ timber: 200, iron: 200, stone: 200, silver: 30 });
    expect(() =>
      applyTurnBatch(
        sCovert,
        {
          turn: sCovert.turn,
          commands: [
            pillageCmd,
            {
              type: "EXECUTE_COVERT_OP",
              factionId: "clan-bjorn",
              targetFactionId: "clan-harald",
              targetSettlementId: haraldHold.id,
              mission: "GATHER_INTEL"
            }
          ]
        },
        map
      )
    ).not.toThrow();

    // 2. START_CONSTRUCTION (PALISADE needs 65 timber, 5 iron, 20 stone, 55 silver)
    const sBuild = makeBase({ timber: 200, iron: 200, stone: 200, silver: 60 });
    expect(() =>
      applyTurnBatch(
        sBuild,
        {
          turn: sBuild.turn,
          commands: [
            pillageCmd,
            {
              type: "START_CONSTRUCTION",
              factionId: "clan-bjorn",
              settlementId: bjornHold.id,
              action: "BUILD",
              buildingKind: "PALISADE"
            }
          ]
        },
        map
      )
    ).not.toThrow();

    // 2b. START_CONSTRUCTION still throws if non-silver resources (timber) were ALSO insufficient
    const sBuildLowTimber = makeBase({ timber: 10, iron: 200, stone: 200, silver: 60 });
    expect(() =>
      applyTurnBatch(
        sBuildLowTimber,
        {
          turn: sBuildLowTimber.turn,
          commands: [
            pillageCmd,
            {
              type: "START_CONSTRUCTION",
              factionId: "clan-bjorn",
              settlementId: bjornHold.id,
              action: "BUILD",
              buildingKind: "PALISADE"
            }
          ]
        },
        map
      )
    ).toThrow(/insufficient resources/i);

    // 3. BUILD_SIEGE_EQUIPMENT (RAM needs 35 timber, 10 iron, 0 stone, 25 silver)
    const sSiegeEq = makeBase({ timber: 200, iron: 200, stone: 200, silver: 30 });
    expect(() =>
      applyTurnBatch(
        sSiegeEq,
        {
          turn: sSiegeEq.turn,
          commands: [
            pillageCmd,
            {
              type: "BUILD_SIEGE_EQUIPMENT",
              factionId: "clan-bjorn",
              siegeId: "siege-bjorn-on-harald",
              equipment: "RAM"
            }
          ]
        },
        map
      )
    ).not.toThrow();

    // 4. RESOLVE_DILEMMA (THRALL_UPRISING GRANT_FREEDOMS needs 25 silver)
    const sDilemma = makeBase({ timber: 200, iron: 200, stone: 200, silver: 30 });
    expect(() =>
      applyTurnBatch(
        sDilemma,
        {
          turn: sDilemma.turn,
          commands: [
            pillageCmd,
            {
              type: "RESOLVE_DILEMMA",
              factionId: "clan-bjorn",
              instanceId: "dil-5-bjorn-thrall",
              optionId: "GRANT_FREEDOMS"
            }
          ]
        },
        map
      )
    ).not.toThrow();

    // 5. Still throws if faction could not afford silver even before pillage
    const sTooPoor = makeBase({ timber: 200, iron: 200, stone: 200, silver: 10 });
    expect(() =>
      applyTurnBatch(
        sTooPoor,
        {
          turn: sTooPoor.turn,
          commands: [
            pillageCmd,
            {
              type: "EXECUTE_COVERT_OP",
              factionId: "clan-bjorn",
              targetFactionId: "clan-harald",
              targetSettlementId: haraldHold.id,
              mission: "GATHER_INTEL"
            }
          ]
        },
        map
      )
    ).toThrow(/insufficient silver/i);
  });

  it("validates covert report intel invariants, diplomatic relation treaties ordering & war lastActionTurn, and exports vassal helpers", () => {
    const { state, map } = makeThreeFactionState(7215);
    const astridHold = state.settlements.find((s) => s.factionId === "clan-astrid")!;
    const factionIds = new Set(state.factions.map((f) => f.id));
    const settlementIds = new Set(state.settlements.map((s) => s.id));

    const validIntel = {
      food: 100,
      cohesion: 70,
      karls: 100,
      thralls: 15,
      buildingCount: 1,
      treasurySilver: 120
    };

    // Covert report: intel allowed only for succeeded GATHER_INTEL
    expect(
      isValidCovertReport(
        {
          id: "cov-1",
          turn: 1,
          actorFactionId: "clan-bjorn",
          targetFactionId: "clan-astrid",
          targetSettlementId: astridHold.id,
          mission: "GATHER_INTEL",
          succeeded: true,
          detected: false,
          summary: "Intel ok",
          intel: validIntel
        },
        factionIds,
        settlementIds,
        5
      )
    ).toBe(true);
    expect(
      isValidCovertReport(
        {
          id: "cov-2",
          turn: 1,
          actorFactionId: "clan-bjorn",
          targetFactionId: "clan-astrid",
          targetSettlementId: astridHold.id,
          mission: "SABOTAGE_STORES",
          succeeded: true,
          detected: false,
          summary: "Wrong mission for intel",
          intel: validIntel
        },
        factionIds,
        settlementIds,
        5
      )
    ).toBe(false);
    expect(
      isValidCovertReport(
        {
          id: "cov-3",
          turn: 1,
          actorFactionId: "clan-bjorn",
          targetFactionId: "clan-astrid",
          targetSettlementId: astridHold.id,
          mission: "GATHER_INTEL",
          succeeded: false,
          detected: true,
          summary: "Failed mission with intel",
          intel: validIntel
        },
        factionIds,
        settlementIds,
        5
      )
    ).toBe(false);

    // Diplomatic relation: treaties must be in ascending code-unit order
    const baseRel = {
      pairKey: "clan-astrid::clan-bjorn",
      factionA: "clan-astrid",
      factionB: "clan-bjorn",
      status: "NEUTRAL",
      trust: 0,
      treaties: ["NAP", "TRADE_PACT"],
      vassalId: null,
      overlordId: null,
      peaceUntilTurn: 0,
      warStartedTurn: 0,
      lastActionTurn: 2
    };
    expect(isValidDiplomaticRelation(baseRel, factionIds, 5)).toBe(true);
    expect(
      isValidDiplomaticRelation({ ...baseRel, treaties: ["TRADE_PACT", "NAP"] }, factionIds, 5)
    ).toBe(false);

    // Diplomatic relation: WAR requires lastActionTurn >= warStartedTurn
    const warRel = {
      ...baseRel,
      status: "WAR",
      treaties: [],
      warStartedTurn: 4,
      lastActionTurn: 4
    };
    expect(isValidDiplomaticRelation(warRel, factionIds, 5)).toBe(true);
    expect(
      isValidDiplomaticRelation({ ...warRel, lastActionTurn: 3 }, factionIds, 5)
    ).toBe(false);

    // Public exports hasExistingOverlord and hasAnyVassals from engine barrel
    let vassalState = applyCommand(
      state,
      { type: "PROPOSE_TREATY", factionId: "clan-bjorn", targetFactionId: "clan-astrid", treaty: "VASSALAGE" },
      map
    ).state;
    vassalState = applyCommand(
      vassalState,
      { type: "RESPOND_TREATY", factionId: "clan-astrid", proposalId: vassalState.diplomaticProposals[0]!.id, accept: true },
      map
    ).state;
    expect(hasExistingOverlord(vassalState.diplomaticRelations, "clan-astrid")).toBe(true);
    expect(hasExistingOverlord(vassalState.diplomaticRelations, "clan-bjorn")).toBe(false);
    expect(hasAnyVassals(vassalState.diplomaticRelations, "clan-bjorn")).toBe(true);
    expect(hasAnyVassals(vassalState.diplomaticRelations, "clan-astrid")).toBe(false);
  });

  it("treats a covert op on a hold that changed owner unseen as an ordinary failure, not a free ownership probe", () => {
    const { state, map } = makeThreeFactionState(7003);
    const astridHold = state.settlements.find((s) => s.factionId === "clan-astrid")!;
    const captured: GameState = {
      ...withFaction(state, "clan-bjorn", {
        treasury: { timber: 200, iron: 100, stone: 100, silver: 500 }
      }),
      settlements: state.settlements.map((s) =>
        s.id === astridHold.id ? { ...s, factionId: "clan-harald" } : s
      )
    };
    const res = applyCommand(
      captured,
      {
        type: "EXECUTE_COVERT_OP",
        factionId: "clan-bjorn",
        targetFactionId: "clan-astrid",
        targetSettlementId: astridHold.id,
        mission: "GATHER_INTEL"
      },
      map
    );
    expect(res.state.factions.find((f) => f.id === "clan-bjorn")!.treasury.silver).toBe(475);
    expect(res.state.covertLog).toHaveLength(1);
    expect(res.state.covertLog[0]).toMatchObject({
      targetFactionId: "clan-astrid",
      targetSettlementId: astridHold.id,
      succeeded: false
    });
    expect(res.state.covertLog[0]!.intel).toBeUndefined();
    expect(res.state.covertCooldowns).toHaveLength(1);
    expect(res.state.settlements).toEqual(captured.settlements);
    const live = applyCommand(
      { ...captured, settlements: state.settlements },
      {
        type: "EXECUTE_COVERT_OP",
        factionId: "clan-bjorn",
        targetFactionId: "clan-astrid",
        targetSettlementId: astridHold.id,
        mission: "GATHER_INTEL"
      },
      map
    );
    expect(res.state.prngState).not.toEqual(captured.prngState);
    expect(res.state.prngState).toEqual(live.state.prngState);
  });
});
