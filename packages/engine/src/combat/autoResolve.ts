import { Xoshiro128StarStar } from "../prng.js";
import { computeWarbandPower } from "../systems/warbands.js";
import type { CombatRegimentInput, LandBattleInput, LandBattleResult, RegimentOutcome } from "./types.js";

const ROLL_BASE = 85;
const ROLL_SPAN = 31;
const LOSER_LOSS_PCT = 45;
const WINNER_LOSS_AT_PARITY_PCT = 35;
const RIVER_CROSSING_ATTACK_PCT = 80;
const ELEVATION_DEFENSE_PCT = 10;
const AMBUSH_ATTACK_BONUS_PCT = 25;
const FORCED_MARCH_EXHAUSTED_DEFENSE_PCT = 80;

export function computeBattleStrengths(input: LandBattleInput): { attacker: number; defender: number } {
  const ambushTerrain =
    input.terrain === "DENSE_FOREST" ||
    (input.attackerAmbushStance === true &&
      (input.terrain === "LIGHT_FOREST" || input.terrain === "HILLS"));
  const ambushPct =
    input.attackerDoctrine === "FOREST_AMBUSH" && ambushTerrain ? AMBUSH_ATTACK_BONUS_PCT : 0;
  const attacker = Math.floor(
    (computeWarbandPower({ regiments: input.attackers }) *
      (input.riverCrossing ? RIVER_CROSSING_ATTACK_PCT : 100) *
      (100 + ambushPct)) /
      10_000
  );
  const heightPct = input.defenderElevation > input.attackerElevation ? ELEVATION_DEFENSE_PCT : 0;
  const exhaustedScale = input.defenderExhausted === true ? FORCED_MARCH_EXHAUSTED_DEFENSE_PCT : 100;
  const defender = Math.floor(
    (computeWarbandPower({ regiments: input.defenders }) *
      (100 + input.fortificationPct + heightPct) *
      (100 - input.defenderRationPenaltyPct) *
      exhaustedScale) /
      1_000_000
  );
  return { attacker: Math.max(1, attacker), defender: Math.max(1, defender) };
}

function outcomes(
  regiments: readonly CombatRegimentInput[],
  lossPct: number,
  won: boolean
): RegimentOutcome[] {
  const result = regiments.map((r) => {
    const scaled = r.count * lossPct;
    const loss = won ? Math.floor(scaled / 100) : Math.ceil(scaled / 100);
    return {
      id: r.id,
      remainingCount: r.count - loss,
      kills: 0,
      xpGained: won ? 8 : 4,
      routed: false,
      remainingStaminaBp: 10_000,
      remainingMoraleBp: 10_000
    };
  });
  if (won && result.every((r) => r.remainingCount === 0)) {
    result[0] = { ...result[0]!, remainingCount: 1 };
  }
  return result;
}

export function autoResolveLandBattle(input: LandBattleInput): LandBattleResult {
  const rng = Xoshiro128StarStar.fromSeed(input.seed >>> 0);
  const strengths = computeBattleStrengths(input);
  const attack = strengths.attacker * (ROLL_BASE + rng.nextInt(ROLL_SPAN));
  const defense = strengths.defender * (ROLL_BASE + rng.nextInt(ROLL_SPAN));
  const attackerWon = attack > defense;
  const edge = attackerWon ? defense / attack : attack / defense;
  const winnerLossPct = Math.floor(WINNER_LOSS_AT_PARITY_PCT * edge * edge);

  const attackers = outcomes(input.attackers, attackerWon ? winnerLossPct : LOSER_LOSS_PCT, attackerWon);
  const defenders = outcomes(input.defenders, attackerWon ? LOSER_LOSS_PCT : winnerLossPct, !attackerWon);
  const casualties = (before: readonly CombatRegimentInput[], after: readonly RegimentOutcome[]) =>
    before.reduce((sum, r, i) => sum + r.count - after[i]!.remainingCount, 0);

  return {
    winner: attackerWon ? "ATTACKER" : "DEFENDER",
    ticks: 1,
    attackerCasualties: casualties(input.attackers, attackers),
    defenderCasualties: casualties(input.defenders, defenders),
    skippedOpeningVolley: false,
    attackers,
    defenders,
    frames: []
  };
}
