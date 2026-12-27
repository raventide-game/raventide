import {
  applyCommand,
  applyTurnBatch,
  axialEquals,
  computeStepCost,
  BUILDING_SPECS,
  buildSiegeAssaultInput,
  buildSiegeSallyOutInput,
  buildWarbandBattleInput,
  applyBotBattlePlan,
  canAfford,
  computeEffectivePillageCooldown,
  computeEffectiveSiegeEquipmentCost,
  computeFactionDecayGraceTurns,
  computeFactionExpeditionBonuses,
  computeFactionFieldDrillUpkeep,
  computeFactionResearchPerTurn,
  computeResourceDeltas,
  computeFactionSiegeRamBonus,
  computeFactionTrainingCap,
  computeFactionVisibility,
  computeFactionVisionBonus,
  computeSeasonalWarbandMaxMp,
  computeStateHash,
  computeWarbandObserver,
  countUnlockableSciencesInTree,
  countUnlockableTraditionsInTree,
  createInitialState,
  CULT_SPECS,
  decodeSaveFile,
  DILEMMA_BY_ID,
  dilemmaTurnsRemaining,
  encodeSaveFile,
  FAITH_PATH_SPECS,
  findSupplyingSettlementsForWarband,
  GATE_SABOTAGE_FORT_PENALTY_PCT,
  getBuiltinMap,
  getEffectiveSiegeEquipmentMaxCount,
  getScienceIdForShipClass,
  EXPEDITION_RANGE_BY_SHIP,
  SCIENCE_SPECS,
  getExpeditionRange,
  nextExpeditionShipClass,
  getFactionObservers,
  getWarbandMovementMode,
  getWarbandTrainingStatus,
  hasSiegeDefenders,
  hexDistance,
  HexMap,
  hexNeighbors,
  isHostileActionBlockedByTreaty,
  isLandPassable,
  isTileValidForMode,
  isWarbandStealthed,
  isWarbandVisibleToFaction,
  listRaidOptions,
  VOYAGE_DESTINATIONS,
  VOYAGE_DESTINATION_SPECS,
  computeVoyageDuration,
  computeVoyageLostPct,
  computeVoyageProvisions,
  type VoyageDestination,
  loadSimWasm,
  parseMapJson,
  MAX_COMMANDS_PER_REVEAL,
  MOVE_COST_SCALE,
  commandPhase,
  orderTurnCommands,
  REGIMENT_SPECS,
  getWarbandStance,
  WARBAND_STANCE_SPECS,
  SCIENCE_TREES,
  SEASON_MODIFIERS,
  serializeMapJson,
  sha256Hex,
  SIEGE_EQUIPMENT_SPECS,
  TERRAIN_SPECS,
  TRADITION_TREES,
  TsPathfinder,
  TWIN_FJORDS_MAP,
  VETERAN_MUSCLE_MEMORY_FLOOR_XP,
  VISIBILITY_FOG,
  VISIBILITY_VISIBLE,
  visibilityTierLabel,
  Xoshiro128StarStar,
  type AxialCoord,
  type HexDirection,
  type BotPersonality,
  type BreakableTreatyKind,
  type BuildingKind,
  type ChosenFaithPath,
  type CovertMissionKind,
  type DecodedSaveFile,
  type EncodeSaveOptions,
  type FactionId,
  type FactionVisibility,
  type GameCommand,
  type GameState,
  type LordArchetype,
  type LordSkillId,
  type WarbandStance,
  type ISimEngine,
  type RecruitableRegimentKind,
  type SavedMarchOrder,
  type SavedSightMemory,
  type LandBattleInput,
  type LandBattleResult,
  type MapDefinition,
  type MapTile,
  type MovementMode,
  type NewGameConfig,
  type NorseCultFocus,
  type PathResult,
  type ProposalTreatyKind,
  type RationingPolicy,
  type ReachableTile,
  type ScienceId,
  type SiegeEquipmentKind,
  type SiegeState,
  type TraditionId,
  type Warband,
  type WarbandTrainingStatus,
  formatCalendarLabel,
  monthInSeasonFor,
  recordCommand,
  seasonalShare,
  type Season,
  planUndo,
  type UndoLog,
  type TurnResult,
  type Village,
  type VillageInteraction,
  getCoalitionLeader,
  isSeaIced
} from "@raventide/engine";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ChangeEvent
} from "react";
import { musicPlayer } from "./audio/musicPlayer";
import { sfxPlayer } from "./audio/sfxPlayer";
import { createViewportStore, type ViewportStore } from "./ui/viewportStore";
import {
  mountWorldScene,
  type CameraViewState,
  type HexGridMode,
  type WorldSceneHandle,
  isModalDialogOpen,
  ownsActivationKeys
} from "./renderer/worldScene";
import { cycleHexGridMode } from "./renderer/terrainMath";
import {
  clearAutoSave,
  downloadSaveBytes,
  readAutoSave,
  readUploadedFileBytes,
  writeAutoSave,
  type AutoSaveMeta
} from "./storage/saveStorage";
import { BattleModal } from "./ui/BattleModal";
import { recallDeployment } from "./ui/deployMemory";
import { DilemmaModal } from "./ui/DilemmaModal";
import { MINIMAP_WARBANDS_EVENT, minimapWarbandMarkers } from "./renderer/minimap";
import { FirstTurnGuide, factionHasMarched, firstTurnStep } from "./ui/FirstTurnGuide";
import { DebugDetails } from "./ui/DebugDetails";
import { TurnReport } from "./ui/TurnReport";
import { CostList } from "./ui/CostList";
import { resetSettlementTab } from "./ui/SettlementTabs";
import { closeTurnReport, EMPTY_TURN_REPORT_LOG, recordTurnReport } from "./ui/turnReportHistory";
import { furthestStop, planMarchTurns, type MarchRoute } from "./ui/marchPlanning";
import { listMarchDestinations, marchTargetFor } from "./ui/marchDestinations";
import { applySeenCommand, queuedOrderBlock, viewerState, walkedCommand } from "./ui/orderQueue";
import {
  buildNextHint,
  buildProvisionLines,
  buildTurnReportLines,
  buildVoyageLines,
  formatTurnsLeft
} from "./ui/turnReportLines";
import { DiplomacyModal } from "./ui/DiplomacyModal";
import { MapEditorModal } from "./ui/MapEditorModal";
import { GameSetupScreen } from "./ui/GameSetupScreen";
import { HoldCard } from "./ui/HoldCard";
import { MainMenu } from "./ui/MainMenu";
import { MultiplayerModal } from "./ui/MultiplayerModal";
import { MusicSettingsPanel } from "./ui/MusicSettingsPanel";
import { excludesTribute, incomeProjectionState } from "./ui/TopBandIncome";
import { ProgressionModal } from "./ui/ProgressionModal";
import { ReligionModal } from "./ui/ReligionModal";
import { SettlementDrawer } from "./ui/SettlementDrawer";
import { ArmyBar } from "./ui/ArmyBar";
import { LordSkillTreeModal } from "./ui/LordSkillTreeModal";
import { FoundSettlementControl, VillageActions } from "./ui/VillageActions";
import { CoalitionBanner } from "./ui/CoalitionBanner";
import {
  buildVillageSummary,
  observeLand,
  restoreFogMemory,
  saveFogMemory,
  type FogMemory,
  type KnownSite
} from "./ui/villageView";
import { isSettlementNameplateVisible, rememberSeats } from "./renderer/territory";
import { Icon } from "./ui/icons";
import { TopBand } from "./ui/TopBand";
import { VictoryOverlay, type VictoryCampaignSummary } from "./ui/VictoryOverlay";
import { buildVictoryProgressRows } from "./ui/victoryProgress";
import { HoverCard } from "./ui/HoverCard";
import { FactionBadge } from "./ui/FactionBadge";
import { Tooltip } from "./ui/Tooltip";
import { WarbandSummary } from "./ui/UnitSummary";
import { PanelSection, SessionSection, useSessionFlag } from "./ui/WarbandPanelSection";
import { RegimentRow } from "./ui/WarbandPanelRegiment";
import { describeTargetPosition, TargetHighlight } from "./ui/WarbandPanelTarget";
import {
  buildSettlementSummary,
  buildWarbandSummary,
  formatCost,
  describeWarbandStatus
} from "./ui/summaries";
import { MultiplayerController, type MpControllerSnapshot } from "./net/mpController";
import { BotWorkerClient } from "./workers/botWorkerClient";
import {
  buildMatchConfig,
  defaultBotPersonality,
  HUMAN_FACTION_ID
} from "./setup/gameSetup";

const EMPTY_MP_SNAPSHOT: MpControllerSnapshot = {
  mode: "idle",
  roomId: "",
  localPeerId: "",
  localPlayerName: "",
  transportStatus: "disconnected",
  lobbyPeers: [],
  coordinatorPeerId: null,
  isLocalCoordinator: false,
  session: null,
  localCommittedThisTurn: false,
  queuedCommandCount: 0,
  statusMessage: "",
  errorMessage: "",
  lastTurnResolved: null
};

const CHRISTIAN_ARRIVAL_OPTION_BY_FAITH: Readonly<Record<ChosenFaithPath, string>> = {
  CHRISTIAN: "CONVERT",
  RESIST_NORSE: "RESIST",
  SYNCRETIC: "SYNCRETIC"
};

const CAMERA_CONTROLS_KEY = "raventide.cameraControls.visible";

function SplitArrow({
  cameraStore,
  arrow
}: {
  readonly cameraStore: ViewportStore<CameraViewState>;
  readonly arrow: string;
}) {
  const cam = useSyncExternalStore(cameraStore.subscribe, cameraStore.get, cameraStore.get);
  return (
    <span className="hud-split-arrow" style={{ transform: `rotate(${cam.yaw}rad)` }}>
      {arrow}
    </span>
  );
}

function CameraReadout({ cameraStore }: { readonly cameraStore: ViewportStore<CameraViewState> }) {
  const cam = useSyncExternalStore(cameraStore.subscribe, cameraStore.get, cameraStore.get);
  return (
    <div className="camera-readout" data-testid="camera-state">
      Cam ({cam.targetX.toFixed(1)}, {cam.targetZ.toFixed(1)}) · Zoom {cam.distance.toFixed(1)} · Yaw{" "}
      {cam.yaw.toFixed(2)}
    </div>
  );
}

function HoverHexLine({
  hoverStore,
  fogEnabled,
  hexMap,
  visibilityTiers
}: {
  readonly hoverStore: ViewportStore<MapTile | null>;
  readonly fogEnabled: boolean;
  readonly hexMap: HexMap;
  readonly visibilityTiers: Uint8Array;
}) {
  const hoveredTile = useSyncExternalStore(hoverStore.subscribe, hoverStore.get, hoverStore.get);
  if (!hoveredTile) return null;
  const idx = hexMap.getTileIndex(hoveredTile.q, hoveredTile.r);
  const unexplored = fogEnabled && (idx === -1 || (visibilityTiers[idx] ?? 0) === 0);
  return (
    <div className="hud-hover-line" data-testid="hover-hex">
      Hover: ({hoveredTile.q}, {hoveredTile.r}) ·{" "}
      {unexplored
        ? "Unexplored"
        : `${hoveredTile.settlementName ?? TERRAIN_SPECS[hoveredTile.terrain].label}${hoveredTile.hasRoad ? " · Road" : ""}`}
    </div>
  );
}

function ConnectedHoverCard({
  hoverStore,
  hexMap,
  playerVisibility,
  fogEnabled,
  gameState,
  activeFactionId,
  knownSites
}: {
  readonly hoverStore: ViewportStore<MapTile | null>;
  readonly hexMap: HexMap;
  readonly playerVisibility: FactionVisibility;
  readonly fogEnabled: boolean;
  readonly gameState: GameState;
  readonly activeFactionId: FactionId;
  readonly knownSites: readonly KnownSite[];
}) {
  const hoveredTile = useSyncExternalStore(hoverStore.subscribe, hoverStore.get, hoverStore.get);
  const data = useMemo(() => {
    if (!hoveredTile) return null;
    const tileIdx = hexMap.getTileIndex(hoveredTile.q, hoveredTile.r);
    const tileVisible =
      !fogEnabled || (tileIdx !== -1 && playerVisibility.tiers[tileIdx] === VISIBILITY_VISIBLE);
    const sameHex = (c: AxialCoord): boolean => c.q === hoveredTile.q && c.r === hoveredTile.r;
    const ownerName = (factionId: FactionId): string =>
      gameState.factions.find((f) => f.id === factionId)?.name ?? factionId;
    const settlement = gameState.settlements.find((s) => sameHex(s.coord));
    const settlementOwner = settlement
      ? gameState.factions.find((f) => f.id === settlement.factionId)
      : undefined;
    const settlementStats = settlement
      ? buildSettlementSummary(settlement, {
          owner: ownerName(settlement.factionId),
          viewerFactionId: activeFactionId,
          visible: tileVisible,
          faction: settlementOwner,
          religiousUnrestTurns: settlementOwner?.religion.religiousUnrestTurns ?? 0
        })
      : null;
    const warbands = gameState.warbands.flatMap((wb) => {
      if (!sameHex(wb.coord)) return [];
      const wbOwner = gameState.factions.find((f) => f.id === wb.factionId);
      const stats = buildWarbandSummary(wb, {
        owner: ownerName(wb.factionId),
        viewerFactionId: activeFactionId,
        visible:
          !fogEnabled || isWarbandVisibleToFaction(hexMap, wb, activeFactionId, playerVisibility),
        faction: wbOwner,
        stealthed: isWarbandStealthed(hexMap, wb),
        season: gameState.season
      });
      return stats ? [stats] : [];
    });
    const site = knownSites.find((s) => sameHex(s.coord));
    return {
      settlement: settlementStats,
      warbands,
      village: site?.village ? buildVillageSummary(site.village, gameState.turn) : null,
      ruin: site !== undefined && site.village === null
    };
  }, [hoveredTile, hexMap, playerVisibility, fogEnabled, gameState, activeFactionId, knownSites]);

  if (!data) return null;
  return (
    <HoverCard
      settlement={data.settlement}
      warbands={data.warbands}
      village={data.village}
      ruin={data.ruin}
    />
  );
}

function readCameraControlsVisible(): boolean {
  try {
    return localStorage.getItem(CAMERA_CONTROLS_KEY) === "1";
  } catch {
    return false;
  }
}

const INITIAL_CONFIG = {
  seed: 79301,
  mapId: "twin-fjords",
  factions: [
    { id: HUMAN_FACTION_ID, name: "Clan Bjorn", isHuman: true },
    {
      id: "clan-astrid",
      name: "Clan Astrid",
      isHuman: false,
      botPersonality: "MERCHANT_JARL" as const
    }
  ]
} as const;

const MOVEMENT_MODES: ReadonlyArray<{ readonly id: MovementMode; readonly label: string }> = [
  { id: "land", label: "Land" },
  { id: "naval_shallow", label: "Fjord Ship" },
  { id: "naval_ocean", label: "Ocean Ship" },
  { id: "amphibious", label: "Amphibious" }
];

function formatMovementModeLabel(mode: MovementMode): string {
  switch (mode) {
    case "land":
      return "Land";
    case "naval_shallow":
      return "Fjord Ship";
    case "naval_ocean":
      return "Ocean Ship";
    case "amphibious":
      return "Amphibious";
    case "amphibious_ocean":
      return "Ocean Amphibious";
  }
}

function formatMoveCost(cost: number | null): string {
  if (cost === null) return "Impassable";
  return `${(cost / MOVE_COST_SCALE).toFixed(1)} MP`;
}

function formatVisibility(effect: string): string {
  switch (effect) {
    case "blocks_los_and_hides":
      return "Blocks line of sight · Hides units";
    case "vision_plus_1":
      return "+1 Vision Range";
    case "blocks_los":
      return "Blocks line of sight";
    case "clear_watchtower":
      return "Clear + Watchtower";
    case "clear":
      return "Clear";
    default:
      return "Normal";
  }
}

function countRiverEdges(mask: number): number {
  let count = 0;
  for (let d = 0; d < 6; d++) {
    if ((mask & (1 << d)) !== 0) count += 1;
  }
  return count;
}

declare global {
  interface Window {
    __RAVENTIDE_DEBUG__?: {
      getTileScreenPosition: (coord: AxialCoord) => { x: number; y: number } | null;
      getRenderStats: () => { initMs: number; drawCalls: number; triangles: number };
      getWarbandRenderState: (id: string) => { coord: AxialCoord; animating: boolean } | null;
      getRoadSegmentCount: () => number;
      getKeyboardCursor: () => AxialCoord | null;
      getTargetHighlight: () => AxialCoord | null;
      getVillages: () => readonly { id: string; name: string; coord: AxialCoord }[];
      grantFoundingResources?: (factionId: string) => void;
    };
  }
}

const SPLIT_DIRECTIONS = [
  { name: "east", arrow: "→" },
  { name: "south-east", arrow: "↘" },
  { name: "south-west", arrow: "↙" },
  { name: "west", arrow: "←" },
  { name: "north-west", arrow: "↖" },
  { name: "north-east", arrow: "↗" }
] as const;

function warbandReorganiseBlock(state: GameState, warband: Warband): string | undefined {
  if (warband.embarked) return "Embarked warbands cannot reorganise";
  if (warband.expedition) return "Warbands on expedition cannot reorganise";
  if (warband.fieldDrill) return "Warbands in Field Drill cannot reorganise";
  if (state.sieges.some((sg) => sg.besiegerWarbandId === warband.id)) {
    return "Besieging warbands cannot reorganise";
  }
  return undefined;
}

function undoLabel(command: GameCommand): string {
  if (command.type === "START_CONSTRUCTION" && command.buildingKind !== undefined) {
    return `start ${BUILDING_SPECS[command.buildingKind].tiers[0]!.label}`;
  }
  return command.type.toLowerCase().replace(/_/g, " ");
}

const SEA_ICE_REASON = "Sea ice this month: no voyages or expeditions";

export function App() {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<WorldSceneHandle | null>(null);
  const villagesRef = useRef<readonly Village[]>([]);
  const pendingTurnEventsRef = useRef<TurnResult["events"]>([]);
  const simRef = useRef<ISimEngine | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const autoSaveChainRef = useRef<Promise<void>>(Promise.resolve());
  const autoSaveSeqRef = useRef<number>(0);
  const botWorkerRef = useRef<BotWorkerClient | null>(null);
  const mpControllerRef = useRef<MultiplayerController | null>(null);
  const lastMpSyncKeyRef = useRef<string>("");
  const wasInMpMatchRef = useRef<boolean>(false);
  const isMpMatchRef = useRef<boolean>(false);
  const pendingFocusCoordRef = useRef<AxialCoord | null>(null);
  const mpQueuedCommandsRef = useRef<readonly GameCommand[]>([]);
  const stateGenRef = useRef<number>(0);
  const advancingTurnRef = useRef<boolean>(false);

  const [mpSnapshot, setMpSnapshot] = useState<MpControllerSnapshot>(EMPTY_MP_SNAPSHOT);
  const [multiplayerModalOpen, setMultiplayerModalOpen] = useState<boolean>(false);
  const multiplayerOpenedFromMenuRef = useRef<boolean>(false);
  const [mpQueuedCommands, setMpQueuedCommands] = useState<readonly GameCommand[]>([]);

  const isMpMatch = mpSnapshot.mode === "in_match" && mpSnapshot.session !== null;
  isMpMatchRef.current = isMpMatch;
  const activeFactionId: FactionId = isMpMatch
    ? mpSnapshot.session!.localFactionId
    : HUMAN_FACTION_ID;
  const localMpSlot = isMpMatch
    ? (mpSnapshot.session!.slots.find((s) => s.factionId === activeFactionId) ?? null)
    : null;
  const localIsConnectedHuman =
    localMpSlot !== null &&
    localMpSlot.controller === "HUMAN" &&
    localMpSlot.connectionState === "CONNECTED" &&
    localMpSlot.peerId === mpSnapshot.session!.localPeerId;

  const setMpQueuedCommandsSynced = useCallback((next: readonly GameCommand[]) => {
    mpQueuedCommandsRef.current = next;
    setMpQueuedCommands(next);
  }, []);

  const [activeMapDef, setActiveMapDef] = useState<MapDefinition>(() => TWIN_FJORDS_MAP);
  const [matchNonce, setMatchNonce] = useState<number>(0);
  const activeMapJson = useMemo(() => serializeMapJson(activeMapDef), [activeMapDef]);
  const activeMapFingerprint = useMemo(() => sha256Hex(activeMapJson), [activeMapJson]);
  const hexMap = useMemo(() => HexMap.fromDefinition(activeMapDef), [activeMapDef]);
  const pathfinder = useMemo(() => new TsPathfinder(), []);
  const initialState = useMemo(() => createInitialState(INITIAL_CONFIG, HexMap.fromDefinition(TWIN_FJORDS_MAP)), []);
  const [screen, setScreen] = useState<"menu" | "setup" | "game">("menu");
  const [menuOverGame, setMenuOverGame] = useState(false);
  const resumeGameFromMenu = useCallback(() => setScreen("game"), []);
  const [setupSession, setSetupSession] = useState<number>(0);
  const [mapEditorModalOpen, setMapEditorModalOpen] = useState<boolean>(false);
  const [bandPanel, setBandPanel] = useState<"army" | "holds" | null>(null);
  const [editorInitialMap, setEditorInitialMap] = useState<MapDefinition>(() => TWIN_FJORDS_MAP);
  const [advancingTurn, setAdvancingTurn] = useState<boolean>(false);
  const [openSettlementId, setOpenSettlementId] = useState<string | null>(null);
  const [progressionModalOpen, setProgressionModalOpen] = useState<boolean>(false);
  const [progressionStatus, setProgressionStatus] = useState<{
    kind: "ok" | "err" | "";
    message: string;
  }>({ kind: "", message: "" });
  const [religionModalOpen, setReligionModalOpen] = useState<boolean>(false);
  const [religionStatus, setReligionStatus] = useState<{
    kind: "ok" | "err" | "";
    message: string;
  }>({ kind: "", message: "" });
  const [dilemmaModalOpen, setDilemmaModalOpen] = useState<boolean>(false);
  const [turnReportLog, setTurnReportLog] = useState(EMPTY_TURN_REPORT_LOG);
  const [dilemmaStatus, setDilemmaStatus] = useState<{
    kind: "ok" | "err" | "";
    message: string;
  }>({ kind: "", message: "" });
  const [diplomacyModalOpen, setDiplomacyModalOpen] = useState<boolean>(false);
  const [diplomacyStatus, setDiplomacyStatus] = useState<{
    kind: "ok" | "err" | "";
    message: string;
  }>({ kind: "", message: "" });
  const [battleModalOpen, setBattleModalOpen] = useState<boolean>(false);
  const [battleModalLocked, setBattleModalLocked] = useState<boolean>(false);
  const [battleModalLandInput, setBattleModalLandInput] = useState<LandBattleInput | null>(null);
  const [battleModalSiegeMeta, setBattleModalSiegeMeta] = useState<
    | { readonly label: string; readonly siegeId: string; readonly isSallyOut: boolean; readonly river: boolean }
    | { readonly label: string; readonly attackerWarbandId: string; readonly defenderWarbandId: string }
    | null
  >(null);
  const [battleModalTab, setBattleModalTab] = useState<"land" | "naval">("land");
  const [siegeFeedback, setSiegeFeedback] = useState<{ kind: "ok" | "err" | ""; message: string }>({
    kind: "",
    message: ""
  });
  const [expeditionTargetId, setExpeditionTargetId] = useState<string>("");
  const [reorganiseSelection, setReorganiseSelection] = useState<{
    warbandId: string;
    regimentIds: readonly string[];
  } | null>(null);
  const [voyageDestination, setVoyageDestination] = useState<VoyageDestination | "">("");
  const [expeditionFeedback, setExpeditionFeedback] = useState<{
    kind: "ok" | "err" | "";
    message: string;
  }>({ kind: "", message: "" });
  const [constructionMessage, setConstructionMessage] = useState<{
    kind: "ok" | "err" | "";
    message: string;
  }>({ kind: "", message: "" });
  const [saveStatus, setSaveStatus] = useState<{ kind: "ok" | "err" | ""; message: string }>({
    kind: "",
    message: ""
  });
  const [autoSaveMeta, setAutoSaveMeta] = useState<AutoSaveMeta | null>(null);

  const [gameState, setGameState] = useState<GameState>(initialState);
  const turnKey = `${matchNonce}:${gameState.seed}:${gameState.mapId}:${gameState.turn}`;
  const [turnStart, setTurnStart] = useState({ key: turnKey, state: gameState });
  if (turnStart.key !== turnKey) setTurnStart({ key: turnKey, state: gameState });
  const [dismissedVictoryKey, setDismissedVictoryKey] = useState<string | null>(null);
  const victoryKey = gameState.victory
    ? `${gameState.victory.path}:${gameState.victory.factionId}:${gameState.victory.turn}`
    : null;
  const pendingVictory =
    gameState.victory !== null && victoryKey !== dismissedVictoryKey ? gameState.victory : null;
  const dismissVictory = useCallback(() => setDismissedVictoryKey(victoryKey), [victoryKey]);
  const [undoLog, setUndoLog] = useState<UndoLog | null>(null);
  const applyLocalCommand = (command: GameCommand): TurnResult => {
    const res = applyCommand(gameState, command, hexMap, true);
    setUndoLog((prev) => recordCommand(prev, gameState, walkedCommand(command, res), res.state));
    return res;
  };
  const [wasmStatus, setWasmStatus] = useState<"loading" | "ready" | "error">("loading");
  const [wasmDetails, setWasmDetails] = useState<string>("Initializing sim-wasm...");
  const [webglStatus, setWebglStatus] = useState<"loading" | "ready" | "error">("loading");
  const [webglDetails, setWebglDetails] = useState<string>("");

  const [selectedTile, setSelectedTile] = useState<MapTile | null>(null);
  const [selectedWarbandId, setSelectedWarbandId] = useState<string | null>(null);
  const [armyRecruitOpen, setArmyRecruitOpen] = useState<boolean>(false);
  const [lordSkillModalWarbandId, setLordSkillModalWarbandId] = useState<string | null>(null);
  const [armyMessage, setArmyMessage] = useState<{ kind: "ok" | "err"; message: string }>({
    kind: "ok",
    message: ""
  });
  const [foundSourceId, setFoundSourceId] = useState<string | null>(null);
  const [cursorTile, setCursorTile] = useState<MapTile | null>(null);
  const [targetTile, setTargetTile] = useState<MapTile | null>(null);
  const [marchOrders, setMarchOrders] = useState<Readonly<Record<string, SavedMarchOrder>>>({});
  const marchOrdersRef = useRef<Readonly<Record<string, SavedMarchOrder>>>({});
  marchOrdersRef.current = marchOrders;
  const setWarbandMarchOrder = useCallback(
    (warbandId: string, nextOrder: SavedMarchOrder | null) => {
      setMarchOrders((prev) => {
        if (nextOrder === null) {
          if (!(warbandId in prev)) return prev;
          const copy = { ...prev };
          delete copy[warbandId];
          return copy;
        }
        return { ...prev, [warbandId]: nextOrder };
      });
    },
    []
  );
  const clearAllMarchOrders = useCallback(() => {
    setMarchOrders({});
  }, []);
  const marchOrder: SavedMarchOrder | null = useMemo(() => {
    if (selectedWarbandId && marchOrders[selectedWarbandId]) {
      return marchOrders[selectedWarbandId]!;
    }
    const entries = Object.values(marchOrders);
    return entries[0] ?? null;
  }, [marchOrders, selectedWarbandId]);
  const landMemoryRef = useRef<(FogMemory & { matchNonce: number; hexMap: HexMap }) | null>(null);
  const loadedFogRef = useRef<{ villages: readonly Village[]; memory: readonly SavedSightMemory[] } | null>(null);
  const encodeSpSave = (sim: ISimEngine, state: GameState): Uint8Array => {
    const order =
      Object.values(marchOrdersRef.current).find((o) =>
        state.warbands.some((w) => w.id === o.warbandId)
      ) ?? null;
    const options: EncodeSaveOptions = {
      mode: "sp",
      ...(order ? { marchOrder: order } : {})
    };
    const fog = landMemoryRef.current;
    try {
      return encodeSaveFile(sim, state, fog ? { ...options, sightMemory: saveFogMemory(fog) } : options);
    } catch (err) {
      console.warn("Saving without fog memory:", err);
      return encodeSaveFile(sim, state, options);
    }
  };
  const hoverStore = useMemo(() => createViewportStore<MapTile | null>(null), []);
  const cameraStore = useMemo(
    () =>
      createViewportStore<CameraViewState>({
        targetX: 0,
        targetZ: 0,
        distance: 28,
        yaw: 0
      }),
    []
  );
  const [movementMode, setMovementMode] = useState<MovementMode>("land");
  const [hexGridMode, setHexGridMode] = useState<HexGridMode>("subtle");
  const fogEnabled = gameState.fogOfWar !== false;
  const [moveFeedback, setMoveFeedback] = useState<string>("");
  const [showCameraControls, setShowCameraControls] = useState<boolean>(readCameraControlsVisible);
  const toggleCameraControls = () => {
    const next = !showCameraControls;
    setShowCameraControls(next);
    try {
      localStorage.setItem(CAMERA_CONTROLS_KEY, next ? "1" : "0");
    } catch {
      return;
    }
  };

  const stateHash = useMemo(() => computeStateHash(gameState), [gameState]);

  // Live 3-Tier Fog of War visibility for the active player faction
  const playerVisibility = useMemo(() => {
    const observers = getFactionObservers(gameState, hexMap, activeFactionId);
    const prevExplored = Object.hasOwn(gameState.exploredByFaction, activeFactionId)
      ? gameState.exploredByFaction[activeFactionId]!
      : [];
    return computeFactionVisibility(hexMap, prevExplored, observers);
  }, [gameState, hexMap, activeFactionId]);

  const fowSummary = useMemo(() => {
    let visible = 0;
    let fog = 0;
    let unexplored = 0;
    for (let i = 0; i < playerVisibility.tiers.length; i++) {
      const t = playerVisibility.tiers[i]!;
      if (t === VISIBILITY_VISIBLE) visible += 1;
      else if (t === VISIBILITY_FOG) fog += 1;
      else unexplored += 1;
    }
    return { visible, fog, unexplored };
  }, [playerVisibility]);

  const friendlyWarbands = useMemo(
    () => gameState.warbands.filter((w) => w.factionId === activeFactionId),
    [gameState.warbands, activeFactionId]
  );

  const selectedWarband: Warband | null = useMemo(() => {
    if (!selectedWarbandId) return null;
    return gameState.warbands.find((w) => w.id === selectedWarbandId) ?? null;
  }, [gameState.warbands, selectedWarbandId]);

  const warbandOnSelectedTile: Warband | null = useMemo(() => {
    if (!selectedTile) return null;
    const wb = gameState.warbands.find((w) => axialEquals(w.coord, selectedTile));
    if (!wb) return null;
    if (
      fogEnabled &&
      !isWarbandVisibleToFaction(hexMap, wb, activeFactionId, playerVisibility)
    ) {
      return null;
    }
    return wb;
  }, [gameState.warbands, selectedTile, fogEnabled, hexMap, playerVisibility, activeFactionId]);

  const activeWarband =
    selectedWarband ?? (warbandOnSelectedTile?.factionId === activeFactionId ? warbandOnSelectedTile : null);

  const keyboardCursorCoord =
    activeWarband && activeWarband.factionId === activeFactionId ? activeWarband.coord : null;
  const keyboardCursorCoordRef = useRef<AxialCoord | null>(null);
  keyboardCursorCoordRef.current = keyboardCursorCoord;
  useEffect(() => {
    sceneRef.current?.setKeyboardCursor(keyboardCursorCoord);
  }, [activeWarband?.id, activeWarband?.coord.q, activeWarband?.coord.r, activeFactionId]);

  const hostileSettlements = useMemo(
    () => gameState.settlements.filter((s) => s.factionId !== activeFactionId),
    [gameState.settlements, activeFactionId]
  );

  const knownSites = useMemo(() => {
    let store = landMemoryRef.current;
    if (store?.matchNonce !== matchNonce || store.hexMap !== hexMap) {
      store = { matchNonce, hexMap, byFaction: new Map(), holdsByFaction: new Map() };
      const loaded = loadedFogRef.current;
      if (loaded?.villages === gameState.villages) {
        restoreFogMemory(store, hexMap, loaded.memory);
      }
      landMemoryRef.current = store;
    }
    let memory = store.byFaction.get(activeFactionId);
    if (!memory) {
      memory = new Map();
      store.byFaction.set(activeFactionId, memory);
    }
    return observeLand(
      memory,
      hexMap,
      gameState.villages,
      gameState.ruins,
      activeFactionId,
      fogEnabled ? playerVisibility.tiers : null
    );
  }, [matchNonce, hexMap, activeFactionId, gameState.villages, gameState.ruins, playerVisibility, fogEnabled]);
  const knownVillages = useMemo(() => knownSites.flatMap((site) => (site.village ? [site.village] : [])), [knownSites]);
  const knownHostileHolds = useMemo(() => {
    const store = landMemoryRef.current!;
    let memory = store.holdsByFaction.get(activeFactionId);
    if (!memory) {
      memory = new Map();
      store.holdsByFaction.set(activeFactionId, memory);
    }
    return rememberSeats(memory, hexMap, hostileSettlements, activeFactionId, fogEnabled ? playerVisibility.tiers : null);
  }, [knownSites, hexMap, hostileSettlements, activeFactionId, playerVisibility, fogEnabled]);

  const hostileSettlementTileIndices: ReadonlySet<number> = useMemo(() => {
    const indices = new Set<number>();
    for (const s of knownHostileHolds) {
      const idx = hexMap.getTileIndex(s.coord.q, s.coord.r);
      if (idx !== -1) {
        indices.add(idx);
      }
    }
    return indices;
  }, [knownHostileHolds, hexMap]);

  const seenState = useMemo(
    () =>
      fogEnabled
        ? viewerState(gameState, hexMap, activeFactionId, playerVisibility)
        : gameState,
    [fogEnabled, gameState, hexMap, playerVisibility, activeFactionId]
  );
  const visibleWarbands = seenState.warbands;

  const reachableTiles: readonly ReachableTile[] = useMemo(() => {
    if (
      !activeWarband ||
      activeWarband.factionId !== activeFactionId ||
      activeWarband.fieldDrill ||
      activeWarband.remainingMp <= 0
    ) {
      return [];
    }
    const raw = pathfinder.findReachable(
      hexMap,
      activeWarband.coord,
      activeWarband.remainingMp,
      getWarbandMovementMode(activeWarband),
      hostileSettlementTileIndices
    );
    return raw.filter(
      (entry) =>
        !visibleWarbands.some(
          (other) => other.id !== activeWarband.id && axialEquals(other.coord, entry.coord)
        ) && !knownHostileHolds.some((s) => axialEquals(s.coord, entry.coord))
    );
  }, [
    activeWarband,
    activeFactionId,
    visibleWarbands,
    knownHostileHolds,
    hostileSettlementTileIndices,
    hexMap,
    pathfinder
  ]);

  const effectivePathMode: MovementMode = useMemo(() => {
    if (selectedTile && selectedWarband && axialEquals(selectedWarband.coord, selectedTile)) {
      return getWarbandMovementMode(selectedWarband);
    }
    return movementMode;
  }, [selectedTile, selectedWarband, movementMode]);

  const pathResult: PathResult | null = useMemo(() => {
    if (!selectedTile || !targetTile) {
      return null;
    }
    const isWarbandRoute =
      selectedWarband !== null && axialEquals(selectedWarband.coord, selectedTile);
    return pathfinder.findPath(
      hexMap,
      selectedTile,
      targetTile,
      effectivePathMode,
      isWarbandRoute ? hostileSettlementTileIndices : undefined
    );
  }, [hexMap, pathfinder, selectedTile, targetTile, effectivePathMode, selectedWarband, hostileSettlementTileIndices]);

  const findMarchRoute = useCallback(
    (warband: Warband, from: AxialCoord, to: AxialCoord): MarchRoute | null => {
      const route = pathfinder.findPath(
        hexMap,
        from,
        to,
        getWarbandMovementMode(warband),
        hostileSettlementTileIndices
      );
      return route.found ? { path: route.path, cost: route.totalCost } : null;
    },
    [hexMap, pathfinder, hostileSettlementTileIndices]
  );

  const marchPlan = useMemo(() => {
    if (
      !activeWarband ||
      activeWarband.fieldDrill ||
      !pathResult?.found ||
      pathResult.path.length < 2
    ) {
      return null;
    }
    if (!axialEquals(pathResult.path[0]!, activeWarband.coord)) {
      return null;
    }
    const dest = pathResult.path[pathResult.path.length - 1]!;
    if (
      pathResult.path
        .slice(1)
        .some((step) => knownHostileHolds.some((s) => axialEquals(s.coord, step)))
    ) {
      return null;
    }
    if (
      visibleWarbands.some((other) => other.id !== activeWarband.id && axialEquals(other.coord, dest))
    ) {
      return null;
    }
    const activeWbFaction = gameState.factions.find((f) => f.id === activeWarband.factionId);
    const plan = planMarchTurns(
      activeWarband.coord,
      dest,
      activeWarband.remainingMp,
      computeSeasonalWarbandMaxMp(activeWarband, gameState.season, activeWbFaction),
      (from, to) => findMarchRoute(activeWarband, from, to)
    );
    return plan
      ? { turns: plan.turns, steps: pathResult.path.length - 1, totalCost: pathResult.totalCost }
      : null;
  }, [
    activeWarband,
    pathResult,
    visibleWarbands,
    knownHostileHolds,
    gameState.season,
    gameState.factions,
    findMarchRoute
  ]);

  const orderWarband = marchOrder
    ? (gameState.warbands.find((w) => w.id === marchOrder.warbandId) ?? null)
    : null;

  const orderPlan = useMemo(() => {
    if (!orderWarband || !marchOrder) return null;
    const orderWbFaction = gameState.factions.find((f) => f.id === orderWarband.factionId);
    return planMarchTurns(
      orderWarband.coord,
      marchOrder.destination,
      orderWarband.remainingMp,
      computeSeasonalWarbandMaxMp(orderWarband, gameState.season, orderWbFaction),
      (from, to) => findMarchRoute(orderWarband, from, to)
    );
  }, [orderWarband, marchOrder, gameState.season, gameState.factions, findMarchRoute]);

  const orderRoutePath = useMemo(() => {
    if (!orderWarband || !marchOrder) return [];
    return findMarchRoute(orderWarband, orderWarband.coord, marchOrder.destination)?.path ?? [];
  }, [orderWarband, marchOrder, findMarchRoute]);

  const closeAllOverlays = useCallback(() => {
    setOpenSettlementId(null);
    setConstructionMessage({ kind: "", message: "" });
    setProgressionModalOpen(false);
    setProgressionStatus({ kind: "", message: "" });
    setReligionModalOpen(false);
    setReligionStatus({ kind: "", message: "" });
    setDilemmaModalOpen(false);
    setDilemmaStatus({ kind: "", message: "" });
    setDiplomacyModalOpen(false);
    setDiplomacyStatus({ kind: "", message: "" });
    setMapEditorModalOpen(false);
    setMultiplayerModalOpen(false);
    setBattleModalOpen(false);
    setBattleModalLandInput(null);
    setBattleModalSiegeMeta(null);
    setBattleModalLocked(false);
  }, []);

  const validateAndQueueMpCommand = useCallback(
    (command: GameCommand): { readonly ok: boolean; readonly message: string } => {
      if (!isMpMatch || !mpSnapshot.session) {
        return { ok: false, message: "Not in a multiplayer match" };
      }
      if (!localIsConnectedHuman) {
        return {
          ok: false,
          message: "Your faction is no longer controlled by a connected human peer"
        };
      }
      if (mpSnapshot.localCommittedThisTurn) {
        return {
          ok: false,
          message: `Already committed for Turn ${mpSnapshot.session.turn} — wait for peers`
        };
      }
      if (mpSnapshot.session.phase === "DESYNCED") {
        return {
          ok: false,
          message: "Match is DESYNCED — request a resync from the coordinator"
        };
      }
      if (
        command.type === "APPLY_WARBAND_BATTLE" ||
        command.type === "RESOLVE_SIEGE_ASSAULT"
      ) {
        return {
          ok: false,
          message: "Tactical siege/warband battles are disabled in P2P multiplayer"
        };
      }
      if (mpQueuedCommandsRef.current.length >= MAX_COMMANDS_PER_REVEAL - 1) {
        return {
          ok: false,
          message: "Maximum queued orders reached for this turn"
        };
      }
      const nextQueue = [...mpQueuedCommandsRef.current, command];
      const queueBlock = queuedOrderBlock(seenState, nextQueue, hexMap, hostileSettlementTileIndices);
      if (queueBlock !== undefined) {
        return { ok: false, message: queueBlock };
      }
      setMpQueuedCommandsSynced(nextQueue);
      return { ok: true, message: "Queued for simultaneous turn commit" };
    },
    [
      isMpMatch,
      localIsConnectedHuman,
      mpSnapshot.localCommittedThisTurn,
      mpSnapshot.session,
      seenState,
      hexMap,
      hostileSettlementTileIndices,
      setMpQueuedCommandsSynced
    ]
  );

  const queueMpCommand = useCallback(
    (
      command: GameCommand,
      onFeedback: (kind: "ok" | "err", message: string) => void
    ): boolean => {
      if (!isMpMatch || !mpSnapshot.session) {
        return false;
      }
      const outcome = validateAndQueueMpCommand(command);
      onFeedback(outcome.ok ? "ok" : "err", outcome.message);
      return true;
    },
    [isMpMatch, mpSnapshot.session, validateAndQueueMpCommand]
  );

  const handleClearMpQueuedCommands = useCallback(() => {
    if (!isMpMatch || mpSnapshot.localCommittedThisTurn) return;
    setMpQueuedCommandsSynced([]);
    setMoveFeedback("");
    setSiegeFeedback({ kind: "", message: "" });
    setConstructionMessage({ kind: "", message: "" });
    setProgressionStatus({ kind: "", message: "" });
    setReligionStatus({ kind: "", message: "" });
    setDilemmaStatus({ kind: "", message: "" });
    setDiplomacyStatus({ kind: "", message: "" });
  }, [isMpMatch, mpSnapshot.localCommittedThisTurn, setMpQueuedCommandsSynced]);

  const executeWarbandMove = useCallback(
    (warband: Warband, destTile: MapTile, options: { readonly partial?: boolean } = {}): boolean => {
      if (advancingTurnRef.current) {
        return false;
      }
      if (warband.fieldDrill) {
        setMoveFeedback(`Cannot march ${warband.name} while Field Drill is active`);
        return false;
      }
      if (knownHostileHolds.some((s) => axialEquals(s.coord, destTile))) {
        setMoveFeedback("Cannot march into a hostile settlement — move adjacent and Lay Siege");
        return false;
      }
      let route = pathfinder.findPath(
        hexMap,
        warband.coord,
        destTile,
        getWarbandMovementMode(warband),
        hostileSettlementTileIndices
      );
      if (!route.found || route.path.length < 2) {
        setMoveFeedback("Target out of remaining movement range");
        return false;
      }
      let nextOrder: SavedMarchOrder | null = null;
      if (route.totalCost > warband.remainingMp) {
        const stop = options.partial
          ? furthestStop(route.path, warband.coord, warband.remainingMp, (from, to) =>
              findMarchRoute(warband, from, to)
            )
          : null;
        const stopTile = stop ? hexMap.getTile(stop) : undefined;
        if (!stopTile) {
          setMoveFeedback("Target out of remaining movement range");
          return false;
        }
        nextOrder = {
          warbandId: warband.id,
          destination: { q: destTile.q, r: destTile.r },
          turn: gameState.turn
        };
        destTile = stopTile;
        route = pathfinder.findPath(
          hexMap,
          warband.coord,
          destTile,
          getWarbandMovementMode(warband),
          hostileSettlementTileIndices
        );
      }
      if (
        route.path
          .slice(1)
          .some((step) => knownHostileHolds.some((s) => axialEquals(s.coord, step)))
      ) {
        setMoveFeedback("Cannot march into a hostile settlement — move adjacent and Lay Siege");
        return false;
      }
      const friendlyOccupant = gameState.warbands.find(
        (w) =>
          w.factionId === activeFactionId &&
          w.id !== warband.id &&
          axialEquals(w.coord, destTile)
      );
      if (friendlyOccupant) {
        setMoveFeedback("Destination occupied by friendly warband");
        return false;
      }
      const moveCmd: GameCommand = {
        type: "MOVE_WARBAND",
        factionId: activeFactionId,
        warbandId: warband.id,
        path: route.path
      };
      if (isMpMatch && mpSnapshot.session) {
        const outcome = validateAndQueueMpCommand(moveCmd);
        setMoveFeedback(outcome.message);
        if (outcome.ok) {
          setTargetTile(null);
          setWarbandMarchOrder(warband.id, nextOrder);
          sfxPlayer.play("march");
          return true;
        }
        return false;
      }
      const blockMessage = (rawMessage: string): string =>
        /hostile settlement/i.test(rawMessage)
          ? "Cannot march into a hostile settlement — move adjacent and Lay Siege"
          : /occupied by warband|blocked at .* by enemy warband/i.test(rawMessage)
            ? "Blocked: enemy forces detected along the route"
            : rawMessage;
      const seenBlock = queuedOrderBlock(seenState, [moveCmd], hexMap, hostileSettlementTileIndices);
      if (seenBlock !== undefined) {
        setMoveFeedback(blockMessage(seenBlock));
        return false;
      }
      try {
        const res = applyLocalCommand(moveCmd);
        const moved = res.state.warbands.find((w) => w.id === warband.id);
        const halted = res.events.some((e) => e.kind === "WARBAND_MOVE_BLOCKED");
        const walked = moved
          ? route.path.slice(0, route.path.findIndex((step) => axialEquals(step, moved.coord)) + 1)
          : route.path;
        sceneRef.current?.animateWarbandMove(warband.id, walked);
        stateGenRef.current += 1;
        setGameState(res.state);
        setSelectedTile(hexMap.getTile(walked[walked.length - 1]!) ?? destTile);
        setSelectedWarbandId(warband.id);
        setTargetTile(null);
        setWarbandMarchOrder(warband.id, halted ? null : nextOrder);
        sfxPlayer.play("march");
        const spent = ((warband.remainingMp - (moved?.remainingMp ?? warband.remainingMp)) / MOVE_COST_SCALE).toFixed(1);
        setMoveFeedback(
          halted
            ? `${warband.name} halted: unseen forces block the route (${spent} MP)`
            : nextOrder
              ? `Marching ${warband.name} (${(route.totalCost / MOVE_COST_SCALE).toFixed(1)} MP this turn). The order continues next turn.`
              : `Marched ${warband.name} (${(route.totalCost / MOVE_COST_SCALE).toFixed(1)} MP)`
        );
        return true;
      } catch (err) {
        setMoveFeedback(blockMessage(err instanceof Error ? err.message : String(err)));
        return false;
      }
    },
    [
      gameState,
      hexMap,
      pathfinder,
      knownHostileHolds,
      hostileSettlementTileIndices,
      seenState,
      activeFactionId,
      isMpMatch,
      mpSnapshot.session,
      validateAndQueueMpCommand,
      findMarchRoute
    ]
  );

  useEffect(() => {
    const due = Object.values(marchOrders).find((o) => o.turn < gameState.turn);
    if (!due) return;
    const warband = gameState.warbands.find((w) => w.id === due.warbandId);
    const destTile = hexMap.getTile(due.destination);
    if (!warband || !destTile || axialEquals(warband.coord, due.destination)) {
      setWarbandMarchOrder(due.warbandId, null);
      return;
    }
    if (!executeWarbandMove(warband, destTile, { partial: true })) {
      setWarbandMarchOrder(due.warbandId, null);
    }
  }, [marchOrders, gameState.turn, gameState.warbands, hexMap, executeWarbandMove, setWarbandMarchOrder]);

  // Keep latest handlers in a ref so mountWorldScene doesn't remount on state changes
  const selectHandlerRef = useRef<(tile: MapTile | null, isPathClick: boolean, isRightClick?: boolean, isTouch?: boolean) => void>(
    () => {}
  );
  selectHandlerRef.current = (tile, isPathClick, isRightClick = false, isTouch = false) => {
    if (isRightClick) {
      if (advancingTurnRef.current) return;
      if (tile && activeWarband && activeWarband.factionId === activeFactionId) {
        setTargetTile(tile);
        setMoveFeedback("");
        return;
      }
    }
    if (isTouch && !isPathClick && tile && activeWarband && activeWarband.factionId === activeFactionId) {
      const ownWarbandHere = gameState.warbands.some(
        (w) => w.factionId === activeFactionId && axialEquals(w.coord, tile)
      );
      if (!ownWarbandHere) {
        if (advancingTurnRef.current) return;
        setTargetTile(tile);
        setMoveFeedback("");
        return;
      }
    }
    if (isPathClick) {
      setTargetTile(tile);
      return;
    }
    setSelectedTile(tile);
    setCursorTile(null);
    setTargetTile(null);
    setMoveFeedback("");
    if (tile) {
      const friendlyHere = gameState.warbands.find(
        (w) => w.factionId === activeFactionId && axialEquals(w.coord, tile)
      );
      setSelectedWarbandId(friendlyHere ? friendlyHere.id : null);
      const ownSettlement = gameState.settlements.find(
        (s) => s.factionId === activeFactionId && axialEquals(s.coord, tile)
      );
      if (ownSettlement && !(isTouch && friendlyHere)) openSettlementDrawer(ownSettlement.id);
      else closeSettlementDrawer();
    } else {
      setSelectedWarbandId(null);
      closeSettlementDrawer();
    }
  };

  useEffect(() => {
    let cancelled = false;
    async function initWasm() {
      try {
        const wasmUrl = `${import.meta.env.BASE_URL}wasm/raventide_sim_wasm.wasm`;
        const resp = await fetch(wasmUrl);
        if (!resp.ok) {
          throw new Error(`HTTP ${resp.status} loading ${wasmUrl}`);
        }
        const bytes = await resp.arrayBuffer();
        const sim = await loadSimWasm(bytes);

        const wasmSeq = sim.samplePrng(INITIAL_CONFIG.seed, 16);
        const tsRng = Xoshiro128StarStar.fromSeed(INITIAL_CONFIG.seed);
        let parityOk = true;
        for (let i = 0; i < wasmSeq.length; i++) {
          if (wasmSeq[i] !== tsRng.nextU32()) {
            parityOk = false;
            break;
          }
        }
        if (!parityOk) {
          throw new Error("Rust/TS PRNG parity check failed");
        }

        if (!cancelled) {
          simRef.current = sim;
          setWasmStatus("ready");
          setWasmDetails(`ABI v${sim.abiVersion} · Rust/TS PRNG Parity OK`);
        }
      } catch (err) {
        if (!cancelled) {
          setWasmStatus("error");
          setWasmDetails(err instanceof Error ? err.message : String(err));
        }
      }
    }
    void initWasm();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (wasmStatus !== "ready") return;
    let cancelled = false;
    const seq = autoSaveSeqRef.current;
    void (async () => {
      await autoSaveChainRef.current;
      if (cancelled || autoSaveSeqRef.current !== seq) return;
      const stored = await readAutoSave();
      if (cancelled || autoSaveSeqRef.current !== seq) return;
      const builtin = getBuiltinMap(hexMap.id);
      const fingerprintMatches =
        stored !== null &&
        (stored.mapJson !== undefined ||
          (stored.meta.mapId === hexMap.id &&
            (stored.meta.mapFingerprint === undefined
              ? builtin !== undefined && activeMapDef === builtin
              : stored.meta.mapFingerprint === activeMapFingerprint)));
      if (stored && fingerprintMatches) {
        setAutoSaveMeta(stored.meta);
      } else {
        setAutoSaveMeta(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hexMap.id, activeMapFingerprint, activeMapDef, wasmStatus, matchNonce]);

  const initialGridModeRef = useRef<HexGridMode>(hexGridMode);
  initialGridModeRef.current = hexGridMode;
  const initialVisibilityRef = useRef<FactionVisibility | null>(fogEnabled ? playerVisibility : null);
  initialVisibilityRef.current = fogEnabled ? playerVisibility : null;
  const initialSeasonIndexRef = useRef<number>(gameState.seasonIndex);
  initialSeasonIndexRef.current = gameState.seasonIndex;

  useEffect(() => {
    const el = canvasHostRef.current;
    if (!el) {
      setWebglStatus("error");
      setWebglDetails("Canvas host container missing");
      return undefined;
    }
    try {
      const handle = mountWorldScene(el, hexMap, {
        initialGridMode: initialGridModeRef.current,
        initialVisibility: initialVisibilityRef.current,
        initialSeasonIndex: initialSeasonIndexRef.current,
        onSelectHex: (tile, isPathClick, isRightClick, isTouch) => {
          selectHandlerRef.current(tile, isPathClick, isRightClick, isTouch);
        },
        onKeyboardCursorChange: (tile) => {
          setCursorTile(tile);
        },
        onHoverHex: (tile) => {
          hoverStore.set(tile);
        },
        onCameraChange: (next) => {
          cameraStore.set(next);
        },
        onGridModeChange: (mode) => {
          setHexGridMode(mode);
        }
      });
      sceneRef.current = handle;
      handle.setKeyboardCursor(keyboardCursorCoordRef.current);
      window.__RAVENTIDE_DEBUG__ = {
        getTileScreenPosition: (coord: AxialCoord) => handle.getTileScreenPosition(coord),
        getRenderStats: () => handle.getRenderStats(),
        getWarbandRenderState: (id: string) => handle.getWarbandRenderState(id),
        getRoadSegmentCount: () => handle.getRoadSegmentCount(),
        getKeyboardCursor: () => handle.getKeyboardCursor(),
        getTargetHighlight: () => handle.getTargetHighlight(),
        getVillages: () => villagesRef.current,
        ...(import.meta.env.VITE_E2E === "1" && {
          grantFoundingResources: (factionId: string) =>
            setGameState((prev) => ({
              ...prev,
              factions: prev.factions.map((f) =>
                f.id === factionId
                  ? {
                      ...f,
                      treasury: {
                        ...f.treasury,
                        silver: Math.max(f.treasury.silver, 1000),
                        timber: Math.max(f.treasury.timber, 1000)
                      }
                    }
                  : f
              ),
              settlements: prev.settlements.map((s) =>
                s.factionId === factionId ? { ...s, food: Math.max(s.food, 500), karls: Math.max(s.karls, 200) } : s
              )
            }))
        })
      };
      const pendingFocus = pendingFocusCoordRef.current;
      if (pendingFocus) {
        pendingFocusCoordRef.current = null;
        handle.selectHex(pendingFocus);
        handle.focusHex(pendingFocus);
      } else {
        const start0 = hexMap.starts[0];
        if (start0) {
          handle.selectHex(start0);
          handle.focusStart(start0);
        }
      }
      setWebglStatus("ready");
      setWebglDetails("");
      return () => {
        delete window.__RAVENTIDE_DEBUG__;
        sceneRef.current = null;
        handle.dispose();
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error("Failed to initialize WebGL world scene:", err);
      setWebglStatus("error");
      setWebglDetails(message);
      return undefined;
    }
  }, [hexMap]);

  // Sync selection, path preview, 3-tier FoW, warbands & reachable tiles into Three.js
  useEffect(() => {
    sceneRef.current?.selectHex(selectedTile);
  }, [selectedTile]);

  useEffect(() => {
    sceneRef.current?.setPathPreview(pathResult?.found ? pathResult.path : orderRoutePath);
  }, [pathResult, orderRoutePath]);

  useEffect(() => {
    const activeVis = fogEnabled ? playerVisibility : null;
    sceneRef.current?.setVisibility(activeVis);
  }, [playerVisibility, fogEnabled]);

  useEffect(() => {
    const activeVis = fogEnabled ? playerVisibility : null;
    sceneRef.current?.syncWarbands(
      gameState.warbands,
      activeFactionId,
      activeVis,
      selectedWarbandId
    );
  }, [gameState.warbands, activeFactionId, playerVisibility, fogEnabled, selectedWarbandId]);

  useEffect(() => {
    const markers = minimapWarbandMarkers(
      gameState.warbands,
      hexMap,
      fogEnabled ? playerVisibility : null,
      activeFactionId
    );
    canvasHostRef.current
      ?.querySelector(".map-minimap")
      ?.dispatchEvent(new CustomEvent(MINIMAP_WARBANDS_EVENT, { detail: markers }));
  }, [gameState.warbands, activeFactionId, playerVisibility, fogEnabled, hexMap, webglStatus]);

  useEffect(() => {
    sceneRef.current?.setMenuPan(menuOverGame && screen === "menu" && !mapEditorModalOpen);
  }, [menuOverGame, screen, mapEditorModalOpen, hexMap, webglStatus]);

  useEffect(() => {
    sceneRef.current?.syncSettlements(gameState.settlements, activeFactionId);
  }, [gameState.settlements, activeFactionId]);

  useEffect(() => {
    villagesRef.current = gameState.villages;
  }, [gameState.villages]);

  useEffect(() => {
    sceneRef.current?.syncVillages(knownSites, gameState.turn);
  }, [knownSites, gameState.turn]);

  useEffect(() => {
    const activeVis = fogEnabled ? playerVisibility : null;
    sceneRef.current?.setReachableTiles(selectedWarbandId ? reachableTiles : [], activeVis);
  }, [selectedWarbandId, reachableTiles, playerVisibility, fogEnabled]);

  useEffect(() => {
    sceneRef.current?.setSeason(gameState.seasonIndex);
  }, [gameState.seasonIndex]);

  useEffect(() => {
    const controller = new MultiplayerController();
    mpControllerRef.current = controller;
    setMpSnapshot(controller.getSnapshot());
    const unsub = controller.subscribe((snap) => {
      setMpSnapshot(snap);
    });
    return () => {
      unsub();
      controller.dispose();
      mpControllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    mpControllerRef.current?.setQueuedCommandCount(mpQueuedCommands.length);
  }, [mpQueuedCommands.length]);

  useEffect(() => {
    if (mpSnapshot.mode !== "in_match" || mpSnapshot.session === null) {
      if (wasInMpMatchRef.current) {
        wasInMpMatchRef.current = false;
        lastMpSyncKeyRef.current = "";
        setMpQueuedCommandsSynced([]);
        closeAllOverlays();
        const resetHexMap = HexMap.fromDefinition(TWIN_FJORDS_MAP);
        const resetState = createInitialState(INITIAL_CONFIG, resetHexMap);
        const mapChanging = activeMapDef !== TWIN_FJORDS_MAP;
        stateGenRef.current += 1;
        autoSaveSeqRef.current += 1;
        setAutoSaveMeta(null);
        setMatchNonce((n) => n + 1);
        setActiveMapDef(TWIN_FJORDS_MAP);
        setGameState(resetState);
        clearAllMarchOrders();
        const start0 = resetHexMap.starts[0];
        setSelectedTile(null);
        setSelectedWarbandId(null);
        setTargetTile(null);
        hoverStore.set(null);
        setMoveFeedback("");
        setSiegeFeedback({ kind: "", message: "" });
        setSaveStatus({ kind: "", message: "" });
        if (start0) {
          if (mapChanging) {
            pendingFocusCoordRef.current = start0;
          } else {
            pendingFocusCoordRef.current = null;
            sceneRef.current?.focusStart(start0);
          }
        }
      }
      return;
    }

    const session = mpSnapshot.session;
    const enteringMatch = !wasInMpMatchRef.current;
    wasInMpMatchRef.current = true;

    if (session.phase === "DESYNCED") {
      setBattleModalOpen(false);
      setBattleModalLocked(false);
      setBattleModalLandInput(null);
      setBattleModalSiegeMeta(null);
    }

    const sessionMapId = session.mapDefinition?.id ?? session.state.mapId;
    const syncKey = `${mpSnapshot.mode}:${session.roomId}:${session.turn}:${session.stateHash}:${sessionMapId}`;

    if (lastMpSyncKeyRef.current === syncKey) {
      return;
    }
    lastMpSyncKeyRef.current = syncKey;

    const targetMapDef =
      session.mapDefinition ?? getBuiltinMap(session.state.mapId) ?? activeMapDef;
    const mapChanged =
      targetMapDef !== activeMapDef &&
      (targetMapDef.id !== activeMapDef.id ||
        sha256Hex(serializeMapJson(targetMapDef)) !== activeMapFingerprint);
    if (mapChanged) {
      setActiveMapDef(targetMapDef);
    }

    stateGenRef.current += 1;
    if (enteringMatch) setMatchNonce((n) => n + 1);
    setGameState(session.state);
    clearAllMarchOrders();
    setMpQueuedCommandsSynced([]);
    setTargetTile(null);
    setMoveFeedback("");
    setSiegeFeedback({ kind: "", message: "" });
    setSaveStatus({ kind: "", message: "" });
    setConstructionMessage({ kind: "", message: "" });
    setProgressionStatus({ kind: "", message: "" });
    setReligionStatus({ kind: "", message: "" });
    setDilemmaStatus({ kind: "", message: "" });
    setDiplomacyStatus({ kind: "", message: "" });

    if (enteringMatch) {
      closeAllOverlays();
    } else {
      setBattleModalOpen(false);
      setBattleModalLocked(false);
      setBattleModalLandInput(null);
      setBattleModalSiegeMeta(null);
    }

    const currentSelectedStillOwned =
      selectedWarbandId !== null &&
      session.state.warbands.some(
        (w) => w.id === selectedWarbandId && w.factionId === session.localFactionId
      );

    if (enteringMatch || !currentSelectedStillOwned) {
      const firstUnit =
        session.state.warbands.find((w) => w.factionId === session.localFactionId) ?? null;
      setSelectedWarbandId(null);
      setSelectedTile(null);
      if (firstUnit) {
        if (mapChanged) {
          pendingFocusCoordRef.current = firstUnit.coord;
        } else {
          pendingFocusCoordRef.current = null;
          sceneRef.current?.focusHex(firstUnit.coord);
        }
      }
    }
  }, [
    mpSnapshot,
    activeMapDef,
    activeMapFingerprint,
    hexMap,
    selectedWarbandId,
    closeAllOverlays,
    setMpQueuedCommandsSynced
  ]);

  const humanFaction = useMemo(
    () => gameState.factions.find((f) => f.id === activeFactionId) ?? null,
    [gameState.factions, activeFactionId]
  );
  const humanDefeated =
    gameState.victory !== null && gameState.victory.factionId !== humanFaction?.id;

  const researchPerTurn = useMemo(
    () =>
      humanFaction
        ? seasonalShare(
            computeFactionResearchPerTurn(humanFaction, gameState.settlements),
            monthInSeasonFor(gameState.monthIndex)
          )
        : 0,
    [humanFaction, gameState.settlements, gameState.monthIndex]
  );

  const totalReadyProgressions = useMemo(() => {
    if (!humanFaction) return 0;
    let total = 0;
    for (const tree of TRADITION_TREES) {
      total += countUnlockableTraditionsInTree(humanFaction, tree.id);
    }
    for (const tree of SCIENCE_TREES) {
      total += countUnlockableSciencesInTree(humanFaction, tree.id);
    }
    return total;
  }, [humanFaction]);

  const humanSettlements = useMemo(
    () => gameState.settlements.filter((s) => s.factionId === activeFactionId),
    [gameState.settlements, activeFactionId]
  );

  const [reorganiseState, orderState] = useMemo(() => {
    if (!isMpMatch) return [gameState, gameState];
    let sim = seenState;
    let reorganiseSim: GameState | undefined;
    for (const command of orderTurnCommands(mpQueuedCommands)) {
      if (reorganiseSim === undefined && commandPhase(command) > 1) reorganiseSim = sim;
      try {
        sim = applySeenCommand(sim, command, hexMap, hostileSettlementTileIndices, seenState);
      } catch {
        break;
      }
    }
    return [reorganiseSim ?? sim, sim];
  }, [isMpMatch, gameState, seenState, mpQueuedCommands, hexMap, hostileSettlementTileIndices]);
  const orderTreasury = (orderState.factions.find((f) => f.id === activeFactionId) ?? humanFaction)?.treasury;
  const candidateBlock = useMemo(() => {
    const queue = isMpMatch ? mpQueuedCommands : [];
    const base = queue.length > 0 && queuedOrderBlock(seenState, queue, hexMap, hostileSettlementTileIndices) !== undefined ? [] : queue;
    const cache = new Map<string, string | undefined>();
    return (command: GameCommand): string | undefined => {
      const key = JSON.stringify(command);
      if (!cache.has(key)) cache.set(key, queuedOrderBlock(seenState, [...base, command], hexMap, hostileSettlementTileIndices));
      return cache.get(key);
    };
  }, [isMpMatch, seenState, mpQueuedCommands, hexMap, hostileSettlementTileIndices]);
  const plannedWarband = activeWarband ? reorganiseState.warbands.find((w) => w.id === activeWarband.id) : undefined;
  const activeReorganiseBlock =
    activeWarband && activeWarband.factionId === activeFactionId
      ? plannedWarband
        ? warbandReorganiseBlock(reorganiseState, plannedWarband)
        : "Queued to join another warband"
      : undefined;
  const reorganiseOpen = activeWarband?.factionId === activeFactionId && activeReorganiseBlock === undefined;
  const reorganiseIds =
    plannedWarband && reorganiseSelection?.warbandId === plannedWarband.id
      ? reorganiseSelection.regimentIds.filter((id) => plannedWarband.regiments.some((r) => r.id === id))
      : [];

  const openSettlement = useMemo(
    () =>
      openSettlementId
        ? (gameState.settlements.find(
            (s) => s.id === openSettlementId && s.factionId === activeFactionId
          ) ?? null)
        : null,
    [gameState.settlements, openSettlementId, activeFactionId]
  );

  const openSettlementSiege = useMemo(
    () =>
      openSettlement
        ? (gameState.sieges.find((s) => s.settlementId === openSettlement.id) ?? null)
        : null,
    [gameState.sieges, openSettlement]
  );

  const raidOptions = useMemo(() => {
    if (!activeWarband || activeWarband.factionId !== activeFactionId || !activeWarband.embarked) {
      return [];
    }
    return listRaidOptions(
      gameState,
      hexMap,
      activeWarband,
      fogEnabled ? new Set(knownHostileHolds.map((s) => s.id)) : undefined
    );
  }, [activeWarband, activeFactionId, gameState, hexMap, fogEnabled, knownHostileHolds]);

  const villageNearWarband = useMemo(() => {
    if (!activeWarband) return null;
    const tiers = fogEnabled ? playerVisibility.tiers : null;
    return (
      gameState.villages.find(
        (v) =>
          hexDistance(v.coord, activeWarband.coord) <= 1 &&
          isSettlementNameplateVisible(
            hexMap.getTileIndex(v.coord.q, v.coord.r),
            tiers,
            v.tributaryOf === activeFactionId
          )
      ) ?? null
    );
  }, [activeWarband, activeFactionId, gameState.villages, hexMap, playerVisibility, fogEnabled]);

  const marchDestinations = useMemo(() => {
    if (!activeWarband || activeWarband.factionId !== activeFactionId) return [];
    return listMarchDestinations(
      activeWarband.coord,
      gameState.settlements.filter((s) => s.factionId === activeFactionId),
      knownVillages,
      knownHostileHolds,
      (coord) => !fogEnabled || (playerVisibility.tiers[hexMap.getTileIndex(coord.q, coord.r)] ?? 0) > 0
    );
  }, [activeWarband, activeFactionId, gameState.settlements, knownVillages, knownHostileHolds, fogEnabled, playerVisibility, hexMap]);

  const handleMarchToDestination = (key: string) => {
    const dest = marchDestinations.find((d) => d.key === key);
    if (!dest || !activeWarband) return;
    const target = marchTargetFor(dest, (to) =>
      visibleWarbands.some((wb) => wb.id !== activeWarband.id && axialEquals(wb.coord, to))
        ? null
        : findMarchRoute(activeWarband, activeWarband.coord, to)
    );
    if (!target) {
      setMoveFeedback(`No route to ${dest.label}`);
      return;
    }
    if (axialEquals(target, activeWarband.coord)) {
      setMoveFeedback(`${activeWarband.name} is already at ${dest.label}`);
      return;
    }
    setSelectedTile(hexMap.getTile(activeWarband.coord) ?? null);
    setTargetTile(hexMap.getTile(target) ?? null);
    setMoveFeedback("");
  };

  const activeFactionState = useMemo(
    () => gameState.factions.find((f) => f.id === activeFactionId) ?? null,
    [gameState.factions, activeFactionId]
  );

  const adjacentBesiegeableSettlement = useMemo(() => {
    if (!activeWarband || activeWarband.factionId !== activeFactionId || activeWarband.embarked) {
      return null;
    }
    if (gameState.sieges.some((sg) => sg.besiegerWarbandId === activeWarband.id)) {
      return null;
    }
    return (
      gameState.settlements.find(
        (s) =>
          s.factionId !== activeFactionId &&
          hexDistance(activeWarband.coord, s.coord) === 1 &&
          !gameState.sieges.some((sg) => sg.settlementId === s.id)
      ) ?? null
    );
  }, [activeWarband, activeFactionId, gameState.settlements, gameState.sieges]);

  const activeDiplomaticRelations = useMemo(() => {
    const activeFactionIds = new Set(gameState.settlements.map((s) => s.factionId));
    return gameState.diplomaticRelations.filter(
      (r) => activeFactionIds.has(r.factionA) && activeFactionIds.has(r.factionB)
    );
  }, [gameState.settlements, gameState.diplomaticRelations]);

  const hostileTreatyBlock = useMemo(() => {
    if (!adjacentBesiegeableSettlement) {
      return { blocked: false as const };
    }
    return isHostileActionBlockedByTreaty(
      gameState.diplomaticRelations,
      activeFactionId,
      adjacentBesiegeableSettlement.factionId,
      gameState.turn
    );
  }, [adjacentBesiegeableSettlement, activeFactionId, gameState.diplomaticRelations, gameState.turn]);

  const adjacentEnemyWarbands = useMemo(() => {
    if (!activeWarband || activeWarband.factionId !== activeFactionId || activeWarband.embarked) return [];
    if (gameState.sieges.some((sg) => sg.besiegerWarbandId === activeWarband.id)) return [];
    return gameState.warbands.filter(
      (w) =>
        w.factionId !== activeFactionId &&
        !w.embarked &&
        hexDistance(activeWarband.coord, w.coord) === 1 &&
        !gameState.settlements.some((s) => axialEquals(s.coord, w.coord)) &&
        (!fogEnabled || isWarbandVisibleToFaction(hexMap, w, activeFactionId, playerVisibility))
    );
  }, [activeWarband, activeFactionId, gameState.warbands, gameState.sieges, gameState.settlements, fogEnabled, hexMap, playerVisibility]);

  const [exchangeOpen, setExchangeOpen] = useSessionFlag("exchange", false);
  const highlightTarget = (coord: AxialCoord | null) => sceneRef.current?.setTargetHighlight(coord);
  useEffect(() => {
    sceneRef.current?.setTargetHighlight(null);
  }, [activeWarband, gameState]);

  const unitePartners = useMemo(() => {
    if (!activeWarband || activeWarband.factionId !== activeFactionId) return [];
    const from = plannedWarband ?? activeWarband;
    return reorganiseState.warbands
      .filter(
        (w) =>
          w.id !== activeWarband.id &&
          w.factionId === activeFactionId &&
          hexDistance(w.coord, from.coord) <= 1 &&
          gameState.warbands.some((g) => g.id === w.id)
      )
      .map((partner) => {
        const command: GameCommand = {
          type: "MERGE_WARBANDS",
          factionId: activeFactionId,
          fromWarbandId: activeWarband.id,
          toWarbandId: partner.id
        };
        return { partner, command, block: plannedWarband ? candidateBlock(command) : activeReorganiseBlock };
      });
  }, [activeWarband, activeFactionId, plannedWarband, activeReorganiseBlock, reorganiseState, gameState.warbands, candidateBlock]);

  const handleUniteWarbands = (command: GameCommand, partner: Warband) => {
    handleReorganiseCommand(command, (res) => {
      setMoveFeedback(res.events[0]?.message ?? "Warbands united");
      setSelectedWarbandId(partner.id);
      setSelectedTile(hexMap.getTile(partner.coord) ?? null);
      setTargetTile(null);
    });
  };

  const persistAutoSave = useCallback(
    (stateToSave: GameState, preSealed?: Uint8Array): void => {
      if (isMpMatchRef.current) return;
      const sim = simRef.current;
      if (!sim) return;
      try {
        const sealed = preSealed ?? encodeSpSave(sim, stateToSave);
        const meta: AutoSaveMeta = {
          turn: stateToSave.turn,
          year: stateToSave.year,
          monthIndex: stateToSave.monthIndex,
          season: stateToSave.season,
          mapId: stateToSave.mapId,
          mapFingerprint: activeMapFingerprint,
          savedAt: Date.now()
        };
        const seq = ++autoSaveSeqRef.current;
        autoSaveChainRef.current = autoSaveChainRef.current
          .then(async () => {
            const ok = await writeAutoSave(sealed, meta, activeMapJson);
            if (ok && autoSaveSeqRef.current === seq) {
              setAutoSaveMeta(meta);
            }
          })
          .catch(() => {
            // Auto-save failure is non-fatal during turn progression
          });
      } catch {
        // Auto-save failure is non-fatal during turn progression
      }
    },
    [activeMapFingerprint, activeMapJson]
  );

  useEffect(() => {
    const client = new BotWorkerClient();
    botWorkerRef.current = client;
    return () => {
      client.dispose();
      botWorkerRef.current = null;
    };
  }, []);

  const handleMpCommitTurn = useCallback(() => {
    if (!isMpMatch || !mpSnapshot.session) return;
    if (battleModalOpen && battleModalLocked) return;
    if (
      !localIsConnectedHuman ||
      mpSnapshot.localCommittedThisTurn ||
      mpSnapshot.session.phase === "DESYNCED"
    ) {
      return;
    }
    mpControllerRef.current?.commitTurn([
      ...(monthInSeasonFor(gameState.monthIndex) === 0
        ? [{ type: "RECORD_DEED" as const, factionId: activeFactionId, renownDelta: 5 }]
        : []),
      ...mpQueuedCommandsRef.current
    ]);
  }, [
    isMpMatch,
    localIsConnectedHuman,
    mpSnapshot.localCommittedThisTurn,
    mpSnapshot.session,
    battleModalOpen,
    battleModalLocked,
    activeFactionId,
    gameState.monthIndex
  ]);

  const undoPlan = useMemo(
    () =>
      isMpMatch
        ? planUndo(seenState, mpQueuedCommands, hexMap, (state, command) =>
            applySeenCommand(state, command, hexMap, hostileSettlementTileIndices, seenState)
          )
        : undoLog !== null && undoLog.state === gameState
          ? planUndo(undoLog.base, undoLog.commands, hexMap)
          : null,
    [isMpMatch, gameState, seenState, mpQueuedCommands, hexMap, hostileSettlementTileIndices, undoLog]
  );
  const undoTopCommand: GameCommand | undefined = undoPlan?.removed;
  const turnOrders = isMpMatch ? mpQueuedCommands : undoLog?.state === gameState ? undoLog.commands : [];
  const canUndo =
    undoPlan !== null &&
    !advancingTurn &&
    !(battleModalOpen && battleModalLocked) &&
    !(isMpMatch && mpSnapshot.localCommittedThisTurn);

  const handleUndo = () => {
    if (!canUndo || undoPlan === null) return;
    if (isMpMatch) {
      setMpQueuedCommandsSynced([...undoPlan.commands]);
    } else if (undoLog !== null) {
      stateGenRef.current += 1;
      setUndoLog({ base: undoLog.base, commands: undoPlan.commands, state: undoPlan.state });
      setGameState(undoPlan.state);
    }
    setConstructionMessage({ kind: "", message: "" });
    setExpeditionFeedback({ kind: "", message: "" });
  };

  const handleAdvanceSeason = async () => {
    if (isMpMatch) {
      if (battleModalOpen && battleModalLocked) return;
      handleMpCommitTurn();
      return;
    }
    if (advancingTurnRef.current || (battleModalOpen && battleModalLocked)) return;
    advancingTurnRef.current = true;
    setAdvancingTurn(true);
    const snapshotState = gameState;
    const snapshotGen = stateGenRef.current;
    try {
      const workerClient = botWorkerRef.current;
      const botCommands = workerClient
        ? (await workerClient.planAllBotsTurn(snapshotState, hexMap, activeMapDef)).commands
        : [];
      if (stateGenRef.current !== snapshotGen) {
        return;
      }
      const res = applyTurnBatch(
        snapshotState,
        {
          turn: snapshotState.turn,
          commands: [
            ...(monthInSeasonFor(snapshotState.monthIndex) === 0
              ? [{ type: "RECORD_DEED" as const, factionId: activeFactionId, renownDelta: 5 }]
              : []),
            ...botCommands
          ]
        },
        hexMap,
        { skipInvalidCommands: true }
      );
      stateGenRef.current += 1;
      setGameState(res.state);
      const treasuryBefore = snapshotState.factions.find((f) => f.id === activeFactionId)?.treasury;
      const treasuryAfter = res.state.factions.find((f) => f.id === activeFactionId)?.treasury;
      const reportEvents = [...pendingTurnEventsRef.current, ...res.events];
      pendingTurnEventsRef.current = [];
      if (treasuryBefore && treasuryAfter) {
        const lines = [
          ...buildTurnReportLines(treasuryBefore, treasuryAfter, reportEvents, activeFactionId),
          ...buildProvisionLines(res.state, activeFactionId),
          ...buildVoyageLines(res.state, activeFactionId),
          ...[buildNextHint(res.state, activeFactionId)].filter((hint) => hint !== "")
        ];
        setTurnReportLog((log) => recordTurnReport(log, { turn: snapshotState.turn, lines }));
      }
      setMoveFeedback("");
      setSiegeFeedback({ kind: "", message: "" });
      setExpeditionFeedback({
        kind: "ok",
        message: res.events
          .filter((e) => e.kind.startsWith("EXPEDITION_"))
          .map((e) => e.message)
          .join(" · ")
      });
      setSaveStatus({ kind: "", message: "" });
      setConstructionMessage({ kind: "", message: "" });
      setProgressionStatus({ kind: "", message: "" });
      setReligionStatus({ kind: "", message: "" });
      setDilemmaStatus({ kind: "", message: "" });
      setDiplomacyStatus({ kind: "", message: "" });
      persistAutoSave(res.state);
    } catch (err) {
      setMoveFeedback(err instanceof Error ? err.message : String(err));
    } finally {
      advancingTurnRef.current = false;
      setAdvancingTurn(false);
    }
  };

  const openMultiplayerModal = (fromMenu = false): boolean => {
    if (advancingTurnRef.current || (battleModalOpen && battleModalLocked)) return false;
    closeAllOverlays();
    multiplayerOpenedFromMenuRef.current = fromMenu;
    setMultiplayerModalOpen(true);
    return true;
  };

  const closeMultiplayerModal = useCallback(() => {
    setMultiplayerModalOpen(false);
    if (multiplayerOpenedFromMenuRef.current && mpSnapshot.mode === "idle") {
      setScreen("menu");
    }
  }, [mpSnapshot.mode]);

  const openGameSetup = () => {
    setSetupSession((n) => n + 1);
    setScreen("setup");
  };

  const closeGameSetup = useCallback(() => {
    setScreen("menu");
  }, []);

  const handleReturnToMainMenu = () => {
    if (advancingTurnRef.current || (battleModalOpen && battleModalLocked)) return;
    closeAllOverlays();
    setMenuOverGame(true);
    setScreen("menu");
  };

  const openMapEditorModal = (baseMap?: MapDefinition) => {
    if (advancingTurnRef.current || (battleModalOpen && battleModalLocked)) return;
    closeAllOverlays();
    setEditorInitialMap(baseMap ?? activeMapDef);
    setMapEditorModalOpen(true);
  };

  const closeMapEditorModal = useCallback(() => {
    setMapEditorModalOpen(false);
  }, []);

  const handleStartMatchOnMap = (definition: MapDefinition, config: NewGameConfig) => {
    if (advancingTurnRef.current || (battleModalOpen && battleModalLocked)) return;
    if (mpSnapshot.mode !== "idle") {
      wasInMpMatchRef.current = false;
      lastMpSyncKeyRef.current = "";
      setMpQueuedCommandsSynced([]);
      mpControllerRef.current?.leaveRoom();
    }
    const nextHexMap = HexMap.fromDefinition(definition);
    const nextState = createInitialState(config, nextHexMap);
    stateGenRef.current += 1;
    autoSaveSeqRef.current += 1;
    autoSaveChainRef.current = autoSaveChainRef.current.then(async () => {
      if (!(await clearAutoSave())) {
        setSaveStatus({ kind: "err", message: "Previous auto-save could not be cleared and may still load" });
      }
    });
    setAutoSaveMeta(null);
    setMatchNonce((n) => n + 1);
    hoverStore.set(null);
    closeAllOverlays();
    setScreen("game");
    setActiveMapDef(definition);
    setGameState(nextState);
    clearAllMarchOrders();
    setSelectedTile(null);
    setSelectedWarbandId(null);
    setTargetTile(null);
    setMoveFeedback("");
    setSiegeFeedback({ kind: "", message: "" });
    setSaveStatus({
      kind: "ok",
      message: `Started match on ${definition.name} (${config.factions.length} clans · Seed ${config.seed})`
    });
  };

  const openSettlementDrawer = (settlementId: string) => {
    if (advancingTurnRef.current || (battleModalOpen && battleModalLocked)) return;
    closeAllOverlays();
    setOpenSettlementId(settlementId);
  };

  const closeSettlementDrawer = useCallback(() => {
    setConstructionMessage({ kind: "", message: "" });
    setOpenSettlementId(null);
  }, []);

  const clearProgressionStatus = useCallback(() => {
    setProgressionStatus({ kind: "", message: "" });
  }, []);

  const clearDiplomacyStatus = useCallback(() => {
    setDiplomacyStatus({ kind: "", message: "" });
  }, []);

  const openProgressionModal = () => {
    if (advancingTurnRef.current || (battleModalOpen && battleModalLocked)) return;
    closeAllOverlays();
    setProgressionModalOpen(true);
  };

  const closeProgressionModal = useCallback(() => {
    setProgressionStatus({ kind: "", message: "" });
    setProgressionModalOpen(false);
  }, []);

  const openReligionModal = () => {
    if (advancingTurnRef.current || (battleModalOpen && battleModalLocked)) return;
    closeAllOverlays();
    setReligionModalOpen(true);
  };

  const closeReligionModal = useCallback(() => {
    setReligionStatus({ kind: "", message: "" });
    setReligionModalOpen(false);
  }, []);

  const openDilemmaModal = () => {
    if (advancingTurnRef.current || (battleModalOpen && battleModalLocked)) return;
    closeAllOverlays();
    setDilemmaModalOpen(true);
  };

  const closeDilemmaModal = useCallback(() => {
    setDilemmaStatus({ kind: "", message: "" });
    setDilemmaModalOpen(false);
  }, []);

  useEffect(() => {
    setTurnReportLog(EMPTY_TURN_REPORT_LOG);
    resetSettlementTab();
  }, [matchNonce]);

  const autoOpenedDilemmaRef = useRef<string>("");
  useEffect(() => {
    const pending = humanFaction?.pendingDilemmas[0];
    if (!pending || gameState.victory !== null || pending.instanceId === autoOpenedDilemmaRef.current) return;
    if (battleModalOpen && battleModalLocked) return;
    autoOpenedDilemmaRef.current = pending.instanceId;
    if (dilemmaModalOpen) return;
    setTurnReportLog(closeTurnReport);
    openDilemmaModal();
  }, [humanFaction, gameState.victory, battleModalOpen, battleModalLocked, dilemmaModalOpen]);

  const openDiplomacyModal = () => {
    if (advancingTurnRef.current || (battleModalOpen && battleModalLocked)) return;
    closeAllOverlays();
    setDiplomacyModalOpen(true);
  };

  const closeDiplomacyModal = useCallback(() => {
    setDiplomacyStatus({ kind: "", message: "" });
    setDiplomacyModalOpen(false);
  }, []);

  const openSandboxBattleModal = () => {
    if (advancingTurnRef.current || (battleModalOpen && battleModalLocked)) return;
    closeAllOverlays();
    setBattleModalTab("land");
    setBattleModalOpen(true);
  };

  const closeBattleModal = useCallback(() => {
    setBattleModalOpen(false);
    setBattleModalLandInput(null);
    setBattleModalSiegeMeta(null);
    setBattleModalLocked(false);
  }, []);

  const handleBuildStructure = (settlementId: string, buildingKind: BuildingKind) => {
    if (advancingTurnRef.current) return;
    const cmd: GameCommand = {
      type: "START_CONSTRUCTION",
      factionId: activeFactionId,
      settlementId,
      action: "BUILD",
      buildingKind
    };
    if (queueMpCommand(cmd, (kind, message) => setConstructionMessage({ kind, message }))) {
      return;
    }
    try {
      const res = applyLocalCommand(cmd);
      stateGenRef.current += 1;
      setGameState(res.state);
      setConstructionMessage({
        kind: "ok",
        message: res.events[0]?.message ?? "Construction queued"
      });
    } catch (err) {
      setConstructionMessage({
        kind: "err",
        message: err instanceof Error ? err.message : String(err)
      });
    }
  };

  const handleUpgradeStructure = (settlementId: string, buildingKind: BuildingKind) => {
    if (advancingTurnRef.current) return;
    const cmd: GameCommand = {
      type: "START_CONSTRUCTION",
      factionId: activeFactionId,
      settlementId,
      action: "UPGRADE_BUILDING",
      buildingKind
    };
    if (queueMpCommand(cmd, (kind, message) => setConstructionMessage({ kind, message }))) {
      return;
    }
    try {
      const res = applyLocalCommand(cmd);
      stateGenRef.current += 1;
      setGameState(res.state);
      setConstructionMessage({
        kind: "ok",
        message: res.events[0]?.message ?? "Upgrade queued"
      });
    } catch (err) {
      setConstructionMessage({
        kind: "err",
        message: err instanceof Error ? err.message : String(err)
      });
    }
  };

  const handleUpgradeHall = (settlementId: string) => {
    if (advancingTurnRef.current) return;
    const cmd: GameCommand = {
      type: "START_CONSTRUCTION",
      factionId: activeFactionId,
      settlementId,
      action: "UPGRADE_HALL"
    };
    if (queueMpCommand(cmd, (kind, message) => setConstructionMessage({ kind, message }))) {
      return;
    }
    try {
      const res = applyLocalCommand(cmd);
      stateGenRef.current += 1;
      setGameState(res.state);
      setConstructionMessage({
        kind: "ok",
        message: res.events[0]?.message ?? "Hold upgrade queued"
      });
    } catch (err) {
      setConstructionMessage({
        kind: "err",
        message: err instanceof Error ? err.message : String(err)
      });
    }
  };

  const handleCancelConstruction = (settlementId: string, buildingKind: BuildingKind | undefined) => {
    if (advancingTurnRef.current) return;
    const cmd: GameCommand = {
      type: "CANCEL_CONSTRUCTION",
      factionId: activeFactionId,
      settlementId,
      ...(buildingKind ? { buildingKind } : {})
    };
    if (queueMpCommand(cmd, (kind, message) => setConstructionMessage({ kind, message }))) {
      return;
    }
    try {
      const res = applyLocalCommand(cmd);
      stateGenRef.current += 1;
      setGameState(res.state);
      setConstructionMessage({
        kind: "ok",
        message: res.events[0]?.message ?? "Construction cancelled"
      });
    } catch (err) {
      setConstructionMessage({
        kind: "err",
        message: err instanceof Error ? err.message : String(err)
      });
    }
  };

  const handleRecruit = (settlementId: string, regimentType: RecruitableRegimentKind, count: number, warbandId?: string) => {
    if (advancingTurnRef.current) return;
    const targetWarbandId =
      warbandId ??
      selectedWarband?.id ??
      gameState.warbands.find(
        (w) =>
          w.factionId === activeFactionId &&
          w.commander !== undefined &&
          !w.embarked &&
          hexDistance(w.coord, gameState.settlements.find((s) => s.id === settlementId)?.coord ?? w.coord) <= 1
      )?.id;
    if (!targetWarbandId) {
      setConstructionMessage({
        kind: "err",
        message: "Select or move a Lord-led warband next to this hold to recruit units."
      });
      return;
    }
    const cmd: GameCommand = {
      type: "RECRUIT_REGIMENT",
      factionId: activeFactionId,
      warbandId: targetWarbandId,
      settlementId,
      regimentType,
      count
    };
    if (queueMpCommand(cmd, (kind, message) => setConstructionMessage({ kind, message }))) {
      return;
    }
    try {
      const res = applyLocalCommand(cmd);
      stateGenRef.current += 1;
      setGameState(res.state);
      const msg = res.events[0]?.message ?? "Recruitment started";
      setConstructionMessage({ kind: "ok", message: msg });
      setArmyMessage({ kind: "ok", message: msg });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setConstructionMessage({ kind: "err", message: msg });
      setArmyMessage({ kind: "err", message: msg });
    }
  };

  const handleCancelRecruitment = (warbandId: string, orderId: string) => {
    if (advancingTurnRef.current) return;
    const cmd: GameCommand = {
      type: "CANCEL_RECRUITMENT",
      factionId: activeFactionId,
      warbandId,
      orderId
    };
    if (
      queueMpCommand(cmd, (kind, message) => {
        setConstructionMessage({ kind, message });
        setArmyMessage({ kind, message });
      })
    ) {
      return;
    }
    try {
      const res = applyLocalCommand(cmd);
      stateGenRef.current += 1;
      setGameState(res.state);
      const msg = res.events[0]?.message ?? "Recruitment cancelled";
      setConstructionMessage({ kind: "ok", message: msg });
      setArmyMessage({ kind: "ok", message: msg });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setConstructionMessage({ kind: "err", message: msg });
      setArmyMessage({ kind: "err", message: msg });
    }
  };

  const handleRecruitLord = (settlementId: string, archetype: LordArchetype) => {
    if (advancingTurnRef.current) return;
    const cmd: GameCommand = {
      type: "RECRUIT_LORD",
      factionId: activeFactionId,
      settlementId,
      archetype
    };
    if (queueMpCommand(cmd, (kind, message) => setConstructionMessage({ kind, message }))) {
      return;
    }
    try {
      const prevIds = new Set(gameState.warbands.map((w) => w.id));
      const res = applyLocalCommand(cmd);
      stateGenRef.current += 1;
      setGameState(res.state);
      const created = res.state.warbands.find(
        (w) => w.factionId === activeFactionId && !prevIds.has(w.id)
      );
      if (created) {
        setSelectedWarbandId(created.id);
        setSelectedTile(hexMap.getTile(created.coord) ?? null);
        closeSettlementDrawer();
        setArmyRecruitOpen(true);
      }
      setConstructionMessage({
        kind: "ok",
        message: res.events[0]?.message ?? "Lord recruited"
      });
    } catch (err) {
      setConstructionMessage({
        kind: "err",
        message: err instanceof Error ? err.message : String(err)
      });
    }
  };

  const handleAppointLord = (warbandId: string, settlementId: string, archetype: LordArchetype) => {
    if (advancingTurnRef.current) return;
    const cmd: GameCommand = {
      type: "APPOINT_LORD",
      factionId: activeFactionId,
      warbandId,
      settlementId,
      archetype
    };
    if (
      queueMpCommand(cmd, (kind, message) => {
        setConstructionMessage({ kind, message });
        setArmyMessage({ kind, message });
      })
    ) {
      return;
    }
    try {
      const res = applyLocalCommand(cmd);
      stateGenRef.current += 1;
      setGameState(res.state);
      const msg = res.events[0]?.message ?? "Lord appointed";
      setConstructionMessage({ kind: "ok", message: msg });
      setArmyMessage({ kind: "ok", message: msg });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setConstructionMessage({ kind: "err", message: msg });
      setArmyMessage({ kind: "err", message: msg });
    }
  };

  const handleUnlockLordSkill = (warbandId: string, skillId: LordSkillId) => {
    if (advancingTurnRef.current) return;
    const cmd: GameCommand = {
      type: "UNLOCK_LORD_SKILL",
      factionId: activeFactionId,
      warbandId,
      skillId
    };
    if (
      queueMpCommand(cmd, (kind, message) => {
        setConstructionMessage({ kind, message });
        setArmyMessage({ kind, message });
      })
    ) {
      return;
    }
    try {
      const res = applyLocalCommand(cmd);
      stateGenRef.current += 1;
      setGameState(res.state);
      const msg = res.events[0]?.message ?? "Lord skill unlocked";
      setConstructionMessage({ kind: "ok", message: msg });
      setArmyMessage({ kind: "ok", message: msg });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setConstructionMessage({ kind: "err", message: msg });
      setArmyMessage({ kind: "err", message: msg });
    }
  };

  const handleSetWarbandStance = (warbandId: string, stance: WarbandStance) => {
    if (advancingTurnRef.current) return;
    const cmd: GameCommand = {
      type: "SET_WARBAND_STANCE",
      factionId: activeFactionId,
      warbandId,
      stance
    };
    if (
      queueMpCommand(cmd, (kind, message) => {
        setConstructionMessage({ kind, message });
        setArmyMessage({ kind, message });
      })
    ) {
      return;
    }
    try {
      const res = applyLocalCommand(cmd);
      stateGenRef.current += 1;
      setGameState(res.state);
      const msg = res.events[0]?.message ?? "Stance updated";
      setConstructionMessage({ kind: "ok", message: msg });
      setArmyMessage({ kind: "ok", message: msg });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setConstructionMessage({ kind: "err", message: msg });
      setArmyMessage({ kind: "err", message: msg });
    }
  };

  const handleDisbandRegiment = (warbandId: string, regimentId: string) => {
    if (advancingTurnRef.current) return;
    const cmd: GameCommand = {
      type: "DISBAND_REGIMENT",
      factionId: activeFactionId,
      warbandId,
      regimentId
    };
    if (
      queueMpCommand(cmd, (kind, message) => {
        setConstructionMessage({ kind, message });
        setArmyMessage({ kind, message });
      })
    ) {
      return;
    }
    try {
      const res = applyLocalCommand(cmd);
      stateGenRef.current += 1;
      setGameState(res.state);
      if (!res.state.warbands.some((w) => w.id === warbandId)) {
        setSelectedWarbandId(null);
        setArmyRecruitOpen(false);
        setLordSkillModalWarbandId(null);
      }
      const msg = res.events[0]?.message ?? "Regiment disbanded";
      setConstructionMessage({ kind: "ok", message: msg });
      setArmyMessage({ kind: "ok", message: msg });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setConstructionMessage({ kind: "err", message: msg });
      setArmyMessage({ kind: "err", message: msg });
    }
  };

  const handleJumpToArmyRecruit = (warbandId: string) => {
    const wb =
      orderState.warbands.find((w) => w.id === warbandId) ??
      gameState.warbands.find((w) => w.id === warbandId);
    if (!wb) return;
    closeSettlementDrawer();
    setSelectedWarbandId(wb.id);
    setSelectedTile(hexMap.getTile(wb.coord) ?? null);
    setArmyRecruitOpen(true);
  };

  const handleSetSiegeRations = (settlementId: string, policy: RationingPolicy) => {
    if (advancingTurnRef.current) return;
    const cmd: GameCommand = {
      type: "SET_SIEGE_RATIONS",
      factionId: activeFactionId,
      settlementId,
      policy
    };
    if (queueMpCommand(cmd, (kind, message) => setConstructionMessage({ kind, message }))) {
      return;
    }
    try {
      const res = applyLocalCommand(cmd);
      stateGenRef.current += 1;
      setGameState(res.state);
      setConstructionMessage({
        kind: "ok",
        message: res.events[0]?.message ?? "Rationing updated"
      });
    } catch (err) {
      setConstructionMessage({
        kind: "err",
        message: err instanceof Error ? err.message : String(err)
      });
    }
  };

  const handleStartSiege = (warbandId: string, settlementId: string) => {
    if (advancingTurnRef.current) return;
    const cmd: GameCommand = {
      type: "START_SIEGE",
      factionId: activeFactionId,
      warbandId,
      settlementId
    };
    if (
      queueMpCommand(cmd, (kind, message) => {
        setMoveFeedback(message);
        setSiegeFeedback({ kind, message });
      })
    ) {
      return;
    }
    try {
      const res = applyLocalCommand(cmd);
      stateGenRef.current += 1;
      setGameState(res.state);
      const msg = res.events.map((e) => e.message).join(" · ") || "Siege begun";
      setMoveFeedback(msg);
      setSiegeFeedback({ kind: "ok", message: msg });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setMoveFeedback(msg);
      setSiegeFeedback({ kind: "err", message: msg });
    }
  };

  const handlePillageSettlement = (warbandId: string, settlementId: string) => {
    if (advancingTurnRef.current) return;
    const cmd: GameCommand = {
      type: "PILLAGE_SETTLEMENT",
      factionId: activeFactionId,
      warbandId,
      settlementId
    };
    if (
      queueMpCommand(cmd, (kind, message) => {
        setMoveFeedback(message);
        setSiegeFeedback({ kind, message });
      })
    ) {
      return;
    }
    try {
      const res = applyLocalCommand(cmd);
      stateGenRef.current += 1;
      setGameState(res.state);
      const msg = res.events.map((e) => e.message).join(" · ") || "Settlement pillaged";
      setMoveFeedback(msg);
      setSiegeFeedback({ kind: "ok", message: msg });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setMoveFeedback(msg);
      setSiegeFeedback({ kind: "err", message: msg });
    }
  };

  const runVillageCommand = (cmd: GameCommand): void => {
    if (advancingTurnRef.current) return;
    if (
      queueMpCommand(cmd, (kind, message) => {
        setMoveFeedback(message);
        setSiegeFeedback({ kind, message });
      })
    ) {
      return;
    }
    try {
      const res = applyLocalCommand(cmd);
      stateGenRef.current += 1;
      setGameState(res.state);
      pendingTurnEventsRef.current = [...pendingTurnEventsRef.current, ...res.events];
      const msg = res.events.map((e) => e.message).join(" · ") || "Done";
      setMoveFeedback(msg);
      setSiegeFeedback({ kind: "ok", message: msg });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setMoveFeedback(msg);
      setSiegeFeedback({ kind: "err", message: msg });
    }
  };

  const coalitionLeaderId = getCoalitionLeader(gameState);

  const handleVillageAction = (action: VillageInteraction, warbandId: string, villageId: string) => {
    const base = { factionId: activeFactionId, warbandId, villageId };
    const command: GameCommand =
      action === "RAID"
        ? { type: "RAID_VILLAGE", ...base }
        : action === "CAPTURE"
          ? { type: "CAPTURE_VILLAGE", ...base }
          : action === "RAZE"
            ? { type: "RAZE_VILLAGE", ...base }
            : { type: "DEMAND_TRIBUTE", ...base };
    runVillageCommand(command);
  };

  const handleFoundSettlement = (warbandId: string, settlementId: string) => {
    runVillageCommand({ type: "FOUND_SETTLEMENT", factionId: activeFactionId, warbandId, settlementId });
  };

  const handleStartExpedition = (
    warbandId: string,
    kind: "RAID" | "EXPLORE",
    targetSettlementId?: string
  ) => {
    if (advancingTurnRef.current) return;
    const cmd: GameCommand = {
      type: "START_EXPEDITION",
      factionId: activeFactionId,
      warbandId,
      kind,
      ...(kind === "RAID" && targetSettlementId !== undefined ? { targetSettlementId } : {})
    };
    if (
      queueMpCommand(cmd, (kind, message) => {
        setExpeditionFeedback({ kind, message });
      })
    ) {
      return;
    }
    try {
      const res = applyLocalCommand(cmd);
      stateGenRef.current += 1;
      setGameState(res.state);
      setExpeditionFeedback({ kind: "ok", message: "Expedition set. It resolves at end of turn." });
    } catch (err) {
      setExpeditionFeedback({ kind: "err", message: err instanceof Error ? err.message : String(err) });
    }
  };

  const handleStartVoyage = (warbandId: string, destination: VoyageDestination) => {
    if (advancingTurnRef.current) return;
    const cmd: GameCommand = { type: "START_VOYAGE", factionId: activeFactionId, warbandId, destination };
    if (
      queueMpCommand(cmd, (kind, message) => {
        setExpeditionFeedback({ kind, message });
      })
    ) {
      return;
    }
    try {
      const res = applyLocalCommand(cmd);
      stateGenRef.current += 1;
      setGameState(res.state);
      setVoyageDestination("");
      setMoveFeedback(res.events[0]?.message ?? "Voyage started");
    } catch (err) {
      setExpeditionFeedback({ kind: "err", message: err instanceof Error ? err.message : String(err) });
    }
  };

  const handleHoldAction = (cmd: GameCommand) => {
    if (advancingTurnRef.current) return;
    if (queueMpCommand(cmd, (kind, message) => setConstructionMessage({ kind, message }))) {
      return;
    }
    try {
      const res = applyLocalCommand(cmd);
      stateGenRef.current += 1;
      setGameState(res.state);
      setConstructionMessage({ kind: "ok", message: res.events[0]?.message ?? "Done" });
    } catch (err) {
      setConstructionMessage({ kind: "err", message: err instanceof Error ? err.message : String(err) });
    }
  };

  const handleCancelExpedition = (warbandId: string) => {
    if (advancingTurnRef.current) return;
    const cmd: GameCommand = { type: "CANCEL_EXPEDITION", factionId: activeFactionId, warbandId };
    if (
      queueMpCommand(cmd, (kind, message) => {
        setExpeditionFeedback({ kind, message });
      })
    ) {
      return;
    }
    try {
      const res = applyLocalCommand(cmd);
      stateGenRef.current += 1;
      setGameState(res.state);
      setExpeditionFeedback({ kind: "ok", message: "Expedition cancelled." });
    } catch (err) {
      setExpeditionFeedback({ kind: "err", message: err instanceof Error ? err.message : String(err) });
    }
  };

  const toggleReorganiseRegiment = (warbandId: string, regimentId: string) => {
    setReorganiseSelection((prev) => {
      const current = prev?.warbandId === warbandId ? prev.regimentIds : [];
      const regimentIds = current.includes(regimentId)
        ? current.filter((id) => id !== regimentId)
        : [...current, regimentId];
      return { warbandId, regimentIds };
    });
  };

  const handleReorganiseCommand = (
    cmd: GameCommand,
    onApplied: (res: TurnResult) => void
  ) => {
    if (advancingTurnRef.current) return;
    const onFeedback = (kind: "ok" | "err", message: string) => {
      setMoveFeedback(message);
      if (kind === "ok") setReorganiseSelection(null);
    };
    if (queueMpCommand(cmd, onFeedback)) {
      return;
    }
    try {
      const res = applyLocalCommand(cmd);
      stateGenRef.current += 1;
      setGameState(res.state);
      setReorganiseSelection(null);
      onApplied(res);
    } catch (err) {
      setMoveFeedback(err instanceof Error ? err.message : String(err));
    }
  };

  const handleSplitWarband = (warband: Warband, regimentIds: readonly string[], to: AxialCoord) => {
    handleReorganiseCommand(
      { type: "SPLIT_WARBAND", factionId: activeFactionId, warbandId: warband.id, regimentIds, to },
      (res) => setMoveFeedback(res.events[0]?.message ?? "Warband split")
    );
  };

  const handleTransferRegiments = (from: Warband, to: Warband, regimentIds: readonly string[]) => {
    handleReorganiseCommand(
      {
        type: "TRANSFER_REGIMENTS",
        factionId: activeFactionId,
        fromWarbandId: from.id,
        toWarbandId: to.id,
        regimentIds
      },
      (res) => {
        setMoveFeedback(res.events[0]?.message ?? "Regiments transferred");
        if (!res.state.warbands.some((w) => w.id === from.id)) {
          setWarbandMarchOrder(from.id, null);
          setSelectedWarbandId(to.id);
          setSelectedTile(hexMap.getTile(to.coord) ?? null);
        }
      }
    );
  };

  const handleToggleWarbandDrill = (warband: Warband) => {
    if (advancingTurnRef.current) return;
    const cmd: GameCommand = {
      type: "SET_WARBAND_DRILL",
      factionId: activeFactionId,
      warbandId: warband.id,
      enabled: !warband.fieldDrill
    };
    if (queueMpCommand(cmd, (_kind, message) => setMoveFeedback(message))) {
      return;
    }
    try {
      const res = applyLocalCommand(cmd);
      stateGenRef.current += 1;
      setGameState(res.state);
      setMoveFeedback(res.events[0]?.message ?? "Field Drill updated");
    } catch (err) {
      setMoveFeedback(err instanceof Error ? err.message : String(err));
    }
  };

  const handleUnlockTradition = (nodeId: TraditionId) => {
    if (advancingTurnRef.current) return;
    const cmd: GameCommand = {
      type: "UNLOCK_TRADITION",
      factionId: activeFactionId,
      nodeId
    };
    if (queueMpCommand(cmd, (kind, message) => setProgressionStatus({ kind, message }))) {
      return;
    }
    try {
      const res = applyLocalCommand(cmd);
      stateGenRef.current += 1;
      setGameState(res.state);
      setProgressionStatus({
        kind: "ok",
        message: res.events[0]?.message ?? "Tradition unlocked"
      });
      persistAutoSave(res.state);
    } catch (err) {
      setProgressionStatus({
        kind: "err",
        message: err instanceof Error ? err.message : String(err)
      });
    }
  };

  const handleUnlockScience = (nodeId: ScienceId) => {
    if (advancingTurnRef.current) return;
    const cmd: GameCommand = {
      type: "UNLOCK_SCIENCE",
      factionId: activeFactionId,
      nodeId
    };
    if (queueMpCommand(cmd, (kind, message) => setProgressionStatus({ kind, message }))) {
      return;
    }
    try {
      const res = applyLocalCommand(cmd);
      stateGenRef.current += 1;
      setGameState(res.state);
      setProgressionStatus({
        kind: "ok",
        message: res.events[0]?.message ?? "Science researched"
      });
      persistAutoSave(res.state);
    } catch (err) {
      setProgressionStatus({
        kind: "err",
        message: err instanceof Error ? err.message : String(err)
      });
    }
  };

  const handleSelectCult = (cult: Exclude<NorseCultFocus, "NONE">) => {
    if (advancingTurnRef.current) return;
    const cmd: GameCommand = {
      type: "SET_CULT_FOCUS",
      factionId: activeFactionId,
      cult
    };
    if (queueMpCommand(cmd, (kind, message) => setReligionStatus({ kind, message }))) {
      return;
    }
    try {
      const res = applyLocalCommand(cmd);
      stateGenRef.current += 1;
      setGameState(res.state);
      setReligionStatus({
        kind: "ok",
        message: res.events[0]?.message ?? "Cult focus updated"
      });
      persistAutoSave(res.state);
    } catch (err) {
      setReligionStatus({
        kind: "err",
        message: err instanceof Error ? err.message : String(err)
      });
    }
  };

  const handleChooseFaithPath = (faithPath: ChosenFaithPath) => {
    if (advancingTurnRef.current) return;
    const pendingCrisis = humanFaction?.pendingDilemmas.find(
      (p) => p.dilemmaId === "CHRISTIAN_ARRIVAL"
    );
    const cmd: GameCommand = pendingCrisis
      ? {
          type: "RESOLVE_DILEMMA",
          factionId: activeFactionId,
          instanceId: pendingCrisis.instanceId,
          optionId: CHRISTIAN_ARRIVAL_OPTION_BY_FAITH[faithPath]
        }
      : {
          type: "CHOOSE_FAITH_PATH",
          factionId: activeFactionId,
          faithPath
        };
    if (queueMpCommand(cmd, (kind, message) => setReligionStatus({ kind, message }))) {
      return;
    }
    try {
      const res = applyLocalCommand(cmd);
      stateGenRef.current += 1;
      setGameState(res.state);
      setReligionStatus({
        kind: "ok",
        message: res.events[res.events.length - 1]?.message ?? "Faith path chosen"
      });
      persistAutoSave(res.state);
    } catch (err) {
      setReligionStatus({
        kind: "err",
        message: err instanceof Error ? err.message : String(err)
      });
    }
  };

  const handleResolveDilemma = (instanceId: string, optionId: string) => {
    if (advancingTurnRef.current) return;
    const cmd: GameCommand = {
      type: "RESOLVE_DILEMMA",
      factionId: activeFactionId,
      instanceId,
      optionId
    };
    if (queueMpCommand(cmd, (kind, message) => setDilemmaStatus({ kind, message }))) {
      return;
    }
    try {
      const res = applyLocalCommand(cmd);
      stateGenRef.current += 1;
      setGameState(res.state);
      setDilemmaStatus({
        kind: "ok",
        message: res.events[res.events.length - 1]?.message ?? "Dilemma resolved"
      });
      persistAutoSave(res.state);
    } catch (err) {
      setDilemmaStatus({
        kind: "err",
        message: err instanceof Error ? err.message : String(err)
      });
    }
  };

  const handleProposeTreaty = (targetFactionId: FactionId, treaty: ProposalTreatyKind) => {
    if (advancingTurnRef.current) return;
    const cmd: GameCommand = {
      type: "PROPOSE_TREATY",
      factionId: activeFactionId,
      targetFactionId,
      treaty
    };
    if (queueMpCommand(cmd, (kind, message) => setDiplomacyStatus({ kind, message }))) {
      return;
    }
    try {
      const res = applyLocalCommand(cmd);
      stateGenRef.current += 1;
      setGameState(res.state);
      setDiplomacyStatus({
        kind: "ok",
        message: res.events[res.events.length - 1]?.message ?? "Treaty proposed"
      });
      persistAutoSave(res.state);
    } catch (err) {
      setDiplomacyStatus({
        kind: "err",
        message: err instanceof Error ? err.message : String(err)
      });
    }
  };

  const handleRespondTreaty = (proposalId: string, accept: boolean) => {
    if (advancingTurnRef.current) return;
    const cmd: GameCommand = {
      type: "RESPOND_TREATY",
      factionId: activeFactionId,
      proposalId,
      accept
    };
    if (queueMpCommand(cmd, (kind, message) => setDiplomacyStatus({ kind, message }))) {
      return;
    }
    try {
      const res = applyLocalCommand(cmd);
      stateGenRef.current += 1;
      setGameState(res.state);
      setDiplomacyStatus({
        kind: "ok",
        message:
          res.events[res.events.length - 1]?.message ??
          (accept ? "Treaty accepted" : "Treaty rejected")
      });
      persistAutoSave(res.state);
    } catch (err) {
      setDiplomacyStatus({
        kind: "err",
        message: err instanceof Error ? err.message : String(err)
      });
    }
  };

  const handleDeclareWar = (targetFactionId: FactionId) => {
    if (advancingTurnRef.current) return;
    const cmd: GameCommand = {
      type: "DECLARE_WAR",
      factionId: activeFactionId,
      targetFactionId
    };
    if (queueMpCommand(cmd, (kind, message) => setDiplomacyStatus({ kind, message }))) {
      return;
    }
    try {
      const res = applyLocalCommand(cmd);
      stateGenRef.current += 1;
      setGameState(res.state);
      setDiplomacyStatus({
        kind: "ok",
        message: res.events.map((e) => e.message).join(" · ") || "War declared"
      });
      persistAutoSave(res.state);
    } catch (err) {
      setDiplomacyStatus({
        kind: "err",
        message: err instanceof Error ? err.message : String(err)
      });
    }
  };

  const handleBreakTreaty = (targetFactionId: FactionId, treaty: BreakableTreatyKind) => {
    if (advancingTurnRef.current) return;
    const cmd: GameCommand = {
      type: "BREAK_TREATY",
      factionId: activeFactionId,
      targetFactionId,
      treaty
    };
    if (queueMpCommand(cmd, (kind, message) => setDiplomacyStatus({ kind, message }))) {
      return;
    }
    try {
      const res = applyLocalCommand(cmd);
      stateGenRef.current += 1;
      setGameState(res.state);
      setDiplomacyStatus({
        kind: "ok",
        message: res.events[res.events.length - 1]?.message ?? "Treaty broken"
      });
      persistAutoSave(res.state);
    } catch (err) {
      setDiplomacyStatus({
        kind: "err",
        message: err instanceof Error ? err.message : String(err)
      });
    }
  };

  const handleExecuteCovertOp = (
    targetFactionId: FactionId,
    targetSettlementId: string,
    mission: CovertMissionKind,
    thirdFactionId?: FactionId
  ) => {
    if (advancingTurnRef.current) return;
    const cmd: GameCommand = {
      type: "EXECUTE_COVERT_OP",
      factionId: activeFactionId,
      targetFactionId,
      targetSettlementId,
      mission,
      ...(thirdFactionId ? { thirdFactionId } : {})
    };
    if (queueMpCommand(cmd, (kind, message) => setDiplomacyStatus({ kind, message }))) {
      return;
    }
    try {
      const res = applyLocalCommand(cmd);
      stateGenRef.current += 1;
      setGameState(res.state);
      const lastReport = res.state.covertLog[res.state.covertLog.length - 1];
      setDiplomacyStatus({
        kind: lastReport?.succeeded ? "ok" : "err",
        message: res.events.map((e) => e.message).join(" · ") || "Covert operation resolved"
      });
      persistAutoSave(res.state);
    } catch (err) {
      setDiplomacyStatus({
        kind: "err",
        message: err instanceof Error ? err.message : String(err)
      });
    }
  };

  const handleBuildSiegeEquipment = (siegeId: string, equipment: SiegeEquipmentKind) => {
    if (advancingTurnRef.current || (battleModalOpen && battleModalLocked)) return;
    const cmd: GameCommand = {
      type: "BUILD_SIEGE_EQUIPMENT",
      factionId: activeFactionId,
      siegeId,
      equipment
    };
    if (
      queueMpCommand(cmd, (kind, message) => {
        setMoveFeedback(message);
        setSiegeFeedback({ kind, message });
      })
    ) {
      return;
    }
    try {
      const res = applyLocalCommand(cmd);
      stateGenRef.current += 1;
      setGameState(res.state);
      const msg = res.events[0]?.message ?? "Siege equipment built";
      setMoveFeedback(msg);
      setSiegeFeedback({ kind: "ok", message: msg });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setMoveFeedback(msg);
      setSiegeFeedback({ kind: "err", message: msg });
    }
  };

  const handleLiftSiege = (siegeId: string) => {
    if (advancingTurnRef.current || (battleModalOpen && battleModalLocked)) return;
    const cmd: GameCommand = {
      type: "LIFT_SIEGE",
      factionId: activeFactionId,
      siegeId
    };
    if (
      queueMpCommand(cmd, (kind, message) => {
        setMoveFeedback(message);
        setSiegeFeedback({ kind, message });
      })
    ) {
      return;
    }
    try {
      const res = applyLocalCommand(cmd);
      stateGenRef.current += 1;
      setGameState(res.state);
      const msg = res.events[0]?.message ?? "Siege lifted";
      setMoveFeedback(msg);
      setSiegeFeedback({ kind: "ok", message: msg });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setMoveFeedback(msg);
      setSiegeFeedback({ kind: "err", message: msg });
    }
  };

  const handleOpenSiegeAssault = (siege: SiegeState) => {
    if (advancingTurnRef.current || (battleModalOpen && battleModalLocked)) return;
    if (isMpMatch) {
      const msg = "Live tactical siege battles are disabled in P2P multiplayer";
      setMoveFeedback(msg);
      setSiegeFeedback({ kind: "err", message: msg });
      return;
    }
    try {
      const target = gameState.settlements.find((s) => s.id === siege.settlementId);
      if (!hasSiegeDefenders(gameState, siege)) {
        const besieger = gameState.warbands.find((w) => w.id === siege.besiegerWarbandId);
        if (!besieger) {
          throw new Error(`Besieger warband ${siege.besiegerWarbandId} not found`);
        }
        const unopposedResult: LandBattleResult = {
          winner: "ATTACKER",
          ticks: 0,
          skippedOpeningVolley: false,
          attackerCasualties: 0,
          defenderCasualties: 0,
          attackers: besieger.regiments
            .filter((r) => r.count > 0)
            .slice(0, 12)
            .map((r) => ({
              id: r.id,
              remainingCount: Math.min(r.count, r.maxCount),
              remainingStaminaBp: 10_000,
              remainingMoraleBp: 10_000,
              kills: 0,
              xpGained: 0,
              routed: false
            })),
          defenders: [],
          frames: []
        };
        const assaultCmd: GameCommand = {
          type: "RESOLVE_SIEGE_ASSAULT",
          factionId: activeFactionId,
          siegeId: siege.id,
          result: unopposedResult,
          isSallyOut: false
        };
        const res = applyLocalCommand(assaultCmd);
        stateGenRef.current += 1;
        setGameState(res.state);
        const msg =
          res.events[res.events.length - 1]?.message ??
          `Claimed undefended ${target?.name ?? siege.settlementId}`;
        setMoveFeedback(msg);
        setSiegeFeedback({ kind: "ok", message: msg });
        persistAutoSave(res.state);
        return;
      }
      const input = buildSiegeAssaultInput(
        gameState,
        siege,
        hexMap,
        "WEDGE_CHARGE",
        "SHIELD_WALL"
      );
      closeAllOverlays();
      setBattleModalLandInput(applyBotBattlePlan(recallDeployment(input), 1, botPersonalityOf(target?.factionId)));
      setBattleModalSiegeMeta({
        siegeId: siege.id,
        label: `Assault: ${target?.name ?? siege.settlementId}`,
        isSallyOut: false,
        river: !!(target && hexMap.getTile(target.coord)?.riverEdges)
      });
      setBattleModalLocked(false);
      setBattleModalTab("land");
      setBattleModalOpen(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setMoveFeedback(msg);
      setSiegeFeedback({ kind: "err", message: msg });
    }
  };

  const botPersonalityOf = (factionId: string | undefined): BotPersonality =>
    gameState.factions.find((f) => f.id === factionId)?.botPersonality ?? "STEADFAST_BUILDER";

  const handleOpenSiegeSallyOut = (siege: SiegeState) => {
    if (advancingTurnRef.current || (battleModalOpen && battleModalLocked)) return;
    if (isMpMatch) {
      const msg = "Live tactical siege battles are disabled in P2P multiplayer";
      setConstructionMessage({ kind: "err", message: msg });
      setSiegeFeedback({ kind: "err", message: msg });
      return;
    }
    try {
      const target = gameState.settlements.find((s) => s.id === siege.settlementId);
      const input = buildSiegeSallyOutInput(
        gameState,
        siege,
        hexMap,
        "WEDGE_CHARGE",
        "SHIELD_WALL"
      );
      closeAllOverlays();
      setBattleModalLandInput(applyBotBattlePlan(recallDeployment(input), 1, botPersonalityOf(siege.besiegerFactionId)));
      setBattleModalSiegeMeta({
        siegeId: siege.id,
        label: `Sally Out: ${target?.name ?? siege.settlementId}`,
        isSallyOut: true,
        river: !!(target && hexMap.getTile(target.coord)?.riverEdges)
      });
      setBattleModalLocked(false);
      setBattleModalTab("land");
      setBattleModalOpen(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setConstructionMessage({ kind: "err", message: msg });
      setSiegeFeedback({ kind: "err", message: msg });
    }
  };

  const handleOpenFieldAttack = (attacker: Warband, defender: Warband) => {
    if (advancingTurnRef.current || (battleModalOpen && battleModalLocked)) return;
    const enemyName = gameState.factions.find((f) => f.id === defender.factionId)?.name ?? defender.factionId;
    try {
      if (isMpMatch) {
        const outcome = validateAndQueueMpCommand({
          type: "ATTACK_WARBAND",
          factionId: activeFactionId,
          attackerWarbandId: attacker.id,
          defenderWarbandId: defender.id
        });
        setMoveFeedback(outcome.ok ? `Attack on ${enemyName} queued. It resolves when the turn ends.` : outcome.message);
        return;
      }
      const input = applyBotBattlePlan(
        recallDeployment(buildWarbandBattleInput(gameState, attacker.id, defender.id, hexMap)),
        1,
        botPersonalityOf(defender.factionId)
      );
      closeAllOverlays();
      setBattleModalLandInput(input);
      setBattleModalSiegeMeta({
        label: `Field battle: ${enemyName}`,
        attackerWarbandId: attacker.id,
        defenderWarbandId: defender.id
      });
      setBattleModalLocked(false);
      setBattleModalTab("land");
      setBattleModalOpen(true);
    } catch (err) {
      setMoveFeedback(err instanceof Error ? err.message : String(err));
    }
  };

  const handleCommitSiegeBattle = (
    result: LandBattleResult
  ): { readonly ok: boolean; readonly message?: string } => {
    if (advancingTurnRef.current) {
      return { ok: false, message: "Turn advance in progress" };
    }
    if (!battleModalSiegeMeta) {
      return { ok: false, message: "No active siege battle context" };
    }
    try {
      const assaultCmd: GameCommand =
        "siegeId" in battleModalSiegeMeta
          ? {
              type: "RESOLVE_SIEGE_ASSAULT",
              factionId: activeFactionId,
              siegeId: battleModalSiegeMeta.siegeId,
              result,
              isSallyOut: battleModalSiegeMeta.isSallyOut
            }
          : {
              type: "APPLY_WARBAND_BATTLE",
              factionId: activeFactionId,
              attackerWarbandId: battleModalSiegeMeta.attackerWarbandId,
              defenderWarbandId: battleModalSiegeMeta.defenderWarbandId,
              result
            };
      if (isMpMatch && mpSnapshot.session) {
        const outcome = validateAndQueueMpCommand(assaultCmd);
        setSiegeFeedback({ kind: outcome.ok ? "ok" : "err", message: outcome.message });
        return outcome;
      }
      const res = applyLocalCommand(assaultCmd);
      stateGenRef.current += 1;
      setGameState(res.state);
      const msg = res.events[res.events.length - 1]?.message ?? "Battle outcome applied";
      setMoveFeedback(msg);
      setSiegeFeedback({ kind: "ok", message: msg });
      setBattleModalOpen(false);
      setBattleModalLandInput(null);
      setBattleModalSiegeMeta(null);
      setBattleModalLocked(false);
      persistAutoSave(res.state);
      return { ok: true, message: msg };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setSiegeFeedback({ kind: "err", message: msg });
      return { ok: false, message: msg };
    }
  };

  const applyLoadedState = (
    decoded: DecodedSaveFile,
    sourceLabel: string,
    map: HexMap = hexMap
  ): boolean => {
    const loaded = decoded.state;
    const headerMapId = decoded.header.mapId;
    if (isMpMatch) {
      setSaveStatus({
        kind: "err",
        message: "Leave multiplayer match before loading a single-player save"
      });
      return false;
    }
    if (loaded.mapId !== map.id || (headerMapId !== undefined && headerMapId !== map.id)) {
      setSaveStatus({
        kind: "err",
        message: `Incompatible save: map '${loaded.mapId}' does not match active map '${map.id}'`
      });
      return false;
    }
    if (!loaded.factions.some((f) => f.id === activeFactionId)) {
      setSaveStatus({
        kind: "err",
        message: `Incompatible save: missing player faction '${activeFactionId}'`
      });
      return false;
    }
    setTurnReportLog(EMPTY_TURN_REPORT_LOG);
    for (const settlement of loaded.settlements) {
      const tile = map.getTile(settlement.coord);
      if (!tile || tile.terrain !== "SETTLEMENT") {
        setSaveStatus({
          kind: "err",
          message: `Incompatible save: settlement '${settlement.name}' at (${settlement.coord.q}, ${settlement.coord.r}) is invalid on active map`
        });
        return false;
      }
    }
    for (const warband of loaded.warbands) {
      const tile = map.getTile(warband.coord);
      const tileValid =
        tile !== undefined &&
        (warband.embarked
          ? isTileValidForMode(tile, warband.fleetMode)
          : isLandPassable(tile));
      if (!tileValid) {
        setSaveStatus({
          kind: "err",
          message: `Incompatible save: warband '${warband.name}' at (${warband.coord.q}, ${warband.coord.r}) is invalid on active map`
        });
        return false;
      }
    }
    stateGenRef.current += 1;
    loadedFogRef.current = decoded.sightMemory ? { villages: loaded.villages, memory: decoded.sightMemory } : null;
    setMatchNonce((n) => n + 1);
    closeAllOverlays();
    setSiegeFeedback({ kind: "", message: "" });
    setGameState(loaded);
    const loadedOrder = decoded.marchOrder;
    setMarchOrders(
      loadedOrder &&
        loaded.warbands.some((w) => w.id === loadedOrder.warbandId && w.factionId === activeFactionId)
        ? { [loadedOrder.warbandId]: loadedOrder }
        : {}
    );
    setTargetTile(null);
    setMoveFeedback("");
    setSelectedWarbandId(null);
    setSelectedTile(null);
    setSaveStatus({
      kind: "ok",
      message: `Loaded ${sourceLabel} (Turn ${loaded.turn} · ${formatCalendarLabel(
        loaded.season,
        monthInSeasonFor(loaded.monthIndex),
        loaded.year
      )})`
    });
    setScreen("game");
    return true;
  };

  const handleDownloadSave = () => {
    if (advancingTurnRef.current) return;
    const sim = simRef.current;
    if (!sim) {
      setSaveStatus({ kind: "err", message: "WASM save codec not ready yet" });
      return;
    }
    try {
      const sealed =
        isMpMatch && mpSnapshot.session
          ? encodeSaveFile(sim, gameState, {
              mode: "mp",
              turnHashChain: mpSnapshot.session.turnHashChain
            })
          : encodeSpSave(sim, gameState);
      downloadSaveBytes(
        sealed,
        `raventide-turn-${gameState.turn}-${gameState.season.toLowerCase()}.raventide`
      );
      if (!isMpMatch) {
        persistAutoSave(gameState, sealed);
      }
      setSaveStatus({
        kind: "ok",
        message: `Saved encrypted .raventide (${sealed.byteLength} bytes)`
      });
    } catch (err) {
      setSaveStatus({
        kind: "err",
        message: err instanceof Error ? err.message : String(err)
      });
    }
  };

  const handleUploadSaveFile = async (ev: ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    ev.target.value = "";
    if (advancingTurnRef.current || (battleModalOpen && battleModalLocked)) return;
    if (!file) return;
    if (isMpMatch) {
      setSaveStatus({
        kind: "err",
        message: "Leave multiplayer match before loading a single-player save"
      });
      return;
    }
    const sim = simRef.current;
    if (!sim) {
      setSaveStatus({ kind: "err", message: "WASM save codec not ready yet" });
      return;
    }
    const snapshotGen = stateGenRef.current;
    try {
      const bytes = await readUploadedFileBytes(file);
      if (advancingTurnRef.current || stateGenRef.current !== snapshotGen) return;
      const decoded = decodeSaveFile(sim, bytes, { expectedMode: "sp" });
      applyLoadedState(decoded, file.name);
    } catch (err) {
      if (advancingTurnRef.current || stateGenRef.current !== snapshotGen) return;
      setSaveStatus({
        kind: "err",
        message: err instanceof Error ? err.message : "Save file corrupted or tampered"
      });
    }
  };

  const handleLoadAutoSave = async () => {
    if (advancingTurnRef.current || (battleModalOpen && battleModalLocked)) return;
    if (isMpMatch) {
      setSaveStatus({
        kind: "err",
        message: "Leave multiplayer match before loading a single-player save"
      });
      return;
    }
    const sim = simRef.current;
    if (!sim) {
      setSaveStatus({ kind: "err", message: "WASM save codec not ready yet" });
      return;
    }
    const snapshotGen = stateGenRef.current;
    try {
      await autoSaveChainRef.current;
      const stored = await readAutoSave();
      if (advancingTurnRef.current || stateGenRef.current !== snapshotGen) return;
      if (!stored) {
        setSaveStatus({ kind: "err", message: "No IndexedDB auto-save found" });
        return;
      }
      const targetMapDef = stored.mapJson !== undefined ? parseMapJson(stored.mapJson) : activeMapDef;
      const targetHexMap = targetMapDef === activeMapDef ? hexMap : HexMap.fromDefinition(targetMapDef);
      const builtin = getBuiltinMap(targetHexMap.id);
      const fingerprintMatches =
        stored.meta.mapId === targetHexMap.id &&
        (stored.meta.mapFingerprint === undefined
          ? builtin !== undefined && targetMapDef === builtin
          : stored.meta.mapFingerprint === sha256Hex(serializeMapJson(targetMapDef)));
      if (!fingerprintMatches) {
        setSaveStatus({
          kind: "err",
          message: `Incompatible auto-save: stored map does not match active map '${hexMap.name}'`
        });
        return;
      }
      const decoded = decodeSaveFile(sim, stored.bytes, { expectedMode: "sp" });
      if (
        applyLoadedState(decoded, "Auto-Save", targetHexMap) &&
        targetMapDef !== activeMapDef &&
        sha256Hex(serializeMapJson(targetMapDef)) !== activeMapFingerprint
      ) {
        setActiveMapDef(targetMapDef);
      }
    } catch (err) {
      if (advancingTurnRef.current || stateGenRef.current !== snapshotGen) return;
      setSaveStatus({
        kind: "err",
        message: err instanceof Error ? err.message : "Auto-save corrupted or tampered"
      });
    }
  };

  const handleFocusStart = (slot: number) => {
    const start = hexMap.starts.find((s) => s.slot === slot);
    if (!start) return;
    const tile = hexMap.getTile(start) ?? null;
    setSelectedTile(tile);
    setTargetTile(null);
    setMoveFeedback("");
    const friendlyHere = gameState.warbands.find(
      (w) => w.factionId === activeFactionId && axialEquals(w.coord, start)
    );
    setSelectedWarbandId(friendlyHere ? friendlyHere.id : null);
    sceneRef.current?.focusStart(start);
  };

  const handleSelectWarbandChip = (wb: Warband) => {
    const tile = hexMap.getTile(wb.coord) ?? null;
    setSelectedWarbandId(wb.id);
    setSelectedTile(tile);
    setTargetTile(null);
    setMoveFeedback("");
    sceneRef.current?.focusHex(wb.coord);
  };

  const handleMarchSelected = () => {
    if (advancingTurnRef.current) return;
    if (!activeWarband || !targetTile) return;
    executeWarbandMove(activeWarband, targetTile, { partial: true });
  };

  // Reactive music mode for tactical battles vs world map
  useEffect(() => {
    musicPlayer.setMode(battleModalOpen ? "battle" : "world");
  }, [battleModalOpen]);

  // SFX cues on turn advance, victory, and newly opened dilemmas
  const prevTurnForSfxRef = useRef<number>(gameState.turn);
  useEffect(() => {
    if (gameState.turn > prevTurnForSfxRef.current) {
      sfxPlayer.play("turn");
    }
    prevTurnForSfxRef.current = gameState.turn;
  }, [gameState.turn]);

  useEffect(() => {
    if (pendingVictory) sfxPlayer.play("victory");
  }, [pendingVictory]);

  useEffect(() => {
    if (dilemmaModalOpen) sfxPlayer.play("dilemma");
  }, [dilemmaModalOpen]);

  const targetKeyHandlerRef = useRef<(ev: KeyboardEvent) => void>(() => {});
  targetKeyHandlerRef.current = (ev: KeyboardEvent) => {
    const modalOpen = isModalDialogOpen();
    if (ev.key === "Escape") {
      if (modalOpen) return;
      setTargetTile(null);
      if (activeWarband) sceneRef.current?.setKeyboardCursor(activeWarband.coord);
      return;
    }
    if (ev.key !== "Enter" || !marchPlan || modalOpen || ownsActivationKeys(ev.target)) return;
    const cursor = sceneRef.current?.getKeyboardCursor() ?? null;
    if (cursor && cursor.q === targetTile?.q && cursor.r === targetTile?.r) {
      ev.preventDefault();
      handleMarchSelected();
    }
  };

  const hasTargetTile = targetTile !== null;
  useEffect(() => {
    if (!hasTargetTile) return;
    const onKeyDown = (ev: KeyboardEvent): void => targetKeyHandlerRef.current(ev);
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [hasTargetTile]);

  // Global gameplay shortcuts: Tab cycles idle warbands, Ctrl+Enter / Cmd+Enter ends turn
  const shortcutRef = useRef<(ev: KeyboardEvent) => void>(() => {});
  shortcutRef.current = (ev: KeyboardEvent) => {
    if (screen !== "game" || isModalDialogOpen() || advancingTurnRef.current) return;
    const tag = ev.target instanceof HTMLElement ? ev.target.tagName : "";
    const inEditable = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
    if (inEditable) return;
    if ((ev.ctrlKey || ev.metaKey) && ev.key === "Enter" && !isMpMatch) {
      if (!(battleModalOpen && battleModalLocked)) {
        ev.preventDefault();
        void handleAdvanceSeason();
      }
      return;
    }
    if (ev.key === "Tab" && !ev.ctrlKey && !ev.metaKey && !ev.altKey && ev.target === document.body) {
      const idle = orderState.warbands.filter(
        (w) =>
          w.factionId === activeFactionId &&
          w.remainingMp > 0 &&
          !w.fieldDrill &&
          !w.expedition &&
          !gameState.sieges.some((sg) => sg.besiegerWarbandId === w.id)
      );
      if (idle.length === 0) return;
      ev.preventDefault();
      const idx = idle.findIndex((w) => w.id === selectedWarbandId);
      const next = idle[(idx + (ev.shiftKey ? idle.length - 1 : 1)) % idle.length]!;
      handleSelectWarbandChip(next);
    }
  };
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent): void => shortcutRef.current(ev);
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const inspectedTile = cursorTile ?? selectedTile;
  const selectedSpec = inspectedTile ? TERRAIN_SPECS[inspectedTile.terrain] : null;
  const riverCount = inspectedTile ? countRiverEdges(inspectedTile.riverEdges) : 0;
  const effectivePathModeLabel = formatMovementModeLabel(effectivePathMode);

  const selectedVisibilityLabel = useMemo(() => {
    if (!inspectedTile) return null;
    const idx = hexMap.getTileIndex(inspectedTile.q, inspectedTile.r);
    if (idx === -1) return "UNEXPLORED";
    return visibilityTierLabel(playerVisibility.tiers[idx] ?? 0);
  }, [inspectedTile, hexMap, playerVisibility]);

  const isSelectedUnexplored = fogEnabled && selectedVisibilityLabel === "UNEXPLORED";

  const shownSieges = useMemo(
    () =>
      gameState.sieges.filter((sg) => {
        const target = gameState.settlements.find((s) => s.id === sg.settlementId);
        if (sg.besiegerFactionId === activeFactionId || target?.factionId === activeFactionId) return true;
        if (!fogEnabled) return true;
        const idx = target ? hexMap.getTileIndex(target.coord.q, target.coord.r) : -1;
        return idx !== -1 && playerVisibility.tiers[idx] === VISIBILITY_VISIBLE;
      }),
    [gameState.sieges, gameState.settlements, activeFactionId, fogEnabled, hexMap, playerVisibility]
  );

  const ownerNameOf = (factionId: FactionId): string =>
    gameState.factions.find((f) => f.id === factionId)?.name ?? factionId;

  const activeWarbandStats = useMemo(
    () =>
      activeWarband
        ? buildWarbandSummary(activeWarband, {
            owner: ownerNameOf(activeWarband.factionId),
            viewerFactionId: activeFactionId,
            visible: true,
            faction: gameState.factions.find((f) => f.id === activeWarband.factionId),
            stealthed: isWarbandStealthed(hexMap, activeWarband),
            season: gameState.season
          })
        : null,
    [activeWarband, activeFactionId, hexMap, gameState]
  );

  const activeWarbandObserver = useMemo(() => {
    if (!activeWarband) return null;
    const wbFaction = gameState.factions.find((f) => f.id === activeWarband.factionId);
    return computeWarbandObserver(
      hexMap,
      activeWarband,
      wbFaction ? computeFactionVisionBonus(wbFaction) : 0
    );
  }, [activeWarband, hexMap, gameState.factions]);

  const activeWarbandTraining: {
    readonly status: WarbandTrainingStatus;
    readonly label: string;
    readonly tone: "active" | "idle" | "decay";
  } | null = useMemo(() => {
    if (!activeWarband || !humanFaction || activeWarband.factionId !== activeFactionId) {
      return null;
    }
    const status = getWarbandTrainingStatus(
      activeWarband,
      humanFaction,
      gameState.settlements,
      gameState.sieges
    );
    if (status.source === "MEAD_HALL") {
      return {
        status,
        label: `Training (Mead Hall · Cap ${status.capXp})`,
        tone: "active"
      };
    }
    if (status.source === "TRAINING_YARD") {
      return {
        status,
        label: `Training (Yard · Cap ${status.capXp})`,
        tone: "active"
      };
    }
    if (status.source === "FIELD_DRILL") {
      return {
        status,
        label: `Field Drill (Cap ${status.capXp} · Decay Halted)`,
        tone: "active"
      };
    }
    const decayGraceTurns = computeFactionDecayGraceTurns(humanFaction);
    const hasDecayingRegiment = activeWarband.regiments.some((reg) => {
      const floor = reg.peakRank >= 4 ? VETERAN_MUSCLE_MEMORY_FLOOR_XP : 0;
      return reg.turnsSinceCombat > decayGraceTurns && reg.xp > floor;
    });
    if (hasDecayingRegiment) {
      return { status, label: "Decaying!", tone: "decay" };
    }
    const hasDecayNextTurn = activeWarband.regiments.some((reg) => {
      const floor = reg.peakRank >= 4 ? VETERAN_MUSCLE_MEMORY_FLOOR_XP : 0;
      return reg.turnsSinceCombat === decayGraceTurns && reg.xp > floor;
    });
    if (hasDecayNextTurn) {
      return { status, label: "Decay Next Turn", tone: "decay" };
    }
    const maxIdleTurns = activeWarband.regiments.reduce(
      (max, reg) => Math.max(max, reg.turnsSinceCombat),
      0
    );
    if (maxIdleTurns >= decayGraceTurns) {
      return { status, label: "Idle (No Decay)", tone: "idle" };
    }
    return {
      status,
      label: `Idle (${maxIdleTurns}/${decayGraceTurns}t grace)`,
      tone: "idle"
    };
  }, [activeWarband, activeFactionId, humanFaction, gameState.settlements, gameState.sieges]);

  const getResourceDeltas = useMemo(() => {
    let cached: ReturnType<typeof computeResourceDeltas> | null = null;
    return () => {
      cached ??= computeResourceDeltas(
        incomeProjectionState(gameState, activeFactionId, hexMap, fogEnabled ? playerVisibility : null),
        activeFactionId,
        hexMap
      );
      return cached;
    };
  }, [gameState, activeFactionId, hexMap, fogEnabled, playerVisibility]);
  const undoTooltip =
    undoTopCommand !== undefined && canUndo
      ? `Undo: ${undoLabel(undoTopCommand)}${undoPlan?.commands.some((c) => c.type === "MOVE_WARBAND") ? " (warband moves are kept)" : ""}`
      : "Nothing to undo this turn";
  const incomingProposalCount = gameState.diplomaticProposals.filter(
    (p) => p.toFactionId === activeFactionId
  ).length;
  const faithLabel = humanFaction
    ? humanFaction.religion.faithPath === "NORSE_TRADITIONAL"
      ? humanFaction.religion.cultFocus === "NONE"
        ? "Choose Cult"
        : CULT_SPECS[humanFaction.religion.cultFocus].label
      : FAITH_PATH_SPECS[humanFaction.religion.faithPath].label
    : "";
  const navDisabled = advancingTurn || !humanFaction || (battleModalOpen && battleModalLocked);

  const toggleBandPanel = (panel: "army" | "holds") => {
    setBandPanel((prev) => (prev === panel ? null : panel));
  };
  const closeBandPanel = useCallback(() => {
    const trigger = bandPanel ? document.querySelector<HTMLElement>(`[data-testid="band-btn-${bandPanel}"]`) : null;
    setBandPanel(null);
    trigger?.focus();
  }, [bandPanel]);
  useEffect(() => {
    if (bandPanel === null) return;
    document.querySelector<HTMLElement>('[data-testid="band-panel-heading"]')?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      const panel = document.querySelector('[data-testid="band-panel"]');
      if (event.key === "Escape" && panel?.contains(document.activeElement)) closeBandPanel();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [bandPanel, closeBandPanel]);

  const showHexInspector = inspectedTile !== null && openSettlementId === null;
  const clearInspectorSelection = () => {
    setSelectedTile(null);
    setSelectedWarbandId(null);
    setTargetTile(null);
  };

  return (
    <div className="app-shell">
      <TopBand
        turnLabel={`Turn ${gameState.turn} · ${formatCalendarLabel(gameState.season, monthInSeasonFor(gameState.monthIndex), gameState.year)}`}
        seasonEffect={SEASON_MODIFIERS[gameState.season].label}
        resources={humanFaction?.treasury ?? { timber: 0, iron: 0, stone: 0, silver: 0 }}
        thralls={gameState.settlements
          .filter((s) => s.factionId === activeFactionId)
          .reduce((sum, s) => sum + s.thralls, 0)}
        getDeltas={getResourceDeltas}
        incomeKey={`${matchNonce}:${activeFactionId}`}
        incomeBeforeTribute={excludesTribute(gameState, activeFactionId)}
        renown={humanFaction?.renown ?? 0}
        renownTarget={gameState.victoryRules.sagaOfRenown ? gameState.victoryRules.renownTarget : null}
        victoryRows={buildVictoryProgressRows(gameState, humanFaction?.id ?? "")}
        research={humanFaction?.research ?? 0}
        researchPerTurn={researchPerTurn}
        undo={{ disabled: !canUndo, tooltip: undoTooltip, onClick: handleUndo }}
        advance={
          isMpMatch
            ? null
            : {
                label: advancingTurn ? "Resolving Bots..." : "End turn",
                busy: advancingTurn,
                disabled: advancingTurn || (battleModalOpen && battleModalLocked),
                onClick: () => void handleAdvanceSeason()
              }
        }
        army={(() => {
          const totalLordSp = orderState.warbands
            .filter((w) => w.factionId === activeFactionId)
            .reduce((sum, w) => sum + (w.commander?.skillPoints ?? 0), 0);
          return {
            label: "Army",
            status: totalLordSp > 0 ? `${totalLordSp} Lord skill ${totalLordSp === 1 ? "point" : "points"}` : undefined,
            disabled: navDisabled,
            badge:
              totalLordSp > 0 ? (
                <span className="hud-ready-badge" data-testid="army-lord-sp-total">
                  {totalLordSp}
                </span>
              ) : null,
            onClick: () => toggleBandPanel("army")
          };
        })()}
        holds={(() => {
          const pendingDilemmaCount = humanFaction?.pendingDilemmas.length ?? 0;
          const besiegedOwnCount = gameState.sieges.filter((sg) =>
            gameState.settlements.some((s) => s.id === sg.settlementId && s.factionId === activeFactionId)
          ).length;
          const holdAlerts = pendingDilemmaCount + besiegedOwnCount;
          return {
            label: "Holds",
            status:
              holdAlerts > 0
                ? [
                    pendingDilemmaCount > 0
                      ? `${pendingDilemmaCount} ${pendingDilemmaCount === 1 ? "dilemma" : "dilemmas"}`
                      : "",
                    besiegedOwnCount > 0 ? `${besiegedOwnCount} besieged` : ""
                  ]
                    .filter(Boolean)
                    .join(", ")
                : undefined,
            disabled: navDisabled,
            badge:
              holdAlerts > 0 ? (
                <span className="hud-ready-badge" data-testid="holds-alert-count">
                  {holdAlerts}
                </span>
              ) : null,
            onClick: () => toggleBandPanel("holds")
          };
        })()}
        progression={{
          label: "Progression",
          status: totalReadyProgressions > 0 ? `${totalReadyProgressions} ready` : undefined,
          disabled: navDisabled,
          badge:
            totalReadyProgressions > 0 ? (
              <span className="hud-ready-badge" data-testid="progression-ready-count">
                {totalReadyProgressions}
              </span>
            ) : null,
          onClick: openProgressionModal
        }}
        religion={{
          label: "Faith",
          name: humanFaction ? `Faith: ${faithLabel}` : undefined,
          disabled: navDisabled,
          status:
            humanFaction?.religion.christianArrivalTriggered &&
            humanFaction.religion.faithPath === "NORSE_TRADITIONAL"
              ? "faith crisis"
              : undefined,
          badge:
            humanFaction?.religion.christianArrivalTriggered &&
            humanFaction.religion.faithPath === "NORSE_TRADITIONAL" ? (
              <span className="hud-ready-badge" data-testid="faith-crisis-badge">
                !
              </span>
            ) : null,
          onClick: openReligionModal
        }}
        diplomacy={{
          label: "Diplomacy",
          status: incomingProposalCount > 0 ? `${incomingProposalCount} proposals waiting` : undefined,
          disabled: navDisabled,
          badge:
            incomingProposalCount > 0 ? (
              <span className="hud-ready-badge" data-testid="diplomacy-proposal-count">
                {incomingProposalCount}
              </span>
            ) : null,
          onClick: openDiplomacyModal
        }}
        saveMenu={
          <>
            <button
              type="button"
              className="hud-chip"
              data-testid="save-file-btn"
              disabled={advancingTurn || wasmStatus !== "ready"}
              onClick={handleDownloadSave}
            >
              Save game file
            </button>
            <button
              type="button"
              className="hud-chip"
              data-testid="load-file-trigger-btn"
              disabled={
                isMpMatch ||
                advancingTurn ||
                wasmStatus !== "ready" ||
                (battleModalOpen && battleModalLocked)
              }
              onClick={() => fileInputRef.current?.click()}
            >
              Load .raventide
            </button>
            <button
              type="button"
              className="hud-chip"
              data-testid="load-autosave-btn"
              disabled={
                isMpMatch ||
                advancingTurn ||
                wasmStatus !== "ready" ||
                !autoSaveMeta ||
                (battleModalOpen && battleModalLocked)
              }
              onClick={() => void handleLoadAutoSave()}
              title={
                isMpMatch
                  ? "Leave multiplayer match before loading a single-player save"
                  : autoSaveMeta
                    ? `Restore Turn ${autoSaveMeta.turn} (${formatCalendarLabel(autoSaveMeta.season as Season, monthInSeasonFor(autoSaveMeta.monthIndex), autoSaveMeta.year)})`
                    : "No auto-save stored yet"
              }
            >
              Auto-Save{autoSaveMeta ? ` T${autoSaveMeta.turn}` : ""}
            </button>
            {saveStatus.message && (
              <div className={`hud-save-status ${saveStatus.kind}`} data-testid="save-status">
                {saveStatus.message}
              </div>
            )}
          </>
        }
        settingsMenu={
          <>
            <button
              type="button"
              className="hud-chip"
              data-testid="grid-mode-btn"
              onClick={() => {
                const next = cycleHexGridMode(hexGridMode);
                sceneRef.current?.setHexGridMode(next);
              }}
              title="Cycle Hex Grid Border (G)"
            >
              Grid: {hexGridMode === "bold" ? "Bold" : hexGridMode === "subtle" ? "Subtle" : "Off"}
            </button>
            <button
              type="button"
              className="hud-chip"
              data-testid="band-main-menu-btn"
              disabled={mpSnapshot.mode !== "idle"}
              title={
                mpSnapshot.mode !== "idle"
                  ? "Leave the multiplayer room before returning to the main menu"
                  : "Return to the main menu"
              }
              onClick={handleReturnToMainMenu}
            >
              Main Menu
            </button>
            {(import.meta.env.DEV ||
              webglStatus === "error" ||
              wasmStatus === "error" ||
              new URLSearchParams(window.location.search).has("debug")) && (
              <DebugDetails
                wasmStatus={wasmStatus}
                wasmDetails={wasmDetails}
                webglStatus={webglStatus}
                webglDetails={webglDetails}
                fowSummary={fowSummary}
                stateHash={stateHash}
              />
            )}
            <button
              type="button"
              className="hud-btn-secondary hud-progression-btn"
              data-testid="open-multiplayer-btn"
              disabled={advancingTurn || (battleModalOpen && battleModalLocked)}
              title="Host or join a peer-to-peer WebRTC simultaneous multiplayer match"
              onClick={() => openMultiplayerModal()}
            >
              <span>Multiplayer</span>
              {mpSnapshot.mode === "lobby" && (
                <span className="hud-ready-badge" data-testid="mp-nav-badge">
                  Lobby ({mpSnapshot.lobbyPeers.filter((p) => p.connected).length})
                </span>
              )}
              {mpSnapshot.mode === "in_match" && mpSnapshot.session && (
                <span className="hud-ready-badge" data-testid="mp-nav-badge">
                  {mpSnapshot.session.phase === "DESYNCED"
                    ? "DESYNC"
                    : `T${mpSnapshot.session.turn}`}
                </span>
              )}
            </button>

            <button
              type="button"
              className="hud-btn-secondary"
              data-testid="open-battle-sim-btn"
              disabled={advancingTurn || wasmStatus !== "ready" || (battleModalOpen && battleModalLocked)}
              title="Open the deterministic Rust/WASM land & naval battle simulator"
              onClick={openSandboxBattleModal}
            >
              Tactical Battle Simulator
            </button>

            <div className="hud-chip-row">
              <button
                type="button"
                className="hud-btn-secondary"
                style={{ flex: 1 }}
                data-testid="open-map-editor-btn"
                disabled={advancingTurn || (battleModalOpen && battleModalLocked)}
                title="Paint terrain, elevation, rivers, harbors, and start positions in the Map Editor"
                onClick={() => openMapEditorModal(activeMapDef)}
              >
                Map Editor
              </button>
            </div>
            <button
              type="button"
              className="hud-chip"
              data-testid="camera-controls-toggle"
              aria-pressed={showCameraControls}
              onClick={toggleCameraControls}
            >
              Camera buttons
            </button>
            <MusicSettingsPanel />
          </>
        }
      />
      {pendingVictory && (
        <VictoryOverlay
          victory={pendingVictory}
          winnerName={
            gameState.factions.find((f) => f.id === pendingVictory.factionId)?.name ??
            pendingVictory.factionId
          }
          playerWon={pendingVictory.factionId === humanFaction?.id}
          capitalLost={
            !!humanFaction &&
            !gameState.settlements.some(
              (s) => s.factionId === humanFaction.id && s.isCapital
            )
          }
          summary={(() => {
            const holdingsByFaction = new Map<string, number>();
            for (const s of gameState.settlements) {
              if (s.kind === undefined) {
                holdingsByFaction.set(s.factionId, (holdingsByFaction.get(s.factionId) ?? 0) + 1);
              }
            }
            const summary: VictoryCampaignSummary = {
              yearsReigned: Math.max(1, gameState.year),
              holdsHeld: holdingsByFaction.get(activeFactionId) ?? 0,
              renown: humanFaction?.renown ?? 0,
              faithLabel,
              standings: [...gameState.factions]
                .sort(
                  (a, b) =>
                    (holdingsByFaction.get(b.id) ?? 0) - (holdingsByFaction.get(a.id) ?? 0) ||
                    b.renown - a.renown
                )
                .map((f) => ({
                  name: f.name,
                  holds: holdingsByFaction.get(f.id) ?? 0,
                  renown: f.renown,
                  isPlayer: f.id === activeFactionId
                }))
            };
            return summary;
          })()}
          onKeepPlaying={dismissVictory}
          onMainMenu={handleReturnToMainMenu}
        />
      )}
      <input
        ref={fileInputRef}
        type="file"
        accept=".raventide,application/octet-stream"
        data-testid="load-file-input"
        style={{ display: "none" }}
        onChange={(e) => void handleUploadSaveFile(e)}
      />
      <div className="canvas-host" ref={canvasHostRef} data-testid="canvas-host" />

      <FirstTurnGuide
        turn={gameState.turn}
        step={firstTurnStep({
          holdOpen: openSettlement !== null,
          warbandSelected: selectedWarbandId !== null,
          hasOrders: turnOrders.length > 0,
          hasMarched:
            turnOrders.some((command) => command.type === "MOVE_WARBAND") ||
            factionHasMarched(gameState, turnStart.state, activeFactionId)
        })}
        holdName={
          openSettlement?.name ??
          (humanFaction
            ? (gameState.settlements.find((s) => s.factionId === humanFaction.id && s.isCapital)
                ?.name ?? humanFaction.name)
            : "")
        }
        victoryRules={gameState.victoryRules}
      />
      <TurnReport
        log={turnReportLog}
        onChange={setTurnReportLog}
        onResolveDilemma={humanFaction && humanFaction.pendingDilemmas.length > 0 ? openDilemmaModal : undefined}
      />
      {bandPanel !== null && (
        <aside className="hud-panel hud-left" data-testid="band-panel">
          <div className="band-panel-head">
            <span className="hud-section-title" tabIndex={-1} data-testid="band-panel-heading">
              {bandPanel === "army" ? "Army" : "Holds"}
            </span>
            <button
              type="button"
              className="band-panel-close"
              data-testid="band-panel-close"
              aria-label="Close panel"
              onClick={closeBandPanel}
            >
              ×
            </button>
          </div>
          {bandPanel === "army" && (
            <>
          <div className="hud-section-label">Clan Warbands (Click to Command)</div>
          <div className="hud-warband-list">
            {friendlyWarbands.map((wb) => {
              const stealthed = isWarbandStealthed(hexMap, wb);
              const isActive = wb.id === selectedWarbandId;
              const chipStats = buildWarbandSummary(wb, {
                owner: ownerNameOf(wb.factionId),
                viewerFactionId: activeFactionId,
                visible: true,
                faction: activeFactionState ?? undefined,
                stealthed,
                season: gameState.season
              });
              return (
                <Tooltip
                  key={wb.id}
                  content={chipStats ? <WarbandSummary summary={chipStats} /> : null}
                >
                  <button
                    type="button"
                    className={`hud-warband-btn ${isActive ? "active" : ""}`}
                    data-testid={`warband-btn-${wb.id}`}
                    onClick={() => handleSelectWarbandChip(wb)}
                  >
                    <span className="hud-wb-name">
                      {wb.name}
                      {wb.commander ? ` · Lv ${wb.commander.level}` : ""}
                      {wb.commander && wb.commander.skillPoints > 0 ? ` (+${wb.commander.skillPoints} SP)` : ""}
                      {wb.embarked ? " · Sea" : stealthed ? " · Ambush" : ""}
                    </span>
                    <span className="hud-wb-mp">
                      {(wb.remainingMp / MOVE_COST_SCALE).toFixed(1)}/
                      {(
                        computeSeasonalWarbandMaxMp(
                          wb,
                          gameState.season,
                          activeFactionState ?? undefined
                        ) /
                        MOVE_COST_SCALE
                      ).toFixed(1)}{" "}
                      MP
                    </span>
                  </button>
                </Tooltip>
              );
            })}
          </div>

          {gameState.voyages.some((v) => v.factionId === activeFactionId) && (
            <>
              <div className="hud-section-label">Voyages</div>
              <div className="hud-warband-list" data-testid="voyage-list">
                {gameState.voyages
                  .filter((v) => v.factionId === activeFactionId)
                  .map((voyage) => (
                    <div key={voyage.id} className="hud-warband-btn" data-testid={`voyage-status-${voyage.id}`}>
                      <span className="hud-wb-name">{voyage.warband.name} · Away</span>
                      <span className="hud-wb-mp">
                        {VOYAGE_DESTINATION_SPECS[voyage.destination].label},{" "}
                        {Math.max(0, voyage.returnTurn - gameState.turn)} turns left
                      </span>
                    </div>
                  ))}
              </div>
            </>
          )}
          {shownSieges.length > 0 && (
            <>
              <div className="hud-section-label">Active Sieges</div>
              <div className="hud-warband-list" data-testid="active-sieges-list">
                {shownSieges.map((sg) => {
                  const target = gameState.settlements.find((s) => s.id === sg.settlementId);
                  const ramSpec = SIEGE_EQUIPMENT_SPECS.RAM;
                  const towerSpec = SIEGE_EQUIPMENT_SPECS.TOWER;
                  const ramMax = getEffectiveSiegeEquipmentMaxCount("RAM", humanFaction ?? undefined);
                  const towerMax = getEffectiveSiegeEquipmentMaxCount("TOWER", humanFaction ?? undefined);
                  const ramCost = computeEffectiveSiegeEquipmentCost("RAM", humanFaction ?? undefined);
                  const towerCost = computeEffectiveSiegeEquipmentCost("TOWER", humanFaction ?? undefined);
                  const siegeCraftBonus = humanFaction
                    ? computeFactionSiegeRamBonus(humanFaction)
                    : 0;
                  const plannedSiege = orderState.sieges.find((s) => s.id === sg.id);
                  const shownSiege = plannedSiege ?? sg;
                  const canBuildRam =
                    humanFaction !== null &&
                    plannedSiege !== undefined &&
                    plannedSiege.rams < ramMax &&
                    orderTreasury !== undefined && canAfford(orderTreasury, ramCost);
                  const canBuildTower =
                    humanFaction !== null &&
                    plannedSiege !== undefined &&
                    plannedSiege.towers < towerMax &&
                    orderTreasury !== undefined && canAfford(orderTreasury, towerCost);
                  const besiegerWb = gameState.warbands.find((w) => w.id === sg.besiegerWarbandId);
                  const assaultedThisTurn =
                    target !== undefined && target.lastAssaultedTurn === gameState.turn;
                  const targetHasDefenders = hasSiegeDefenders(gameState, sg);
                  const canAssault =
                    (!targetHasDefenders || wasmStatus === "ready") &&
                    !assaultedThisTurn &&
                    besiegerWb !== undefined &&
                    besiegerWb.remainingMp > 0;
                  return (
                    <div key={sg.id} className="regiment-order-row" data-testid={`siege-card-${sg.id}`}>
                      <div className="building-name">
                        Siege of {target?.name ?? sg.settlementId} ({sg.turnsUnderSiege}{" "}
                        {sg.turnsUnderSiege === 1 ? "turn" : "turns"})
                      </div>
                      <div className="building-meta">
                        Rams {shownSiege.rams}/{ramMax} · Towers {shownSiege.towers}/{towerMax} ·{" "}
                        {sg.coastalBlockaded ? "Blockaded" : "Smuggling"}
                      </div>
                      {target && target.gateSabotagedUntilTurn > gameState.turn && (
                        <div
                          className="drill-pill decay"
                          data-testid={`siege-gate-sabotaged-${sg.id}`}
                          style={{ marginTop: 4, textAlign: "left" }}
                        >
                          Gates Sabotaged (-{GATE_SABOTAGE_FORT_PENALTY_PCT}% Fort until T
                          {target.gateSabotagedUntilTurn})
                        </div>
                      )}
                      {sg.besiegerFactionId === activeFactionId && (
                        <div className="hud-chip-row">
                          <button
                            type="button"
                            className="hud-chip"
                            data-testid={`build-ram-${sg.id}`}
                            disabled={
                              advancingTurn || !canBuildRam || (battleModalOpen && battleModalLocked)
                            }
                            title={`Cost: ${formatCost(ramCost)} (-${ramSpec.fortReductionPct + siegeCraftBonus}% fort)`}
                            onClick={() => handleBuildSiegeEquipment(sg.id, "RAM")}
                          >
                            +Ram <CostList cost={ramCost} have={orderTreasury} />
                          </button>
                          <button
                            type="button"
                            className="hud-chip"
                            data-testid={`build-tower-${sg.id}`}
                            disabled={
                              advancingTurn ||
                              !canBuildTower ||
                              (battleModalOpen && battleModalLocked)
                            }
                            title={`Cost: ${formatCost(towerCost)} (-${towerSpec.fortReductionPct + siegeCraftBonus}% fort)`}
                            onClick={() => handleBuildSiegeEquipment(sg.id, "TOWER")}
                          >
                            +Tower <CostList cost={towerCost} have={orderTreasury} />
                          </button>
                          <button
                            type="button"
                            className="hud-chip"
                            data-testid={`assault-siege-${sg.id}`}
                            disabled={
                              advancingTurn || !canAssault || (battleModalOpen && battleModalLocked)
                            }
                            title={
                              assaultedThisTurn
                                ? "Already assaulted this turn"
                                : !besiegerWb || besiegerWb.remainingMp <= 0
                                  ? "Besieger has no remaining MP"
                                  : undefined
                            }
                            onClick={() => handleOpenSiegeAssault(sg)}
                          >
                            {targetHasDefenders ? "Assault" : "Claim Undefended Hold"}
                          </button>
                          <button
                            type="button"
                            className="hud-chip"
                            data-testid={`lift-siege-${sg.id}`}
                            disabled={advancingTurn || (battleModalOpen && battleModalLocked)}
                            onClick={() => handleLiftSiege(sg.id)}
                          >
                            Lift
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              {siegeFeedback.message && (
                <div
                  className={`hud-save-status ${siegeFeedback.kind}`}
                  data-testid="siege-feedback"
                >
                  {siegeFeedback.message}
                </div>
              )}
            </>
          )}

            </>
          )}
          {bandPanel === "holds" && (
            <>
          {humanSettlements.length > 0 && (
            <>
              <div className="hud-section-label">Clan Settlements</div>
              <div className="hud-warband-list">
                {humanSettlements.map((s) => (
                  <HoldCard
                    key={s.id}
                    settlement={s}
                    disabled={advancingTurn || (battleModalOpen && battleModalLocked)}
                    onOpen={() => openSettlementDrawer(s.id)}
                  />
                ))}
              </div>
            </>
          )}

          {knownVillages.length > 0 && (
            <>
              <div className="hud-section-label">Villages</div>
              <div className="hud-warband-list">
                {knownVillages.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      className="hud-warband-btn"
                      data-testid={`focus-village-${v.id}`}
                      onClick={() => sceneRef.current?.focusStart(v.coord)}
                    >
                      <span className="hud-wb-name">
                        {v.name}
                        {v.tributaryOf !== undefined && " · tributary"}
                      </span>
                      {v.population !== undefined && <span className="hud-wb-mp">{v.population} people</span>}
                    </button>
                  ))}
              </div>
            </>
          )}

          {!humanDefeated && (
            <>
              <div className="hud-section-label">Start Holds</div>
              <div className="hud-muted">Jump the camera to a clan's starting hold.</div>
              <div className="hud-chip-row">
                {hexMap.starts.map((s) => (
                  <button
                    key={s.slot}
                    type="button"
                    className="hud-chip"
                    data-testid={`focus-start-${s.slot}`}
                    onClick={() => handleFocusStart(s.slot)}
                  >
                    {s.name}
                  </button>
                ))}
              </div>
            </>
          )}

          {humanFaction &&
            (humanFaction.pendingDilemmas.length > 0 ||
              gameState.delayedConsequences.some((c) => c.factionId === humanFaction.id)) && (
              <button
                type="button"
                className={`hud-btn-secondary hud-progression-btn ${humanFaction.pendingDilemmas.length > 0 ? "hud-dilemma-alert" : ""}`}
                data-testid="open-dilemma-btn"
                disabled={advancingTurn || (battleModalOpen && battleModalLocked)}
                onClick={openDilemmaModal}
              >
                <span>
                  {humanFaction.pendingDilemmas.length > 0
                    ? `Dilemma: ${DILEMMA_BY_ID[humanFaction.pendingDilemmas[0]!.dilemmaId]?.title ?? "Council Event"}`
                    : "Realm Chronicle"}
                </span>
                {humanFaction.pendingDilemmas.length > 0 && (
                  <span className="hud-ready-badge" data-testid="dilemma-pending-count">
                    {humanFaction.pendingDilemmas.length}
                  </span>
                )}
                {humanFaction.pendingDilemmas.length > 0 && (
                  <span data-testid="dilemma-deadline">
                    {formatTurnsLeft(
                      dilemmaTurnsRemaining(humanFaction.pendingDilemmas[0]!, gameState.turn)
                    )}
                  </span>
                )}
              </button>
            )}

            </>
          )}
        </aside>
      )}

      {isMpMatch && mpSnapshot.session && (
        <aside className="hud-panel hud-mp" data-testid="mp-hud-panel">
          {(() => {
          const mpSession = mpSnapshot.session;
          const humanSlots = mpSession.slots.filter((s) => s.controller === "HUMAN");
          const totalHumanSlots = humanSlots.length;
          const nonTargetHumanCount = Math.max(1, totalHumanSlots - 1);
          const votesNeeded = Math.floor(nonTargetHumanCount / 2) + 1;
          const hasSecurityViolation = mpSession.violations.length > 0;
          const votableHumans = humanSlots.filter((slot) => {
            if (slot.factionId === activeFactionId) return false;
            if (slot.connectionState === "DISCONNECTED") return true;
            const hasCommitted = mpSession.committedFactions.includes(slot.factionId);
            const hasRevealed = mpSession.revealedFactions.includes(slot.factionId);
            const hasVotes = (mpSession.botTakeoverVotes[slot.factionId]?.length ?? 0) > 0;
            return (
              hasSecurityViolation ||
              hasVotes ||
              (mpSnapshot.localCommittedThisTurn && (!hasCommitted || !hasRevealed))
            );
          });
          const isDesynced = mpSession.phase === "DESYNCED";
          return (
            <div
              className={`mp-hud-bar ${isDesynced ? "desynced" : ""}`}
              data-testid="mp-hud-bar"
              data-faction-id={activeFactionId}
            >
              <div className="mp-hud-header">
                <span className="mp-hud-title">
                  P2P · {mpSession.roomId}
                </span>
                <span
                  className="mp-hud-clan"
                  data-testid="mp-hud-local-faction"
                >
                  {localMpSlot?.factionName ?? activeFactionId}
                </span>
              </div>
              <div className="hud-row">
                <span>Coordinator</span>
                <span className="hud-value mp-hud-coord-wrap">
                  <span data-testid="mp-hud-coordinator">
                    {mpSession.coordinatorPeerId ?? "None"}
                  </span>
                  {mpSnapshot.isLocalCoordinator && (
                    <span className="hud-badge mp-coordinator-badge">You</span>
                  )}
                </span>
              </div>
              <div className="hud-row">
                <span>Sync Phase</span>
                <span
                  className={`hud-value ${isDesynced ? "err" : "ok"}`}
                  data-testid="mp-hud-phase"
                >
                  {mpSession.phase}
                </span>
              </div>
              <div className="hud-row">
                <span>Commits</span>
                <span className="hud-value" data-testid="mp-hud-commits">
                  {mpSession.committedFactions.length}/{humanSlots.length} Committed
                </span>
              </div>
              <div className="hud-row">
                <span>Hash Chain</span>
                <span
                  className={`hud-value ${isDesynced ? "err" : "ok"}`}
                  data-testid="mp-hud-chain"
                >
                  {isDesynced
                    ? "DESYNC"
                    : `Chain T${mpSession.turnHashChain.length} · Synced`}
                </span>
              </div>
              {mpSnapshot.errorMessage && (
                <div
                  className="hud-save-status err"
                  role="alert"
                  data-testid="mp-hud-error"
                >
                  {mpSnapshot.errorMessage}
                </div>
              )}
              <button
                type="button"
                className="hud-btn mp-hud-commit-btn"
                data-testid="mp-commit-turn-btn"
                disabled={
                  !localIsConnectedHuman ||
                  mpSnapshot.localCommittedThisTurn ||
                  isDesynced ||
                  (battleModalOpen && battleModalLocked)
                }
                onClick={handleMpCommitTurn}
              >
                {!localIsConnectedHuman
                  ? "Bot / Disconnected"
                  : mpSnapshot.localCommittedThisTurn
                    ? `Committed Turn ${mpSession.turn}`
                    : `Commit Turn (MP)${mpQueuedCommands.length > 0 ? ` · ${mpQueuedCommands.length} queued` : ""}`}
              </button>
              {mpQueuedCommands.length > 0 && !mpSnapshot.localCommittedThisTurn && (
                <button
                  type="button"
                  className="hud-btn-secondary"
                  data-testid="mp-hud-clear-queue-btn"
                  disabled={battleModalOpen && battleModalLocked}
                  onClick={handleClearMpQueuedCommands}
                >
                  Clear Queued Orders ({mpQueuedCommands.length})
                </button>
              )}
              {votableHumans.length > 0 && (
                <div className="mp-hud-votes">
                  {votableHumans.map((slot) => {
                    const votes = mpSession.botTakeoverVotes[slot.factionId] ?? [];
                    const alreadyVoted = votes.includes(mpSession.localPeerId);
                    return (
                      <button
                        key={slot.factionId}
                        type="button"
                        className="cam-btn mp-vote-bot-btn mp-hud-vote-btn"
                        data-testid={`mp-hud-vote-bot-${slot.factionId}`}
                        disabled={
                          !localIsConnectedHuman ||
                          alreadyVoted ||
                          isDesynced ||
                          slot.factionId === mpSession.localFactionId
                        }
                        onClick={() =>
                          mpControllerRef.current?.voteBotTakeover(slot.factionId)
                        }
                      >
                        Vote Bot: {slot.factionName} ({votes.length}/{votesNeeded})
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
          })()}
        </aside>
      )}

      {(showHexInspector || activeWarband) && (
      <aside className="hud-panel hud-right" data-testid="hex-inspector">
        <div className="band-panel-head">
          <span className="hud-section-title">{activeWarband ? "Warband" : "Hex"}</span>
          <button
            type="button"
            className="band-panel-close"
            data-testid="inspector-close-btn"
            aria-label="Close inspector"
            onClick={clearInspectorSelection}
          >
            ×
          </button>
        </div>
        {activeWarband && (
          <div className="hud-warband-card" data-testid="warband-panel">
            <div className="hud-row">
              <span>Unit</span>
              <Tooltip
                content={activeWarbandStats ? <WarbandSummary summary={activeWarbandStats} /> : null}
              >
                <span
                  className="hud-value"
                  data-testid="warband-name"
                  tabIndex={0}
                  aria-label={`Warband ${activeWarband.name}`}
                >
                  {activeWarband.name}
                </span>
              </Tooltip>
            </div>
            {activeWarband.commander && (
              <div className="hud-row">
                <span>Lord</span>
                <span className="hud-value" data-testid="warband-lord-name">
                  {activeWarband.commander.name} (Lv {activeWarband.commander.level})
                </span>
              </div>
            )}
            <div className="hud-row">
              <span>Movement</span>
              <span className="hud-value ok" data-testid="warband-mp">
                {(activeWarband.remainingMp / MOVE_COST_SCALE).toFixed(1)} /{" "}
                {(
                  computeSeasonalWarbandMaxMp(
                    activeWarband,
                    gameState.season,
                    gameState.factions.find((f) => f.id === activeWarband.factionId)
                  ) / MOVE_COST_SCALE
                ).toFixed(1)}{" "}
                MP
              </span>
            </div>
            <div className="hud-row">
              <span>Status</span>
              <span className="hud-value" data-testid="warband-status">
                {describeWarbandStatus(activeWarband, isWarbandStealthed(hexMap, activeWarband))}
              </span>
            </div>
            <SessionSection id="units" title={`Units (${activeWarband.regiments.length})`} defaultOpen>
              <div className="hud-regiment-list">
                {activeWarband.regiments.map((reg) => (
                  <RegimentRow
                    key={reg.id}
                    regiment={reg}
                    selector={
                      exchangeOpen &&
                      reorganiseOpen &&
                      plannedWarband?.regiments.some((r) => r.id === reg.id) && (
                        <input
                          type="checkbox"
                          data-testid={`regiment-select-${reg.id}`}
                          aria-label={`Select ${REGIMENT_SPECS[reg.kind].label} to reorganise`}
                          checked={reorganiseIds.includes(reg.id)}
                          disabled={advancingTurn}
                          onChange={() => toggleReorganiseRegiment(activeWarband.id, reg.id)}
                        />
                      )
                    }
                  />
                ))}
              </div>
            </SessionSection>
            <SessionSection id="actions" title="Actions" defaultOpen>
            {unitePartners.map(({ partner, command, block }) => (
              <TargetHighlight key={partner.id} coord={partner.coord} onHighlight={highlightTarget}>
                <button
                  type="button"
                  className="hud-btn-secondary"
                  data-testid={`unite-with-${partner.id}`}
                  disabled={advancingTurn || block !== undefined}
                  title={block ?? `All regiments join ${partner.name}`}
                  onClick={() => handleUniteWarbands(command, partner)}
                >
                  Unite with {partner.name} ({describeTargetPosition(activeWarband.coord, partner.coord)})
                </button>
                {block !== undefined && (
                  <div className="hud-muted" data-testid={`unite-block-${partner.id}`}>
                    {block}
                  </div>
                )}
              </TargetHighlight>
            ))}
            {adjacentEnemyWarbands.map((enemy) => {
              const enemyName =
                gameState.factions.find((f) => f.id === enemy.factionId)?.name ?? enemy.factionId;
              const treaty = isHostileActionBlockedByTreaty(
                gameState.diplomaticRelations,
                activeFactionId,
                enemy.factionId,
                gameState.turn
              );
              const reasons: string[] = [];
              const wbStance = getWarbandStance(activeWarband);
              if (treaty.blocked) reasons.push(treaty.reason ?? "Blocked by active treaty");
              if (!WARBAND_STANCE_SPECS[wbStance].canAttack) {
                reasons.push(
                  wbStance === "FIELD_DRILL"
                    ? "Disable Field Drill before attacking"
                    : `Cannot attack in ${WARBAND_STANCE_SPECS[wbStance].label} stance`
                );
              }
              if (activeWarband.remainingMp <= 0) reasons.push("Requires remaining movement points to attack");
              return (
                <TargetHighlight key={enemy.id} coord={enemy.coord} onHighlight={highlightTarget}>
                <button
                  type="button"
                  className="hud-btn"
                  data-testid="attack-warband-btn"
                  disabled={advancingTurn || reasons.length > 0}
                  title={
                    reasons.length > 0
                      ? reasons.join(" · ")
                      : isMpMatch
                        ? "Auto-resolves when the turn ends. Attacking declares war."
                        : "Opens the battle board. Attacking declares war."
                  }
                  onClick={() => handleOpenFieldAttack(activeWarband, enemy)}
                >
                  Attack {enemyName} warband ({describeTargetPosition(activeWarband.coord, enemy.coord)})
                </button>
                </TargetHighlight>
              );
            })}
            {adjacentBesiegeableSettlement && (() => {
              const siegeDisabledReasons: string[] = [];
              if (hostileTreatyBlock.blocked) {
                siegeDisabledReasons.push(
                  hostileTreatyBlock.reason ?? "Blocked by active treaty"
                );
              }
              const wbStance = getWarbandStance(activeWarband);
              if (!WARBAND_STANCE_SPECS[wbStance].canAttack) {
                siegeDisabledReasons.push(
                  wbStance === "FIELD_DRILL"
                    ? "Disable Field Drill before laying siege"
                    : `Cannot lay siege in ${WARBAND_STANCE_SPECS[wbStance].label} stance`
                );
              }
              if (activeWarband.remainingMp <= 0) {
                siegeDisabledReasons.push("Requires remaining movement points to lay siege");
              }
              if (adjacentBesiegeableSettlement.lastPillagedTurn === gameState.turn) {
                siegeDisabledReasons.push(
                  `Cannot lay siege to ${adjacentBesiegeableSettlement.name} on the same turn it was pillaged`
                );
              }
              const siegeDisabledTitle =
                siegeDisabledReasons.length > 0 ? siegeDisabledReasons.join(" · ") : undefined;
              return (
                <TargetHighlight coord={adjacentBesiegeableSettlement.coord} onHighlight={highlightTarget}>
                <button
                  type="button"
                  className="hud-btn"
                  data-testid="start-siege-btn"
                  disabled={advancingTurn || siegeDisabledReasons.length > 0}
                  title={siegeDisabledTitle}
                  onClick={() =>
                    handleStartSiege(activeWarband.id, adjacentBesiegeableSettlement.id)
                  }
                >
                  Lay Siege to {adjacentBesiegeableSettlement.name} ({describeTargetPosition(activeWarband.coord, adjacentBesiegeableSettlement.coord)})
                </button>
                </TargetHighlight>
              );
            })()}
            {adjacentBesiegeableSettlement && (() => {
              const pillageCooldown = computeEffectivePillageCooldown(humanFaction ?? undefined);
              const pillageOnCooldown =
                adjacentBesiegeableSettlement.lastPillagedTurn > 0 &&
                gameState.turn - adjacentBesiegeableSettlement.lastPillagedTurn < pillageCooldown;
              const pillageDisabledReasons: string[] = [];
              if (hostileTreatyBlock.blocked) {
                pillageDisabledReasons.push(
                  hostileTreatyBlock.reason ?? "Blocked by active treaty"
                );
              }
              const wbStance = getWarbandStance(activeWarband);
              if (!WARBAND_STANCE_SPECS[wbStance].canAttack) {
                pillageDisabledReasons.push(
                  wbStance === "FIELD_DRILL"
                    ? "Disable Field Drill before pillaging"
                    : `Cannot pillage in ${WARBAND_STANCE_SPECS[wbStance].label} stance`
                );
              }
              if (activeWarband.remainingMp <= 0) {
                pillageDisabledReasons.push("Requires remaining movement points to pillage");
              }
              if (pillageOnCooldown) {
                pillageDisabledReasons.push(
                  `Settlement was recently pillaged (${pillageCooldown}-turn cooldown)`
                );
              }
              const pillageDisabledTitle =
                pillageDisabledReasons.length > 0
                  ? pillageDisabledReasons.join(" · ")
                  : undefined;
              return (
                <TargetHighlight coord={adjacentBesiegeableSettlement.coord} onHighlight={highlightTarget}>
                <button
                  type="button"
                  className="hud-btn-secondary"
                  data-testid="pillage-settlement-btn"
                  disabled={advancingTurn || pillageDisabledReasons.length > 0}
                  title={pillageDisabledTitle}
                  onClick={() =>
                    handlePillageSettlement(activeWarband.id, adjacentBesiegeableSettlement.id)
                  }
                >
                  Pillage {adjacentBesiegeableSettlement.name} ({describeTargetPosition(activeWarband.coord, adjacentBesiegeableSettlement.coord)})
                </button>
                </TargetHighlight>
              );
            })()}
            {villageNearWarband && (
              <TargetHighlight coord={villageNearWarband.coord} onHighlight={highlightTarget}>
                <div className="hud-muted" data-testid="village-target">
                  Target: {villageNearWarband.name} ({describeTargetPosition(activeWarband.coord, villageNearWarband.coord)})
                </div>
                <VillageActions
                  state={gameState}
                  warband={activeWarband}
                  village={villageNearWarband}
                  busy={advancingTurn}
                  onAction={(action) => handleVillageAction(action, activeWarband.id, villageNearWarband.id)}
                />
              </TargetHighlight>
            )}
            {activeWarband &&
              activeFactionState &&
              !gameState.villages.some((v) => axialEquals(v.coord, activeWarband.coord)) &&
              !gameState.settlements.some((s) => axialEquals(s.coord, activeWarband.coord)) && (
                <FoundSettlementControl
                  state={gameState}
                  map={hexMap}
                  faction={activeFactionState}
                  warband={activeWarband}
                  sources={gameState.settlements.filter((s) => s.factionId === activeFactionId)}
                  sourceId={foundSourceId}
                  busy={advancingTurn}
                  onSourceChange={setFoundSourceId}
                  onFound={(sourceId) => handleFoundSettlement(activeWarband.id, sourceId)}
                />
              )}
            </SessionSection>
            <SessionSection id="orders" title="Orders" defaultOpen>
            {activeWarband.factionId === activeFactionId && (() => {
              const isBesieging = gameState.sieges.some(
                (sg) => sg.besiegerWarbandId === activeWarband.id
              );
              const seasonalMaxMp = computeSeasonalWarbandMaxMp(
                activeWarband,
                gameState.season,
                activeFactionState ?? undefined
              );
              const trainingAtFacility =
                activeWarbandTraining?.status.source === "TRAINING_YARD" ||
                activeWarbandTraining?.status.source === "MEAD_HALL";
              const drillDisableReason = !activeWarband.fieldDrill
                ? activeWarband.embarked
                  ? "Embarked warbands cannot perform Field Drill"
                  : isBesieging
                    ? "Besieging warbands cannot perform Field Drill"
                    : activeWarband.remainingMp < seasonalMaxMp
                      ? "Requires full MP to begin Field Drill"
                      : trainingAtFacility
                        ? "Already training at settlement facility (free)"
                        : undefined
                : undefined;
              const drillUpkeep = humanFaction ? computeFactionFieldDrillUpkeep(humanFaction) : 5;
              const drillCap = humanFaction
                ? computeFactionTrainingCap(humanFaction, "FIELD_DRILL")
                : 120;
              const drillTooltip =
                drillDisableReason ??
                `${drillUpkeep} Silver/season upkeep · locks movement while active · caps at ${drillCap} XP & halts veteran decay`;
              return (
                <button
                  type="button"
                  className="hud-btn-secondary"
                  data-testid="toggle-drill-btn"
                  disabled={advancingTurn || drillDisableReason !== undefined}
                  title={drillTooltip}
                  onClick={() => handleToggleWarbandDrill(activeWarband)}
                >
                  Field Drill: {activeWarband.fieldDrill ? "On" : "Off"}
                </button>
              );
            })()}
            {marchDestinations.length > 0 && !activeWarband.fieldDrill && (
              <select
                className="hud-select"
                data-testid="march-destination-select"
                aria-label="March to"
                value=""
                disabled={advancingTurn}
                onChange={(e) => handleMarchToDestination(e.target.value)}
              >
                <option value="">March to…</option>
                {marchDestinations.map((d) => (
                  <option key={d.key} value={d.key}>
                    {d.label}
                  </option>
                ))}
              </select>
            )}
            <div className="hud-muted">
              Right-click, Shift+click, or tap a highlighted hex to preview a march or embark. Confirm sends the warband.
              <br />
              Keys: Tab cycles idle warbands, arrows move the cursor, Enter plans/confirms march, Esc cancels, Ctrl+Enter ends turn.
            </div>
            {activeWarband.embarked && activeWarband.factionId === activeFactionId && (() => {
              const expedition = activeWarband.expedition;
              const selectedRaid = raidOptions.find((o) => o.settlementId === expeditionTargetId);
              const raidTargetName = (id: string | undefined) =>
                gameState.settlements.find((s) => s.id === id)?.name ?? "unknown";
              const seaRange = humanFaction ? getExpeditionRange(humanFaction, gameState.season) : 0;
              const nextRaidShip = humanFaction
                ? nextExpeditionShipClass(humanFaction.unlockedShipClass)
                : null;
              const orderedExpedition = orderState.warbands.find((w) => w.id === activeWarband.id)?.expedition;
              const expBonuses = humanFaction ? computeFactionExpeditionBonuses(humanFaction) : null;
              const seaIcedNow = isSeaIced(gameState) && !(expBonuses?.ignoreSeaIce ?? false);
              const raidHold = gameState.settlements.find((s) => s.id === selectedRaid?.settlementId);
              const raidTier = raidHold && playerVisibility.tiers[hexMap.getTileIndex(raidHold.coord.q, raidHold.coord.r)];
              const raidHoldInSight = !fogEnabled || raidTier === VISIBILITY_VISIBLE;
              const raidCoord =
                raidHold && (!fogEnabled || (raidTier !== undefined && raidTier !== 0))
                  ? raidHold.coord
                  : null;
              return (
                <div className="hud-expedition" data-testid="expedition-section">
                  <div className="hud-section-label">Expedition</div>
                  {expedition ? (
                    <>
                      <div className="hud-row" data-testid="expedition-status">
                        <span>
                          {expedition.kind === "RAID"
                            ? `Raid on ${raidTargetName(expedition.targetSettlementId)}`
                            : "Explore the coast"}{" "}
                          (resolves at end of turn)
                        </span>
                      </div>
                      <button
                        type="button"
                        className="hud-btn-secondary"
                        data-testid="cancel-expedition-btn"
                        disabled={advancingTurn}
                        onClick={() => handleCancelExpedition(activeWarband.id)}
                      >
                        Cancel expedition
                      </button>
                    </>
                  ) : (
                    <>
                      <div className="hud-muted">
                        Sea range {seaRange} hexes
                        {expBonuses?.ignoreWinterRangePenalty ? "" : " (less in winter)"}.
                      </div>
                      {raidOptions.length === 0 && humanFaction && (
                        <div className="hud-muted" data-testid="raid-reach-hint">
                          {nextRaidShip && nextRaidShip !== "COASTAL"
                            ? `No harbor hold in range. Research ${SCIENCE_SPECS[getScienceIdForShipClass(nextRaidShip)].label} to reach ${EXPEDITION_RANGE_BY_SHIP[nextRaidShip] + (expBonuses?.rangeBonus ?? 0)} hexes.`
                            : "No harbor hold in range. Your fleet has the longest reach."}
                        </div>
                      )}
                      <select
                        className="hud-select"
                        data-testid="expedition-target-select"
                        value={expeditionTargetId}
                        disabled={advancingTurn || raidOptions.length === 0}
                        onChange={(e) => setExpeditionTargetId(e.target.value)}
                      >
                        <option value="">
                          {raidOptions.length > 0 ? "Choose a raid target" : "No raid target in range"}
                        </option>
                        {raidOptions.map((o) => (
                          <option key={o.settlementId} value={o.settlementId}>
                            {`${raidTargetName(o.settlementId)} · ${o.seaDistance} sea hex(es)`}
                          </option>
                        ))}
                      </select>
                      {selectedRaid && (
                        <div className="hud-muted" data-testid="raid-hint">
                          {raidHoldInSight
                            ? `Loot cap ~${selectedRaid.lootCap} Silver`
                            : "Out of sight: loot unknown"}
                        </div>
                      )}
                      <div className="hud-chip-row">
                        <TargetHighlight coord={raidCoord} onHighlight={highlightTarget}>
                        <button
                          type="button"
                          className="hud-btn-secondary"
                          data-testid="start-raid-btn"
                          disabled={advancingTurn || seaIcedNow || !selectedRaid || orderedExpedition !== undefined}
                          title={seaIcedNow ? SEA_ICE_REASON : undefined}
                          onClick={() =>
                            handleStartExpedition(activeWarband.id, "RAID", selectedRaid?.settlementId)
                          }
                        >
                          Raid{raidHold ? ` ${raidHold.name}` : ""}
                          {raidCoord ? ` (${describeTargetPosition(activeWarband.coord, raidCoord)})` : ""}
                        </button>
                        </TargetHighlight>
                        <button
                          type="button"
                          className="hud-btn-secondary"
                          data-testid="start-explore-btn"
                          disabled={advancingTurn || seaIcedNow || orderedExpedition !== undefined}
                          title={seaIcedNow ? SEA_ICE_REASON : undefined}
                          onClick={() => handleStartExpedition(activeWarband.id, "EXPLORE")}
                        >
                          Explore
                        </button>
                      </div>
                    </>
                  )}
                  {seaIcedNow && (
                    <div className="hud-muted" data-testid="sea-ice-notice">{SEA_ICE_REASON}</div>
                  )}
                  {!expedition && humanFaction && (() => {
                    const preview =
                      voyageDestination === ""
                        ? null
                        : {
                            turns: computeVoyageDuration(
                              voyageDestination,
                              humanFaction.unlockedShipClass,
                              humanFaction
                            ),
                            lost: computeVoyageLostPct(
                              activeWarband,
                              voyageDestination,
                              humanFaction.unlockedShipClass,
                              gameState.season,
                              humanFaction
                            )
                          };
                    return (
                      <>
                        <div className="hud-section-label">Voyage</div>
                        <select
                          className="hud-select"
                          data-testid="voyage-destination-select"
                          value={voyageDestination}
                          disabled={advancingTurn}
                          onChange={(e) => setVoyageDestination(e.target.value as VoyageDestination | "")}
                        >
                          <option value="">Choose a destination</option>
                          {VOYAGE_DESTINATIONS.map((d) => (
                            <option key={d} value={d}>
                              {VOYAGE_DESTINATION_SPECS[d].label}
                            </option>
                          ))}
                        </select>
                        {preview && (() => {
                          const prov = computeVoyageProvisions(humanFaction);
                          return (
                            <div className="hud-muted" data-testid="voyage-hint">
                              {`Provisions: ${prov.silver} silver, ${prov.food} food · Back in ~${preview.turns} turns · loss risk ~${preview.lost}%`}
                            </div>
                          );
                        })()}
                        <button
                          type="button"
                          className="hud-btn-secondary"
                          data-testid="start-voyage-btn"
                          disabled={advancingTurn || seaIcedNow || voyageDestination === ""}
                          title={seaIcedNow ? SEA_ICE_REASON : undefined}
                          onClick={() => {
                            if (voyageDestination !== "") handleStartVoyage(activeWarband.id, voyageDestination);
                          }}
                        >
                          Sail
                        </button>
                      </>
                    );
                  })()}
                  {expeditionFeedback.message && (
                    <div
                      className={`hud-save-status ${expeditionFeedback.kind}`}
                      data-testid="expedition-feedback"
                    >
                      {expeditionFeedback.message}
                    </div>
                  )}
                </div>
              );
            })()}
            </SessionSection>
            {activeWarband.factionId === activeFactionId && (
            <PanelSection id="exchange" title="Split / Exchange" open={exchangeOpen}
              onOpenChange={(open) => {
                setExchangeOpen(open);
                if (!open) setReorganiseSelection(null);
              }}
            >
              <div className="hud-reorganise" data-testid="warband-reorganise">
                {activeReorganiseBlock === undefined && <div className="hud-muted">Tick regiments under Units, then split or send them.</div>}
                {activeReorganiseBlock !== undefined ? (
                  <div className="hud-muted" data-testid="reorganise-blocked">
                    {activeReorganiseBlock}
                  </div>
                ) : (
                  <div className="hud-reorganise-actions">
                    <div className="hud-split-dirs" role="group" aria-label="Split off selected regiments">
                      <Icon name="split" />
                      {plannedWarband && hexNeighbors(plannedWarband.coord).map((to, dir) => {
                        const fromTile = hexMap.getTile(plannedWarband.coord);
                        const toTile = hexMap.getTile(to);
                        const cost =
                          fromTile && toTile && isLandPassable(toTile)
                            ? computeStepCost(fromTile, toTile, dir as HexDirection, "land")
                            : null;
                        const block =
                          reorganiseIds.length === 0
                            ? "Select regiments to split off"
                            : cost === null
                              ? "No passable land"
                              : candidateBlock({
                                  type: "SPLIT_WARBAND",
                                  factionId: activeFactionId,
                                  warbandId: plannedWarband.id,
                                  regimentIds: reorganiseIds,
                                  to
                                });
                        const label = `Split off selected regiments to the ${SPLIT_DIRECTIONS[dir]!.name}`;
                        return (
                          <button
                            key={dir}
                            type="button"
                            className="band-btn band-btn-icon"
                            data-testid={`split-dir-${dir}`}
                            aria-label={label}
                            title={block ?? label}
                            disabled={advancingTurn || block !== undefined}
                            onClick={() => handleSplitWarband(plannedWarband, reorganiseIds, to)}
                          >
                            <SplitArrow
                              cameraStore={cameraStore}
                              arrow={SPLIT_DIRECTIONS[dir]!.arrow}
                            />
                          </button>
                        );
                      })}
                    </div>
                    {plannedWarband && reorganiseState.warbands
                      .filter(
                        (w) =>
                          w.id !== plannedWarband.id &&
                          w.factionId === activeFactionId &&
                          hexDistance(w.coord, plannedWarband.coord) <= 1
                      )
                      .map((w) => {
                        const targetBlock = warbandReorganiseBlock(reorganiseState, w);
                        const queueBlock =
                          reorganiseIds.length > 0 && targetBlock === undefined
                            ? candidateBlock({
                                type: "TRANSFER_REGIMENTS",
                                factionId: activeFactionId,
                                fromWarbandId: plannedWarband.id,
                                toWarbandId: w.id,
                                regimentIds: reorganiseIds
                              })
                            : undefined;
                        return (
                          <button
                            key={w.id}
                            type="button"
                            className="band-btn band-btn-icon"
                            data-testid={`transfer-to-${w.id}`}
                            aria-label={`Send to ${w.name}`}
                            title={
                              targetBlock ??
                              queueBlock ??
                              (reorganiseIds.length === 0
                                ? "Select regiments to send"
                                : `Send selected regiments to ${w.name}`)
                            }
                            disabled={
                              advancingTurn ||
                              reorganiseIds.length === 0 ||
                              targetBlock !== undefined ||
                              queueBlock !== undefined
                            }
                            onClick={() => handleTransferRegiments(plannedWarband, w, reorganiseIds)}
                          >
                            <Icon name="transfer" />
                            <span>{w.name}</span>
                          </button>
                        );
                      })}
                  </div>
                )}
              </div>
            </PanelSection>
            )}
            <SessionSection id="details" title="Details" defaultOpen={false}>
            <div className="hud-row">
              <span>Clan</span>
              <span className="hud-value">
                <FactionBadge factionId={activeWarband.factionId} name={ownerNameOf(activeWarband.factionId)} />
              </span>
            </div>
            {activeWarbandObserver && (
              <div className="hud-row">
                <span>Vision</span>
                <span className="hud-value" data-testid="warband-vision">
                  {activeWarbandObserver.clearRange} Clear · {activeWarbandObserver.fogRange} Fog
                </span>
              </div>
            )}
            {activeWarbandTraining && (
              <div className="hud-row">
                <span>Training</span>
                <span
                  className={`drill-pill ${activeWarbandTraining.tone}`}
                  data-testid="warband-training-status"
                >
                  {activeWarbandTraining.label}
                </span>
              </div>
            )}
            </SessionSection>
          </div>
        )}

        {marchPlan && (
          <div className="hud-march-plan" data-testid="march-plan">
            <div className="hud-value" data-testid="march-plan-summary">
              {activeWarband?.name} to ({targetTile?.q}, {targetTile?.r}) · {marchPlan.steps} steps ·{" "}
              {(marchPlan.totalCost / MOVE_COST_SCALE).toFixed(1)} MP ·{" "}
              {marchPlan.turns === 1 ? "arrives this turn" : `${marchPlan.turns} turns`}
            </div>
            <div className="hud-chip-row">
              <button
                type="button"
                className="hud-btn"
                data-testid="march-warband-btn"
                disabled={advancingTurn}
                onClick={handleMarchSelected}
              >
                Confirm march
              </button>
              <button
                type="button"
                className="hud-chip"
                data-testid="cancel-march-btn"
                onClick={() => setTargetTile(null)}
              >
                Cancel (Esc)
              </button>
            </div>
          </div>
        )}

        {marchOrder && orderWarband && orderPlan && (
          <div className="hud-march-plan" data-testid="march-order">
            <div className="hud-value">
              March order: {orderWarband.name} to ({marchOrder.destination.q},{" "}
              {marchOrder.destination.r}) ·{" "}
              {orderPlan.turns === 1 ? "arrives this turn" : `arrives in ${orderPlan.turns} turns`}
            </div>
            <button
              type="button"
              className="hud-chip"
              data-testid="cancel-march-order-btn"
              onClick={() => setWarbandMarchOrder(marchOrder.warbandId, null)}
            >
              Cancel order
            </button>
          </div>
        )}

        {moveFeedback && (
          <div
            className="hud-feedback-line"
            data-testid="move-feedback"
            role="status"
            aria-live="polite"
          >
            {moveFeedback}
          </div>
        )}

        <div className="hud-section-label">
          Route Preview (Shift+Click)
          {activeWarband && selectedTile && axialEquals(activeWarband.coord, selectedTile)
            ? ` · Using ${effectivePathModeLabel}`
            : ""}
        </div>
        <div className="hud-chip-row">
          {MOVEMENT_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`hud-chip ${movementMode === m.id ? "active" : ""}`}
              data-testid={`mode-${m.id}`}
              onClick={() => setMovementMode(m.id)}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="hud-path-box" data-testid="path-summary">
          {pathResult ? (
            pathResult.found ? (
              <>
                Route: {pathResult.path.length - 1} steps ·{" "}
                {(pathResult.totalCost / MOVE_COST_SCALE).toFixed(1)} MP ({pathResult.nodesExplored}{" "}
                nodes)
              </>
            ) : (
              <>
                No valid {effectivePathModeLabel} route to ({targetTile?.q}, {targetTile?.r})
              </>
            )
          ) : (
            <>Select a warband, or Shift+Click a destination to preview the route</>
          )}
        </div>

        <SessionSection id="inspector" title="Hex Inspector" defaultOpen={false}>
        {showHexInspector && (
        <>
        {inspectedTile && isSelectedUnexplored ? (
          <>
            <div className="hud-row">
              <span>Location</span>
              <span className="hud-value" data-testid="selected-hex-name">
                Unexplored
              </span>
            </div>
            <div className="hud-row">
              <span>Hex (q, r)</span>
              <span className="hud-value" data-testid="selected-hex-coords">
                ({inspectedTile.q}, {inspectedTile.r})
              </span>
            </div>
            <div className="hud-row">
              <span>Visibility</span>
              <span className="hud-value" data-testid="selected-hex-visibility">
                UNEXPLORED
              </span>
            </div>
            <div className="hud-muted">
              Shrouded territory — send a warband or scout to explore.
            </div>
          </>
        ) : inspectedTile && selectedSpec ? (
          <>
            <div className="hud-row">
              <span>Location</span>
              <span className="hud-value" data-testid="selected-hex-name">
                {inspectedTile.settlementName ?? selectedSpec.label}
              </span>
            </div>
            <div className="hud-row">
              <span>Hex (q, r)</span>
              <span className="hud-value" data-testid="selected-hex-coords">
                ({inspectedTile.q}, {inspectedTile.r})
              </span>
            </div>
            <div className="hud-row">
              <span>Visibility</span>
              <span
                className={`hud-value ${selectedVisibilityLabel === "VISIBLE" ? "ok" : ""}`}
                data-testid="selected-hex-visibility"
              >
                {selectedVisibilityLabel}
              </span>
            </div>
            <div className="hud-row">
              <span>Terrain</span>
              <span className="hud-value" data-testid="selected-hex-terrain">
                {selectedSpec.label}
                {inspectedTile.isPass ? " (Pass)" : ""}
              </span>
            </div>
            {inspectedTile.hasRoad && (
              <div className="hud-row">
                <span>Road</span>
                <span className="hud-value" data-testid="selected-hex-road">
                  Half cost between road hexes
                </span>
              </div>
            )}
            <div className="hud-row">
              <span>Elevation</span>
              <span className="hud-value" data-testid="selected-hex-elevation">
                Tier {inspectedTile.elevation}
              </span>
            </div>
            <div className="hud-row">
              <span>Land / Naval</span>
              <span className="hud-value">
                {inspectedTile.terrain === "MOUNTAINS" && !inspectedTile.isPass
                  ? "Impassable"
                  : formatMoveCost(selectedSpec.landMoveCost)}{" "}
                /{" "}
                {inspectedTile.hasHarbor
                  ? "Harbor"
                  : selectedSpec.oceanOnly && selectedSpec.navalMoveCost !== null
                    ? `${formatMoveCost(selectedSpec.navalMoveCost)} (Ocean)`
                    : formatMoveCost(selectedSpec.navalMoveCost)}
              </span>
            </div>
            <div className="hud-row">
              <span>Defense</span>
              <span className="hud-value">
                {selectedSpec.defenseBonusPct >= 0
                  ? `+${selectedSpec.defenseBonusPct}%`
                  : `${selectedSpec.defenseBonusPct}%`}
              </span>
            </div>
            <div className="hud-row">
              <span>Line of sight effect</span>
              <span className="hud-value">{formatVisibility(selectedSpec.visibilityEffect)}</span>
            </div>
            {riverCount > 0 && (
              <div className="hud-row">
                <span>River Edges</span>
                <span className="hud-value ok">{riverCount} edge(s) (+1.0 MP cross)</span>
              </div>
            )}
          </>
        ) : (
          <div className="hud-muted">Click any hex on the map to inspect terrain.</div>
        )}
        </>
        )}

        <HoverHexLine
          hoverStore={hoverStore}
          fogEnabled={fogEnabled}
          hexMap={hexMap}
          visibilityTiers={playerVisibility.tiers}
        />
        </SessionSection>
      </aside>
      )}

      <ConnectedHoverCard
        hoverStore={hoverStore}
        hexMap={hexMap}
        playerVisibility={playerVisibility}
        fogEnabled={fogEnabled}
        gameState={gameState}
        activeFactionId={activeFactionId}
        knownSites={knownSites}
      />

      {coalitionLeaderId !== null && (
        <CoalitionBanner
          leaderName={gameState.factions.find((f) => f.id === coalitionLeaderId)?.name ?? coalitionLeaderId}
          isActivePlayer={coalitionLeaderId === activeFactionId}
          onClick={openDiplomacyModal}
        />
      )}
      <div className="hud-bottom-bar">
        <div className="hud-subtitle" data-testid="map-label">
          {hexMap.name} · {hexMap.tiles.length} Hexes
        </div>
        {showCameraControls && (
          <div className="camera-controls">
            <button
              type="button"
              className="cam-btn"
              data-testid="cam-pan-left"
              onClick={() => sceneRef.current?.panBy(-3, 0)}
              title="Pan West"
              aria-label="Pan West"
            >
              <Icon name="panLeft" />
            </button>
            <button
              type="button"
              className="cam-btn"
              data-testid="cam-pan-up"
              onClick={() => sceneRef.current?.panBy(0, 3)}
              title="Pan North"
              aria-label="Pan North"
            >
              <Icon name="panUp" />
            </button>
            <button
              type="button"
              className="cam-btn"
              data-testid="cam-pan-down"
              onClick={() => sceneRef.current?.panBy(0, -3)}
              title="Pan South"
              aria-label="Pan South"
            >
              <Icon name="panDown" />
            </button>
            <button
              type="button"
              className="cam-btn"
              data-testid="cam-pan-right"
              onClick={() => sceneRef.current?.panBy(3, 0)}
              title="Pan East"
              aria-label="Pan East"
            >
              <Icon name="panRight" />
            </button>
            <span className="cam-sep" />
            <button
              type="button"
              className="cam-btn"
              data-testid="cam-zoom-in"
              onClick={() => sceneRef.current?.zoomBy(-4)}
              title="Zoom In"
              aria-label="Zoom In"
            >
              <Icon name="zoomIn" />
            </button>
            <button
              type="button"
              className="cam-btn"
              data-testid="cam-zoom-out"
              onClick={() => sceneRef.current?.zoomBy(4)}
              title="Zoom Out"
              aria-label="Zoom Out"
            >
              <Icon name="zoomOut" />
            </button>
            <span className="cam-sep" />
            <button
              type="button"
              className="cam-btn"
              data-testid="cam-rotate-left"
              onClick={() => sceneRef.current?.rotateBy(-0.35)}
              title="Rotate Left (Q)"
              aria-label="Rotate Left (Q)"
            >
              <Icon name="rotateLeft" />
            </button>
            <button
              type="button"
              className="cam-btn"
              data-testid="cam-rotate-right"
              onClick={() => sceneRef.current?.rotateBy(0.35)}
              title="Rotate Right (E)"
              aria-label="Rotate Right (E)"
            >
              <Icon name="rotateRight" />
            </button>
            <button
              type="button"
              className="cam-btn"
              data-testid="cam-reset"
              onClick={() => sceneRef.current?.resetView()}
              title="Reset Camera"
              aria-label="Reset Camera"
            >
              <Icon name="resetView" />
            </button>
          </div>
        )}
        <CameraReadout cameraStore={cameraStore} />
      </div>

      {screen === "game" &&
        activeWarband &&
        activeWarband.factionId === activeFactionId &&
        humanFaction &&
        openSettlement === null &&
        lordSkillModalWarbandId === null &&
        !battleModalOpen &&
        !progressionModalOpen &&
        !religionModalOpen &&
        !diplomacyModalOpen &&
        !dilemmaModalOpen &&
        !multiplayerModalOpen &&
        !mapEditorModalOpen && (() => {
          const liveWb = orderState.warbands.find((w) => w.id === activeWarband.id) ?? activeWarband;
          const localHold = orderState.settlements.find(
            (s) =>
              s.factionId === activeFactionId &&
              s.coord.q === liveWb.coord.q &&
              s.coord.r === liveWb.coord.r &&
              !orderState.sieges.some((sg) => sg.settlementId === s.id)
          );
          const hasTrainingFacilityAtCoord =
            localHold !== undefined &&
            localHold.buildings.some((b) => b.kind === "TRAINING_YARD");
          return (
            <ArmyBar
              warband={liveWb}
              supplyingSettlements={findSupplyingSettlementsForWarband(
                liveWb,
                orderState.settlements,
                orderState.sieges
              )}
              treasury={orderTreasury ?? humanFaction.treasury}
              faction={humanFaction}
              season={gameState.season}
              currentTurn={gameState.turn}
              isBesieging={orderState.sieges.some((sg) => sg.besiegerWarbandId === liveWb.id)}
              hasTrainingFacilityAtCoord={hasTrainingFacilityAtCoord}
              recruitOpen={armyRecruitOpen}
              statusMessage={armyMessage}
              busy={advancingTurn}
              onClearStatus={() => setArmyMessage({ kind: "ok", message: "" })}
              onToggleRecruit={() => setArmyRecruitOpen((v) => !v)}
              onOpenLordSkills={() => setLordSkillModalWarbandId(liveWb.id)}
              onRecruit={(settlementId, regimentType, count) =>
                handleRecruit(settlementId, regimentType, count, liveWb.id)
              }
              onCancelRecruitment={(orderId) => handleCancelRecruitment(liveWb.id, orderId)}
              onSetStance={(stance) => handleSetWarbandStance(liveWb.id, stance)}
              onDisbandRegiment={(regimentId) => handleDisbandRegiment(liveWb.id, regimentId)}
              onAppointLord={(settlementId, archetype) =>
                handleAppointLord(liveWb.id, settlementId, archetype)
              }
            />
          );
        })()}

      {lordSkillModalWarbandId && (() => {
        const modalWb =
          orderState.warbands.find((w) => w.id === lordSkillModalWarbandId) ??
          gameState.warbands.find((w) => w.id === lordSkillModalWarbandId);
        if (!modalWb?.commander) return null;
        return (
          <LordSkillTreeModal
            lord={modalWb.commander}
            warbandName={modalWb.name}
            statusMessage={armyMessage}
            busy={advancingTurn}
            onUnlockSkill={(skillId) => handleUnlockLordSkill(modalWb.id, skillId)}
            onClose={() => setLordSkillModalWarbandId(null)}
          />
        );
      })()}

      {openSettlement && humanFaction && (
        <SettlementDrawer
          settlement={orderState.settlements.find((s) => s.id === openSettlement.id) ?? openSettlement}
          treasury={orderTreasury ?? humanFaction.treasury}
          faction={humanFaction}
          diplomaticRelations={activeDiplomaticRelations}
          season={gameState.season}
          monthInSeason={monthInSeasonFor(gameState.monthIndex)}
          currentTurn={gameState.turn}
          activeSiege={openSettlementSiege}
          hasSiegeDefenders={
            openSettlementSiege ? hasSiegeDefenders(gameState, openSettlementSiege) : false
          }
          nearbyArmies={orderState.warbands.filter(
            (w) =>
              w.factionId === activeFactionId &&
              w.commander !== undefined &&
              !w.embarked &&
              hexDistance(w.coord, openSettlement.coord) <= 1
          )}
          constructionMessage={constructionMessage}
          onBuild={(kind) => handleBuildStructure(openSettlement.id, kind)}
          onUpgradeBuilding={(kind) => handleUpgradeStructure(openSettlement.id, kind)}
          onUpgradeHall={() => handleUpgradeHall(openSettlement.id)}
          onCancelConstruction={(buildingKind) => handleCancelConstruction(openSettlement.id, buildingKind)}
          onRecruitLord={(archetype) => handleRecruitLord(openSettlement.id, archetype)}
          onOpenArmyRecruit={handleJumpToArmyRecruit}
          onHoldFeast={() =>
            handleHoldAction({ type: "HOLD_FEAST", factionId: activeFactionId, settlementId: openSettlement.id })
          }
          onSellThrall={() =>
            handleHoldAction({
              type: "SELL_THRALLS",
              factionId: activeFactionId,
              settlementId: openSettlement.id,
              count: 1
            })
          }
          onFreeThrall={(count = 1) =>
            handleHoldAction({
              type: "FREE_THRALLS",
              factionId: activeFactionId,
              settlementId: openSettlement.id,
              count
            })
          }
          onSetRations={(policy) => handleSetSiegeRations(openSettlement.id, policy)}
          onSallyOut={
            openSettlementSiege && wasmStatus === "ready"
              ? () => handleOpenSiegeSallyOut(openSettlementSiege)
              : undefined
          }
          onClose={closeSettlementDrawer}
        />
      )}

      {progressionModalOpen && humanFaction && (
        <ProgressionModal
          faction={humanFaction}
          settlements={gameState.settlements}
          monthInSeason={monthInSeasonFor(gameState.monthIndex)}
          statusMessage={progressionStatus}
          onUnlockTradition={handleUnlockTradition}
          onUnlockScience={handleUnlockScience}
          onClearStatus={clearProgressionStatus}
          onClose={closeProgressionModal}
        />
      )}

      {religionModalOpen && humanFaction && (
        <ReligionModal
          faction={humanFaction}
          currentTurn={gameState.turn}
          statusMessage={religionStatus}
          onSelectCult={handleSelectCult}
          onChooseFaithPath={handleChooseFaithPath}
          onClose={closeReligionModal}
        />
      )}

      {dilemmaModalOpen && humanFaction && (
        <DilemmaModal
          faction={humanFaction}
          settlements={gameState.settlements}
          delayedConsequences={gameState.delayedConsequences}
          currentTurn={gameState.turn}
          statusMessage={dilemmaStatus}
          onResolveDilemma={handleResolveDilemma}
          onClose={closeDilemmaModal}
        />
      )}

      {diplomacyModalOpen && humanFaction && (
        <DiplomacyModal
          state={gameState}
          humanFaction={humanFaction}
          statusMessage={diplomacyStatus}
          onProposeTreaty={handleProposeTreaty}
          onRespondTreaty={handleRespondTreaty}
          onDeclareWar={handleDeclareWar}
          onBreakTreaty={handleBreakTreaty}
          onExecuteCovertOp={handleExecuteCovertOp}
          onClearStatus={clearDiplomacyStatus}
          onClose={closeDiplomacyModal}
          knownHolds={fogEnabled ? knownHostileHolds : undefined}
        />
      )}

      {battleModalOpen && simRef.current && (
        <BattleModal
          sim={simRef.current}
          season={gameState.season}
          seed={gameState.seed + gameState.turn * 97}
          initialLandInput={battleModalLandInput}
          liveSiegeMeta={battleModalSiegeMeta}
          initialTab={battleModalTab}
          playerGearTier={humanFaction?.unlockedGearTier ?? 0}
          playerShipClass={humanFaction?.unlockedShipClass ?? "COASTAL"}
          playerWarband={activeWarband ?? friendlyWarbands[0] ?? null}
          onLockChange={setBattleModalLocked}
          onCommitLandBattle={battleModalSiegeMeta ? handleCommitSiegeBattle : undefined}
          onClose={closeBattleModal}
        />
      )}

      <MainMenu
        open={screen === "menu" && !mapEditorModalOpen}
        continueLabel={autoSaveMeta ? `Turn ${autoSaveMeta.turn}` : null}
        status={saveStatus.kind === "err" ? saveStatus.message : ""}
        onNewGame={openGameSetup}
        onContinue={() => void handleLoadAutoSave()}
        onLoadGame={() => fileInputRef.current?.click()}
        onMultiplayer={() => {
          if (openMultiplayerModal(true)) setScreen("game");
        }}
        onMapEditor={() => openMapEditorModal(activeMapDef)}
        onClose={menuOverGame ? resumeGameFromMenu : undefined}
      />

      <GameSetupScreen
        open={screen === "setup" && !mapEditorModalOpen}
        sessionKey={setupSession}
        currentMapId={activeMapDef.id}
        onBack={closeGameSetup}
        onStartGame={(config, definition) => handleStartMatchOnMap(definition, config)}
        onOpenEditor={(initial) => openMapEditorModal(initial)}
      />

      <MapEditorModal
        open={mapEditorModalOpen}
        initialMap={editorInitialMap}
        onClose={closeMapEditorModal}
        onPlayMap={(def, factionCount) =>
          handleStartMatchOnMap(
            def,
            buildMatchConfig(
              def,
              gameState.seed,
              Array.from({ length: factionCount - 1 }, (_, i) => defaultBotPersonality(i + 1))
            )
          )
        }
      />

      <MultiplayerModal
        open={multiplayerModalOpen}
        snapshot={mpSnapshot}
        activeMapDef={activeMapDef}
        defaultSeed={gameState.seed}
        onClose={closeMultiplayerModal}
        onJoinRoom={async (roomCode, playerName, relayUrl) => {
          await mpControllerRef.current?.joinRoom({ roomCode, playerName, relayUrl });
        }}
        onStartMatch={(seed, fogOfWar) => {
          mpControllerRef.current?.startMatch(activeMapDef, seed, fogOfWar);
        }}
        onCommitTurn={handleMpCommitTurn}
        onVoteBotTakeover={(factionId) => {
          mpControllerRef.current?.voteBotTakeover(factionId);
        }}
        onRequestResync={() => {
          mpControllerRef.current?.requestReconnectSnapshot();
        }}
        onLeaveRoom={() => {
          mpControllerRef.current?.leaveRoom();
        }}
        onClearQueuedCommands={handleClearMpQueuedCommands}
        onCreateManualOffer={async (roomCode, playerName) => {
          if (!mpControllerRef.current) {
            throw new Error("Multiplayer controller not ready");
          }
          return mpControllerRef.current.createManualOffer(roomCode, playerName);
        }}
        onAcceptManualOffer={async (token, playerName) => {
          if (!mpControllerRef.current) {
            throw new Error("Multiplayer controller not ready");
          }
          return mpControllerRef.current.acceptManualOffer(token, playerName);
        }}
        onAcceptManualAnswer={async (token) => {
          if (!mpControllerRef.current) {
            throw new Error("Multiplayer controller not ready");
          }
          return mpControllerRef.current.acceptManualAnswer(token);
        }}
      />
    </div>
  );
}
