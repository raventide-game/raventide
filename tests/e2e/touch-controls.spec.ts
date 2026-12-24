import { expect, test, type Page } from "@playwright/test";
import { TWIN_FJORDS_START, openBandPanel, startDefaultGame } from "./helpers";

type Point = { x: number; y: number };

async function tileScreenPoint(page: Page, q: number, r: number): Promise<Point> {
  const point = await page.evaluate(
    (coord) =>
      (
        window as unknown as {
          __RAVENTIDE_DEBUG__: { getTileScreenPosition: (c: { q: number; r: number }) => Point | null };
        }
      ).__RAVENTIDE_DEBUG__.getTileScreenPosition(coord),
    { q, r }
  );
  expect(point).not.toBeNull();
  return point!;
}

test.describe("tablet touch at 1024x768", () => {
  test.use({ hasTouch: true, viewport: { width: 1024, height: 768 } });

  test("tap march previews a hex and a Confirm button sends the warband", async ({ page }) => {
    await startDefaultGame(page);
    await openBandPanel(page, "army");
    await page.getByTestId("warband-btn-clan-bjorn-hird").tap();
    const target = await tileScreenPoint(page, TWIN_FJORDS_START.q + 1, TWIN_FJORDS_START.r);
    await page.touchscreen.tap(target.x, target.y);
    await expect(page.getByTestId("march-plan-summary")).toBeVisible();
    const mpBefore = await page.getByTestId("warband-mp").textContent();
    await page.getByTestId("march-warband-btn").tap();
    await expect(page.getByTestId("march-plan")).toHaveCount(0);
    await expect(page.getByTestId("warband-mp")).not.toHaveText(mpBefore ?? "");
  });

  test("two-finger pinch changes the camera distance", async ({ page }) => {
    await startDefaultGame(page);
    const before = await page.getByTestId("camera-state").textContent();
    await page.evaluate(() => {
      const canvas = document.querySelector<HTMLCanvasElement>('[data-testid="canvas-host"] canvas:not(.map-minimap)')!;
      const fire = (target: EventTarget, type: string, id: number, x: number, y: number) =>
        target.dispatchEvent(
          new PointerEvent(type, {
            pointerId: id,
            pointerType: "touch",
            isPrimary: id === 1,
            clientX: x,
            clientY: y,
            button: 0,
            buttons: type === "pointerup" ? 0 : 1,
            bubbles: true
          })
        );
      fire(canvas, "pointerdown", 1, 480, 380);
      fire(canvas, "pointerdown", 2, 560, 380);
      for (let step = 1; step <= 12; step += 1) {
        fire(window, "pointermove", 1, 480 - step * 6, 380);
        fire(window, "pointermove", 2, 560 + step * 6, 380);
      }
      fire(window, "pointerup", 1, 408, 380);
      fire(window, "pointerup", 2, 632, 380);
    });
    await expect.poll(() => page.getByTestId("camera-state").textContent()).not.toBe(before);
  });
});

test.describe("phone touch at 390x844", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("select a hold, build, and advance the month", async ({ page }) => {
    await startDefaultGame(page);
    const turnBefore = await page.getByTestId("turn-label").textContent();
    await openBandPanel(page, "holds");
    await page.getByTestId("open-settlement-btn").tap();
    await expect(page.getByTestId("settlement-drawer")).toBeVisible();
    await page.locator('[data-testid^="build-"]:not([disabled])').first().tap();
    await page.getByTestId("close-settlement-btn").tap();
    await page.getByTestId("advance-season-btn").tap();
    await expect(page.getByTestId("turn-label")).not.toHaveText(turnBefore ?? "");
  });
});
