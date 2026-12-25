import { expect, test, type Page } from "@playwright/test";
import { TWIN_FJORDS_START, openBandPanel, showCameraControls, startDefaultGame, tileScreenPoint } from "./helpers";

async function expectGuideBeside(page: Page, panelTestId: string): Promise<void> {
  const guide = page.getByTestId("first-turn-guide");
  await expect(guide).toBeVisible();
  await expect(guide.getByRole("listitem").first()).toBeInViewport({ ratio: 1 });
  await expect(guide.getByRole("listitem").last()).toBeInViewport({ ratio: 1 });
  const a = (await guide.boundingBox())!;
  const b = (await page.getByTestId(panelTestId).boundingBox())!;
  const band = (await page.getByTestId("top-band").boundingBox())!;
  const overlapX = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const overlapY = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  expect(overlapX > 0 && overlapY > 0, `guide over ${panelTestId}`).toBe(false);
  expect(a.y).toBeGreaterThanOrEqual(band.y + band.height);
}

async function expectGuideBar(page: Page, step: number, clearOf: string[]): Promise<void> {
  const guide = page.getByTestId("first-turn-guide");
  const steps = guide.getByRole("listitem");
  await expect(steps).toHaveCount(1);
  await expect(steps).toHaveAttribute("value", String(step));
  await expect(steps).toBeInViewport({ ratio: 1 });
  expect(await hitAtCentre(page, '[data-testid="first-turn-guide"] li[aria-current]')).toBe(true);
  const a = (await guide.boundingBox())!;
  expect(await guide.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(0);
  for (const selector of clearOf) {
    const b = (await page.locator(selector).boundingBox())!;
    const overlapX = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
    const overlapY = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
    expect(overlapX > 0 && overlapY > 0, `guide over ${selector}`).toBe(false);
  }
}

async function hitAtCentre(page: Page, selector: string): Promise<boolean> {
  return page.locator(selector).evaluate((el) => {
    const rect = el.getBoundingClientRect();
    const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
    return hit !== null && el.contains(hit);
  });
}

test("a resource chip toggles its tooltip by click, Enter and Space, and Escape closes it", async ({ page }) => {
  await startDefaultGame(page);
  const chip = page.getByTestId("band-res-timber");
  const tooltip = page.getByRole("tooltip");
  await expect(chip).toHaveAccessibleDescription("Wood for buildings and ships.");

  await chip.hover();
  await expect(tooltip).toBeVisible();
  await chip.click();
  await expect(tooltip).toHaveCount(0);
  await expect(chip).toHaveAttribute("aria-expanded", "false");
  await expect(chip).not.toHaveAttribute("aria-controls");
  await chip.click();
  await expect(tooltip).toContainText("Net per turn");
  await expect(chip).toHaveAttribute("aria-expanded", "true");
  await expect(chip).toHaveAttribute("aria-controls", (await tooltip.getAttribute("id"))!);
  await expect(chip).toHaveAccessibleDescription(/Net per turn/);

  for (const key of ["Enter", "Space"]) {
    await page.keyboard.press(key);
    await expect(tooltip).toHaveCount(0);
    await page.keyboard.press(key);
    await expect(tooltip).toBeVisible();
  }
  await page.keyboard.press("Escape");
  await expect(tooltip).toHaveCount(0);

  await page.mouse.move(640, 400);
  await page.getByTestId("band-res-iron").hover();
  await expect(tooltip).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tooltip).toHaveCount(0);
  await page.getByTestId("band-res-iron").click();
  await expect(tooltip).toContainText("Iron");
});

test("Enter on a band button opens its panel instead of planning a march", async ({ page }) => {
  await startDefaultGame(page);
  await openBandPanel(page, "army");
  await page.getByTestId("warband-btn-clan-bjorn-hird").click();
  await page.keyboard.press("ArrowRight");
  await page.getByTestId("band-btn-holds").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("march-plan-summary")).toHaveCount(0);
  await expect(page.getByTestId("band-panel")).toBeVisible();
  await page.locator("body").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("march-plan-summary")).toBeVisible();
});

test("Escape closes an open chip tooltip without cancelling the planned march", async ({ page }) => {
  await startDefaultGame(page);
  await openBandPanel(page, "army");
  await page.getByTestId("warband-btn-clan-bjorn-hird").click();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("march-plan-summary")).toBeVisible();
  await page.getByTestId("band-res-timber").focus();
  await expect(page.getByRole("tooltip")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  await expect(page.getByTestId("march-plan-summary")).toBeVisible();
});

test("Enter on a resource chip does not plan a march", async ({ page }) => {
  await startDefaultGame(page);
  await openBandPanel(page, "army");
  await page.getByTestId("warband-btn-clan-bjorn-hird").click();
  await page.keyboard.press("ArrowRight");
  await page.getByTestId("band-res-timber").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("march-plan-summary")).toHaveCount(0);
});

for (const size of [
  { width: 1280, height: 720 },
  { width: 1024, height: 720 }
]) {
  test(`the first-turn guide stays beside open panels at ${size.width}px`, async ({ page }) => {
    await page.setViewportSize(size);
    await startDefaultGame(page);
    await openBandPanel(page, "holds");
    await expectGuideBeside(page, "band-panel");
    await openBandPanel(page, "army");
    await page.getByTestId("warband-btn-clan-bjorn-hird").click();
    await expect(page.getByTestId("hex-inspector")).toBeVisible();
    await expectGuideBeside(page, "hex-inspector");
    await expectGuideBeside(page, "band-panel");
    await expect(page.getByTestId("dismiss-first-turn-guide")).toBeInViewport({ ratio: 1 });
    const guide = (await page.getByTestId("first-turn-guide").boundingBox())!;
    const warband = await tileScreenPoint(page, TWIN_FJORDS_START);
    expect(guide.y).toBeGreaterThan(warband.y);
  });
}

const MAP_CONTROLS = ['[data-testid="top-band"]', ".map-minimap", '[data-testid="cam-zoom-in"]'];

for (const size of [
  { width: 780, height: 560 },
  { width: 900, height: 560 },
  { width: 820, height: 1180 }
]) {
  test(`the first-turn guide is a bar above both panels at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await startDefaultGame(page);
    await showCameraControls(page);
    await openBandPanel(page, "army");
    await expectGuideBar(page, 1, [...MAP_CONTROLS, '[data-testid="band-panel"]']);
    await page.getByTestId("warband-btn-clan-bjorn-hird").click();
    await expect(page.getByTestId("hex-inspector")).toBeVisible();
    await expectGuideBar(page, 2, [
      ...MAP_CONTROLS,
      '[data-testid="band-panel"]',
      '[data-testid="hex-inspector"]'
    ]);
    const inspectorMaxHeight = await page
      .getByTestId("hex-inspector")
      .evaluate((el) => parseFloat(getComputedStyle(el).maxHeight));
    expect(inspectorMaxHeight).toBeGreaterThanOrEqual(size.height - 80 - 140);
    await page.getByTestId("dismiss-first-turn-guide").click();
    await expect(page.getByTestId("first-turn-guide")).toHaveCount(0);
  });
}

async function expectGuideAboveHold(page: Page): Promise<void> {
  await openBandPanel(page, "holds");
  await page.getByTestId("open-settlement-btn").click();
  await expect(page.getByTestId("settlement-drawer")).toBeVisible();
  await expectGuideBar(page, 1, [".settlement-modal"]);
  await expect(page.locator(".settlement-modal")).toBeInViewport({ ratio: 1 });
  expect(await hitAtCentre(page, '[data-testid="close-settlement-btn"]')).toBe(true);
  await page.getByTestId("close-settlement-btn").click();
  await expect(page.getByTestId("settlement-drawer")).toHaveCount(0);
}

for (const size of [
  { width: 1280, height: 720 },
  { width: 900, height: 560 }
]) {
  test(`the first-turn guide stays above the hold screen at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await startDefaultGame(page);
    await expectGuideAboveHold(page);
  });
}

test("the first-turn guide follows the player to the next step", async ({ page }) => {
  await startDefaultGame(page);
  const current = page.getByTestId("first-turn-guide").locator('[aria-current="step"]');
  await expect(current).toContainText("Recruit a warband");
  await openBandPanel(page, "army");
  await page.getByTestId("warband-btn-clan-bjorn-hird").click();
  await expect(current).toContainText("Select a warband");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("march-plan-summary")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(current).toContainText("Press End turn");
  await openBandPanel(page, "holds");
  await page.getByTestId("open-settlement-btn").click();
  await expect(page.getByTestId("settlement-drawer")).toBeVisible();
  await expect(current).toContainText("Press End turn");
});

test("a short wide screen keeps the first-turn guide below the top band", async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await startDefaultGame(page);
  const guide = page.getByTestId("first-turn-guide");
  const band = (await page.getByTestId("top-band").boundingBox())!;
  expect((await guide.boundingBox())!.y).toBeGreaterThanOrEqual(band.y + band.height);
  await page.getByTestId("dismiss-first-turn-guide").click();
  await expect(guide).toHaveCount(0);
});

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  for (const size of [
    { width: 390, height: 844 },
    { width: 390, height: 664 },
    { width: 320, height: 568 },
    { width: 740, height: 360 },
    { width: 667, height: 375 }
  ]) {
    test(`the first-turn guide is a bar above open bottom sheets at ${size.width}x${size.height}`, async ({ page }) => {
      await page.setViewportSize(size);
      await startDefaultGame(page);
      await openBandPanel(page, "army");
      await expectGuideBar(page, 1, ['[data-testid="top-band"]', '[data-testid="band-panel"]']);
      await page.getByTestId("warband-btn-clan-bjorn-hird").tap();
      await page.getByTestId("band-panel-close").tap();
      await expect(page.getByTestId("hex-inspector")).toBeVisible();
      await expectGuideBar(page, 2, ['[data-testid="top-band"]', '[data-testid="hex-inspector"]']);
    });

    test(`the first-turn guide stays above the hold screen at ${size.width}x${size.height}`, async ({ page }) => {
      await page.setViewportSize(size);
      await startDefaultGame(page);
      await expectGuideAboveHold(page);
    });
  }

  test("the first-turn guide bar keeps Got it above a bottom sheet and the hold screen", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await startDefaultGame(page);
    const dismiss = page.getByTestId("dismiss-first-turn-guide");
    await openBandPanel(page, "holds");
    await expect(dismiss).toBeInViewport({ ratio: 1 });
    await page.getByTestId("open-settlement-btn").tap();
    await expect(page.getByTestId("settlement-drawer")).toBeVisible();
    await expect(dismiss).toBeInViewport({ ratio: 1 });
    expect(await hitAtCentre(page, '[data-testid="dismiss-first-turn-guide"]')).toBe(true);
    await dismiss.tap();
    await expect(page.getByTestId("first-turn-guide")).toHaveCount(0);
  });

  test("the first-turn guide leaves the minimap and the camera bar usable", async ({ page }) => {
    await startDefaultGame(page);
    await showCameraControls(page);
    await expect(page.getByTestId("first-turn-guide")).toBeVisible();
    expect(await hitAtCentre(page, ".map-minimap")).toBe(true);
    expect(await hitAtCentre(page, '[data-testid="cam-zoom-in"]')).toBe(true);
    await page.getByTestId("dismiss-first-turn-guide").tap();
    await expect(page.getByTestId("first-turn-guide")).toHaveCount(0);
  });

  for (const size of [
    { width: 740, height: 360 },
    { width: 667, height: 375 }
  ]) {
    test(`a landscape phone keeps the minimap and the camera bar usable at ${size.width}x${size.height}`, async ({
      page
    }) => {
      await page.setViewportSize(size);
      await startDefaultGame(page);
      await showCameraControls(page);
      const guide = page.getByTestId("first-turn-guide");
      await expect(guide).toBeVisible();
      expect(await hitAtCentre(page, ".map-minimap")).toBe(true);
      expect(await hitAtCentre(page, '[data-testid="cam-zoom-in"]')).toBe(true);
      expect(await hitAtCentre(page, '[data-testid="first-turn-guide"]')).toBe(true);
      await expect(guide.getByRole("listitem").first()).toBeInViewport();
    });
  }

  for (const size of [
    { width: 844, height: 390 },
    { width: 896, height: 414 }
  ]) {
    test(`a wide landscape phone hides the first-turn guide while a panel is open at ${size.width}x${size.height}`, async ({
      page
    }) => {
      await page.setViewportSize(size);
      await startDefaultGame(page);
      const guide = page.getByTestId("first-turn-guide");
      await openBandPanel(page, "army");
      await expect(guide).toBeHidden();
      const band = (await page.getByTestId("top-band").boundingBox())!;
      const panelTop = (await page.getByTestId("band-panel").boundingBox())!.y;
      expect(panelTop).toBeLessThanOrEqual(band.y + band.height + 12);
      await page.getByTestId("band-panel-close").tap();
      await expect(guide).toBeVisible();
    });
  }

  test("a short phone can scroll the first-turn guide and still reach the minimap", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await startDefaultGame(page);
    expect(await hitAtCentre(page, ".map-minimap")).toBe(true);
    const guide = page.getByTestId("first-turn-guide");
    expect((await guide.boundingBox())!.height).toBeGreaterThanOrEqual(160);
    expect(await hitAtCentre(page, '[data-testid="first-turn-guide"]')).toBe(true);
    await page.getByTestId("dismiss-first-turn-guide").tap();
    await expect(guide).toHaveCount(0);
  });

  test("a tap toggles a resource chip tooltip", async ({ page }) => {
    await startDefaultGame(page);
    const chip = page.getByTestId("band-res-timber");
    await chip.tap();
    await expect(page.getByRole("tooltip")).toContainText("Timber");
    await chip.tap();
    await expect(page.getByRole("tooltip")).toHaveCount(0);
  });
});

test("the Faith button shows a short label and keeps the full name", async ({ page }) => {
  await startDefaultGame(page);
  const label = page.getByTestId("band-btn-religion").locator(".band-btn-label");
  await expect(label).toHaveText("Faith");
  expect(await label.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  await expect(page.getByTestId("band-btn-religion")).toHaveAccessibleName("Faith: Choose Cult");
});
