import { expect, test } from "@playwright/test";
import { startDefaultGame } from "./helpers";

test("settlement nameplates carry a faction emblem", async ({ page }) => {
  await startDefaultGame(page);
  const plate = page.locator(".settlement-nameplate").first();
  await expect(plate).toBeVisible();
  await expect(plate.locator(".settlement-nameplate__emblem svg path")).toHaveCount(1);
  expect(["raven", "wolf", "serpent", "axe", "neutral"]).toContain(await plate.getAttribute("data-emblem"));
});

test("minimap paints the realm and a click moves the camera", async ({ page }) => {
  await startDefaultGame(page);
  const minimap = page.getByRole("img", { name: /Minimap/ });
  await expect(minimap).toBeVisible();
  const paintedPixels = await minimap.evaluate((canvas: HTMLCanvasElement) => {
    const data = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data;
    let count = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] !== 0) count += 1;
    return count;
  });
  expect(paintedPixels).toBeGreaterThan(10_000);

  const before = (await page.getByTestId("camera-state").textContent())?.trim() ?? "";
  const box = await minimap.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.click(box!.x + 6, box!.y + 6);
  await expect(page.getByTestId("camera-state")).not.toHaveText(before);
});

test("band save and settings menus close with their close buttons", async ({ page }) => {
  await startDefaultGame(page);
  await page.getByTestId("band-btn-save").click();
  await expect(page.getByTestId("band-menu-save")).toBeVisible();
  await page.getByTestId("band-btn-settings").click();
  await expect(page.getByTestId("band-menu-save")).toHaveCount(0);
  await expect(page.getByTestId("band-menu-settings")).toBeVisible();
  await page.getByTestId("band-menu-settings-close").click();
  await expect(page.getByTestId("band-menu-settings")).toBeHidden();
  await page.getByTestId("band-btn-save").click();
  await page.getByTestId("band-menu-save-close").click();
  await expect(page.getByTestId("band-menu-save")).toHaveCount(0);
});

test("first turn guide describes tap or click march preview with Confirm", async ({ page }) => {
  await startDefaultGame(page);
  const guide = page.getByTestId("first-turn-guide");
  await expect(guide).toContainText("tap or click a highlighted hex to preview the march, then press Confirm");
  await expect(guide).not.toContainText("right-click");
});
