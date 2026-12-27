import { browserAudioStorage, createAudioSettingsStore, type AudioStorage } from "./audioSettings";
import {
  DEFAULT_MUSIC_SETTINGS,
  MUSIC_STORAGE_KEY,
  nextTrackIndex,
  PLAYLIST,
  type MusicMood,
  type MusicSettings,
  type MusicTrack
} from "./musicState";

type AudioLike = Pick<HTMLAudioElement, "src" | "volume" | "muted" | "play" | "addEventListener">;

interface MusicPlayerDeps {
  createAudio: () => AudioLike;
  storage: AudioStorage;
}

const START_EVENTS = ["pointerdown", "keydown"] as const;

export function createMusicPlayer({ createAudio, storage }: MusicPlayerDeps) {
  const store = createAudioSettingsStore(storage, MUSIC_STORAGE_KEY, DEFAULT_MUSIC_SETTINGS);
  let audio: AudioLike | null = null;
  let trackIndex = 0;
  let mode: "all" | MusicMood = "all";

  function applySettings(): void {
    if (!audio) return;
    const { volume, muted } = store.get();
    audio.volume = volume / 100;
    audio.muted = muted;
  }

  function loadTrack(element: AudioLike): void {
    element.src = `${import.meta.env.BASE_URL}audio/${PLAYLIST[trackIndex]!.file}`;
  }

  function pickNextIndex(current: number): number {
    if (mode === "all") return nextTrackIndex(current, PLAYLIST.length);
    for (let step = 1; step <= PLAYLIST.length; step++) {
      const idx = (current + step) % PLAYLIST.length;
      if (PLAYLIST[idx]!.mood === mode) return idx;
    }
    return nextTrackIndex(current, PLAYLIST.length);
  }

  function switchToTrack(index: number, element: AudioLike | null = audio): void {
    trackIndex = index;
    if (element) {
      loadTrack(element);
      element.play().catch(() => undefined);
    }
    store.notifyAll();
  }

  function createElement(): AudioLike {
    const element = createAudio();
    let failures = 0;
    const advance = (): void => switchToTrack(pickNextIndex(trackIndex), element);
    element.addEventListener("ended", advance);
    element.addEventListener("playing", () => {
      failures = 0;
    });
    element.addEventListener("error", () => {
      failures += 1;
      if (failures < PLAYLIST.length) advance();
    });
    loadTrack(element);
    return element;
  }

  return {
    listen(target: EventTarget): void {
      let starting = false;
      const start = (): void => {
        if (starting) return;
        starting = true;
        audio ??= createElement();
        applySettings();
        audio.play().then(
          () => START_EVENTS.forEach((type) => target.removeEventListener(type, start, true)),
          () => {
            starting = false;
          }
        );
      };
      START_EVENTS.forEach((type) => target.addEventListener(type, start, true));
    },
    getSettings: (): MusicSettings => store.get(),
    getCurrentTrack: (): MusicTrack => PLAYLIST[trackIndex]!,
    setMode(nextMode: "all" | MusicMood): void {
      if (mode === nextMode) return;
      mode = nextMode;
      if (nextMode !== "all" && PLAYLIST[trackIndex]!.mood !== nextMode) {
        switchToTrack(pickNextIndex(trackIndex));
      }
    },
    nextTrack(): void {
      switchToTrack(pickNextIndex(trackIndex));
    },
    update(patch: Partial<MusicSettings>): void {
      store.update(patch);
      applySettings();
    },
    subscribe: store.subscribe
  };
}

export const musicPlayer = createMusicPlayer({
  createAudio: () => new Audio(),
  storage: browserAudioStorage
});
