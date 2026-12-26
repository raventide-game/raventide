import { expect, test, type Page } from "@playwright/test";
import { openBandPanel, startDefaultGame } from "./helpers";

const highlight = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { __RAVENTIDE_DEBUG__: { getTargetHighlight: () => unknown } }).__RAVENTIDE_DEBUG__.getTargetHighlight()
  );

async function selectHird(page: Page): Promise<void> {
  await openBandPanel(page, "army");
  await page.getByTestId("warband-btn-clan-bjorn-hird").click();
  await expect(page.getByTestId("warband-panel")).toBeVisible();
}

test("panel sections start compact and remember their state", async ({ page }) => {
  await startDefaultGame(page);
  await selectHird(page);
  const inspector = page.getByTestId("panel-section-inspector");
  await expect(inspector).not.toHaveAttribute("open", "");
  await expect(page.getByTestId("selected-hex-coords")).toBeHidden();
  await expect(page.getByTestId("panel-section-units")).toHaveAttribute("open", "");
  await expect(page.getByTestId("panel-section-exchange")).not.toHaveAttribute("open", "");
  await expect(page.locator("[data-testid^='regiment-select-']")).toHaveCount(0);
  expect((await page.getByTestId("hex-inspector").boundingBox())!.width).toBeLessThanOrEqual(280);

  const row = page.getByTestId("warband-regiment-clan-bjorn-hird-r1");
  await expect(row).toContainText("Rank 1 · 0/100 XP");
  await expect(row).not.toContainText("Combat rating");
  await row.locator("[tabindex]").focus();
  await expect(page.getByRole("tooltip")).toContainText("Combat rating");

  await inspector.locator("summary").click();
  await expect(page.getByTestId("selected-hex-coords")).toBeVisible();
  await page.getByTestId("inspector-close-btn").click();
  await selectHird(page);
  await expect(page.getByTestId("panel-section-inspector")).toHaveAttribute("open", "");
  await expect(page.getByTestId("preview-rival-route-btn")).toHaveCount(0);
});

test("the movement mode stays reachable while the Hex Inspector is closed", async ({ page }) => {
  await startDefaultGame(page);
  await selectHird(page);
  await expect(page.getByTestId("panel-section-inspector")).not.toHaveAttribute("open", "");
  await expect(page.getByTestId("mode-land")).toBeVisible();
});

test("closing Split / Exchange drops the regiment selection", async ({ page }) => {
  await startDefaultGame(page);
  await selectHird(page);
  const summary = page.getByTestId("panel-section-exchange").locator("summary");
  const box = page.locator("[data-testid^='regiment-select-']").first();
  await summary.click();
  await box.check();
  await summary.click();
  await expect(box).toHaveCount(0);
  await summary.click();
  await expect(box).not.toBeChecked();
});

test("a touch press shows the target highlight", async ({ page }) => {
  await startDefaultGame(page);
  await selectHird(page);
  const target = page.getByTestId("unite-with-clan-bjorn-scout").locator("..");
  await target.dispatchEvent("pointerdown", { pointerType: "touch" });
  expect(await highlight(page)).not.toBeNull();
  await target.dispatchEvent("pointerout", { pointerType: "touch" });
  expect(await highlight(page)).toBeNull();
});

test("unites two warbands, highlights the partner and can be undone", async ({ page }) => {
  await startDefaultGame(page);
  await selectHird(page);
  const unite = page.getByTestId("unite-with-clan-bjorn-scout");
  await expect(unite).toContainText(/Unite with .+ \([a-z-]+\)/);
  expect(await highlight(page)).toBeNull();
  await unite.hover();
  expect(await highlight(page)).not.toBeNull();
  await page.mouse.move(0, 0);
  expect(await highlight(page)).toBeNull();
  await unite.focus();
  expect(await highlight(page)).not.toBeNull();
  await unite.blur();
  expect(await highlight(page)).toBeNull();

  await unite.click();
  await expect(page.getByTestId("warband-btn-clan-bjorn-hird")).toHaveCount(0);
  await expect(page.locator("[data-testid^='warband-regiment-']")).toHaveCount(4);
  expect(await highlight(page)).toBeNull();

  await page.getByTestId("undo-btn").click();
  await expect(page.getByTestId("warband-btn-clan-bjorn-hird")).toHaveCount(1);
});
