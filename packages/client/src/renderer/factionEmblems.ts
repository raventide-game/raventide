export type FactionEmblem = "raven" | "wolf" | "serpent" | "axe" | "neutral";

export const EMBLEM_KINDS: readonly FactionEmblem[] = ["raven", "wolf", "serpent", "axe", "neutral"];

export type EmblemPoint = readonly [number, number];

const EMBLEM_BOX = 24;

function serpentOutline(): EmblemPoint[] {
  const steps = 24;
  const left: EmblemPoint[] = [];
  const right: EmblemPoint[] = [];
  const centre = (t: number): EmblemPoint => {
    const angle = -Math.PI / 2 + 2.5 * Math.PI * t;
    const radius = 8 - 6 * t;
    return [12 + radius * Math.cos(angle), 12 + radius * Math.sin(angle)];
  };
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const [x, y] = centre(t);
    const [nx, ny] = centre(Math.min(1, t + 0.01));
    const [px, py] = centre(Math.max(0, t - 0.01));
    const dx = nx - px;
    const dy = ny - py;
    const length = Math.hypot(dx, dy) || 1;
    const half = 1.8 - 0.8 * t;
    const ox = (-dy / length) * half;
    const oy = (dx / length) * half;
    left.push([x + ox, y + oy]);
    right.push([x - ox, y - oy]);
  }
  const [hx, hy] = centre(0);
  const [ax, ay] = centre(0.01);
  const headLength = 2.4;
  const headDx = hx - ax;
  const headDy = hy - ay;
  const headLen = Math.hypot(headDx, headDy) || 1;
  const nose: EmblemPoint = [hx + (headDx / headLen) * headLength, hy + (headDy / headLen) * headLength];
  return [...left, ...right.reverse(), nose];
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
  raven: [[12, 7], [16, 3], [21, 4], [14, 9], [23, 7], [18, 11], [22, 16], [15, 14], [17, 20], [12, 17], [7, 20], [9, 14], [2, 16], [6, 11], [1, 7], [10, 9], [5, 4], [8, 3]],
  wolf: [[1, 16], [5, 11], [8, 9], [9, 2], [12, 6], [15, 2], [16, 9], [19, 11], [23, 14], [19, 21], [14, 19], [12, 22], [10, 19], [5, 21]],
  serpent: serpentOutline(),
  axe: [[11, 22], [13, 22], [13, 14], [19, 15], [22, 12], [22, 5], [19, 2], [13, 6], [11, 6], [5, 2], [2, 5], [2, 12], [5, 15], [11, 14]],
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
