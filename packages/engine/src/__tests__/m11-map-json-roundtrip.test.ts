import { describe, expect, it } from "vitest";
import {
  generateProceduralMap,
  listBuiltinMaps,
  parseMapJson,
  serializeMapJson,
  type MapDefinition
} from "../index.js";

const maps: readonly (readonly [string, MapDefinition])[] = [
  ...listBuiltinMaps().map((map) => [map.id, map] as const),
  [
    "procedural",
    generateProceduralMap({ seed: 4242, size: "medium", playerCount: 4, climate: "north_sea" })
  ]
];

describe("M11 map JSON round trip", () => {
  it.each(maps)("%s serializes to the same JSON after parse", (_id, map) => {
    const json = serializeMapJson(map);
    expect(serializeMapJson(parseMapJson(json))).toBe(json);
  });
});
