import { expect, test, type Page } from "@playwright/test";
import { HexMap, hexDistance, hexNeighbors, isWaterTerrain, TWIN_FJORDS_MAP, type AxialCoord } from "@raventide/engine";
import {
  openBandMenu,
  openBandPanel,
  startDefaultGame,
  TWIN_FJORDS_START,
  tileScreenPoint,
  villageApproachTile,
  type VillageDebugWindow
} from "./helpers";

async function marchHirdTo(page: Page, coord: AxialCoord): Promise<void> {
  const point = await tileScreenPoint(page, coord);
  await openBandPanel(page, "army");
  await page.getByTestId("warband-btn-clan-bjorn-hird").click();
  await page.mouse.click(point.x, point.y, { button: "right" });
  await page.getByTestId("march-warband-btn").click();
}

async function expectFogged(page: Page, coord: AxialCoord): Promise<void> {
  const point = await tileScreenPoint(page, coord);
  await page.mouse.click(point.x, point.y);
  await expect(page.getByTestId("selected-hex-coords")).toHaveText(`(${coord.q}, ${coord.r})`);
  await expect(page.getByTestId("selected-hex-visibility")).toHaveText("FOG");
}

async function advanceTurn(page: Page): Promise<void> {
  await page.getByTestId("advance-season-btn").click();
  await expect(page.getByTestId("advance-season-btn")).toBeEnabled({ timeout: 60_000 });
}

test("a village seen and then left out of sight stays remembered through saving to a file and loading it back", async ({
  page
}) => {
  test.setTimeout(240_000);
  await startDefaultGame(page);
  const villages = await page.evaluate(() => (window as VillageDebugWindow).__RAVENTIDE_DEBUG__!.getVillages());
  const village = villages.reduce((best, v) =>
    hexDistance(v.coord, TWIN_FJORDS_START) < hexDistance(best.coord, TWIN_FJORDS_START) ? v : best
  );
  const remembered = page.getByTestId(`focus-village-${village.id}`);
  const placeholder = page.getByTestId(`focus-village-site-${village.coord.q},${village.coord.r}`);

  await marchHirdTo(page, villageApproachTile(village.coord));
  for (let turn = 0; turn < 4 && (await page.getByTestId("village-actions").count()) === 0; turn++) {
    await advanceTurn(page);
  }
  await expect(page.getByTestId("village-actions")).toBeVisible();

  const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);
  const retreat = hexNeighbors(TWIN_FJORDS_START)
    .filter((n) => {
      const tile = map.getTile(n);
      return tile !== undefined && !isWaterTerrain(tile.terrain) && tile.terrain !== "MOUNTAINS";
    })
    .sort((a, b) => hexDistance(b, village.coord) - hexDistance(a, village.coord))[0]!;
  await marchHirdTo(page, retreat);
  for (let turn = 0; turn < 4 && (await page.getByTestId("village-actions").count()) > 0; turn++) {
    await advanceTurn(page);
  }
  await advanceTurn(page);
  await expectFogged(page, village.coord);
  await openBandPanel(page, "holds");
  await expect(remembered).toBeVisible();
  await expect(placeholder).toHaveCount(0);

  await openBandMenu(page, "save");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("save-file-btn").click()]);
  const savePath = await download.path();

  await page.getByTestId("load-file-input").setInputFiles(savePath);
  await expect(page.getByTestId("save-status")).toContainText("Loaded");
  await expectFogged(page, village.coord);
  await openBandPanel(page, "holds");
  await expect(remembered).toBeVisible();
  await expect(placeholder).toHaveCount(0);
});
