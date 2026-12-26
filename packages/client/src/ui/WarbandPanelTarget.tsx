import { hexNeighbors, type AxialCoord } from "@raventide/engine";
import type { ReactNode } from "react";

const DIRECTION_NAMES = ["east", "south-east", "south-west", "west", "north-west", "north-east"] as const;

export function describeTargetPosition(from: AxialCoord, to: AxialCoord): string {
  if (from.q === to.q && from.r === to.r) return "here";
  const dir = hexNeighbors(from).findIndex((n) => n.q === to.q && n.r === to.r);
  return DIRECTION_NAMES[dir] ?? `${to.q}, ${to.r}`;
}

export function TargetHighlight({
  coord,
  onHighlight,
  children
}: {
  readonly coord: AxialCoord | null;
  readonly onHighlight: (coord: AxialCoord | null) => void;
  readonly children: ReactNode;
}) {
  return (
    <div
      className="panel-target"
      onPointerEnter={() => onHighlight(coord)}
      onPointerDown={() => onHighlight(coord)}
      onPointerLeave={() => onHighlight(null)}
      onFocus={() => onHighlight(coord)}
      onBlur={() => onHighlight(null)}
    >
      {children}
    </div>
  );
}
