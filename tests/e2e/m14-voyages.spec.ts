import { expect, test } from "@playwright/test";
import { TWIN_FJORDS_EMBARK_TILE, openBandPanel, startDefaultGame } from "./helpers";

async function advanceOneTurn(page: import("@playwright/test").Page): Promise<string> {
  const before = await page.getByTestId("turn-label").innerText();
  await page.getByTestId("advance-season-btn").click();
  await expect(page.getByTestId("turn-label")).not.toHaveText(before);
  const report = page.getByTestId("turn-report");
  if (!(await report.isVisible())) return "";
  const text = await report.innerText();
  await page.getByTestId("dismiss-turn-report").click();
  return text;
}

test("M14 embarked warband sails on a voyage and its outcome appears in the turn report", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });

  await startDefaultGame(page);
  await page.getByTestId("dismiss-first-turn-guide").click();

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

  await page.getByTestId("voyage-destination-select").selectOption("IRISH_MONASTERIES");
  await expect(page.getByTestId("voyage-hint")).toContainText("loss risk");
  await page.getByTestId("start-voyage-btn").click();
  await expect(page.getByTestId("expedition-status")).toHaveCount(0);
  await expect(page.getByTestId("start-voyage-btn")).toHaveCount(0);

  let outcome = "";
  for (let turn = 0; turn < 8 && outcome === ""; turn++) {
    const text = await advanceOneTurn(page);
    const match = text.match(/Clan Bjorn Hird (returned with [a-z]+|was lost at sea)/);
    if (match) outcome = match[0];
  }
  expect(outcome).not.toBe("");

  expect(pageErrors).toEqual([]);
});
