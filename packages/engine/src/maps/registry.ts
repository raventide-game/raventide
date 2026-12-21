import { canonicalStringify } from "../hash.js";
import { MAP_SCHEMA_VERSION, type MapDefinition } from "./schema.js";
import { TWIN_FJORDS_MAP } from "./twinFjords.js";
import { validateMap } from "./validator.js";

const BUILTIN_MAPS: Readonly<Record<string, MapDefinition>> = {
  [TWIN_FJORDS_MAP.id]: TWIN_FJORDS_MAP
};

export function getBuiltinMap(id: string): MapDefinition | undefined {
  return BUILTIN_MAPS[id];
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
  const candidate = parsed as MapDefinition;
  if (candidate.schemaVersion !== MAP_SCHEMA_VERSION) {
    throw new Error(`Expected schemaVersion "${MAP_SCHEMA_VERSION}"`);
  }
  const validation = validateMap(candidate);
  if (!validation.valid) {
    throw new Error(`Invalid map JSON: ${validation.errors.join("; ")}`);
  }
  return candidate;
}
