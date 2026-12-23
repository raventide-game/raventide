export const MIN_CAMERA_DISTANCE = 9;
const BASE_MAX_CAMERA_DISTANCE = 44;

export function cameraDistanceLimits(mapDiagonal: number): { min: number; max: number } {
  return {
    min: MIN_CAMERA_DISTANCE,
    max: Math.max(BASE_MAX_CAMERA_DISTANCE, Math.round(mapDiagonal * 0.85))
  };
}
