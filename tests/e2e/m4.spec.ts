import { expect, test } from "@playwright/test";

test("M4 Pre-Battle Command UI, Forest Ambush, Phase-by-Phase Replay, and Naval Combat via Rust/WASM", async ({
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

  // Open Tactical Battle Simulator modal
  await page.getByTestId("open-battle-sim-btn").click();
  await expect(page.getByTestId("battle-modal")).toBeVisible();
  await expect(page.getByTestId("prebattle-land-panel")).toBeVisible();

  // Default preset: Skirmish Archers vs Huskarls with Hit-and-Run doctrine + Skirmish order
  await expect(page.getByTestId("atk-doctrine-HIT_AND_RUN")).toHaveClass(/active/);
  await page.getByTestId("order-atk-arch-1-SKIRMISH").click();
  await page.screenshot({ path: "test-results/m4-prebattle.png" });

  // Fight Land Battle via Rust/WASM and verify Hit-and-Run victory + phase-by-phase Replay UI
  await page.getByTestId("fight-land-battle-btn").click();
  await expect(page.getByTestId("battle-replay-panel")).toBeVisible();
  await expect(page.getByTestId("battle-winner")).toContainText("Winner: ATTACKER");
  await expect(page.getByTestId("replay-tick-label")).toContainText("Tick 1 /");

  // Step through replay ticks and inspect distance band / phase updates
  await page.getByTestId("replay-next-btn").click();
  await expect(page.getByTestId("replay-tick-label")).toContainText("Tick 2 /");
  await page.screenshot({ path: "test-results/m4-replay.png" });

  await page.getByTestId("replay-prev-btn").click();
  await expect(page.getByTestId("replay-tick-label")).toContainText("Tick 1 /");

  // Refight with Forest Ambush preset and verify opening volley is skipped (starts in MELEE)
  await page.getByTestId("refight-battle-btn").click();
  await page.getByTestId("preset-forest-ambush").click();
  await expect(page.getByTestId("atk-doctrine-FOREST_AMBUSH")).toHaveClass(/active/);
  await page.getByTestId("fight-land-battle-btn").click();
  await expect(page.getByTestId("ambush-badge")).toBeVisible();
  await expect(page.getByTestId("replay-phase")).toContainText("ForestAmbush");
  await expect(page.getByTestId("replay-distance-band")).toContainText("MELEE");

  // Switch to Naval Engagement tab, select RAM tactic, fight battle and verify replay
  await page.getByTestId("battle-tab-naval").click();
  await expect(page.getByTestId("prebattle-naval-panel")).toBeVisible();
  await page.getByTestId("atk-naval-RAM").click();
  await page.getByTestId("fight-naval-battle-btn").click();
  await expect(page.getByTestId("battle-replay-panel")).toBeVisible();
  await expect(page.getByTestId("battle-winner")).toContainText("Winner: ATTACKER");
  await expect(page.getByTestId("replay-tick-label")).toContainText("Tick 1 /");

  // Close modal via Close button
  await page.getByTestId("close-battle-btn").click();
  await expect(page.getByTestId("battle-modal")).toHaveCount(0);

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
