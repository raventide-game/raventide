import { useRef, useState } from "react";
import {
  BOARD_H,
  BOARD_UNIT_STATS,
  BOARD_W,
  REGIMENT_SPECS,
  cellAt,
  cellDistance,
  cellPassable,
  cellsPerTick,
  hasBattleLineOfSight,
  type BattleMap,
  type BoardPoint,
  type CombatTerrainKind,
  type RegimentKind,
  type Season,
  type UnitAction,
  type UnitReaction
} from "@raventide/engine";
import { Scenery, TerrainLayer, UnitGlyph, UnitToken } from "./battleIcons";
import {
  boardPaletteClass,
  percent,
  terrainSummaryLine,
  type FrontLine,
  type SceneryFeature
} from "./battleView";

export interface BoardMarker {
  readonly id: string;
  readonly side: 0 | 1;
  readonly kind: RegimentKind;
  readonly x: number;
  readonly y: number;
  readonly count: number;
  readonly maxCount: number;
  readonly action?: UnitAction | undefined;
  readonly target?: string | undefined;
  readonly routed?: boolean | undefined;
  readonly concealed?: boolean | undefined;
  readonly charging?: boolean | undefined;
  readonly waypoints?: readonly BoardPoint[] | undefined;
  readonly targetId?: string | undefined;
  readonly reaction?: UnitReaction | undefined;
}

export type BoardInteractionMode = "deploy" | "route" | "inspect";

const ACTION_TEXT: Readonly<Record<UnitAction, string>> = {
  IDLE: "waiting",
  MOVE: "moving",
  SHOOT: "shooting",
  MELEE: "fighting in melee",
  FLEE: "fleeing"
};

export function nearestEnemy(
  markers: readonly BoardMarker[],
  unit: BoardMarker
): { readonly enemy: BoardMarker; readonly cells: number } | null {
  let best: { enemy: BoardMarker; cells: number } | null = null;
  for (const m of markers) {
    if (m.side === unit.side) continue;
    const cells = cellDistance(unit.x, unit.y, m.x, m.y);
    if (!best || cells < best.cells) best = { enemy: m, cells };
  }
  return best;
}

export function describeUnit(
  markers: readonly BoardMarker[],
  unit: BoardMarker,
  battleMap?: BattleMap
): string {
  const stats = BOARD_UNIT_STATS[unit.kind];
  const speed = cellsPerTick(unit.kind);
  const onHighGround = battleMap !== undefined && cellAt(battleMap, unit.x, unit.y) === "HIGH_GROUND";
  const effRange = stats.ranged ? stats.range + (onHighGround ? 1 : 0) : 0;
  const parts = [
    `${REGIMENT_SPECS[unit.kind].label} (${unit.count})`,
    `base speed about ${speed} cells per tick`,
    stats.ranged
      ? `bow range 2-${effRange} cells${onHighGround ? " (+1 high ground)" : ""}`
      : "melee only"
  ];
  const near = nearestEnemy(markers, unit);
  if (near) {
    const reach = stats.ranged ? effRange : 1;
    const gap = Math.max(0, near.cells - reach);
    const goal = stats.ranged ? "bow range" : "contact";
    parts.push(
      `nearest enemy ${REGIMENT_SPECS[near.enemy.kind].label} ${near.cells} cells away` +
        (gap > 0 ? ` (about ${Math.ceil(gap / speed)} ticks to ${goal} if it stands still)` : ` (in ${goal})`)
    );
  } else {
    parts.push("no enemy in sight");
  }
  return parts.join(" · ");
}

interface BattleBoardProps {
  readonly markers: readonly BoardMarker[];
  readonly scenery?: readonly SceneryFeature[] | undefined;
  readonly battleMap?: BattleMap | undefined;
  readonly terrain?: CombatTerrainKind | undefined;
  readonly season?: Season | undefined;
  readonly riverBehindDefender?: boolean | undefined;
  readonly fronts?: readonly FrontLine[] | undefined;
  readonly selectedId?: string | null | undefined;
  readonly inspectedUnitId?: string | null | undefined;
  readonly mode?: BoardInteractionMode | undefined;
  readonly canPlace?: ((x: number, y: number) => boolean) | undefined;
  readonly onSelect?: ((id: string) => void) | undefined;
  readonly onInspectUnit?: ((id: string) => void) | undefined;
  readonly onPlace?: ((x: number, y: number) => void) | undefined;
  readonly onToggleWaypoint?: ((x: number, y: number) => void) | undefined;
  readonly onSelectTarget?: ((enemyId: string) => void) | undefined;
}

export function BattleBoard({
  markers,
  scenery = [],
  battleMap,
  terrain = "FARMLAND",
  season,
  riverBehindDefender = false,
  fronts = [],
  selectedId = null,
  inspectedUnitId = null,
  mode = "deploy",
  canPlace,
  onSelect,
  onInspectUnit,
  onPlace,
  onToggleWaypoint,
  onSelectTarget
}: BattleBoardProps) {
  const [dragOver, setDragOver] = useState<string | null>(null);
  const [zoomed, setZoomed] = useState<boolean>(false);
  const [inspectedCell, setInspectedCell] = useState<BoardPoint | null>(null);
  const [focusedCell, setFocusedCell] = useState<BoardPoint>({ x: 0, y: 0 });
  const boardRef = useRef<HTMLDivElement>(null);

  const kinds = [...new Set(markers.map((m) => m.kind))];
  const selected = markers.find((m) => m.id === selectedId) ?? null;
  const showRangeHighlights = selected !== null && onPlace !== undefined;
  const move = showRangeHighlights ? Math.max(1, Math.floor(cellsPerTick(selected.kind))) : 0;
  const selectedOnHigh =
    showRangeHighlights && battleMap !== undefined && cellAt(battleMap, selected.x, selected.y) === "HIGH_GROUND";
  const bow =
    showRangeHighlights && BOARD_UNIT_STATS[selected.kind].ranged
      ? BOARD_UNIT_STATS[selected.kind].range + (selectedOnHigh ? 1 : 0)
      : 0;
  const byId = new Map(markers.map((m) => [m.id, m]));
  const lines = markers.flatMap((m) => {
    const t = m.target ? byId.get(m.target) : undefined;
    return t && (m.action === "SHOOT" || m.action === "MELEE") ? [{ from: m, to: t }] : [];
  });

  // Pre-battle planned routes & target sightlines
  const routePlans = markers
    .filter((m) => m.side === 0 && m.waypoints && m.waypoints.length > 0)
    .map((m) => ({
      unit: m,
      isSelected: m.id === selectedId,
      points: [{ x: m.x, y: m.y }, ...(m.waypoints ?? [])]
    }));

  const targetPlans = markers.flatMap((m) => {
    if (m.side !== 0 || !m.targetId) return [];
    const target = byId.get(m.targetId);
    return target ? [{ from: m, to: target, isSelected: m.id === selectedId }] : [];
  });

  const handleCellActivate = (x: number, y: number, shiftKey: boolean, placeable: boolean, passable: boolean): void => {
    if (battleMap) {
      setInspectedCell({ x, y });
    }
    if (mode === "inspect") {
      return;
    }
    if ((mode === "route" || shiftKey) && selected !== null && onToggleWaypoint && passable) {
      onToggleWaypoint(x, y);
      return;
    }
    if (mode === "deploy" && placeable && selected !== null) {
      onPlace?.(x, y);
    }
  };

  const moveGridFocus = (nx: number, ny: number): void => {
    const cx = Math.max(0, Math.min(BOARD_W - 1, nx));
    const cy = Math.max(0, Math.min(BOARD_H - 1, ny));
    setFocusedCell({ x: cx, y: cy });
    if (battleMap) {
      setInspectedCell({ x: cx, y: cy });
    }
    boardRef.current?.querySelector<HTMLElement>(`[data-testid="board-cell-${cx}-${cy}"]`)?.focus();
  };

  const hasGridNav = battleMap !== undefined || canPlace !== undefined;
  const cells = [];
  for (let y = 0; y < BOARD_H; y++) {
    for (let x = 0; x < BOARD_W; x++) {
      const key = `${x}-${y}`;
      const passable = battleMap ? cellPassable(cellAt(battleMap, x, y)) : true;
      const placeable = passable && (canPlace?.(x, y) ?? false);
      const routable = mode === "route" && selected !== null && onToggleWaypoint !== undefined && passable;
      const inspectable = mode === "inspect" && battleMap !== undefined;
      const interactive = (mode === "deploy" && placeable && selected !== null) || routable || inspectable;
      const isRovingActive = focusedCell.x === x && focusedCell.y === y;
      const d = showRangeHighlights ? cellDistance(selected.x, selected.y, x, y) : Infinity;
      const inMove = d <= move && passable;
      const inBow =
        !inMove &&
        showRangeHighlights &&
        d >= 2 &&
        d <= bow &&
        (!battleMap || hasBattleLineOfSight(battleMap, selected.x, selected.y, x, y));
      const cls = [
        "board-cell",
        placeable && mode === "deploy" ? "zone" : "",
        routable ? "routable" : "",
        inspectable ? "inspectable" : "",
        !passable ? "blocked" : "",
        inspectedCell?.x === x && inspectedCell?.y === y ? "inspected" : "",
        inMove ? "move" : inBow ? "bow" : "",
        dragOver === key ? "drop" : ""
      ]
        .filter(Boolean)
        .join(" ");
      cells.push(
        <div
          key={key}
          className={cls}
          data-testid={`board-cell-${key}`}
          role={interactive ? "button" : undefined}
          tabIndex={hasGridNav ? (isRovingActive ? 0 : -1) : undefined}
          aria-label={
            routable
              ? `Toggle waypoint at column ${x + 1}, row ${y + 1}`
              : inspectable
                ? `Inspect terrain at column ${x + 1}, row ${y + 1}`
                : placeable && selected !== null && mode === "deploy"
                  ? `Place at column ${x + 1}, row ${y + 1}`
                  : undefined
          }
          onFocus={() => {
            setFocusedCell({ x, y });
            if (battleMap) setInspectedCell({ x, y });
          }}
          onMouseEnter={() => {
            if (battleMap) setInspectedCell({ x, y });
          }}
          onClick={(e) => {
            setFocusedCell({ x, y });
            handleCellActivate(x, y, e.shiftKey, placeable, passable);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowUp") {
              e.preventDefault();
              moveGridFocus(x, y - 1);
            } else if (e.key === "ArrowDown") {
              e.preventDefault();
              moveGridFocus(x, y + 1);
            } else if (e.key === "ArrowLeft") {
              e.preventDefault();
              moveGridFocus(x - 1, y);
            } else if (e.key === "ArrowRight") {
              e.preventDefault();
              moveGridFocus(x + 1, y);
            } else if (interactive && (e.key === "Enter" || e.key === " ")) {
              e.preventDefault();
              handleCellActivate(x, y, e.shiftKey, placeable, passable);
            }
          }}
          onDragOver={(e) => {
            if (mode !== "deploy" || !placeable) return;
            e.preventDefault();
            setDragOver(key);
          }}
          onDragLeave={() => {
            if (mode !== "deploy") return;
            setDragOver((k) => (k === key ? null : k));
          }}
          onDrop={(e) => {
            if (mode !== "deploy") return;
            e.preventDefault();
            setDragOver(null);
            if (placeable) onPlace?.(x, y);
          }}
        />
      );
    }
  }

  const paletteCls = boardPaletteClass(terrain, season);

  return (
    <div className="board-wrap">
      <button
        type="button"
        className="hud-chip board-zoom"
        data-testid="board-zoom-btn"
        aria-pressed={zoomed}
        onClick={() => setZoomed((z) => !z)}
      >
        {zoomed ? "Show whole field" : "Zoom in"}
      </button>
      <div className={`board-scroll ${zoomed ? "zoomed" : ""}`}>
        <div ref={boardRef} className={`battle-board ${paletteCls}`} data-testid="battle-board">
          <svg className="board-scenery" viewBox={`0 0 ${BOARD_W} ${BOARD_H}`} preserveAspectRatio="none" aria-hidden="true">
            {battleMap ? (
              <TerrainLayer map={battleMap} terrain={terrain} riverBehindDefender={riverBehindDefender} />
            ) : (
              <Scenery features={scenery} />
            )}
            {fronts.map((f) => (
              <line key={f.side} className={`front-line side-${f.side}`} x1={f.x} y1={0} x2={f.x} y2={BOARD_H} />
            ))}
          </svg>
          {cells}
          <svg className="board-lines" viewBox={`0 0 ${BOARD_W} ${BOARD_H}`} preserveAspectRatio="none" aria-hidden="true">
            {routePlans.map(({ unit, isSelected, points }) => (
              <g key={`route-${unit.id}`} className={`plan-route ${isSelected ? "selected" : ""}`}>
                <polyline
                  className="plan-route-line"
                  points={points.map((p) => `${p.x + 0.5},${p.y + 0.5}`).join(" ")}
                />
                {points.slice(1).map((p, idx) => (
                  <g key={`${unit.id}-wp-${idx}`}>
                    <circle className="plan-waypoint-dot" cx={p.x + 0.5} cy={p.y + 0.5} r={0.28} />
                    <text
                      className="plan-waypoint-num"
                      x={p.x + 0.5}
                      y={p.y + 0.62}
                      fontSize={0.36}
                      textAnchor="middle"
                    >
                      {idx + 1}
                    </text>
                  </g>
                ))}
              </g>
            ))}
            {targetPlans.map(({ from, to, isSelected }) => {
              const start = from.waypoints && from.waypoints.length > 0 ? from.waypoints[from.waypoints.length - 1]! : from;
              return (
                <g key={`target-${from.id}`} className={`plan-target ${isSelected ? "selected" : ""}`}>
                  <line
                    className="plan-target-line"
                    x1={start.x + 0.5}
                    y1={start.y + 0.5}
                    x2={to.x + 0.5}
                    y2={to.y + 0.5}
                  />
                  <circle className="plan-target-ring" cx={to.x + 0.5} cy={to.y + 0.5} r={0.44} />
                </g>
              );
            })}
            {lines.map(({ from, to }) => (
              <line
                key={from.id}
                className={from.action === "SHOOT" ? "shot" : "clash"}
                x1={from.x + 0.5}
                y1={from.y + 0.5}
                x2={to.x + 0.5}
                y2={to.y + 0.5}
              />
            ))}
          </svg>
          {markers.map((m) => {
            const own = m.side === 0 && onSelect !== undefined && mode !== "inspect";
            const targetableEnemy =
              m.side === 1 && selected !== null && onSelectTarget !== undefined && mode !== "inspect";
            const inspectableMarker =
              mode === "inspect" && (onInspectUnit !== undefined || battleMap !== undefined);
            const isAssignedTarget = selected?.targetId === m.id;
            const isSelectedVisual =
              mode === "inspect" ? m.id === inspectedUnitId : m.id === selectedId;
            const title =
              `${m.side === 0 ? "Yours" : "Enemy"}: ${REGIMENT_SPECS[m.kind].label} (${m.count})` +
              ` · strength ${percent(m.count, m.maxCount)}%` +
              (targetableEnemy
                ? isAssignedTarget
                  ? " · priority target (click to clear)"
                  : " · click to assign as priority target"
                : "") +
              (m.action ? ` · ${ACTION_TEXT[m.action]}` : "") +
              (m.charging ? " · charging" : "") +
              (m.concealed ? " · concealed in cover" : "") +
              (m.routed ? " · routed" : "");
            return (
              <button
                key={m.id}
                type="button"
                className={[
                  "board-marker",
                  m.side === 0 ? "own" : "enemy",
                  isSelectedVisual ? "selected" : "",
                  isAssignedTarget ? "targeted" : "",
                  targetableEnemy ? "targetable" : "",
                  m.action ? `act-${m.action}` : "",
                  m.charging ? "charging" : "",
                  m.concealed ? "concealed" : "",
                  m.routed ? "routed" : ""
                ]
                  .filter(Boolean)
                  .join(" ")}
                style={{
                  left: `${(m.x / BOARD_W) * 100}%`,
                  top: `${(m.y / BOARD_H) * 100}%`,
                  width: `${100 / BOARD_W}%`,
                  height: `${100 / BOARD_H}%`
                }}
                data-testid={`board-unit-${m.id}`}
                data-x={m.x}
                data-y={m.y}
                title={title}
                aria-label={title}
                aria-pressed={
                  own
                    ? m.id === selectedId
                    : targetableEnemy
                      ? isAssignedTarget
                      : inspectableMarker && onInspectUnit !== undefined
                        ? m.id === inspectedUnitId
                        : undefined
                }
                aria-disabled={own || targetableEnemy || inspectableMarker ? undefined : true}
                draggable={own && mode === "deploy"}
                onDragStart={(e) => {
                  if (mode !== "deploy") return;
                  e.dataTransfer.setData("text/plain", m.id);
                  onSelect?.(m.id);
                }}
                onDragOver={(e) => {
                  if (mode === "deploy" && own && canPlace?.(m.x, m.y)) e.preventDefault();
                }}
                onDrop={(e) => {
                  if (mode !== "deploy") return;
                  e.preventDefault();
                  if (own && m.id !== selectedId && canPlace?.(m.x, m.y)) onPlace?.(m.x, m.y);
                }}
                onClick={() => {
                  if (battleMap) setInspectedCell({ x: m.x, y: m.y });
                  if (mode === "inspect") {
                    onInspectUnit?.(m.id);
                    return;
                  }
                  if (own) onSelect(m.id);
                  else if (targetableEnemy) onSelectTarget(m.id);
                }}
              >
                <UnitToken kind={m.kind} side={m.side} strength={percent(m.count, m.maxCount)} />
              </button>
            );
          })}
        </div>
      </div>
      {battleMap && (
        <div
          className="board-terrain-readout building-meta"
          data-testid="board-terrain-readout"
          aria-live="polite"
        >
          {inspectedCell
            ? terrainSummaryLine(battleMap, inspectedCell.x, inspectedCell.y, terrain)
            : onPlace !== undefined
              ? "Hover any cell (or switch to Inspect mode) to read its terrain cover, line of sight, and march effects."
              : "Hover or click any cell or unit to inspect terrain cover and unit status."}
        </div>
      )}
      <details className="board-help" data-testid="board-help">
        <summary>How to read the board</summary>
        <ul>
          {kinds.map((kind) => (
            <li key={kind}>
              <UnitGlyph kind={kind} /> {REGIMENT_SPECS[kind].label}
            </li>
          ))}
          <li>Blue heater shield: yours. Red six-sided shield: enemy.</li>
          <li>Bar under a shield: soldiers left of the full strength.</li>
          <li>Red glow: fighting in melee. Gold glow: shooting. Orange pulse: charging. Translucent: concealed in cover. Faded: routed.</li>
          {fronts.length > 0 && <li>Dashed vertical lines: the front edge of each deploy zone.</li>}
          <li>Woods give arrow cover and conceal units at range. Dense Woods also block line of sight.</li>
          <li>High Ground adds +1 bow range, downhill damage, and +2 spotting into woods.</li>
          <li>Fords and Bogs slow movement and weaken melee; Roads and Bridges speed marching.</li>
          <li>Palisade Walls block movement and shield defenders from arrows while archers shoot over them; Gates are passable choke points.</li>
          <li>Select a unit to plot up to 4 route waypoints (Route mode or Shift+Click), click an enemy to set a priority target, and pick its tactical reaction.</li>
        </ul>
      </details>
    </div>
  );
}
