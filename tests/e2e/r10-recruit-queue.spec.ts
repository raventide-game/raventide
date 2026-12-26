import { expect, test } from "@playwright/test";
import { openBandPanel, startDefaultGame } from "./helpers";

test("hires scouts in batches from the army view, shows fractional turns left and cancels one order", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));
  await startDefaultGame(page);

  await openBandPanel(page, "army");
  await page.getByTestId("warband-btn-clan-bjorn-hird").click();
  await expect(page.getByTestId("army-bar")).toBeVisible();
  await page.getByTestId("toggle-army-recruit-btn").click();
  await expect(page.getByTestId("army-recruit-panel")).toBeVisible();

  await page.getByTestId("hire-scouts-3").click();
  const rows = page.getByTestId("recruitment-banner-SCOUTS");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText("0.25 turns left");
  await expect(rows.nth(1)).toContainText("0.5 turns left");
  await expect(rows.nth(2)).toContainText("0.75 turns left");

  await page.getByTestId("cancel-recruit-SCOUTS").nth(2).click();
  await expect(rows).toHaveCount(2);

  await page.getByTestId("recruit-qty-SCOUTS").selectOption("3");
  await page.getByTestId("recruit-SCOUTS").click();
  await expect(rows).toHaveCount(5);

  await page.getByTestId("close-army-recruit-btn").click();
  await page.getByTestId("advance-season-btn").click();
  // 4 quarter-turn scouts finish in 1 turn, leaving 1 queued at 0.25 turns left!
  await expect(rows).toHaveCount(1);
  await expect(rows.nth(0)).toContainText("0.25 turns left");

  expect(pageErrors).toEqual([]);
});
