import { unlinkSync } from "node:fs";
import { expect, test } from "@playwright/test";

test("M7 Diplomacy Treaties, Covert Ops Espionage, Web Worker Bot AI, and Encrypted Save Persistence", async ({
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
  await expect(page.locator(".hud-badge")).toHaveText("M7");

  // 1. Open Diplomacy & Covert Modal and propose Trade Pact to Merchant Jarl (Clan Astrid)
  await page.getByTestId("open-diplomacy-btn").click();
  await expect(page.getByTestId("diplomacy-modal")).toBeVisible();
  await expect(page.getByTestId("diplomacy-modal-title")).toHaveText("Diplomacy & Covert Politics");
  await expect(page.getByTestId("diplomacy-faction-clan-astrid")).toContainText("Merchant Jarl");

  const cameraBefore = (await page.getByTestId("camera-state").textContent()) ?? "";
  const gridBefore = (await page.getByTestId("grid-mode-btn").textContent()) ?? "";

  await page.getByTestId("propose-clan-astrid-TRADE_PACT").click();
  await expect(page.getByTestId("diplomacy-status")).toContainText(/Trade Pact/i);
  await expect(page.getByTestId("propose-clan-astrid-TRADE_PACT")).toBeDisabled();

  // Verify camera & grid keys do not leak behind Diplomacy modal
  await page.keyboard.press("g");
  await page.keyboard.press("+");
  await page.keyboard.down("ArrowRight");
  await page.waitForTimeout(120);
  await page.keyboard.up("ArrowRight");
  await expect(page.getByTestId("camera-state")).toHaveText(cameraBefore);
  await expect(page.getByTestId("grid-mode-btn")).toHaveText(gridBefore);

  await page.keyboard.press("Escape");
  await expect(page.getByTestId("diplomacy-modal")).toHaveCount(0);

  // 2. Advance Season -> Bot AI Web Worker runs Clan Astrid (Merchant Jarl) and accepts Trade Pact!
  await page.getByTestId("advance-season-btn").click();
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 2 · Summer 793");

  await page.getByTestId("open-diplomacy-btn").click();
  await expect(page.getByTestId("diplomacy-faction-clan-astrid")).toContainText("Trade Pact");
  await expect(page.getByTestId("break-treaty-clan-astrid-TRADE_PACT")).toBeVisible();
  await expect(page.getByTestId("diplomacy-subtitle")).toContainText("+8% Trade");
  await page.screenshot({ path: "test-results/m7-diplomacy-treaties.png" });

  // 3. Switch to Covert Ops tab -> verify status clear, 5 missions, and dispatch GATHER_INTEL
  await page.getByTestId("dip-tab-covert").click();
  await expect(page.getByTestId("diplomacy-covert-panel")).toBeVisible();
  await expect(page.getByTestId("diplomacy-status")).toHaveCount(0);
  await expect(page.getByTestId("covert-cooldown-badge")).toHaveText("Agents Ready");

  for (const m of [
    "GATHER_INTEL",
    "SABOTAGE_STORES",
    "SOW_DISCORD",
    "INCITE_UNREST",
    "BRIBE_GATEKEEPER"
  ]) {
    await expect(page.getByTestId(`covert-mission-${m}`)).toBeVisible();
  }

  await page.getByTestId("execute-covert-GATHER_INTEL").click();
  await expect(page.getByTestId("diplomacy-status")).toBeVisible();
  await expect(page.getByTestId("covert-cooldown-badge")).toContainText("Turn 4");
  await expect(page.getByTestId("execute-covert-SABOTAGE_STORES")).toBeDisabled();
  await expect(page.getByTestId("covert-log-list")).toContainText("Gather Intel");
  await page.screenshot({ path: "test-results/m7-covert-ops.png" });

  // 4. Switch back to Treaties tab -> test Declare War + Offer Peace
  await page.getByTestId("dip-tab-treaties").click();
  await page.getByTestId("declare-war-clan-astrid").click();
  await expect(page.getByTestId("diplomacy-faction-clan-astrid")).toContainText("WAR");
  await expect(page.getByTestId("propose-clan-astrid-PEACE_TREATY")).toBeEnabled();
  await page.getByTestId("propose-clan-astrid-PEACE_TREATY").click();
  await expect(page.getByTestId("propose-clan-astrid-PEACE_TREATY")).toBeDisabled();
  await page.keyboard.press("Escape");

  // 5. Save & reload .raventide roundtrip preserves M7 War state, Peace proposal, Covert cooldown & log
  const roundtripPath = "test-results/m7-roundtrip.raventide";
  try {
    const dlPromise = page.waitForEvent("download");
    await page.getByTestId("save-file-btn").click();
    const dl = await dlPromise;
    await dl.saveAs(roundtripPath);

    await page.reload();
    await expect(page.getByTestId("wasm-status")).toHaveText("ready");
    await page.getByTestId("load-file-input").setInputFiles(roundtripPath);
    await expect(page.getByTestId("turn-label")).toHaveText("Turn 2 · Summer 793");

    await page.getByTestId("open-diplomacy-btn").click();
    await expect(page.getByTestId("diplomacy-faction-clan-astrid")).toContainText("WAR");
    await expect(page.getByTestId("propose-clan-astrid-PEACE_TREATY")).toBeDisabled();
    await page.getByTestId("dip-tab-covert").click();
    await expect(page.getByTestId("covert-cooldown-badge")).toContainText("Turn 4");
    await expect(page.getByTestId("covert-log-list")).toContainText("Gather Intel");
    await page.keyboard.press("Escape");
  } finally {
    try {
      unlinkSync(roundtripPath);
    } catch {
      // ignore cleanup error
    }
  }

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
