/**
 * Squeezes a run (the ticks on which the player tapped) into a short URL-safe
 * string, and back. Ticks are stored as gaps, each as a variable-length number,
 * so a typical tap costs one or two bytes. A run is the whole story of a game:
 * with the seed, the sim recreates every move, so the receiver can both race a
 * ghost of it and check the score for themselves.
 */

export const MAX_TAPS = 500;
/** Longest run we will replay (ticks), to bound the work a link can ask for. */
export const MAX_TICKS = 60 * 60 * 10;

export function encodeTaps(taps: readonly number[]): string {
  const bytes: number[] = [];
  let prev = 0;
  for (const tick of taps) {
    let gap = tick - prev;
    prev = tick;
    while (gap >= 0x80) {
      bytes.push((gap & 0x7f) | 0x80);
      gap = Math.floor(gap / 128);
    }
    bytes.push(gap);
  }
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Returns the ticks, or null if the text is not a valid run. */
export function decodeTaps(text: string): number[] | null {
  if (!/^[A-Za-z0-9_-]{0,2000}$/.test(text)) return null;
  let bin: string;
  try {
    bin = atob(text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4));
  } catch {
    return null;
  }
  const taps: number[] = [];
  let value = 0;
  let scale = 1;
  let tick = 0;
  for (let i = 0; i < bin.length; i++) {
    const b = bin.charCodeAt(i);
    value += (b & 0x7f) * scale;
    if (b & 0x80) {
      scale *= 128;
      if (scale > 2 ** 28) return null;
    } else {
      if (value === 0) return null; // two taps cannot share a tick
      tick += value;
      if (tick > MAX_TICKS) return null;
      taps.push(tick);
      if (taps.length > MAX_TAPS) return null;
      value = 0;
      scale = 1;
    }
  }
  if (scale !== 1) return null; // ended in the middle of a number
  return taps;
}
