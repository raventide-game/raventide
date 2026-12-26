import { expect, test, type Page } from "@playwright/test";
import { hexDistance } from "@raventide/engine";
import {
  openBandPanel,
  startDefaultGame,
  TWIN_FJORDS_START,
  TWIN_FJORDS_TILE_COORDS,
  showCameraControls
} from "./helpers";

interface RoadsDebug {
  getRoadSegmentCount: () => number;
  getRenderStats: () => { drawCalls: number; initMs: number };
  getTileScreenPosition: (c: { q: number; r: number }) => { x: number; y: number } | null;
  getWarbandRenderState: (
    id: string
  ) => { coord: { q: number; r: number }; animating: boolean } | null;
}

type DebugWindow = Window & { __RAVENTIDE_DEBUG__?: RoadsDebug };

const roadSegmentCount = (page: Page): Promise<number> =>
  page.evaluate(() => (window as DebugWindow).__RAVENTIDE_DEBUG__!.getRoadSegmentCount());

async function findRoadTile(page: Page): Promise<{ q: number; r: number }> {
  const candidates = TWIN_FJORDS_TILE_COORDS.filter((c) => {
    const d = hexDistance(c, TWIN_FJORDS_START);
    return d >= 1 && d <= 3;
  });
  for (const candidate of candidates) {
    const pos = await page.evaluate(
      (coord) => (window as DebugWindow).__RAVENTIDE_DEBUG__!.getTileScreenPosition(coord),
      candidate
    );
    if (!pos) continue;
    await page.mouse.click(pos.x, pos.y);
    if ((await page.getByTestId("selected-hex-road").count()) > 0) return candidate;
  }
  throw new Error("no road tile within three hexes of the start");
}

async function toggleFog(page: Page): Promise<void> {
  await page.getByTestId("band-btn-settings").click();
  await page.getByTestId("fow-toggle-btn").click();
  await page.getByTestId("band-btn-settings").click();
}

test("M12 roads render under fog of war and carry a warband further than open land", async ({
  page
}) => {
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" || /WebGL.*(error|INVALID)/i.test(msg.text())) {
      errors.push(msg.text());
    }
  });
  page.on("pageerror", (err) => errors.push(err.message));

  await startDefaultGame(page);
  await showCameraControls(page);
  const explored = await roadSegmentCount(page);
  expect(explored).toBeGreaterThan(0);
  await openBandPanel(page, "holds");
  await page.getByTestId("focus-start-0").click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: "test-results/m12-roads-fog.png" });

  await toggleFog(page);
  expect(await roadSegmentCount(page)).toBeGreaterThan(explored);
  await page.getByTestId("cam-reset").click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: "test-results/m12-roads.png" });
  const stats = await page.evaluate(() =>
    (window as DebugWindow).__RAVENTIDE_DEBUG__!.getRenderStats()
  );
  console.log(`M12 roads render stats: ${JSON.stringify(stats)}`);
  expect(stats.drawCalls).toBeLessThanOrEqual(60);

  await page.getByTestId("focus-start-0").click();
  await page.getByTestId("cam-zoom-in").click();
  await page.getByTestId("cam-zoom-in").click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: "test-results/m12-roads-closeup.png" });
  await toggleFog(page);
  await page.getByTestId("cam-reset").click();
  await page.getByTestId("cam-pan-left").click();
  await page.getByTestId("cam-pan-left").click();
  await page.waitForTimeout(800);

  const roadTile = await findRoadTile(page);
  await openBandPanel(page, "army");
  await page.getByTestId("warband-btn-clan-bjorn-hird").click();
  await expect(page.getByTestId("warband-mp")).toHaveText("4.0 / 4.0 MP");
  const target = await page.evaluate(
    (coord) => (window as DebugWindow).__RAVENTIDE_DEBUG__!.getTileScreenPosition(coord),
    roadTile
  );
  await page.mouse.click(target!.x, target!.y, { button: "right" });
  await page.getByTestId("march-warband-btn").click();
  await expect(page.getByTestId("warband-mp")).not.toHaveText("4.0 / 4.0 MP");
  await expect
    .poll(
      () =>
        page.evaluate(() =>
          (window as DebugWindow).__RAVENTIDE_DEBUG__!.getWarbandRenderState("clan-bjorn-hird")
        ),
      { timeout: 10_000 }
    )
    .toEqual({ coord: roadTile, animating: false });


  expect(errors).toEqual([]);
});
