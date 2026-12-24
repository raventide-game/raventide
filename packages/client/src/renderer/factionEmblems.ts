export type FactionEmblem = "raven" | "wolf" | "serpent" | "axe" | "neutral";

export const EMBLEM_KINDS: readonly FactionEmblem[] = ["raven", "wolf", "serpent", "axe", "neutral"];

export type EmblemPoint = readonly [number, number];

const EMBLEM_BOX = 24;

function serpentOutline(): EmblemPoint[] {
  const steps = 24;
  const left: EmblemPoint[] = [];
  const right: EmblemPoint[] = [];
  const centre = (t: number): EmblemPoint => [12 + 5 * Math.sin(2 * Math.PI * t), 3 + 18 * t];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const [x, y] = centre(t);
    const [nx, ny] = centre(Math.min(1, t + 0.01));
    const [px, py] = centre(Math.max(0, t - 0.01));
    const dx = nx - px;
    const dy = ny - py;
    const length = Math.hypot(dx, dy) || 1;
    const half = 1.7 - 0.8 * t;
    const ox = (-dy / length) * half;
    const oy = (dx / length) * half;
    left.push([x + ox, y + oy]);
    right.push([x - ox, y - oy]);
  }
  const [hx, hy] = centre(0);
  return [...left, ...right.reverse(), [hx, hy - 2.5]];
}

export const EMBLEM_OUTLINES: Readonly<Record<FactionEmblem, readonly EmblemPoint[]>> = {
  raven: [[2, 9], [7, 6], [10, 4], [13, 5], [19, 1], [21, 9], [17, 10], [22, 13], [23, 20], [19, 18], [15, 15], [12, 19], [9, 13], [7, 11]],
  wolf: [[1, 12], [5, 9], [9, 8], [9, 3], [12, 7], [14, 2], [16, 8], [21, 9], [23, 15], [20, 22], [14, 20], [9, 18], [5, 15]],
  serpent: serpentOutline(),
  axe: [[10, 23], [13, 23], [13, 13], [21, 17], [23, 10], [23, 4], [18, 2], [13, 6], [11, 6], [11, 2], [9, 2], [9, 6], [7, 6], [7, 2], [10, 2], [10, 6]],
  neutral: [[4, 3], [20, 3], [20, 12], [17, 18], [12, 22], [7, 18], [4, 12]]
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
