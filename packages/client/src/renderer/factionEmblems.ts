export type FactionEmblem = "raven" | "wolf" | "serpent" | "axe" | "neutral";

export const EMBLEM_KINDS: readonly FactionEmblem[] = ["raven", "wolf", "serpent", "axe", "neutral"];

export type EmblemPoint = readonly [number, number];

const EMBLEM_BOX = 24;

function serpentOutline(): EmblemPoint[] {
  const steps = 8;
  const half = 1.6;
  const left: EmblemPoint[] = [];
  const right: EmblemPoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = 3 + 18 * t;
    const x = 12 + 5 * Math.sin(t * Math.PI * 2);
    right.push([x + half, y]);
    left.push([x - half, y]);
  }
  return [...right, ...left.reverse()];
}

function circleOutline(): EmblemPoint[] {
  const points: EmblemPoint[] = [];
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    points.push([12 + Math.cos(angle) * 8, 12 + Math.sin(angle) * 8]);
  }
  return points;
}

export const EMBLEM_OUTLINES: Readonly<Record<FactionEmblem, readonly EmblemPoint[]>> = {
  raven: [[3, 15], [6, 14], [9, 11], [12, 6], [13, 13], [21, 19], [14, 18], [11, 21], [7, 21]],
  wolf: [[4, 6], [9, 10], [15, 10], [20, 6], [19, 13], [20, 19], [15, 16], [12, 19], [9, 16], [4, 19], [5, 13]],
  serpent: serpentOutline(),
  axe: [[10, 3], [14, 3], [14, 6], [18, 11], [14, 16], [14, 21], [10, 21], [10, 16], [4, 16], [4, 6], [10, 6]],
  neutral: circleOutline()
};

function round(value: number): string {
  return String(Math.round(value * 100) / 100);
}

export function emblemPathData(emblem: FactionEmblem): string {
  const points = EMBLEM_OUTLINES[emblem];
  const body = points.map(([x, y]) => `${round(x)} ${round(y)}`).join(" L");
  return `M${body} Z`;
}

export function emblemUnitOutline(emblem: FactionEmblem): Array<[number, number]> {
  const half = EMBLEM_BOX / 2;
  return EMBLEM_OUTLINES[emblem].map(([x, y]) => [(x - half) / half, (half - y) / half]);
}
