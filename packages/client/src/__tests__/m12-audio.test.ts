import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createMusicPlayer } from "../audio/musicPlayer.js";
import {
  DEFAULT_MUSIC_SETTINGS,
  MUSIC_STORAGE_KEY,
  nextTrackIndex,
  parseMusicSettings,
  PLAYLIST
} from "../audio/musicState.js";
import { MainMenu } from "../ui/MainMenu.js";
import { MusicSettingsPanel } from "../ui/MusicSettingsPanel.js";

function fakeSetup(stored: string | null = null, rejectFirst = false, neverSettle = false) {
  const data = new Map<string, string>();
  if (stored !== null) data.set(MUSIC_STORAGE_KEY, stored);
  let plays = 0;
  const audios: FakeAudio[] = [];
  class FakeAudio extends EventTarget {
    src = "";
    volume = 1;
    muted = false;
    play = vi.fn(() => {
      plays += 1;
      if (neverSettle) return new Promise<void>(() => undefined);
      return rejectFirst && plays === 1 ? Promise.reject(new Error("NotAllowedError")) : Promise.resolve();
    });
  }
  const target = new EventTarget();
  const player = createMusicPlayer({
    createAudio: () => {
      const audio = new FakeAudio();
      audios.push(audio);
      return audio;
    },
    storage: {
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => void data.set(key, value)
    }
  });
  player.listen(target);
  const input = async (type = "pointerdown") => {
    target.dispatchEvent(new Event(type));
    await Promise.resolve();
    await Promise.resolve();
  };
  return { player, audios, data, input };
}

describe("parseMusicSettings", () => {
  it("defaults to unmuted at volume 50", () => {
    expect(DEFAULT_MUSIC_SETTINGS).toEqual({ volume: 50, muted: false });
    expect(parseMusicSettings(null)).toEqual(DEFAULT_MUSIC_SETTINGS);
  });

  it.each(["", "{", "null", "7", '"x"', "[]", '{"volume":"80","muted":"yes"}', '{"volume":null}'])(
    "falls back to defaults for %s",
    (raw) => expect(parseMusicSettings(raw)).toEqual(DEFAULT_MUSIC_SETTINGS)
  );

  it("keeps valid values and clamps the volume to whole 0..100", () => {
    expect(parseMusicSettings('{"volume":0,"muted":true}')).toEqual({ volume: 0, muted: true });
    expect(parseMusicSettings('{"volume":250}').volume).toBe(100);
    expect(parseMusicSettings('{"volume":-3}').volume).toBe(0);
    expect(parseMusicSettings('{"volume":33.6}').volume).toBe(34);
  });
});

describe("playlist", () => {
  it("advances and wraps around", () => {
    expect(nextTrackIndex(0, 4)).toBe(1);
    expect(nextTrackIndex(3, 4)).toBe(0);
  });
});

describe("music player", () => {
  it("creates no audio before the first input", () => {
    expect(fakeSetup().audios).toHaveLength(0);
  });

  it.each(["pointerdown", "keydown"])("starts on %s, only once", async (type) => {
    const { audios, input } = fakeSetup();
    const pending = fakeSetup(null, false, true);
    pending.input(type);
    pending.input(type);
    expect(pending.audios[0]!.play).toHaveBeenCalledTimes(1);
    await input(type);
    await input(type);
    expect(audios).toHaveLength(1);
    expect(audios[0]!.play).toHaveBeenCalledTimes(1);
    expect(audios[0]!.src).toContain(PLAYLIST[0]!.file);
    expect(audios[0]!.volume).toBe(0.5);
    expect(audios[0]!.muted).toBe(false);
  });

  it("retries on the next input when the browser rejects play", async () => {
    const { audios, input } = fakeSetup(null, true);
    await input();
    await input();
    expect(audios).toHaveLength(1);
    expect(audios[0]!.play).toHaveBeenCalledTimes(2);
  });

  it("loops through the whole playlist", async () => {
    const { audios, input } = fakeSetup();
    await input();
    const audio = audios[0]!;
    const seen: string[] = [];
    for (let i = 0; i < PLAYLIST.length; i += 1) {
      audio.dispatchEvent(new Event("ended"));
      seen.push(audio.src.split("/").pop()!);
    }
    const files = PLAYLIST.map((t) => t.file);
    expect(seen).toEqual([...files.slice(1), files[0]]);
    expect(audio.play).toHaveBeenCalledTimes(1 + PLAYLIST.length);
  });

  it("skips a track that fails to load, for at most one pass without a successful play", async () => {
    const { audios, input } = fakeSetup();
    await input();
    const audio = audios[0]!;
    audio.dispatchEvent(new Event("error"));
    expect(audio.src).toContain(PLAYLIST[1]!.file);
    expect(audio.play).toHaveBeenCalledTimes(2);

    for (let i = 0; i < PLAYLIST.length * 2; i += 1) audio.dispatchEvent(new Event("error"));
    expect(audio.play).toHaveBeenCalledTimes(PLAYLIST.length);

    audio.dispatchEvent(new Event("playing"));
    audio.dispatchEvent(new Event("error"));
    expect(audio.play).toHaveBeenCalledTimes(PLAYLIST.length + 1);
  });

  it("applies stored settings, and applies and persists changes at once", async () => {
    const { player, audios, data, input } = fakeSetup('{"volume":20,"muted":true}');
    await input();
    expect(audios[0]!.muted).toBe(true);
    expect(audios[0]!.volume).toBe(0.2);
    const listener = vi.fn();
    player.subscribe(listener);
    player.update({ muted: false });
    player.update({ volume: 80 });
    expect(audios[0]!.muted).toBe(false);
    expect(audios[0]!.volume).toBe(0.8);
    expect(listener).toHaveBeenCalledTimes(2);
    expect(parseMusicSettings(data.get(MUSIC_STORAGE_KEY)!)).toEqual({ volume: 80, muted: false });
  });

  it("works when storage is unavailable", () => {
    const fail = (): never => {
      throw new Error("SecurityError");
    };
    const player = createMusicPlayer({
      createAudio: () => {
        throw new Error("unused");
      },
      storage: { getItem: fail, setItem: fail }
    });
    expect(player.getSettings()).toEqual(DEFAULT_MUSIC_SETTINGS);
    expect(() => player.update({ volume: 10 })).not.toThrow();
    expect(player.getSettings().volume).toBe(10);
  });
});

describe("MusicSettingsPanel", () => {
  it("shows the controls and an attribution for every track", () => {
    const markup = renderToStaticMarkup(createElement(MusicSettingsPanel));
    expect(markup).toContain('data-testid="music-volume"');
    expect(markup).toContain('data-testid="music-mute-btn"');
    expect(markup).toMatch(/<button[^>]*>Mute music<\/button>/);
    expect(markup).toMatch(/<label[^>]*>Music volume<input/);
    for (const track of PLAYLIST) {
      for (const text of [track.title, track.author, track.sourceUrl, track.licenseName, track.licenseUrl]) {
        expect(markup).toContain(text);
      }
    }
  });
});

describe("MainMenu", () => {
  it("offers the music controls before a game starts", () => {
    const noop = (): void => undefined;
    const markup = renderToStaticMarkup(
      createElement(MainMenu, {
        open: true,
        continueLabel: null,
        status: "",
        onNewGame: noop,
        onContinue: noop,
        onLoadGame: noop,
        onMultiplayer: noop,
        onMapEditor: noop
      })
    );
    expect(markup).toMatch(/<details[^>]*data-testid="main-menu-music"><summary>Music<\/summary>/);
    expect(markup).toContain('data-testid="music-mute-btn"');
    expect(markup).toContain('data-testid="music-volume"');
  });
});
