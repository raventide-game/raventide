import { expect, test } from "@playwright/test";
import { openBandPanel, startDefaultGame } from "./helpers";

test("a resource chip toggles its tooltip by click, Enter and Space, and Escape closes it", async ({ page }) => {
  await startDefaultGame(page);
  const chip = page.getByTestId("band-res-timber");
  const tooltip = page.getByRole("tooltip");
  await expect(chip).toHaveAccessibleDescription("Wood for buildings and ships.");

  await chip.hover();
  await expect(tooltip).toBeVisible();
  await chip.click();
  await expect(tooltip).toHaveCount(0);
  await expect(chip).toHaveAttribute("aria-expanded", "false");
  await chip.click();
  await expect(tooltip).toContainText("Net per turn");
  await expect(chip).toHaveAttribute("aria-expanded", "true");
  await expect(chip).toHaveAccessibleDescription(/Net per turn/);

  for (const key of ["Enter", "Space"]) {
    await page.keyboard.press(key);
    await expect(tooltip).toHaveCount(0);
    await page.keyboard.press(key);
    await expect(tooltip).toBeVisible();
  }
  await page.keyboard.press("Escape");
  await expect(tooltip).toHaveCount(0);

  await page.mouse.move(640, 400);
  await page.getByTestId("band-res-iron").hover();
  await expect(tooltip).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tooltip).toHaveCount(0);
  await page.getByTestId("band-res-iron").click();
  await expect(tooltip).toContainText("Iron");
});

test("Enter on a resource chip does not plan a march", async ({ page }) => {
  await startDefaultGame(page);
  await openBandPanel(page, "army");
  await page.getByTestId("warband-btn-clan-bjorn-hird").click();
  await page.keyboard.press("ArrowRight");
  await page.getByTestId("band-res-timber").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("march-plan-summary")).toHaveCount(0);
});

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("a tap toggles a resource chip tooltip", async ({ page }) => {
    await startDefaultGame(page);
    const chip = page.getByTestId("band-res-timber");
    await chip.tap();
    await expect(page.getByRole("tooltip")).toContainText("Timber");
    await chip.tap();
    await expect(page.getByRole("tooltip")).toHaveCount(0);
  });
});
