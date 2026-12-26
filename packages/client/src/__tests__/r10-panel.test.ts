import { describe, expect, it } from "vitest";
import { hexNeighbors } from "@raventide/engine";
import { describeTargetPosition } from "../ui/WarbandPanelTarget";

describe("describeTargetPosition", () => {
  it("names the hex direction of adjacent targets and falls back to coordinates", () => {
    const from = { q: 3, r: 4 };
    expect(describeTargetPosition(from, hexNeighbors(from)[0]!)).toBe("east");
    expect(describeTargetPosition(from, from)).toBe("here");
    expect(describeTargetPosition(from, { q: 9, r: 1 })).toBe("9, 1");
  });
});
