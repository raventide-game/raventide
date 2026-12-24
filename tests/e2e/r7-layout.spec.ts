import { expect, test, type Page } from "@playwright/test";
import { startDefaultGame, showCameraControls } from "./helpers";

type Box = { left: number; top: number; right: number; bottom: number };

async function boxOf(page: Page, selector: string): Promise<Box> {
  const box = await page.locator(selector).first().boundingBox();
  if (!box) throw new Error(`${selector} is not rendered`);
  return { left: box.x, top: box.y, right: box.x + box.width, bottom: box.y + box.height };
}

function overlaps(a: Box, b: Box): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

const VIEWPORTS = [
  { name: "desktop 1440x900", size: { width: 1440, height: 900 }, touch: false },
  { name: "tablet 1024x768 touch", size: { width: 1024, height: 768 }, touch: true },
  { name: "phone 390x844 touch", size: { width: 390, height: 844 }, touch: true }
];

for (const vp of VIEWPORTS) {
  test.describe(vp.name, () => {
    test.use({ viewport: vp.size, hasTouch: vp.touch, isMobile: vp.touch });

    test("band, camera bar and turn report stay inside the viewport without overlap", async ({ page }) => {
      await startDefaultGame(page);
      await showCameraControls(page);
      await page.getByTestId("advance-season-btn").click();
      await expect(page.getByTestId("turn-report")).toBeVisible();

      const band = await boxOf(page, '[data-testid="top-band"]');
      const pieces = {
        resources: await boxOf(page, ".band-resources"),
        advance: await boxOf(page, '[data-testid="advance-season-btn"]'),
        calendar: await boxOf(page, '[data-testid="band-calendar"]'),
        actions: await boxOf(page, ".band-actions"),
        camera: await boxOf(page, ".camera-controls"),
        bottomBar: await boxOf(page, ".hud-bottom-bar"),
        report: await boxOf(page, '[data-testid="turn-report"]')
      };
      for (const [name, box] of Object.entries({ band, ...pieces })) {
        expect(box.left, `${name} left edge`).toBeGreaterThanOrEqual(0);
        expect(box.top, `${name} top edge`).toBeGreaterThanOrEqual(0);
        expect(box.right, `${name} right edge`).toBeLessThanOrEqual(vp.size.width);
        expect(box.bottom, `${name} bottom edge`).toBeLessThanOrEqual(vp.size.height);
      }

      expect(overlaps(pieces.advance, pieces.actions), "advance over icon row").toBe(false);
      expect(overlaps(pieces.advance, pieces.calendar), "advance over turn label").toBe(false);
      expect(overlaps(pieces.report, pieces.bottomBar), "turn report over camera bar").toBe(false);
      expect(overlaps(pieces.report, band), "turn report over top band").toBe(false);
    });
  });
}
