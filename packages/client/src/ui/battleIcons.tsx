import type { RegimentKind } from "@raventide/engine";
import type { SceneryFeature } from "./battleView";

const GLYPHS: Readonly<Record<RegimentKind, string>> = {
  HIRD_WARRIORS: "M10 3v11M7 12h6M10 14v3",
  SPEARMEN: "M5 16 14 7M14 7l-3 .5L15.5 4 14.5 9Z",
  ARCHERS: "M7 3q9 7 0 14M7 3v14M4 10h11M13 8l2 2-2 2",
  SCOUTS: "M3 10q7-7 14 0-7 7-14 0ZM10 8.5v3",
  HUSKARLS: "M10 4a6 6 0 1 0 .1 0ZM10 8.5v3M8.5 10h3",
  AXEMEN: "M7 17 12 4M11 5q5-2 5 5-4 1-6-2",
  SHIP_CREW: "M3 12q7 8 14 0ZM10 12V3l5 6h-5"
};

const SHIELDS = [
  "M2 2h16v7q0 7-8 10-8-3-8-10Z",
  "M10 1 18 5v9l-8 5-8-5V5Z"
] as const;

export function UnitGlyph({ kind }: { readonly kind: RegimentKind }) {
  return (
    <svg className="unit-glyph" viewBox="0 0 20 20" aria-hidden="true">
      <path d={GLYPHS[kind]} />
    </svg>
  );
}

export function UnitToken({ kind, side, strength }: {
  readonly kind: RegimentKind;
  readonly side: 0 | 1;
  readonly strength: number;
}) {
  return (
    <svg className="unit-token" viewBox="0 0 20 24" aria-hidden="true">
      <path className="token-shield" d={SHIELDS[side]} />
      <path className="token-glyph" d={GLYPHS[kind]} />
      <rect className="token-bar-back" x="2" y="20.5" width="16" height="3" />
      <rect className="token-bar" x="2" y="20.5" width={(16 * strength) / 100} height="3" />
    </svg>
  );
}

const SCENERY_PATHS: Readonly<Record<SceneryFeature["type"], string>> = {
  tree: "M0-.7.5.2H.15V.6H-.15V.2H-.5Z",
  hill: "M-1.2.4Q0-1 1.2.4Z",
  peak: "M-1.1.6 0-1 .4-.3.6-.5 1.3.6Z",
  field: "M-1-.5H1M-1 0H1M-1 .5H1",
  shore: "M-1 0q.5-.5 1 0t1 0",
  house: "M-.6.6V-.1L0-.6.6-.1V.6Z",
  snow: "M-.4 0H.4M0-.4V.4M-.3-.3.3.3M.3-.3-.3.3",
  river: "M0-.7V.7",
  wall: "M-.3-.5H.3V-.2H.1V.2H.3V.5H-.3Z"
};

export function Scenery({ features }: { readonly features: readonly SceneryFeature[] }) {
  return (
    <>
      {features.map((f, i) => (
        <path key={i} className={`scenery-${f.type}`} d={SCENERY_PATHS[f.type]} transform={`translate(${f.x} ${f.y})`} />
      ))}
    </>
  );
}
