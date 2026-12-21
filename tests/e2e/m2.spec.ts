import { expect, test } from "@playwright/test";

test("M2 warbands move, embark, reveal 3-tier Fog of War, and replenish MP on season advance", async ({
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
  await expect(page.getByTestId("fow-toggle-btn")).toHaveText("FoW: On");

  // Capture initial Turn 1 view with 3-tier Fog of War active (Visible + Fog around Hrafnsvik, dark Shroud beyond)
  const initialFow = (await page.getByTestId("fow-counts").textContent())?.trim() ?? "";
  expect(initialFow).toMatch(/^\d+ Vis · \d+ Fog · \d+ Shroud$/);

  // Select Clan Bjorn Scouts (fast 6.0 MP scout with +2 vision & stealth detection)
  await page.getByTestId("warband-btn-clan-bjorn-scout").click();
  await expect(page.getByTestId("warband-panel")).toBeVisible();
  await expect(page.getByTestId("warband-name")).toHaveText("Clan Bjorn Scouts");
  await expect(page.getByTestId("warband-mp")).toHaveText("6.0 / 6.0 MP");
  await expect(page.getByTestId("warband-status")).toContainText("Detects Stealth");

  await page.screenshot({ path: "test-results/m2-fow-initial-scout.png" });

  // Right-click east on the canvas (reachable tile from Hrafnsvik scout) to march and push back Fog of War
  const canvas = page.locator('[data-testid="canvas-host"] canvas');
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  const cx = box!.x + box!.width / 2;
  const cy = box!.y + box!.height / 2;

  await page.mouse.click(cx + 120, cy + 25, { button: "right" });

  // Verify scout spent MP and pushed back Fog of War (fewer shroud tiles than initial!)
  await expect(page.getByTestId("warband-mp")).not.toHaveText("6.0 / 6.0 MP");
  const movedFow = (await page.getByTestId("fow-counts").textContent())?.trim() ?? "";
  expect(movedFow).not.toBe(initialFow);

  const parseShroud = (text: string): number => {
    const m = text.match(/(\d+) Shroud/);
    return m ? Number(m[1]) : -1;
  };
  expect(parseShroud(movedFow)).toBeLessThan(parseShroud(initialFow));

  // Capture post-movement screenshot showing black shroud -> dimmed fog -> lit visible transition
  await page.screenshot({ path: "test-results/m2-fow-after-move.png" });

  // Advance season and verify MP replenishes back to 6.0 / 6.0 MP
  await page.getByTestId("advance-season-btn").click();
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 2 · Summer 793");
  await expect(page.getByTestId("warband-mp")).toHaveText("6.0 / 6.0 MP");

  // Verify FoW toggle works cleanly
  await page.getByTestId("fow-toggle-btn").click();
  await expect(page.getByTestId("fow-toggle-btn")).toHaveText("FoW: Off");
  await page.getByTestId("fow-toggle-btn").click();
  await expect(page.getByTestId("fow-toggle-btn")).toHaveText("FoW: On");

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
