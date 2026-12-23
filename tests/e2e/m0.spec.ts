import { expect, test } from "@playwright/test";
import { startDefaultGame } from "./helpers";

test("M0 shell boots with Rust/WASM parity, WebGL canvas, and deterministic turn hashes", async ({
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
  await expect(page.getByTestId("wasm-details")).toContainText("Rust/TS PRNG Parity OK");
  await expect(page.getByTestId("webgl-status")).toHaveText("ready");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 1 · Early Spring, Year 793");

  const canvas = page.locator('[data-testid="canvas-host"] canvas:not(.map-minimap)');
  await expect(canvas).toBeVisible();
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.width).toBeGreaterThan(0);
  expect(box!.height).toBeGreaterThan(0);

  const initialHash = (await page.getByTestId("state-hash").textContent())?.trim() ?? "";
  expect(initialHash).toMatch(/^[0-9a-f]{64}$/);

  await page.getByTestId("advance-season-btn").click();
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 2 · Mid Spring, Year 793");

  const nextHash = (await page.getByTestId("state-hash").textContent())?.trim() ?? "";
  expect(nextHash).toMatch(/^[0-9a-f]{64}$/);
  expect(nextHash).not.toBe(initialHash);

  await page.screenshot({ path: "test-results/m0-shell.png" });

  await page.reload();
  await expect(page.getByTestId("wasm-status")).toHaveText("ready");
  await expect(page.getByTestId("webgl-status")).toHaveText("ready");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 1 · Early Spring, Year 793");
  const reloadedHash = (await page.getByTestId("state-hash").textContent())?.trim() ?? "";
  expect(reloadedHash).toBe(initialHash);

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
