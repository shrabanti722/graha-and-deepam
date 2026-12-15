import { describe, expect, it } from 'vitest';
import { HumanPilot, humanRun } from './core/bot';
import { encodeTaps } from './core/codec';
import { parseCourse, seedOf } from './courses';
import { readIncoming } from './share';

const enc = (s: string): string => {
  let bin = '';
  for (const b of new TextEncoder().encode(s)) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

describe('courses', () => {
  it('accepts real days and free courses, and refuses nonsense', () => {
    expect(parseCourse('d:2026-12-15')?.kind).toBe('daily');
    expect(parseCourse('r:k3j9x')?.kind).toBe('free');
    for (const bad of ['', 'zzz', 'd:2026-13-01', 'd:2026-02-31', 'd:1999-01-01', 'r:', 'r:TOOLONGGG', 'r:ab-c', 'x:1']) {
      expect(parseCourse(bad), bad).toBeNull();
    }
  });

  it('gives the same seed for the same course', () => {
    expect(seedOf('d:2026-12-15')).toBe(seedOf('d:2026-12-15'));
    expect(seedOf('d:2026-12-15')).not.toBe(seedOf('d:2026-12-16'));
  });
});

describe('reading a link', () => {
  const id = 'd:2026-12-15';
  const seed = seedOf(id) as number;

  it('has nothing to say without a course', () => {
    expect(readIncoming('')).toBeNull();
    expect(readIncoming('?x=1')).toBeNull();
  });

  it('opens a plain course link', () => {
    expect(readIncoming('?c=d.2026-12-15')).toEqual({ id });
  });

  it('flags a course it cannot read', () => {
    expect(readIncoming('?c=nope')).toBe('invalid');
    expect(readIncoming('?c=d.2026-99-99')).toBe('invalid');
  });

  it('reads a ghost, and works out the score itself', () => {
    const run = humanRun(seed, new HumanPilot(0.7, 8, 0.2, 4), 600);
    const r = readIncoming(`?c=d.2026-12-15&g=${encodeTaps(run.taps)}&n=${enc('Maya')}`);
    expect(typeof r === 'object' && r?.rival?.name).toBe('Maya');
    expect(typeof r === 'object' && r?.rival?.score).toBe(run.score);
  });

  it('cannot be tricked into a higher score: there is no score in the link to edit', () => {
    const run = humanRun(seed, new HumanPilot(0.7, 8, 0.2, 4), 600);
    const r = readIncoming(`?c=d.2026-12-15&m=999999&g=${encodeTaps(run.taps)}&n=${enc('Cheat')}`);
    expect(typeof r === 'object' && r?.rival?.score).toBe(run.score);
  });

  it('quietly drops a damaged ghost but still opens the course', () => {
    for (const tail of ['&g=!!!&n=TWF5YQ', '&g=AAAA&n=TWF5YQ', '&g=BQ', '&n=TWF5YQ', '&g=BQ&n=!!', `&g=${'A'.repeat(3000)}&n=TWF5YQ`]) {
      expect(readIncoming(`?c=d.2026-12-15${tail}`), tail).toEqual({ id });
    }
  });

  it('ignores a ghost that never ends, since nobody played that', () => {
    // A single tap at tick 5: the ship then orbits... until the dark takes it, so it does end.
    const r = readIncoming(`?c=d.2026-12-15&g=${encodeTaps([5])}&n=${enc('Idle')}`);
    expect(typeof r === 'object' && r?.rival?.name).toBe('Idle');
  });
});
