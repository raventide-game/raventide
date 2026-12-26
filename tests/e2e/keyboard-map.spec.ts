import { expect, test, type Page } from "@playwright/test";
import { TWIN_FJORDS_START, openBandPanel, openBandSettings, returnToMainMenuFromBand, startDefaultGame } from "./helpers";

type KeyboardDebugWindow = Window & {
  __RAVENTIDE_DEBUG__?: {
    getKeyboardCursor(): { q: number; r: number } | null;
    getWarbandRenderState(id: string): { coord: { q: number; r: number } } | null;
  };
};

function readKeyboardCursor(page: Page) {
  return page.evaluate(() => (window as KeyboardDebugWindow).__RAVENTIDE_DEBUG__!.getKeyboardCursor());
}

function readCameraLabel(page: Page) {
  return page.evaluate(() => document.body.innerText.match(/Cam \([^)]*\)/)?.[0] ?? "");
}

test("arrow keys step a hex cursor for the selected warband and Escape cancels it", async ({ page }) => {
  await startDefaultGame(page);
  await openBandPanel(page, "army");
  await page.getByTestId("warband-btn-clan-bjorn-hird").click();
  await expect.poll(() => readKeyboardCursor(page)).toEqual(TWIN_FJORDS_START);
  await expect(page.getByText(/Enter plans the route, Enter again or Confirm march moves the warband/)).toBeVisible();

  await page.keyboard.press("ArrowRight");
  await expect.poll(() => readKeyboardCursor(page)).toEqual({ q: TWIN_FJORDS_START.q + 1, r: TWIN_FJORDS_START.r });

  await page.keyboard.press("Escape");
  await expect.poll(() => readKeyboardCursor(page)).toBeNull();
});

test("arrow keys pan the camera on a single tap when no warband cursor is active", async ({ page }) => {
  await startDefaultGame(page);
  await page.keyboard.press("Escape");
  await expect.poll(() => readKeyboardCursor(page)).toBeNull();
  const before = await readCameraLabel(page);
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => readCameraLabel(page)).not.toBe(before);
});

test("Enter on a focusable non-button element neither plans nor confirms a march", async ({ page }) => {
  await startDefaultGame(page);
  await openBandPanel(page, "army");
  await page.getByTestId("warband-btn-clan-bjorn-hird").click();
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => readKeyboardCursor(page)).toEqual({ q: TWIN_FJORDS_START.q + 1, r: TWIN_FJORDS_START.r });

  await page.getByTestId("warband-name").focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  await expect(page.getByTestId("march-plan-summary")).toHaveCount(0);

  await page.getByTestId("band-panel-heading").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("march-warband-btn")).toHaveText("Confirm march");

  await page.getByTestId("warband-name").focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  await expect(page.getByTestId("march-warband-btn")).toHaveText("Confirm march");
  await expect.poll(() => readKeyboardCursor(page)).toEqual({ q: TWIN_FJORDS_START.q + 1, r: TWIN_FJORDS_START.r });
});

test("keys pressed while a modal is open neither move the cursor nor plan a march behind it", async ({ page }) => {
  await startDefaultGame(page);
  await openBandPanel(page, "army");
  await page.getByTestId("warband-btn-clan-bjorn-hird").click();
  await page.keyboard.press("ArrowRight");
  const stepped = { q: TWIN_FJORDS_START.q + 1, r: TWIN_FJORDS_START.r };
  await expect.poll(() => readKeyboardCursor(page)).toEqual(stepped);

  await page.getByTestId("band-btn-progression").click();
  await expect(page.getByTestId("progression-modal").getByRole("dialog")).toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowRight");
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect.poll(() => readKeyboardCursor(page)).toEqual(stepped);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("progression-modal")).toHaveCount(0);
  await expect(page.getByTestId("march-plan-summary")).toHaveCount(0);
});

test("Enter still plans and confirms a march after resuming from the main menu", async ({ page }) => {
  await startDefaultGame(page);
  await returnToMainMenuFromBand(page);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("main-menu")).toHaveCount(0);

  await openBandPanel(page, "army");
  await page.getByTestId("warband-btn-clan-bjorn-hird").click();
  await page.keyboard.press("ArrowRight");
  await page.getByTestId("band-panel-heading").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("march-warband-btn")).toHaveText("Confirm march");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("march-plan-summary")).toHaveCount(0);
});

test("keys pressed behind the main menu neither move the cursor nor confirm a planned march", async ({ page }) => {
  await startDefaultGame(page);
  await openBandPanel(page, "army");
  await page.getByTestId("warband-btn-clan-bjorn-hird").click();
  await page.keyboard.press("ArrowRight");
  const stepped = { q: TWIN_FJORDS_START.q + 1, r: TWIN_FJORDS_START.r };
  await page.getByTestId("band-panel-heading").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("march-warband-btn")).toHaveText("Confirm march");
  const position = () =>
    page.evaluate(
      () => (window as KeyboardDebugWindow).__RAVENTIDE_DEBUG__!.getWarbandRenderState("clan-bjorn-hird")!.coord
    );
  const before = await position();

  await returnToMainMenuFromBand(page);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect.poll(() => readKeyboardCursor(page)).toEqual(stepped);
  await expect(page.getByTestId("main-menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("main-menu")).toHaveCount(0);
  expect(await position()).toEqual(before);
  await expect(page.getByTestId("march-plan-summary")).toHaveCount(1);
});

test("a dialog outside the app root does not block map keys", async ({ page }) => {
  await startDefaultGame(page);
  await openBandPanel(page, "army");
  await page.getByTestId("warband-btn-clan-bjorn-hird").click();
  await expect.poll(() => readKeyboardCursor(page)).toEqual(TWIN_FJORDS_START);
  await page.evaluate(() => {
    const foreign = document.createElement("div");
    foreign.setAttribute("role", "dialog");
    foreign.setAttribute("aria-modal", "true");
    document.body.appendChild(foreign);
  });
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => readKeyboardCursor(page)).toEqual({ q: TWIN_FJORDS_START.q + 1, r: TWIN_FJORDS_START.r });
});

async function expectTabStaysInside(page: Page, testId: string): Promise<void> {
  const dialog = page.getByTestId(testId).getByRole("dialog");
  await expect(dialog).toBeFocused();
  for (let i = 0; i < 60; i += 1) await page.keyboard.press(i % 3 === 0 ? "Shift+Tab" : "Tab");
  expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
}

test("the hold drawer and the battle modal take focus and keep Tab inside", async ({ page }) => {
  await startDefaultGame(page);
  await openBandPanel(page, "holds");
  await page.getByTestId("open-settlement-btn").click();
  await expectTabStaysInside(page, "settlement-drawer");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("settlement-drawer")).toHaveCount(0);

  await openBandSettings(page);
  await page.getByTestId("open-battle-sim-btn").click();
  await expectTabStaysInside(page, "battle-modal");
});

test("the main menu takes focus and traps Tab in a browser without checkVisibility", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    delete (Element.prototype as { checkVisibility?: unknown }).checkVisibility;
  });
  await page.goto("/");
  await expect(page.getByTestId("main-menu-new-game-btn")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(page.locator("[data-testid=main-menu-music] > summary")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByTestId("main-menu-new-game-btn")).toBeFocused();
  expect(errors).toEqual([]);
});
