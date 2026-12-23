import { expect, test } from "@playwright/test";
import { startDefaultGame } from "./helpers";

test("R3 progression modal keeps its close button in view after scrolling", async ({ page }) => {
  await startDefaultGame(page);
  await page.getByTestId("band-btn-progression").click();
  const modal = page.locator(".progression-modal-box");
  await expect(modal).toBeVisible();
  expect(await modal.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  await modal.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  await expect(page.getByTestId("close-progression-btn")).toBeInViewport();
});
