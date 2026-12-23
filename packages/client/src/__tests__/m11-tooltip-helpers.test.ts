import { describe, expect, it } from "vitest";
import { computeTooltipShift } from "../ui/Tooltip.js";
import { formatSignedDelta } from "../ui/TopBand.js";

describe("M11 tooltip placement", () => {
  it("keeps a tooltip that fits the viewport unshifted", () => {
    expect(computeTooltipShift(100, 300, 800)).toBe(0);
  });

  it("shifts a tooltip that overflows the left edge back into view", () => {
    expect(computeTooltipShift(-20, 180, 800)).toBe(28);
  });

  it("shifts a tooltip that overflows the right edge back into view", () => {
    expect(computeTooltipShift(700, 900, 800)).toBe(-108);
  });
});

describe("M11 signed resource delta", () => {
  it("marks gains with a plus sign and the gain tone", () => {
    expect(formatSignedDelta(12)).toEqual({ text: "+12", tone: "gain" });
  });

  it("marks losses with a minus sign and the loss tone", () => {
    expect(formatSignedDelta(-3)).toEqual({ text: "\u22123", tone: "loss" });
  });

  it("shows zero without a sign and with the neutral tone", () => {
    expect(formatSignedDelta(0)).toEqual({ text: "0", tone: "neutral" });
  });
});
