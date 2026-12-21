import { describe, expect, it } from "vitest";
import {
  applyTurnBatch,
  createInitialState,
  HexMap,
  isLandPassable,
  TsBotPlanner,
  TWIN_FJORDS_MAP,
  type BotPersonality,
  type GameState,
  type MapDefinition,
  type StartPosition
} from "../index.js";

function buildMultiBotMap(startCount: number): HexMap {
  const baseDef = TWIN_FJORDS_MAP;
  const baseMap = HexMap.fromDefinition(baseDef);
  const starts: StartPosition[] = [...baseDef.starts];
  const used = new Set(starts.map((s) => `${s.q},${s.r}`));

  // Pick additional well-spaced passable land tiles deterministically for 6-8 bot soak/perf tests
  for (const tile of baseMap.tiles) {
    if (starts.length >= startCount) break;
    if (!isLandPassable(tile) || tile.terrain === "MOUNTAINS") continue;
    const key = `${tile.q},${tile.r}`;
    if (used.has(key)) continue;
    const tooClose = starts.some(
      (s) => Math.max(Math.abs(s.q - tile.q), Math.abs(s.r - tile.r), Math.abs(s.q + s.r - tile.q - tile.r)) < 5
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
    id: `twin-fjords-${startCount}p`,
    starts
  };
  return HexMap.fromDefinition(def);
}

interface SoakStats {
  readonly state: GameState;
  readonly finalHash: string;
  readonly warsDeclaredBy: Record<string, number>;
  readonly raidsAndSiegesBy: Record<string, number>;
  readonly tradePactsProposedBy: Record<string, number>;
  readonly covertOpsBy: Record<string, number>;
  readonly constructionsBy: Record<string, number>;
}

function runSixBotSoak(seed: number, turns: number): SoakStats {
  const map = buildMultiBotMap(6);
  const planner = new TsBotPlanner();
  const botRoster: ReadonlyArray<{ id: string; name: string; botPersonality: BotPersonality }> = [
    { id: "bot-berserker-1", name: "Ivar Bloodaxe", botPersonality: "BERSERKER_RAIDER" },
    { id: "bot-berserker-2", name: "Ragnar Wolf", botPersonality: "BERSERKER_RAIDER" },
    { id: "bot-opportunist", name: "Loki's Hand", botPersonality: "CUNNING_OPPORTUNIST" },
    { id: "bot-merchant", name: "Astrid Goldship", botPersonality: "MERCHANT_JARL" },
    { id: "bot-builder", name: "Torsten Stonewall", botPersonality: "STEADFAST_BUILDER" },
    { id: "bot-zealot", name: "Sigurd Crossbearer", botPersonality: "FAITH_ZEALOT" }
  ];

  let state = createInitialState(
    {
      seed,
      mapId: map.id,
      factions: botRoster.map((b) => ({
        id: b.id,
        name: b.name,
        isHuman: false,
        botPersonality: b.botPersonality
      }))
    },
    map
  );

  const warsDeclaredBy: Record<string, number> = {};
  const raidsAndSiegesBy: Record<string, number> = {};
  const tradePactsProposedBy: Record<string, number> = {};
  const covertOpsBy: Record<string, number> = {};
  const constructionsBy: Record<string, number> = {};
  for (const b of botRoster) {
    warsDeclaredBy[b.id] = 0;
    raidsAndSiegesBy[b.id] = 0;
    tradePactsProposedBy[b.id] = 0;
    covertOpsBy[b.id] = 0;
    constructionsBy[b.id] = 0;
  }

  let finalHash = "";
  for (let t = 0; t < turns; t++) {
    const commands = planner.planAllBotsTurn(state, map);
    for (const cmd of commands) {
      if (cmd.type === "DECLARE_WAR") {
        warsDeclaredBy[cmd.factionId] = (warsDeclaredBy[cmd.factionId] ?? 0) + 1;
      } else if (cmd.type === "PILLAGE_SETTLEMENT" || cmd.type === "START_SIEGE") {
        raidsAndSiegesBy[cmd.factionId] = (raidsAndSiegesBy[cmd.factionId] ?? 0) + 1;
      } else if (cmd.type === "PROPOSE_TREATY" && (cmd.treaty === "TRADE_PACT" || cmd.treaty === "NAP")) {
        tradePactsProposedBy[cmd.factionId] = (tradePactsProposedBy[cmd.factionId] ?? 0) + 1;
      } else if (cmd.type === "EXECUTE_COVERT_OP") {
        covertOpsBy[cmd.factionId] = (covertOpsBy[cmd.factionId] ?? 0) + 1;
      } else if (cmd.type === "START_CONSTRUCTION") {
        constructionsBy[cmd.factionId] = (constructionsBy[cmd.factionId] ?? 0) + 1;
      }
    }
    const res = applyTurnBatch(state, { turn: state.turn, commands }, map);
    state = res.state;
    finalHash = res.stateHash;
  }

  return {
    state,
    finalHash,
    warsDeclaredBy,
    raidsAndSiegesBy,
    tradePactsProposedBy,
    covertOpsBy,
    constructionsBy
  };
}

describe("M7 50-Turn Headless 6-Bot Soak Test", () => {
  it("completes 50 turns with 0 crashes/softlocks, identical deterministic replay hash, and measurable personality divergence", () => {
    const runA = runSixBotSoak(7777, 50);
    const runB = runSixBotSoak(7777, 50);

    // Deterministic replay parity across 50 simultaneous 6-bot turns
    expect(runA.finalHash).toBe(runB.finalHash);
    expect(runA.state.turn).toBe(51);

    // Measurable personality divergence:
    // 1. Berserker Raider wars/raids > Merchant Jarl
    const berserkerAggression =
      (runA.warsDeclaredBy["bot-berserker-1"] ?? 0) +
      (runA.raidsAndSiegesBy["bot-berserker-1"] ?? 0) +
      (runA.warsDeclaredBy["bot-berserker-2"] ?? 0) +
      (runA.raidsAndSiegesBy["bot-berserker-2"] ?? 0);
    const merchantAggression =
      (runA.warsDeclaredBy["bot-merchant"] ?? 0) + (runA.raidsAndSiegesBy["bot-merchant"] ?? 0);
    expect(berserkerAggression).toBeGreaterThan(merchantAggression);

    // 2. Merchant Jarl trade/NAP proposals > Berserker Raider
    const merchantTrade = runA.tradePactsProposedBy["bot-merchant"] ?? 0;
    const berserkerTrade =
      (runA.tradePactsProposedBy["bot-berserker-1"] ?? 0) +
      (runA.tradePactsProposedBy["bot-berserker-2"] ?? 0);
    expect(merchantTrade).toBeGreaterThan(berserkerTrade);

    // 3. Cunning Opportunist runs covert ops
    expect(runA.covertOpsBy["bot-opportunist"] ?? 0).toBeGreaterThanOrEqual(1);

    // 4. Steadfast Builder actively develops its hold
    expect(runA.constructionsBy["bot-builder"] ?? 0).toBeGreaterThanOrEqual(2);

    // 5. Faith Zealot chooses an assertive faith path (CHRISTIAN or RESIST_NORSE, not SYNCRETIC)
    const zealot = runA.state.factions.find((f) => f.id === "bot-zealot")!;
    expect(["CHRISTIAN", "RESIST_NORSE"]).toContain(zealot.religion.faithPath);
  });
});
