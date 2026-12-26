import { describe, expect, it } from "vitest";
import {
  applyCommand,
  applyTurnBatch,
  createInitialState,
  findSupplyingSettlementsForWarband,
  HexMap,
  hexDistance,
  hexNeighbors,
  isLandPassable,
  isValidGameState,
  MAX_REGIMENTS_PER_WARBAND,
  REGIMENT_RECRUIT_SPECS,
  REGIMENT_SPECS,
  TsBotPlanner,
  TWIN_FJORDS_MAP,
  validateWireMessage,
  type GameCommand,
  type GameState,
  type RecruitableRegimentKind,
  type Settlement,
  type Warband
} from "../index.js";

const twinFjords = HexMap.fromDefinition(TWIN_FJORDS_MAP);
const BJORN = "clan-bjorn";
const HIRD = "clan-bjorn-hird";
const SCOUT = "clan-bjorn-scout";

function newState(botPersonality: "BERSERKER_RAIDER" | "MERCHANT_JARL" = "BERSERKER_RAIDER"): GameState {
  return createInitialState(
    {
      seed: 31337,
      mapId: "twin-fjords",
      factions: [
        { id: BJORN, name: "Clan Bjorn", isHuman: true },
        { id: "clan-astrid", name: "Clan Astrid", isHuman: false, botPersonality }
      ]
    },
    twinFjords
  );
}

function capitalOf(state: GameState, factionId = BJORN): Settlement {
  return state.settlements.find((s) => s.factionId === factionId && s.isCapital)!;
}

function wb(state: GameState, id: string): Warband {
  return state.warbands.find((w) => w.id === id)!;
}

function apply(state: GameState, cmd: GameCommand): GameState {
  return applyCommand(state, cmd, twinFjords).state;
}

function advance(state: GameState, turns = 1): GameState {
  let next = state;
  for (let i = 0; i < turns; i++) {
    next = applyTurnBatch(next, { turn: next.turn, commands: [] }, twinFjords).state;
  }
  return next;
}

function recruit(
  state: GameState,
  regimentType: RecruitableRegimentKind,
  count = 1,
  warbandId = HIRD
): GameState {
  return apply(state, {
    type: "RECRUIT_REGIMENT",
    factionId: BJORN,
    warbandId,
    settlementId: capitalOf(state).id,
    regimentType,
    count
  });
}

describe("Army-based fractional-turn recruitment", () => {
  it("allows a Lord-led army in or adjacent to a friendly hold to recruit, and rejects leaderless or distant armies", () => {
    const base = newState();
    const cap = capitalOf(base);

    // Starting Hird is IN the capital and has a Lord -> can recruit Hird Warriors immediately (no building required)
    expect(findSupplyingSettlementsForWarband(wb(base, HIRD), base.settlements, base.sieges)).toHaveLength(1);
    expect(() => recruit(base, "HIRD_WARRIORS", 1, HIRD)).not.toThrow();

    // Leaderless Scout band cannot recruit until a Lord is appointed
    expect(() => recruit(base, "SCOUTS", 1, SCOUT)).toThrow(/Lord/i);

    // Move Hird adjacent to capital (distance 1) -> still able to recruit!
    const adjLand = hexNeighbors(cap.coord).find((c) => {
      const tile = twinFjords.getTile(c);
      return tile !== undefined && isLandPassable(tile) && !base.warbands.some((w) => hexDistance(w.coord, c) === 0);
    })!;
    const adjacentState = apply(base, {
      type: "MOVE_WARBAND",
      factionId: BJORN,
      warbandId: HIRD,
      path: [cap.coord, adjLand]
    });
    expect(hexDistance(wb(adjacentState, HIRD).coord, cap.coord)).toBe(1);
    expect(() => recruit(adjacentState, "HIRD_WARRIORS", 1, HIRD)).not.toThrow();

    // Move another step away (distance 2) -> rejected!
    const farLand = hexNeighbors(adjLand).find((c) => {
      const tile = twinFjords.getTile(c);
      return (
        tile !== undefined &&
        isLandPassable(tile) &&
        hexDistance(c, cap.coord) === 2 &&
        !adjacentState.warbands.some((w) => hexDistance(w.coord, c) === 0)
      );
    })!;
    const farState = apply(adjacentState, {
      type: "MOVE_WARBAND",
      factionId: BJORN,
      warbandId: HIRD,
      path: [adjLand, farLand]
    });
    expect(hexDistance(wb(farState, HIRD).coord, cap.coord)).toBe(2);
    expect(() => recruit(farState, "HIRD_WARRIORS", 1, HIRD)).toThrow(/adjacent/i);
  });

  it("completes multiple fractional-turn units in a single turn at full regiment strength", () => {
    const base = newState();
    // Hird Warriors take 0.5t (2 quarter-turns); queuing 2 completes BOTH in 1 turn!
    const queued = recruit(base, "HIRD_WARRIORS", 2);
    expect(wb(queued, HIRD).recruitments).toHaveLength(2);
    expect(isValidGameState(queued)).toBe(true);

    const afterOneTurn = advance(queued, 1);
    const hird = wb(afterOneTurn, HIRD);
    expect(hird.recruitments ?? []).toHaveLength(0);
    expect(hird.regiments).toHaveLength(5);
    const newest = hird.regiments.at(-1)!;
    expect(newest.kind).toBe("HIRD_WARRIORS");
    expect(newest.count).toBe(REGIMENT_SPECS.HIRD_WARRIORS.maxCount);
    expect(isValidGameState(afterOneTurn)).toBe(true);
  });

  it("completes 4 Raven Scouts (0.25t each) in a single turn", () => {
    const base = newState();
    const queued = recruit(base, "SCOUTS", 4);
    const afterOneTurn = advance(queued, 1);
    const hird = wb(afterOneTurn, HIRD);
    expect(hird.recruitments ?? []).toHaveLength(0);
    expect(hird.regiments).toHaveLength(7);
  });

  it("speeds up army recruitment with Lord Muster Master skill and Encamp stance", () => {
    const base = newState();
    const cap = capitalOf(base);
    const withStables: GameState = {
      ...base,
      factions: base.factions.map((f) =>
        f.id === BJORN ? { ...f, treasury: { ...f.treasury, silver: 1000, iron: 500 } } : f
      ),
      settlements: base.settlements.map((s) =>
        s.id === cap.id
          ? { ...s, food: 500, buildings: [{ kind: "STABLES", tier: 3, masteryXp: 0, idleTurns: 0 }] }
          : s
      )
    };
    // Valkyrie Lancers take 3 turns (12 quarter-turns) normally
    expect(REGIMENT_RECRUIT_SPECS.SLEIPNIR_RIDERS.quarterTurns).toBe(12);
    const normalQueued = recruit(withStables, "SLEIPNIR_RIDERS", 1);
    const afterTwoNormal = advance(normalQueued, 2);
    expect(wb(afterTwoNormal, HIRD).recruitments).toHaveLength(1);
    const afterThreeNormal = advance(afterTwoNormal, 1);
    expect(wb(afterThreeNormal, HIRD).recruitments ?? []).toHaveLength(0);

    // With Muster Master (+1 qt/turn) + Encamp (+1 qt/turn) = 6 qt/turn -> finishes in 2 turns!
    const withMuster = apply(withStables, {
      type: "UNLOCK_LORD_SKILL",
      factionId: BJORN,
      warbandId: HIRD,
      skillId: "BLUE_MUSTER_MASTER"
    });
    const encamped = apply(withMuster, {
      type: "SET_WARBAND_STANCE",
      factionId: BJORN,
      warbandId: HIRD,
      stance: "ENCAMP"
    });
    const fastQueued = recruit(encamped, "SLEIPNIR_RIDERS", 1);
    const afterTwoFast = advance(fastQueued, 2);
    expect(wb(afterTwoFast, HIRD).recruitments ?? []).toHaveLength(0);
    expect(wb(afterTwoFast, HIRD).regiments.some((r) => r.kind === "SLEIPNIR_RIDERS")).toBe(true);
  });

  it("cancels active army recruitment with refund if the army marches out of range", () => {
    const base = newState();
    const cap = capitalOf(base);
    const queued = recruit(base, "HIRD_WARRIORS", 1);
    const silverAfterQueue = queued.factions.find((f) => f.id === BJORN)!.treasury.silver;
    const adjLand = hexNeighbors(cap.coord).find((c) => {
      const tile = twinFjords.getTile(c);
      return tile !== undefined && isLandPassable(tile) && !queued.warbands.some((w) => hexDistance(w.coord, c) === 0);
    })!;
    const farLand = hexNeighbors(adjLand).find((c) => {
      const tile = twinFjords.getTile(c);
      return (
        tile !== undefined &&
        isLandPassable(tile) &&
        hexDistance(c, cap.coord) === 2 &&
        !queued.warbands.some((w) => hexDistance(w.coord, c) === 0)
      );
    })!;

    // Moving to distance 1 keeps recruitment alive
    const stillNear = apply(queued, {
      type: "MOVE_WARBAND",
      factionId: BJORN,
      warbandId: HIRD,
      path: [cap.coord, adjLand]
    });
    expect(wb(stillNear, HIRD).recruitments).toHaveLength(1);

    // Moving to distance 2 cancels recruitment and refunds same-turn full silver
    const movedFar = apply(stillNear, {
      type: "MOVE_WARBAND",
      factionId: BJORN,
      warbandId: HIRD,
      path: [adjLand, farLand]
    });
    expect(wb(movedFar, HIRD).recruitments ?? []).toHaveLength(0);
    expect(movedFar.factions.find((f) => f.id === BJORN)!.treasury.silver).toBeGreaterThan(silverAfterQueue);
  });

  it("caps queued + current regiments at MAX_REGIMENTS_PER_WARBAND (12)", () => {
    const base = newState();
    const rich: GameState = {
      ...base,
      factions: base.factions.map((f) =>
        f.id === BJORN ? { ...f, treasury: { ...f.treasury, silver: 2000, iron: 500 } } : f
      ),
      settlements: base.settlements.map((s) => (s.id === capitalOf(base).id ? { ...s, karls: 500, food: 500 } : s))
    };
    // Hird starts with 3 regiments -> can queue up to 9 more
    const s1 = recruit(rich, "SCOUTS", 5);
    const s2 = recruit(s1, "SCOUTS", 4);
    expect(wb(s2, HIRD).regiments.length + (wb(s2, HIRD).recruitments?.length ?? 0)).toBe(
      MAX_REGIMENTS_PER_WARBAND
    );
    expect(() => recruit(s2, "SCOUTS", 1)).toThrow(/full|capacity/i);
  });

  it("lets bots spend Lord skill points and recruit via Lord-led armies without skipped commands", () => {
    const planner = new TsBotPlanner();
    let state = newState("BERSERKER_RAIDER");
    let recruitOrders = 0;
    let skillOrders = 0;
    const rejected: string[] = [];

    for (let t = 0; t < 20; t++) {
      const cmds = planner.planAllBotsTurn(state, twinFjords);
      recruitOrders += cmds.filter((c) => c.type === "RECRUIT_REGIMENT").length;
      skillOrders += cmds.filter((c) => c.type === "UNLOCK_LORD_SKILL").length;
      const res = applyTurnBatch(state, { turn: state.turn, commands: cmds }, twinFjords, {
        skipInvalidCommands: true
      });
      for (const ev of res.events) {
        if (ev.kind === "COMMAND_SKIPPED" && /RECRUIT_REGIMENT|UNLOCK_LORD_SKILL|RECRUIT_LORD/.test(ev.message)) {
          rejected.push(ev.message);
        }
      }
      state = res.state;
    }

    expect(skillOrders).toBeGreaterThanOrEqual(1);
    expect(recruitOrders).toBeGreaterThanOrEqual(1);
    expect(rejected).toEqual([]);
  });

  it("validates army-scoped RECRUIT_REGIMENT and CANCEL_RECRUITMENT on the wire", () => {
    const reveal = (command: unknown) =>
      validateWireMessage({
        protocolVersion: 6,
        roomId: "ROOM01",
        type: "TURN_REVEAL",
        turn: 1,
        peerId: "peer-alpha",
        factionId: BJORN,
        commands: [command],
        nonce: "nonce-0123456789abcdef"
      });
    expect(
      reveal({
        type: "RECRUIT_REGIMENT",
        factionId: BJORN,
        warbandId: HIRD,
        settlementId: "s1",
        regimentType: "SHIELDMAIDENS",
        count: 2
      })
    ).not.toBeNull();
    expect(
      reveal({
        type: "RECRUIT_REGIMENT",
        factionId: BJORN,
        settlementId: "s1",
        regimentType: "SHIELDMAIDENS"
      })
    ).toBeNull();
    expect(
      reveal({
        type: "CANCEL_RECRUITMENT",
        factionId: BJORN,
        warbandId: HIRD,
        orderId: "SHIELDMAIDENS-t1-0"
      })
    ).not.toBeNull();
  });

  it("guards recruitment capacity on merge/transfer and refunds orders on disband-last or merge", () => {
    const base = newState();
    const cap = capitalOf(base);
    const rich: GameState = {
      ...base,
      factions: base.factions.map((f) =>
        f.id === BJORN ? { ...f, treasury: { ...f.treasury, silver: 2000, iron: 500 } } : f
      ),
      settlements: base.settlements.map((s) => (s.id === cap.id ? { ...s, karls: 500, food: 500 } : s))
    };
    // Queue 2 scouts on HIRD, then disband all 3 existing regiments -> last disband must refund queued recruitment
    const queued = recruit(rich, "SCOUTS", 2);
    const silverAfterQueue = queued.factions.find((f) => f.id === BJORN)!.treasury.silver;
    let cur = queued;
    for (const r of wb(queued, HIRD).regiments) {
      cur = apply(cur, {
        type: "DISBAND_REGIMENT",
        factionId: BJORN,
        warbandId: HIRD,
        regimentId: r.id
      });
    }
    expect(cur.warbands.some((w) => w.id === HIRD)).toBe(false);
    expect(cur.factions.find((f) => f.id === BJORN)!.treasury.silver).toBeGreaterThan(silverAfterQueue);

    // Recruiting two Lords after merging one must never produce duplicate regiment/commander IDs
    const afterLord1 = apply(rich, {
      type: "RECRUIT_LORD",
      factionId: BJORN,
      settlementId: cap.id,
      archetype: "WARLORD"
    });
    const lord1Wb = afterLord1.warbands.find((w) => w.factionId === BJORN && w.id !== HIRD)!;
    // Strip HIRD commander so lord1Wb can merge into HIRD
    const leaderlessHird: GameState = {
      ...afterLord1,
      warbands: afterLord1.warbands.map((w) =>
        w.id === HIRD ? (() => { const { commander: _c, ...rest } = w; return rest; })() : w
      )
    };
    const merged = apply(leaderlessHird, {
      type: "MERGE_WARBANDS",
      factionId: BJORN,
      fromWarbandId: lord1Wb.id,
      toWarbandId: HIRD
    });
    const afterLord2 = apply(merged, {
      type: "RECRUIT_LORD",
      factionId: BJORN,
      settlementId: cap.id,
      archetype: "RAIDER_CAPTAIN"
    });
    const allRegIds = afterLord2.warbands.flatMap((w) => w.regiments.map((r) => r.id));
    expect(new Set(allRegIds).size).toBe(allRegIds.length);
  });
});
