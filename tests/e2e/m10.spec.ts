import { readFileSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { TWIN_FJORDS_EMBARK_TILE, openBandPanel, startDefaultGame, openSettlementTab } from "./helpers";
import {
  createInitialState,
  encodeSaveFile,
  hexNeighbors,
  HexMap,
  isWaterTerrain,
  loadSimWasm,
  TWIN_FJORDS_MAP,
  type GameState
} from "@raventide/engine";

test("M10 two construction tracks and regiment recruitment from a Training Yard", async ({ page }) => {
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

  await openBandPanel(page, "holds");
  await page.getByTestId("open-settlement-btn").click();
  await expect(page.getByTestId("settlement-drawer")).toBeVisible();

  await openSettlementTab(page, "build");
  await page.getByTestId("build-TRAINING_YARD").click();
  await expect(page.getByTestId("active-military-banner")).toContainText("Training Yard");
  await expect(page.getByTestId("build-LUMBER_CAMP")).toBeEnabled();

  await page.getByTestId("build-LUMBER_CAMP").click();
  await expect(page.getByTestId("active-construction-banner")).toContainText("Lumber Camp");
  await expect(page.getByTestId("build-FARMSTEAD")).toBeDisabled();
  await expect(page.getByTestId("track-status-CIVIL")).toContainText("slot used this turn");

  await page.getByTestId("cancel-construction-btn").click();
  await expect(page.getByTestId("active-construction-banner")).toHaveCount(0);
  await expect(page.getByTestId("build-FARMSTEAD")).toBeDisabled();
  await expect(page.getByTestId("build-FARMSTEAD")).toHaveAttribute("title", "Civil track already used this turn");

  await page.getByTestId("close-settlement-btn").click();
  for (let turn = 0; turn < 3; turn++) {
    await page.getByTestId("advance-season-btn").click();
  }

  await page.getByTestId("open-settlement-btn").click();
  await openSettlementTab(page, "build");
  await expect(page.getByTestId("built-TRAINING_YARD")).toBeVisible();
  await expect(page.getByTestId("active-military-banner")).toHaveCount(0);

  await openSettlementTab(page, "recruit");
  await page.getByTestId("recruit-SPEARMEN").click();
  await expect(page.getByTestId("recruitment-banner-SPEARMEN")).toContainText("2 turns left");
  await page.getByTestId("close-settlement-btn").click();

  for (let turn = 0; turn < 1; turn++) {
    await page.getByTestId("advance-season-btn").click();
  }
  await page.getByTestId("open-settlement-btn").click();
  await expect(page.getByTestId("recruitment-banner-SPEARMEN")).toContainText("1 turn left");
  await page.getByTestId("close-settlement-btn").click();

  await page.getByTestId("advance-season-btn").click();
  await page.getByTestId("open-settlement-btn").click();
  await expect(page.getByTestId("recruitment-banner-SPEARMEN")).toHaveCount(0);
  await page.getByTestId("close-settlement-btn").click();

  await openBandPanel(page, "army");
  await page.getByTestId("warband-btn-clan-bjorn-hird").click();
  await expect(page.getByTestId("warband-panel")).toContainText("Fyrd Spearmen");

  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test("M10 embarked warband starts and cancels an explore expedition that resolves at end of turn", async ({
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
  await expect(page.getByTestId("expedition-section")).toHaveCount(0);

  await openBandPanel(page, "holds");
  await page.getByTestId("focus-start-0").click();
  const coastPos = await page.evaluate(
    (coord) =>
      (
        window as unknown as {
          __RAVENTIDE_DEBUG__?: {
            getTileScreenPosition: (c: { q: number; r: number }) => { x: number; y: number } | null;
          };
        }
      ).__RAVENTIDE_DEBUG__?.getTileScreenPosition(coord) ?? null
  , TWIN_FJORDS_EMBARK_TILE);
  expect(coastPos).not.toBeNull();
  await page.mouse.click(coastPos!.x, coastPos!.y, { button: "right" });
  await page.getByTestId("march-warband-btn").click();
  await expect(page.getByTestId("warband-status")).toHaveText("Embarked (Fjord Boat)");

  await expect(page.getByTestId("expedition-section")).toBeVisible();
  await expect(page.getByTestId("expedition-target-select")).toBeDisabled();
  await expect(page.getByTestId("start-raid-btn")).toBeDisabled();

  await page.getByTestId("start-explore-btn").click();
  await expect(page.getByTestId("expedition-status")).toContainText("Explore the coast");
  await expect(page.getByTestId("expedition-feedback")).toContainText("resolves at end of turn");

  await page.getByTestId("cancel-expedition-btn").click();
  await expect(page.getByTestId("expedition-status")).toHaveCount(0);

  await page.getByTestId("start-explore-btn").click();
  await expect(page.getByTestId("expedition-status")).toContainText("Explore the coast");
  await page.getByTestId("advance-season-btn").click();
  await expect(page.getByTestId("expedition-status")).toHaveCount(0);
  await expect(page.getByTestId("expedition-feedback")).toContainText("Clan Bjorn Hird");
  await expect(page.getByTestId("warband-status")).toHaveText("Embarked (Fjord Boat)");

  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test("M10 undo reverts a started construction and a recruitment until End Turn", async ({ page }) => {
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
  await expect(page.getByTestId("undo-btn")).toHaveAttribute("aria-disabled", "true");

  await expect(page.getByTestId("band-income-silver")).toBeAttached();
  const startTreasury = await page.getByTestId("treasury-bar").textContent();

  await openBandPanel(page, "holds");
  await page.getByTestId("open-settlement-btn").click();
  await openSettlementTab(page, "build");
  await page.getByTestId("build-FARMSTEAD").click();
  await expect(page.getByTestId("active-construction-banner")).toContainText("Farmstead");
  await page.getByTestId("close-settlement-btn").click();

  await expect(page.getByTestId("undo-btn")).not.toHaveAttribute("aria-disabled", "true");
  await page.getByTestId("undo-btn").hover();
  await expect(page.getByRole("tooltip")).toHaveText("Undo: start Farmstead");
  await expect(page.getByTestId("treasury-bar")).not.toHaveText(startTreasury!);

  await page.getByTestId("undo-btn").click();
  await expect(page.getByTestId("treasury-bar")).toHaveText(startTreasury!);
  await expect(page.getByTestId("undo-btn")).toHaveAttribute("aria-disabled", "true");
  await page.getByTestId("open-settlement-btn").click();
  await expect(page.getByTestId("active-construction-banner")).toHaveCount(0);
  await expect(page.getByTestId("build-FARMSTEAD")).toBeEnabled();

  await openSettlementTab(page, "build");
  await page.getByTestId("build-TRAINING_YARD").click();
  await page.getByTestId("close-settlement-btn").click();
  for (let turn = 0; turn < 3; turn++) {
    await page.getByTestId("advance-season-btn").click();
  }
  await expect(page.getByTestId("undo-btn")).toHaveAttribute("aria-disabled", "true");

  await page.getByTestId("open-settlement-btn").click();
  await openSettlementTab(page, "build");
  await expect(page.getByTestId("built-TRAINING_YARD")).toBeVisible();
  const beforeRecruit = await page.getByTestId("treasury-bar").textContent();
  await openSettlementTab(page, "recruit");
  await page.getByTestId("recruit-SPEARMEN").click();
  await expect(page.getByTestId("recruitment-banner-SPEARMEN")).toContainText("2 turns left");
  await page.getByTestId("close-settlement-btn").click();

  await page.getByTestId("undo-btn").hover();
  await expect(page.getByRole("tooltip")).toHaveText("Undo: recruit regiment");
  await page.getByTestId("undo-btn").click();
  await page.getByTestId("open-settlement-btn").click();
  await expect(page.getByTestId("recruitment-banner-SPEARMEN")).toHaveCount(0);
  await expect(page.getByTestId("treasury-bar")).toHaveText(beforeRecruit!);

  await openSettlementTab(page, "recruit");
  await page.getByTestId("recruit-SPEARMEN").click();
  await page.getByTestId("close-settlement-btn").click();
  await page.getByTestId("advance-season-btn").click();
  await expect(page.getByTestId("undo-btn")).toHaveAttribute("aria-disabled", "true");

  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test("M10 staged embarked warband starts a raid that resolves at end of turn", async ({ page }) => {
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
          botPersonality: "BERSERKER_RAIDER"
        }
      ]
    },
    hexMap
  );
  const target = baseState.settlements.find(
    (s) =>
      s.factionId === "clan-astrid" &&
      hexNeighbors(s.coord).some((c) => {
        const tile = hexMap.getTile(c);
        return tile !== undefined && isWaterTerrain(tile.terrain);
      })
  )!;
  const landing = hexNeighbors(target.coord).find((c) => {
    const tile = hexMap.getTile(c);
    return tile !== undefined && isWaterTerrain(tile.terrain);
  })!;
  const stagedState: GameState = {
    ...baseState,
    settlements: baseState.settlements.map((s) =>
      s.id === target.id ? { ...s, hasHarbor: true } : s
    ),
    warbands: baseState.warbands.map((w) =>
      w.id === "clan-bjorn-hird"
        ? { ...w, coord: landing, embarked: true, fleetMode: "naval_shallow" }
        : w
    )
  };
  const wasmBytes = readFileSync(path.resolve("packages/engine/wasm/raventide_sim_wasm.wasm"));
  const sim = await loadSimWasm(wasmBytes);
  const stagedPath = "test-results/m10-staged-raid.raventide";
  writeFileSync(stagedPath, encodeSaveFile(sim, stagedState, { mode: "sp" }));

  try {
    await page.goto("/?debug");
    await expect(page.getByTestId("wasm-status")).toHaveText("ready");
    await expect(page.getByTestId("webgl-status")).toHaveText("ready");

    await page.getByTestId("load-file-input").setInputFiles(stagedPath);
    await openBandPanel(page, "army");
    await page.getByTestId("warband-btn-clan-bjorn-hird").click();
    await expect(page.getByTestId("expedition-section")).toBeVisible();

    await page.getByTestId("expedition-target-select").selectOption(target.id);
    await page.getByTestId("start-raid-btn").click();
    await expect(page.getByTestId("expedition-status")).toContainText("Raid");
    await expect(page.getByTestId("expedition-feedback")).toContainText("resolves at end of turn");

    await page.getByTestId("advance-season-btn").click();
    await expect(page.getByTestId("expedition-status")).toHaveCount(0);
    await expect(page.getByTestId("expedition-feedback")).toContainText("Clan Bjorn Hird");
  } finally {
    unlinkSync(stagedPath);
  }

  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});
