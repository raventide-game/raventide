import { describe, expect, it } from "vitest";
import {
  applyCommand,
  applyTurnBatch,
  computeFactionVisibility,
  computeStateHash,
  computeWarbandMaxMp,
  createInitialState,
  hasLineOfSight,
  HexMap,
  isWarbandStealthed,
  isWarbandVisibleToFaction,
  MAP_SCHEMA_VERSION,
  MAX_REGIMENTS_PER_WARBAND,
  MOVE_COST_SCALE,
  REGIMENT_SPECS,
  RIVER_CROSSING_COST,
  TsPathfinder,
  TWIN_FJORDS_MAP,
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
    xp: 0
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
      fleetMode: "naval_shallow"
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
      fleetMode: "naval_shallow"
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

    // Advancing season replenishes warband MP back to maxMp
    const nextSeason = applyTurnBatch(moveDisembark.state, { turn: 1, commands: [] }, riverAndCoastMap);
    expect(nextSeason.state.warbands[0]!.remainingMp).toBe(60);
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
});
