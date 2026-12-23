import { describe, expect, it } from "vitest";
import {
  applyCommand,
  applyTurnBatch,
  computeFactionVisibility,
  computeStateHash,
  computeStepCost,
  computeWarbandMaxMp,
  createInitialState,
  findAdjacentSpawnTile,
  getWarbandMovementMode,
  hasLineOfSight,
  HexMap,
  isTileValidForMode,
  isWarbandStealthed,
  isWarbandVisibleToFaction,
  MAP_SCHEMA_VERSION,
  MAX_REGIMENTS_PER_WARBAND,
  MOVE_COST_SCALE,
  REGIMENT_SPECS,
  RIVER_CROSSING_COST,
  TsPathfinder,
  TWIN_FJORDS_MAP,
  validateWarbandMove,
  VISIBILITY_FOG,
  VISIBILITY_UNEXPLORED,
  VISIBILITY_VISIBLE,
  type AxialCoord,
  type MapTile,
  type Regiment,
  type Warband
} from "../index.js";

function makeLineMap(
  tilesSpec: readonly {
    q: number;
    r: number;
    terrain: MapTile["terrain"];
    elevation?: MapTile["elevation"];
    riverEdges?: number;
    isPass?: boolean;
    hasHarbor?: boolean;
  }[]
): HexMap {
  const tiles: MapTile[] = tilesSpec.map((t) => ({
    q: t.q,
    r: t.r,
    terrain: t.terrain,
    elevation:
      t.elevation ??
      (t.terrain === "MOUNTAINS"
        ? 3
        : t.terrain === "HILLS"
          ? 2
          : t.terrain === "COAST" || t.terrain === "DEEP_SEA"
            ? 0
            : 1),
    riverEdges: t.riverEdges ?? 0,
    ...(t.isPass ? { isPass: true } : {}),
    ...(t.hasHarbor ? { hasHarbor: true } : {})
  }));
  return HexMap.fromDefinition({
    schemaVersion: MAP_SCHEMA_VERSION,
    id: "test-m2-map",
    name: "Test M2 Map",
    description: "Deterministic synthetic map for M2 visibility and movement tests",
    minPlayers: 2,
    maxPlayers: 2,
    tiles,
    starts: []
  });
}

function makeRegiment(id: string, kind: Regiment["kind"]): Regiment {
  const spec = REGIMENT_SPECS[kind];
  return {
    id,
    kind,
    count: spec.maxCount,
    maxCount: spec.maxCount,
    xp: 0,
    gearTier: 0,
    turnsSinceCombat: 0,
    peakRank: 1
  };
}

describe("M2 Warbands, Movement, Embarkation & 3-Tier Fog of War", () => {
  const twinFjords = HexMap.fromDefinition(TWIN_FJORDS_MAP);
  const pathfinder = new TsPathfinder();

  it("computes warband MP from the slowest regiment and enforces 1..8 regiment stack bounds", () => {
    const scouts = [makeRegiment("r1", "SCOUTS")];
    const mixed = [makeRegiment("r1", "SCOUTS"), makeRegiment("r2", "HUSKARLS")];
    expect(computeWarbandMaxMp(scouts)).toBe(REGIMENT_SPECS.SCOUTS.baseMp);
    expect(computeWarbandMaxMp(mixed)).toBe(REGIMENT_SPECS.HUSKARLS.baseMp);

    expect(() => computeWarbandMaxMp([])).toThrow(RangeError);
    const tooMany = Array.from({ length: MAX_REGIMENTS_PER_WARBAND + 1 }, (_, i) =>
      makeRegiment(`r${i}`, "HIRD_WARRIORS")
    );
    expect(() => computeWarbandMaxMp(tooMany)).toThrow(RangeError);
  });

  it("spawns each faction with a capital hold, starting warband, scout, and initial explored fog", () => {
    const state = createInitialState({
      seed: 79301,
      mapId: "twin-fjords",
      factions: [
        { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
        { id: "clan-astrid", name: "Clan Astrid", isHuman: false }
      ]
    });

    const bjornUnits = state.warbands.filter((w) => w.factionId === "clan-bjorn");
    const astridUnits = state.warbands.filter((w) => w.factionId === "clan-astrid");
    expect(bjornUnits).toHaveLength(2);
    expect(astridUnits).toHaveLength(2);

    const bjornScout = bjornUnits.find((w) => w.regiments.some((r) => r.kind === "SCOUTS"));
    const bjornMain = bjornUnits.find((w) => w.regiments.every((r) => r.kind !== "SCOUTS"));
    expect(bjornScout).toBeDefined();
    expect(bjornMain).toBeDefined();
    // Human faction deterministically spawns at Start Slot 0 (Hrafnsvik)
    expect(bjornMain!.coord).toEqual({
      q: TWIN_FJORDS_MAP.starts[0]!.q,
      r: TWIN_FJORDS_MAP.starts[0]!.r
    });
    expect(bjornScout!.maxMp).toBeGreaterThan(bjornMain!.maxMp);
    expect(bjornMain!.regiments.length).toBeGreaterThanOrEqual(2);
    expect(bjornMain!.regiments.length).toBeLessThanOrEqual(MAX_REGIMENTS_PER_WARBAND);

    // Initial explored sets must contain tiles near each faction's start, not the entire map
    const bjornExplored = state.exploredByFaction["clan-bjorn"] ?? [];
    expect(bjornExplored.length).toBeGreaterThan(5);
    expect(bjornExplored.length).toBeLessThan(twinFjords.tiles.length);
  });

  it("grants +1 clear vision on Hills and +2 clear vision for Scouts", () => {
    // Straight east-west corridor of 6 tiles: (0,0) -> (5,0)
    const flatMap = makeLineMap([
      { q: 0, r: 0, terrain: "FARMLAND" },
      { q: 1, r: 0, terrain: "FARMLAND" },
      { q: 2, r: 0, terrain: "FARMLAND" },
      { q: 3, r: 0, terrain: "FARMLAND" },
      { q: 4, r: 0, terrain: "FARMLAND" },
      { q: 5, r: 0, terrain: "FARMLAND" }
    ]);

    const hillMap = makeLineMap([
      { q: 0, r: 0, terrain: "HILLS" },
      { q: 1, r: 0, terrain: "FARMLAND" },
      { q: 2, r: 0, terrain: "FARMLAND" },
      { q: 3, r: 0, terrain: "FARMLAND" },
      { q: 4, r: 0, terrain: "FARMLAND" },
      { q: 5, r: 0, terrain: "FARMLAND" }
    ]);

    const stdFlat = computeFactionVisibility(flatMap, [], [
      { coord: { q: 0, r: 0 }, clearRange: 1, fogRange: 2, detectsStealth: false, elevation: 1 }
    ]);
    // Standard warband on flat ground: dist 1 = VISIBLE, dist 2 = FOG, dist 3 = UNEXPLORED
    expect(stdFlat.tiers[flatMap.getTileIndex(1, 0)]).toBe(VISIBILITY_VISIBLE);
    expect(stdFlat.tiers[flatMap.getTileIndex(2, 0)]).toBe(VISIBILITY_FOG);
    expect(stdFlat.tiers[flatMap.getTileIndex(3, 0)]).toBe(VISIBILITY_UNEXPLORED);

    const stdHill = computeFactionVisibility(hillMap, [], [
      { coord: { q: 0, r: 0 }, clearRange: 2, fogRange: 3, detectsStealth: false, elevation: 2 }
    ]);
    // On Hills (+1 vision): dist 2 = VISIBLE, dist 3 = FOG, dist 4 = UNEXPLORED
    expect(stdHill.tiers[hillMap.getTileIndex(2, 0)]).toBe(VISIBILITY_VISIBLE);
    expect(stdHill.tiers[hillMap.getTileIndex(3, 0)]).toBe(VISIBILITY_FOG);
    expect(stdHill.tiers[hillMap.getTileIndex(4, 0)]).toBe(VISIBILITY_UNEXPLORED);

    const scoutFlat = computeFactionVisibility(flatMap, [], [
      { coord: { q: 0, r: 0 }, clearRange: 3, fogRange: 4, detectsStealth: true, elevation: 1 }
    ]);
    // Scout (+2 vision): dist 3 = VISIBLE, dist 4 = FOG, dist 5 = UNEXPLORED
    expect(scoutFlat.tiers[flatMap.getTileIndex(3, 0)]).toBe(VISIBILITY_VISIBLE);
    expect(scoutFlat.tiers[flatMap.getTileIndex(4, 0)]).toBe(VISIBILITY_FOG);
    expect(scoutFlat.tiers[flatMap.getTileIndex(5, 0)]).toBe(VISIBILITY_UNEXPLORED);
  });

  it("blocks LoS behind Dense Forest and Mountains, while Hills see over Dense Forest but not Mountains", () => {
    const forestCorridor = makeLineMap([
      { q: 0, r: 0, terrain: "FARMLAND" },
      { q: 1, r: 0, terrain: "DENSE_FOREST" },
      { q: 2, r: 0, terrain: "FARMLAND" },
      { q: 3, r: 0, terrain: "FARMLAND" }
    ]);

    const hillOverForest = makeLineMap([
      { q: 0, r: 0, terrain: "HILLS" },
      { q: 1, r: 0, terrain: "DENSE_FOREST" },
      { q: 2, r: 0, terrain: "FARMLAND" }
    ]);

    const hillIntoMountain = makeLineMap([
      { q: 0, r: 0, terrain: "HILLS" },
      { q: 1, r: 0, terrain: "MOUNTAINS" },
      { q: 2, r: 0, terrain: "FARMLAND" }
    ]);

    // Lowland observer sees the Dense Forest hex itself, but NOT tiles beyond it
    expect(hasLineOfSight(forestCorridor, forestCorridor.getTileIndex(0, 0), forestCorridor.getTileIndex(1, 0), 1)).toBe(true);
    expect(hasLineOfSight(forestCorridor, forestCorridor.getTileIndex(0, 0), forestCorridor.getTileIndex(2, 0), 1)).toBe(false);

    // Observer on Hills (elevation 2) sees over Dense Forest (elevation 1)
    expect(hasLineOfSight(hillOverForest, hillOverForest.getTileIndex(0, 0), hillOverForest.getTileIndex(2, 0), 2)).toBe(true);

    // Observer on Hills (elevation 2) still cannot see over Mountains (elevation 3)
    expect(hasLineOfSight(hillIntoMountain, hillIntoMountain.getTileIndex(0, 0), hillIntoMountain.getTileIndex(2, 0), 2)).toBe(false);
  });

  it("conceals warbands in Dense Forest from distant standard vision, but Scouts and adjacent units detect them", () => {
    const ambushMap = makeLineMap([
      { q: 0, r: 0, terrain: "HILLS" },
      { q: 1, r: 0, terrain: "FARMLAND" },
      { q: 2, r: 0, terrain: "DENSE_FOREST" }
    ]);

    const hiddenEnemy: Warband = {
      id: "enemy-ambush",
      factionId: "clan-astrid",
      name: "Forest Raiders",
      coord: { q: 2, r: 0 },
      regiments: [makeRegiment("e1", "HIRD_WARRIORS")],
      maxMp: 40,
      remainingMp: 40,
      embarked: false,
      fleetMode: "naval_shallow",
      fieldDrill: false
    };

    expect(isWarbandStealthed(ambushMap, hiddenEnemy)).toBe(true);

    // Standard warband on Hill at dist 2 has VISIBLE terrain on (2,0), but CANNOT detect stealthed enemy
    const hillStandardVis = computeFactionVisibility(ambushMap, [], [
      { coord: { q: 0, r: 0 }, clearRange: 2, fogRange: 3, detectsStealth: false, elevation: 2 }
    ]);
    expect(hillStandardVis.tiers[ambushMap.getTileIndex(2, 0)]).toBe(VISIBILITY_VISIBLE);
    expect(isWarbandVisibleToFaction(ambushMap, hiddenEnemy, "clan-bjorn", hillStandardVis)).toBe(false);
    // Owner always sees their own stealthed warband
    expect(isWarbandVisibleToFaction(ambushMap, hiddenEnemy, "clan-astrid", hillStandardVis)).toBe(true);

    // Scout at dist 2 DOES detect stealthed enemy in Dense Forest
    const scoutVis = computeFactionVisibility(ambushMap, [], [
      { coord: { q: 0, r: 0 }, clearRange: 3, fogRange: 4, detectsStealth: true, elevation: 2 }
    ]);
    expect(isWarbandVisibleToFaction(ambushMap, hiddenEnemy, "clan-bjorn", scoutVis)).toBe(true);

    // Adjacent standard warband at dist 1 bumps into and detects the ambush
    const adjacentVis = computeFactionVisibility(ambushMap, [], [
      { coord: { q: 1, r: 0 }, clearRange: 1, fogRange: 2, detectsStealth: false, elevation: 1 }
    ]);
    expect(isWarbandVisibleToFaction(ambushMap, hiddenEnemy, "clan-bjorn", adjacentVis)).toBe(true);
  });

  it("enforces river crossing MP penalties, coastal embarkation/disembarkation, and persistent FOG transition on move", () => {
    const riverAndCoastMap = makeLineMap([
      { q: 0, r: 0, terrain: "FARMLAND", riverEdges: 1 << 0 }, // river on East edge (dir 0)
      { q: 1, r: 0, terrain: "FARMLAND", riverEdges: 1 << 3 }, // reciprocal West edge (dir 3)
      { q: 2, r: 0, terrain: "COAST" },
      { q: 3, r: 0, terrain: "COAST" },
      { q: 4, r: 0, terrain: "FARMLAND" }
    ]);

    const baseState = createInitialState({
      seed: 123,
      mapId: "test-m2-map",
      factions: [{ id: "clan-bjorn", name: "Clan Bjorn", isHuman: true }]
    });

    const warband: Warband = {
      id: "wb-1",
      factionId: "clan-bjorn",
      name: "Raiders",
      coord: { q: 0, r: 0 },
      regiments: [makeRegiment("r1", "SCOUTS")],
      maxMp: 60,
      remainingMp: 60,
      embarked: false,
      fleetMode: "naval_shallow",
      fieldDrill: false
    };

    const startState = {
      ...baseState,
      warbands: [warband],
      exploredByFaction: { "clan-bjorn": [0, 1] }
    };

    // Crossing river from (0,0) -> (1,0) costs Farmland (10) + River Crossing (10) = 20 MP
    const moveRiver = applyCommand(
      startState,
      {
        type: "MOVE_WARBAND",
        factionId: "clan-bjorn",
        warbandId: "wb-1",
        path: [
          { q: 0, r: 0 },
          { q: 1, r: 0 }
        ]
      },
      riverAndCoastMap
    );

    const afterRiver = moveRiver.state.warbands[0]!;
    expect(afterRiver.coord).toEqual({ q: 1, r: 0 });
    expect(afterRiver.remainingMp).toBe(60 - (MOVE_COST_SCALE + RIVER_CROSSING_COST));
    expect(afterRiver.embarked).toBe(false);

    // Embarking from (1,0) -> (2,0 COAST) -> (3,0 COAST) sets embarked = true
    const moveEmbark = applyCommand(
      moveRiver.state,
      {
        type: "MOVE_WARBAND",
        factionId: "clan-bjorn",
        warbandId: "wb-1",
        path: [
          { q: 1, r: 0 },
          { q: 2, r: 0 },
          { q: 3, r: 0 }
        ]
      },
      riverAndCoastMap
    );

    const afterEmbark = moveEmbark.state.warbands[0]!;
    expect(afterEmbark.coord).toEqual({ q: 3, r: 0 });
    expect(afterEmbark.embarked).toBe(true);
    expect(afterEmbark.remainingMp).toBe(40 - 20);

    // Disembarking from (3,0 COAST) -> (4,0 FARMLAND) sets embarked = false
    const moveDisembark = applyCommand(
      moveEmbark.state,
      {
        type: "MOVE_WARBAND",
        factionId: "clan-bjorn",
        warbandId: "wb-1",
        path: [
          { q: 3, r: 0 },
          { q: 4, r: 0 }
        ]
      },
      riverAndCoastMap
    );

    const afterDisembark = moveDisembark.state.warbands[0]!;
    expect(afterDisembark.coord).toEqual({ q: 4, r: 0 });
    expect(afterDisembark.embarked).toBe(false);
    expect(afterDisembark.remainingMp).toBe(10);

    // Previously visited tile (0,0) transitions from VISIBLE to persistent FOG once out of range
    const visAtEnd = computeFactionVisibility(
      riverAndCoastMap,
      moveDisembark.state.exploredByFaction["clan-bjorn"] ?? [],
      [{ coord: { q: 4, r: 0 }, clearRange: 1, fogRange: 2, detectsStealth: false, elevation: 1 }]
    );
    expect(visAtEnd.tiers[riverAndCoastMap.getTileIndex(0, 0)]).toBe(VISIBILITY_FOG);
    expect(visAtEnd.tiers[riverAndCoastMap.getTileIndex(4, 0)]).toBe(VISIBILITY_VISIBLE);

    let toSummer = moveDisembark.state;
    for (let month = 0; month < 3; month++) {
      toSummer = applyTurnBatch(toSummer, { turn: toSummer.turn, commands: [] }, riverAndCoastMap).state;
    }
    expect(toSummer.season).toBe("Summer");
    expect(toSummer.warbands[0]!.remainingMp).toBe(70);
  });

  it("maintains deterministic stateHash for identical MOVE_WARBAND sequences on Twin Fjords", () => {
    const cfg = {
      seed: 79301,
      mapId: "twin-fjords",
      factions: [
        { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
        { id: "clan-astrid", name: "Clan Astrid", isHuman: false }
      ]
    } as const;

    const s1 = createInitialState(cfg);
    const s2 = createInitialState(cfg);
    const scout = s1.warbands.find(
      (w) => w.factionId === "clan-bjorn" && w.regiments.some((r) => r.kind === "SCOUTS")
    )!;
    const reachable = pathfinder.findReachable(twinFjords, scout.coord, scout.remainingMp, "amphibious");
    const target: AxialCoord = reachable.find((r) => r.cost >= 20 && r.cost <= scout.remainingMp)!.coord;
    const route = pathfinder.findPath(twinFjords, scout.coord, target, "amphibious");
    expect(route.found).toBe(true);

    const cmd = {
      type: "MOVE_WARBAND" as const,
      factionId: "clan-bjorn",
      warbandId: scout.id,
      path: route.path
    };

    const r1 = applyTurnBatch(s1, { turn: 1, commands: [cmd] }, twinFjords);
    const r2 = applyTurnBatch(s2, { turn: 1, commands: [cmd] }, twinFjords);
    expect(r1.stateHash).toBe(r2.stateHash);
    expect(computeStateHash(r1.state)).toBe(r1.stateHash);
    expect(r1.state.warbands.find((w) => w.id === scout.id)!.coord).toEqual(target);
  });

  it("rejects invalid MOVE_WARBAND commands: wrong owner, non-adjacent, impassable mountain, MP short-circuit, and enemy-occupied intermediate tile", () => {
    const corridor = makeLineMap([
      { q: 0, r: 0, terrain: "FARMLAND" },
      { q: 1, r: 0, terrain: "FARMLAND" },
      { q: 2, r: 0, terrain: "FARMLAND" },
      { q: 3, r: 0, terrain: "FARMLAND" },
      { q: 0, r: 1, terrain: "MOUNTAINS" }
    ]);

    const bjornWb: Warband = {
      id: "bjorn-1",
      factionId: "clan-bjorn",
      name: "Bjorn Hird",
      coord: { q: 0, r: 0 },
      regiments: [makeRegiment("r1", "HIRD_WARRIORS")],
      maxMp: 20,
      remainingMp: 20,
      embarked: false,
      fleetMode: "naval_shallow",
      fieldDrill: false
    };
    const friendlyWb: Warband = {
      id: "bjorn-2",
      factionId: "clan-bjorn",
      name: "Bjorn Scouts",
      coord: { q: 1, r: 0 },
      regiments: [makeRegiment("r2", "SCOUTS")],
      maxMp: 60,
      remainingMp: 60,
      embarked: false,
      fleetMode: "naval_shallow",
      fieldDrill: false
    };
    const enemyWb: Warband = {
      id: "astrid-1",
      factionId: "clan-astrid",
      name: "Astrid Hird",
      coord: { q: 1, r: 0 },
      regiments: [makeRegiment("e1", "HIRD_WARRIORS")],
      maxMp: 40,
      remainingMp: 40,
      embarked: false,
      fleetMode: "naval_shallow",
      fieldDrill: false
    };

    const baseState = createInitialState({
      seed: 42,
      mapId: "test-m2-map",
      factions: [
        { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
        { id: "clan-astrid", name: "Clan Astrid", isHuman: false }
      ]
    });
    const state = {
      ...baseState,
      warbands: [bjornWb, enemyWb],
      exploredByFaction: { "clan-bjorn": [0], "clan-astrid": [1] }
    };

    // Wrong owner
    expect(() =>
      applyCommand(
        state,
        {
          type: "MOVE_WARBAND",
          factionId: "clan-astrid",
          warbandId: "bjorn-1",
          path: [
            { q: 0, r: 0 },
            { q: 1, r: 0 }
          ]
        },
        corridor
      )
    ).toThrow(/does not own/);

    // Non-adjacent step
    expect(() =>
      validateWarbandMove([bjornWb], corridor, bjornWb, [
        { q: 0, r: 0 },
        { q: 2, r: 0 }
      ])
    ).toThrow(/Non-adjacent/);

    // Impassable mountain (no isPass)
    expect(() =>
      validateWarbandMove([bjornWb], corridor, bjornWb, [
        { q: 0, r: 0 },
        { q: 0, r: 1 }
      ])
    ).toThrow(/Impassable/);

    // Short-circuits MP inside the per-step loop (even with a huge path whose later tiles are out-of-map)
    const hugePath: AxialCoord[] = [
      { q: 0, r: 0 },
      { q: 1, r: 0 },
      { q: 2, r: 0 },
      { q: 3, r: 0 },
      // Step 4 is out-of-map, but step 3 already costs 30 > 20 MP so loop must short-circuit first!
      { q: 4, r: 0 }
    ];
    expect(() => validateWarbandMove([bjornWb], corridor, bjornWb, hugePath)).toThrow(
      /Insufficient MP/
    );

    // Cannot march through enemy-occupied intermediate tile (1, 0) to (2, 0)
    expect(() =>
      validateWarbandMove([bjornWb, enemyWb], corridor, bjornWb, [
        { q: 0, r: 0 },
        { q: 1, r: 0 },
        { q: 2, r: 0 }
      ])
    ).toThrow(/occupied|blocked/i);

    // CAN march through a friendly-occupied intermediate tile (1, 0) to unoccupied (2, 0)
    const passThroughFriendly = validateWarbandMove([bjornWb, friendlyWb], corridor, bjornWb, [
      { q: 0, r: 0 },
      { q: 1, r: 0 },
      { q: 2, r: 0 }
    ]);
    expect(passThroughFriendly.destination.q).toBe(2);
    expect(passThroughFriendly.totalCost).toBe(20);
  });

  it("resolves simultaneous applyTurnBatch occupancy conflicts deterministically without aborting the turn", () => {
    const line = makeLineMap([
      { q: 0, r: 0, terrain: "FARMLAND" },
      { q: 1, r: 0, terrain: "FARMLAND" },
      { q: 2, r: 0, terrain: "FARMLAND" },
      { q: 3, r: 0, terrain: "FARMLAND" },
      { q: 4, r: 0, terrain: "FARMLAND" }
    ]);

    const astridWb: Warband = {
      id: "astrid-hird",
      factionId: "clan-astrid",
      name: "Astrid Hird",
      coord: { q: 4, r: 0 },
      regiments: [makeRegiment("a1", "HIRD_WARRIORS")],
      maxMp: 40,
      remainingMp: 40,
      embarked: false,
      fleetMode: "naval_shallow",
      fieldDrill: false
    };
    const bjornWb: Warband = {
      id: "bjorn-hird",
      factionId: "clan-bjorn",
      name: "Bjorn Hird",
      coord: { q: 0, r: 0 },
      regiments: [makeRegiment("b1", "HIRD_WARRIORS")],
      maxMp: 40,
      remainingMp: 40,
      embarked: false,
      fleetMode: "naval_shallow",
      fieldDrill: false
    };

    const baseState = createInitialState({
      seed: 99,
      mapId: "test-m2-map",
      factions: [
        { id: "clan-astrid", name: "Clan Astrid", isHuman: false },
        { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true }
      ]
    });
    const startState = {
      ...baseState,
      warbands: [astridWb, bjornWb],
      exploredByFaction: {
        "clan-astrid": [4],
        "clan-bjorn": [0]
      }
    };

    // Both factions march onto (2, 0) in the same turn batch!
    const cmdAstrid = {
      type: "MOVE_WARBAND" as const,
      factionId: "clan-astrid",
      warbandId: "astrid-hird",
      path: [
        { q: 4, r: 0 },
        { q: 3, r: 0 },
        { q: 2, r: 0 }
      ]
    };
    const cmdBjorn = {
      type: "MOVE_WARBAND" as const,
      factionId: "clan-bjorn",
      warbandId: "bjorn-hird",
      path: [
        { q: 0, r: 0 },
        { q: 1, r: 0 },
        { q: 2, r: 0 }
      ]
    };

    // Order A vs Order B must yield bit-identical stateHash and outcomes
    const resA = applyTurnBatch(startState, { turn: 1, commands: [cmdAstrid, cmdBjorn] }, line);
    const resB = applyTurnBatch(startState, { turn: 1, commands: [cmdBjorn, cmdAstrid] }, line);

    expect(resA.stateHash).toBe(resB.stateHash);
    // The turn-rotated order decides who reaches (2, 0); the other warband halts on its last free hex.
    const astridCoord = resA.state.warbands.find((w) => w.id === "astrid-hird")!.coord;
    const bjornCoord = resA.state.warbands.find((w) => w.id === "bjorn-hird")!.coord;
    const astridWins = astridCoord.q === 2 && bjornCoord.q === 1;
    const bjornWins = bjornCoord.q === 2 && astridCoord.q === 3;
    expect(astridWins || bjornWins).toBe(true);
    expect(resA.events.some((e) => e.kind === "WARBAND_MOVED")).toBe(true);
    expect(resA.events.some((e) => e.kind === "WARBAND_MOVE_BLOCKED")).toBe(true);

    // Step 1 immediately blocked: warband stays at start tile and emits WARBAND_MOVE_BLOCKED
    const adjacentBlockedState = {
      ...startState,
      warbands: [
        { ...astridWb, coord: { q: 1, r: 0 } },
        { ...bjornWb, coord: { q: 0, r: 0 } }
      ]
    };
    const resStep1Blocked = applyTurnBatch(
      adjacentBlockedState,
      {
        turn: 1,
        commands: [
          {
            type: "MOVE_WARBAND",
            factionId: "clan-bjorn",
            warbandId: "bjorn-hird",
            path: [
              { q: 0, r: 0 },
              { q: 1, r: 0 },
              { q: 2, r: 0 }
            ]
          }
        ]
      },
      line
    );
    expect(resStep1Blocked.state.warbands.find((w) => w.id === "bjorn-hird")!.coord).toEqual({
      q: 0,
      r: 0
    });
    expect(resStep1Blocked.events.some((e) => e.kind === "WARBAND_MOVE_BLOCKED")).toBe(true);

    // Malformed/cheated commands in applyTurnBatch MUST still throw
    expect(() =>
      applyTurnBatch(
        startState,
        {
          turn: 1,
          commands: [
            {
              type: "MOVE_WARBAND",
              factionId: "clan-bjorn",
              warbandId: "astrid-hird",
              path: [
                { q: 4, r: 0 },
                { q: 3, r: 0 }
              ]
            }
          ]
        },
        line
      )
    ).toThrow(/does not own/);
  });

  it("handles 3-axis LoS diagonal ties and negative (q, r) coordinates symmetrically", () => {
    // Build a small patch spanning negative & positive coords around (0, 0) covering all 3 diagonal tie axes:
    // Axis 1 (q-axis tie): (-2, 1) <-> (0, 0), tie hexes (-1, 0) and (-1, 1)
    // Axis 2 (r-axis tie): (1, -2) <-> (0, 0), tie hexes (0, -1) and (1, -1)
    // Axis 3 (s-axis tie): (0, 0) <-> (1, 1), tie hexes (1, 0) and (0, 1)
    // Also negative-quadrant axis 3: (-1, -1) <-> (0, 0), tie hexes (-1, 0) and (0, -1)
    const patchOneClear = makeLineMap([
      { q: -2, r: 1, terrain: "FARMLAND" },
      { q: -1, r: 0, terrain: "DENSE_FOREST" }, // blocks one side of tie 1
      { q: -1, r: 1, terrain: "FARMLAND" }, // other side clear
      { q: 0, r: 0, terrain: "FARMLAND" },
      { q: 1, r: -2, terrain: "FARMLAND" },
      { q: 0, r: -1, terrain: "MOUNTAINS" }, // blocks one side of tie 2
      { q: 1, r: -1, terrain: "FARMLAND" }, // other side clear
      { q: 1, r: 0, terrain: "DENSE_FOREST" }, // blocks one side of tie 3
      { q: 0, r: 1, terrain: "FARMLAND" }, // other side clear
      { q: 1, r: 1, terrain: "FARMLAND" },
      { q: -1, r: -1, terrain: "FARMLAND" }
    ]);

    const patchBothBlocked = makeLineMap([
      { q: -2, r: 1, terrain: "FARMLAND" },
      { q: -1, r: 0, terrain: "DENSE_FOREST" },
      { q: -1, r: 1, terrain: "DENSE_FOREST" },
      { q: 0, r: 0, terrain: "FARMLAND" },
      { q: 1, r: -2, terrain: "FARMLAND" },
      { q: 0, r: -1, terrain: "MOUNTAINS" },
      { q: 1, r: -1, terrain: "MOUNTAINS" },
      { q: 1, r: 0, terrain: "DENSE_FOREST" },
      { q: 0, r: 1, terrain: "DENSE_FOREST" },
      { q: 1, r: 1, terrain: "FARMLAND" },
      { q: -1, r: -1, terrain: "FARMLAND" }
    ]);

    // When ONE of the two tie-break hexes is clear, symmetric nudge allows LoS in both directions
    expect(
      hasLineOfSight(
        patchOneClear,
        patchOneClear.getTileIndex(-2, 1),
        patchOneClear.getTileIndex(0, 0),
        1
      )
    ).toBe(true);
    expect(
      hasLineOfSight(
        patchOneClear,
        patchOneClear.getTileIndex(0, 0),
        patchOneClear.getTileIndex(-2, 1),
        1
      )
    ).toBe(true);
    expect(
      hasLineOfSight(
        patchOneClear,
        patchOneClear.getTileIndex(1, -2),
        patchOneClear.getTileIndex(0, 0),
        1
      )
    ).toBe(true);
    expect(
      hasLineOfSight(
        patchOneClear,
        patchOneClear.getTileIndex(0, 0),
        patchOneClear.getTileIndex(1, -2),
        1
      )
    ).toBe(true);
    // 3rd axis tie: (0,0) <-> (1,1), midpoint between (1,0)[DENSE_FOREST] and (0,1)[FARMLAND]
    expect(
      hasLineOfSight(
        patchOneClear,
        patchOneClear.getTileIndex(0, 0),
        patchOneClear.getTileIndex(1, 1),
        1
      )
    ).toBe(true);
    expect(
      hasLineOfSight(
        patchOneClear,
        patchOneClear.getTileIndex(1, 1),
        patchOneClear.getTileIndex(0, 0),
        1
      )
    ).toBe(true);
    // Negative-quadrant 3rd axis tie where BOTH (-1,0)[DENSE_FOREST] and (0,-1)[MOUNTAINS] block
    expect(
      hasLineOfSight(
        patchOneClear,
        patchOneClear.getTileIndex(-1, -1),
        patchOneClear.getTileIndex(0, 0),
        1
      )
    ).toBe(false);
    expect(
      hasLineOfSight(
        patchOneClear,
        patchOneClear.getTileIndex(0, 0),
        patchOneClear.getTileIndex(-1, -1),
        1
      )
    ).toBe(false);

    // When BOTH tie-break hexes block LoS, LoS is blocked in both directions on all 3 axes
    expect(
      hasLineOfSight(
        patchBothBlocked,
        patchBothBlocked.getTileIndex(-2, 1),
        patchBothBlocked.getTileIndex(0, 0),
        1
      )
    ).toBe(false);
    expect(
      hasLineOfSight(
        patchBothBlocked,
        patchBothBlocked.getTileIndex(0, 0),
        patchBothBlocked.getTileIndex(-2, 1),
        1
      )
    ).toBe(false);
    expect(
      hasLineOfSight(
        patchBothBlocked,
        patchBothBlocked.getTileIndex(1, -2),
        patchBothBlocked.getTileIndex(0, 0),
        1
      )
    ).toBe(false);
    expect(
      hasLineOfSight(
        patchBothBlocked,
        patchBothBlocked.getTileIndex(0, 0),
        patchBothBlocked.getTileIndex(1, -2),
        1
      )
    ).toBe(false);
    expect(
      hasLineOfSight(
        patchBothBlocked,
        patchBothBlocked.getTileIndex(0, 0),
        patchBothBlocked.getTileIndex(1, 1),
        1
      )
    ).toBe(false);
    expect(
      hasLineOfSight(
        patchBothBlocked,
        patchBothBlocked.getTileIndex(1, 1),
        patchBothBlocked.getTileIndex(0, 0),
        1
      )
    ).toBe(false);
  });

  it("supports amphibious_ocean movement mode for naval_ocean warbands across DEEP_SEA", () => {
    const seaMap = makeLineMap([
      { q: 0, r: 0, terrain: "FARMLAND" },
      { q: 1, r: 0, terrain: "COAST" },
      { q: 2, r: 0, terrain: "DEEP_SEA" },
      { q: 3, r: 0, terrain: "DEEP_SEA" },
      { q: 4, r: 0, terrain: "COAST" },
      { q: 5, r: 0, terrain: "FARMLAND" }
    ]);

    const oceanWb: Warband = {
      id: "ocean-raiders",
      factionId: "clan-bjorn",
      name: "Ocean Raiders",
      coord: { q: 0, r: 0 },
      regiments: [makeRegiment("r1", "SCOUTS")],
      maxMp: 60,
      remainingMp: 60,
      embarked: false,
      fleetMode: "naval_ocean",
      fieldDrill: false
    };
    const shallowWb: Warband = { ...oceanWb, id: "fjord-raiders", fleetMode: "naval_shallow" };

    expect(getWarbandMovementMode(oceanWb)).toBe("amphibious_ocean");
    expect(getWarbandMovementMode(shallowWb)).toBe("amphibious");

    expect(isTileValidForMode(seaMap.getTileAt(2, 0)!, "amphibious_ocean")).toBe(true);
    expect(isTileValidForMode(seaMap.getTileAt(2, 0)!, "amphibious")).toBe(false);

    // Direct land -> DEEP_SEA step is NOT allowed (must embark via COAST)
    const cliffSeaMap = makeLineMap([
      { q: 0, r: 0, terrain: "FARMLAND" },
      { q: 1, r: 0, terrain: "DEEP_SEA" }
    ]);
    expect(
      computeStepCost(cliffSeaMap.getTileAt(0, 0)!, cliffSeaMap.getTileAt(1, 0)!, 0, "amphibious_ocean")
    ).toBeNull();

    // Pathfinder routes ocean warband across DEEP_SEA, while shallow warband cannot cross
    const oceanRoute = pathfinder.findPath(seaMap, { q: 0, r: 0 }, { q: 5, r: 0 }, "amphibious_ocean");
    expect(oceanRoute.found).toBe(true);
    expect(oceanRoute.totalCost).toBe(50);

    const shallowRoute = pathfinder.findPath(seaMap, { q: 0, r: 0 }, { q: 5, r: 0 }, "amphibious");
    expect(shallowRoute.found).toBe(false);

    const reachableOcean = pathfinder.findReachable(seaMap, { q: 0, r: 0 }, 50, "amphibious_ocean");
    expect(reachableOcean.some((r) => r.coord.q === 3 && r.coord.r === 0)).toBe(true);
    expect(reachableOcean.some((r) => r.coord.q === 5 && r.coord.r === 0)).toBe(true);

    // validateWarbandMove succeeds along full ocean crossing
    const validated = validateWarbandMove([oceanWb], seaMap, oceanWb, oceanRoute.path);
    expect(validated.totalCost).toBe(50);
    expect(validated.embarked).toBe(false);
  });

  it("expands findAdjacentSpawnTile beyond ring 1, embarks on 1-tile island coast, and throws when full", () => {
    // Ring 1 blocked by mountains, Ring 2 has passable land at (2, 0)
    const ring2Map = makeLineMap([
      { q: 0, r: 0, terrain: "SETTLEMENT" },
      { q: 1, r: 0, terrain: "MOUNTAINS" },
      { q: 0, r: 1, terrain: "MOUNTAINS" },
      { q: -1, r: 1, terrain: "MOUNTAINS" },
      { q: -1, r: 0, terrain: "MOUNTAINS" },
      { q: 0, r: -1, terrain: "MOUNTAINS" },
      { q: 1, r: -1, terrain: "MOUNTAINS" },
      { q: 2, r: 0, terrain: "FARMLAND" }
    ]);
    const ring2Spawn = findAdjacentSpawnTile(ring2Map, { q: 0, r: 0 }, [{ q: 0, r: 0 }]);
    expect(ring2Spawn).toEqual({ coord: { q: 2, r: 0 }, embarked: false });

    // 1-tile island surrounded only by COAST -> spawns embarked on adjacent COAST
    const islandMap = makeLineMap([
      { q: 0, r: 0, terrain: "SETTLEMENT" },
      { q: 1, r: 0, terrain: "COAST" },
      { q: 0, r: 1, terrain: "COAST" }
    ]);
    const islandSpawn = findAdjacentSpawnTile(islandMap, { q: 0, r: 0 }, [{ q: 0, r: 0 }]);
    expect(islandSpawn.embarked).toBe(true);
    expect(islandMap.getTile(islandSpawn.coord)!.terrain).toBe("COAST");

    // Completely occupied / impassable map -> throws explicit Error (never stacks on origin)
    const fullMap = makeLineMap([
      { q: 0, r: 0, terrain: "SETTLEMENT" },
      { q: 1, r: 0, terrain: "MOUNTAINS" }
    ]);
    expect(() => findAdjacentSpawnTile(fullMap, { q: 0, r: 0 }, [{ q: 0, r: 0 }])).toThrow(
      /No unoccupied spawn tile/i
    );
  });

  it("reserves all assigned start holds before spawning scouts so adjacent starts never collide", () => {
    const adjacentStartsMap = HexMap.fromDefinition({
      schemaVersion: MAP_SCHEMA_VERSION,
      id: "test-adjacent-starts",
      name: "Test Adjacent Starts",
      description: "Two start holds directly adjacent to each other",
      minPlayers: 2,
      maxPlayers: 2,
      tiles: [
        { q: 0, r: 0, terrain: "SETTLEMENT", elevation: 1, riverEdges: 0, settlementName: "Hold A" },
        { q: 1, r: 0, terrain: "SETTLEMENT", elevation: 1, riverEdges: 0, settlementName: "Hold B" },
        { q: -1, r: 0, terrain: "COAST", elevation: 0, riverEdges: 0 },
        { q: 2, r: 0, terrain: "FARMLAND", elevation: 1, riverEdges: 0 },
        { q: 1, r: 1, terrain: "FARMLAND", elevation: 1, riverEdges: 0 }
      ],
      starts: [
        { slot: 0, q: 0, r: 0, name: "Hold A" },
        { slot: 1, q: 1, r: 0, name: "Hold B" }
      ]
    });

    const state = createInitialState(
      {
        seed: 79301,
        mapId: "test-adjacent-starts",
        factions: [
          { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
          { id: "clan-astrid", name: "Clan Astrid", isHuman: false }
        ]
      },
      adjacentStartsMap
    );

    expect(state.warbands).toHaveLength(4);
    const bjornScout = state.warbands.find((w) => w.id === "clan-bjorn-scout")!;
    const astridHird = state.warbands.find((w) => w.id === "clan-astrid-hird")!;
    expect(bjornScout.coord).not.toEqual(astridHird.coord);

    const uniqueCoords = new Set(state.warbands.map((w) => `${w.coord.q},${w.coord.r}`));
    expect(uniqueCoords.size).toBe(4);
  });
});
