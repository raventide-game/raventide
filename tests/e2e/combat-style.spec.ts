import { expect, test } from "@playwright/test";
import { openBandSettings, startDefaultGame } from "./helpers";

for (const width of [390, 280]) {
  test(`battle screen is readable and tappable at ${width}px`, async ({ page }) => {
    await startDefaultGame(page);
    await openBandSettings(page);
    await page.getByTestId("open-battle-sim-btn").click();
    await page.setViewportSize({ width, height: 800 });
    const modal = page.locator(".battle-modal-box");
    const overflow = () => modal.evaluate((el) => el.scrollWidth - el.clientWidth);
    await expect.poll(overflow).toBeLessThanOrEqual(0);

    await page.getByTestId("board-help").locator("summary").click();
    await expect(page.getByTestId("board-help")).toContainText("Norse Archers");
    await expect(page.getByTestId("board-gap")).toContainText("cells apart");

    const unit = page.getByTestId("board-unit-atk-arch-1");
    await expect(unit).toHaveAccessibleName(/Yours: Norse Archers \(60/);
    const fitted = (await unit.boundingBox())!.width;
    await page.getByTestId("board-zoom-btn").click();
    expect((await unit.boundingBox())!.width).toBeGreaterThan(Math.max(fitted, 19));
    const inside = await unit.evaluate((el) => {
      const cell = el.getBoundingClientRect();
      const token = el.querySelector(".unit-token")!.getBoundingClientRect();
      return token.left >= cell.left - 0.5 && token.right <= cell.right + 0.5 &&
        token.top >= cell.top - 0.5 && token.bottom <= cell.bottom + 0.5;
    });
    expect(inside).toBe(true);
    const enemy = page.getByTestId("board-unit-def-husk-1");
    await enemy.focus();
    await expect(enemy).toBeFocused();
    await expect(enemy).toHaveAccessibleName(/Enemy: .*strength/);
    await page.setViewportSize({ width: 900, height: 500 });
    await expect(page.getByTestId("battle-board")).not.toHaveCSS("width", "576px");
    await page.setViewportSize({ width, height: 800 });
    await unit.click();
    await page.getByTestId("board-cell-1-1").click();
    await expect(unit).toHaveAttribute("data-x", "1");
    await expect.poll(overflow).toBeLessThanOrEqual(0);

    await page.getByTestId("fight-land-battle-btn").click();
    await expect(page.getByTestId("battle-headline")).toHaveText("Victory!");
    await expect(page.getByTestId("battle-casualty-bars")).toContainText("%");
    await expect.poll(overflow).toBeLessThanOrEqual(0);
  });
}
