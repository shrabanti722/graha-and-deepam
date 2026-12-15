import { DAILY_RECIPE, makePuzzle, MAX_LEVEL, recipeForLevel, type Generated } from './core/generate';
import { seedFromLabel, todayLabel } from './core/seed';

/**
 * A puzzle is named by a short id: "d:2026-12-15" for a day's puzzle, or
 * "l:7" for level 7 of the journey. The same id always makes the same puzzle,
 * on every device, which is what lets friends play the same board.
 */
export type PuzzleId = string;

export const dailyId = (label = todayLabel()): PuzzleId => `d:${label}`;
export const levelId = (n: number): PuzzleId => `l:${n}`;

export type Parsed = { kind: 'daily'; label: string } | { kind: 'level'; n: number };

export function parseId(id: string): Parsed | null {
  const daily = /^d:(\d{4})-(\d{2})-(\d{2})$/.exec(id);
  if (daily) {
    const [y, m, d] = [Number(daily[1]), Number(daily[2]), Number(daily[3])];
    const real = new Date(Date.UTC(y, m - 1, d));
    // Round-trip the date so 2026-02-31 or 2026-13-01 are refused.
    if (y < 2024 || real.getUTCFullYear() !== y || real.getUTCMonth() !== m - 1 || real.getUTCDate() !== d) return null;
    return { kind: 'daily', label: `${daily[1]}-${daily[2]}-${daily[3]}` };
  }
  const level = /^l:(\d{1,2})$/.exec(id);
  if (level) {
    const n = Number(level[1]);
    if (n >= 1 && n <= MAX_LEVEL) return { kind: 'level', n };
  }
  return null;
}

const cache = new Map<string, Generated>();

export function loadPuzzle(id: PuzzleId): Generated | null {
  const parsed = parseId(id);
  if (!parsed) return null;
  const hit = cache.get(id);
  if (hit) return hit;
  const made =
    parsed.kind === 'daily'
      ? makePuzzle(seedFromLabel(`deepam-daily-${parsed.label}`), DAILY_RECIPE)
      : makePuzzle(seedFromLabel(`deepam-level-${parsed.n}`), recipeForLevel(parsed.n));
  cache.set(id, made);
  return made;
}

export function titleFor(id: PuzzleId): string {
  const parsed = parseId(id);
  if (!parsed) return 'Puzzle';
  return parsed.kind === 'daily' ? 'Today’s Puzzle' : `Level ${parsed.n}`;
}

export function subtitleFor(id: PuzzleId): string {
  const parsed = parseId(id);
  if (!parsed) return '';
  return parsed.kind === 'daily' ? parsed.label : `of ${MAX_LEVEL}`;
}
