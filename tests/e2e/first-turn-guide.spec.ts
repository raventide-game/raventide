import { expect, test } from "@playwright/test";
import { startDefaultGame } from "./helpers";

test("first-turn guide shows one step, expands to three and stays dismissed after a reload", async ({ page }) => {
  await startDefaultGame(page);
  const guide = page.getByTestId("first-turn-guide");
  await expect(guide).toBeVisible();
  await expect(guide.getByRole("listitem")).toHaveCount(1);
  await page.getByTestId("first-turn-more").click();
  await expect(guide.getByRole("listitem")).toHaveCount(3);
  const goal = page.getByTestId("first-turn-goal").getByRole("button");
  await expect(goal).toHaveText("Goal: High King, Faith Hegemony, or Saga of Renown", { useInnerText: true });
  await goal.click();
  await expect(page.getByRole("tooltip").filter({ hasText: "strict majority of holds" })).toBeVisible();

  await page.getByTestId("dismiss-first-turn-guide").click();
  await expect(guide).toHaveCount(0);

  await page.reload();
  await startDefaultGame(page);
  await expect(page.getByTestId("first-turn-guide")).toHaveCount(0);
});
