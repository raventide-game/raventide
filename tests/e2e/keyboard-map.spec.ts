import { expect, test, type Page } from "@playwright/test";
import { TWIN_FJORDS_START, openBandPanel, startDefaultGame } from "./helpers";

type KeyboardDebugWindow = Window & {
  __RAVENTIDE_DEBUG__?: { getKeyboardCursor(): { q: number; r: number } | null };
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
