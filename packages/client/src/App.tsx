import {
  applyTurnBatch,
  computeStateHash,
  createInitialState,
  HexMap,
  loadSimWasm,
  MOVE_COST_SCALE,
  TERRAIN_SPECS,
  TsPathfinder,
  TWIN_FJORDS_MAP,
  Xoshiro128StarStar,
  type GameState,
  type MapTile,
  type MovementMode,
  type PathResult
} from "@raventide/engine";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  mountWorldScene,
  type CameraViewState,
  type HexGridMode,
  type WorldSceneHandle
} from "./renderer/worldScene";
import { cycleHexGridMode } from "./renderer/terrainMath";

const INITIAL_CONFIG = {
  seed: 79301,
  mapId: "twin-fjords",
  factions: [
    { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
    { id: "clan-astrid", name: "Clan Astrid", isHuman: false }
  ]
} as const;

const MOVEMENT_MODES: ReadonlyArray<{ readonly id: MovementMode; readonly label: string }> = [
  { id: "land", label: "Land" },
  { id: "naval_shallow", label: "Fjord Ship" },
  { id: "naval_ocean", label: "Ocean Ship" },
  { id: "amphibious", label: "Amphibious" }
];

function formatMoveCost(cost: number | null): string {
  if (cost === null) return "Impassable";
  return `${(cost / MOVE_COST_SCALE).toFixed(1)} MP`;
}

function formatVisibility(effect: string): string {
  switch (effect) {
    case "blocks_los_and_hides":
      return "Blocks LoS · Hides Units";
    case "vision_plus_1":
      return "+1 Vision Range";
    case "blocks_los":
      return "Blocks LoS";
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

export function App() {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<WorldSceneHandle | null>(null);

  const hexMap = useMemo(() => HexMap.fromDefinition(TWIN_FJORDS_MAP), []);
  const pathfinder = useMemo(() => new TsPathfinder(), []);

  const [gameState, setGameState] = useState<GameState>(() => createInitialState(INITIAL_CONFIG));
  const [wasmStatus, setWasmStatus] = useState<"loading" | "ready" | "error">("loading");
  const [wasmDetails, setWasmDetails] = useState<string>("Initializing sim-wasm...");
  const [webglStatus, setWebglStatus] = useState<"loading" | "ready" | "error">("loading");
  const [webglDetails, setWebglDetails] = useState<string>("");

  const [selectedTile, setSelectedTile] = useState<MapTile | null>(() => {
    const start0 = TWIN_FJORDS_MAP.starts[0];
    return start0 ? (hexMap.getTile(start0) ?? null) : null;
  });
  const [targetTile, setTargetTile] = useState<MapTile | null>(null);
  const [hoveredTile, setHoveredTile] = useState<MapTile | null>(null);
  const [movementMode, setMovementMode] = useState<MovementMode>("land");
  const [hexGridMode, setHexGridMode] = useState<HexGridMode>("bold");
  const hexGridModeRef = useRef<HexGridMode>(hexGridMode);
  hexGridModeRef.current = hexGridMode;
  const [cameraState, setCameraState] = useState<CameraViewState>({
    targetX: 0,
    targetZ: 0,
    distance: 28,
    yaw: 0
  });

  const stateHash = useMemo(() => computeStateHash(gameState), [gameState]);

  const pathResult: PathResult | null = useMemo(() => {
    if (!selectedTile || !targetTile) {
      return null;
    }
    return pathfinder.findPath(hexMap, selectedTile, targetTile, movementMode);
  }, [hexMap, pathfinder, selectedTile, targetTile, movementMode]);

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
    const el = canvasHostRef.current;
    if (!el) {
      setWebglStatus("error");
      setWebglDetails("Canvas host element unavailable");
      return undefined;
    }
    try {
      const handle = mountWorldScene(el, hexMap, {
        initialGridMode: hexGridModeRef.current,
        onSelectHex: (tile, isPathClick) => {
          if (isPathClick) {
            setTargetTile(tile);
          } else {
            setSelectedTile(tile);
            setTargetTile(null);
          }
        },
        onHoverHex: (tile) => {
          setHoveredTile(tile);
        },
        onCameraChange: (next) => {
          setCameraState(next);
        },
        onGridModeChange: (mode) => {
          setHexGridMode(mode);
        }
      });
      sceneRef.current = handle;
      const start0 = TWIN_FJORDS_MAP.starts[0];
      if (start0) {
        handle.selectHex(start0);
      }
      setWebglStatus("ready");
      setWebglDetails("");
      return () => {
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

  useEffect(() => {
    sceneRef.current?.selectHex(selectedTile);
  }, [selectedTile]);

  useEffect(() => {
    sceneRef.current?.setPathPreview(pathResult?.found ? pathResult.path : []);
  }, [pathResult]);

  const handleAdvanceSeason = () => {
    setGameState((prev) =>
      applyTurnBatch(prev, {
        turn: prev.turn,
        commands: [{ type: "RECORD_DEED", factionId: "clan-bjorn", renownDelta: 5 }]
      }).state
    );
  };

  const handleFocusStart = (slot: number) => {
    const start = hexMap.starts.find((s) => s.slot === slot);
    if (!start) return;
    const tile = hexMap.getTile(start) ?? null;
    setSelectedTile(tile);
    setTargetTile(null);
    sceneRef.current?.focusHex(start);
  };

  const handlePreviewRouteToRival = () => {
    const origin = selectedTile ?? (hexMap.starts[0] ? hexMap.getTile(hexMap.starts[0]) ?? null : null);
    const rival = hexMap.starts[1] ? hexMap.getTile(hexMap.starts[1]) ?? null : null;
    if (!origin || !rival) return;
    setSelectedTile(origin);
    setTargetTile(rival);
  };

  const selectedSpec = selectedTile ? TERRAIN_SPECS[selectedTile.terrain] : null;
  const riverCount = selectedTile ? countRiverEdges(selectedTile.riverEdges) : 0;
  const activeModeLabel =
    MOVEMENT_MODES.find((m) => m.id === movementMode)?.label ?? movementMode;

  return (
    <div className="app-shell">
      <div className="canvas-host" ref={canvasHostRef} data-testid="canvas-host" />

      <aside className="hud-panel hud-left">
        <div className="hud-header">
          <div className="hud-brand">
            <img
              src={`${import.meta.env.BASE_URL}logo.png`}
              alt="Raventide crest"
              className="hud-logo"
              data-testid="brand-logo"
            />
            <div>
              <div className="hud-title">Raventide</div>
              <div className="hud-subtitle" data-testid="map-label">
                {hexMap.name} · {hexMap.tiles.length} Hexes
              </div>
            </div>
          </div>
          <span className="hud-badge">M1.5</span>
        </div>

        <div className="hud-row">
          <span>Season / Year</span>
          <span className="hud-value" data-testid="turn-label">
            Turn {gameState.turn} · {gameState.season} {gameState.year}
          </span>
        </div>

        <div className="hud-row">
          <span>Rust/WASM Sim</span>
          <span
            className={`hud-value ${wasmStatus === "ready" ? "ok" : wasmStatus === "error" ? "err" : ""}`}
            data-testid="wasm-status"
          >
            {wasmStatus}
          </span>
        </div>

        <div className="hud-row">
          <span>WASM Parity</span>
          <span className="hud-value" data-testid="wasm-details">
            {wasmDetails}
          </span>
        </div>

        <div className="hud-row">
          <span>WebGL 2.5D</span>
          <span
            className={`hud-value ${webglStatus === "ready" ? "ok" : webglStatus === "error" ? "err" : ""}`}
            data-testid="webgl-status"
            title={webglDetails || undefined}
          >
            {webglStatus}
          </span>
        </div>
        {webglDetails && (
          <div className="hud-row">
            <span>WebGL Error</span>
            <span className="hud-value err" data-testid="webgl-details">
              {webglDetails}
            </span>
          </div>
        )}

        <div className="hud-hash" data-testid="state-hash">
          {stateHash}
        </div>

        <div className="hud-section-label">Start Holds</div>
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

        <button
          type="button"
          className="hud-btn"
          data-testid="advance-season-btn"
          onClick={handleAdvanceSeason}
        >
          Advance Season
        </button>
      </aside>

      <aside className="hud-panel hud-right" data-testid="hex-inspector">
        <div className="hud-section-title">Hex Inspector</div>
        {selectedTile && selectedSpec ? (
          <>
            <div className="hud-row">
              <span>Location</span>
              <span className="hud-value" data-testid="selected-hex-name">
                {selectedTile.settlementName ?? selectedSpec.label}
              </span>
            </div>
            <div className="hud-row">
              <span>Axial (q, r)</span>
              <span className="hud-value" data-testid="selected-hex-coords">
                ({selectedTile.q}, {selectedTile.r})
              </span>
            </div>
            <div className="hud-row">
              <span>Terrain</span>
              <span className="hud-value" data-testid="selected-hex-terrain">
                {selectedSpec.label}
                {selectedTile.isPass ? " (Pass)" : ""}
              </span>
            </div>
            <div className="hud-row">
              <span>Elevation</span>
              <span className="hud-value" data-testid="selected-hex-elevation">
                Tier {selectedTile.elevation}
              </span>
            </div>
            <div className="hud-row">
              <span>Land / Naval</span>
              <span className="hud-value">
                {selectedTile.terrain === "MOUNTAINS" && !selectedTile.isPass
                  ? "Impassable"
                  : formatMoveCost(selectedSpec.landMoveCost)}{" "}
                /{" "}
                {selectedTile.hasHarbor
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
              <span>Visibility</span>
              <span className="hud-value">{formatVisibility(selectedSpec.visibilityEffect)}</span>
            </div>
            <div className="hud-row">
              <span>Yield</span>
              <span className="hud-value">{selectedSpec.primaryYield.join(", ")}</span>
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

        <div className="hud-section-label">Pathfinding Preview (Shift+Click / Right-Click)</div>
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

        <button
          type="button"
          className="hud-btn-secondary"
          data-testid="preview-rival-route-btn"
          onClick={handlePreviewRouteToRival}
        >
          Plot Route to Ulfheim
        </button>

        <div className="hud-path-box" data-testid="path-summary">
          {pathResult ? (
            pathResult.found ? (
              <>
                Route: {pathResult.path.length - 1} steps ·{" "}
                {(pathResult.totalCost / MOVE_COST_SCALE).toFixed(1)} MP ({pathResult.nodesExplored}{" "}
                nodes)
              </>
            ) : (
              <>No valid {activeModeLabel} route to ({targetTile?.q}, {targetTile?.r})</>
            )
          ) : (
            <>Select a hex, then Shift+Click a destination</>
          )}
        </div>

        {hoveredTile && (
          <div className="hud-hover-line" data-testid="hover-hex">
            Hover: ({hoveredTile.q}, {hoveredTile.r}) ·{" "}
            {hoveredTile.settlementName ?? TERRAIN_SPECS[hoveredTile.terrain].label}
          </div>
        )}
      </aside>

      <div className="hud-bottom-bar">
        <div className="camera-controls">
          <button
            type="button"
            className="cam-btn"
            data-testid="cam-pan-left"
            onClick={() => sceneRef.current?.panBy(-3, 0)}
            title="Pan West"
          >
            ◀
          </button>
          <button
            type="button"
            className="cam-btn"
            data-testid="cam-pan-up"
            onClick={() => sceneRef.current?.panBy(0, 3)}
            title="Pan North"
          >
            ▲
          </button>
          <button
            type="button"
            className="cam-btn"
            data-testid="cam-pan-down"
            onClick={() => sceneRef.current?.panBy(0, -3)}
            title="Pan South"
          >
            ▼
          </button>
          <button
            type="button"
            className="cam-btn"
            data-testid="cam-pan-right"
            onClick={() => sceneRef.current?.panBy(3, 0)}
            title="Pan East"
          >
            ▶
          </button>
          <span className="cam-sep" />
          <button
            type="button"
            className="cam-btn"
            data-testid="cam-zoom-in"
            onClick={() => sceneRef.current?.zoomBy(-4)}
            title="Zoom In"
          >
            +
          </button>
          <button
            type="button"
            className="cam-btn"
            data-testid="cam-zoom-out"
            onClick={() => sceneRef.current?.zoomBy(4)}
            title="Zoom Out"
          >
            −
          </button>
          <span className="cam-sep" />
          <button
            type="button"
            className="cam-btn"
            data-testid="cam-rotate-left"
            onClick={() => sceneRef.current?.rotateBy(-0.35)}
            title="Rotate Left (Q)"
          >
            ⟲
          </button>
          <button
            type="button"
            className="cam-btn"
            data-testid="cam-rotate-right"
            onClick={() => sceneRef.current?.rotateBy(0.35)}
            title="Rotate Right (E)"
          >
            ⟳
          </button>
          <button
            type="button"
            className="cam-btn"
            data-testid="cam-reset"
            onClick={() => sceneRef.current?.resetView()}
            title="Reset Camera"
          >
            Reset
          </button>
          <span className="cam-sep" />
          <button
            type="button"
            className="cam-btn"
            data-testid="grid-mode-btn"
            onClick={() => {
              const next = cycleHexGridMode(hexGridMode);
              if (sceneRef.current) {
                sceneRef.current.setHexGridMode(next);
              } else {
                setHexGridMode(next);
              }
            }}
            title="Cycle Hex Grid Border (G)"
          >
            Grid: {hexGridMode === "bold" ? "Bold" : hexGridMode === "subtle" ? "Subtle" : "Off"}
          </button>
        </div>
        <div className="camera-readout" data-testid="camera-state">
          Cam ({cameraState.targetX.toFixed(1)}, {cameraState.targetZ.toFixed(1)}) · Zoom{" "}
          {cameraState.distance.toFixed(1)} · Yaw {cameraState.yaw.toFixed(2)}
        </div>
      </div>
    </div>
  );
}
