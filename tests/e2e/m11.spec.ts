import { expect, test, type Page } from "@playwright/test";
import { NORTH_SEA_RIM_LABEL, TWIN_FJORDS_START, TWIN_FJORDS_TILE_COORDS, openBandPanel, openBandSettings, returnToMainMenuFromBand, startDefaultGame, openSettlementTab } from "./helpers";

function collectErrors(page: Page): { consoleErrors: string[]; pageErrors: string[] } {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(err.message));
  return { consoleErrors, pageErrors };
}

test("M11 main menu opens on load and New Game opens the setup screen", async ({ page }) => {
  const { consoleErrors, pageErrors } = collectErrors(page);

  await page.goto("/?debug");
  await expect(page.getByTestId("wasm-status")).toHaveText("ready");
  await expect(page.getByTestId("main-menu")).toBeVisible();
  await expect(page.getByTestId("main-menu-continue-btn")).toBeDisabled();
  await expect(page.getByTestId("main-menu-multiplayer-btn")).toBeEnabled();

  await page.getByTestId("main-menu-new-game-btn").click();
  await expect(page.getByTestId("game-setup")).toBeVisible();
  await expect(page.getByTestId("setup-start-btn")).toBeEnabled();

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("M11 setup starts a game with a chosen map and two bots", async ({ page }) => {
  const { consoleErrors, pageErrors } = collectErrors(page);

  await page.goto("/?debug");
  await expect(page.getByTestId("wasm-status")).toHaveText("ready");
  await page.getByTestId("main-menu-new-game-btn").click();
  await page.getByTestId("map-card-north-sea-rim").click();
  await page.getByTestId("setup-bot-count").selectOption("2");
  await page.getByTestId("setup-start-btn").click();

  await expect(page.getByTestId("game-setup")).toHaveCount(0);
  await expect(page.getByTestId("top-band")).toBeVisible();
  await expect(page.getByTestId("map-label")).toContainText(NORTH_SEA_RIM_LABEL);
  await page.getByTestId("band-btn-save").click();
  await expect(page.getByTestId("save-status")).toContainText("3 clans");

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("M11 top band shows resource deltas, keyboard tooltips, and band save/load", async ({
  page
}) => {
  const { consoleErrors, pageErrors } = collectErrors(page);

  await startDefaultGame(page);

  const band = page.getByTestId("top-band");
  await expect(band).toBeVisible();
  const bandBox = await band.boundingBox();
  const canvasBox = await page.locator('[data-testid="canvas-host"] canvas:not(.map-minimap)').boundingBox();
  expect(bandBox).not.toBeNull();
  expect(canvasBox).not.toBeNull();
  expect(canvasBox!.y).toBeGreaterThanOrEqual(bandBox!.y + bandBox!.height - 1);

  const startLabel = (await page.getByTestId("turn-label").textContent())?.trim() ?? "";
  expect(startLabel).toBe("Turn 1 · Early Spring, Year 793");

  await page.getByTestId("band-res-silver").hover();
  const tooltip = page.getByRole("tooltip");
  await expect(tooltip).toBeVisible();
  await expect(tooltip).toContainText(/Net per turn ([+\u2212]\d+|0)/);

  await page.mouse.move(0, 400);
  await expect(page.getByRole("tooltip")).toHaveCount(0);

  await page.getByTestId("band-res-timber").focus();
  await expect(page.getByTestId("band-res-timber")).toBeFocused();
  await expect(page.getByRole("tooltip")).toContainText("Timber");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("tooltip")).toHaveCount(0);

  await page.getByTestId("band-btn-save").click();
  await expect(page.getByTestId("band-menu-save")).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTestId("save-file-btn").click()
  ]);
  const savePath = await download.path();
  expect(savePath).not.toBeNull();

  await page.getByTestId("advance-season-btn").click();
  await expect(page.getByTestId("turn-label")).not.toHaveText(startLabel);

  await page.getByTestId("band-btn-save").click();
  await expect(page.getByTestId("band-menu-save")).toBeVisible();
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByTestId("load-file-trigger-btn").click()
  ]);
  await chooser.setFiles(savePath!);
  await expect(page.getByTestId("turn-label")).toHaveText(startLabel);

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("M11 Main Menu from the band returns to the menu after confirm", async ({ page }) => {
  const { consoleErrors, pageErrors } = collectErrors(page);

  await startDefaultGame(page);
  await returnToMainMenuFromBand(page);
  await expect(page.getByTestId("main-menu-new-game-btn")).toBeVisible();

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("M11 Escape closes the main menu back to the running game only", async ({ page }) => {
  const { consoleErrors, pageErrors } = collectErrors(page);

  await page.goto("/?debug");
  await expect(page.getByTestId("wasm-status")).toHaveText("ready");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("main-menu")).toBeVisible();

  await startDefaultGame(page);
  await returnToMainMenuFromBand(page);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("main-menu")).toHaveCount(0);
  await expect(page.getByTestId("top-band")).toBeVisible();

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("M11 Continue restores the autosaved turn", async ({ page }) => {
  const { consoleErrors, pageErrors } = collectErrors(page);

  await startDefaultGame(page);
  const startLabel = (await page.getByTestId("turn-label").textContent())?.trim() ?? "";
  await page.getByTestId("advance-season-btn").click();
  await expect(page.getByTestId("turn-label")).not.toHaveText(startLabel);
  const savedLabel = (await page.getByTestId("turn-label").textContent())?.trim() ?? "";

  await returnToMainMenuFromBand(page);
  await expect(page.getByTestId("main-menu-continue-btn")).toBeEnabled();
  await page.getByTestId("main-menu-continue-btn").click();
  await expect(page.getByTestId("top-band")).toBeVisible();
  await expect(page.getByTestId("turn-label")).toHaveText(savedLabel);

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

async function hoverUnexploredTile(page: Page): Promise<void> {
  const candidates = await page.evaluate((coords) => {
    const debug = (window as unknown as {
      __RAVENTIDE_DEBUG__: { getTileScreenPosition: (c: { q: number; r: number }) => { x: number; y: number } | null };
    }).__RAVENTIDE_DEBUG__;
    const out: { x: number; y: number; far: number }[] = [];
    for (const { q, r } of coords) {
      const p = debug.getTileScreenPosition({ q, r });
      if (p && p.x > 340 && p.x < 1240 && p.y > 120 && p.y < 660) out.push({ x: p.x, y: p.y, far: q + r });
    }
    return out.sort((a, b) => b.far - a.far);
  }, TWIN_FJORDS_TILE_COORDS);
  for (const c of candidates) {
    await page.mouse.move(c.x, c.y);
    await page.waitForTimeout(120);
    const hover = page.getByTestId("hover-hex");
    const text = (await hover.count()) > 0 ? ((await hover.textContent()) ?? "") : "";
    if (text.endsWith("Unexplored")) return;
  }
  throw new Error("no on-screen unexplored tile");
}

async function getTileCenter(page: Page, q: number, r: number): Promise<{ x: number; y: number }> {
  const pos = await page.evaluate(
    (coord) =>
      (
        window as unknown as {
          __RAVENTIDE_DEBUG__?: {
            getTileScreenPosition: (c: { q: number; r: number }) => { x: number; y: number } | null;
          };
        }
      ).__RAVENTIDE_DEBUG__?.getTileScreenPosition(coord) ?? null,
    { q, r }
  );
  expect(pos).not.toBeNull();
  return pos!;
}

test("M11 hover card shows the player's town and warband on their hex", async ({ page }) => {
  const { consoleErrors, pageErrors } = collectErrors(page);

  await startDefaultGame(page);
  await openBandPanel(page, "holds");
  await page.getByTestId("focus-start-0").click();
  const hrafnsvik = await getTileCenter(page, TWIN_FJORDS_START.q, TWIN_FJORDS_START.r);
  await page.mouse.move(hrafnsvik.x, hrafnsvik.y);

  const card = page.getByTestId("hover-card");
  await expect(card).toBeVisible();
  await expect(card).toContainText("Hrafnsvik");
  await expect(card).toContainText(/Garrison \d+/);
  await expect(card).toContainText("Clan Bjorn Hird");
  await expect(card).toContainText(/Combat rating \d+/);

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("M11 hover card shows nothing for an unexplored hex", async ({ page }) => {
  const { consoleErrors, pageErrors } = collectErrors(page);

  await startDefaultGame(page);
  await openBandPanel(page, "holds");
  await page.getByTestId("focus-start-0").click();
  await page.keyboard.press("Escape");
  await hoverUnexploredTile(page);
  await expect(page.getByTestId("hover-hex")).toHaveText(/· Unexplored$/);
  await expect(page.getByTestId("hover-card")).toHaveCount(0);

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("M11 unit name tooltips show stats on hover and keyboard focus", async ({ page }) => {
  const { consoleErrors, pageErrors } = collectErrors(page);

  await startDefaultGame(page);
  await openBandPanel(page, "army");
  await page.getByTestId("warband-btn-clan-bjorn-hird").click();
  await expect(page.getByTestId("warband-name")).toHaveText("Clan Bjorn Hird");

  await page.getByTestId("warband-name").hover();
  await expect(page.getByRole("tooltip")).toContainText(/Strength \d+/);
  await page.mouse.move(0, 400);
  await expect(page.getByRole("tooltip")).toHaveCount(0);

  await page.getByTestId("warband-name").focus();
  await expect(page.getByRole("tooltip")).toContainText(/Strength \d+/);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("tooltip")).toHaveCount(0);

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("M11 settlement drawer building tooltip shows cost, build time, and effect", async ({
  page
}) => {
  const { consoleErrors, pageErrors } = collectErrors(page);

  await startDefaultGame(page);
  await openBandPanel(page, "holds");
  await page.getByTestId("open-settlement-btn").click();
  await expect(page.getByTestId("settlement-drawer")).toBeVisible();

  await openSettlementTab(page, "build");
  const buildCard = page.locator('[data-testid="track-section-CIVIL"] .building-card .building-name').first();
  await buildCard.hover();
  const tooltip = page.getByRole("tooltip");
  await expect(tooltip).toContainText(/Build time \d+ turns/);
  await expect(tooltip).toContainText(/\+\d+ \S+/);

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("M11 Continue restores an autosave from a non-default map after reload", async ({ page }) => {
  const { consoleErrors, pageErrors } = collectErrors(page);

  await page.goto("/?debug");
  await expect(page.getByTestId("wasm-status")).toHaveText("ready");
  await page.getByTestId("main-menu-new-game-btn").click();
  await page.getByTestId("map-card-north-sea-rim").click();
  await page.getByTestId("setup-start-btn").click();
  await expect(page.getByTestId("map-label")).toContainText(NORTH_SEA_RIM_LABEL);

  const startLabel = (await page.getByTestId("turn-label").textContent())?.trim() ?? "";
  await page.getByTestId("advance-season-btn").click();
  await expect(page.getByTestId("turn-label")).not.toHaveText(startLabel);
  const savedLabel = (await page.getByTestId("turn-label").textContent())?.trim() ?? "";
  await returnToMainMenuFromBand(page);

  await page.reload();
  await expect(page.getByTestId("wasm-status")).toHaveText("ready");
  await expect(page.getByTestId("main-menu-continue-btn")).toBeEnabled();
  await page.getByTestId("main-menu-continue-btn").click();
  await expect(page.getByTestId("top-band")).toBeVisible();
  await expect(page.getByTestId("map-label")).toContainText(NORTH_SEA_RIM_LABEL);
  await expect(page.getByTestId("turn-label")).toHaveText(savedLabel);

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("M11 New Game clears the previous autosave", async ({ page }) => {
  const { consoleErrors, pageErrors } = collectErrors(page);

  await startDefaultGame(page);
  const startLabel = (await page.getByTestId("turn-label").textContent())?.trim() ?? "";
  await page.getByTestId("advance-season-btn").click();
  await expect(page.getByTestId("turn-label")).not.toHaveText(startLabel);

  await returnToMainMenuFromBand(page);
  await expect(page.getByTestId("main-menu-continue-btn")).toBeEnabled();

  await page.getByTestId("main-menu-new-game-btn").click();
  await page.getByTestId("setup-start-btn").click();
  await expect(page.getByTestId("turn-label")).toHaveText(startLabel);

  await returnToMainMenuFromBand(page);
  await expect(page.getByTestId("main-menu-continue-btn")).toBeDisabled();

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("M11 main menu moves focus inside and keeps Tab inside", async ({ page }) => {
  const { consoleErrors, pageErrors } = collectErrors(page);

  await page.goto("/?debug");
  await expect(page.getByTestId("wasm-status")).toHaveText("ready");
  await expect(page.getByTestId("main-menu-new-game-btn")).toBeFocused();

  await page.keyboard.press("Shift+Tab");
  await expect(page.getByTestId("main-menu-music").locator("summary").first()).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByTestId("main-menu-new-game-btn")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByTestId("main-menu-load-btn")).toBeFocused();

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("M11 Multiplayer cancelled from the main menu returns to the menu", async ({ page }) => {
  const { consoleErrors, pageErrors } = collectErrors(page);

  await page.goto("/?debug");
  await expect(page.getByTestId("wasm-status")).toHaveText("ready");
  await page.getByTestId("main-menu-multiplayer-btn").click();
  await expect(page.getByTestId("mp-modal")).toBeVisible();
  await page.getByTestId("mp-close-btn").click();

  await expect(page.getByTestId("mp-modal")).toHaveCount(0);
  await expect(page.getByTestId("main-menu")).toBeVisible();

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("M11 Multiplayer opened from the game band cancels back to the game", async ({ page }) => {
  const { consoleErrors, pageErrors } = collectErrors(page);

  await startDefaultGame(page);
  await openBandSettings(page);
  await page.getByTestId("open-multiplayer-btn").click();
  await expect(page.getByTestId("mp-modal")).toBeVisible();
  await page.getByTestId("mp-close-btn").click();

  await expect(page.getByTestId("mp-modal")).toHaveCount(0);
  await expect(page.getByTestId("top-band")).toBeVisible();
  await expect(page.getByTestId("main-menu")).toHaveCount(0);

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

