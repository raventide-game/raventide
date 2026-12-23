import { expect, test, type Page } from "@playwright/test";
import { startDefaultGame } from "./helpers";

async function openBandMenu(page: Page, menu: "save" | "settings"): Promise<void> {
  if (!(await page.getByTestId(`band-menu-${menu}`).isVisible())) {
    await page.getByTestId(`band-btn-${menu}`).click();
  }
}

interface RenderStats {
  initMs: number;
  drawCalls: number;
  triangles: number;
}

async function renderStats(page: Page): Promise<RenderStats> {
  const stats = await page.evaluate(
    () =>
      (
        window as unknown as {
          __RAVENTIDE_DEBUG__?: { getRenderStats: () => RenderStats };
        }
      ).__RAVENTIDE_DEBUG__?.getRenderStats() ?? null
  );
  expect(stats).not.toBeNull();
  return stats!;
}

async function closeBandMenu(page: Page, menu: "save" | "settings"): Promise<void> {
  if (await page.getByTestId(`band-menu-${menu}`).isVisible()) {
    await page.getByTestId(`band-btn-${menu}`).click();
  }
}

test("M12 art direction renders overview and close-up without errors", async ({ page }) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(err.message));

  await startDefaultGame(page);
  await expect(page.getByTestId("webgl-status")).toHaveText("ready");

  await page.getByTestId("focus-start-0").click();
  await page.getByTestId("cam-zoom-in").click();
  await page.getByTestId("cam-zoom-in").click();
  await page.getByTestId("cam-zoom-in").click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: "test-results/m12-closeup.png" });

  await openBandMenu(page, "settings");
  await page.getByTestId("fow-toggle-btn").click();
  await expect(page.getByTestId("fow-toggle-btn")).toHaveText("FoW: Off");
  await closeBandMenu(page, "settings");
  await page.getByTestId("cam-reset").click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: "test-results/m12-overview.png" });
  const overviewStats = await renderStats(page);
  console.log(`M12 render stats: ${JSON.stringify(overviewStats)}`);

  await page.getByTestId("focus-start-0").click();
  await page.getByTestId("cam-zoom-in").click();
  await page.getByTestId("cam-zoom-in").click();
  await page.getByTestId("cam-rotate-right").click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: "test-results/m12-closeup-nofow.png" });

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
