use crate::combat::types::{
    BattleDoctrine, BattleWinner, CombatRegimentInput, DistanceBand, GroupOrder, LandBattleInput,
    LandBattleResult, RegimentArchetype, RegimentOutcome, ReplayFrame, SeasonKind, TerrainKind,
};
use crate::combat::MAX_REGIMENTS_PER_SIDE;
use crate::prng::Xoshiro128StarStar;

const MAX_TICKS: u16 = 36;
const BP: u64 = 10_000;
const ROUT_MORALE_BP: u32 = 1_600;
const MAX_COUNT_CAP: u32 = 10_000;
const MAX_XP: u32 = 850;
const MAX_GEAR_TIER: u8 = 3;

#[derive(Debug, Clone, Copy)]
struct ArchetypeStats {
    melee_attack: u32,
    melee_defense: u32,
    armor: u32,
    pierce: u32,
    speed: u32,
    ranged_attack: u32,
    max_arrows: u32,
    base_morale_bp: u32,
    stamina_drain_bp: u32,
}

fn archetype_stats(kind: RegimentArchetype) -> ArchetypeStats {
    match kind {
        RegimentArchetype::HirdWarriors => ArchetypeStats {
            melee_attack: 50,
            melee_defense: 46,
            armor: 32,
            pierce: 22,
            speed: 34,
            ranged_attack: 0,
            max_arrows: 0,
            base_morale_bp: 7_600,
            stamina_drain_bp: 260,
        },
        RegimentArchetype::Spearmen => ArchetypeStats {
            melee_attack: 42,
            melee_defense: 58,
            armor: 36,
            pierce: 24,
            speed: 30,
            ranged_attack: 0,
            max_arrows: 0,
            base_morale_bp: 7_900,
            stamina_drain_bp: 240,
        },
        RegimentArchetype::Archers => ArchetypeStats {
            melee_attack: 20,
            melee_defense: 18,
            armor: 12,
            pierce: 48,
            speed: 54,
            ranged_attack: 52,
            max_arrows: 16,
            base_morale_bp: 7_000,
            stamina_drain_bp: 200,
        },
        RegimentArchetype::Scouts => ArchetypeStats {
            melee_attack: 30,
            melee_defense: 28,
            armor: 16,
            pierce: 30,
            speed: 62,
            ranged_attack: 30,
            max_arrows: 10,
            base_morale_bp: 7_200,
            stamina_drain_bp: 180,
        },
        RegimentArchetype::Huskarls => ArchetypeStats {
            melee_attack: 70,
            melee_defense: 68,
            armor: 62,
            pierce: 40,
            speed: 22,
            ranged_attack: 0,
            max_arrows: 0,
            base_morale_bp: 9_000,
            stamina_drain_bp: 340,
        },
    }
}

fn xp_rank_bonus_bp(xp: u32) -> (u64, u32) {
    // Rank 1..5 thresholds per PLAN.md 3.4: 0 / 100 / 250 / 450 / 700
    if xp >= 700 {
        (12_500, 1_500)
    } else if xp >= 450 {
        (11_800, 1_000)
    } else if xp >= 250 {
        (11_200, 600)
    } else if xp >= 100 {
        (10_600, 300)
    } else {
        (10_000, 0)
    }
}

fn gear_tier_mult_bp(gear_tier: u8) -> u64 {
    match gear_tier.min(MAX_GEAR_TIER) {
        0 => 10_000,
        1 => 11_000,
        2 => 12_200,
        _ => 13_500,
    }
}

fn terrain_defense_pct(terrain: TerrainKind) -> u64 {
    match terrain {
        TerrainKind::Farmland => 0,
        TerrainKind::LightForest => 15,
        TerrainKind::DenseForest => 25,
        TerrainKind::Hills => 25,
        TerrainKind::Mountains => 40,
        TerrainKind::Tundra => 10,
        TerrainKind::Settlement => 20,
        TerrainKind::Coast => 0,
    }
}

fn terrain_kite_factor_bp(terrain: TerrainKind) -> u64 {
    match terrain {
        TerrainKind::Farmland | TerrainKind::Tundra => 10_000,
        TerrainKind::Hills | TerrainKind::Coast => 9_000,
        TerrainKind::LightForest => 8_000,
        TerrainKind::DenseForest | TerrainKind::Mountains | TerrainKind::Settlement => 5_500,
    }
}

fn band_from_distance(distance_bp: u32) -> DistanceBand {
    if distance_bp >= 2_200 {
        DistanceBand::Far
    } else if distance_bp >= 1_200 {
        DistanceBand::Mid
    } else if distance_bp > 0 {
        DistanceBand::Skirmish
    } else {
        DistanceBand::Melee
    }
}

#[derive(Debug, Clone)]
struct SimRegiment {
    id: String,
    stats: ArchetypeStats,
    initial_count: u32,
    count: u32,
    xp: u32,
    gear_tier: u8,
    order: GroupOrder,
    arrows: u32,
    stamina_bp: u32,
    morale_bp: u32,
    routed: bool,
    kills: u32,
}

impl SimRegiment {
    fn from_input(inp: &CombatRegimentInput, ration_penalty_pct: u16) -> Result<Self, String> {
        if inp.id.is_empty() || inp.id.len() > 64 {
            return Err("Invalid regiment id length".to_string());
        }
        if inp.count == 0 || inp.count > MAX_COUNT_CAP || inp.max_count == 0 || inp.max_count > MAX_COUNT_CAP {
            return Err(format!("Invalid regiment count for {}", inp.id));
        }
        if inp.count > inp.max_count {
            return Err(format!("Regiment {} count exceeds maxCount", inp.id));
        }
        let stats = archetype_stats(inp.kind);
        let (_, morale_bonus) = xp_rank_bonus_bp(inp.xp.min(MAX_XP));
        let penalty_mult = 100u64.saturating_sub(ration_penalty_pct.min(75) as u64);
        let base_morale = ((stats.base_morale_bp.saturating_add(morale_bonus)) as u64 * penalty_mult / 100)
            .clamp(2_200, 10_000) as u32;
        Ok(Self {
            id: inp.id.clone(),
            stats,
            initial_count: inp.count,
            count: inp.count,
            xp: inp.xp.min(MAX_XP),
            gear_tier: inp.gear_tier.min(MAX_GEAR_TIER),
            order: inp.order,
            arrows: stats.max_arrows,
            stamina_bp: (BP as u32 * penalty_mult as u32 / 100).clamp(3_500, BP as u32),
            morale_bp: base_morale,
            routed: false,
            kills: 0,
        })
    }

    fn is_active(&self) -> bool {
        self.count > 0 && !self.routed
    }

    fn effective_speed(&self, doctrine: BattleDoctrine) -> u32 {
        let mut spd = self.stats.speed as u64;
        if doctrine == BattleDoctrine::HitAndRun || self.order == GroupOrder::Skirmish {
            spd = spd * 120 / 100;
        } else if doctrine == BattleDoctrine::WedgeCharge {
            spd = spd * 115 / 100;
        } else if doctrine == BattleDoctrine::ShieldWall || self.order == GroupOrder::Hold {
            spd = spd * 78 / 100;
        }
        // Stamina penalty when tired
        let stam_factor = 6_000 + (self.stamina_bp as u64 * 4_000 / BP);
        (spd * stam_factor / BP) as u32
    }
}

fn side_alive(side: &[SimRegiment]) -> u32 {
    side.iter().map(|r| r.count).sum()
}

fn side_active(side: &[SimRegiment]) -> bool {
    side.iter().any(|r| r.is_active())
}

fn side_arrows(side: &[SimRegiment]) -> u32 {
    side.iter().filter(|r| r.is_active()).map(|r| r.arrows).sum()
}

fn side_avg_morale_bp(side: &[SimRegiment]) -> u32 {
    let mut weighted: u64 = 0;
    let mut total: u64 = 0;
    for r in side {
        if r.count > 0 {
            weighted += (r.morale_bp as u64) * (r.count as u64);
            total += r.count as u64;
        }
    }
    if total == 0 {
        0
    } else {
        (weighted / total) as u32
    }
}

fn pick_target_index(targets: &[SimRegiment], prefer_ranged: bool, rng: &mut Xoshiro128StarStar) -> Option<usize> {
    let mut active: Vec<usize> = targets
        .iter()
        .enumerate()
        .filter(|(_, r)| r.is_active())
        .map(|(i, _)| i)
        .collect();
    if active.is_empty() {
        active = targets
            .iter()
            .enumerate()
            .filter(|(_, r)| r.count > 0)
            .map(|(i, _)| i)
            .collect();
    }
    if active.is_empty() {
        return None;
    }
    if prefer_ranged {
        let ranged: Vec<usize> = active
            .iter()
            .copied()
            .filter(|&i| targets[i].stats.ranged_attack > 0)
            .collect();
        if !ranged.is_empty() {
            let pick = (rng.next_u32() as usize) % ranged.len();
            return Some(ranged[pick]);
        }
    }
    let pick = (rng.next_u32() as usize) % active.len();
    Some(active[pick])
}

#[allow(clippy::too_many_arguments)]
fn compute_ranged_kills(
    shooter: &SimRegiment,
    target: &SimRegiment,
    shooter_doctrine: BattleDoctrine,
    target_doctrine: BattleDoctrine,
    elev_advantage: i8,
    fortification_pct: u16,
    target_ration_penalty_pct: u16,
    shooter_ration_penalty_pct: u16,
    band: DistanceBand,
    rng: &mut Xoshiro128StarStar,
) -> u32 {
    if !shooter.is_active() || shooter.stats.ranged_attack == 0 || shooter.arrows == 0 || target.count == 0 {
        return 0;
    }
    let (rank_mult, _) = xp_rank_bonus_bp(shooter.xp);
    let gear_mult = gear_tier_mult_bp(shooter.gear_tier);
    let shooter_ration = 100u64.saturating_sub(shooter_ration_penalty_pct.min(75) as u64);

    let mut atk = (shooter.stats.ranged_attack as u64) * rank_mult / BP;
    atk = atk * gear_mult / BP;
    atk = atk * shooter_ration / 100;

    if shooter_doctrine == BattleDoctrine::HitAndRun {
        atk = atk * 120 / 100;
    } else if shooter_doctrine == BattleDoctrine::FeignedRetreat {
        atk = atk * 110 / 100;
    }
    if band == DistanceBand::Skirmish {
        atk = atk * 115 / 100;
    } else if band == DistanceBand::Far {
        atk = atk * 85 / 100;
    }
    if elev_advantage > 0 {
        atk = atk * 115 / 100;
    } else if elev_advantage < 0 {
        atk = atk * 88 / 100;
    }

    // Armor vs pierce mitigation
    let target_gear = gear_tier_mult_bp(target.gear_tier);
    let eff_armor = (target.stats.armor as u64) * target_gear / BP;
    let net_armor = eff_armor.saturating_sub(shooter.stats.pierce as u64);
    let mut mitigation_bp = BP.saturating_sub(net_armor.min(60) * 110);

    if target_doctrine == BattleDoctrine::ShieldWall || target.order == GroupOrder::Hold {
        mitigation_bp = mitigation_bp * 68 / 100;
    }
    if fortification_pct > 0 {
        let fort_mult = 100u64.saturating_sub(fortification_pct.min(60) as u64);
        mitigation_bp = mitigation_bp * fort_mult / 100;
    }
    // Starving/rationed defenders suffer degraded discipline & shield coverage
    if target_ration_penalty_pct > 0 {
        let pen = 100 + (target_ration_penalty_pct.min(75) as u64) / 2;
        mitigation_bp = (mitigation_bp * pen / 100).min(BP);
    }

    // Deterministic +/-6% variance
    let variance_bp = 9_400 + (rng.next_u32() % 1_201) as u64;
    let raw_power = (shooter.count as u64) * atk * mitigation_bp / BP * variance_bp / BP;
    // Scale to casualties per volley tick
    let kills = (raw_power / 390) as u32;
    let min_kill = if raw_power >= 180 && kills == 0 { 1 } else { 0 };
    kills.max(min_kill).min(target.count)
}

#[allow(clippy::too_many_arguments)]
fn compute_melee_kills(
    attacker: &SimRegiment,
    defender: &SimRegiment,
    atk_doctrine: BattleDoctrine,
    def_doctrine: BattleDoctrine,
    is_attacker_side: bool,
    terrain: TerrainKind,
    season: SeasonKind,
    elev_advantage: i8,
    river_crossing: bool,
    fortification_pct: u16,
    atk_ration_penalty_pct: u16,
    def_ration_penalty_pct: u16,
    ambush_shock: bool,
    charge_bonus: bool,
    rng: &mut Xoshiro128StarStar,
) -> u32 {
    if !attacker.is_active() || defender.count == 0 {
        return 0;
    }
    let (atk_rank, _) = xp_rank_bonus_bp(attacker.xp);
    let (def_rank, _) = xp_rank_bonus_bp(defender.xp);
    let atk_gear = gear_tier_mult_bp(attacker.gear_tier);
    let def_gear = gear_tier_mult_bp(defender.gear_tier);

    let atk_stam = 6_500 + (attacker.stamina_bp as u64 * 3_500 / BP);
    let def_stam = 6_500 + (defender.stamina_bp as u64 * 3_500 / BP);
    let atk_ration = 100u64.saturating_sub(atk_ration_penalty_pct.min(75) as u64);
    let def_ration = 100u64.saturating_sub(def_ration_penalty_pct.min(75) as u64);

    let mut atk = (attacker.stats.melee_attack as u64) * atk_rank / BP * atk_gear / BP;
    atk = atk * atk_stam / BP * atk_ration / 100;

    if atk_doctrine == BattleDoctrine::WedgeCharge && charge_bonus {
        atk = atk * 135 / 100;
    } else if atk_doctrine == BattleDoctrine::ForestAmbush && ambush_shock {
        atk = atk * 145 / 100;
    } else if atk_doctrine == BattleDoctrine::FeignedRetreat && charge_bonus {
        atk = atk * 122 / 100;
    }
    if attacker.order == GroupOrder::Flank {
        atk = atk * 116 / 100;
    }
    if elev_advantage > 0 {
        atk = atk * 112 / 100;
    } else if elev_advantage < 0 {
        atk = atk * 90 / 100;
    }
    if is_attacker_side && river_crossing {
        atk = atk * 80 / 100;
    }
    if season == SeasonKind::Winter {
        atk = atk * 92 / 100;
    }

    let mut def = (defender.stats.melee_defense as u64) * def_rank / BP * def_gear / BP;
    def = def * def_stam / BP * def_ration / 100;
    if !is_attacker_side {
        let t_def = terrain_defense_pct(terrain);
        def = def * (100 + t_def + fortification_pct.min(60) as u64) / 100;
    }
    if def_doctrine == BattleDoctrine::ShieldWall || defender.order == GroupOrder::Hold {
        def = def * 124 / 100;
    }
    if defender.routed {
        def = def * 45 / 100;
    }

    // Armor vs pierce mitigation
    let eff_armor = (defender.stats.armor as u64) * def_gear / BP;
    let net_armor = eff_armor.saturating_sub(attacker.stats.pierce as u64);
    let armor_mult_bp = BP.saturating_sub(net_armor.min(55) * 95);

    let ratio_bp = (atk * BP / def.max(12)).clamp(2_500, 35_000);
    let variance_bp = 9_400 + (rng.next_u32() % 1_201) as u64;
    let effective_men = (attacker.count as u64).min(defender.count as u64 * 2 + 12);
    let raw = effective_men * ratio_bp / BP * armor_mult_bp / BP * variance_bp / BP;
    let kills = (raw / 14) as u32;
    let min_kill = if raw >= 7 && kills == 0 { 1 } else { 0 };
    kills.max(min_kill).min(defender.count)
}

fn apply_casualties_and_morale(
    reg: &mut SimRegiment,
    losses: u32,
    shock_morale_bp: u32,
) {
    if losses == 0 && shock_morale_bp == 0 {
        return;
    }
    let actual_loss = losses.min(reg.count);
    reg.count = reg.count.saturating_sub(actual_loss);

    let loss_ratio_bp = if reg.initial_count > 0 {
        ((actual_loss as u64) * BP / (reg.initial_count as u64)) as u32
    } else {
        0
    };
    let morale_drop = (loss_ratio_bp * 7 / 10).saturating_add(shock_morale_bp);
    reg.morale_bp = reg.morale_bp.saturating_sub(morale_drop);
    if reg.count == 0 || reg.morale_bp < ROUT_MORALE_BP {
        reg.routed = true;
    }
}

pub fn simulate_land_battle(input: &LandBattleInput) -> Result<LandBattleResult, String> {
    if input.attackers.is_empty() || input.attackers.len() > MAX_REGIMENTS_PER_SIDE {
        return Err(format!(
            "Attackers must have 1..={MAX_REGIMENTS_PER_SIDE} regiments"
        ));
    }
    if input.defenders.is_empty() || input.defenders.len() > MAX_REGIMENTS_PER_SIDE {
        return Err(format!(
            "Defenders must have 1..={MAX_REGIMENTS_PER_SIDE} regiments"
        ));
    }

    let mut attackers = Vec::with_capacity(input.attackers.len());
    for r in &input.attackers {
        attackers.push(SimRegiment::from_input(r, 0)?);
    }
    let mut defenders = Vec::with_capacity(input.defenders.len());
    for r in &input.defenders {
        defenders.push(SimRegiment::from_input(r, input.defender_ration_penalty_pct)?);
    }

    let initial_atk_total = side_alive(&attackers);
    let initial_def_total = side_alive(&defenders);
    let mut rng = Xoshiro128StarStar::from_seed(input.seed);

    let is_forest = matches!(
        input.terrain,
        TerrainKind::DenseForest | TerrainKind::LightForest
    );
    let skipped_opening_volley = input.attacker_doctrine == BattleDoctrine::ForestAmbush
        && (is_forest || input.terrain == TerrainKind::Hills);

    let mut distance_bp: u32 = if skipped_opening_volley { 0 } else { 3_000 };
    let mut melee_ticks: u16 = 0;
    let mut frames: Vec<ReplayFrame> = Vec::with_capacity(MAX_TICKS as usize);

    let atk_elev_adv: i8 = if input.attacker_elevation > input.defender_elevation {
        1
    } else if input.attacker_elevation < input.defender_elevation {
        -1
    } else {
        0
    };
    let def_elev_adv = -atk_elev_adv;

    let mut ticks_elapsed: u16 = 0;

    for tick in 1..=MAX_TICKS {
        if !side_active(&attackers) || !side_active(&defenders) {
            break;
        }
        ticks_elapsed = tick;
        let band = band_from_distance(distance_bp);
        let atk_before = side_alive(&attackers);
        let def_before = side_alive(&defenders);

        let phase: String;

        if distance_bp > 0 {
            // Ranged exchange & movement / kiting phase
            let atk_wants_kite = input.attacker_doctrine == BattleDoctrine::HitAndRun
                && side_arrows(&attackers) > 0
                && attackers.iter().any(|r| r.is_active() && r.stamina_bp > 1_500);
            let def_wants_kite = input.defender_doctrine == BattleDoctrine::HitAndRun
                && side_arrows(&defenders) > 0
                && defenders.iter().any(|r| r.is_active() && r.stamina_bp > 1_500);

            phase = if tick == 1 {
                "OpeningVolley".to_string()
            } else if atk_wants_kite || def_wants_kite {
                "SkirmishKite".to_string()
            } else {
                "Advance".to_string()
            };

            // Simultaneous ranged volleys
            let mut def_pending_losses = vec![0u32; defenders.len()];
            let mut atk_pending_losses = vec![0u32; attackers.len()];

            for shooter in &mut attackers {
                if !shooter.is_active() || shooter.stats.ranged_attack == 0 || shooter.arrows == 0 {
                    continue;
                }
                let prefer_ranged = shooter.order == GroupOrder::FocusRanged;
                if let Some(t_idx) = pick_target_index(&defenders, prefer_ranged, &mut rng) {
                    let kills = compute_ranged_kills(
                        shooter,
                        &defenders[t_idx],
                        input.attacker_doctrine,
                        input.defender_doctrine,
                        atk_elev_adv,
                        input.fortification_pct,
                        input.defender_ration_penalty_pct,
                        0,
                        band,
                        &mut rng,
                    );
                    shooter.arrows = shooter.arrows.saturating_sub(1);
                    shooter.kills = shooter.kills.saturating_add(kills);
                    def_pending_losses[t_idx] = def_pending_losses[t_idx].saturating_add(kills);
                }
            }

            for shooter in &mut defenders {
                if !shooter.is_active() || shooter.stats.ranged_attack == 0 || shooter.arrows == 0 {
                    continue;
                }
                let prefer_ranged = shooter.order == GroupOrder::FocusRanged;
                if let Some(t_idx) = pick_target_index(&attackers, prefer_ranged, &mut rng) {
                    let kills = compute_ranged_kills(
                        shooter,
                        &attackers[t_idx],
                        input.defender_doctrine,
                        input.attacker_doctrine,
                        def_elev_adv,
                        0,
                        0,
                        input.defender_ration_penalty_pct,
                        band,
                        &mut rng,
                    );
                    shooter.arrows = shooter.arrows.saturating_sub(1);
                    shooter.kills = shooter.kills.saturating_add(kills);
                    atk_pending_losses[t_idx] = atk_pending_losses[t_idx].saturating_add(kills);
                }
            }

            for (i, losses) in def_pending_losses.into_iter().enumerate() {
                let morale_shock = if losses > 0 && atk_wants_kite { 160 } else { 0 };
                apply_casualties_and_morale(&mut defenders[i], losses, morale_shock);
            }
            for (i, losses) in atk_pending_losses.into_iter().enumerate() {
                let morale_shock = if losses > 0 && def_wants_kite { 160 } else { 0 };
                apply_casualties_and_morale(&mut attackers[i], losses, morale_shock);
            }

            // Advance / kiting distance closure
            let atk_min_spd = attackers
                .iter()
                .filter(|r| r.is_active())
                .map(|r| r.effective_speed(input.attacker_doctrine))
                .min()
                .unwrap_or(20);
            let def_min_spd = defenders
                .iter()
                .filter(|r| r.is_active())
                .map(|r| r.effective_speed(input.defender_doctrine))
                .min()
                .unwrap_or(20);

            let kite_terrain_bp = terrain_kite_factor_bp(input.terrain);
            let close_bp: u32 = if atk_wants_kite && !def_wants_kite {
                let eff_kite = (atk_min_spd as u64) * kite_terrain_bp / BP;
                let chase = def_min_spd as u64;
                if eff_kite > chase {
                    // Kiting holds distance nearly steady; slow map-edge compression only
                    95 + ((chase * 4) as u32)
                } else {
                    (((chase - eff_kite) * 26) as u32).max(240)
                }
            } else if def_wants_kite && !atk_wants_kite {
                let eff_kite = (def_min_spd as u64) * kite_terrain_bp / BP;
                let chase = atk_min_spd as u64;
                if eff_kite > chase {
                    95 + ((chase * 4) as u32)
                } else {
                    (((chase - eff_kite) * 26) as u32).max(240)
                }
            } else {
                // Both sides close or one holds while the other marches in
                let closer = atk_min_spd.max(def_min_spd) as u32;
                (closer * 26).clamp(380, 1_150)
            };

            distance_bp = distance_bp.saturating_sub(close_bp);

            // Stamina drain during advance/kiting (heavy infantry chasing skirmishers tires faster)
            for r in &mut attackers {
                if r.is_active() {
                    let drain = if atk_wants_kite {
                        r.stats.stamina_drain_bp * 85 / 100
                    } else {
                        r.stats.stamina_drain_bp * 70 / 100
                    };
                    r.stamina_bp = r.stamina_bp.saturating_sub(drain);
                }
            }
            for r in &mut defenders {
                if r.is_active() {
                    let drain = if atk_wants_kite {
                        r.stats.stamina_drain_bp * 125 / 100
                    } else {
                        r.stats.stamina_drain_bp * 60 / 100
                    };
                    r.stamina_bp = r.stamina_bp.saturating_sub(drain);
                }
            }
        } else {
            // Melee clash
            melee_ticks += 1;
            let ambush_shock = skipped_opening_volley && melee_ticks <= 2;
            let charge_bonus = melee_ticks == 1;
            phase = if ambush_shock {
                "ForestAmbush".to_string()
            } else if charge_bonus {
                "Charge".to_string()
            } else {
                "MeleeClash".to_string()
            };

            let mut def_pending = vec![0u32; defenders.len()];
            let mut atk_pending = vec![0u32; attackers.len()];

            for r in &mut attackers {
                if !r.is_active() {
                    continue;
                }
                let prefer_ranged = r.order == GroupOrder::FocusRanged;
                if let Some(t_idx) = pick_target_index(&defenders, prefer_ranged, &mut rng) {
                    let kills = compute_melee_kills(
                        r,
                        &defenders[t_idx],
                        input.attacker_doctrine,
                        input.defender_doctrine,
                        true,
                        input.terrain,
                        input.season,
                        atk_elev_adv,
                        input.river_crossing,
                        input.fortification_pct,
                        0,
                        input.defender_ration_penalty_pct,
                        ambush_shock,
                        charge_bonus,
                        &mut rng,
                    );
                    r.kills = r.kills.saturating_add(kills);
                    def_pending[t_idx] = def_pending[t_idx].saturating_add(kills);
                }
            }

            for r in &mut defenders {
                if !r.is_active() {
                    continue;
                }
                let prefer_ranged = r.order == GroupOrder::FocusRanged;
                if let Some(t_idx) = pick_target_index(&attackers, prefer_ranged, &mut rng) {
                    let kills = compute_melee_kills(
                        r,
                        &attackers[t_idx],
                        input.defender_doctrine,
                        input.attacker_doctrine,
                        false,
                        input.terrain,
                        input.season,
                        def_elev_adv,
                        false,
                        0,
                        input.defender_ration_penalty_pct,
                        0,
                        false,
                        charge_bonus,
                        &mut rng,
                    );
                    r.kills = r.kills.saturating_add(kills);
                    atk_pending[t_idx] = atk_pending[t_idx].saturating_add(kills);
                }
            }

            let def_shock = if ambush_shock { 700 } else if charge_bonus { 260 } else { 80 };
            let atk_shock = if charge_bonus { 180 } else { 80 };
            for (i, losses) in def_pending.into_iter().enumerate() {
                apply_casualties_and_morale(&mut defenders[i], losses, def_shock);
            }
            for (i, losses) in atk_pending.into_iter().enumerate() {
                apply_casualties_and_morale(&mut attackers[i], losses, atk_shock);
            }

            for r in &mut attackers {
                if r.is_active() {
                    r.stamina_bp = r.stamina_bp.saturating_sub(r.stats.stamina_drain_bp);
                }
            }
            for r in &mut defenders {
                if r.is_active() {
                    r.stamina_bp = r.stamina_bp.saturating_sub(r.stats.stamina_drain_bp);
                }
            }
        }

        let atk_after = side_alive(&attackers);
        let def_after = side_alive(&defenders);
        let atk_losses = atk_before.saturating_sub(atk_after);
        let def_losses = def_before.saturating_sub(def_after);

        frames.push(ReplayFrame {
            tick,
            band: band_from_distance(distance_bp),
            distance_bp,
            phase: phase.clone(),
            attacker_alive: atk_after,
            defender_alive: def_after,
            attacker_morale_bp: side_avg_morale_bp(&attackers),
            defender_morale_bp: side_avg_morale_bp(&defenders),
            attacker_arrows: side_arrows(&attackers),
            defender_arrows: side_arrows(&defenders),
            attacker_losses: atk_losses,
            defender_losses: def_losses,
            summary: format!(
                "Tick {tick} [{phase}]: Attacker -{atk_losses} ({atk_after} left), Defender -{def_losses} ({def_after} left)"
            ),
        });
    }

    let atk_active = side_active(&attackers);
    let def_active = side_active(&defenders);

    // One-tick pursuit phase when one side breaks while the victor still stands in melee/skirmish
    if atk_active != def_active && distance_bp <= 1_200 {
        if atk_active && !def_active {
            let pursuer_power: u32 = attackers.iter().filter(|r| r.is_active()).map(|r| r.count).sum();
            for d in &mut defenders {
                if d.count > 0 {
                    let pursuit_loss = (d.count / 4).min(pursuer_power / 3 + 4);
                    d.count = d.count.saturating_sub(pursuit_loss);
                }
            }
        } else if def_active && !atk_active {
            let pursuer_power: u32 = defenders.iter().filter(|r| r.is_active()).map(|r| r.count).sum();
            for a in &mut attackers {
                if a.count > 0 {
                    let pursuit_loss = (a.count / 4).min(pursuer_power / 3 + 4);
                    a.count = a.count.saturating_sub(pursuit_loss);
                }
            }
        }
    }

    let final_atk = side_alive(&attackers);
    let final_def = side_alive(&defenders);

    let winner = match (atk_active, def_active) {
        (true, false) => BattleWinner::Attacker,
        (false, true) => BattleWinner::Defender,
        _ => {
            let atk_pct = (final_atk as u64) * BP / (initial_atk_total.max(1) as u64);
            let def_pct = (final_def as u64) * BP / (initial_def_total.max(1) as u64);
            if atk_pct > def_pct + 400 {
                BattleWinner::Attacker
            } else if def_pct > atk_pct + 400 {
                BattleWinner::Defender
            } else {
                BattleWinner::Draw
            }
        }
    };

    let to_outcome = |r: &SimRegiment, won: bool| -> RegimentOutcome {
        let base_xp = 20 + (r.kills * 2).min(90) + if won { 25 } else { 0 };
        let xp_gained = if r.count > 0 { base_xp } else { 0 };
        RegimentOutcome {
            id: r.id.clone(),
            remaining_count: r.count,
            kills: r.kills,
            xp_gained,
            routed: r.routed,
            remaining_stamina_bp: r.stamina_bp,
            remaining_morale_bp: r.morale_bp,
        }
    };

    let attacker_outcomes: Vec<RegimentOutcome> = attackers
        .iter()
        .map(|r| to_outcome(r, winner == BattleWinner::Attacker))
        .collect();
    let defender_outcomes: Vec<RegimentOutcome> = defenders
        .iter()
        .map(|r| to_outcome(r, winner == BattleWinner::Defender))
        .collect();

    Ok(LandBattleResult {
        winner,
        ticks: ticks_elapsed,
        attacker_casualties: initial_atk_total.saturating_sub(final_atk),
        defender_casualties: initial_def_total.saturating_sub(final_def),
        skipped_opening_volley,
        attackers: attacker_outcomes,
        defenders: defender_outcomes,
        frames,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn reg(id: &str, kind: RegimentArchetype, count: u32, order: GroupOrder) -> CombatRegimentInput {
        CombatRegimentInput {
            id: id.to_string(),
            kind,
            count,
            max_count: count,
            xp: 0,
            gear_tier: 0,
            order,
        }
    }

    #[test]
    fn hit_and_run_fast_archers_outperform_static_stand_and_fight_vs_slow_heavy_infantry() {
        let make_input = |doctrine: BattleDoctrine, order: GroupOrder| LandBattleInput {
            seed: 4242,
            terrain: TerrainKind::Farmland,
            season: SeasonKind::Summer,
            attacker_elevation: 1,
            defender_elevation: 1,
            river_crossing: false,
            fortification_pct: 0,
            defender_ration_penalty_pct: 0,
            attacker_doctrine: doctrine,
            defender_doctrine: BattleDoctrine::ShieldWall,
            attackers: vec![
                reg("a1", RegimentArchetype::Archers, 60, order),
                reg("a2", RegimentArchetype::Archers, 60, order),
            ],
            defenders: vec![
                reg("d1", RegimentArchetype::Huskarls, 60, GroupOrder::Hold),
            ],
        };

        let kite_res = simulate_land_battle(&make_input(BattleDoctrine::HitAndRun, GroupOrder::Skirmish))
            .expect("kite battle must succeed");
        let static_res = simulate_land_battle(&make_input(BattleDoctrine::ShieldWall, GroupOrder::Hold))
            .expect("static battle must succeed");

        assert_eq!(kite_res.winner, BattleWinner::Attacker);
        assert!(
            kite_res.attacker_casualties < static_res.attacker_casualties,
            "Hit-and-Run casualties ({}) must be strictly lower than static stand-and-fight ({})",
            kite_res.attacker_casualties,
            static_res.attacker_casualties
        );
        assert!(
            kite_res.defender_casualties > static_res.defender_casualties
                || kite_res.winner != static_res.winner,
            "Hit-and-Run must inflict superior outcome vs static stand-and-fight"
        );
    }

    #[test]
    fn forest_ambush_skips_opening_volley_and_starts_in_melee() {
        let input = LandBattleInput {
            seed: 793,
            terrain: TerrainKind::DenseForest,
            season: SeasonKind::Autumn,
            attacker_elevation: 1,
            defender_elevation: 1,
            river_crossing: false,
            fortification_pct: 0,
            defender_ration_penalty_pct: 0,
            attacker_doctrine: BattleDoctrine::ForestAmbush,
            defender_doctrine: BattleDoctrine::ShieldWall,
            attackers: vec![reg("a1", RegimentArchetype::HirdWarriors, 80, GroupOrder::Flank)],
            defenders: vec![reg("d1", RegimentArchetype::Archers, 60, GroupOrder::Hold)],
        };

        let res = simulate_land_battle(&input).expect("ambush must succeed");
        assert!(res.skipped_opening_volley);
        assert!(!res.frames.is_empty());
        assert_eq!(res.frames[0].band, DistanceBand::Melee);
        assert_eq!(res.frames[0].distance_bp, 0);
        assert_eq!(res.frames[0].phase, "ForestAmbush");
    }

    #[test]
    fn ration_penalty_lowers_defender_garrison_combat_power() {
        let make_assault = |ration_pen: u16| LandBattleInput {
            seed: 9001,
            terrain: TerrainKind::Settlement,
            season: SeasonKind::Winter,
            attacker_elevation: 1,
            defender_elevation: 1,
            river_crossing: false,
            fortification_pct: 20,
            defender_ration_penalty_pct: ration_pen,
            attacker_doctrine: BattleDoctrine::WedgeCharge,
            defender_doctrine: BattleDoctrine::ShieldWall,
            attackers: vec![
                reg("a1", RegimentArchetype::HirdWarriors, 80, GroupOrder::Flank),
                reg("a2", RegimentArchetype::HirdWarriors, 80, GroupOrder::Hold),
            ],
            defenders: vec![
                reg("d1", RegimentArchetype::Spearmen, 80, GroupOrder::Hold),
                reg("d2", RegimentArchetype::HirdWarriors, 60, GroupOrder::Hold),
            ],
        };

        let full_rations = simulate_land_battle(&make_assault(0)).unwrap();
        let starvation_rations = simulate_land_battle(&make_assault(45)).unwrap();

        assert!(
            starvation_rations.attacker_casualties < full_rations.attacker_casualties,
            "Starving garrison must inflict fewer attacker casualties ({} vs {})",
            starvation_rations.attacker_casualties,
            full_rations.attacker_casualties
        );
        assert!(
            starvation_rations.winner == BattleWinner::Attacker
                || starvation_rations.ticks <= full_rations.ticks,
            "Starving garrison must break faster or lose decisively"
        );
    }

    #[test]
    fn hundred_random_battles_are_bit_identical_across_repeated_runs() {
        let mut rng = Xoshiro128StarStar::from_seed(0xC0BA_771E);
        let doctrines = [
            BattleDoctrine::ShieldWall,
            BattleDoctrine::HitAndRun,
            BattleDoctrine::WedgeCharge,
            BattleDoctrine::ForestAmbush,
            BattleDoctrine::FeignedRetreat,
        ];
        let terrains = [
            TerrainKind::Farmland,
            TerrainKind::LightForest,
            TerrainKind::DenseForest,
            TerrainKind::Hills,
            TerrainKind::Settlement,
        ];
        let kinds = [
            RegimentArchetype::HirdWarriors,
            RegimentArchetype::Spearmen,
            RegimentArchetype::Archers,
            RegimentArchetype::Scouts,
            RegimentArchetype::Huskarls,
        ];

        for i in 0..100u64 {
            let s = rng.next_u32() as u64;
            let input = LandBattleInput {
                seed: s + i * 97,
                terrain: terrains[(rng.next_u32() as usize) % terrains.len()],
                season: SeasonKind::Summer,
                attacker_elevation: ((rng.next_u32() % 3) + 1) as u8,
                defender_elevation: ((rng.next_u32() % 3) + 1) as u8,
                river_crossing: (rng.next_u32() & 1) == 1,
                fortification_pct: (rng.next_u32() % 25) as u16,
                defender_ration_penalty_pct: (rng.next_u32() % 30) as u16,
                attacker_doctrine: doctrines[(rng.next_u32() as usize) % doctrines.len()],
                defender_doctrine: doctrines[(rng.next_u32() as usize) % doctrines.len()],
                attackers: vec![
                    reg("a1", kinds[(rng.next_u32() as usize) % kinds.len()], 60, GroupOrder::Skirmish),
                    reg("a2", kinds[(rng.next_u32() as usize) % kinds.len()], 50, GroupOrder::Flank),
                ],
                defenders: vec![
                    reg("d1", kinds[(rng.next_u32() as usize) % kinds.len()], 60, GroupOrder::Hold),
                    reg("d2", kinds[(rng.next_u32() as usize) % kinds.len()], 50, GroupOrder::FocusRanged),
                ],
            };

            let r1 = serde_json::to_string(&simulate_land_battle(&input).unwrap()).unwrap();
            let r2 = serde_json::to_string(&simulate_land_battle(&input).unwrap()).unwrap();
            assert_eq!(r1, r2, "Battle {i} diverged between identical runs");
        }
    }
}
