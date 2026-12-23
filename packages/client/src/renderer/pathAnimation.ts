export const MOVE_STEP_MS = 120;

export interface PathPoint {
  readonly x: number;
  readonly z: number;
}

export interface PathSample {
  readonly x: number;
  readonly z: number;
  readonly heading: number;
  readonly done: boolean;
}

export function pathAnimationDurationMs(points: readonly PathPoint[], stepMs = MOVE_STEP_MS): number {
  return Math.max(0, points.length - 1) * stepMs;
}

export function samplePath(
  points: readonly PathPoint[],
  elapsedMs: number,
  stepMs = MOVE_STEP_MS
): PathSample {
  const last = points[points.length - 1];
  if (!last) throw new Error("samplePath needs at least one point");
  const total = pathAnimationDurationMs(points, stepMs);
  if (points.length === 1 || !(elapsedMs < total)) {
    const prev = points[points.length - 2] ?? last;
    return { x: last.x, z: last.z, heading: Math.atan2(last.x - prev.x, last.z - prev.z), done: true };
  }
  const t = Math.max(0, elapsedMs) / stepMs;
  const seg = Math.floor(t);
  const a = points[seg]!;
  const b = points[seg + 1]!;
  const f = t - seg;
  const eased = f * f * (3 - 2 * f);
  return {
    x: a.x + (b.x - a.x) * eased,
    z: a.z + (b.z - a.z) * eased,
    heading: Math.atan2(b.x - a.x, b.z - a.z),
    done: false
  };
}

export function trimPathToDestination<T extends { readonly q: number; readonly r: number }>(
  path: readonly T[],
  destination: { readonly q: number; readonly r: number }
): readonly T[] {
  const end = path.findIndex((c) => c.q === destination.q && c.r === destination.r);
  return end === -1 ? [] : path.slice(0, end + 1);
}
