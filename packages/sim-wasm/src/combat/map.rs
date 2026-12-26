use crate::combat::types::{BattleMap, CellFeature, LandBattleInput, TerrainKind};
use crate::prng::Xoshiro128StarStar;
use serde::{Deserialize, Serialize};

pub const BOARD_W: u8 = 24;
pub const BOARD_H: u8 = 12;
pub const BOARD_CELLS: usize = (BOARD_W as usize) * (BOARD_H as usize);
pub const MAX_STEP_COST: u32 = 200;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BattleMapSpec {
    pub seed: u64,
    pub terrain: TerrainKind,
    pub attacker_elevation: u8,
    pub defender_elevation: u8,
    pub river_crossing: bool,
    pub fortification_pct: u16,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub attacker_terrain: Option<TerrainKind>,
    #[serde(default)]
    pub has_road: bool,
    #[serde(default)]
    pub river_behind_defender: bool,
}

impl BattleMapSpec {
    pub fn from_land_input(input: &LandBattleInput) -> Self {
        Self {
            seed: input.seed,
            terrain: input.terrain,
            attacker_elevation: input.attacker_elevation,
            defender_elevation: input.defender_elevation,
            river_crossing: input.river_crossing,
            fortification_pct: input.fortification_pct,
            attacker_terrain: input.attacker_terrain,
            has_road: input.has_road,
            river_behind_defender: input.river_behind_defender,
        }
    }
}

pub fn cell_idx(x: u8, y: u8) -> usize {
    y as usize * BOARD_W as usize + x as usize
}

pub fn cell_passable(f: CellFeature) -> bool {
    !matches!(
        f,
        CellFeature::DeepWater | CellFeature::Obstacle | CellFeature::Wall
    )
}

pub fn cell_blocks_los(f: CellFeature) -> bool {
    matches!(f, CellFeature::DenseWoods | CellFeature::Obstacle)
}

pub fn cell_elevation(f: CellFeature) -> u8 {
    if f == CellFeature::HighGround {
        1
    } else {
        0
    }
}

pub fn step_move_cost(from: CellFeature, to: CellFeature) -> u32 {
    match to {
        CellFeature::Road => 80,
        CellFeature::Open => 100,
        CellFeature::Gate => 110,
        CellFeature::Woods => 125,
        CellFeature::HighGround => {
            if from == CellFeature::HighGround {
                100
            } else {
                130
            }
        }
        CellFeature::DenseWoods => 150,
        CellFeature::Bog | CellFeature::Ford => 155,
        CellFeature::DeepWater | CellFeature::Obstacle | CellFeature::Wall => u32::MAX,
    }
}

pub fn is_step_legal(cells: &[CellFeature], x: u8, y: u8, nx: u8, ny: u8) -> bool {
    if nx >= BOARD_W || ny >= BOARD_H || !cell_passable(cells[cell_idx(nx, ny)]) {
        return false;
    }
    if x != nx && y != ny {
        // Prevent diagonal corner-cutting across impassable cells
        if !cell_passable(cells[cell_idx(nx, y)]) || !cell_passable(cells[cell_idx(x, ny)]) {
            return false;
        }
    }
    true
}

pub fn has_line_of_sight(cells: &[CellFeature], ax: u8, ay: u8, bx: u8, by: u8) -> bool {
    // Canonicalize endpoints for strict symmetry: has_los(a, b) == has_los(b, a)
    let (mut x0, mut y0, x1, y1) = if (bx, by) < (ax, ay) {
        (bx as i32, by as i32, ax as i32, ay as i32)
    } else {
        (ax as i32, ay as i32, bx as i32, by as i32)
    };
    let sx0 = x0;
    let sy0 = y0;
    let dx = (x1 - x0).abs();
    let dy = -(y1 - y0).abs();
    let step_x = if x0 < x1 { 1 } else { -1 };
    let step_y = if y0 < y1 { 1 } else { -1 };
    let mut err = dx + dy;

    loop {
        if (x0 != sx0 || y0 != sy0) && (x0 != x1 || y0 != y1) {
            if cell_blocks_los(cells[cell_idx(x0 as u8, y0 as u8)]) {
                return false;
            }
        }
        if x0 == x1 && y0 == y1 {
            break;
        }
        let e2 = 2 * err;
        if e2 >= dy {
            err += dy;
            x0 += step_x;
        }
        if e2 <= dx {
            err += dx;
            y0 += step_y;
        }
    }
    true
}

fn terrain_tag(t: TerrainKind) -> u32 {
    match t {
        TerrainKind::Farmland => 1,
        TerrainKind::LightForest => 2,
        TerrainKind::DenseForest => 3,
        TerrainKind::Hills => 4,
        TerrainKind::Mountains => 5,
        TerrainKind::Tundra => 6,
        TerrainKind::Settlement => 7,
        TerrainKind::Coast => 8,
    }
}

fn next_range(rng: &mut Xoshiro128StarStar, lo: u32, hi: u32) -> u32 {
    if hi <= lo {
        return lo;
    }
    lo + (rng.next_u32() % (hi - lo + 1))
}

#[allow(clippy::too_many_arguments)]
fn paint_blob(
    cells: &mut [CellFeature; BOARD_CELLS],
    rng: &mut Xoshiro128StarStar,
    cx: u32,
    cy: u32,
    rx: u32,
    ry: u32,
    feat: CellFeature,
    x_lo: u32,
    x_hi: u32,
    y_lo: u32,
    y_hi: u32,
) {
    let min_x = cx.saturating_sub(rx).max(x_lo);
    let max_x = (cx + rx).min(x_hi);
    let min_y = cy.saturating_sub(ry).max(y_lo);
    let max_y = (cy + ry).min(y_hi);
    let rx2 = (rx * rx).max(1);
    let ry2 = (ry * ry).max(1);
    let lim = rx2 * ry2;

    for y in min_y..=max_y {
        for x in min_x..=max_x {
            let dx = x.abs_diff(cx);
            let dy = y.abs_diff(cy);
            let d2 = dx * dx * ry2 + dy * dy * rx2;
            if d2 <= lim {
                let jitter = 75 + (rng.next_u32() % 50);
                if d2 * 100 <= lim * jitter {
                    cells[cell_idx(x as u8, y as u8)] = feat;
                }
            }
        }
    }
}

fn paint_biome_zone(
    cells: &mut [CellFeature; BOARD_CELLS],
    rng: &mut Xoshiro128StarStar,
    terrain: TerrainKind,
    x_lo: u32,
    x_hi: u32,
) {
    let span = x_hi.saturating_sub(x_lo) + 1;
    let is_strip = span <= 9;
    match terrain {
        TerrainKind::Farmland => {
            let copses = if is_strip { 1 } else { 2 };
            for i in 0..copses {
                let cx = if is_strip {
                    next_range(rng, x_lo.max(2), x_hi.min(21))
                } else {
                    next_range(rng, x_lo.max(6), x_hi.min(17))
                };
                let cy = if (i + (rng.next_u32() % 2)) % 2 == 0 {
                    next_range(rng, 0, 2)
                } else {
                    next_range(rng, 9, 11)
                };
                let (y_lo, y_hi) = if cy <= 3 { (0, 3) } else { (8, 11) };
                paint_blob(
                    cells,
                    rng,
                    cx,
                    cy,
                    2,
                    1,
                    CellFeature::Woods,
                    if is_strip { x_lo } else { x_lo.max(5) },
                    if is_strip { x_hi } else { x_hi.min(18) },
                    y_lo,
                    y_hi,
                );
            }
            if !is_strip && (rng.next_u32() % 2) == 0 {
                let cx = next_range(rng, x_lo.max(6), x_hi.min(17));
                let top = (rng.next_u32() % 2) == 0;
                let cy = if top { next_range(rng, 1, 2) } else { next_range(rng, 9, 10) };
                let (y_lo, y_hi) = if top { (0, 3) } else { (8, 11) };
                paint_blob(cells, rng, cx, cy, 2, 1, CellFeature::HighGround, x_lo.max(5), x_hi.min(18), y_lo, y_hi);
            }
        }
        TerrainKind::LightForest => {
            let groves = if is_strip { 2 } else { 4 };
            for _ in 0..groves {
                let cx = next_range(rng, x_lo, x_hi);
                let cy = next_range(rng, 1, 10);
                let rx = next_range(rng, 2, 3);
                let ry = next_range(rng, 2, 3);
                paint_blob(cells, rng, cx, cy, rx, ry, CellFeature::Woods, x_lo, x_hi, 0, 11);
            }
            if !is_strip {
                let cx = next_range(rng, x_lo.max(5), x_hi.min(18));
                let cy = next_range(rng, 2, 9);
                paint_blob(cells, rng, cx, cy, 2, 1, CellFeature::DenseWoods, x_lo.max(5), x_hi.min(18), 0, 11);
            }
        }
        TerrainKind::DenseForest => {
            let groves = if is_strip { 3 } else { 7 };
            for _ in 0..groves {
                let cx = next_range(rng, x_lo, x_hi);
                let cy = next_range(rng, 0, 11);
                let rx = next_range(rng, 2, 4);
                let ry = next_range(rng, 2, 3);
                paint_blob(cells, rng, cx, cy, rx, ry, CellFeature::Woods, x_lo, x_hi, 0, 11);
            }
            let cores = if is_strip { 2 } else { 5 };
            for _ in 0..cores {
                let cx = next_range(rng, x_lo.max(4), x_hi.min(19));
                let cy = next_range(rng, 1, 10);
                let rx = next_range(rng, 2, 3);
                let ry = next_range(rng, 1, 2);
                paint_blob(cells, rng, cx, cy, rx, ry, CellFeature::DenseWoods, x_lo, x_hi, 0, 11);
            }
        }
        TerrainKind::Hills => {
            let ridges = if is_strip { 2 } else { 4 };
            for _ in 0..ridges {
                let cx = next_range(rng, x_lo, x_hi);
                let cy = next_range(rng, 1, 10);
                let rx = next_range(rng, 2, 3);
                let ry = next_range(rng, 2, 3);
                paint_blob(cells, rng, cx, cy, rx, ry, CellFeature::HighGround, x_lo, x_hi, 0, 11);
            }
            let copses = if is_strip { 1 } else { 2 };
            for _ in 0..copses {
                let cx = next_range(rng, x_lo, x_hi);
                let cy = next_range(rng, 0, 11);
                paint_blob(cells, rng, cx, cy, 2, 1, CellFeature::Woods, x_lo, x_hi, 0, 11);
            }
            if !is_strip {
                for _ in 0..2 {
                    let cx = next_range(rng, x_lo.max(6), x_hi.min(17));
                    let cy = next_range(rng, 1, 10);
                    paint_blob(cells, rng, cx, cy, 1, 1, CellFeature::Obstacle, x_lo.max(6), x_hi.min(17), 0, 11);
                }
            }
        }
        TerrainKind::Mountains => {
            let ridges = if is_strip { 2 } else { 4 };
            for _ in 0..ridges {
                let cx = next_range(rng, x_lo, x_hi);
                let cy = next_range(rng, 0, 11);
                let rx = next_range(rng, 2, 4);
                let ry = next_range(rng, 2, 3);
                paint_blob(cells, rng, cx, cy, rx, ry, CellFeature::HighGround, x_lo, x_hi, 0, 11);
            }
            let crags = if is_strip { 1 } else { 3 };
            for i in 0..crags {
                let cx = next_range(rng, x_lo.max(6), x_hi.min(17));
                let cy = match i % 3 {
                    0 => next_range(rng, 0, 3),
                    1 => next_range(rng, 4, 7),
                    _ => next_range(rng, 8, 11),
                };
                paint_blob(cells, rng, cx, cy, 1, 1, CellFeature::Obstacle, x_lo.max(6), x_hi.min(17), 0, 11);
            }
        }
        TerrainKind::Tundra => {
            let bogs = if is_strip { 1 } else { 3 };
            for _ in 0..bogs {
                let cx = next_range(rng, x_lo.max(5), x_hi.min(18));
                let cy = next_range(rng, 1, 10);
                let rx = next_range(rng, 2, 3);
                let ry = next_range(rng, 1, 2);
                paint_blob(cells, rng, cx, cy, rx, ry, CellFeature::Bog, x_lo.max(5), x_hi.min(18), 0, 11);
            }
            let ridges = if is_strip { 1 } else { 2 };
            for _ in 0..ridges {
                let cx = next_range(rng, x_lo, x_hi);
                let cy = next_range(rng, 0, 11);
                paint_blob(cells, rng, cx, cy, 2, 1, CellFeature::HighGround, x_lo, x_hi, 0, 11);
            }
            if !is_strip {
                let cx = next_range(rng, x_lo.max(7), x_hi.min(16));
                let cy = next_range(rng, 2, 9);
                paint_blob(cells, rng, cx, cy, 1, 1, CellFeature::Obstacle, x_lo.max(7), x_hi.min(16), 0, 11);
            }
        }
        TerrainKind::Coast => {
            let top_shore = (rng.next_u32() % 2) == 0;
            let shore_lo = x_lo.max(5);
            let shore_hi = x_hi.min(18);
            if shore_lo <= shore_hi {
                for x in shore_lo..=shore_hi {
                    let outer_y = if top_shore { 0u8 } else { 11u8 };
                    let inner_y = if top_shore { 1u8 } else { 10u8 };
                    let roll = rng.next_u32() % 4;
                    cells[cell_idx(x as u8, outer_y)] = CellFeature::DeepWater;
                    cells[cell_idx(x as u8, inner_y)] = if roll == 0 {
                        CellFeature::DeepWater
                    } else {
                        CellFeature::Ford
                    };
                }
            }
            if !is_strip {
                let cx = next_range(rng, x_lo.max(6), x_hi.min(17));
                let cy = if top_shore { next_range(rng, 7, 10) } else { next_range(rng, 1, 4) };
                paint_blob(cells, rng, cx, cy, 2, 1, CellFeature::HighGround, x_lo, x_hi, 0, 11);
                let rx = next_range(rng, x_lo.max(6), x_hi.min(17));
                let ry = if top_shore { next_range(rng, 2, 4) } else { next_range(rng, 7, 9) };
                cells[cell_idx(rx as u8, ry as u8)] = CellFeature::Obstacle;
            }
        }
        TerrainKind::Settlement => {
            if is_strip {
                let cottages = 1 + (rng.next_u32() % 2);
                for i in 0..cottages {
                    let bx = next_range(rng, x_lo.max(4), x_hi.min(7));
                    let by = if i == 0 { next_range(rng, 1, 3) } else { next_range(rng, 8, 10) };
                    if bx >= x_lo && bx <= x_hi {
                        cells[cell_idx(bx as u8, by as u8)] = CellFeature::Obstacle;
                    }
                }
            } else {
                for i in 0..2 {
                    let cx = next_range(rng, x_lo.max(5), x_hi.min(12));
                    let cy = if i == 0 { next_range(rng, 0, 2) } else { next_range(rng, 9, 11) };
                    paint_blob(cells, rng, cx, cy, 2, 1, CellFeature::Woods, x_lo.max(4), x_hi.min(13), 0, 11);
                }
                let slots: [(u32, u32, u32, u32); 4] = [
                    (10, 13, 1, 2),
                    (10, 13, 9, 10),
                    (15, 17, 1, 3),
                    (15, 17, 8, 10),
                ];
                for &(sx_lo, sx_hi, sy_lo, sy_hi) in &slots {
                    let bx = next_range(rng, sx_lo.max(x_lo), sx_hi.min(x_hi));
                    let by = next_range(rng, sy_lo, sy_hi);
                    if bx >= x_lo && bx <= x_hi {
                        cells[cell_idx(bx as u8, by as u8)] = CellFeature::Obstacle;
                    }
                }
            }
        }
    }
}

fn flood_from_attacker_front(cells: &[CellFeature; BOARD_CELLS]) -> [bool; BOARD_CELLS] {
    let mut visited = [false; BOARD_CELLS];
    let mut queue = [0usize; BOARD_CELLS];
    let mut head = 0usize;
    let mut tail = 0usize;

    for y in 0..BOARD_H {
        let idx = cell_idx(3, y);
        if cell_passable(cells[idx]) {
            visited[idx] = true;
            queue[tail] = idx;
            tail += 1;
        }
    }

    let dirs: [(i8, i8); 4] = [(1, 0), (-1, 0), (0, 1), (0, -1)];
    while head < tail {
        let cur = queue[head];
        head += 1;
        let cx = (cur % BOARD_W as usize) as u8;
        let cy = (cur / BOARD_W as usize) as u8;
        for (dx, dy) in dirs {
            let nx = cx as i16 + dx as i16;
            let ny = cy as i16 + dy as i16;
            if nx < 0 || ny < 0 || nx >= BOARD_W as i16 || ny >= BOARD_H as i16 {
                continue;
            }
            let nidx = cell_idx(nx as u8, ny as u8);
            if !visited[nidx] && cell_passable(cells[nidx]) {
                visited[nidx] = true;
                queue[tail] = nidx;
                tail += 1;
            }
        }
    }
    visited
}

fn ensure_connectivity(cells: &mut [CellFeature; BOARD_CELLS]) {
    let mut visited = flood_from_attacker_front(cells);
    let reached_def = (0..BOARD_H).any(|y| visited[cell_idx(20, y)]);

    if !reached_def {
        // Carve emergency corridor along y = 5
        for x in 4..=19u8 {
            let idx = cell_idx(x, 5);
            if !cell_passable(cells[idx]) {
                cells[idx] = match cells[idx] {
                    CellFeature::DeepWater => CellFeature::Ford,
                    CellFeature::Wall => CellFeature::Gate,
                    _ => CellFeature::Open,
                };
            }
        }
        visited = flood_from_attacker_front(cells);
    }

    // Seal any enclosed unreachable mid-board pockets so ambush units/waypoints can never be trapped
    for y in 0..BOARD_H {
        for x in 4..=19u8 {
            let idx = cell_idx(x, y);
            if cell_passable(cells[idx]) && !visited[idx] {
                cells[idx] = CellFeature::Obstacle;
            }
        }
    }
}

pub fn generate_battle_map(spec: &BattleMapSpec) -> BattleMap {
    let mut cells = [CellFeature::Open; BOARD_CELLS];

    let atk_tag = spec.attacker_terrain.map(terrain_tag).unwrap_or(0);
    let flags: u32 = (spec.attacker_elevation as u32 & 0xF)
        | (((spec.defender_elevation as u32) & 0xF) << 4)
        | ((spec.river_crossing as u32) << 8)
        | (((spec.fortification_pct > 0) as u32) << 9)
        | ((spec.has_road as u32) << 10);
    let mix = terrain_tag(spec.terrain)
        .wrapping_mul(0x9E37_79B9)
        .wrapping_add(atk_tag.wrapping_mul(0x85EB_CA6B))
        .wrapping_add(flags.wrapping_mul(0xC2B2_AE35));
    let map_seed: u32 = ((spec.seed as u32) ^ 0x51C0_4B17).wrapping_add(mix);
    let mut rng = Xoshiro128StarStar::from_seed(map_seed as u64);

    // Stage 1: Biome zones
    let split_attacker = spec.attacker_terrain.is_some_and(|at| at != spec.terrain);
    if split_attacker {
        let at = spec.attacker_terrain.unwrap();
        paint_biome_zone(&mut cells, &mut rng, at, 0, 7);
        paint_biome_zone(&mut cells, &mut rng, spec.terrain, 7, 23);
    } else {
        paint_biome_zone(&mut cells, &mut rng, spec.terrain, 0, 23);
    }

    // Stage 2: Elevation bias
    if spec.attacker_elevation > spec.defender_elevation {
        let cy = next_range(&mut rng, 4, 7);
        paint_blob(&mut cells, &mut rng, 3, cy, 3, 3, CellFeature::HighGround, 1, 6, 1, 10);
    } else if spec.defender_elevation > spec.attacker_elevation {
        let cy = next_range(&mut rng, 4, 7);
        paint_blob(&mut cells, &mut rng, 20, cy, 3, 3, CellFeature::HighGround, 17, 22, 1, 10);
    }

    // Stage 3: 4-connected river crossing with 2 carved fords
    let mut upper_ford_y = 3u32;
    let mut lower_ford_y = 8u32;
    if spec.river_crossing {
        let mut rx = next_range(&mut rng, 10, 12);
        for y in 0..BOARD_H as u32 {
            cells[cell_idx(rx as u8, y as u8)] = CellFeature::DeepWater;
            if y + 1 < BOARD_H as u32 {
                let roll = rng.next_u32() % 3;
                let next_rx = if roll == 0 && rx > 10 {
                    rx - 1
                } else if roll == 2 && rx < 13 {
                    rx + 1
                } else {
                    rx
                };
                if next_rx != rx {
                    // 4-connected corner fill prevents diagonal river skips
                    cells[cell_idx(next_rx as u8, y as u8)] = CellFeature::DeepWater;
                }
                rx = next_rx;
            }
        }
        upper_ford_y = next_range(&mut rng, 2, 3);
        lower_ford_y = next_range(&mut rng, 7, 8);
        for &fy in &[upper_ford_y, upper_ford_y + 1, lower_ford_y, lower_ford_y + 1] {
            for x in 9..=14u8 {
                if cells[cell_idx(x, fy as u8)] == CellFeature::DeepWater {
                    cells[cell_idx(x, fy as u8)] = CellFeature::Ford;
                }
            }
        }
    }

    // Stage 4: Fortifications (Palisade wall & symmetric gates)
    let mut upper_gate_y = 3u32;
    let mut lower_gate_y = 7u32;
    if spec.fortification_pct > 0 {
        for y in 0..BOARD_H {
            cells[cell_idx(19, y)] = CellFeature::Wall;
        }
        let mut gate_rows: Vec<u8> = if (rng.next_u32() % 2) == 0 {
            upper_gate_y = 3;
            lower_gate_y = 7;
            vec![3, 4, 7, 8]
        } else {
            upper_gate_y = 3;
            lower_gate_y = 8;
            vec![2, 3, 8, 9]
        };
        if spec.fortification_pct <= 15 {
            gate_rows.push(5);
            gate_rows.push(6);
        }
        for &gy in &gate_rows {
            cells[cell_idx(19, gy)] = CellFeature::Gate;
            if !cell_passable(cells[cell_idx(18, gy)]) {
                cells[cell_idx(18, gy)] = CellFeature::Open;
            }
            if !cell_passable(cells[cell_idx(20, gy)]) {
                cells[cell_idx(20, gy)] = CellFeature::Open;
            }
        }
    }

    // Stage 5: Road & Bridge (with smooth meandering aligned to ford/gate rows)
    if spec.has_road {
        let upper_lane = (rng.next_u32() % 2) == 0;
        let ford_y = if upper_lane { upper_ford_y } else { lower_ford_y };
        let gate_y = if upper_lane { upper_gate_y } else { lower_gate_y };
        let mut ry = if spec.river_crossing {
            ford_y
        } else if spec.fortification_pct > 0 {
            gate_y
        } else {
            next_range(&mut rng, 4, 7)
        };
        for x in 0..BOARD_W as u32 {
            let idx = cell_idx(x as u8, ry as u8);
            if cells[idx] != CellFeature::Gate {
                cells[idx] = CellFeature::Road;
            }
            let next_ry = if spec.river_crossing && x >= 5 && x <= 14 {
                if ry < ford_y {
                    ry + 1
                } else if ry > ford_y {
                    ry - 1
                } else {
                    ry
                }
            } else if spec.fortification_pct > 0 && x >= 12 && x <= 19 {
                if ry < gate_y {
                    ry + 1
                } else if ry > gate_y {
                    ry - 1
                } else {
                    ry
                }
            } else if x >= 2 && x <= 20 && (rng.next_u32() % 4) == 0 {
                if (rng.next_u32() % 2) == 0 {
                    ry.saturating_sub(1).max(2)
                } else {
                    (ry + 1).min(9)
                }
            } else {
                ry
            };
            if next_ry != ry {
                let bend_idx = cell_idx(x as u8, next_ry as u8);
                if cells[bend_idx] != CellFeature::Wall && cells[bend_idx] != CellFeature::Gate {
                    cells[bend_idx] = CellFeature::Road;
                }
                ry = next_ry;
            }
        }
    }

    // Stage 6: Guaranteed Invariants
    // 6a. Deploy zones (x = 0..=3, 20..=23) are 100% passable and free of Ford/Bog
    let atk_forest = spec.attacker_terrain.unwrap_or(spec.terrain) == TerrainKind::DenseForest;
    let def_forest = spec.terrain == TerrainKind::DenseForest;
    for y in 0..BOARD_H {
        for x in [0u8, 1, 2, 3, 20, 21, 22, 23] {
            let idx = cell_idx(x, y);
            let f = cells[idx];
            if !cell_passable(f) || f == CellFeature::Ford || f == CellFeature::Bog {
                let fallback = if (x <= 3 && atk_forest) || (x >= 20 && def_forest) {
                    CellFeature::Woods
                } else {
                    CellFeature::Open
                };
                cells[idx] = fallback;
            }
        }
    }

    // 6b. Plain Farmland keeps center rows y = 4..=7 strictly Open for march/kiting symmetry
    if spec.terrain == TerrainKind::Farmland
        && spec.attacker_terrain.is_none()
        && !spec.river_crossing
        && spec.fortification_pct == 0
        && !spec.has_road
        && spec.attacker_elevation == spec.defender_elevation
    {
        for y in 4..=7u8 {
            for x in 0..BOARD_W {
                cells[cell_idx(x, y)] = CellFeature::Open;
            }
        }
    }

    // 6c. Guarantee connectivity between attacker and defender deploy zones
    ensure_connectivity(&mut cells);

    BattleMap {
        width: BOARD_W,
        height: BOARD_H,
        cells: cells.to_vec(),
    }
}

/// Fast, stack-allocated reverse Dijkstra & static distance field cache for 24x12 boards.
pub struct PathCache {
    entries: Vec<(u16, [u16; BOARD_CELLS])>,
    next_slot: usize,
}

const INF_DIST: u16 = u16::MAX;
const CACHE_CAP: usize = 24;
const OCC_PENALTY: u16 = 55;
const DIRS_8: [(i8, i8); 8] = [
    (1, 0),
    (-1, 0),
    (0, 1),
    (0, -1),
    (1, 1),
    (1, -1),
    (-1, 1),
    (-1, -1),
];

impl PathCache {
    pub fn new() -> Self {
        Self {
            entries: Vec::with_capacity(CACHE_CAP),
            next_slot: 0,
        }
    }

    /// Computes reverse Dijkstra from `goal_idx` so `dist[u]` is the exact minimum
    /// forward terrain cost from `u` to `goal_idx` (handling asymmetric uphill costs!).
    fn compute_static_field(cells: &[CellFeature], goal_idx: usize) -> [u16; BOARD_CELLS] {
        let mut dist = [INF_DIST; BOARD_CELLS];
        if !cell_passable(cells[goal_idx]) {
            return dist;
        }
        let mut heap = IndexedMinHeap::new();
        dist[goal_idx] = 0;
        heap.push_or_decrease(goal_idx, 0);

        while let Some((d, v)) = heap.pop() {
            let vx = (v % BOARD_W as usize) as u8;
            let vy = (v / BOARD_W as usize) as u8;
            let v_feat = cells[v];

            for (dx, dy) in DIRS_8 {
                let ux = vx as i16 + dx as i16;
                let uy = vy as i16 + dy as i16;
                if ux < 0 || uy < 0 || ux >= BOARD_W as i16 || uy >= BOARD_H as i16 {
                    continue;
                }
                let ux = ux as u8;
                let uy = uy as u8;
                // Check forward step legality from u -> v
                if !is_step_legal(cells, ux, uy, vx, vy) {
                    continue;
                }
                let u = cell_idx(ux, uy);
                if !cell_passable(cells[u]) {
                    continue;
                }
                // Forward movement cost from u -> v (critical for asymmetric HighGround!)
                let w = step_move_cost(cells[u], v_feat) as u16;
                let nd = d.saturating_add(w);
                if nd < dist[u] {
                    dist[u] = nd;
                    heap.push_or_decrease(u, nd);
                }
            }
        }
        dist
    }

    pub fn static_field(&mut self, cells: &[CellFeature], tx: u8, ty: u8) -> &[u16; BOARD_CELLS] {
        let goal = cell_idx(tx, ty) as u16;
        if let Some(pos) = self.entries.iter().position(|(k, _)| *k == goal) {
            return &self.entries[pos].1;
        }
        let field = Self::compute_static_field(cells, goal as usize);
        if self.entries.len() < CACHE_CAP {
            self.entries.push((goal, field));
            return &self.entries.last().unwrap().1;
        }
        let slot = self.next_slot;
        self.next_slot = (self.next_slot + 1) % CACHE_CAP;
        self.entries[slot] = (goal, field);
        &self.entries[slot].1
    }

    /// Two-tier step selector:
    /// 1. O(8) fast path using cached static field minimizing `(step_cost(me -> n) + dist[n], euclid2)`.
    /// 2. Congestion fallback: stack-allocated occupancy-weighted Dijkstra only when no free neighbor
    ///    strictly matches the static optimum.
    pub fn next_step_toward(
        &mut self,
        cells: &[CellFeature],
        occ: &[u8],
        from_x: u8,
        from_y: u8,
        tx: u8,
        ty: u8,
        avoid: Option<(u8, u8)>,
    ) -> Option<(u8, u8)> {
        let here = cell_idx(from_x, from_y);
        let goal = cell_idx(tx, ty);
        if here == goal {
            return None;
        }
        let field = self.static_field(cells, tx, ty);
        let here_d = field[here];
        let from_feat = cells[here];

        let mut best: Option<((u32, u32), u8, u8)> = None;
        let mut best_free_total = u32::MAX;

        for (dx, dy) in DIRS_8 {
            let nx = from_x as i16 + dx as i16;
            let ny = from_y as i16 + dy as i16;
            if nx < 0 || ny < 0 || nx >= BOARD_W as i16 || ny >= BOARD_H as i16 {
                continue;
            }
            let nx = nx as u8;
            let ny = ny as u8;
            if avoid == Some((nx, ny)) {
                continue;
            }
            if !is_step_legal(cells, from_x, from_y, nx, ny) {
                continue;
            }
            let nidx = cell_idx(nx, ny);
            if occ[nidx] != 0 {
                continue;
            }
            let nd = field[nidx];
            if nd == INF_DIST {
                continue;
            }
            let total = step_move_cost(from_feat, cells[nidx]) + nd as u32;
            let e2 = (nx.abs_diff(tx) as u32).pow(2) + (ny.abs_diff(ty) as u32).pow(2);
            if total < best_free_total {
                best_free_total = total;
            }
            let key = (total, e2);
            if best.is_none_or(|(bk, _, _)| key < bk) {
                best = Some((key, nx, ny));
            }
        }

        // Fast path: found a free neighbor on an optimal (or near-optimal) static path
        if here_d != INF_DIST && best_free_total <= here_d as u32 {
            return best.map(|(_, x, y)| (x, y));
        }

        // Congestion fallback: occupancy-weighted reverse Dijkstra from goal
        let occ_field = compute_occ_field(cells, occ, goal, here);
        let mut occ_best: Option<((u32, u32), u8, u8)> = None;
        for (dx, dy) in DIRS_8 {
            let nx = from_x as i16 + dx as i16;
            let ny = from_y as i16 + dy as i16;
            if nx < 0 || ny < 0 || nx >= BOARD_W as i16 || ny >= BOARD_H as i16 {
                continue;
            }
            let nx = nx as u8;
            let ny = ny as u8;
            if avoid == Some((nx, ny)) {
                continue;
            }
            if !is_step_legal(cells, from_x, from_y, nx, ny) {
                continue;
            }
            let nidx = cell_idx(nx, ny);
            if occ[nidx] != 0 || occ_field[nidx] == INF_DIST {
                continue;
            }
            let total = step_move_cost(from_feat, cells[nidx]) + occ_field[nidx] as u32;
            let e2 = (nx.abs_diff(tx) as u32).pow(2) + (ny.abs_diff(ty) as u32).pow(2);
            let key = (total, e2);
            if occ_best.is_none_or(|(bk, _, _)| key < bk) {
                occ_best = Some((key, nx, ny));
            }
        }
        if let Some(((_, _), x, y)) = occ_best {
            if occ_field[here] == INF_DIST
                || step_move_cost(from_feat, cells[cell_idx(x, y)])
                    + occ_field[cell_idx(x, y)] as u32
                    <= occ_field[here] as u32 + OCC_PENALTY as u32
            {
                return Some((x, y));
            }
        }
        best.filter(|(_, x, y)| field[cell_idx(*x, *y)] < here_d)
            .map(|(_, x, y)| (x, y))
    }
}

fn compute_occ_field(
    cells: &[CellFeature],
    occ: &[u8],
    goal_idx: usize,
    start_idx: usize,
) -> [u16; BOARD_CELLS] {
    let mut dist = [INF_DIST; BOARD_CELLS];
    if !cell_passable(cells[goal_idx]) {
        return dist;
    }
    let mut heap = IndexedMinHeap::new();
    dist[goal_idx] = 0;
    heap.push_or_decrease(goal_idx, 0);

    while let Some((d, v)) = heap.pop() {
        if dist[start_idx] != INF_DIST && d > dist[start_idx].saturating_add(OCC_PENALTY) {
            break;
        }
        let vx = (v % BOARD_W as usize) as u8;
        let vy = (v / BOARD_W as usize) as u8;
        let v_feat = cells[v];
        let occ_extra = if v != goal_idx && occ[v] != 0 {
            OCC_PENALTY
        } else {
            0
        };

        for (dx, dy) in DIRS_8 {
            let ux = vx as i16 + dx as i16;
            let uy = vy as i16 + dy as i16;
            if ux < 0 || uy < 0 || ux >= BOARD_W as i16 || uy >= BOARD_H as i16 {
                continue;
            }
            let ux = ux as u8;
            let uy = uy as u8;
            if !is_step_legal(cells, ux, uy, vx, vy) {
                continue;
            }
            let u = cell_idx(ux, uy);
            if !cell_passable(cells[u]) {
                continue;
            }
            let w = (step_move_cost(cells[u], v_feat) as u16).saturating_add(occ_extra);
            let nd = d.saturating_add(w);
            if nd < dist[u] {
                dist[u] = nd;
                heap.push_or_decrease(u, nd);
            }
        }
    }
    dist
}

/// Terrain-weighted multi-source Dijkstra from enemy cell coordinates for obstacle- and cost-aware retreat/kiting.
pub fn compute_enemy_dist_field(cells: &[CellFeature], sources: &[(u8, u8)]) -> [u16; BOARD_CELLS] {
    let mut dist = [INF_DIST; BOARD_CELLS];
    let mut heap = IndexedMinHeap::new();

    for &(sx, sy) in sources {
        let idx = cell_idx(sx, sy);
        if dist[idx] > 0 {
            dist[idx] = 0;
            heap.push_or_decrease(idx, 0);
        }
    }

    while let Some((d, cur)) = heap.pop() {
        let cx = (cur % BOARD_W as usize) as u8;
        let cy = (cur / BOARD_W as usize) as u8;
        let cur_feat = cells[cur];
        for (dx, dy) in DIRS_8 {
            let nx = cx as i16 + dx as i16;
            let ny = cy as i16 + dy as i16;
            if nx < 0 || ny < 0 || nx >= BOARD_W as i16 || ny >= BOARD_H as i16 {
                continue;
            }
            let nx = nx as u8;
            let ny = ny as u8;
            if !is_step_legal(cells, cx, cy, nx, ny) {
                continue;
            }
            let nidx = cell_idx(nx, ny);
            let w = step_move_cost(cur_feat, cells[nidx]) as u16;
            let nd = d.saturating_add(w);
            if nd < dist[nidx] {
                dist[nidx] = nd;
                heap.push_or_decrease(nidx, nd);
            }
        }
    }
    dist
}

const HEAP_NONE: u16 = u16::MAX;

/// Fixed-size indexed binary min-heap over `BOARD_CELLS` (288) supporting O(log N) decrease-key
/// so the heap can never overflow or drop entries.
struct IndexedMinHeap {
    nodes: [u16; BOARD_CELLS],
    keys: [u16; BOARD_CELLS],
    pos: [u16; BOARD_CELLS],
    len: usize,
}

impl IndexedMinHeap {
    #[inline]
    fn new() -> Self {
        Self {
            nodes: [0; BOARD_CELLS],
            keys: [0; BOARD_CELLS],
            pos: [HEAP_NONE; BOARD_CELLS],
            len: 0,
        }
    }

    #[inline]
    fn swap_slots(&mut self, a: usize, b: usize) {
        self.nodes.swap(a, b);
        self.keys.swap(a, b);
        self.pos[self.nodes[a] as usize] = a as u16;
        self.pos[self.nodes[b] as usize] = b as u16;
    }

    #[inline]
    fn sift_up(&mut self, mut i: usize) {
        while i > 0 {
            let p = (i - 1) / 2;
            if self.keys[p] <= self.keys[i] {
                break;
            }
            self.swap_slots(p, i);
            i = p;
        }
    }

    #[inline]
    fn sift_down(&mut self, mut i: usize) {
        loop {
            let l = 2 * i + 1;
            let r = 2 * i + 2;
            let mut smallest = i;
            if l < self.len && self.keys[l] < self.keys[smallest] {
                smallest = l;
            }
            if r < self.len && self.keys[r] < self.keys[smallest] {
                smallest = r;
            }
            if smallest == i {
                break;
            }
            self.swap_slots(i, smallest);
            i = smallest;
        }
    }

    #[inline]
    fn push_or_decrease(&mut self, node: usize, key: u16) {
        let p = self.pos[node];
        if p == HEAP_NONE {
            let idx = self.len;
            self.nodes[idx] = node as u16;
            self.keys[idx] = key;
            self.pos[node] = idx as u16;
            self.len += 1;
            self.sift_up(idx);
        } else {
            let idx = p as usize;
            if key < self.keys[idx] {
                self.keys[idx] = key;
                self.sift_up(idx);
            }
        }
    }

    #[inline]
    fn pop(&mut self) -> Option<(u16, usize)> {
        if self.len == 0 {
            return None;
        }
        let top_key = self.keys[0];
        let top_node = self.nodes[0] as usize;
        self.pos[top_node] = HEAP_NONE;
        self.len -= 1;
        if self.len > 0 {
            let last_node = self.nodes[self.len];
            let last_key = self.keys[self.len];
            self.nodes[0] = last_node;
            self.keys[0] = last_key;
            self.pos[last_node as usize] = 0;
            self.sift_down(0);
        }
        Some((top_key, top_node))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn path_cache_evicts_beyond_capacity_and_recomputes_cleanly() {
        let cells = [CellFeature::Open; BOARD_CELLS];
        let mut cache = PathCache::new();
        for x in 0..24u8 {
            for y in 0..2u8 {
                let field = cache.static_field(&cells, x, y);
                assert_eq!(field[cell_idx(x, y)], 0);
                assert_eq!(field[cell_idx(0, 11)], ((x as u16).max((11 - y) as u16)) * 100);
            }
        }
        assert_eq!(cache.entries.len(), CACHE_CAP);
        // Re-query an evicted goal (0, 0) and confirm exact recomputation
        let f0 = cache.static_field(&cells, 0, 0);
        assert_eq!(f0[cell_idx(0, 0)], 0);
        assert_eq!(f0[cell_idx(5, 3)], 500);
    }

    #[test]
    fn compute_occ_field_finds_free_detour_around_blocked_chokepoint() {
        // Wall across x=10 except two gaps at y=4 (occupied) and y=7 (free)
        let mut cells = [CellFeature::Open; BOARD_CELLS];
        for y in 0..BOARD_H {
            if y != 4 && y != 7 {
                cells[cell_idx(10, y)] = CellFeature::Wall;
            }
        }
        let mut occ = [0u8; BOARD_CELLS];
        occ[cell_idx(10, 4)] = 1; // Blocker in gap at y=4
        // Mover at (9, 4) heading to (11, 4): should detour cleanly around occupied (10, 4)
        let field = compute_occ_field(&cells, &occ, cell_idx(11, 4), cell_idx(9, 4));
        assert!(field[cell_idx(9, 4)] < INF_DIST);
        // Every adjacent free neighbor of (9, 4) with cost <= start + OCC_PENALTY must be settled
        assert!(field[cell_idx(9, 5)] < INF_DIST);
        let mut cache = PathCache::new();
        // Verify next_step_toward does not ping-pong when totally blocked at a 1-cell gate
        cells[cell_idx(10, 7)] = CellFeature::Wall;
        let mut x = 9u8;
        let mut y = 4u8;
        let mut prev = None;
        let mut visited = std::collections::HashSet::new();
        visited.insert((x, y));
        for _ in 0..6 {
            let Some((nx, ny)) = cache.next_step_toward(&cells, &occ, x, y, 11, 4, prev) else {
                break;
            };
            assert!(visited.insert((nx, ny)), "oscillated back to ({nx}, {ny})");
            prev = Some((x, y));
            x = nx;
            y = ny;
        }
    }

    #[test]
    fn next_step_toward_avoids_two_cycle_ping_pong() {
        let mut cache = PathCache::new();
        // 1. Static fast-path skips `avoid`
        let open = [CellFeature::Open; BOARD_CELLS];
        let empty_occ = [0u8; BOARD_CELLS];
        assert_eq!(cache.next_step_toward(&open, &empty_occ, 5, 5, 8, 5, None), Some((6, 5)));
        let step = cache.next_step_toward(&open, &empty_occ, 5, 5, 8, 5, Some((6, 5)));
        assert!(step.is_some());
        assert_ne!(step, Some((6, 5)), "static fast-path must skip avoided cell");

        // 2. Congestion fallback (`occ_best`) skips `avoid` on a genuine congested detour
        let mut cells = [CellFeature::Wall; BOARD_CELLS];
        // Direct route (9,5) -> (10,5 Open, occupied) -> (11,5) -> (12,5) costs 300 static (355 occupied),
        // while HighGround bypass (9,5) -> (10,4 HighGround) -> (11,5) -> (12,5) costs 330 (>300 static, <=355 occ),
        // so `next_step_toward` enters `occ_best` and detours to (10,4).
        cells[cell_idx(9, 5)] = CellFeature::Open;
        cells[cell_idx(10, 5)] = CellFeature::Open;
        cells[cell_idx(11, 5)] = CellFeature::Open;
        cells[cell_idx(12, 5)] = CellFeature::Open;
        cells[cell_idx(9, 4)] = CellFeature::Open;
        cells[cell_idx(10, 4)] = CellFeature::HighGround;
        cells[cell_idx(11, 4)] = CellFeature::Open;
        let mut occ = [0u8; BOARD_CELLS];
        occ[cell_idx(10, 5)] = 1; // blocker in direct chokepoint

        let first = cache.next_step_toward(&cells, &occ, 9, 5, 12, 5, None);
        let Some((bx, by)) = first else {
            panic!("expected congested detour step from (9, 5), got None");
        };
        assert_eq!((bx, by), (10, 4), "should detour via HighGround around occupied chokepoint");

        let next = cache.next_step_toward(&cells, &occ, bx, by, 12, 5, Some((9, 5)));
        assert_eq!(next, Some((11, 5)), "detour should continue forward instead of bouncing back");

        // If the detour ahead is subsequently blocked so (9,5) is the only free neighbor, avoid prevents A -> B -> A
        occ[cell_idx(11, 5)] = 2;
        occ[cell_idx(11, 4)] = 3;
        occ[cell_idx(9, 4)] = 4;
        assert_eq!(
            cache.next_step_toward(&cells, &occ, bx, by, 12, 5, Some((9, 5))),
            None,
            "congestion fallback must never bounce A -> B -> A"
        );
    }

    #[test]
    fn compute_enemy_dist_field_weights_terrain_step_costs() {
        let mut cells = [CellFeature::Open; BOARD_CELLS];
        cells[cell_idx(11, 5)] = CellFeature::Road;
        cells[cell_idx(11, 4)] = CellFeature::Bog;
        let dist = compute_enemy_dist_field(&cells, &[(10, 5)]);
        assert_eq!(dist[cell_idx(10, 5)], 0);
        assert_eq!(dist[cell_idx(11, 5)], 80);
        assert_eq!(dist[cell_idx(11, 4)], 155);
        assert_eq!(dist[cell_idx(11, 6)], 100);
    }

    #[test]
    fn has_line_of_sight_is_symmetric_and_blocked_only_by_los_blockers() {
        let mut cells = [CellFeature::Open; BOARD_CELLS];
        cells[cell_idx(10, 5)] = CellFeature::DenseWoods;
        assert!(!has_line_of_sight(&cells, 6, 5, 14, 5));
        assert!(!has_line_of_sight(&cells, 14, 5, 6, 5));
        assert!(has_line_of_sight(&cells, 6, 5, 10, 5));
        assert!(has_line_of_sight(&cells, 10, 5, 14, 5));

        cells[cell_idx(10, 5)] = CellFeature::Wall;
        assert!(has_line_of_sight(&cells, 6, 5, 14, 5));
        cells[cell_idx(10, 5)] = CellFeature::Obstacle;
        assert!(!has_line_of_sight(&cells, 6, 5, 14, 5));
    }
}
