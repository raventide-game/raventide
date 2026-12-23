import { expect, test } from "@playwright/test";

test("M11 top band shows resource deltas, keyboard tooltips, and band save/load", async ({
  page
}) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(err.message));

  await page.goto("/");
  await expect(page.getByTestId("wasm-status")).toHaveText("ready");

  const band = page.getByTestId("top-band");
  await expect(band).toBeVisible();
  const bandBox = await band.boundingBox();
  const canvasBox = await page.locator('[data-testid="canvas-host"] canvas').boundingBox();
  expect(bandBox).not.toBeNull();
  expect(canvasBox).not.toBeNull();
  expect(canvasBox!.y).toBeGreaterThanOrEqual(bandBox!.y + bandBox!.height - 1);

  const startLabel = (await page.getByTestId("turn-label").textContent())?.trim() ?? "";
  expect(startLabel).toBe("Turn 1 · Early Spring, Year 793");

  await page.getByTestId("band-res-silver").hover();
  const tooltip = page.getByRole("tooltip");
  await expect(tooltip).toBeVisible();
  await expect(tooltip).toContainText(/Net per turn ([+\u2212]\d+|0)/);

  await page.mouse.move(0, 400);
  await expect(page.getByRole("tooltip")).toHaveCount(0);

  await page.getByTestId("band-calendar").focus();
  await page.keyboard.press("Tab");
  await expect(page.getByTestId("band-res-timber")).toBeFocused();
  await expect(page.getByRole("tooltip")).toContainText("Timber");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("tooltip")).toHaveCount(0);

  await page.getByTestId("band-btn-save").click();
  await expect(page.getByTestId("band-menu-save")).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTestId("save-file-btn").click()
  ]);
  const savePath = await download.path();
  expect(savePath).not.toBeNull();

  await page.getByTestId("advance-season-btn").click();
  await expect(page.getByTestId("turn-label")).not.toHaveText(startLabel);

  await page.getByTestId("band-btn-save").click();
  await expect(page.getByTestId("band-menu-save")).toBeVisible();
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByTestId("load-file-trigger-btn").click()
  ]);
  await chooser.setFiles(savePath!);
  await expect(page.getByTestId("turn-label")).toHaveText(startLabel);

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
