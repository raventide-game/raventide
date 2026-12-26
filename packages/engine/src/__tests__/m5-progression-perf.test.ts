import { describe, expect, it } from "vitest";
import {
  applyCommand,
  applyTurnBatch,
  computeStateHash,
  createInitialState,
  HexMap,
  TWIN_FJORDS_MAP,
  type GameState
} from "../index.js";

function buildM5PerfState(map: HexMap): GameState {
  const base = createInitialState(
    {
      seed: 50599,
      mapId: "twin-fjords",
      factions: [
        { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
        { id: "clan-astrid", name: "Clan Astrid", isHuman: false }
      ]
    },
    map
  );

  // Give both factions rich resources/renown/research, active workshops, and 4 warbands covering
  // Field Drill, Mead Hall, Training Yard, and idle veteran decay paths.
  let state: GameState = {
    ...base,
    factions: base.factions.map((f) => ({
      ...f,
      renown: 500,
      research: 500,
      treasury: { ...f.treasury, silver: 2000 }
    })),
    settlements: base.settlements.map((s) =>
      s.factionId === "clan-bjorn"
        ? {
            ...s,
            hallTier: 5,
            buildings: [
              { kind: "FARMSTEAD", tier: 2, masteryXp: 0, idleTurns: 0 },
              { kind: "LUMBER_CAMP", tier: 2, masteryXp: 0, idleTurns: 0 },
              { kind: "RUNESTONE", tier: 2, masteryXp: 0, idleTurns: 0 },
              { kind: "TRAINING_YARD", tier: 2, masteryXp: 0, idleTurns: 0 }
            ]
          }
        : {
            ...s,
            hallTier: 5,
            buildings: [
              { kind: "IRON_MINE", tier: 2, masteryXp: 0, idleTurns: 0 },
              { kind: "TRADING_POST", tier: 2, masteryXp: 0, idleTurns: 0 },
              { kind: "TRAINING_YARD", tier: 1, masteryXp: 0, idleTurns: 0 },
              { kind: "WHARF", tier: 1, masteryXp: 0, idleTurns: 0 }
            ]
          }
    ),
    warbands: base.warbands.map((w) =>
      w.id === "clan-astrid-scout"
        ? {
            ...w,
            regiments: w.regiments.map((r) => ({
              ...r,
              xp: 500,
              peakRank: 4 as const,
              turnsSinceCombat: 6
            }))
          }
        : w
    )
  };

  // Unlock deep multi-tree branches across all 6 Tradition & Science trees including Tier 6/7 Capstones
  const bjornTraditions = [
    "RAID_SHIELD_DRILL",
    "RAID_MARCH_CADENCE",
    "RAID_IRON_SPOILS",
    "RAID_SPEAR_WALL",
    "RAID_SKALD_BOASTS",
    "RAID_HUSKARL_OATH",
    "RAID_DRAGON_PROWS",
    "RAID_VETERAN_MEMORY",
    "RAID_PLUNDER_PACT",
    "RAID_IMMORTAL_HIRD",
    "RAID_COASTAL_TERROR",
    "RAID_GREAT_HEATHEN_ARMY",
    "HEARTH_WINTER_STORES",
    "HEARTH_SALT_CURING",
    "HEARTH_APPRENTICE_BENCH",
    "HEARTH_TIMBER_SEASONING",
    "HEARTH_MASTER_GUILDS"
  ] as const;
  for (const nodeId of bjornTraditions) {
    state = applyCommand(
      state,
      { type: "UNLOCK_TRADITION", factionId: "clan-bjorn", nodeId },
      map
    ).state;
  }

  const bjornSciences = [
    "METAL_CHARCOAL",
    "METAL_BOG_IRON",
    "METAL_PATTERN_WELD",
    "METAL_STEEL",
    "SHIP_CLINKER",
    "SHIP_KARVE",
    "SHIP_HARBOR_CRANES",
    "SHIP_PINE_TAR",
    "SHIP_KNARR",
    "ENG_EARTHWORKS",
    "ENG_PALISADES",
    "ENG_SIEGE_CRAFT"
  ] as const;
  for (const nodeId of bjornSciences) {
    state = applyCommand(
      state,
      { type: "UNLOCK_SCIENCE", factionId: "clan-bjorn", nodeId },
      map
    ).state;
  }

  const astridTraditions = [
    "THING_ALLTHING_CUSTOM",
    "THING_OATH_RINGS",
    "THING_LAW_COURTS",
    "THING_LAW_SPEAKER"
  ] as const;
  for (const nodeId of astridTraditions) {
    state = applyCommand(
      state,
      { type: "UNLOCK_TRADITION", factionId: "clan-astrid", nodeId },
      map
    ).state;
  }

  const astridSciences = [
    "METAL_CHARCOAL",
    "METAL_BOG_IRON",
    "AGRI_CROP_ROTATION",
    "AGRI_IRON_PLOW",
    "AGRI_WATERMILLS",
    "AGRI_BARN_CELLARS",
    "AGRI_GREAT_ROADS"
  ] as const;
  for (const nodeId of astridSciences) {
    state = applyCommand(
      state,
      { type: "UNLOCK_SCIENCE", factionId: "clan-astrid", nodeId },
      map
    ).state;
  }

  // Put clan-bjorn-scout on Field Drill; keep bjorn-hird in Mead Hall, astrid-hird in Yard, astrid-scout idle
  state = applyCommand(
    state,
    {
      type: "SET_WARBAND_DRILL",
      factionId: "clan-bjorn",
      warbandId: "clan-bjorn-scout",
      enabled: true
    },
    map
  ).state;

  return state;
}

function run50Turns(initial: GameState, map: HexMap): GameState {
  let state = initial;
  for (let t = 0; t < 50; t++) {
    state = applyTurnBatch(state, { turn: state.turn, commands: [] }, map).state;
  }
  return state;
}

describe("M5 Progression, Training & Workshop Mastery Performance Guard", () => {
  it("runs 50 consecutive turns with 2 factions, 4 mixed warbands, workshops & unlocks under 200 ms with deterministic parity", () => {
    const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);
    const initial = buildM5PerfState(map);

    // Warm up JIT paths
    run50Turns(initial, map);

    const t0 = performance.now();
    const run1 = run50Turns(initial, map);
    const elapsedMs = performance.now() - t0;

    const run2 = run50Turns(initial, map);

    expect(run1.turn).toBe(51);
    expect(elapsedMs).toBeLessThan(200);
    expect(computeStateHash(run2)).toBe(computeStateHash(run1));
  });
});
