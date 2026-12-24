use std::collections::HashSet;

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
    let mut cur: u64 = 0;
    let mut init: u64 = 0;
    for (s, &h) in ships.iter().zip(initial_hulls.iter()) {
        if s.is_active() {
            cur += s.hull_hp as u64;
            init += h as u64;
        }
    }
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

    let mut seen_ids = HashSet::with_capacity(input.attackers.len() + input.defenders.len());
    for s in input.attackers.iter().chain(input.defenders.iter()) {
        if s.id.is_empty() || s.id.len() > 64 {
            return Err("Invalid ship id length".to_string());
        }
        if !seen_ids.insert(s.id.as_str()) {
            return Err(format!("Duplicate ship id: {}", s.id));
        }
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

            let atk_idx_after = active_ship_indices(&attackers);
            let def_idx_after = active_ship_indices(&defenders);
            if !atk_idx_after.is_empty() && !def_idx_after.is_empty() {
                let atk_kites = input.attacker_tactic == NavalTactic::ArrowExchange;
                let def_kites = input.defender_tactic == NavalTactic::ArrowExchange;
                let atk_spd = if atk_kites {
                    atk_idx_after.iter().map(|&i| attackers[i].stats.speed).min().unwrap_or(30)
                } else {
                    atk_idx_after.iter().map(|&i| attackers[i].stats.speed).max().unwrap_or(30)
                };
                let def_spd = if def_kites {
                    def_idx_after.iter().map(|&i| defenders[i].stats.speed).min().unwrap_or(30)
                } else {
                    def_idx_after.iter().map(|&i| defenders[i].stats.speed).max().unwrap_or(30)
                };
                let close: u32 = if atk_kites && def_kites {
                    if total_arrows(&attackers) > 0 || total_arrows(&defenders) > 0 {
                        0
                    } else {
                        (atk_spd.max(def_spd) * 18).clamp(420, 1_100)
                    }
                } else if atk_kites && !def_kites {
                    if total_arrows(&attackers) == 0 {
                        (def_spd * 18).clamp(320, 1_100)
                    } else if def_spd > atk_spd {
                        ((def_spd - atk_spd) * 24 + 400).clamp(400, 1_100)
                    } else {
                        180
                    }
                } else if def_kites && !atk_kites {
                    if total_arrows(&defenders) == 0 {
                        (atk_spd * 18).clamp(320, 1_100)
                    } else if atk_spd > def_spd {
                        ((atk_spd - def_spd) * 24 + 400).clamp(400, 1_100)
                    } else {
                        180
                    }
                } else {
                    (atk_spd.max(def_spd) * 18).clamp(420, 1_100)
                };
                distance_bp = distance_bp.saturating_sub(close);
            }
        } else if !ram_executed
            && (input.attacker_tactic == NavalTactic::Ram || input.defender_tactic == NavalTactic::Ram)
        {
            ram_executed = true;
            phase = "RamImpact";

            let mut def_hull_dmg = vec![0u32; defenders.len()];
            let mut atk_hull_dmg = vec![0u32; attackers.len()];

            if input.attacker_tactic == NavalTactic::Ram {
                for &ai in &atk_idx {
                    let di = def_idx[(rng.next_u32() as usize) % def_idx.len()];
                    let raw = (attackers[ai].stats.ram_power as u64) * 155 / 100;
                    let net = raw.saturating_sub(defenders[di].stats.hull_armor as u64 / 2).max(12);
                    def_hull_dmg[di] = def_hull_dmg[di].saturating_add(net as u32);
                    if input.defender_tactic != NavalTactic::Ram {
                        let recoil = (defenders[di].stats.ram_power as u64 * 25 / 100)
                            .saturating_sub(attackers[ai].stats.hull_armor as u64 / 4)
                            .max(4);
                        atk_hull_dmg[ai] = atk_hull_dmg[ai].saturating_add(recoil as u32);
                    }
                }
            }
            if input.defender_tactic == NavalTactic::Ram {
                for &di in &def_idx {
                    let ai = atk_idx[(rng.next_u32() as usize) % atk_idx.len()];
                    let raw = (defenders[di].stats.ram_power as u64) * 155 / 100;
                    let net = raw.saturating_sub(attackers[ai].stats.hull_armor as u64 / 2).max(12);
                    atk_hull_dmg[ai] = atk_hull_dmg[ai].saturating_add(net as u32);
                    if input.attacker_tactic != NavalTactic::Ram {
                        let recoil = (attackers[ai].stats.ram_power as u64 * 25 / 100)
                            .saturating_sub(defenders[di].stats.hull_armor as u64 / 4)
                            .max(4);
                        def_hull_dmg[di] = def_hull_dmg[di].saturating_add(recoil as u32);
                    }
                }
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
            units: Vec::new(),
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
            remaining_crew: if s.hull_hp == 0 { 0 } else { s.crew },
            sunk: s.hull_hp == 0,
            derelict: s.hull_hp > 0 && s.crew == 0,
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
            remaining_crew: if s.hull_hp == 0 { 0 } else { s.crew },
            sunk: s.hull_hp == 0,
            derelict: s.hull_hp > 0 && s.crew == 0,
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

    #[test]
    fn fast_karve_arrow_exchange_does_not_pull_itself_into_slow_knarr_melee() {
        let input = NavalBattleInput {
            seed: 7777,
            environment: NavalEnvironment::CoastalFjord,
            season: SeasonKind::Summer,
            attacker_tactic: NavalTactic::ArrowExchange,
            defender_tactic: NavalTactic::GrappleAndBoard,
            attackers: vec![ship("karve-1", ShipClass::Karve, 90, 40)],
            defenders: vec![ship("knarr-1", ShipClass::Knarr, 110, 40)],
        };
        let res = simulate_naval_battle(&input).unwrap();
        // Fast Karve (spd 58) kiting slow Knarr (spd 28) should NOT close by 58*18=1044 on tick 1!
        assert!(
            res.frames[0].distance_bp >= 1_400,
            "Fast kiting Karve must stay at standoff distance on tick 1, got {}",
            res.frames[0].distance_bp
        );
        let arrow_ticks = res.frames.iter().filter(|f| f.phase == "ArrowExchange").count();
        assert!(arrow_ticks >= 5, "Kiting Karve should get >=5 arrow exchange ticks, got {arrow_ticks}");
    }

    #[test]
    fn mutual_arrow_exchange_stays_at_standoff_while_either_side_has_arrows() {
        let input = NavalBattleInput {
            seed: 8888,
            environment: NavalEnvironment::CoastalFjord,
            season: SeasonKind::Summer,
            attacker_tactic: NavalTactic::ArrowExchange,
            defender_tactic: NavalTactic::ArrowExchange,
            attackers: vec![ship("a1", ShipClass::Knarr, 110, 30)],
            defenders: vec![ship("d1", ShipClass::Knarr, 110, 30)],
        };
        let res = simulate_naval_battle(&input).unwrap();
        assert_eq!(res.frames[0].distance_bp, 1_800, "Mutual ArrowExchange should stay at standoff range");
    }

    #[test]
    fn non_ramming_side_only_deals_recoil_to_ramming_ships() {
        let input = NavalBattleInput {
            seed: 9999,
            environment: NavalEnvironment::CoastalFjord,
            season: SeasonKind::Summer,
            attacker_tactic: NavalTactic::Ram,
            defender_tactic: NavalTactic::GrappleAndBoard,
            attackers: vec![ship("a1", ShipClass::Drakkar, 140, 60)],
            defenders: vec![
                ship("d1", ShipClass::Drakkar, 140, 60),
                ship("d2", ShipClass::Drakkar, 140, 60),
                ship("d3", ShipClass::Drakkar, 140, 60),
            ],
        };
        let res = simulate_naval_battle(&input).unwrap();
        // Defender did NOT select Ram, so only the 1 struck defender deals recoil to a1 (~25% of ram_power),
        // NOT all 3 defenders ramming a1 for ~100+ hull damage!
        let a1 = &res.attackers[0];
        assert!(
            a1.remaining_hull_hp >= 115,
            "Single ramming Drakkar should only take recoil from struck ship, remaining hull was {}",
            a1.remaining_hull_hp
        );
    }

    #[test]
    fn crew_zero_hull_positive_marks_derelict_and_active_avg_hull_is_zero() {
        let input = NavalBattleInput {
            seed: 4444,
            environment: NavalEnvironment::CoastalFjord,
            season: SeasonKind::Summer,
            attacker_tactic: NavalTactic::GrappleAndBoard,
            defender_tactic: NavalTactic::GrappleAndBoard,
            attackers: vec![ship("a1", ShipClass::Drakkar, 140, 80)],
            defenders: vec![ship("d1", ShipClass::Knarr, 200, 10)],
        };
        let res = simulate_naval_battle(&input).unwrap();
        assert_eq!(res.winner, BattleWinner::Attacker);
        let d1 = &res.defenders[0];
        assert_eq!(d1.remaining_crew, 0);
        assert!(d1.remaining_hull_hp > 0);
        assert!(!d1.sunk);
        assert!(d1.derelict, "Ship with crew=0 and hull>0 must be marked derelict");
        assert_eq!(res.defender_ships_lost, 1);
        assert_eq!(
            res.frames.last().unwrap().defender_morale_bp,
            0,
            "Active avg hull bp must be 0 when no active ships remain"
        );
    }

    #[test]
    fn duplicate_ship_ids_are_rejected() {
        let dup = NavalBattleInput {
            seed: 123,
            environment: NavalEnvironment::OpenSea,
            season: SeasonKind::Summer,
            attacker_tactic: NavalTactic::Ram,
            defender_tactic: NavalTactic::Ram,
            attackers: vec![
                ship("dup", ShipClass::Karve, 80, 30),
                ship("dup", ShipClass::Karve, 80, 30),
            ],
            defenders: vec![ship("d1", ShipClass::Karve, 80, 30)],
        };
        assert!(simulate_naval_battle(&dup).is_err());

        let dup_across = NavalBattleInput {
            attackers: vec![ship("shared", ShipClass::Karve, 80, 30)],
            defenders: vec![ship("shared", ShipClass::Karve, 80, 30)],
            ..dup
        };
        assert!(simulate_naval_battle(&dup_across).is_err());
    }

    #[test]
    fn kiting_fleet_speed_uses_slowest_ship_so_knarr_cannot_kite_drakkar_via_karve() {
        let input = NavalBattleInput {
            seed: 31415,
            environment: NavalEnvironment::CoastalFjord,
            season: SeasonKind::Summer,
            attacker_tactic: NavalTactic::ArrowExchange,
            defender_tactic: NavalTactic::GrappleAndBoard,
            attackers: vec![
                ship("karve-1", ShipClass::Karve, 90, 40),
                ship("knarr-1", ShipClass::Knarr, 110, 40),
            ],
            defenders: vec![ship("drakkar-1", ShipClass::Drakkar, 140, 60)],
        };
        let res = simulate_naval_battle(&input).unwrap();
        // Kiting fleet includes Knarr (speed 28 in CoastalFjord) vs pursuing Drakkar (speed 54).
        // Fleet speed for kiting must use min (28), so Drakkar closes rapidly:
        // ((54 - 28) * 24 + 400) = 1024 -> distance drops from 1800 to 776 on tick 1!
        assert!(
            res.frames[0].distance_bp <= 900,
            "Drakkar (54) must rapidly close on kiting Karve+Knarr fleet (min speed 28), got distance {}",
            res.frames[0].distance_bp
        );
    }

    #[test]
    fn ship_eliminated_in_arrow_volley_does_not_contribute_speed_that_same_tick() {
        let test_input = NavalBattleInput {
            seed: 42,
            environment: NavalEnvironment::CoastalFjord,
            season: SeasonKind::Summer,
            attacker_tactic: NavalTactic::GrappleAndBoard,
            defender_tactic: NavalTactic::ArrowExchange,
            attackers: vec![
                ship("fragile-karve", ShipClass::Karve, 90, 1),
                ship("slow-knarr", ShipClass::Knarr, 110, 60),
            ],
            defenders: vec![
                ship("d1", ShipClass::Drakkar, 140, 60),
                ship("d2", ShipClass::Drakkar, 140, 60),
                ship("d3", ShipClass::Drakkar, 140, 60),
                ship("d4", ShipClass::Drakkar, 140, 60),
                ship("d5", ShipClass::Drakkar, 140, 60),
                ship("d6", ShipClass::Drakkar, 140, 60),
                ship("d7", ShipClass::Drakkar, 140, 60),
                ship("d8", ShipClass::Drakkar, 140, 60),
            ],
        };
        let res = simulate_naval_battle(&test_input).unwrap();
        // Fragile Karve is hit on tick 1 and drops to 0 crew; only Knarr (speed 28) remains active
        // against kiting Drakkars (speed 54), so tick 1 close must be 180 (dist = 1620), not 496 (dist = 1304).
        assert_eq!(
            res.frames[0].distance_bp, 1_620,
            "Derelict Karve from tick 1 arrow volley must not boost closing speed on tick 1"
        );
    }
}
