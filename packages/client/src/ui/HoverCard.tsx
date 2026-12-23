import { useEffect, useRef } from "react";
import { SettlementSummary, WarbandSummary } from "./UnitSummary";
import type { SettlementStats, WarbandStats } from "./summaries";

const CURSOR_OFFSET = 16;

interface HoverCardProps {
  readonly settlement: SettlementStats | null;
  readonly warbands: readonly WarbandStats[];
}

export function HoverCard({ settlement, warbands }: HoverCardProps) {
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

  if (!settlement && warbands.length === 0) return null;

  return (
    <div className="hover-card" data-testid="hover-card" ref={cardRef}>
      {settlement && <SettlementSummary summary={settlement} />}
      {warbands.map((wb) => (
        <WarbandSummary key={wb.id} summary={wb} />
      ))}
    </div>
  );
}
