import { expect, test } from "@playwright/test";
import { startDefaultGame } from "./helpers";

test("the main menu hides the game HUD", async ({ page }) => {
  await page.goto("/?debug");
  await expect(page.getByTestId("webgl-status")).toHaveText("ready");
  await expect(page.getByTestId("main-menu")).toBeVisible();
  await expect(page.locator(".map-minimap")).toHaveCount(1);
  await expect(page.getByTestId("top-band")).toBeHidden();
  await expect(page.locator(".map-minimap")).toBeHidden();
});

test("a phone can collapse the minimap", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await startDefaultGame(page);
  const minimap = page.locator(".map-minimap");
  await expect(minimap).toBeVisible();
  await page.getByTestId("minimap-toggle").click();
  await expect(minimap).toBeHidden();
  await page.getByTestId("minimap-toggle").click();
  await expect(minimap).toBeVisible();
});

test("the top band shows the income after the first paint", async ({ page }) => {
  await startDefaultGame(page);
  await expect(page.locator('[data-testid^="band-income-"]').first()).toBeVisible();
  await expect(page.locator(".band-res", { has: page.locator(".band-income") }).first()).toHaveAccessibleName(
    /, [+\u2212]\d+ per turn$/
  );
});

test("a landscape phone keeps the minimap below the top band", async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 375 });
  await startDefaultGame(page);
  const band = (await page.getByTestId("top-band").boundingBox())!;
  const frame = (await page.locator(".map-minimap-frame").boundingBox())!;
  expect(frame.y).toBeGreaterThanOrEqual(band.y + band.height);
});
