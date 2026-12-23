import { expect, type BrowserContext, type Page } from "@playwright/test";

export const DEFAULT_GAME_SEED = "79301";

export async function startDefaultGame(page: Page): Promise<void> {
  await page.goto("/");
  await expect(page.getByTestId("wasm-status")).toHaveText("ready");
  await expect(page.getByTestId("webgl-status")).toHaveText("ready");
  await page.getByTestId("main-menu-new-game-btn").click();
  await expect(page.getByTestId("game-setup")).toBeVisible();
  await page.getByTestId("setup-seed-input").fill(DEFAULT_GAME_SEED);
  await page.getByTestId("setup-start-btn").click();
  await expect(page.getByTestId("game-setup")).toHaveCount(0);
  await expect(page.getByTestId("top-band")).toBeVisible();
  await expect(page.getByTestId("map-label")).toContainText("Twin Fjords · 432 Hexes");
}

export async function returnToMainMenuFromBand(page: Page): Promise<void> {
  await page.getByTestId("band-btn-settings").click();
  await expect(page.getByTestId("band-menu-settings")).toBeVisible();
  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByTestId("band-main-menu-btn").click();
  await expect(page.getByTestId("main-menu")).toBeVisible();
}

export async function openNewGameFromBand(page: Page): Promise<void> {
  await returnToMainMenuFromBand(page);
  await page.getByTestId("main-menu-new-game-btn").click();
  await expect(page.getByTestId("game-setup")).toBeVisible();
}

export async function addLoopbackIceTwins(context: BrowserContext): Promise<void> {
  await context.addInitScript(() => {
    const origAddIceCandidate = RTCPeerConnection.prototype.addIceCandidate as (
      this: RTCPeerConnection,
      candidate?: RTCIceCandidateInit | null
    ) => Promise<void>;
    RTCPeerConnection.prototype.addIceCandidate = function (
      this: RTCPeerConnection,
      candidate?: RTCIceCandidateInit | null
    ): Promise<void> {
      const result = origAddIceCandidate.call(this, candidate);
      if (
        candidate &&
        typeof candidate.candidate === "string" &&
        candidate.candidate.includes(" typ host ")
      ) {
        const loopbackCandidate = candidate.candidate.replace(
          /\b(?!127\.0\.0\.1\b)\d{1,3}(?:\.\d{1,3}){3}\b/,
          "127.0.0.1"
        );
        if (loopbackCandidate !== candidate.candidate) {
          origAddIceCandidate
            .call(this, {
              candidate: loopbackCandidate,
              sdpMid: candidate.sdpMid ?? null,
              sdpMLineIndex: candidate.sdpMLineIndex ?? null
            })
            .catch(() => {});
        }
      }
      return result;
    } as typeof RTCPeerConnection.prototype.addIceCandidate;
  });
}

export async function openBandPanel(page: Page, panel: "army" | "holds"): Promise<void> {
  const title = panel === "army" ? "Army" : "Holds";
  const heading = page.getByTestId("band-panel-heading");
  if ((await heading.count()) === 0 || (await heading.textContent())?.trim() !== title) {
    await page.getByTestId(`band-btn-${panel}`).click();
  }
  await expect(heading).toHaveText(title);
}

export async function openBandSettings(page: Page): Promise<void> {
  const menu = page.getByTestId("band-menu-settings");
  if (!(await menu.isVisible())) {
    await page.getByTestId("band-btn-settings").click();
  }
  await expect(menu).toBeVisible();
}
