import { describe, expect, it } from "vitest";
import {
  applyBotBattlePlan,
  applyTurnBatch,
  autoResolveLandBattle,
  BOT_PERSONALITIES,
  buildWarbandBattleInput,
  createInitialState,
  declareWar,
  HexMap,
  hexNeighbors,
  inDeployZone,
  isAmbushing,
  isLandPassable,
  MP_PROTOCOL_VERSION,
  TWIN_FJORDS_MAP,
  validateWireMessage,
  type AxialCoord,
  type GameCommand,
  type GameState,
  type LandBattleInput,
  type RegimentKind,
  type Warband
} from "../index.js";

const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);

function baseState(): GameState {
  return createInitialState(
    {
      seed: 7,
      mapId: map.id,
      factions: [
        { id: "a", name: "A", isHuman: true },
        { id: "b", name: "B", isHuman: false, botPersonality: "STEADFAST_BUILDER" }
      ]
    },
    map
  );
}

function band(id: string, factionId: string, coord: AxialCoord, kinds: readonly RegimentKind[], count = 80): Warband {
  return {
    id,
    factionId,
    name: id,
    coord,
    regiments: kinds.map((kind, i) => ({
      id: `${id}-r${i}`,
      kind,
      count,
      maxCount: 200,
      xp: 0,
      peakRank: 1,
      gearTier: 0,
      turnsSinceCombat: 0
    })),
    maxMp: 35,
    remainingMp: 35,
    embarked: false,
    fleetMode: "naval_shallow",
    fieldDrill: false
  } as Warband;
}

const settled = (s: GameState, c: AxialCoord) => s.settlements.some((x) => x.coord.q === c.q && x.coord.r === c.r);

function findPair(s: GameState, ok: (from: string, to: string) => boolean): [AxialCoord, AxialCoord] {
  for (const t of map.tiles) {
    if (!isLandPassable(t) || settled(s, t)) continue;
    for (const n of hexNeighbors(t)) {
      const nt = map.getTile(n);
      if (nt && isLandPassable(nt) && !settled(s, n) && ok(t.terrain, nt.terrain)) return [{ q: t.q, r: t.r }, n];
    }
  }
  throw new Error("no tile pair");
}

function atWar(s: GameState, warbands: Warband[]): GameState {
  const war = declareWar(s.diplomaticRelations, [], "a", "b", s.turn, { push: () => 0 });
  return { ...s, diplomaticRelations: war.relations, warbands };
}

function duel(mine = 120, theirs = 60): GameState {
  const s = baseState();
  const open = (t: string) => !t.includes("FOREST");
  const [x, y] = findPair(s, (a, b) => open(a) && open(b));
  return atWar(s, [band("wa", "a", x, ["SPEARMEN"], mine), band("wb", "b", y, ["SPEARMEN"], theirs)]);
}

const attack = (extra: Partial<GameCommand> = {}): GameCommand =>
  ({ type: "ATTACK_WARBAND", factionId: "a", attackerWarbandId: "wa", defenderWarbandId: "wb", ...extra }) as GameCommand;

const run = (s: GameState, cmds: GameCommand[]) => applyTurnBatch(s, { turn: s.turn, commands: cmds }, map);

function fieldInput(): LandBattleInput {
  const s = baseState();
  const open = (t: string) => !t.includes("FOREST");
  const [x, y] = findPair(s, (a, b) => open(a) && open(b));
  const st = atWar(s, [
    band("wa", "a", x, ["SPEARMEN", "ARCHERS"]),
    band("wb", "b", y, ["HIRD_WARRIORS", "ARCHERS", "SPEARMEN"])
  ]);
  return buildWarbandBattleInput(st, "wa", "wb", map);
}

describe("M22 bot battle plans", () => {
  it("gives every personality a valid, deterministic deployment for the enemy side", () => {
    const input = fieldInput();
    for (const p of BOT_PERSONALITIES) {
      const plan = applyBotBattlePlan(input, 1, p);
      expect(plan).toEqual(applyBotBattlePlan(input, 1, p));
      expect(plan.attackers.map((r) => [r.id, r.order])).toEqual(input.attackers.map((r) => [r.id, r.order]));
      const ambush = isAmbushing(plan.terrain, plan.defenderDoctrine);
      for (const r of plan.defenders) expect(inDeployZone(1, ambush, r.x!, r.y!)).toBe(true);
    }
  });

  it("matches doctrines and orders to personality", () => {
    const input = fieldInput();
    const berserk = applyBotBattlePlan(input, 1, "BERSERKER_RAIDER");
    expect(berserk.defenderDoctrine).toBe("WEDGE_CHARGE");
    expect(berserk.defenders.map((r) => r.order)).toEqual(["FLANK", "SKIRMISH", "FLANK"]);
    const steady = applyBotBattlePlan(input, 1, "STEADFAST_BUILDER");
    expect(steady.defenderDoctrine).toBe("SHIELD_WALL");
    expect(steady.defenders.map((r) => r.order)).toEqual(["HOLD", "FOCUS_RANGED", "HOLD"]);
    expect(applyBotBattlePlan(input, 0, "MERCHANT_JARL").attackerDoctrine).toBe("HIT_AND_RUN");
  });

  it("holds a shield wall on defense unless the bot is aggressive", () => {
    const input = fieldInput();
    for (const p of ["MERCHANT_JARL", "CUNNING_OPPORTUNIST", "STEADFAST_BUILDER"] as const) {
      const plan = applyBotBattlePlan(input, 1, p);
      expect(plan.defenderDoctrine).toBe("SHIELD_WALL");
      expect(plan.defenders.map((r) => r.order)).toEqual(["HOLD", "FOCUS_RANGED", "HOLD"]);
    }
    const zealot = applyBotBattlePlan(input, 1, "FAITH_ZEALOT");
    expect(zealot.defenderDoctrine).toBe("WEDGE_CHARGE");
    expect(zealot.defenders.map((r) => r.order)).toEqual(["FLANK", "FOCUS_RANGED", "FLANK"]);
  });

  it("falls back from Hit and Run without bows and ambushes from dense forest when cunning", () => {
    const input = fieldInput();
    const noBows = { ...input, attackers: input.attackers.filter((r) => r.kind !== "ARCHERS") };
    expect(applyBotBattlePlan(noBows, 0, "MERCHANT_JARL").attackerDoctrine).toBe("SHIELD_WALL");
    const forest = applyBotBattlePlan({ ...input, terrain: "DENSE_FOREST" }, 1, "CUNNING_OPPORTUNIST");
    expect(forest.defenderDoctrine).toBe("FOREST_AMBUSH");
  });

  it("re-plans positions the player had set on that side", () => {
    const input = fieldInput();
    const moved = { ...input, defenders: input.defenders.map((r, i) => ({ ...r, x: 23, y: i })) };
    expect(applyBotBattlePlan(moved, 1, "STEADFAST_BUILDER")).toEqual(applyBotBattlePlan(input, 1, "STEADFAST_BUILDER"));
  });
});

describe("M22 ATTACK_WARBAND", () => {
  it("resolves like auto-resolve, spends MP and reports the battle", () => {
    const s = duel();
    const expected = autoResolveLandBattle(buildWarbandBattleInput(s, "wa", "wb", map));
    const viaApply = run(s, [
      {
        type: "APPLY_WARBAND_BATTLE",
        factionId: "a",
        attackerWarbandId: "wa",
        defenderWarbandId: "wb",
        result: expected
      }
    ]);
    const res = run(s, [attack()]);
    expect(res.state.warbands).toEqual(viaApply.state.warbands);
    expect(res.events.some((e) => e.kind === "BATTLE_RESOLVED")).toBe(true);
  });

  it("rejects non-adjacent targets and attackers without MP", () => {
    const s = duel();
    const far = map.tiles.find(
      (t) => isLandPassable(t) && !settled(s, t) && Math.abs(t.q - s.warbands[1]!.coord.q) > 4
    )!;
    const away = { ...s, warbands: [s.warbands[0]!, { ...s.warbands[1]!, coord: { q: far.q, r: far.r } }] };
    expect(() => run(away, [attack()])).toThrow();
    const tired = { ...s, warbands: [{ ...s.warbands[0]!, remainingMp: 0 }, s.warbands[1]!] };
    expect(() => run(tired, [attack()])).toThrow();
  });

  it("rejects attacks on a warband standing in a hold", () => {
    const s = duel();
    const hold = s.settlements.find((x) => x.factionId === "b")!;
    const next = hexNeighbors(hold.coord).find((n) => {
      const t = map.getTile(n);
      return t && isLandPassable(t) && !settled(s, n);
    })!;
    const st = { ...s, warbands: [{ ...s.warbands[0]!, coord: next }, { ...s.warbands[1]!, coord: hold.coord }] };
    expect(() => run(st, [attack()])).toThrow();
  });

  it("blocks attacks under an alliance and declares war when not yet at war", () => {
    const s = duel();
    const allied = {
      ...s,
      diplomaticRelations: s.diplomaticRelations.map((r) => ({ ...r, status: "NEUTRAL", treaties: ["ALLIANCE"] }))
    } as GameState;
    expect(() => run(allied, [attack()])).toThrow(/Alliance/);
    const neutral = {
      ...s,
      diplomaticRelations: s.diplomaticRelations.map((r) => ({ ...r, status: "NEUTRAL", treaties: [] }))
    } as GameState;
    const res = run(neutral, [attack()]);
    expect(res.state.diplomaticRelations.some((r) => r.status === "WAR")).toBe(true);
  });

  it("lets a warband move and then attack in the same batch", () => {
    const s = duel();
    const wb = s.warbands[1]!;
    const ring = hexNeighbors(wb.coord).filter((n) => {
      const t = map.getTile(n);
      return t && isLandPassable(t) && !settled(s, n);
    });
    const start = ring.find((n) => n.q !== s.warbands[0]!.coord.q || n.r !== s.warbands[0]!.coord.r)!;
    const startTile = hexNeighbors(start).find((n) => {
      const t = map.getTile(n);
      return t && isLandPassable(t) && !settled(s, n) && hexNeighbors(wb.coord).every((m) => m.q !== n.q || m.r !== n.r) && (n.q !== wb.coord.q || n.r !== wb.coord.r);
    })!;
    const st = { ...s, warbands: [{ ...s.warbands[0]!, coord: startTile }, wb] };
    const res = run(st, [attack(), { type: "MOVE_WARBAND", factionId: "a", warbandId: "wa", path: [startTile, start] } as GameCommand]);
    expect(res.events.some((e) => e.kind === "BATTLE_RESOLVED")).toBe(true);
  });
});

describe("M22 multiplayer wire", () => {
  const reveal = (command: unknown): unknown => ({
    protocolVersion: MP_PROTOCOL_VERSION,
    roomId: "ROOM01",
    type: "TURN_REVEAL",
    turn: 1,
    peerId: "peer-alpha",
    factionId: "a",
    commands: [command],
    nonce: "nonce-0123456789abcdef"
  });

  it("bumps the protocol for the new command", () => {
    expect(MP_PROTOCOL_VERSION).toBe(4);
  });

  it("accepts ATTACK_WARBAND and rejects malformed ones", () => {
    expect(validateWireMessage(reveal(attack()))).not.toBeNull();
    expect(validateWireMessage(reveal({ ...attack(), extra: 1 }))).toBeNull();
    expect(validateWireMessage(reveal({ ...attack(), defenderWarbandId: 3 }))).toBeNull();
    expect(validateWireMessage(reveal({ ...attack(), attackerWarbandId: "x".repeat(200) }))).toBeNull();
  });

});
