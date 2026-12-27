import { describe, expect, it } from "vitest";
import {
  applyCommand,
  applyTurnBatch,
  canBuildFaithBuilding,
  computeWarbandPower,
  createInitialState,
  GAME_VERSION,
  getWinterDisaster,
  HexMap,
  hexNeighbors,
  isWaterTerrain,
  TRAINING_CAP_YARD,
  TREATY_SPECS,
  TWIN_FJORDS_MAP,
  type GameState,
  type TurnEvent
} from "../index.js";
import { applyRegimentLosses, pruneDeadRegiments } from "../systems/expeditions.js";
import { applyWinterDisaster } from "../systems/winter.js";

const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);
const BJORN = "clan-bjorn";

function baseState(seed = 91001): GameState {
  return createInitialState(
    {
      seed,
      mapId: "twin-fjords",
      factions: [
        { id: BJORN, name: "Clan Bjorn", isHuman: true },
        { id: "clan-astrid", name: "Clan Astrid", isHuman: false, botPersonality: "MERCHANT_JARL" }
      ]
    },
    map
  );
}

describe("R11 Gameplay & Systems Balance", () => {
  it("blocks HOUSES construction, HOUSES thrall growth, and SELL_THRALLS for Christian realms", () => {
    const base = baseState();
    const bjornFaction = base.factions.find((f) => f.id === BJORN)!;
    const christianFaction = {
      ...bjornFaction,
      religion: { ...bjornFaction.religion, faithPath: "CHRISTIAN" as const }
    };
    expect(canBuildFaithBuilding(christianFaction.religion, "HOUSES", 1).allowed).toBe(false);

    const hold = base.settlements.find((s) => s.factionId === BJORN && s.isCapital)!;
    const stateWithThralls: GameState = {
      ...base,
      factions: base.factions.map((f) => (f.id === BJORN ? christianFaction : f)),
      settlements: base.settlements.map((s) =>
        s.id === hold.id
          ? {
              ...s,
              thralls: 5,
              buildings: [{ kind: "HOUSES", tier: 1, masteryXp: 0, idleTurns: 0 }]
            }
          : s
      )
    };
    expect(() =>
      applyCommand(
        stateWithThralls,
        { type: "SELL_THRALLS", factionId: BJORN, settlementId: hold.id, count: 2 },
        map
      )
    ).toThrow(/Christian/i);

    // Monthly resolution must not grow new thralls from HOUSES for Christian realms
    const after = applyTurnBatch(stateWithThralls, { turn: stateWithThralls.turn, commands: [] }, map).state;
    const afterHold = after.settlements.find((s) => s.id === hold.id)!;
    expect(afterHold.thralls).toBeLessThanOrEqual(5);
  });

  it("prevents immortal 4-man scout regiments in storms and denies EXPLORE treasure/XP when no new tiles are revealed", () => {
    const base = baseState(91002);
    const scout = base.warbands.find((w) => w.factionId === BJORN && w.regiments.length === 1)!;
    const tinyScout = {
      ...scout,
      regiments: [{ ...scout.regiments[0]!, count: 4 }]
    };
    const afterStorm = applyRegimentLosses(tinyScout, 20);
    expect(afterStorm.regiments[0]!.count).toBeLessThan(4);

    // Park an embarked warband on a fully explored map and run EXPLORE across 10 seeds:
    // must never grant treasure silver/renown or Lord XP when zero new tiles are discovered
    const allTileIndices = map.tiles.map((_, idx) => idx);
    const capital = base.settlements.find((s) => s.factionId === BJORN && s.isCapital)!;
    const adjWater = hexNeighbors(capital.coord).find((c) => {
      const t = map.getTile(c);
      return t !== undefined && isWaterTerrain(t.terrain);
    })!;
    const hird = base.warbands.find((w) => w.factionId === BJORN && w.commander !== undefined)!;
    for (let seed = 1; seed <= 12; seed++) {
      const s = baseState(seed);
      const patched: GameState = {
        ...s,
        exploredByFaction: { ...s.exploredByFaction, [BJORN]: allTileIndices },
        warbands: s.warbands.map((w) =>
          w.id === hird.id
            ? { ...w, coord: adjWater, embarked: true, expedition: { kind: "EXPLORE", startedTurn: s.turn } }
            : w
        )
      };
      const beforeLordXp = hird.commander!.xp;
      const res = applyTurnBatch(patched, { turn: patched.turn, commands: [] }, map);
      const afterHird = res.state.warbands.find((w) => w.id === hird.id);
      if (afterHird?.commander) {
        // Only the +10 passive per-turn Lord XP is awarded, zero expedition XP on already-explored sea
        expect(afterHird.commander.xp).toBe(beforeLordXp + 10);
      }
      expect(res.events.some((e) => e.kind === "EXPEDITION_DISCOVERY")).toBe(false);
      expect(res.events.some((e) => /returned with treasure/i.test(e.message))).toBe(false);
    }
  });

  it("caps Lord passive campaign XP at TRAINING_CAP_YARD instead of pushing regiments to Rank 5 without combat", () => {
    const base = baseState(91003);
    const hird = base.warbands.find((w) => w.factionId === BJORN && w.commander !== undefined)!;
    let state: GameState = {
      ...base,
      warbands: base.warbands.map((w) =>
        w.id === hird.id
          ? {
              ...w,
              commander: { ...w.commander!, archetype: "SEIDR_SKALD", skills: { RED_VETERAN_DRILL: 2 } },
              regiments: w.regiments.map((r) => ({ ...r, xp: TRAINING_CAP_YARD, turnsSinceCombat: 0 }))
            }
          : w
      )
    };
    for (let i = 0; i < 6; i++) {
      state = applyTurnBatch(state, { turn: state.turn, commands: [] }, map).state;
    }
    const afterHird = state.warbands.find((w) => w.id === hird.id)!;
    for (const r of afterHird.regiments) {
      expect(r.xp).toBe(TRAINING_CAP_YARD);
    }
  });

  it("exempts ENCAMP warbands from blizzard losses and attaches factionId to BLIZZARD/HARD_FROST events", () => {
    const base = baseState(91004);
    // Find a seed/year/month where BLIZZARD fires
    let blizzardYear = 1;
    let blizzardMonth = 9;
    let found = false;
    for (let y = 1; y <= 30 && !found; y++) {
      for (const m of [9, 10, 11]) {
        if (getWinterDisaster(base.seed, y, m) === "BLIZZARD") {
          blizzardYear = y;
          blizzardMonth = m;
          found = true;
          break;
        }
      }
    }
    expect(found).toBe(true);
    // Place two far-away warbands: one MARCH (takes losses), one ENCAMP (immune)
    const farTile = map.tiles.find(
      (t) =>
        !isWaterTerrain(t.terrain) &&
        t.terrain !== "MOUNTAINS" &&
        base.settlements.every((s) => Math.abs(s.coord.q - t.q) + Math.abs(s.coord.r - t.r) > 6)
    )!;
    const factionMap = new Map(base.factions.map((f) => [f.id, f]));
    const hird = base.warbands.find((w) => w.factionId === BJORN && w.regiments.length >= 2)!;
    const encamped = { ...hird, id: "wb-encamp", coord: { q: farTile.q, r: farTile.r }, stance: "ENCAMP" as const };
    const marching = { ...hird, id: "wb-march", coord: { q: farTile.q, r: farTile.r }, stance: "MARCH" as const };
    const warbands = [encamped, marching];
    const events: TurnEvent[] = [];
    applyWinterDisaster(
      { seed: base.seed, year: blizzardYear, monthIndex: blizzardMonth, turn: 10 },
      factionMap,
      [...base.settlements],
      warbands,
      [],
      events
    );
    expect(warbands[0]!.regiments.map((r) => r.count)).toEqual(encamped.regiments.map((r) => r.count));
    expect(warbands[1]!.regiments[0]!.count).toBeLessThan(marching.regiments[0]!.count);
    const blizEvent = events.find((e) => e.kind === "BLIZZARD");
    expect(blizEvent?.factionId).toBe(BJORN);
  });

  it("accounts for regiment XP ranks in computeWarbandPower and matches PEACE_TRUCE_TURNS & GAME_VERSION", () => {
    const rookie = computeWarbandPower({
      regiments: [{ kind: "HUSKARLS", count: 60, gearTier: 0, xp: 0 }]
    });
    const veteran = computeWarbandPower({
      regiments: [{ kind: "HUSKARLS", count: 60, gearTier: 0, xp: 700 }]
    });
    expect(veteran).toBeGreaterThan(rookie);
    expect(TREATY_SPECS.PEACE_TREATY.description).toContain("45-turn truce");
    expect(GAME_VERSION).toBe("0.11.0-alpha");
  });

  it("prunes dead 0-count regiments and drops empty warbands after blizzard losses", () => {
    const base = baseState(91005);
    const factionMap = new Map(base.factions.map((f) => [f.id, f]));
    let blizzardYear = 1;
    let blizzardMonth = 9;
    let found = false;
    for (let y = 1; y <= 30 && !found; y++) {
      for (const m of [9, 10, 11]) {
        if (getWinterDisaster(base.seed, y, m) === "BLIZZARD") {
          blizzardYear = y;
          blizzardMonth = m;
          found = true;
          break;
        }
      }
    }
    expect(found).toBe(true);
    const farTile = map.tiles.find(
      (t) =>
        !isWaterTerrain(t.terrain) &&
        t.terrain !== "MOUNTAINS" &&
        base.settlements.every((s) => Math.abs(s.coord.q - t.q) + Math.abs(s.coord.r - t.r) > 6)
    )!;
    const hird = base.warbands.find((w) => w.factionId === BJORN)!;
    const tinyWarband = {
      ...hird,
      id: "wb-tiny",
      coord: { q: farTile.q, r: farTile.r },
      stance: "MARCH" as const,
      regiments: [{ ...hird.regiments[0]!, count: 1 }]
    };
    const warbands = [tinyWarband];
    const events: TurnEvent[] = [];
    applyWinterDisaster(
      { seed: base.seed, year: blizzardYear, monthIndex: blizzardMonth, turn: 10 },
      factionMap,
      [...base.settlements],
      warbands,
      [],
      events
    );
    expect(warbands).toHaveLength(0);

    // Direct pruneDeadRegiments strips 0-count entries while preserving survivors
    const mixed = {
      ...hird,
      regiments: [
        { ...hird.regiments[0]!, count: 0 },
        { ...hird.regiments[0]!, id: "reg-alive", count: 5 }
      ]
    };
    const pruned = pruneDeadRegiments(mixed);
    expect(pruned?.regiments.map((r) => r.id)).toEqual(["reg-alive"]);
    expect(
      pruneDeadRegiments({
        ...hird,
        regiments: [{ ...hird.regiments[0]!, count: 0 }]
      })
    ).toBeNull();
  });
});
