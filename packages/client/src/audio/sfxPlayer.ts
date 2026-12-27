export type SfxKind = "warHorn" | "build" | "march" | "turn" | "dilemma" | "victory" | "click";

export interface SfxSettings {
  readonly volume: number;
  readonly muted: boolean;
}

export const SFX_STORAGE_KEY = "raventide.sfx";
export const DEFAULT_SFX_SETTINGS: SfxSettings = { volume: 65, muted: false };

export function parseSfxSettings(raw: string | null): SfxSettings {
  let value: unknown = null;
  try {
    value = JSON.parse(raw ?? "null");
  } catch {
    return DEFAULT_SFX_SETTINGS;
  }
  const { volume, muted } = (value ?? {}) as Record<string, unknown>;
  return {
    volume:
      typeof volume === "number" && Number.isFinite(volume)
        ? Math.round(Math.min(100, Math.max(0, volume)))
        : DEFAULT_SFX_SETTINGS.volume,
    muted: typeof muted === "boolean" ? muted : DEFAULT_SFX_SETTINGS.muted
  };
}

interface SfxPlayerDeps {
  storage: Pick<Storage, "getItem" | "setItem">;
}

function getAudioContextConstructor(): (new () => AudioContext) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    AudioContext?: new () => AudioContext;
    webkitAudioContext?: new () => AudioContext;
  };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  endFreq: number,
  startOffset: number,
  duration: number,
  gainPeak: number,
  type: OscillatorType
): void {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== freq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + Math.min(0.03, duration * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function createSfxPlayer({ storage }: SfxPlayerDeps) {
  let settings = parseSfxSettings(readStored());
  let ctx: AudioContext | null = null;
  const subscribers = new Set<() => void>();

  function readStored(): string | null {
    try {
      return storage.getItem(SFX_STORAGE_KEY);
    } catch {
      return null;
    }
  }

  function ensureContext(): AudioContext | null {
    if (ctx) {
      if (ctx.state === "suspended") {
        void ctx.resume().catch(() => undefined);
      }
      return ctx;
    }
    const Ctor = getAudioContextConstructor();
    if (!Ctor) return null;
    try {
      ctx = new Ctor();
      return ctx;
    } catch {
      return null;
    }
  }

  return {
    getSettings: (): SfxSettings => settings,
    update(patch: Partial<SfxSettings>): void {
      settings = { ...settings, ...patch };
      try {
        storage.setItem(SFX_STORAGE_KEY, JSON.stringify(settings));
      } catch {
        // Storage unavailable
      }
      subscribers.forEach((notify) => notify());
    },
    subscribe(notify: () => void): () => void {
      subscribers.add(notify);
      return () => void subscribers.delete(notify);
    },
    play(kind: SfxKind): void {
      if (settings.muted || settings.volume <= 0) return;
      const audioCtx = ensureContext();
      if (!audioCtx) return;
      const g = (settings.volume / 100) * 0.16;
      try {
        switch (kind) {
          case "warHorn":
            playTone(audioCtx, 146.8, 164.8, 0, 0.55, g * 1.1, "sawtooth");
            playTone(audioCtx, 220, 220, 0.08, 0.48, g * 0.65, "triangle");
            break;
          case "build":
            playTone(audioCtx, 180, 95, 0, 0.09, g, "triangle");
            playTone(audioCtx, 240, 120, 0.11, 0.11, g * 0.85, "triangle");
            break;
          case "march":
            playTone(audioCtx, 110, 72, 0, 0.1, g * 0.9, "sine");
            playTone(audioCtx, 110, 72, 0.14, 0.1, g * 0.75, "sine");
            break;
          case "turn":
            playTone(audioCtx, 261.6, 261.6, 0, 0.16, g * 0.7, "triangle");
            playTone(audioCtx, 329.6, 329.6, 0.11, 0.22, g * 0.8, "triangle");
            break;
          case "dilemma":
            playTone(audioCtx, 293.7, 293.7, 0, 0.18, g * 0.75, "sine");
            playTone(audioCtx, 349.2, 329.6, 0.14, 0.26, g * 0.65, "sine");
            break;
          case "victory":
            playTone(audioCtx, 261.6, 261.6, 0, 0.22, g * 0.85, "triangle");
            playTone(audioCtx, 329.6, 329.6, 0.16, 0.22, g * 0.85, "triangle");
            playTone(audioCtx, 392.0, 392.0, 0.32, 0.36, g, "triangle");
            break;
          case "click":
            playTone(audioCtx, 420, 310, 0, 0.04, g * 0.45, "sine");
            break;
        }
      } catch {
        // Ignore audio scheduling errors in restricted environments
      }
    }
  };
}

export const sfxPlayer = createSfxPlayer({
  storage: {
    getItem: (key) => (typeof window !== "undefined" ? window.localStorage.getItem(key) : null),
    setItem: (key, value) => {
      if (typeof window !== "undefined") window.localStorage.setItem(key, value);
    }
  }
});
