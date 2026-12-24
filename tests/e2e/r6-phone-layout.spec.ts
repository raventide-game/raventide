import { expect, test } from "@playwright/test";
import { startDefaultGame } from "./helpers";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test("phone keeps the turn label and both control rows inside the viewport", async ({ page }) => {
  await startDefaultGame(page);
  const layout = await page.evaluate(() => {
    const band = document.querySelector<HTMLElement>('[data-testid="top-band"]')!;
    const turn = document.querySelector<HTMLElement>(".band-turn")!;
    const camera = document.querySelector<HTMLElement>(".camera-controls")!;
    const turnRect = turn.getBoundingClientRect();
    const cameraRect = camera.getBoundingClientRect();
    return {
      bandOverflow: band.scrollWidth - band.clientWidth,
      turnRight: turnRect.right,
      turnHeight: turnRect.height,
      cameraOverflow: camera.scrollWidth - camera.clientWidth,
      cameraRight: cameraRect.right
    };
  });
  expect(layout.bandOverflow).toBeLessThanOrEqual(0);
  expect(layout.turnRight).toBeLessThanOrEqual(390);
  expect(layout.turnHeight).toBeLessThan(30);
  expect(layout.cameraOverflow).toBeLessThanOrEqual(0);
  expect(layout.cameraRight).toBeLessThanOrEqual(390);
});
