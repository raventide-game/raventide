import {
  applyTurnBatch,
  computeStateHash,
  createInitialState,
  loadSimWasm,
  Xoshiro128StarStar,
  type GameState
} from "@ravenswake/engine";
import { useEffect, useMemo, useRef, useState } from "react";
import { mountHexPreviewScene } from "./renderer/previewScene";

const INITIAL_CONFIG = {
  seed: 79301,
  mapId: "twin-fjords",
  factions: [
    { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
    { id: "clan-astrid", name: "Clan Astrid", isHuman: false }
  ]
} as const;

export function App() {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const [gameState, setGameState] = useState<GameState>(() => createInitialState(INITIAL_CONFIG));
  const [wasmStatus, setWasmStatus] = useState<"loading" | "ready" | "error">("loading");
  const [wasmDetails, setWasmDetails] = useState<string>("Initializing sim-wasm...");
  const [webglStatus, setWebglStatus] = useState<"loading" | "ready" | "error">("loading");

  const stateHash = useMemo(() => computeStateHash(gameState), [gameState]);

  useEffect(() => {
    let cancelled = false;
    async function initWasm() {
      try {
        const wasmUrl = `${import.meta.env.BASE_URL}wasm/ravenswake_sim_wasm.wasm`;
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
      return undefined;
    }
    try {
      const handle = mountHexPreviewScene(el);
      setWebglStatus("ready");
      return () => handle.dispose();
    } catch {
      setWebglStatus("error");
      return undefined;
    }
  }, []);

  const handleAdvanceSeason = () => {
    setGameState((prev) =>
      applyTurnBatch(prev, {
        turn: prev.turn,
        commands: [{ type: "RECORD_DEED", factionId: "clan-bjorn", renownDelta: 5 }]
      }).state
    );
  };

  return (
    <div className="app-shell">
      <div className="canvas-host" ref={canvasHostRef} data-testid="canvas-host" />
      <aside className="hud-panel">
        <div className="hud-title">Ravenswake</div>
        <div className="hud-subtitle">M0 Foundation · Deterministic Engine + Rust/WASM</div>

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
          >
            {webglStatus}
          </span>
        </div>

        <div className="hud-hash" data-testid="state-hash">
          {stateHash}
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
    </div>
  );
}
