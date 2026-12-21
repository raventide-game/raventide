import { canonicalStringify } from "../hash.js";
import { normalizeZero } from "../hex/coords.js";
import { NORTH_SEA_RIM_MAP } from "./northSeaRim.js";
import { RIVERS_OF_THE_RUS_MAP } from "./riversOfTheRus.js";
import {
  MAP_SCHEMA_VERSION,
  type MapDefinition,
  type MapTile,
  type StartPosition
} from "./schema.js";
import { TWIN_FJORDS_MAP } from "./twinFjords.js";
import { validateMap } from "./validator.js";

const BUILTIN_MAPS: Readonly<Record<string, MapDefinition>> = {
  [TWIN_FJORDS_MAP.id]: TWIN_FJORDS_MAP,
  [NORTH_SEA_RIM_MAP.id]: NORTH_SEA_RIM_MAP,
  [RIVERS_OF_THE_RUS_MAP.id]: RIVERS_OF_THE_RUS_MAP
};

export function getBuiltinMap(id: string): MapDefinition | undefined {
  return Object.hasOwn(BUILTIN_MAPS, id) ? BUILTIN_MAPS[id] : undefined;
}

export function listBuiltinMaps(): readonly MapDefinition[] {
  return Object.values(BUILTIN_MAPS);
}

export function serializeMapJson(definition: MapDefinition): string {
  return canonicalStringify(definition);
}

export function parseMapJson(json: string): MapDefinition {
  const parsed: unknown = JSON.parse(json);
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("Map JSON must be a JSON object");
  }
  const validation = validateMap(parsed);
  if (!validation.valid) {
    throw new Error(`Invalid map JSON: ${validation.errors.join("; ")}`);
  }

  const validated = parsed as MapDefinition;

  const tiles: MapTile[] = validated.tiles.map((raw) => {
    const cleanTile: {
      q: number;
      r: number;
      terrain: MapTile["terrain"];
      elevation: MapTile["elevation"];
      riverEdges: number;
      isPass?: boolean;
      settlementName?: string;
      hasHarbor?: boolean;
    } = {
      q: normalizeZero(raw.q),
      r: normalizeZero(raw.r),
      terrain: raw.terrain,
      elevation: raw.elevation,
      riverEdges: normalizeZero(raw.riverEdges)
    };
    if (raw.isPass !== undefined) {
      cleanTile.isPass = raw.isPass;
    }
    if (raw.settlementName !== undefined) {
      cleanTile.settlementName = raw.settlementName;
    }
    if (raw.hasHarbor !== undefined) {
      cleanTile.hasHarbor = raw.hasHarbor;
    }
    return cleanTile;
  });

  const starts: StartPosition[] = validated.starts.map((s) => ({
    slot: normalizeZero(s.slot),
    q: normalizeZero(s.q),
    r: normalizeZero(s.r),
    name: s.name
  }));

  return {
    schemaVersion: MAP_SCHEMA_VERSION,
    id: validated.id,
    name: validated.name,
    description: validated.description,
    minPlayers: validated.minPlayers,
    maxPlayers: validated.maxPlayers,
    tiles,
    starts
  };
}
