import { expect, test, type Page } from "@playwright/test";
import { startDefaultGame } from "./helpers";

function collectErrors(page: Page): { consoleErrors: string[]; pageErrors: string[] } {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(err.message));
  return { consoleErrors, pageErrors };
}

async function mainMenuFromBand(page: Page): Promise<void> {
  await page.getByTestId("band-btn-settings").click();
  await expect(page.getByTestId("band-menu-settings")).toBeVisible();
  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByTestId("band-main-menu-btn").click();
  await expect(page.getByTestId("main-menu")).toBeVisible();
}

test("M11 main menu opens on load and New Game opens the setup screen", async ({ page }) => {
  const { consoleErrors, pageErrors } = collectErrors(page);

  await page.goto("/");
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

  await page.goto("/");
  await expect(page.getByTestId("wasm-status")).toHaveText("ready");
  await page.getByTestId("main-menu-new-game-btn").click();
  await page.getByTestId("map-card-north-sea-rim").click();
  await page.getByTestId("setup-bot-count").selectOption("2");
  await page.getByTestId("setup-start-btn").click();

  await expect(page.getByTestId("game-setup")).toHaveCount(0);
  await expect(page.getByTestId("top-band")).toBeVisible();
  await expect(page.getByTestId("map-label")).toContainText("The North Sea Rim · 660 Hexes");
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
  const canvasBox = await page.locator('[data-testid="canvas-host"] canvas').boundingBox();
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

  await page.getByTestId("band-calendar").focus();
  await page.keyboard.press("Tab");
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
  await mainMenuFromBand(page);
  await expect(page.getByTestId("main-menu-new-game-btn")).toBeVisible();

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

  await mainMenuFromBand(page);
  await expect(page.getByTestId("main-menu-continue-btn")).toBeEnabled();

  await page.getByTestId("main-menu-new-game-btn").click();
  await page.getByTestId("setup-seed-input").fill("12345");
  await page.getByTestId("setup-start-btn").click();
  await expect(page.getByTestId("turn-label")).toHaveText(startLabel);

  await mainMenuFromBand(page);
  await page.getByTestId("main-menu-continue-btn").click();
  await expect(page.getByTestId("top-band")).toBeVisible();
  await expect(page.getByTestId("turn-label")).toHaveText(savedLabel);

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
