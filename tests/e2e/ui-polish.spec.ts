import { expect, test } from "@playwright/test";
import { startDefaultGame } from "./helpers";

test("the main menu hides the game HUD", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("main-menu")).toBeVisible();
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
