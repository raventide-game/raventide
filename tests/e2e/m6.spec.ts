import { readFileSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { startDefaultGame, openBandPanel } from "./helpers";
import {
  createInitialState,
  encodeSaveFile,
  HexMap,
  loadSimWasm,
  TWIN_FJORDS_MAP,
  type GameState
} from "@raventide/engine";

async function openBandMenu(page: Page, menu: "save" | "settings"): Promise<void> {
  if (!(await page.getByTestId(`band-menu-${menu}`).isVisible())) {
    await page.getByTestId(`band-btn-${menu}`).click();
  }
}

test("M6 Religion (Norse Cults -> Christian Arrival 3-Way Choice), Faith Buildings, Refugee Dilemma & Delayed Consequences", async ({
  page
}) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const dilemmaModal = page.getByTestId("dilemma-modal");
  const closeDilemma = () => page.getByTestId("close-dilemma-btn").click();
  await page.addLocatorHandler(dilemmaModal, closeDilemma, { noWaitAfter: true });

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

  // 1. Open Religion & Faith modal: pick Cult of Odin, verify cooldown, focus recovery, key isolation & +10% scholar research
  const cameraBeforeReligion = (await page.getByTestId("camera-state").textContent()) ?? "";
  await page.getByTestId("band-btn-religion").click();
  await expect(page.getByTestId("religion-modal")).toBeVisible();
  await expect(page.getByTestId("christian-arrival-pending")).toBeVisible();
  await expect(page.getByTestId("choose-faith-CHRISTIAN")).toBeDisabled();
  await expect(page.getByTestId("choose-faith-RESIST_NORSE")).toBeDisabled();
  await expect(page.getByTestId("choose-faith-SYNCRETIC")).toBeDisabled();

  await page.getByTestId("select-cult-ODIN").click();
  await expect(page.getByTestId("cult-active-ODIN")).toBeVisible();
  await expect(page.getByTestId("religion-modal").getByRole("dialog")).toBeFocused();
  await page.keyboard.press("g");
  await page.keyboard.press("+");
  await page.keyboard.down("ArrowRight");
  await page.waitForTimeout(150);
  await page.keyboard.up("ArrowRight");
  await expect(page.getByTestId("camera-state")).toHaveText(cameraBeforeReligion);
  await expect(page.getByTestId("select-cult-THOR")).toBeDisabled();
  await expect(page.getByTestId("select-cult-THOR")).toHaveAttribute("title", /Turn 13/);
  await page.screenshot({ path: "test-results/m6-religion-modal.png" });

  await page.keyboard.press("Escape");
  await expect(page.getByTestId("religion-modal")).toHaveCount(0);
  await expect(page.getByTestId("treasury-research")).toContainText("+4/t");

  // 2. Advance to Turn 36 so Christian Arrival crisis triggers naturally
  for (let i = 0; i < 35; i++) {
    await page.getByTestId("advance-season-btn").click();
  }
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 36 · Late Winter, Year 795");
  await expect(page.getByTestId("faith-crisis-badge")).toBeVisible();
  await page.removeLocatorHandler(dilemmaModal);

  // Open Dilemma Modal: The Coming of the White Christ crisis is at the front of the queue
  const cameraBeforeDilemma = (await page.getByTestId("camera-state").textContent()) ?? "";
  if ((await dilemmaModal.count()) === 0) {
    await openBandPanel(page, "holds");
    await openBandPanel(page, "holds");
    await expect(page.getByTestId("open-dilemma-btn")).toBeVisible();
    await page.getByTestId("open-dilemma-btn").click();
  }
  await expect(dilemmaModal).toBeVisible();
  await expect(page.getByTestId("dilemma-crisis-badge")).toBeVisible();
  await expect(page.getByTestId("dilemma-title")).toHaveText("The Coming of the White Christ");
  await expect(page.getByTestId("dilemma-option-CONVERT")).toContainText(
    "Faith: Convert to Christianity"
  );
  await expect(page.getByTestId("dilemma-option-RESIST")).toContainText(
    "Faith: Resist & Fight Christianity"
  );
  await expect(page.getByTestId("dilemma-option-SYNCRETIC")).toContainText(
    "Faith: Freedom of Faith"
  );
  await page.screenshot({ path: "test-results/m6-dilemma-modal.png" });

  // Choose Convert to Christianity via the crisis dilemma -> schedules delayed manuscript gift
  await page.getByTestId("choose-dilemma-CONVERT").click();
  await expect(page.getByTestId("dilemma-modal").getByRole("dialog")).toBeFocused();
  await page.keyboard.press("g");
  await page.keyboard.press("+");
  await page.keyboard.down("ArrowRight");
  await page.waitForTimeout(150);
  await page.keyboard.up("ArrowRight");
  await expect(page.getByTestId("camera-state")).toHaveText(cameraBeforeDilemma);
  await expect(page.getByTestId("dilemma-status")).toContainText("The Coming of the White Christ");
  await expect(page.getByTestId("delayed-consequences-list")).toContainText(
    "Foreign Bishops Send Illuminated Manuscripts"
  );
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("dilemma-modal")).toHaveCount(0);

  // Record Turn 36 research after CONVERT (+5/t: 14 per season, Late Winter share)
  await expect(page.getByTestId("treasury-research")).toContainText("+5/t");
  const researchTurn12Text = (await page.getByTestId("treasury-research").textContent()) ?? "";
  const researchTurn12 = Number(researchTurn12Text.match(/^(\d+)\s/)?.[1] ?? "0");
  expect(researchTurn12).toBeGreaterThan(0);

  // Verify Christian standing, cleared Odin cult, and active religious unrest in Religion Modal
  await page.getByTestId("band-btn-religion").click();
  await expect(page.getByTestId("faith-active-CHRISTIAN")).toBeVisible();
  await expect(page.getByTestId("religion-standing-christian")).toContainText("+25");
  await expect(page.getByTestId("religion-standing-norse")).toContainText("-20");
  await expect(page.getByTestId("religion-unrest-pill")).toBeVisible();
  await expect(page.getByTestId("select-cult-ODIN")).toBeDisabled();
  await page.keyboard.press("Escape");

  // Verify Settlement Drawer faith building rules: CHURCH unlocked, SHRINE & THRALL_QUARTERS blocked, unrest shown
  await openBandPanel(page, "holds");
  await page.getByTestId("open-settlement-btn").click();
  await expect(page.getByTestId("settlement-religious-unrest")).toBeVisible();
  await expect(page.getByTestId("build-CHURCH")).toBeEnabled();
  await expect(page.getByTestId("build-SHRINE")).toBeDisabled();
  await expect(page.getByTestId("build-SHRINE")).toHaveAttribute(
    "title",
    /Christian realms cannot construct Norse shrines/
  );
  await expect(page.getByTestId("build-THRALL_QUARTERS")).toBeDisabled();
  await expect(page.getByTestId("build-THRALL_QUARTERS")).toHaveAttribute(
    "title",
    /Christian doctrine forbids new Thrall Quarters/
  );
  await page.getByTestId("build-CHURCH").click();
  await page.getByTestId("close-settlement-btn").click();

  // Advance 3 turns -> Stave Church completes (+1 Scholar)
  await page.addLocatorHandler(dilemmaModal, closeDilemma, { noWaitAfter: true });
  for (let i = 0; i < 3; i++) {
    await page.getByTestId("advance-season-btn").click();
  }
  await page.removeLocatorHandler(dilemmaModal);
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 39 · Late Spring, Year 796");

  // Verify completed Stave Church (+1 Scholar) in Settlement Drawer
  await page.getByTestId("open-settlement-btn").click();
  await expect(page.getByTestId("built-CHURCH")).toBeVisible();
  await expect(page.getByTestId("built-CHURCH")).toContainText("+1 Scholar");
  await page.getByTestId("close-settlement-btn").click();

  // Verify treasury-research reflects the extra scholar (+10/t Late Spring share of 29 per season)
  await expect(page.getByTestId("treasury-research")).toHaveText(`${researchTurn12 + 19} +10/t`);

  // Manuscript consequence fires 9 turns after the Turn 36 choice: advance 6 turns to Turn 45
  await page.addLocatorHandler(dilemmaModal, closeDilemma, { noWaitAfter: true });
  for (let i = 0; i < 6; i++) {
    await page.getByTestId("advance-season-btn").click();
  }
  await page.removeLocatorHandler(dilemmaModal);
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 45 · Late Autumn, Year 796");
  await expect(page.getByTestId("treasury-research")).toHaveText(`${researchTurn12 + 19 + 58 + 15} +10/t`);

  // Verify the manuscript consequence cleared from delayed-consequences-list (or open-dilemma-btn no longer lists it)
  if ((await page.getByTestId("open-dilemma-btn").count()) > 0) {
    if ((await dilemmaModal.count()) === 0) await page.getByTestId("open-dilemma-btn").click();
    await expect(dilemmaModal).toBeVisible();
    await expect(page.getByTestId("dilemma-modal")).not.toContainText(
      "Foreign Bishops Send Illuminated Manuscripts"
    );
    await expect(page.getByTestId("delayed-consequences-list")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("dilemma-modal")).toHaveCount(0);
  }

  // 3. Load staged .raventide saves to verify Refugee dilemma, Christian doctrine blocks & Syncretic T2 upgrade guards
  const refugeeSavePath = "test-results/m6-refugee.raventide";
  const roundtripSavePath = "test-results/m6-roundtrip.raventide";
  const christianRefugeeSavePath = "test-results/m6-christian-refugee.raventide";
  const syncreticSavePath = "test-results/m6-syncretic.raventide";
  const crisisViaReligionSavePath = "test-results/m6-crisis-religion.raventide";
  try {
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
    const hrafnsvik = baseState.settlements.find((s) => s.factionId === "clan-bjorn")!;
    const stagedRefugee: GameState = {
      ...baseState,
      factions: baseState.factions.map((f) =>
        f.id === "clan-bjorn"
          ? {
              ...f,
              pendingDilemmas: [
                {
                  instanceId: "d-1-clan-bjorn-REFUGEE_BOATS",
                  dilemmaId: "REFUGEE_BOATS",
                  factionId: "clan-bjorn",
                  settlementId: hrafnsvik.id,
                  createdTurn: 1
                }
              ]
            }
          : f
      )
    };
    writeFileSync(refugeeSavePath, encodeSaveFile(sim, stagedRefugee, { mode: "sp" }));
    await page.getByTestId("load-file-input").setInputFiles(refugeeSavePath);

    await expect(page.getByTestId("dilemma-title")).toHaveText("Refugee Boats on the Fjord");
    await expect(page.getByTestId("choose-dilemma-WELCOME")).toBeEnabled();
    await expect(page.getByTestId("choose-dilemma-ENSLAVE")).toBeEnabled();
    await expect(page.getByTestId("choose-dilemma-TURN_AWAY")).toBeEnabled();
    await expect(
      page
        .getByTestId("dilemma-option-TURN_AWAY")
        .locator(".dilemma-effect-chip.neg", { hasText: "6 Garrison Casualties" })
    ).toBeVisible();

    // Welcome refugees -> schedules delayed craftsmen boom in 3 turns
    await page.getByTestId("choose-dilemma-WELCOME").click();
    await expect(page.getByTestId("delayed-consequences-list")).toContainText(
      "Refugee Craftsmen Enrich the Hold"
    );
    await page.keyboard.press("Escape");

    // Save & reload roundtrip preserves scheduled delayed consequence
    const dlPromise = page.waitForEvent("download");
    await openBandMenu(page, "save");
    await page.getByTestId("save-file-btn").click();
    const dl = await dlPromise;
    await dl.saveAs(roundtripSavePath);

    await page.reload();
    await expect(page.getByTestId("wasm-status")).toHaveText("ready");
    await page.getByTestId("load-file-input").setInputFiles(roundtripSavePath);
    if ((await dilemmaModal.count()) > 0) await closeDilemma();
    await openBandPanel(page, "holds");
  await expect(page.getByTestId("open-dilemma-btn")).toBeVisible();
    await page.getByTestId("open-dilemma-btn").click();
    await expect(page.getByTestId("delayed-consequences-list")).toContainText(
      "Refugee Craftsmen Enrich the Hold"
    );
    await page.keyboard.press("Escape");

    // 4. Staged CHRISTIAN save with REFUGEE_BOATS: ENSLAVE disabled + "(Blocked: Christian)" thrall chip
    const stagedChristianRefugee: GameState = {
      ...baseState,
      factions: baseState.factions.map((f) =>
        f.id === "clan-bjorn"
          ? {
              ...f,
              religion: {
                ...f.religion,
                cultFocus: "NONE",
                cultSwitchCooldownUntilTurn: 0,
                christianArrivalTriggered: true,
                christianArrivalTurn: 1,
                faithPath: "CHRISTIAN",
                faithChosenTurn: 1
              },
              pendingDilemmas: [
                {
                  instanceId: "d-1-clan-bjorn-REFUGEE_BOATS-christian",
                  dilemmaId: "REFUGEE_BOATS",
                  factionId: "clan-bjorn",
                  settlementId: hrafnsvik.id,
                  createdTurn: 1
                }
              ]
            }
          : f
      )
    };
    writeFileSync(
      christianRefugeeSavePath,
      encodeSaveFile(sim, stagedChristianRefugee, { mode: "sp" })
    );
    await page.getByTestId("load-file-input").setInputFiles(christianRefugeeSavePath);
    await expect(page.getByTestId("band-btn-religion")).toHaveAccessibleName(
      "Faith: Convert to Christianity"
    );
    await expect(page.getByTestId("dilemma-title")).toHaveText("Refugee Boats on the Fjord");
    await expect(page.getByTestId("choose-dilemma-ENSLAVE")).toBeDisabled();
    await expect(page.getByTestId("choose-dilemma-ENSLAVE")).toHaveAttribute(
      "title",
      /Forbidden by Christian doctrine/
    );
    await expect(
      page
        .getByTestId("dilemma-option-ENSLAVE")
        .locator(".dilemma-effect-chip.neg", { hasText: "+22 Thralls (Blocked: Christian)" })
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("dilemma-modal")).toHaveCount(0);

    // 5. Staged SYNCRETIC save with T1 CHURCH & T1 SHRINE: both T2 upgrades disabled with faith-restriction tooltips
    const stagedSyncretic: GameState = {
      ...baseState,
      factions: baseState.factions.map((f) =>
        f.id === "clan-bjorn"
          ? {
              ...f,
              treasury: { timber: 500, iron: 500, stone: 500, silver: 500 },
              religion: {
                ...f.religion,
                christianArrivalTriggered: true,
                christianArrivalTurn: 1,
                faithPath: "SYNCRETIC",
                faithChosenTurn: 1
              }
            }
          : f
      ),
      settlements: baseState.settlements.map((s) =>
        s.id === hrafnsvik.id
          ? {
              ...s,
              buildings: [
                { kind: "CHURCH", tier: 1, masteryXp: 0, idleTurns: 0 },
                { kind: "SHRINE", tier: 1, masteryXp: 0, idleTurns: 0 }
              ]
            }
          : s
      )
    };
    writeFileSync(syncreticSavePath, encodeSaveFile(sim, stagedSyncretic, { mode: "sp" }));
    await page.getByTestId("load-file-input").setInputFiles(syncreticSavePath);
    await expect(page.getByTestId("band-btn-religion")).toHaveAccessibleName("Faith: Freedom of Faith");
    await page.getByTestId("open-settlement-btn").click();
    await expect(page.getByTestId("built-CHURCH")).toBeVisible();
    await expect(page.getByTestId("built-SHRINE")).toBeVisible();
    await expect(page.getByTestId("upgrade-building-CHURCH")).toBeDisabled();
    await expect(page.getByTestId("upgrade-building-CHURCH")).toHaveAttribute(
      "title",
      /Freedom of Faith permits Tier 1 Stave Churches only/
    );
    await expect(page.getByTestId("upgrade-building-SHRINE")).toBeDisabled();
    await expect(page.getByTestId("upgrade-building-SHRINE")).toHaveAttribute(
      "title",
      /Freedom of Faith permits Tier 1 Shrines only/
    );
    await page.getByTestId("close-settlement-btn").click();

    // 6. Choosing a faith path in ReligionModal while CHRISTIAN_ARRIVAL is pending resolves the crisis
    // dilemma (granting immediate + delayed rewards and clearing CHRISTIAN_ARRIVAL from pendingDilemmas)
    const stagedCrisisViaReligion: GameState = {
      ...baseState,
      turn: 12,
      factions: baseState.factions.map((f) =>
        f.id === "clan-bjorn"
          ? {
              ...f,
              treasury: { ...f.treasury, silver: 100 },
              religion: {
                ...f.religion,
                christianArrivalTriggered: true,
                christianArrivalTurn: 12,
                faithPath: "NORSE_TRADITIONAL"
              },
              pendingDilemmas: [
                {
                  instanceId: "d-12-clan-bjorn-CHRISTIAN_ARRIVAL",
                  dilemmaId: "CHRISTIAN_ARRIVAL",
                  factionId: "clan-bjorn",
                  settlementId: hrafnsvik.id,
                  createdTurn: 12
                }
              ]
            }
          : f
      )
    };
    writeFileSync(
      crisisViaReligionSavePath,
      encodeSaveFile(sim, stagedCrisisViaReligion, { mode: "sp" })
    );
    await page.getByTestId("load-file-input").setInputFiles(crisisViaReligionSavePath);
    await expect(page.getByTestId("faith-crisis-badge")).toBeVisible();
    await expect(page.getByTestId("band-res-silver")).toHaveAccessibleName("Silver 100");

    await expect(dilemmaModal).toBeVisible();
    await closeDilemma();
    await page.getByTestId("band-btn-religion").click();
    await expect(page.getByTestId("religion-modal")).toBeVisible();
    await page.getByTestId("choose-faith-SYNCRETIC").click();
    await expect(page.getByTestId("faith-active-SYNCRETIC")).toBeVisible();
    await expect(page.getByTestId("religion-status")).toContainText(
      "The Coming of the White Christ"
    );
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("religion-modal")).toHaveCount(0);

    await expect(page.getByTestId("band-res-silver")).toHaveAccessibleName("Silver 115");
    await expect(page.getByTestId("faith-crisis-badge")).toHaveCount(0);
    if ((await dilemmaModal.count()) === 0) await page.getByTestId("open-dilemma-btn").click();
    await expect(page.getByTestId("dilemma-empty")).toBeVisible();
    await expect(page.getByTestId("delayed-consequences-list")).toContainText(
      "Twin-Faith Market Draws Merchants"
    );
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("dilemma-modal")).toHaveCount(0);
  } finally {
    for (const p of [
      refugeeSavePath,
      roundtripSavePath,
      christianRefugeeSavePath,
      syncreticSavePath,
      crisisViaReligionSavePath
    ]) {
      try {
        unlinkSync(p);
      } catch {
        // ignore cleanup failure
      }
    }
  }

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
