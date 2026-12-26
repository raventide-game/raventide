import { expect, test } from "@playwright/test";
import { startDefaultGame, showCameraControls } from "./helpers";

const CHIPS: [string, string | RegExp, string][] = [
  ["band-res-timber", "Timber 140", "Timber"],
  ["band-res-iron", "Iron 45", "Iron"],
  ["band-res-stone", "Stone 60", "Stone"],
  ["band-res-silver", "Silver 180", "Silver"],
  ["band-res-renown", "Renown 0", "Renown"],
  ["band-progress", /^Victory progress \d+\/\d+, Research 0$/, "Victory progress"]
];

const BUTTONS: [string, string][] = [
  ["undo-btn", "Nothing to undo this turn"],
  ["advance-season-btn", "End turn"],
  ["band-btn-save", "Save / Load"],
  ["band-btn-progression", "Progression"],
  ["band-btn-religion", "Faith: Choose Cult"],
  ["band-btn-diplomacy", "Diplomacy"],
  ["band-btn-settings", "Settings"]
];

const CAMERA: [string, string][] = [
  ["cam-pan-left", "Pan West"],
  ["cam-pan-up", "Pan North"],
  ["cam-pan-down", "Pan South"],
  ["cam-pan-right", "Pan East"],
  ["cam-zoom-in", "Zoom In"],
  ["cam-zoom-out", "Zoom Out"],
  ["cam-rotate-left", "Rotate Left (Q)"],
  ["cam-rotate-right", "Rotate Right (E)"],
  ["cam-reset", "Reset Camera"]
];

test("M12 top band uses named symbols and fits one row at 1280x720", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", (err) => errors.push(err.message));
  await startDefaultGame(page);
  await showCameraControls(page);

  for (const [testId, name, title] of CHIPS) {
    const chip = page.getByTestId(testId);
    await expect(chip).toHaveAccessibleName(typeof name === "string" ? new RegExp(`^${name}(,|$)`) : name);
    await expect(chip.locator("svg[aria-hidden='true']")).toHaveCount(1);
    await chip.hover();
    await expect(page.getByRole("tooltip")).toContainText(title);
  }

  for (const [testId, name] of BUTTONS) {
    const button = page.getByTestId(testId);
    if (testId !== "undo-btn") await expect(button).toHaveAccessibleName(name);
    await expect(button.locator("svg[aria-hidden='true']")).toHaveCount(1);
    await button.hover();
    await expect(page.getByRole("tooltip")).toContainText(name);
    const tip = await page.getByRole("tooltip").boundingBox();
    expect(tip!.x + tip!.width).toBeLessThanOrEqual(1280);
  }
  await expect(page.getByTestId("undo-btn")).toHaveAccessibleName("Undo");

  for (const [testId, name] of CAMERA) {
    const button = page.getByTestId(testId);
    await expect(button).toHaveAccessibleName(name);
    await expect(button).toHaveAttribute("title", name);
    await expect(button.locator("svg[aria-hidden='true']")).toHaveCount(1);
  }

  await page.mouse.move(640, 400);
  await expect(page.getByRole("tooltip")).toHaveCount(0);

  const band = await page.getByTestId("top-band").evaluate((el) => ({
    overflow: el.scrollWidth - el.clientWidth,
    height: el.clientHeight,
    rows: new Set(
      Array.from(el.children, (child) => {
        const box = child.getBoundingClientRect();
        return Math.round(box.top + box.height / 2);
      })
    ).size
  }));
  expect(band.overflow).toBe(0);
  expect(band.rows).toBe(1);
  expect(band.height).toBeLessThan(50);

  expect(errors).toEqual([]);
});
