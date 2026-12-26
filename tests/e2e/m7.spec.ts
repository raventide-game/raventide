import { readFileSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { startDefaultGame, openBandPanel, openBandMenu } from "./helpers";
import {
  createInitialState,
  encodeSaveFile,
  HexMap,
  loadSimWasm,
  TWIN_FJORDS_MAP,
  type GameState
} from "@raventide/engine";

test("covert ops list no rival hold the player has not seen under fog of war", async ({ page }) => {
  await startDefaultGame(page);
  await page.getByTestId("band-btn-diplomacy").click();
  await page.getByTestId("dip-tab-covert").click();
  await expect(page.getByTestId("covert-target-settlement")).toContainText("No known holds");
  await expect(page.getByTestId("covert-target-settlement")).not.toContainText("Ulfheim");
  await expect(page.getByTestId("execute-covert-GATHER_INTEL")).toBeDisabled();
});

test("M7 Diplomacy Treaties, Covert Ops Espionage, Web Worker Bot AI, and Encrypted Save Persistence", async ({
  page
}) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const workerUrls: string[] = [];

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  });
  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });
  page.on("worker", (worker) => {
    workerUrls.push(worker.url());
  });

  await startDefaultGame(page, { fog: false });
  await expect(page.getByTestId("wasm-status")).toHaveText("ready");
  await expect(page.getByTestId("webgl-status")).toHaveText("ready");

  // Verify real Bot AI Web Worker was spawned
  await expect
    .poll(() => workerUrls.some((url) => /botWorker/i.test(url)))
    .toBe(true);

  // 1. Adopt Cult of Odin so its +15% spy bonus appears in DiplomacyModal
  await page.getByTestId("band-btn-religion").click();
  await expect(page.getByTestId("religion-modal")).toBeVisible();
  await page.getByTestId("select-cult-ODIN").click();
  await expect(page.getByTestId("cult-active-ODIN")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("religion-modal")).toHaveCount(0);

  // 2. Open Diplomacy & Covert Modal and propose Trade Pact to Merchant Jarl (Clan Astrid)
  await page.getByTestId("band-btn-diplomacy").click();
  await expect(page.getByTestId("diplomacy-modal")).toBeVisible();
  await expect(page.getByTestId("diplomacy-modal-title")).toHaveText("Diplomacy & Covert Politics");
  await expect(page.getByTestId("diplomacy-subtitle")).toContainText("Spy +15%");
  await expect(page.getByTestId("diplomacy-subtitle")).toContainText("+0% Trade");
  await expect(page.getByTestId("diplomacy-faction-clan-astrid")).toContainText("Merchant Jarl");
  await expect(page.getByTestId("declare-war-clan-astrid")).toHaveAttribute("title", /-20 Trust/);

  const cameraBefore = (await page.getByTestId("camera-state").textContent()) ?? "";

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

  await page.keyboard.press("Escape");
  await expect(page.getByTestId("diplomacy-modal")).toHaveCount(0);

  // 3. Advance Season -> Bot AI Web Worker runs Clan Astrid (Merchant Jarl) and accepts Trade Pact!
  await page.getByTestId("advance-season-btn").click();
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 2 · Mid Spring, Year 793");

  await page.getByTestId("band-btn-diplomacy").click();
  await expect(page.getByTestId("diplomacy-faction-clan-astrid")).toContainText("Trade Pact");
  await expect(page.getByTestId("break-treaty-clan-astrid-TRADE_PACT")).toBeVisible();
  await expect(page.getByTestId("diplomacy-subtitle")).toContainText("+8% Trade");
  await page.screenshot({ path: "test-results/m7-diplomacy-treaties.png" });

  // Break Trade Pact -> removes chip and drops +8% Trade back to +0% Trade
  await page.getByTestId("break-treaty-clan-astrid-TRADE_PACT").click();
  await expect(page.getByTestId("break-treaty-clan-astrid-TRADE_PACT")).toHaveCount(0);
  await expect(page.getByTestId("diplomacy-subtitle")).toContainText("+0% Trade");

  // 4. Switch to Covert Ops tab -> verify status clear, 5 missions, SOW_DISCORD 2-faction guard, no cohesion leak, and GATHER_INTEL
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

  await expect(page.getByTestId("covert-target-settlement")).toContainText("Ulfheim");
  await expect(page.getByTestId("covert-target-settlement")).not.toContainText("Cohesion");
  await expect(page.getByTestId("covert-mission-GATHER_INTEL")).toContainText(
    "Est. (Gather Intel for exact odds)"
  );
  await expect(page.getByTestId("execute-covert-SOW_DISCORD")).toBeDisabled();
  await expect(page.getByTestId("execute-covert-SOW_DISCORD")).toHaveAttribute(
    "title",
    /Requires at least two rival realms/
  );

  await page.getByTestId("execute-covert-GATHER_INTEL").click();
  await expect(page.getByTestId("diplomacy-status")).toBeVisible();
  await expect(page.getByTestId("covert-cooldown-badge")).toContainText("Turn 8");
  await expect(page.getByTestId("execute-covert-SABOTAGE_STORES")).toBeDisabled();
  await expect(page.getByTestId("covert-log-list")).toContainText("Gather Intel");
  await page.screenshot({ path: "test-results/m7-covert-ops.png" });

  // 5. Switch back to Treaties tab -> test Declare War + Offer Peace
  await page.getByTestId("dip-tab-treaties").click();
  await page.getByTestId("declare-war-clan-astrid").click();
  await expect(page.getByTestId("diplomacy-faction-clan-astrid")).toContainText("WAR");
  await expect(page.getByTestId("propose-clan-astrid-PEACE_TREATY")).toBeEnabled();
  await page.getByTestId("propose-clan-astrid-PEACE_TREATY").click();
  await expect(page.getByTestId("propose-clan-astrid-PEACE_TREATY")).toBeDisabled();
  await page.keyboard.press("Escape");

  // 6. Save & reload .raventide roundtrip + staged incoming proposals, NAP siege/pillage block, and gate sabotage UI
  const roundtripPath = "test-results/m7-roundtrip.raventide";
  const stagedDiplomaticPath = "test-results/m7-staged-diplomacy.raventide";
  try {
    const dlPromise = page.waitForEvent("download");
    await openBandMenu(page, "save");
    await page.getByTestId("save-file-btn").click();
    const dl = await dlPromise;
    await dl.saveAs(roundtripPath);

    await page.reload();
    await expect(page.getByTestId("wasm-status")).toHaveText("ready");
    await page.getByTestId("load-file-input").setInputFiles(roundtripPath);
    await expect(page.getByTestId("turn-label")).toHaveText("Turn 2 · Mid Spring, Year 793");

    await page.getByTestId("band-btn-diplomacy").click();
    await expect(page.getByTestId("diplomacy-faction-clan-astrid")).toContainText("WAR");
    await expect(page.getByTestId("propose-clan-astrid-PEACE_TREATY")).toBeDisabled();
    await page.getByTestId("dip-tab-covert").click();
    await expect(page.getByTestId("covert-cooldown-badge")).toContainText("Turn 8");
    await expect(page.getByTestId("covert-log-list")).toContainText("Gather Intel");
    await page.keyboard.press("Escape");

    // Stage .raventide save with:
    // - Two incoming proposals from Clan Astrid (TRADE_PACT to reject, NAP to accept)
    // - Clan Bjorn's hird positioned adjacent to Ulfheim
    // - Active gate sabotage (until Turn 3) on Hrafnsvik & Ulfheim to verify SettlementDrawer and Siege card badges
    const wasmBytes = readFileSync(path.resolve("packages/engine/wasm/raventide_sim_wasm.wasm"));
    const sim = await loadSimWasm(wasmBytes);
    const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
    const baseState = createInitialState(
      {
        seed: 79301,
        mapId: "twin-fjords",
        factions: [
          { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
          {
            id: "clan-astrid",
            name: "Clan Astrid",
            isHuman: false,
            botPersonality: "MERCHANT_JARL"
          }
        ]
      },
      hexMap
    );
    const ulfheim = baseState.settlements.find((s) => s.factionId === "clan-astrid")!;
    const stagedState: GameState = {
      ...baseState,
      warbands: baseState.warbands.map((w) =>
        w.id === "clan-bjorn-hird"
          ? { ...w, coord: { q: ulfheim.coord.q + 1, r: ulfheim.coord.r }, embarked: false }
          : w
      ),
      settlements: baseState.settlements.map((s) => ({
        ...s,
        gateSabotagedUntilTurn: 3
      })),
      diplomaticProposals: [
        {
          id: "prop-astrid-trade",
          fromFactionId: "clan-astrid",
          toFactionId: "clan-bjorn",
          treaty: "TRADE_PACT",
          createdTurn: 1,
          expiresTurn: 4
        },
        {
          id: "prop-astrid-nap",
          fromFactionId: "clan-astrid",
          toFactionId: "clan-bjorn",
          treaty: "NAP",
          createdTurn: 1,
          expiresTurn: 4
        }
      ]
    };
    writeFileSync(stagedDiplomaticPath, encodeSaveFile(sim, stagedState, { mode: "sp" }));
    await page.getByTestId("load-file-input").setInputFiles(stagedDiplomaticPath);

    // Verify SettlementDrawer gate sabotage badge
    await openBandPanel(page, "holds");
    await page.getByTestId("open-settlement-btn").click();
    await expect(page.getByTestId("settlement-gate-sabotaged")).toBeVisible();
    await expect(page.getByTestId("settlement-gate-sabotaged")).toContainText(
      "Gates Sabotaged (-20% Fort until T3)"
    );
    await page.getByTestId("close-settlement-btn").click();

    // Verify incoming proposals: reject TRADE_PACT, accept NAP
    await expect(page.getByTestId("diplomacy-proposal-count")).toHaveText("2");
    await page.getByTestId("band-btn-diplomacy").click();
    await expect(page.getByTestId("incoming-proposal-prop-astrid-trade")).toBeVisible();
    await expect(page.getByTestId("incoming-proposal-prop-astrid-nap")).toBeVisible();

    await page.getByTestId("reject-proposal-prop-astrid-trade").click();
    await expect(page.getByTestId("incoming-proposal-prop-astrid-trade")).toHaveCount(0);
    await expect(page.getByTestId("diplomacy-subtitle")).toContainText("+0% Trade");

    await page.getByTestId("accept-proposal-prop-astrid-nap").click();
    await expect(page.getByTestId("incoming-proposal-prop-astrid-nap")).toHaveCount(0);
    await expect(page.getByTestId("break-treaty-clan-astrid-NAP")).toBeVisible();
    await page.keyboard.press("Escape");

    // Active NAP disables start-siege-btn & pillage-settlement-btn with treaty tooltip when adjacent to Ulfheim
    await openBandPanel(page, "army");
    await page.getByTestId("warband-btn-clan-bjorn-hird").click();
    await expect(page.getByTestId("start-siege-btn")).toBeDisabled();
    await expect(page.getByTestId("start-siege-btn")).toHaveAttribute(
      "title",
      /Non-Aggression Pact/i
    );
    await expect(page.getByTestId("pillage-settlement-btn")).toBeDisabled();
    await expect(page.getByTestId("pillage-settlement-btn")).toHaveAttribute(
      "title",
      /Non-Aggression Pact/i
    );

    // Break NAP -> siege becomes enabled -> start siege and verify gate sabotage badge on Active Siege card
    await page.getByTestId("band-btn-diplomacy").click();
    await page.getByTestId("break-treaty-clan-astrid-NAP").click();
    await expect(page.getByTestId("break-treaty-clan-astrid-NAP")).toHaveCount(0);
    await page.keyboard.press("Escape");

    await expect(page.getByTestId("start-siege-btn")).toBeEnabled();
    await page.getByTestId("start-siege-btn").click();
    await openBandPanel(page, "army");
    await expect(page.getByTestId(`siege-gate-sabotaged-siege-${ulfheim.id}-t1`)).toBeVisible();
    await expect(page.getByTestId(`siege-gate-sabotaged-siege-${ulfheim.id}-t1`)).toContainText(
      "Gates Sabotaged (-20% Fort until T3)"
    );
  } finally {
    for (const p of [roundtripPath, stagedDiplomaticPath]) {
      try {
        unlinkSync(p);
      } catch {
        // ignore cleanup error
      }
    }
  }

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
