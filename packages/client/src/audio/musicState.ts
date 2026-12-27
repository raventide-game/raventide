export type MusicMood = "world" | "battle";

export interface MusicTrack {
  readonly file: string;
  readonly title: string;
  readonly author: string;
  readonly sourceUrl: string;
  readonly licenseName: string;
  readonly licenseUrl: string;
  readonly authorUrl?: string;
  readonly mood: MusicMood;
}

const CC0 = {
  licenseName: "CC0 1.0",
  licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/"
};

export const PLAYLIST: readonly MusicTrack[] = [
  {
    file: "vikings-at-shore.mp3",
    title: "Vikings at Shore (from Viking Tales)",
    author: "Eldritch Grim",
    sourceUrl: "https://opengameart.org/content/viking-tales",
    mood: "world",
    ...CC0
  },
  {
    file: "blood-rage.mp3",
    title: "Blood rage",
    author: "Alexandr Zhelanov",
    authorUrl: "https://www.youtube.com/@AlexandrZhelanovsMusic",
    sourceUrl: "https://opengameart.org/content/blood-rage",
    licenseName: "CC BY 3.0",
    licenseUrl: "https://creativecommons.org/licenses/by/3.0/",
    mood: "battle"
  },
  {
    file: "viking-march.mp3",
    title: "Viking March",
    author: "nightm4re",
    sourceUrl: "https://opengameart.org/content/viking-march",
    mood: "world",
    ...CC0
  },
  {
    file: "ragnarok.mp3",
    title: "Ragnarök - Epic Fight Music",
    author: "William Hector",
    sourceUrl: "https://opengameart.org/content/ragnar%C3%B6k-epic-fight-music",
    licenseName: "CC BY 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
    mood: "battle"
  }
];

import { parseAudioSettings, type AudioSettings } from "./audioSettings";

export type MusicSettings = AudioSettings;

export const MUSIC_STORAGE_KEY = "raventide.music";
export const DEFAULT_MUSIC_SETTINGS: MusicSettings = { volume: 50, muted: false };

export function parseMusicSettings(raw: string | null): MusicSettings {
  return parseAudioSettings(raw, DEFAULT_MUSIC_SETTINGS);
}

export function nextTrackIndex(index: number, length: number): number {
  return (index + 1) % length;
}
