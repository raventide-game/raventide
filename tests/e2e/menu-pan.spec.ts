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
