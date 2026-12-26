use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum TerrainKind {
    Farmland,
    LightForest,
    DenseForest,
    Hills,
    Mountains,
    Tundra,
    Settlement,
    Coast,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum SeasonKind {
    Spring,
    Summer,
    Autumn,
    Winter,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum RegimentArchetype {
    HirdWarriors,
    Spearmen,
    Shieldmaidens,
    ValkyrieGuard,
    Axemen,
    Huskarls,
    Berserkers,
    Archers,
    Hunters,
    Outriders,
    HeavyCavalry,
    SleipnirRiders,
    Scouts,
    ShipCrew,
    DrakkarMarines,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum BattleDoctrine {
    ShieldWall,
    HitAndRun,
    WedgeCharge,
    ForestAmbush,
    FeignedRetreat,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum GroupOrder {
    Skirmish,
    FocusRanged,
    Hold,
    Flank,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum UnitReaction {
    EngageNearest,
    PressTarget,
    ChargeInReach,
    RetreatOnContact,
    HoldGround,
    AmbushWait,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum CellFeature {
    Open = 0,
    Road = 1,
    Woods = 2,
    DenseWoods = 3,
    HighGround = 4,
    Bog = 5,
    Ford = 6,
    DeepWater = 7,
    Obstacle = 8,
    Wall = 9,
    Gate = 10,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BoardPoint {
    pub x: u8,
    pub y: u8,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BattleMap {
    pub width: u8,
    pub height: u8,
    pub cells: Vec<CellFeature>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum DistanceBand {
    Far,
    Mid,
    Skirmish,
    Melee,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum BattleWinner {
    Attacker,
    Defender,
    Draw,
}

fn is_zero_u16(v: &u16) -> bool {
    *v == 0
}

fn is_zero_u32(v: &u32) -> bool {
    *v == 0
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CombatRegimentInput {
    pub id: String,
    pub kind: RegimentArchetype,
    pub count: u32,
    pub max_count: u32,
    pub xp: u32,
    pub gear_tier: u8,
    pub order: GroupOrder,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub x: Option<u8>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub y: Option<u8>,
    #[serde(default, skip_serializing_if = "is_zero_u16")]
    pub attack_bonus_pct: u16,
    #[serde(default, skip_serializing_if = "is_zero_u16")]
    pub defense_bonus_pct: u16,
    #[serde(default, skip_serializing_if = "is_zero_u16")]
    pub ranged_bonus_pct: u16,
    #[serde(default, skip_serializing_if = "is_zero_u32")]
    pub morale_bonus_bp: u32,
    #[serde(default, skip_serializing_if = "is_zero_u16")]
    pub speed_bonus_pct: u16,
    #[serde(default, skip_serializing_if = "is_zero_u16")]
    pub charge_bonus_pct: u16,
    #[serde(default, skip_serializing_if = "is_zero_u16")]
    pub casualty_reduction_pct: u16,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reaction: Option<UnitReaction>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub waypoints: Vec<BoardPoint>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub target_id: Option<String>,
}

fn is_false(v: &bool) -> bool {
    !*v
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LandBattleInput {
    pub seed: u64,
    pub terrain: TerrainKind,
    pub season: SeasonKind,
    pub attacker_elevation: u8,
    pub defender_elevation: u8,
    pub river_crossing: bool,
    pub fortification_pct: u16,
    pub defender_ration_penalty_pct: u16,
    pub attacker_doctrine: BattleDoctrine,
    pub defender_doctrine: BattleDoctrine,
    pub attackers: Vec<CombatRegimentInput>,
    pub defenders: Vec<CombatRegimentInput>,
    #[serde(default, skip_serializing_if = "is_false")]
    pub defender_exhausted: bool,
    #[serde(default, skip_serializing_if = "is_false")]
    pub attacker_ambush_stance: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub attacker_terrain: Option<TerrainKind>,
    #[serde(default)]
    pub has_road: bool,
    #[serde(default)]
    pub river_behind_defender: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReplayFrame {
    pub tick: u16,
    pub band: DistanceBand,
    pub distance_bp: u32,
    pub phase: String,
    pub attacker_alive: u32,
    pub defender_alive: u32,
    pub attacker_morale_bp: u32,
    pub defender_morale_bp: u32,
    pub attacker_arrows: u32,
    pub defender_arrows: u32,
    pub attacker_losses: u32,
    pub defender_losses: u32,
    pub summary: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub units: Vec<UnitFrame>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum UnitAction {
    Idle,
    Move,
    Shoot,
    Melee,
    Flee,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UnitFrame {
    pub id: String,
    pub x: u8,
    pub y: u8,
    pub count: u32,
    pub routed: bool,
    pub fled: bool,
    pub hidden: bool,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub concealed: bool,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub charging: bool,
    pub action: UnitAction,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub target: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RegimentOutcome {
    pub id: String,
    pub remaining_count: u32,
    pub kills: u32,
    pub xp_gained: u32,
    pub routed: bool,
    pub remaining_stamina_bp: u32,
    pub remaining_morale_bp: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LandBattleResult {
    pub winner: BattleWinner,
    pub ticks: u16,
    pub attacker_casualties: u32,
    pub defender_casualties: u32,
    pub skipped_opening_volley: bool,
    pub attackers: Vec<RegimentOutcome>,
    pub defenders: Vec<RegimentOutcome>,
    pub frames: Vec<ReplayFrame>,
}

// --- Naval Battle Types ---

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ShipClass {
    Karve,
    Knarr,
    Drakkar,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum NavalTactic {
    ArrowExchange,
    Ram,
    GrappleAndBoard,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum NavalEnvironment {
    CoastalFjord,
    OpenSea,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NavalShipInput {
    pub id: String,
    pub ship_class: ShipClass,
    pub hull_hp: u32,
    pub max_hull_hp: u32,
    pub crew_count: u32,
    pub crew_max: u32,
    pub crew_xp: u32,
    pub gear_tier: u8,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NavalBattleInput {
    pub seed: u64,
    pub environment: NavalEnvironment,
    pub season: SeasonKind,
    pub attacker_tactic: NavalTactic,
    pub defender_tactic: NavalTactic,
    pub attackers: Vec<NavalShipInput>,
    pub defenders: Vec<NavalShipInput>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NavalShipOutcome {
    pub id: String,
    pub remaining_hull_hp: u32,
    pub remaining_crew: u32,
    pub sunk: bool,
    pub derelict: bool,
    pub xp_gained: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NavalBattleResult {
    pub winner: BattleWinner,
    pub ticks: u16,
    pub attacker_ships_lost: u32,
    pub defender_ships_lost: u32,
    pub attacker_crew_lost: u32,
    pub defender_crew_lost: u32,
    pub attackers: Vec<NavalShipOutcome>,
    pub defenders: Vec<NavalShipOutcome>,
    pub frames: Vec<ReplayFrame>,
}
