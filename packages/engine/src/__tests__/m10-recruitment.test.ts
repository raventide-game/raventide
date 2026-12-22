import { describe, expect, it } from "vitest";
import {
  applyCommand,
  applyTurnBatch,
  BUILDING_KINDS,
  BUILDING_SPECS,
  computeSettlementCapacity,
  computeStateHash,
  createInitialState,
  getBuildingTrack,
  HexMap,
  isValidGameState,
  TsBotPlanner,
  TWIN_FJORDS_MAP,
  validateWireMessage,
  type BuildingKind,
  type ConstructionTrack,
  type GameCommand,
  type GameState,
  type Settlement,
  type Warband
} from "../index.js";

const twinFjords = HexMap.fromDefinition(TWIN_FJORDS_MAP);

const EXPECTED_TRACKS: Record<BuildingKind, ConstructionTrack> = {
  FARMSTEAD: "CIVIL",
  GRANARY: "CIVIL",
  WHARF: "CIVIL",
  LUMBER_CAMP: "CIVIL",
  IRON_MINE: "CIVIL",
  TRADING_POST: "CIVIL",
  RUNESTONE: "CIVIL",
  SHRINE: "CIVIL",
  CHURCH: "CIVIL",
  THRALL_QUARTERS: "CIVIL",
  THING_ASSEMBLY: "CIVIL",
  TRAINING_YARD: "MILITARY",
  PALISADE: "MILITARY",
  ARCHERY_RANGE: "MILITARY",
  SHIPYARD: "MILITARY"
};

function newState(botPersonality: "BERSERKER_RAIDER" | "MERCHANT_JARL" = "BERSERKER_RAIDER"): GameState {
  return createInitialState(
    {
      seed: 79301,
      mapId: "twin-fjords",
      factions: [
        { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
        { id: "clan-astrid", name: "Clan Astrid", isHuman: false, botPersonality }
      ]
    },
    twinFjords
  );
}

function capitalOf(state: GameState, factionId = "clan-bjorn"): Settlement {
  return state.settlements.find((s) => s.factionId === factionId && s.isCapital)!;
}

function withSettlement(state: GameState, settlementId: string, patch: Partial<Settlement>): GameState {
  return {
    ...state,
    settlements: state.settlements.map((s) => (s.id === settlementId ? { ...s, ...patch } : s))
  };
}

function treasuryOf(state: GameState, factionId = "clan-bjorn") {
  return state.factions.find((f) => f.id === factionId)!.treasury;
}

function advance(state: GameState, count: number): GameState {
  let next = state;
  for (let i = 0; i < count; i++) {
    next = applyTurnBatch(next, { turn: next.turn, commands: [] }, twinFjords).state;
  }
  return next;
}

function start(state: GameState, kind: BuildingKind): GameState {
  return applyCommand(
    state,
    {
      type: "START_CONSTRUCTION",
      factionId: "clan-bjorn",
      settlementId: capitalOf(state).id,
      action: "BUILD",
      buildingKind: kind
    },
    twinFjords
  ).state;
}

function recruit(state: GameState, regimentType: "SPEARMEN" | "ARCHERS" | "HUSKARLS"): GameState {
  return applyCommand(
    state,
    {
      type: "RECRUIT_REGIMENT",
      factionId: "clan-bjorn",
      settlementId: capitalOf(state).id,
      regimentType
    },
    twinFjords
  ).state;
}

function withTrainingYard(state: GameState, tier = 1): GameState {
  const capital = capitalOf(state);
  return withSettlement(state, capital.id, {
    buildings: [{ kind: "TRAINING_YARD", tier, masteryXp: 0, idleTurns: 0 }]
  });
}

function bjornRegimentCount(state: GameState): number {
  return state.warbands
    .filter((w) => w.factionId === "clan-bjorn")
    .reduce((sum, w) => sum + w.regiments.length, 0);
}

describe("M10 construction tracks", () => {
  it("assigns every building kind to exactly one track", () => {
    expect([...BUILDING_KINDS].sort()).toEqual(Object.keys(EXPECTED_TRACKS).sort());
    for (const kind of BUILDING_KINDS) {
      expect(getBuildingTrack(kind)).toBe(EXPECTED_TRACKS[kind]);
    }
  });

  it("adds the Archery Range and Shipyard as military buildings", () => {
    expect(BUILDING_SPECS.ARCHERY_RANGE.category).toBe("Military");
    expect(BUILDING_SPECS.SHIPYARD.category).toBe("Military");
    expect(BUILDING_SPECS.SHIPYARD.requiresHarbor).toBe(true);
  });

  it("rejects a second start on the same track in one turn", () => {
    const queued = start(newState(), "LUMBER_CAMP");
    expect(() => start(queued, "FARMSTEAD")).toThrow(/already started a CIVIL construction this turn/);
  });

  it("accepts a start on the other track in the same turn", () => {
    const initialTurn = newState().turn;
    const civil = start(newState(), "LUMBER_CAMP");
    const both = start(civil, "TRAINING_YARD");
    const capital = capitalOf(both);
    expect(capital.activeConstruction?.buildingKind).toBe("LUMBER_CAMP");
    expect(capital.militaryConstruction?.buildingKind).toBe("TRAINING_YARD");
    expect(capital.militaryConstruction?.startedTurn).toBe(initialTurn);
  });

  it("keeps a track busy until its build completes", () => {
    const queued = start(newState(), "LUMBER_CAMP");
    const midBuild = advance(queued, 1);
    expect(() => start(midBuild, "GRANARY")).toThrow(/already has active CIVIL construction/);

    const built = advance(midBuild, BUILDING_SPECS.LUMBER_CAMP.tiers[0]!.buildTurns - 1);
    const next = start(built, "GRANARY");
    expect(capitalOf(next).activeConstruction?.buildingKind).toBe("GRANARY");
  });

  it("refunds a same-turn cancel fully and frees the track for this turn", () => {
    const initial = newState();
    const before = treasuryOf(initial).timber;
    const queued = start(initial, "LUMBER_CAMP");
    const capital = capitalOf(queued);
    const cancelled = applyCommand(
      queued,
      {
        type: "CANCEL_CONSTRUCTION",
        factionId: "clan-bjorn",
        settlementId: capital.id,
        track: "CIVIL"
      },
      twinFjords
    ).state;
    expect(treasuryOf(cancelled).timber).toBe(before);
    expect(capitalOf(cancelled).activeConstruction).toBeNull();

    const restarted = start(cancelled, "GRANARY");
    expect(capitalOf(restarted).activeConstruction?.buildingKind).toBe("GRANARY");
  });

  it("refunds half when cancelling a build started in an earlier turn", () => {
    const queued = start(newState(), "LUMBER_CAMP");
    const cost = BUILDING_SPECS.LUMBER_CAMP.tiers[0]!.cost.timber;
    const midBuild = advance(queued, 1);
    const timberBeforeCancel = treasuryOf(midBuild).timber;
    const cancelled = applyCommand(
      midBuild,
      {
        type: "CANCEL_CONSTRUCTION",
        factionId: "clan-bjorn",
        settlementId: capitalOf(midBuild).id,
        track: "CIVIL"
      },
      twinFjords
    ).state;
    expect(treasuryOf(cancelled).timber).toBe(timberBeforeCancel + Math.floor(cost / 2));
  });

  it("cancels only the requested track", () => {
    const both = start(start(newState(), "LUMBER_CAMP"), "TRAINING_YARD");
    const cancelled = applyCommand(
      both,
      {
        type: "CANCEL_CONSTRUCTION",
        factionId: "clan-bjorn",
        settlementId: capitalOf(both).id,
        track: "MILITARY"
      },
      twinFjords
    ).state;
    expect(capitalOf(cancelled).militaryConstruction).toBeNull();
    expect(capitalOf(cancelled).activeConstruction?.buildingKind).toBe("LUMBER_CAMP");
  });

  it("counts builds pending on either track against the shared building slots", () => {
    const initial = newState();
    const capital = capitalOf(initial);
    const maxSlots = computeSettlementCapacity(capital).maxSlots;
    const fillers: BuildingKind[] = ["FARMSTEAD", "LUMBER_CAMP", "IRON_MINE", "RUNESTONE", "TRADING_POST"];
    const filled = withSettlement(initial, capital.id, {
      buildings: fillers.slice(0, maxSlots - 1).map((kind) => ({
        kind,
        tier: 1,
        masteryXp: 0,
        idleTurns: 0
      }))
    });
    const oneFree = start(filled, "GRANARY");
    expect(() => start(oneFree, "TRAINING_YARD")).toThrow(/no free building slots/);
  });
});

describe("M10 regiment recruitment", () => {
  it("rejects recruiting without the enabling military building", () => {
    expect(() => recruit(newState(), "SPEARMEN")).toThrow(/Training Yard/);
  });

  it("requires the Huskarl Mead Hall (Training Yard tier 2) for huskarls", () => {
    const yardOnly = withTrainingYard(newState(), 1);
    expect(() => recruit(yardOnly, "HUSKARLS")).toThrow(/Huskarl Mead Hall/);
    const withMeadHall = withTrainingYard(newState(), 2);
    expect(() => recruit(withMeadHall, "HUSKARLS")).not.toThrow();
  });

  it("rejects recruiting without the required Karls or resources", () => {
    const yard = withTrainingYard(newState());
    const capital = capitalOf(yard);
    const noKarls = withSettlement(yard, capital.id, { karls: 0 });
    expect(() => recruit(noKarls, "SPEARMEN")).toThrow(/Insufficient/);

    const noSilver: GameState = {
      ...yard,
      factions: yard.factions.map((f) =>
        f.id === "clan-bjorn" ? { ...f, treasury: { ...f.treasury, silver: 0 } } : f
      )
    };
    expect(() => recruit(noSilver, "SPEARMEN")).toThrow(/Insufficient/);
  });

  it("deducts Karls, food, and silver when recruitment starts", () => {
    const yard = withTrainingYard(newState());
    const capital = capitalOf(yard);
    const recruiting = recruit(yard, "SPEARMEN");
    const after = capitalOf(recruiting);
    expect(after.karls).toBe(capital.karls - 20);
    expect(after.food).toBe(capital.food - 30);
    expect(treasuryOf(recruiting).silver).toBe(treasuryOf(yard).silver - 40);
    expect(after.recruitments).toHaveLength(1);
    expect(after.recruitments[0]!.regimentKind).toBe("SPEARMEN");
  });

  it("allows one recruitment per military building at a time", () => {
    const recruiting = recruit(withTrainingYard(newState()), "SPEARMEN");
    expect(() => recruit(recruiting, "SPEARMEN")).toThrow(/already training/);
  });

  it("spawns the regiment after exactly its duration and joins the stationed warband", () => {
    const recruiting = recruit(withTrainingYard(newState()), "SPEARMEN");
    const hirdBefore = recruiting.warbands.find((w) => w.id === "clan-bjorn-hird")!;
    const duration = 6;

    const almost = advance(recruiting, duration - 1);
    expect(bjornRegimentCount(almost)).toBe(bjornRegimentCount(recruiting));
    expect(capitalOf(almost).recruitments).toHaveLength(1);

    const done = advance(almost, 1);
    expect(capitalOf(done).recruitments).toHaveLength(0);
    const hird = done.warbands.find((w) => w.id === "clan-bjorn-hird")!;
    expect(hird.regiments).toHaveLength(hirdBefore.regiments.length + 1);
    const levy = hird.regiments.at(-1)!;
    expect(levy.kind).toBe("SPEARMEN");
    expect(levy.count).toBe(20);
    expect(levy.xp).toBe(0);
    expect(levy.peakRank).toBe(1);
    expect(done.warbands.length).toBe(recruiting.warbands.length);
    expect(isValidGameState(done)).toBe(true);
  });

  it("forms a new warband on the settlement hex when no stationed warband can take the regiment", () => {
    const yard = withTrainingYard(newState());
    const capital = capitalOf(yard);
    const full = yard.warbands.map((w) =>
      w.id === "clan-bjorn-hird"
        ? {
            ...w,
            regiments: Array.from({ length: 8 }, (_, i) => ({
              ...w.regiments[0]!,
              id: `full-${i}`
            }))
          }
        : w
    );
    const recruiting = recruit({ ...yard, warbands: full }, "SPEARMEN");
    const done = advance(recruiting, 6);
    const newWarband = done.warbands.find((w) => w.id.startsWith("warband-rec-"))!;
    expect(newWarband.factionId).toBe("clan-bjorn");
    expect(newWarband.coord).toEqual(capital.coord);
    expect(newWarband.regiments).toHaveLength(1);
    expect(newWarband.regiments[0]!.kind).toBe("SPEARMEN");
    expect(newWarband.remainingMp).toBe(newWarband.maxMp);
    expect(done.warbands.find((w) => w.id === "clan-bjorn-hird")!.regiments).toHaveLength(8);
  });

  it("refunds Karls, food, and resources when recruitment is cancelled", () => {
    const yard = withTrainingYard(newState());
    const capital = capitalOf(yard);
    const silverBefore = treasuryOf(yard).silver;
    const recruiting = recruit(yard, "SPEARMEN");
    const cancelled = applyCommand(
      recruiting,
      {
        type: "CANCEL_RECRUITMENT",
        factionId: "clan-bjorn",
        settlementId: capital.id,
        regimentType: "SPEARMEN"
      },
      twinFjords
    ).state;
    const after = capitalOf(cancelled);
    expect(after.karls).toBe(capital.karls);
    expect(after.food).toBe(capital.food);
    expect(after.recruitments).toHaveLength(0);
    expect(treasuryOf(cancelled).silver).toBe(silverBefore);
  });

  it("produces the same stateHash for the same seed and command sequence", () => {
    const run = (): string => {
      const recruiting = recruit(withTrainingYard(newState()), "SPEARMEN");
      const advanced = advance(recruiting, 6);
      const result = applyTurnBatch(advanced, { turn: advanced.turn, commands: [] }, twinFjords);
      return computeStateHash(result.state);
    };
    expect(run()).toBe(run());
  });

  it("lets bots recruit and makes Berserker raiders recruit where merchants hold back", () => {
    const planner = new TsBotPlanner();
    const recruitsFor = (personality: "BERSERKER_RAIDER" | "MERCHANT_JARL"): readonly GameCommand[] => {
      const base = newState(personality);
      const capital = capitalOf(base, "clan-astrid");
      const state = withSettlement(base, capital.id, {
        buildings: [{ kind: "TRAINING_YARD", tier: 1, masteryXp: 0, idleTurns: 0 }]
      });
      return planner
        .planFactionTurn(state, twinFjords, "clan-astrid")
        .filter((cmd) => cmd.type === "RECRUIT_REGIMENT");
    };
    expect(recruitsFor("BERSERKER_RAIDER")).toHaveLength(1);
    expect(recruitsFor("MERCHANT_JARL")).toHaveLength(0);
  });

  it("issues more recruitment orders over a 30-turn run for Berserker raiders than for merchants", () => {
    const planner = new TsBotPlanner();
    const recruitOrdersFor = (personality: "BERSERKER_RAIDER" | "MERCHANT_JARL"): number => {
      let state = newState(personality);
      let orders = 0;
      for (let turn = 0; turn < 30; turn++) {
        const commands = planner.planAllBotsTurn(state, twinFjords);
        orders += commands.filter((cmd) => cmd.type === "RECRUIT_REGIMENT").length;
        state = applyTurnBatch(state, { turn: state.turn, commands }, twinFjords, {
          skipInvalidCommands: true
        }).state;
      }
      return orders;
    };
    const berserker = recruitOrdersFor("BERSERKER_RAIDER");
    const merchant = recruitOrdersFor("MERCHANT_JARL");
    expect(berserker).toBeGreaterThan(merchant);
  });

  it("keeps bot construction and recruitment commands free of rejected starts", () => {
    const planner = new TsBotPlanner();
    let state = newState("BERSERKER_RAIDER");
    const rejected: string[] = [];
    for (let turn = 0; turn < 24; turn++) {
      const commands = planner.planAllBotsTurn(state, twinFjords);
      const result = applyTurnBatch(
        state,
        { turn: state.turn, commands },
        twinFjords,
        { skipInvalidCommands: true }
      );
      for (const event of result.events) {
        if (event.kind === "COMMAND_SKIPPED" && /RECRUIT_REGIMENT|START_CONSTRUCTION/.test(event.message)) {
          rejected.push(event.message);
        }
      }
      state = result.state;
    }
    expect(rejected).toEqual([]);
  });
});

describe("M10 save validation and multiplayer command validation", () => {
  function revealWith(command: unknown): unknown {
    return {
      protocolVersion: 1,
      roomId: "ROOM01",
      type: "TURN_REVEAL",
      turn: 1,
      peerId: "peer-alpha",
      factionId: "clan-bjorn",
      commands: [command],
      nonce: "nonce-0123456789abcdef"
    };
  }

  it("accepts recruitment and track-scoped cancel commands on the wire and rejects malformed ones", () => {
    expect(
      validateWireMessage(
        revealWith({
          type: "RECRUIT_REGIMENT",
          factionId: "clan-bjorn",
          settlementId: "clan-bjorn-hold-1_1",
          regimentType: "SPEARMEN"
        })
      )
    ).not.toBeNull();
    expect(
      validateWireMessage(
        revealWith({
          type: "CANCEL_RECRUITMENT",
          factionId: "clan-bjorn",
          settlementId: "clan-bjorn-hold-1_1",
          regimentType: "HUSKARLS"
        })
      )
    ).not.toBeNull();
    expect(
      validateWireMessage(
        revealWith({
          type: "CANCEL_CONSTRUCTION",
          factionId: "clan-bjorn",
          settlementId: "clan-bjorn-hold-1_1",
          track: "MILITARY"
        })
      )
    ).not.toBeNull();
    expect(
      validateWireMessage(
        revealWith({
          type: "CANCEL_CONSTRUCTION",
          factionId: "clan-bjorn",
          settlementId: "clan-bjorn-hold-1_1",
          track: "NAVAL"
        })
      )
    ).toBeNull();
    expect(
      validateWireMessage(
        revealWith({
          type: "RECRUIT_REGIMENT",
          factionId: "clan-bjorn",
          settlementId: "clan-bjorn-hold-1_1",
          regimentType: "SPEARMEN",
          extra: true
        })
      )
    ).toBeNull();
  });

  it("accepts a mid-recruitment save and rejects tampered recruitment or track state", () => {
    const recruiting = recruit(withTrainingYard(newState()), "SPEARMEN");
    expect(isValidGameState(recruiting)).toBe(true);

    const capital = capitalOf(recruiting);
    const tamperedCost = withSettlement(recruiting, capital.id, {
      recruitments: capital.recruitments.map((r) => ({
        ...r,
        costPaid: { ...r.costPaid, karls: 1 }
      }))
    });
    expect(isValidGameState(tamperedCost)).toBe(false);

    const withoutYard = withSettlement(recruiting, capital.id, { buildings: [] });
    expect(isValidGameState(withoutYard)).toBe(false);

    const militaryInCivil = withSettlement(newState(), capital.id, {
      activeConstruction: {
        action: "BUILD",
        buildingKind: "TRAINING_YARD",
        targetTier: 1,
        turnsRemaining: 3,
        costPaid: BUILDING_SPECS.TRAINING_YARD.tiers[0]!.cost,
        startedTurn: 1
      }
    });
    expect(isValidGameState(militaryInCivil)).toBe(false);
  });

  it("rejects saves whose pending builds on both tracks exceed the settlement slots", () => {
    const initial = newState();
    const capital = capitalOf(initial);
    const maxSlots = computeSettlementCapacity(capital).maxSlots;
    const fillers: BuildingKind[] = ["FARMSTEAD", "LUMBER_CAMP", "IRON_MINE", "RUNESTONE", "TRADING_POST"];
    const pending = (kind: BuildingKind) => ({
      action: "BUILD" as const,
      buildingKind: kind,
      targetTier: 1,
      turnsRemaining: 3,
      costPaid: BUILDING_SPECS[kind].tiers[0]!.cost,
      startedTurn: 1
    });
    const overfull = withSettlement(initial, capital.id, {
      buildings: fillers.slice(0, maxSlots - 1).map((kind) => ({ kind, tier: 1, masteryXp: 0, idleTurns: 0 })),
      activeConstruction: pending("GRANARY"),
      militaryConstruction: pending("TRAINING_YARD")
    });
    expect(isValidGameState(overfull)).toBe(false);
  });
});

