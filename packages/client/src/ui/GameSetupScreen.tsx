import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent
} from "react";
import {
  BOT_PERSONALITIES,
  MAP_CLIMATES,
  MAP_SIZE_PRESETS,
  defaultRenownTarget,
  evaluateStartBalance,
  generateProceduralMap,
  listBuiltinMaps,
  parseMapJson,
  validateMap,
  type BotPersonality,
  type MapClimate,
  type MapDefinition,
  type MapSizePreset,
  type MapValidationResult,
  type NewGameConfig,
  type StartBalanceReport
} from "@raventide/engine";
import {
  DEFAULT_PLAYER_NAME,
  MAX_BOT_SLOTS,
  MAX_PLAYER_NAME_LENGTH,
  MAX_RENOWN_TARGET,
  MIN_RENOWN_TARGET,
  SEED_ERROR_MESSAGE,
  botCountRange,
  buildGameConfigFromSetup,
  defaultBotPersonality,
  parseSeedInput,
  type BotPersonalityChoice,
  type GameSetupResult,
  type VictorySetupInput
} from "../setup/gameSetup";
import { mapThumbnail } from "./mapThumbnail";
import { CAMERA_BLOCKED_KEYS, CLIMATE_LABELS, MAX_MAP_IMPORT_BYTES, SIZE_LABELS, getFocusableElements } from "./modalShared";

export interface GameSetupScreenProps {
  readonly open: boolean;
  readonly sessionKey: number;
  readonly currentMapId: string;
  readonly onBack: () => void;
  readonly onStartGame: (config: NewGameConfig, definition: MapDefinition) => void;
  readonly onOpenEditor: (initialMap: MapDefinition) => void;
}

type SetupTab = "handcrafted" | "procedural";

const SETUP_TABS: readonly SetupTab[] = ["handcrafted", "procedural"];
const MAP_SIZE_KEYS: readonly MapSizePreset[] = ["small", "medium", "large", "huge"];

const PROC_SEED_DEBOUNCE_MS = 160;

const CLIMATE_DESCRIPTIONS: Readonly<Record<MapClimate, string>> = {
  fjord: "Highland cliffs and incised southern fjords",
  north_sea: "Central sea basin with rim coasts and islands",
  riverlands: "Western coast opening onto rivers and forests"
};

const PERSONALITY_LABELS: Readonly<Record<BotPersonality, string>> = {
  BERSERKER_RAIDER: "Berserker Raider",
  CUNNING_OPPORTUNIST: "Cunning Opportunist",
  MERCHANT_JARL: "Merchant Jarl",
  STEADFAST_BUILDER: "Steadfast Builder",
  FAITH_ZEALOT: "Faith Zealot"
};

function defaultBotCount(map: MapDefinition): number {
  return Math.min(map.maxPlayers, Math.max(2, map.minPlayers)) - 1;
}

function clampInt(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function rollRandomSeed(): number {
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return (buf[0]! % 999999999) + 1;
  }
  return Math.floor(Math.random() * 999999999) + 1;
}

function buildRangeOptions(min: number, max: number): number[] {
  const out: number[] = [];
  for (let i = min; i <= max; i++) {
    out.push(i);
  }
  return out;
}

interface ProceduralPreview {
  readonly map: MapDefinition;
  readonly balance: StartBalanceReport;
  readonly validation: MapValidationResult;
}

interface StatusBanner {
  readonly kind: "ok" | "err" | "";
  readonly message: string;
}

export function GameSetupScreen({
  open,
  sessionKey,
  currentMapId,
  onBack,
  onStartGame,
  onOpenEditor
}: GameSetupScreenProps): JSX.Element | null {
  const builtinMaps = useMemo(() => listBuiltinMaps(), []);
  const thumbnails = useMemo(
    () => new Map(builtinMaps.map((map) => [map.id, mapThumbnail(map)])),
    [builtinMaps]
  );

  const initialSelectedMap = useMemo(() => {
    return builtinMaps.find((m) => m.id === currentMapId) ?? builtinMaps[0];
  }, [builtinMaps, currentMapId]);

  const [activeTab, setActiveTab] = useState<SetupTab>("handcrafted");
  const [selectedMapId, setSelectedMapId] = useState<string>(initialSelectedMap?.id ?? "");
  const [playerName, setPlayerName] = useState<string>(DEFAULT_PLAYER_NAME);
  const [botCount, setBotCount] = useState<number>(() =>
    initialSelectedMap ? defaultBotCount(initialSelectedMap) : 1
  );
  const [botPersonalities, setBotPersonalities] = useState<BotPersonalityChoice[]>(() =>
    Array.from({ length: MAX_BOT_SLOTS }, (_, i) => defaultBotPersonality(i + 1))
  );
  const [seedInput, setSeedInput] = useState<string>(() => String(rollRandomSeed()));
  const [victoryInput, setVictoryInput] = useState<VictorySetupInput>({
    highKing: true,
    faithHegemony: true,
    sagaOfRenown: true,
    renownTargetText: ""
  });
  const [renownEdited, setRenownEdited] = useState<boolean>(false);
  const [fogOfWar, setFogOfWar] = useState<boolean>(true);

  const [procSize, setProcSize] = useState<MapSizePreset>("small");
  const [procClimate, setProcClimate] = useState<MapClimate>("fjord");

  const [statusMessage, setStatusMessage] = useState<StatusBanner>({ kind: "", message: "" });

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const openRef = useRef<boolean>(open);
  openRef.current = open;
  const wasOpenRef = useRef<boolean>(open);
  const importSeqRef = useRef<number>(0);
  const tabRefs = useRef<Record<SetupTab, HTMLButtonElement | null>>({
    handcrafted: null,
    procedural: null
  });

  const selectedMap = useMemo(() => {
    return builtinMaps.find((m) => m.id === selectedMapId) ?? initialSelectedMap ?? builtinMaps[0];
  }, [builtinMaps, selectedMapId, initialSelectedMap]);

  const seedValue = parseSeedInput(seedInput);
  const [previewSeed, setPreviewSeed] = useState<number | null>(seedValue);

  useEffect(() => {
    if (seedValue === previewSeed) return;
    const timer = window.setTimeout(() => {
      setPreviewSeed(seedValue);
    }, PROC_SEED_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [seedValue, previewSeed]);

  useEffect(() => {
    setSeedInput(String(rollRandomSeed()));
  }, [sessionKey]);

  useEffect(() => {
    if (!open) {
      importSeqRef.current += 1;
    } else if (!wasOpenRef.current) {
      importSeqRef.current += 1;
      setStatusMessage({ kind: "", message: "" });
      if (builtinMaps.some((m) => m.id === currentMapId)) {
        setSelectedMapId(currentMapId);
      }
    }
    wasOpenRef.current = open;
  }, [open, currentMapId, builtinMaps]);

  useEffect(() => {
    if (!open) return;
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.focus();
    return () => {
      if (previousFocus && previousFocus.isConnected) {
        previousFocus.focus();
      }
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (ev: KeyboardEvent): void => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        onBack();
        return;
      }
      if (ev.key === "Tab") {
        const dialog = dialogRef.current;
        if (!dialog) return;
        const focusables = getFocusableElements(dialog);
        if (focusables.length === 0) {
          ev.preventDefault();
          dialog.focus();
          return;
        }
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        const active = document.activeElement;
        if (!dialog.contains(active)) {
          ev.preventDefault();
          (ev.shiftKey ? last : first).focus();
        } else if (ev.shiftKey) {
          if (active === first || active === dialog) {
            ev.preventDefault();
            last.focus();
          }
        } else if (active === last) {
          ev.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onBack]);

  useEffect(() => {
    if (!open) return;
    const onDocumentKeyDown = (ev: KeyboardEvent): void => {
      if (
        !ev.metaKey &&
        !ev.ctrlKey &&
        !ev.altKey &&
        CAMERA_BLOCKED_KEYS.has(ev.key.toLowerCase())
      ) {
        ev.stopPropagation();
      }
    };
    document.addEventListener("keydown", onDocumentKeyDown);
    return () => document.removeEventListener("keydown", onDocumentKeyDown);
  }, [open]);

  const botRange =
    activeTab === "handcrafted" && selectedMap
      ? botCountRange(selectedMap)
      : { min: 1, max: MAP_SIZE_PRESETS[procSize].maxPlayers - 1 };
  const bots = clampInt(botCount, botRange.min, Math.max(botRange.min, botRange.max));
  const botOptions = buildRangeOptions(botRange.min, Math.max(botRange.min, botRange.max));
  const setupVictory: VictorySetupInput = renownEdited
    ? victoryInput
    : { ...victoryInput, renownTargetText: String(defaultRenownTarget(bots + 1)) };

  const proceduralResult = useMemo((): {
    readonly preview: ProceduralPreview | null;
    readonly error: string | null;
  } => {
    if (!open || activeTab !== "procedural" || previewSeed === null) {
      return { preview: null, error: null };
    }
    try {
      const map = generateProceduralMap({
        seed: previewSeed,
        size: procSize,
        climate: procClimate,
        playerCount: bots + 1
      });
      const balance = evaluateStartBalance(map);
      const validation = validateMap(map);
      return { preview: { map, balance, validation }, error: null };
    } catch (err) {
      return {
        preview: null,
        error: err instanceof Error ? err.message : String(err)
      };
    }
  }, [open, activeTab, previewSeed, procSize, procClimate, bots]);

  if (!open) {
    return null;
  }

  const setupFor = (map: MapDefinition, botTotal: number): GameSetupResult =>
    buildGameConfigFromSetup({
      map,
      playerName,
      seedText: seedInput,
      botPersonalities: botPersonalities.slice(0, botTotal),
      victory: setupVictory,
      fogOfWar
    });

  const handleSelectTab = (nextTab: SetupTab): void => {
    if (nextTab !== activeTab) {
      setActiveTab(nextTab);
      setStatusMessage({ kind: "", message: "" });
    }
  };

  const handleTabKeyDown = (ev: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
    const currentIdx = SETUP_TABS.indexOf(activeTab);
    let nextIdx: number | null = null;
    if (ev.key === "ArrowRight") {
      nextIdx = (currentIdx + 1) % SETUP_TABS.length;
    } else if (ev.key === "ArrowLeft") {
      nextIdx = (currentIdx - 1 + SETUP_TABS.length) % SETUP_TABS.length;
    } else if (ev.key === "Home") {
      nextIdx = 0;
    } else if (ev.key === "End") {
      nextIdx = SETUP_TABS.length - 1;
    }
    if (nextIdx !== null) {
      ev.preventDefault();
      ev.stopPropagation();
      ev.nativeEvent.stopPropagation();
      const nextTab = SETUP_TABS[nextIdx]!;
      handleSelectTab(nextTab);
      tabRefs.current[nextTab]?.focus();
    }
  };

  const handleSelectBuiltinMap = (map: MapDefinition): void => {
    setSelectedMapId(map.id);
    setBotCount(defaultBotCount(map));
    setStatusMessage({ kind: "", message: "" });
  };

  const handleSelectProcSize = (size: MapSizePreset): void => {
    setProcSize(size);
  };

  const handleImportButtonClick = (): void => {
    setStatusMessage({ kind: "", message: "" });
    fileInputRef.current?.click();
  };

  const handleImportFileChange = (ev: ChangeEvent<HTMLInputElement>): void => {
    const input = ev.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;

    if (file.size > MAX_MAP_IMPORT_BYTES) {
      setStatusMessage({
        kind: "err",
        message: `Map JSON file exceeds maximum allowed size (${file.size} > ${MAX_MAP_IMPORT_BYTES} bytes).`
      });
      return;
    }

    const seq = ++importSeqRef.current;
    void file
      .text()
      .then((text) => {
        if (!openRef.current || importSeqRef.current !== seq) return;
        const importedMap = parseMapJson(text);
        const importRange = botCountRange(importedMap);
        const importBots = clampInt(bots, importRange.min, Math.max(importRange.min, importRange.max));
        const result = setupFor(importedMap, importBots);
        if (!result.ok) {
          setStatusMessage({ kind: "err", message: result.error });
          return;
        }
        setStatusMessage({ kind: "", message: "" });
        onStartGame(result.config, importedMap);
      })
      .catch((err: unknown) => {
        if (!openRef.current || importSeqRef.current !== seq) return;
        const message = err instanceof Error ? err.message : String(err);
        setStatusMessage({ kind: "err", message: `Failed to import map JSON: ${message}` });
      });
  };

  const resolveLatestProceduralMap = (requireValid: boolean): MapDefinition | null => {
    if (seedValue === null) return null;
    if (seedValue === previewSeed && proceduralResult.preview) {
      if (requireValid && !proceduralResult.preview.validation.valid) {
        return null;
      }
      return proceduralResult.preview.map;
    }
    try {
      const latestMap = generateProceduralMap({
        seed: seedValue,
        size: procSize,
        climate: procClimate,
        playerCount: bots + 1
      });
      setPreviewSeed(seedValue);
      if (requireValid) {
        const check = validateMap(latestMap);
        if (!check.valid) {
          setStatusMessage({
            kind: "err",
            message: `Generated map failed validation: ${check.errors[0] ?? "Invalid map"}`
          });
          return null;
        }
      }
      return latestMap;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setStatusMessage({ kind: "err", message: `Failed to generate map: ${message}` });
      return null;
    }
  };

  const preview = proceduralResult.preview;
  const sourceMap = activeTab === "handcrafted" ? selectedMap ?? null : preview?.map ?? null;

  let startError: string | null = null;
  if (seedValue === null) {
    startError = SEED_ERROR_MESSAGE;
  } else if (activeTab === "procedural" && proceduralResult.error) {
    startError = proceduralResult.error;
  } else if (activeTab === "procedural" && preview && !preview.validation.valid) {
    startError = "Generated map failed validation.";
  } else if (sourceMap) {
    const check = setupFor(sourceMap, bots);
    if (!check.ok) startError = check.error;
  }

  const handleStart = (): void => {
    const map = activeTab === "handcrafted" ? selectedMap : resolveLatestProceduralMap(true);
    if (!map) return;
    const result = setupFor(map, bots);
    if (!result.ok) {
      setStatusMessage({ kind: "err", message: result.error });
      return;
    }
    onStartGame(result.config, map);
  };

  const handleEditInEditor = (): void => {
    const map = activeTab === "handcrafted" ? selectedMap : resolveLatestProceduralMap(false);
    if (map) {
      onOpenEditor(map);
    }
  };

  const scoreRatioText =
    preview === null
      ? "—"
      : Number.isFinite(preview.balance.scoreRatio)
        ? preview.balance.scoreRatio.toFixed(2)
        : "∞";
  const procPreset = MAP_SIZE_PRESETS[procSize];

  return (
    <div className="settlement-overlay" data-testid="game-setup">
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="settlement-modal map-select-modal-box"
        role="dialog"
        aria-modal="true"
        aria-labelledby="game-setup-title"
      >
        <div className="settlement-header">
          <div>
            <div id="game-setup-title" className="hud-title" data-testid="game-setup-title">
              New Game
            </div>
            <div className="hud-subtitle" data-testid="game-setup-subtitle">
              Choose a map, factions, and seed, then start the game
            </div>
          </div>
          <div className="battle-header-actions">
            <div
              role="tablist"
              aria-label="Map Source"
              className="hud-chip-row"
              onKeyDown={handleTabKeyDown}
            >
              <button
                ref={(el) => {
                  tabRefs.current.handcrafted = el;
                }}
                id="setup-tab-handcrafted"
                type="button"
                role="tab"
                aria-selected={activeTab === "handcrafted"}
                aria-controls={
                  activeTab === "handcrafted" ? "setup-panel-handcrafted" : undefined
                }
                tabIndex={activeTab === "handcrafted" ? 0 : -1}
                className={`hud-chip prog-category-tab ${activeTab === "handcrafted" ? "active" : ""}`}
                data-testid="setup-tab-handcrafted"
                onClick={() => handleSelectTab("handcrafted")}
              >
                Handcrafted Realms
              </button>
              <button
                ref={(el) => {
                  tabRefs.current.procedural = el;
                }}
                id="setup-tab-procedural"
                type="button"
                role="tab"
                aria-selected={activeTab === "procedural"}
                aria-controls={
                  activeTab === "procedural" ? "setup-panel-procedural" : undefined
                }
                tabIndex={activeTab === "procedural" ? 0 : -1}
                className={`hud-chip prog-category-tab ${activeTab === "procedural" ? "active" : ""}`}
                data-testid="setup-tab-procedural"
                onClick={() => handleSelectTab("procedural")}
              >
                Procedural Realm
              </button>
            </div>
            <button
              type="button"
              className="cam-btn"
              data-testid="setup-back-btn"
              onClick={onBack}
            >
              Back to Menu
            </button>
          </div>
        </div>

        {statusMessage.message && (
          <div
            className={`hud-save-status ${statusMessage.kind}`}
            role={statusMessage.kind === "err" ? "alert" : "status"}
            data-testid="setup-status"
          >
            {statusMessage.message}
          </div>
        )}

        {activeTab === "handcrafted" ? (
          <div
            role="tabpanel"
            id="setup-panel-handcrafted"
            aria-labelledby="setup-tab-handcrafted"
            data-testid="setup-panel-handcrafted"
            className="dip-panel map-select-panel"
          >
            <section className="settlement-section">
              <div className="hud-section-title">Map</div>
              <div className="map-select-card-grid">
                {builtinMaps.map((m) => {
                  const isSelected = selectedMap?.id === m.id;
                  const isActive = m.id === currentMapId;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={isSelected}
                      className={`building-card map-select-card ${isSelected ? "active" : ""}`}
                      data-testid={`map-card-${m.id}`}
                      onClick={() => handleSelectBuiltinMap(m)}
                    >
                      <div className="map-select-card-header">
                        <span className="building-name">{m.name}</span>
                        {isActive && (
                          <span className="tree-unlocked-badge map-select-active-badge">
                            Active
                          </span>
                        )}
                      </div>
                      <svg
                        className="map-thumbnail"
                        data-testid={`map-thumbnail-${m.id}`}
                        viewBox={thumbnails.get(m.id)!.viewBox}
                        aria-hidden="true"
                        focusable="false"
                      >
                        {thumbnails.get(m.id)!.paths.map((path) => (
                          <path key={path.colour} d={path.d} fill={path.colour} />
                        ))}
                        {thumbnails.get(m.id)!.starts.map((start, index) => (
                          <circle key={index} className="map-thumbnail-start" cx={start.x} cy={start.y} r={1.8} />
                        ))}
                      </svg>
                      <p className="hud-muted">{m.description}</p>
                      <div className="map-select-card-meta">
                        <span className="building-meta">{m.tiles.length} tiles</span>
                        <span className="building-meta">
                          {m.minPlayers}–{m.maxPlayers} players ({m.starts.length} starts)
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        ) : (
          <div
            role="tabpanel"
            id="setup-panel-procedural"
            aria-labelledby="setup-tab-procedural"
            data-testid="setup-panel-procedural"
            className="dip-panel map-select-panel"
          >
            <section className="settlement-section">
              <div className="hud-section-title">Generator Parameters</div>
              <div className="proc-config-grid">
                <div className="dip-select-group">
                  <span className="metric-label">Map Size</span>
                  <div className="hud-chip-row">
                    {MAP_SIZE_KEYS.map((size) => {
                      const preset = MAP_SIZE_PRESETS[size];
                      const isActive = procSize === size;
                      return (
                        <button
                          key={size}
                          type="button"
                          aria-pressed={isActive}
                          className={`hud-chip ${isActive ? "active" : ""}`}
                          data-testid={`proc-size-${size}`}
                          onClick={() => handleSelectProcSize(size)}
                        >
                          {SIZE_LABELS[size]} ({preset.width}×{preset.height})
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="dip-select-group">
                  <span className="metric-label">Climate</span>
                  <div className="hud-chip-row">
                    {MAP_CLIMATES.map((climate) => {
                      const isActive = procClimate === climate;
                      return (
                        <button
                          key={climate}
                          type="button"
                          aria-pressed={isActive}
                          className={`hud-chip ${isActive ? "active" : ""}`}
                          data-testid={`proc-climate-${climate}`}
                          title={CLIMATE_DESCRIPTIONS[climate]}
                          onClick={() => setProcClimate(climate)}
                        >
                          {CLIMATE_LABELS[climate]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>

            <section className="settlement-section">
              <div className="proc-preview-header">
                <div className="hud-section-title">Live Realm Preview</div>
                {preview ? (
                  <span
                    className={`dilemma-effect-chip ${preview.validation.valid ? "pos" : "neg"}`}
                    data-testid="proc-preview-status"
                  >
                    {preview.validation.valid
                      ? "Valid Map"
                      : `Invalid (${preview.validation.errors.length} errors)`}
                  </span>
                ) : (
                  <span className="dilemma-effect-chip neg" data-testid="proc-preview-status">
                    Generation Failed
                  </span>
                )}
              </div>

              {proceduralResult.error && (
                <div className="hud-save-status err">{proceduralResult.error}</div>
              )}

              {preview && (
                <div className="building-card proc-preview-card">
                  <div className="proc-preview-metrics">
                    <div className="metric-card">
                      <div className="metric-label">Dimensions</div>
                      <div className="metric-val">
                        {procPreset.width}×{procPreset.height}
                      </div>
                    </div>
                    <div className="metric-card">
                      <div className="metric-label">Tiles</div>
                      <div className="metric-val">{preview.map.tiles.length}</div>
                    </div>
                    <div className="metric-card">
                      <div className="metric-label">Min Spacing</div>
                      <div className="metric-val">{preview.balance.minPairwiseDistance} hex</div>
                    </div>
                    <div className="metric-card">
                      <div className="metric-label">Score Ratio</div>
                      <div className="metric-val">
                        <span className={preview.balance.balanced ? "ok" : "err"}>
                          {scoreRatioText}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="hud-section-label">
                      Starting Holds ({preview.map.starts.length})
                    </div>
                    <div className="proc-holds-list">
                      {preview.balance.starts.map((entry) => (
                        <span key={entry.slot} className="dilemma-effect-chip neu proc-hold-item">
                          #{entry.slot + 1} {entry.name} ({entry.q}, {entry.r}) · Score{" "}
                          {entry.score}
                          {entry.hasHarbor ? " · Harbor" : ""}
                        </span>
                      ))}
                    </div>
                  </div>

                  {!preview.validation.valid && preview.validation.errors.length > 0 && (
                    <ul className="proc-errors-list">
                      {preview.validation.errors.map((errorText) => (
                        <li key={errorText} className="hud-value err">
                          {errorText}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </section>
          </div>
        )}

        <section className="settlement-section">
          <div className="hud-section-title">Factions</div>
          <div className="religion-status-bar map-select-controls">
            <div className="dip-select-group">
              <label htmlFor="setup-player-name" className="metric-label">
                Your Clan
              </label>
              <input
                id="setup-player-name"
                type="text"
                className="dip-select map-select-input"
                data-testid="setup-player-name"
                value={playerName}
                maxLength={MAX_PLAYER_NAME_LENGTH}
                onChange={(ev) => setPlayerName(ev.target.value)}
              />
            </div>
            <label className="dip-select-group">
              <span className="metric-label">Bots</span>
              <select
                className="dip-select"
                data-testid="setup-bot-count"
                value={bots}
                onChange={(ev) => {
                  const parsed = Number.parseInt(ev.target.value, 10);
                  if (Number.isFinite(parsed)) {
                    setBotCount(parsed);
                  }
                }}
              >
                {botOptions.map((count) => (
                  <option key={count} value={count}>
                    {count} {count === 1 ? "Bot" : "Bots"}
                  </option>
                ))}
              </select>
            </label>
            {Array.from({ length: bots }, (_, index) => (
              <label key={index} className="dip-select-group">
                <span className="metric-label">Bot {index + 1} Personality</span>
                <select
                  className="dip-select"
                  data-testid={`setup-bot-personality-${index}`}
                  value={botPersonalities[index]}
                  onChange={(ev) => {
                    const choice = ev.target.value as BotPersonalityChoice;
                    setBotPersonalities((prev) =>
                      prev.map((existing, slot) => (slot === index ? choice : existing))
                    );
                  }}
                >
                  <option value="RANDOM">Random</option>
                  {BOT_PERSONALITIES.map((personality) => (
                    <option key={personality} value={personality}>
                      {PERSONALITY_LABELS[personality]}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        </section>

        <section className="settlement-section">
          <div className="hud-section-title">Victory Paths</div>
          <div className="victory-cards">
            <label className="victory-card">
              <input
                type="checkbox"
                data-testid="setup-victory-high-king"
                checked={victoryInput.highKing}
                onChange={(ev) => {
                  const checked = ev.target.checked;
                  setVictoryInput((prev) => ({ ...prev, highKing: checked }));
                }}
              />
              <span className="victory-card-title">High King</span>
              <span className="victory-card-text">Hold a strict majority of all settlements, vassals included.</span>
            </label>
            <label className="victory-card">
              <input
                type="checkbox"
                data-testid="setup-victory-faith-hegemony"
                checked={victoryInput.faithHegemony}
                onChange={(ev) => {
                  const checked = ev.target.checked;
                  setVictoryInput((prev) => ({ ...prev, faithHegemony: checked }));
                }}
              />
              <span className="victory-card-title">Faith Hegemony</span>
              <span className="victory-card-text">Your faith holds a strict majority and you hold the most of it.</span>
            </label>
            <label className="victory-card">
              <input
                type="checkbox"
                data-testid="setup-victory-saga-of-renown"
                checked={victoryInput.sagaOfRenown}
                onChange={(ev) => {
                  const checked = ev.target.checked;
                  setVictoryInput((prev) => ({ ...prev, sagaOfRenown: checked }));
                }}
              />
              <span className="victory-card-title">Saga of Renown</span>
              <span className="victory-card-text">Reach the renown target, or lead at turn 480.</span>
            </label>
          </div>
          <div className="dip-select-group">
            <label htmlFor="setup-renown-target-input" className="metric-label">
              Renown target
            </label>
            <input
              id="setup-renown-target-input"
              type="number"
              className="dip-select map-select-input"
              data-testid="setup-renown-target-input"
              value={setupVictory.renownTargetText}
              min={MIN_RENOWN_TARGET}
              max={MAX_RENOWN_TARGET}
              step={1}
              disabled={!victoryInput.sagaOfRenown}
              onChange={(ev) => {
                const renownTargetText = ev.target.value;
                setRenownEdited(true);
                setVictoryInput((prev) => ({ ...prev, renownTargetText }));
              }}
            />
          </div>
          <label className="setup-fog-option">
            <input
              type="checkbox"
              data-testid="setup-fog-of-war"
              checked={fogOfWar}
              onChange={(ev) => setFogOfWar(ev.target.checked)}
            />
            Fog of war
          </label>
        </section>

        <section className="settlement-section">
          <div className="religion-status-bar map-select-controls">
            <div className="dip-select-group">
              <label htmlFor="setup-seed-input" className="metric-label">
                Seed
              </label>
              <div className="map-select-seed-row">
                <input
                  id="setup-seed-input"
                  type="number"
                  className="dip-select map-select-input"
                  data-testid="setup-seed-input"
                  value={seedInput}
                  min={0}
                  max={4294967295}
                  step={1}
                  onChange={(ev) => setSeedInput(ev.target.value)}
                />
                <button
                  type="button"
                  className="cam-btn"
                  data-testid="setup-seed-random"
                  onClick={() => setSeedInput(String(rollRandomSeed()))}
                >
                  Randomize
                </button>
              </div>
            </div>
          </div>

          {startError && (
            <div className="hud-save-status err" role="alert" data-testid="setup-error">
              {startError}
            </div>
          )}

          <div className="hud-chip-row map-select-actions">
            <button
              type="button"
              className="hud-btn-secondary"
              data-testid="setup-edit-map-btn"
              onClick={handleEditInEditor}
            >
              Edit in Map Editor
            </button>
            <button
              type="button"
              className="hud-btn"
              data-testid="setup-start-btn"
              disabled={startError !== null}
              onClick={handleStart}
            >
              Start Game
            </button>
          </div>
        </section>

        <div className="map-select-footer">
          <span className="hud-muted">Have a custom Raventide map file?</span>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            style={{ display: "none" }}
            data-testid="setup-import-input"
            onChange={handleImportFileChange}
          />
          <button
            type="button"
            className="hud-btn-secondary"
            data-testid="setup-import-btn"
            onClick={handleImportButtonClick}
          >
            Import Custom Map JSON
          </button>
        </div>
      </div>
    </div>
  );
}
