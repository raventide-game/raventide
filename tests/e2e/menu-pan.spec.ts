import { expect, test } from "@playwright/test";
import {
  returnToMainMenuFromBand,
  startDefaultGame,
  tileScreenPoint,
  TWIN_FJORDS_START
} from "./helpers";

test("the camera pans behind the main menu over a game and returns on resume", async ({ page }) => {
  await page.goto("/");
  await startDefaultGame(page);
  const before = await tileScreenPoint(page, TWIN_FJORDS_START);
  await returnToMainMenuFromBand(page);
  await expect.poll(async () => Math.abs((await tileScreenPoint(page, TWIN_FJORDS_START)).x - before.x)).toBeGreaterThan(5);
  await page.keyboard.press("Escape");
  await expect.poll(async () => Math.abs((await tileScreenPoint(page, TWIN_FJORDS_START)).x - before.x)).toBeLessThan(1);
});

test("the pan stops while the Map Editor covers the menu", async ({ page }) => {
  await page.goto("/");
  await startDefaultGame(page);
  const before = await tileScreenPoint(page, TWIN_FJORDS_START);
  const drift = async (): Promise<number> =>
    Math.abs((await tileScreenPoint(page, TWIN_FJORDS_START)).x - before.x);
  await returnToMainMenuFromBand(page);
  await expect.poll(drift).toBeGreaterThan(5);
  await page.getByTestId("main-menu-map-editor-btn").click();
  await expect(page.getByTestId("map-editor-modal")).toBeVisible();
  await expect.poll(drift).toBeLessThan(1);
  await page.waitForTimeout(1500);
  expect(await drift()).toBeLessThan(1);
});
