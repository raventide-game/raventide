import {
  BOT_PERSONALITIES,
  MAX_MAP_PLAYERS,
  Xoshiro128StarStar,
  type BotPersonality,
  type MapDefinition,
  type NewGameConfig
} from "@raventide/engine";

export const HUMAN_FACTION_ID = "clan-bjorn";
export const DEFAULT_PLAYER_NAME = "Clan Bjorn";
export const MAX_PLAYER_NAME_LENGTH = 40;
export const MAX_BOT_SLOTS = MAX_MAP_PLAYERS - 1;
export const MAX_SETUP_SEED = 4294967295;
export const SEED_ERROR_MESSAGE = `Seed must be a whole number from 0 to ${MAX_SETUP_SEED}.`;

export type BotPersonalityChoice = BotPersonality | "RANDOM";

export interface GameSetupInput {
  readonly map: MapDefinition;
  readonly playerName: string;
  readonly seedText: string;
  readonly botPersonalities: readonly BotPersonalityChoice[];
}

export type GameSetupResult =
  | { readonly ok: true; readonly config: NewGameConfig }
  | { readonly ok: false; readonly error: string };

const EXTRA_BOT_CLANS: ReadonlyArray<{
  readonly id: string;
  readonly name: string;
  readonly personalityIndex: number;
}> = [
  { id: "clan-astrid", name: "Clan Astrid", personalityIndex: 2 },
  { id: "clan-sigurd", name: "Clan Sigurd", personalityIndex: 0 },
  { id: "clan-freya", name: "Clan Freya", personalityIndex: 3 },
  { id: "clan-harald", name: "Clan Harald", personalityIndex: 1 },
  { id: "clan-lagertha", name: "Clan Lagertha", personalityIndex: 4 },
  { id: "clan-ivar", name: "Clan Ivar", personalityIndex: 0 },
  { id: "clan-ragnhild", name: "Clan Ragnhild", personalityIndex: 2 }
];

export function defaultBotPersonality(botNumber: number): BotPersonality {
  const preset = EXTRA_BOT_CLANS[botNumber - 1];
  return BOT_PERSONALITIES[(preset?.personalityIndex ?? botNumber) % BOT_PERSONALITIES.length]!;
}

export function botCountRange(map: MapDefinition): { readonly min: number; readonly max: number } {
  return {
    min: Math.max(1, map.minPlayers - 1),
    max: Math.min(map.maxPlayers, map.starts.length) - 1
  };
}

export function parseSeedInput(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed > MAX_SETUP_SEED) return null;
  return parsed;
}

export function buildMatchConfig(
  definition: MapDefinition,
  seed: number,
  botPersonalities: readonly BotPersonality[],
  playerName: string = DEFAULT_PLAYER_NAME
): NewGameConfig {
  const factions: NewGameConfig["factions"][number][] = [
    { id: HUMAN_FACTION_ID, name: playerName, isHuman: true }
  ];
  botPersonalities.forEach((personality, index) => {
    const botNumber = index + 1;
    const preset = EXTRA_BOT_CLANS[index];
    const startName = definition.starts[botNumber]?.name ?? `Hold ${botNumber + 1}`;
    factions.push({
      id: preset ? preset.id : `clan-bot-${botNumber}`,
      name: preset ? preset.name : `Clan ${startName}`,
      isHuman: false,
      botPersonality: personality
    });
  });
  return { seed: Math.trunc(seed) >>> 0, mapId: definition.id, factions };
}

export function buildGameConfigFromSetup(input: GameSetupInput): GameSetupResult {
  const playerName = input.playerName.trim();
  if (playerName.length === 0) {
    return { ok: false, error: "Enter a clan name." };
  }
  if (playerName.length > MAX_PLAYER_NAME_LENGTH) {
    return {
      ok: false,
      error: `Clan name must be at most ${MAX_PLAYER_NAME_LENGTH} characters.`
    };
  }

  const seed = parseSeedInput(input.seedText);
  if (seed === null) {
    return { ok: false, error: SEED_ERROR_MESSAGE };
  }

  const range = botCountRange(input.map);
  const botCount = input.botPersonalities.length;
  if (range.max < range.min || botCount < range.min || botCount > range.max) {
    return {
      ok: false,
      error:
        range.max < range.min
          ? `${input.map.name} has no free start slots for bots.`
          : `Bots must be ${range.min} to ${range.max} for ${input.map.name}.`
    };
  }

  const rng = Xoshiro128StarStar.fromSeed(seed);
  const personalities = input.botPersonalities.map((choice) =>
    choice === "RANDOM"
      ? BOT_PERSONALITIES[rng.nextU32() % BOT_PERSONALITIES.length]!
      : choice
  );
  return {
    ok: true,
    config: buildMatchConfig(input.map, seed, personalities, playerName)
  };
}
