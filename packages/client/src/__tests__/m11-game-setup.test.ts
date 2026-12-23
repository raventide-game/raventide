import { describe, expect, it } from "vitest";
import {
  computeStateHash,
  createInitialState,
  DEFAULT_RENOWN_TARGET,
  HexMap,
  MAX_MAP_PLAYERS,
  TWIN_FJORDS_MAP,
  type NewGameConfig
} from "@raventide/engine";
import {
  buildGameConfigFromSetup,
  MAX_BOT_SLOTS,
  parseSeedInput,
  type GameSetupInput
} from "../setup/gameSetup.js";

const ALL_VICTORY_PATHS = {
  highKing: true,
  faithHegemony: true,
  sagaOfRenown: true,
  renownTargetText: "5000"
};

const OLD_DEFAULT_CONFIG: NewGameConfig = {
  seed: 79301,
  mapId: "twin-fjords",
  victory: { highKing: true, faithHegemony: true, sagaOfRenown: true, renownTarget: 5000 },
  factions: [
    { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
    {
      id: "clan-astrid",
      name: "Clan Astrid",
      isHuman: false,
      botPersonality: "MERCHANT_JARL"
    }
  ]
};

function input(overrides: Partial<GameSetupInput> = {}): GameSetupInput {
  return {
    map: TWIN_FJORDS_MAP,
    playerName: "Clan Bjorn",
    seedText: "79301",
    botPersonalities: ["MERCHANT_JARL"],
    victory: ALL_VICTORY_PATHS,
    ...overrides
  };
}

describe("M11 game setup config", () => {
  it("builds the same config and initial state hash as the old default game", () => {
    const result = buildGameConfigFromSetup(input());
    expect(result).toEqual({ ok: true, config: OLD_DEFAULT_CONFIG });
    if (!result.ok) return;
    const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
    expect(computeStateHash(createInitialState(result.config, hexMap))).toBe(
      computeStateHash(createInitialState(OLD_DEFAULT_CONFIG, hexMap))
    );
  });

  it("creates one human faction and one faction per bot", () => {
    const result = buildGameConfigFromSetup(
      input({ botPersonalities: ["BERSERKER_RAIDER", "FAITH_ZEALOT"] })
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.config.factions.map((f) => f.isHuman)).toEqual([true, false, false]);
    expect(result.config.factions[2]?.botPersonality).toBe("FAITH_ZEALOT");
  });

  it("rejects a bot count outside the map start slots", () => {
    const tooMany = buildGameConfigFromSetup(
      input({ botPersonalities: Array(TWIN_FJORDS_MAP.starts.length).fill("RANDOM") })
    );
    expect(tooMany.ok).toBe(false);
    const none = buildGameConfigFromSetup(input({ botPersonalities: [] }));
    expect(none.ok).toBe(false);
  });

  it("rejects a non-numeric or out-of-range seed", () => {
    for (const seedText of ["", "abc", "1.5", "-1", "4294967296"]) {
      expect(buildGameConfigFromSetup(input({ seedText })).ok).toBe(false);
    }
  });

  it("passes the enabled victory paths and renown target into the config", () => {
    const result = buildGameConfigFromSetup(
      input({
        victory: { highKing: false, faithHegemony: true, sagaOfRenown: true, renownTargetText: " 1500 " }
      })
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.config.victory).toEqual({
      highKing: false,
      faithHegemony: true,
      sagaOfRenown: true,
      renownTarget: 1500
    });
  });

  it("rejects a setup with no victory path enabled", () => {
    const result = buildGameConfigFromSetup(
      input({
        victory: { highKing: false, faithHegemony: false, sagaOfRenown: false, renownTargetText: "5000" }
      })
    );
    expect(result).toEqual({ ok: false, error: "Enable at least one victory path." });
  });

  it("rejects a renown target that is not a whole number within the allowed range", () => {
    for (const renownTargetText of ["", "abc", "1.5", "-300", "499", "10001"]) {
      const result = buildGameConfigFromSetup(
        input({ victory: { ...ALL_VICTORY_PATHS, renownTargetText } })
      );
      expect(result.ok).toBe(false);
    }
  });

  it("ignores an invalid renown target when the Saga of Renown path is disabled", () => {
    const result = buildGameConfigFromSetup(
      input({
        victory: { highKing: true, faithHegemony: false, sagaOfRenown: false, renownTargetText: "" }
      })
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.config.victory).toEqual({
      highKing: true,
      faithHegemony: false,
      sagaOfRenown: false,
      renownTarget: DEFAULT_RENOWN_TARGET
    });
  });

  it("rejects an empty player clan name", () => {
    expect(buildGameConfigFromSetup(input({ playerName: "   " })).ok).toBe(false);
  });

  it("resolves a Random bot personality deterministically from the seed", () => {
    const first = buildGameConfigFromSetup(input({ botPersonalities: ["RANDOM"] }));
    const second = buildGameConfigFromSetup(input({ botPersonalities: ["RANDOM"] }));
    expect(first.ok && second.ok).toBe(true);
    if (!first.ok || !second.ok) return;
    expect(first.config.factions[1]?.botPersonality).toBeDefined();
    expect(first.config).toEqual(second.config);
  });

  it("parses a seed as a whole number and rejects everything else", () => {
    expect(parseSeedInput(" 42 ")).toBe(42);
    expect(parseSeedInput("4294967295")).toBe(4294967295);
    expect(parseSeedInput("")).toBeNull();
    expect(parseSeedInput("12x")).toBeNull();
  });

  it("offers a bot slot for every other seat of the largest map", () => {
    expect(MAX_BOT_SLOTS).toBe(MAX_MAP_PLAYERS - 1);
  });

  it("builds one bot per slot on a map with the maximum player count", () => {
    const map = {
      ...TWIN_FJORDS_MAP,
      maxPlayers: MAX_MAP_PLAYERS,
      starts: Array.from({ length: MAX_MAP_PLAYERS }, (_, i) => TWIN_FJORDS_MAP.starts[i % TWIN_FJORDS_MAP.starts.length]!)
    };
    const result = buildGameConfigFromSetup(
      input({ map, botPersonalities: Array.from({ length: MAX_BOT_SLOTS }, () => "RANDOM" as const) })
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.config.factions).toHaveLength(MAX_MAP_PLAYERS);
    expect(result.config.factions.filter((f) => !f.isHuman)).toHaveLength(MAX_BOT_SLOTS);
  });
});
