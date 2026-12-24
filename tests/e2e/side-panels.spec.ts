import { expect, test, type Page } from "@playwright/test";
import { TWIN_FJORDS_START, openBandPanel, startDefaultGame } from "./helpers";

async function tileScreenPoint(page: Page, q: number, r: number): Promise<{ x: number; y: number }> {
  const point = await page.evaluate(
    (coord) =>
      (
        window as unknown as {
          __RAVENTIDE_DEBUG__: { getTileScreenPosition: (c: { q: number; r: number }) => { x: number; y: number } | null };
        }
      ).__RAVENTIDE_DEBUG__.getTileScreenPosition(coord),
    { q, r }
  );
  expect(point).not.toBeNull();
  return point!;
}

test("nothing selected at start leaves the map free of panels", async ({ page }) => {
  await startDefaultGame(page);
  await expect(page.getByTestId("band-panel")).toHaveCount(0);
  await expect(page.getByTestId("hex-inspector")).toHaveCount(0);
});

test("Army opens from the band, takes focus, and Escape returns focus to its button", async ({ page }) => {
  await startDefaultGame(page);
  await page.getByTestId("band-btn-army").click();
  await expect(page.getByTestId("band-panel-heading")).toHaveText("Army");
  await expect(page.getByTestId("band-panel-heading")).toBeFocused();
  await page.getByTestId("band-panel-heading").press("Escape");
  await expect(page.getByTestId("band-panel")).toHaveCount(0);
  await expect(page.getByTestId("band-btn-army")).toBeFocused();
});

test("only one band panel is open and its close button is visible", async ({ page }) => {
  await startDefaultGame(page);
  await openBandPanel(page, "holds");
  await openBandPanel(page, "army");
  await expect(page.getByTestId("band-panel-heading")).toHaveText("Army");
  await expect(page.getByTestId("band-panel")).toHaveCount(1);
  await page.getByTestId("band-panel-close").click();
  await expect(page.getByTestId("band-panel")).toHaveCount(0);
});

test("own settlement click opens the build menu and hides the hex inspector", async ({ page }) => {
  await startDefaultGame(page);
  const capital = await tileScreenPoint(page, TWIN_FJORDS_START.q, TWIN_FJORDS_START.r);
  await page.mouse.click(capital.x, capital.y);
  await expect(page.getByTestId("settlement-drawer")).toBeVisible();
  await expect(page.getByTestId("selected-hex-coords")).toHaveCount(0);
  await page.getByTestId("close-settlement-btn").click();
  await expect(page.getByTestId("settlement-drawer")).toHaveCount(0);
});

test("the hex inspector follows the keyboard cursor after arrow steps and Enter", async ({ page }) => {
  await startDefaultGame(page);
  await openBandPanel(page, "army");
  await page.getByTestId("warband-btn-clan-bjorn-hird").click();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("selected-hex-coords")).toHaveText(`(${TWIN_FJORDS_START.q + 1}, ${TWIN_FJORDS_START.r})`);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("selected-hex-coords")).toHaveText(`(${TWIN_FJORDS_START.q + 2}, ${TWIN_FJORDS_START.r})`);
});
