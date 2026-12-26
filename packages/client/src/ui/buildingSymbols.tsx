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
      <path d="M3 15H29V21H3Z" fill={P.wood} />
      <path d="M3 18H29" fill="none" />
      <path d="M7 21V28M16 21V28M25 21V28" fill="none" stroke={P.woodDark} strokeWidth={3} />
      <path d="M2 27H30V31H2Z" fill={P.iron} />
    </>
  ),
  LUMBER_CAMP: (
    <>
      <path d="M6 18H22V28H6Z" fill={P.woodDark} />
      <ellipse cx="14" cy="18" rx="8" ry="3.5" fill={P.wood} />
      <path d="M20 6L14 19" fill="none" stroke={P.woodDark} strokeWidth={3} />
      <path d="M19 4C24 0 30 2 29 8C27 12 23 13 18 11Z" fill={P.iron} />
    </>
  ),
  IRON_MINE: (
    <>
      <path d="M2 29L8 23L14 25L20 22L30 29Z" fill={P.stone} />
      <circle cx="12" cy="26" r="2" fill={P.iron} />
      <circle cx="21" cy="26.5" r="1.8" fill={P.iron} />
      <path d="M8 26L22 9" fill="none" stroke={P.woodDark} strokeWidth={3} />
      <path d="M14 10Q20 2 29 6L27 9Q21 6 17 12Z" fill={P.iron} />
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
      <path d="M8 3C-1 10 -1 22 8 29L10 27C3 21 3 11 10 5Z" fill={P.wood} />
      <path d="M9 5V27" fill="none" strokeWidth={3} />
      <path d="M8 16H28" fill="none" strokeWidth={3} />
      <path d="M28 16L22 11V21Z" fill={P.ironLight} />
      <path d="M8 16L4 12M8 16L4 20" fill="none" stroke={P.blood} />
    </>
  ),
  STABLES: (
    <>
      <path d="M8 27C8 17 10 9 18 6L24 9L21 14L24 17V27Z" fill={P.wood} />
      <path d="M18 6L20 3M14 14L19 13" fill="none" />
      <path d="M4 28H28" fill="none" stroke={P.woodDark} strokeWidth={3} />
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
  HOUSES: (
    <>
      <path d="M3 28V20Q10 9 17 20V28Z" fill={P.woodDark} />
      <path d="M15 28V18Q22 7 29 18V28Z" fill={P.woodDark} />
      <path d="M1 29H31" fill="none" />
      <path d="M8 28V23H12V28M20 28V22H24V28" fill={P.night} />
    </>
  ),
  THING_ASSEMBLY: (
    <>
      {[0, 90, 180, 270].map((angle) => (
        <ellipse
          key={angle}
          cx={16 + 11 * Math.cos((angle * Math.PI) / 180)}
          cy={16 + 11 * Math.sin((angle * Math.PI) / 180)}
          rx="4"
          ry="4"
          fill={P.stone}
        />
      ))}
      <circle cx="16" cy="16" r="5" fill={P.blood} />
    </>
  ),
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

export function HallSymbol({ tier }: { tier: number }) {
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
      <path d="M5 28V17L16 8L27 17V28Z" fill={SYMBOL_PALETTE.wood} />
      <path d="M3 18L16 6L29 18" />
      <path d="M13 28V21H19V28" fill={SYMBOL_PALETTE.woodDark} />
      {tier >= 2 && <path d="M2 30L2 23L4 21L6 23V30M26 30V23L28 21L30 23V30" fill={SYMBOL_PALETTE.woodDark} />}
      {tier >= 3 && <path d="M1 30H31" stroke={SYMBOL_PALETTE.stone} strokeWidth={4} />}
      {tier >= 4 && <path d="M16 8V1L23 3L16 5" fill={SYMBOL_PALETTE.blood} />}
      {tier >= 5 && <path d="M7 9L6 3L9 6L11 2L12 7Z" fill={SYMBOL_PALETTE.parchment} />}
    </svg>
  );
}
