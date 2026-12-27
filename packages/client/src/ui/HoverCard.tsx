import { useEffect, useLayoutEffect, useRef } from "react";
import { SettlementSummary, WarbandSummary } from "./UnitSummary";
import type { SettlementStats, WarbandStats } from "./summaries";
import type { VillageSummary } from "./villageView";

const CURSOR_OFFSET = 16;
const VIEWPORT_PAD = 8;

interface HoverCardProps {
  readonly settlement: SettlementStats | null;
  readonly warbands: readonly WarbandStats[];
  readonly village?: VillageSummary | null;
  readonly ruin?: boolean;
}

function positionCard(card: HTMLDivElement, pointerX: number, pointerY: number): void {
  const rect = card.getBoundingClientRect();
  const maxX = Math.max(VIEWPORT_PAD, window.innerWidth - rect.width - VIEWPORT_PAD);
  const maxY = Math.max(VIEWPORT_PAD, window.innerHeight - rect.height - VIEWPORT_PAD);
  const rawX =
    pointerX + CURSOR_OFFSET + rect.width + VIEWPORT_PAD > window.innerWidth
      ? pointerX - rect.width - CURSOR_OFFSET
      : pointerX + CURSOR_OFFSET;
  const rawY =
    pointerY + CURSOR_OFFSET + rect.height + VIEWPORT_PAD > window.innerHeight
      ? pointerY - rect.height - CURSOR_OFFSET
      : pointerY + CURSOR_OFFSET;
  const x = Math.max(VIEWPORT_PAD, Math.min(maxX, rawX));
  const y = Math.max(VIEWPORT_PAD, Math.min(maxY, rawY));
  card.style.transform = `translate(${x}px, ${y}px)`;
}

export function HoverCard({ settlement, warbands, village = null, ruin = false }: HoverCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef<{ x: number; y: number } | null>(null);
  const hasContent = Boolean(settlement || warbands.length > 0 || village || ruin);

  useEffect(() => {
    const move = (event: PointerEvent): void => {
      pointerRef.current = { x: event.clientX, y: event.clientY };
      if (cardRef.current) {
        positionCard(cardRef.current, event.clientX, event.clientY);
      }
    };
    window.addEventListener("pointermove", move);
    return () => window.removeEventListener("pointermove", move);
  }, []);

  useLayoutEffect(() => {
    if (!hasContent || !cardRef.current || !pointerRef.current) return;
    positionCard(cardRef.current, pointerRef.current.x, pointerRef.current.y);
  }, [hasContent, settlement, warbands, village, ruin]);

  if (!hasContent) return null;

  return (
    <div className="hover-card" data-testid="hover-card" ref={cardRef}>
      {settlement && <SettlementSummary summary={settlement} />}
      {village && (
        <div className="band-tip-meaning" data-testid="hover-village">
          <strong className="band-tip-title">{village.name}</strong> · Village
          {village.raidReadyInTurns !== undefined && (
            <span className="hover-fact">
              {village.raidReadyInTurns > 0 ? `Raid ready in ${village.raidReadyInTurns} turns` : "Raid ready"}
            </span>
          )}
          {village.population !== undefined && (
            <span className="hover-fact">
              population {village.population} · militia {village.militia}
            </span>
          )}
          {village.faith !== undefined && <span className="hover-fact">{village.faith}</span>}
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
