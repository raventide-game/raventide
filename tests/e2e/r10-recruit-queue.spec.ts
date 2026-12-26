import { expect, test } from "@playwright/test";
import { openBandPanel, openSettlementTab, startDefaultGame } from "./helpers";

test("hires scouts in batches, shows the queue with turns left and cancels one order", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));
  await startDefaultGame(page);

  await openBandPanel(page, "holds");
  await page.getByTestId("open-settlement-btn").click();
  await openSettlementTab(page, "recruit");

  await page.getByTestId("hire-scouts-3").click();
  const rows = page.getByTestId("recruitment-banner-SCOUTS");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText("0.5 turns left");
  await expect(rows.nth(1)).toContainText("1 turn left");
  await expect(rows.nth(2)).toContainText("1.5 turns left");

  await page.getByTestId("cancel-recruit-SCOUTS").nth(2).click();
  await expect(rows).toHaveCount(2);

  await page.getByTestId("recruit-qty-SCOUTS").selectOption("2");
  await page.getByTestId("recruit-SCOUTS").click();
  await expect(rows).toHaveCount(4);

  await page.getByTestId("close-settlement-btn").click();
  await page.getByTestId("advance-season-btn").click();
  await page.getByTestId("open-settlement-btn").click();
  await openSettlementTab(page, "recruit");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText("0.5 turns left");

  expect(pageErrors).toEqual([]);
});
