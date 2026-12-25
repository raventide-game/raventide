import { describe, expect, it } from "vitest";
import {
  applyTurnBatch,
  autoResolveLandBattle,
  buildSiegeAssaultInput,
  buildSiegeSallyOutInput,
  buildWarbandBattleInput,
  computeBattleStrengths,
  computeStateHash,
  createInitialState,
  declareWar,
  HexMap,
  hexNeighbors,
  isLandPassable,
  proposeTreaty,
  TsBotPlanner,
  TWIN_FJORDS_MAP,
  type BotPersonality,
  type GameCommand,
  type GameState,
  type Warband
} from "../index.js";
import { previewSiegeAssaultOutcome } from "../systems/siege.js";

const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);

function openPair(): [{ q: number; r: number }, { q: number; r: number }] {
  const isOpen = (t: { terrain: string }) => !t.terrain.includes("FOREST");
  const settled = (c: { q: number; r: number }) =>
    baseState("BERSERKER_RAIDER").settlements.some((s) => s.coord.q === c.q && s.coord.r === c.r);
  for (const t of map.tiles) {
    if (!isLandPassable(t) || !isOpen(t) || settled(t)) continue;
    for (const n of hexNeighbors(t)) {
      const nt = map.getTile(n);
      if (nt && isLandPassable(nt) && isOpen(nt) && !settled(n)) return [{ q: t.q, r: t.r }, n];
    }
  }
  throw new Error("no open tile pair");
}

function baseState(personality: BotPersonality, bot = "a"): GameState {
  return createInitialState(
    {
      seed: 7,
      mapId: map.id,
      factions: [
        { id: bot, name: "A", isHuman: false, botPersonality: personality },
        { id: "b", name: "B", isHuman: true }
      ]
    },
    map
  );
}

function soldiers(id: string, factionId: string, coord: { q: number; r: number }, count: number): Warband {
  return {
    id,
    factionId,
    name: id,
    coord,
    regiments: [
      { id: `${id}-r`, kind: "SPEARMEN", count, maxCount: 200, xp: 0, peakRank: 1, gearTier: 0, turnsSinceCombat: 0 }
    ],
    maxMp: 20,
    remainingMp: 20,
    embarked: false,
    fleetMode: "naval_shallow",
    fieldDrill: false
  } as Warband;
}

function duel(mine: number, theirs: number, personality: BotPersonality = "CUNNING_OPPORTUNIST", bot = "a"): GameState {
  const state = baseState(personality, bot);
  const [x, y] = openPair();
  const war = declareWar(state.diplomaticRelations, [], bot, "b", state.turn, { push: () => 0 });
  return {
    ...state,
    diplomaticRelations: war.relations,
    warbands: [soldiers("wa", bot, x, mine), soldiers("wb", "b", y, theirs)]
  };
}

const battles = (cmds: readonly GameCommand[]) => cmds.filter((c) => c.type === "APPLY_WARBAND_BATTLE");
const skippedMessages = (state: GameState, commands: readonly GameCommand[]) =>
  applyTurnBatch(state, { turn: state.turn, commands }, map, { skipInvalidCommands: true })
    .events.filter((e) => e.kind === "COMMAND_SKIPPED")
    .map((e) => e.message);

describe("M17 auto-resolve", () => {
  it("gives the same result for the same state", () => {
    const state = duel(100, 90);
    const run = () => autoResolveLandBattle(buildWarbandBattleInput(state, "wa", "wb", map));
    expect(run()).toEqual(run());
  });

  it("lets the stronger side win and keeps a survivor on the winning side", () => {
    const result = autoResolveLandBattle(buildWarbandBattleInput(duel(120, 40), "wa", "wb", map));
    expect(result.winner).toBe("ATTACKER");
    expect(result.attackers[0]!.remainingCount).toBeGreaterThan(0);
    expect(result.defenders[0]!.remainingCount).toBeLessThan(40);
    expect(result.attackers[0]!.remainingCount).toBeGreaterThan(result.defenders[0]!.remainingCount);
  });

  it("counts fortification for the defender", () => {
    const input = buildWarbandBattleInput(duel(100, 100), "wa", "wb", map);
    expect(computeBattleStrengths({ ...input, fortificationPct: 50 }).defender).toBeGreaterThan(
      computeBattleStrengths(input).defender
    );
  });
});

describe("M17 bot field battles", () => {
  it("attacks an adjacent hostile warband with a clear edge and the command applies", () => {
    const state = duel(120, 60);
    const cmds = new TsBotPlanner().planAllBotsTurn(state, map);
    expect(battles(cmds)).toHaveLength(1);
    const res = applyTurnBatch(state, { turn: state.turn, commands: cmds }, map);
    expect(res.events.some((e) => e.kind === "BATTLE_RESOLVED")).toBe(true);
    const again = applyTurnBatch(state, { turn: state.turn, commands: cmds }, map);
    expect(computeStateHash(again.state)).toBe(computeStateHash(res.state));
  });

  it("holds back below the ratio gate", () => {
    expect(battles(new TsBotPlanner().planAllBotsTurn(duel(100, 95), map))).toHaveLength(0);
  });

  it("lets a Berserker attack at a ratio a Merchant refuses", () => {
    expect(battles(new TsBotPlanner().planAllBotsTurn(duel(120, 100, "BERSERKER_RAIDER"), map))).toHaveLength(1);
    expect(battles(new TsBotPlanner().planAllBotsTurn(duel(120, 100, "MERCHANT_JARL"), map))).toHaveLength(0);
  });
});

describe("M17 bot assaults", () => {
  function siegeState(besiegers: number, turnsUnderSiege = 21): GameState {
    const state = duel(besiegers, 1);
    const hold = state.settlements.find((s) => s.factionId === "b")!;
    const next = hexNeighbors(hold.coord).find((n) => {
      const t = map.getTile(n);
      return t !== undefined && isLandPassable(t);
    })!;
    return {
      ...state,
      warbands: [soldiers("wa", "a", next, besiegers)],
      sieges: [
        {
          id: `siege-${hold.id}-t1`,
          settlementId: hold.id,
          besiegerFactionId: "a",
          besiegerWarbandId: "wa",
          turnsUnderSiege,
          rationing: "FULL",
          coastalBlockaded: false,
          rams: 0,
          towers: 0
        }
      ]
    };
  }
  const assaults = (s: GameState) =>
    new TsBotPlanner().planAllBotsTurn(s, map).filter((c) => c.type === "RESOLVE_SIEGE_ASSAULT");

  it("assaults only with a clear edge", () => {
    expect(assaults(siegeState(2000))).toHaveLength(1);
    expect(assaults(siegeState(20))).toHaveLength(0);
    expect(assaults(siegeState(2000, 20))).toHaveLength(0);
  });

  it("waits longer once any faction holds two full holds", () => {
    const contested = (turns: number): GameState => {
      const state = siegeState(2000, turns);
      const hold = state.settlements.find((s) => s.factionId === "a")!;
      return { ...state, settlements: [...state.settlements, { ...hold, id: "a-second", coord: { q: 0, r: 0 } }] };
    };
    expect(assaults(contested(55))).toHaveLength(0);
    expect(assaults(contested(56))).toHaveLength(1);
  });

  it("ignores a ration order for a hold that an earlier assault captures", () => {
    const base = siegeState(2000);
    const state = { ...base, turn: base.turn % 2 === 0 ? base.turn : base.turn + 1 };
    const siege = state.sieges[0]!;
    const result = autoResolveLandBattle(buildSiegeAssaultInput(state, siege, map, "SHIELD_WALL", "SHIELD_WALL"));
    const assault: GameCommand = { type: "RESOLVE_SIEGE_ASSAULT", factionId: "a", siegeId: siege.id, result };
    const rations: GameCommand = { type: "SET_SIEGE_RATIONS", factionId: "b", settlementId: siege.settlementId, policy: "HALF" };
    const run = (commands: readonly GameCommand[]) => applyTurnBatch(state, { turn: state.turn, commands }, map);
    expect(run([assault]).events.map((e) => e.kind)).toContain("SETTLEMENT_CAPTURED");
    expect(run([assault, rations]).events).toEqual(run([assault]).events);
    expect(run([assault, rations]).stateHash).toBe(run([assault]).stateHash);
  });

  it("captures the hold when the assault wins", () => {
    const state = siegeState(2000);
    const cmds = new TsBotPlanner().planAllBotsTurn(state, map);
    const res = applyTurnBatch(state, { turn: state.turn, commands: cmds }, map);
    expect(res.events.some((e) => e.kind === "SETTLEMENT_CAPTURED")).toBe(true);
  });
});

describe("M23 bot sallies", () => {
  function besiegedState(personality: BotPersonality, besiegers: number, bot = "a"): GameState {
    const state = duel(1, 1, personality, bot);
    const hold = state.settlements.find((s) => s.factionId === bot)!;
    const next = hexNeighbors(hold.coord).find((n) => {
      const t = map.getTile(n);
      return t !== undefined && isLandPassable(t) && !state.settlements.some((s) => s.coord.q === n.q && s.coord.r === n.r);
    })!;
    return {
      ...state,
      warbands: [soldiers("wb", "b", next, besiegers)],
      sieges: [
        {
          id: `siege-${hold.id}-t1`,
          settlementId: hold.id,
          besiegerFactionId: "b",
          besiegerWarbandId: "wb",
          turnsUnderSiege: 1,
          rationing: "FULL",
          coastalBlockaded: false,
          rams: 0,
          towers: 0
        }
      ]
    };
  }
  const sallies = (s: GameState) =>
    new TsBotPlanner()
      .planAllBotsTurn(s, map)
      .filter((c) => c.type === "RESOLVE_SIEGE_ASSAULT" && c.isSallyOut === true);

  it("lets an aggressive bot sally against a weak besieger and the command applies", () => {
    for (const p of ["BERSERKER_RAIDER", "FAITH_ZEALOT"] as const) {
      const state = besiegedState(p, 5);
      const cmds = new TsBotPlanner().planAllBotsTurn(state, map);
      expect(sallies(state)).toHaveLength(1);
      const res = applyTurnBatch(state, { turn: state.turn, commands: cmds }, map);
      const hold = res.state.settlements.find((s) => s.factionId === "a")!;
      expect(hold.lastSalliedTurn).toBe(state.turn);
      const replanned = new TsBotPlanner().planAllBotsTurn(state, map);
      const again = applyTurnBatch(state, { turn: state.turn, commands: replanned }, map);
      expect(computeStateHash(again.state)).toBe(computeStateHash(res.state));
    }
  });

  it("waits out the siege when cautious or outmatched", () => {
    expect(sallies(besiegedState("STEADFAST_BUILDER", 5))).toHaveLength(0);
    expect(sallies(besiegedState("MERCHANT_JARL", 5))).toHaveLength(0);
    expect(sallies(besiegedState("BERSERKER_RAIDER", 2000))).toHaveLength(0);
  });

  const skippedSallies = (s: GameState) => {
    const cmds = new TsBotPlanner().planAllBotsTurn(s, map);
    const res = applyTurnBatch(s, { turn: s.turn, commands: cmds }, map, { skipInvalidCommands: true });
    return res.events.filter((e) => /Skipped invalid command RESOLVE_SIEGE_ASSAULT/.test(e.message));
  };

  it("does not plan a sally that a pending dilemma would invalidate", () => {
    const base = besiegedState("BERSERKER_RAIDER", 5);
    const hold = base.settlements.find((s) => s.factionId === "a")!;
    const state: GameState = {
      ...base,
      factions: base.factions.map((f) =>
        f.id !== "a"
          ? f
          : {
              ...f,
              pendingDilemmas: [
                { instanceId: "d1", dilemmaId: "RIVAL_BORDER_RAID", factionId: "a", settlementId: hold.id, createdTurn: base.turn }
              ]
            }
      )
    };
    expect(skippedSallies(state)).toEqual([]);
  });

  it("does not sally while another own warband marches into the hold", () => {
    const base = besiegedState("BERSERKER_RAIDER", 20);
    const state: GameState = {
      ...base,
      warbands: [soldiers("wb", "b", { q: 16, r: 28 }, 20), soldiers("wa2", "a", { q: 18, r: 27 }, 40)]
    };
    const cmds = new TsBotPlanner().planAllBotsTurn(state, map);
    expect(cmds.some((c) => c.type === "MOVE_WARBAND" && c.warbandId === "wa2")).toBe(true);
    expect(skippedSallies(state)).toEqual([]);
  });

  it("does not sally when the besieger has a queued assault on the hold", () => {
    for (const turnOffset of [0, 1, 2, 3]) {
      const base = besiegedState("BERSERKER_RAIDER", 25);
      const state = { ...base, turn: base.turn + turnOffset, sieges: [{ ...base.sieges[0]!, turnsUnderSiege: 3 }] };
      const siege = state.sieges[0]!;
      const result = autoResolveLandBattle(buildSiegeAssaultInput(state, siege, map, "SHIELD_WALL", "SHIELD_WALL"));
      const pre: GameCommand[] = [{ type: "RESOLVE_SIEGE_ASSAULT", factionId: "b", siegeId: siege.id, result }];
      const cmds = new TsBotPlanner().planAllBotsTurn(state, map, pre);
      expect(cmds.some((c) => c.type === "RESOLVE_SIEGE_ASSAULT")).toBe(false);
    }
  });

  it("does not sally against a siege that a queued order lifts in the same turn", () => {
    for (const turnOffset of [0, 1, 2, 3]) {
      const base = besiegedState("BERSERKER_RAIDER", 5);
      const state = { ...base, turn: base.turn + turnOffset };
      const pre: GameCommand[] = [{ type: "LIFT_SIEGE", factionId: "b", siegeId: state.sieges[0]!.id }];
      const cmds = new TsBotPlanner().planAllBotsTurn(state, map, pre);
      expect(cmds.some((c) => c.type === "RESOLVE_SIEGE_ASSAULT")).toBe(false);
    }
  });

  it("orders a queued lift by turn rank, not by faction id", () => {
    for (const turnOffset of [0, 1, 2, 3]) {
      const base = besiegedState("BERSERKER_RAIDER", 5, "c");
      const state = { ...base, turn: base.turn + turnOffset };
      const pre: GameCommand[] = [{ type: "LIFT_SIEGE", factionId: "b", siegeId: state.sieges[0]!.id }];
      const cmds = new TsBotPlanner().planAllBotsTurn(state, map, pre);
      expect(cmds.some((c) => c.type === "RESOLVE_SIEGE_ASSAULT")).toBe(false);
    }
  });

  const freeNeighbor = (state: GameState, of: { q: number; r: number }, avoid: readonly { q: number; r: number }[]) =>
    hexNeighbors(of).find((n) => {
      const t = map.getTile(n);
      return (
        t !== undefined &&
        isLandPassable(t) &&
        !avoid.some((c) => c.q === n.q && c.r === n.r) &&
        !state.settlements.some((s) => s.coord.q === n.q && s.coord.r === n.r)
      );
    })!;

  it("does not sally against a besieger that also defends a hold its own assault targets", () => {
    const base = besiegedState("BERSERKER_RAIDER", 30);
    const holdA = base.settlements.find((s) => s.factionId === "a")!;
    const capitalB = base.settlements.find((s) => s.factionId === "b")!;
    const free = (n: { q: number; r: number }) => {
      const t = map.getTile(n);
      return t !== undefined && isLandPassable(t) && !base.settlements.some((s) => s.coord.q === n.q && s.coord.r === n.r);
    };
    let layouts = 0;
    for (const post of hexNeighbors(holdA.coord).filter(free)) {
      for (const camp of hexNeighbors(post).filter((n) => free(n) && !(n.q === holdA.coord.q && n.r === holdA.coord.r))) {
        const holdB = { ...capitalB, id: "b-outpost", coord: post, isCapital: false };
        const state: GameState = {
          ...base,
          settlements: [...base.settlements, holdB],
          warbands: [{ ...base.warbands[0]!, coord: post }, soldiers("wa", "a", camp, 2000)],
          sieges: [
            ...base.sieges,
            { ...base.sieges[0]!, id: "siege-outpost", settlementId: holdB.id, besiegerFactionId: "a", besiegerWarbandId: "wa", turnsUnderSiege: 60 }
          ]
        };
        const cmds = new TsBotPlanner().planAllBotsTurn(state, map);
        expect(cmds.some((c) => c.type === "RESOLVE_SIEGE_ASSAULT" && c.siegeId === "siege-outpost")).toBe(true);
        expect(cmds.some((c) => c.type === "RESOLVE_SIEGE_ASSAULT" && c.isSallyOut === true)).toBe(false);
        layouts++;
      }
    }
    expect(layouts).toBeGreaterThan(10);
  });

  const skippedWith = (s: GameState, pre: readonly GameCommand[]) => {
    const cmds = new TsBotPlanner().planAllBotsTurn(s, map, pre);
    const res = applyTurnBatch(s, { turn: s.turn, commands: [...pre, ...cmds] }, map, { skipInvalidCommands: true });
    return { cmds, skipped: res.events.filter((e) => /Skipped invalid command/.test(e.message)).map((e) => e.message) };
  };

  it("does not sally while a queued battle involves the besieger", () => {
    for (const turnOffset of [0, 1, 2, 3]) {
      const base = besiegedState("BERSERKER_RAIDER", 5);
      const holdA = base.settlements.find((s) => s.factionId === "a")!;
      const wb = base.warbands[0]!;
      const field = freeNeighbor(base, wb.coord, [holdA.coord]);
      const state: GameState = { ...base, turn: base.turn + turnOffset, warbands: [...base.warbands, soldiers("wa2", "a", field, 3)] };
      const result = autoResolveLandBattle(buildWarbandBattleInput(state, wb.id, "wa2", map));
      const pre: GameCommand[] = [
        { type: "APPLY_WARBAND_BATTLE", factionId: "b", attackerWarbandId: wb.id, defenderWarbandId: "wa2", result }
      ];
      const { cmds, skipped } = skippedWith(state, pre);
      expect(cmds.some((c) => c.type === "RESOLVE_SIEGE_ASSAULT")).toBe(false);
      expect(skipped).toEqual([]);
    }
  });

  it("ignores a queued battle whose warbands do not fit its faction", () => {
    const base = besiegedState("BERSERKER_RAIDER", 5);
    const holdA = base.settlements.find((s) => s.factionId === "a")!;
    const wb = base.warbands[0]!;
    const state: GameState = { ...base, warbands: [...base.warbands, soldiers("wa2", "a", freeNeighbor(base, wb.coord, [holdA.coord]), 3)] };
    const result = autoResolveLandBattle(buildWarbandBattleInput(state, wb.id, "wa2", map));
    const bogus: GameCommand[] = [{ type: "APPLY_WARBAND_BATTLE", factionId: "b", attackerWarbandId: "wa2", defenderWarbandId: wb.id, result }];
    expect(sallies(state)).toHaveLength(1);
    expect(new TsBotPlanner().planAllBotsTurn(state, map, bogus).filter((c) => c.type === "RESOLVE_SIEGE_ASSAULT")).toHaveLength(1);
  });

  it("ignores a queued siege battle by a faction that does not control it", () => {
    const state = besiegedState("BERSERKER_RAIDER", 5);
    const siege = state.sieges[0]!;
    const result = autoResolveLandBattle(buildSiegeAssaultInput(state, siege, map, "SHIELD_WALL", "SHIELD_WALL"));
    const bogus: GameCommand[] = [{ type: "RESOLVE_SIEGE_ASSAULT", factionId: "b", siegeId: siege.id, isSallyOut: true, result }];
    expect(new TsBotPlanner().planAllBotsTurn(state, map, bogus).filter((c) => c.type === "RESOLVE_SIEGE_ASSAULT" && c.factionId === "a")).toHaveLength(1);
  });

  it("keeps the garrison in place while a queued assault targets the hold", () => {
    for (const p of ["BERSERKER_RAIDER", "STEADFAST_BUILDER", "MERCHANT_JARL"] as const) {
      for (const turnOffset of [0, 1, 2, 3]) {
        const base = besiegedState(p, 25);
        const holdA = base.settlements.find((s) => s.factionId === "a")!;
        const state: GameState = {
          ...base,
          turn: base.turn + turnOffset,
          warbands: [...base.warbands, soldiers("g", "a", holdA.coord, 10)],
          sieges: [{ ...base.sieges[0]!, turnsUnderSiege: 3 }]
        };
        const siege = state.sieges[0]!;
        const result = autoResolveLandBattle(buildSiegeAssaultInput(state, siege, map, "SHIELD_WALL", "SHIELD_WALL"));
        const pre: GameCommand[] = [{ type: "RESOLVE_SIEGE_ASSAULT", factionId: "b", siegeId: siege.id, result }];
        expect(skippedWith(state, pre).skipped).toEqual([]);
      }
    }
  });

  it("previews a lost sally like the reducer when levies stay home", () => {
    const base = besiegedState("BERSERKER_RAIDER", 500);
    const hold = base.settlements.find((s) => s.factionId === "a")!;
    const guards = soldiers("wa", "a", hold.coord, 5);
    const garrison: Warband = {
      ...guards,
      regiments: Array.from({ length: 12 }, (_, i) => ({ ...guards.regiments[0]!, id: `wa-r${i}` }))
    };
    const state: GameState = { ...base, warbands: [...base.warbands, garrison] };
    const siege = state.sieges[0]!;
    const result = {
      ...autoResolveLandBattle(buildSiegeSallyOutInput(state, siege, map, "WEDGE_CHARGE", "SHIELD_WALL")),
      winner: "DEFENDER" as const
    };
    const lost = {
      ...result,
      attackers: result.attackers.map((o) => ({ ...o, remainingCount: 0 })),
      defenders: result.defenders.map((o) => ({ ...o, remainingCount: Math.max(1, o.remainingCount) }))
    };
    const cmd = { type: "RESOLVE_SIEGE_ASSAULT" as const, factionId: "a", siegeId: siege.id, result: lost, isSallyOut: true };
    const applied = applyTurnBatch(state, { turn: state.turn, commands: [cmd] }, map).state;
    const preview = previewSiegeAssaultOutcome(state, map, "a", siege.id, lost, true);
    expect(preview).toEqual({
      captured: applied.settlements.find((s) => s.id === hold.id)!.factionId !== "a",
      liftedSiegeIds: new Set(state.sieges.filter((sg) => !applied.sieges.some((left) => left.id === sg.id)).map((sg) => sg.id))
    });
    expect(preview.captured).toBe(false);
  });

  const starve = (s: GameState): GameState => ({
    ...s,
    settlements: s.settlements.map((h) => (h.factionId === "a" ? { ...h, food: 50 } : h))
  });
  const wipe = (r: ReturnType<typeof autoResolveLandBattle>) => ({
    ...r,
    winner: "DRAW" as const,
    attackers: r.attackers.map((o) => ({ ...o, remainingCount: 0 })),
    defenders: r.defenders.map((o) => ({ ...o, remainingCount: 0 }))
  });
  const touches = (cmds: readonly GameCommand[], id: string) =>
    cmds.filter((c) => ("settlementId" in c && c.settlementId === id) || ("siegeId" in c && c.siegeId === id));

  it("does not plan for a hold that a queued assault captures", () => {
    for (const turnOffset of [0, 1]) {
      const base = starve(besiegedState("BERSERKER_RAIDER", 2000));
      const state = { ...base, turn: base.turn + turnOffset };
      const siege = state.sieges[0]!;
      const result = autoResolveLandBattle(buildSiegeAssaultInput(state, siege, map, "SHIELD_WALL", "SHIELD_WALL"));
      const pre: GameCommand[] = [{ type: "RESOLVE_SIEGE_ASSAULT", factionId: "b", siegeId: siege.id, result }];
      const { cmds, skipped } = skippedWith(state, pre);
      expect(skipped).toEqual([]);
      const after = applyTurnBatch(state, { turn: state.turn, commands: [...pre, ...cmds] }, map).state;
      expect(after.settlements.find((s) => s.id === siege.settlementId)!.factionId).toBe("b");
      if (state.turn % 2 === 1) expect(touches(cmds, siege.settlementId)).toEqual([]);
      else expect(touches(cmds, siege.settlementId)).not.toEqual([]);
    }
  });

  const twoSieges = () => {
    const base = starve(besiegedState("BERSERKER_RAIDER", 5));
    const holdA = base.settlements.find((s) => s.factionId === "a")!;
    const capitalB = base.settlements.find((s) => s.factionId === "b")!;
    const wb = base.warbands[0]!;
    const camp = freeNeighbor(base, wb.coord, [holdA.coord]);
    const post = freeNeighbor(base, camp, [holdA.coord, wb.coord]);
    const outpost = { ...capitalB, id: "b-outpost", coord: post, isCapital: false };
    const layout: GameState = {
      ...base,
      turn: base.turn % 2 === 1 ? base.turn : base.turn + 1,
      settlements: [...base.settlements, outpost],
      warbands: [wb, soldiers("wa", "a", camp, 5)],
      sieges: [
        ...base.sieges,
        { ...base.sieges[0]!, id: "siege-outpost", settlementId: outpost.id, besiegerFactionId: "a", besiegerWarbandId: "wa" }
      ]
    };
    return { layout, holdA, wb, camp, post };
  };
  const sieged = (state: GameState, pre: readonly GameCommand[]) =>
    applyTurnBatch(state, { turn: state.turn, commands: pre }, map, { skipInvalidCommands: true }).state.sieges.map((sg) => sg.id);

  it("drops both sieges a queued battle ends", () => {
    const { layout, holdA, wb } = twoSieges();
    const result = wipe(autoResolveLandBattle(buildWarbandBattleInput(layout, wb.id, "wa", map)));
    const pre: GameCommand[] = [{ type: "APPLY_WARBAND_BATTLE", factionId: "b", attackerWarbandId: wb.id, defenderWarbandId: "wa", result }];
    for (const turnOffset of [0, 1]) {
      const state = { ...layout, turn: layout.turn + turnOffset };
      expect(applyTurnBatch(state, { turn: state.turn, commands: pre }, map).state.sieges).toEqual([]);
      const { cmds, skipped } = skippedWith(state, pre);
      expect(skipped).toEqual([]);
      const planned = [...touches(cmds, holdA.id), ...touches(cmds, "siege-outpost")].filter((c) => c.type !== "START_CONSTRUCTION");
      if (state.turn % 2 === 1) expect(planned).toEqual([]);
      else expect(planned.map((c) => c.type).sort()).toEqual(["BUILD_SIEGE_EQUIPMENT", "SET_SIEGE_RATIONS"]);
    }
  });

  it("keeps a siege when the reducer rejects a queued attack on the garrison", () => {
    const base = starve(besiegedState("BERSERKER_RAIDER", 2000));
    const holdA = base.settlements.find((s) => s.factionId === "a")!;
    const state: GameState = {
      ...base,
      turn: base.turn % 2 === 1 ? base.turn : base.turn + 1,
      warbands: [...base.warbands, soldiers("g", "a", holdA.coord, 80)]
    };
    const pre: GameCommand[] = [{ type: "ATTACK_WARBAND", factionId: "b", attackerWarbandId: "wb", defenderWarbandId: "g" }];
    expect(sieged(state, pre)).toEqual([state.sieges[0]!.id]);
    const { cmds, skipped } = skippedWith(state, pre);
    expect(skipped.filter((m) => !m.includes("ATTACK_WARBAND for b"))).toEqual([]);
    expect(touches(cmds, holdA.id).map((c) => c.type)).toContain("SET_SIEGE_RATIONS");
  });

  it("drops a siege that a queued attack ends", () => {
    const { layout, holdA, wb, camp, post } = twoSieges();
    const x = freeNeighbor(layout, camp, [holdA.coord, wb.coord, post]);
    const state: GameState = {
      ...layout,
      warbands: [...layout.warbands.filter((w) => w.id !== "wa"), soldiers("wa", "a", camp, 1), soldiers("x", "b", x, 2000)]
    };
    const pre: GameCommand[] = [{ type: "ATTACK_WARBAND", factionId: "b", attackerWarbandId: "x", defenderWarbandId: "wa" }];
    expect(sieged(state, pre)).toEqual([state.sieges[0]!.id]);
    const { cmds, skipped } = skippedWith(state, pre);
    expect(skipped).toEqual([]);
    expect(touches(cmds, "siege-outpost")).toEqual([]);
    expect(cmds.filter((c) => JSON.stringify(c).includes('"wa"'))).toEqual([]);
  });

  it("replays only the commands when commandsOnly is set", () => {
    const { layout, holdA, wb, camp, post } = twoSieges();
    const x = freeNeighbor(layout, camp, [holdA.coord, wb.coord, post]);
    const state: GameState = {
      ...layout,
      warbands: [...layout.warbands.filter((w) => w.id !== "wa"), soldiers("wa", "a", camp, 1), soldiers("x", "b", x, 2000)]
    };
    const pre: GameCommand[] = [{ type: "ATTACK_WARBAND", factionId: "b", attackerWarbandId: "x", defenderWarbandId: "wa" }];
    const replay = applyTurnBatch(state, { turn: state.turn, commands: pre }, map, { commandsOnly: true }).state;
    expect(replay.turn).toBe(state.turn);
    expect(replay.sieges).toEqual([state.sieges[0]]);
    expect(replay.settlements.find((s) => s.id === holdA.id)!.food).toBe(holdA.food);
  });

  it("keeps a siege when a queued attack has no movement left", () => {
    const { layout, holdA, wb, camp, post } = twoSieges();
    const x = freeNeighbor(layout, camp, [holdA.coord, wb.coord, post]);
    const w0 = freeNeighbor(layout, x, [camp, holdA.coord, wb.coord, post]);
    const state: GameState = {
      ...layout,
      warbands: [
        ...layout.warbands.filter((w) => w.id !== "wa"),
        soldiers("wa", "a", camp, 1),
        soldiers("x", "b", x, 2000),
        soldiers("w0", "a", w0, 5)
      ]
    };
    const pre: GameCommand[] = [
      { type: "ATTACK_WARBAND", factionId: "b", attackerWarbandId: "x", defenderWarbandId: "w0" },
      { type: "ATTACK_WARBAND", factionId: "b", attackerWarbandId: "x", defenderWarbandId: "wa" }
    ];
    expect(sieged(state, pre)).toEqual(state.sieges.map((sg) => sg.id));
    const { cmds } = skippedWith(state, pre);
    expect(touches(cmds, "siege-outpost").map((c) => c.type)).toContain("BUILD_SIEGE_EQUIPMENT");
  });

  it("drops a siege started this turn when a queued battle ends it", () => {
    const three = createInitialState(
      {
        seed: 7,
        mapId: map.id,
        factions: [
          { id: "a", name: "A", isHuman: false, botPersonality: "BERSERKER_RAIDER" },
          { id: "b", name: "B", isHuman: true },
          { id: "c", name: "C", isHuman: true }
        ]
      },
      map
    );
    const holdA = three.settlements.find((s) => s.factionId === "a")!;
    const near = freeNeighbor(three, holdA.coord, []);
    const layout: GameState = {
      ...starve(three),
      warbands: [soldiers("wb", "b", near, 5), soldiers("wc", "c", freeNeighbor(three, near, [holdA.coord]), 5)]
    };
    const result = wipe(autoResolveLandBattle(buildWarbandBattleInput(layout, "wc", "wb", map)));
    const pre: GameCommand[] = [
      { type: "START_SIEGE", factionId: "b", warbandId: "wb", settlementId: holdA.id },
      { type: "APPLY_WARBAND_BATTLE", factionId: "c", attackerWarbandId: "wc", defenderWarbandId: "wb", result }
    ];
    const state = { ...layout, turn: layout.turn + ((1 - (layout.turn % 3) + 3) % 3) };
    const { cmds, skipped } = skippedWith(state, pre);
    expect(skipped).toEqual([]);
    expect(cmds.filter((c) => c.type === "SET_SIEGE_RATIONS")).toEqual([]);
  });

  const besiegerFirst = (s: GameState): GameState => ({ ...s, turn: s.turn % 2 === 1 ? s.turn : s.turn + 1 });

  it("drops a siege started this turn when its own battle wipes the besieger", () => {
    const base = besiegerFirst(starve(besiegedState("BERSERKER_RAIDER", 1)));
    const holdA = base.settlements.find((s) => s.factionId === "a")!;
    const wb = base.warbands[0]!;
    const state: GameState = {
      ...base,
      sieges: [],
      warbands: [wb, soldiers("wa", "a", freeNeighbor(base, wb.coord, [holdA.coord]), 100)]
    };
    const pre: GameCommand[] = [{ type: "START_SIEGE", factionId: "b", warbandId: "wb", settlementId: holdA.id }];
    const { cmds, skipped } = skippedWith(state, pre);
    expect(battles(cmds)).toHaveLength(1);
    expect(skipped).toEqual([]);
    expect(cmds.filter((c) => c.type === "SET_SIEGE_RATIONS")).toEqual([]);
  });

  it("drops a siege its own battle ends", () => {
    for (const turnOffset of [0, 1]) {
      const base = starve(besiegedState("BERSERKER_RAIDER", 1));
      const holdA = base.settlements.find((s) => s.factionId === "a")!;
      const wb = base.warbands[0]!;
      const state: GameState = {
        ...base,
        turn: base.turn + turnOffset,
        warbands: [wb, soldiers("wa", "a", freeNeighbor(base, wb.coord, [holdA.coord]), 100)]
      };
      const { cmds, skipped } = skippedWith(state, []);
      expect(battles(cmds)).toHaveLength(1);
      expect(skipped).toEqual([]);
      expect(cmds.filter((c) => c.type === "SET_SIEGE_RATIONS")).toEqual([]);
    }
  });

  it("gives no orders to a warband that a queued battle wipes out, and orders the rest", () => {
    for (const turnOffset of [0, 1]) {
      const base = duel(120, 60);
      const wa = base.warbands[0]!;
      const wb = base.warbands[1]!;
      const x = freeNeighbor(base, wa.coord, [wb.coord]);
      const reserve = freeNeighbor(base, wb.coord, [wa.coord, x]);
      const state: GameState = {
        ...base,
        turn: base.turn + turnOffset,
        warbands: [...base.warbands, soldiers("wa2", "a", reserve, 120), soldiers("x", "b", x, 50)]
      };
      const ordersFor = (cmds: readonly GameCommand[], id: string) => cmds.filter((c) => JSON.stringify(c).includes(`"${id}"`));
      const free = new TsBotPlanner().planAllBotsTurn(state, map);
      expect(ordersFor(free, "wa").map((c) => c.type)).toEqual(["APPLY_WARBAND_BATTLE"]);

      const result = wipe(autoResolveLandBattle(buildWarbandBattleInput(state, "x", "wa", map)));
      const pre: GameCommand[] = [{ type: "APPLY_WARBAND_BATTLE", factionId: "b", attackerWarbandId: "x", defenderWarbandId: "wa", result }];
      const after = applyTurnBatch(state, { turn: state.turn, commands: pre }, map).state;
      expect(after.warbands.some((w) => w.id === "wa")).toBe(false);

      const { cmds, skipped } = skippedWith(state, pre);
      expect(skipped).toEqual([]);
      expect(ordersFor(cmds, "wa")).toEqual([]);
      expect(battles(cmds)).toMatchObject([{ attackerWarbandId: "wa2", defenderWarbandId: "wb" }]);
    }
  });

  it("still sallies when the reducer rejects a queued attack by the besieger", () => {
    for (const turnOffset of [0, 1]) {
      const base = besiegedState("BERSERKER_RAIDER", 5);
      const capitalB = base.settlements.find((s) => s.factionId === "b")!;
      const state: GameState = {
        ...base,
        turn: base.turn + turnOffset,
        warbands: [...base.warbands, soldiers("far", "a", freeNeighbor(base, capitalB.coord, []), 5)]
      };
      const pre: GameCommand[] = [{ type: "ATTACK_WARBAND", factionId: "b", attackerWarbandId: "wb", defenderWarbandId: "far" }];
      expect(
        new TsBotPlanner().planAllBotsTurn(state, map, pre).filter((c) => c.type === "RESOLVE_SIEGE_ASSAULT" && c.isSallyOut === true)
      ).toHaveLength(1);
    }
  });

  it("still sallies when the reducer rejects an earlier queued battle or assault", () => {
    const base = besiegerFirst(besiegedState("BERSERKER_RAIDER", 5));
    const capitalB = base.settlements.find((s) => s.factionId === "b")!;
    const siege = base.sieges[0]!;
    const result = autoResolveLandBattle(buildSiegeAssaultInput(base, siege, map, "SHIELD_WALL", "SHIELD_WALL"));
    const far = soldiers("far", "a", freeNeighbor(base, capitalB.coord, []), 5);
    const cases: [GameState, GameCommand][] = [
      [
        { ...base, warbands: [...base.warbands, far] },
        { type: "APPLY_WARBAND_BATTLE", factionId: "b", attackerWarbandId: "wb", defenderWarbandId: "far", result }
      ],
      [
        { ...base, warbands: base.warbands.map((w) => (w.id === siege.besiegerWarbandId ? { ...w, remainingMp: 0 } : w)) },
        { type: "RESOLVE_SIEGE_ASSAULT", factionId: "b", siegeId: siege.id, isSallyOut: false, result }
      ]
    ];
    for (const [state, cmd] of cases) {
      const { cmds, skipped } = skippedWith(state, [cmd]);
      expect(skipped.some((m) => m.includes(`${cmd.type} for b`))).toBe(true);
      expect(cmds.filter((c) => c.type === "RESOLVE_SIEGE_ASSAULT" && c.isSallyOut === true)).toHaveLength(1);
    }
  });

  it("ignores a queued siege start that the reducer rejects", () => {
    const base = besiegerFirst(starve(besiegedState("BERSERKER_RAIDER", 5)));
    const holdA = base.settlements.find((s) => s.factionId === "a")!;
    const capitalB = base.settlements.find((s) => s.factionId === "b")!;
    const state: GameState = {
      ...base,
      sieges: [],
      warbands: [soldiers("wb", "b", freeNeighbor(base, capitalB.coord, []), 5)]
    };
    const pre: GameCommand[] = [{ type: "START_SIEGE", factionId: "b", warbandId: "wb", settlementId: holdA.id }];
    const { cmds, skipped } = skippedWith(state, pre);
    expect(skipped.filter((m) => !m.includes("START_SIEGE for b"))).toEqual([]);
    expect(cmds.filter((c) => c.type === "SET_SIEGE_RATIONS")).toEqual([]);
  });

  it("ignores queued commands of unknown factions", () => {
    for (const turnOffset of [0, 1]) {
      const base = besiegedState("BERSERKER_RAIDER", 5);
      const state = { ...base, turn: base.turn + turnOffset };
      const bogus: GameCommand[] = [{ type: "LIFT_SIEGE", factionId: "z", siegeId: state.sieges[0]!.id }];
      expect(new TsBotPlanner().planAllBotsTurn(state, map, bogus).filter((c) => c.type === "RESOLVE_SIEGE_ASSAULT")).toHaveLength(1);
    }
  });

  it("does not sally against a besieger whose peace offer the bot accepts", () => {
    for (const p of ["BERSERKER_RAIDER", "FAITH_ZEALOT"] as const) {
      const base = besiegedState(p, 5);
      const state = { ...base, turn: base.turn + 20 };
      const offer = proposeTreaty(state.diplomaticRelations, [], "b", "a", "PEACE_TREATY", state.turn, { push: () => 0 });
      expect(skippedSallies({ ...state, diplomaticProposals: offer.proposals })).toEqual([]);
    }
  });
});

describe("bot planning with the replayed orders", () => {
  const peaceful = (personality: BotPersonality): GameState => {
    const state = duel(120, 60, personality);
    return {
      ...state,
      turn: state.turn % 2 === 1 ? state.turn : state.turn + 1,
      diplomaticRelations: baseState(personality).diplomaticRelations
    };
  };
  const plan = (state: GameState, pre: readonly GameCommand[]) => new TsBotPlanner().planAllBotsTurn(state, map, pre);

  it("fights in a war that an earlier queued order declares", () => {
    const state = peaceful("CUNNING_OPPORTUNIST");
    const war: GameCommand = { type: "DECLARE_WAR", factionId: "b", targetFactionId: "a" };
    expect(battles(plan(state, []))).toEqual([]);
    expect(battles(plan(state, [war]))).toHaveLength(1);
  });

  it("keeps the peace when the rules reject the queued war declaration", () => {
    const state = peaceful("CUNNING_OPPORTUNIST");
    const truce = { ...state, diplomaticRelations: state.diplomaticRelations.map((r) => ({ ...r, status: "PEACE" as const, peaceUntilTurn: state.turn + 10 })) };
    const war: GameCommand = { type: "DECLARE_WAR", factionId: "b", targetFactionId: "a" };
    expect(skippedMessages(truce, [war])).toHaveLength(1);
    expect(battles(plan(truce, [war]))).toEqual([]);
  });

  it("answers a treaty proposal that an earlier queued order sends", () => {
    const state = peaceful("MERCHANT_JARL");
    const offer: GameCommand = { type: "PROPOSE_TREATY", factionId: "b", targetFactionId: "a", treaty: "TRADE_PACT" };
    const answers = (pre: readonly GameCommand[]) => plan(state, pre).filter((c) => c.type === "RESPOND_TREATY");
    expect(answers([])).toEqual([]);
    expect(answers([offer])).toMatchObject([{ factionId: "a", accept: true }]);
    expect(skippedMessages(state, [offer, ...plan(state, [offer])])).toEqual([]);
  });

  it("sees a siege that a queued treaty break makes legal", () => {
    const base = peaceful("STEADFAST_BUILDER");
    const hold = base.settlements.find((s) => s.factionId === "a")!;
    const camp = hexNeighbors(hold.coord).find((n) => {
      const t = map.getTile(n);
      return t !== undefined && isLandPassable(t);
    })!;
    const state: GameState = {
      ...base,
      settlements: base.settlements.map((s) => (s.id === hold.id ? { ...s, food: 50 } : s)),
      warbands: [soldiers("wb", "b", camp, 200)],
      diplomaticRelations: base.diplomaticRelations.map((r) => ({ ...r, treaties: ["NAP" as const] }))
    };
    const pre: GameCommand[] = [
      { type: "BREAK_TREATY", factionId: "b", targetFactionId: "a", treaty: "NAP" },
      { type: "START_SIEGE", factionId: "b", warbandId: "wb", settlementId: hold.id }
    ];
    expect(skippedMessages(state, pre)).toEqual([]);
    expect(plan(state, pre).map((c) => c.type)).toContain("SET_SIEGE_RATIONS");
    expect(plan(state, pre.slice(1)).map((c) => c.type)).not.toContain("SET_SIEGE_RATIONS");
  });

  it("keeps a siege of a besieger that is not in the own field battle", () => {
    const base = duel(120, 60, "BERSERKER_RAIDER");
    const hold = base.settlements.find((s) => s.factionId === "a")!;
    const open = (n: { q: number; r: number }) => {
      const t = map.getTile(n);
      return t !== undefined && isLandPassable(t) && !base.settlements.some((s) => s.coord.q === n.q && s.coord.r === n.r);
    };
    const camp = hexNeighbors(hold.coord).find(open)!;
    const start = hexNeighbors(camp).find(
      (n) => open(n) && !hexNeighbors(hold.coord).some((c) => c.q === n.q && c.r === n.r)
    )!;
    const state: GameState = {
      ...base,
      turn: base.turn % 2 === 1 ? base.turn : base.turn + 1,
      settlements: base.settlements.map((s) => (s.id === hold.id ? { ...s, food: 50 } : s)),
      warbands: [...base.warbands, { ...soldiers("camp", "b", start, 2000), maxMp: 60, remainingMp: 60 }]
    };
    const pre: GameCommand[] = [
      { type: "MOVE_WARBAND", factionId: "b", warbandId: "camp", path: [start, camp] },
      { type: "START_SIEGE", factionId: "b", warbandId: "camp", settlementId: hold.id }
    ];
    expect(skippedMessages(state, pre)).toEqual([]);
    const cmds = plan(state, pre);
    expect(battles(cmds)).toMatchObject([{ attackerWarbandId: "wa", defenderWarbandId: "wb" }]);
    expect(cmds.map((c) => c.type)).toContain("SET_SIEGE_RATIONS");
    expect(skippedMessages(state, [...pre, ...cmds])).toEqual([]);
  });

  it("still attacks a warband whose queued battle a new treaty blocks", () => {
    const three = createInitialState(
      {
        seed: 7,
        mapId: map.id,
        factions: [
          { id: "a", name: "A", isHuman: true },
          { id: "b", name: "B", isHuman: true },
          { id: "c", name: "C", isHuman: false, botPersonality: "BERSERKER_RAIDER" }
        ]
      },
      map
    );
    const [x, y] = openPair();
    const other = hexNeighbors(y).find((n) => {
      const t = map.getTile(n);
      return t !== undefined && isLandPassable(t) && !(n.q === x.q && n.r === x.r);
    })!;
    const turn = 3;
    const offer = proposeTreaty(three.diplomaticRelations, [], "b", "a", "NAP", turn, { push: () => 0 });
    const state: GameState = {
      ...three,
      turn,
      diplomaticRelations: declareWar(three.diplomaticRelations, [], "c", "b", turn, { push: () => 0 }).relations,
      diplomaticProposals: offer.proposals,
      warbands: [soldiers("wa", "a", other, 50), soldiers("wb", "b", y, 50), soldiers("wc", "c", x, 200)]
    };
    const result = autoResolveLandBattle(buildWarbandBattleInput(state, "wb", "wa", map));
    const battle: GameCommand = { type: "APPLY_WARBAND_BATTLE", factionId: "b", attackerWarbandId: "wb", defenderWarbandId: "wa", result };
    const accept: GameCommand = { type: "RESPOND_TREATY", factionId: "a", proposalId: offer.proposals[0]!.id, accept: true };
    expect(battles(plan(state, [battle]))).toEqual([]);
    const cmds = plan(state, [accept, battle]);
    expect(battles(cmds)).toMatchObject([{ attackerWarbandId: "wc", defenderWarbandId: "wb" }]);
    expect(() => applyTurnBatch(state, { turn, commands: [accept, battle, ...cmds] }, map)).not.toThrow();
  });
});
