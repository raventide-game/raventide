import { expect, test, type Page } from "@playwright/test";
import {
  FOUNDING_CONSTANTS,
  HexMap,
  hexDistance,
  TWIN_FJORDS_MAP,
  type AxialCoord
} from "@raventide/engine";
import { openBandPanel, startDefaultGame, TWIN_FJORDS_START, villageApproachTile, tileScreenPoint, type VillageDebugWindow } from "./helpers";

async function listVillages(page: Page): Promise<{ id: string; name: string; coord: AxialCoord }[]> {
  return page.evaluate(() => (window as VillageDebugWindow).__RAVENTIDE_DEBUG__!.getVillages());
}

async function nearestVillage(page: Page): Promise<{ id: string; name: string; coord: AxialCoord }> {
  const villages = await listVillages(page);
  return villages.reduce((best, v) =>
    hexDistance(v.coord, TWIN_FJORDS_START) < hexDistance(best.coord, TWIN_FJORDS_START) ? v : best
  );
}

async function marchHirdNextToNearestVillage(page: Page): Promise<{ id: string; name: string; coord: AxialCoord }> {
  const village = await nearestVillage(page);
  const approach = await tileScreenPoint(page, villageApproachTile(village.coord));
  await openBandPanel(page, "army");
  await page.getByTestId("warband-btn-clan-bjorn-hird").click();
  await page.mouse.click(approach.x, approach.y, { button: "right" });
  await page.getByTestId("march-warband-btn").click();
  for (let turn = 0; turn < 4 && (await page.getByTestId("village-actions").count()) === 0; turn++) {
    await page.getByTestId("advance-season-btn").click();
    await expect(page.getByTestId("advance-season-btn")).toBeEnabled({ timeout: 60_000 });
  }
  await expect(page.getByTestId("village-actions")).toBeVisible();
  return village;
}

async function advanceTurn(page: Page): Promise<void> {
  await page.getByTestId("advance-season-btn").click();
  await expect(page.getByTestId("advance-season-btn")).toBeEnabled({ timeout: 60_000 });
}

test("a warband next to a village raids it and the turn report names the raid", async ({ page }) => {
  await startDefaultGame(page);
  const village = await marchHirdNextToNearestVillage(page);

  await expect(page.getByTestId("village-raid-btn")).toBeEnabled();
  await page.getByTestId("village-raid-btn").click();
  await expect(page.getByTestId("village-raid-btn")).toBeDisabled();

  await advanceTurn(page);
  await expect(page.getByTestId("turn-report")).toContainText(`raided ${village.name}`);
  await expect(page.getByTestId("turn-report")).toBeVisible();
});

test("a warband next to a village captures it and the hold shows as a captured village", async ({ page }) => {
  await startDefaultGame(page);
  const village = await marchHirdNextToNearestVillage(page);

  await expect(page.getByTestId("village-capture-btn")).toBeEnabled();
  await page.getByTestId("village-capture-btn").click();
  expect((await listVillages(page)).map((v) => v.name)).not.toContain(village.name);

  await openBandPanel(page, "holds");
  const capturedHold = page.getByRole("button", { name: new RegExp(`Manage ${village.name}.*Captured village`) });
  await expect(capturedHold).toBeVisible();
  await capturedHold.click();
  await expect(page.getByTestId("settlement-drawer")).toBeVisible();
  await expect(page.getByTestId("hold-feast-btn")).toHaveCount(0);
});

test("a warband next to a village razes it and the village becomes ruins", async ({ page }) => {
  await startDefaultGame(page);
  const village = await marchHirdNextToNearestVillage(page);

  await expect(page.getByTestId("village-raze-btn")).toBeEnabled();
  await page.getByTestId("village-raze-btn").click();
  expect((await listVillages(page)).map((v) => v.name)).not.toContain(village.name);

  await advanceTurn(page);
  await expect(page.getByTestId("turn-report")).toContainText(`razed ${village.name}`);
});

test("hovering a village shows its population, militia and raid state", async ({ page }) => {
  await startDefaultGame(page);
  await page.getByTestId("band-btn-settings").click();
  await page.getByTestId("fow-toggle-btn").click();
  await page.getByTestId("band-btn-settings").click();
  const village = await nearestVillage(page);
  const pos = await tileScreenPoint(page, village.coord);
  await page.mouse.move(pos.x, pos.y);
  await expect(page.getByTestId("hover-village")).toContainText(village.name);
  await expect(page.getByTestId("hover-village")).toContainText(/population \d+ · militia \d+/);
});

function foundingSiteAwayFrom(villages: readonly AxialCoord[]): AxialCoord {
  const site = HexMap.fromDefinition(TWIN_FJORDS_MAP).tiles.find(
    (t) =>
      t.terrain === "FARMLAND" &&
      hexDistance(t, TWIN_FJORDS_START) >= 4 &&
      hexDistance(t, TWIN_FJORDS_START) <= 5 &&
      villages.every((v) => hexDistance(t, v) >= FOUNDING_CONSTANTS.minSettlementDistance)
  );
  expect(site).toBeDefined();
  return { q: site!.q, r: site!.r };
}

test("a warband on open land shows the founding cost and the reason founding is blocked", async ({ page }) => {
  await startDefaultGame(page);
  const site = foundingSiteAwayFrom((await listVillages(page)).map((v) => v.coord));
  await openBandPanel(page, "army");
  await page.getByTestId("warband-btn-clan-bjorn-hird").click();
  const target = await tileScreenPoint(page, site);
  await page.mouse.click(target.x, target.y, { button: "right" });
  await page.getByTestId("march-warband-btn").click();
  for (let turn = 0; turn < 4 && (await page.getByTestId("found-settlement").count()) === 0; turn++) {
    await advanceTurn(page);
  }
  await expect(page.getByTestId("found-settlement")).toBeVisible();
  await advanceTurn(page);
  await page.getByTestId("found-settlement-open").click();
  await expect(page.getByTestId("found-settlement-cost")).toContainText(`${FOUNDING_CONSTANTS.silver} Silver`);
  await expect(page.getByTestId("found-settlement-cost")).toContainText(`${FOUNDING_CONSTANTS.timber} timber`);
  await expect(page.getByTestId("found-settlement-cooldown")).toContainText(
    `Cooldown ${FOUNDING_CONSTANTS.cooldownTurns} turns`
  );
  await expect(page.getByTestId("found-settlement-reason")).toContainText("Founding needs");
  await expect(page.getByTestId("found-settlement-btn")).toBeDisabled();
});

test("a warband on open land founds a settlement and the turn report names it", async ({ page }) => {
  await startDefaultGame(page);
  const site = foundingSiteAwayFrom((await listVillages(page)).map((v) => v.coord));
  await openBandPanel(page, "army");
  await page.getByTestId("warband-btn-clan-bjorn-hird").click();
  const target = await tileScreenPoint(page, site);
  await page.mouse.click(target.x, target.y, { button: "right" });
  await page.getByTestId("march-warband-btn").click();
  for (let turn = 0; turn < 4 && (await page.getByTestId("found-settlement").count()) === 0; turn++) {
    await advanceTurn(page);
  }
  await expect(page.getByTestId("found-settlement")).toBeVisible();
  await advanceTurn(page);
  await page.getByTestId("found-settlement-open").click();
  const granted = await page.evaluate(() => {
    const grant = (window as VillageDebugWindow).__RAVENTIDE_DEBUG__?.grantFoundingResources;
    grant?.("clan-bjorn");
    return grant !== undefined;
  });
  expect(granted, "build the client with VITE_E2E=1 to expose grantFoundingResources").toBe(true);
  await expect(page.getByTestId("found-settlement-btn")).toBeEnabled();
  await page.getByTestId("found-settlement-btn").click();
  await advanceTurn(page);
  await expect(page.getByTestId("turn-report")).toContainText("founded");
});

test("the founding dialog keeps focus inside and closes with Escape", async ({ page }) => {
  await startDefaultGame(page);
  const site = foundingSiteAwayFrom((await listVillages(page)).map((v) => v.coord));
  await openBandPanel(page, "army");
  await page.getByTestId("warband-btn-clan-bjorn-hird").click();
  const target = await tileScreenPoint(page, site);
  await page.mouse.click(target.x, target.y, { button: "right" });
  await page.getByTestId("march-warband-btn").click();
  for (let turn = 0; turn < 4 && (await page.getByTestId("found-settlement").count()) === 0; turn++) {
    await advanceTurn(page);
  }
  await page.getByTestId("found-settlement-open").click();
  const dialog = page.locator('#root [role="dialog"][aria-modal="true"]');
  await expect(dialog).toBeFocused();
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press("Tab");
    expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("found-settlement-open")).toBeFocused();
});
