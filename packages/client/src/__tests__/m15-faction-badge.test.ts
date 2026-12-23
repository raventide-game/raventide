import { describe, expect, it } from "vitest";
import { factionEmblem } from "../renderer/warbandRenderer";

describe("faction emblems", () => {
  it("covers all four emblem shapes across generated faction ids", () => {
    const emblems = new Set<string>();
    for (let i = 0; i < 64; i++) emblems.add(factionEmblem(`clan-test-${i}` as never));
    expect(emblems).toEqual(new Set(["raven", "wolf", "serpent", "axe"]));
  });

  it("keeps the known clans on their fixed emblems", () => {
    expect(factionEmblem("clan-bjorn")).toBe("raven");
    expect(factionEmblem("clan-astrid")).toBe("wolf");
  });
});
