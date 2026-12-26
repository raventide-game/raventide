import { useEffect, useRef } from "react";
import { SettlementSummary, WarbandSummary } from "./UnitSummary";
import type { SettlementStats, WarbandStats } from "./summaries";
import type { VillageSummary } from "./villageView";

const CURSOR_OFFSET = 16;

interface HoverCardProps {
  readonly settlement: SettlementStats | null;
  readonly warbands: readonly WarbandStats[];
  readonly village?: VillageSummary | null;
  readonly ruin?: boolean;
}

export function HoverCard({ settlement, warbands, village = null, ruin = false }: HoverCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const move = (event: PointerEvent): void => {
      const card = cardRef.current;
      if (!card) return;
      card.style.transform = `translate(${event.clientX + CURSOR_OFFSET}px, ${event.clientY + CURSOR_OFFSET}px)`;
    };
    window.addEventListener("pointermove", move);
    return () => window.removeEventListener("pointermove", move);
  }, []);

  if (!settlement && warbands.length === 0 && !village && !ruin) return null;

  return (
    <div className="hover-card" data-testid="hover-card" ref={cardRef}>
      {settlement && <SettlementSummary summary={settlement} />}
      {village && (
        <div className="band-tip-meaning" data-testid="hover-village">
          <strong>{village.name}</strong> · Village
          {village.faith !== undefined ? ` · ${village.faith}` : ""}
          {village.population !== undefined ? ` · population ${village.population} · militia ${village.militia}` : ""}
          {village.raidReadyInTurns === undefined
            ? ""
            : village.raidReadyInTurns > 0
              ? ` · raid ready in ${village.raidReadyInTurns} turns`
              : " · raid ready"}
        </div>
      )}
      {ruin && (
        <div className="band-tip-meaning" data-testid="hover-ruin">
          Ruins of a razed village
        </div>
      )}
      {warbands.map((wb) => (
        <WarbandSummary key={wb.id} summary={wb} />
      ))}
    </div>
  );
}
