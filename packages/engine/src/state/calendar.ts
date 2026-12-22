import type { Season } from "./types.js";

export const MONTHS_PER_SEASON = 3;
export const MONTHS_PER_YEAR = 12;

const MONTH_PHASE_LABELS = ["Early", "Mid", "Late"] as const;

export function seasonIndexForMonth(monthIndex: number): number {
  return Math.floor(monthIndex / MONTHS_PER_SEASON);
}

export function monthInSeasonFor(monthIndex: number): number {
  return monthIndex % MONTHS_PER_SEASON;
}

export function seasonalShare(total: number, monthInSeason: number): number {
  const abs = Math.abs(total);
  const share =
    Math.floor((abs * (monthInSeason + 1)) / MONTHS_PER_SEASON) -
    Math.floor((abs * monthInSeason) / MONTHS_PER_SEASON);
  return total < 0 ? 0 - share : share;
}

export function formatCalendarLabel(season: Season, monthInSeason: number, year: number): string {
  return `${MONTH_PHASE_LABELS[monthInSeason]} ${season}, Year ${year}`;
}
