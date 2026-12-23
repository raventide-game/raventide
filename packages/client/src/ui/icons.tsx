import type { ReactNode } from "react";

const ICONS = {
  timber: (
    <>
      <path d="M6 5h13a3 4 0 0 1 0 8H6" />
      <ellipse cx="6" cy="9" rx="3" ry="4" />
      <path d="M8 15h10a2 3 0 0 1 0 6H8" />
      <ellipse cx="8" cy="18" rx="2" ry="3" />
    </>
  ),
  iron: (
    <>
      <path d="M7 8h10l4 10H3z" />
      <path d="M7 8l2 5h6l2-5M9 13l-6 5M15 13l6 5" />
    </>
  ),
  stone: (
    <>
      <path d="M3 9l5-4h13v10l-5 4H3z" />
      <path d="M3 9h13v10M16 9l5-4" />
    </>
  ),
  silver: (
    <>
      <ellipse cx="12" cy="6" rx="8" ry="3" />
      <path d="M4 6v12c0 4 16 4 16 0V6M4 12c0 4 16 4 16 0" />
    </>
  ),
  renown: (
    <>
      <path d="M9 21C4 18 3 11 6 4M15 21c5-3 6-10 3-17" />
      <path d="M5 9l4 1M5 14l4-1M19 9l-4 1M19 14l-4-1" />
    </>
  ),
  victory: (
    <>
      <path d="M5 22V3M5 4h15l-4 5 4 5H5" />
    </>
  ),
  thralls: (
    <>
      <circle cx="8" cy="8" r="3" />
      <circle cx="16" cy="16" r="3" />
      <path d="M10 10l4 4" />
    </>
  ),
  research: (
    <>
      <path d="M4 20C8 10 13 4 21 3c-1 8-6 12-13 13z" />
      <path d="M4 21L14 10" />
    </>
  ),
  undo: <path d="M9 5L4 10l5 5M4 10h10a6 6 0 0 1 0 12h-3" />,
  advance: <path d="M6 3h12M6 21h12M7 3c0 6 10 12 10 18M17 3c0 6-10 12-10 18" />,
  save: (
    <>
      <path d="M3 10a5 5 0 0 1 5-5h8a5 5 0 0 1 5 5v10H3z" />
      <path d="M3 11h18M12 11v4" />
    </>
  ),
  army: <path d="M4 4l16 16M20 4L4 20M3 18l3 3M18 3l3 3" />,
  holds: <path d="M3 21h18M5 21V11l7-7 7 7v10M9 21v-6h6v6" />,
  progression: <path d="M12 22V3M12 10L5 4M12 10l7-6M12 16l-6-5M12 16l6-5" />,
  faith: (
    <>
      <circle cx="12" cy="4" r="2" />
      <path d="M12 6v7M3 13h18l-1 5-5 3H9l-5-3z" />
    </>
  ),
  diplomacy: (
    <>
      <path d="M3 5c0 10 6 16 17 15-6-2-8-7-9-15z" />
      <path d="M3 5h8M5 12l7-2" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="6" />
      <circle cx="12" cy="12" r="2" />
      <path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3" />
    </>
  ),
  panLeft: <path d="M15 5l-7 7 7 7" />,
  panRight: <path d="M9 5l7 7-7 7" />,
  panUp: <path d="M5 15l7-7 7 7" />,
  panDown: <path d="M5 9l7 7 7-7" />,
  zoomIn: <path d="M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0zM15 15l6 6M7 10h6M10 7v6" />,
  zoomOut: <path d="M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0zM15 15l6 6M7 10h6" />,
  rotateLeft: <path d="M4 4v6h6M5 10a8 8 0 1 1 0 6" />,
  rotateRight: <path d="M20 4v6h-6M19 10a8 8 0 1 0 0 6" />,
  resetView: <path d="M3 11l9-8 9 8M6 9v11h12V9M10 20v-6h4v6" />
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof ICONS;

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
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {ICONS[name]}
    </svg>
  );
}
