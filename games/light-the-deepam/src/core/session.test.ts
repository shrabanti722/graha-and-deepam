import { describe, expect, it } from 'vitest';
import { DAILY_RECIPE, makePuzzle, recipeForLevel } from './generate';
import { Session } from './session';

const fresh = (level = 6, seed = 11): Session => new Session(makePuzzle(seed, recipeForLevel(level)));

/** Plays the optimal solution. */
function solveOptimally(s: Session): void {
  for (const t of s.game.solution.turns) s.turn(t);
}

describe('Session', () => {
  it('solves in exactly par moves when played perfectly, for 3 stars', () => {
    const s = fresh();
    solveOptimally(s);
    expect(s.solved).toBe(true);
    expect(s.moves).toBe(s.par);
    expect(s.stars()).toBe(3);
  });

  it('counts every tap, including undo and reset', () => {
    const s = fresh();
    const [a] = s.turnableSquares;
    s.turn(a);
    s.undo();
    expect(s.moves).toBe(2);
    s.turn(a);
    s.reset();
    expect(s.moves).toBe(4);
    expect(s.leans).toEqual(s.game.puzzle.start);
  });

  it('undo puts the mirror back', () => {
    const s = fresh();
    const [a] = s.turnableSquares;
    s.turn(a);
    expect(s.leans[a]).not.toBe(s.game.puzzle.start[a]);
    s.undo();
    expect(s.leans[a]).toBe(s.game.puzzle.start[a]);
  });

  it('ignores taps on squares that cannot be turned', () => {
    const s = fresh();
    const notTurnable = s.game.puzzle.kind.findIndex((k, i) => k === 'wall' || k === 'lamp' || (k === 'empty' && i >= 0));
    expect(s.turn(notTurnable)).toBe(false);
    expect(s.moves).toBe(0);
  });

  it('does nothing once solved', () => {
    const s = fresh();
    solveOptimally(s);
    const moves = s.moves;
    expect(s.turn(s.turnableSquares[0])).toBe(false);
    expect(s.undo()).toBeNull();
    expect(s.reset()).toBe(false);
    expect(s.moves).toBe(moves);
  });

  it('gives fewer stars for wandering, and at least one for finishing', () => {
    const s = fresh();
    const [a] = s.turnableSquares;
    for (let k = 0; k < 6; k++) s.turn(a); // dither: turning the same mirror back and forth
    // Then finish by following hints, which always lead home.
    while (!s.solved) {
      const h = s.hint();
      if (h === null) break;
      s.turn(h);
    }
    expect(s.solved).toBe(true);
    expect(s.stars()).toBe(1);
  });

  it('a hint is always a step towards solving and caps the stars at two', () => {
    for (let seed = 1; seed <= 15; seed++) {
      const s = new Session(makePuzzle(seed * 37, DAILY_RECIPE));
      const before = s.par;
      const h = s.hint();
      expect(h).not.toBeNull();
      s.turn(h as number);
      // Following hints reaches the solution in exactly par moves, but only 2 stars.
      let guard = 0;
      while (!s.solved && guard++ < 30) {
        const next = s.hint();
        if (next === null) break;
        s.turn(next);
      }
      expect(s.solved).toBe(true);
      expect(s.moves).toBe(before);
      expect(s.stars()).toBe(2);
    }
  });

  it('has no hint once solved', () => {
    const s = fresh();
    solveOptimally(s);
    expect(s.hint()).toBeNull();
  });
});
