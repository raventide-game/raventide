import type { BuildingKind } from "@raventide/engine";

const SYMBOL_PATHS: Record<BuildingKind, string[]> = {
  FARMSTEAD: ["M6 16l10-8 10 8v10H6z", "M14 26v-6h4v6"],
  GRANARY: ["M9 10v12c0 2 3 3 7 3s7-1 7-3V10", "M9 10c0 2 3 3 7 3s7-1 7-3-3-3-7-3-7 1-7 3z"],
  WHARF: ["M4 14h24", "M8 14v10M16 14v10M24 14v10", "M4 24h24"],
  LUMBER_CAMP: ["M9 20a3 3 0 1 0 6 0 3 3 0 1 0-6 0", "M17 20a3 3 0 1 0 6 0 3 3 0 1 0-6 0", "M13 14a3 3 0 1 0 6 0 3 3 0 1 0-6 0", "M6 26h20"],
  IRON_MINE: ["M5 14q11-9 22 0", "M16 14v12", "M11 26h10"],
  TRADING_POST: ["M16 6v20", "M8 10h16", "M6 10l-3 8h6z", "M26 10l-3 8h6z", "M11 26h10"],
  TRAINING_YARD: ["M16 7a9 9 0 1 0 0 18 9 9 0 1 0 0-18", "M16 12a4 4 0 1 0 0 8 4 4 0 1 0 0-8", "M16 16l9-9"],
  PALISADE: ["M6 26V10l3-3 3 3v16", "M12 26V10l3-3 3 3v16", "M18 26V10l3-3 3 3v16", "M4 26h24"],
  ARCHERY_RANGE: ["M10 5c-6 6-6 16 0 22", "M10 5v22", "M10 16h16", "M22 13l4 3-4 3"],
  SHIPYARD: ["M4 18h24l-4 6H8z", "M16 18V6l8 10"],
  RUNESTONE: ["M10 26V8q6-5 12 0v18z", "M16 12v8", "M13 15l3-3 3 3"],
  SHRINE: ["M8 26V14l8-7 8 7v12", "M6 26h20", "M12 26v-6h8v6"],
  CHURCH: ["M16 4v10", "M12 8h8", "M8 16h16v10H8z", "M14 26v-4h4v4"],
  THRALL_QUARTERS: ["M11 10a4 4 0 1 0 0 8 4 4 0 1 0 0-8", "M21 14a4 4 0 1 0 0 8 4 4 0 1 0 0-8", "M14 15l4 2"],
  THING_ASSEMBLY: ["M16 6a10 10 0 1 0 0 20 10 10 0 1 0 0-20", "M16 6v4M16 22v4M6 16h4M22 16h4"]
};

export function BuildingSymbol({ kind }: { kind: BuildingKind }) {
  return (
    <svg
      className="building-symbol"
      viewBox="0 0 32 32"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {SYMBOL_PATHS[kind].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
