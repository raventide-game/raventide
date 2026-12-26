import { describe, expect, it } from "vitest";
import {
  applyCommand,
  applyTurnBatch,
  awardLordXp,
  BOARD_UNIT_STATS,
  buildWarbandBattleInput,
  computeBattleStrengths,
  computeLordCombatBonuses,
  computeWarbandUpkeepSilver,
  createInitialState,
  HexMap,
  hexDistance,
  hexNeighbors,
  isAmbushing,
  isLandPassable,
  isValidGameState,
  LORD_ARCHETYPE_SPECS,
  LORD_RECRUIT_COST,
  LORD_SKILL_SPECS,
  MAX_LORD_LEVEL,
  TWIN_FJORDS_MAP,
  validateWireMessage,
  type GameCommand,
  type GameState,
  type Settlement,
  type Warband
} from "../index.js";

const twinFjords = HexMap.fromDefinition(TWIN_FJORDS_MAP);
const BJORN = "clan-bjorn";
const HIRD = "clan-bjorn-hird";
const SCOUT = "clan-bjorn-scout";

function newState(): GameState {
  return createInitialState(
    {
      seed: 20261,
      mapId: "twin-fjords",
      factions: [
        { id: BJORN, name: "Clan Bjorn", isHuman: true },
        { id: "clan-astrid", name: "Clan Astrid", isHuman: false, botPersonality: "BERSERKER_RAIDER" }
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

describe("Lords, skill trees, stances, replenishment, and upkeep", () => {
  it("gives the starting Hird a Level 1 Warlord with 1 initial skill point", () => {
    const state = newState();
    const lord = wb(state, HIRD).commander;
    expect(lord).toBeDefined();
    expect(lord!.archetype).toBe("WARLORD");
    expect(lord!.level).toBe(1);
    expect(lord!.xp).toBe(0);
    expect(lord!.skillPoints).toBe(1);
    expect(lord!.skills).toEqual({});
    expect(isValidGameState(state)).toBe(true);
  });

  it("recruits a new Lord-led army at a friendly hold and appoints Lords to leaderless bands", () => {
    const base = newState();
    const cap = capitalOf(base);
    const silverBefore = base.factions.find((f) => f.id === BJORN)!.treasury.silver;
    const afterRecruit = apply(base, {
      type: "RECRUIT_LORD",
      factionId: BJORN,
      settlementId: cap.id,
      archetype: "SHIELDMAIDEN_CAPTAIN"
    });
    const spawned = afterRecruit.warbands.find(
      (w) => w.factionId === BJORN && !base.warbands.some((b) => b.id === w.id)
    )!;
    expect(spawned).toBeDefined();
    expect(spawned.commander?.archetype).toBe("SHIELDMAIDEN_CAPTAIN");
    expect(spawned.commander?.skillPoints).toBe(1);
    expect(spawned.regiments).toHaveLength(1);
    expect(hexDistance(spawned.coord, cap.coord)).toBeLessThanOrEqual(1);
    expect(afterRecruit.factions.find((f) => f.id === BJORN)!.treasury.silver).toBe(
      silverBefore - LORD_RECRUIT_COST.silver
    );
    expect(isValidGameState(afterRecruit)).toBe(true);

    // Appoint a Lord to the leaderless starting scout band (which starts adjacent to capital)
    const afterAppoint = apply(base, {
      type: "APPOINT_LORD",
      factionId: BJORN,
      warbandId: SCOUT,
      settlementId: cap.id,
      archetype: "RAIDER_CAPTAIN"
    });
    expect(wb(afterAppoint, SCOUT).commander?.archetype).toBe("RAIDER_CAPTAIN");
    expect(wb(afterAppoint, SCOUT).commander?.bonusVision).toBeGreaterThanOrEqual(1);
    expect(isValidGameState(afterAppoint)).toBe(true);
  });

  it("unlocks skills across Blue, Red, and Yellow lines respecting tier prerequisites and applies bonuses", () => {
    const base = newState();
    const hirdBefore = wb(base, HIRD);

    // Tier 2 skill requires 2 points in that line first
    expect(() =>
      apply(base, { type: "UNLOCK_LORD_SKILL", factionId: BJORN, warbandId: HIRD, skillId: "BLUE_QUARTERMASTER" })
    ).toThrow(/requires 2/i);

    // Unlock Route Marcher (Tier 1 Blue)
    const afterBlue1 = apply(base, {
      type: "UNLOCK_LORD_SKILL",
      factionId: BJORN,
      warbandId: HIRD,
      skillId: "BLUE_ROUTE_MARCHER"
    });
    const hirdAfter = wb(afterBlue1, HIRD);
    expect(hirdAfter.commander!.skillPoints).toBe(0);
    expect(hirdAfter.commander!.skills.BLUE_ROUTE_MARCHER).toBe(1);
    expect(hirdAfter.maxMp).toBe(hirdBefore.maxMp + 5);
    expect(isValidGameState(afterBlue1)).toBe(true);

    // Cannot spend when 0 skill points left
    expect(() =>
      apply(afterBlue1, {
        type: "UNLOCK_LORD_SKILL",
        factionId: BJORN,
        warbandId: HIRD,
        skillId: "RED_SHIELDWALL"
      })
    ).toThrow(/no unspent skill points/i);

    // Grant XP to level up and test Red/Yellow combat bonuses feeding into buildWarbandBattleInput
    const leveledLord = awardLordXp(hirdAfter.commander!, 500).lord;
    expect(leveledLord.level).toBeGreaterThanOrEqual(3);
    expect(leveledLord.skillPoints).toBeGreaterThanOrEqual(2);

    const stateWithPoints: GameState = {
      ...afterBlue1,
      warbands: afterBlue1.warbands.map((w) => (w.id === HIRD ? { ...w, commander: leveledLord } : w))
    };
    const withRed = apply(stateWithPoints, {
      type: "UNLOCK_LORD_SKILL",
      factionId: BJORN,
      warbandId: HIRD,
      skillId: "RED_SHIELDWALL"
    });
    const withRedAndYellow = apply(withRed, {
      type: "UNLOCK_LORD_SKILL",
      factionId: BJORN,
      warbandId: HIRD,
      skillId: "YELLOW_IRON_SINEW"
    });

    const bonuses = computeLordCombatBonuses(wb(withRedAndYellow, HIRD).commander, "HIRD_WARRIORS", true);
    expect(bonuses.defenseBonusPct).toBeGreaterThan(0);
    expect(bonuses.attackBonusPct).toBeGreaterThan(0);

    const enemyId = withRedAndYellow.warbands.find((w) => w.factionId !== BJORN)!.id;
    const battleInput = buildWarbandBattleInput(withRedAndYellow, HIRD, enemyId, twinFjords);
    expect(battleInput.attackers[0]!.attackBonusPct).toBeGreaterThan(0);
    expect(battleInput.attackers[0]!.defenseBonusPct).toBeGreaterThan(0);
  });

  it("caps Lord level at MAX_LORD_LEVEL and awards passive turn XP", () => {
    const state = newState();
    const lord = wb(state, HIRD).commander!;
    const maxed = awardLordXp(lord, 1_000_000).lord;
    expect(maxed.level).toBe(MAX_LORD_LEVEL);
    expect(Object.keys(LORD_SKILL_SPECS)).toHaveLength(15);
    expect(Object.keys(LORD_ARCHETYPE_SPECS)).toHaveLength(4);

    const next = advance(state, 1);
    expect(wb(next, HIRD).commander!.xp).toBeGreaterThan(0);
  });

  it("supports Total War army stances (Forced March, Encamp, Field Drill, Ambush) and replenishment", () => {
    const base = newState();
    const hird0 = wb(base, HIRD);

    // Forced March increases MP by 35%
    const forced = apply(base, {
      type: "SET_WARBAND_STANCE",
      factionId: BJORN,
      warbandId: HIRD,
      stance: "FORCED_MARCH"
    });
    expect(wb(forced, HIRD).stance).toBe("FORCED_MARCH");
    expect(wb(forced, HIRD).remainingMp).toBeGreaterThan(hird0.remainingMp);

    // Encamp uses 50% MP and heals damaged regiments
    const damaged: GameState = {
      ...base,
      warbands: base.warbands.map((w) =>
        w.id === HIRD
          ? { ...w, regiments: w.regiments.map((r, i) => (i === 0 ? { ...r, count: 40 } : r)) }
          : w
      )
    };
    const encamped = apply(damaged, {
      type: "SET_WARBAND_STANCE",
      factionId: BJORN,
      warbandId: HIRD,
      stance: "ENCAMP"
    });
    expect(wb(encamped, HIRD).stance).toBe("ENCAMP");
    const afterTurn = advance(encamped, 1);
    expect(wb(afterTurn, HIRD).regiments[0]!.count).toBeGreaterThan(40);

    // Field Drill stance syncs with fieldDrill flag
    const drilling = apply(base, {
      type: "SET_WARBAND_STANCE",
      factionId: BJORN,
      warbandId: HIRD,
      stance: "FIELD_DRILL"
    });
    expect(wb(drilling, HIRD).fieldDrill).toBe(true);
    expect(wb(drilling, HIRD).remainingMp).toBe(0);
  });

  it("charges silver upkeep for evolved units reduced by Quartermaster and supports disbanding regiments", () => {
    const base = newState();
    const hird = wb(base, HIRD);
    const withElite: Warband = {
      ...hird,
      regiments: [
        ...hird.regiments,
        {
          id: "elite-1",
          kind: "HUSKARLS",
          count: 60,
          maxCount: 60,
          xp: 0,
          gearTier: 0,
          turnsSinceCombat: 0,
          peakRank: 1
        }
      ]
    };
    expect(computeWarbandUpkeepSilver(hird)).toBe(0);
    expect(computeWarbandUpkeepSilver(withElite)).toBe(5);

    const discounted: Warband = {
      ...withElite,
      commander: {
        ...withElite.commander!,
        skills: { BLUE_ROUTE_MARCHER: 2, BLUE_QUARTERMASTER: 2 }
      }
    };
    expect(computeWarbandUpkeepSilver(discounted)).toBeLessThan(5);

    const stateWithElite: GameState = {
      ...base,
      warbands: base.warbands.map((w) => (w.id === HIRD ? withElite : w))
    };
    const disbanded = apply(stateWithElite, {
      type: "DISBAND_REGIMENT",
      factionId: BJORN,
      warbandId: HIRD,
      regimentId: "elite-1"
    });
    expect(wb(disbanded, HIRD).regiments.some((r) => r.id === "elite-1")).toBe(false);
  });

  it("validates new Lord and stance commands over the multiplayer wire protocol", () => {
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
      reveal({ type: "RECRUIT_LORD", factionId: BJORN, settlementId: "s1", archetype: "WARLORD" })
    ).not.toBeNull();
    expect(
      reveal({ type: "RECRUIT_LORD", factionId: BJORN, settlementId: "s1", archetype: "BOGUS" })
    ).toBeNull();
    expect(
      reveal({ type: "UNLOCK_LORD_SKILL", factionId: BJORN, warbandId: HIRD, skillId: "BLUE_ROUTE_MARCHER" })
    ).not.toBeNull();
    expect(
      reveal({ type: "UNLOCK_LORD_SKILL", factionId: BJORN, warbandId: HIRD, skillId: "BOGUS" })
    ).toBeNull();
    expect(
      reveal({ type: "SET_WARBAND_STANCE", factionId: BJORN, warbandId: HIRD, stance: "ENCAMP" })
    ).not.toBeNull();
    expect(
      reveal({ type: "SET_WARBAND_STANCE", factionId: BJORN, warbandId: HIRD, stance: "FLYING" })
    ).toBeNull();
    expect(
      reveal({ type: "DISBAND_REGIMENT", factionId: BJORN, warbandId: HIRD, regimentId: "r1" })
    ).not.toBeNull();
  });

  it("blocks stance-dancing MP exploits, enforces Encamp 50% MP from any stance, and prevents split stance bypass", () => {
    const base = newState();
    const hird0 = wb(base, HIRD);
    const startMp = hird0.remainingMp;

    // MARCH -> FORCED_MARCH -> MARCH -> FORCED_MARCH must conserve exact MP (zero infinite MP)
    const fm1 = apply(base, { type: "SET_WARBAND_STANCE", factionId: BJORN, warbandId: HIRD, stance: "FORCED_MARCH" });
    const fmMp1 = wb(fm1, HIRD).remainingMp;
    expect(fmMp1).toBeGreaterThan(startMp);
    const backMarch = apply(fm1, { type: "SET_WARBAND_STANCE", factionId: BJORN, warbandId: HIRD, stance: "MARCH" });
    expect(wb(backMarch, HIRD).remainingMp).toBe(startMp);
    const fm2 = apply(backMarch, { type: "SET_WARBAND_STANCE", factionId: BJORN, warbandId: HIRD, stance: "FORCED_MARCH" });
    expect(wb(fm2, HIRD).remainingMp).toBe(fmMp1);

    // Exhausted warband (0 MP) cannot enter FORCED_MARCH, AMBUSH, or ENCAMP
    const zeroMp: GameState = {
      ...base,
      warbands: base.warbands.map((w) => (w.id === HIRD ? { ...w, remainingMp: 0 } : w))
    };
    expect(() =>
      apply(zeroMp, { type: "SET_WARBAND_STANCE", factionId: BJORN, warbandId: HIRD, stance: "FORCED_MARCH" })
    ).toThrow();
    expect(() =>
      apply(zeroMp, { type: "SET_WARBAND_STANCE", factionId: BJORN, warbandId: HIRD, stance: "AMBUSH" })
    ).toThrow();
    expect(() =>
      apply(zeroMp, { type: "SET_WARBAND_STANCE", factionId: BJORN, warbandId: HIRD, stance: "ENCAMP" })
    ).toThrow();

    // AMBUSH with <50% MP cannot switch into ENCAMP
    const lowAmbush: GameState = {
      ...base,
      warbands: base.warbands.map((w) =>
        w.id === HIRD ? { ...w, stance: "AMBUSH", remainingMp: 5 } : w
      )
    };
    expect(() =>
      apply(lowAmbush, { type: "SET_WARBAND_STANCE", factionId: BJORN, warbandId: HIRD, stance: "ENCAMP" })
    ).toThrow(/50%/);

    // Splitting from FORCED_MARCH preserves FORCED_MARCH stance on the new warband
    const adjLand = hexNeighbors(hird0.coord).find((c) => {
      const tile = twinFjords.getTile(c);
      return tile !== undefined && isLandPassable(tile) && !fm1.warbands.some((w) => hexDistance(w.coord, c) === 0);
    })!;
    const split = apply(fm1, {
      type: "SPLIT_WARBAND",
      factionId: BJORN,
      warbandId: HIRD,
      regimentIds: [hird0.regiments[1]!.id],
      to: adjLand
    });
    const newBand = split.warbands.find((w) => w.factionId === BJORN && w.id !== HIRD)!;
    expect(newBand.stance).toBe("FORCED_MARCH");
  });

  it("orders multi-tier UNLOCK_LORD_SKILL commands by tier in applyTurnBatch and enforces strict save validation", () => {
    const base = newState();
    // Give Lord enough XP to reach Level 4 (360 XP -> 4 SP total)
    const leveled: GameState = {
      ...base,
      warbands: base.warbands.map((w) =>
        w.id === HIRD && w.commander
          ? { ...w, commander: { ...w.commander, xp: 360, level: 4, skillPoints: 4 } }
          : w
      )
    };

    // Submit Tier 2 BLUE_FIELD_MEDIC alongside Tier 1 BLUE_ROUTE_MARCHER x2 in same turn batch
    // Alphabetically BLUE_FIELD_MEDIC < BLUE_ROUTE_MARCHER, so tier sorting must put Tier 1 first!
    const batched = applyTurnBatch(
      leveled,
      {
        turn: leveled.turn,
        commands: [
          { type: "UNLOCK_LORD_SKILL", factionId: BJORN, warbandId: HIRD, skillId: "BLUE_FIELD_MEDIC" },
          { type: "UNLOCK_LORD_SKILL", factionId: BJORN, warbandId: HIRD, skillId: "BLUE_ROUTE_MARCHER" },
          { type: "UNLOCK_LORD_SKILL", factionId: BJORN, warbandId: HIRD, skillId: "BLUE_MUSTER_MASTER" }
        ]
      },
      twinFjords
    );
    const cmd = wb(batched.state, HIRD).commander!;
    expect(cmd.skills.BLUE_ROUTE_MARCHER).toBe(1);
    expect(cmd.skills.BLUE_MUSTER_MASTER).toBe(1);
    expect(cmd.skills.BLUE_FIELD_MEDIC).toBe(1);

    // Save validation rejects forged level/xp mismatch and forged Tier 2 without Tier 1
    const forgedLevel: GameState = {
      ...base,
      warbands: base.warbands.map((w) =>
        w.id === HIRD && w.commander
          ? { ...w, commander: { ...w.commander, xp: 0, level: 10, skillPoints: 10 } }
          : w
      )
    };
    expect(isValidGameState(forgedLevel)).toBe(false);

    const forgedTier2: GameState = {
      ...base,
      warbands: base.warbands.map((w) =>
        w.id === HIRD && w.commander
          ? {
              ...w,
              commander: {
                ...w.commander,
                xp: 520,
                level: 5,
                skillPoints: 2,
                skills: { BLUE_QUARTERMASTER: 3 }
              }
            }
          : w
      )
    };
    expect(isValidGameState(forgedTier2)).toBe(false);
  });

  it("wires FORCED_MARCH exhaustion, ENCAMP fortifications, and AMBUSH stance into field battles", () => {
    const base = newState();
    const hird = wb(base, HIRD);
    const enemy = base.warbands.find((w) => w.factionId !== BJORN)!;
    const adjLand = hexNeighbors(hird.coord).find((c) => {
      const tile = twinFjords.getTile(c);
      return tile !== undefined && isLandPassable(tile);
    })!;
    const setup: GameState = {
      ...base,
      warbands: base.warbands.map((w) => {
        if (w.id === HIRD) return { ...w, stance: "AMBUSH" };
        if (w.id === enemy.id) return { ...w, coord: adjLand, embarked: false, stance: "FORCED_MARCH" };
        return w;
      })
    };
    const input = buildWarbandBattleInput(setup, HIRD, enemy.id, twinFjords);
    expect(input.defenderExhausted).toBe(true);
    expect(input.attackerAmbushStance).toBe(true);
    expect(input.attackerDoctrine).toBe("FOREST_AMBUSH");

    const encampedSetup: GameState = {
      ...setup,
      warbands: setup.warbands.map((w) => (w.id === enemy.id ? { ...w, stance: "ENCAMP" } : w))
    };
    const encInput = buildWarbandBattleInput(encampedSetup, HIRD, enemy.id, twinFjords);
    expect(encInput.fortificationPct).toBe(15);
    expect(encInput.attackerAmbushStance).toBe(false);
    expect(encInput.defenderExhausted).toBe(false);
  });

  it("closes Forced March drill/transfer bypasses, syncs board/autoResolve combat modifiers, and orders ENCAMP + recruit in batches", () => {
    const base = newState();
    const hird0 = wb(base, HIRD);
    const adjLand = hexNeighbors(hird0.coord).find((c) => {
      const tile = twinFjords.getTile(c);
      return tile !== undefined && isLandPassable(tile) && !base.warbands.some((w) => hexDistance(w.coord, c) === 0);
    })!;

    // FORCED_MARCH -> move 1 tile -> SET_WARBAND_DRILL(true) must be rejected (no MP recharge)
    const fm = apply(base, { type: "SET_WARBAND_STANCE", factionId: BJORN, warbandId: HIRD, stance: "FORCED_MARCH" });
    const fmMoved = apply(fm, { type: "MOVE_WARBAND", factionId: BJORN, warbandId: HIRD, path: [hird0.coord, adjLand] });
    expect(() =>
      apply(fmMoved, { type: "SET_WARBAND_DRILL", factionId: BJORN, warbandId: HIRD, enabled: true })
    ).toThrow(/full movement points/i);

    // FORCED_MARCH warband cannot transfer regiments into a MARCH warband
    const scout = wb(fmMoved, SCOUT);
    const adjScout: GameState = {
      ...fmMoved,
      warbands: fmMoved.warbands.map((w) => (w.id === SCOUT ? { ...w, coord: hird0.coord, embarked: false } : w))
    };
    expect(() =>
      apply(adjScout, {
        type: "TRANSFER_REGIMENTS",
        factionId: BJORN,
        fromWarbandId: HIRD,
        toWarbandId: scout.id,
        regimentIds: [hird0.regiments[1]!.id]
      })
    ).toThrow(/Forced March/i);

    // BOARD_UNIT_STATS.HUSKARLS.speed matches Rust (28) and isAmbushing supports ambush stance in LightForest/Hills
    expect(BOARD_UNIT_STATS.HUSKARLS.speed).toBe(28);
    expect(isAmbushing("LIGHT_FOREST", "FOREST_AMBUSH", false)).toBe(false);
    expect(isAmbushing("LIGHT_FOREST", "FOREST_AMBUSH", true)).toBe(true);
    expect(isAmbushing("HILLS", "FOREST_AMBUSH", true)).toBe(true);

    // computeBattleStrengths reflects defenderExhausted and attackerAmbushStance
    const enemy = base.warbands.find((w) => w.factionId !== BJORN)!;
    const baseBattle = buildWarbandBattleInput(
      {
        ...base,
        warbands: base.warbands.map((w) => (w.id === enemy.id ? { ...w, coord: adjLand, embarked: false } : w))
      },
      HIRD,
      enemy.id,
      twinFjords
    );
    const freshStr = computeBattleStrengths({ ...baseBattle, terrain: "LIGHT_FOREST" });
    const exhStr = computeBattleStrengths({ ...baseBattle, terrain: "LIGHT_FOREST", defenderExhausted: true });
    const ambStr = computeBattleStrengths({
      ...baseBattle,
      terrain: "LIGHT_FOREST",
      attackerDoctrine: "FOREST_AMBUSH",
      attackerAmbushStance: true
    });
    expect(exhStr.defender).toBeLessThan(freshStr.defender);
    expect(ambStr.attacker).toBeGreaterThan(freshStr.attacker);

    // Same-turn AMBUSH -> ENCAMP + RECRUIT_REGIMENT succeeds in applyTurnBatch
    const cap = capitalOf(base);
    const ambushed = apply(base, { type: "SET_WARBAND_STANCE", factionId: BJORN, warbandId: HIRD, stance: "AMBUSH" });
    const batchRes = applyTurnBatch(
      ambushed,
      {
        turn: ambushed.turn,
        commands: [
          { type: "RECRUIT_REGIMENT", factionId: BJORN, warbandId: HIRD, settlementId: cap.id, regimentType: "SCOUTS", count: 1 },
          { type: "SET_WARBAND_STANCE", factionId: BJORN, warbandId: HIRD, stance: "ENCAMP" }
        ]
      },
      twinFjords
    );
    expect(wb(batchRes.state, HIRD).stance).toBe("ENCAMP");
    expect(wb(batchRes.state, HIRD).regiments.some((r) => r.kind === "SCOUTS")).toBe(true);
  });
});
