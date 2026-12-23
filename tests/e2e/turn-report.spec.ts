import { expect, test } from "@playwright/test";
import { startDefaultGame } from "./helpers";

test("turn report summarizes the resolved turn and can be dismissed", async ({ page }) => {
  await startDefaultGame(page);
  await page.getByTestId("dismiss-first-turn-guide").click();
  await page.getByTestId("advance-season-btn").click();
  const report = page.getByTestId("turn-report");
  await expect(report).toBeVisible();
  await expect(report).toContainText("Resources:");
  await page.getByTestId("dismiss-turn-report").click();
  await expect(report).toHaveCount(0);
});
