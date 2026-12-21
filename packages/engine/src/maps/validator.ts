import {
  axialKey,
  hasRiverOnEdge,
  hexNeighbor,
  oppositeDirection,
  type HexDirection
} from "../hex/coords.js";
import { TsPathfinder } from "../hex/pathfinder.js";
import { isLandPassable, TERRAIN_SPECS, TERRAIN_TYPES } from "../hex/terrain.js";
import { HexMap } from "./grid.js";
import {
  MAP_SCHEMA_VERSION,
  type MapDefinition,
  type MapTile,
  type MapValidationResult
} from "./schema.js";

const VALID_TERRAIN_SET = new Set<string>(TERRAIN_TYPES);

export function validateMap(definition: MapDefinition): MapValidationResult {
  const errors: string[] = [];

  if (definition.schemaVersion !== MAP_SCHEMA_VERSION) {
    errors.push(`Unsupported schemaVersion: ${String(definition.schemaVersion)}`);
  }
  if (!definition.id || definition.id.trim().length === 0) {
    errors.push("Map id must be a non-empty string");
  }
  if (!definition.name || definition.name.trim().length === 0) {
    errors.push("Map name must be a non-empty string");
  }
  if (!Number.isSafeInteger(definition.minPlayers) || definition.minPlayers < 2) {
    errors.push(`minPlayers must be an integer >= 2, got ${definition.minPlayers}`);
  }
  if (
    !Number.isSafeInteger(definition.maxPlayers) ||
    definition.maxPlayers < definition.minPlayers
  ) {
    errors.push(`maxPlayers must be an integer >= minPlayers, got ${definition.maxPlayers}`);
  }
  if (definition.tiles.length === 0) {
    errors.push("Map must contain at least one tile");
    return { valid: false, errors };
  }

  const tileByKey = new Map<string, MapTile>();

  for (let i = 0; i < definition.tiles.length; i++) {
    const tile = definition.tiles[i]!;
    if (!Number.isSafeInteger(tile.q) || !Number.isSafeInteger(tile.r)) {
      errors.push(`Tile[${i}] has non-integer coordinates (${tile.q}, ${tile.r})`);
      continue;
    }

    const key = axialKey(tile);
    if (tileByKey.has(key)) {
      errors.push(`Duplicate tile coordinate at (${tile.q}, ${tile.r})`);
      continue;
    }
    tileByKey.set(key, tile);

    if (!VALID_TERRAIN_SET.has(tile.terrain)) {
      errors.push(`Invalid terrain "${String(tile.terrain)}" at (${tile.q}, ${tile.r})`);
      continue;
    }

    const spec = TERRAIN_SPECS[tile.terrain];
    if (!spec.validElevations.includes(tile.elevation)) {
      errors.push(
        `Invalid elevation ${tile.elevation} for terrain ${tile.terrain} at (${tile.q}, ${tile.r}); expected ${spec.validElevations.join("/")}`
      );
    }

    if (!Number.isSafeInteger(tile.riverEdges) || tile.riverEdges < 0 || tile.riverEdges > 63) {
      errors.push(`Invalid riverEdges bitmask ${tile.riverEdges} at (${tile.q}, ${tile.r})`);
    }

    if (tile.isPass && tile.terrain !== "MOUNTAINS") {
      errors.push(`isPass is only allowed on MOUNTAINS, found on ${tile.terrain} at (${tile.q}, ${tile.r})`);
    }

    if (tile.hasHarbor && tile.terrain !== "SETTLEMENT") {
      errors.push(`hasHarbor is only allowed on SETTLEMENT, found on ${tile.terrain} at (${tile.q}, ${tile.r})`);
    }
  }

  // Validate river edge symmetry and harbor adjacency.
  for (const tile of tileByKey.values()) {
    for (let d = 0; d < 6; d++) {
      const dir = d as HexDirection;
      if (hasRiverOnEdge(tile.riverEdges, dir)) {
        const neighborCoord = hexNeighbor(tile, dir);
        const neighbor = tileByKey.get(axialKey(neighborCoord));
        if (!neighbor) {
          errors.push(`River edge ${dir} on (${tile.q}, ${tile.r}) points outside the map`);
        } else if (!hasRiverOnEdge(neighbor.riverEdges, oppositeDirection(dir))) {
          errors.push(
            `Asymmetric river edge between (${tile.q}, ${tile.r}) dir ${dir} and (${neighbor.q}, ${neighbor.r}) dir ${oppositeDirection(dir)}`
          );
        }
      }
    }

    if (tile.hasHarbor) {
      let touchesCoast = false;
      for (let d = 0; d < 6; d++) {
        const n = tileByKey.get(axialKey(hexNeighbor(tile, d as HexDirection)));
        if (n && n.terrain === "COAST") {
          touchesCoast = true;
          break;
        }
      }
      if (!touchesCoast) {
        errors.push(`Harbor settlement at (${tile.q}, ${tile.r}) has no adjacent COAST tile`);
      }
    }
  }

  // Validate start positions.
  if (definition.starts.length < definition.maxPlayers) {
    errors.push(
      `Map declares maxPlayers=${definition.maxPlayers} but only provides ${definition.starts.length} start positions`
    );
  }

  const seenSlots = new Set<number>();
  const seenStartKeys = new Set<string>();
  for (const s of definition.starts) {
    if (!Number.isSafeInteger(s.slot) || s.slot < 0) {
      errors.push(`Invalid start slot ${s.slot}`);
    } else if (seenSlots.has(s.slot)) {
      errors.push(`Duplicate start slot ${s.slot}`);
    } else {
      seenSlots.add(s.slot);
    }

    const key = axialKey(s);
    if (seenStartKeys.has(key)) {
      errors.push(`Duplicate start coordinate at (${s.q}, ${s.r})`);
    }
    seenStartKeys.add(key);

    const tile = tileByKey.get(key);
    if (!tile) {
      errors.push(`Start "${s.name}" at (${s.q}, ${s.r}) does not reference a valid tile`);
    } else if (!isLandPassable(tile)) {
      errors.push(`Start "${s.name}" at (${s.q}, ${s.r}) is on impassable terrain ${tile.terrain}`);
    }
  }

  // Validate reachability between all start positions using amphibious movement.
  if (tileByKey.size > 0 && definition.starts.length >= 2) {
    let hexMap: HexMap | null = null;
    try {
      hexMap = HexMap.fromDefinition({
        ...definition,
        tiles: [...tileByKey.values()]
      });
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
    }

    if (hexMap) {
      const pathfinder = new TsPathfinder();
      const anchor = definition.starts[0]!;
      for (let i = 1; i < definition.starts.length; i++) {
        const other = definition.starts[i]!;
        const res = pathfinder.findPath(hexMap, anchor, other, "amphibious");
        if (!res.found) {
          errors.push(
            `Start "${other.name}" (${other.q}, ${other.r}) is unreachable from "${anchor.name}" (${anchor.q}, ${anchor.r})`
          );
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors
  };
}
