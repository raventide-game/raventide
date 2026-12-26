import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  applyBotBattlePlan,
  cellAt,
  cellPassable,
  deployLandBattle,
  generateBattleMap,
  loadSimWasm,
  type CombatRegimentInput,
  type LandBattleInput
} from "../index.js";

const engineRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const wasmPath = path.join(engineRoot, "wasm", "raventide_sim_wasm.wasm");

function reg(
  id: string,
  kind: CombatRegimentInput["kind"],
  extra: Partial<CombatRegimentInput> = {}
): CombatRegimentInput {
  return { id, kind, count: 60, maxCount: 60, xp: 40, gearTier: 0, order: "FLANK", ...extra };
}

function battle(extra: Partial<LandBattleInput> = {}): LandBattleInput {
  return {
    seed: 17,
    terrain: "FARMLAND",
    season: "Summer",
    attackerElevation: 1,
    defenderElevation: 1,
    riverCrossing: false,
    fortificationPct: 0,
    defenderRationPenaltyPct: 0,
    attackerDoctrine: "SHIELD_WALL",
    defenderDoctrine: "SHIELD_WALL",
    attackers: [reg("a1", "HIRD_WARRIORS")],
    defenders: [reg("d1", "HIRD_WARRIORS", { order: "HOLD" })],
    ...extra
  };
}

describe("Pre-battle planning: routes, priority targets, and unit reactions", () => {
  it("follows plotted waypoints before turning toward the enemy", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));
    const input = battle({
      seed: 21,
      terrain: "FARMLAND",
      attackers: [
        reg("a1", "HIRD_WARRIORS", {
          x: 3,
          y: 5,
          reaction: "ENGAGE_NEAREST",
          waypoints: [
            { x: 9, y: 1 },
            { x: 16, y: 1 }
          ]
        })
      ],
      defenders: [reg("d1", "SPEARMEN", { x: 20, y: 6, order: "HOLD", reaction: "HOLD_GROUND" })]
    });

    const res = sim.simulateLandBattle(input);
    const a1Frames = res.frames
      .map((f) => f.units?.find((u) => u.id === "a1"))
      .filter((u): u is NonNullable<typeof u> => u !== undefined);
    // Unit must travel northward along the plotted flanking route (reaching y <= 2) before closing on d1
    expect(a1Frames.some((u) => u.y <= 2 && u.x >= 7)).toBe(true);
    // And eventually reach d1 and fight
    expect(res.attackerCasualties + res.defenderCasualties).toBeGreaterThan(0);
  });

  it("archers prioritize their assigned targetId over a closer enemy", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));
    const input = battle({
      seed: 33,
      terrain: "FARMLAND",
      attackers: [
        reg("a1", "ARCHERS", {
          x: 3,
          y: 5,
          order: "SKIRMISH",
          reaction: "HOLD_GROUND",
          targetId: "d-far"
        })
      ],
      defenders: [
        reg("d-near", "SPEARMEN", { x: 20, y: 5, order: "HOLD", reaction: "HOLD_GROUND" }),
        reg("d-far", "HUSKARLS", { x: 21, y: 6, order: "HOLD", reaction: "HOLD_GROUND" })
      ]
    });

    // Place archer within range of both enemies (by advancing via waypoint to x=14, y=5)
    const inRangeInput = battle({
      ...input,
      attackers: [
        reg("a1", "ARCHERS", {
          x: 3,
          y: 5,
          order: "SKIRMISH",
          reaction: "ENGAGE_NEAREST",
          targetId: "d-far",
          waypoints: [{ x: 14, y: 5 }]
        })
      ]
    });
    const res = sim.simulateLandBattle(inRangeInput);
    const firstShot = res.frames
      .map((f) => f.units?.find((u) => u.id === "a1"))
      .find((u) => u?.action === "SHOOT");
    expect(firstShot?.target).toBe("d-far");
  });

  it("PRESS_TARGET ignores side enemies to drive for the assigned target, yet fights chokepoint blockers", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));
    const flankBypass = battle({
      seed: 44,
      terrain: "FARMLAND",
      attackers: [
        reg("a1", "HIRD_WARRIORS", {
          x: 3,
          y: 5,
          reaction: "PRESS_TARGET",
          targetId: "d-arch"
        })
      ],
      defenders: [
        reg("d-decoy", "SPEARMEN", { x: 20, y: 1, order: "HOLD", reaction: "HOLD_GROUND" }),
        reg("d-arch", "ARCHERS", { x: 21, y: 7, order: "HOLD", reaction: "HOLD_GROUND" })
      ]
    });
    const res = sim.simulateLandBattle(flankBypass);
    const firstMelee = res.frames
      .map((f) => f.units?.find((u) => u.id === "a1"))
      .find((u) => u?.action === "MELEE");
    expect(firstMelee?.target).toBe("d-arch");

    // Chokepoint test: fortified wall with Spearmen holding gate; PRESS_TARGET aimed behind must fight blocker, not stall
    const choke = battle({
      seed: 45,
      terrain: "SETTLEMENT",
      fortificationPct: 25,
      attackers: [
        reg("a1", "HIRD_WARRIORS", {
          x: 3,
          y: 4,
          reaction: "PRESS_TARGET",
          targetId: "d-back"
        })
      ],
      defenders: [
        reg("d-gate1", "SPEARMEN", { x: 20, y: 3, order: "HOLD", reaction: "HOLD_GROUND" }),
        reg("d-gate2", "SPEARMEN", { x: 20, y: 4, order: "HOLD", reaction: "HOLD_GROUND" }),
        reg("d-back", "ARCHERS", { x: 22, y: 4, order: "HOLD", reaction: "HOLD_GROUND" })
      ]
    });
    const chokeRes = sim.simulateLandBattle(choke);
    expect(chokeRes.attackerCasualties + chokeRes.defenderCasualties).toBeGreaterThan(0);
  });

  it("CHARGE_IN_REACH triggers charging burst on melee within 5 cells and does not charge ranged archers with arrows", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));
    const meleeCharge = battle({
      seed: 51,
      terrain: "FARMLAND",
      attackerDoctrine: "SHIELD_WALL",
      defenderDoctrine: "SHIELD_WALL",
      attackers: [
        reg("a1", "HIRD_WARRIORS", { x: 3, y: 5, reaction: "CHARGE_IN_REACH" })
      ],
      defenders: [
        reg("d1", "HIRD_WARRIORS", { x: 20, y: 5, order: "HOLD", reaction: "HOLD_GROUND" })
      ]
    });
    const res = sim.simulateLandBattle(meleeCharge);
    const chargingFrames = res.frames.filter(
      (f) => f.units?.find((u) => u.id === "a1")?.charging === true
    );
    expect(chargingFrames.length).toBeGreaterThan(0);

    // Ranged archers with CHARGE_IN_REACH must still shoot from range and not activate melee charge while holding arrows
    const archerTest = battle({
      seed: 52,
      terrain: "FARMLAND",
      attackers: [reg("a1", "ARCHERS", { x: 3, y: 5, order: "SKIRMISH", reaction: "CHARGE_IN_REACH" })],
      defenders: [reg("d1", "SPEARMEN", { x: 20, y: 5, order: "HOLD", reaction: "HOLD_GROUND" })]
    });
    const aRes = sim.simulateLandBattle(archerTest);
    const shotEarly = aRes.frames.slice(0, 6).some(
      (f) => f.units?.find((u) => u.id === "a1")?.action === "SHOOT"
    );
    expect(shotEarly).toBe(true);
    expect(
      aRes.frames.slice(0, 6).every((f) => f.units?.find((u) => u.id === "a1")?.charging !== true)
    ).toBe(true);
  });

  it("RETREAT_ON_CONTACT lets archers kite under ShieldWall and limits melee fallback to finite steps", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));
    const archerKite = battle({
      seed: 61,
      terrain: "FARMLAND",
      attackerDoctrine: "SHIELD_WALL",
      defenderDoctrine: "SHIELD_WALL",
      attackers: [
        reg("a1", "ARCHERS", { x: 3, y: 5, order: "SKIRMISH", reaction: "RETREAT_ON_CONTACT" })
      ],
      defenders: [
        reg("d1", "HUSKARLS", { x: 20, y: 5, order: "FLANK", reaction: "ENGAGE_NEAREST" })
      ]
    });
    const archerStatic = battle({
      ...archerKite,
      attackers: [
        reg("a1", "ARCHERS", { x: 3, y: 5, order: "SKIRMISH", reaction: "HOLD_GROUND" })
      ]
    });
    const rKite = sim.simulateLandBattle(archerKite);
    const rHold = sim.simulateLandBattle(archerStatic);
    expect(rKite.attackerCasualties).toBeLessThan(rHold.attackerCasualties);

    // Melee with RETREAT_ON_CONTACT falls back briefly then stands and fights (never infinite draw)
    const meleeRetreat = battle({
      seed: 62,
      terrain: "FARMLAND",
      attackers: [reg("a1", "HIRD_WARRIORS", { x: 3, y: 5, reaction: "RETREAT_ON_CONTACT" })],
      defenders: [reg("d1", "HIRD_WARRIORS", { x: 20, y: 5, reaction: "ENGAGE_NEAREST" })]
    });
    const rMelee = sim.simulateLandBattle(meleeRetreat);
    expect(rMelee.attackerCasualties + rMelee.defenderCasualties).toBeGreaterThan(0);
  });

  it("HOLD_GROUND marches to its final waypoint then holds anchor, and retaliates if shelled unanswered", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));
    const holdWaypoint = battle({
      seed: 71,
      terrain: "FARMLAND",
      attackers: [
        reg("a1", "SPEARMEN", {
          x: 3,
          y: 5,
          order: "HOLD",
          reaction: "HOLD_GROUND",
          waypoints: [{ x: 10, y: 5 }]
        })
      ],
      defenders: [
        reg("d1", "SPEARMEN", { x: 20, y: 5, order: "HOLD", reaction: "HOLD_GROUND" })
      ]
    });
    const res = sim.simulateLandBattle(holdWaypoint);
    const lastA1 = res.frames.at(-1)?.units?.find((u) => u.id === "a1");
    expect(lastA1).toBeDefined();
    expect(Math.abs((lastA1?.x ?? 0) - 10)).toBeLessThanOrEqual(1);
    expect(res.winner).toBe("DRAW");

    // Under sustained unanswered arrow fire, HOLD_GROUND melee eventually advances rather than dying passively
    const underFire = battle({
      seed: 72,
      terrain: "FARMLAND",
      attackers: [
        reg("a1", "ARCHERS", { x: 3, y: 5, count: 40, maxCount: 40, order: "SKIRMISH", reaction: "ENGAGE_NEAREST" })
      ],
      defenders: [
        reg("d1", "HUSKARLS", { x: 20, y: 5, count: 80, maxCount: 80, order: "HOLD", reaction: "HOLD_GROUND" })
      ]
    });
    const fireRes = sim.simulateLandBattle(underFire);
    const d1Moved = fireRes.frames.some((f) => {
      const u = f.units?.find((r) => r.id === "d1");
      return u !== undefined && u.x < 20;
    });
    expect(d1Moved).toBe(true);
  });

  it("AMBUSH_WAIT holds fire in woods until enemy closes to 4 cells, then springs with ambush bonus", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));
    // Find a DENSE_FOREST map with a WOODS/DENSE_WOODS cell at (20, y) and clear LOS at distance 4
    let seed = -1;
    let wy = 5;
    for (let s = 1; s < 300; s++) {
      const m = generateBattleMap({
        seed: s,
        terrain: "DENSE_FOREST",
        attackerElevation: 1,
        defenderElevation: 1,
        riverCrossing: false,
        fortificationPct: 0
      });
      for (let y = 2; y <= 9; y++) {
        const f = cellAt(m, 20, y);
        const mid1 = cellAt(m, 19, y);
        const mid2 = cellAt(m, 18, y);
        const mid3 = cellAt(m, 17, y);
        if (
          (f === "WOODS" || f === "DENSE_WOODS") &&
          mid1 !== "DENSE_WOODS" &&
          mid1 !== "OBSTACLE" &&
          mid2 !== "DENSE_WOODS" &&
          mid2 !== "OBSTACLE" &&
          mid3 !== "DENSE_WOODS" &&
          mid3 !== "OBSTACLE"
        ) {
          seed = s;
          wy = y;
          break;
        }
      }
      if (seed > 0) break;
    }
    expect(seed).toBeGreaterThan(0);

    const ambushRes = sim.simulateLandBattle(
      battle({
        seed,
        terrain: "DENSE_FOREST",
        attackers: [reg("a1", "HIRD_WARRIORS", { x: 3, y: wy, reaction: "ENGAGE_NEAREST" })],
        defenders: [reg("d1", "ARCHERS", { x: 20, y: wy, order: "HOLD", reaction: "AMBUSH_WAIT" })]
      })
    );
    const firstShotFrame = ambushRes.frames.find(
      (f) => f.units?.find((u) => u.id === "d1")?.action === "SHOOT"
    );
    expect(firstShotFrame).toBeDefined();
    const d1 = firstShotFrame!.units!.find((u) => u.id === "d1")!;
    const a1 = firstShotFrame!.units!.find((u) => u.id === "a1")!;
    const dist = Math.max(Math.abs(d1.x - a1.x), Math.abs(d1.y - a1.y));
    expect(dist).toBeLessThanOrEqual(4);

    // Compare first-shot volley impact from identical short range against non-ambush HOLD_GROUND
    const ambushShotIdx = ambushRes.frames.indexOf(firstShotFrame!);
    const prevMorale = ambushShotIdx > 0 ? ambushRes.frames[ambushShotIdx - 1]!.attackerMoraleBp : 7600;
    const ambushMoraleDrop = prevMorale - firstShotFrame!.attackerMoraleBp;
    expect(firstShotFrame!.attackerLosses).toBeGreaterThan(0);
    // Ambush ranged volley applies +200 additive shock on top of casualty morale loss
    expect(ambushMoraleDrop).toBeGreaterThanOrEqual(200);
  });

  it("AMBUSH_WAIT spotted and shot from afar breaks wait without gaining ambush shock bonus", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));
    // Find a LIGHT_FOREST map where (20, wy) is WOODS and x=14..19 at wy is passable with clear LOS
    let seed = -1;
    let wy = 5;
    for (let s = 1; s < 400; s++) {
      const m = generateBattleMap({
        seed: s,
        terrain: "LIGHT_FOREST",
        attackerElevation: 1,
        defenderElevation: 1,
        riverCrossing: false,
        fortificationPct: 0
      });
      for (let y = 2; y <= 9; y++) {
        if (cellAt(m, 20, y) !== "WOODS") continue;
        let clear = true;
        for (let x = 14; x <= 19; x++) {
          const f = cellAt(m, x, y);
          if (!cellPassable(f) || f === "DENSE_WOODS" || f === "OBSTACLE" || f === "WOODS") {
            clear = false;
            break;
          }
        }
        if (clear) {
          seed = s;
          wy = y;
          break;
        }
      }
      if (seed > 0) break;
    }
    expect(seed).toBeGreaterThan(0);

    // Scouts stop at x=15 (dist 5 -> spots WOODS at 3+2=5, outside AMBUSH_RANGED_TRIGGER=4),
    // while Archers stop at x=14 (dist 6) and shell d1 in the woods.
    const makeRun = (reaction: "AMBUSH_WAIT" | "HOLD_GROUND") =>
      sim.simulateLandBattle(
        battle({
          seed,
          terrain: "LIGHT_FOREST",
          attackerDoctrine: "SHIELD_WALL",
          defenderDoctrine: "SHIELD_WALL",
          attackers: [
            reg("a-scout", "SCOUTS", {
              x: 3,
              y: wy,
              count: 200,
              maxCount: 200,
              order: "HOLD",
              reaction: "HOLD_GROUND",
              waypoints: [{ x: 15, y: wy }]
            }),
            reg("a-bow", "ARCHERS", {
              x: 2,
              y: wy,
              count: 200,
              maxCount: 200,
              order: "HOLD",
              reaction: "HOLD_GROUND",
              waypoints: [{ x: 14, y: wy }]
            })
          ],
          defenders: [
            reg("d1", "ARCHERS", {
              x: 20,
              y: wy,
              count: 40,
              maxCount: 40,
              order: "HOLD",
              reaction
            })
          ]
        })
      );

    const ambushExposed = makeRun("AMBUSH_WAIT");
    const holdBaseline = makeRun("HOLD_GROUND");

    const d1FirstShotIdx = ambushExposed.frames.findIndex(
      (f) => f.units?.find((u) => u.id === "d1")?.action === "SHOOT"
    );
    expect(d1FirstShotIdx).toBeGreaterThan(0);
    // d1 must have taken arrow losses on an earlier tick (forced out by exposed_under_fire, not proximity)
    expect(ambushExposed.frames.slice(0, d1FirstShotIdx).some((f) => f.defenderLosses > 0)).toBe(true);
    const shotFrame = ambushExposed.frames[d1FirstShotIdx]!;
    const prevMorale = ambushExposed.frames[d1FirstShotIdx - 1]!.attackerMoraleBp;
    const moraleDrop = prevMorale - shotFrame.attackerMoraleBp;

    const baseFirstShotIdx = holdBaseline.frames.findIndex(
      (f) => f.units?.find((u) => u.id === "d1")?.action === "SHOOT"
    );
    expect(baseFirstShotIdx).toBeGreaterThan(0);
    const baseShotFrame = holdBaseline.frames[baseFirstShotIdx]!;
    const basePrevMorale = holdBaseline.frames[baseFirstShotIdx - 1]!.attackerMoraleBp;
    const baseMoraleDrop = basePrevMorale - baseShotFrame.attackerMoraleBp;

    // Without ambush bonus (+25% kills & +200 shock), exposed AMBUSH_WAIT matches baseline HOLD_GROUND
    expect(shotFrame.attackerLosses).toBeLessThanOrEqual(baseShotFrame.attackerLosses + 1);
    expect(moraleDrop).toBeLessThanOrEqual(baseMoraleDrop + 15);
  });

  it("latches HOLD_GROUND retaliation under intermittent kiting fire and blocks Hold+Advancing defense exploit", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));
    // Intermittent kiting archers vs HOLD_GROUND Huskarls: once hit twice, Huskarls latch and keep marching
    const latchRes = sim.simulateLandBattle(
      battle({
        seed: 78,
        terrain: "FARMLAND",
        attackerDoctrine: "HIT_AND_RUN",
        defenderDoctrine: "SHIELD_WALL",
        attackers: [
          reg("a1", "ARCHERS", { x: 3, y: 5, count: 40, maxCount: 40, order: "SKIRMISH", reaction: "RETREAT_ON_CONTACT" })
        ],
        defenders: [
          reg("d1", "HUSKARLS", { x: 20, y: 5, count: 80, maxCount: 80, order: "HOLD", reaction: "HOLD_GROUND" })
        ]
      })
    );
    const minDefX = Math.min(
      ...latchRes.frames
        .map((f) => f.units?.find((u) => u.id === "d1")?.x)
        .filter((x): x is number => x !== undefined)
    );
    expect(minDefX).toBeLessThan(16);

    // GroupOrder::HOLD paired with an advancing reaction (ENGAGE_NEAREST) must NOT grant Hold's -32% arrow reduction
    const holdExploit = sim.simulateLandBattle(
      battle({
        seed: 79,
        terrain: "FARMLAND",
        attackerDoctrine: "WEDGE_CHARGE",
        defenderDoctrine: "WEDGE_CHARGE",
        attackers: [reg("a1", "HIRD_WARRIORS", { x: 3, y: 5, order: "HOLD", reaction: "ENGAGE_NEAREST" })],
        defenders: [reg("d1", "ARCHERS", { x: 20, y: 5, order: "SKIRMISH", reaction: "HOLD_GROUND" })]
      })
    );
    const flankNormal = sim.simulateLandBattle(
      battle({
        seed: 79,
        terrain: "FARMLAND",
        attackerDoctrine: "WEDGE_CHARGE",
        defenderDoctrine: "WEDGE_CHARGE",
        attackers: [reg("a1", "HIRD_WARRIORS", { x: 3, y: 5, order: "FLANK", reaction: "ENGAGE_NEAREST" })],
        defenders: [reg("d1", "ARCHERS", { x: 20, y: 5, order: "SKIRMISH", reaction: "HOLD_GROUND" })]
      })
    );
    const exploitFirstHit = holdExploit.frames.find((f) => f.attackerLosses > 0);
    const normalFirstHit = flankNormal.frames.find((f) => f.attackerLosses > 0);
    expect(exploitFirstHit).toBeDefined();
    expect(normalFirstHit).toBeDefined();
    // Both take unmitigated arrow hits (no -32% Hold shield bonus while advancing)
    expect(exploitFirstHit!.attackerLosses).toBeGreaterThanOrEqual(normalFirstHit!.attackerLosses - 1);
  });

  it("CHARGE_IN_REACH lets slow Huskarls connect while charging and PRESS_TARGET works without targetId", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));
    const slowCharge = sim.simulateLandBattle(
      battle({
        seed: 83,
        terrain: "FARMLAND",
        attackerDoctrine: "SHIELD_WALL",
        defenderDoctrine: "SHIELD_WALL",
        attackers: [reg("a1", "HUSKARLS", { x: 3, y: 5, reaction: "CHARGE_IN_REACH" })],
        defenders: [reg("d1", "HUSKARLS", { x: 20, y: 5, order: "HOLD", reaction: "HOLD_GROUND" })]
      })
    );
    const chargedMeleeHit = slowCharge.frames.some((f) => {
      const u = f.units?.find((r) => r.id === "a1");
      return u?.action === "MELEE" && u.charging === true;
    });
    expect(chargedMeleeHit).toBe(true);

    // PRESS_TARGET without explicit targetId automatically targets enemy ranged and slips past side melee
    const autoPress = sim.simulateLandBattle(
      battle({
        seed: 84,
        terrain: "FARMLAND",
        attackers: [reg("a1", "HIRD_WARRIORS", { x: 3, y: 5, reaction: "PRESS_TARGET" })],
        defenders: [
          reg("d-melee", "SPEARMEN", { x: 20, y: 2, order: "HOLD", reaction: "HOLD_GROUND" }),
          reg("d-bows", "ARCHERS", { x: 21, y: 6, order: "HOLD", reaction: "HOLD_GROUND" })
        ]
      })
    );
    const firstMelee = autoPress.frames
      .map((f) => f.units?.find((u) => u.id === "a1"))
      .find((u) => u?.action === "MELEE");
    expect(firstMelee?.target).toBe("d-bows");
  });

  it("applyBotBattlePlan deploys onto passable terrain-smart cells and preserves GroupOrder", () => {
    const base = battle({
      seed: 91,
      terrain: "HILLS",
      fortificationPct: 20,
      defenders: [
        reg("d1", "SPEARMEN", { order: "FLANK", x: 21, y: 1, reaction: "CHARGE_IN_REACH", waypoints: [{ x: 10, y: 5 }], targetId: "a1" }),
        reg("d2", "ARCHERS", { order: "HOLD" })
      ]
    });
    const planned = applyBotBattlePlan(base, 1, "STEADFAST_BUILDER");
    const map = generateBattleMap(planned);
    expect(planned.defenders[0]!.order).toBe("HOLD");
    expect(planned.defenders[1]!.order).toBe("FOCUS_RANGED");
    expect(planned.defenders[0]!.waypoints).toBeUndefined();
    expect(planned.defenders[0]!.targetId).toBeUndefined();
    for (const d of planned.defenders) {
      expect(d.x).toBeDefined();
      expect(d.y).toBeDefined();
      expect(cellPassable(cellAt(map, d.x!, d.y!))).toBe(true);
    }
  });

  it("deployLandBattle and WASM validate waypoint limits, passability, and targetId length", async () => {
    const sim = await loadSimWasm(readFileSync(wasmPath));
    const tooMany = battle({
      attackers: [
        reg("a1", "HIRD_WARRIORS", {
          waypoints: [
            { x: 5, y: 5 },
            { x: 6, y: 5 },
            { x: 7, y: 5 },
            { x: 8, y: 5 },
            { x: 9, y: 5 }
          ]
        })
      ]
    });
    expect(() => deployLandBattle(tooMany)).toThrow(/more than 4/);

    const river = battle({ seed: 12, terrain: "FARMLAND", riverCrossing: true });
    const map = generateBattleMap(river);
    const wIdx = map.cells.findIndex((c) => c === "DEEP_WATER");
    const wx = wIdx % 24;
    const wy = Math.floor(wIdx / 24);
    expect(() =>
      deployLandBattle({
        ...river,
        attackers: [reg("a1", "HIRD_WARRIORS", { waypoints: [{ x: wx, y: wy }] })]
      })
    ).toThrow(/impassable/i);

    const emptyTarget = battle({ attackers: [reg("a1", "ARCHERS", { targetId: "" })] });
    const longTarget = battle({ attackers: [reg("a1", "ARCHERS", { targetId: "x".repeat(65) })] });
    expect(() => deployLandBattle(emptyTarget)).toThrow(/targetId/i);
    expect(() => deployLandBattle(longTarget)).toThrow(/targetId/i);
    expect(() => sim.simulateLandBattle(emptyTarget)).toThrow(/targetId/i);
    expect(() => sim.simulateLandBattle(longTarget)).toThrow(/targetId/i);
  });
});
