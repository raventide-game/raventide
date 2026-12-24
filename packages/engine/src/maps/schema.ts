import type { TerrainType } from "../hex/terrain.js";

export const MAP_SCHEMA_VERSION = "raventide.map.v1" as const;

export type ElevationTier = 0 | 1 | 2 | 3;

export type Faith = "CHRISTIAN";

export interface MapTile {
  readonly q: number;
  readonly r: number;
  readonly terrain: TerrainType;
  readonly elevation: ElevationTier;
  /** 6-bit mask of hex edges carrying a river (bits 0..5 match HEX_DIRECTIONS). */
  readonly riverEdges: number;
  /** Only valid on MOUNTAINS tiles; marks a traversable mountain pass. */
  readonly isPass?: boolean;
  readonly settlementName?: string;
  /** Only valid on SETTLEMENT tiles adjacent to at least one COAST tile. */
  readonly hasHarbor?: boolean;
  /** Only valid on SETTLEMENT tiles; a non-player hold of this faith always becomes a village. */
  readonly faith?: Faith;
  /** Only valid on SETTLEMENT tiles. */
  readonly realm?: string;
  /** Derived by HexMap from the settlements; map data never supplies it. */
  readonly hasRoad?: boolean;
}

export interface StartPosition {
  readonly slot: number;
  readonly q: number;
  readonly r: number;
  readonly name: string;
}

export interface MapDefinition {
  readonly schemaVersion: typeof MAP_SCHEMA_VERSION;
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly minPlayers: number;
  readonly maxPlayers: number;
  readonly tiles: readonly MapTile[];
  readonly starts: readonly StartPosition[];
}

export interface MapValidationResult {
  readonly valid: boolean;
  readonly errors: readonly string[];
}
