import type { ReactNode } from "react";

export const SYMBOL_INK = "#1c1510";
export const SYMBOL_PALETTE = {
  wood: "#c49e5e",
  woodDark: "#8a5f32",
  parchment: "#efe2bd",
  stone: "#a9a193",
  iron: "#4f6f8a",
  ironLight: "#8fb0c8",
  blood: "#b3261e",
  night: "#0f1822"
} as const;

const P = SYMBOL_PALETTE;

const ICONS = {
  timber: (
    <>
      <rect x="2" y="15" width="16" height="5" fill={P.wood} />
      <circle cx="18" cy="17.5" r="3.2" fill={P.parchment} />
      <circle cx="18" cy="17.5" r="1.2" fill="none" />
      <rect x="4" y="9" width="16" height="5" fill={P.woodDark} />
      <circle cx="20" cy="11.5" r="3.2" fill={P.parchment} />
      <circle cx="20" cy="11.5" r="1.2" fill="none" />
      <path d="M3 15V20M3 9V14" fill="none" />
    </>
  ),
  iron: (
    <>
      <path d="M3 19L6 11H18L21 19Z" fill={P.iron} />
      <path d="M6 11L8 7H20L18 11Z" fill={P.ironLight} />
    </>
  ),
  stone: (
    <>
      <path d="M3 10H16V20H3Z" fill={P.stone} />
      <path d="M3 10L7 6H20L16 10Z" fill={P.parchment} />
      <path d="M16 10L20 6V16L16 20Z" fill={P.stone} />
      <path d="M7 15l3 2-1 3" fill="none" />
    </>
  ),
  silver: (
    <>
      <path d="M3 13V17C3 18.7 6.6 20 11 20S19 18.7 19 17V13" fill={P.parchment} />
      <ellipse cx="11" cy="13" rx="8" ry="3" fill={P.parchment} />
      <path d="M14 16V20C14 21 16 21.6 18 21.6S22 21 22 20V16" fill={P.wood} />
      <ellipse cx="18" cy="16" rx="4" ry="1.6" fill={P.wood} />
    </>
  ),
  renown: <path d="M12.0 1.0 L14.94 8.45 L22.94 8.95 L16.76 14.05 L18.76 21.8 L12.0 17.5 L5.24 21.8 L7.24 14.05 L1.06 8.95 L9.06 8.45Z" fill={P.wood} />,
  victory: (
    <>
      <path d="M3 18L2.5 7L8 11.5L12 4L16 11.5L21.5 7L21 18Z" fill={P.wood} />
      <rect x="3" y="18" width="18" height="3.5" rx="1" fill={P.iron} />
    </>
  ),
  thralls: (
    <>
      <circle cx="7" cy="6" r="2.6" fill={P.parchment} />
      <path d="M2.5 22V13.5Q7 9.5 11.5 13.5V22Z" fill={P.parchment} />
      <circle cx="17" cy="11" r="2.2" fill={P.wood} />
      <path d="M13 22V17.5Q17 14.5 21 17.5V22Z" fill={P.wood} />
    </>
  ),
  research: (
    <>
      <path d="M4 20C8 10 13 4 21 3C20 11 15 16 7 17Z" fill={P.parchment} />
      <path d="M4 21L14 10" fill="none" />
    </>
  ),
  undo: (
    <g fill="currentColor" stroke="currentColor">
      <path d="M9 4L3 10L9 16V12H14A5 5 0 0 1 14 22H10V20H14A3 3 0 0 0 14 14H9Z" />
    </g>
  ),
  advance: (
    <g fill="currentColor" stroke="currentColor">
      <path d="M5 3H19V5H5ZM5 19H19V21H5Z" />
      <path d="M7.5 6H16.5C16.5 9 12 11 12 12C12 13 16.5 15 16.5 18H7.5C7.5 15 12 13 12 12C12 11 7.5 9 7.5 6Z" />
    </g>
  ),
  save: (
    <g fill="currentColor" stroke="currentColor">
      <path
        fillRule="evenodd"
        d="M3 5.5C3 4.1 4.1 3 5.5 3H16L21 8V18.5C21 19.9 19.9 21 18.5 21H5.5C4.1 21 3 19.9 3 18.5ZM7 3.5V8.5H15V3.5ZM7 14V19.5H17V14Z"
      />
    </g>
  ),
  army: (
    <>
      <path d="M12 2V13" fill="none" stroke={P.wood} strokeWidth={2.5} />
      <path d="M12 4C16 2 20 4 20 8C18 9 15 9 12 8Z" fill={P.ironLight} />
      <path d="M6 12H18V16Q18 20.5 12 22.5Q6 20.5 6 16Z" fill={P.iron} />
      <circle cx="12" cy="16.5" r="1.6" fill={P.ironLight} />
    </>
  ),
  holds: (
    <>
      <path d="M2 21V10H22V21Z" fill={P.stone} />
      <path d="M1 10H23V7H1Z" fill={P.woodDark} />
      <path d="M9.5 21V15.5H14.5V21Z" fill={P.night} />
      <path d="M12 7V2" fill="none" />
      <path d="M12 2H19L17.5 4L19 6H12Z" fill={P.blood} />
    </>
  ),
  progression: (
    <>
      <path d="M10.5 22V13H13.5V22Z" fill={P.wood} />
      <path d="M12 16C7 16 2.5 13.5 2.5 8C8 8 12 10.5 12 16Z" fill={P.parchment} />
      <path d="M12 13C17 13 21.5 10.5 21.5 5C16 5 12 7.5 12 13Z" fill={P.parchment} />
      <path d="M12 11C9 8 9 4 12 1.5C15 4 15 8 12 11Z" fill={P.wood} />
    </>
  ),
  faith: (
    <>
      <path d="M9.5 1.5H14.5V8.5H20V13.5H14.5V22.5H9.5V13.5H4V8.5H9.5Z" fill={P.iron} />
    </>
  ),
  diplomacy: (
    <>
      <path d="M3 5H19C19 13 15 19 9 19C6 19 4 17 4 14Z" fill={P.wood} />
      <path d="M3 5H19" fill="none" stroke={P.parchment} />
      <path d="M8 10L10 14L12 10" fill="none" />
    </>
  ),
  settings: (
    <g fill="currentColor" stroke="currentColor">
      <circle cx="12" cy="12" r="7" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
        <rect key={angle} x="10" y="1.5" width="4" height="5" rx="1" transform={`rotate(${angle} 12 12)`} />
      ))}
      <circle cx="12" cy="12" r="2.8" fill={P.night} stroke="none" />
    </g>
  ),
  food: (
    <>
      <path d="M12 22V8" fill="none" stroke={P.wood} />
      <path d="M12 9C9 8 9 4 12 2C15 4 15 8 12 9ZM11 14C7 14 5 11 5 8C9 8 11 11 11 14ZM13 14C17 14 19 11 19 8C15 8 13 11 13 14ZM11 19C7 19 5 16 5 13C9 13 11 16 11 19ZM13 19C17 19 19 16 19 13C15 13 13 16 13 19Z" fill={P.wood} />
    </>
  ),
  build: (
    <>
      <path d="M13 9L4 21" fill="none" stroke={P.wood} strokeWidth={3} />
      <path d="M9 4L13 2L22 9L19 13L15 12L11 7Z" fill={P.ironLight} />
    </>
  ),
  ship: (
    <>
      <path d="M2 15H22Q19 21 12 21T2 15Z" fill={P.wood} />
      <path d="M12 15V3" fill="none" stroke={P.wood} />
      <path d="M6 5H18Q20 9 18 12H6Q8 9 6 5Z" fill={P.parchment} />
    </>
  ),
  wave: (
    <g fill="none" stroke={P.ironLight} strokeWidth={2.5}>
      <path d="M2 9Q7 4 12 9T22 9" />
      <path d="M2 16Q7 11 12 16T22 16" />
    </g>
  ),
  axe: (
    <>
      <path d="M6 22L15 5" fill="none" stroke={P.wood} strokeWidth={3} />
      <path d="M12 3Q20 2 22 12Q17 9 13 10Z" fill={P.ironLight} />
    </>
  ),
  flame: <path d="M12 2C13 7 19 9 19 15A7 7 0 0 1 5 15C5 11 8 10 8 7C10 8 11 10 11 11C13 9 13 6 12 2Z" fill={P.wood} />,
  check: <path d="M4 13L9 18L20 6" fill="none" stroke="currentColor" strokeWidth={3} />,
  lock: (
    <g fill="currentColor" stroke="currentColor">
      <path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" />
      <rect x="5" y="11" width="14" height="10" rx="2" />
    </g>
  ),
  panLeft: <path d="M3 12L11 4V9H21V15H11V20Z" fill="currentColor" stroke="currentColor" />,
  panRight: <path d="M21 12L13 4V9H3V15H13V20Z" fill="currentColor" stroke="currentColor" />,
  panUp: <path d="M12 3L20 11H15V21H9V11H4Z" fill="currentColor" stroke="currentColor" />,
  panDown: <path d="M12 21L20 13H15V3H9V13H4Z" fill="currentColor" stroke="currentColor" />,
  zoomIn: (
    <g fill="none" stroke="currentColor">
      <circle cx="10" cy="10" r="6" />
      <path d="M14.5 14.5L21 21M7 10H13M10 7V13" />
    </g>
  ),
  zoomOut: (
    <g fill="none" stroke="currentColor">
      <circle cx="10" cy="10" r="6" />
      <path d="M14.5 14.5L21 21M7 10H13" />
    </g>
  ),
  rotateLeft: <path d="M4 4V10H10M5 10A8 8 0 1 1 6 16" fill="none" stroke="currentColor" />,
  rotateRight: <path d="M20 4V10H14M19 10A8 8 0 1 0 18 16" fill="none" stroke="currentColor" />,
  resetView: <path d="M3 11L12 3L21 11M6 9V21H18V9M10 21V15H14V21" fill="none" stroke="currentColor" />,
  split: <path d="M5 4V20M5 12H19M15 8L19 12L15 16" fill="none" stroke="currentColor" />,
  transfer: <path d="M4 9H20M16 5L20 9L16 13M20 15H4M8 11L4 15L8 19" fill="none" stroke="currentColor" />
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof ICONS;

export const ICON_NAMES = Object.keys(ICONS) as IconName[];

export const BAND_COUNTERS = {
  timber: { label: "Timber", icon: "timber" },
  iron: { label: "Iron", icon: "iron" },
  stone: { label: "Stone", icon: "stone" },
  silver: { label: "Silver", icon: "silver" },
  renown: { label: "Renown", icon: "renown" },
  victory: { label: "Victory progress", icon: "victory" },
  research: { label: "Research", icon: "research" },
  thralls: { label: "Thralls", icon: "thralls" }
} satisfies Record<string, { label: string; icon: IconName }>;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg
      className="ui-icon"
      data-icon={name}
      viewBox="0 0 24 24"
      fill="none"
      stroke={SYMBOL_INK}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {ICONS[name]}
    </svg>
  );
}
