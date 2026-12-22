import { describe, expect, it } from "vitest";
import {
  applyTurnBatch,
  createInitialState,
  HexMap,
  isLandPassable,
  TsBotPlanner,
  TWIN_FJORDS_MAP,
  type BotPersonality,
  type MapDefinition,
  type StartPosition
} from "../index.js";

const EIGHT_BOT_PERSONALITIES: readonly BotPersonality[] = [
  "BERSERKER_RAIDER",
  "CUNNING_OPPORTUNIST",
  "MERCHANT_JARL",
  "STEADFAST_BUILDER",
  "FAITH_ZEALOT",
  "BERSERKER_RAIDER",
  "MERCHANT_JARL",
  "CUNNING_OPPORTUNIST"
];

function buildEightBotMap(): HexMap {
  const baseDef = TWIN_FJORDS_MAP;
  const baseMap = HexMap.fromDefinition(baseDef);
  const starts: StartPosition[] = [...baseDef.starts];
  const used = new Set(starts.map((s) => `${s.q},${s.r}`));

  for (const tile of baseMap.tiles) {
    if (starts.length >= 8) break;
    if (!isLandPassable(tile) || tile.terrain === "MOUNTAINS") continue;
    const key = `${tile.q},${tile.r}`;
    if (used.has(key)) continue;
    const tooClose = starts.some(
      (s) => Math.max(Math.abs(s.q - tile.q), Math.abs(s.r - tile.r), Math.abs(s.q + s.r - tile.q - tile.r)) < 4
    );
    if (tooClose) continue;
    used.add(key);
    starts.push({
      slot: starts.length,
      q: tile.q,
      r: tile.r,
      name: `Hold ${starts.length + 1}`
    });
  }

  const def: MapDefinition = {
    ...baseDef,
    id: "twin-fjords-8p",
    starts
  };
  return HexMap.fromDefinition(def);
}

describe("M7 8-Bot Simultaneous Turn AI Performance Guard (< 300 ms Rust/WASM escalation gate)", () => {
  it("completes a 120-turn 8-bot soak with identical final hashes and turns under 300 ms", () => {
    const map = buildEightBotMap();
    const planner = new TsBotPlanner();
    const runSoak = (seed: number, turns: number) => {
      let state = createInitialState(
        {
          seed,
          mapId: map.id,
          factions: EIGHT_BOT_PERSONALITIES.map((p, idx) => ({
            id: `bot-${idx + 1}`,
            name: `Clan ${idx + 1}`,
            isHuman: false,
            botPersonality: p
          }))
        },
        map
      );
      let maxTurnMs = 0;
      let lastHash = "";
      for (let t = 0; t < turns; t++) {
        const t0 = performance.now();
        const cmds = planner.planAllBotsTurn(state, map);
        const res = applyTurnBatch(state, { turn: state.turn, commands: cmds }, map, { skipInvalidCommands: true });
        maxTurnMs = Math.max(maxTurnMs, performance.now() - t0);
        state = res.state;
        lastHash = res.stateHash;
      }
      return { maxTurnMs, lastHash };
    };

    const first = runSoak(9100, 120);
    const second = runSoak(9100, 120);

    expect(second.lastHash).toBe(first.lastHash);
    expect(first.maxTurnMs).toBeLessThan(300);
  });

  it("plans and resolves 8 simultaneous bots under 300 ms per turn with deterministic parity", () => {
    const map = buildEightBotMap();
    const planner = new TsBotPlanner();

    const runBench = (seed: number, turns: number) => {
      let state = createInitialState(
        {
          seed,
          mapId: map.id,
          factions: EIGHT_BOT_PERSONALITIES.map((p, idx) => ({
            id: `bot-${idx + 1}`,
            name: `Clan ${idx + 1}`,
            isHuman: false,
            botPersonality: p
          }))
        },
        map
      );
      let maxTurnMs = 0;
      let totalMs = 0;
      let lastHash = "";
      for (let t = 0; t < turns; t++) {
        const t0 = performance.now();
        const cmds = planner.planAllBotsTurn(state, map);
        const res = applyTurnBatch(state, { turn: state.turn, commands: cmds }, map);
        const elapsed = performance.now() - t0;
        if (elapsed > maxTurnMs) maxTurnMs = elapsed;
        totalMs += elapsed;
        state = res.state;
        lastHash = res.stateHash;
      }
      return { maxTurnMs, avgTurnMs: totalMs / turns, lastHash };
    };

    // Warmup JIT
    runBench(7800, 5);

    const runA = runBench(7801, 20);
    const runB = runBench(7801, 20);

    expect(runA.lastHash).toBe(runB.lastHash);
    expect(runA.maxTurnMs).toBeLessThan(300);
    expect(runA.avgTurnMs).toBeLessThan(150);
  });
});
