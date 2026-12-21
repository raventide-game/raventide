use crate::combat::types::{
    BattleWinner, DistanceBand, NavalBattleInput, NavalBattleResult, NavalEnvironment,
    NavalShipInput, NavalShipOutcome, NavalTactic, ReplayFrame, SeasonKind, ShipClass,
};
use crate::combat::MAX_SHIPS_PER_SIDE;
use crate::prng::Xoshiro128StarStar;

const MAX_NAVAL_TICKS: u16 = 24;
const BP: u64 = 10_000;
const MAX_HULL_CAP: u32 = 10_000;
const MAX_CREW_CAP: u32 = 2_000;

#[derive(Debug, Clone, Copy)]
struct ShipStats {
    speed: u32,
    ram_power: u32,
    ranged_power: u32,
    boarding_bonus_bp: u64,
    hull_armor: u32,
}

fn ship_stats(class: ShipClass, env: NavalEnvironment) -> ShipStats {
    match class {
        ShipClass::Karve => ShipStats {
            speed: if env == NavalEnvironment::CoastalFjord { 58 } else { 42 },
            ram_power: 34,
            ranged_power: 38,
            boarding_bonus_bp: 10_500,
            hull_armor: 18,
        },
        ShipClass::Knarr => ShipStats {
            speed: if env == NavalEnvironment::OpenSea { 38 } else { 28 },
            ram_power: 28,
            ranged_power: 34,
            boarding_bonus_bp: 10_000,
            hull_armor: 36,
        },
        ShipClass::Drakkar => ShipStats {
            speed: 54,
            ram_power: 56,
            ranged_power: 46,
            boarding_bonus_bp: 12_200,
            hull_armor: 32,
        },
    }
}

#[derive(Debug, Clone)]
struct SimShip {
    id: String,
    stats: ShipStats,
    hull_hp: u32,
    crew: u32,
    crew_xp: u32,
    gear_tier: u8,
    arrows: u32,
    sunk: bool,
}

impl SimShip {
    fn from_input(inp: &NavalShipInput, env: NavalEnvironment) -> Result<Self, String> {
        if inp.id.is_empty() || inp.id.len() > 64 {
            return Err("Invalid ship id length".to_string());
        }
        if inp.hull_hp == 0 || inp.hull_hp > MAX_HULL_CAP || inp.max_hull_hp == 0 || inp.hull_hp > inp.max_hull_hp {
            return Err(format!("Invalid hull HP for ship {}", inp.id));
        }
        if inp.crew_count == 0 || inp.crew_count > MAX_CREW_CAP || inp.crew_max == 0 || inp.crew_count > inp.crew_max {
            return Err(format!("Invalid crew count for ship {}", inp.id));
        }
        Ok(Self {
            id: inp.id.clone(),
            stats: ship_stats(inp.ship_class, env),
            hull_hp: inp.hull_hp,
            crew: inp.crew_count,
            crew_xp: inp.crew_xp.min(850),
            gear_tier: inp.gear_tier.min(3),
            arrows: 12,
            sunk: false,
        })
    }

    fn is_active(&self) -> bool {
        !self.sunk && self.hull_hp > 0 && self.crew > 0
    }
}

fn active_ship_indices(ships: &[SimShip]) -> Vec<usize> {
    ships
        .iter()
        .enumerate()
        .filter(|(_, s)| s.is_active())
        .map(|(i, _)| i)
        .collect()
}

fn total_crew(ships: &[SimShip]) -> u32 {
    ships.iter().map(|s| if s.sunk { 0 } else { s.crew }).sum()
}

fn total_arrows(ships: &[SimShip]) -> u32 {
    ships.iter().filter(|s| s.is_active()).map(|s| s.arrows).sum()
}

fn avg_hull_bp(ships: &[SimShip], initial_hulls: &[u32]) -> u32 {
    let cur: u64 = ships.iter().map(|s| s.hull_hp as u64).sum();
    let init: u64 = initial_hulls.iter().map(|&h| h as u64).sum();
    if init == 0 {
        0
    } else {
        (cur * BP / init) as u32
    }
}

fn band_from_dist(distance_bp: u32) -> DistanceBand {
    if distance_bp >= 2_000 {
        DistanceBand::Far
    } else if distance_bp >= 1_000 {
        DistanceBand::Mid
    } else if distance_bp > 0 {
        DistanceBand::Skirmish
    } else {
        DistanceBand::Melee
    }
}

pub fn simulate_naval_battle(input: &NavalBattleInput) -> Result<NavalBattleResult, String> {
    if input.attackers.is_empty() || input.attackers.len() > MAX_SHIPS_PER_SIDE {
        return Err(format!("Attackers must have 1..={MAX_SHIPS_PER_SIDE} ships"));
    }
    if input.defenders.is_empty() || input.defenders.len() > MAX_SHIPS_PER_SIDE {
        return Err(format!("Defenders must have 1..={MAX_SHIPS_PER_SIDE} ships"));
    }

    let mut attackers = Vec::with_capacity(input.attackers.len());
    let mut init_atk_hulls = Vec::with_capacity(input.attackers.len());
    for s in &input.attackers {
        init_atk_hulls.push(s.hull_hp);
        attackers.push(SimShip::from_input(s, input.environment)?);
    }

    let mut defenders = Vec::with_capacity(input.defenders.len());
    let mut init_def_hulls = Vec::with_capacity(input.defenders.len());
    for s in &input.defenders {
        init_def_hulls.push(s.hull_hp);
        defenders.push(SimShip::from_input(s, input.environment)?);
    }

    let initial_atk_crew = total_crew(&attackers);
    let initial_def_crew = total_crew(&defenders);
    let mut rng = Xoshiro128StarStar::from_seed(input.seed);

    let mut distance_bp: u32 = match input.environment {
        NavalEnvironment::CoastalFjord => 1_800,
        NavalEnvironment::OpenSea => 2_600,
    };
    let mut ram_executed = false;
    let mut frames = Vec::with_capacity(MAX_NAVAL_TICKS as usize);
    let mut ticks_elapsed: u16 = 0;

    let winter_penalty_bp: u64 = if input.season == SeasonKind::Winter { 9_000 } else { BP };

    for tick in 1..=MAX_NAVAL_TICKS {
        let atk_idx = active_ship_indices(&attackers);
        let def_idx = active_ship_indices(&defenders);
        if atk_idx.is_empty() || def_idx.is_empty() {
            break;
        }
        ticks_elapsed = tick;
        let atk_crew_before = total_crew(&attackers);
        let def_crew_before = total_crew(&defenders);

        let phase: &str;

        if distance_bp > 0 {
            phase = "ArrowExchange";
            let mut def_crew_dmg = vec![0u32; defenders.len()];
            let mut atk_crew_dmg = vec![0u32; attackers.len()];

            for &ai in &atk_idx {
                if attackers[ai].arrows == 0 {
                    continue;
                }
                let di = def_idx[(rng.next_u32() as usize) % def_idx.len()];
                let tactic_mult = if input.attacker_tactic == NavalTactic::ArrowExchange { 125 } else { 95 };
                let var = 9_200 + (rng.next_u32() % 1_601) as u64;
                let dmg = (attackers[ai].crew as u64)
                    * (attackers[ai].stats.ranged_power as u64)
                    * tactic_mult
                    / 100
                    * winter_penalty_bp
                    / BP
                    * var
                    / BP
                    / 320;
                attackers[ai].arrows = attackers[ai].arrows.saturating_sub(1);
                def_crew_dmg[di] = def_crew_dmg[di].saturating_add((dmg as u32).max(1));
            }

            for &di in &def_idx {
                if defenders[di].arrows == 0 {
                    continue;
                }
                let ai = atk_idx[(rng.next_u32() as usize) % atk_idx.len()];
                let tactic_mult = if input.defender_tactic == NavalTactic::ArrowExchange { 125 } else { 95 };
                let var = 9_200 + (rng.next_u32() % 1_601) as u64;
                let dmg = (defenders[di].crew as u64)
                    * (defenders[di].stats.ranged_power as u64)
                    * tactic_mult
                    / 100
                    * winter_penalty_bp
                    / BP
                    * var
                    / BP
                    / 320;
                defenders[di].arrows = defenders[di].arrows.saturating_sub(1);
                atk_crew_dmg[ai] = atk_crew_dmg[ai].saturating_add((dmg as u32).max(1));
            }

            for (i, d) in def_crew_dmg.into_iter().enumerate() {
                defenders[i].crew = defenders[i].crew.saturating_sub(d);
            }
            for (i, d) in atk_crew_dmg.into_iter().enumerate() {
                attackers[i].crew = attackers[i].crew.saturating_sub(d);
            }

            let atk_spd = atk_idx.iter().map(|&i| attackers[i].stats.speed).max().unwrap_or(30);
            let def_spd = def_idx.iter().map(|&i| defenders[i].stats.speed).max().unwrap_or(30);
            let close = if input.attacker_tactic == NavalTactic::ArrowExchange
                && input.defender_tactic == NavalTactic::ArrowExchange
                && total_arrows(&attackers) > 0
            {
                240
            } else {
                (atk_spd.max(def_spd) * 18).clamp(420, 1_100)
            };
            distance_bp = distance_bp.saturating_sub(close);
        } else if !ram_executed
            && (input.attacker_tactic == NavalTactic::Ram || input.defender_tactic == NavalTactic::Ram)
        {
            ram_executed = true;
            phase = "RamImpact";

            let mut def_hull_dmg = vec![0u32; defenders.len()];
            let mut atk_hull_dmg = vec![0u32; attackers.len()];

            for &ai in &atk_idx {
                let di = def_idx[(rng.next_u32() as usize) % def_idx.len()];
                let bonus = if input.attacker_tactic == NavalTactic::Ram { 155 } else { 80 };
                let raw = (attackers[ai].stats.ram_power as u64) * bonus / 100;
                let net = raw.saturating_sub(defenders[di].stats.hull_armor as u64 / 2).max(12);
                def_hull_dmg[di] = def_hull_dmg[di].saturating_add(net as u32);
            }
            for &di in &def_idx {
                let ai = atk_idx[(rng.next_u32() as usize) % atk_idx.len()];
                let bonus = if input.defender_tactic == NavalTactic::Ram { 155 } else { 80 };
                let raw = (defenders[di].stats.ram_power as u64) * bonus / 100;
                let net = raw.saturating_sub(attackers[ai].stats.hull_armor as u64 / 2).max(12);
                atk_hull_dmg[ai] = atk_hull_dmg[ai].saturating_add(net as u32);
            }

            for (i, d) in def_hull_dmg.into_iter().enumerate() {
                defenders[i].hull_hp = defenders[i].hull_hp.saturating_sub(d);
                if defenders[i].hull_hp == 0 {
                    defenders[i].sunk = true;
                    defenders[i].crew = 0;
                } else {
                    defenders[i].crew = defenders[i].crew.saturating_sub(d / 6);
                }
            }
            for (i, d) in atk_hull_dmg.into_iter().enumerate() {
                attackers[i].hull_hp = attackers[i].hull_hp.saturating_sub(d);
                if attackers[i].hull_hp == 0 {
                    attackers[i].sunk = true;
                    attackers[i].crew = 0;
                } else {
                    attackers[i].crew = attackers[i].crew.saturating_sub(d / 6);
                }
            }
        } else {
            phase = "GrappleAndBoard";
            let mut def_crew_dmg = vec![0u32; defenders.len()];
            let mut atk_crew_dmg = vec![0u32; attackers.len()];

            for &ai in &atk_idx {
                let di = def_idx[(rng.next_u32() as usize) % def_idx.len()];
                let tactic_mult = if input.attacker_tactic == NavalTactic::GrappleAndBoard { 128 } else { 100 };
                let xp_mult = 10_000 + (attackers[ai].crew_xp as u64) * 3;
                let gear_mult = 10_000 + (attackers[ai].gear_tier as u64) * 1_000;
                let var = 9_400 + (rng.next_u32() % 1_201) as u64;
                let power = (attackers[ai].crew as u64)
                    * attackers[ai].stats.boarding_bonus_bp
                    / BP
                    * tactic_mult
                    / 100
                    * xp_mult
                    / BP
                    * gear_mult
                    / BP
                    * var
                    / BP;
                def_crew_dmg[di] = def_crew_dmg[di].saturating_add(((power / 9) as u32).max(1));
            }
            for &di in &def_idx {
                let ai = atk_idx[(rng.next_u32() as usize) % atk_idx.len()];
                let tactic_mult = if input.defender_tactic == NavalTactic::GrappleAndBoard { 128 } else { 100 };
                let xp_mult = 10_000 + (defenders[di].crew_xp as u64) * 3;
                let gear_mult = 10_000 + (defenders[di].gear_tier as u64) * 1_000;
                let var = 9_400 + (rng.next_u32() % 1_201) as u64;
                let power = (defenders[di].crew as u64)
                    * defenders[di].stats.boarding_bonus_bp
                    / BP
                    * tactic_mult
                    / 100
                    * xp_mult
                    / BP
                    * gear_mult
                    / BP
                    * var
                    / BP;
                atk_crew_dmg[ai] = atk_crew_dmg[ai].saturating_add(((power / 9) as u32).max(1));
            }

            for (i, d) in def_crew_dmg.into_iter().enumerate() {
                defenders[i].crew = defenders[i].crew.saturating_sub(d);
            }
            for (i, d) in atk_crew_dmg.into_iter().enumerate() {
                attackers[i].crew = attackers[i].crew.saturating_sub(d);
            }
        }

        let atk_crew_after = total_crew(&attackers);
        let def_crew_after = total_crew(&defenders);
        let atk_losses = atk_crew_before.saturating_sub(atk_crew_after);
        let def_losses = def_crew_before.saturating_sub(def_crew_after);

        frames.push(ReplayFrame {
            tick,
            band: band_from_dist(distance_bp),
            distance_bp,
            phase: phase.to_string(),
            attacker_alive: atk_crew_after,
            defender_alive: def_crew_after,
            attacker_morale_bp: avg_hull_bp(&attackers, &init_atk_hulls),
            defender_morale_bp: avg_hull_bp(&defenders, &init_def_hulls),
            attacker_arrows: total_arrows(&attackers),
            defender_arrows: total_arrows(&defenders),
            attacker_losses: atk_losses,
            defender_losses: def_losses,
            summary: format!(
                "Tick {tick} [{phase}]: Attacker -{atk_losses} crew ({atk_crew_after}), Defender -{def_losses} crew ({def_crew_after})"
            ),
        });
    }

    let atk_alive_ships = active_ship_indices(&attackers).len();
    let def_alive_ships = active_ship_indices(&defenders).len();
    let final_atk_crew = total_crew(&attackers);
    let final_def_crew = total_crew(&defenders);

    let winner = match (atk_alive_ships > 0, def_alive_ships > 0) {
        (true, false) => BattleWinner::Attacker,
        (false, true) => BattleWinner::Defender,
        _ => {
            if final_atk_crew > final_def_crew {
                BattleWinner::Attacker
            } else if final_def_crew > final_atk_crew {
                BattleWinner::Defender
            } else {
                BattleWinner::Draw
            }
        }
    };

    let attacker_outcomes: Vec<NavalShipOutcome> = attackers
        .iter()
        .map(|s| NavalShipOutcome {
            id: s.id.clone(),
            remaining_hull_hp: s.hull_hp,
            remaining_crew: if s.sunk { 0 } else { s.crew },
            sunk: s.sunk,
            xp_gained: if s.is_active() {
                if winner == BattleWinner::Attacker { 45 } else { 20 }
            } else {
                0
            },
        })
        .collect();

    let defender_outcomes: Vec<NavalShipOutcome> = defenders
        .iter()
        .map(|s| NavalShipOutcome {
            id: s.id.clone(),
            remaining_hull_hp: s.hull_hp,
            remaining_crew: if s.sunk { 0 } else { s.crew },
            sunk: s.sunk,
            xp_gained: if s.is_active() {
                if winner == BattleWinner::Defender { 45 } else { 20 }
            } else {
                0
            },
        })
        .collect();

    Ok(NavalBattleResult {
        winner,
        ticks: ticks_elapsed,
        attacker_ships_lost: attackers.iter().filter(|s| !s.is_active()).count() as u32,
        defender_ships_lost: defenders.iter().filter(|s| !s.is_active()).count() as u32,
        attacker_crew_lost: initial_atk_crew.saturating_sub(final_atk_crew),
        defender_crew_lost: initial_def_crew.saturating_sub(final_def_crew),
        attackers: attacker_outcomes,
        defenders: defender_outcomes,
        frames,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ship(id: &str, class: ShipClass, hull: u32, crew: u32) -> NavalShipInput {
        NavalShipInput {
            id: id.to_string(),
            ship_class: class,
            hull_hp: hull,
            max_hull_hp: hull,
            crew_count: crew,
            crew_max: crew,
            crew_xp: 0,
            gear_tier: 0,
        }
    }

    #[test]
    fn drakkar_ram_and_board_defeats_knarr_transport_deterministically() {
        let input = NavalBattleInput {
            seed: 5555,
            environment: NavalEnvironment::CoastalFjord,
            season: SeasonKind::Summer,
            attacker_tactic: NavalTactic::Ram,
            defender_tactic: NavalTactic::ArrowExchange,
            attackers: vec![ship("s1", ShipClass::Drakkar, 140, 60)],
            defenders: vec![ship("d1", ShipClass::Knarr, 110, 35)],
        };

        let r1 = simulate_naval_battle(&input).unwrap();
        let r2 = simulate_naval_battle(&input).unwrap();
        assert_eq!(r1.winner, BattleWinner::Attacker);
        assert!(r1.frames.iter().any(|f| f.phase == "RamImpact"));
        assert_eq!(
            serde_json::to_string(&r1).unwrap(),
            serde_json::to_string(&r2).unwrap()
        );
    }
}
