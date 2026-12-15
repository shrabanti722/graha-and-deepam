import { decodeTaps, encodeTaps, MAX_TAPS } from './core/codec';
import { sanitizeName } from './core/name';
import { replay } from './core/sim';
import { parseCourse, seedOf, type CourseId } from './courses';

export function gameUrl(): string {
  return `${window.location.origin}${window.location.pathname}`;
}

const enc = (name: string): string => {
  const bytes = new TextEncoder().encode(name);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const dec = (text: string): string | null => {
  if (!/^[A-Za-z0-9_-]{0,64}$/.test(text)) return null;
  try {
    const padded = text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4);
    const bin = atob(padded);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return sanitizeName(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    return null;
  }
};

/** A link to a course. With a run attached, the friend races your ghost. */
export function courseUrl(id: CourseId, run?: { name: string; taps: number[] }): string {
  const q = new URLSearchParams({ c: id.replace(':', '.') });
  if (run && run.taps.length > 0 && run.taps.length <= MAX_TAPS) {
    q.set('g', encodeTaps(run.taps));
    q.set('n', enc(sanitizeName(run.name)));
  }
  return `${gameUrl()}?${q.toString()}`;
}

export interface Rival {
  name: string;
  taps: number[];
  /** Worked out by replaying the run, never taken from the link. */
  score: number;
  height: number;
}

export interface Incoming {
  id: CourseId;
  rival?: Rival;
}

/** Reads the address. Returns null for no course link and 'invalid' for one that cannot be read. */
export function readIncoming(search: string): Incoming | 'invalid' | null {
  const q = new URLSearchParams(search);
  const raw = q.get('c');
  if (raw === null) return null;
  const id = raw.replace('.', ':');
  if (!parseCourse(id)) return 'invalid';
  const g = q.get('g');
  const n = q.get('n');
  if (g === null || n === null) return { id };
  const taps = decodeTaps(g);
  const name = dec(n);
  if (!taps || taps.length === 0 || !name) return { id };
  const seed = seedOf(id) as number;
  const ran = replay(seed, taps);
  // A run that is not even over after ten minutes is not one a person played.
  if (ran.phase !== 'dead') return { id };
  return { id, rival: { name, taps, score: ran.score, height: ran.height } };
}

export type ShareResult = 'shared' | 'copied' | 'cancelled' | 'failed';

export async function share(text: string, url: string): Promise<ShareResult> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: 'Graha', text, url });
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled';
    }
  }
  try {
    await navigator.clipboard.writeText(`${text} ${url}`);
    return 'copied';
  } catch {
    window.prompt('Copy this link and send it to a friend:', url);
    return 'failed';
  }
}
