import { expect, test } from "@playwright/test";
import { startDefaultGame, openBandPanel } from "./helpers";


test("R3 progression modal keeps its close button in view after scrolling", async ({ page }) => {
  await startDefaultGame(page);
  await page.setViewportSize({ width: 1280, height: 420 });
  await page.getByTestId("band-btn-progression").click();
  const modal = page.locator(".progression-modal-box");
  await expect(modal).toBeVisible();
  expect(await modal.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  await modal.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  await expect(page.getByTestId("close-progression-btn")).toBeInViewport();
});

test("R3 march preview waits for Enter, Escape cancels it, and a second Enter confirms", async ({
  page
}) => {
  await startDefaultGame(page);
  await openBandPanel(page, "holds");
  await page.getByTestId("focus-start-0").click();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("march-plan-summary")).toBeVisible();
  await expect(page.getByTestId("march-warband-btn")).toHaveText("Confirm march");
  await expect(page.getByTestId("march-order")).toHaveCount(0);

  await page.keyboard.press("Escape");
  await expect(page.getByTestId("march-plan")).toHaveCount(0);

  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("march-plan-summary")).toBeVisible();
  const mpBefore = await page.getByTestId("warband-mp").textContent();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("march-plan")).toHaveCount(0);
  await expect(page.getByTestId("warband-mp")).not.toHaveText(mpBefore ?? "");
});

test("R3 top band keeps Advance centred beside the turn label at 1280 and 1024", async ({ page }) => {
  await startDefaultGame(page);
  for (const width of [1280, 1024]) {
    await page.setViewportSize({ width, height: 768 });
    const advance = await page.getByTestId("advance-season-btn").boundingBox();
    const turn = await page.getByTestId("turn-label").boundingBox();
    const settings = await page.getByTestId("band-btn-settings").boundingBox();
    expect(advance).not.toBeNull();
    expect(Math.abs(advance!.x + advance!.width / 2 - width / 2)).toBeLessThan(width * 0.08);
    expect(Math.abs(advance!.y - turn!.y)).toBeLessThan(12);
    if (width === 1280) expect(Math.abs(advance!.y - settings!.y)).toBeLessThan(12);
  }
});

test("R3 move feedback is a polite status line and the map has a label", async ({ page }) => {
  await startDefaultGame(page);
  await openBandPanel(page, "holds");
  await page.getByTestId("focus-start-0").click();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("move-feedback")).toHaveAttribute("role", "status");
  await expect(page.getByTestId("move-feedback")).toHaveAttribute("aria-live", "polite");
  await expect(page.getByRole("img", { name: "Hex map of the realm" })).toBeAttached();
});
