import { sanitizeName } from './core/name';
import { parseId, type PuzzleId } from './puzzles';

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

/** A link to a puzzle, optionally carrying someone's result as a challenge. */
export function puzzleUrl(id: PuzzleId, challenge?: { name: string; moves: number }): string {
  const q = new URLSearchParams({ p: id.replace(':', '.') });
  if (challenge) {
    q.set('m', String(challenge.moves));
    q.set('n', enc(sanitizeName(challenge.name)));
  }
  return `${gameUrl()}?${q.toString()}`;
}

export interface Incoming {
  id: PuzzleId;
  challenge?: { name: string; moves: number };
}

/** Reads the address. Returns null if there is no puzzle link, or it is not a valid one. */
export function readIncoming(search: string): Incoming | 'invalid' | null {
  const q = new URLSearchParams(search);
  const raw = q.get('p');
  if (raw === null) return null;
  const id = raw.replace('.', ':');
  if (!parseId(id)) return 'invalid';
  const m = q.get('m');
  const n = q.get('n');
  if (m === null || n === null) return { id };
  const moves = /^\d{1,3}$/.test(m) ? Number(m) : NaN;
  const name = dec(n);
  if (!Number.isFinite(moves) || moves < 1 || name === null || name === '') return { id };
  return { id, challenge: { name, moves } };
}

export type ShareResult = 'shared' | 'copied' | 'cancelled' | 'failed';

export async function share(text: string, url: string): Promise<ShareResult> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: 'Light the Deepam', text, url });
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
