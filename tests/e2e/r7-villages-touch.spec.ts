import { expect, test, type Page } from "@playwright/test";
import { hexDistance, type AxialCoord } from "@raventide/engine";
import { openBandPanel, openBandSettings, startDefaultGame, TWIN_FJORDS_START, villageApproachTile } from "./helpers";

type VillageDebugWindow = Window & {
  __RAVENTIDE_DEBUG__?: {
    getVillages(): { id: string; name: string; coord: AxialCoord }[];
    getTileScreenPosition(coord: AxialCoord): { x: number; y: number } | null;
  };
};

async function tileCenter(page: Page, coord: AxialCoord): Promise<{ x: number; y: number }> {
  const pos = await page.evaluate(
    (c) => (window as VillageDebugWindow).__RAVENTIDE_DEBUG__!.getTileScreenPosition(c),
    coord
  );
  expect(pos).not.toBeNull();
  return pos!;
}

async function nearestVillage(page: Page): Promise<{ id: string; name: string; coord: AxialCoord }> {
  const villages = await page.evaluate(() => (window as VillageDebugWindow).__RAVENTIDE_DEBUG__!.getVillages());
  return villages.reduce((best, v) =>
    hexDistance(v.coord, TWIN_FJORDS_START) < hexDistance(best.coord, TWIN_FJORDS_START) ? v : best
  );
}

test("the Holds panel lists explored villages and the tribute demand makes one a tributary", async ({ page }) => {
  await startDefaultGame(page);
  const village = await nearestVillage(page);
  const approach = await tileCenter(page, villageApproachTile(village.coord));
  await openBandPanel(page, "army");
  await page.getByTestId("warband-btn-clan-bjorn-hird").click();
  await page.mouse.click(approach.x, approach.y, { button: "right" });
  await page.getByTestId("march-warband-btn").click();
  for (let turn = 0; turn < 4 && (await page.getByTestId("village-actions").count()) === 0; turn++) {
    await page.getByTestId("advance-season-btn").click();
    await expect(page.getByTestId("advance-season-btn")).toBeEnabled({ timeout: 60_000 });
  }
  await expect(page.getByTestId("village-actions")).toBeVisible();

  await page.getByTestId("village-tribute-btn").click();
  await expect(page.getByTestId("village-tribute-btn")).toBeDisabled();

  await page.getByTestId("advance-season-btn").click();
  await expect(page.getByTestId("advance-season-btn")).toBeEnabled({ timeout: 60_000 });
  await openBandPanel(page, "holds");
  const entry = page.getByTestId(`focus-village-${village.id}`);
  await expect(entry).toContainText(village.name);
  await expect(entry).toContainText("tributary");

  await page.getByTestId("focus-start-0").click();
  const before = await page.getByTestId("camera-state").textContent();
  await entry.click();
  await expect(page.getByTestId("camera-state")).not.toHaveText(before ?? "");
});

test.describe("phone touch", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("tapping the selected warband on its settlement does not open the settlement drawer", async ({ page }) => {
    await startDefaultGame(page);
    await openBandPanel(page, "army");
    await page.getByTestId("warband-btn-clan-bjorn-hird").click();
    await page.getByTestId("band-panel-close").click();
    const hold = await tileCenter(page, TWIN_FJORDS_START);
    await page.touchscreen.tap(hold.x, hold.y);
    await expect(page.getByTestId("settlement-drawer")).toHaveCount(0);
  });

  test("the March to picker plans a route to a village without tapping hexes", async ({ page }) => {
    await startDefaultGame(page);
    const village = await nearestVillage(page);
    await openBandSettings(page);
    await page.getByTestId("fow-toggle-btn").click();
    await page.getByTestId("band-btn-settings").click();
    await openBandPanel(page, "army");
    await page.getByTestId("warband-btn-clan-bjorn-hird").click();
    await page.getByTestId("band-panel-close").click();
    await page.getByTestId("march-destination-select").selectOption(`village:${village.id}`);
    await expect(page.getByTestId("march-warband-btn")).toBeVisible();
    await page.getByTestId("march-warband-btn").click();
    await expect(page.getByTestId("move-feedback")).not.toBeEmpty();
  });
});
