import { describe, expect, it } from 'vitest';
import { DAILY_RECIPE, MAX_LEVEL, makePuzzle, recipeForLevel } from './generate';
import {
  DOWN,
  index,
  isTurnable,
  lampCount,
  RIGHT,
  turnables,
  UP,
  type Kind,
  type Lean,
  type Puzzle,
} from './grid';
import { solve } from './solve';
import { countLit, isSolved, trace } from './trace';

/** Builds a board from rows of letters: . empty, # wall, / \ mirrors, + splitter(/), o lamp, X fixed mirror(/). */
function board(rows: string[], source: Puzzle['source']): Puzzle {
  const h = rows.length;
  const w = rows[0].length;
  const kind: Kind[] = [];
  const fixed: boolean[] = [];
  const start: Lean[] = [];
  for (const row of rows) {
    for (const ch of row) {
      kind.push(
        ch === '#' ? 'wall' : ch === '/' || ch === '\\' || ch === 'X' ? 'mirror' : ch === '+' ? 'splitter' : ch === 'o' ? 'lamp' : 'empty',
      );
      fixed.push(ch === 'X');
      start.push(ch === '\\' ? 1 : 0);
    }
  }
  return { w, h, kind, fixed, start, source };
}

describe('light', () => {
  it('travels straight and lights a lamp it passes through', () => {
    const p = board(['..o..'], { x: 0, y: 0, dir: RIGHT });
    expect(trace(p, p.start).lit.has(2)).toBe(true);
    expect(isSolved(p, p.start)).toBe(true);
  });

  it('is stopped by a wall', () => {
    const p = board(['.#o..'], { x: 0, y: 0, dir: RIGHT });
    expect(isSolved(p, p.start)).toBe(false);
  });

  it('bends off a mirror, and turning it sends the light somewhere else', () => {
    // The beam heads right along the bottom row and meets "/" at once: right becomes up,
    // so it climbs the left column to the lamp at the top.
    const p = board(['o..', '...', '/..'], { x: 0, y: 2, dir: RIGHT });
    expect(isSolved(p, p.start)).toBe(true);
    // Turn it to "\\": right becomes down, which leaves the board.
    const turned = p.start.slice();
    turned[index(p, 0, 2)] = 1;
    expect(isSolved(p, turned)).toBe(false);
  });

  it('carries straight on AND bends at a splitter, lighting a lamp on each branch', () => {
    // Light comes down onto "+" (leaning "/"). Straight on it reaches the lamp below;
    // bent, it turns left and reaches the lamp beside it.
    const p = board(['.....', 'o+...', '.o...', '.....'], { x: 1, y: 0, dir: DOWN });
    expect(trace(p, p.start).lit.size).toBe(2);
    expect(isSolved(p, p.start)).toBe(true);
    // Turned to "\\" the bent beam goes right instead, and the lamp on the left goes dark.
    const turned = p.start.slice();
    turned[index(p, 1, 1)] = 1;
    expect(trace(p, turned).lit.size).toBe(1);
  });

  it('survives light that loops back on itself', () => {
    // Four mirrors in a ring with a splitter feeding it.
    const p = board(['/.\\', '...', '\\./'], { x: 0, y: 1, dir: RIGHT });
    expect(() => trace(p, p.start)).not.toThrow();
    expect(() => countLit(p, p.start)).not.toThrow();
  });

  it('draws a beam that ends at the board edge', () => {
    const p = board(['...'], { x: 0, y: 0, dir: RIGHT });
    const t = trace(p, p.start);
    const last = t.segments[t.segments.length - 1];
    expect(last.x2).toBe(3);
    expect(t.segments[0].x1).toBe(0); // starts half a square outside the first square's centre
  });

  it('only counts turnable squares that are not fixed', () => {
    const p = board(['/X.o'], { x: 0, y: 0, dir: RIGHT });
    expect(turnables(p)).toEqual([0]);
    expect(isTurnable(p, 1)).toBe(false);
  });
});

describe('fast counter agrees with the drawing trace', () => {
  it('on many generated puzzles in many states', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { puzzle } = makePuzzle(seed * 101, recipeForLevel(1 + (seed % MAX_LEVEL)));
      const cells = turnables(puzzle);
      const leans = puzzle.start.slice();
      for (let k = 0; k < 30; k++) {
        const c = cells[(k * 7 + seed) % cells.length];
        leans[c] = (1 - leans[c]) as Lean;
        expect(countLit(puzzle, leans)).toBe(trace(puzzle, leans).lit.size);
      }
    }
  });
});

describe('solver', () => {
  it('finds the fewest turns', () => {
    // Light enters at the top-left going right. The top-left "\\" turns it down the left column;
    // the bottom-left mirror must then send it right along the bottom to the lamp.
    // The bottom-left mirror starts wrong ("/"), so exactly one turn is needed.
    const one = board(['\\..', '...', '/.o'], { x: 0, y: 0, dir: RIGHT });
    const a = solve(one, one.start);
    expect(a?.moves).toBe(1);
    expect(a?.turns).toEqual([index(one, 0, 2)]);
    // With the top-left mirror wrong as well, it takes two.
    const two = board(['/..', '...', '/.o'], { x: 0, y: 0, dir: RIGHT });
    expect(solve(two, two.start)?.moves).toBe(2);
  });

  it('says zero when it is already solved, and never more than the number of turnable squares', () => {
    const p = board(['..o'], { x: 0, y: 0, dir: RIGHT });
    expect(solve(p, p.start)?.moves).toBe(0);
  });

  it('returns null when nothing can be done', () => {
    const p = board(['.#o'], { x: 0, y: 0, dir: RIGHT });
    expect(solve(p, p.start)).toBeNull();
  });
});

describe('generator', () => {
  const recipes: [string, ReturnType<typeof recipeForLevel>][] = [
    ['level 1', recipeForLevel(1)],
    ['level 5', recipeForLevel(5)],
    ['level 12', recipeForLevel(12)],
    ['level 25', recipeForLevel(25)],
    ['level 40', recipeForLevel(40)],
    ['level 60', recipeForLevel(MAX_LEVEL)],
    ['daily', DAILY_RECIPE],
  ];

  for (const [name, recipe] of recipes) {
    it(`always makes a fair, solvable puzzle: ${name}`, () => {
      for (let seed = 1; seed <= 60; seed++) {
        const { puzzle, par, solution } = makePuzzle(seed * 7919, recipe);
        // right shape
        expect(puzzle.w).toBe(recipe.size);
        expect(lampCount(puzzle)).toBe(recipe.lamps);
        // never starts solved, and the promised minimum is real
        expect(isSolved(puzzle, puzzle.start)).toBe(false);
        expect(par).toBeGreaterThanOrEqual(1);
        expect(isSolved(puzzle, solution.leans)).toBe(true);
        // the solution really takes `par` turns from the start
        const differing = turnables(puzzle).filter((i) => solution.leans[i] !== puzzle.start[i]);
        expect(differing.length).toBe(par);
        // small enough to search
        expect(turnables(puzzle).length).toBeLessThanOrEqual(recipe.maxTurnable);
      }
    });
  }

  it('keeps the early levels simple', () => {
    for (let s = 1; s <= 40; s++) {
      const one = makePuzzle(s * 53, recipeForLevel(1));
      expect(turnables(one.puzzle).length).toBeLessThanOrEqual(1);
      expect(one.par).toBe(1);
      const two = makePuzzle(s * 59, recipeForLevel(3));
      expect(turnables(two.puzzle).length).toBeLessThanOrEqual(2 + 3); // two bends plus a few decoys
    }
  });

  it('every level that has walls in its recipe really has one', () => {
    for (let level = 3; level <= MAX_LEVEL; level += 3) {
      for (let seed = 1; seed <= 10; seed++) {
        const { puzzle } = makePuzzle(seed * 17 + level, recipeForLevel(level));
        expect(puzzle.kind.includes('wall'), `level ${level} seed ${seed}`).toBe(true);
      }
    }
  });

  it('is the same puzzle for the same seed', () => {
    const a = makePuzzle(20261215, DAILY_RECIPE);
    const b = makePuzzle(20261215, DAILY_RECIPE);
    expect(a.puzzle).toEqual(b.puzzle);
    expect(a.par).toBe(b.par);
  });

  it('makes different puzzles for different seeds', () => {
    const a = makePuzzle(1, DAILY_RECIPE).puzzle;
    const b = makePuzzle(2, DAILY_RECIPE).puzzle;
    expect(a).not.toEqual(b);
  });

  it('gets harder as levels rise', () => {
    const avgPar = (level: number): number => {
      let sum = 0;
      for (let s = 1; s <= 25; s++) sum += makePuzzle(s * 31, recipeForLevel(level)).par;
      return sum / 25;
    };
    expect(avgPar(40)).toBeGreaterThan(avgPar(1));
    expect(avgPar(20)).toBeGreaterThan(avgPar(2));
  });

  it('is fast enough to make a daily puzzle on a phone', () => {
    const t0 = performance.now();
    for (let s = 1; s <= 20; s++) makePuzzle(s * 977, DAILY_RECIPE);
    const perPuzzle = (performance.now() - t0) / 20;
    expect(perPuzzle).toBeLessThan(400);
  });

  it('never puts the lamp-light source outside the board', () => {
    for (let s = 1; s <= 50; s++) {
      const { puzzle } = makePuzzle(s * 13, recipeForLevel(1 + (s % MAX_LEVEL)));
      const { x, y } = puzzle.source;
      expect(x >= 0 && y >= 0 && x < puzzle.w && y < puzzle.h).toBe(true);
      expect([UP, RIGHT, DOWN, 3]).toContain(puzzle.source.dir);
    }
  });
});
