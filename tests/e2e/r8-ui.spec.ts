import { expect, test, type Locator, type Page } from "@playwright/test";
import { startDefaultGame, openBandPanel, openBandSettings, returnToMainMenuFromBand } from "./helpers";

const BAND_BUTTONS = [
  "undo-btn",
  "band-btn-save",
  "band-btn-army",
  "band-btn-holds",
  "band-btn-progression",
  "band-btn-religion",
  "band-btn-diplomacy",
  "band-btn-settings"
];

async function addReadyBadge(page: Page): Promise<Locator> {
  await page
    .getByTestId("band-btn-progression")
    .evaluate((el) => el.insertAdjacentHTML("beforeend", '<span class="hud-ready-badge">3</span>'));
  return page.locator('[data-testid="band-btn-progression"] .hud-ready-badge');
}

async function expectOneBandRow(page: Page, target: number): Promise<void> {
  await addReadyBadge(page);
  const boxes = await page.locator(".band-actions .band-btn-icon").evaluateAll((els) =>
    els.map((el) => {
      const { left, right, top, width, height } = el.getBoundingClientRect();
      return { left, right, top: Math.round(top), width, height };
    })
  );
  expect(boxes).toHaveLength(BAND_BUTTONS.length);
  expect(new Set(boxes.map((box) => box.top)).size).toBe(1);
  boxes.forEach((box, index) => {
    expect(box.width).toBeGreaterThanOrEqual(target);
    expect(box.height).toBeGreaterThanOrEqual(target);
    expect(box.left).toBeGreaterThanOrEqual(index === 0 ? 0 : boxes[index - 1]!.right - 0.1);
  });
  expect(boxes.at(-1)!.right).toBeLessThanOrEqual(page.viewportSize()!.width);
  const overflow = await page.getByTestId("top-band").evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("every band button and the settings menu stay inside the viewport", async ({ page }) => {
    await startDefaultGame(page);
    const band = (await page.getByTestId("top-band").boundingBox())!;
    expect(band.height).toBeLessThan(160);
    const rows = new Set<number>();
    for (const id of BAND_BUTTONS) {
      const button = page.getByTestId(id);
      await expect(button).toBeInViewport({ ratio: 1 });
      const box = (await button.boundingBox())!;
      expect(box.width, id).toBeGreaterThanOrEqual(44);
      expect(box.height, id).toBeGreaterThanOrEqual(44);
      expect(box.y + box.height, id).toBeLessThanOrEqual(band.y + band.height + 1);
      rows.add(Math.round(box.y));
    }
    expect(rows.size).toBe(1);
    const overflow = await page.locator(".band-actions").evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await openBandSettings(page);
    await expect(page.getByTestId("band-menu-settings-close")).toBeInViewport({ ratio: 1 });
    await page.getByTestId("band-menu-settings-close").click();
  });

  for (const { width, target } of [
    { width: 420, target: 44 },
    { width: 409, target: 44 },
    { width: 360, target: 44 },
    { width: 359, target: 40 },
    { width: 320, target: 40 }
  ]) {
    test(`a ${width}px phone keeps the band buttons in one row`, async ({ page }) => {
      await page.setViewportSize({ width, height: 740 });
      await startDefaultGame(page);
      await expectOneBandRow(page, target);
    });
  }

  test("a 280px phone wraps the band buttons and keeps all of them on screen", async ({ page }) => {
    await page.setViewportSize({ width: 280, height: 653 });
    await startDefaultGame(page);
    const band = (await page.getByTestId("top-band").boundingBox())!;
    for (const id of [...BAND_BUTTONS, "band-res-timber", "band-progress", "advance-season-btn"]) {
      if (id !== "band-progress") await expect(page.getByTestId(id), id).toBeInViewport({ ratio: 1 });
      const box = (await page.getByTestId(id).boundingBox())!;
      expect(box.y, id).toBeGreaterThanOrEqual(band.y);
      expect(box.y + box.height, id).toBeLessThanOrEqual(band.y + band.height);
      if (BAND_BUTTONS.includes(id)) expect(box.width, id).toBeGreaterThanOrEqual(40);
    }
    const tops = await page
      .locator(".band-actions .band-btn-icon")
      .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)));
    expect(tops).toHaveLength(BAND_BUTTONS.length);
    expect(new Set(tops).size).toBe(2);
    const guide = (await page.getByTestId("first-turn-guide").boundingBox())!;
    expect(guide.y).toBeGreaterThanOrEqual(band.y + band.height - 0.5);
    expect(guide.y).toBeLessThanOrEqual(band.y + band.height + 24);
  });

  for (const width of [360, 370]) {
    test(`a tap on the ready badge overlap opens Faith at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 740 });
      await startDefaultGame(page);
      const badge = (await (await addReadyBadge(page)).boundingBox())!;
      const faith = (await page.getByTestId("band-btn-religion").boundingBox())!;
      const y = Math.max(badge.y, faith.y) + 6;
      expect(y).toBeLessThan(badge.y + badge.height);
      expect(badge.x + badge.width).toBeGreaterThan(faith.x + 1);
      await page.touchscreen.tap(faith.x + 1, y);
      await expect(page.getByTestId("religion-modal")).toBeVisible();
    });
  }
});

for (const width of [345, 320]) {
  test(`a ${width}px window with a mouse keeps the band buttons in one row`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    await startDefaultGame(page);
    await expectOneBandRow(page, 36);
  });
}

for (const width of [390, 280]) {
  test(`a ${width}px phone shows every resource figure without band overflow`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    await startDefaultGame(page);
    await expect(page.getByTestId("treasury-renown")).toBeInViewport({ ratio: 1 });
    await expect(page.getByTestId("treasury-progress")).toBeInViewport({ ratio: 1 });
    await page.locator(".band-res").evaluateAll((els) =>
      els.forEach((el) => {
        const amount = el.querySelector('[data-testid^="treasury-"]:not([data-testid="treasury-research"])');
        if (amount) amount.textContent = el.matches('[data-testid="band-progress"]') ? "2999/3000" : "999";
      })
    );
    const overflow = await page.locator(".band-resources").evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test(`a ${width}px phone offers the hidden income in the chip name and tooltip`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    await startDefaultGame(page);
    const silver = page.getByTestId("band-res-silver");
    await expect(silver).toHaveAccessibleName(/per turn$/);
    await expect(page.getByTestId("band-income-silver")).toBeHidden();
    await silver.focus();
    await expect(page.getByTestId("band-delta-silver")).toBeVisible();
  });
}

test("the chip income never drops out while the next projection is computed", async ({ page }) => {
  await startDefaultGame(page);
  const silver = page.getByTestId("band-res-silver");
  await expect(silver).toHaveAccessibleName(/per turn$/);
  await silver.evaluate((el) => {
    const names: string[] = [];
    (window as unknown as { silverNames: string[] }).silverNames = names;
    new MutationObserver(() => names.push(el.getAttribute("aria-label")!)).observe(el, {
      attributes: true,
      attributeFilter: ["aria-label"]
    });
  });
  const turn = await page.getByTestId("turn-label").textContent();
  await page.getByTestId("advance-season-btn").click();
  await expect(page.getByTestId("turn-label")).not.toHaveText(turn!);
  await expect.poll(() => page.evaluate(() => (window as unknown as { silverNames: string[] }).silverNames.length)).toBeGreaterThan(0);
  const names = await page.evaluate(() => (window as unknown as { silverNames: string[] }).silverNames);
  expect(names.filter((name) => !name.endsWith("per turn"))).toEqual([]);
});

test("a new game does not keep the previous game's chip income", async ({ page }) => {
  await startDefaultGame(page);
  const silver = page.getByTestId("band-res-silver");
  await expect(silver).toHaveAccessibleName(/per turn$/);
  await silver.evaluate((el) => {
    const names: string[] = [];
    (window as unknown as { silverNames: string[] }).silverNames = names;
    new MutationObserver(() => names.push(el.getAttribute("aria-label")!)).observe(el, {
      attributes: true,
      attributeFilter: ["aria-label"]
    });
  });
  await returnToMainMenuFromBand(page);
  await page.getByTestId("main-menu-new-game-btn").click();
  await page.getByTestId("setup-start-btn").click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { silverNames: string[] }).silverNames))
    .toContainEqual(expect.not.stringContaining("per turn"));
});

test("a locked progression card is focusable and shows its reason on focus", async ({ page }) => {
  await startDefaultGame(page);
  await page.getByTestId("band-btn-progression").click();
  const reasonId = await page.locator('.tree-action-btn[aria-disabled="true"]').first().getAttribute("aria-describedby");
  const locked = page.locator(`.tree-action-btn[aria-describedby="${reasonId}"]`);
  const reason = page.locator(`[id="${reasonId}"]`);
  expect((await reason.boundingBox())!.width).toBeLessThanOrEqual(1);
  await page.getByTestId("tradition-tree-grid").focus();
  for (let i = 0; i < 40 && !(await locked.evaluate((el) => el === document.activeElement)); i++) {
    await page.keyboard.press("Tab");
  }
  await expect(locked).toBeFocused();
  expect((await reason.boundingBox())!.width).toBeGreaterThan(40);
  await expect(reason).toContainText("Requires ");
  await expect(locked).not.toHaveAttribute("title");
  await page.keyboard.press("Enter");
  await expect(locked).toHaveAttribute("aria-disabled", "true");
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
  await expect(page.getByRole("button", { name: /^Timber \d+(,|$)/ })).toBeVisible();
  await openBandPanel(page, "holds");
  await expect(page.getByTestId("open-settlement-btn")).toContainText("(Hall tier 1)");
  await expect(page.getByTestId("band-panel")).toContainText("Jump the camera");
  const frame = await page.locator(".map-minimap").evaluate((el: HTMLCanvasElement) => {
    const rect = el.getBoundingClientRect();
    return { drawn: el.width / el.height, shown: rect.width / rect.height };
  });
  expect(Math.abs(frame.drawn - 1)).toBeGreaterThan(0.05);
  expect(frame.shown).toBeCloseTo(frame.drawn, 1);
});
