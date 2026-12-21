import { readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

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

  await page.goto("/");

  await expect(page.getByTestId("wasm-status")).toHaveText("ready");
  await expect(page.getByTestId("webgl-status")).toHaveText("ready");
  await expect(page.getByTestId("treasury-timber")).toHaveText("140 Timber");

  // Open Hrafnsvik Settlement Drawer and queue a Lumber Camp (1 turn build)
  await page.getByTestId("open-settlement-btn").click();
  await expect(page.getByTestId("settlement-drawer")).toBeVisible();
  await expect(page.getByTestId("settlement-drawer-title")).toHaveText("Hrafnsvik");
  await page.getByTestId("build-LUMBER_CAMP").click();
  await expect(page.getByTestId("active-construction-banner")).toContainText("Lumber Camp");
  await expect(page.getByTestId("treasury-timber")).toHaveText("105 Timber");
  await page.screenshot({ path: "test-results/m3-settlement-drawer.png" });
  await page.getByTestId("close-settlement-btn").click();

  // Advance Turn 1 (Spring) -> Turn 2 (Summer): Lumber Camp completes & auto-save writes to IndexedDB
  await page.getByTestId("advance-season-btn").click();
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 2 · Summer 793");
  await expect(page.getByTestId("load-autosave-btn")).toBeEnabled();

  // Verify Lumber Camp completed inside Hrafnsvik
  await page.getByTestId("open-settlement-btn").click();
  await expect(page.getByTestId("built-LUMBER_CAMP")).toBeVisible();
  await page.getByTestId("close-settlement-btn").click();

  // Advance through Autumn (Turn 3) to Winter (Turn 4) and capture Nordic winter snow screenshot
  await page.getByTestId("advance-season-btn").click();
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 3 · Autumn 793");
  await page.getByTestId("advance-season-btn").click();
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 4 · Winter 793");
  await page.getByTestId("fow-toggle-btn").click(); // briefly view full winter snow terrain
  await page.screenshot({ path: "test-results/m3-winter-snow.png" });
  await page.getByTestId("fow-toggle-btn").click();

  // Record Turn 4 stateHash, then download real encrypted .raventide save file
  const savedHash = (await page.getByTestId("state-hash").textContent())?.trim() ?? "";
  expect(savedHash).toMatch(/^[0-9a-f]{64}$/);

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTestId("save-file-btn").click()
  ]);
  expect(download.suggestedFilename()).toBe("raventide-turn-4-winter.raventide");
  const downloadPath = await download.path();
  expect(downloadPath).not.toBeNull();
  const savedBytes = new Uint8Array(readFileSync(downloadPath!));
  // Verify RVTD magic header
  expect(Array.from(savedBytes.subarray(0, 4))).toEqual([0x52, 0x56, 0x54, 0x44]);

  // Advance to Turn 5 (Spring 794) so current state diverges from Turn 4 save
  await page.getByTestId("advance-season-btn").click();
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 5 · Spring 794");
  const turn5Hash = (await page.getByTestId("state-hash").textContent())?.trim() ?? "";
  expect(turn5Hash).not.toBe(savedHash);

  // Upload the downloaded .raventide file -> must restore bit-identical Turn 4 stateHash!
  await page.getByTestId("load-file-input").setInputFiles(downloadPath!);
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 4 · Winter 793");
  await expect(page.getByTestId("state-hash")).toHaveText(savedHash);

  // Negative tamper test: flip 1 byte inside ciphertext and upload -> must cleanly reject!
  const tamperedBytes = savedBytes.slice();
  const flipIdx = Math.floor(tamperedBytes.length / 2);
  tamperedBytes[flipIdx] = tamperedBytes[flipIdx]! ^ 0x01;
  const tamperedPath = "test-results/m3-tampered.raventide";
  writeFileSync(tamperedPath, tamperedBytes);
  try {
    await page.getByTestId("load-file-input").setInputFiles(tamperedPath);
    await expect(page.getByTestId("save-status")).toContainText(/corrupted or tampered/i);
    // Active game state must remain intact on Turn 4 with identical stateHash
    await expect(page.getByTestId("state-hash")).toHaveText(savedHash);
  } finally {
    unlinkSync(tamperedPath);
  }

  // Restore Turn 5 Auto-Save from IndexedDB and verify Turn 5 stateHash matches
  await page.getByTestId("load-autosave-btn").click();
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 5 · Spring 794");
  await expect(page.getByTestId("state-hash")).toHaveText(turn5Hash);

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
