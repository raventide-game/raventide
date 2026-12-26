import { expect, test } from "@playwright/test";
import { startDefaultGame, openBandPanel, openSettlementTab } from "./helpers";

test("M14 an Iron Mine unlocks Dane-Axe Raiders in the army recruit panel", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });

  await startDefaultGame(page);
  await page.getByTestId("dismiss-first-turn-guide").click();

  // Check in Army View that Axemen are initially locked behind Bog Iron Pit
  await openBandPanel(page, "army");
  await page.getByTestId("warband-btn-clan-bjorn-hird").click();
  await page.getByTestId("toggle-army-recruit-btn").click();
  await expect(page.getByTestId("recruit-card-AXEMEN")).toContainText("Requires Bog Iron Pit");
  await expect(page.getByTestId("recruit-AXEMEN")).toBeDisabled();
  await page.getByTestId("close-army-recruit-btn").click();

  // Build Iron Mine in the hold
  await openBandPanel(page, "holds");
  await page.getByTestId("open-settlement-btn").click();
  await expect(page.getByTestId("settlement-drawer")).toBeVisible();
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
    await page.getByTestId("close-settlement-btn").click();
    if (built > 0) break;
  }

  // Re-open Army Recruit panel and confirm Dane-Axe Raiders are unlocked!
  await openBandPanel(page, "army");
  await page.getByTestId("warband-btn-clan-bjorn-hird").click();
  await page.getByTestId("toggle-army-recruit-btn").click();
  await expect(page.getByTestId("recruit-card-AXEMEN")).not.toContainText("Requires Bog Iron Pit");
  await expect(page.getByTestId("recruit-AXEMEN")).toBeEnabled();
  expect(pageErrors).toEqual([]);
});
