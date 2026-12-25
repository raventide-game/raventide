import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { musicPlayer } from "../audio/musicPlayer.js";
import { MusicSettingsPanel } from "../ui/MusicSettingsPanel.js";

const muteButton = (): string =>
  renderToStaticMarkup(createElement(MusicSettingsPanel)).match(/<button[^>]*>[^<]*<\/button>/)![0];

describe("music mute button", () => {
  it("shows the muted state in style and label", () => {
    musicPlayer.update({ muted: false });
    expect(muteButton()).toContain(">Mute music<");
    expect(muteButton()).not.toContain("active");
    musicPlayer.update({ muted: true });
    expect(muteButton()).toContain(">Unmute music<");
    expect(muteButton()).toContain('class="hud-chip active"');
    musicPlayer.update({ muted: false });
  });
});
