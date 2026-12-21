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
  MAP_CLIMATES,
  MAP_SIZE_PRESETS,
  evaluateStartBalance,
  generateProceduralMap,
  listBuiltinMaps,
  parseMapJson,
  validateMap,
  type MapClimate,
  type MapDefinition,
  type MapSizePreset,
  type MapValidationResult,
  type StartBalanceReport
} from "@raventide/engine";

export interface MapSelectModalProps {
  readonly open: boolean;
  readonly currentMapId: string;
  readonly onClose: () => void;
  readonly onStartMatch: (definition: MapDefinition, seed: number, factionCount: number) => void;
  readonly onOpenEditor: (initialMap: MapDefinition) => void;
}

type MapSelectTab = "handcrafted" | "procedural";

const MAP_SELECT_TABS: readonly MapSelectTab[] = ["handcrafted", "procedural"];
const MAP_SIZE_KEYS: readonly MapSizePreset[] = ["small", "medium", "large"];

const DEFAULT_MATCH_SEED = 79301;
const DEFAULT_PROC_SEED = 42793;
const MAX_MAP_IMPORT_BYTES = 2 * 1024 * 1024;
const PROC_SEED_DEBOUNCE_MS = 160;

const SIZE_LABELS: Readonly<Record<MapSizePreset, string>> = {
  small: "Small",
  medium: "Medium",
  large: "Large"
};

const CLIMATE_LABELS: Readonly<Record<MapClimate, string>> = {
  fjord: "Fjordlands",
  north_sea: "North Sea",
  riverlands: "Riverlands"
};

const CLIMATE_DESCRIPTIONS: Readonly<Record<MapClimate, string>> = {
  fjord: "Highland cliffs and incised southern fjords",
  north_sea: "Central sea basin with rim coasts and islands",
  riverlands: "Western coast opening onto rivers and forests"
};

const FOCUSABLE_SELECTOR = [
  'button:not([disabled]):not([tabindex="-1"])',
  'a[href]:not([tabindex="-1"])',
  'input:not([disabled]):not([tabindex="-1"])',
  'select:not([disabled]):not([tabindex="-1"])',
  'textarea:not([disabled]):not([tabindex="-1"])',
  '[tabindex]:not([tabindex="-1"]):not([disabled])'
].join(", ");

const CAMERA_BLOCKED_KEYS = new Set([
  "arrowleft",
  "arrowright",
  "arrowup",
  "arrowdown",
  "w",
  "a",
  "s",
  "d",
  "q",
  "e",
  "+",
  "=",
  "-",
  "_",
  "g"
]);

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el.offsetParent !== null
  );
}

function defaultFactionCount(map: MapDefinition): number {
  return Math.min(map.maxPlayers, Math.max(2, map.minPlayers));
}

function clampInt(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function parseSeed(raw: string, fallback: number): number {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return fallback;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.trunc(parsed) >>> 0;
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

export function MapSelectModal({
  open,
  currentMapId,
  onClose,
  onStartMatch,
  onOpenEditor
}: MapSelectModalProps): JSX.Element | null {
  const builtinMaps = useMemo(() => listBuiltinMaps(), []);

  const initialSelectedMap = useMemo(() => {
    return builtinMaps.find((m) => m.id === currentMapId) ?? builtinMaps[0];
  }, [builtinMaps, currentMapId]);

  const [activeTab, setActiveTab] = useState<MapSelectTab>("handcrafted");
  const [selectedMapId, setSelectedMapId] = useState<string>(initialSelectedMap?.id ?? "");
  const [factionCount, setFactionCount] = useState<number>(() =>
    initialSelectedMap ? defaultFactionCount(initialSelectedMap) : 2
  );
  const [matchSeedInput, setMatchSeedInput] = useState<string>(String(DEFAULT_MATCH_SEED));

  const [procSize, setProcSize] = useState<MapSizePreset>("small");
  const [procClimate, setProcClimate] = useState<MapClimate>("fjord");
  const [procPlayerCount, setProcPlayerCount] = useState<number>(2);
  const [procSeedInput, setProcSeedInput] = useState<string>(String(DEFAULT_PROC_SEED));
  const [debouncedProcSeed, setDebouncedProcSeed] = useState<number>(DEFAULT_PROC_SEED);

  const [statusMessage, setStatusMessage] = useState<StatusBanner>({ kind: "", message: "" });

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const openRef = useRef<boolean>(open);
  openRef.current = open;
  const wasOpenRef = useRef<boolean>(open);
  const importSeqRef = useRef<number>(0);
  const selectedMapIdRef = useRef<string>(selectedMapId);
  selectedMapIdRef.current = selectedMapId;
  const tabRefs = useRef<Record<MapSelectTab, HTMLButtonElement | null>>({
    handcrafted: null,
    procedural: null
  });

  useEffect(() => {
    if (!open) {
      importSeqRef.current += 1;
    } else if (!wasOpenRef.current) {
      importSeqRef.current += 1;
      setStatusMessage({ kind: "", message: "" });
      const matchingBuiltin = builtinMaps.find((m) => m.id === currentMapId);
      const targetMap =
        matchingBuiltin ??
        builtinMaps.find((m) => m.id === selectedMapIdRef.current) ??
        builtinMaps[0];
      if (matchingBuiltin) {
        setSelectedMapId(matchingBuiltin.id);
      }
      if (targetMap) {
        setFactionCount((prev) => clampInt(prev, targetMap.minPlayers, targetMap.maxPlayers));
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
        onClose();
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
  }, [open, onClose]);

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

  const selectedMap = useMemo(() => {
    return (
      builtinMaps.find((m) => m.id === selectedMapId) ??
      initialSelectedMap ??
      builtinMaps[0]
    );
  }, [builtinMaps, selectedMapId, initialSelectedMap]);

  const effectiveFactionCount = selectedMap
    ? clampInt(factionCount, selectedMap.minPlayers, selectedMap.maxPlayers)
    : 2;

  const matchSeed = parseSeed(matchSeedInput, DEFAULT_MATCH_SEED);
  const procPreset = MAP_SIZE_PRESETS[procSize];
  const effectiveProcPlayerCount = clampInt(procPlayerCount, 2, procPreset.maxPlayers);
  const procSeed = parseSeed(procSeedInput, DEFAULT_PROC_SEED);

  useEffect(() => {
    if (!open || activeTab !== "procedural") return;
    if (procSeed === debouncedProcSeed) return;
    const timer = window.setTimeout(() => {
      setDebouncedProcSeed(procSeed);
    }, PROC_SEED_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [open, activeTab, procSeed, debouncedProcSeed]);

  const proceduralResult = useMemo((): {
    readonly preview: ProceduralPreview | null;
    readonly error: string | null;
  } => {
    if (!open || activeTab !== "procedural") {
      return { preview: null, error: null };
    }
    try {
      const map = generateProceduralMap({
        seed: debouncedProcSeed,
        size: procSize,
        climate: procClimate,
        playerCount: effectiveProcPlayerCount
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
  }, [open, activeTab, debouncedProcSeed, procSize, procClimate, effectiveProcPlayerCount]);

  if (!open) {
    return null;
  }

  const handleSelectTab = (nextTab: MapSelectTab): void => {
    if (nextTab !== activeTab) {
      setActiveTab(nextTab);
      setStatusMessage({ kind: "", message: "" });
    }
  };

  const handleTabKeyDown = (ev: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
    const currentIdx = MAP_SELECT_TABS.indexOf(activeTab);
    let nextIdx: number | null = null;
    if (ev.key === "ArrowRight") {
      nextIdx = (currentIdx + 1) % MAP_SELECT_TABS.length;
    } else if (ev.key === "ArrowLeft") {
      nextIdx = (currentIdx - 1 + MAP_SELECT_TABS.length) % MAP_SELECT_TABS.length;
    } else if (ev.key === "Home") {
      nextIdx = 0;
    } else if (ev.key === "End") {
      nextIdx = MAP_SELECT_TABS.length - 1;
    }
    if (nextIdx !== null) {
      ev.preventDefault();
      ev.stopPropagation();
      ev.nativeEvent.stopPropagation();
      const nextTab = MAP_SELECT_TABS[nextIdx]!;
      handleSelectTab(nextTab);
      tabRefs.current[nextTab]?.focus();
    }
  };

  const handleSelectBuiltinMap = (map: MapDefinition): void => {
    setSelectedMapId(map.id);
    setFactionCount(defaultFactionCount(map));
    setStatusMessage({ kind: "", message: "" });
  };

  const handleSelectProcSize = (size: MapSizePreset): void => {
    const nextPreset = MAP_SIZE_PRESETS[size];
    setProcSize(size);
    setProcPlayerCount((prev) => clampInt(prev, 2, nextPreset.maxPlayers));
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
    const launchSeed = matchSeed;
    void file
      .text()
      .then((text) => {
        if (!openRef.current || importSeqRef.current !== seq) return;
        const importedMap = parseMapJson(text);
        const importedFactionCount = clampInt(
          Math.min(4, importedMap.maxPlayers),
          importedMap.minPlayers,
          importedMap.maxPlayers
        );
        setStatusMessage({ kind: "", message: "" });
        onStartMatch(importedMap, launchSeed, importedFactionCount);
      })
      .catch((err: unknown) => {
        if (!openRef.current || importSeqRef.current !== seq) return;
        const message = err instanceof Error ? err.message : String(err);
        setStatusMessage({ kind: "err", message: `Failed to import map JSON: ${message}` });
      });
  };

  const resolveLatestProceduralMap = (requireValid: boolean): MapDefinition | null => {
    if (procSeed === debouncedProcSeed && preview) {
      if (requireValid && !preview.validation.valid) {
        return null;
      }
      return preview.map;
    }
    try {
      const latestMap = generateProceduralMap({
        seed: procSeed,
        size: procSize,
        climate: procClimate,
        playerCount: effectiveProcPlayerCount
      });
      setDebouncedProcSeed(procSeed);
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

  const handcraftedFactionOptions = selectedMap
    ? buildRangeOptions(selectedMap.minPlayers, selectedMap.maxPlayers)
    : [2];
  const procPlayerOptions = buildRangeOptions(2, procPreset.maxPlayers);

  const preview = proceduralResult.preview;
  const scoreRatioText =
    preview === null
      ? "—"
      : Number.isFinite(preview.balance.scoreRatio)
        ? preview.balance.scoreRatio.toFixed(2)
        : "∞";

  return (
    <div className="settlement-overlay" data-testid="map-select-modal">
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="settlement-modal map-select-modal-box"
        role="dialog"
        aria-modal="true"
        aria-labelledby="map-select-modal-title"
      >
        <div className="settlement-header">
          <div>
            <div
              id="map-select-modal-title"
              className="hud-title"
              data-testid="map-select-modal-title"
            >
              New Match Setup
            </div>
            <div className="hud-subtitle" data-testid="map-select-subtitle">
              Choose a handcrafted realm, generate a procedural map, or import custom JSON
            </div>
          </div>
          <div className="battle-header-actions">
            <div
              role="tablist"
              aria-label="Realm Source"
              className="hud-chip-row"
              onKeyDown={handleTabKeyDown}
            >
              <button
                ref={(el) => {
                  tabRefs.current.handcrafted = el;
                }}
                id="map-select-tab-handcrafted"
                type="button"
                role="tab"
                aria-selected={activeTab === "handcrafted"}
                aria-controls={
                  activeTab === "handcrafted" ? "map-select-panel-handcrafted" : undefined
                }
                tabIndex={activeTab === "handcrafted" ? 0 : -1}
                className={`hud-chip prog-category-tab ${activeTab === "handcrafted" ? "active" : ""}`}
                data-testid="map-select-tab-handcrafted"
                onClick={() => handleSelectTab("handcrafted")}
              >
                Handcrafted Realms
              </button>
              <button
                ref={(el) => {
                  tabRefs.current.procedural = el;
                }}
                id="map-select-tab-procedural"
                type="button"
                role="tab"
                aria-selected={activeTab === "procedural"}
                aria-controls={
                  activeTab === "procedural" ? "map-select-panel-procedural" : undefined
                }
                tabIndex={activeTab === "procedural" ? 0 : -1}
                className={`hud-chip prog-category-tab ${activeTab === "procedural" ? "active" : ""}`}
                data-testid="map-select-tab-procedural"
                onClick={() => handleSelectTab("procedural")}
              >
                Procedural Realm
              </button>
            </div>
            <button
              type="button"
              className="cam-btn"
              data-testid="map-select-close-btn"
              onClick={onClose}
            >
              Close
            </button>
          </div>
        </div>

        {statusMessage.message && (
          <div
            className={`hud-save-status ${statusMessage.kind}`}
            role={statusMessage.kind === "err" ? "alert" : "status"}
            data-testid="map-select-status"
          >
            {statusMessage.message}
          </div>
        )}

        {activeTab === "handcrafted" ? (
          <div
            role="tabpanel"
            id="map-select-panel-handcrafted"
            aria-labelledby="map-select-tab-handcrafted"
            data-testid="map-select-panel-handcrafted"
            className="dip-panel map-select-panel"
          >
            <section className="settlement-section">
              <div className="hud-section-title">Select Realm</div>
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

            {selectedMap && (
              <section className="settlement-section">
                <div className="hud-section-title">Match Options — {selectedMap.name}</div>
                <div className="religion-status-bar map-select-controls">
                  <label className="dip-select-group">
                    <span className="metric-label">Factions</span>
                    <select
                      className="dip-select"
                      data-testid="map-select-factions"
                      value={effectiveFactionCount}
                      onChange={(ev) => {
                        const parsed = Number.parseInt(ev.target.value, 10);
                        if (Number.isFinite(parsed)) {
                          setFactionCount(
                            clampInt(parsed, selectedMap.minPlayers, selectedMap.maxPlayers)
                          );
                        }
                      }}
                    >
                      {handcraftedFactionOptions.map((count) => (
                        <option key={count} value={count}>
                          {count} Factions
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="dip-select-group">
                    <label htmlFor="map-select-match-seed" className="metric-label">
                      Match Seed
                    </label>
                    <div className="map-select-seed-row">
                      <input
                        id="map-select-match-seed"
                        type="number"
                        className="dip-select map-select-input"
                        data-testid="map-select-match-seed"
                        value={matchSeedInput}
                        min={0}
                        max={4294967295}
                        step={1}
                        onChange={(ev) => setMatchSeedInput(ev.target.value)}
                      />
                      <button
                        type="button"
                        className="cam-btn"
                        data-testid="map-select-match-seed-random"
                        onClick={() => setMatchSeedInput(String(rollRandomSeed()))}
                      >
                        Randomize
                      </button>
                    </div>
                  </div>
                </div>

                <div className="hud-chip-row map-select-actions">
                  <button
                    type="button"
                    className="hud-btn"
                    data-testid="map-select-launch-btn"
                    onClick={() => onStartMatch(selectedMap, matchSeed, effectiveFactionCount)}
                  >
                    Launch Match
                  </button>
                  <button
                    type="button"
                    className="hud-btn-secondary"
                    data-testid="map-select-edit-btn"
                    onClick={() => onOpenEditor(selectedMap)}
                  >
                    Edit in Map Editor
                  </button>
                </div>
              </section>
            )}
          </div>
        ) : (
          <div
            role="tabpanel"
            id="map-select-panel-procedural"
            aria-labelledby="map-select-tab-procedural"
            data-testid="map-select-panel-procedural"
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

                <label className="dip-select-group">
                  <span className="metric-label">Players</span>
                  <select
                    className="dip-select"
                    data-testid="proc-player-count"
                    value={effectiveProcPlayerCount}
                    onChange={(ev) => {
                      const parsed = Number.parseInt(ev.target.value, 10);
                      if (Number.isFinite(parsed)) {
                        setProcPlayerCount(clampInt(parsed, 2, procPreset.maxPlayers));
                      }
                    }}
                  >
                    {procPlayerOptions.map((count) => (
                      <option key={count} value={count}>
                        {count} Players
                      </option>
                    ))}
                  </select>
                </label>

                <div className="dip-select-group">
                  <label htmlFor="proc-seed-input" className="metric-label">
                    Generator Seed
                  </label>
                  <div className="map-select-seed-row">
                    <input
                      id="proc-seed-input"
                      type="number"
                      className="dip-select map-select-input"
                      data-testid="proc-seed-input"
                      value={procSeedInput}
                      min={0}
                      max={4294967295}
                      step={1}
                      onChange={(ev) => setProcSeedInput(ev.target.value)}
                    />
                    <button
                      type="button"
                      className="cam-btn"
                      data-testid="proc-seed-random"
                      onClick={() => {
                        const nextSeed = rollRandomSeed();
                        setProcSeedInput(String(nextSeed));
                        setDebouncedProcSeed(nextSeed);
                      }}
                    >
                      Randomize
                    </button>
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

              <div className="hud-chip-row map-select-actions">
                <button
                  type="button"
                  className="hud-btn"
                  data-testid="proc-launch-btn"
                  disabled={procSeed === debouncedProcSeed && (!preview || !preview.validation.valid)}
                  onClick={() => {
                    const latestMap = resolveLatestProceduralMap(true);
                    if (latestMap) {
                      onStartMatch(latestMap, procSeed, effectiveProcPlayerCount);
                    }
                  }}
                >
                  Launch Procedural Match
                </button>
                <button
                  type="button"
                  className="hud-btn-secondary"
                  data-testid="proc-edit-btn"
                  disabled={procSeed === debouncedProcSeed && !preview}
                  onClick={() => {
                    const latestMap = resolveLatestProceduralMap(false);
                    if (latestMap) {
                      onOpenEditor(latestMap);
                    }
                  }}
                >
                  Customize in Editor
                </button>
              </div>
            </section>
          </div>
        )}

        <div className="map-select-footer">
          <span className="hud-muted">Have a custom Raventide map file?</span>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            style={{ display: "none" }}
            data-testid="map-select-import-input"
            onChange={handleImportFileChange}
          />
          <button
            type="button"
            className="hud-btn-secondary"
            data-testid="map-select-import-btn"
            onClick={handleImportButtonClick}
          >
            Import Custom Map JSON
          </button>
        </div>
      </div>
    </div>
  );
}
