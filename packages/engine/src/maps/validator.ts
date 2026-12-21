import {
  axialKey,
  hasRiverOnEdge,
  hexNeighbor,
  MAX_ABS_COORD,
  normalizeZero,
  oppositeDirection,
  type HexDirection
} from "../hex/coords.js";
import { TsPathfinder } from "../hex/pathfinder.js";
import {
  isLandPassable,
  isWaterTerrain,
  TERRAIN_SPECS,
  TERRAIN_TYPES,
  type TerrainType
} from "../hex/terrain.js";
import { HexMap } from "./grid.js";
import {
  MAP_SCHEMA_VERSION,
  type ElevationTier,
  type MapTile,
  type MapValidationResult,
  type StartPosition
} from "./schema.js";

const VALID_TERRAIN_SET = new Set<string>(TERRAIN_TYPES);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function validateMap(definition: unknown): MapValidationResult {
  const errors: string[] = [];

  if (!isPlainObject(definition)) {
    return { valid: false, errors: ["Map definition must be a plain object"] };
  }

  if (definition.schemaVersion !== MAP_SCHEMA_VERSION) {
    errors.push(`Unsupported schemaVersion: ${String(definition.schemaVersion)}`);
  }
  if (typeof definition.id !== "string" || definition.id.trim().length === 0) {
    errors.push("Map id must be a non-empty string");
  }
  if (typeof definition.name !== "string" || definition.name.trim().length === 0) {
    errors.push("Map name must be a non-empty string");
  }
  if (typeof definition.description !== "string") {
    errors.push("Map description must be a string");
  }

  const validMinPlayers =
    typeof definition.minPlayers === "number" &&
    Number.isSafeInteger(definition.minPlayers) &&
    definition.minPlayers >= 2;
  if (!validMinPlayers) {
    errors.push(`minPlayers must be an integer >= 2, got ${String(definition.minPlayers)}`);
  }

  const validMaxPlayers =
    typeof definition.maxPlayers === "number" &&
    Number.isSafeInteger(definition.maxPlayers) &&
    definition.maxPlayers >= 2 &&
    (!validMinPlayers || definition.maxPlayers >= (definition.minPlayers as number));
  if (!validMaxPlayers) {
    errors.push(`maxPlayers must be an integer >= minPlayers, got ${String(definition.maxPlayers)}`);
  }

  const tilesRaw = definition.tiles;
  const startsRaw = definition.starts;

  if (!Array.isArray(tilesRaw)) {
    errors.push("Map tiles must be an array");
  } else if (tilesRaw.length === 0) {
    errors.push("Map must contain at least one tile");
  }

  if (!Array.isArray(startsRaw)) {
    errors.push("Map starts must be an array");
  }

  if (!Array.isArray(tilesRaw) || tilesRaw.length === 0) {
    return { valid: false, errors };
  }

  const tileByKey = new Map<string, MapTile>();

  for (let i = 0; i < tilesRaw.length; i++) {
    const rawTile = tilesRaw[i];
    if (!isPlainObject(rawTile)) {
      errors.push(`Tile[${i}] must be a plain object`);
      continue;
    }

    const q = rawTile.q;
    const r = rawTile.r;
    if (
      typeof q !== "number" ||
      typeof r !== "number" ||
      !Number.isSafeInteger(q) ||
      !Number.isSafeInteger(r)
    ) {
      errors.push(`Tile[${i}] has non-integer coordinates (${String(q)}, ${String(r)})`);
      continue;
    }

    if (Math.abs(q) > MAX_ABS_COORD || Math.abs(r) > MAX_ABS_COORD) {
      errors.push(`Tile[${i}] coordinate (${q}, ${r}) exceeds MAX_ABS_COORD (${MAX_ABS_COORD})`);
      continue;
    }

    const normQ = normalizeZero(q);
    const normR = normalizeZero(r);
    const key = axialKey({ q: normQ, r: normR });
    if (tileByKey.has(key)) {
      errors.push(`Duplicate tile coordinate at (${normQ}, ${normR})`);
      continue;
    }

    if (typeof rawTile.terrain !== "string" || !VALID_TERRAIN_SET.has(rawTile.terrain)) {
      errors.push(`Invalid terrain "${String(rawTile.terrain)}" at (${normQ}, ${normR})`);
      continue;
    }
    const terrain = rawTile.terrain as TerrainType;
    const spec = TERRAIN_SPECS[terrain];

    const elevationValid =
      typeof rawTile.elevation === "number" &&
      Number.isSafeInteger(rawTile.elevation) &&
      spec.validElevations.includes(rawTile.elevation as ElevationTier);
    if (!elevationValid) {
      errors.push(
        `Invalid elevation ${String(rawTile.elevation)} for terrain ${terrain} at (${normQ}, ${normR}); expected ${spec.validElevations.join("/")}`
      );
    }

    const riverValid =
      typeof rawTile.riverEdges === "number" &&
      Number.isSafeInteger(rawTile.riverEdges) &&
      rawTile.riverEdges >= 0 &&
      rawTile.riverEdges <= 63;
    if (!riverValid) {
      errors.push(`Invalid riverEdges bitmask ${String(rawTile.riverEdges)} at (${normQ}, ${normR})`);
    } else if (isWaterTerrain(terrain) && (rawTile.riverEdges as number) !== 0) {
      errors.push(
        `Water terrain ${terrain} at (${normQ}, ${normR}) cannot have riverEdges (${rawTile.riverEdges})`
      );
    }

    if (rawTile.isPass !== undefined && typeof rawTile.isPass !== "boolean") {
      errors.push(`isPass must be a boolean at (${normQ}, ${normR})`);
    } else if (rawTile.isPass === true && terrain !== "MOUNTAINS") {
      errors.push(`isPass is only allowed on MOUNTAINS, found on ${terrain} at (${normQ}, ${normR})`);
    }

    if (rawTile.hasHarbor !== undefined && typeof rawTile.hasHarbor !== "boolean") {
      errors.push(`hasHarbor must be a boolean at (${normQ}, ${normR})`);
    } else if (rawTile.hasHarbor === true && terrain !== "SETTLEMENT") {
      errors.push(
        `hasHarbor is only allowed on SETTLEMENT, found on ${terrain} at (${normQ}, ${normR})`
      );
    }

    if (rawTile.settlementName !== undefined) {
      if (terrain !== "SETTLEMENT") {
        errors.push(
          `settlementName is only allowed on SETTLEMENT, found on ${terrain} at (${normQ}, ${normR})`
        );
      } else if (
        typeof rawTile.settlementName !== "string" ||
        rawTile.settlementName.trim().length === 0
      ) {
        errors.push(`settlementName must be a non-empty string at (${normQ}, ${normR})`);
      }
    }

    const sanitizedTile: {
      q: number;
      r: number;
      terrain: TerrainType;
      elevation: ElevationTier;
      riverEdges: number;
      isPass?: boolean;
      settlementName?: string;
      hasHarbor?: boolean;
    } = {
      q: normQ,
      r: normR,
      terrain,
      elevation: elevationValid
        ? (rawTile.elevation as ElevationTier)
        : spec.validElevations[0]!,
      riverEdges: riverValid ? normalizeZero(rawTile.riverEdges as number) : 0
    };
    if (rawTile.isPass === true) {
      sanitizedTile.isPass = true;
    }
    if (rawTile.hasHarbor === true) {
      sanitizedTile.hasHarbor = true;
    }
    if (typeof rawTile.settlementName === "string" && rawTile.settlementName.trim().length > 0) {
      sanitizedTile.settlementName = rawTile.settlementName;
    }
    tileByKey.set(key, sanitizedTile);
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

  if (!Array.isArray(startsRaw)) {
    return { valid: false, errors };
  }

  // Validate start positions.
  if (validMaxPlayers && startsRaw.length < (definition.maxPlayers as number)) {
    errors.push(
      `Map declares maxPlayers=${definition.maxPlayers} but only provides ${startsRaw.length} start positions`
    );
  }

  const seenSlots = new Set<number>();
  const seenStartKeys = new Set<string>();
  const validStarts: StartPosition[] = [];

  for (let i = 0; i < startsRaw.length; i++) {
    const s = startsRaw[i];
    if (!isPlainObject(s)) {
      errors.push(`Start[${i}] must be a plain object`);
      continue;
    }

    const slot = s.slot;
    const slotValid =
      typeof slot === "number" &&
      Number.isSafeInteger(slot) &&
      slot >= 0 &&
      slot < startsRaw.length;
    if (!slotValid) {
      errors.push(
        `Invalid start slot ${String(slot)}; slots must be contiguous integers in 0..${Math.max(0, startsRaw.length - 1)}`
      );
    } else if (seenSlots.has(slot)) {
      errors.push(`Duplicate start slot ${slot}`);
    } else {
      seenSlots.add(slot);
    }

    const nameValid = typeof s.name === "string" && s.name.trim().length > 0;
    if (!nameValid) {
      errors.push(`Start[${i}] name must be a non-empty string`);
    }

    const sq = s.q;
    const sr = s.r;
    if (
      typeof sq !== "number" ||
      typeof sr !== "number" ||
      !Number.isSafeInteger(sq) ||
      !Number.isSafeInteger(sr)
    ) {
      errors.push(`Start[${i}] has non-integer coordinates (${String(sq)}, ${String(sr)})`);
      continue;
    }

    if (Math.abs(sq) > MAX_ABS_COORD || Math.abs(sr) > MAX_ABS_COORD) {
      errors.push(`Start[${i}] coordinate (${sq}, ${sr}) exceeds MAX_ABS_COORD (${MAX_ABS_COORD})`);
      continue;
    }

    const normSq = normalizeZero(sq);
    const normSr = normalizeZero(sr);
    const key = axialKey({ q: normSq, r: normSr });
    if (seenStartKeys.has(key)) {
      errors.push(`Duplicate start coordinate at (${normSq}, ${normSr})`);
    }
    seenStartKeys.add(key);

    const startLabel = nameValid ? (s.name as string) : `Start[${i}]`;
    const tile = tileByKey.get(key);
    if (!tile) {
      errors.push(`Start "${startLabel}" at (${normSq}, ${normSr}) does not reference a valid tile`);
    } else if (!isLandPassable(tile)) {
      errors.push(
        `Start "${startLabel}" at (${normSq}, ${normSr}) is on impassable terrain ${tile.terrain}`
      );
    } else {
      validStarts.push({
        slot: slotValid ? normalizeZero(slot as number) : i,
        q: normSq,
        r: normSr,
        name: startLabel
      });
    }
  }

  for (let expectedSlot = 0; expectedSlot < startsRaw.length; expectedSlot++) {
    if (!seenSlots.has(expectedSlot)) {
      errors.push(
        `Missing start slot ${expectedSlot}; start slots must cover contiguous 0..${startsRaw.length - 1}`
      );
    }
  }

  // Validate reachability between all valid start positions using amphibious movement.
  if (tileByKey.size > 0 && validStarts.length >= 2) {
    let hexMap: HexMap | null = null;
    try {
      hexMap = HexMap.fromDefinition({
        schemaVersion: MAP_SCHEMA_VERSION,
        id: typeof definition.id === "string" ? definition.id : "validation",
        name: typeof definition.name === "string" ? definition.name : "validation",
        description: typeof definition.description === "string" ? definition.description : "",
        minPlayers: validMinPlayers ? (definition.minPlayers as number) : 2,
        maxPlayers: validMaxPlayers ? (definition.maxPlayers as number) : 2,
        tiles: [...tileByKey.values()],
        starts: validStarts
      });
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
    }

    if (hexMap) {
      const pathfinder = new TsPathfinder();
      const anchor = validStarts[0]!;
      for (let i = 1; i < validStarts.length; i++) {
        const other = validStarts[i]!;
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
