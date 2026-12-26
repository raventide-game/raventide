import type { RegimentKind } from "@raventide/engine";
import type { SceneryFeature } from "./battleView";

const GLYPHS: Readonly<Record<RegimentKind, string>> = {
  HIRD_WARRIORS: "M10 3v11M7 12h6M10 14v3",
  SPEARMEN: "M5 16 14 7M14 7l-3 .5L15.5 4 14.5 9Z",
  SHIELDMAIDENS: "M10 3 16 6v5q0 5-6 7-6-2-6-7V6ZM10 6v8",
  VALKYRIE_GUARD: "M4 8l6-5 6 5-2 7-4 3-4-3ZM10 5v10M7 10h6",
  AXEMEN: "M7 17 12 4M11 5q5-2 5 5-4 1-6-2",
  HUSKARLS: "M10 4a6 6 0 1 0 .1 0ZM10 8.5v3M8.5 10h3",
  BERSERKERS: "M5 16 15 4M15 16 5 4M10 3v3",
  ARCHERS: "M7 3q9 7 0 14M7 3v14M4 10h11M13 8l2 2-2 2",
  HUNTERS: "M6 2q10 8 0 16M6 2v16M3 10h14M14 7l3 3-3 3",
  OUTRIDERS: "M4 14q3-6 8-8l4 1-2 4-4 1 3 5H4Z",
  HEAVY_CAVALRY: "M4 15 8 7l5-4 3 3-2 4 2 5H4ZM10 6h4",
  SLEIPNIR_RIDERS: "M3 16 15 4M13 3l4 1-1 4M5 13l5-5 4 4-4 5H5Z",
  SCOUTS: "M3 10q7-7 14 0-7 7-14 0ZM10 8.5v3",
  SHIP_CREW: "M3 12q7 8 14 0ZM10 12V3l5 6h-5",
  DRAKKAR_MARINES: "M2 13q8 7 16 0ZM10 13V3l6 7h-6M4 10l-1-3M16 10l1-3"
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
