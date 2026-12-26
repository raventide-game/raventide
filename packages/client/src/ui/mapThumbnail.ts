import type { MapDefinition } from "@raventide/engine";
import { minimapTerrainColor } from "../renderer/minimap";

export interface MapThumbnail {
  readonly viewBox: string;
  readonly paths: readonly { readonly colour: string; readonly d: string }[];
  readonly starts: readonly { readonly x: number; readonly y: number }[];
}

const round = (value: number): number => Math.round(value * 100) / 100;

function centre(q: number, r: number): { x: number; y: number } {
  return { x: round(Math.sqrt(3) * (q + r / 2)), y: round(1.5 * r) };
}

export function mapThumbnail(map: MapDefinition): MapThumbnail {
  const byColour = new Map<string, string[]>();
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const tile of map.tiles) {
    const { x, y } = centre(tile.q, tile.r);
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
    const colour = `#${minimapTerrainColor(tile.terrain).toString(16).padStart(6, "0")}`;
    const squares = byColour.get(colour) ?? [];
    squares.push(`M${round(x - 1)} ${round(y - 1)}h2v2h-2z`);
    byColour.set(colour, squares);
  }
  return {
    viewBox: `${round(minX - 1)} ${round(minY - 1)} ${round(maxX - minX + 2)} ${round(maxY - minY + 2)}`,
    paths: [...byColour].map(([colour, squares]) => ({ colour, d: squares.join("") })),
    starts: map.starts.map((start) => centre(start.q, start.r))
  };
}
