import { describe, expect, it } from "vitest";
import {
  applyCommand,
  applyTurnBatch,
  createInitialState,
  DILEMMA_BY_ID,
  HexMap,
  TWIN_FJORDS_MAP,
  type GameCommand,
  type GameState
} from "../index.js";

function runM6Sim(seed: number, turns: number): { hash: string; resolvedDilemmas: number; durationMs: number } {
  const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);
  let state: GameState = createInitialState(
    {
      seed,
      mapId: TWIN_FJORDS_MAP.id,
      factions: [
        { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
        { id: "clan-astrid", name: "Clan Astrid", isHuman: false }
      ]
    },
    map
  );
  state = applyCommand(
    state,
    { type: "SET_CULT_FOCUS", factionId: "clan-bjorn", cult: "ODIN" },
    map
  ).state;

  let resolvedDilemmas = 0;
  let lastHash = "";
  const t0 = performance.now();

  for (let i = 0; i < turns; i++) {
    const commands: GameCommand[] = [];
    for (const f of state.factions) {
      const pending = f.pendingDilemmas[0];
      if (pending) {
        const spec = DILEMMA_BY_ID[pending.dilemmaId];
        if (spec) {
          const opt =
            spec.options.find(
              (o) =>
                (o.costSilver === undefined || f.treasury.silver >= o.costSilver) &&
                (!o.requiresNonChristian || f.religion.faithPath !== "CHRISTIAN")
            ) ?? spec.options[0]!;
          commands.push({
            type: "RESOLVE_DILEMMA",
            factionId: f.id,
            instanceId: pending.instanceId,
            optionId: opt.id
          });
          resolvedDilemmas++;
        }
      }
    }
    const res = applyTurnBatch(state, { turn: state.turn, commands }, map);
    state = res.state;
    lastHash = res.stateHash;
  }

  const durationMs = performance.now() - t0;
  return { hash: lastHash, resolvedDilemmas, durationMs };
}

describe("M6 Religion & Dilemma Performance Guard", () => {
  it("runs 50 consecutive turns with cult, Christian arrival, dilemmas & delayed consequences under 200 ms with deterministic parity", () => {
    // Warmup JIT
    runM6Sim(6600, 10);

    const runA = runM6Sim(6601, 50);
    const runB = runM6Sim(6601, 50);

    expect(runA.hash).toBe(runB.hash);
    expect(runA.resolvedDilemmas).toBeGreaterThanOrEqual(6);
    expect(Math.min(runA.durationMs, runB.durationMs)).toBeLessThan(200);
  });
});
