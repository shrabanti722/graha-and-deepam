import { turnables, isTurnable, type Leans, type Lean } from './grid';
import type { Generated } from './generate';
import { solve } from './solve';
import { isSolved } from './trace';

export type Stars = 1 | 2 | 3;

/**
 * One attempt at a puzzle. Every tap counts as a move, including Undo and
 * Reset, so the number of moves is an honest measure of how directly you got
 * there. Hints are free but are remembered, and cap the stars at two.
 */
export class Session {
  readonly game: Generated;
  leans: Leans;
  moves = 0;
  hintsUsed = 0;
  solved = false;
  private history: number[] = [];

  constructor(game: Generated) {
    this.game = game;
    this.leans = game.puzzle.start.slice();
  }

  get par(): number {
    return this.game.par;
  }

  get canUndo(): boolean {
    return !this.solved && this.history.length > 0;
  }

  /** Turn one mirror. Returns false if nothing happened. */
  turn(i: number): boolean {
    if (this.solved || !isTurnable(this.game.puzzle, i)) return false;
    this.flip(i);
    this.history.push(i);
    this.moves++;
    this.solved = isSolved(this.game.puzzle, this.leans);
    return true;
  }

  undo(): number | null {
    if (!this.canUndo) return null;
    const i = this.history.pop() as number;
    this.flip(i);
    this.moves++;
    return i;
  }

  reset(): boolean {
    if (this.solved || this.history.length === 0) return false;
    this.leans = this.game.puzzle.start.slice();
    this.history = [];
    this.moves++;
    return true;
  }

  /** The square to turn next on the shortest way home from here, or null if there is none. */
  hint(): number | null {
    if (this.solved) return null;
    const best = solve(this.game.puzzle, this.leans);
    if (!best || best.turns.length === 0) return null;
    this.hintsUsed++;
    // Prefer a square the player has not just turned, so a hint is never "undo that".
    const last = this.history[this.history.length - 1];
    return best.turns.find((t) => t !== last) ?? best.turns[0];
  }

  stars(): Stars {
    const slack = this.moves - this.par;
    const earned: Stars = slack <= 0 ? 3 : slack <= 2 ? 2 : 1;
    return this.hintsUsed > 0 && earned === 3 ? 2 : earned;
  }

  /** Every square that can still be turned. */
  get turnableSquares(): number[] {
    return turnables(this.game.puzzle);
  }

  private flip(i: number): void {
    this.leans[i] = (1 - this.leans[i]) as Lean;
  }
}
