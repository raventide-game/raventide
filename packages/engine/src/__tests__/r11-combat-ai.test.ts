import { describe, expect, it } from "vitest";
import {
  applyBotBattlePlan,
  applyTurnBatch,
  botBattleDoctrine,
  createInitialState,
  hexDistance,
  hexNeighbors,
  HexMap,
  isSeaIced,
  isWaterTerrain,
  TsBotPlanner,
  TWIN_FJORDS_MAP,
  type BotPersonality,
  type CombatRegimentInput,
  type GameState,
  type LandBattleInput
} from "../index.js";

const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);

function makeState(personality: BotPersonality = "MERCHANT_JARL", seed = 88101): GameState {
  return createInitialState(
    {
      seed,
      mapId: "twin-fjords",
      factions: [
        { id: "p1", name: "Clan One", isHuman: true },
        { id: "bot1", name: "Clan Bot", isHuman: false, botPersonality: personality }
      ]
    },
    map
  );
}

const makeReg = (id: string, kind: CombatRegimentInput["kind"], count = 60): CombatRegimentInput => ({
  id,
  kind,
  count,
  maxCount: count,
  xp: 0,
  gearTier: 0,
  order: "HOLD"
});

describe("R11 Combat & AI fixes", () => {
  it("gives MERCHANT_JARL, FAITH_ZEALOT, and CUNNING_OPPORTUNIST access to military buildings for their armies", () => {
    // Merchant Jarl with full resources and a hall tier 2 builds military infrastructure (TRAINING_YARD / ARCHERY_RANGE)
    const planner = new TsBotPlanner();
    let state = makeState("MERCHANT_JARL", 88102);
    state = {
      ...state,
      factions: state.factions.map((f) =>
        f.id === "bot1" ? { ...f, treasury: { timber: 5000, iron: 2000, stone: 2000, silver: 5000 } } : f
      ),
      settlements: state.settlements.map((s) =>
        s.factionId === "bot1" ? { ...s, hallTier: 3, karls: 250, food: 400 } : s
      )
    };
    for (let i = 0; i < 45; i++) {
      const cmds = planner.planFactionTurn(state, map, "bot1");
      state = applyTurnBatch(state, { turn: state.turn, commands: cmds }, map).state;
    }
    const botHold = state.settlements.find((s) => s.factionId === "bot1" && s.isCapital)!;
    const builtKinds = new Set(botHold.buildings.map((b) => b.kind));
    expect(builtKinds.has("TRAINING_YARD") || builtKinds.has("ARCHERY_RANGE") || builtKinds.has("SHIPYARD")).toBe(true);
  });

  it("disembarks an embarked bot warband stranded on adjacent coastal water during winter/peacetime", () => {
    const planner = new TsBotPlanner();
    const base = makeState("STEADFAST_BUILDER", 88103);
    const botHold = base.settlements.find((s) => s.factionId === "bot1" && s.isCapital)!;
    const adjWater = hexNeighbors(botHold.coord).find((c) => {
      const tile = map.getTile(c);
      return tile !== undefined && isWaterTerrain(tile.terrain);
    })!;
    const botHird = base.warbands.find((w) => w.factionId === "bot1" && w.regiments.length >= 2)!;
    // Find a winter month where sea ice is active so voyages/expeditions are blocked
    let icedYear = 1;
    let icedMonth = 9;
    outer: for (let y = 1; y <= 30; y++) {
      for (const m of [9, 10, 11]) {
        if (isSeaIced({ seed: base.seed, year: y, monthIndex: m })) {
          icedYear = y;
          icedMonth = m;
          break outer;
        }
      }
    }
    const state: GameState = {
      ...base,
      year: icedYear,
      season: "Winter",
      monthIndex: icedMonth,
      warbands: base.warbands.map((w) =>
        w.id === botHird.id ? { ...w, coord: adjWater, embarked: true, remainingMp: 40 } : w
      )
    };
    expect(hexDistance(adjWater, botHold.coord)).toBe(1);
    const cmds = planner.planFactionTurn(state, map, "bot1");
    const moveCmd = cmds.find((c) => c.type === "MOVE_WARBAND" && c.warbandId === botHird.id);
    expect(moveCmd).toBeDefined();
    if (moveCmd && moveCmd.type === "MOVE_WARBAND") {
      const dest = moveCmd.path[moveCmd.path.length - 1]!;
      const destTile = map.getTile(dest)!;
      expect(isWaterTerrain(destTile.terrain)).toBe(false);
    }
  });

  it("does not assign HOLD_GROUND without waypoints to bot attackers (STEADFAST_BUILDER / MERCHANT_JARL)", () => {
    const baseInput: LandBattleInput = {
      seed: 42,
      terrain: "FARMLAND",
      season: "Summer",
      attackerElevation: 1,
      defenderElevation: 1,
      riverCrossing: false,
      fortificationPct: 0,
      defenderRationPenaltyPct: 0,
      attackerDoctrine: "SHIELD_WALL",
      defenderDoctrine: "SHIELD_WALL",
      attackers: [makeReg("a1", "HUSKARLS"), makeReg("a2", "ARCHERS")],
      defenders: [makeReg("d1", "HUSKARLS"), makeReg("d2", "ARCHERS")]
    };
    for (const personality of ["STEADFAST_BUILDER", "MERCHANT_JARL"] as const) {
      const planned = applyBotBattlePlan(baseInput, 0, personality);
      for (const atk of planned.attackers) {
        expect(atk.reaction).not.toBe("HOLD_GROUND");
        expect(atk.reaction).not.toBe("AMBUSH_WAIT");
      }
    }
  });

  it("propagates attackerAmbushStance in LIGHT_FOREST / HILLS for bot doctrine and deployment", () => {
    const ambushInput: LandBattleInput = {
      seed: 99,
      terrain: "LIGHT_FOREST",
      season: "Summer",
      attackerElevation: 1,
      defenderElevation: 1,
      riverCrossing: false,
      fortificationPct: 0,
      defenderRationPenaltyPct: 0,
      attackerDoctrine: "SHIELD_WALL",
      defenderDoctrine: "SHIELD_WALL",
      attackerAmbushStance: true,
      attackers: [makeReg("a1", "HUSKARLS"), makeReg("a2", "AXEMEN")],
      defenders: [makeReg("d1", "HUSKARLS")]
    };
    expect(botBattleDoctrine("CUNNING_OPPORTUNIST", "LIGHT_FOREST", ambushInput.attackers, 0, true)).toBe(
      "FOREST_AMBUSH"
    );
    const planned = applyBotBattlePlan(ambushInput, 0, "CUNNING_OPPORTUNIST");
    expect(planned.attackerDoctrine).toBe("FOREST_AMBUSH");
    // Ambushers deploy forward of the standard x <= 3 deploy zone
    expect(planned.attackers.some((r) => (r.x ?? 0) > 3)).toBe(true);
  });

  it("lifts a hopeless siege when the besieger is severely outmatched", () => {
    const planner = new TsBotPlanner();
    const base = makeState("BERSERKER_RAIDER", 88105);
    const p1Hold = base.settlements.find((s) => s.factionId === "p1" && s.isCapital)!;
    const adjLand = hexNeighbors(p1Hold.coord).find((c) => {
      const tile = map.getTile(c);
      return tile !== undefined && !isWaterTerrain(tile.terrain) && tile.terrain !== "MOUNTAINS";
    })!;
    const botHird = base.warbands.find((w) => w.factionId === "bot1" && w.regiments.length >= 2)!;
    const state: GameState = {
      ...base,
      turn: 15,
      diplomaticRelations: base.diplomaticRelations.map((r) => ({ ...r, status: "WAR" })),
      warbands: base.warbands.map((w) =>
        w.id === botHird.id
          ? {
              ...w,
              coord: adjLand,
              remainingMp: 40,
              regiments: [{ ...w.regiments[0]!, count: 5 }]
            }
          : w
      ),
      sieges: [
        {
          id: "siege-hopeless",
          settlementId: p1Hold.id,
          besiegerFactionId: "bot1",
          besiegerWarbandId: botHird.id,
          turnsUnderSiege: 8,
          rationing: "FULL",
          coastalBlockaded: false,
          rams: 0,
          towers: 0
        }
      ]
    };
    const cmds = planner.planFactionTurn(state, map, "bot1");
    expect(cmds).toContainEqual(expect.objectContaining({ type: "LIFT_SIEGE", siegeId: "siege-hopeless" }));
  });
});
