import type { MouseEvent as ReactMouseEvent } from "react";
import type { MapClimate, MapSizePreset } from "@raventide/engine";

export function onBackdropClose(onClose: () => void, canClose = true) {
  return (ev: ReactMouseEvent<HTMLDivElement>): void => {
    if (canClose && ev.target === ev.currentTarget) onClose();
  };
}

export const MAX_MAP_IMPORT_BYTES = 2 * 1024 * 1024;

export const SIZE_LABELS: Readonly<Record<MapSizePreset, string>> = {
  small: "Small",
  medium: "Medium",
  large: "Large",
  huge: "Huge"
};

export const CLIMATE_LABELS: Readonly<Record<MapClimate, string>> = {
  fjord: "Fjordlands",
  north_sea: "North Sea Rim",
  riverlands: "Riverlands"
};

const FOCUSABLE_SELECTOR = [
  'button:not([disabled]):not([tabindex="-1"])',
  'a[href]:not([tabindex="-1"])',
  'input:not([disabled]):not([tabindex="-1"])',
  'select:not([disabled]):not([tabindex="-1"])',
  'textarea:not([disabled]):not([tabindex="-1"])',
  '[tabindex]:not([tabindex="-1"]):not([disabled])'
].join(", ");

export const CAMERA_BLOCKED_KEYS = new Set([
  "arrowleft",
  "arrowright",
  "arrowup",
  "arrowdown",
  "w",
  "a",
  "s",
  "d",
  "q",
  "e",
  "+",
  "=",
  "-",
  "_",
  "g"
]);

export function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el.offsetParent !== null
  );
}

export function trapTabFocus(ev: KeyboardEvent, dialog: HTMLElement | null): void {
  if (ev.key !== "Tab" || !dialog) return;
  const focusables = getFocusableElements(dialog);
  if (focusables.length === 0) {
    ev.preventDefault();
    dialog.focus();
    return;
  }
  const first = focusables[0]!;
  const last = focusables[focusables.length - 1]!;
  const active = document.activeElement;
  if (!dialog.contains(active)) {
    ev.preventDefault();
    (ev.shiftKey ? last : first).focus();
  } else if (ev.shiftKey ? active === first || active === dialog : active === last) {
    ev.preventDefault();
    (ev.shiftKey ? last : first).focus();
  }
}

export function formatSigned(val: number): string {
  return val > 0 ? `+${val}` : `${val}`;
}
