import { useSyncExternalStore } from "react";
import { musicPlayer } from "../audio/musicPlayer";
import { PLAYLIST } from "../audio/musicState";

export function MusicSettingsPanel() {
  const { volume, muted } = useSyncExternalStore(
    musicPlayer.subscribe,
    musicPlayer.getSettings,
    musicPlayer.getSettings
  );

  return (
    <div className="music-settings">
      <button
        type="button"
        className={muted ? "hud-chip active" : "hud-chip"}
        data-testid="music-mute-btn"
        onClick={() => musicPlayer.update({ muted: !muted })}
      >
        {muted ? "Unmute music" : "Mute music"}
      </button>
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
