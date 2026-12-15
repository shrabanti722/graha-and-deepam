import {
  bounce,
  DOWN,
  DX,
  DY,
  index,
  inside,
  LEFT,
  RIGHT,
  turnables,
  UP,
  type Dir,
  type Kind,
  type Lean,
  type Puzzle,
} from './grid';
import { mulberry32 } from './rng';
import { solve, type Solution } from './solve';
import { isSolved } from './trace';

export interface Recipe {
  /** The board is size x size. */
  size: number;
  lamps: number;
  /** Most mirrors the solving path may bend at (splitters are counted separately). */
  bends: number;
  splitters: number;
  /** Chance that a square off the beam's path becomes a wall. */
  walls: number;
  /** Chance that a square off the path becomes a decoy mirror. */
  decoys: number;
  /** Mirrors that cannot be turned. */
  fixed: number;
  /** The scramble must need at least this many turns. */
  minPar: number;
  /** Cap on turnable squares, which keeps the solver instant. */
  maxTurnable: number;
}

export interface Generated {
  puzzle: Puzzle;
  /** The fewest turns that solve it. */
  par: number;
  solution: Solution;
}

export const MAX_LEVEL = 60;

export function recipeForLevel(level: number): Recipe {
  const l = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
  return {
    size: l <= 4 ? 4 : l <= 12 ? 5 : l <= 28 ? 6 : 7,
    lamps: l <= 3 ? 1 : l <= 8 ? 2 : l <= 16 ? 3 : l <= 30 ? 4 : 5,
    bends: l <= 1 ? 1 : l <= 3 ? 2 : l <= 6 ? 3 : l <= 12 ? 4 : l <= 24 ? 5 : 6,
    splitters: l < 9 ? 0 : l < 18 ? 1 : l < 32 ? 2 : 3,
    walls: l < 3 ? 0 : Math.min(0.12, 0.04 + l * 0.0015),
    decoys: l <= 2 ? 0 : l <= 4 ? 0.025 : Math.min(0.28, 0.06 + l * 0.006),
    fixed: l < 12 ? 0 : l < 30 ? 1 : 2,
    minPar: l <= 2 ? 1 : l <= 8 ? 2 : l <= 20 ? 3 : 4,
    maxTurnable: 14,
  };
}

/** The puzzle everyone gets on a given day. */
export const DAILY_RECIPE: Recipe = {
  size: 6,
  lamps: 4,
  bends: 5,
  splitters: 1,
  walls: 0.07,
  decoys: 0.2,
  fixed: 1,
  minPar: 4,
  maxTurnable: 15,
};

const ATTEMPTS = 80;

/**
 * Builds a puzzle that is always solvable. The trick is to work backwards:
 * lay out a beam of light that already lights every lamp, then clutter the
 * board with decoys, then scramble the mirrors. The unscrambled board is a
 * solution, so one always exists. We then search for the true minimum.
 */
export function makePuzzle(seed: number, recipe: Recipe): Generated {
  let relaxed = recipe;
  for (let attempt = 0; attempt < ATTEMPTS * 2; attempt++) {
    // If a recipe is stubborn, ask a little less of it rather than fail.
    if (attempt === ATTEMPTS) relaxed = { ...recipe, minPar: Math.max(1, recipe.minPar - 1) };
    const made = tryMake(mulberry32((seed + Math.imul(attempt, 0x9e3779b1)) >>> 0), relaxed);
    if (made) return made;
  }
  // Practically unreachable, but never leave the player without a puzzle.
  return fallback();
}

function tryMake(rand: () => number, r: Recipe): Generated | null {
  const { size: n } = r;
  const w = n;
  const h = n;
  const kind: Kind[] = new Array<Kind>(w * h).fill('empty');
  const fixed: boolean[] = new Array<boolean>(w * h).fill(false);
  const solved: Lean[] = new Array<Lean>(w * h).fill(0);
  const traversed = new Set<number>();
  /** Squares the light only reaches after it has already been bent once. */
  const afterBend = new Set<number>();
  const pick = (k: number): number => Math.floor(rand() * k);

  // ---- where the light comes from ------------------------------------------
  const side = pick(4);
  const at = pick(n);
  const source =
    side === 0
      ? { x: 0, y: at, dir: RIGHT }
      : side === 1
        ? { x: at, y: 0, dir: DOWN }
        : side === 2
          ? { x: n - 1, y: at, dir: LEFT }
          : { x: at, y: n - 1, dir: UP };

  // ---- the beam that will light everything --------------------------------
  const leanFor = (from: Dir, to: Dir): Lean => (bounce(from, 0) === to ? 0 : 1);
  const turnOptions = (x: number, y: number, dir: Dir): Dir[] =>
    ([(dir + 1) % 4, (dir + 3) % 4] as Dir[]).filter((d) => {
      const nx = x + DX[d];
      const ny = y + DY[d];
      return inside({ w, h }, nx, ny) && kind[index({ w }, nx, ny)] === 'empty';
    });

  let splittersLeft = r.splitters;
  let bendsLeft = r.bends;
  const branches = [{ x: source.x, y: source.y, dir: source.dir as Dir, bent: false }];
  while (branches.length > 0) {
    const b = branches.pop() as { x: number; y: number; dir: Dir; bent: boolean };
    let { x, y, dir, bent } = b;
    for (let step = 0; step < n * 3 && inside({ w, h }, x, y); step++) {
      const i = index({ w }, x, y);
      if (kind[i] !== 'empty') break; // ran into an earlier mirror: this branch ends
      const fresh = !traversed.has(i);
      const roll = rand();
      const options = fresh ? turnOptions(x, y, dir) : [];
      traversed.add(i);
      if (bent) afterBend.add(i);

      if (options.length > 0 && bendsLeft > 0 && roll < 0.4) {
        const to = options[pick(options.length)];
        kind[i] = 'mirror';
        solved[i] = leanFor(dir, to);
        dir = to;
        bent = true;
        bendsLeft--;
      } else if (options.length > 0 && splittersLeft > 0 && step > 0 && roll < 0.55) {
        const to = options[pick(options.length)];
        kind[i] = 'splitter';
        solved[i] = leanFor(dir, to);
        splittersLeft--;
        branches.push({ x: x + DX[to], y: y + DY[to], dir: to, bent: true });
        bent = true;
      }
      x += DX[dir];
      y += DY[dir];
    }
  }
  if (splittersLeft > 0) return null;

  // ---- lamps sit on plain stretches of the beam ----------------------------
  // Lamps go where the light only arrives once it has been bent, so they start dark.
  const spots = [...afterBend].filter((i) => kind[i] === 'empty');
  if (spots.length < r.lamps) return null;
  for (let k = spots.length - 1; k > 0; k--) {
    const j = pick(k + 1);
    [spots[k], spots[j]] = [spots[j], spots[k]];
  }
  for (let k = 0; k < r.lamps; k++) kind[spots[k]] = 'lamp';

  // ---- clutter: walls, decoy mirrors, fixed mirrors ------------------------
  const free: number[] = [];
  for (let i = 0; i < w * h; i++) if (kind[i] === 'empty' && !traversed.has(i)) free.push(i);
  const decoys: number[] = [];
  for (const i of free) {
    const roll = rand();
    if (roll < r.walls) kind[i] = 'wall';
    else if (roll < r.walls + r.decoys) {
      kind[i] = rand() < 0.15 && r.splitters > 0 ? 'splitter' : 'mirror';
      solved[i] = pick(2) as Lean;
      decoys.push(i);
    }
  }
  // A recipe that asks for walls always gets at least one, so "new: stone blocks" is never a fib.
  if (r.walls > 0 && !kind.includes('wall')) {
    const spare = free.filter((i) => kind[i] === 'empty');
    if (spare.length > 0) kind[spare[pick(spare.length)]] = 'wall';
  }
  const stillFree = free.filter((i) => kind[i] === 'empty');
  for (let k = 0; k < r.fixed && stillFree.length > 0; k++) {
    const i = stillFree.splice(pick(stillFree.length), 1)[0];
    kind[i] = 'mirror';
    fixed[i] = true;
    solved[i] = pick(2) as Lean;
  }

  const puzzle: Puzzle = { w, h, kind, fixed, start: solved.slice(), source };
  if (!isSolved(puzzle, solved)) return null; // should not happen; be safe

  // ---- keep the number of turnable squares in check ------------------------
  let turnCount = turnables(puzzle).length;
  while (turnCount > r.maxTurnable && decoys.length > 0) {
    kind[decoys.pop() as number] = 'wall';
    turnCount--;
  }
  if (turnCount > r.maxTurnable) return null;
  if (!isSolved(puzzle, solved)) return null;

  // ---- scramble ------------------------------------------------------------
  const start = solved.slice();
  for (const i of turnables(puzzle)) if (rand() < 0.5) start[i] = (1 - start[i]) as Lean;
  puzzle.start = start;

  const solution = solve(puzzle, start);
  if (!solution || solution.moves < r.minPar) return null;
  return { puzzle, par: solution.moves, solution };
}

/** A tiny hand-made puzzle, used only if the generator somehow fails. */
function fallback(): Generated {
  const w = 4;
  const h = 4;
  const kind: Kind[] = new Array<Kind>(w * h).fill('empty');
  const fixed: boolean[] = new Array<boolean>(w * h).fill(false);
  kind[index({ w }, 2, 0)] = 'mirror';
  kind[index({ w }, 2, 2)] = 'lamp';
  const start: Lean[] = new Array<Lean>(w * h).fill(0);
  const puzzle: Puzzle = { w, h, kind, fixed, start, source: { x: 0, y: 0, dir: RIGHT } };
  const solution = solve(puzzle, start) as Solution;
  return { puzzle, par: solution.moves, solution };
}
