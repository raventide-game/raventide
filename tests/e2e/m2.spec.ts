import { expect, test, type Page } from "@playwright/test";
import { TWIN_FJORDS_EMBARK_TILE, TWIN_FJORDS_LAND_TARGET, TWIN_FJORDS_SHROUD_TILE, openBandPanel, startDefaultGame } from "./helpers";

async function getTilePos(page: Page, q: number, r: number): Promise<{ x: number; y: number }> {
  const pos = await page.evaluate(
    (coord) =>
      (
        window as unknown as {
          __RAVENTIDE_DEBUG__?: {
            getTileScreenPosition: (c: { q: number; r: number }) => { x: number; y: number } | null;
          };
        }
      ).__RAVENTIDE_DEBUG__?.getTileScreenPosition(coord) ?? null,
    { q, r }
  );
  expect(pos).not.toBeNull();
  return pos!;
}

async function openBandMenu(page: Page, menu: "save" | "settings"): Promise<void> {
  if (!(await page.getByTestId(`band-menu-${menu}`).isVisible())) {
    await page.getByTestId(`band-btn-${menu}`).click();
  }
}

test("M2 warbands move, embark, reveal 3-tier Fog of War, mask unexplored shroud, and replenish MP on season advance", async ({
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
  await openBandMenu(page, "settings");
  await expect(page.getByTestId("fow-toggle-btn")).toHaveText("Fog of war: On");

  // Initial load automatically selects the human faction's starting Hird at Hrafnsvik (2, 4)
  await openBandPanel(page, "holds");
  await page.getByTestId("focus-start-0").click();
  await expect(page.getByTestId("selected-hex-name")).toHaveText("Hrafnsvik");
  await expect(page.getByTestId("warband-panel")).toBeVisible();
  await expect(page.getByTestId("warband-name")).toHaveText("Clan Bjorn Hird");
  await expect(page.getByTestId("warband-mp")).toHaveText("4.0 / 4.0 MP");

  // Capture initial Turn 1 view with 3-tier Fog of War active (Visible + Fog around Hrafnsvik, dark Shroud beyond)
  const initialFow = (await page.getByTestId("fow-counts").textContent())?.trim() ?? "";
  expect(initialFow).toMatch(/^\d+ Vis · \d+ Fog · \d+ Unexplored$/);

  // Center camera on Hrafnsvik so the coastal fjord tile is clear of the side HUD panels,
  // then embark Clan Bjorn Hird directly onto that tile via Right-Click
  await openBandPanel(page, "holds");
  await page.getByTestId("focus-start-0").click();
  const coastPos = await getTilePos(page, TWIN_FJORDS_EMBARK_TILE.q, TWIN_FJORDS_EMBARK_TILE.r);
  await page.mouse.click(coastPos.x, coastPos.y, { button: "right" });
  await page.getByTestId("march-warband-btn").click();
  await expect(page.getByTestId("warband-status")).toHaveText("Embarked (Fjord Boat)");
  await expect(page.getByTestId("warband-mp")).toHaveText("3.0 / 4.0 MP");

  // Select Clan Bjorn Scouts (fast 6.0 MP scout with +2 vision & stealth detection)
  await openBandPanel(page, "army");
  await page.getByTestId("warband-btn-clan-bjorn-scout").click();
  await expect(page.getByTestId("warband-name")).toHaveText("Clan Bjorn Scouts");
  await expect(page.getByTestId("warband-mp")).toHaveText("6.0 / 6.0 MP");
  await expect(page.getByTestId("warband-status")).toContainText("Detects Stealth");

  await page.screenshot({ path: "test-results/m2-fow-initial-scout.png" });

  // Right-click the inland land target to march scout and push back Fog of War
  const inlandPos = await getTilePos(page, TWIN_FJORDS_LAND_TARGET.q, TWIN_FJORDS_LAND_TARGET.r);
  await page.mouse.click(inlandPos.x, inlandPos.y, { button: "right" });
  await page.getByTestId("march-warband-btn").click();

  // Verify scout spent MP and pushed back Fog of War (fewer shroud tiles than initial!)
  await expect(page.getByTestId("warband-mp")).not.toHaveText("6.0 / 6.0 MP");
  const movedFow = (await page.getByTestId("fow-counts").textContent())?.trim() ?? "";
  expect(movedFow).not.toBe(initialFow);

  const parseShroud = (text: string): number => {
    const m = text.match(/(\d+) Unexplored/);
    return m ? Number(m[1]) : -1;
  };
  expect(parseShroud(movedFow)).toBeLessThan(parseShroud(initialFow));

  // Capture post-movement screenshot showing embarked longship, twilight FOG props, and black shroud
  await page.screenshot({ path: "test-results/m2-fow-after-move.png" });

  // Reset camera to full overview so the central unexplored tile is cleanly visible on screen
  await page.getByTestId("cam-reset").click();
  const shroudPos = await getTilePos(page, TWIN_FJORDS_SHROUD_TILE.q, TWIN_FJORDS_SHROUD_TILE.r);
  await page.mouse.move(shroudPos.x, shroudPos.y);
  await expect(page.getByTestId("hover-hex")).toHaveText(`Hover: (${TWIN_FJORDS_SHROUD_TILE.q}, ${TWIN_FJORDS_SHROUD_TILE.r}) · Unexplored`);
  await page.mouse.click(shroudPos.x, shroudPos.y);
  await expect(page.getByTestId("selected-hex-name")).toHaveText("Unexplored");
  await expect(page.getByTestId("selected-hex-coords")).toHaveText(`(${TWIN_FJORDS_SHROUD_TILE.q}, ${TWIN_FJORDS_SHROUD_TILE.r})`);
  await expect(page.getByTestId("selected-hex-visibility")).toHaveText("UNEXPLORED");
  await expect(page.getByTestId("selected-hex-terrain")).toHaveCount(0);
  await expect(page.getByTestId("selected-hex-elevation")).toHaveCount(0);

  // Re-select scout, advance three months to Summer, and verify seasonal MP replenishes (+1.0 MP in Summer)
  await page.getByTestId("warband-btn-clan-bjorn-scout").click();
  await page.getByTestId("advance-season-btn").click();
  await page.getByTestId("advance-season-btn").click();
  await page.getByTestId("advance-season-btn").click();
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 4 · Early Summer, Year 793");
  await expect(page.getByTestId("warband-mp")).toHaveText("7.0 / 7.0 MP");

  // Verify FoW toggle works cleanly
  await openBandMenu(page, "settings");
  await page.getByTestId("fow-toggle-btn").click();
  await expect(page.getByTestId("fow-toggle-btn")).toHaveText("Fog of war: Off");
  await page.getByTestId("fow-toggle-btn").click();
  await expect(page.getByTestId("fow-toggle-btn")).toHaveText("Fog of war: On");

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
