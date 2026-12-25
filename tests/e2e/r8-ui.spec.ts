import { expect, test } from "@playwright/test";
import { startDefaultGame, openBandPanel, openBandSettings } from "./helpers";

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("every band button and the settings menu stay inside the viewport", async ({ page }) => {
    await startDefaultGame(page);
    for (const id of ["undo-btn", "band-btn-save", "band-btn-army", "band-btn-settings"]) {
      await expect(page.getByTestId(id)).toBeInViewport({ ratio: 1 });
    }
    const overflow = await page.locator(".band-actions").evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await openBandSettings(page);
    await expect(page.getByTestId("band-menu-settings-close")).toBeInViewport({ ratio: 1 });
    await page.getByTestId("band-menu-settings-close").click();
  });

  test("the first-turn guide is a bottom sheet", async ({ page }) => {
    await startDefaultGame(page);
    const box = (await page.getByTestId("first-turn-guide").boundingBox())!;
    expect(box.y).toBeGreaterThan(844 / 2);
    expect(box.y + box.height).toBeGreaterThan(842);
  });
});

test.describe("tablet", () => {
  test.use({ viewport: { width: 768, height: 1024 }, hasTouch: true, isMobile: true });

  test("the settings menu is not clipped by the band", async ({ page }) => {
    await startDefaultGame(page);
    await openBandSettings(page);
    const close = page.getByTestId("band-menu-settings-close");
    const box = (await close.boundingBox())!;
    const hit = await page.evaluate(
      ([x, y]) => document.elementFromPoint(x!, y!)?.closest("[data-testid]")?.getAttribute("data-testid"),
      [box.x + box.width / 2, box.y + box.height / 2]
    );
    expect(hit).toBe("band-menu-settings-close");
  });
});

test("desktop band buttons are labelled and at least 36px", async ({ page }) => {
  await startDefaultGame(page);
  for (const id of ["undo-btn", "band-btn-army", "band-btn-holds", "band-btn-settings"]) {
    const button = page.getByTestId(id);
    const box = (await button.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(36);
    expect(box.height).toBeGreaterThanOrEqual(36);
    await expect(button.locator(".band-btn-label")).toBeVisible();
  }
  await page.setViewportSize({ width: 1024, height: 720 });
  await expect(page.getByTestId("band-btn-army").locator(".band-btn-label")).toBeHidden();
});

test("the first-turn guide sits in a corner and rings the matching buttons", async ({ page }) => {
  await startDefaultGame(page);
  const box = (await page.getByTestId("first-turn-guide").boundingBox())!;
  expect(box.x).toBeGreaterThan(1280 / 2);
  expect(box.y).toBeGreaterThan(720 / 3);
  const ring = (id: string) => page.getByTestId(id).evaluate((el) => getComputedStyle(el).animationName);
  expect(await ring("band-btn-army")).toBe("guide-pulse");
  expect(await ring("band-btn-holds")).toBe("guide-pulse");
  await openBandPanel(page, "army");
  expect(await ring("band-btn-army")).toBe("none");
  await page.getByTestId("band-panel-close").click();
  expect(await ring("band-btn-army")).toBe("guide-pulse");
  await page.getByTestId("dismiss-first-turn-guide").click();
  expect(await ring("band-btn-army")).toBe("none");
});

test("debug details show only with ?debug", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("main-menu-new-game-btn").click();
  await page.getByTestId("setup-start-btn").click();
  await openBandSettings(page);
  await expect(page.getByTestId("debug-section")).toHaveCount(0);
  await page.goto("/?debug");
  await page.getByTestId("main-menu-new-game-btn").click();
  await page.getByTestId("setup-start-btn").click();
  await openBandSettings(page);
  await expect(page.getByTestId("debug-section")).toHaveCount(1);
});

test("resource chips are buttons, holds use plain tier names, minimap has no letterbox", async ({ page }) => {
  await startDefaultGame(page);
  await expect(page.getByRole("button", { name: /^Timber \d+$/ })).toBeVisible();
  await openBandPanel(page, "holds");
  await expect(page.getByTestId("open-settlement-btn")).toContainText("(Tier 1)");
  await expect(page.getByTestId("band-panel")).toContainText("Jump the camera");
  const frame = await page.locator(".map-minimap").evaluate((el: HTMLCanvasElement) => {
    const rect = el.getBoundingClientRect();
    return { drawn: el.width / el.height, shown: rect.width / rect.height };
  });
  expect(Math.abs(frame.drawn - 1)).toBeGreaterThan(0.05);
  expect(frame.shown).toBeCloseTo(frame.drawn, 1);
});
