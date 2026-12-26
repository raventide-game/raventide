import { readFileSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { startDefaultGame, openBandPanel, openBandSettings } from "./helpers";
import {
  applyCommand,
  createInitialState,
  encodeSaveFile,
  HexMap,
  loadSimWasm,
  TWIN_FJORDS_MAP,
  type GameState
} from "@raventide/engine";

test("M4 client tactical battle flow: deploy and preview, forest ambush, tick replay, naval combat, live sally out and siege assault", async ({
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

  // Open Tactical Battle Simulator modal
  await openBandSettings(page);
  await page.getByTestId("open-battle-sim-btn").click();
  await expect(page.getByTestId("battle-modal")).toBeVisible();
  await expect(page.getByTestId("prebattle-land-panel")).toBeVisible();

  // Default preset: Skirmish Archers vs Huskarls with Hit-and-Run doctrine + Skirmish order
  await expect(page.getByTestId("atk-doctrine-HIT_AND_RUN")).toHaveClass(/active/);
  await page.getByTestId("order-atk-arch-1-SKIRMISH").click();
  await expect(page.getByTestId("order-hint-atk-arch-1")).toContainText("Shoot 8% harder");
  await expect(page.getByTestId("order-atk-arch-1-FLANK")).toHaveText("Engage");

  // Deploy the archers on the 2D board: select, read range info, place on a deploy-zone cell
  const archers = page.getByTestId("board-unit-atk-arch-1");
  await archers.click();
  await expect(page.getByTestId("board-unit-info")).toContainText("bow range");
  await expect(page.getByTestId("board-unit-info")).toContainText("nearest enemy");
  await page.getByTestId("board-cell-1-1").click();
  await expect(archers).toHaveAttribute("data-x", "1");
  await expect(archers).toHaveAttribute("data-y", "1");
  await page.getByTestId("board-cell-1-2").press("Enter");
  await expect(archers).toHaveAttribute("data-y", "2");
  await page.screenshot({ path: "test-results/m4-prebattle.png" });

  await expect(page.getByRole("region", { name: "Outcome preview" })).toContainText(/Likely victory|Even fight|Likely defeat/);

  // Sound the War Horn · Fight Battle and verify Hit-and-Run victory + phase-by-phase Replay UI
  await page.getByTestId("fight-land-battle-btn").click();
  await expect(page.getByTestId("battle-replay-panel")).toBeVisible();
  await expect(page.getByTestId("battle-winner")).toContainText("Winner: ATTACKER");
  // The replay starts on its own
  await expect(page.getByTestId("replay-play-btn")).toHaveText("Pause");
  await expect(page.getByTestId("replay-tick-label")).toContainText(/Tick [2-9] \//);
  await page.getByTestId("replay-play-btn").click();
  await expect(page.getByTestId("replay-play-btn")).toHaveText("Play");
  await page.getByLabel("Replay tick").fill("0");
  await expect(page.getByTestId("replay-tick-label")).toContainText("Tick 1 /");
  await expect(page.getByTestId("replay-atk-metrics")).toContainText("Morale ");

  // Step through replay ticks and inspect distance band / phase updates
  await page.getByTestId("replay-next-btn").click();
  await expect(page.getByTestId("replay-tick-label")).toContainText("Tick 2 /");
  await expect(page.getByTestId("replay-phase-help")).not.toBeEmpty();
  await expect(page.getByTestId("battle-replay-panel").getByTestId("board-unit-atk-arch-1")).toBeVisible();
  await page.screenshot({ path: "test-results/m4-replay.png" });

  await page.getByTestId("replay-prev-btn").click();
  await expect(page.getByTestId("replay-tick-label")).toContainText("Tick 1 /");

  // Refight with Forest Ambush preset and verify opening volley is skipped (starts in MELEE)
  await page.getByTestId("refight-battle-btn").click();
  await page.getByTestId("preset-forest-ambush").click();
  await expect(page.getByTestId("atk-doctrine-FOREST_AMBUSH")).toHaveClass(/active/);
  await page.getByTestId("fight-land-battle-btn").click();
  await expect(page.getByTestId("ambush-badge")).toBeVisible();
  await page.getByLabel("Replay tick").fill("0");
  await expect(page.getByTestId("replay-phase")).toContainText("ForestAmbush");
  await expect(page.getByTestId("replay-distance-band")).toContainText("MELEE");

  // Switch to Naval Engagement tab, select RAM tactic, fight battle and verify Hull metric label
  await page.getByTestId("battle-tab-naval").click();
  await expect(page.getByTestId("prebattle-naval-panel")).toBeVisible();
  await page.getByTestId("atk-naval-RAM").click();
  await page.getByTestId("fight-naval-battle-btn").click();
  await expect(page.getByTestId("battle-replay-panel")).toBeVisible();
  await expect(page.getByTestId("battle-winner")).toContainText("Winner: ATTACKER");
  await expect(page.getByTestId("replay-play-btn")).toHaveText("Pause");
  await page.getByLabel("Replay tick").fill("0");
  await expect(page.getByTestId("replay-tick-label")).toContainText("Tick 1 /");
  await expect(page.getByTestId("replay-atk-metrics")).toContainText("Hull ");

  // Leave BattleModal OPEN while loading a valid encrypted .raventide save containing active sieges:
  // loading must close BattleModal cleanly and mount live siege controls!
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
  const ulfheim = baseState.settlements.find((s) => s.factionId === "clan-astrid")!;

  const stagedSiegeState: GameState = {
    ...baseState,
    settlements: baseState.settlements.map((s) =>
      s.id === ulfheim.id ? { ...s, food: 0 } : s
    ),
    warbands: baseState.warbands
      .filter((w) => w.id !== "clan-astrid-hird")
      .map((w) => {
        if (w.id === "clan-bjorn-hird") {
          return { ...w, coord: { q: ulfheim.coord.q + 1, r: ulfheim.coord.r }, embarked: false };
        }
        if (w.id === "clan-bjorn-scout") {
          return { ...w, coord: { q: hrafnsvik.coord.q, r: hrafnsvik.coord.r }, embarked: false };
        }
        if (w.id === "clan-astrid-scout") {
          return { ...w, coord: { q: hrafnsvik.coord.q - 1, r: hrafnsvik.coord.r }, embarked: false };
        }
        return w;
      })
  };

  let siegeState = applyCommand(
    stagedSiegeState,
    {
      type: "START_SIEGE",
      factionId: "clan-bjorn",
      warbandId: "clan-bjorn-hird",
      settlementId: ulfheim.id
    },
    hexMap
  ).state;

  siegeState = applyCommand(
    siegeState,
    {
      type: "START_SIEGE",
      factionId: "clan-astrid",
      warbandId: "clan-astrid-scout",
      settlementId: hrafnsvik.id
    },
    hexMap
  ).state;

  const bjornSiege = siegeState.sieges.find((sg) => sg.settlementId === ulfheim.id)!;
  const astridSiege = siegeState.sieges.find((sg) => sg.settlementId === hrafnsvik.id)!;
  const savePath = "test-results/m4-live-siege.raventide";
  writeFileSync(savePath, encodeSaveFile(sim, siegeState, { mode: "sp" }));

  try {
    await page.getByTestId("load-file-input").setInputFiles(savePath);
    // Loading save must close the previously open BattleModal
    await expect(page.getByTestId("battle-modal")).toHaveCount(0);
    await openBandPanel(page, "army");
    await expect(page.getByTestId("active-sieges-list")).toBeVisible();

    // 1) Defender SettlementDrawer rationing & siege economy preview + live Sally Out flow
    await openBandPanel(page, "holds");
    await page.getByTestId("open-settlement-btn").click();
    await expect(page.getByTestId("settlement-siege-banner")).toBeVisible();
    await expect(page.getByTestId("settlement-food")).toContainText("(-");
    const fullOutputText = (await page.getByTestId("settlement-output").textContent()) ?? "";
    await page.getByTestId("ration-btn-STARVATION").click();
    await expect(page.getByTestId("ration-btn-STARVATION")).toHaveClass(/active/);
    const starveOutputText = (await page.getByTestId("settlement-output").textContent()) ?? "";
    expect(starveOutputText).not.toBe(fullOutputText);
    await expect(page.getByTestId("sally-out-btn")).toBeVisible();

    // Launch live Sally Out from SettlementDrawer, verify locked enemy doctrine, fight & commit
    await page.getByTestId("sally-out-btn").click();
    await expect(page.getByTestId("battle-modal")).toBeVisible();
    await expect(page.getByTestId("live-battle-label")).toBeVisible();
    await expect(page.getByTestId("enemy-doctrine-card")).toContainText("Wedge Charge");
    await expect(page.getByTestId("def-doctrine-SHIELD_WALL")).toHaveCount(0);
    await expect(page.getByTestId("battle-tab-naval")).toHaveCount(0);
    await expect(page.getByTestId("battle-board")).toBeVisible();
    await page.getByTestId("fight-land-battle-btn").click();
    await expect(page.getByTestId("battle-winner")).toContainText("Winner: ATTACKER");
    await expect(page.getByTestId("refight-battle-btn")).toHaveCount(0);
    // Uncommitted live battle cannot be dismissed via Close or Escape
    await expect(page.getByTestId("close-battle-btn")).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("battle-modal")).toBeVisible();
    await page.getByTestId("commit-battle-outcome-btn").click();

    // Sally Out victory closes modal and lifts Astrid's siege of Hrafnsvik
    await expect(page.getByTestId("battle-modal")).toHaveCount(0);
    await expect(page.getByTestId(`siege-card-${astridSiege.id}`)).toHaveCount(0);

    // 2) Attacker Active Sieges panel: build Ram with cap/cost readout & inline feedback
    await openBandPanel(page, "army");
    const siegeCard = page.getByTestId(`siege-card-${bjornSiege.id}`);
    await expect(siegeCard).toContainText(/Siege of .* \((?:1 turn|(?!1 )\d+ turns)\)/);
    await expect(siegeCard).toContainText("Rams 0/3 · Towers 0/2");
    await page.getByTestId(`build-ram-${bjornSiege.id}`).click();
    await expect(siegeCard).toContainText("Rams 1/3 · Towers 0/2");
    await expect(page.getByTestId("siege-feedback")).toContainText(/built siege RAM/i);

    // 3) Launch live Siege Assault, verify locked enemy doctrine & no refight, fight & commit capture
    await page.getByTestId(`assault-siege-${bjornSiege.id}`).click();
    await expect(page.getByTestId("battle-modal")).toBeVisible();
    await expect(page.getByTestId("live-battle-label")).toBeVisible();
    await expect(page.getByTestId("enemy-doctrine-card")).toContainText("Wedge Charge");
    await expect(page.getByTestId("def-doctrine-SHIELD_WALL")).toHaveCount(0);
    await expect(page.getByTestId("battle-tab-naval")).toHaveCount(0);
    await expect(page.getByTestId("battle-board")).toBeVisible();
    await page.getByTestId("fight-land-battle-btn").click();
    await expect(page.getByTestId("battle-winner")).toContainText("Winner: ATTACKER");
    await expect(page.getByTestId("refight-battle-btn")).toHaveCount(0);
    await page.getByTestId("commit-battle-outcome-btn").click();

    // Modal closes and Ulfheim is now owned by Clan Bjorn, while Ulfheim siege card is removed
    await expect(page.getByTestId("battle-modal")).toHaveCount(0);
    await expect(page.getByTestId(`siege-card-${bjornSiege.id}`)).toHaveCount(0);
    await openBandPanel(page, "holds");
    await expect(page.getByTestId(`open-settlement-${ulfheim.id}`)).toBeVisible();
  } finally {
    unlinkSync(savePath);
  }

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
