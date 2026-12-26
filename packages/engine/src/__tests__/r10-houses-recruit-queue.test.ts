import { describe, expect, it } from "vitest";
import {
  applyCommand,
  applyTurnBatch,
  BUILDING_SPECS,
  computeSettlementYield,
  computeSiegeFoodDrain,
  computeStateHash,
  computeThrallCap,
  createInitialState,
  HexMap,
  isScoutWarband,
  isValidGameState,
  REGIMENT_RECRUIT_SPECS,
  TsBotPlanner,
  TWIN_FJORDS_MAP,
  validateWireMessage,
  type GameState,
  type RecruitableRegimentKind,
  type Settlement
} from "../index.js";

const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);

function newState(): GameState {
  return createInitialState(
    {
      seed: 79301,
      mapId: "twin-fjords",
      factions: [
        { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
        { id: "clan-astrid", name: "Clan Astrid", isHuman: false, botPersonality: "BERSERKER_RAIDER" }
      ]
    },
    map
  );
}

const capitalOf = (state: GameState, factionId = "clan-bjorn"): Settlement =>
  state.settlements.find((s) => s.factionId === factionId && s.isCapital)!;

function patch(state: GameState, change: Partial<Settlement>): GameState {
  const id = capitalOf(state).id;
  return { ...state, settlements: state.settlements.map((s) => (s.id === id ? { ...s, ...change } : s)) };
}

const withBuildings = (state: GameState, ...kinds: ("HOUSES" | "TRAINING_YARD")[]): GameState =>
  patch(state, {
    buildings: kinds.sort().map((kind) => ({ kind, tier: 1, masteryXp: 0, idleTurns: 0 }))
  });

const silverOf = (state: GameState): number => state.factions.find((f) => f.id === "clan-bjorn")!.treasury.silver;

const rich = (state: GameState): GameState => ({
  ...state,
  factions: state.factions.map((f) => ({
    ...f,
    treasury: { timber: 999, iron: 999, stone: 999, silver: 999 }
  }))
});

function advance(state: GameState, count: number): GameState {
  let next = state;
  for (let i = 0; i < count; i++) {
    next = applyTurnBatch(next, { turn: next.turn, commands: [] }, map).state;
  }
  return next;
}

function recruit(state: GameState, regimentType: RecruitableRegimentKind, count?: number): GameState {
  return applyCommand(
    state,
    {
      type: "RECRUIT_REGIMENT",
      factionId: "clan-bjorn",
      warbandId: "clan-bjorn-hird",
      settlementId: capitalOf(state).id,
      regimentType,
      ...(count === undefined ? {} : { count })
    },
    map
  ).state;
}

function cancel(state: GameState, orderId: string): GameState {
  return applyCommand(
    state,
    { type: "CANCEL_RECRUITMENT", factionId: "clan-bjorn", warbandId: "clan-bjorn-hird", orderId },
    map
  ).state;
}

const hirdOf = (state: GameState) => state.warbands.find((w) => w.id === "clan-bjorn-hird")!;

function patchHird(state: GameState, change: Partial<GameState["warbands"][number]>): GameState {
  return {
    ...state,
    warbands: state.warbands.map((w) => (w.id === "clan-bjorn-hird" ? { ...w, ...change } : w))
  };
}

const regimentsOfKind = (state: GameState, kind: string): number =>
  state.warbands
    .filter((w) => w.factionId === "clan-bjorn")
    .flatMap((w) => w.regiments)
    .filter((r) => r.kind === kind).length;

describe("thrall houses", () => {
  it("grows thralls up to the housing cap and no further", () => {
    const state = withBuildings(newState(), "HOUSES");
    const start = capitalOf(state).thralls;
    expect(capitalOf(advance(state, 3)).thralls).toBe(start + BUILDING_SPECS.HOUSES.tiers[0]!.thrallGrowth!);
    const cap = computeThrallCap(capitalOf(state));
    expect(capitalOf(advance(state, 24)).thralls).toBe(cap);
  });

  it("does not grow thralls without houses", () => {
    const state = newState();
    expect(capitalOf(advance(state, 3)).thralls).toBe(capitalOf(state).thralls);
  });

  it("keeps thralls above the cap that were captured, without growing them", () => {
    const state = patch(withBuildings(newState(), "HOUSES"), { thralls: 60 });
    expect(capitalOf(advance(state, 3)).thralls).toBe(60);
  });

  it("makes more thralls eat more food and produce more crop and timber", () => {
    const base = capitalOf(newState());
    const few = computeSettlementYield({ ...base, thralls: 20 }, "Spring");
    const many = computeSettlementYield({ ...base, thralls: 40 }, "Spring");
    expect(many.foodConsumed - few.foodConsumed).toBe(2);
    expect(many.foodProduced).toBeGreaterThan(few.foodProduced);
    expect(many.timber).toBeGreaterThan(few.timber);
    expect(many.netFood).toBeGreaterThan(few.netFood);
  });

  it("charges besieged thralls the same 1 food per 10 as the yield", () => {
    const base = { ...capitalOf(newState()), hasHarbor: false };
    const drain = (thralls: number) => computeSiegeFoodDrain({ ...base, thralls }, "FULL", false, "Summer");
    expect(drain(40) - drain(20)).toBe(2);
  });

  it("lets a bot build houses", () => {
    const planner = new TsBotPlanner();
    let state = newState();
    for (let i = 0; i < 24; i++) {
      const commands = planner.planFactionTurn(state, map, "clan-astrid");
      state = applyTurnBatch(state, { turn: state.turn, commands }, map).state;
    }
    expect(capitalOf(state, "clan-astrid").buildings.map((b) => b.kind)).toContain("HOUSES");
  });
});

describe("recruit queue", () => {
  it("trains a scout in a quarter turn without any military building and joins the recruiting army", () => {
    const state = advance(recruit(rich(newState()), "SCOUTS"), 1);
    expect(hirdOf(state).recruitments ?? []).toEqual([]);
    const fresh = hirdOf(state).regiments.find((r) => r.id.startsWith("rec-"))!;
    expect(fresh.kind).toBe("SCOUTS");
  });

  it("queues a batch and finishes four quarter-turn scouts in a single turn", () => {
    let state = recruit(rich(newState()), "SCOUTS", 5);
    const before = regimentsOfKind(state, "SCOUTS");
    expect(hirdOf(state).recruitments).toHaveLength(5);
    state = advance(state, 1);
    expect(regimentsOfKind(state, "SCOUTS")).toBe(before + 4);
    expect(hirdOf(state).recruitments).toHaveLength(1);
    state = advance(state, 1);
    expect(regimentsOfKind(state, "SCOUTS")).toBe(before + 5);
  });

  it("carries leftover progress into the next queued unit", () => {
    // Shieldmaidens take 4 qt (1 turn), Axemen take 5 qt (1.25 turns). Two Shieldmaidens or two Axemen show carryover!
    let state = recruit(
      withBuildings(rich(patch(newState(), { food: 200 })), "TRAINING_YARD"),
      "SHIELDMAIDENS",
      2
    );
    const { quarterTurns } = REGIMENT_RECRUIT_SPECS.SHIELDMAIDENS;
    expect(quarterTurns).toBe(4);
    state = patchHird(state, {
      recruitments: hirdOf(state).recruitments!.map((r, i) => (i === 0 ? { ...r, quarterTurnsLeft: 2 } : r))
    });
    state = advance(state, 1);
    // 4 qt budget finishes order 0 (2 qt left) and spends 2 qt on order 1 (4 -> 2 qt left)
    expect(hirdOf(state).recruitments!.map((r) => r.quarterTurnsLeft)).toEqual([2]);
  });

  it("charges each queued unit up front and rejects a batch it cannot pay in full", () => {
    const yard = withBuildings(newState(), "TRAINING_YARD");
    const spec = REGIMENT_RECRUIT_SPECS.SPEARMEN;
    const queued = recruit(yard, "SPEARMEN", 2);
    expect(capitalOf(queued).karls).toBe(capitalOf(yard).karls - 2 * spec.karls);
    expect(() => recruit(yard, "SHIELDMAIDENS", 5)).toThrow(/Insufficient/);
  });

  it("refunds in full only in the order turn and by half after that, queued or started", () => {
    const yard = withBuildings(rich(patch(newState(), { food: 300 })), "TRAINING_YARD");
    // Upgrade Training Yard to tier 2 so we can queue Huskarls (10 qt = 2.5 turns)
    const meadHall = patch(yard, {
      buildings: [{ kind: "TRAINING_YARD", tier: 2, masteryXp: 0, idleTurns: 0 }]
    });
    const spec = REGIMENT_RECRUIT_SPECS.HUSKARLS;
    const ordered = recruit(meadHall, "HUSKARLS", 2);
    expect(silverOf(cancel(ordered, hirdOf(ordered).recruitments![1]!.id))).toBe(silverOf(ordered) + spec.silver);
    const later = advance(ordered, 1);
    const [started, waiting] = hirdOf(later).recruitments!;
    const silver = silverOf(later);
    expect(silverOf(cancel(later, waiting!.id))).toBe(silver + Math.floor(spec.silver / 2));
    expect(silverOf(cancel(later, started!.id))).toBe(silver + Math.floor(spec.silver / 2));
  });

  it("rejects bad batch sizes, a full army and unknown orders", () => {
    const state = rich(patch(newState(), { karls: 500, food: 500 }));
    for (const count of [0, 6, 1.5, -1]) {
      expect(() => recruit(state, "SCOUTS", count)).toThrow();
    }
    // Hird starts with 3 regiments -> 9 free slots up to MAX_REGIMENTS_PER_WARBAND (12)
    const full = recruit(recruit(state, "SCOUTS", 5), "SCOUTS", 4);
    expect(() => recruit(full, "SCOUTS")).toThrow(/capacity/);
    expect(new Set(hirdOf(full).recruitments!.map((r) => r.id)).size).toBe(9);
    expect(() => cancel(full, "nope")).toThrow();
  });

  it("round-trips a queue through save validation with a stable hash", () => {
    const state = advance(recruit(rich(patch(newState(), { food: 200 })), "SCOUTS", 5), 1);
    const copy = JSON.parse(JSON.stringify(state)) as GameState;
    expect(isValidGameState(copy)).toBe(true);
    expect(computeStateHash(copy)).toBe(computeStateHash(state));
    const order = hirdOf(state).recruitments![0]!;
    const tamper = (recruitments: unknown) =>
      isValidGameState(patchHird(state, { recruitments: recruitments as NonNullable<GameState["warbands"][number]["recruitments"]> }));
    expect(tamper([{ ...order, quarterTurnsLeft: 0 }])).toBe(false);
    expect(tamper([{ ...order, quarterTurnsLeft: 0.5 }])).toBe(false);
    expect(tamper([order, order])).toBe(false);
    expect(tamper([{ ...order, startedTurn: state.turn }])).toBe(true);
    expect(tamper([{ ...order, startedTurn: state.turn + 1 }])).toBe(false);
  });

  it("rejects a saved order that progressed in the turn it started", () => {
    const meadHall = patch(rich(patch(newState(), { food: 300 })), {
      buildings: [{ kind: "TRAINING_YARD", tier: 2, masteryXp: 0, idleTurns: 0 }]
    });
    const state = advance(recruit(meadHall, "HUSKARLS"), 1);
    const order = hirdOf(state).recruitments![0]!;
    expect(order.quarterTurnsLeft).toBeLessThan(REGIMENT_RECRUIT_SPECS.HUSKARLS.quarterTurns);
    const tamper = (startedTurn: number) =>
      isValidGameState(patchHird(state, { recruitments: [{ ...order, startedTurn }] }));
    expect(tamper(state.turn - 1)).toBe(true);
    expect(tamper(state.turn)).toBe(false);
    expect(tamper(state.turn + 1)).toBe(false);
  });

  it("validates batch and cancel commands on the wire", () => {
    const wire = (command: Record<string, unknown>) =>
      validateWireMessage({
        protocolVersion: 6,
        roomId: "ROOM01",
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-alpha",
        factionId: "clan-bjorn",
        commands: [{ factionId: "clan-bjorn", warbandId: "clan-bjorn-hird", ...command }],
        nonce: "nonce-0123456789abcdef"
      });
    expect(wire({ type: "RECRUIT_REGIMENT", settlementId: "hold-1", regimentType: "SCOUTS", count: 3 })).not.toBeNull();
    expect(wire({ type: "RECRUIT_REGIMENT", settlementId: "hold-1", regimentType: "SCOUTS", count: 6 })).toBeNull();
    expect(wire({ type: "RECRUIT_REGIMENT", settlementId: "hold-1", regimentType: "SCOUTS", count: 1.5 })).toBeNull();
    expect(wire({ type: "CANCEL_RECRUITMENT", orderId: "SCOUTS-t1-0" })).not.toBeNull();
    expect(wire({ type: "CANCEL_RECRUITMENT", regimentType: "SCOUTS" })).toBeNull();
  });

  it("lets a bot queue a scout", () => {
    const planner = new TsBotPlanner();
    const state = newState();
    const noScouts = {
      ...state,
      warbands: state.warbands.filter((w) => !(w.factionId === "clan-astrid" && isScoutWarband(w)))
    };
    const commands = planner.planFactionTurn(noScouts, map, "clan-astrid");
    expect(commands).toContainEqual(
      expect.objectContaining({ type: "RECRUIT_REGIMENT", regimentType: "SCOUTS" })
    );
  });
});
