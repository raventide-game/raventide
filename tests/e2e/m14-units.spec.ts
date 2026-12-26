import { expect, test } from "@playwright/test";
import { startDefaultGame, openBandPanel, openSettlementTab } from "./helpers";

test("M14 an Iron Mine unlocks Axemen in the recruit panel", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });

  await startDefaultGame(page);
  await page.getByTestId("dismiss-first-turn-guide").click();
  await openBandPanel(page, "holds");
  await page.getByTestId("open-settlement-btn").click();
  await expect(page.getByTestId("settlement-drawer")).toBeVisible();

  await expect(page.getByTestId("recruit-card-AXEMEN")).toContainText("Requires Bog Iron Pit");
  await expect(page.getByTestId("recruit-AXEMEN")).toBeDisabled();

  await openSettlementTab(page, "build");
  await page.getByTestId("build-IRON_MINE").click();
  await page.getByTestId("close-settlement-btn").click();
  for (let turn = 0; turn < 6; turn++) {
    const before = await page.getByTestId("turn-label").innerText();
    await page.getByTestId("advance-season-btn").click();
    await expect(page.getByTestId("turn-label")).not.toHaveText(before);
    if (await page.getByTestId("turn-report").isVisible()) {
      await page.getByTestId("dismiss-turn-report").click();
    }
    await page.getByTestId("open-settlement-btn").click();
    const built = await page.getByTestId("built-IRON_MINE").count();
    if (built > 0) break;
    await page.getByTestId("close-settlement-btn").click();
  }

  await openSettlementTab(page, "build");
  await expect(page.getByTestId("built-IRON_MINE")).toBeVisible();
  await expect(page.getByTestId("recruit-card-AXEMEN")).not.toContainText("Locked");
  await expect(page.getByTestId("recruit-AXEMEN")).toBeEnabled();
  expect(pageErrors).toEqual([]);
});
