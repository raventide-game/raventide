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
  previewSiegeAssaultOutcome,
  proposeTreaty,
  TsBotPlanner,
  TWIN_FJORDS_MAP,
  type BotPersonality,
  type GameCommand,
  type GameState,
  type Warband
} from "../index.js";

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
      lifted: !applied.sieges.some((sg) => sg.id === siege.id)
    });
    expect(preview.captured).toBe(false);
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
