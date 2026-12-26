import { memo } from "react";
import type { BattleMap, CellFeature, CombatTerrainKind, RegimentKind } from "@raventide/engine";
import { cellAt } from "@raventide/engine";
import type { SceneryFeature } from "./battleView";

const GLYPHS: Readonly<Record<RegimentKind, string>> = {
  HIRD_WARRIORS: "M10 3v11M7 12h6M10 14v3",
  SPEARMEN: "M5 16 14 7M14 7l-3 .5L15.5 4 14.5 9Z",
  SHIELDMAIDENS: "M10 3 16 6v5q0 5-6 7-6-2-6-7V6ZM10 6v8",
  VALKYRIE_GUARD: "M4 8l6-5 6 5-2 7-4 3-4-3ZM10 5v10M7 10h6",
  AXEMEN: "M7 17 12 4M11 5q5-2 5 5-4 1-6-2",
  HUSKARLS: "M10 4a6 6 0 1 0 .1 0ZM10 8.5v3M8.5 10h3",
  BERSERKERS: "M5 16 15 4M15 16 5 4M10 3v3",
  ARCHERS: "M7 3q9 7 0 14M7 3v14M4 10h11M13 8l2 2-2 2",
  HUNTERS: "M6 2q10 8 0 16M6 2v16M3 10h14M14 7l3 3-3 3",
  OUTRIDERS: "M4 14q3-6 8-8l4 1-2 4-4 1 3 5H4Z",
  HEAVY_CAVALRY: "M4 15 8 7l5-4 3 3-2 4 2 5H4ZM10 6h4",
  SLEIPNIR_RIDERS: "M3 16 15 4M13 3l4 1-1 4M5 13l5-5 4 4-4 5H5Z",
  SCOUTS: "M3 10q7-7 14 0-7 7-14 0ZM10 8.5v3",
  SHIP_CREW: "M3 12q7 8 14 0ZM10 12V3l5 6h-5",
  DRAKKAR_MARINES: "M2 13q8 7 16 0ZM10 13V3l6 7h-6M4 10l-1-3M16 10l1-3"
};

const SHIELDS = [
  "M2 2h16v7q0 7-8 10-8-3-8-10Z",
  "M10 1 18 5v9l-8 5-8-5V5Z"
] as const;

export function UnitGlyph({ kind }: { readonly kind: RegimentKind }) {
  return (
    <svg className="unit-glyph" viewBox="0 0 20 20" aria-hidden="true">
      <path d={GLYPHS[kind]} />
    </svg>
  );
}

export function UnitToken({ kind, side, strength }: {
  readonly kind: RegimentKind;
  readonly side: 0 | 1;
  readonly strength: number;
}) {
  return (
    <svg className="unit-token" viewBox="0 0 20 24" aria-hidden="true">
      <path className="token-shield" d={SHIELDS[side]} />
      <path className="token-glyph" d={GLYPHS[kind]} />
      <rect className="token-bar-back" x="2" y="20.5" width="16" height="3" />
      <rect className="token-bar" x="2" y="20.5" width={(16 * strength) / 100} height="3" />
    </svg>
  );
}

const SCENERY_PATHS: Readonly<Record<SceneryFeature["type"], string>> = {
  tree: "M0-.7.5.2H.15V.6H-.15V.2H-.5Z",
  hill: "M-1.2.4Q0-1 1.2.4Z",
  peak: "M-1.1.6 0-1 .4-.3.6-.5 1.3.6Z",
  field: "M-1-.5H1M-1 0H1M-1 .5H1",
  shore: "M-1 0q.5-.5 1 0t1 0",
  house: "M-.6.6V-.1L0-.6.6-.1V.6Z",
  snow: "M-.4 0H.4M0-.4V.4M-.3-.3.3.3M.3-.3-.3.3",
  river: "M0-.7V.7",
  wall: "M-.3-.5H.3V-.2H.1V.2H.3V.5H-.3Z"
};

export function Scenery({ features }: { readonly features: readonly SceneryFeature[] }) {
  return (
    <>
      {features.map((f, i) => (
        <path key={i} className={`scenery-${f.type}`} d={SCENERY_PATHS[f.type]} transform={`translate(${f.x} ${f.y})`} />
      ))}
    </>
  );
}

function cellHash(x: number, y: number): number {
  return (((x * 37 + y * 61) ^ (x * 13)) >>> 0) % 100;
}

function isWaterCell(map: BattleMap, x: number, y: number): boolean {
  if (x < 0 || x >= map.width || y < 0 || y >= map.height) return false;
  const f = cellAt(map, x, y);
  return f === "DEEP_WATER" || f === "FORD";
}

function isBridgeRoad(map: BattleMap, x: number, y: number): boolean {
  const north = isWaterCell(map, x, y - 1);
  const south = isWaterCell(map, x, y + 1);
  if (north && south) return true;
  if (north) {
    return (
      (x > 0 && cellAt(map, x - 1, y) === "ROAD" && isWaterCell(map, x - 1, y + 1)) ||
      (x + 1 < map.width && cellAt(map, x + 1, y) === "ROAD" && isWaterCell(map, x + 1, y + 1))
    );
  }
  if (south) {
    return (
      (x > 0 && cellAt(map, x - 1, y) === "ROAD" && isWaterCell(map, x - 1, y - 1)) ||
      (x + 1 < map.width && cellAt(map, x + 1, y) === "ROAD" && isWaterCell(map, x + 1, y - 1))
    );
  }
  return false;
}

function renderCellArtwork(
  map: BattleMap,
  f: CellFeature,
  x: number,
  y: number,
  terrain: CombatTerrainKind
) {
  const h = cellHash(x, y);
  const ox = ((h % 7) - 3) * 0.03;
  const oy = ((Math.floor(h / 7) % 7) - 3) * 0.03;
  switch (f) {
    case "OPEN":
      if (terrain === "FARMLAND" && h % 7 === 0) {
        return <path className="terrain-detail-field" d={`M${x + 0.15} ${y + 0.35}h.7M${x + 0.15} ${y + 0.65}h.7`} />;
      }
      if (terrain === "TUNDRA" && h % 6 === 0) {
        return <circle className="terrain-detail-snow" cx={x + 0.5 + ox} cy={y + 0.5 + oy} r={0.08} />;
      }
      return null;
    case "ROAD": {
      const bridge = isBridgeRoad(map, x, y);
      return (
        <g className={`terrain-feature ${bridge ? "tf-bridge" : "tf-road"}`}>
          <rect x={x} y={y + 0.14} width={1} height={0.72} rx={0.08} />
          {bridge && (
            <path
              className="tf-bridge-planks"
              d={`M${x + 0.2} ${y + 0.16}v.68M${x + 0.5} ${y + 0.16}v.68M${x + 0.8} ${y + 0.16}v.68`}
            />
          )}
        </g>
      );
    }
    case "WOODS":
      return (
        <g className="terrain-feature tf-woods">
          <rect className="tf-woods-pad" x={x + 0.03} y={y + 0.03} width={0.94} height={0.94} rx={0.22} />
          <path
            className="tf-tree"
            d={`M${x + 0.32 + ox} ${y + 0.16}l.2.42h-.4ZM${x + 0.72 - ox} ${y + 0.32}l.22.46h-.44Z`}
          />
        </g>
      );
    case "DENSE_WOODS":
      return (
        <g className="terrain-feature tf-dense-woods">
          <rect className="tf-dense-pad" x={x} y={y} width={1} height={1} rx={0.14} />
          <path
            className="tf-dense-tree"
            d={
              `M${x + 0.28} ${y + 0.1}l.24.46h-.48Z` +
              `M${x + 0.72} ${y + 0.14}l.24.46h-.48Z` +
              `M${x + 0.5 + ox} ${y + 0.32}l.28.52h-.56Z`
            }
          />
        </g>
      );
    case "HIGH_GROUND":
      return (
        <g className="terrain-feature tf-high">
          <rect className="tf-high-pad" x={x + 0.02} y={y + 0.02} width={0.96} height={0.96} rx={0.18} />
          <path className="tf-high-ridge" d={`M${x + 0.14} ${y + 0.68}Q${x + 0.5} ${y + 0.18} ${x + 0.86} ${y + 0.68}`} />
        </g>
      );
    case "BOG":
      return (
        <g className="terrain-feature tf-bog">
          <rect className="tf-bog-pad" x={x + 0.02} y={y + 0.02} width={0.96} height={0.96} rx={0.2} />
          <path
            className="tf-bog-reeds"
            d={`M${x + 0.25} ${y + 0.72}l.06-.34M${x + 0.34} ${y + 0.72}l-.04-.28M${x + 0.68} ${y + 0.64}l.05-.3`}
          />
        </g>
      );
    case "FORD":
      return (
        <g className="terrain-feature tf-ford">
          <rect className="tf-ford-pad" x={x} y={y} width={1} height={1} />
          <circle className="tf-ford-stone" cx={x + 0.32} cy={y + 0.38} r={0.11} />
          <circle className="tf-ford-stone" cx={x + 0.68} cy={y + 0.65} r={0.1} />
          <path className="tf-water-wave" d={`M${x + 0.14} ${y + 0.55}q.18-.12.36 0t.36 0`} />
        </g>
      );
    case "DEEP_WATER":
      return (
        <g className="terrain-feature tf-water">
          <rect className="tf-water-pad" x={x} y={y} width={1} height={1} />
          <path
            className="tf-water-wave"
            d={`M${x + 0.12} ${y + 0.35}q.19-.12.38 0t.38 0M${x + 0.12} ${y + 0.7}q.19-.12.38 0t.38 0`}
          />
        </g>
      );
    case "OBSTACLE":
      if (terrain === "SETTLEMENT") {
        return (
          <g className="terrain-feature tf-house">
            <rect className="tf-house-base" x={x + 0.12} y={y + 0.38} width={0.76} height={0.5} />
            <path className="tf-house-roof" d={`M${x + 0.06} ${y + 0.42}L${x + 0.5} ${y + 0.1}L${x + 0.94} ${y + 0.42}Z`} />
          </g>
        );
      }
      return (
        <g className="terrain-feature tf-rocks">
          <path
            className="tf-rock-shape"
            d={`M${x + 0.08} ${y + 0.86}L${x + 0.36} ${y + 0.18}L${x + 0.58} ${y + 0.44}L${x + 0.74} ${y + 0.24}L${x + 0.94} ${y + 0.86}Z`}
          />
        </g>
      );
    case "WALL":
      return (
        <g className="terrain-feature tf-wall">
          <rect className="tf-wall-beam" x={x + 0.24} y={y} width={0.52} height={1} />
          <path
            className="tf-wall-stakes"
            d={`M${x + 0.24} ${y + 0.25}h.52M${x + 0.24} ${y + 0.5}h.52M${x + 0.24} ${y + 0.75}h.52`}
          />
        </g>
      );
    case "GATE":
      return (
        <g className="terrain-feature tf-gate">
          <rect className="tf-gate-floor" x={x + 0.1} y={y + 0.05} width={0.8} height={0.9} rx={0.08} />
          <rect className="tf-gate-post" x={x + 0.22} y={y + 0.04} width={0.56} height={0.14} />
          <rect className="tf-gate-post" x={x + 0.22} y={y + 0.82} width={0.56} height={0.14} />
        </g>
      );
  }
}

export const TerrainLayer = memo(function TerrainLayer({
  map,
  terrain,
  riverBehindDefender = false
}: {
  readonly map: BattleMap;
  readonly terrain: CombatTerrainKind;
  readonly riverBehindDefender?: boolean | undefined;
}) {
  const nodes = [];
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const f = cellAt(map, x, y);
      const art = renderCellArtwork(map, f, x, y, terrain);
      if (art) {
        nodes.push(<g key={`${x}-${y}`}>{art}</g>);
      }
    }
  }
  return (
    <>
      {nodes}
      {riverBehindDefender && (
        <path
          className="scenery-river"
          d={`M${map.width - 0.18} 0Q${map.width - 0.5} ${map.height * 0.33} ${map.width - 0.15} ${map.height * 0.66}T${map.width - 0.22} ${map.height}`}
        />
      )}
    </>
  );
});
