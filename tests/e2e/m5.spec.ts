import { readFileSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { startDefaultGame, openBandPanel, openBandSettings, openBandMenu, openSettlementTab } from "./helpers";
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
  test.setTimeout(process.env.CI ? 180_000 : 60_000);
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
  await expect(page.getByTestId("treasury-research")).toContainText("0 +4/t");

  // Record Turn 1 Hird regiment Combat Rating before Bog Iron T1 unlock
  await openBandPanel(page, "army");
  await page.getByTestId("warband-btn-clan-bjorn-hird").click();
  const hirdReg1 = page.getByTestId("warband-regiment-clan-bjorn-hird-r1");
  await expect(hirdReg1).toContainText("Rank 1 · 0/100 XP");
  await hirdReg1.locator("[tabindex]").focus();
  const initialCrMatch = ((await page.getByRole("tooltip").textContent()) ?? "").match(/Combat rating (\d+)/);
  expect(initialCrMatch).not.toBeNull();
  const initialHirdCr = Number(initialCrMatch![1]);
  await hirdReg1.locator("[tabindex]").blur();

  // Select Clan Bjorn Scouts and enable Field Drill
  await page.getByTestId("warband-btn-clan-bjorn-scout").click();
  await expect(page.getByTestId("warband-name")).toHaveText("Clan Bjorn Scouts");
  const fullMpText = (await page.getByTestId("warband-mp").textContent()) ?? "";
  expect(fullMpText).not.toMatch(/^0\.0 \//);

  await page.getByTestId("toggle-drill-btn").click();
  await expect(page.getByTestId("toggle-drill-btn")).toContainText("Field Drill: On");
  await expect(page.getByTestId("toggle-drill-btn")).toHaveAttribute("title", /5 Silver\/season/);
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
  await openBandPanel(page, "holds");
  await page.getByTestId("open-settlement-btn").click();
  await openSettlementTab(page, "build");
  await page.getByTestId("build-LUMBER_CAMP").click();
  await page.getByTestId("close-settlement-btn").click();

  // Advance 3 seasons (9 months): earns 15 Renown, 36 Research, completes Lumber Camp + mastery XP, drills Scouts
  for (let month = 0; month < 9; month++) {
    await page.getByTestId("advance-season-btn").click();
  }
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 10 · Early Winter, Year 793");
  await expect(page.getByTestId("band-res-renown")).toHaveAccessibleName("Renown 15");
  await expect(page.getByTestId("treasury-research")).toContainText("36 +4/t");

  // Drilling Scouts gained 60 XP (3 seasons x 20 XP) and remain locked at 0.0 MP
  await expect(page.getByTestId("warband-regiment-clan-bjorn-scout-r1")).toContainText("Rank 1 · 60/100 XP");
  await expect(page.getByTestId("warband-mp")).toContainText("0.0 /");

  // Verify Workshop Mastery badge (M1, 30/400 XP) in Settlement Drawer & queue Runestone
  await page.getByTestId("open-settlement-btn").click();
  await openSettlementTab(page, "build");
  await expect(page.getByTestId("mastery-LUMBER_CAMP")).toBeVisible();
  await expect(page.getByTestId("mastery-LUMBER_CAMP")).toContainText("M1 · +0% Output · 30/400 XP");
  await page.getByTestId("build-RUNESTONE").click();
  await page.getByTestId("close-settlement-btn").click();

  // Open Multi-Tree Progression modal and check HUD ready badge, ARIA, SVG edges, and "1 Scholar" grammar
  await expect(page.getByTestId("progression-ready-count")).toHaveText("6");
  await page.getByTestId("band-btn-progression").click();
  await expect(page.getByTestId("progression-modal")).toBeVisible();
  await expect(page.getByTestId("progression-modal-title")).toContainText("6 Trees (102 Nodes)");
  await expect(page.getByTestId("progression-subtitle")).toContainText(
    "15 Renown · 36 Research (+4/t · 1 Scholar)"
  );
  await expect(page.getByTestId("progression-subtitle")).toContainText("0/102 Unlocked");
  await expect(page.getByTestId("prog-tab-tradition")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("prog-tab-tradition")).toHaveAttribute(
    "aria-controls",
    "prog-cat-panel-tradition"
  );
  await expect(page.getByTestId("prog-tab-science")).not.toHaveAttribute("aria-controls");
  await expect(page.getByTestId("tree-select-RAIDER")).toHaveAttribute("aria-controls", "tree-panel-RAIDER");
  await expect(
    page.getByTestId("progression-modal").locator('[role="tab"][aria-selected="false"][aria-controls]')
  ).toHaveCount(0);
  await expect(page.getByTestId("prog-tab-tradition-ready")).toHaveText("3");
  await expect(page.getByTestId("prog-tab-science-ready")).toHaveText("3");
  await expect(page.getByTestId("tree-ready-RAIDER")).toHaveText("1 Ready");
  await expect(page.getByTestId("tree-ready-THING")).toHaveText("1 Ready");
  await expect(page.getByTestId("tradition-tree-grid")).toHaveAttribute("role", "tabpanel");
  await expect(page.getByTestId("tradition-tree-grid")).toHaveAttribute(
    "aria-labelledby",
    "tree-tab-RAIDER"
  );
  await expect(page.getByTestId("tree-edges-svg")).toBeVisible();
  await expect(page.getByTestId("tree-edges-svg").locator("path")).toHaveCount(22);
  await expect(page.getByTestId("tree-edges-svg").locator("path.unlocked")).toHaveCount(0);
  await expect(page.getByTestId("tree-edges-svg").locator("path.available")).toHaveCount(0);
  await expect(page.getByTestId("tree-edges-svg").locator("path.locked")).toHaveCount(22);

  // Focus moves inside modal on mount and Tab/Shift+Tab traps focus within the dialog
  await page.keyboard.press("Shift+Tab");
  await expect(page.locator('[data-testid^="unlock-tradition-"]').last()).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByTestId("prog-tab-tradition")).toBeFocused();

  // Keyboard navigation on Tree Selector tablist: ArrowRight switches RAIDER -> THING, ArrowLeft back to RAIDER
  const cameraStateBefore = (await page.getByTestId("camera-state").textContent()) ?? "";
  await page.getByTestId("tree-select-RAIDER").focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("tree-select-THING")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("tree-select-THING")).toHaveAttribute("aria-controls", "tree-panel-THING");
  await expect(page.getByTestId("tree-select-RAIDER")).not.toHaveAttribute("aria-controls");
  await expect(page.getByTestId("tree-select-THING")).toBeFocused();
  await expect(page.getByTestId("tradition-tree-grid")).toHaveAttribute(
    "aria-labelledby",
    "tree-tab-THING"
  );
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByTestId("tree-select-RAIDER")).toHaveAttribute("aria-selected", "true");

  // Verify branching prereqs and unlock 2 steps in a row (RAID_SHIELD_DRILL -> RAID_MARCH_CADENCE)
  await expect(page.getByTestId("unlock-tradition-RAID_MARCH_CADENCE")).toBeDisabled();
  await expect(page.getByTestId("unlock-tradition-RAID_MARCH_CADENCE")).toHaveAccessibleDescription(/Requires Shield-Brother Drill/);
  await expect(page.getByTestId("unlock-tradition-RAID_HUSKARL_OATH")).toBeDisabled();
  await expect(page.getByTestId("unlock-tradition-RAID_SHIELD_DRILL")).toBeEnabled();
  await page.getByTestId("unlock-tradition-RAID_SHIELD_DRILL").click();
  await expect(page.getByTestId("tradition-unlocked-RAID_SHIELD_DRILL")).toBeVisible();
  await expect(page.getByTestId("progression-modal").getByRole("dialog")).toBeFocused();
  await page.keyboard.press("g");
  await page.keyboard.press("+");
  await page.keyboard.down("ArrowRight");
  await page.waitForTimeout(150);
  await page.keyboard.up("ArrowRight");
  await expect(page.getByTestId("camera-state")).toHaveText(cameraStateBefore);
  await expect(page.getByTestId("progression-status")).toContainText("Shield-Brother Drill");
  await expect(page.getByTestId("progression-subtitle")).toContainText("10 Renown");
  await expect(page.getByTestId("tree-ready-RAIDER")).toHaveText("3 Ready");
  await expect(page.getByTestId("prog-tab-tradition-ready")).toHaveText("5");
  await expect(page.getByTestId("progression-ready-count")).toHaveText("8");
  await expect(page.getByTestId("tree-edges-svg").locator("path")).toHaveCount(22);
  await expect(page.getByTestId("tree-edges-svg").locator("path.unlocked")).toHaveCount(0);
  await expect(page.getByTestId("tree-edges-svg").locator("path.available")).toHaveCount(3);
  await expect(page.getByTestId("tree-edges-svg").locator("path.locked")).toHaveCount(19);

  // Intra-category tree switch (RAIDER -> THING -> RAIDER) clears progression-status
  await page.getByTestId("tree-select-THING").click();
  await expect(page.getByTestId("progression-status")).toHaveCount(0);
  await page.getByTestId("tree-select-RAIDER").click();
  await expect(page.getByTestId("progression-status")).toHaveCount(0);

  // Unlock Tier 2 branch node RAID_MARCH_CADENCE (8 Renown -> 2 Renown left)
  await expect(page.getByTestId("unlock-tradition-RAID_MARCH_CADENCE")).toBeEnabled();
  await page.getByTestId("unlock-tradition-RAID_MARCH_CADENCE").click();
  await expect(page.getByTestId("tradition-unlocked-RAID_MARCH_CADENCE")).toBeVisible();
  await expect(page.getByTestId("progression-subtitle")).toContainText("2 Renown");
  await expect(page.getByTestId("tree-ready-RAIDER")).toHaveCount(0);
  await expect(page.getByTestId("prog-tab-tradition-ready")).toHaveCount(0);
  await expect(page.getByTestId("progression-ready-count")).toHaveText("3");
  await expect(page.getByTestId("tree-edges-svg").locator("path")).toHaveCount(22);
  await expect(page.getByTestId("tree-edges-svg").locator("path.unlocked")).toHaveCount(1);
  await expect(page.getByTestId("tree-edges-svg").locator("path.available")).toHaveCount(3);
  await expect(page.getByTestId("tree-edges-svg").locator("path.locked")).toHaveCount(18);
  await expect(page.getByTestId("unlock-tradition-RAID_IRON_SPOILS")).toBeDisabled();
  await expect(page.getByTestId("unlock-tradition-RAID_IRON_SPOILS")).toHaveAccessibleDescription(/Requires 8 Renown/);
  await expect(page.getByTestId("unlock-tradition-RAID_HUSKARL_OATH")).toHaveAccessibleDescription(/Requires any 1 of: Spear-Wall Forms, Skaldic War-Songs · Requires 18 Renown/);
  await page.screenshot({ path: "test-results/m5-tradition-tree.png" });
  await page.getByTestId("tradition-node-RAID_GREAT_HEATHEN_ARMY").scrollIntoViewIfNeeded();
  await expect(page.getByTestId("tradition-node-RAID_GREAT_HEATHEN_ARMY")).toBeVisible();
  await expect(page.getByTestId("unlock-tradition-RAID_GREAT_HEATHEN_ARMY")).toHaveAccessibleDescription(
    /Requires any 2 of:.*Requires 55 Renown/
  );
  await page.screenshot({ path: "test-results/m5-tradition-apex.png" });

  // Switch to Craft & Science Tree: status message must clear!
  await page.getByTestId("prog-tab-science").click();
  await expect(page.getByTestId("prog-tab-science")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("progression-status")).toHaveCount(0);

  // Switch to Smithing & Siegecraft (WARCRAFT): unlock METAL_CHARCOAL (8 Res) -> METAL_BOG_IRON (14 Res, Gear T1) -> METAL_ORE_WASHING (14 Res)
  await page.getByTestId("tree-select-WARCRAFT").click();
  await expect(page.getByTestId("tree-select-WARCRAFT")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("tree-ready-WARCRAFT")).toHaveText("1 Ready");
  await expect(page.getByTestId("unlock-science-METAL_BOG_IRON")).toBeDisabled();
  await expect(page.getByTestId("unlock-science-METAL_CHARCOAL")).toBeEnabled();
  await page.getByTestId("unlock-science-METAL_CHARCOAL").click();
  await expect(page.getByTestId("science-unlocked-METAL_CHARCOAL")).toBeVisible();
  await expect(page.getByTestId("tree-ready-WARCRAFT")).toHaveText("3 Ready");
  await expect(page.getByTestId("progression-ready-count")).toHaveText("5");

  await expect(page.getByTestId("unlock-science-METAL_BOG_IRON")).toBeEnabled();
  await page.getByTestId("unlock-science-METAL_BOG_IRON").click();
  await expect(page.getByTestId("science-unlocked-METAL_BOG_IRON")).toBeVisible();
  await expect(page.getByTestId("progression-status")).toContainText("Bog Iron Smelting");
  await expect(page.getByTestId("progression-subtitle")).toContainText("14 Research");
  await expect(page.getByTestId("progression-subtitle")).toContainText("Gear T1");
  await expect(page.getByTestId("tree-ready-WARCRAFT")).toHaveText("2 Ready");
  await expect(page.getByTestId("progression-ready-count")).toHaveText("4");
  await expect(page.getByTestId("unlock-science-METAL_STEEL")).toBeDisabled();
  await expect(page.getByTestId("unlock-science-METAL_STEEL")).toHaveAccessibleDescription(/Requires Pattern Welding/);

  await expect(page.getByTestId("unlock-science-METAL_ORE_WASHING")).toBeEnabled();
  await page.getByTestId("unlock-science-METAL_ORE_WASHING").click();
  await expect(page.getByTestId("science-unlocked-METAL_ORE_WASHING")).toBeVisible();
  await expect(page.getByTestId("progression-subtitle")).toContainText("0 Research");
  await expect(page.getByTestId("progression-subtitle")).toContainText("5/102 Unlocked");
  await expect(page.getByTestId("tree-ready-WARCRAFT")).toHaveCount(0);
  await expect(page.getByTestId("prog-tab-science-ready")).toHaveCount(0);
  await expect(page.getByTestId("progression-ready-count")).toHaveCount(0);
  await expect(page.getByTestId("tree-edges-svg").locator("path")).toHaveCount(21);
  await expect(page.getByTestId("tree-edges-svg").locator("path.unlocked")).toHaveCount(2);
  await expect(page.getByTestId("tree-edges-svg").locator("path.available")).toHaveCount(3);
  await expect(page.getByTestId("tree-edges-svg").locator("path.locked")).toHaveCount(16);
  await expect(page.getByTestId("unlock-science-METAL_STEEL")).toBeDisabled();
  await expect(page.getByTestId("unlock-science-METAL_STEEL")).toHaveAccessibleDescription(/Requires 28 Research/);
  await page.screenshot({ path: "test-results/m5-science-tree.png" });

  // Dismiss Progression Modal via Escape key and verify dynamic Field Drill upkeep tooltip updated to 4 Silver/turn
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("progression-modal")).toHaveCount(0);
  await expect(page.getByTestId("band-btn-progression")).toBeFocused();
  await expect(page.getByTestId("toggle-drill-btn")).toHaveAttribute("title", /4 Silver\/season/);

  // Verify Hird regiment gear tier updated to T1 and Combat Rating increased
  await openBandPanel(page, "army");
  await page.getByTestId("warband-btn-clan-bjorn-hird").click();
  await hirdReg1.locator("[tabindex]").focus();
  await expect(page.getByRole("tooltip")).toContainText("Gear tier 1");
  const upgradedCrMatch = ((await page.getByRole("tooltip").textContent()) ?? "").match(/Combat rating (\d+)/);
  expect(upgradedCrMatch).not.toBeNull();
  expect(Number(upgradedCrMatch![1])).toBeGreaterThan(initialHirdCr);

  // Verify sandbox BattleModal reflects Gear T1 progression
  await openBandSettings(page);
  await page.getByTestId("open-battle-sim-btn").click();
  await expect(page.getByTestId("battle-clan-gear")).toContainText("T1");
  await page.getByTestId("close-battle-btn").click();
  await expect(page.getByTestId("battle-modal")).toHaveCount(0);

  // Advance 2 more seasons (6 months): Runestone completes -> 2 Scholars (+8/t), Lumber Camp reaches M2 (>= 50/400 XP)
  for (let month = 0; month < 6; month++) {
    await page.getByTestId("advance-season-btn").click();
  }
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 16 · Early Summer, Year 794");
  await expect(page.getByTestId("treasury-research")).toContainText("+8/t");

  await openBandPanel(page, "holds");
  await page.getByTestId("open-settlement-btn").click();
  await expect(page.getByTestId("mastery-LUMBER_CAMP")).toContainText("M2 · +5% Output · 60/400 XP");
  await openSettlementTab(page, "build");
  await expect(page.getByTestId("built-RUNESTONE")).toBeVisible();
  await page.getByTestId("close-settlement-btn").click();

  await page.getByTestId("band-btn-progression").click();
  await expect(page.getByTestId("progression-subtitle")).toContainText("2 Scholars");
  await page.keyboard.press("Escape");

  // Save live M5 state via .raventide download, reload page to clean Turn 1, and load save back
  const roundtripSavePath = "test-results/m5-roundtrip.raventide";
  const downloadPromise = page.waitForEvent("download");
  await openBandMenu(page, "save");
  await page.getByTestId("save-file-btn").click();
  const download = await downloadPromise;
  await download.saveAs(roundtripSavePath);

  const pillageSavePath = "test-results/m5-pillage.raventide";
  try {
    await page.reload();
    await expect(page.getByTestId("wasm-status")).toHaveText("ready");
    await expect(page.getByTestId("turn-label")).toHaveText("Turn 1 · Early Spring, Year 793");

    await page.getByTestId("load-file-input").setInputFiles(roundtripSavePath);
    await expect(page.getByTestId("turn-label")).toHaveText("Turn 16 · Early Summer, Year 794");
    await expect(page.getByTestId("treasury-research")).toContainText("+8/t");

    // Verify unlocked tradition, science, gear tier, Field Drill, Scout XP, and Workshop Mastery persisted
    await openBandPanel(page, "army");
    await page.getByTestId("warband-btn-clan-bjorn-scout").click();
    await expect(page.getByTestId("toggle-drill-btn")).toContainText("Field Drill: On");
    await expect(page.getByTestId("warband-status")).toHaveText("Field Drilling (Locked)");
    await page.getByTestId("warband-regiment-clan-bjorn-scout-r1").locator("[tabindex]").focus();
    await expect(page.getByRole("tooltip")).toContainText("Gear tier 1");
    await expect(page.getByTestId("warband-regiment-clan-bjorn-scout-r1")).toContainText(
      "Rank 2 · 10/150 XP"
    );

    await openBandPanel(page, "holds");
    await page.getByTestId("open-settlement-btn").click();
    await expect(page.getByTestId("mastery-LUMBER_CAMP")).toContainText("M2 · +5% Output · 60/400 XP");
    await page.getByTestId("close-settlement-btn").click();

    await page.getByTestId("band-btn-progression").click();
    await page.getByTestId("tree-select-RAIDER").click();
    await expect(page.getByTestId("tradition-unlocked-RAID_SHIELD_DRILL")).toBeVisible();
    await expect(page.getByTestId("tradition-unlocked-RAID_MARCH_CADENCE")).toBeVisible();
    await page.getByTestId("prog-tab-science").click();
    await page.getByTestId("tree-select-WARCRAFT").click();
    await expect(page.getByTestId("science-unlocked-METAL_CHARCOAL")).toBeVisible();
    await expect(page.getByTestId("science-unlocked-METAL_BOG_IRON")).toBeVisible();
    await expect(page.getByTestId("science-unlocked-METAL_ORE_WASHING")).toBeVisible();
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
    await openBandPanel(page, "army");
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
    await expect(page.getByTestId("band-res-renown")).toHaveAccessibleName("Renown 5");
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
