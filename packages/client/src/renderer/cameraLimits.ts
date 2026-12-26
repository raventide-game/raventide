export const MIN_CAMERA_DISTANCE = 9;
const BASE_MAX_CAMERA_DISTANCE = 44;

export function cameraDistanceLimits(mapDiagonal: number): { min: number; max: number } {
  return {
    min: MIN_CAMERA_DISTANCE,
    max: Math.max(BASE_MAX_CAMERA_DISTANCE, Math.round(mapDiagonal * 0.85))
  };
}

const MENU_PAN_X = 4;
const MENU_PAN_Z = 2;
export const MENU_PAN_REACH = Math.hypot(MENU_PAN_X, MENU_PAN_Z);

export function menuPanOffset(seconds: number): { x: number; z: number } {
  return { x: Math.sin(seconds * 0.08) * MENU_PAN_X, z: Math.sin(seconds * 0.05) * MENU_PAN_Z };
}
