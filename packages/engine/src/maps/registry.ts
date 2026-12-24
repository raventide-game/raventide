import { canonicalStringify } from "../hash.js";
import { compareAxial, normalizeZero } from "../hex/coords.js";
import { NORTH_SEA_RIM_MAP } from "./northSeaRim.js";
import { NORTHERN_EUROPE_MAP } from "./northernEurope.js";
import { RIVERS_OF_THE_RUS_MAP } from "./riversOfTheRus.js";
import {
  MAP_SCHEMA_VERSION,
  type MapDefinition,
  type MapTile,
  type StartPosition
} from "./schema.js";
import { TWIN_FJORDS_MAP } from "./twinFjords.js";
import { validateMap } from "./validator.js";

export const MAX_MAP_JSON_BYTES = 2 * 1024 * 1024;

const utf8Encoder = new TextEncoder();

const BUILTIN_MAPS: Readonly<Record<string, MapDefinition>> = {
  [TWIN_FJORDS_MAP.id]: TWIN_FJORDS_MAP,
  [NORTH_SEA_RIM_MAP.id]: NORTH_SEA_RIM_MAP,
  [RIVERS_OF_THE_RUS_MAP.id]: RIVERS_OF_THE_RUS_MAP,
  [NORTHERN_EUROPE_MAP.id]: NORTHERN_EUROPE_MAP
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
  if (typeof json !== "string") {
    throw new Error("Map JSON must be a string");
  }
  if (
    json.length > MAX_MAP_JSON_BYTES ||
    utf8Encoder.encode(json).byteLength > MAX_MAP_JSON_BYTES
  ) {
    throw new Error(`Map JSON exceeds MAX_MAP_JSON_BYTES (${MAX_MAP_JSON_BYTES} bytes)`);
  }

  const parsed: unknown = JSON.parse(json);
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("Map JSON must be a JSON object");
  }
  const validation = validateMap(parsed);
  if (!validation.valid) {
    throw new Error(`Invalid map JSON: ${validation.errors.join("; ")}`);
  }

  const validated = parsed as MapDefinition;

  const tiles: MapTile[] = validated.tiles
    .map((raw) => {
      const cleanTile: {
        q: number;
        r: number;
        terrain: MapTile["terrain"];
        elevation: MapTile["elevation"];
        riverEdges: number;
        isPass?: boolean;
        settlementName?: string;
        hasHarbor?: boolean;
        faith?: NonNullable<MapTile["faith"]>;
        realm?: string;
      } = {
        q: normalizeZero(raw.q),
        r: normalizeZero(raw.r),
        terrain: raw.terrain,
        elevation: raw.elevation,
        riverEdges: normalizeZero(raw.riverEdges)
      };
      if (raw.terrain === "MOUNTAINS" && raw.isPass === true) {
        cleanTile.isPass = true;
      }
      if (raw.terrain === "SETTLEMENT") {
        if (typeof raw.settlementName === "string") {
          const trimmedSettlement = raw.settlementName.trim();
          if (trimmedSettlement.length > 0) {
            cleanTile.settlementName = trimmedSettlement;
          }
        }
        if (raw.hasHarbor === true) {
          cleanTile.hasHarbor = true;
        }
        if (raw.faith !== undefined) cleanTile.faith = raw.faith;
        if (raw.realm !== undefined) cleanTile.realm = raw.realm.trim();
      }
      return Object.freeze(cleanTile);
    })
    .sort(compareAxial);

  const starts: StartPosition[] = validated.starts
    .map((s) =>
      Object.freeze({
        slot: normalizeZero(s.slot),
        q: normalizeZero(s.q),
        r: normalizeZero(s.r),
        name: s.name.trim()
      })
    )
    .sort((a, b) => a.slot - b.slot);

  return Object.freeze({
    schemaVersion: MAP_SCHEMA_VERSION,
    id: validated.id.trim(),
    name: validated.name.trim(),
    description: validated.description.trim(),
    minPlayers: validated.minPlayers,
    maxPlayers: validated.maxPlayers,
    tiles: Object.freeze(tiles),
    starts: Object.freeze(starts)
  });
}
