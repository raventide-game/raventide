import { expect, test } from "@playwright/test";
import { openBandPanel, openSettlementTab, startDefaultGame } from "./helpers";

test("displays Total War army bar, unlocks a Lord skill, changes stance, and raises a new Lord", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));

  await startDefaultGame(page);
  await page.getByTestId("dismiss-first-turn-guide").click();

  // Select starting Hird and verify Army Bar + unit cards + Lord portrait
  await openBandPanel(page, "army");
  await page.getByTestId("warband-btn-clan-bjorn-hird").click();
  await expect(page.getByTestId("army-bar")).toBeVisible();
  await expect(page.getByTestId("army-lord-sp-badge")).toHaveText("+1");
  await expect(page.locator("[data-testid^='army-unit-card-']")).toHaveCount(3);

  // Open vertical 3-column Lord Skill Tree and unlock Route Marcher (Blue Tier 1)
  await page.getByTestId("open-lord-skills-btn").click();
  await expect(page.getByTestId("lord-skill-tree-modal")).toBeVisible();
  await expect(page.getByTestId("lord-line-BLUE")).toBeVisible();
  await expect(page.getByTestId("lord-line-RED")).toBeVisible();
  await expect(page.getByTestId("lord-line-YELLOW")).toBeVisible();
  await page.getByTestId("lord-skill-BLUE_ROUTE_MARCHER").click();
  await expect(page.getByTestId("lord-skill-points")).toContainText("0 Skill Points");
  await page.getByTestId("close-lord-tree-btn").click();

  // Switch stance to Encamp & Muster
  await page.getByTestId("stance-btn-ENCAMP").click();
  await expect(page.getByTestId("stance-btn-ENCAMP")).toHaveClass(/is-active/);

  // Open Hold Muster tab and raise a new Shield-Valkyrie Lord
  await openBandPanel(page, "holds");
  await page.getByTestId("open-settlement-btn").click();
  await openSettlementTab(page, "recruit");
  await page.getByTestId("recruit-lord-SHIELDMAIDEN_CAPTAIN").click();

  // Raising a Lord selects the new army and opens its Army Recruitment panel!
  await expect(page.getByTestId("settlement-drawer")).toBeHidden();
  await expect(page.getByTestId("army-bar")).toBeVisible();
  await expect(page.getByTestId("army-recruit-panel")).toBeVisible();
  await expect(page.getByTestId("army-lord-name")).toContainText("Lagertha");

  expect(pageErrors).toEqual([]);
});
