import { expect, test } from "@playwright/test";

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

  await page.goto("/");

  await expect(page.getByTestId("wasm-status")).toHaveText("ready");
  await expect(page.getByTestId("webgl-status")).toHaveText("ready");
  await expect(page.getByTestId("map-label")).toHaveText("Twin Fjords · 432 Hexes");
  await expect(page.getByTestId("selected-hex-name")).toHaveText("Hrafnsvik");
  await expect(page.getByTestId("selected-hex-coords")).toHaveText("(2, 4)");

  // Preview overland route from Hrafnsvik to Ulfheim
  await page.getByTestId("preview-rival-route-btn").click();
  await expect(page.getByTestId("path-summary")).toContainText("Route: 21 steps · 24.5 MP");

  // Capture full Twin Fjords overview with land route highlighted
  await page.screenshot({ path: "test-results/m1-twin-fjords.png" });

  // Switch to Fjord Ship mode and verify naval route around the fjords
  await page.getByTestId("mode-naval_shallow").click();
  await expect(page.getByTestId("path-summary")).toContainText("Route: 36 steps · 36.0 MP");

  // Click directly on the 3D canvas center to verify raycast hex picking
  const canvas = page.locator('[data-testid="canvas-host"] canvas');
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  const centerX = box!.x + box!.width / 2;
  const centerY = box!.y + box!.height / 2;
  await page.mouse.click(centerX, centerY);

  // Selected hex must change away from Hrafnsvik (2, 4) to a central tile
  const pickedCoords = (await page.getByTestId("selected-hex-coords").textContent())?.trim() ?? "";
  expect(pickedCoords).toMatch(/^\(-?\d+, -?\d+\)$/);
  expect(pickedCoords).not.toBe("(2, 4)");

  // Verify camera pan, zoom, and rotate controls
  const initialCam = (await page.getByTestId("camera-state").textContent())?.trim() ?? "";
  await page.getByTestId("cam-pan-right").click();
  await page.getByTestId("cam-zoom-in").click();
  await page.getByTestId("cam-zoom-in").click();
  await page.getByTestId("cam-rotate-right").click();

  const movedCam = (await page.getByTestId("camera-state").textContent())?.trim() ?? "";
  expect(movedCam).not.toBe(initialCam);
  expect(movedCam).toContain("Zoom 20.0");
  expect(movedCam).toContain("Yaw 0.35");

  // Also test mouse wheel zoom on the canvas
  await page.mouse.move(centerX, centerY);
  await page.mouse.wheel(0, -120);
  const wheelCam = (await page.getByTestId("camera-state").textContent())?.trim() ?? "";
  expect(wheelCam).not.toBe(movedCam);

  // Capture zoomed & rotated close-up screenshot for visual inspection
  await page.screenshot({ path: "test-results/m1-zoomed-rotated.png" });

  // Verify camera reset restores initial state
  await page.getByTestId("cam-reset").click();
  await expect(page.getByTestId("camera-state")).toHaveText(initialCam);

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
