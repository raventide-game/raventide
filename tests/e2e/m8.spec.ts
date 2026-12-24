import { MAP_SIZE_PRESETS } from "@raventide/engine";
import { readFileSync, unlinkSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { NORTH_SEA_RIM_LABEL, RIVERS_OF_THE_RUS_LABEL, TWIN_FJORDS_HEX_COUNT, TWIN_FJORDS_LABEL, openBandPanel, openBandSettings, openNewGameFromBand, startDefaultGame } from "./helpers";

async function openBandMenu(page: Page, menu: "save" | "settings"): Promise<void> {
  if (!(await page.getByTestId(`band-menu-${menu}`).isVisible())) {
    await page.getByTestId(`band-btn-${menu}`).click();
  }
}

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

  await startDefaultGame(page);
  await expect(page.getByTestId("wasm-status")).toHaveText("ready");
  await expect(page.getByTestId("webgl-status")).toHaveText("ready");
  await expect(page.getByTestId("map-label")).toContainText(TWIN_FJORDS_LABEL);

  // 1. Open New Game from the band, verify all 3 handcrafted maps, launch North Sea Rim (660 hexes)
  await openNewGameFromBand(page);
  await expect(page.getByTestId("map-card-twin-fjords")).toBeVisible();
  await expect(page.getByTestId("map-card-north-sea-rim")).toBeVisible();
  await expect(page.getByTestId("map-card-rivers-of-the-rus")).toBeVisible();

  await page.getByTestId("map-card-north-sea-rim").click();
  await page.getByTestId("setup-bot-count").selectOption("3");
  await page.getByTestId("setup-start-btn").click();
  await expect(page.getByTestId("game-setup")).toHaveCount(0);
  await expect(page.getByTestId("map-label")).toContainText(NORTH_SEA_RIM_LABEL);
  await expect(page.getByTestId("webgl-status")).toHaveText("ready");
  await page.screenshot({ path: "test-results/m8-north-sea-rim.png" });

  // 1b. Launch Rivers of the Rus & Baltic (34x24 = 816 hexes Large map) and verify WebGL ready
  await openNewGameFromBand(page);
  await page.getByTestId("map-card-rivers-of-the-rus").click();
  await page.getByTestId("setup-start-btn").click();
  await expect(page.getByTestId("game-setup")).toHaveCount(0);
  await expect(page.getByTestId("map-label")).toContainText(RIVERS_OF_THE_RUS_LABEL);
  await expect(page.getByTestId("webgl-status")).toHaveText("ready");
  await openBandPanel(page, "army");
  await page.locator('[data-testid^="warband-btn-"]').first().click();
  await expect(page.getByTestId("preview-rival-route-btn")).toContainText("Plot Route to Gotland");

  // 2. Open New Game -> Procedural Realm tab, generate & launch a seeded realm
  await openNewGameFromBand(page);
  await page.getByTestId("setup-tab-procedural").click();
  await page.getByTestId("proc-size-small").click();
  await page.getByTestId("proc-climate-fjord").click();
  await page.getByTestId("setup-seed-input").fill("88123");
  await expect(page.getByTestId("proc-preview-status")).toContainText(/Valid/i);
  await page.getByTestId("setup-start-btn").click();
  await expect(page.getByTestId("game-setup")).toHaveCount(0);
  await openBandMenu(page, "save");
  await expect(page.getByTestId("save-status")).toContainText("Seed 88123");
  await expect(page.getByTestId("map-label")).toContainText(`${MAP_SIZE_PRESETS.small.width * MAP_SIZE_PRESETS.small.height} Hexes`);
  await expect(page.getByTestId("webgl-status")).toHaveText("ready");

  // 3. Open Map Editor, load Twin Fjords template, edit map name + paint terrain + toggle river, export JSON
  await openBandMenu(page, "settings");
  const gridModeBefore = (await page.getByTestId("grid-mode-btn").textContent()) ?? "";
  await openBandSettings(page);
  await page.getByTestId("open-map-editor-btn").click();
  await expect(page.getByTestId("map-editor-modal")).toBeVisible();
  await page.getByTestId("editor-template-twin-fjords").click();
  await expect(page.getByTestId("editor-validation-status")).toContainText("Valid");

  // Verify grid toggle and camera keys do not leak behind Map Editor modal
  const cameraBefore = (await page.getByTestId("camera-state").textContent()) ?? "";
  await page.keyboard.press("g");
  await page.keyboard.press("+");
  await page.keyboard.press("w");
  await expect(page.getByTestId("camera-state")).toHaveText(cameraBefore);

  // Paint a FARMLAND hex at (6, 4) -> HILLS, toggle a symmetric river edge, and rename the custom map
  await page.getByTestId("editor-tool-HILLS").click();
  const editedHex = page.getByTestId("editor-hex-6-4");
  await expect(editedHex).toBeVisible();
  await editedHex.click();
  await expect(editedHex).toHaveAttribute("data-terrain", "HILLS");

  const riverDirBtn = page
    .locator('[data-testid^="editor-river-dir-"]:not([disabled])')
    .first();
  await expect(riverDirBtn).toBeVisible();
  const riverDirTestId = (await riverDirBtn.getAttribute("data-testid")) ?? "";
  expect(riverDirTestId).toMatch(/^editor-river-dir-[0-5]$/);
  const wasActiveBefore = ((await riverDirBtn.getAttribute("class")) ?? "").includes("active");
  await riverDirBtn.click();
  if (wasActiveBefore) {
    await expect(page.getByTestId(riverDirTestId)).not.toHaveClass(/\bactive\b/);
  } else {
    await expect(page.getByTestId(riverDirTestId)).toHaveClass(/\bactive\b/);
  }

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
  await page.getByTestId("editor-tool-inspect").click();
  await page.getByTestId("editor-hex-6-4").click();
  if (wasActiveBefore) {
    await expect(page.getByTestId(riverDirTestId)).not.toHaveClass(/\bactive\b/);
  } else {
    await expect(page.getByTestId(riverDirTestId)).toHaveClass(/\bactive\b/);
  }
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
  await openBandMenu(page, "settings");
  await expect(page.getByTestId("grid-mode-btn")).toHaveText(gridModeBefore);
  await expect(page.getByTestId("map-label")).toContainText(`Custom Fjord Saga · ${TWIN_FJORDS_HEX_COUNT} Hexes`);
  await expect(page.getByTestId("webgl-status")).toHaveText("ready");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 1 · Early Spring, Year 793");

  const hashTurn1 = (await page.getByTestId("state-hash").textContent()) ?? "";

  for (let month = 0; month < 3; month++) {
    await page.getByTestId("advance-season-btn").click();
  }
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 4 · Early Summer, Year 793");

  for (let month = 0; month < 3; month++) {
    await page.getByTestId("advance-season-btn").click();
  }
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 7 · Early Autumn, Year 793");

  for (let month = 0; month < 3; month++) {
    await page.getByTestId("advance-season-btn").click();
  }
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 10 · Early Winter, Year 793");

  const hashTurn10 = (await page.getByTestId("state-hash").textContent()) ?? "";
  expect(hashTurn10).not.toBe(hashTurn1);
  await page.screenshot({ path: "test-results/m8-custom-map-played.png" });

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
