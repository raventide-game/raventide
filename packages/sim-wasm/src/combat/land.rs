use std::collections::HashSet;

use crate::combat::types::{
    BattleDoctrine, BattleWinner, CombatRegimentInput, DistanceBand, GroupOrder, LandBattleInput,
    LandBattleResult, RegimentArchetype, RegimentOutcome, ReplayFrame, SeasonKind, TerrainKind,
    UnitAction, UnitFrame,
};
use crate::combat::MAX_REGIMENTS_PER_SIDE;
use crate::prng::Xoshiro128StarStar;

const MAX_TICKS: u16 = 40;
const BP: u64 = 10_000;
const ROUT_MORALE_BP: u32 = 1_600;
const MAX_COUNT_CAP: u32 = 10_000;
const MAX_XP: u32 = 850;
const MAX_GEAR_TIER: u8 = 3;
const BOARD_W: u8 = 24;
const BOARD_H: u8 = 12;
const ATK_ZONE_MAX_X: u8 = 3;
const DEF_ZONE_MIN_X: u8 = 20;
const STEP_COST: u32 = 100;
const SPEED_TO_BUDGET: u64 = 6;
const KITE_TRIGGER_CELLS: u8 = 3;
const FEIGNED_RETREAT_STEPS: u8 = 4;
const REVEAL_CELLS: u8 = 2;
const ROUT_SPREAD_CELLS: u8 = 2;
const ROUT_SPREAD_MORALE_BP: u32 = 300;
const PURSUIT_CELLS: u8 = 2;
const IDLE_TICK_LIMIT: u8 = 3;
const START_GAP_CELLS: u32 = 16;
const ROW_ORDER: [u8; 12] = [5, 6, 4, 7, 3, 8, 2, 9, 1, 10, 0, 11];
const DIRS: [(i8, i8); 8] = [(1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)];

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
    range: u8,
    charge_bonus_pct: u32,
    is_mounted: bool,
    anti_mounted_pct: u32,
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
            range: 0,
            charge_bonus_pct: 0,
            is_mounted: false,
            anti_mounted_pct: 0,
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
            range: 0,
            charge_bonus_pct: 0,
            is_mounted: false,
            anti_mounted_pct: 35,
        },
        RegimentArchetype::Shieldmaidens => ArchetypeStats {
            melee_attack: 56,
            melee_defense: 68,
            armor: 44,
            pierce: 30,
            speed: 38,
            ranged_attack: 0,
            max_arrows: 0,
            base_morale_bp: 8_600,
            stamina_drain_bp: 230,
            range: 0,
            charge_bonus_pct: 8,
            is_mounted: false,
            anti_mounted_pct: 35,
        },
        RegimentArchetype::ValkyrieGuard => ArchetypeStats {
            melee_attack: 66,
            melee_defense: 80,
            armor: 58,
            pierce: 42,
            speed: 40,
            ranged_attack: 0,
            max_arrows: 0,
            base_morale_bp: 9_400,
            stamina_drain_bp: 250,
            range: 0,
            charge_bonus_pct: 12,
            is_mounted: false,
            anti_mounted_pct: 40,
        },
        RegimentArchetype::Axemen => ArchetypeStats {
            melee_attack: 64,
            melee_defense: 44,
            armor: 38,
            pierce: 48,
            speed: 35,
            ranged_attack: 0,
            max_arrows: 0,
            base_morale_bp: 8_100,
            stamina_drain_bp: 280,
            range: 0,
            charge_bonus_pct: 12,
            is_mounted: false,
            anti_mounted_pct: 0,
        },
        RegimentArchetype::Huskarls => ArchetypeStats {
            melee_attack: 80,
            melee_defense: 68,
            armor: 72,
            pierce: 52,
            speed: 28,
            ranged_attack: 0,
            max_arrows: 0,
            base_morale_bp: 9_200,
            stamina_drain_bp: 270,
            range: 0,
            charge_bonus_pct: 10,
            is_mounted: false,
            anti_mounted_pct: 10,
        },
        RegimentArchetype::Berserkers => ArchetypeStats {
            melee_attack: 88,
            melee_defense: 44,
            armor: 28,
            pierce: 58,
            speed: 44,
            ranged_attack: 0,
            max_arrows: 0,
            base_morale_bp: 9_600,
            stamina_drain_bp: 310,
            range: 0,
            charge_bonus_pct: 30,
            is_mounted: false,
            anti_mounted_pct: 0,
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
            range: 7,
            charge_bonus_pct: 0,
            is_mounted: false,
            anti_mounted_pct: 0,
        },
        RegimentArchetype::Hunters => ArchetypeStats {
            melee_attack: 28,
            melee_defense: 26,
            armor: 22,
            pierce: 44,
            speed: 54,
            ranged_attack: 68,
            max_arrows: 20,
            base_morale_bp: 7_800,
            stamina_drain_bp: 200,
            range: 8,
            charge_bonus_pct: 0,
            is_mounted: false,
            anti_mounted_pct: 0,
        },
        RegimentArchetype::Outriders => ArchetypeStats {
            melee_attack: 46,
            melee_defense: 38,
            armor: 26,
            pierce: 28,
            speed: 68,
            ranged_attack: 42,
            max_arrows: 12,
            base_morale_bp: 7_600,
            stamina_drain_bp: 210,
            range: 4,
            charge_bonus_pct: 18,
            is_mounted: true,
            anti_mounted_pct: 0,
        },
        RegimentArchetype::HeavyCavalry => ArchetypeStats {
            melee_attack: 72,
            melee_defense: 58,
            armor: 56,
            pierce: 46,
            speed: 64,
            ranged_attack: 0,
            max_arrows: 0,
            base_morale_bp: 8_600,
            stamina_drain_bp: 270,
            range: 0,
            charge_bonus_pct: 32,
            is_mounted: true,
            anti_mounted_pct: 0,
        },
        RegimentArchetype::SleipnirRiders => ArchetypeStats {
            melee_attack: 86,
            melee_defense: 66,
            armor: 64,
            pierce: 56,
            speed: 70,
            ranged_attack: 0,
            max_arrows: 0,
            base_morale_bp: 9_300,
            stamina_drain_bp: 280,
            range: 0,
            charge_bonus_pct: 42,
            is_mounted: true,
            anti_mounted_pct: 0,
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
            range: 4,
            charge_bonus_pct: 0,
            is_mounted: false,
            anti_mounted_pct: 0,
        },
        RegimentArchetype::ShipCrew => ArchetypeStats {
            melee_attack: 52,
            melee_defense: 48,
            armor: 34,
            pierce: 26,
            speed: 36,
            ranged_attack: 0,
            max_arrows: 0,
            base_morale_bp: 7_900,
            stamina_drain_bp: 240,
            range: 0,
            charge_bonus_pct: 5,
            is_mounted: false,
            anti_mounted_pct: 0,
        },
        RegimentArchetype::DrakkarMarines => ArchetypeStats {
            melee_attack: 68,
            melee_defense: 58,
            armor: 48,
            pierce: 42,
            speed: 40,
            ranged_attack: 0,
            max_arrows: 0,
            base_morale_bp: 8_800,
            stamina_drain_bp: 250,
            range: 0,
            charge_bonus_pct: 15,
            is_mounted: false,
            anti_mounted_pct: 0,
        },
    }
}

fn xp_rank_bonus_bp(xp: u32) -> (u64, u32) {
    // Rank 1..5 thresholds per docs/design.md 3.4: 0 / 100 / 250 / 450 / 700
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

fn is_seafarer(kind: RegimentArchetype) -> bool {
    matches!(kind, RegimentArchetype::ShipCrew | RegimentArchetype::DrakkarMarines)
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
    side: usize,
    kind: RegimentArchetype,
    x: u8,
    y: u8,
    facing: (i8, i8),
    budget: u32,
    melee_ticks: u16,
    out_of_melee_ticks: u8,
    hidden: bool,
    fled: bool,
    spread_done: bool,
    retreat_left: u8,
    hit_by_arrows: bool,
    moved: bool,
    kited: bool,
    action: UnitAction,
    target: Option<usize>,
    attack_bonus_pct: u16,
    defense_bonus_pct: u16,
    ranged_bonus_pct: u16,
    speed_bonus_pct: u16,
    charge_bonus_pct: u16,
    casualty_reduction_pct: u16,
}

impl SimRegiment {
    fn from_input(
        inp: &CombatRegimentInput,
        doctrine: BattleDoctrine,
        ration_penalty_pct: u16,
        exhausted: bool,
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
        let lord_morale = inp.morale_bonus_bp.min(4_000);
        let doctrine_morale_bonus = if doctrine == BattleDoctrine::ShieldWall {
            1_000
        } else {
            0
        };
        let penalty_mult = 100u64.saturating_sub(ration_penalty_pct.min(75) as u64);
        let raw_morale = ((stats
            .base_morale_bp
            .saturating_add(morale_bonus)
            .saturating_add(lord_morale)
            .saturating_add(doctrine_morale_bonus)) as u64
            * penalty_mult
            / 100) as u32;
        let base_morale = if exhausted {
            raw_morale.saturating_sub(1_500).clamp(2_200, 10_000)
        } else {
            raw_morale.clamp(2_200, 10_000)
        };
        let raw_stamina = (BP as u32 * penalty_mult as u32 / 100).clamp(3_500, BP as u32);
        let stamina_bp = if exhausted {
            (raw_stamina / 2).clamp(2_500, 5_000)
        } else {
            raw_stamina
        };
        Ok(Self {
            id: inp.id.clone(),
            stats,
            initial_count: inp.count,
            count: inp.count,
            xp: inp.xp.min(MAX_XP),
            gear_tier: inp.gear_tier.min(MAX_GEAR_TIER),
            order: inp.order,
            arrows: stats.max_arrows,
            stamina_bp,
            morale_bp: base_morale,
            routed: false,
            kills: 0,
            side: 0,
            kind: inp.kind,
            x: 0,
            y: 0,
            facing: (1, 0),
            budget: 0,
            melee_ticks: 0,
            out_of_melee_ticks: 0,
            hidden: false,
            fled: false,
            spread_done: false,
            retreat_left: if doctrine == BattleDoctrine::FeignedRetreat {
                FEIGNED_RETREAT_STEPS
            } else {
                0
            },
            hit_by_arrows: false,
            moved: false,
            kited: false,
            action: UnitAction::Idle,
            target: None,
            attack_bonus_pct: inp.attack_bonus_pct.min(100),
            defense_bonus_pct: inp.defense_bonus_pct.min(100),
            ranged_bonus_pct: inp.ranged_bonus_pct.min(100),
            speed_bonus_pct: inp.speed_bonus_pct.min(60),
            charge_bonus_pct: inp.charge_bonus_pct.min(60),
            casualty_reduction_pct: inp.casualty_reduction_pct.min(30),
        })
    }

    fn is_active(&self) -> bool {
        self.count > 0 && !self.routed
    }

    fn on_board(&self) -> bool {
        self.count > 0 && !self.fled
    }

    fn dist(&self, other: &SimRegiment) -> u8 {
        cheb(self.x, self.y, other.x, other.y)
    }

    fn can_kite(&self) -> bool {
        self.is_active() && self.stats.ranged_attack > 0 && self.arrows > 0 && self.stamina_bp > 1_500
    }

    fn effective_speed(&self, doctrine: BattleDoctrine, is_kiting: bool) -> u32 {
        let mut spd = (self.stats.speed as u64) * (100 + self.speed_bonus_pct as u64) / 100;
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
    atk = atk * (100 + shooter.ranged_bonus_pct as u64) / 100;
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
    let reduced_power = raw_power * (100 - target.casualty_reduction_pct as u64) / 100;
    // Scale to casualties per volley tick
    let kills = (reduced_power / 390) as u32;
    let min_kill = if reduced_power >= 180 && kills == 0 { 1 } else { 0 };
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
    atk = atk * (100 + attacker.attack_bonus_pct as u64) / 100;
    if defender.stats.is_mounted && attacker.stats.anti_mounted_pct > 0 {
        atk = atk * (100 + attacker.stats.anti_mounted_pct as u64) / 100;
    }
    if attacker.kind == RegimentArchetype::Berserkers && attacker.morale_bp >= 5_000 {
        atk = atk * 115 / 100;
    }
    if terrain == TerrainKind::Coast && is_seafarer(attacker.kind) {
        atk = atk * 115 / 100;
    }
    atk = atk * atk_stam / BP * atk_ration / 100;

    let braced_anti_large = attacker.stats.is_mounted
        && defender.stats.anti_mounted_pct >= 20
        && !defender.routed
        && (def_doctrine == BattleDoctrine::ShieldWall || defender.order == GroupOrder::Hold);
    if charge_bonus && !braced_anti_large {
        let total_charge = attacker.stats.charge_bonus_pct as u64 + attacker.charge_bonus_pct as u64;
        if total_charge > 0 {
            atk = atk * (100 + total_charge) / 100;
        }
    }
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
    if is_attacker_side && river_crossing && !is_seafarer(attacker.kind) {
        atk = atk * 80 / 100;
    }
    if season == SeasonKind::Winter {
        atk = atk * 92 / 100;
    }

    let mut def = (defender.stats.melee_defense as u64) * def_rank / BP * def_gear / BP;
    def = def * (100 + defender.defense_bonus_pct as u64) / 100;
    if attacker.stats.is_mounted && defender.stats.anti_mounted_pct > 0 {
        def = def * (100 + defender.stats.anti_mounted_pct as u64) / 100;
    }
    def = def * def_stam / BP * def_ration / 100;
    if is_attacker_side {
        let t_def = if terrain == TerrainKind::Coast && is_seafarer(defender.kind) {
            15
        } else {
            terrain_defense_pct(terrain)
        };
        let def_mod_pct = (100i64 + t_def + fortification_pct.min(60) as i64).max(20) as u64;
        def = def * def_mod_pct / 100;
    } else if terrain == TerrainKind::Coast && is_seafarer(defender.kind) {
        def = def * 115 / 100;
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
    let frenzy_ward = if defender.kind == RegimentArchetype::Berserkers && defender.morale_bp >= 5_000 {
        80
    } else {
        100
    };
    let reduced = raw * (100 - defender.casualty_reduction_pct as u64) / 100 * frenzy_ward / 100;
    let kills = (reduced / 14) as u32;
    let min_kill = if reduced >= 7 && kills == 0 { 1 } else { 0 };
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

fn pursue(
    regs: &mut [SimRegiment],
    victors: std::ops::Range<usize>,
    losers: std::ops::Range<usize>,
    exhausted_losers: bool,
) -> u32 {
    let mut total = 0u32;
    for l in losers {
        if !regs[l].on_board() {
            continue;
        }
        let catchers: Vec<usize> = victors
            .clone()
            .filter(|&v| regs[v].is_active() && regs[v].on_board() && regs[v].dist(&regs[l]) <= PURSUIT_CELLS)
            .collect();
        let power: u64 = catchers.iter().map(|&v| regs[v].count as u64).sum();
        if power == 0 {
            continue;
        }
        let loss = if exhausted_losers {
            (regs[l].count / 2).min(((power * 2) / 3 + 8).min(u32::MAX as u64) as u32)
        } else {
            (regs[l].count / 4).min((power / 3 + 4).min(u32::MAX as u64) as u32)
        };
        regs[l].count -= loss;
        total = total.saturating_add(loss);
        let mut credited = 0u32;
        for &v in &catchers {
            let share = (regs[v].count as u64 * loss as u64 / power) as u32;
            regs[v].kills = regs[v].kills.saturating_add(share);
            credited += share;
        }
        regs[catchers[0]].kills = regs[catchers[0]].kills.saturating_add(loss - credited);
    }
    total
}

fn cheb(ax: u8, ay: u8, bx: u8, by: u8) -> u8 {
    ax.abs_diff(bx).max(ay.abs_diff(by))
}

fn euclid2(ax: u8, ay: u8, bx: u8, by: u8) -> u32 {
    let dx = ax.abs_diff(bx) as u32;
    let dy = ay.abs_diff(by) as u32;
    dx * dx + dy * dy
}

fn cell(x: u8, y: u8) -> usize {
    y as usize * BOARD_W as usize + x as usize
}

fn step_sign(from: u8, to: u8) -> i8 {
    (to as i16 - from as i16).signum() as i8
}

fn offset(x: u8, y: u8, d: (i8, i8)) -> Option<(u8, u8)> {
    let nx = x as i16 + d.0 as i16;
    let ny = y as i16 + d.1 as i16;
    if nx < 0 || ny < 0 || nx >= BOARD_W as i16 || ny >= BOARD_H as i16 {
        None
    } else {
        Some((nx as u8, ny as u8))
    }
}

fn flank_bonus(attacker: &SimRegiment, target: &SimRegiment) -> (u64, u32) {
    let dx = step_sign(target.x, attacker.x) as i16;
    let dy = step_sign(target.y, attacker.y) as i16;
    let dot = dx * target.facing.0 as i16 + dy * target.facing.1 as i16;
    if dot > 0 {
        (100, 0)
    } else if dot == 0 {
        (120, 60)
    } else {
        (135, 150)
    }
}

fn visible_enemy(regs: &[SimRegiment], i: usize, j: usize) -> bool {
    regs[j].side != regs[i].side && regs[j].on_board() && !regs[j].hidden
}

fn nearest_enemy(regs: &[SimRegiment], i: usize) -> Option<usize> {
    let me = &regs[i];
    let prefer_ranged = me.order == GroupOrder::FocusRanged;
    (0..regs.len())
        .filter(|&j| visible_enemy(regs, i, j) && regs[j].is_active())
        .min_by_key(|&j| {
            let t = &regs[j];
            (
                prefer_ranged && t.stats.ranged_attack == 0,
                me.dist(t),
                euclid2(me.x, me.y, t.x, t.y),
                j,
            )
        })
}

fn nearest_enemy_dist_at(regs: &[SimRegiment], i: usize, x: u8, y: u8) -> (u8, u32) {
    (0..regs.len())
        .filter(|&j| visible_enemy(regs, i, j) && regs[j].is_active())
        .map(|j| (cheb(x, y, regs[j].x, regs[j].y), euclid2(x, y, regs[j].x, regs[j].y)))
        .min()
        .unwrap_or((u8::MAX, u32::MAX))
}

fn pick_strike_target(regs: &[SimRegiment], i: usize, min_d: u8, max_d: u8) -> Option<usize> {
    let me = &regs[i];
    let prefer_ranged = me.order == GroupOrder::FocusRanged;
    (0..regs.len())
        .filter(|&j| {
            let d = me.dist(&regs[j]);
            visible_enemy(regs, i, j) && d >= min_d && d <= max_d
        })
        .min_by_key(|&j| {
            let t = &regs[j];
            (
                me.target != Some(j),
                !t.is_active(),
                prefer_ranged && t.stats.ranged_attack == 0,
                me.dist(t),
                j,
            )
        })
}

fn place(regs: &mut [SimRegiment], occ: &mut [u8], i: usize, x: u8, y: u8) {
    regs[i].x = x;
    regs[i].y = y;
    occ[cell(x, y)] = (i + 1) as u8;
}

fn move_to(regs: &mut [SimRegiment], occ: &mut [u8], i: usize, x: u8, y: u8) {
    occ[cell(regs[i].x, regs[i].y)] = 0;
    place(regs, occ, i, x, y);
    regs[i].moved = true;
}

fn deploy(
    regs: &mut [SimRegiment],
    inputs: &[&CombatRegimentInput],
    ambush: [bool; 2],
    occ: &mut [u8],
) -> Result<(), String> {
    for (i, inp) in inputs.iter().enumerate() {
        match (inp.x, inp.y) {
            (Some(x), Some(y)) => {
                if x >= BOARD_W || y >= BOARD_H {
                    return Err(format!("Regiment {} is off the board", inp.id));
                }
                let side = regs[i].side;
                let frame_x = if side == 0 { x } else { BOARD_W - 1 - x };
                let max_x = if ambush[side] { DEF_ZONE_MIN_X - 1 } else { ATK_ZONE_MAX_X };
                if frame_x > max_x {
                    return Err(format!("Regiment {} deploys outside its zone", inp.id));
                }
                if occ[cell(x, y)] != 0 {
                    return Err(format!("Regiment {} shares a cell", inp.id));
                }
                place(regs, occ, i, x, y);
            }
            (None, None) => {}
            _ => return Err(format!("Regiment {} needs both x and y", inp.id)),
        }
    }
    for side in 0..2 {
        let pending: Vec<usize> = (0..regs.len())
            .filter(|&i| regs[i].side == side && inputs[i].x.is_none())
            .collect();
        let has_melee = pending.iter().any(|&i| regs[i].stats.ranged_attack == 0);
        let front = if ambush[side] { DEF_ZONE_MIN_X - 1 } else { ATK_ZONE_MAX_X };
        for &i in &pending {
            let start = if has_melee && regs[i].stats.ranged_attack > 0 { front - 1 } else { front };
            let spot = (0..=start).rev().find_map(|c| {
                let x = if side == 0 { c } else { BOARD_W - 1 - c };
                ROW_ORDER.iter().find(|&&y| occ[cell(x, y)] == 0).map(|&y| (x, y))
            });
            let (x, y) = spot.ok_or_else(|| format!("No free cell for regiment {}", inputs[i].id))?;
            place(regs, occ, i, x, y);
        }
    }
    for side in 0..2 {
        let enemy_scouts = regs
            .iter()
            .any(|r| r.side != side && r.kind == RegimentArchetype::Scouts);
        let facing = if side == 0 { (1, 0) } else { (-1, 0) };
        for r in regs.iter_mut().filter(|r| r.side == side) {
            r.hidden = ambush[side] && !enemy_scouts;
            r.facing = facing;
        }
    }
    Ok(())
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum MoveMode {
    Flee,
    Kite,
    Advance,
}

fn should_stop(regs: &[SimRegiment], i: usize) -> bool {
    let me = &regs[i];
    let (near, _) = nearest_enemy_dist_at(regs, i, me.x, me.y);
    if near <= 1 {
        return true;
    }
    match me.target {
        Some(t) => {
            let d = me.dist(&regs[t]);
            me.stats.ranged_attack > 0 && me.arrows > 0 && d <= me.stats.range
        }
        None => me.order == GroupOrder::Hold,
    }
}

fn next_step(regs: &[SimRegiment], occ: &[u8], i: usize, mode: MoveMode) -> Option<(u8, u8)> {
    let me = &regs[i];
    let free = |d: (i8, i8)| offset(me.x, me.y, d).filter(|&(x, y)| occ[cell(x, y)] == 0);
    match mode {
        MoveMode::Flee => {
            let dx = if me.side == 0 { -1 } else { 1 };
            [(dx, 0), (dx, 1), (dx, -1), (0, 1), (0, -1)].into_iter().find_map(free)
        }
        MoveMode::Kite => {
            let here = nearest_enemy_dist_at(regs, i, me.x, me.y);
            DIRS.into_iter()
                .filter_map(free)
                .map(|(x, y)| (nearest_enemy_dist_at(regs, i, x, y), x, y))
                .filter(|&(score, _, _)| score > here)
                .max_by_key(|&(score, _, _)| score)
                .map(|(_, x, y)| (x, y))
        }
        MoveMode::Advance => {
            let (tx, ty) = match me.target {
                Some(t) => (regs[t].x, regs[t].y),
                None => (if me.side == 0 { BOARD_W - 1 } else { 0 }, me.y),
            };
            let here = (cheb(me.x, me.y, tx, ty), euclid2(me.x, me.y, tx, ty));
            DIRS.into_iter()
                .filter_map(free)
                .map(|(x, y)| ((cheb(x, y, tx, ty), euclid2(x, y, tx, ty)), x, y))
                .filter(|&(score, _, _)| score < here)
                .min_by_key(|&(score, _, _)| score)
                .map(|(_, x, y)| (x, y))
        }
    }
}

fn move_unit(
    regs: &mut [SimRegiment],
    occ: &mut [u8],
    i: usize,
    doctrine: BattleDoctrine,
    terrain: TerrainKind,
) {
    if !regs[i].on_board() {
        return;
    }
    let (near, _) = nearest_enemy_dist_at(regs, i, regs[i].x, regs[i].y);
    let r = &regs[i];
    let mode = if r.routed {
        MoveMode::Flee
    } else if near <= KITE_TRIGGER_CELLS
        && ((doctrine == BattleDoctrine::HitAndRun && r.can_kite()) || r.retreat_left > 0)
    {
        MoveMode::Kite
    } else {
        MoveMode::Advance
    };
    if mode == MoveMode::Advance && r.order == GroupOrder::Hold {
        let can_answer = r.stats.ranged_attack > 0
            && r.arrows > 0
            && r.target.is_some_and(|t| r.dist(&regs[t]) <= r.stats.range);
        if !r.hit_by_arrows || can_answer {
            regs[i].budget = regs[i].budget.min(STEP_COST);
            return;
        }
    }
    let mut speed = r.effective_speed(doctrine, mode == MoveMode::Kite) as u64 * SPEED_TO_BUDGET;
    if mode == MoveMode::Kite {
        speed = speed * terrain_kite_factor_bp(terrain) / BP;
    }
    regs[i].budget = regs[i].budget.saturating_add(speed as u32);
    regs[i].action = if mode == MoveMode::Flee { UnitAction::Flee } else { UnitAction::Move };
    while regs[i].budget >= STEP_COST {
        if mode == MoveMode::Advance {
            regs[i].target = nearest_enemy(regs, i);
        }
        if mode == MoveMode::Advance && should_stop(regs, i) {
            break;
        }
        if mode == MoveMode::Flee && regs[i].x == if regs[i].side == 0 { 0 } else { BOARD_W - 1 } {
            occ[cell(regs[i].x, regs[i].y)] = 0;
            regs[i].fled = true;
            regs[i].moved = true;
            break;
        }
        if mode == MoveMode::Kite && regs[i].retreat_left == 0 && !regs[i].can_kite() {
            break;
        }
        let Some((x, y)) = next_step(regs, occ, i, mode) else {
            break;
        };
        move_to(regs, occ, i, x, y);
        regs[i].budget -= STEP_COST;
        if mode == MoveMode::Kite {
            regs[i].kited = true;
            regs[i].retreat_left = regs[i].retreat_left.saturating_sub(1);
        }
    }
    regs[i].budget = regs[i].budget.min(STEP_COST);
    if !regs[i].moved && mode != MoveMode::Flee {
        regs[i].action = UnitAction::Idle;
    }
}

fn front_distance_cells(regs: &[SimRegiment], na: usize) -> Option<u8> {
    let pairs = |pred: &dyn Fn(&SimRegiment) -> bool| {
        regs[..na]
            .iter()
            .filter(|a| pred(a))
            .flat_map(|a| regs[na..].iter().filter(|d| pred(d)).map(move |d| a.dist(d)))
            .min()
    };
    pairs(&|r| r.on_board() && r.is_active()).or_else(|| pairs(&|r| r.on_board()))
}

fn distance_bp_from_cells(cells: u8) -> u32 {
    ((cells.saturating_sub(1) as u32) * 3_000 / START_GAP_CELLS).min(3_000)
}

#[allow(clippy::too_many_arguments)]
fn make_frame(
    regs: &[SimRegiment],
    na: usize,
    tick: u16,
    phase: &str,
    distance_bp: u32,
    attacker_losses: u32,
    defender_losses: u32,
) -> ReplayFrame {
    let (atk, def) = regs.split_at(na);
    let attacker_alive = side_alive(atk);
    let defender_alive = side_alive(def);
    ReplayFrame {
        tick,
        band: band_from_distance(distance_bp),
        distance_bp,
        phase: phase.to_string(),
        attacker_alive,
        defender_alive,
        attacker_morale_bp: side_avg_morale_bp(atk),
        defender_morale_bp: side_avg_morale_bp(def),
        attacker_arrows: side_arrows(atk),
        defender_arrows: side_arrows(def),
        attacker_losses,
        defender_losses,
        summary: format!(
            "Tick {tick} [{phase}]: Attacker -{attacker_losses} ({attacker_alive} left), Defender -{defender_losses} ({defender_alive} left)"
        ),
        units: regs
            .iter()
            .map(|r| UnitFrame {
                id: r.id.clone(),
                x: r.x,
                y: r.y,
                count: r.count,
                routed: r.routed,
                fled: r.fled,
                hidden: r.hidden,
                action: r.action,
                target: r.target.map(|t| regs[t].id.clone()),
            })
            .collect(),
    }
}

fn ambush_flags(input: &LandBattleInput) -> [bool; 2] {
    let dense_forest = input.terrain == TerrainKind::DenseForest;
    let stance_ambush_terrain = matches!(
        input.terrain,
        TerrainKind::DenseForest | TerrainKind::LightForest | TerrainKind::Hills
    );
    [
        input.attacker_doctrine == BattleDoctrine::ForestAmbush
            && (dense_forest || (input.attacker_ambush_stance && stance_ambush_terrain)),
        dense_forest && input.defender_doctrine == BattleDoctrine::ForestAmbush,
    ]
}

fn setup_board(input: &LandBattleInput) -> Result<(Vec<SimRegiment>, Vec<u8>), String> {
    let mut regs = Vec::with_capacity(input.attackers.len() + input.defenders.len());
    for r in &input.attackers {
        regs.push(SimRegiment::from_input(r, input.attacker_doctrine, 0, false)?);
    }
    for r in &input.defenders {
        let mut reg = SimRegiment::from_input(
            r,
            input.defender_doctrine,
            input.defender_ration_penalty_pct,
            input.defender_exhausted,
        )?;
        reg.side = 1;
        regs.push(reg);
    }
    let mut occ = vec![0u8; BOARD_W as usize * BOARD_H as usize];
    let inputs: Vec<&CombatRegimentInput> = input.attackers.iter().chain(input.defenders.iter()).collect();
    deploy(&mut regs, &inputs, ambush_flags(input), &mut occ)?;
    Ok((regs, occ))
}

fn spread_routs(regs: &mut [SimRegiment], doctrines: [BattleDoctrine; 2]) {
    let n = regs.len();
    loop {
        let newly: Vec<usize> = (0..n).filter(|&i| regs[i].routed && !regs[i].spread_done).collect();
        if newly.is_empty() {
            break;
        }
        for i in newly {
            regs[i].spread_done = true;
            for j in 0..n {
                if j != i
                    && regs[j].side == regs[i].side
                    && regs[j].is_active()
                    && regs[j].on_board()
                    && regs[i].dist(&regs[j]) <= ROUT_SPREAD_CELLS
                {
                    let doctrine = doctrines[regs[j].side];
                    apply_casualties_and_morale(&mut regs[j], doctrine, 0, ROUT_SPREAD_MORALE_BP);
                }
            }
        }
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

    let na = input.attackers.len();
    let doctrines = [input.attacker_doctrine, input.defender_doctrine];
    let ambush = ambush_flags(input);
    let skipped_opening_volley = ambush[0] || ambush[1];
    let (mut regs, mut occ) = setup_board(input)?;
    let n = regs.len();
    let initial_atk_total = side_alive(&regs[..na]);
    let initial_def_total = side_alive(&regs[na..]);
    let mut rng = Xoshiro128StarStar::from_seed(input.seed);

    let atk_elev_adv: i8 = if input.attacker_elevation > input.defender_elevation {
        1
    } else if input.attacker_elevation < input.defender_elevation {
        -1
    } else {
        0
    };
    let elev = [atk_elev_adv, -atk_elev_adv];

    let mut frames: Vec<ReplayFrame> = Vec::with_capacity((MAX_TICKS + 1) as usize);
    let mut distance_bp = front_distance_cells(&regs, na).map_or(3_000, distance_bp_from_cells);
    let mut ticks_elapsed: u16 = 0;
    let mut volley_done = false;
    let mut idle_ticks: u8 = 0;
    let movement_orders: [Vec<usize>; 2] = [0, 1].map(|first| {
        (0..na.max(n - na))
            .flat_map(|k| {
                let pair = [(k < na).then_some(k), (na + k < n).then_some(na + k)];
                if first == 0 { pair } else { [pair[1], pair[0]] }
            })
            .flatten()
            .collect()
    });

    for tick in 1..=MAX_TICKS {
        if !side_active(&regs[..na]) || !side_active(&regs[na..]) {
            break;
        }
        ticks_elapsed = tick;
        let atk_before = side_alive(&regs[..na]);
        let def_before = side_alive(&regs[na..]);

        for i in 0..n {
            regs[i].action = UnitAction::Idle;
            regs[i].moved = false;
            regs[i].kited = false;
            regs[i].target = if regs[i].is_active() && regs[i].on_board() { nearest_enemy(&regs, i) } else { None };
        }

        for &i in &movement_orders[((tick + 1) % 2) as usize] {
            let doctrine = doctrines[regs[i].side];
            move_unit(&mut regs, &mut occ, i, doctrine, input.terrain);
        }

        for i in 0..n {
            if !regs[i].on_board() {
                continue;
            }
            if regs[i].routed {
                regs[i].facing = (if regs[i].side == 0 { -1 } else { 1 }, 0);
                continue;
            }
            regs[i].target = nearest_enemy(&regs, i);
            if let Some(t) = regs[i].target {
                let (tx, ty) = (regs[t].x, regs[t].y);
                regs[i].facing = (step_sign(regs[i].x, tx), step_sign(regs[i].y, ty));
            }
        }

        for i in 0..n {
            if regs[i].hidden
                && (0..n).any(|j| {
                    regs[j].side != regs[i].side
                        && regs[j].on_board()
                        && regs[j].is_active()
                        && regs[i].dist(&regs[j]) <= REVEAL_CELLS
                })
            {
                regs[i].hidden = false;
            }
        }

        let mut pending = vec![0u32; n];
        let mut shock = vec![0u32; n];
        let mut contribs: Vec<(usize, usize, u32)> = Vec::new();
        let (mut any_melee, mut any_charge, mut any_ambush_strike, mut any_shot) = (false, false, false, false);
        for r in regs.iter_mut() {
            r.hit_by_arrows = false;
        }
        for i in 0..n {
            if !regs[i].is_active() || !regs[i].on_board() {
                continue;
            }
            let side = regs[i].side;
            if let Some(j) = pick_strike_target(&regs, i, 1, 1) {
                regs[i].out_of_melee_ticks = 0;
                regs[i].melee_ticks = regs[i].melee_ticks.saturating_add(1);
                let charge = regs[i].melee_ticks == 1;
                let ambush_shock = ambush[side] && regs[i].melee_ticks <= 2;
                let raw = if side == 0 {
                    compute_melee_kills(
                        &regs[i], &regs[j], doctrines[0], doctrines[1], true, input.terrain, input.season,
                        elev[0], input.river_crossing, input.fortification_pct, 0,
                        input.defender_ration_penalty_pct, ambush_shock, charge, &mut rng,
                    )
                } else {
                    compute_melee_kills(
                        &regs[i], &regs[j], doctrines[1], doctrines[0], false, input.terrain, input.season,
                        elev[1], false, 0, input.defender_ration_penalty_pct, 0, ambush_shock, charge, &mut rng,
                    )
                };
                let (flank_pct, flank_shock) = flank_bonus(&regs[i], &regs[j]);
                let kills = ((raw as u64 * flank_pct / 100) as u32).min(regs[j].count);
                let base_shock = if ambush_shock {
                    700
                } else if charge {
                    if side == 0 { 260 } else { 180 }
                } else {
                    80
                };
                shock[j] = shock[j].max(base_shock + flank_shock);
                pending[j] = pending[j].saturating_add(kills);
                contribs.push((i, j, kills));
                regs[i].action = UnitAction::Melee;
                regs[i].target = Some(j);
                regs[i].hidden = false;
                any_melee = true;
                any_charge |= charge;
                any_ambush_strike |= ambush_shock;
                continue;
            }
            regs[i].out_of_melee_ticks = regs[i].out_of_melee_ticks.saturating_add(1);
            if regs[i].out_of_melee_ticks >= 2 {
                regs[i].melee_ticks = 0;
            }
            let surprised = tick == 1 && skipped_opening_volley && !ambush[side];
            if regs[i].stats.ranged_attack == 0 || regs[i].arrows == 0 || surprised {
                continue;
            }
            let Some(j) = pick_strike_target(&regs, i, 2, regs[i].stats.range) else {
                continue;
            };
            let d = regs[i].dist(&regs[j]);
            let band = if d <= 2 {
                DistanceBand::Skirmish
            } else if d >= 6 {
                DistanceBand::Far
            } else {
                DistanceBand::Mid
            };
            let kills = if side == 0 {
                compute_ranged_kills(
                    &regs[i], &regs[j], doctrines[0], doctrines[1], elev[0], input.fortification_pct,
                    input.defender_ration_penalty_pct, 0, band, &mut rng,
                )
            } else {
                compute_ranged_kills(
                    &regs[i], &regs[j], doctrines[1], doctrines[0], elev[1], 0, 0,
                    input.defender_ration_penalty_pct, band, &mut rng,
                )
            };
            if kills > 0 && matches!(doctrines[side], BattleDoctrine::HitAndRun | BattleDoctrine::FeignedRetreat) {
                shock[j] = shock[j].max(160);
            }
            regs[i].arrows -= 1;
            regs[j].hit_by_arrows = true;
            pending[j] = pending[j].saturating_add(kills);
            contribs.push((i, j, kills));
            regs[i].action = UnitAction::Shoot;
            regs[i].target = Some(j);
            regs[i].hidden = false;
            any_shot = true;
        }

        let mut deaths = vec![0u32; n];
        for j in 0..n {
            if pending[j] > 0 || shock[j] > 0 {
                let doctrine = doctrines[regs[j].side];
                deaths[j] = apply_casualties_and_morale(&mut regs[j], doctrine, pending[j], shock[j]);
            }
        }
        allocate_capped_kills(&mut regs, &contribs, &deaths);

        spread_routs(&mut regs, doctrines);

        for i in 0..n {
            let r = &mut regs[i];
            if r.count == 0 && !r.fled && occ[cell(r.x, r.y)] == (i + 1) as u8 {
                occ[cell(r.x, r.y)] = 0;
            }
            if r.is_active() && (r.moved || r.action == UnitAction::Melee) {
                let drain = if r.kited { r.stats.stamina_drain_bp * 70 / 100 } else { r.stats.stamina_drain_bp };
                r.stamina_bp = r.stamina_bp.saturating_sub(drain);
            }
        }

        let atk_losses = atk_before.saturating_sub(side_alive(&regs[..na]));
        let def_losses = def_before.saturating_sub(side_alive(&regs[na..]));
        if let Some(cells) = front_distance_cells(&regs, na) {
            distance_bp = distance_bp_from_cells(cells);
        }
        let any_kite = regs.iter().any(|r| r.kited);
        let phase = if any_ambush_strike || (tick == 1 && skipped_opening_volley) {
            "ForestAmbush"
        } else if any_charge {
            "Charge"
        } else if any_melee {
            "MeleeClash"
        } else if any_shot && !volley_done {
            "OpeningVolley"
        } else if any_shot || any_kite {
            "SkirmishKite"
        } else {
            "Advance"
        };
        volley_done |= any_shot;
        frames.push(make_frame(&regs, na, tick, phase, distance_bp, atk_losses, def_losses));

        let active = regs.iter().any(|r| r.moved) || any_melee || any_shot || atk_losses > 0 || def_losses > 0;
        idle_ticks = if active { 0 } else { idle_ticks + 1 };
        if idle_ticks >= IDLE_TICK_LIMIT {
            break;
        }
    }

    let atk_active = side_active(&regs[..na]);
    let def_active = side_active(&regs[na..]);

    if atk_active != def_active {
        let (victors, losers) = if atk_active { (0..na, na..n) } else { (na..n, 0..na) };
        let exhausted_losers = atk_active && input.defender_exhausted;
        let pursuit_losses = pursue(&mut regs, victors, losers, exhausted_losers);
        if pursuit_losses > 0 {
            ticks_elapsed = ticks_elapsed.saturating_add(1);
            let (atk_l, def_l) = if atk_active { (0, pursuit_losses) } else { (pursuit_losses, 0) };
            frames.push(make_frame(&regs, na, ticks_elapsed, "Pursuit", distance_bp, atk_l, def_l));
        }
    }

    let final_atk = side_alive(&regs[..na]);
    let final_def = side_alive(&regs[na..]);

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

    let attacker_outcomes: Vec<RegimentOutcome> = regs[..na]
        .iter()
        .map(|r| to_outcome(r, winner == BattleWinner::Attacker))
        .collect();
    let defender_outcomes: Vec<RegimentOutcome> = regs[na..]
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
            x: None,
            y: None,
            attack_bonus_pct: 0,
            defense_bonus_pct: 0,
            ranged_bonus_pct: 0,
            morale_bonus_bp: 0,
            speed_bonus_pct: 0,
            charge_bonus_pct: 0,
            casualty_reduction_pct: 0,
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
            defender_exhausted: false,
            attacker_ambush_stance: false,
        };

        let kite_res = simulate_land_battle(&make_input(BattleDoctrine::HitAndRun, GroupOrder::Skirmish))
            .expect("kite battle must succeed");
        let static_res = simulate_land_battle(&make_input(BattleDoctrine::ShieldWall, GroupOrder::Flank))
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
            defender_exhausted: false,
            attacker_ambush_stance: false,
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
            defender_exhausted: false,
            attacker_ambush_stance: false,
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
                defender_exhausted: false,
                attacker_ambush_stance: false,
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
            defender_exhausted: false,
            attacker_ambush_stance: false,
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
            defender_exhausted: false,
            attacker_ambush_stance: false,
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
            defender_exhausted: false,
            attacker_ambush_stance: false,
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
            defender_exhausted: false,
            attacker_ambush_stance: false,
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
            defender_exhausted: false,
            attacker_ambush_stance: false,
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
            defender_exhausted: false,
            attacker_ambush_stance: false,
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
            defender_exhausted: false,
            attacker_ambush_stance: false,
        };
        let sw_skirmish = LandBattleInput {
            attackers: vec![reg("a1", RegimentArchetype::HirdWarriors, 80, GroupOrder::Skirmish)],
            ..sw_hold.clone()
        };
        let hold = SimRegiment::from_input(&sw_hold.attackers[0], BattleDoctrine::ShieldWall, 0, false).unwrap();
        let skirm = SimRegiment::from_input(&sw_skirmish.attackers[0], BattleDoctrine::ShieldWall, 0, false).unwrap();
        assert!(
            skirm.effective_speed(BattleDoctrine::ShieldWall, false) <= hold.effective_speed(BattleDoctrine::ShieldWall, false),
            "Skirmish order must not speed up a ShieldWall regiment"
        );
        let r_hold = simulate_land_battle(&sw_hold).unwrap();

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
    fn axemen_and_ship_crews_have_distinct_combat_archetypes() {
        let axemen: RegimentArchetype = serde_json::from_str("\"AXEMEN\"").unwrap();
        let ship_crew: RegimentArchetype = serde_json::from_str("\"SHIP_CREW\"").unwrap();
        assert_eq!(axemen, RegimentArchetype::Axemen);
        assert_eq!(ship_crew, RegimentArchetype::ShipCrew);
        assert!(archetype_stats(axemen).pierce > archetype_stats(RegimentArchetype::HirdWarriors).pierce);
    }

    #[test]
    fn evolved_unit_tiers_beat_lower_tiers_and_mounted_charges_interact_with_spears() {
        let duel = |a: RegimentArchetype, b: RegimentArchetype| {
            let input = LandBattleInput {
                seed: 901,
                terrain: TerrainKind::Farmland,
                season: SeasonKind::Summer,
                attacker_elevation: 1,
                defender_elevation: 1,
                river_crossing: false,
                fortification_pct: 0,
                defender_ration_penalty_pct: 0,
                attacker_doctrine: BattleDoctrine::WedgeCharge,
                defender_doctrine: BattleDoctrine::ShieldWall,
                attackers: vec![reg("a1", a, 60, GroupOrder::Flank)],
                defenders: vec![reg("d1", b, 60, GroupOrder::Hold)],
                defender_exhausted: false,
                attacker_ambush_stance: false,
            };
            simulate_land_battle(&input).unwrap()
        };

        assert_eq!(duel(RegimentArchetype::Shieldmaidens, RegimentArchetype::Spearmen).winner, BattleWinner::Attacker);
        assert_eq!(duel(RegimentArchetype::ValkyrieGuard, RegimentArchetype::Shieldmaidens).winner, BattleWinner::Attacker);
        assert_eq!(duel(RegimentArchetype::Huskarls, RegimentArchetype::Axemen).winner, BattleWinner::Attacker);
        assert_eq!(duel(RegimentArchetype::SleipnirRiders, RegimentArchetype::HeavyCavalry).winner, BattleWinner::Attacker);
        assert_eq!(duel(RegimentArchetype::DrakkarMarines, RegimentArchetype::ShipCrew).winner, BattleWinner::Attacker);

        // Spears brace against mounted units better than unbraced Hird Warriors of equal defense baseline
        let cav_vs_hird = duel(RegimentArchetype::HeavyCavalry, RegimentArchetype::HirdWarriors);
        let cav_vs_spear = duel(RegimentArchetype::HeavyCavalry, RegimentArchetype::Spearmen);
        assert!(
            cav_vs_spear.attacker_casualties > cav_vs_hird.attacker_casualties
                || cav_vs_spear.defender_casualties < cav_vs_hird.defender_casualties,
            "Spearmen anti-mounted defense must resist cavalry better than Hird Warriors"
        );
    }

    #[test]
    fn lord_combat_bonuses_improve_battle_performance_deterministically() {
        let mut buffed = reg("a1", RegimentArchetype::HirdWarriors, 70, GroupOrder::Flank);
        buffed.attack_bonus_pct = 20;
        buffed.defense_bonus_pct = 15;
        buffed.morale_bonus_bp = 1_200;
        buffed.charge_bonus_pct = 15;
        buffed.casualty_reduction_pct = 10;

        let plain_input = LandBattleInput {
            seed: 555,
            terrain: TerrainKind::Farmland,
            season: SeasonKind::Spring,
            attacker_elevation: 1,
            defender_elevation: 1,
            river_crossing: false,
            fortification_pct: 0,
            defender_ration_penalty_pct: 0,
            attacker_doctrine: BattleDoctrine::ShieldWall,
            defender_doctrine: BattleDoctrine::ShieldWall,
            attackers: vec![reg("a1", RegimentArchetype::HirdWarriors, 70, GroupOrder::Flank)],
            defenders: vec![reg("d1", RegimentArchetype::HirdWarriors, 70, GroupOrder::Hold)],
            defender_exhausted: false,
            attacker_ambush_stance: false,
        };
        let buffed_input = LandBattleInput {
            attackers: vec![buffed],
            ..plain_input.clone()
        };

        let plain_res = simulate_land_battle(&plain_input).unwrap();
        let buffed_res = simulate_land_battle(&buffed_input).unwrap();
        assert_eq!(buffed_res.winner, BattleWinner::Attacker);
        assert!(buffed_res.attacker_casualties < plain_res.attacker_casualties);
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
            defender_exhausted: false,
            attacker_ambush_stance: false,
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
    fn ranged_rout_at_bow_range_does_not_trigger_pursuit() {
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
            defender_exhausted: false,
            attacker_ambush_stance: false,
        };

        let res = simulate_land_battle(&input).expect("ranged rout battle must succeed");
        assert_eq!(res.winner, BattleWinner::Attacker);
        let last = res.frames.last().unwrap();
        assert!(last.distance_bp > 0, "Bow rout must end before contact");
        assert!(
            res.frames.iter().all(|f| f.phase != "Pursuit"),
            "Ranged rout at Far must not trigger close-range Pursuit"
        );
    }

    #[test]
    fn each_regiment_moves_at_its_own_speed() {
        let input = LandBattleInput {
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
            attackers: vec![
                reg("a1", RegimentArchetype::Scouts, 50, GroupOrder::Skirmish),
                reg("a2", RegimentArchetype::Huskarls, 60, GroupOrder::Flank),
            ],
            defenders: vec![reg("d1", RegimentArchetype::HirdWarriors, 80, GroupOrder::Flank)],
            defender_exhausted: false,
            attacker_ambush_stance: false,
        };
        let (regs, _) = setup_board(&input).unwrap();
        let res = simulate_land_battle(&input).unwrap();
        let moved = |id: &str| {
            let start = regs.iter().find(|r| r.id == id).unwrap().x;
            unit(&res.frames[0], id).x.abs_diff(start)
        };
        assert!(moved("a1") > moved("a2"), "Scouts must outpace Huskarls on the first tick");
    }

    fn base(seed: u64) -> LandBattleInput {
        LandBattleInput {
            seed,
            terrain: TerrainKind::Farmland,
            season: SeasonKind::Summer,
            attacker_elevation: 1,
            defender_elevation: 1,
            river_crossing: false,
            fortification_pct: 0,
            defender_ration_penalty_pct: 0,
            attacker_doctrine: BattleDoctrine::HitAndRun,
            defender_doctrine: BattleDoctrine::ShieldWall,
            attackers: vec![reg("a1", RegimentArchetype::HirdWarriors, 60, GroupOrder::Flank)],
            defenders: vec![reg("d1", RegimentArchetype::HirdWarriors, 60, GroupOrder::Hold)],
            defender_exhausted: false,
            attacker_ambush_stance: false,
        }
    }

    fn at(mut r: CombatRegimentInput, x: u8, y: u8) -> CombatRegimentInput {
        r.x = Some(x);
        r.y = Some(y);
        r
    }

    fn unit<'a>(frame: &'a ReplayFrame, id: &str) -> &'a UnitFrame {
        frame.units.iter().find(|u| u.id == id).expect("unit in frame")
    }

    fn hird(id: &str) -> CombatRegimentInput {
        reg(id, RegimentArchetype::HirdWarriors, 60, GroupOrder::Flank)
    }

    #[test]
    fn deploy_rejects_bad_cells_and_allows_ambush_mid_board() {
        let with = |attackers: Vec<CombatRegimentInput>, defenders: Vec<CombatRegimentInput>| LandBattleInput {
            attackers,
            defenders,
            ..base(1)
        };
        assert!(simulate_land_battle(&with(vec![at(hird("a1"), 3, 0)], vec![at(hird("d1"), 20, 11)])).is_ok());
        assert!(simulate_land_battle(&with(vec![at(hird("a1"), 4, 0)], vec![hird("d1")])).is_err());
        assert!(simulate_land_battle(&with(vec![hird("a1")], vec![at(hird("d1"), 19, 0)])).is_err());
        assert!(simulate_land_battle(&with(vec![at(hird("a1"), 24, 0)], vec![hird("d1")])).is_err());
        assert!(simulate_land_battle(&with(vec![at(hird("a1"), 0, 12)], vec![hird("d1")])).is_err());
        assert!(simulate_land_battle(&with(vec![at(hird("a1"), 1, 1), at(hird("a2"), 1, 1)], vec![hird("d1")])).is_err());
        let mut half = hird("a1");
        half.x = Some(1);
        assert!(simulate_land_battle(&with(vec![half], vec![hird("d1")])).is_err());

        let ambush = |attackers: Vec<CombatRegimentInput>| LandBattleInput {
            terrain: TerrainKind::DenseForest,
            attacker_doctrine: BattleDoctrine::ForestAmbush,
            ..with(attackers, vec![hird("d1")])
        };
        assert!(simulate_land_battle(&ambush(vec![at(hird("a1"), 12, 4)])).is_ok());
        assert!(simulate_land_battle(&ambush(vec![at(hird("a1"), 20, 4)])).is_err());
        let open_field = LandBattleInput { terrain: TerrainKind::Farmland, ..ambush(vec![at(hird("a1"), 12, 4)]) };
        assert!(simulate_land_battle(&open_field).is_err());
    }

    #[test]
    fn default_formation_puts_melee_in_front_and_mirrors_defenders() {
        let input = LandBattleInput {
            attackers: vec![reg("a1", RegimentArchetype::Archers, 40, GroupOrder::Hold), hird("a2"), hird("a3")],
            defenders: vec![reg("d1", RegimentArchetype::Archers, 40, GroupOrder::Hold), hird("d2")],
            ..base(2)
        };
        let (regs, _) = setup_board(&input).unwrap();
        let pos = |id: &str| {
            let r = regs.iter().find(|r| r.id == id).unwrap();
            (r.x, r.y)
        };
        assert_eq!(pos("a1"), (2, 5));
        assert_eq!(pos("a2"), (3, 5));
        assert_eq!(pos("a3"), (3, 6));
        assert_eq!(pos("d1"), (21, 5));
        assert_eq!(pos("d2"), (20, 5));
    }

    #[test]
    fn hird_advances_two_cells_per_tick_toward_a_holding_enemy() {
        let res = simulate_land_battle(&base(3)).unwrap();
        assert_eq!(unit(&res.frames[0], "a1").x, 5);
        assert_eq!(unit(&res.frames[1], "a1").x, 7);
        assert_eq!(unit(&res.frames[0], "d1").x, 20);
        assert_eq!(res.frames[0].phase, "Advance");
    }

    #[test]
    fn two_holding_lines_without_bows_end_in_a_quiet_draw() {
        let input = LandBattleInput {
            attackers: vec![reg("a1", RegimentArchetype::HirdWarriors, 60, GroupOrder::Hold)],
            ..base(4)
        };
        let res = simulate_land_battle(&input).unwrap();
        assert_eq!(res.winner, BattleWinner::Draw);
        assert_eq!(res.attacker_casualties + res.defender_casualties, 0);
        assert_eq!(res.frames.len(), IDLE_TICK_LIMIT as usize);
    }

    #[test]
    fn strikes_respect_range_cells_and_board_bounds_in_random_battles() {
        let kinds = [
            RegimentArchetype::HirdWarriors,
            RegimentArchetype::Spearmen,
            RegimentArchetype::Archers,
            RegimentArchetype::Scouts,
            RegimentArchetype::Huskarls,
        ];
        let orders = [GroupOrder::Skirmish, GroupOrder::FocusRanged, GroupOrder::Hold, GroupOrder::Flank];
        let doctrines = [
            BattleDoctrine::ShieldWall,
            BattleDoctrine::HitAndRun,
            BattleDoctrine::WedgeCharge,
            BattleDoctrine::ForestAmbush,
            BattleDoctrine::FeignedRetreat,
        ];
        let mut rng = Xoshiro128StarStar::from_seed(99);
        let mut pick = |n: usize| (rng.next_u32() as usize) % n;
        for battle in 0..100u64 {
            let side = |prefix: &str, pick: &mut dyn FnMut(usize) -> usize| {
                (0..1 + pick(6))
                    .map(|i| reg(&format!("{prefix}{i}"), kinds[pick(5)], 20 + pick(100) as u32, orders[pick(4)]))
                    .collect::<Vec<_>>()
            };
            let input = LandBattleInput {
                terrain: if battle % 3 == 0 { TerrainKind::DenseForest } else { TerrainKind::Farmland },
                attacker_doctrine: doctrines[pick(5)],
                defender_doctrine: doctrines[pick(5)],
                attackers: side("a", &mut pick),
                defenders: side("d", &mut pick),
                ..base(battle)
            };
            let res = simulate_land_battle(&input).unwrap();
            let kind_of = |id: &str| input.attackers.iter().chain(&input.defenders).find(|r| r.id == id).unwrap().kind;
            for f in &res.frames {
                let mut cells = HashSet::new();
                for u in &f.units {
                    assert!(u.x < BOARD_W && u.y < BOARD_H);
                    let Some(t) = &u.target else { continue };
                    let tu = unit(f, t);
                    let d = cheb(u.x, u.y, tu.x, tu.y);
                    match u.action {
                        UnitAction::Melee => assert_eq!(d, 1, "melee must be adjacent"),
                        UnitAction::Shoot => {
                            assert!(d >= 2 && d <= archetype_stats(kind_of(&u.id)).range, "shot out of range: {d}")
                        }
                        _ => {}
                    }
                }
                for u in f.units.iter().filter(|u| u.count > 0 && !u.fled) {
                    assert!(cells.insert((u.x, u.y)) || f.phase == "Pursuit", "two live units share a cell");
                }
            }
        }
    }

    fn sim_reg(id: &str, side: usize, x: u8, y: u8, facing: (i8, i8)) -> SimRegiment {
        let mut r = SimRegiment::from_input(&hird(id), BattleDoctrine::HitAndRun, 0, false).unwrap();
        r.side = side;
        r.x = x;
        r.y = y;
        r.facing = facing;
        r
    }

    #[test]
    fn flank_and_rear_attacks_hit_harder_than_frontal_ones() {
        let target = sim_reg("d1", 1, 10, 5, (-1, 0));
        assert_eq!(flank_bonus(&sim_reg("a1", 0, 9, 5, (1, 0)), &target), (100, 0));
        assert_eq!(flank_bonus(&sim_reg("a1", 0, 9, 6, (1, 0)), &target), (100, 0));
        assert_eq!(flank_bonus(&sim_reg("a1", 0, 10, 6, (0, -1)), &target), (120, 60));
        assert_eq!(flank_bonus(&sim_reg("a1", 0, 11, 5, (-1, 0)), &target), (135, 150));
        assert_eq!(flank_bonus(&sim_reg("a1", 0, 11, 4, (-1, 0)), &target), (135, 150));
    }

    #[test]
    fn a_rout_shakes_nearby_friends_only() {
        let mut regs = vec![
            sim_reg("a1", 0, 5, 5, (1, 0)),
            sim_reg("a2", 0, 7, 5, (1, 0)),
            sim_reg("a3", 0, 5, 9, (1, 0)),
            sim_reg("d1", 1, 6, 5, (-1, 0)),
        ];
        regs[0].routed = true;
        let before: Vec<u32> = regs.iter().map(|r| r.morale_bp).collect();
        spread_routs(&mut regs, [BattleDoctrine::HitAndRun, BattleDoctrine::HitAndRun]);
        assert_eq!(regs[1].morale_bp, before[1] - ROUT_SPREAD_MORALE_BP);
        assert_eq!(regs[2].morale_bp, before[2]);
        assert_eq!(regs[3].morale_bp, before[3]);
        assert!(regs[0].spread_done);
    }

    #[test]
    fn only_victors_near_a_loser_pursue_it() {
        let mut regs = vec![
            sim_reg("a1", 0, 6, 5, (1, 0)),
            sim_reg("a2", 0, 20, 5, (1, 0)),
            sim_reg("d1", 1, 7, 5, (-1, 0)),
        ];
        regs[0].count = 10;
        regs[1].count = 300;
        regs[2].count = 100;
        regs[2].routed = true;
        assert_eq!(pursue(&mut regs, 0..2, 2..3, false), 7);
        assert_eq!(regs[2].count, 93);
        assert_eq!((regs[0].kills, regs[1].kills), (7, 0));
    }

    #[test]
    fn forced_march_exhausted_defenders_start_tired_and_suffer_heavier_pursuit() {
        let fresh = LandBattleInput {
            attackers: vec![reg("a1", RegimentArchetype::HirdWarriors, 80, GroupOrder::Flank)],
            defenders: vec![reg("d1", RegimentArchetype::HirdWarriors, 80, GroupOrder::Hold)],
            ..base(1111)
        };
        let exhausted = LandBattleInput {
            defender_exhausted: true,
            ..fresh.clone()
        };
        let r_fresh = simulate_land_battle(&fresh).unwrap();
        let r_exh = simulate_land_battle(&exhausted).unwrap();
        assert!(
            r_exh.frames[0].defender_morale_bp < r_fresh.frames[0].defender_morale_bp,
            "Exhausted Forced March defenders must start with lower morale"
        );
        assert!(
            r_exh.defender_casualties > r_fresh.defender_casualties,
            "Exhausted Forced March defenders must take heavier losses ({} vs {})",
            r_exh.defender_casualties,
            r_fresh.defender_casualties
        );
    }

    #[test]
    fn ambush_stance_triggers_in_light_forest_and_hills() {
        for terrain in [TerrainKind::LightForest, TerrainKind::Hills] {
            let input = LandBattleInput {
                terrain,
                attacker_doctrine: BattleDoctrine::ForestAmbush,
                attacker_ambush_stance: true,
                attackers: vec![reg("a1", RegimentArchetype::HirdWarriors, 80, GroupOrder::Flank)],
                defenders: vec![reg("d1", RegimentArchetype::Archers, 60, GroupOrder::Hold)],
                ..base(2222)
            };
            let res = simulate_land_battle(&input).unwrap();
            assert!(res.skipped_opening_volley, "Ambush stance must trigger on {terrain:?}");
            assert_eq!(res.frames[0].phase, "ForestAmbush");
        }
    }

    #[test]
    fn berserkers_beat_hird_levies_and_seafarers_ignore_river_penalty() {
        let berserk_vs_hird = LandBattleInput {
            attackers: vec![reg("a1", RegimentArchetype::Berserkers, 60, GroupOrder::Flank)],
            defenders: vec![reg("d1", RegimentArchetype::HirdWarriors, 80, GroupOrder::Hold)],
            ..base(3333)
        };
        let r_b = simulate_land_battle(&berserk_vs_hird).unwrap();
        assert_eq!(
            r_b.winner,
            BattleWinner::Attacker,
            "60 Frenzied Berserkers must defeat 80 T1 Hird Warriors"
        );

        let marines_river = LandBattleInput {
            river_crossing: true,
            terrain: TerrainKind::Coast,
            attackers: vec![reg("a1", RegimentArchetype::DrakkarMarines, 55, GroupOrder::Flank)],
            defenders: vec![reg("d1", RegimentArchetype::HirdWarriors, 70, GroupOrder::Hold)],
            ..base(4444)
        };
        let r_m = simulate_land_battle(&marines_river).unwrap();
        assert_eq!(
            r_m.winner,
            BattleWinner::Attacker,
            "Drakkar Marines must dominate on coastal river landings"
        );
    }

    #[test]
    fn forest_ambushers_stay_hidden_until_contact_unless_enemy_scouts() {
        let ambush = LandBattleInput {
            terrain: TerrainKind::DenseForest,
            attacker_doctrine: BattleDoctrine::ForestAmbush,
            attackers: vec![at(hird("a1"), 10, 5)],
            ..base(5)
        };
        let (regs, _) = setup_board(&ambush).unwrap();
        assert!(regs[0].hidden);
        assert!(!regs[1].hidden);
        let res = simulate_land_battle(&ambush).unwrap();
        assert!(unit(&res.frames[0], "a1").hidden, "far ambushers stay hidden");
        assert!(res.frames.iter().any(|f| !unit(f, "a1").hidden), "contact reveals ambushers");
        assert!(unit(&res.frames[0], "d1").target.is_none(), "hidden enemies cannot be targeted");

        let scouted = LandBattleInput {
            defenders: vec![hird("d1"), reg("d2", RegimentArchetype::Scouts, 20, GroupOrder::Hold)],
            ..ambush.clone()
        };
        let (regs, _) = setup_board(&scouted).unwrap();
        assert!(!regs[0].hidden, "enemy scouts spot ambushers");
    }

    #[test]
    fn frames_carry_every_unit_with_its_cell() {
        let input = LandBattleInput {
            attackers: vec![hird("a1"), reg("a2", RegimentArchetype::Archers, 40, GroupOrder::Skirmish)],
            ..base(6)
        };
        let res = simulate_land_battle(&input).unwrap();
        for f in &res.frames {
            let ids: Vec<&str> = f.units.iter().map(|u| u.id.as_str()).collect();
            assert_eq!(ids, ["a1", "a2", "d1"]);
        }
        let json = serde_json::to_value(&res.frames[0]).unwrap();
        assert!(json["units"][0]["x"].is_u64());
        assert_eq!(json["units"][0]["action"], "MOVE");
    }
}
