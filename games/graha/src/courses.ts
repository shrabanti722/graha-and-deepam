import { randomSeed, seedFromLabel, todayLabel } from './core/seed';

/**
 * A course is named by a short id: "d:2026-12-15" is that day's course, and
 * "r:k3j9x" is a free-play course. The id always gives the same stars,
 * planets and gaps, on every device.
 */
export type CourseId = string;

export const dailyId = (label = todayLabel()): CourseId => `d:${label}`;
export const freeId = (): CourseId => `r:${randomSeed().toString(36)}`;

export type Parsed = { kind: 'daily'; label: string; seed: number } | { kind: 'free'; seed: number };

export function parseCourse(id: string): Parsed | null {
  const daily = /^d:(\d{4})-(\d{2})-(\d{2})$/.exec(id);
  if (daily) {
    const [y, m, d] = [Number(daily[1]), Number(daily[2]), Number(daily[3])];
    const real = new Date(Date.UTC(y, m - 1, d));
    if (y < 2024 || real.getUTCFullYear() !== y || real.getUTCMonth() !== m - 1 || real.getUTCDate() !== d) return null;
    const label = `${daily[1]}-${daily[2]}-${daily[3]}`;
    return { kind: 'daily', label, seed: seedFromLabel(`graha-${label}`) };
  }
  const free = /^r:([0-9a-z]{1,7})$/.exec(id);
  if (free) {
    const seed = parseInt(free[1], 36) >>> 0;
    return { kind: 'free', seed };
  }
  return null;
}

export function seedOf(id: CourseId): number | null {
  return parseCourse(id)?.seed ?? null;
}

export function titleOf(id: CourseId): string {
  const p = parseCourse(id);
  if (!p) return 'Course';
  return p.kind === 'daily' ? 'Today’s Course' : 'Free Flight';
}
