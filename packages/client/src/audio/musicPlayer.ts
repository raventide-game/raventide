import {
  MUSIC_STORAGE_KEY,
  nextTrackIndex,
  parseMusicSettings,
  PLAYLIST,
  type MusicMood,
  type MusicSettings,
  type MusicTrack
} from "./musicState";

type AudioLike = Pick<HTMLAudioElement, "src" | "volume" | "muted" | "play" | "addEventListener">;

interface MusicPlayerDeps {
  createAudio: () => AudioLike;
  storage: Pick<Storage, "getItem" | "setItem">;
}

const START_EVENTS = ["pointerdown", "keydown"] as const;

export function createMusicPlayer({ createAudio, storage }: MusicPlayerDeps) {
  let settings = parseMusicSettings(readStored());
  let audio: AudioLike | null = null;
  let trackIndex = 0;
  let mode: "all" | MusicMood = "all";
  const subscribers = new Set<() => void>();

  function notifyAll(): void {
    subscribers.forEach((notify) => notify());
  }

  function readStored(): string | null {
    try {
      return storage.getItem(MUSIC_STORAGE_KEY);
    } catch {
      return null;
    }
  }

  function applySettings(): void {
    if (!audio) return;
    audio.volume = settings.volume / 100;
    audio.muted = settings.muted;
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

  function switchToTrack(index: number): void {
    trackIndex = index;
    if (audio) {
      loadTrack(audio);
      audio.play().catch(() => undefined);
    }
    notifyAll();
  }

  function createElement(): AudioLike {
    const element = createAudio();
    let failures = 0;
    const advance = (): void => {
      trackIndex = pickNextIndex(trackIndex);
      loadTrack(element);
      element.play().catch(() => undefined);
      notifyAll();
    };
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
    getSettings: (): MusicSettings => settings,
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
      settings = { ...settings, ...patch };
      applySettings();
      try {
        storage.setItem(MUSIC_STORAGE_KEY, JSON.stringify(settings));
      } catch {
        // ponytail: settings last for this page load only when storage is blocked
      }
      notifyAll();
    },
    subscribe(notify: () => void): () => void {
      subscribers.add(notify);
      return () => void subscribers.delete(notify);
    }
  };
}

export const musicPlayer = createMusicPlayer({
  createAudio: () => new Audio(),
  storage: {
    getItem: (key) => window.localStorage.getItem(key),
    setItem: (key, value) => window.localStorage.setItem(key, value)
  }
});
