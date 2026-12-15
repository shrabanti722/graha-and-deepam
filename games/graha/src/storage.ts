import { MAX_TAPS } from './core/codec';
import { sanitizeName } from './core/name';
import type { CourseId } from './courses';

const PREFIX = 'graha.';

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(PREFIX + key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    window.localStorage.setItem(PREFIX + key, value);
  } catch {
    // Private mode or full storage: the game still works, it just forgets.
  }
}

export function getName(): string {
  const saved = sanitizeName(read('name') ?? '');
  if (saved) return saved;
  const made = `Pilot ${100 + Math.floor(Math.random() * 900)}`;
  write('name', made);
  return made;
}

export function setName(name: string): string {
  const clean = sanitizeName(name) || getName();
  write('name', clean);
  return clean;
}

export function getMuted(): boolean {
  return read('muted') === '1';
}

export function setMuted(muted: boolean): void {
  write('muted', muted ? '1' : '0');
}

export function hasFlown(): boolean {
  return read('flown') === '1';
}

export function markFlown(): void {
  write('flown', '1');
}

export interface Best {
  score: number;
  /** The run itself, kept so it can race you as a ghost. */
  taps: number[];
}

export function getBest(id: CourseId): Best | null {
  const raw = read(`b.${id}`);
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<Best>;
    if (typeof v.score !== 'number' || !Array.isArray(v.taps)) return null;
    return { score: v.score, taps: v.taps.filter((t): t is number => typeof t === 'number') };
  } catch {
    return null;
  }
}

/** Keeps the better of the old and new run. Returns true if this one is the new best. */
export function saveBest(id: CourseId, score: number, taps: number[]): boolean {
  const old = getBest(id);
  if (old && old.score >= score) return false;
  write(`b.${id}`, JSON.stringify({ score, taps: taps.length <= MAX_TAPS ? taps : [] }));
  return true;
}

export function bestScoreEver(): number {
  try {
    let best = 0;
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k?.startsWith(`${PREFIX}b.`)) continue;
      const v = JSON.parse(window.localStorage.getItem(k) ?? '{}') as { score?: number };
      if (typeof v.score === 'number') best = Math.max(best, v.score);
    }
    return best;
  } catch {
    return 0;
  }
}
