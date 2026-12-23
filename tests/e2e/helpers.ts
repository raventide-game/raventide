import { expect, type Page } from "@playwright/test";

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
