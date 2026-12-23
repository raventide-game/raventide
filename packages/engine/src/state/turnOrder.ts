export function turnFactionRank(factionIds: readonly string[], turn: number): ReadonlyMap<string, number> {
  const sorted = [...factionIds].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const count = sorted.length;
  const offset = count === 0 ? 0 : turn % count;
  return new Map(sorted.map((id, index) => [id, (index - offset + count) % count]));
}
