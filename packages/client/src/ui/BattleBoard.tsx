import { useState } from "react";
import {
  BOARD_H,
  BOARD_UNIT_STATS,
  BOARD_W,
  REGIMENT_SPECS,
  cellDistance,
  cellsPerTick,
  type RegimentKind,
  type UnitAction
} from "@raventide/engine";
import { Scenery, UnitGlyph, UnitToken } from "./battleIcons";
import { percent, type FrontLine, type SceneryFeature } from "./battleView";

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
}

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

export function describeUnit(markers: readonly BoardMarker[], unit: BoardMarker): string {
  const stats = BOARD_UNIT_STATS[unit.kind];
  const speed = cellsPerTick(unit.kind);
  const parts = [
    `${REGIMENT_SPECS[unit.kind].label} (${unit.count})`,
    `base speed about ${speed} cells per tick`,
    stats.ranged ? `bow range 2-${stats.range} cells` : "melee only"
  ];
  const near = nearestEnemy(markers, unit);
  if (near) {
    const reach = stats.ranged ? stats.range : 1;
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
  readonly scenery: readonly SceneryFeature[];
  readonly fronts?: readonly FrontLine[] | undefined;
  readonly selectedId?: string | null | undefined;
  readonly canPlace?: ((x: number, y: number) => boolean) | undefined;
  readonly onSelect?: ((id: string) => void) | undefined;
  readonly onPlace?: ((x: number, y: number) => void) | undefined;
}

export function BattleBoard({ markers, scenery, fronts = [], selectedId = null, canPlace, onSelect, onPlace }: BattleBoardProps) {
  const [dragOver, setDragOver] = useState<string | null>(null);
  const [zoomed, setZoomed] = useState<boolean>(false);
  const kinds = [...new Set(markers.map((m) => m.kind))];
  const selected = markers.find((m) => m.id === selectedId) ?? null;
  const move = selected ? Math.max(1, Math.floor(cellsPerTick(selected.kind))) : 0;
  const bow = selected && BOARD_UNIT_STATS[selected.kind].ranged ? BOARD_UNIT_STATS[selected.kind].range : 0;
  const byId = new Map(markers.map((m) => [m.id, m]));
  const lines = markers.flatMap((m) => {
    const t = m.target ? byId.get(m.target) : undefined;
    return t && (m.action === "SHOOT" || m.action === "MELEE") ? [{ from: m, to: t }] : [];
  });

  const cells = [];
  for (let y = 0; y < BOARD_H; y++) {
    for (let x = 0; x < BOARD_W; x++) {
      const key = `${x}-${y}`;
      const placeable = canPlace?.(x, y) ?? false;
      const focusable = placeable && selected !== null;
      const d = selected ? cellDistance(selected.x, selected.y, x, y) : Infinity;
      const cls = [
        "board-cell",
        placeable ? "zone" : "",
        d <= move ? "move" : d <= bow ? "bow" : "",
        dragOver === key ? "drop" : ""
      ].join(" ");
      cells.push(
        <div
          key={key}
          className={cls}
          data-testid={`board-cell-${key}`}
          role={focusable ? "button" : undefined}
          tabIndex={focusable ? 0 : undefined}
          aria-label={focusable ? `Place at column ${x + 1}, row ${y + 1}` : undefined}
          onClick={() => {
            if (focusable) onPlace?.(x, y);
          }}
          onKeyDown={(e) => {
            if (focusable && (e.key === "Enter" || e.key === " ")) {
              e.preventDefault();
              onPlace?.(x, y);
            }
          }}
          onDragOver={(e) => {
            if (!placeable) return;
            e.preventDefault();
            setDragOver(key);
          }}
          onDragLeave={() => setDragOver((k) => (k === key ? null : k))}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(null);
            if (placeable) onPlace?.(x, y);
          }}
        />
      );
    }
  }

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
      <div className="battle-board" data-testid="battle-board">
        <svg className="board-scenery" viewBox={`0 0 ${BOARD_W} ${BOARD_H}`} preserveAspectRatio="none" aria-hidden="true">
          <Scenery features={scenery} />
          {fronts.map((f) => (
            <line key={f.side} className={`front-line side-${f.side}`} x1={f.x} y1={0} x2={f.x} y2={BOARD_H} />
          ))}
        </svg>
        {cells}
        <svg className="board-lines" viewBox={`0 0 ${BOARD_W} ${BOARD_H}`} preserveAspectRatio="none">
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
          const own = m.side === 0 && onSelect !== undefined;
          const title = `${m.side === 0 ? "Yours" : "Enemy"}: ${REGIMENT_SPECS[m.kind].label} (${m.count})` +
            ` · strength ${percent(m.count, m.maxCount)}%` +
            (m.action ? ` · ${ACTION_TEXT[m.action]}` : "") +
            (m.routed ? " · routed" : "");
          return (
            <button
              key={m.id}
              type="button"
              className={[
                "board-marker",
                m.side === 0 ? "own" : "enemy",
                m.id === selectedId ? "selected" : "",
                m.action ? `act-${m.action}` : "",
                m.routed ? "routed" : ""
              ].join(" ")}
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
              aria-pressed={own ? m.id === selectedId : undefined}
              aria-disabled={own ? undefined : true}
              draggable={own}
              onDragStart={(e) => {
                e.dataTransfer.setData("text/plain", m.id);
                onSelect?.(m.id);
              }}
              onDragOver={(e) => {
                if (own && canPlace?.(m.x, m.y)) e.preventDefault();
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (own && m.id !== selectedId && canPlace?.(m.x, m.y)) onPlace?.(m.x, m.y);
              }}
              onClick={() => {
                if (own) onSelect(m.id);
              }}
            >
              <UnitToken kind={m.kind} side={m.side} strength={percent(m.count, m.maxCount)} />
            </button>
          );
        })}
      </div>
      </div>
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
          <li>Red glow: fighting in melee. Gold glow: shooting. Faded: routed.</li>
          {fronts.length > 0 && <li>Dashed lines: the front edge of each deploy zone.</li>}
          <li>XP and Gear raise combat strength. Morale at zero breaks a regiment.</li>
          <li>Painted scenery is decoration. The Terrain line above gives the battle ground.</li>
        </ul>
      </details>
    </div>
  );
}
