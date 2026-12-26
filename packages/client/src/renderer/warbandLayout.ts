import type { Regiment, RegimentKind } from "@raventide/engine";

export type FigureKind = "huskarl" | "warrior" | "spearman" | "archer" | "scout";

export interface FigureSlot {
  readonly kind: FigureKind;
  readonly x: number;
  readonly z: number;
}

export interface WarbandLayout {
  readonly figures: readonly FigureSlot[];
  readonly ships: ReadonlyArray<{ readonly x: number; readonly z: number }>;
  readonly banner: { readonly x: number; readonly z: number };
}

export const WARBAND_MAX_FIGURES = 9;
export const WARBAND_MAX_SHIPS = 3;
const FIGURES_PER_ROW = 3;
const FIGURE_SPACING = 0.2;
const ROW_SPACING = 0.17;

const FIGURE_KIND: Readonly<Record<RegimentKind, FigureKind>> = {
  HUSKARLS: "huskarl",
  VALKYRIE_GUARD: "huskarl",
  SLEIPNIR_RIDERS: "huskarl",
  HEAVY_CAVALRY: "huskarl",
  HIRD_WARRIORS: "warrior",
  AXEMEN: "warrior",
  BERSERKERS: "warrior",
  DRAKKAR_MARINES: "warrior",
  SPEARMEN: "spearman",
  SHIELDMAIDENS: "spearman",
  SHIP_CREW: "spearman",
  ARCHERS: "archer",
  HUNTERS: "archer",
  OUTRIDERS: "scout",
  SCOUTS: "scout"
};

const RANK_ORDER: readonly FigureKind[] = ["huskarl", "warrior", "spearman", "archer", "scout"];

const SHIP_SLOTS: ReadonlyArray<ReadonlyArray<{ x: number; z: number }>> = [
  [],
  [{ x: 0, z: 0 }],
  [
    { x: -0.16, z: 0.14 },
    { x: 0.16, z: -0.14 }
  ],
  [
    { x: 0, z: 0.2 },
    { x: -0.22, z: -0.12 },
    { x: 0.22, z: -0.12 }
  ]
];

export function figuresForRegiment(regiment: Pick<Regiment, "count" | "maxCount">): number {
  if (regiment.count <= 0) return 0;
  return regiment.maxCount > 0 && regiment.count * 2 >= regiment.maxCount ? 2 : 1;
}

export function layoutWarband(
  regiments: ReadonlyArray<Pick<Regiment, "kind" | "count" | "maxCount">>,
  embarked: boolean
): WarbandLayout {
  const kinds: FigureKind[] = [];
  for (const regiment of regiments) {
    const n = figuresForRegiment(regiment);
    for (let i = 0; i < n; i++) kinds.push(FIGURE_KIND[regiment.kind]);
  }
  kinds.sort((a, b) => RANK_ORDER.indexOf(a) - RANK_ORDER.indexOf(b));
  const capped = kinds.slice(0, WARBAND_MAX_FIGURES);

  const rows = Math.ceil(capped.length / FIGURES_PER_ROW);
  const figures: FigureSlot[] = capped.map((kind, i) => {
    const row = Math.floor(i / FIGURES_PER_ROW);
    const inRow = Math.min(FIGURES_PER_ROW, capped.length - row * FIGURES_PER_ROW);
    const col = i % FIGURES_PER_ROW;
    const stagger = row % 2 === 1 ? FIGURE_SPACING * 0.25 : 0;
    return {
      kind,
      x: (col - (inRow - 1) / 2) * FIGURE_SPACING + stagger,
      z: ((rows - 1) / 2 - row) * ROW_SPACING
    };
  });

  const shipCount = embarked
    ? Math.min(WARBAND_MAX_SHIPS, Math.max(1, Math.ceil(capped.length / FIGURES_PER_ROW)))
    : 0;
  const backZ = -((rows - 1) / 2) * ROW_SPACING - ROW_SPACING * 0.6;

  return {
    figures,
    ships: SHIP_SLOTS[shipCount]!,
    banner: { x: -0.2, z: Math.min(-0.12, backZ) }
  };
}

const PHONE_WIDTH = 390;
const DESKTOP_WIDTH = 720;
const PHONE_TOKEN_SCALE = 1.35;

export function unitTokenScale(viewWidth: number): number {
  const narrowness = Math.min(1, Math.max(0, (DESKTOP_WIDTH - viewWidth) / (DESKTOP_WIDTH - PHONE_WIDTH)));
  return 1 + narrowness * (PHONE_TOKEN_SCALE - 1);
}
