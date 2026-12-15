import { turnables, type Leans, type Puzzle } from './grid';
import { isSolved } from './trace';

/** Brute force is fine up to here (2^16 = 65,536 layouts, each a quick trace). */
export const MAX_SEARCH = 16;

export interface Solution {
  /** Fewest turns that light every lamp from `from`. */
  moves: number;
  /** The squares to turn, in no particular order. */
  turns: number[];
  /** What the board looks like once solved. */
  leans: Leans;
}

/**
 * The fewest squares you must turn to light every lamp, starting from `from`.
 * Each square has only two leans, so a solution is just a choice of which to flip,
 * and we can simply try them all. Returns null if the puzzle cannot be solved or
 * has too many turnable squares to search.
 */
export function solve(p: Puzzle, from: Leans): Solution | null {
  const cells = turnables(p);
  if (cells.length > MAX_SEARCH) return null;

  let best: Solution | null = null;
  const total = 1 << cells.length;
  const leans = from.slice();

  for (let mask = 0; mask < total; mask++) {
    let flips = 0;
    for (let k = 0; k < cells.length; k++) {
      const flip = (mask >> k) & 1;
      leans[cells[k]] = (from[cells[k]] ^ flip) as 0 | 1;
      flips += flip;
    }
    if (best && flips >= best.moves) continue;
    if (isSolved(p, leans)) {
      best = {
        moves: flips,
        turns: cells.filter((_, k) => (mask >> k) & 1),
        leans: leans.slice(),
      };
    }
  }
  return best;
}
