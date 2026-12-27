export interface AudioSettings {
  readonly volume: number;
  readonly muted: boolean;
}

export type AudioStorage = Pick<Storage, "getItem" | "setItem">;

export function parseAudioSettings(raw: string | null, defaults: AudioSettings): AudioSettings {
  let value: unknown = null;
  try {
    value = JSON.parse(raw ?? "null");
  } catch {
    return defaults;
  }
  const { volume, muted } = (value ?? {}) as Record<string, unknown>;
  return {
    volume:
      typeof volume === "number" && Number.isFinite(volume)
        ? Math.round(Math.min(100, Math.max(0, volume)))
        : defaults.volume,
    muted: typeof muted === "boolean" ? muted : defaults.muted
  };
}

export const browserAudioStorage: AudioStorage = {
  getItem: (key) => (typeof window !== "undefined" ? window.localStorage.getItem(key) : null),
  setItem: (key, value) => {
    if (typeof window !== "undefined") window.localStorage.setItem(key, value);
  }
};

export function createAudioSettingsStore(
  storage: AudioStorage,
  storageKey: string,
  defaults: AudioSettings
) {
  let settings = parseAudioSettings(readStored(), defaults);
  const subscribers = new Set<() => void>();

  function readStored(): string | null {
    try {
      return storage.getItem(storageKey);
    } catch {
      return null;
    }
  }

  function notifyAll(): void {
    subscribers.forEach((notify) => notify());
  }

  return {
    get: (): AudioSettings => settings,
    update(patch: Partial<AudioSettings>): AudioSettings {
      settings = { ...settings, ...patch };
      try {
        storage.setItem(storageKey, JSON.stringify(settings));
      } catch {
        // Storage unavailable
      }
      notifyAll();
      return settings;
    },
    notifyAll,
    subscribe(notify: () => void): () => void {
      subscribers.add(notify);
      return () => void subscribers.delete(notify);
    }
  };
}
