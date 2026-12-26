import { expect, test, type Page } from "@playwright/test";
import { openBandPanel, startDefaultGame } from "./helpers";

const overflowingNodes = (page: Page): Promise<string[]> =>
  page.locator(".tree-node-card").evaluateAll((cards) =>
    cards
      .filter((card) => card.scrollHeight > card.clientHeight || card.scrollWidth > card.clientWidth)
      .map((card) => card.getAttribute("data-testid") ?? "")
  );

test("fog of war is chosen at setup and has no switch in the match", async ({ page }) => {
  await startDefaultGame(page);
  await page.getByTestId("band-btn-settings").click();
  await expect(page.getByTestId("band-menu-settings")).toBeVisible();
  await expect(page.getByTestId("fow-toggle-btn")).toHaveCount(0);
  const fogged = (await page.getByTestId("fow-counts").textContent()) ?? "";
  expect(fogged).not.toMatch(/ 0 Unexplored/);
});

test("turn reports keep a history with Previous, Next and reopen", async ({ page }) => {
  await startDefaultGame(page);
  await page.getByTestId("dismiss-first-turn-guide").click();
  await expect(page.getByTestId("turn-report-reopen")).toHaveCount(0);
  await page.getByTestId("advance-season-btn").click();
  await expect(page.getByTestId("turn-report-turn")).toHaveText("Turn 1");
  await page.getByTestId("advance-season-btn").click();
  await expect(page.getByTestId("turn-report-turn")).toHaveText("Turn 2");

  const box = (await page.getByTestId("turn-report").boundingBox())!;
  const viewport = page.viewportSize()!;
  expect(box.x).toBeGreaterThan(viewport.width / 2);
  expect(box.y + box.height).toBeGreaterThan(viewport.height / 2);

  const prev = page.getByTestId("turn-report-prev");
  const next = page.getByTestId("turn-report-next");
  await expect(next).toBeDisabled();
  await prev.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("turn-report-turn")).toHaveText("Turn 1");
  await expect(prev).toBeDisabled();
  await expect(prev).toBeFocused();

  await page.getByTestId("dismiss-turn-report").click();
  await expect(page.getByTestId("turn-report")).toHaveCount(0);
  await page.getByTestId("turn-report-reopen").click();
  await expect(page.getByTestId("turn-report-turn")).toHaveText("Turn 2");
});

test("the turn report sits next to the right panel", async ({ page }) => {
  await startDefaultGame(page);
  await page.getByTestId("dismiss-first-turn-guide").click();
  await page.getByTestId("advance-season-btn").click();
  await openBandPanel(page, "army");
  await page.getByTestId("warband-btn-clan-bjorn-hird").click();
  const panel = (await page.getByTestId("hex-inspector").boundingBox())!;
  const report = (await page.getByTestId("turn-report").boundingBox())!;
  const gap = panel.x - (report.x + report.width);
  expect(gap).toBeGreaterThanOrEqual(0);
  expect(gap).toBeLessThanOrEqual(24);
});

test("the turn report button never shares the screen with the first turn guide", async ({ page }) => {
  await startDefaultGame(page);
  await expect(page.getByTestId("first-turn-guide")).toBeVisible();
  await expect(page.getByTestId("turn-report-reopen")).toHaveCount(0);
  await page.getByTestId("advance-season-btn").click();
  await expect(page.getByTestId("turn-report-reopen")).toBeVisible();
  await expect(page.getByTestId("first-turn-guide")).toHaveCount(0);
});

for (const size of [
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 }
]) {
  test(`progression cards hold their content at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await startDefaultGame(page);
    await page.getByTestId("dismiss-first-turn-guide").click();
    await page.getByTestId("band-btn-progression").click();
    await expect(page.getByTestId("progression-modal")).toBeVisible();
    for (const category of ["tradition", "science"]) {
      await page.locator(".prog-category-tab").nth(category === "tradition" ? 0 : 1).click();
      const tabs = page.locator(".tree-selector-btn");
      for (let i = 0; i < (await tabs.count()); i++) {
        await tabs.nth(i).click();
        expect(await overflowingNodes(page)).toEqual([]);
      }
    }
  });
}
