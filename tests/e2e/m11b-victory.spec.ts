import { readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { defaultRenownTarget } from "@raventide/engine";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { DEFAULT_GAME_SEED } from "./helpers";
import {
  createInitialState,
  encodeSaveFile,
  HexMap,
  loadSimWasm,
  TWIN_FJORDS_MAP,
  type FactionId,
  type GameState
} from "@raventide/engine";

const HUMAN: FactionId = "clan-bjorn";
const BOT: FactionId = "clan-astrid";

function turn480State(renownByFaction: Record<FactionId, number>): GameState {
  const base = createInitialState(
    {
      seed: 79301,
      mapId: "twin-fjords",
      factions: [
        { id: HUMAN, name: "Clan Bjorn", isHuman: true },
        { id: BOT, name: "Clan Astrid", isHuman: false, botPersonality: "MERCHANT_JARL" }
      ]
    },
    HexMap.fromDefinition(TWIN_FJORDS_MAP)
  );
  return {
    ...base,
    turn: 480,
    factions: base.factions.map((f) => ({ ...f, renown: renownByFaction[f.id] ?? 0 }))
  };
}

async function loadCraftedSave(page: Page, name: string, state: GameState): Promise<string> {
  const wasmBytes = readFileSync(path.resolve("packages/engine/wasm/raventide_sim_wasm.wasm"));
  const sim = await loadSimWasm(wasmBytes);
  const stagedPath = `test-results/${name}.raventide`;
  writeFileSync(stagedPath, encodeSaveFile(sim, state, { mode: "sp" }));
  await page.goto("/?debug");
  await expect(page.getByTestId("wasm-status")).toHaveText("ready");
  await expect(page.getByTestId("webgl-status")).toHaveText("ready");
  await page.getByTestId("load-file-input").setInputFiles(stagedPath);
  await expect(page.getByTestId("turn-label")).toContainText("Turn 480");
  return stagedPath;
}

function trackErrors(page: Page): { consoleErrors: string[]; pageErrors: string[] } {
  const errors = { consoleErrors: [] as string[], pageErrors: [] as string[] };
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => errors.pageErrors.push(err.message));
  return errors;
}

test("M11b turn 480 gives the win to the highest renown clan and Keep playing dismisses the overlay", async ({
  page
}) => {
  const errors = trackErrors(page);
  const stagedPath = await loadCraftedSave(page, "m11b-turn-480-win", turn480State({ [HUMAN]: 500, [BOT]: 40 }));
  try {
    await expect(page.getByTestId("victory-overlay")).toHaveCount(0);
    await page.getByTestId("advance-season-btn").click();

    await expect(page.getByTestId("victory-overlay")).toBeVisible();
    await expect(page.getByTestId("victory-title")).toHaveText("Victory");
    await expect(page.getByTestId("victory-body")).toHaveText(
      "Your clan wins the Saga of Renown at the end of turn 480."
    );
    await expect(page.getByTestId("victory-keep-playing")).toBeFocused();

    await page.getByTestId("victory-keep-playing").click();
    await expect(page.getByTestId("victory-overlay")).toHaveCount(0);

    await page.getByTestId("advance-season-btn").click();
    await expect(page.getByTestId("turn-label")).toContainText("Turn 482");
    await expect(page.getByTestId("victory-overlay")).toHaveCount(0);
  } finally {
    unlinkSync(stagedPath);
  }

  expect(errors.pageErrors).toEqual([]);
  expect(errors.consoleErrors).toEqual([]);
});

test("M11b Escape keeps playing and the Main Menu button returns to the menu", async ({ page }) => {
  const errors = trackErrors(page);
  const stagedPath = await loadCraftedSave(page, "m11b-turn-480-escape", turn480State({ [HUMAN]: 500, [BOT]: 40 }));
  try {
    await page.getByTestId("advance-season-btn").click();
    await expect(page.getByTestId("victory-overlay")).toBeVisible();
    await expect(page.getByTestId("victory-keep-playing")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("victory-overlay")).toHaveCount(0);
  } finally {
    unlinkSync(stagedPath);
  }

  const menuPath = await loadCraftedSave(page, "m11b-turn-480-menu", turn480State({ [HUMAN]: 500, [BOT]: 40 }));
  try {
    await page.getByTestId("advance-season-btn").click();
    await expect(page.getByTestId("victory-overlay")).toBeVisible();
    page.once("dialog", (dialog) => void dialog.accept());
    await page.getByTestId("victory-main-menu").click();
    await expect(page.getByTestId("main-menu")).toBeVisible();
  } finally {
    unlinkSync(menuPath);
  }

  expect(errors.pageErrors).toEqual([]);
  expect(errors.consoleErrors).toEqual([]);
});

test("M11b a bot winning at turn 480 shows a defeat overlay that names the winner", async ({ page }) => {
  const errors = trackErrors(page);
  const stagedPath = await loadCraftedSave(page, "m11b-turn-480-defeat", turn480State({ [HUMAN]: 40, [BOT]: 500 }));
  try {
    await page.getByTestId("advance-season-btn").click();
    await expect(page.getByTestId("victory-overlay")).toBeVisible();
    await expect(page.getByTestId("victory-title")).toHaveText("Defeat");
    await expect(page.getByTestId("victory-body")).toHaveText(
      "Clan Astrid wins the Saga of Renown at the end of turn 480."
    );
  } finally {
    unlinkSync(stagedPath);
  }

  expect(errors.pageErrors).toEqual([]);
  expect(errors.consoleErrors).toEqual([]);
});

test("M11b setup toggles require a victory path and a valid renown target", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/?debug");
  await expect(page.getByTestId("wasm-status")).toHaveText("ready");
  await expect(page.getByTestId("webgl-status")).toHaveText("ready");
  await page.getByTestId("main-menu-new-game-btn").click();
  await expect(page.getByTestId("game-setup")).toBeVisible();

  await expect(page.getByTestId("setup-renown-target-input")).toHaveValue(String(defaultRenownTarget(2)));
  await page.getByTestId("setup-victory-high-king").uncheck();
  await page.getByTestId("setup-victory-faith-hegemony").uncheck();
  await page.getByTestId("setup-victory-saga-of-renown").uncheck();
  await expect(page.getByTestId("setup-error")).toHaveText("Enable at least one victory path.");
  await expect(page.getByTestId("setup-start-btn")).toBeDisabled();
  await expect(page.getByTestId("setup-renown-target-input")).toBeDisabled();

  await page.getByTestId("setup-victory-saga-of-renown").check();
  await page.getByTestId("setup-renown-target-input").fill("100");
  await expect(page.getByTestId("setup-error")).toHaveText(
    "Renown target must be a whole number from 500 to 10000."
  );
  await page.getByTestId("setup-renown-target-input").fill("1500");
  await expect(page.getByTestId("setup-error")).toHaveCount(0);

  await page.getByTestId("setup-seed-input").fill(DEFAULT_GAME_SEED);
  await page.getByTestId("setup-start-btn").click();
  await expect(page.getByTestId("top-band")).toBeVisible();

  await page.getByTestId("band-res-renown").hover();
  await expect(page.getByRole("tooltip")).toContainText("Saga of Renown is won at 1500 renown");
  await page.getByTestId("band-progress").hover();
  await expect(page.getByRole("tooltip")).toContainText("Saga of Renown: 0/1500 renown");

  expect(errors.pageErrors).toEqual([]);
  expect(errors.consoleErrors).toEqual([]);
});

test("M11b reloading a post-victory save keeps a dismissed overlay dismissed", async ({ page }) => {
  const errors = trackErrors(page);
  const victory = { factionId: HUMAN, path: "SAGA_OF_RENOWN" as const, turn: 480 };
  const won = { ...turn480State({ [HUMAN]: 500, [BOT]: 40 }), victory };
  const stagedPath = await loadCraftedSave(page, "m11b-post-victory-first", won);
  const reloadPath = "test-results/m11b-post-victory-reload.raventide";
  try {
    await expect(page.getByTestId("victory-overlay")).toBeVisible();
    await page.getByTestId("victory-keep-playing").click();
    await expect(page.getByTestId("victory-overlay")).toHaveCount(0);

    const wasmBytes = readFileSync(path.resolve("packages/engine/wasm/raventide_sim_wasm.wasm"));
    const sim = await loadSimWasm(wasmBytes);
    writeFileSync(reloadPath, encodeSaveFile(sim, { ...won, turn: 481 }, { mode: "sp" }));
    await page.getByTestId("load-file-input").setInputFiles(reloadPath);
    await expect(page.getByTestId("turn-label")).toContainText("Turn 481");
    await expect(page.getByTestId("victory-overlay")).toHaveCount(0);
  } finally {
    unlinkSync(stagedPath);
    unlinkSync(reloadPath);
  }

  expect(errors.pageErrors).toEqual([]);
  expect(errors.consoleErrors).toEqual([]);
});
