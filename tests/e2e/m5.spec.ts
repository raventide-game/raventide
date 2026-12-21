import { readFileSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import {
  createInitialState,
  encodeSaveFile,
  HexMap,
  loadSimWasm,
  TWIN_FJORDS_MAP,
  type GameState
} from "@raventide/engine";

test("M5 Dual Progression Trees (Tradition & Craft/Science), Gear Tiers, Field Drill XP, Workshop Mastery, Runestone Scholars, Save/Load, and Pillage", async ({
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

  // Record Turn 1 Hird regiment Combat Rating before Bog Iron T1 unlock
  await page.getByTestId("warband-btn-clan-bjorn-hird").click();
  const hirdReg1 = page.getByTestId("warband-regiment-clan-bjorn-hird-r1");
  await expect(hirdReg1).toContainText("R1 · 0/850 XP · T0");
  const initialCrMatch = ((await hirdReg1.textContent()) ?? "").match(/CR (\d+)/);
  expect(initialCrMatch).not.toBeNull();
  const initialHirdCr = Number(initialCrMatch![1]);

  // Select Clan Bjorn Scouts and enable Field Drill
  await page.getByTestId("warband-btn-clan-bjorn-scout").click();
  await expect(page.getByTestId("warband-name")).toHaveText("Clan Bjorn Scouts");
  const fullMpText = (await page.getByTestId("warband-mp").textContent()) ?? "";
  expect(fullMpText).not.toMatch(/^0\.0 \//);

  await page.getByTestId("toggle-drill-btn").click();
  await expect(page.getByTestId("toggle-drill-btn")).toContainText("Field Drill: On");
  await expect(page.getByTestId("warband-training-status")).toHaveText(
    "Field Drill (Cap 120 · Decay Halted)"
  );
  await expect(page.getByTestId("warband-status")).toHaveText("Field Drilling (Locked)");
  await expect(page.getByTestId("warband-mp")).toContainText("0.0 /");
  await expect(page.getByTestId("march-warband-btn")).toHaveCount(0);

  // Toggling Field Drill off restores full MP; turning it back on locks movement again
  await page.getByTestId("toggle-drill-btn").click();
  await expect(page.getByTestId("toggle-drill-btn")).toContainText("Field Drill: Off");
  await expect(page.getByTestId("warband-mp")).toHaveText(fullMpText);
  await page.getByTestId("toggle-drill-btn").click();
  await expect(page.getByTestId("warband-status")).toHaveText("Field Drilling (Locked)");
  await expect(page.getByTestId("warband-mp")).toContainText("0.0 /");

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

  // Drilling Scouts gained 60 XP (3 turns x 20 XP) and remain locked at 0.0 MP
  await expect(page.getByTestId("warband-regiment-clan-bjorn-scout-r1")).toContainText("60/850 XP");
  await expect(page.getByTestId("warband-mp")).toContainText("0.0 /");

  // Verify Workshop Mastery badge (M1, 30/400 XP) in Settlement Drawer & queue Runestone
  await page.getByTestId("open-settlement-btn").click();
  await expect(page.getByTestId("mastery-LUMBER_CAMP")).toBeVisible();
  await expect(page.getByTestId("mastery-LUMBER_CAMP")).toContainText("M1 · +0% Output · 30/400 XP");
  await page.getByTestId("build-RUNESTONE").click();
  await page.getByTestId("close-settlement-btn").click();

  // Open Dual Progression Trees modal and check ARIA + singular "1 Scholar" grammar
  await page.getByTestId("open-progression-btn").click();
  await expect(page.getByTestId("progression-modal")).toBeVisible();
  await expect(page.getByTestId("progression-modal-title")).toHaveText(
    "Clan Progression · Dual Trees"
  );
  await expect(page.getByTestId("progression-subtitle")).toContainText("15 Renown · 36 Res (+12/t · 1 Scholar)");
  await expect(page.getByTestId("prog-tab-tradition")).toHaveAttribute("aria-selected", "true");

  // Tradition & Legacy Tree: AXE_2 locked behind AXE_1; unlock AXE_1 -> 0 Renown left, sibling T1 disabled
  await expect(page.getByTestId("unlock-tradition-AXE_2")).toBeDisabled();
  await expect(page.getByTestId("unlock-tradition-AXE_2")).toHaveAttribute(
    "title",
    /Requires Shield-Brother Drill/
  );
  await expect(page.getByTestId("unlock-tradition-AXE_1")).toBeEnabled();
  await page.getByTestId("unlock-tradition-AXE_1").click();
  await expect(page.getByTestId("tradition-unlocked-AXE_1")).toBeVisible();
  await expect(page.getByTestId("progression-status")).toContainText("Shield-Brother Drill");
  await expect(page.getByTestId("progression-subtitle")).toContainText("0 Renown");
  await expect(page.getByTestId("unlock-tradition-SEA_1")).toBeDisabled();
  await expect(page.getByTestId("unlock-tradition-SEA_1")).toHaveAttribute(
    "title",
    /Requires 15 Renown/
  );
  await page.screenshot({ path: "test-results/m5-tradition-tree.png" });

  // Switch to Craft & Science Tree: status message must clear!
  await page.getByTestId("prog-tab-science").click();
  await expect(page.getByTestId("prog-tab-science")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("progression-status")).toHaveCount(0);

  // METAL_STEEL locked behind METAL_BOG_IRON; unlock METAL_BOG_IRON (36 -> 16 Res left), sibling 20-Res disabled
  await expect(page.getByTestId("unlock-science-METAL_STEEL")).toBeDisabled();
  await expect(page.getByTestId("unlock-science-METAL_BOG_IRON")).toBeEnabled();
  await page.getByTestId("unlock-science-METAL_BOG_IRON").click();
  await expect(page.getByTestId("science-unlocked-METAL_BOG_IRON")).toBeVisible();
  await expect(page.getByTestId("progression-status")).toContainText("Bog Iron Smelting");
  await expect(page.getByTestId("progression-subtitle")).toContainText("16 Res");
  await expect(page.getByTestId("progression-subtitle")).toContainText("Gear T1");
  await expect(page.getByTestId("unlock-science-ENG_PALISADES")).toBeDisabled();
  await expect(page.getByTestId("unlock-science-ENG_PALISADES")).toHaveAttribute(
    "title",
    /Requires 20 Research/
  );
  await page.screenshot({ path: "test-results/m5-science-tree.png" });

  // Dismiss Progression Modal via Escape key
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("progression-modal")).toHaveCount(0);

  // Verify Hird regiment gear tier updated to T1 and Combat Rating increased
  await page.getByTestId("warband-btn-clan-bjorn-hird").click();
  await expect(hirdReg1).toContainText("R1 · 0/850 XP · T1");
  const upgradedCrMatch = ((await hirdReg1.textContent()) ?? "").match(/CR (\d+)/);
  expect(upgradedCrMatch).not.toBeNull();
  expect(Number(upgradedCrMatch![1])).toBeGreaterThan(initialHirdCr);

  // Verify sandbox BattleModal reflects Gear T1 progression
  await page.getByTestId("open-battle-sim-btn").click();
  await expect(page.getByTestId("battle-clan-gear")).toContainText("T1");
  await page.getByTestId("close-battle-btn").click();
  await expect(page.getByTestId("battle-modal")).toHaveCount(0);

  // Advance 2 more seasons: Runestone completes -> 2 Scholars (+24/t), Lumber Camp reaches M2 (>= 50/400 XP)
  await page.getByTestId("advance-season-btn").click();
  await page.getByTestId("advance-season-btn").click();
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 6 · Summer 794");
  await expect(page.getByTestId("treasury-research")).toContainText("+24/t");

  await page.getByTestId("open-settlement-btn").click();
  await expect(page.getByTestId("mastery-LUMBER_CAMP")).toContainText("M2 · +5% Output · 60/400 XP");
  await expect(page.getByTestId("built-RUNESTONE")).toBeVisible();
  await page.getByTestId("close-settlement-btn").click();

  await page.getByTestId("open-progression-btn").click();
  await expect(page.getByTestId("progression-subtitle")).toContainText("2 Scholars");
  await page.keyboard.press("Escape");

  // Save live M5 state via .raventide download, reload page to clean Turn 1, and load save back
  const roundtripSavePath = "test-results/m5-roundtrip.raventide";
  const downloadPromise = page.waitForEvent("download");
  await page.getByTestId("save-file-btn").click();
  const download = await downloadPromise;
  await download.saveAs(roundtripSavePath);

  const pillageSavePath = "test-results/m5-pillage.raventide";
  try {
    await page.reload();
    await expect(page.getByTestId("wasm-status")).toHaveText("ready");
    await expect(page.getByTestId("turn-label")).toHaveText("Turn 1 · Spring 793");

    await page.getByTestId("load-file-input").setInputFiles(roundtripSavePath);
    await expect(page.getByTestId("turn-label")).toHaveText("Turn 6 · Summer 794");
    await expect(page.getByTestId("treasury-research")).toContainText("+24/t");

    // Verify unlocked tradition, science, gear tier, Field Drill, Scout XP, and Workshop Mastery persisted
    await page.getByTestId("warband-btn-clan-bjorn-scout").click();
    await expect(page.getByTestId("toggle-drill-btn")).toContainText("Field Drill: On");
    await expect(page.getByTestId("warband-status")).toHaveText("Field Drilling (Locked)");
    await expect(page.getByTestId("warband-regiment-clan-bjorn-scout-r1")).toContainText("T1");
    await expect(page.getByTestId("warband-regiment-clan-bjorn-scout-r1")).toContainText(
      /1[01]0\/850 XP/
    );

    await page.getByTestId("open-settlement-btn").click();
    await expect(page.getByTestId("mastery-LUMBER_CAMP")).toContainText("M2 · +5% Output · 60/400 XP");
    await page.getByTestId("close-settlement-btn").click();

    await page.getByTestId("open-progression-btn").click();
    await expect(page.getByTestId("tradition-unlocked-AXE_1")).toBeVisible();
    await page.getByTestId("prog-tab-science").click();
    await expect(page.getByTestId("science-unlocked-METAL_BOG_IRON")).toBeVisible();
    await page.keyboard.press("Escape");

    // Load a staged valid .raventide save with Clan Bjorn Hird adjacent to Ulfheim to test Pillage & Drill guards
    const wasmBytes = readFileSync(path.resolve("packages/engine/wasm/raventide_sim_wasm.wasm"));
    const sim = await loadSimWasm(wasmBytes);
    const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
    const baseState = createInitialState(
      {
        seed: 79301,
        mapId: "twin-fjords",
        factions: [
          { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
          { id: "clan-astrid", name: "Clan Astrid", isHuman: false }
        ]
      },
      hexMap
    );
    const ulfheim = baseState.settlements.find((s) => s.factionId === "clan-astrid")!;
    const stagedPillageState: GameState = {
      ...baseState,
      warbands: baseState.warbands.map((w) =>
        w.id === "clan-bjorn-hird"
          ? { ...w, coord: { q: ulfheim.coord.q + 1, r: ulfheim.coord.r }, embarked: false }
          : w
      )
    };
    writeFileSync(pillageSavePath, encodeSaveFile(sim, stagedPillageState, { mode: "sp" }));

    await page.getByTestId("load-file-input").setInputFiles(pillageSavePath);
    await page.getByTestId("warband-btn-clan-bjorn-hird").click();
    await expect(page.getByTestId("start-siege-btn")).toBeEnabled();
    await expect(page.getByTestId("pillage-settlement-btn")).toBeEnabled();

    // Enabling Field Drill disables both Lay Siege and Pillage with descriptive tooltips
    await page.getByTestId("toggle-drill-btn").click();
    await expect(page.getByTestId("start-siege-btn")).toBeDisabled();
    await expect(page.getByTestId("start-siege-btn")).toHaveAttribute(
      "title",
      /Disable Field Drill before laying siege/
    );
    await expect(page.getByTestId("pillage-settlement-btn")).toBeDisabled();
    await expect(page.getByTestId("pillage-settlement-btn")).toHaveAttribute(
      "title",
      /Disable Field Drill before pillaging/
    );

    // Disable Field Drill, execute Pillage, and verify silver/renown loot + disabled cooldown state
    await page.getByTestId("toggle-drill-btn").click();
    const silverBeforeText = (await page.getByTestId("treasury-silver").textContent()) ?? "";
    const silverBefore = Number(silverBeforeText.match(/(\d+)/)?.[1] ?? "0");
    await page.getByTestId("pillage-settlement-btn").click();
    await expect(page.getByTestId("move-feedback")).toContainText(/pillaged Ulfheim/i);
    const silverAfterText = (await page.getByTestId("treasury-silver").textContent()) ?? "";
    const silverAfter = Number(silverAfterText.match(/(\d+)/)?.[1] ?? "0");
    expect(silverAfter).toBeGreaterThan(silverBefore);
    await expect(page.getByTestId("treasury-renown")).toHaveText("5 Renown");
    await expect(page.getByTestId("pillage-settlement-btn")).toBeVisible();
    await expect(page.getByTestId("pillage-settlement-btn")).toBeDisabled();
  } finally {
    try {
      unlinkSync(roundtripSavePath);
    } catch {
      // ignore if not created
    }
    try {
      unlinkSync(pillageSavePath);
    } catch {
      // ignore if not created
    }
  }

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
