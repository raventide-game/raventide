import { useSyncExternalStore } from "react";
import { musicPlayer } from "../audio/musicPlayer";
import { PLAYLIST } from "../audio/musicState";
import { sfxPlayer } from "../audio/sfxPlayer";

export function MusicSettingsPanel() {
  const { volume, muted } = useSyncExternalStore(
    musicPlayer.subscribe,
    musicPlayer.getSettings,
    musicPlayer.getSettings
  );
  const currentTrack = useSyncExternalStore(
    musicPlayer.subscribe,
    musicPlayer.getCurrentTrack,
    musicPlayer.getCurrentTrack
  );
  const sfx = useSyncExternalStore(
    sfxPlayer.subscribe,
    sfxPlayer.getSettings,
    sfxPlayer.getSettings
  );

  return (
    <div className="music-settings">
      <div className="hud-chip-row">
        <button
          type="button"
          className={muted ? "hud-chip active" : "hud-chip"}
          data-testid="music-mute-btn"
          onClick={() => musicPlayer.update({ muted: !muted })}
        >
          {muted ? "Unmute music" : "Mute music"}
        </button>
      </div>
      <label className="music-volume">
        Music volume
        <input
          type="range"
          min={0}
          max={100}
          value={volume}
          data-testid="music-volume"
          onChange={(e) => musicPlayer.update({ volume: Number(e.target.value) })}
        />
      </label>
      <div className="hud-chip-row">
        <button
          type="button"
          className="hud-chip"
          data-testid="music-next-btn"
          onClick={() => musicPlayer.nextTrack()}
          title={`Now playing: ${currentTrack.title}`}
        >
          Next track
        </button>
      </div>
      <div className="hud-subtitle" data-testid="music-now-playing">
        Playing: {currentTrack.title}
      </div>
      <div className="hud-chip-row">
        <button
          type="button"
          className={sfx.muted ? "hud-chip active" : "hud-chip"}
          data-testid="sfx-mute-btn"
          onClick={() => sfxPlayer.update({ muted: !sfx.muted })}
        >
          {sfx.muted ? "Unmute SFX" : "Mute SFX"}
        </button>
      </div>
      <label className="music-volume">
        SFX volume
        <input
          type="range"
          min={0}
          max={100}
          value={sfx.volume}
          data-testid="sfx-volume"
          onChange={(e) => sfxPlayer.update({ volume: Number(e.target.value) })}
        />
      </label>
      <details data-testid="music-credits">
        <summary>Music credits</summary>
        <ul className="music-credits">
          {PLAYLIST.map((track) => (
            <li key={track.file}>
              <a href={track.sourceUrl} target="_blank" rel="noreferrer">
                {track.title}
              </a>{" "}
              by{" "}
              {track.authorUrl ? (
                <a href={track.authorUrl} target="_blank" rel="noreferrer">
                  {track.author}
                </a>
              ) : (
                track.author
              )}
              ,{" "}
              <a href={track.licenseUrl} target="_blank" rel="noreferrer">
                {track.licenseName}
              </a>
              , re-encoded and loudness-normalized
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
