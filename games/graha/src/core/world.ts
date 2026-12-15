import { hash2, mulberry32 } from './rng';

/** The world is W units wide and climbs upward forever (y gets more negative). The side edges reflect light. */
export const W = 420;

export const GRAHA_NAMES = ['Surya', 'Chandra', 'Mangala', 'Budha', 'Guru', 'Shukra', 'Shani', 'Rahu', 'Ketu'] as const;

export interface Planet {
  index: number;
  x: number;
  y: number;
  r: number;
  /** Radius inside which the ship is caught and starts to orbit. */
  catchR: number;
  /** The comfortable orbit radius. */
  orbitR: number;
  /** 0..8, picks the name and colour. */
  kind: number;
  ringed: boolean;
}

export interface Star {
  id: number;
  x: number;
  y: number;
}

/** Planet `index` of a course. Pure: the same seed and index always give the same planet. */
export function planetAt(seed: number, index: number, previous?: Planet): Planet {
  if (index === 0) {
    return { index: 0, x: W / 2, y: 0, r: 34, catchR: 34 + 74, orbitR: 34 + 32, kind: 1, ringed: false };
  }
  const prev = previous ?? planetAt(seed, index - 1);
  const rand = mulberry32(hash2(seed, index));
  const climb = Math.min(1, index / 60); // 0 at the start, 1 once the course is fully hard
  const gap = 165 + rand() * (70 + climb * 40) + climb * 25;
  const maxDx = 150 + climb * 45;
  let dx = (rand() * 2 - 1) * maxDx;
  // Do not let the course drift to one side forever.
  const x = Math.max(75, Math.min(W - 75, prev.x + dx));
  dx = x - prev.x;
  const r = 22 + rand() * (14 - climb * 5);
  const catchPad = 70 - climb * 22;
  return {
    index,
    x,
    y: prev.y - gap,
    r,
    catchR: r + catchPad,
    orbitR: r + 30,
    kind: Math.floor(rand() * GRAHA_NAMES.length),
    ringed: rand() < 0.22,
  };
}

/** Stars that belong to planet `p`: some on the way to the next planet, sometimes a ring around p. */
export function starsFor(seed: number, p: Planet, next: Planet): Star[] {
  const rand = mulberry32(hash2(seed ^ 0x5bd1e995, p.index));
  const out: Star[] = [];
  const lanes = 1 + Math.floor(rand() * 3);
  for (let k = 0; k < lanes; k++) {
    const t = 0.3 + (k + rand() * 0.6) * (0.4 / lanes);
    const off = (rand() * 2 - 1) * 34;
    const dx = next.x - p.x;
    const dy = next.y - p.y;
    const len = Math.hypot(dx, dy) || 1;
    out.push({ id: p.index * 8 + k, x: p.x + dx * t + (-dy / len) * off, y: p.y + dy * t + (dx / len) * off });
  }
  if (p.index > 0 && rand() < 0.32) {
    // A ring of four stars on the orbit: collected by lingering, which the darkness punishes.
    const phase = rand() * Math.PI * 2;
    for (let k = 0; k < 4; k++) {
      const a = phase + (k * Math.PI) / 2;
      out.push({ id: p.index * 8 + 4 + k, x: p.x + Math.cos(a) * p.orbitR, y: p.y + Math.sin(a) * p.orbitR });
    }
  }
  return out;
}
