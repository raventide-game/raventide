import { describe, expect, it } from "vitest";
import {
  applyCommand,
  applyTurnBatch,
  awardLordXp,
  buildWarbandBattleInput,
  computeLordCombatBonuses,
  computeWarbandUpkeepSilver,
  createInitialState,
  HexMap,
  hexDistance,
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
});
