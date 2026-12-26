import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  BOARD_H,
  BOARD_W,
  cellAt,
  cellBlocksLos,
  cellPassable,
  deployLandBattle,
  generateBattleMap,
  hasBattleLineOfSight,
  loadSimWasm,
  Xoshiro128StarStar,
  type BattleMapSpec,
  type CellFeature,
  type CombatRegimentInput,
  type CombatTerrainKind,
  type LandBattleInput
} from "../index.js";

const engineRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const wasmPath = path.join(engineRoot, "wasm", "raventide_sim_wasm.wasm");

const ALL_TERRAINS: readonly CombatTerrainKind[] = [
  "FARMLAND",
  "LIGHT_FOREST",
  "DENSE_FOREST",
  "HILLS",
  "MOUNTAINS",
  "TUNDRA",
  "SETTLEMENT",
  "COAST"
];

function baseSpec(extra: Partial<BattleMapSpec> = {}): BattleMapSpec {
  return {
    seed: 42,
    terrain: "FARMLAND",
    attackerElevation: 1,
    defenderElevation: 1,
    riverCrossing: false,
    fortificationPct: 0,
    ...extra
  };
}

function reg(id: string, kind: CombatRegimentInput["kind"], extra: Partial<CombatRegimentInput> = {}): CombatRegimentInput {
  return { id, kind, count: 60, maxCount: 60, xp: 40, gearTier: 0, order: "FLANK", ...extra };
}

function landInput(extra: Partial<LandBattleInput> = {}): LandBattleInput {
  return {
    seed: 42,
    terrain: "FARMLAND",
    season: "Summer",
    attackerElevation: 1,
    defenderElevation: 1,
    riverCrossing: false,
    fortificationPct: 0,
    defenderRationPenaltyPct: 0,
    attackerDoctrine: "WEDGE_CHARGE",
    defenderDoctrine: "SHIELD_WALL",
    attackers: [reg("a1", "HIRD_WARRIORS")],
    defenders: [reg("d1", "HIRD_WARRIORS")],
    ...extra
  };
}

function hasPassablePath(cells: readonly CellFeature[]): boolean {
  const visited = new Uint8Array(BOARD_W * BOARD_H);
  const queue: number[] = [];
  for (let y = 0; y < BOARD_H; y++) {
    for (let x = 0; x <= 3; x++) {
      const idx = y * BOARD_W + x;
      if (cellPassable(cells[idx]!)) {
        visited[idx] = 1;
        queue.push(idx);
      }
    }
  }
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1]
  ] as const;
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++]!;
    const cx = cur % BOARD_W;
    const cy = Math.floor(cur / BOARD_W);
    if (cx >= 20) return true;
    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || nx >= BOARD_W || ny < 0 || ny >= BOARD_H) continue;
      const nIdx = ny * BOARD_W + nx;
      if (!visited[nIdx] && cellPassable(cells[nIdx]!)) {
        visited[nIdx] = 1;
        queue.push(nIdx);
      }
    }
  }
  return false;
}

describe("Battlefield map generation & terrain invariants", () => {
  it("generates deterministic, seed-varied maps with 100% passable deploy zones and connectivity", () => {
    for (const terrain of ALL_TERRAINS) {
      const m1 = generateBattleMap(baseSpec({ seed: 101, terrain }));
      const m1Again = generateBattleMap(baseSpec({ seed: 101, terrain }));
      const m2 = generateBattleMap(baseSpec({ seed: 99999, terrain }));
      expect(m1).toEqual(m1Again);
      expect(m1.width).toBe(BOARD_W);
      expect(m1.height).toBe(BOARD_H);
      expect(m1.cells.length).toBe(BOARD_W * BOARD_H);
      expect(m1.cells).not.toEqual(m2.cells);

      for (const m of [m1, m2]) {
        for (let y = 0; y < BOARD_H; y++) {
          for (const x of [0, 1, 2, 3, 20, 21, 22, 23]) {
            expect(cellPassable(cellAt(m, x, y))).toBe(true);
          }
        }
        expect(hasPassablePath(m.cells)).toBe(true);
      }
    }
  });

  it("keeps FARMLAND center rows y=4..7 open and places biome features appropriately", () => {
    for (const seed of [1, 7, 42, 101, 202, 123456]) {
      const farm = generateBattleMap(baseSpec({ seed, terrain: "FARMLAND" }));
      for (let y = 4; y <= 7; y++) {
        for (let x = 0; x < BOARD_W; x++) {
          expect(cellAt(farm, x, y)).toBe("OPEN");
        }
      }
    }

    const forest = generateBattleMap(baseSpec({ seed: 55, terrain: "DENSE_FOREST" }));
    expect(forest.cells.filter((c) => c === "WOODS" || c === "DENSE_WOODS").length).toBeGreaterThan(80);
    expect(forest.cells.includes("DENSE_WOODS")).toBe(true);
    for (let y = 0; y < BOARD_H; y++) {
      expect(cellAt(forest, 4, y)).not.toBe("OBSTACLE");
      expect(cellAt(forest, 19, y)).not.toBe("OBSTACLE");
    }

    const hills = generateBattleMap(baseSpec({ seed: 55, terrain: "HILLS" }));
    expect(hills.cells.includes("HIGH_GROUND")).toBe(true);

    const tundra = generateBattleMap(baseSpec({ seed: 55, terrain: "TUNDRA" }));
    expect(tundra.cells.includes("BOG")).toBe(true);
  });

  it("reflects attackerTerrain on the left flank, river crossings with fords, roads/bridges, and walls/gates", () => {
    const mixed = generateBattleMap(
      baseSpec({ seed: 77, terrain: "FARMLAND", attackerTerrain: "DENSE_FOREST" })
    );
    let leftTrees = 0;
    for (let y = 0; y < BOARD_H; y++) {
      for (let x = 0; x <= 6; x++) {
        const f = cellAt(mixed, x, y);
        if (f === "WOODS" || f === "DENSE_WOODS") leftTrees++;
      }
    }
    expect(leftTrees).toBeGreaterThan(8);

    const river = generateBattleMap(baseSpec({ seed: 88, terrain: "FARMLAND", riverCrossing: true }));
    expect(river.cells.includes("DEEP_WATER")).toBe(true);
    expect(river.cells.includes("FORD")).toBe(true);
    expect(hasPassablePath(river.cells)).toBe(true);

    const bridged = generateBattleMap(
      baseSpec({ seed: 88, terrain: "FARMLAND", riverCrossing: true, hasRoad: true, fortificationPct: 25 })
    );
    expect(bridged.cells.includes("ROAD")).toBe(true);
    expect(bridged.cells.includes("WALL")).toBe(true);
    expect(bridged.cells.includes("GATE")).toBe(true);
    expect(hasPassablePath(bridged.cells)).toBe(true);
  });

  it("matches Rust WASM map generator bit-for-bit across 200 seeds including high-bit seeds", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));
    const rng = Xoshiro128StarStar.fromSeed(90210);
    for (let i = 0; i < 200; i++) {
      const seed = i < 20 ? (0x8000_0000 + i * 1_000_003) >>> 0 : rng.nextU32();
      const terrain = ALL_TERRAINS[rng.nextU32() % ALL_TERRAINS.length]!;
      const attackerTerrain =
        i % 3 === 0 ? ALL_TERRAINS[rng.nextU32() % ALL_TERRAINS.length]! : undefined;
      const spec: BattleMapSpec = {
        seed,
        terrain,
        attackerElevation: 1 + (rng.nextU32() % 3),
        defenderElevation: 1 + (rng.nextU32() % 3),
        riverCrossing: i % 4 === 0,
        fortificationPct: i % 5 === 0 ? 10 + (rng.nextU32() % 35) : 0,
        ...(attackerTerrain ? { attackerTerrain } : {}),
        hasRoad: i % 3 === 1,
        riverBehindDefender: i % 7 === 0
      };
      const tsMap = generateBattleMap(spec);
      const wasmMap = sim.generateBattleMap(spec);
      expect(wasmMap).toEqual(tsMap);
    }
  });

  it("has strictly symmetric line of sight blocked by DENSE_WOODS and OBSTACLE but not WALL or DEEP_WATER", () => {
    const cells: CellFeature[] = Array(BOARD_W * BOARD_H).fill("OPEN");
    const map = { width: BOARD_W, height: BOARD_H, cells };
    const set = (x: number, y: number, f: CellFeature) => {
      cells[y * BOARD_W + x] = f;
    };

    expect(cellBlocksLos("DENSE_WOODS")).toBe(true);
    expect(cellBlocksLos("OBSTACLE")).toBe(true);
    expect(cellBlocksLos("WALL")).toBe(false);
    expect(cellBlocksLos("DEEP_WATER")).toBe(false);
    expect(cellBlocksLos("WOODS")).toBe(false);

    set(10, 5, "DENSE_WOODS");
    expect(hasBattleLineOfSight(map, 6, 5, 14, 5)).toBe(false);
    expect(hasBattleLineOfSight(map, 14, 5, 6, 5)).toBe(false);
    // Shooting into or out of edge cell is allowed
    expect(hasBattleLineOfSight(map, 6, 5, 10, 5)).toBe(true);
    expect(hasBattleLineOfSight(map, 10, 5, 14, 5)).toBe(true);

    set(10, 5, "WALL");
    expect(hasBattleLineOfSight(map, 6, 5, 14, 5)).toBe(true);

    // Exhaustive symmetry check on an obstacle-rich map
    const m = generateBattleMap(baseSpec({ seed: 31415, terrain: "MOUNTAINS", riverCrossing: true }));
    for (let y1 = 0; y1 < BOARD_H; y1 += 2) {
      for (let x1 = 0; x1 < BOARD_W; x1 += 3) {
        for (let y2 = 1; y2 < BOARD_H; y2 += 3) {
          for (let x2 = 2; x2 < BOARD_W; x2 += 4) {
            expect(hasBattleLineOfSight(m, x1, y1, x2, y2)).toBe(hasBattleLineOfSight(m, x2, y2, x1, y1));
          }
        }
      }
    }
  });

  it("rejects deploying on impassable mid-board ambush cells", () => {
    const input = landInput({
      seed: 12,
      terrain: "DENSE_FOREST",
      riverCrossing: true,
      attackerDoctrine: "FOREST_AMBUSH",
      defenderDoctrine: "SHIELD_WALL"
    });
    const map = generateBattleMap(input);
    const waterIdx = map.cells.findIndex((c) => c === "DEEP_WATER");
    expect(waterIdx).toBeGreaterThanOrEqual(0);
    const wx = waterIdx % BOARD_W;
    const wy = Math.floor(waterIdx / BOARD_W);
    expect(() =>
      deployLandBattle({
        ...input,
        attackers: [reg("a1", "HIRD_WARRIORS", { x: wx, y: wy })]
      })
    ).toThrow(/impassable/i);
  });
});

describe("WASM terrain combat mechanics", () => {
  it("grants HIGH_GROUND +1 bow range (distance 8 shot), strict woods arrow cover, and DenseWoods LOS blocking", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));

    // Find a HILLS map with a HIGH_GROUND cell at x=12, y and clear LOS to x=20, y (exact distance 8 = 7 + 1!)
    let highSeed = -1;
    let hy = -1;
    for (let s = 1; s < 500; s++) {
      const m = generateBattleMap(
        baseSpec({ seed: s, terrain: "HILLS", attackerElevation: 1, defenderElevation: 1 })
      );
      for (let y = 1; y < BOARD_H - 1; y++) {
        if (
          cellAt(m, 12, y) === "HIGH_GROUND" &&
          cellAt(m, 20, y) === "OPEN" &&
          hasBattleLineOfSight(m, 12, y, 20, y)
        ) {
          highSeed = s;
          hy = y;
          break;
        }
      }
      if (highSeed >= 0) break;
    }
    expect(highSeed).toBeGreaterThan(0);

    const highRes = sim.simulateLandBattle(
      landInput({
        seed: highSeed,
        terrain: "HILLS",
        attackerDoctrine: "SHIELD_WALL",
        defenderDoctrine: "SHIELD_WALL",
        attackers: [
          reg("a1", "ARCHERS", {
            count: 60,
            order: "SKIRMISH",
            x: 3,
            y: hy,
            reaction: "HOLD_GROUND",
            waypoints: [{ x: 12, y: hy }]
          })
        ],
        defenders: [
          reg("d1", "SPEARMEN", { count: 60, order: "HOLD", x: 20, y: hy, reaction: "HOLD_GROUND" })
        ]
      })
    );
    const shotAtDist8 = highRes.frames.some((f) => {
      const a1 = f.units?.find((u) => u.id === "a1");
      const d1 = f.units?.find((u) => u.id === "d1");
      if (!a1 || !d1 || a1.action !== "SHOOT") return false;
      return Math.max(Math.abs(a1.x - d1.x), Math.abs(a1.y - d1.y)) === 8;
    });
    expect(shotAtDist8).toBe(true);

    // Compare first-volley ranged casualties against defender on WOODS vs OPEN (strict reduction!)
    let woodsSeed = -1;
    let wy = -1;
    let openY = -1;
    for (let s = 1; s < 500; s++) {
      const m = generateBattleMap(baseSpec({ seed: s, terrain: "LIGHT_FOREST" }));
      wy = -1;
      openY = -1;
      for (let y = 0; y < BOARD_H; y++) {
        if (
          cellAt(m, 20, y) === "WOODS" &&
          cellAt(m, 17, y) === "OPEN" &&
          hasBattleLineOfSight(m, 17, y, 20, y)
        ) {
          wy = y;
        }
        if (
          cellAt(m, 20, y) === "OPEN" &&
          cellAt(m, 17, y) === "OPEN" &&
          hasBattleLineOfSight(m, 17, y, 20, y)
        ) {
          openY = y;
        }
      }
      if (wy >= 0 && openY >= 0) {
        woodsSeed = s;
        break;
      }
    }
    expect(woodsSeed).toBeGreaterThan(0);

    const inWoods = sim.simulateLandBattle(
      landInput({
        seed: woodsSeed,
        terrain: "LIGHT_FOREST",
        attackerDoctrine: "SHIELD_WALL",
        defenderDoctrine: "SHIELD_WALL",
        attackers: [
          reg("a1", "ARCHERS", {
            count: 80,
            maxCount: 80,
            order: "SKIRMISH",
            x: 3,
            y: wy,
            reaction: "HOLD_GROUND",
            waypoints: [{ x: 17, y: wy }]
          })
        ],
        defenders: [
          reg("d1", "SPEARMEN", { count: 80, maxCount: 80, order: "HOLD", x: 20, y: wy, reaction: "HOLD_GROUND" })
        ]
      })
    );
    const inOpen = sim.simulateLandBattle(
      landInput({
        seed: woodsSeed,
        terrain: "LIGHT_FOREST",
        attackerDoctrine: "SHIELD_WALL",
        defenderDoctrine: "SHIELD_WALL",
        attackers: [
          reg("a1", "ARCHERS", {
            count: 80,
            maxCount: 80,
            order: "SKIRMISH",
            x: 3,
            y: openY,
            reaction: "HOLD_GROUND",
            waypoints: [{ x: 17, y: openY }]
          })
        ],
        defenders: [
          reg("d1", "SPEARMEN", { count: 80, maxCount: 80, order: "HOLD", x: 20, y: openY, reaction: "HOLD_GROUND" })
        ]
      })
    );
    const woodsFirstVolley = inWoods.frames.find((f) => f.defenderLosses > 0);
    const openFirstVolley = inOpen.frames.find((f) => f.defenderLosses > 0);
    expect(woodsFirstVolley).toBeDefined();
    expect(openFirstVolley).toBeDefined();
    expect(woodsFirstVolley!.defenderLosses).toBeLessThan(openFirstVolley!.defenderLosses);

    // DenseWoods LOS blocking in live sim: archer cannot fire through a DenseWoods cell
    let losSeed = -1;
    let losY = -1;
    for (let s = 1; s < 500; s++) {
      const m = generateBattleMap(baseSpec({ seed: s, terrain: "DENSE_FOREST" }));
      for (let y = 1; y < BOARD_H - 1; y++) {
        if (
          cellAt(m, 14, y) === "OPEN" &&
          cellAt(m, 20, y) === "OPEN" &&
          !hasBattleLineOfSight(m, 14, y, 20, y)
        ) {
          losSeed = s;
          losY = y;
          break;
        }
      }
      if (losSeed >= 0) break;
    }
    expect(losSeed).toBeGreaterThan(0);
    const losMap = generateBattleMap(baseSpec({ seed: losSeed, terrain: "DENSE_FOREST" }));
    const losRes = sim.simulateLandBattle(
      landInput({
        seed: losSeed,
        terrain: "DENSE_FOREST",
        attackerDoctrine: "SHIELD_WALL",
        defenderDoctrine: "SHIELD_WALL",
        attackers: [
          reg("a1", "ARCHERS", {
            count: 60,
            order: "SKIRMISH",
            x: 3,
            y: losY,
            reaction: "HOLD_GROUND",
            waypoints: [{ x: 14, y: losY }]
          })
        ],
        defenders: [
          reg("d1", "SPEARMEN", { count: 60, order: "HOLD", x: 20, y: losY, reaction: "HOLD_GROUND" })
        ]
      })
    );
    for (const f of losRes.frames) {
      const a1 = f.units?.find((u) => u.id === "a1");
      const d1 = f.units?.find((u) => u.id === "d1");
      if (a1?.action === "SHOOT" && d1) {
        expect(hasBattleLineOfSight(losMap, a1.x, a1.y, d1.x, d1.y)).toBe(true);
      }
    }

    // Reject targetId > 64 bytes in WASM as well as TS
    expect(() =>
      sim.simulateLandBattle(
        landInput({
          attackers: [reg("a1", "ARCHERS", { targetId: "t".repeat(65) })]
        })
      )
    ).toThrow(/targetId/i);
  });

  it("allows slow ShieldWall Huskarls to cross high-cost terrain and pathfind through fords and gates", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));
    const riverWall = sim.simulateLandBattle(
      landInput({
        seed: 73,
        terrain: "TUNDRA",
        riverCrossing: true,
        fortificationPct: 25,
        attackerDoctrine: "SHIELD_WALL",
        defenderDoctrine: "SHIELD_WALL",
        attackers: [
          reg("a1", "HUSKARLS", { count: 80, maxCount: 80, order: "FLANK" }),
          reg("a2", "HIRD_WARRIORS", { count: 80, maxCount: 80, order: "FLANK" })
        ],
        defenders: [reg("d1", "SPEARMEN", { count: 60, maxCount: 60, order: "HOLD" })]
      })
    );
    // Huskarls must actually cross the river & bog and engage through the gate instead of freezing
    expect(riverWall.attackerCasualties + riverWall.defenderCasualties).toBeGreaterThan(0);
    // Verify no unit ever stepped on an impassable cell
    const map = generateBattleMap({
      seed: 73,
      terrain: "TUNDRA",
      attackerElevation: 1,
      defenderElevation: 1,
      riverCrossing: true,
      fortificationPct: 25
    });
    for (const f of riverWall.frames) {
      for (const u of f.units ?? []) {
        if (!u.fled) {
          expect(cellPassable(cellAt(map, u.x, u.y))).toBe(true);
        }
      }
    }
  });
});
