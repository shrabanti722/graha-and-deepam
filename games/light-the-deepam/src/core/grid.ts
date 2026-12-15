/** Directions a beam can travel, clockwise from up. */
export type Dir = 0 | 1 | 2 | 3;
export const UP: Dir = 0;
export const RIGHT: Dir = 1;
export const DOWN: Dir = 2;
export const LEFT: Dir = 3;
export const DX = [0, 1, 0, -1] as const;
export const DY = [-1, 0, 1, 0] as const;

/**
 * What can sit in a square.
 *  - empty:    light passes straight through
 *  - wall:     light stops
 *  - mirror:   bends light a quarter turn
 *  - splitter: a half-silvered mirror, light carries straight on AND bends
 *  - lamp:     a deepam; it kindles when light passes through it
 */
export type Kind = 'empty' | 'wall' | 'mirror' | 'splitter' | 'lamp';

/** A mirror leans one of two ways: 0 is "/" and 1 is "\". Turning it flips between them. */
export type Lean = 0 | 1;

export interface Puzzle {
  w: number;
  h: number;
  /** Row by row, `y * w + x`. */
  kind: Kind[];
  /** Mirrors and splitters that cannot be turned. */
  fixed: boolean[];
  /** The way each mirror or splitter leans when the puzzle starts. */
  start: Lean[];
  /** Light enters the grid at this square, travelling this way. */
  source: { x: number; y: number; dir: Dir };
}

/** The leans of every square. Only mirrors and splitters matter, but it is simpler to keep one per square. */
export type Leans = Lean[];

export const index = (p: Pick<Puzzle, 'w'>, x: number, y: number): number => y * p.w + x;

export function inside(p: Pick<Puzzle, 'w' | 'h'>, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < p.w && y < p.h;
}

export function isTurnable(p: Puzzle, i: number): boolean {
  return (p.kind[i] === 'mirror' || p.kind[i] === 'splitter') && !p.fixed[i];
}

/** Indices of every square the player can turn. */
export function turnables(p: Puzzle): number[] {
  const out: number[] = [];
  for (let i = 0; i < p.kind.length; i++) if (isTurnable(p, i)) out.push(i);
  return out;
}

export function lampCount(p: Puzzle): number {
  return p.kind.filter((k) => k === 'lamp').length;
}

/** Which way a beam heading `dir` leaves a "/" (lean 0) or "\" (lean 1). */
const SLASH: readonly Dir[] = [1, 0, 3, 2]; // up->right, right->up, down->left, left->down
const BACKSLASH: readonly Dir[] = [3, 2, 1, 0]; // up->left, right->down, down->right, left->up

export function bounce(dir: Dir, lean: Lean): Dir {
  return (lean === 0 ? SLASH : BACKSLASH)[dir];
}
