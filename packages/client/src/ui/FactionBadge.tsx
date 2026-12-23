import type { FactionId } from "@raventide/engine";
import { factionEmblem, factionPalette, type FactionEmblem } from "../renderer/warbandRenderer";

const EMBLEM_PATHS: Record<FactionEmblem, string> = {
  raven: "M3 15c3-1 6-4 9-9 1 3 2 5 1 7l8 6-7-1c-3 3-7 3-11-3z",
  wolf: "M4 6l5 4h6l5-4-1 7 1 6-5-3-3 3-3-3-5 3 1-6z",
  serpent: "M5 4c7 2 13 3 14 8 1 4-6 5-8 9s4 2 4 2c-3 1-7 0-7-3 0-4 8-5 7-9-1-4-7-4-10-7z",
  axe: "M10 3h4v18h-4zM4 6h8l6 5-6 5H4z"
};

export function FactionBadge({ factionId, name }: { factionId: FactionId; name: string }) {
  const palette = factionPalette(factionId);
  const emblem = factionEmblem(factionId);
  const colour = `#${palette.primary.toString(16).padStart(6, "0")}`;
  return (
    <span className="faction-badge" data-testid="faction-badge" data-emblem={emblem}>
      <span className="faction-swatch" style={{ background: colour }} aria-hidden="true" />
      <svg className="faction-emblem" viewBox="0 0 24 24" aria-hidden="true" focusable="false" style={{ color: colour }}>
        <path d={EMBLEM_PATHS[emblem]} fill="currentColor" />
      </svg>
      <span>{name}</span>
    </span>
  );
}
