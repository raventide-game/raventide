use std::collections::HashSet;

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

fn terrain_defense_pct(terrain: TerrainKind) -> i64 {
    match terrain {
        TerrainKind::Farmland => 0,
        TerrainKind::LightForest => 15,
        TerrainKind::DenseForest => 25,
        TerrainKind::Hills => 25,
        TerrainKind::Mountains => 40,
        TerrainKind::Tundra => 10,
        TerrainKind::Settlement => 20,
        TerrainKind::Coast => -10,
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
    fn from_input(
        inp: &CombatRegimentInput,
        doctrine: BattleDoctrine,
        ration_penalty_pct: u16,
    ) -> Result<Self, String> {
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
        let doctrine_morale_bonus = if doctrine == BattleDoctrine::ShieldWall {
            1_000
        } else {
            0
        };
        let penalty_mult = 100u64.saturating_sub(ration_penalty_pct.min(75) as u64);
        let base_morale = ((stats
            .base_morale_bp
            .saturating_add(morale_bonus)
            .saturating_add(doctrine_morale_bonus)) as u64
            * penalty_mult
            / 100)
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

    fn can_kite(&self) -> bool {
        self.is_active() && self.stats.ranged_attack > 0 && self.arrows > 0 && self.stamina_bp > 1_500
    }

    fn effective_speed(&self, doctrine: BattleDoctrine, is_kiting: bool) -> u32 {
        let mut spd = self.stats.speed as u64;
        if is_kiting {
            if self.order == GroupOrder::Skirmish {
                spd = spd * 128 / 100;
            } else {
                spd = spd * 120 / 100;
            }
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
    if shooter.order == GroupOrder::Skirmish && band != DistanceBand::Melee {
        atk = atk * 108 / 100;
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
    } else if target.order == GroupOrder::Skirmish && band != DistanceBand::Melee {
        mitigation_bp = mitigation_bp * 88 / 100;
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
        let def_mod_pct = (100i64 + t_def + fortification_pct.min(60) as i64).max(20) as u64;
        def = def * def_mod_pct / 100;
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
    doctrine: BattleDoctrine,
    losses: u32,
    shock_morale_bp: u32,
) -> u32 {
    if losses == 0 && shock_morale_bp == 0 {
        return 0;
    }
    let actual_loss = losses.min(reg.count);
    reg.count = reg.count.saturating_sub(actual_loss);

    let loss_ratio_bp = if reg.initial_count > 0 {
        ((actual_loss as u64) * BP / (reg.initial_count as u64)) as u32
    } else {
        0
    };
    let mut morale_drop = (loss_ratio_bp * 7 / 10).saturating_add(shock_morale_bp);
    if doctrine == BattleDoctrine::ShieldWall {
        morale_drop = morale_drop * 75 / 100;
    }
    reg.morale_bp = reg.morale_bp.saturating_sub(morale_drop);
    if reg.count == 0 || reg.morale_bp < ROUT_MORALE_BP {
        reg.routed = true;
    }
    actual_loss
}

fn allocate_capped_kills(
    attackers: &mut [SimRegiment],
    contributions: &[(usize, usize, u32)],
    actual_deaths: &[u32],
) {
    for (t_idx, &deaths) in actual_deaths.iter().enumerate() {
        if deaths == 0 {
            continue;
        }
        let target_contribs: Vec<(usize, u32)> = contributions
            .iter()
            .filter(|&&(_, ti, raw)| ti == t_idx && raw > 0)
            .map(|&(si, _, raw)| (si, raw))
            .collect();
        let raw_sum: u64 = target_contribs.iter().map(|&(_, r)| r as u64).sum();
        if raw_sum == 0 {
            continue;
        }
        if raw_sum <= deaths as u64 {
            for (si, raw) in target_contribs {
                attackers[si].kills = attackers[si].kills.saturating_add(raw);
            }
            continue;
        }
        let mut allocated = vec![0u32; target_contribs.len()];
        let mut used: u32 = 0;
        for (idx, &(_, raw)) in target_contribs.iter().enumerate() {
            let share = ((raw as u64) * (deaths as u64) / raw_sum) as u32;
            let capped = share.min(raw);
            allocated[idx] = capped;
            used = used.saturating_add(capped);
        }
        let mut rem = deaths.saturating_sub(used);
        for (idx, &(_, raw)) in target_contribs.iter().enumerate() {
            if rem == 0 {
                break;
            }
            if allocated[idx] < raw {
                allocated[idx] += 1;
                rem -= 1;
            }
        }
        for (idx, &(si, _)) in target_contribs.iter().enumerate() {
            attackers[si].kills = attackers[si].kills.saturating_add(allocated[idx]);
        }
    }
}

fn credit_pursuit_kills(victors: &mut [SimRegiment], total_deaths: u32) {
    if total_deaths == 0 {
        return;
    }
    let active_indices: Vec<usize> = victors
        .iter()
        .enumerate()
        .filter(|(_, r)| r.is_active())
        .map(|(i, _)| i)
        .collect();
    let total_power: u64 = active_indices.iter().map(|&i| victors[i].count as u64).sum();
    if total_power == 0 {
        return;
    }
    let mut credited = 0u32;
    for &i in &active_indices {
        let share = ((victors[i].count as u64) * (total_deaths as u64) / total_power) as u32;
        victors[i].kills = victors[i].kills.saturating_add(share);
        credited = credited.saturating_add(share);
    }
    let rem = total_deaths.saturating_sub(credited);
    if rem > 0 {
        let first = active_indices[0];
        victors[first].kills = victors[first].kills.saturating_add(rem);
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

    let mut seen_ids = HashSet::with_capacity(input.attackers.len() + input.defenders.len());
    for r in input.attackers.iter().chain(input.defenders.iter()) {
        if r.id.is_empty() || r.id.len() > 64 {
            return Err("Invalid regiment id length".to_string());
        }
        if !seen_ids.insert(r.id.as_str()) {
            return Err(format!("Duplicate regiment id: {}", r.id));
        }
    }

    let mut attackers = Vec::with_capacity(input.attackers.len());
    for r in &input.attackers {
        attackers.push(SimRegiment::from_input(r, input.attacker_doctrine, 0)?);
    }
    let mut defenders = Vec::with_capacity(input.defenders.len());
    for r in &input.defenders {
        defenders.push(SimRegiment::from_input(
            r,
            input.defender_doctrine,
            input.defender_ration_penalty_pct,
        )?);
    }

    let initial_atk_total = side_alive(&attackers);
    let initial_def_total = side_alive(&defenders);
    let mut rng = Xoshiro128StarStar::from_seed(input.seed);

    let atk_ambushes = input.terrain == TerrainKind::DenseForest
        && input.attacker_doctrine == BattleDoctrine::ForestAmbush;
    let def_ambushes = input.terrain == TerrainKind::DenseForest
        && input.defender_doctrine == BattleDoctrine::ForestAmbush;
    let skipped_opening_volley = atk_ambushes || def_ambushes;

    let mut distance_bp: u32 = if skipped_opening_volley { 0 } else { 3_000 };
    let mut melee_ticks: u16 = 0;
    let mut frames: Vec<ReplayFrame> = Vec::with_capacity((MAX_TICKS + 1) as usize);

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
            let atk_wants_kite = (input.attacker_doctrine == BattleDoctrine::HitAndRun
                || (input.attacker_doctrine == BattleDoctrine::FeignedRetreat && distance_bp >= 1_200))
                && attackers.iter().any(|r| r.can_kite());
            let def_wants_kite = (input.defender_doctrine == BattleDoctrine::HitAndRun
                || (input.defender_doctrine == BattleDoctrine::FeignedRetreat && distance_bp >= 1_200))
                && defenders.iter().any(|r| r.can_kite());

            phase = if tick == 1 {
                "OpeningVolley".to_string()
            } else if atk_wants_kite || def_wants_kite {
                "SkirmishKite".to_string()
            } else {
                "Advance".to_string()
            };

            // Simultaneous ranged volleys with capped kill attribution
            let mut def_pending_losses = vec![0u32; defenders.len()];
            let mut atk_pending_losses = vec![0u32; attackers.len()];
            let mut atk_contribs: Vec<(usize, usize, u32)> = Vec::new();
            let mut def_contribs: Vec<(usize, usize, u32)> = Vec::new();

            for (si, shooter) in attackers.iter_mut().enumerate() {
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
                    atk_contribs.push((si, t_idx, kills));
                    def_pending_losses[t_idx] = def_pending_losses[t_idx].saturating_add(kills);
                }
            }

            for (si, shooter) in defenders.iter_mut().enumerate() {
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
                    def_contribs.push((si, t_idx, kills));
                    atk_pending_losses[t_idx] = atk_pending_losses[t_idx].saturating_add(kills);
                }
            }

            let mut def_actual_deaths = vec![0u32; defenders.len()];
            for (i, losses) in def_pending_losses.into_iter().enumerate() {
                let morale_shock = if losses > 0 && atk_wants_kite { 160 } else { 0 };
                def_actual_deaths[i] = apply_casualties_and_morale(
                    &mut defenders[i],
                    input.defender_doctrine,
                    losses,
                    morale_shock,
                );
            }
            let mut atk_actual_deaths = vec![0u32; attackers.len()];
            for (i, losses) in atk_pending_losses.into_iter().enumerate() {
                let morale_shock = if losses > 0 && def_wants_kite { 160 } else { 0 };
                atk_actual_deaths[i] = apply_casualties_and_morale(
                    &mut attackers[i],
                    input.attacker_doctrine,
                    losses,
                    morale_shock,
                );
            }
            allocate_capped_kills(&mut attackers, &atk_contribs, &def_actual_deaths);
            allocate_capped_kills(&mut defenders, &def_contribs, &atk_actual_deaths);

            // Advance / kiting distance closure only if both sides remain active post-volley
            if side_active(&attackers) && side_active(&defenders) {
                let post_atk_wants_kite = (input.attacker_doctrine == BattleDoctrine::HitAndRun
                    || (input.attacker_doctrine == BattleDoctrine::FeignedRetreat
                        && distance_bp >= 1_200))
                    && attackers.iter().any(|r| r.can_kite());
                let post_def_wants_kite = (input.defender_doctrine == BattleDoctrine::HitAndRun
                    || (input.defender_doctrine == BattleDoctrine::FeignedRetreat
                        && distance_bp >= 1_200))
                    && defenders.iter().any(|r| r.can_kite());

                let kite_terrain_bp = terrain_kite_factor_bp(input.terrain);
                let close_bp: u32 = if post_atk_wants_kite && !post_def_wants_kite {
                    let kiter_spd = attackers
                        .iter()
                        .filter(|r| r.is_active())
                        .map(|r| r.effective_speed(input.attacker_doctrine, true))
                        .min()
                        .unwrap_or(20);
                    let chaser_spd = defenders
                        .iter()
                        .filter(|r| r.is_active())
                        .map(|r| r.effective_speed(input.defender_doctrine, false))
                        .max()
                        .unwrap_or(20);
                    let eff_kite = (kiter_spd as u64) * kite_terrain_bp / BP;
                    let chase = chaser_spd as u64;
                    if eff_kite > chase {
                        95 + ((chase * 4) as u32)
                    } else {
                        (((chase - eff_kite) * 26) as u32).max(320)
                    }
                } else if post_def_wants_kite && !post_atk_wants_kite {
                    let kiter_spd = defenders
                        .iter()
                        .filter(|r| r.is_active())
                        .map(|r| r.effective_speed(input.defender_doctrine, true))
                        .min()
                        .unwrap_or(20);
                    let chaser_spd = attackers
                        .iter()
                        .filter(|r| r.is_active())
                        .map(|r| r.effective_speed(input.attacker_doctrine, false))
                        .max()
                        .unwrap_or(20);
                    let eff_kite = (kiter_spd as u64) * kite_terrain_bp / BP;
                    let chase = chaser_spd as u64;
                    if eff_kite > chase {
                        95 + ((chase * 4) as u32)
                    } else {
                        (((chase - eff_kite) * 26) as u32).max(320)
                    }
                } else {
                    let atk_spd = attackers
                        .iter()
                        .filter(|r| r.is_active())
                        .map(|r| r.effective_speed(input.attacker_doctrine, false))
                        .max()
                        .unwrap_or(20);
                    let def_spd = defenders
                        .iter()
                        .filter(|r| r.is_active())
                        .map(|r| r.effective_speed(input.defender_doctrine, false))
                        .max()
                        .unwrap_or(20);
                    let closer = atk_spd.max(def_spd);
                    (closer * 26).clamp(380, 1_150)
                };

                distance_bp = distance_bp.saturating_sub(close_bp);

                // Symmetric stamina drain during advance/kiting
                let (atk_drain_pct, def_drain_pct) = if post_atk_wants_kite && !post_def_wants_kite {
                    (70u32, 125u32)
                } else if post_def_wants_kite && !post_atk_wants_kite {
                    (125u32, 70u32)
                } else {
                    (100u32, 100u32)
                };
                for r in &mut attackers {
                    if r.is_active() {
                        let drain = r.stats.stamina_drain_bp * atk_drain_pct / 100;
                        r.stamina_bp = r.stamina_bp.saturating_sub(drain);
                    }
                }
                for r in &mut defenders {
                    if r.is_active() {
                        let drain = r.stats.stamina_drain_bp * def_drain_pct / 100;
                        r.stamina_bp = r.stamina_bp.saturating_sub(drain);
                    }
                }
            }
        } else {
            // Melee clash
            melee_ticks += 1;
            let atk_ambush_shock = atk_ambushes && melee_ticks <= 2;
            let def_ambush_shock = def_ambushes && melee_ticks <= 2;
            let charge_bonus = melee_ticks == 1;
            phase = if atk_ambush_shock || def_ambush_shock {
                "ForestAmbush".to_string()
            } else if charge_bonus {
                "Charge".to_string()
            } else {
                "MeleeClash".to_string()
            };

            let mut def_pending = vec![0u32; defenders.len()];
            let mut atk_pending = vec![0u32; attackers.len()];
            let mut atk_contribs: Vec<(usize, usize, u32)> = Vec::new();
            let mut def_contribs: Vec<(usize, usize, u32)> = Vec::new();

            for (si, r) in attackers.iter_mut().enumerate() {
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
                        atk_ambush_shock,
                        charge_bonus,
                        &mut rng,
                    );
                    atk_contribs.push((si, t_idx, kills));
                    def_pending[t_idx] = def_pending[t_idx].saturating_add(kills);
                }
            }

            for (si, r) in defenders.iter_mut().enumerate() {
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
                        def_ambush_shock,
                        charge_bonus,
                        &mut rng,
                    );
                    def_contribs.push((si, t_idx, kills));
                    atk_pending[t_idx] = atk_pending[t_idx].saturating_add(kills);
                }
            }

            let def_shock = if atk_ambush_shock { 700 } else if charge_bonus { 260 } else { 80 };
            let atk_shock = if def_ambush_shock { 700 } else if charge_bonus { 180 } else { 80 };
            let mut def_actual_deaths = vec![0u32; defenders.len()];
            for (i, losses) in def_pending.into_iter().enumerate() {
                def_actual_deaths[i] = apply_casualties_and_morale(
                    &mut defenders[i],
                    input.defender_doctrine,
                    losses,
                    def_shock,
                );
            }
            let mut atk_actual_deaths = vec![0u32; attackers.len()];
            for (i, losses) in atk_pending.into_iter().enumerate() {
                atk_actual_deaths[i] = apply_casualties_and_morale(
                    &mut attackers[i],
                    input.attacker_doctrine,
                    losses,
                    atk_shock,
                );
            }
            allocate_capped_kills(&mut attackers, &atk_contribs, &def_actual_deaths);
            allocate_capped_kills(&mut defenders, &def_contribs, &atk_actual_deaths);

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
        let mut pursuit_atk_losses = 0u32;
        let mut pursuit_def_losses = 0u32;
        if atk_active && !def_active {
            let pursuer_power: u32 = attackers.iter().filter(|r| r.is_active()).map(|r| r.count).sum();
            for d in &mut defenders {
                if d.count > 0 {
                    let pursuit_loss = (d.count / 4).min(pursuer_power / 3 + 4).min(d.count);
                    d.count = d.count.saturating_sub(pursuit_loss);
                    pursuit_def_losses = pursuit_def_losses.saturating_add(pursuit_loss);
                }
            }
            credit_pursuit_kills(&mut attackers, pursuit_def_losses);
        } else if def_active && !atk_active {
            let pursuer_power: u32 = defenders.iter().filter(|r| r.is_active()).map(|r| r.count).sum();
            for a in &mut attackers {
                if a.count > 0 {
                    let pursuit_loss = (a.count / 4).min(pursuer_power / 3 + 4).min(a.count);
                    a.count = a.count.saturating_sub(pursuit_loss);
                    pursuit_atk_losses = pursuit_atk_losses.saturating_add(pursuit_loss);
                }
            }
            credit_pursuit_kills(&mut defenders, pursuit_atk_losses);
        }
        if pursuit_atk_losses > 0 || pursuit_def_losses > 0 {
            ticks_elapsed = ticks_elapsed.saturating_add(1);
            let atk_after = side_alive(&attackers);
            let def_after = side_alive(&defenders);
            frames.push(ReplayFrame {
                tick: ticks_elapsed,
                band: band_from_distance(distance_bp),
                distance_bp,
                phase: "Pursuit".to_string(),
                attacker_alive: atk_after,
                defender_alive: def_after,
                attacker_morale_bp: side_avg_morale_bp(&attackers),
                defender_morale_bp: side_avg_morale_bp(&defenders),
                attacker_arrows: side_arrows(&attackers),
                defender_arrows: side_arrows(&defenders),
                attacker_losses: pursuit_atk_losses,
                defender_losses: pursuit_def_losses,
                summary: format!(
                    "Tick {ticks_elapsed} [Pursuit]: Attacker -{pursuit_atk_losses} ({atk_after} left), Defender -{pursuit_def_losses} ({def_after} left)"
                ),
            });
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
        let kill_xp = (r.kills * 2).min(90);
        let xp_gained = if r.count == 0 {
            0
        } else if r.routed {
            kill_xp
        } else {
            20 + kill_xp + if won { 25 } else { 0 }
        };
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

    #[test]
    fn forest_ambush_only_triggers_in_dense_forest_and_works_for_defender_too() {
        let base = |terrain: TerrainKind, atk_doc: BattleDoctrine, def_doc: BattleDoctrine| LandBattleInput {
            seed: 793,
            terrain,
            season: SeasonKind::Autumn,
            attacker_elevation: 1,
            defender_elevation: 1,
            river_crossing: false,
            fortification_pct: 0,
            defender_ration_penalty_pct: 0,
            attacker_doctrine: atk_doc,
            defender_doctrine: def_doc,
            attackers: vec![reg("a1", RegimentArchetype::HirdWarriors, 80, GroupOrder::Flank)],
            defenders: vec![reg("d1", RegimentArchetype::HirdWarriors, 80, GroupOrder::Hold)],
        };

        // Must NOT trigger on Hills or LightForest
        let hills = simulate_land_battle(&base(TerrainKind::Hills, BattleDoctrine::ForestAmbush, BattleDoctrine::ShieldWall)).unwrap();
        assert!(!hills.skipped_opening_volley, "ForestAmbush must not trigger on Hills");
        let light = simulate_land_battle(&base(TerrainKind::LightForest, BattleDoctrine::ForestAmbush, BattleDoctrine::ShieldWall)).unwrap();
        assert!(!light.skipped_opening_volley, "ForestAmbush must not trigger on LightForest");

        // MUST trigger for defender in DenseForest
        let def_ambush = simulate_land_battle(&base(TerrainKind::DenseForest, BattleDoctrine::ShieldWall, BattleDoctrine::ForestAmbush)).unwrap();
        assert!(def_ambush.skipped_opening_volley, "Defender ForestAmbush must trigger in DenseForest");
        assert_eq!(def_ambush.frames[0].distance_bp, 0);
        assert_eq!(def_ambush.frames[0].phase, "ForestAmbush");
    }

    #[test]
    fn fast_scouts_close_on_kiters_and_stamina_drain_is_symmetric() {
        // Defender kites vs Attacker chasing: attacker should drain MORE stamina than kiting defender
        let def_kite = LandBattleInput {
            seed: 101,
            terrain: TerrainKind::Farmland,
            season: SeasonKind::Summer,
            attacker_elevation: 1,
            defender_elevation: 1,
            river_crossing: false,
            fortification_pct: 0,
            defender_ration_penalty_pct: 0,
            attacker_doctrine: BattleDoctrine::ShieldWall,
            defender_doctrine: BattleDoctrine::HitAndRun,
            attackers: vec![reg("a1", RegimentArchetype::HirdWarriors, 80, GroupOrder::Hold)],
            defenders: vec![reg("d1", RegimentArchetype::Archers, 60, GroupOrder::Skirmish)],
        };
        let atk_kite = LandBattleInput {
            seed: 101,
            terrain: TerrainKind::Farmland,
            season: SeasonKind::Summer,
            attacker_elevation: 1,
            defender_elevation: 1,
            river_crossing: false,
            fortification_pct: 0,
            defender_ration_penalty_pct: 0,
            attacker_doctrine: BattleDoctrine::HitAndRun,
            defender_doctrine: BattleDoctrine::ShieldWall,
            attackers: vec![reg("a1", RegimentArchetype::Archers, 60, GroupOrder::Skirmish)],
            defenders: vec![reg("d1", RegimentArchetype::HirdWarriors, 80, GroupOrder::Hold)],
        };
        let r_def = simulate_land_battle(&def_kite).unwrap();
        let r_atk = simulate_land_battle(&atk_kite).unwrap();
        // Defender kiting should have similar remaining stamina to attacker kiting in mirror match
        assert!(
            (r_def.defenders[0].remaining_stamina_bp as i32 - r_atk.attackers[0].remaining_stamina_bp as i32).abs() <= 400,
            "Kiting stamina drain must be symmetric: def_kite={} vs atk_kite={}",
            r_def.defenders[0].remaining_stamina_bp,
            r_atk.attackers[0].remaining_stamina_bp
        );

        // Mixed chaser (Huskarls + fast Scouts) should close faster than Huskarls alone
        let huskarl_only = LandBattleInput {
            seed: 202,
            terrain: TerrainKind::Farmland,
            season: SeasonKind::Summer,
            attacker_elevation: 1,
            defender_elevation: 1,
            river_crossing: false,
            fortification_pct: 0,
            defender_ration_penalty_pct: 0,
            attacker_doctrine: BattleDoctrine::HitAndRun,
            defender_doctrine: BattleDoctrine::WedgeCharge,
            attackers: vec![reg("a1", RegimentArchetype::Archers, 50, GroupOrder::Skirmish)],
            defenders: vec![reg("d1", RegimentArchetype::Huskarls, 60, GroupOrder::Flank)],
        };
        let with_scouts = LandBattleInput {
            defenders: vec![
                reg("d1", RegimentArchetype::Huskarls, 60, GroupOrder::Flank),
                reg("d2", RegimentArchetype::Scouts, 40, GroupOrder::Flank),
            ],
            ..huskarl_only.clone()
        };
        let r_slow = simulate_land_battle(&huskarl_only).unwrap();
        let r_fast = simulate_land_battle(&with_scouts).unwrap();
        assert!(
            r_fast.frames[0].distance_bp < r_slow.frames[0].distance_bp,
            "Fast scouts must close gap faster ({} vs {}) instead of being capped by Huskarls min speed",
            r_fast.frames[0].distance_bp,
            r_slow.frames[0].distance_bp
        );
    }

    #[test]
    fn simultaneous_kills_never_exceed_casualties_and_pursuit_frames_match_totals() {
        let input = LandBattleInput {
            seed: 303,
            terrain: TerrainKind::DenseForest,
            season: SeasonKind::Summer,
            attacker_elevation: 2,
            defender_elevation: 1,
            river_crossing: false,
            fortification_pct: 0,
            defender_ration_penalty_pct: 40,
            attacker_doctrine: BattleDoctrine::ForestAmbush,
            defender_doctrine: BattleDoctrine::ShieldWall,
            attackers: vec![
                reg("a1", RegimentArchetype::Huskarls, 100, GroupOrder::Flank),
                reg("a2", RegimentArchetype::Huskarls, 100, GroupOrder::Flank),
                reg("a3", RegimentArchetype::HirdWarriors, 100, GroupOrder::Flank),
                reg("a4", RegimentArchetype::HirdWarriors, 100, GroupOrder::Flank),
            ],
            defenders: vec![reg("d1", RegimentArchetype::Archers, 30, GroupOrder::Hold)],
        };
        let res = simulate_land_battle(&input).unwrap();
        let sum_atk_kills: u32 = res.attackers.iter().map(|r| r.kills).sum();
        let sum_def_kills: u32 = res.defenders.iter().map(|r| r.kills).sum();
        assert_eq!(
            sum_atk_kills, res.defender_casualties,
            "Total attacker regiment kills ({sum_atk_kills}) must equal defender casualties ({})",
            res.defender_casualties
        );
        assert_eq!(
            sum_def_kills, res.attacker_casualties,
            "Total defender regiment kills ({sum_def_kills}) must equal attacker casualties ({})",
            res.attacker_casualties
        );

        let frame_atk_losses: u32 = res.frames.iter().map(|f| f.attacker_losses).sum();
        let frame_def_losses: u32 = res.frames.iter().map(|f| f.defender_losses).sum();
        assert_eq!(frame_atk_losses, res.attacker_casualties);
        assert_eq!(frame_def_losses, res.defender_casualties);
        let last = res.frames.last().unwrap();
        assert_eq!(last.attacker_alive, 400 - res.attacker_casualties);
        assert_eq!(last.defender_alive, 30 - res.defender_casualties);
    }

    #[test]
    fn routed_regiment_gets_no_survival_or_victory_bonus_xp() {
        let input = LandBattleInput {
            seed: 404,
            terrain: TerrainKind::DenseForest,
            season: SeasonKind::Summer,
            attacker_elevation: 1,
            defender_elevation: 1,
            river_crossing: false,
            fortification_pct: 0,
            defender_ration_penalty_pct: 50,
            attacker_doctrine: BattleDoctrine::ForestAmbush,
            defender_doctrine: BattleDoctrine::WedgeCharge,
            attackers: vec![reg("a1", RegimentArchetype::Huskarls, 80, GroupOrder::Flank)],
            defenders: vec![reg("d1", RegimentArchetype::Archers, 60, GroupOrder::Hold)],
        };
        let res = simulate_land_battle(&input).unwrap();
        let d1 = &res.defenders[0];
        assert!(d1.routed, "Defender should rout in ambush");
        let expected_max_xp = if d1.remaining_count > 0 {
            (d1.kills * 2).min(90)
        } else {
            0
        };
        assert_eq!(
            d1.xp_gained, expected_max_xp,
            "Routed regiment must only earn kill XP ({expected_max_xp}), got {}",
            d1.xp_gained
        );
    }

    #[test]
    fn coast_gives_negative_defense_skirmish_does_not_speed_shieldwall_and_shieldwall_boosts_morale() {
        assert_eq!(terrain_defense_pct(TerrainKind::Coast), -10);

        let sw_hold = LandBattleInput {
            seed: 505,
            terrain: TerrainKind::Farmland,
            season: SeasonKind::Summer,
            attacker_elevation: 1,
            defender_elevation: 1,
            river_crossing: false,
            fortification_pct: 0,
            defender_ration_penalty_pct: 0,
            attacker_doctrine: BattleDoctrine::ShieldWall,
            defender_doctrine: BattleDoctrine::ShieldWall,
            attackers: vec![reg("a1", RegimentArchetype::HirdWarriors, 80, GroupOrder::Hold)],
            defenders: vec![reg("d1", RegimentArchetype::HirdWarriors, 80, GroupOrder::Hold)],
        };
        let sw_skirmish = LandBattleInput {
            attackers: vec![reg("a1", RegimentArchetype::HirdWarriors, 80, GroupOrder::Skirmish)],
            ..sw_hold.clone()
        };
        let r_hold = simulate_land_battle(&sw_hold).unwrap();
        let r_skirm = simulate_land_battle(&sw_skirmish).unwrap();
        assert!(
            r_skirm.frames[0].distance_bp >= r_hold.frames[0].distance_bp,
            "Skirmish order must not close distance faster under ShieldWall ({} vs {})",
            r_skirm.frames[0].distance_bp,
            r_hold.frames[0].distance_bp
        );

        // ShieldWall starting morale must be higher than WedgeCharge
        let wc = LandBattleInput {
            attacker_doctrine: BattleDoctrine::WedgeCharge,
            ..sw_hold.clone()
        };
        let r_wc = simulate_land_battle(&wc).unwrap();
        assert!(
            r_hold.frames[0].attacker_morale_bp > r_wc.frames[0].attacker_morale_bp,
            "ShieldWall morale ({}) must exceed WedgeCharge ({})",
            r_hold.frames[0].attacker_morale_bp,
            r_wc.frames[0].attacker_morale_bp
        );
    }

    #[test]
    fn duplicate_regiment_ids_are_rejected() {
        let dup_within = LandBattleInput {
            seed: 1,
            terrain: TerrainKind::Farmland,
            season: SeasonKind::Summer,
            attacker_elevation: 1,
            defender_elevation: 1,
            river_crossing: false,
            fortification_pct: 0,
            defender_ration_penalty_pct: 0,
            attacker_doctrine: BattleDoctrine::ShieldWall,
            defender_doctrine: BattleDoctrine::ShieldWall,
            attackers: vec![
                reg("same", RegimentArchetype::HirdWarriors, 50, GroupOrder::Hold),
                reg("same", RegimentArchetype::Archers, 50, GroupOrder::Hold),
            ],
            defenders: vec![reg("d1", RegimentArchetype::HirdWarriors, 50, GroupOrder::Hold)],
        };
        assert!(simulate_land_battle(&dup_within).is_err());

        let dup_across = LandBattleInput {
            attackers: vec![reg("shared", RegimentArchetype::HirdWarriors, 50, GroupOrder::Hold)],
            defenders: vec![reg("shared", RegimentArchetype::HirdWarriors, 50, GroupOrder::Hold)],
            ..dup_within
        };
        assert!(simulate_land_battle(&dup_across).is_err());
    }

    #[test]
    fn ranged_rout_at_mid_or_far_does_not_close_distance_or_trigger_pursuit() {
        let input = LandBattleInput {
            seed: 777,
            terrain: TerrainKind::Farmland,
            season: SeasonKind::Summer,
            attacker_elevation: 2,
            defender_elevation: 1,
            river_crossing: false,
            fortification_pct: 0,
            defender_ration_penalty_pct: 60,
            attacker_doctrine: BattleDoctrine::HitAndRun,
            defender_doctrine: BattleDoctrine::WedgeCharge,
            attackers: vec![
                reg("a1", RegimentArchetype::Archers, 120, GroupOrder::Skirmish),
                reg("a2", RegimentArchetype::Archers, 120, GroupOrder::Skirmish),
                reg("a3", RegimentArchetype::Archers, 120, GroupOrder::Skirmish),
            ],
            defenders: vec![reg("d1", RegimentArchetype::Scouts, 10, GroupOrder::Hold)],
        };

        let res = simulate_land_battle(&input).expect("ranged rout battle must succeed");
        assert_eq!(res.winner, BattleWinner::Attacker);
        assert_eq!(res.frames.len(), 1, "Defender should break on opening volley without pursuit");
        let last = res.frames.last().unwrap();
        assert_eq!(
            last.distance_bp, 3_000,
            "Opening volley rout must not close distance_bp (got {})",
            last.distance_bp
        );
        assert_eq!(last.band, DistanceBand::Far);
        assert!(
            res.frames.iter().all(|f| f.phase != "Pursuit"),
            "Ranged rout at Far must not trigger close-range Pursuit"
        );
    }

    #[test]
    fn mixed_slow_infantry_and_scouts_cannot_kite_at_scout_speed() {
        let pure_scouts = LandBattleInput {
            seed: 888,
            terrain: TerrainKind::Farmland,
            season: SeasonKind::Summer,
            attacker_elevation: 1,
            defender_elevation: 1,
            river_crossing: false,
            fortification_pct: 0,
            defender_ration_penalty_pct: 0,
            attacker_doctrine: BattleDoctrine::HitAndRun,
            defender_doctrine: BattleDoctrine::WedgeCharge,
            attackers: vec![reg("a1", RegimentArchetype::Scouts, 50, GroupOrder::Skirmish)],
            defenders: vec![reg("d1", RegimentArchetype::HirdWarriors, 80, GroupOrder::Flank)],
        };
        let mixed_with_huskarls = LandBattleInput {
            attackers: vec![
                reg("a1", RegimentArchetype::Scouts, 50, GroupOrder::Skirmish),
                reg("a2", RegimentArchetype::Huskarls, 60, GroupOrder::Hold),
            ],
            ..pure_scouts.clone()
        };

        let r_pure = simulate_land_battle(&pure_scouts).unwrap();
        let r_mixed = simulate_land_battle(&mixed_with_huskarls).unwrap();
        assert!(
            r_mixed.frames[0].distance_bp < r_pure.frames[0].distance_bp,
            "Mixed Scouts+Huskarls ({}) must close faster than pure Scouts ({}) because slow infantry constrains kiting speed",
            r_mixed.frames[0].distance_bp,
            r_pure.frames[0].distance_bp
        );
    }
}
