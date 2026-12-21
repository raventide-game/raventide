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

test("M6 Religion (Norse Cults -> Christian Arrival 3-Way Choice), Faith Buildings, Refugee Dilemma & Delayed Consequences", async ({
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

  // 1. Open Religion & Faith modal: pick Cult of Odin, verify cooldown & +10% scholar research
  await page.getByTestId("open-religion-btn").click();
  await expect(page.getByTestId("religion-modal")).toBeVisible();
  await expect(page.getByTestId("christian-arrival-pending")).toBeVisible();
  await expect(page.getByTestId("choose-faith-CHRISTIAN")).toBeDisabled();
  await expect(page.getByTestId("choose-faith-RESIST_NORSE")).toBeDisabled();
  await expect(page.getByTestId("choose-faith-SYNCRETIC")).toBeDisabled();

  await page.getByTestId("select-cult-ODIN").click();
  await expect(page.getByTestId("cult-active-ODIN")).toBeVisible();
  await expect(page.getByTestId("select-cult-THOR")).toBeDisabled();
  await expect(page.getByTestId("select-cult-THOR")).toHaveAttribute("title", /Turn 5/);
  await page.screenshot({ path: "test-results/m6-religion-modal.png" });

  await page.keyboard.press("Escape");
  await expect(page.getByTestId("religion-modal")).toHaveCount(0);
  await expect(page.getByTestId("treasury-research")).toContainText("(+13/t)");

  // 2. Advance to Turn 12 so Christian Arrival crisis triggers naturally
  for (let i = 0; i < 11; i++) {
    await page.getByTestId("advance-season-btn").click();
  }
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 12 · Winter 795");
  await expect(page.getByTestId("faith-crisis-badge")).toBeVisible();
  await expect(page.getByTestId("open-dilemma-btn")).toBeVisible();

  // Open Dilemma Modal: The Coming of the White Christ crisis is at the front of the queue
  await page.getByTestId("open-dilemma-btn").click();
  await expect(page.getByTestId("dilemma-modal")).toBeVisible();
  await expect(page.getByTestId("dilemma-crisis-badge")).toBeVisible();
  await expect(page.getByTestId("dilemma-title")).toHaveText("The Coming of the White Christ");
  await page.screenshot({ path: "test-results/m6-dilemma-modal.png" });

  // Choose Convert to Christianity via the crisis dilemma -> schedules delayed manuscript gift
  await page.getByTestId("choose-dilemma-CONVERT").click();
  await expect(page.getByTestId("dilemma-status")).toContainText("The Coming of the White Christ");
  await expect(page.getByTestId("delayed-consequences-list")).toContainText(
    "Foreign Bishops Send Illuminated Manuscripts"
  );
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("dilemma-modal")).toHaveCount(0);

  // Verify Christian standing, cleared Odin cult, and active religious unrest in Religion Modal
  await page.getByTestId("open-religion-btn").click();
  await expect(page.getByTestId("faith-active-CHRISTIAN")).toBeVisible();
  await expect(page.getByTestId("religion-standing-christian")).toContainText("+25");
  await expect(page.getByTestId("religion-standing-norse")).toContainText("-20");
  await expect(page.getByTestId("religion-unrest-pill")).toBeVisible();
  await expect(page.getByTestId("select-cult-ODIN")).toBeDisabled();
  await page.keyboard.press("Escape");

  // Verify Settlement Drawer faith building rules: CHURCH unlocked, SHRINE & THRALL_QUARTERS blocked, unrest shown
  await page.getByTestId("open-settlement-btn").click();
  await expect(page.getByTestId("settlement-religious-unrest")).toBeVisible();
  await expect(page.getByTestId("build-CHURCH")).toBeEnabled();
  await expect(page.getByTestId("build-SHRINE")).toBeDisabled();
  await expect(page.getByTestId("build-THRALL_QUARTERS")).toBeDisabled();
  await page.getByTestId("build-CHURCH").click();
  await page.getByTestId("close-settlement-btn").click();

  // Advance 2 turns -> Stave Church completes (+1 Scholar) AND delayed manuscript consequence fires!
  await page.getByTestId("advance-season-btn").click();
  await page.getByTestId("advance-season-btn").click();
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 14 · Summer 796");

  // 3. Load staged .raventide save with REFUGEE_BOATS pending to verify Refugee dilemma & delayed consequence UI
  const refugeeSavePath = "test-results/m6-refugee.raventide";
  const roundtripSavePath = "test-results/m6-roundtrip.raventide";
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

    await expect(page.getByTestId("open-dilemma-btn")).toContainText("Refugee Boats on the Fjord");
    await page.getByTestId("open-dilemma-btn").click();
    await expect(page.getByTestId("dilemma-title")).toHaveText("Refugee Boats on the Fjord");
    await expect(page.getByTestId("choose-dilemma-WELCOME")).toBeEnabled();
    await expect(page.getByTestId("choose-dilemma-ENSLAVE")).toBeEnabled();
    await expect(page.getByTestId("choose-dilemma-TURN_AWAY")).toBeEnabled();

    // Welcome refugees -> schedules delayed craftsmen boom in 3 turns
    await page.getByTestId("choose-dilemma-WELCOME").click();
    await expect(page.getByTestId("delayed-consequences-list")).toContainText(
      "Refugee Craftsmen Enrich the Hold"
    );
    await page.keyboard.press("Escape");

    // Save & reload roundtrip preserves scheduled delayed consequence
    const dlPromise = page.waitForEvent("download");
    await page.getByTestId("save-file-btn").click();
    const dl = await dlPromise;
    await dl.saveAs(roundtripSavePath);

    await page.reload();
    await expect(page.getByTestId("wasm-status")).toHaveText("ready");
    await page.getByTestId("load-file-input").setInputFiles(roundtripSavePath);
    await expect(page.getByTestId("open-dilemma-btn")).toBeVisible();
    await page.getByTestId("open-dilemma-btn").click();
    await expect(page.getByTestId("delayed-consequences-list")).toContainText(
      "Refugee Craftsmen Enrich the Hold"
    );
    await page.keyboard.press("Escape");
  } finally {
    for (const p of [refugeeSavePath, roundtripSavePath]) {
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
