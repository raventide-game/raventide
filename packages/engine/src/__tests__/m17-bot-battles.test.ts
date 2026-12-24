import { describe, expect, it } from "vitest";
import {
  applyTurnBatch,
  autoResolveLandBattle,
  buildWarbandBattleInput,
  computeBattleStrengths,
  computeStateHash,
  createInitialState,
  declareWar,
  HexMap,
  hexNeighbors,
  isLandPassable,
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

function baseState(personality: BotPersonality): GameState {
  return createInitialState(
    {
      seed: 7,
      mapId: map.id,
      factions: [
        { id: "a", name: "A", isHuman: false, botPersonality: personality },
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

function duel(mine: number, theirs: number, personality: BotPersonality = "CUNNING_OPPORTUNIST"): GameState {
  const state = baseState(personality);
  const [x, y] = openPair();
  const war = declareWar(state.diplomaticRelations, [], "a", "b", state.turn, { push: () => 0 });
  return {
    ...state,
    diplomaticRelations: war.relations,
    warbands: [soldiers("wa", "a", x, mine), soldiers("wb", "b", y, theirs)]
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
