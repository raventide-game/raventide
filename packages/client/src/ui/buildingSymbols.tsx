import type { ReactNode } from "react";
import type { BuildingKind } from "@raventide/engine";
import { SYMBOL_INK, SYMBOL_PALETTE } from "./icons";

const P = SYMBOL_PALETTE;

const SYMBOL_PARTS: Record<BuildingKind, ReactNode> = {
  FARMSTEAD: (
    <>
      <path d="M9 27V16H23V27Z" fill={P.wood} />
      <path d="M6 17L16 8L26 17Z" fill={P.iron} />
      <path d="M14 27V22H18V27Z" fill={P.night} />
      <path d="M4 30H28" fill="none" />
    </>
  ),
  GRANARY: (
    <>
      <path d="M9 14C9 10 23 10 23 14C26 18 28 22 28 25C28 29 23 30 16 30C9 30 4 29 4 25C4 22 6 18 9 14Z" fill={P.parchment} />
      <path d="M11 14Q16 17 21 14" fill="none" />
      <path d="M16 4V11M12 6L16 9L20 6" fill="none" />
    </>
  ),
  WHARF: (
    <>
      <path d="M4 17H28V21H4Z" fill={P.wood} />
      <path d="M8 21V28M16 21V28M24 21V28" fill="none" />
      <path d="M5 13H15L13 16H7Z" fill={P.iron} />
      <path d="M10 13V5" fill="none" />
      <path d="M10 5L16 11H10Z" fill={P.parchment} />
      <path d="M2 30H30" fill="none" />
    </>
  ),
  LUMBER_CAMP: (
    <>
      <rect x="3" y="20" width="19" height="7" rx="2" fill={P.woodDark} />
      <circle cx="22" cy="24" r="3.5" fill={P.wood} />
      <circle cx="12" cy="11" r="7" fill={P.iron} />
      <circle cx="12" cy="11" r="2" fill={P.night} />
    </>
  ),
  IRON_MINE: (
    <>
      <path d="M4 28L9 17H23L28 28Z" fill={P.stone} />
      <path d="M12 28V23Q16 20 20 23V28Z" fill={P.night} />
      <path d="M4 9Q14 1 28 8Q20 7 17 12Q10 9 4 9Z" fill={P.iron} />
      <path d="M16 12L9 26" fill="none" />
    </>
  ),
  TRADING_POST: (
    <>
      <path d="M16 5V26" fill="none" />
      <path d="M6 9H26" fill="none" />
      <path d="M2 16H12Q11 22 7 22Q3 22 2 16Z" fill={P.wood} />
      <path d="M20 16H30Q29 22 25 22Q21 22 20 16Z" fill={P.wood} />
      <path d="M2 16L6 9L12 16M20 16L26 9L30 16" fill="none" />
      <path d="M10 27H22" fill="none" />
    </>
  ),
  TRAINING_YARD: (
    <>
      <circle cx="14" cy="15" r="10" fill={P.blood} />
      <circle cx="14" cy="15" r="6" fill={P.parchment} />
      <circle cx="14" cy="15" r="2.5" fill={P.blood} />
      <path d="M18 19L29 4" fill="none" />
      <path d="M26 3L30 2L29 6Z" fill={P.ironLight} />
    </>
  ),
  PALISADE: (
    <>
      <path d="M3 29V13L7 7L11 13V29Z" fill={P.wood} />
      <path d="M11 29V13L15 7L19 13V29Z" fill={P.wood} />
      <path d="M19 29V13L23 7L27 13V29Z" fill={P.wood} />
    </>
  ),
  ARCHERY_RANGE: (
    <>
      <path d="M9 4Q0 16 9 28" fill="none" />
      <path d="M9 4V28" fill="none" stroke={P.stone} />
      <path d="M9 16H28" fill="none" />
      <path d="M28 16L23 12.5V19.5Z" fill={P.ironLight} />
    </>
  ),
  SHIPYARD: (
    <>
      <path d="M3 18H29L25 25H7Z" fill={P.wood} />
      <path d="M16 18V4" fill="none" />
      <path d="M16 5L27 15H16Z" fill={P.iron} />
      <path d="M2 30H30" fill="none" />
    </>
  ),
  RUNESTONE: (
    <>
      <path d="M9 29V11Q16 4 23 11V29Z" fill={P.stone} />
      <path d="M16 13V23M12 17L16 13L20 17" fill="none" />
    </>
  ),
  SHRINE: (
    <>
      <path d="M3 13L16 4L29 13Z" fill={P.iron} />
      <path d="M7 13V25M25 13V25M11 13V25M21 13V25" fill="none" />
      <path d="M5 25H27" fill="none" />
      <path d="M12 29H20L19 26H13Z" fill={P.night} />
      <path d="M16 15C19 18 19 22 16 24C13 22 13 18 16 15Z" fill={P.blood} />
    </>
  ),
  CHURCH: (
    <>
      <path d="M9 29V14H23V29Z" fill={P.stone} />
      <path d="M7 14L16 8L25 14Z" fill={P.iron} />
      <path d="M16 1V7M13 3.5H19" fill="none" />
      <path d="M14 29V23H18V29Z" fill={P.night} />
    </>
  ),
  THRALL_QUARTERS: (
    <>
      <path d="M2 28V16L8 11L14 16V28Z" fill={P.woodDark} />
      <path d="M17 28V16L23 11L29 16V28Z" fill={P.woodDark} />
      <path d="M1 29H31" fill="none" />
      <path d="M6 28V23H10V28M21 28V23H25V28" fill={P.night} />
    </>
  ),
  THING_ASSEMBLY: (
    <>
      <circle cx="16" cy="16" r="11" fill="none" />
      {[0, 60, 120, 180, 240, 300].map((angle) => (
        <ellipse
          key={angle}
          cx={16 + 11 * Math.cos((angle * Math.PI) / 180)}
          cy={16 + 11 * Math.sin((angle * Math.PI) / 180)}
          rx="3"
          ry="3"
          fill={P.stone}
        />
      ))}
      <circle cx="16" cy="16" r="4" fill={P.wood} />
    </>
  )
};

export const BUILDING_SYMBOL_KINDS = Object.keys(SYMBOL_PARTS) as BuildingKind[];

export function BuildingSymbol({ kind }: { kind: BuildingKind }) {
  return (
    <svg
      className="building-symbol"
      viewBox="0 0 32 32"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke={SYMBOL_INK}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {SYMBOL_PARTS[kind]}
    </svg>
  );
}
