import { bounce, DX, DY, inside, lampCount, type Dir, type Leans, type Puzzle } from './grid';

/** One straight piece of beam, in square units. (1.5, 0.5) is the centre of the square at x=1, y=0. */
export interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** How far along the beam this piece starts, in squares. Used to animate light travelling. */
  at: number;
}

export interface Trace {
  segments: Segment[];
  /** Squares holding a lamp that light has reached. */
  lit: Set<number>;
  /** For each lit lamp, how far along the beam it sits, so it can ignite as the light arrives. */
  litAt: Map<number, number>;
  /** Length of the longest beam, in squares. */
  reach: number;
}

interface Beam {
  x: number;
  y: number;
  dir: Dir;
  at: number;
  /** Where this beam currently is, in square units (a point, not a square). */
  px: number;
  py: number;
}

/**
 * Follows the light from its source. Beams can split, bend, and cross; one that
 * comes round to a square it has already crossed in the same direction stops, so
 * loops end instead of running forever.
 */
export function trace(p: Puzzle, leans: Leans): Trace {
  const segments: Segment[] = [];
  const lit = new Set<number>();
  const litAt = new Map<number, number>();
  const seen = new Set<number>();
  let reach = 0;

  // The beam arrives from just outside the edge, so it starts half a square back.
  const s = p.source;
  const queue: Beam[] = [
    { x: s.x, y: s.y, dir: s.dir, at: 0, px: s.x + 0.5 - DX[s.dir] * 0.5, py: s.y + 0.5 - DY[s.dir] * 0.5 },
  ];

  while (queue.length > 0) {
    const beam = queue.pop() as Beam;
    let { x, y, dir, at, px, py } = beam;

    while (inside(p, x, y)) {
      const i = y * p.w + x;
      const key = i * 4 + dir;
      if (seen.has(key)) break;
      seen.add(key);

      const cx = x + 0.5;
      const cy = y + 0.5;
      const kind = p.kind[i];

      if (kind === 'wall') {
        // Stops at the near face of the wall.
        const fx = cx - DX[dir] * 0.5;
        const fy = cy - DY[dir] * 0.5;
        if (fx !== px || fy !== py) segments.push({ x1: px, y1: py, x2: fx, y2: fy, at });
        reach = Math.max(reach, at + 0.5);
        break;
      }

      segments.push({ x1: px, y1: py, x2: cx, y2: cy, at });
      at += Math.abs(cx - px) + Math.abs(cy - py);
      px = cx;
      py = cy;
      reach = Math.max(reach, at);

      if (kind === 'lamp') {
        lit.add(i);
        litAt.set(i, Math.min(at, litAt.get(i) ?? Infinity));
      }

      if (kind === 'mirror') {
        dir = bounce(dir, leans[i]);
      } else if (kind === 'splitter') {
        // The bent beam sets off from this square towards the next one in its new direction.
        const bent = bounce(dir, leans[i]);
        queue.push({ x: x + DX[bent], y: y + DY[bent], dir: bent, at, px, py });
        // Light also carries straight on, so `dir` is unchanged.
      }

      x += DX[dir];
      y += DY[dir];
    }

    if (!inside(p, x, y)) {
      // Left the grid: draw the last half square out to the edge.
      const ex = px + DX[dir] * 0.5;
      const ey = py + DY[dir] * 0.5;
      segments.push({ x1: px, y1: py, x2: ex, y2: ey, at });
      reach = Math.max(reach, at + 0.5);
    }
  }

  return { segments, lit, litAt, reach };
}

/**
 * How many lamps the light reaches, without building anything to draw. This is
 * the hot loop of the solver, so it avoids allocating. It follows exactly the
 * same rules as `trace`, and the tests check the two always agree.
 */
export function countLit(p: Puzzle, leans: Leans): number {
  const seen = new Uint8Array(p.w * p.h * 4);
  const counted = new Uint8Array(p.w * p.h);
  let lit = 0;
  // A stack of beams, each three numbers: x, y, direction.
  const stack: number[] = [p.source.x, p.source.y, p.source.dir];

  while (stack.length > 0) {
    let dir = stack.pop() as Dir;
    let y = stack.pop() as number;
    let x = stack.pop() as number;

    while (inside(p, x, y)) {
      const i = y * p.w + x;
      const key = i * 4 + dir;
      if (seen[key]) break;
      seen[key] = 1;

      const kind = p.kind[i];
      if (kind === 'wall') break;
      if (kind === 'lamp' && !counted[i]) {
        counted[i] = 1;
        lit++;
      } else if (kind === 'mirror') {
        dir = bounce(dir, leans[i]);
      } else if (kind === 'splitter') {
        const bent = bounce(dir, leans[i]);
        stack.push(x + DX[bent], y + DY[bent], bent);
      }
      x += DX[dir];
      y += DY[dir];
    }
  }
  return lit;
}

export function isSolved(p: Puzzle, leans: Leans): boolean {
  return countLit(p, leans) === lampCount(p);
}
