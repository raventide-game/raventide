import type { RenownSource } from "./renownLedger.js";
import type {
  BattleMap,
  LandBattleInput,
  LandBattleResult,
  NavalBattleInput,
  NavalBattleResult,
  ShipClass
} from "../combat/types.js";
import type { BattleMapSpec } from "../combat/boardMap.js";
import type { AxialCoord } from "../hex/coords.js";
import type { HexMap } from "../maps/grid.js";
import type { ProceduralMapConfig } from "../maps/proceduralGen.js";
import type { MapDefinition } from "../maps/schema.js";
import type { PrngState } from "../prng.js";
import type {
  CovertCooldownEntry,
  CovertMissionKind,
  CovertOpReport
} from "../systems/covert.js";
import type {
  BreakableTreatyKind,
  DiplomaticProposal,
  DiplomaticRelation,
  ProposalTreatyKind
} from "../systems/diplomacy.js";
import type {
  BuildingKind,
  FactionTreasury,
  Settlement
} from "../systems/economy.js";
import type {
  DilemmaHistoryEntry,
  PendingDilemma,
  ScheduledConsequence
} from "../systems/dilemmas.js";
import type { ScienceId, TraditionId } from "../systems/progression.js";
import type {
  ChosenFaithPath,
  FactionReligionState,
  NorseCultFocus
} from "../systems/religion.js";
import type { RationingPolicy, SiegeEquipmentKind, SiegeState } from "../systems/siege.js";
import type { Village } from "../systems/villages.js";
import type { VictoryConfig, VictoryResult, VictoryRules } from "../systems/victory.js";
import type { Voyage, VoyageDestination } from "../systems/voyages.js";
import type { LordArchetype, LordSkillId } from "../systems/lords.js";
import type {
  ExpeditionKind,
  RecruitableRegimentKind,
  Warband,
  WarbandStance
} from "../systems/warbands.js";
export type { IPathfinder } from "../hex/pathfinder.js";
export type { IVisibilityEngine } from "../hex/visibility.js";

export const SEASONS = ["Spring", "Summer", "Autumn", "Winter"] as const;
export type Season = (typeof SEASONS)[number];

export type FactionId = string;

export type UnlockedShipClass = "COASTAL" | ShipClass;

export const BOT_PERSONALITIES = [
  "BERSERKER_RAIDER",
  "CUNNING_OPPORTUNIST",
  "MERCHANT_JARL",
  "STEADFAST_BUILDER",
  "FAITH_ZEALOT"
] as const;
export type BotPersonality = (typeof BOT_PERSONALITIES)[number];

export interface FactionState {
  readonly id: FactionId;
  readonly name: string;
  readonly isHuman: boolean;
  readonly botPersonality: BotPersonality | null;
  readonly renown: number;
  readonly research: number;
  readonly treasury: FactionTreasury;
  readonly unlockedTraditions: readonly TraditionId[];
  readonly unlockedSciences: readonly ScienceId[];
  readonly unlockedGearTier: number;
  readonly unlockedShipClass: UnlockedShipClass;
  readonly religion: FactionReligionState;
  readonly pendingDilemmas: readonly PendingDilemma[];
  readonly dilemmaHistory: readonly DilemmaHistoryEntry[];
  readonly settlementsFounded: number;
  readonly lastFoundedTurn: number;
}

export interface GameState {
  readonly schemaVersion: 4;
  readonly seed: number;
  readonly mapId: string;
  readonly turn: number;
  readonly year: number;
  readonly monthIndex: number;
  readonly seasonIndex: number;
  readonly season: Season;
  readonly prngState: PrngState;
  readonly factions: readonly FactionState[];
  readonly settlements: readonly Settlement[];
  readonly villages: readonly Village[];
  readonly ruins: readonly AxialCoord[];
  readonly warbands: readonly Warband[];
  readonly voyages: readonly Voyage[];
  readonly sieges: readonly SiegeState[];
  readonly delayedConsequences: readonly ScheduledConsequence[];
  readonly diplomaticRelations: readonly DiplomaticRelation[];
  readonly diplomaticProposals: readonly DiplomaticProposal[];
  readonly covertCooldowns: readonly CovertCooldownEntry[];
  readonly covertLog: readonly CovertOpReport[];
  readonly ownedSettlements: Readonly<Record<FactionId, readonly AxialCoord[]>>;
  readonly exploredByFaction: Readonly<Record<FactionId, readonly number[]>>;
  readonly victoryRules: VictoryRules;
  readonly victory: VictoryResult | null;
  readonly fogOfWar?: boolean;
}

export interface NewGameConfig {
  readonly seed: number;
  readonly mapId: string;
  readonly startYear?: number;
  readonly victory?: VictoryConfig;
  readonly fogOfWar?: boolean;
  readonly factions: readonly {
    readonly id: FactionId;
    readonly name: string;
    readonly isHuman: boolean;
    readonly botPersonality?: BotPersonality;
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
    }
  | {
      readonly type: "MOVE_WARBAND";
      readonly factionId: FactionId;
      readonly warbandId: string;
      readonly path: readonly AxialCoord[];
    }
  | {
      readonly type: "START_CONSTRUCTION";
      readonly factionId: FactionId;
      readonly settlementId: string;
      readonly action: "UPGRADE_HALL" | "BUILD" | "UPGRADE_BUILDING";
      readonly buildingKind?: BuildingKind;
    }
  | {
      readonly type: "CANCEL_CONSTRUCTION";
      readonly factionId: FactionId;
      readonly settlementId: string;
      readonly buildingKind?: BuildingKind;
    }
  | {
      readonly type: "RECRUIT_REGIMENT";
      readonly factionId: FactionId;
      readonly warbandId: string;
      readonly settlementId: string;
      readonly regimentType: RecruitableRegimentKind;
      readonly count?: number;
    }
  | {
      readonly type: "CANCEL_RECRUITMENT";
      readonly factionId: FactionId;
      readonly warbandId: string;
      readonly orderId: string;
    }
  | {
      readonly type: "START_EXPEDITION";
      readonly factionId: FactionId;
      readonly warbandId: string;
      readonly kind: ExpeditionKind;
      readonly targetSettlementId?: string;
    }
  | {
      readonly type: "CANCEL_EXPEDITION";
      readonly factionId: FactionId;
      readonly warbandId: string;
    }
  | {
      readonly type: "START_SIEGE";
      readonly factionId: FactionId;
      readonly warbandId: string;
      readonly settlementId: string;
    }
  | {
      readonly type: "SET_SIEGE_RATIONS";
      readonly factionId: FactionId;
      readonly settlementId: string;
      readonly policy: RationingPolicy;
    }
  | {
      readonly type: "BUILD_SIEGE_EQUIPMENT";
      readonly factionId: FactionId;
      readonly siegeId: string;
      readonly equipment: SiegeEquipmentKind;
    }
  | {
      readonly type: "LIFT_SIEGE";
      readonly factionId: FactionId;
      readonly siegeId: string;
    }
  | {
      readonly type: "RESOLVE_SIEGE_ASSAULT";
      readonly factionId: FactionId;
      readonly siegeId: string;
      readonly result: LandBattleResult;
      readonly isSallyOut?: boolean;
    }
  | {
      readonly type: "APPLY_WARBAND_BATTLE";
      readonly factionId: FactionId;
      readonly attackerWarbandId: string;
      readonly defenderWarbandId: string;
      readonly result: LandBattleResult;
    }
  | {
      readonly type: "ATTACK_WARBAND";
      readonly factionId: FactionId;
      readonly attackerWarbandId: string;
      readonly defenderWarbandId: string;
    }
  | {
      readonly type: "UNLOCK_TRADITION";
      readonly factionId: FactionId;
      readonly nodeId: TraditionId;
    }
  | {
      readonly type: "UNLOCK_SCIENCE";
      readonly factionId: FactionId;
      readonly nodeId: ScienceId;
    }
  | {
      readonly type: "SPLIT_WARBAND";
      readonly factionId: FactionId;
      readonly warbandId: string;
      readonly regimentIds: readonly string[];
      readonly to: AxialCoord;
    }
  | {
      readonly type: "TRANSFER_REGIMENTS";
      readonly factionId: FactionId;
      readonly fromWarbandId: string;
      readonly toWarbandId: string;
      readonly regimentIds: readonly string[];
    }
  | {
      readonly type: "MERGE_WARBANDS";
      readonly factionId: FactionId;
      readonly fromWarbandId: string;
      readonly toWarbandId: string;
    }
  | {
      readonly type: "SET_WARBAND_DRILL";
      readonly factionId: FactionId;
      readonly warbandId: string;
      readonly enabled: boolean;
    }
  | {
      readonly type: "SET_WARBAND_STANCE";
      readonly factionId: FactionId;
      readonly warbandId: string;
      readonly stance: WarbandStance;
    }
  | {
      readonly type: "RECRUIT_LORD";
      readonly factionId: FactionId;
      readonly settlementId: string;
      readonly archetype: LordArchetype;
      readonly name?: string;
    }
  | {
      readonly type: "APPOINT_LORD";
      readonly factionId: FactionId;
      readonly warbandId: string;
      readonly settlementId: string;
      readonly archetype: LordArchetype;
      readonly name?: string;
    }
  | {
      readonly type: "UNLOCK_LORD_SKILL";
      readonly factionId: FactionId;
      readonly warbandId: string;
      readonly skillId: LordSkillId;
    }
  | {
      readonly type: "DISBAND_REGIMENT";
      readonly factionId: FactionId;
      readonly warbandId: string;
      readonly regimentId: string;
    }
  | {
      readonly type: "PILLAGE_SETTLEMENT";
      readonly factionId: FactionId;
      readonly warbandId: string;
      readonly settlementId: string;
    }
  | {
      readonly type: "RAID_VILLAGE" | "CAPTURE_VILLAGE" | "RAZE_VILLAGE";
      readonly factionId: FactionId;
      readonly warbandId: string;
      readonly villageId: string;
    }
  | {
      readonly type: "DEMAND_TRIBUTE";
      readonly factionId: FactionId;
      readonly warbandId: string;
      readonly villageId: string;
    }
  | {
      readonly type: "FOUND_SETTLEMENT";
      readonly factionId: FactionId;
      readonly warbandId: string;
      readonly settlementId: string;
    }
  | {
      readonly type: "SET_CULT_FOCUS";
      readonly factionId: FactionId;
      readonly cult: NorseCultFocus;
    }
  | {
      readonly type: "CHOOSE_FAITH_PATH";
      readonly factionId: FactionId;
      readonly faithPath: ChosenFaithPath;
    }
  | {
      readonly type: "RESOLVE_DILEMMA";
      readonly factionId: FactionId;
      readonly instanceId: string;
      readonly optionId: string;
    }
  | {
      readonly type: "PROPOSE_TREATY";
      readonly factionId: FactionId;
      readonly targetFactionId: FactionId;
      readonly treaty: ProposalTreatyKind;
    }
  | {
      readonly type: "RESPOND_TREATY";
      readonly factionId: FactionId;
      readonly proposalId: string;
      readonly accept: boolean;
    }
  | {
      readonly type: "DECLARE_WAR";
      readonly factionId: FactionId;
      readonly targetFactionId: FactionId;
    }
  | {
      readonly type: "BREAK_TREATY";
      readonly factionId: FactionId;
      readonly targetFactionId: FactionId;
      readonly treaty: BreakableTreatyKind;
    }
  | {
      readonly type: "START_VOYAGE";
      readonly factionId: FactionId;
      readonly warbandId: string;
      readonly destination: VoyageDestination;
    }
  | {
      readonly type: "SELL_THRALLS";
      readonly factionId: FactionId;
      readonly settlementId: string;
      readonly count: number;
    }
  | {
      readonly type: "FREE_THRALLS";
      readonly factionId: FactionId;
      readonly settlementId: string;
      readonly count: number;
    }
  | {
      readonly type: "HOLD_FEAST";
      readonly factionId: FactionId;
      readonly settlementId: string;
    }
  | {
      readonly type: "EXECUTE_COVERT_OP";
      readonly factionId: FactionId;
      readonly targetFactionId: FactionId;
      readonly targetSettlementId: string;
      readonly mission: CovertMissionKind;
      readonly thirdFactionId?: FactionId;
    };

export interface TurnBatch {
  readonly turn: number;
  readonly commands: readonly GameCommand[];
}

export interface TurnEvent {
  readonly turn: number;
  readonly kind:
    | "MONTH_ADVANCED"
    | "DEED_RECORDED"
    | "WARBAND_MOVED"
    | "WARBAND_MOVE_BLOCKED"
    | "CONSTRUCTION_STARTED"
    | "CONSTRUCTION_CANCELLED"
    | "CONSTRUCTION_COMPLETED"
    | "RECRUITMENT_STARTED"
    | "RECRUITMENT_CANCELLED"
    | "RECRUITMENT_COMPLETED"
    | "EXPEDITION_STARTED"
    | "EXPEDITION_CANCELLED"
    | "EXPEDITION_RESOLVED"
    | "EXPEDITION_DISCOVERY"
    | "THRALLS_SOLD"
    | "FEAST_HELD"
    | "VOYAGE_DEPARTED"
    | "VOYAGE_RETURNED"
    | "VOYAGE_LOST"
    | "FAMINE"
    | "WINTER_ATTRITION"
    | "SIEGE_STARTED"
    | "SIEGE_RATIONS_CHANGED"
    | "SIEGE_EQUIPMENT_BUILT"
    | "SIEGE_TICK"
    | "SIEGE_LIFTED"
    | "SIEGE_SURRENDER"
    | "SETTLEMENT_CAPTURED"
    | "VILLAGE_RAIDED"
    | "VILLAGE_CAPTURED"
    | "VILLAGE_RAZED"
    | "VILLAGE_TRIBUTARY"
    | "DILEMMA_CHAINED"
    | "WINTER_OMEN"
    | "BLIZZARD"
    | "SEA_ICE"
    | "HARD_FROST"
    | "SETTLEMENT_FOUNDED"
    | "BATTLE_RESOLVED"
    | "TRADITION_UNLOCKED"
    | "SCIENCE_UNLOCKED"
    | "WARBAND_DRILL_CHANGED"
    | "WARBAND_STANCE_CHANGED"
    | "LORD_RECRUITED"
    | "LORD_APPOINTED"
    | "LORD_LEVELED_UP"
    | "LORD_SKILL_UNLOCKED"
    | "REGIMENT_DISBANDED"
    | "WARBAND_SPLIT"
    | "REGIMENTS_TRANSFERRED"
    | "TRAINING_HALTED"
    | "XP_DECAY"
    | "SETTLEMENT_PILLAGED"
    | "CULT_FOCUS_CHANGED"
    | "CHRISTIAN_ARRIVAL"
    | "FAITH_PATH_CHOSEN"
    | "DILEMMA_TRIGGERED"
    | "DILEMMA_RESOLVED"
    | "DILEMMA_EXPIRED"
    | "DELAYED_CONSEQUENCE"
    | "THRALLS_EMANCIPATED"
    | "TREATY_PROPOSED"
    | "TREATY_ACCEPTED"
    | "TREATY_REJECTED"
    | "TREATY_BROKEN"
    | "WAR_DECLARED"
    | "PEACE_SIGNED"
    | "TRIBUTE_PAID"
    | "TREATY_TRIGGERED"
    | "COVERT_OP_SUCCEEDED"
    | "COVERT_OP_FAILED"
    | "COVERT_OP_DETECTED"
    | "VICTORY_ACHIEVED"
    | "RENOWN_GAINED"
    | "COALITION_FORMED"
    | "COALITION_DISSOLVED"
    | "COMMAND_SKIPPED";
  readonly message: string;
  readonly factionId?: FactionId;
  readonly amount?: number;
  readonly sources?: Readonly<Partial<Record<RenownSource, number>>>;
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
  encryptSave(
    headerBytes: Uint8Array,
    payloadBytes: Uint8Array,
    salt: Uint8Array,
    nonce: Uint8Array
  ): Uint8Array;
  decryptSave(saveBytes: Uint8Array): {
    readonly headerBytes: Uint8Array;
    readonly payloadBytes: Uint8Array;
  };
  generateBattleMap(spec: BattleMapSpec): BattleMap;
  simulateLandBattle(input: LandBattleInput): LandBattleResult;
  simulateNavalBattle(input: NavalBattleInput): NavalBattleResult;
}

/** Swappable hot-path interface for Bot AI turn planning (M7). */
export interface IBotPlanner {
  readonly backend: "ts" | "wasm";
  planFactionTurn(state: GameState, map: HexMap, factionId: FactionId): readonly GameCommand[];
  planAllBotsTurn(
    state: GameState,
    map: HexMap,
    preQueuedCommands?: readonly GameCommand[]
  ): readonly GameCommand[];
}

/** Swappable hot-path interface for procedural map generation (M8). */
export interface IMapGenerator {
  readonly backend: "ts" | "wasm";
  generate(config: ProceduralMapConfig): MapDefinition;
}
