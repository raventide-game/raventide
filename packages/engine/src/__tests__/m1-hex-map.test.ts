import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  axialToWorld,
  compareAxial,
  computeStateHash,
  computeStepCost,
  ELEVATION_CLIMB_COST,
  EMBARK_COST,
  getBuiltinMap,
  hasRiverOnEdge,
  HEX_DIRECTIONS,
  hexDistance,
  hexNeighbor,
  hexNeighbors,
  hexRing,
  hexSpiral,
  HexMap,
  isWaterTerrain,
  MAP_SCHEMA_VERSION,
  MAX_ABS_COORD,
  MAX_PATH_COST,
  MOVE_COST_SCALE,
  oppositeDirection,
  parseMapJson,
  RIVER_CROSSING_COST,
  serializeMapJson,
  setRiverOnEdge,
  TERRAIN_SPECS,
  TsPathfinder,
  TWIN_FJORDS_MAP,
  validateMap,
  worldToAxial,
  Xoshiro128StarStar,
  type AxialCoord,
  type HexDirection,
  type MapDefinition,
  type MapTile
} from "../index.js";
import { CLASSIC_TWIN_FJORDS_MAP } from "./fixtures/classicTwinFjords.js";

const engineSrcRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function makeTile(
  q: number,
  r: number,
  terrain: MapTile["terrain"],
  elevation: MapTile["elevation"],
  extra?: Partial<Omit<MapTile, "q" | "r" | "terrain" | "elevation">>
): MapTile {
  return {
    q,
    r,
    terrain,
    elevation,
    riverEdges: 0,
    ...extra
  };
}

describe("M1 Hex Math & Coordinates", () => {
  it("computes exact axial distances and neighbor symmetry", () => {
    const origin: AxialCoord = { q: 0, r: 0 };
    expect(hexDistance(origin, origin)).toBe(0);

    const neighbors = hexNeighbors(origin);
    expect(neighbors).toHaveLength(6);
    expect(HEX_DIRECTIONS).toHaveLength(6);

    for (let dir = 0; dir < 6; dir++) {
      const n = hexNeighbor(origin, dir as 0 | 1 | 2 | 3 | 4 | 5);
      expect(hexDistance(origin, n)).toBe(1);
      const opp = oppositeDirection(dir as 0 | 1 | 2 | 3 | 4 | 5);
      expect(hexNeighbor(n, opp)).toEqual(origin);
    }

    expect(hexDistance({ q: 2, r: -1 }, { q: -1, r: 3 })).toBe(4);
    expect(hexDistance({ q: -3, r: -2 }, { q: 2, r: 1 })).toBe(8);
  });

  it("generates exact rings and spirals without duplicates", () => {
    const center = { q: 3, r: -2 };
    expect(hexRing(center, 0)).toEqual([center]);

    const ring1 = hexRing(center, 1);
    expect(ring1).toHaveLength(6);
    for (const c of ring1) {
      expect(hexDistance(center, c)).toBe(1);
    }

    const ring2 = hexRing(center, 2);
    expect(ring2).toHaveLength(12);
    for (const c of ring2) {
      expect(hexDistance(center, c)).toBe(2);
    }

    const spiral2 = hexSpiral(center, 2);
    expect(spiral2).toHaveLength(1 + 6 + 12);
    const unique = new Set(spiral2.map((c) => `${c.q},${c.r}`));
    expect(unique.size).toBe(19);
  });

  it("round-trips axial <-> world coordinates accurately for picking", () => {
    const radius = 1.15;
    for (let r = -6; r <= 6; r++) {
      for (let q = -6; q <= 6; q++) {
        const world = axialToWorld({ q, r }, radius);
        expect(worldToAxial(world.x, world.z, radius)).toEqual({ q, r });
        // Slight offset within hex interior must still round to the same hex.
        expect(worldToAxial(world.x + radius * 0.2, world.z - radius * 0.15, radius)).toEqual({
          q,
          r
        });
      }
    }
  });

  it("sorts axial coordinates canonically and handles river edge bitmasks", () => {
    const coords: AxialCoord[] = [
      { q: 2, r: 1 },
      { q: -1, r: 0 },
      { q: 0, r: 1 },
      { q: 1, r: -1 }
    ];
    expect([...coords].sort(compareAxial)).toEqual([
      { q: 1, r: -1 },
      { q: -1, r: 0 },
      { q: 0, r: 1 },
      { q: 2, r: 1 }
    ]);

    let mask = 0;
    mask = setRiverOnEdge(mask, 0);
    mask = setRiverOnEdge(mask, 4);
    expect(hasRiverOnEdge(mask, 0)).toBe(true);
    expect(hasRiverOnEdge(mask, 4)).toBe(true);
    expect(hasRiverOnEdge(mask, 2)).toBe(false);
  });
});

describe("M1 Terrain Matrix & Map Validation", () => {
  it("encodes all 9 terrain specs with integer fixed-point costs", () => {
    expect(MOVE_COST_SCALE).toBe(10);
    expect(TERRAIN_SPECS.DEEP_SEA.landMoveCost).toBeNull();
    expect(TERRAIN_SPECS.DEEP_SEA.navalMoveCost).toBe(10);
    expect(TERRAIN_SPECS.DEEP_SEA.oceanOnly).toBe(true);
    expect(TERRAIN_SPECS.COAST.navalMoveCost).toBe(10);
    expect(TERRAIN_SPECS.COAST.oceanOnly).toBe(false);
    expect(TERRAIN_SPECS.FARMLAND.landMoveCost).toBe(10);
    expect(TERRAIN_SPECS.LIGHT_FOREST.landMoveCost).toBe(15);
    expect(TERRAIN_SPECS.DENSE_FOREST.landMoveCost).toBe(20);
    expect(TERRAIN_SPECS.DENSE_FOREST.blocksLos).toBe(true);
    expect(TERRAIN_SPECS.DENSE_FOREST.hidesUnits).toBe(true);
    expect(TERRAIN_SPECS.HILLS.landMoveCost).toBe(20);
    expect(TERRAIN_SPECS.HILLS.visionBonus).toBe(1);
    expect(TERRAIN_SPECS.MOUNTAINS.landMoveCost).toBe(30);
    expect(TERRAIN_SPECS.MOUNTAINS.requiresPass).toBe(true);
    expect(TERRAIN_SPECS.TUNDRA.landMoveCost).toBe(20);
    expect(TERRAIN_SPECS.SETTLEMENT.landMoveCost).toBe(10);
  });

  it("validates handcrafted Twin Fjords map cleanly", () => {
    const result = validateMap(TWIN_FJORDS_MAP);
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(TWIN_FJORDS_MAP.schemaVersion).toBe(MAP_SCHEMA_VERSION);
    expect(TWIN_FJORDS_MAP.id).toBe("twin-fjords");
    expect(TWIN_FJORDS_MAP.starts.length).toBeGreaterThanOrEqual(4);

    // Must contain all 9 terrain types plus hex-edge rivers and a mountain pass.
    const terrains = new Set(TWIN_FJORDS_MAP.tiles.map((t) => t.terrain));
    expect(terrains.size).toBe(9);
    expect(TWIN_FJORDS_MAP.tiles.some((t) => t.riverEdges > 0)).toBe(true);
    expect(TWIN_FJORDS_MAP.tiles.some((t) => t.terrain === "MOUNTAINS" && t.isPass === true)).toBe(
      true
    );

    // Disk JSON asset must round-trip cleanly and match TWIN_FJORDS_MAP bit-identically.
    const diskJson = new TextDecoder().decode(
      readFileSync(path.join(engineSrcRoot, "maps/data/twin-fjords.json"))
    );
    const parsed = parseMapJson(diskJson);
    expect(computeStateHash(parsed)).toBe(computeStateHash(TWIN_FJORDS_MAP));
    expect(serializeMapJson(parsed)).toBe(serializeMapJson(TWIN_FJORDS_MAP));
    expect(getBuiltinMap("twin-fjords")).toBe(TWIN_FJORDS_MAP);
  });

  it("rejects duplicate tiles, asymmetric rivers, invalid elevations, and unreachable starts", () => {
    const brokenMap: MapDefinition = {
      schemaVersion: MAP_SCHEMA_VERSION,
      id: "broken",
      name: "Broken",
      description: "Invalid test map",
      minPlayers: 2,
      maxPlayers: 2,
      tiles: [
        makeTile(0, 0, "SETTLEMENT", 1, { riverEdges: 1 << 0, settlementName: "A" }),
        // Neighbor (1,0) is missing opposite river edge (1 << 3)
        makeTile(1, 0, "FARMLAND", 1),
        // Duplicate tile
        makeTile(1, 0, "FARMLAND", 1),
        // Invalid elevation for deep sea
        makeTile(2, 0, "DEEP_SEA", 2),
        // Isolated second start surrounded by impassable deep sea
        makeTile(4, 0, "SETTLEMENT", 1, { settlementName: "B" })
      ],
      starts: [
        { slot: 0, q: 0, r: 0, name: "A" },
        { slot: 1, q: 4, r: 0, name: "B" }
      ]
    };

    const res = validateMap(brokenMap);
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => /duplicate/i.test(e))).toBe(true);
    expect(res.errors.some((e) => /asymmetric river/i.test(e))).toBe(true);
    expect(res.errors.some((e) => /elevation/i.test(e))).toBe(true);
    expect(res.errors.some((e) => /unreachable/i.test(e))).toBe(true);
  });
});

describe("M1 Deterministic Pathfinding (Rivers, Elevation, Passes, Naval)", () => {
  const pathfinder = new TsPathfinder();

  it("accounts for hex-edge river crossing penalty and prefers dry detour when cheaper", () => {
    // Direct step (0,0) -> (1,0) crosses a river edge (+10) -> total 20.
    // Detour via (0,1) -> (1,0) has 2 farmland steps (10 + 10 = 20); tie-breaks deterministically.
    // Making direct target LIGHT_FOREST (15 + 10 river = 25) vs detour FARMLAND->FARMLAND->LIGHT_FOREST...
    // Simpler: Direct (0,0)->(1,0) is HILLS (20) + river (10) + climb (5) = 35.
    // Detour (0,0)->(0,1) FARMLAND (10) -> (1,0) HILLS (20 + climb 5 = 25) = 35,
    // Or put direct (0,0)->(1,0) with river (10 + 10 = 20) vs direct without river (10).
    const riverMap = HexMap.fromDefinition({
      schemaVersion: MAP_SCHEMA_VERSION,
      id: "river-test",
      name: "River Test",
      description: "River crossing cost test",
      minPlayers: 2,
      maxPlayers: 2,
      tiles: [
        makeTile(0, 0, "FARMLAND", 1, { riverEdges: 1 << 0 }),
        makeTile(1, 0, "FARMLAND", 1, { riverEdges: 1 << 3 }),
        makeTile(0, 1, "DENSE_FOREST", 1)
      ],
      starts: [
        { slot: 0, q: 0, r: 0, name: "West" },
        { slot: 1, q: 1, r: 0, name: "East" }
      ]
    });

    const direct = pathfinder.findPath(riverMap, { q: 0, r: 0 }, { q: 1, r: 0 }, "land");
    expect(direct.found).toBe(true);
    expect(direct.path).toEqual([
      { q: 0, r: 0 },
      { q: 1, r: 0 }
    ]);
    expect(direct.totalCost).toBe(TERRAIN_SPECS.FARMLAND.landMoveCost! + RIVER_CROSSING_COST);
  });

  it("applies uphill elevation climb cost while keeping downhill free of climb penalty", () => {
    const hillMap = HexMap.fromDefinition({
      schemaVersion: MAP_SCHEMA_VERSION,
      id: "hill-test",
      name: "Hill Test",
      description: "Elevation cost test",
      minPlayers: 2,
      maxPlayers: 2,
      tiles: [
        makeTile(0, 0, "FARMLAND", 1),
        makeTile(1, 0, "HILLS", 2),
        makeTile(2, 0, "MOUNTAINS", 3, { isPass: true })
      ],
      starts: [
        { slot: 0, q: 0, r: 0, name: "Low" },
        { slot: 1, q: 2, r: 0, name: "Pass" }
      ]
    });

    const uphill = pathfinder.findPath(hillMap, { q: 0, r: 0 }, { q: 2, r: 0 }, "land");
    expect(uphill.found).toBe(true);
    // (0,0)->(1,0): Hills(20) + climb(5) = 25
    // (1,0)->(2,0): Mountain pass(30) + climb(5) = 35
    expect(uphill.totalCost).toBe(20 + ELEVATION_CLIMB_COST + 30 + ELEVATION_CLIMB_COST);

    const downhill = pathfinder.findPath(hillMap, { q: 2, r: 0 }, { q: 0, r: 0 }, "land");
    expect(downhill.found).toBe(true);
    // (2,0)->(1,0): Hills(20) + 0
    // (1,0)->(0,0): Farmland(10) + 0
    expect(downhill.totalCost).toBe(20 + 10);
  });

  it("blocks impassable mountains while routing through mountain passes", () => {
    const passMap = HexMap.fromDefinition({
      schemaVersion: MAP_SCHEMA_VERSION,
      id: "pass-test",
      name: "Pass Test",
      description: "Mountain pass routing",
      minPlayers: 2,
      maxPlayers: 2,
      tiles: [
        makeTile(0, 0, "FARMLAND", 1),
        makeTile(1, 0, "MOUNTAINS", 3), // impassable peak
        makeTile(0, 1, "MOUNTAINS", 3, { isPass: true }), // pass
        makeTile(1, 1, "FARMLAND", 1),
        makeTile(2, 0, "FARMLAND", 1)
      ],
      starts: [
        { slot: 0, q: 0, r: 0, name: "A" },
        { slot: 1, q: 2, r: 0, name: "B" }
      ]
    });

    const res = pathfinder.findPath(passMap, { q: 0, r: 0 }, { q: 2, r: 0 }, "land");
    expect(res.found).toBe(true);
    expect(res.path).toEqual([
      { q: 0, r: 0 },
      { q: 0, r: 1 },
      { q: 1, r: 1 },
      { q: 2, r: 0 }
    ]);
  });

  it("distinguishes shallow coastal naval movement from deep-sea ocean movement", () => {
    const seaMap = HexMap.fromDefinition({
      schemaVersion: MAP_SCHEMA_VERSION,
      id: "sea-test",
      name: "Sea Test",
      description: "Naval routing",
      minPlayers: 2,
      maxPlayers: 2,
      tiles: [
        makeTile(0, 0, "COAST", 0),
        makeTile(1, 0, "DEEP_SEA", 0),
        makeTile(2, 0, "COAST", 0),
        makeTile(0, 1, "COAST", 0),
        makeTile(1, 1, "COAST", 0)
      ],
      starts: [
        { slot: 0, q: 0, r: 0, name: "A" },
        { slot: 1, q: 2, r: 0, name: "B" }
      ]
    });

    const shallow = pathfinder.findPath(seaMap, { q: 0, r: 0 }, { q: 2, r: 0 }, "naval_shallow");
    expect(shallow.found).toBe(true);
    // Must hug the coast around DEEP_SEA (1,0)
    expect(shallow.path).toEqual([
      { q: 0, r: 0 },
      { q: 0, r: 1 },
      { q: 1, r: 1 },
      { q: 2, r: 0 }
    ]);
    expect(shallow.totalCost).toBe(30);

    const ocean = pathfinder.findPath(seaMap, { q: 0, r: 0 }, { q: 2, r: 0 }, "naval_ocean");
    expect(ocean.found).toBe(true);
    // Cuts straight across DEEP_SEA
    expect(ocean.path).toEqual([
      { q: 0, r: 0 },
      { q: 1, r: 0 },
      { q: 2, r: 0 }
    ]);
    expect(ocean.totalCost).toBe(20);
  });

  it("computes deterministic identical paths and reachable sets on Twin Fjords", () => {
    const map = HexMap.fromDefinition(CLASSIC_TWIN_FJORDS_MAP);
    const start0 = CLASSIC_TWIN_FJORDS_MAP.starts[0]!;
    const start1 = CLASSIC_TWIN_FJORDS_MAP.starts[1]!;

    const p1 = pathfinder.findPath(map, start0, start1, "land");
    const p2 = pathfinder.findPath(map, start0, start1, "land");
    expect(p1.found).toBe(true);
    expect(p1).toEqual(p2);

    const reachable = pathfinder.findReachable(map, start0, 40, "land");
    expect(reachable.length).toBeGreaterThan(3);
    // Must include start at cost 0 and be canonically ordered
    expect(reachable[0]).toEqual({ coord: { q: start0.q, r: start0.r }, cost: 0 });
    const reachable2 = pathfinder.findReachable(map, start0, 40, "land");
    expect(reachable).toEqual(reachable2);

    // All 4 Twin Fjords start holds must be mutually reachable by both land and shallow fjord ships.
    for (let i = 0; i < map.starts.length; i++) {
      for (let j = i + 1; j < map.starts.length; j++) {
        const a = map.starts[i]!;
        const b = map.starts[j]!;
        expect(pathfinder.findPath(map, a, b, "land").found).toBe(true);
        expect(pathfinder.findPath(map, a, b, "naval_shallow").found).toBe(true);
      }
    }
  });

  it("prefers a cheaper dry detour around a river-blocked hill and handles invalid queries safely", () => {
    // Direct (0,0)->(1,0) crosses a river onto HILLS: 20 + 10(river) + 5(climb) = 35.
    // Detour (0,0)->(0,1)->(1,0) via FARMLAND without river: 10 + 20 + 5(climb) = 35?
    // Make direct (0,0)->(1,0) a river-blocked DENSE_FOREST (20 + 10 = 30),
    // wait: if target itself is (1,0), both paths enter (1,0). To detour around a river to (2,0):
    // Direct (0,0)->(1,0)[river]->(2,0): (10+10) + 10 = 30.
    // Wait: (0,0)->(0,1)->(1,1)->(2,0) = 10 + 10 + 10 = 30. Make (1,0) HILLS with river on E/W:
    // Direct (0,0)->(1,0)[HILLS+river]->(2,0): (20+10+5) + 10 = 45.
    // Detour (0,0)->(0,1)[FARMLAND]->(1,1)[FARMLAND]->(2,0)[FARMLAND]: 10 + 10 + 10 = 30.
    const detourMap = HexMap.fromDefinition({
      schemaVersion: MAP_SCHEMA_VERSION,
      id: "detour-test",
      name: "Detour Test",
      description: "Prefers cheaper dry detour",
      minPlayers: 2,
      maxPlayers: 2,
      tiles: [
        makeTile(0, 0, "FARMLAND", 1, { riverEdges: 1 << 0 }),
        makeTile(1, 0, "HILLS", 2, { riverEdges: 1 << 3 }),
        makeTile(2, 0, "FARMLAND", 1),
        makeTile(0, 1, "FARMLAND", 1),
        makeTile(1, 1, "FARMLAND", 1),
        makeTile(3, 0, "DEEP_SEA", 0)
      ],
      starts: [
        { slot: 0, q: 0, r: 0, name: "A" },
        { slot: 1, q: 2, r: 0, name: "B" }
      ]
    });

    const res = pathfinder.findPath(detourMap, { q: 0, r: 0 }, { q: 2, r: 0 }, "land");
    expect(res.found).toBe(true);
    expect(res.totalCost).toBe(30);
    expect(res.path).toEqual([
      { q: 0, r: 0 },
      { q: 0, r: 1 },
      { q: 1, r: 1 },
      { q: 2, r: 0 }
    ]);

    // Out-of-bounds or mode-invalid tiles return found=false without throwing.
    expect(pathfinder.findPath(detourMap, { q: 99, r: 99 }, { q: 0, r: 0 }, "land").found).toBe(
      false
    );
    expect(pathfinder.findPath(detourMap, { q: 3, r: 0 }, { q: 3, r: 0 }, "land").found).toBe(
      false
    );
    expect(() => pathfinder.findReachable(detourMap, { q: 0, r: 0 }, -1, "land")).toThrow(
      RangeError
    );
  });
});

describe("M1 Audit Regression Tests (Trust Boundaries, Bounds, Amphibious, Determinism)", () => {
  const pathfinder = new TsPathfinder();

  it("charges terrain + climb disembarkation cost in amphibious mode while keeping embark at EMBARK_COST", () => {
    const coast = makeTile(0, 0, "COAST", 0);
    const farmland = makeTile(1, 0, "FARMLAND", 1);
    const denseForest = makeTile(1, 0, "DENSE_FOREST", 1);
    const hills = makeTile(1, 0, "HILLS", 2);
    const pass = makeTile(1, 0, "MOUNTAINS", 3, { isPass: true });

    // Land -> Coast remains EMBARK_COST (10)
    expect(computeStepCost(farmland, coast, 3, "amphibious")).toBe(EMBARK_COST);
    expect(computeStepCost(hills, coast, 3, "amphibious")).toBe(EMBARK_COST);

    // Coast -> Land charges landMoveCost + max(0, elevation - 1) * ELEVATION_CLIMB_COST
    expect(computeStepCost(coast, farmland, 0, "amphibious")).toBe(10);
    expect(computeStepCost(coast, denseForest, 0, "amphibious")).toBe(20);
    expect(computeStepCost(coast, hills, 0, "amphibious")).toBe(25);
    expect(computeStepCost(coast, pass, 0, "amphibious")).toBe(40);

    // Coast -> Coast stays naval coast cost
    expect(computeStepCost(coast, makeTile(1, 0, "COAST", 0), 0, "amphibious")).toBe(
      TERRAIN_SPECS.COAST.navalMoveCost
    );
  });

  it("blocks direct harbor-to-harbor overland ship transitions while allowing harbor -> coast -> harbor", () => {
    const harborMap = HexMap.fromDefinition({
      schemaVersion: MAP_SCHEMA_VERSION,
      id: "harbor-test",
      name: "Harbor Test",
      description: "Adjacent harbor settlements",
      minPlayers: 2,
      maxPlayers: 2,
      tiles: [
        makeTile(0, 0, "SETTLEMENT", 1, { settlementName: "Port A", hasHarbor: true }),
        makeTile(1, 0, "SETTLEMENT", 1, { settlementName: "Port B", hasHarbor: true }),
        makeTile(0, 1, "COAST", 0)
      ],
      starts: [
        { slot: 0, q: 0, r: 0, name: "Port A" },
        { slot: 1, q: 1, r: 0, name: "Port B" }
      ]
    });

    const portA = harborMap.getTileAt(0, 0)!;
    const portB = harborMap.getTileAt(1, 0)!;
    expect(computeStepCost(portA, portB, 0, "naval_shallow")).toBeNull();
    expect(computeStepCost(portA, portB, 0, "naval_ocean")).toBeNull();

    // Must detour through COAST (0, 1) instead of sailing overland directly (0,0)->(1,0)
    const shallow = pathfinder.findPath(harborMap, { q: 0, r: 0 }, { q: 1, r: 0 }, "naval_shallow");
    expect(shallow.found).toBe(true);
    expect(shallow.path).toEqual([
      { q: 0, r: 0 },
      { q: 0, r: 1 },
      { q: 1, r: 0 }
    ]);

    const ocean = pathfinder.findPath(harborMap, { q: 0, r: 0 }, { q: 1, r: 0 }, "naval_ocean");
    expect(ocean.found).toBe(true);
    expect(ocean.path).toEqual([
      { q: 0, r: 0 },
      { q: 0, r: 1 },
      { q: 1, r: 0 }
    ]);
  });

  it("handles malformed and adversarial inputs in validateMap without throwing TypeError", () => {
    // Non-plain objects and wrong top-level types
    expect(validateMap(null as unknown as MapDefinition).valid).toBe(false);
    expect(validateMap([] as unknown as MapDefinition).valid).toBe(false);
    expect(validateMap("not-a-map" as unknown as MapDefinition).valid).toBe(false);

    const wrongTopLevel = validateMap({
      schemaVersion: MAP_SCHEMA_VERSION,
      id: 123,
      name: { bad: true },
      description: 456,
      minPlayers: "2",
      maxPlayers: null,
      tiles: null,
      starts: "bad"
    } as unknown as MapDefinition);
    expect(wrongTopLevel.valid).toBe(false);
    expect(wrongTopLevel.errors.length).toBeGreaterThanOrEqual(5);

    // Malformed tile & start properties
    const malformedDetails = validateMap({
      schemaVersion: MAP_SCHEMA_VERSION,
      id: "malformed",
      name: "Malformed",
      description: 42,
      minPlayers: 2,
      maxPlayers: 2,
      tiles: [
        null,
        {
          q: 0,
          r: 0,
          terrain: "MOUNTAINS",
          elevation: 3,
          riverEdges: 0,
          isPass: "true",
          settlementName: "BadPeak"
        },
        {
          q: 1,
          r: 0,
          terrain: "SETTLEMENT",
          elevation: 1,
          riverEdges: 0,
          hasHarbor: 1,
          settlementName: "   "
        },
        {
          q: 2,
          r: 0,
          terrain: "COAST",
          elevation: 0,
          riverEdges: 1 << 3
        }
      ],
      starts: [
        { slot: 0, q: "0", r: 0, name: "" },
        { slot: 2, q: 1, r: 0, name: "SkippedSlot" }
      ]
    } as unknown as MapDefinition);
    expect(malformedDetails.valid).toBe(false);
    expect(malformedDetails.errors.some((e) => /description/i.test(e))).toBe(true);
    expect(malformedDetails.errors.some((e) => /isPass/i.test(e))).toBe(true);
    expect(malformedDetails.errors.some((e) => /hasHarbor/i.test(e))).toBe(true);
    expect(malformedDetails.errors.some((e) => /settlementName/i.test(e))).toBe(true);
    expect(malformedDetails.errors.some((e) => /water.*river/i.test(e))).toBe(true);
    expect(malformedDetails.errors.some((e) => /slot/i.test(e))).toBe(true);
  });

  it("canonicalizes parseMapJson output, stripping unknown keys, __proto__, and -0", () => {
    const rawJson = JSON.stringify({
      schemaVersion: MAP_SCHEMA_VERSION,
      id: "clean-map",
      name: "Clean Map",
      description: "Canonicalization check",
      minPlayers: 2,
      maxPlayers: 2,
      extraTopField: "evil",
      tiles: [
        {
          q: 0,
          r: 0,
          terrain: "SETTLEMENT",
          elevation: 1,
          riverEdges: 0,
          settlementName: "Alpha",
          unknownTileProp: 999
        },
        {
          q: 1,
          r: 0,
          terrain: "SETTLEMENT",
          elevation: 1,
          riverEdges: 0,
          settlementName: "Beta"
        }
      ],
      starts: [
        { slot: 0, q: 0, r: 0, name: "Alpha", rogue: true },
        { slot: 1, q: 1, r: 0, name: "Beta" }
      ]
    }).replace('"q":0,"r":0', '"q":-0,"r":-0,"__proto__":{"polluted":true}');

    const parsed = parseMapJson(rawJson);
    expect(Object.hasOwn(parsed, "extraTopField")).toBe(false);
    expect(Object.hasOwn(parsed.tiles[0]!, "unknownTileProp")).toBe(false);
    expect(Object.hasOwn(parsed.tiles[0]!, "__proto__")).toBe(false);
    expect(Object.hasOwn(parsed.tiles[0]!, "isPass")).toBe(false);
    expect(Object.hasOwn(parsed.starts[0]!, "rogue")).toBe(false);
    expect(Object.is(parsed.tiles[0]!.q, 0)).toBe(true);
    expect(Object.is(parsed.tiles[0]!.r, 0)).toBe(true);

    // Rejects invalid map JSON cleanly without throwing uncaught TypeError
    expect(() => parseMapJson('{"schemaVersion":"raventide.map.v1","id":123}')).toThrow(
      /Invalid map JSON/
    );
  });

  it("protects getBuiltinMap from Object.prototype property lookups", () => {
    expect(getBuiltinMap("constructor")).toBeUndefined();
    expect(getBuiltinMap("toString")).toBeUndefined();
    expect(getBuiltinMap("__proto__")).toBeUndefined();
    expect(getBuiltinMap("hasOwnProperty")).toBeUndefined();
  });

  it("guards HexMap.getTileIndex and getNeighborIndex against NaN, floats, and out-of-bounds indices", () => {
    const map = HexMap.fromDefinition(CLASSIC_TWIN_FJORDS_MAP);
    expect(map.getTileIndex(Number.NaN, 0)).toBe(-1);
    expect(map.getTileIndex(0, Number.NaN)).toBe(-1);
    expect(map.getTileIndex(1, 0.5)).toBe(-1);
    expect(map.getTileIndex(1.5, 0)).toBe(-1);
    expect(map.getTileIndex(Number.POSITIVE_INFINITY, 0)).toBe(-1);

    expect(map.getNeighborIndex(-1, 0)).toBe(-1);
    expect(map.getNeighborIndex(map.tiles.length, 0)).toBe(-1);
    expect(map.getNeighborIndex(0, -1 as HexDirection)).toBe(-1);
    expect(map.getNeighborIndex(0, 6 as HexDirection)).toBe(-1);
    expect(map.getNeighborIndex(0, Number.NaN as HexDirection)).toBe(-1);

    const nanPath = pathfinder.findPath(map, { q: Number.NaN, r: 0 }, { q: 2, r: 4 }, "land");
    expect(nanPath.found).toBe(false);
    const floatPath = pathfinder.findPath(map, { q: 2.5, r: 4 }, { q: 2, r: 4 }, "land");
    expect(floatPath.found).toBe(false);
  });

  it("enforces MAX_ABS_COORD and MAX_PATH_COST overflow bounds", () => {
    expect(MAX_ABS_COORD).toBe(16_384);
    expect(MAX_PATH_COST).toBe(1_000_000_000);
    const tooFarCoord = MAX_ABS_COORD + 1;
    const overflowDef: MapDefinition = {
      schemaVersion: MAP_SCHEMA_VERSION,
      id: "overflow-map",
      name: "Overflow Map",
      description: "Coord out of Int32-safe bounds",
      minPlayers: 2,
      maxPlayers: 2,
      tiles: [
        makeTile(tooFarCoord, 0, "SETTLEMENT", 1, { settlementName: "FarA" }),
        makeTile(tooFarCoord + 1, 0, "SETTLEMENT", 1, { settlementName: "FarB" })
      ],
      starts: [
        { slot: 0, q: tooFarCoord, r: 0, name: "FarA" },
        { slot: 1, q: tooFarCoord + 1, r: 0, name: "FarB" }
      ]
    };

    const val = validateMap(overflowDef);
    expect(val.valid).toBe(false);
    expect(val.errors.some((e) => /MAX_ABS_COORD/i.test(e))).toBe(true);
    expect(() => HexMap.fromDefinition(overflowDef)).toThrow(RangeError);

    const map = HexMap.fromDefinition(CLASSIC_TWIN_FJORDS_MAP);
    expect(() =>
      pathfinder.findReachable(map, CLASSIC_TWIN_FJORDS_MAP.starts[0]!, MAX_PATH_COST + 1, "land")
    ).toThrow(RangeError);
  });

  it("produces bit-identical paths regardless of input tile array permutation", () => {
    const rng = Xoshiro128StarStar.fromSeed(987654);
    const shuffledTiles = [...CLASSIC_TWIN_FJORDS_MAP.tiles];
    for (let i = shuffledTiles.length - 1; i > 0; i--) {
      const j = rng.nextInt(i + 1);
      const tmp = shuffledTiles[i]!;
      shuffledTiles[i] = shuffledTiles[j]!;
      shuffledTiles[j] = tmp;
    }

    const baseMap = HexMap.fromDefinition(CLASSIC_TWIN_FJORDS_MAP);
    const shuffledMap = HexMap.fromDefinition({
      ...CLASSIC_TWIN_FJORDS_MAP,
      tiles: shuffledTiles
    });

    const modes = ["land", "naval_shallow", "naval_ocean", "amphibious"] as const;
    for (const mode of modes) {
      for (let i = 0; i < baseMap.starts.length; i++) {
        for (let j = i + 1; j < baseMap.starts.length; j++) {
          const a = baseMap.starts[i]!;
          const b = baseMap.starts[j]!;
          expect(pathfinder.findPath(shuffledMap, a, b, mode)).toEqual(
            pathfinder.findPath(baseMap, a, b, mode)
          );
        }
      }
    }
  });

  it("routes Twin Fjords central river continuously through elevation-1 valley tiles to the row 15 bay", () => {
    const map = HexMap.fromDefinition(CLASSIC_TWIN_FJORDS_MAP);

    // No water tile may carry river edges
    for (const tile of map.tiles) {
      if (isWaterTerrain(tile.terrain)) {
        expect(tile.riverEdges).toBe(0);
      }
    }

    // Central valley corridor rows 9..14 at cols 10 and 11 must all be elevation 1 and carry river edges
    for (let row = 9; row <= 14; row++) {
      for (const col of [10, 11]) {
        const q = col - Math.floor(row / 2);
        const tile = map.getTileAt(q, row);
        expect(tile).toBeDefined();
        expect(tile!.elevation).toBe(1);
        expect(tile!.riverEdges).toBeGreaterThan(0);
      }
    }

    // Southern river terminus (col 10, row 14) must border COAST at (col 10, row 15)
    const mouthCoast = map.getTileAt(10 - Math.floor(15 / 2), 15);
    expect(mouthCoast?.terrain).toBe("COAST");

    // CLASSIC_TWIN_FJORDS_MAP and HexMap collections must be frozen
    expect(Object.isFrozen(CLASSIC_TWIN_FJORDS_MAP)).toBe(true);
    expect(Object.isFrozen(CLASSIC_TWIN_FJORDS_MAP.tiles)).toBe(true);
    expect(Object.isFrozen(CLASSIC_TWIN_FJORDS_MAP.tiles[0])).toBe(true);
    expect(Object.isFrozen(CLASSIC_TWIN_FJORDS_MAP.starts)).toBe(true);
    expect(Object.isFrozen(map.tiles)).toBe(true);
    expect(Object.isFrozen(map.starts)).toBe(true);
  });

  it("validates hexRadius and river edge direction arguments in coords helpers", () => {
    expect(() => axialToWorld({ q: 0, r: 0 }, 0)).toThrow(RangeError);
    expect(() => axialToWorld({ q: 0, r: 0 }, -1)).toThrow(RangeError);
    expect(() => worldToAxial(0, 0, Number.NaN)).toThrow(RangeError);
    expect(() => hasRiverOnEdge(0, 6 as HexDirection)).toThrow(RangeError);
    expect(() => setRiverOnEdge(0, -1 as HexDirection)).toThrow(RangeError);
  });
});
