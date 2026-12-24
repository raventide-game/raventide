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

export interface BoardMarker {
  readonly id: string;
  readonly side: 0 | 1;
  readonly kind: RegimentKind;
  readonly x: number;
  readonly y: number;
  readonly count: number;
  readonly action?: UnitAction | undefined;
  readonly target?: string | undefined;
  readonly routed?: boolean | undefined;
}

const KIND_SHORT: Readonly<Record<RegimentKind, string>> = {
  HIRD_WARRIORS: "HW",
  SPEARMEN: "SP",
  ARCHERS: "AR",
  SCOUTS: "SC",
  HUSKARLS: "HK",
  AXEMEN: "AX",
  SHIP_CREW: "CR"
};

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
  readonly selectedId?: string | null | undefined;
  readonly canPlace?: ((x: number, y: number) => boolean) | undefined;
  readonly onSelect?: ((id: string) => void) | undefined;
  readonly onPlace?: ((x: number, y: number) => void) | undefined;
}

export function BattleBoard({ markers, selectedId = null, canPlace, onSelect, onPlace }: BattleBoardProps) {
  const [dragOver, setDragOver] = useState<string | null>(null);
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
    <div className="battle-board" data-testid="battle-board">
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
            disabled={!own}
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
            onClick={() => onSelect?.(m.id)}
          >
            {KIND_SHORT[m.kind]}
          </button>
        );
      })}
    </div>
  );
}
