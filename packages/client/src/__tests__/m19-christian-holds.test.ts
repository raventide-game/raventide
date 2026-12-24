import { describe, expect, it } from "vitest";
import { MAP_SIZE_PRESETS, NORTHERN_EUROPE_MAP, type Village } from "@raventide/engine";
import { cloneMapDefinition } from "../ui/MapEditorModal.js";
import { SIZE_LABELS } from "../ui/modalShared.js";
import { buildVillageSummary, formatVillageFaith } from "../ui/villageView.js";

const village: Village = {
  id: "village-1_2",
  name: "Eoforwic",
  coord: { q: 1, r: 2 },
  population: 60,
  militia: 60,
  lastRaidedTurn: 0,
  faith: "CHRISTIAN",
  realm: "Northumbria"
};

describe("Christian holds in the client", () => {
  it("labels a Christian village with its realm", () => {
    expect(formatVillageFaith(village)).toBe("Christian, Northumbria");
    expect(buildVillageSummary(village, 1).faith).toBe("Christian, Northumbria");
    const { faith: _f, realm: _r, ...secular } = village;
    expect(formatVillageFaith(secular)).toBeNull();
    expect(buildVillageSummary(secular, 1).faith).toBeUndefined();
  });

  it("keeps faith and realm when the map editor copies a map", () => {
    const christian = (tiles: typeof NORTHERN_EUROPE_MAP.tiles) =>
      tiles.filter((t) => t.faith !== undefined).map((t) => [t.settlementName, t.faith, t.realm]);
    expect(christian(cloneMapDefinition(NORTHERN_EUROPE_MAP).tiles)).toEqual(christian(NORTHERN_EUROPE_MAP.tiles));
  });

  it("names the huge preset", () => {
    expect(SIZE_LABELS.huge).toBe("Huge");
    expect(Object.keys(SIZE_LABELS)).toEqual(Object.keys(MAP_SIZE_PRESETS));
  });
});
