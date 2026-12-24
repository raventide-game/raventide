import { expect, test } from "@playwright/test";
import { openBandMenu, openBandPanel, openBandSettings, startDefaultGame } from "./helpers";

test("a multi-turn march order survives saving to a file and loading it back", async ({ page }) => {
  await startDefaultGame(page);
  await openBandSettings(page);
  await page.getByTestId("fow-toggle-btn").click();
  await page.getByTestId("band-btn-settings").click();
  await openBandPanel(page, "army");
  await page.getByTestId("warband-btn-clan-bjorn-hird").click();

  const select = page.getByTestId("march-destination-select");
  const rival = await select.locator("option[value^='rival:']").first().getAttribute("value");
  expect(rival).not.toBeNull();
  await select.selectOption(rival!);
  await page.getByTestId("march-warband-btn").click();
  const order = page.getByTestId("march-order");
  await expect(order).toBeVisible();
  const orderText = (await order.textContent()) ?? "";

  await openBandMenu(page, "save");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTestId("save-file-btn").click()
  ]);
  const savePath = await download.path();

  await page.getByTestId("cancel-march-order-btn").click();
  await expect(order).toHaveCount(0);

  await page.getByTestId("load-file-input").setInputFiles(savePath);
  await expect(order).toBeVisible();
  await expect(order).toHaveText(orderText);
});
