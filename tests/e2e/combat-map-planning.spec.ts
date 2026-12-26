import { expect, test } from "@playwright/test";
import { openBandSettings, startDefaultGame } from "./helpers";

test("tactical combat map shows real terrain features, inspector, routes, targets, and reactions", async ({
  page
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));

  await startDefaultGame(page);
  await openBandSettings(page);
  await page.getByTestId("open-battle-sim-btn").click();
  await expect(page.getByTestId("battle-modal")).toBeVisible();

  // Switch to Wall Assault preset (has walls, gates, buildings, woods)
  await page.getByTestId("preset-siege-assault").click();
  await expect(page.locator(".terrain-feature")).not.toHaveCount(0);
  await expect(page.getByTestId("board-terrain-readout")).toBeVisible();

  // Select a friendly unit and inspect the tactical plan bar
  const unit = page.getByTestId("board-unit-atk-hird-s1");
  await unit.click();
  await expect(page.getByTestId("board-plan-bar")).toBeVisible();

  // Choose a reaction (Charge in Reach)
  await page.getByTestId("unit-reaction-select").selectOption("CHARGE_IN_REACH");
  await expect(page.getByTestId("unit-reaction-select")).toHaveValue("CHARGE_IN_REACH");

  // Assign a priority enemy target by clicking an enemy unit directly
  await page.getByTestId("board-unit-def-garr-2").click();
  await expect(page.getByTestId("unit-target-chip")).toContainText("Norse Archers");
  await expect(page.locator(".plan-target-line")).toHaveCount(1);

  // Switch to Route mode and plot 2 waypoints on passable open cells
  await page.getByTestId("board-mode-route").click();
  await page.getByTestId("board-cell-8-3").click();
  await page.getByTestId("board-cell-14-3").click();
  await expect(page.locator(".plan-waypoint-dot")).toHaveCount(2);

  // Switch to Inspect mode and tap the palisade wall at (19, 0) to inspect terrain
  await page.getByTestId("board-mode-inspect").click();
  await page.getByTestId("board-cell-19-0").click();
  await expect(page.getByTestId("board-terrain-readout")).toContainText("Palisade Wall");

  // Verify zero horizontal overflow at narrow 280px mobile width on the pre-battle panel (with .board-plan-bar visible)
  await page.setViewportSize({ width: 280, height: 800 });
  const modal = page.locator(".battle-modal-box");
  await expect(page.getByTestId("board-plan-bar")).toBeVisible();
  await expect.poll(() => modal.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  await page.setViewportSize({ width: 1280, height: 800 });

  // Fight battle and verify replay renders terrain, allows unit inspection, and completes cleanly
  await page.getByTestId("fight-land-battle-btn").click();
  await expect(page.getByTestId("battle-replay-panel")).toBeVisible();
  await expect(page.getByTestId("battle-replay-panel").locator(".terrain-feature")).not.toHaveCount(0);
  await page.getByTestId("battle-replay-panel").getByTestId("board-unit-atk-hird-s1").click();
  await expect(page.getByTestId("replay-unit-readout")).toContainText("Hird Warriors");

  // Verify zero horizontal overflow at narrow 280px mobile width on replay too
  await page.setViewportSize({ width: 280, height: 800 });
  await expect.poll(() => modal.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  expect(pageErrors).toEqual([]);
});
