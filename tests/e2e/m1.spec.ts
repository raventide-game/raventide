import { expect, test, type Page } from "@playwright/test";
import { TWIN_FJORDS_LABEL, TWIN_FJORDS_START, openBandPanel, startDefaultGame } from "./helpers";

async function openBandMenu(page: Page, menu: "save" | "settings"): Promise<void> {
  if (!(await page.getByTestId(`band-menu-${menu}`).isVisible())) {
    await page.getByTestId(`band-btn-${menu}`).click();
  }
}

test("M1 Twin Fjords 2.5D world renders, picks hexes, pans/zooms/rotates, and previews paths", async ({
  page
}) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  });
  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });

  await startDefaultGame(page);

  await expect(page.getByTestId("wasm-status")).toHaveText("ready");
  await expect(page.getByTestId("webgl-status")).toHaveText("ready");
  await expect(page.getByTestId("map-label")).toHaveText(TWIN_FJORDS_LABEL);
  await openBandPanel(page, "holds");
  await page.getByTestId("focus-start-0").click();
  await expect(page.getByTestId("selected-hex-name")).toHaveText("Hrafnsvik");
  await expect(page.getByTestId("selected-hex-coords")).toHaveText(`(${TWIN_FJORDS_START.q}, ${TWIN_FJORDS_START.r})`);

  // Preview overland route from Hrafnsvik to Ulfheim
  await page.getByTestId("preview-rival-route-btn").click();
  await expect(page.getByTestId("path-summary")).toContainText(/^Route: \d+ steps · [\d.]+ MP/);

  // Capture full Twin Fjords overview with land route highlighted
  await page.screenshot({ path: "test-results/m1-twin-fjords.png" });

  // Switch to Fjord Ship mode and verify naval route around the fjords
  await page.getByTestId("mode-naval_shallow").click();
  await expect(page.getByTestId("path-summary")).toContainText(/^Route: \d+ steps · [\d.]+ MP/);

  // Switch back to Land mode before direct canvas picking & Shift+Click path preview
  await page.getByTestId("mode-land").click();

  // Click directly on the 3D canvas center to verify raycast hex picking
  const canvas = page.locator('[data-testid="canvas-host"] canvas:not(.map-minimap)');
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  const centerX = box!.x + box!.width / 2;
  const centerY = box!.y + box!.height / 2;
  const tilePos = (coord: { q: number; r: number }) =>
    page.evaluate(
      (c) =>
        (window as unknown as {
          __RAVENTIDE_DEBUG__?: { getTileScreenPosition: (t: { q: number; r: number }) => { x: number; y: number } | null };
        }).__RAVENTIDE_DEBUG__!.getTileScreenPosition(c),
      coord
    );
  const eastOfHold = await tilePos({ q: TWIN_FJORDS_START.q + 2, r: TWIN_FJORDS_START.r });
  expect(eastOfHold).not.toBeNull();
  await page.mouse.click(eastOfHold!.x, eastOfHold!.y);

  // Selected hex must change away from Hrafnsvik to a central tile
  await expect(page.getByTestId("selected-hex-coords")).toHaveText(/^\(-?\d+, -?\d+\)$/);
  await expect(page.getByTestId("selected-hex-coords")).not.toHaveText(`(${TWIN_FJORDS_START.q}, ${TWIN_FJORDS_START.r})`);

  // Direct Shift+Click on another hex on the canvas previews a path
  await page.keyboard.down("Shift");
  const holdTile = await tilePos(TWIN_FJORDS_START);
  expect(holdTile).not.toBeNull();
  await page.mouse.click(holdTile!.x, holdTile!.y);
  await page.keyboard.up("Shift");
  await expect(page.getByTestId("path-summary")).toContainText(/^Route: \d+ steps · /);

  // Verify camera pan, zoom, and rotate controls
  const initialCam = (await page.getByTestId("camera-state").textContent())?.trim() ?? "";
  await page.getByTestId("cam-pan-right").click();
  await page.getByTestId("cam-zoom-in").click();
  await page.getByTestId("cam-zoom-in").click();
  await page.getByTestId("cam-rotate-right").click();

  await expect(page.getByTestId("camera-state")).not.toHaveText(initialCam);
  await expect(page.getByTestId("camera-state")).toContainText("Zoom 9.0");
  await expect(page.getByTestId("camera-state")).toContainText("Yaw 0.35");
  const movedCam = (await page.getByTestId("camera-state").textContent())?.trim() ?? "";

  // Test mouse wheel zoom on the canvas
  await page.mouse.move(centerX, centerY);
  await page.mouse.wheel(0, 120);
  await expect(page.getByTestId("camera-state")).not.toHaveText(movedCam);
  const wheelCam = (await page.getByTestId("camera-state").textContent())?.trim() ?? "";

  // Test pointer-drag camera pan on the canvas
  await page.mouse.move(centerX, centerY);
  await page.mouse.down();
  await page.mouse.move(centerX - 80, centerY - 50, { steps: 6 });
  await page.mouse.up();
  await expect(page.getByTestId("camera-state")).not.toHaveText(wheelCam);

  // Capture zoomed & rotated close-up screenshot for visual inspection
  await page.screenshot({ path: "test-results/m1-zoomed-rotated.png" });

  // Verify hex grid toggle cycles Subtle -> Off -> Bold -> Subtle (via button & hotkey G)
  await openBandMenu(page, "settings");
  await expect(page.getByTestId("grid-mode-btn")).toHaveText("Grid: Subtle");
  await page.getByTestId("grid-mode-btn").click();
  await expect(page.getByTestId("grid-mode-btn")).toHaveText("Grid: Off");
  await page.screenshot({ path: "test-results/m15-grid-off.png" });
  await page.getByTestId("grid-mode-btn").click();
  await expect(page.getByTestId("grid-mode-btn")).toHaveText("Grid: Bold");
  await page.keyboard.press("g");
  await expect(page.getByTestId("grid-mode-btn")).toHaveText("Grid: Subtle");

  // Verify camera reset restores initial state
  await page.getByTestId("cam-reset").click();
  await expect(page.getByTestId("camera-state")).toContainText("Zoom 28.0");
  await expect(page.getByTestId("camera-state")).toContainText("Yaw 0.00");

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
