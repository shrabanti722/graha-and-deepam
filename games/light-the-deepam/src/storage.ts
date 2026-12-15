import { sanitizeName } from './core/name';

const PREFIX = 'deepam.';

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
  const made = `Guest ${100 + Math.floor(Math.random() * 900)}`;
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

export interface Record {
  moves: number;
  stars: number;
}

/** Best result for a puzzle id such as "d:2026-12-15" or "l:7". */
export function getRecord(id: string): Record | null {
  const raw = read(`r.${id}`);
  if (!raw) return null;
  const [moves, stars] = raw.split(',').map(Number);
  return Number.isFinite(moves) && Number.isFinite(stars) ? { moves, stars } : null;
}

/** Keeps the better of the old and new result. Returns true if this one is the new best. */
export function saveRecord(id: string, moves: number, stars: number): boolean {
  const old = getRecord(id);
  if (old && (old.stars > stars || (old.stars === stars && old.moves <= moves))) return false;
  write(`r.${id}`, `${moves},${stars}`);
  return true;
}

export function hasSeenIntro(): boolean {
  return read('intro') === '1';
}

export function markSeenIntro(): void {
  write('intro', '1');
}
