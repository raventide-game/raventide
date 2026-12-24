import type { FactionId, FactionState, TurnEvent } from "./types.js";

export const RENOWN_SOURCES = [
  "HOLDINGS",
  "DEEDS",
  "BATTLE",
  "CONQUEST",
  "VILLAGES",
  "FEAST",
  "THRALLS",
  "VOYAGE",
  "EXPEDITION",
  "DILEMMA",
  "OTHER"
] as const;

export type RenownSource = (typeof RENOWN_SOURCES)[number];

export function createRenownLedger(factions: ReadonlyMap<FactionId, FactionState>) {
  const seen = new Map([...factions].map(([id, f]) => [id, f.renown]));
  const gains = new Map<FactionId, Partial<Record<RenownSource, number>>>();
  return {
    mark(source: RenownSource): void {
      for (const [id, f] of factions) {
        const delta = f.renown - (seen.get(id) ?? f.renown);
        seen.set(id, f.renown);
        if (delta <= 0) continue;
        const bySource = gains.get(id) ?? {};
        bySource[source] = (bySource[source] ?? 0) + delta;
        gains.set(id, bySource);
      }
    },
    flush(turn: number, events: TurnEvent[]): void {
      for (const [id, f] of factions) {
        const sources = gains.get(id);
        if (!sources) continue;
        const amount = Object.values(sources).reduce((a, b) => a + b, 0);
        const detail = Object.entries(sources)
          .map(([source, n]) => `${source.toLowerCase()} ${n}`)
          .join(", ");
        events.push({
          turn,
          kind: "RENOWN_GAINED",
          message: `${f.name} gained ${amount} renown (${detail})`,
          factionId: id,
          amount,
          sources
        });
      }
    }
  };
}
