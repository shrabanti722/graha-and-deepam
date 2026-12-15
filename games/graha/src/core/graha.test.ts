import { describe, expect, it } from 'vitest';
import { botRun, HumanPilot, humanRun } from './bot';
import { DT, replay, Sim } from './sim';
import { planetAt, starsFor, W } from './world';

describe('world', () => {
  it('is the same for the same seed and different for another', () => {
    expect(planetAt(7, 5)).toEqual(planetAt(7, 5));
    expect(planetAt(7, 5)).not.toEqual(planetAt(8, 5));
  });

  it('climbs, stays inside the walls, and never makes unreachable jumps', () => {
    for (let seed = 1; seed <= 20; seed++) {
      let prev = planetAt(seed, 0);
      for (let i = 1; i < 120; i++) {
        const p = planetAt(seed, i, prev);
        expect(p.y).toBeLessThan(prev.y);
        expect(p.x).toBeGreaterThanOrEqual(75);
        expect(p.x).toBeLessThanOrEqual(W - 75);
        expect(Math.hypot(p.x - prev.x, p.y - prev.y)).toBeLessThan(380);
        expect(p.catchR).toBeGreaterThan(p.r + 40);
        prev = p;
      }
    }
  });

  it('gives each star a unique id', () => {
    const ids = new Set<number>();
    let prev = planetAt(3, 0);
    for (let i = 0; i < 80; i++) {
      const next = planetAt(3, i + 1, prev);
      for (const s of starsFor(3, prev, next)) {
        expect(ids.has(s.id)).toBe(false);
        ids.add(s.id);
      }
      prev = next;
    }
  });
});

describe('sim', () => {
  it('orbits until you tap, then flies straight along the tangent', () => {
    const s = new Sim(1);
    for (let k = 0; k < 30; k++) s.step(false);
    expect(s.phase).toBe('orbit');
    s.step(true);
    expect(s.phase).toBe('flight');
    expect(Math.hypot(s.vx, s.vy)).toBeCloseTo(s.speed, 3);
    const { vx, vy } = s;
    for (let k = 0; k < 5; k++) s.step(false);
    // Straight: velocity does not change in flight.
    expect(s.vx).toBe(vx);
    expect(s.vy).toBe(vy);
  });

  it('keeps a steady orbit radius and speed', () => {
    const s = new Sim(1);
    for (let k = 0; k < 300; k++) s.step(false);
    const p = s.planet(0);
    expect(Math.hypot(s.x - p.x, s.y - p.y)).toBeCloseTo(p.orbitR, 1);
  });

  it('dies if you never let go, because the dark catches you', () => {
    const s = new Sim(1);
    let guard = 0;
    while (s.phase !== 'dead' && guard++ < 60 * 120) s.step(false);
    expect(s.phase).toBe('dead');
    expect(s.cause).toBe('dark');
  });

  it('bounces off the side edges instead of leaving the world', () => {
    const s = new Sim(1);
    let guard = 0;
    // Let go when heading sideways so the ship runs into a wall.
    while (s.phase === 'orbit' && guard++ < 600) s.step(Math.abs(Math.cos(s.theta)) < 0.05 && s.tick > 5);
    let bounced = false;
    for (let k = 0; k < 400 && s.phase === 'flight'; k++) {
      const ev = s.step(false);
      if (ev.some((e) => e.kind === 'bounce')) bounced = true;
      expect(s.x).toBeGreaterThanOrEqual(0);
      expect(s.x).toBeLessThanOrEqual(W);
    }
    expect(bounced).toBe(true);
  });

  it('can be replayed exactly from its taps', () => {
    const live = botRun(42, 0.4, 40);
    const again = replay(42, live.taps, live.tick);
    expect(again.tick).toBe(live.tick);
    expect(again.score).toBe(live.score);
    expect(again.stars).toBe(live.stars);
    expect(again.phase).toBe(live.phase);
    expect(again.x).toBe(live.x);
  });

  it('counts a star once', () => {
    const live = botRun(5, 0.4, 60);
    expect(live.collected.size).toBe(live.stars);
  });

  it('the darkness never lags the highest point by more than its lead', () => {
    const s = botRun(9, 0.35, 90);
    expect(s.darkY).toBeLessThanOrEqual(s.bestY + 600 + 1e-6);
  });

  it('uses a fixed step', () => {
    expect(DT).toBeCloseTo(1 / 60, 10);
  });
});

describe('the course can be beaten, and skill matters', () => {
  const seeds = Array.from({ length: 24 }, (_, i) => (i + 1) * 977);
  const median = (xs: number[]): number => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

  it('a perfect autopilot climbs far on every course', () => {
    for (const seed of seeds.slice(0, 12)) {
      const s = botRun(seed, 0.4, 120);
      expect(s.topPlanet, `seed ${seed}`).toBeGreaterThanOrEqual(80);
      expect(s.phase).not.toBe('dead'); // still going after two minutes
    }
  });

  it('a sloppy human-like pilot is caught by the dark within a few minutes', () => {
    const lasted = seeds.map((seed, i) => humanRun(seed, new HumanPilot(0.6, 14, 0.4, i + 1), 600));
    for (const s of lasted) expect(s.cause).toBe('dark');
    const m = median(lasted.map((s) => s.secs));
    expect(m).toBeGreaterThan(40);
    expect(m).toBeLessThan(180);
  });

  it('a more precise pilot lasts clearly longer than a sloppy one', () => {
    const precise = median(seeds.map((seed, i) => humanRun(seed, new HumanPilot(0.8, 4, 0.1, i + 1), 600).secs));
    const sloppy = median(seeds.map((seed, i) => humanRun(seed, new HumanPilot(0.6, 14, 0.4, i + 1), 600).secs));
    expect(precise).toBeGreaterThan(sloppy * 1.4);
  });

  it('never falls off the world: every run ends in darkness, never anything else', () => {
    for (const seed of seeds.slice(0, 8)) {
      const s = humanRun(seed, new HumanPilot(0.5, 20, 0.5, seed), 900);
      expect(s.cause).toBe('dark');
      expect(Number.isFinite(s.x) && Number.isFinite(s.y)).toBe(true);
    }
  });
});
