import type { FactionId } from "@raventide/engine";
import { emblemPathData } from "../renderer/factionEmblems";
import { factionEmblem, factionPalette } from "../renderer/warbandRenderer";

export function FactionBadge({ factionId, name }: { factionId: FactionId; name: string }) {
  const palette = factionPalette(factionId);
  const emblem = factionEmblem(factionId);
  const colour = `#${palette.primary.toString(16).padStart(6, "0")}`;
  return (
    <span className="faction-badge" data-testid="faction-badge" data-emblem={emblem}>
      <span className="faction-swatch" style={{ background: colour }} aria-hidden="true" />
      <svg className="faction-emblem" viewBox="0 0 24 24" aria-hidden="true" focusable="false" style={{ color: colour }}>
        <path d={emblemPathData(emblem)} fill="currentColor" stroke="#1c1510" strokeWidth={1.5} strokeLinejoin="round" />
      </svg>
      <span>{name}</span>
    </span>
  );
}
