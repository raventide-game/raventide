import { readFileSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { startDefaultGame, openBandPanel } from "./helpers";
import { createInitialState, encodeSaveFile, loadSimWasm } from "@raventide/engine";

async function openBandMenu(page: Page, menu: "save" | "settings"): Promise<void> {
  if (!(await page.getByTestId(`band-menu-${menu}`).isVisible())) {
    await page.getByTestId(`band-btn-${menu}`).click();
  }
}

test("M3 settlements build structures, cycle 4 seasons with winter snow, save/load encrypted .raventide files, and reject tampered saves", async ({
  page
}) => {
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
  await expect(page.getByTestId("band-res-timber")).toHaveAccessibleName("Timber 140");

  // Open Hrafnsvik Settlement Drawer, verify same-turn cancel-construction full refund flow, then queue Lumber Camp
  await openBandPanel(page, "holds");
  await page.getByTestId("open-settlement-btn").click();
  await expect(page.getByTestId("settlement-drawer")).toBeVisible();
  await expect(page.getByTestId("settlement-drawer-title")).toHaveText("Hrafnsvik");
  await page.getByTestId("build-TRAINING_YARD").click();
  await expect(page.getByTestId("active-military-banner")).toContainText("Training Yard");
  await expect(page.getByTestId("band-res-timber")).toHaveAccessibleName("Timber 85");
  await page.getByTestId("cancel-military-btn").click();
  await expect(page.getByTestId("active-military-banner")).toHaveCount(0);
  await expect(page.getByTestId("construction-status")).toContainText(/full refund/i);
  await expect(page.getByTestId("band-res-timber")).toHaveAccessibleName("Timber 140");

  await page.getByTestId("build-LUMBER_CAMP").click();
  await expect(page.getByTestId("active-construction-banner")).toContainText("Lumber Camp");
  await expect(page.getByTestId("band-res-timber")).toHaveAccessibleName("Timber 105");
  await page.screenshot({ path: "test-results/m3-settlement-drawer.png" });
  await page.getByTestId("close-settlement-btn").click();

  // Advance Turn 1 (Early Spring) -> Turn 4 (Early Summer): Lumber Camp completes & auto-save writes to IndexedDB
  for (let month = 0; month < 3; month++) {
    await page.getByTestId("advance-season-btn").click();
  }
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 4 · Early Summer, Year 793");
  await openBandMenu(page, "save");
  await expect(page.getByTestId("load-autosave-btn")).toBeEnabled();

  // Verify seasonal HUD MP parity in Summer (Scout: 7.0/7.0 MP on both left chip and right panel)
  await openBandPanel(page, "army");
  await page.getByTestId("warband-btn-clan-bjorn-scout").click();
  await expect(page.getByTestId("warband-btn-clan-bjorn-scout")).toContainText("7.0/7.0 MP");
  await expect(page.getByTestId("warband-mp")).toHaveText("7.0 / 7.0 MP");

  // Verify Lumber Camp completed inside Hrafnsvik
  await openBandPanel(page, "holds");
  await page.getByTestId("open-settlement-btn").click();
  await expect(page.getByTestId("built-LUMBER_CAMP")).toBeVisible();
  await page.getByTestId("close-settlement-btn").click();

  // Advance through Autumn (Turn 7) to Winter (Turn 10) and capture Nordic winter snow screenshot
  for (let month = 0; month < 6; month++) {
    await page.getByTestId("advance-season-btn").click();
  }
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 10 · Early Winter, Year 793");

  // Verify seasonal HUD MP parity in Winter (Scout: 5.0/5.0 MP on both left chip and right panel)
  await openBandPanel(page, "army");
  await expect(page.getByTestId("warband-btn-clan-bjorn-scout")).toContainText("5.0/5.0 MP");
  await expect(page.getByTestId("warband-mp")).toHaveText("5.0 / 5.0 MP");

  await openBandMenu(page, "settings");
  await page.getByTestId("fow-toggle-btn").click(); // briefly view full winter snow terrain
  await page.screenshot({ path: "test-results/m3-winter-snow.png" });
  await page.getByTestId("fow-toggle-btn").click();

  // Record Turn 10 stateHash, then download real encrypted .raventide save file
  const savedHash = (await page.getByTestId("state-hash").textContent())?.trim() ?? "";
  expect(savedHash).toMatch(/^[0-9a-f]{64}$/);

    await openBandMenu(page, "save");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTestId("save-file-btn").click()
  ]);
  expect(download.suggestedFilename()).toBe("raventide-turn-10-winter.raventide");
  const downloadPath = await download.path();
  expect(downloadPath).not.toBeNull();
  const savedBytes = new Uint8Array(readFileSync(downloadPath!));
  // Verify RVTD magic header
  expect(Array.from(savedBytes.subarray(0, 4))).toEqual([0x52, 0x56, 0x54, 0x44]);

  // Advance to Turn 11 (Mid Winter) so current state diverges from Turn 10 save
  await page.getByTestId("advance-season-btn").click();
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 11 · Mid Winter, Year 793");
  const turn11Hash = (await page.getByTestId("state-hash").textContent())?.trim() ?? "";
  expect(turn11Hash).not.toBe(savedHash);

  // Upload the downloaded .raventide file -> must restore bit-identical Turn 10 stateHash!
  await page.getByTestId("load-file-input").setInputFiles(downloadPath!);
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 10 · Early Winter, Year 793");
  await expect(page.getByTestId("state-hash")).toHaveText(savedHash);

  // Negative tamper test: flip 1 byte inside ciphertext and upload -> must cleanly reject!
  const tamperedBytes = savedBytes.slice();
  const flipIdx = Math.floor(tamperedBytes.length / 2);
  tamperedBytes[flipIdx] = tamperedBytes[flipIdx]! ^ 0x01;
  const tamperedPath = "test-results/m3-tampered.raventide";
  writeFileSync(tamperedPath, tamperedBytes);
  try {
    await page.getByTestId("load-file-input").setInputFiles(tamperedPath);
    await openBandMenu(page, "save");
    await expect(page.getByTestId("save-status")).toContainText(/corrupted or tampered/i);
    // Active game state must remain intact on Turn 10 with identical stateHash
    await expect(page.getByTestId("state-hash")).toHaveText(savedHash);
  } finally {
    unlinkSync(tamperedPath);
  }

  // Negative mismatched-mapId save test -> must reject cleanly without altering active state!
  const wasmBytes = readFileSync(
    path.resolve("packages/engine/wasm/raventide_sim_wasm.wasm")
  );
  const sim = await loadSimWasm(wasmBytes);
  const otherMapState = createInitialState({
    seed: 79301,
    mapId: "wrong-fjord-map",
    factions: [{ id: "clan-bjorn", name: "Clan Bjorn", isHuman: true }]
  });
  const wrongMapBytes = encodeSaveFile(sim, otherMapState, {
    mode: "sp",
    salt: new Uint8Array(16).fill(0x55),
    nonce: new Uint8Array(12).fill(0x66)
  });
  const wrongMapPath = "test-results/m3-wrong-map.raventide";
  writeFileSync(wrongMapPath, wrongMapBytes);
  try {
    await page.getByTestId("load-file-input").setInputFiles(wrongMapPath);
    await expect(page.getByTestId("save-status")).toContainText(/Incompatible save/i);
    await expect(page.getByTestId("state-hash")).toHaveText(savedHash);
  } finally {
    unlinkSync(wrongMapPath);
  }

  // Restore Turn 11 Auto-Save from IndexedDB and verify Turn 11 stateHash matches
  await page.getByTestId("load-autosave-btn").click();
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 11 · Mid Winter, Year 793");
  await expect(page.getByTestId("state-hash")).toHaveText(turn11Hash);

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
