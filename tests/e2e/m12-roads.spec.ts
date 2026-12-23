import { expect, test, type Page } from "@playwright/test";
import { startDefaultGame, openBandPanel } from "./helpers";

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

  await openBandPanel(page, "army");
  await page.getByTestId("warband-btn-clan-bjorn-hird").click();
  await expect(page.getByTestId("warband-mp")).toHaveText("4.0 / 4.0 MP");
  const target = await page.evaluate(() =>
    (window as DebugWindow).__RAVENTIDE_DEBUG__!.getTileScreenPosition({ q: -3, r: 9 })
  );
  await page.mouse.click(target!.x, target!.y, { button: "right" });
  await page.getByTestId("march-warband-btn").click();
  await expect(page.getByTestId("warband-mp")).toHaveText("1.5 / 4.0 MP");
  await expect
    .poll(
      () =>
        page.evaluate(() =>
          (window as DebugWindow).__RAVENTIDE_DEBUG__!.getWarbandRenderState("clan-bjorn-hird")
        ),
      { timeout: 10_000 }
    )
    .toEqual({ coord: { q: -3, r: 9 }, animating: false });

  await page.mouse.click(target!.x, target!.y);
  await expect(page.getByTestId("selected-hex-road")).toBeVisible();

  expect(errors).toEqual([]);
});
