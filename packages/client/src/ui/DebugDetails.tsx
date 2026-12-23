export interface DebugDetailsProps {
  wasmStatus: "loading" | "ready" | "error";
  wasmDetails: string;
  webglStatus: "loading" | "ready" | "error";
  webglDetails: string;
  fowSummary: { visible: number; fog: number; unexplored: number };
  stateHash: string;
}

export function DebugDetails({
  wasmStatus,
  wasmDetails,
  webglStatus,
  webglDetails,
  fowSummary,
  stateHash
}: DebugDetailsProps) {
  return (
    <details className="hud-debug" data-testid="debug-section">
      <summary>Debug</summary>
      {webglStatus === "error" && webglDetails && (
        <div className="hud-muted" data-testid="webgl-error">
          {webglDetails}
        </div>
      )}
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
        <span>WebGL 2.5D</span>
        <span
          className={`hud-value ${webglStatus === "ready" ? "ok" : webglStatus === "error" ? "err" : ""}`}
          data-testid="webgl-status"
          title={webglDetails || undefined}
        >
          {webglStatus}
        </span>
      </div>

      <div className="hud-row">
        <span>WASM Parity</span>
        <span className="hud-value" data-testid="wasm-details">
          {wasmDetails}
        </span>
      </div>
      <div className="hud-row">
        <span>3-Tier FoW</span>
        <span className="hud-value" data-testid="fow-counts">
          {fowSummary.visible} Vis · {fowSummary.fog} Fog · {fowSummary.unexplored} Unexplored
        </span>
      </div>
      <div className="hud-hash" data-testid="state-hash">
        {stateHash}
      </div>
    </details>
  );
}
