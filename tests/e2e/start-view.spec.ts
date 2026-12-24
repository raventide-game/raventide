import { expect, test } from "@playwright/test";
import { TWIN_FJORDS_START, startDefaultGame } from "./helpers";

const LEFT_PANEL_EDGE_PX = 344;
const RIGHT_PANEL_EDGE_PX = 336;
const START_HOLD = TWIN_FJORDS_START;

type StartDebugWindow = Window & {
  __RAVENTIDE_DEBUG__?: {
    getTileScreenPosition(coord: { q: number; r: number }): { x: number; y: number } | null;
  };
};

for (const [width, height] of [
  [1440, 900],
  [1280, 800],
  [1024, 768]
] as const) {
  test(`start view centers the start hold between the panels at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await startDefaultGame(page);
    const hold = await page.evaluate(
      (coord) => (window as StartDebugWindow).__RAVENTIDE_DEBUG__!.getTileScreenPosition(coord),
      START_HOLD
    );
    expect(hold).not.toBeNull();
    expect(hold!.x).toBeGreaterThan(LEFT_PANEL_EDGE_PX);
    expect(hold!.x).toBeLessThan(width - RIGHT_PANEL_EDGE_PX);
  });
}
