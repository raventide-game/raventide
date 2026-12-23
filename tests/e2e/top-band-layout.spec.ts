import { expect, test, type Page } from "@playwright/test";
import { startDefaultGame } from "./helpers";

async function bandOverlaps(page: Page): Promise<string[]> {
  return page.getByTestId("top-band").evaluate((band) => {
    const items = Array.from(band.querySelectorAll<HTMLElement>("[data-testid]"))
      .filter((el) => el.getBoundingClientRect().width > 0)
      .map((el) => ({ id: el.dataset.testid ?? "", el, rect: el.getBoundingClientRect() }));
    const pairs: string[] = [];
    for (let i = 0; i < items.length; i += 1) {
      for (let j = i + 1; j < items.length; j += 1) {
        const a = items[i]!;
        const b = items[j]!;
        if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
        const width = Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.left, b.rect.left);
        const height = Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.top, b.rect.top);
        if (width > 1 && height > 1) pairs.push(`${a.id} x ${b.id}`);
      }
    }
    return pairs;
  });
}

for (const width of [1440, 1280, 1024]) {
  test(`top band children do not overlap at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await startDefaultGame(page);
    expect(await bandOverlaps(page)).toEqual([]);
    const fits = await page.getByTestId("top-band").evaluate((band) => {
      const bandRect = band.getBoundingClientRect();
      return Array.from(band.querySelectorAll<HTMLElement>("[data-testid]"))
        .filter((el) => el.getBoundingClientRect().width > 0)
        .every((el) => {
          const rect = el.getBoundingClientRect();
          return rect.left >= bandRect.left - 1 && rect.right <= bandRect.right + 1;
        });
    });
    expect(fits).toBe(true);
  });
}
