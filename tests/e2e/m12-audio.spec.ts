import { expect, test, type Page } from "@playwright/test";
import { PLAYLIST } from "../../packages/client/src/audio/musicState";
import { startDefaultGame } from "./helpers";

type Probe = { played: HTMLMediaElement[] };

async function probeAudio(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const played: HTMLMediaElement[] = [];
    (window as unknown as Probe).played = played;
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (!played.includes(this)) played.push(this);
      return play.call(this);
    };
  });
}

function audioState(page: Page) {
  return page.evaluate(() =>
    (window as unknown as Probe).played.map((a) => ({
      paused: a.paused,
      muted: a.muted,
      volume: a.volume,
      time: a.currentTime
    }))
  );
}

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", (err) => errors.push(err.message));
  return errors;
}

test("M12 music starts only after the first input", async ({ page }) => {
  const errors = collectErrors(page);
  await probeAudio(page);
  await page.goto("/?debug");
  await expect(page.getByTestId("wasm-status")).toHaveText("ready");
  await expect(page.getByTestId("main-menu")).toBeVisible();
  expect(await audioState(page)).toEqual([]);
  await expect(page.locator("audio")).toHaveCount(0);

  await page.locator("#main-menu-title").click();

  await expect.poll(async () => (await audioState(page))[0]?.time ?? 0).toBeGreaterThan(0);
  expect(await audioState(page)).toEqual([
    expect.objectContaining({ paused: false, muted: false, volume: 0.5 })
  ]);
  expect(errors).toEqual([]);
});

test("M12 music can be muted from the main menu", async ({ page }) => {
  const errors = collectErrors(page);
  await probeAudio(page);
  await page.goto("/?debug");
  await expect(page.getByTestId("main-menu")).toBeVisible();
  const mute = page.getByTestId("main-menu").getByTestId("music-mute-btn");
  await expect(mute).toBeHidden();
  await page.getByTestId("main-menu-music").getByText("Music", { exact: true }).click();
  await mute.click();
  await expect(mute).toHaveText("Unmute music");
  expect(await audioState(page)).toEqual([expect.objectContaining({ muted: true })]);
  await mute.focus();
  await page.keyboard.press("Tab");
  await expect(page.getByTestId("main-menu").getByTestId("music-volume")).toBeFocused();
  expect(errors).toEqual([]);
});

test("Tab wraps inside the main menu while the music controls are collapsed", async ({ page }) => {
  await page.goto("/");
  const summary = page.getByTestId("main-menu-music").locator("summary").first();
  await summary.focus();
  await page.keyboard.press("Tab");
  await expect(page.getByTestId("main-menu-new-game-btn")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(summary).toBeFocused();
});

test("M12 music volume and mute persist across reload", async ({ page }) => {
  const errors = collectErrors(page);
  await probeAudio(page);
  await startDefaultGame(page);

  await page.getByTestId("band-btn-settings").click();
  await page.getByTestId("music-volume").fill("20");
  await page.getByTestId("music-mute-btn").click();
  expect(await audioState(page)).toEqual([expect.objectContaining({ muted: true, volume: 0.2 })]);

  await page.reload();
  await expect(page.getByTestId("wasm-status")).toHaveText("ready");
  expect(await audioState(page)).toEqual([]);
  await startDefaultGame(page);
  expect(await audioState(page)).toEqual([expect.objectContaining({ muted: true, volume: 0.2 })]);

  await page.getByTestId("band-btn-settings").click();
  await expect(page.getByTestId("music-volume")).toHaveValue("20");
  await expect(page.getByTestId("music-mute-btn")).toHaveText("Unmute music");
  await page.getByTestId("music-credits").locator("summary").click();
  await expect(page.getByTestId("music-credits")).toContainText("William Hector");
  expect(errors).toEqual([]);
});

test("M12 every playlist file is served, under 6 MB in total", async ({ request }) => {
  let total = 0;
  for (const track of PLAYLIST) {
    const response = await request.get(`/audio/${track.file}`);
    expect(response.headers()["content-type"]).toContain("audio/mpeg");
    total += (await response.body()).byteLength;
  }
  expect(total).toBeLessThanOrEqual(6_000_000);
});
