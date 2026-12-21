import type { PrngState } from "../prng.js";

export const SEASONS = ["Spring", "Summer", "Autumn", "Winter"] as const;
export type Season = (typeof SEASONS)[number];

export type FactionId = string;

export interface FactionState {
  readonly id: FactionId;
  readonly name: string;
  readonly isHuman: boolean;
  readonly renown: number;
}

export interface GameState {
  readonly schemaVersion: 1;
  readonly seed: number;
  readonly mapId: string;
  readonly turn: number;
  readonly year: number;
  readonly seasonIndex: number;
  readonly season: Season;
  readonly prngState: PrngState;
  readonly factions: readonly FactionState[];
}

export interface NewGameConfig {
  readonly seed: number;
  readonly mapId: string;
  readonly startYear?: number;
  readonly factions: readonly {
    readonly id: FactionId;
    readonly name: string;
    readonly isHuman: boolean;
  }[];
}

export type GameCommand =
  | {
      readonly type: "NOOP";
      readonly factionId: FactionId;
    }
  | {
      readonly type: "RECORD_DEED";
      readonly factionId: FactionId;
      readonly renownDelta: number;
    };

export interface TurnBatch {
  readonly turn: number;
  readonly commands: readonly GameCommand[];
}

export interface TurnEvent {
  readonly turn: number;
  readonly kind: "SEASON_ADVANCED" | "DEED_RECORDED";
  readonly message: string;
}

export interface TurnResult {
  readonly state: GameState;
  readonly events: readonly TurnEvent[];
  readonly stateHash: string;
}

/** Swappable Rust/WASM simulation & crypto boundary. */
export interface ISimEngine {
  readonly abiVersion: number;
  samplePrng(seed: number | bigint, count: number): Uint32Array;
}

/** Swappable hot-path interface for hex pathfinding & 3-tier LoS (M1/M2). */
export interface IPathfinder {
  readonly backend: "ts" | "wasm";
}

/** Swappable hot-path interface for Bot AI turn planning (M7). */
export interface IBotPlanner {
  readonly backend: "ts" | "wasm";
}

/** Swappable hot-path interface for procedural map generation (M8). */
export interface IMapGenerator {
  readonly backend: "ts" | "wasm";
}
