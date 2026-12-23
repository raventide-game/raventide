import { describe, expect, it } from "vitest";
import {
  applyTurnBatch,
  createInitialState,
  HexMap,
  TsBotPlanner,
  TWIN_FJORDS_MAP,
  VICTORY_TURN_LIMIT,
  type BotPersonality,
  type Settlement
} from "../index.js";

const PERSONALITIES: readonly BotPersonality[] = [
  "BERSERKER_RAIDER",
  "CUNNING_OPPORTUNIST",
  "MERCHANT_JARL",
  "STEADFAST_BUILDER"
];

function ownerSignature(settlements: readonly Settlement[]): string {
  return settlements
    .filter((s) => !s.kind)
    .map((s) => `${s.id}:${s.factionId}`)
    .join(",");
}

describe("M7 1v1 bot capture soak", () => {
  it("lets at least 90 percent of 1v1 bot games change a hold", () => {
    const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);
    let games = 0;
    let withoutCapture = 0;
    for (let a = 0; a < PERSONALITIES.length; a++) {
      for (let b = a + 1; b < PERSONALITIES.length; b++) {
        for (let seed = 1; seed <= 8; seed++) {
          const seated = seed % 2 === 1 ? [PERSONALITIES[a]!, PERSONALITIES[b]!] : [PERSONALITIES[b]!, PERSONALITIES[a]!];
          const factions = seated.map((botPersonality, i) => ({
            id: `bot${i}`,
            name: `Bot${i}`,
            isHuman: false,
            botPersonality
          }));
          let state = createInitialState({ seed, mapId: map.id, factions }, map);
          const initialOwners = ownerSignature(state.settlements);
          const planner = new TsBotPlanner();
          let captured = false;
          for (let t = 0; t < VICTORY_TURN_LIMIT && !captured; t++) {
            state = applyTurnBatch(
              state,
              { turn: state.turn, commands: planner.planAllBotsTurn(state, map) },
              map,
              { skipInvalidCommands: true }
            ).state;
            captured = ownerSignature(state.settlements) !== initialOwners;
          }
          games++;
          if (!captured) withoutCapture++;
        }
      }
    }
    expect(withoutCapture / games).toBeLessThan(0.1);
  }, 120_000);
});
