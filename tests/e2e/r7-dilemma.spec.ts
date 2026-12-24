import { writeFileSync } from "node:fs";
import path from "node:path";
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { startDefaultGame } from "./helpers";
import {
  createInitialState,
  encodeSaveFile,
  HexMap,
  loadSimWasm,
  TWIN_FJORDS_MAP,
  type GameState
} from "@raventide/engine";

const SAVE_PATH = "test-results/r7-refugee.raventide";

async function stageRefugeeSave(): Promise<void> {
  const sim = await loadSimWasm(readFileSync(path.resolve("packages/engine/wasm/raventide_sim_wasm.wasm")));
  const hexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
  const base = createInitialState(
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
  const hold = base.settlements.find((s) => s.factionId === "clan-bjorn")!;
  const state: GameState = {
    ...base,
    factions: base.factions.map((f) =>
      f.id === "clan-bjorn"
        ? {
            ...f,
            pendingDilemmas: [
              {
                instanceId: "d-1-clan-bjorn-REFUGEE_BOATS",
                dilemmaId: "REFUGEE_BOATS",
                factionId: "clan-bjorn",
                settlementId: hold.id,
                createdTurn: 1
              }
            ]
          }
        : f
    )
  };
  writeFileSync(SAVE_PATH, encodeSaveFile(sim, state, { mode: "sp" }));
}

test("a new dilemma opens once, then the turn report offers Resolve now", async ({ page }) => {
  await stageRefugeeSave();
  await startDefaultGame(page);
  await page.getByTestId("load-file-input").setInputFiles(SAVE_PATH);

  await expect(page.getByTestId("dilemma-title")).toHaveText("Refugee Boats on the Fjord");
  await page.getByTestId("close-dilemma-btn").click();
  await expect(page.getByTestId("dilemma-modal")).toHaveCount(0);
  await page.waitForTimeout(1000);
  await expect(page.getByTestId("dilemma-modal")).toHaveCount(0);

  await page.getByTestId("advance-season-btn").click();
  await expect(page.getByTestId("turn-report")).toBeVisible();
  await expect(page.getByTestId("turn-report")).toContainText("Next: Resolve 'Refugee Boats on the Fjord'");
  await expect(page.getByTestId("dilemma-modal")).toHaveCount(0);

  await page.getByTestId("turn-report-resolve-dilemma").click();
  await expect(page.getByTestId("dilemma-modal")).toBeVisible();
  await expect(page.getByTestId("dilemma-title")).toHaveText("Refugee Boats on the Fjord");
});
