import { expect, test, type Page } from "@playwright/test";
import { TWIN_FJORDS_EMBARK_TILE, TWIN_FJORDS_LAND_TARGET, openBandPanel, startDefaultGame } from "./helpers";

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

interface WarbandRenderState {
  coord: { q: number; r: number };
  animating: boolean;
}

async function warbandRenderState(page: Page, id: string): Promise<WarbandRenderState | null> {
  return page.evaluate(
    (warbandId) =>
      (
        window as unknown as {
          __RAVENTIDE_DEBUG__?: {
            getWarbandRenderState: (id: string) => WarbandRenderState | null;
          };
        }
      ).__RAVENTIDE_DEBUG__?.getWarbandRenderState(warbandId) ?? null,
    id
  );
}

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

  await openBandPanel(page, "holds");
  await page.getByTestId("focus-start-0").click();
  await page.getByTestId("cam-zoom-in").click();
  await page.getByTestId("cam-zoom-in").click();
  await page.getByTestId("cam-zoom-in").click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: "test-results/m12-closeup.png" });
  const foggedPlates = await page.locator(".settlement-nameplate").count();

  await openBandMenu(page, "settings");
  await page.getByTestId("fow-toggle-btn").click();
  await expect(page.getByTestId("fow-toggle-btn")).toHaveText("Fog of war: Off");
  await closeBandMenu(page, "settings");
  await page.getByTestId("cam-reset").click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: "test-results/m12-overview.png" });
  expect(await page.locator(".settlement-nameplate").count()).toBeGreaterThan(foggedPlates);
  const overviewStats = await renderStats(page);
  console.log(`M12 render stats: ${JSON.stringify(overviewStats)}`);
  expect(overviewStats.drawCalls).toBeLessThanOrEqual(60);
  const plateOverlaps = await page.evaluate(() => {
    const viewport = { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };
    const blockers = Array.from(document.querySelectorAll(".hud-panel")).map((el) => el.getBoundingClientRect());
    const intersects = (a: DOMRect, b: { left: number; top: number; right: number; bottom: number }) =>
      a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    return Array.from(document.querySelectorAll<HTMLElement>(".settlement-nameplate"))
      .filter((el) => el.checkVisibility())
      .map((el) => ({ id: el.dataset.settlementId, rect: el.getBoundingClientRect() }))
      .filter(
        ({ rect }) =>
          rect.left < viewport.left ||
          rect.right > viewport.right ||
          rect.top < viewport.top ||
          rect.bottom > viewport.bottom ||
          blockers.some((b) => intersects(rect, b))
      )
      .map(({ id }) => id);
  });
  expect(plateOverlaps).toEqual([]);

  await page.getByTestId("focus-start-0").click();
  await page.getByTestId("cam-zoom-in").click();
  await page.getByTestId("cam-zoom-in").click();
  await page.getByTestId("cam-rotate-right").click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: "test-results/m12-closeup-nofow.png" });

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("M12 warband marches hex by hex, ends on the target and leaves the state hash alone", async ({
  page
}) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(err.message));

  await page.clock.install();
  await startDefaultGame(page);
  await expect(page.getByTestId("webgl-status")).toHaveText("ready");
  await openBandPanel(page, "holds");
  await page.getByTestId("focus-start-0").click();
  await openBandPanel(page, "army");
  await page.getByTestId("warband-btn-clan-bjorn-scout").click();
  await expect(page.getByTestId("warband-name")).toHaveText("Clan Bjorn Scouts");
  const hashBefore = (await page.getByTestId("state-hash").textContent())?.trim();

  const start = await warbandRenderState(page, "clan-bjorn-scout");
  expect(start).not.toBeNull();
  const target = await getTilePos(page, TWIN_FJORDS_LAND_TARGET.q, TWIN_FJORDS_LAND_TARGET.r);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await page.mouse.click(target.x, target.y, { button: "right" });
  await page.getByTestId("march-warband-btn").click();
  await expect(page.getByTestId("warband-mp")).not.toHaveText("6.0 / 6.0 MP");
  const hashAfterMove = (await page.getByTestId("state-hash").textContent())?.trim();
  expect(hashAfterMove).not.toBe(hashBefore);

  await page.clock.runFor(130);
  const midway = await warbandRenderState(page, "clan-bjorn-scout");
  expect(midway?.animating).toBe(true);
  expect(midway?.coord).not.toEqual(start!.coord);
  expect(midway?.coord).not.toEqual(TWIN_FJORDS_LAND_TARGET);

  await page.clock.runFor(5000);
  expect(await warbandRenderState(page, "clan-bjorn-scout")).toEqual({
    coord: TWIN_FJORDS_LAND_TARGET,
    animating: false
  });
  expect((await page.getByTestId("state-hash").textContent())?.trim()).toBe(hashAfterMove);
  await page.clock.resume();

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("M12 reduced motion snaps the warband to the target without animating", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await startDefaultGame(page);
  await expect(page.getByTestId("webgl-status")).toHaveText("ready");
  await openBandPanel(page, "holds");
  await page.getByTestId("focus-start-0").click();

  const coast = await getTilePos(page, TWIN_FJORDS_EMBARK_TILE.q, TWIN_FJORDS_EMBARK_TILE.r);
  await page.mouse.click(coast.x, coast.y, { button: "right" });
  await page.getByTestId("march-warband-btn").click();
  await expect(page.getByTestId("warband-status")).toHaveText("Embarked (Fjord Boat)");
  const hash = (await page.getByTestId("state-hash").textContent())?.trim();
  expect(await warbandRenderState(page, "clan-bjorn-hird")).toEqual({
    coord: TWIN_FJORDS_EMBARK_TILE,
    animating: false
  });
  await page.waitForTimeout(400);
  expect((await page.getByTestId("state-hash").textContent())?.trim()).toBe(hash);
});
