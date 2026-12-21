import { readFileSync, unlinkSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

test("M8 Full Map Suite, Procedural Generator, Map Editor JSON Round-Trip & Live Play", async ({
  page
}, testInfo) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  });
  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });

  await page.goto("/");
  await expect(page.getByTestId("wasm-status")).toHaveText("ready");
  await expect(page.getByTestId("webgl-status")).toHaveText("ready");
  await expect(page.locator(".hud-badge")).toHaveText(/^M\d+$/);
  await expect(page.getByTestId("map-label")).toContainText("Twin Fjords · 432 Hexes");

  // 1. Open Realms & Maps modal, verify all 3 handcrafted maps, launch North Sea Rim (660 hexes)
  await page.getByTestId("open-map-select-btn").click();
  await expect(page.getByTestId("map-select-modal")).toBeVisible();
  await expect(page.getByTestId("map-card-twin-fjords")).toBeVisible();
  await expect(page.getByTestId("map-card-north-sea-rim")).toBeVisible();
  await expect(page.getByTestId("map-card-rivers-of-the-rus")).toBeVisible();

  await page.getByTestId("map-card-north-sea-rim").click();
  await page.getByTestId("map-select-factions").selectOption("4");
  await page.getByTestId("map-select-launch-btn").click();
  await expect(page.getByTestId("map-select-modal")).toHaveCount(0);
  await expect(page.getByTestId("map-label")).toContainText("The North Sea Rim · 660 Hexes");
  await expect(page.getByTestId("webgl-status")).toHaveText("ready");
  await page.screenshot({ path: "test-results/m8-north-sea-rim.png" });

  // 2. Open Realms & Maps modal -> Procedural Realm tab, generate & launch a seeded realm
  await page.getByTestId("open-map-select-btn").click();
  await page.getByTestId("map-select-tab-procedural").click();
  await page.getByTestId("proc-size-small").click();
  await page.getByTestId("proc-climate-fjord").click();
  await page.getByTestId("proc-seed-input").fill("88123");
  await expect(page.getByTestId("proc-preview-status")).toContainText(/Valid/i);
  await page.getByTestId("proc-launch-btn").click();
  await expect(page.getByTestId("map-select-modal")).toHaveCount(0);
  await expect(page.getByTestId("map-label")).toContainText("352 Hexes");
  await expect(page.getByTestId("webgl-status")).toHaveText("ready");

  // 3. Open Map Editor, load Twin Fjords template, edit map name + paint terrain, export JSON
  await page.getByTestId("open-map-editor-btn").click();
  await expect(page.getByTestId("map-editor-modal")).toBeVisible();
  await page.getByTestId("editor-template-twin-fjords").click();
  await expect(page.getByTestId("editor-validation-status")).toContainText("Valid");

  // Verify camera keys do not leak behind Map Editor modal
  const cameraBefore = (await page.getByTestId("camera-state").textContent()) ?? "";
  await page.keyboard.press("g");
  await expect(page.getByTestId("camera-state")).toHaveText(cameraBefore);

  // Paint a FARMLAND hex at (6, 4) -> HILLS and rename the custom map
  await page.getByTestId("editor-tool-HILLS").click();
  const editedHex = page.getByTestId("editor-hex-6-4");
  await expect(editedHex).toBeVisible();
  await editedHex.click();
  await expect(editedHex).toHaveAttribute("data-terrain", "HILLS");

  await page.getByTestId("editor-map-name").fill("Custom Fjord Saga");
  await page.getByTestId("editor-map-id").fill("custom-fjord-saga");
  await expect(page.getByTestId("editor-validation-status")).toContainText("Valid");
  await page.screenshot({ path: "test-results/m8-map-editor.png" });

  // Export map JSON download
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTestId("editor-export-json-btn").click()
  ]);
  const exportedPath = path.join(testInfo.outputDir, download.suggestedFilename());
  await download.saveAs(exportedPath);
  const exportedText = new TextDecoder("utf-8").decode(readFileSync(exportedPath));
  expect(exportedText).toContain('"id":"custom-fjord-saga"');
  expect(exportedText).toContain('"name":"Custom Fjord Saga"');

  // Switch editor away to North Sea Rim template, then re-import our exported JSON!
  await page.getByTestId("editor-template-north-sea-rim").click();
  await expect(page.getByTestId("editor-map-name")).toHaveValue("The North Sea Rim");

  await page.getByTestId("editor-import-json-input").setInputFiles(exportedPath);
  await expect(page.getByTestId("editor-map-name")).toHaveValue("Custom Fjord Saga");
  await expect(page.getByTestId("editor-hex-6-4")).toHaveAttribute("data-terrain", "HILLS");
  await expect(page.getByTestId("editor-validation-status")).toContainText("Valid");

  // Clean up exported temp file
  try {
    unlinkSync(exportedPath);
  } catch {
    // ignore cleanup error
  }

  // 4. Launch imported custom map directly from Map Editor & play 3 turns with 0 errors
  await page.getByTestId("editor-play-factions").selectOption("3");
  await page.getByTestId("editor-play-map-btn").click();
  await expect(page.getByTestId("map-editor-modal")).toHaveCount(0);
  await expect(page.getByTestId("map-label")).toContainText("Custom Fjord Saga · 432 Hexes");
  await expect(page.getByTestId("webgl-status")).toHaveText("ready");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 1 · Spring 793");

  const hashTurn1 = (await page.getByTestId("state-hash").textContent()) ?? "";

  await page.getByTestId("advance-season-btn").click();
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 2 · Summer 793");

  await page.getByTestId("advance-season-btn").click();
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 3 · Autumn 793");

  await page.getByTestId("advance-season-btn").click();
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 4 · Winter 793");

  const hashTurn4 = (await page.getByTestId("state-hash").textContent()) ?? "";
  expect(hashTurn4).not.toBe(hashTurn1);
  await page.screenshot({ path: "test-results/m8-custom-map-played.png" });

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
