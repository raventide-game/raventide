import { expect, test } from "@playwright/test";
import { openBandPanel, startDefaultGame } from "./helpers";

test("regiments split off a warband and merge back into it", async ({ page }) => {
  await startDefaultGame(page);
  await openBandPanel(page, "army");
  await page.getByTestId("warband-btn-clan-bjorn-hird").click();
  await page.getByTestId("panel-section-exchange").locator("summary").click();
  await expect(page.getByTestId("warband-reorganise")).toBeVisible();

  await expect(page.locator("[data-testid^='split-dir-']:enabled")).toHaveCount(0);
  const selects = page.locator("[data-testid^='regiment-select-']");
  await expect(selects).toHaveCount(3);
  for (const box of await selects.all()) await box.check();
  await expect(page.locator("[data-testid^='split-dir-']:enabled")).toHaveCount(0);
  await expect(page.locator("[data-testid^='split-dir-'][title*='must stay']").first()).toBeVisible();
  for (const box of (await selects.all()).slice(0, -1)) await box.uncheck();
  await page.locator("[data-testid^='split-dir-']:enabled").first().click();

  const transfer = page.locator("[data-testid^='transfer-to-clan-bjorn-band-']");
  await expect(transfer).toHaveCount(1);
  const newWarbandId = ((await transfer.getAttribute("data-testid")) ?? "").replace("transfer-to-", "");
  expect(newWarbandId).not.toBe("");

  await page.getByTestId(`warband-btn-${newWarbandId}`).click();
  await expect(page.locator("[data-testid^='warband-regiment-']")).toHaveCount(1);

  await page.locator("[data-testid^='regiment-select-']").first().check();
  await page.getByTestId("transfer-to-clan-bjorn-hird").click();

  await expect(page.locator("[data-testid^='transfer-to-clan-bjorn-band-']")).toHaveCount(0);
  await expect(page.getByTestId(`warband-btn-${newWarbandId}`)).toHaveCount(0);
  await expect(page.locator("[data-testid^='warband-regiment-']")).toHaveCount(3);
});
