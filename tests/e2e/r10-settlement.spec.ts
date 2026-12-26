import { expect, test } from "@playwright/test";
import { openBandPanel, startDefaultGame } from "./helpers";

test("settlement tabs follow the arrow keys and are remembered for the session", async ({ page }) => {
  await startDefaultGame(page);
  await openBandPanel(page, "holds");
  await page.getByTestId("open-settlement-btn").click();

  const overview = page.getByRole("tab", { name: "Overview" });
  await expect(overview).toHaveAttribute("aria-selected", "true");
  await overview.focus();
  await page.keyboard.press("ArrowRight");
  const build = page.getByRole("tab", { name: "Build" });
  await expect(build).toBeFocused();
  await expect(build).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("hold-upgrade-card")).toBeVisible();
  await expect(page.getByTestId("hall-unlocks")).toContainText("Building slots");

  await page.keyboard.press("End");
  await expect(page.getByTestId("defense-section")).toBeVisible();

  await page.getByTestId("close-settlement-btn").click();
  await openBandPanel(page, "holds");
  await page.getByTestId("open-settlement-btn").click();
  await expect(page.getByRole("tab", { name: "Defense" })).toHaveAttribute("aria-selected", "true");
});

test("a recruit option in the army view shows its unit stats on keyboard focus", async ({ page }) => {
  await startDefaultGame(page);
  await openBandPanel(page, "army");
  await page.getByTestId("warband-btn-clan-bjorn-hird").click();
  await page.getByTestId("toggle-army-recruit-btn").click();
  await page.getByTestId("unit-stats-SPEARMEN").focus();
  const tip = page.getByRole("tooltip");
  await expect(tip).toContainText("Attack");
  await expect(tip).toContainText("Upkeep");
});
