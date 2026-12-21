import { expect, test } from "@playwright/test";

test("M5 Dual Progression Trees (Tradition & Craft/Science), Gear Tiers, Field Drill XP, and Workshop Mastery", async ({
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
  await expect(page.getByTestId("treasury-research")).toContainText("0 Res (+12/t)");

  // Select Clan Bjorn Scouts and enable Field Drill
  await page.getByTestId("warband-btn-clan-bjorn-scout").click();
  await expect(page.getByTestId("warband-name")).toHaveText("Clan Bjorn Scouts");
  await page.getByTestId("toggle-drill-btn").click();
  await expect(page.getByTestId("toggle-drill-btn")).toContainText("Field Drill: On");

  // Queue Lumber Camp in Hrafnsvik so Workshop Mastery accumulates over upcoming turns
  await page.getByTestId("open-settlement-btn").click();
  await page.getByTestId("build-LUMBER_CAMP").click();
  await page.getByTestId("close-settlement-btn").click();

  // Advance 3 seasons: earns 15 Renown, 36 Research, completes Lumber Camp + mastery XP, drills Scouts
  await page.getByTestId("advance-season-btn").click();
  await page.getByTestId("advance-season-btn").click();
  await page.getByTestId("advance-season-btn").click();
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 4 · Winter 793");
  await expect(page.getByTestId("treasury-renown")).toHaveText("15 Renown");
  await expect(page.getByTestId("treasury-research")).toContainText("36 Res (+12/t)");

  // Drilling Scouts gained 60 XP (3 turns x 20 XP) and spent MP drilling
  await expect(page.getByTestId("warband-panel")).toContainText("60/850 XP");
  await expect(page.getByTestId("warband-mp")).toContainText("0.0 /");

  // Verify Workshop Mastery badge in Settlement Drawer
  await page.getByTestId("open-settlement-btn").click();
  await expect(page.getByTestId("mastery-LUMBER_CAMP")).toBeVisible();
  await expect(page.getByTestId("mastery-LUMBER_CAMP")).toContainText("30/400 XP");
  await page.getByTestId("close-settlement-btn").click();

  // Open Dual Progression Trees modal
  await page.getByTestId("open-progression-btn").click();
  await expect(page.getByTestId("progression-modal")).toBeVisible();
  await expect(page.getByTestId("progression-modal-title")).toHaveText(
    "Clan Progression · Dual Trees"
  );

  // Tradition & Legacy Tree: AXE_2 locked behind AXE_1; unlock AXE_1
  await expect(page.getByTestId("unlock-tradition-AXE_2")).toBeDisabled();
  await expect(page.getByTestId("unlock-tradition-AXE_1")).toBeEnabled();
  await page.getByTestId("unlock-tradition-AXE_1").click();
  await expect(page.getByTestId("tradition-unlocked-AXE_1")).toBeVisible();
  await expect(page.getByTestId("progression-status")).toContainText("Shield-Brother Drill");
  await page.screenshot({ path: "test-results/m5-tradition-tree.png" });

  // Switch to Craft & Science Tree: METAL_STEEL locked behind METAL_BOG_IRON; unlock METAL_BOG_IRON
  await page.getByTestId("prog-tab-science").click();
  await expect(page.getByTestId("unlock-science-METAL_STEEL")).toBeDisabled();
  await expect(page.getByTestId("unlock-science-METAL_BOG_IRON")).toBeEnabled();
  await page.getByTestId("unlock-science-METAL_BOG_IRON").click();
  await expect(page.getByTestId("science-unlocked-METAL_BOG_IRON")).toBeVisible();
  await expect(page.getByTestId("progression-status")).toContainText("Bog Iron Smelting");
  await page.screenshot({ path: "test-results/m5-science-tree.png" });

  // Close Progression Modal and verify regiment Gear Tier updated to T1 in HUD
  await page.getByTestId("close-progression-btn").click();
  await expect(page.getByTestId("progression-modal")).toHaveCount(0);
  await page.getByTestId("warband-btn-clan-bjorn-hird").click();
  await expect(page.getByTestId("warband-panel")).toContainText("T1");

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
