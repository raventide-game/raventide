import { readFileSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { openBandPanel, startDefaultGame } from "./helpers";
import {
  createInitialState,
  encodeSaveFile,
  HexMap,
  hexNeighbors,
  isLandPassable,
  loadSimWasm,
  TWIN_FJORDS_MAP,
  type AxialCoord,
  type GameState
} from "@raventide/engine";

const CASES = [
  { title: "commit the field battle", personality: "STEADFAST_BUILDER", forest: false, card: "Shield Wall" },
  { title: "hide an ambushing enemy's plan", personality: "CUNNING_OPPORTUNIST", forest: true, card: "Unknown" }
] as const;

for (const tc of CASES) test(`M22 attack an adjacent bot warband from the map and ${tc.title}`, async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));
  await startDefaultGame(page);
  await expect(page.getByTestId("wasm-status")).toHaveText("ready");

  const sim = await loadSimWasm(readFileSync(path.resolve("packages/engine/wasm/raventide_sim_wasm.wasm")));
  const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
  const base = createInitialState(
    {
      seed: 22022,
      mapId: "twin-fjords",
      factions: [
        { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
        { id: "clan-astrid", name: "Clan Astrid", isHuman: false, botPersonality: tc.personality }
      ]
    },
    hexMap
  );
  const occupied = (c: AxialCoord) =>
    base.settlements.some((s) => s.coord.q === c.q && s.coord.r === c.r) ||
    base.warbands.some((w) => w.coord.q === c.q && w.coord.r === c.r);
  let pair: [AxialCoord, AxialCoord] | null = null;
  for (const t of hexMap.tiles) {
    if (pair) break;
    if (!isLandPassable(t) || occupied(t)) continue;
    const n = hexNeighbors(t).find((c) => {
      const nt = hexMap.getTile(c);
      return nt !== undefined && isLandPassable(nt) && !occupied(c) && (nt.terrain === "DENSE_FOREST") === tc.forest;
    });
    if (n) pair = [{ q: t.q, r: t.r }, n];
  }
  expect(pair).not.toBeNull();
  const [atkCoord, defCoord] = pair!;
  const staged: GameState = {
    ...base,
    warbands: base.warbands.map((w) => {
      if (w.id === "clan-bjorn-hird") return { ...w, coord: atkCoord, embarked: false, remainingMp: w.maxMp };
      if (w.id === "clan-astrid-hird") return { ...w, coord: defCoord, embarked: false };
      return w;
    }).map((w) =>
      tc.forest && w.id === "clan-astrid-hird"
        ? { ...w, regiments: w.regiments.map((r) => ({ ...r, kind: "HUSKARLS" as const })) }
        : w
    )
  };
  const savePath = test.info().outputPath("m22-field-attack.raventide");
  writeFileSync(savePath, encodeSaveFile(sim, staged, { mode: "sp" }));

  try {
    await page.getByTestId("load-file-input").setInputFiles(savePath);
    await openBandPanel(page, "army");
    await page.getByTestId("warband-btn-clan-bjorn-hird").click();
    const attack = page.getByTestId("attack-warband-btn");
    await expect(attack).toHaveCount(1);
    await expect(attack).toContainText("Clan Astrid");
    await attack.click();

    await expect(page.getByTestId("battle-modal")).toBeVisible();
    await expect(page.getByTestId("live-battle-label")).toContainText("Field battle: Clan Astrid");
    await expect(page.getByTestId("enemy-doctrine-card")).toContainText(tc.card);
    if (tc.forest) await expect(page.getByText("Unknown Enemy Warband")).toBeVisible();
    await expect(page.getByTestId("battle-board")).toBeVisible();
    const enemyIds = staged.warbands.find((w) => w.id === "clan-astrid-hird")!.regiments.map((r) => r.id);
    for (const id of enemyIds) await expect(page.getByTestId(`board-unit-${id}`)).toHaveCount(tc.forest ? 0 : 1);
    if (tc.forest) {
      await expect(page.getByTestId("board-gap")).toHaveCount(0);
      await expect(page.getByTestId("board-help")).not.toContainText("Huskarls");
      await expect(page.locator(".front-line")).toHaveCount(1);
      const ownIds = staged.warbands.find((w) => w.id === "clan-bjorn-hird")!.regiments.map((r) => r.id);
      for (const [row, id] of ownIds.entries()) {
        await page.getByTestId(`order-${id}-HOLD`).click();
        await page.getByTestId(`board-unit-${id}`).click();
        await page.getByTestId(`board-cell-0-${row}`).click();
        await expect(page.getByTestId(`board-unit-${id}`)).toHaveAttribute("data-x", "0");
      }
    }
    await page.getByTestId("fight-land-battle-btn").click();
    await expect(page.getByTestId("battle-winner")).toBeVisible();
    if (tc.forest) {
      const bars = page.getByTestId("battle-casualty-bars");
      await expect(bars).toContainText("Your side");
      await expect(bars).not.toContainText("Enemy side");
      const report = page.locator(".battle-side-card", { hasText: "Defender Regiment Report" });
      await expect(report.locator(".regiment-order-row")).toHaveText("Unknown forces");
      await expect(page.getByTestId("battle-def-casualties")).toHaveCount(0);
    } else {
      await expect(page.getByTestId("battle-def-casualties")).toBeVisible();
    }
    await page.getByTestId("commit-battle-outcome-btn").click();
    await expect(page.getByTestId("battle-modal")).toHaveCount(0);
    await expect(page.getByTestId("move-feedback")).toContainText("renown (battle");
    await expect(page.locator("[data-testid='attack-warband-btn']:enabled")).toHaveCount(0);
    expect(pageErrors).toEqual([]);
  } finally {
    unlinkSync(savePath);
  }
});
