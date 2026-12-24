import { describe, expect, it } from "vitest";
import {
  applyTurnBatch,
  computeStateHash,
  createInitialState,
  DEFAULT_RENOWN_TARGET,
  defaultRenownTarget,
  evaluateVictory,
  HexMap,
  isValidGameState,
  TWIN_FJORDS_MAP,
  VICTORY_TURN_LIMIT,
  type DiplomaticRelation,
  type FactionId,
  type FactionState,
  type FaithPath,
  type GameState,
  type Settlement,
  type VictoryResult,
  type VictoryRules
} from "../index.js";

const twinFjords = HexMap.fromDefinition(TWIN_FJORDS_MAP);
const ALL_ON: VictoryRules = {
  highKing: true,
  faithHegemony: true,
  sagaOfRenown: true,
  renownTarget: DEFAULT_RENOWN_TARGET
};

const base: GameState = createInitialState(
  {
    seed: 79301,
    mapId: "twin-fjords",
    factions: [
      { id: "p1", name: "Clan One", isHuman: true },
      { id: "p2", name: "Clan Two", isHuman: false, botPersonality: "MERCHANT_JARL" },
      { id: "p3", name: "Clan Three", isHuman: false, botPersonality: "STEADFAST_BUILDER" }
    ]
  },
  twinFjords
);

function factionsWith(
  settings: Record<FactionId, { readonly renown?: number; readonly faith?: FaithPath }>
): FactionState[] {
  return base.factions.map((f) => {
    const s = settings[f.id] ?? {};
    return {
      ...f,
      renown: s.renown ?? 0,
      religion: { ...f.religion, faithPath: s.faith ?? "NORSE_TRADITIONAL" }
    };
  });
}

function settlementsOwned(counts: Record<FactionId, number>): Settlement[] {
  const template = base.settlements[0]!;
  const out: Settlement[] = [];
  for (const [factionId, count] of Object.entries(counts)) {
    for (let k = 0; k < count; k++) {
      out.push({
        ...template,
        id: `${factionId}-s${k}`,
        factionId,
        coord: { q: out.length, r: 0 }
      });
    }
  }
  return out;
}

function vassalOf(
  relations: readonly DiplomaticRelation[],
  overlordId: FactionId,
  vassalId: FactionId
): DiplomaticRelation[] {
  return relations.map((r) =>
    (r.factionA === overlordId && r.factionB === vassalId) ||
    (r.factionA === vassalId && r.factionB === overlordId)
      ? { ...r, overlordId, vassalId, status: "NEUTRAL" as const }
      : r
  );
}

function evaluate(
  factions: FactionState[],
  settlements: Settlement[],
  overrides: { turn?: number; rules?: VictoryRules; relations?: readonly DiplomaticRelation[] } = {}
): VictoryResult | null {
  return evaluateVictory({
    turn: overrides.turn ?? 40,
    rules: overrides.rules ?? ALL_ON,
    factions,
    settlements,
    relations: overrides.relations ?? base.diplomaticRelations
  });
}

describe("M11b victory: default renown target", () => {
  it("scales with the number of factions", () => {
    expect([2, 3, 4, 9].map(defaultRenownTarget)).toEqual([2000, 2000, 3000, 3000]);
    expect(DEFAULT_RENOWN_TARGET).toBe(3000);
  });
});

describe("M11b victory: High King", () => {
  it("wins with a strict majority of all settlements", () => {
    const result = evaluate(
      factionsWith({}),
      settlementsOwned({ p1: 3, p2: 2 })
    );
    expect(result).toEqual({ factionId: "p1", path: "HIGH_KING", turn: 40 });
  });

  it("does not win with exactly half of the settlements", () => {
    const result = evaluate(
      factionsWith({ p1: { renown: 0 } }),
      settlementsOwned({ p1: 2, p2: 2 })
    );
    expect(result).toBeNull();
  });

  it("needs all holds when there are only three", () => {
    expect(evaluate(factionsWith({}), settlementsOwned({ p1: 2, p2: 1 }))).toBeNull();
    expect(evaluate(factionsWith({}), settlementsOwned({ p1: 3 }))?.path).toBe("HIGH_KING");
  });

  it("needs a strict majority, not three quarters, with eight holds", () => {
    expect(evaluate(factionsWith({}), settlementsOwned({ p1: 5, p2: 3 }))?.path).toBe("HIGH_KING");
    expect(evaluate(factionsWith({}), settlementsOwned({ p1: 4, p2: 4 }))).toBeNull();
  });

  it("counts settlements held by vassals toward the overlord", () => {
    const settlements = settlementsOwned({ p1: 1, p2: 2, p3: 2 });
    const withoutVassal = evaluate(factionsWith({}), settlements);
    expect(withoutVassal).toBeNull();

    const relations = vassalOf(base.diplomaticRelations, "p1", "p2");
    const withVassal = evaluate(factionsWith({}), settlements, { relations });
    expect(withVassal).toEqual({ factionId: "p1", path: "HIGH_KING", turn: 40 });
  });

  it("does not count vassal settlements while the pair is at war", () => {
    const relations = vassalOf(base.diplomaticRelations, "p1", "p2").map((r) =>
      r.vassalId === "p2" ? { ...r, status: "WAR" as const } : r
    );
    const result = evaluate(factionsWith({}), settlementsOwned({ p1: 1, p2: 2, p3: 2 }), {
      relations
    });
    expect(result).toBeNull();
  });
});

describe("M11b victory: Faith Hegemony", () => {
  it("wins for the leading faction of a faith group with a strict majority", () => {
    const result = evaluate(
      factionsWith({
        p1: { faith: "CHRISTIAN" },
        p2: { faith: "CHRISTIAN" },
        p3: { faith: "NORSE_TRADITIONAL" }
      }),
      settlementsOwned({ p1: 3, p2: 1, p3: 2 })
    );
    expect(result).toEqual({ factionId: "p1", path: "FAITH_HEGEMONY", turn: 40 });
  });

  it("gives the win to the faction with the most settlements of that faith", () => {
    const result = evaluate(
      factionsWith({
        p1: { faith: "CHRISTIAN" },
        p2: { faith: "CHRISTIAN" },
        p3: { faith: "NORSE_TRADITIONAL" }
      }),
      settlementsOwned({ p1: 1, p2: 3, p3: 2 })
    );
    expect(result).toEqual({ factionId: "p2", path: "FAITH_HEGEMONY", turn: 40 });
  });

  it("does not win on a tie for the most settlements of that faith", () => {
    const result = evaluate(
      factionsWith({
        p1: { faith: "CHRISTIAN" },
        p2: { faith: "CHRISTIAN" },
        p3: { faith: "NORSE_TRADITIONAL" }
      }),
      settlementsOwned({ p1: 2, p2: 2, p3: 2 })
    );
    expect(result).toBeNull();
  });

  it("does not let a faith bloc win when its leader holds half or less of the bloc", () => {
    const result = evaluate(
      factionsWith({
        p1: { faith: "CHRISTIAN" },
        p2: { faith: "CHRISTIAN" },
        p3: { faith: "CHRISTIAN" }
      }),
      settlementsOwned({ p1: 3, p2: 2, p3: 1 })
    );
    expect(result).toBeNull();
  });

  it("does not let a two-faith bloc win with two of three holds", () => {
    const result = evaluate(
      factionsWith({ p1: { faith: "CHRISTIAN" }, p2: { faith: "CHRISTIAN" } }),
      settlementsOwned({ p1: 2, p3: 1 }),
      { rules: { ...ALL_ON, highKing: false, sagaOfRenown: false } }
    );
    expect(result).toBeNull();
  });

  it("does not let the Freedom of Faith bloc win by faith dominance", () => {
    const result = evaluate(
      factionsWith({
        p1: { faith: "SYNCRETIC" },
        p2: { faith: "SYNCRETIC" },
        p3: { faith: "NORSE_TRADITIONAL" }
      }),
      settlementsOwned({ p1: 4, p2: 1, p3: 1 }),
      { rules: { ...ALL_ON, highKing: false, sagaOfRenown: false } }
    );
    expect(result).toBeNull();
  });

  it("ignores the traditional Norse path because it is not a chosen faith", () => {
    const result = evaluate(
      factionsWith({ p1: { faith: "NORSE_TRADITIONAL" } }),
      settlementsOwned({ p1: 4, p2: 1, p3: 1 }),
      { rules: { ...ALL_ON, highKing: false, sagaOfRenown: false } }
    );
    expect(result).toBeNull();
  });
});

describe("M11b victory: Saga of Renown", () => {
  it("wins when a faction reaches the renown target", () => {
    const result = evaluate(
      factionsWith({ p1: { renown: DEFAULT_RENOWN_TARGET } }),
      settlementsOwned({ p1: 1, p2: 1, p3: 1 }),
      { turn: 100 }
    );
    expect(result).toEqual({ factionId: "p1", path: "SAGA_OF_RENOWN", turn: 100 });
  });

  it("does not win one renown below the target", () => {
    const result = evaluate(
      factionsWith({ p1: { renown: DEFAULT_RENOWN_TARGET - 1 } }),
      settlementsOwned({ p1: 1, p2: 1, p3: 1 }),
      { turn: 100 }
    );
    expect(result).toBeNull();
  });

  it("uses the configured renown target", () => {
    const result = evaluate(
      factionsWith({ p2: { renown: 750 } }),
      settlementsOwned({ p1: 1, p2: 1, p3: 1 }),
      { turn: 100, rules: { ...ALL_ON, renownTarget: 750 } }
    );
    expect(result).toEqual({ factionId: "p2", path: "SAGA_OF_RENOWN", turn: 100 });
  });

  it("gives the highest renown faction the win at turn 480 without reaching the target", () => {
    const factions = factionsWith({ p1: { renown: 100 }, p2: { renown: 250 }, p3: { renown: 250 } });
    const settlements = settlementsOwned({ p1: 1, p2: 1, p3: 1 });
    expect(evaluate(factions, settlements, { turn: VICTORY_TURN_LIMIT - 1 })).toBeNull();
    expect(evaluate(factions, settlements, { turn: VICTORY_TURN_LIMIT })).toEqual({
      factionId: "p2",
      path: "SAGA_OF_RENOWN",
      turn: VICTORY_TURN_LIMIT
    });
  });

  it("excludes factions without settlements from the target and the turn 480 win", () => {
    const settlements = settlementsOwned({ p1: 1, p3: 1 });
    const atTarget = factionsWith({ p2: { renown: DEFAULT_RENOWN_TARGET }, p3: { renown: 40 } });
    expect(evaluate(atTarget, settlements, { turn: 100 })).toBeNull();
    expect(evaluate(atTarget, settlements, { turn: VICTORY_TURN_LIMIT })).toEqual({
      factionId: "p3",
      path: "SAGA_OF_RENOWN",
      turn: VICTORY_TURN_LIMIT
    });
  });
});

describe("M11b victory: priority and disabled paths", () => {
  it("prefers High King over Faith Hegemony and Saga of Renown", () => {
    const result = evaluate(
      factionsWith({
        p1: { faith: "CHRISTIAN", renown: DEFAULT_RENOWN_TARGET },
        p2: { faith: "SYNCRETIC" },
        p3: { faith: "NORSE_TRADITIONAL" }
      }),
      settlementsOwned({ p1: 3, p2: 1, p3: 1 })
    );
    expect(result).toEqual({ factionId: "p1", path: "HIGH_KING", turn: 40 });
  });

  it("prefers Faith Hegemony over Saga of Renown", () => {
    const result = evaluate(
      factionsWith({
        p1: { faith: "CHRISTIAN" },
        p2: { faith: "CHRISTIAN" },
        p3: { faith: "NORSE_TRADITIONAL", renown: DEFAULT_RENOWN_TARGET }
      }),
      settlementsOwned({ p1: 3, p2: 1, p3: 3 })
    );
    expect(result).toEqual({ factionId: "p1", path: "FAITH_HEGEMONY", turn: 40 });
  });

  it("does not trigger a disabled High King or Faith Hegemony", () => {
    const factions = factionsWith({ p1: { faith: "CHRISTIAN" } });
    const settlements = settlementsOwned({ p1: 4, p2: 1 });
    expect(
      evaluate(factions, settlements, { rules: { ...ALL_ON, highKing: false, faithHegemony: false } })
    ).toBeNull();
  });

  it("does not trigger a disabled Saga of Renown at the target or at turn 480", () => {
    const factions = factionsWith({ p1: { renown: DEFAULT_RENOWN_TARGET } });
    const settlements = settlementsOwned({ p1: 1, p2: 1, p3: 1 });
    const rules = { ...ALL_ON, sagaOfRenown: false };
    expect(evaluate(factions, settlements, { rules })).toBeNull();
    expect(evaluate(factions, settlements, { rules, turn: VICTORY_TURN_LIMIT })).toBeNull();
  });
});

describe("M11b victory: end of turn in applyTurnBatch", () => {
  it("sets the victory and emits VICTORY_ACHIEVED on the turn that qualifies", () => {
    const state: GameState = { ...base, victoryRules: { ...ALL_ON, renownTarget: 5 } };
    const result = applyTurnBatch(
      state,
      {
        turn: state.turn,
        commands: [{ type: "RECORD_DEED", factionId: "p1", renownDelta: 5 }]
      },
      twinFjords
    );
    expect(result.state.victory).toEqual({ factionId: "p1", path: "SAGA_OF_RENOWN", turn: 1 });
    expect(result.events.filter((e) => e.kind === "VICTORY_ACHIEVED")).toHaveLength(1);
  });

  it("never overwrites a recorded victory", () => {
    const recorded: VictoryResult = { factionId: "p2", path: "HIGH_KING", turn: 7 };
    const state: GameState = {
      ...base,
      turn: 8,
      victory: recorded,
      victoryRules: { ...ALL_ON, renownTarget: 5 }
    };
    const result = applyTurnBatch(
      state,
      {
        turn: state.turn,
        commands: [{ type: "RECORD_DEED", factionId: "p1", renownDelta: 5 }]
      },
      twinFjords
    );
    expect(result.state.victory).toEqual(recorded);
    expect(result.events.some((e) => e.kind === "VICTORY_ACHIEVED")).toBe(false);
  });

  it("applies the turn 480 fallback at the end of turn 480", () => {
    const state: GameState = {
      ...base,
      turn: VICTORY_TURN_LIMIT,
      factions: factionsWith({ p2: { renown: 60 }, p1: { renown: 10 } })
    };
    const result = applyTurnBatch(state, { turn: state.turn, commands: [] }, twinFjords);
    expect(result.state.victory).toEqual({
      factionId: "p2",
      path: "SAGA_OF_RENOWN",
      turn: VICTORY_TURN_LIMIT
    });
  });
});

describe("M11b victory: state, hash and creation", () => {
  it("defaults all paths on with the default renown target and no victory", () => {
    expect(base.victoryRules).toEqual({ ...ALL_ON, renownTarget: defaultRenownTarget(3) });
    expect(base.victory).toBeNull();
  });

  it("applies a configured renown target and path toggles at creation", () => {
    const state = createInitialState(
      {
        seed: 79301,
        mapId: "twin-fjords",
        factions: [{ id: "p1", name: "Clan One", isHuman: true }],
        victory: { sagaOfRenown: false, renownTarget: 1200 }
      },
      twinFjords
    );
    expect(state.victoryRules).toEqual({
      highKing: true,
      faithHegemony: true,
      sagaOfRenown: false,
      renownTarget: 1200
    });
  });

  it("rejects creation with every path disabled", () => {
    expect(() =>
      createInitialState(
        {
          seed: 79301,
          mapId: "twin-fjords",
          factions: [{ id: "p1", name: "Clan One", isHuman: true }],
          victory: { highKing: false, faithHegemony: false, sagaOfRenown: false }
        },
        twinFjords
      )
    ).toThrow(/at least one victory path/i);
  });

  it("rejects a renown target that is not a positive integer", () => {
    for (const renownTarget of [0, -5, 1.5]) {
      expect(() =>
        createInitialState(
          {
            seed: 79301,
            mapId: "twin-fjords",
            factions: [{ id: "p1", name: "Clan One", isHuman: true }],
            victory: { renownTarget }
          },
          twinFjords
        )
      ).toThrow(/renownTarget/);
    }
  });

  it("includes the victory result in the state hash", () => {
    const withVictory: GameState = {
      ...base,
      victory: { factionId: "p1", path: "SAGA_OF_RENOWN", turn: 1 }
    };
    expect(computeStateHash(withVictory)).not.toBe(computeStateHash(base));
  });

  it("accepts a valid victory in save validation", () => {
    expect(isValidGameState(base)).toBe(true);
    expect(
      isValidGameState({ ...base, victory: { factionId: "p1", path: "SAGA_OF_RENOWN", turn: 1 } })
    ).toBe(true);
  });

  it("rejects an invalid victory in save validation", () => {
    const valid = { factionId: "p1", path: "SAGA_OF_RENOWN", turn: 1 } as const;
    const invalid: GameState[] = [
      { ...base, victory: { ...valid, factionId: "ghost" } as unknown as VictoryResult },
      { ...base, victory: { ...valid, path: "UNKNOWN" } as unknown as VictoryResult },
      { ...base, victory: { ...valid, turn: 2 } },
      { ...base, victory: { ...valid, path: "HIGH_KING" } as VictoryResult, victoryRules: { ...ALL_ON, highKing: false } },
      { ...base, victoryRules: { ...ALL_ON, highKing: false, faithHegemony: false, sagaOfRenown: false } },
      { ...base, victoryRules: { ...ALL_ON, renownTarget: 0 } }
    ];
    for (const state of invalid) {
      expect(isValidGameState(state)).toBe(false);
    }
  });
});
