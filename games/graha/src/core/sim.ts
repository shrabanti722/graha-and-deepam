import { planetAt, starsFor, W, type Planet, type Star } from './world';

export const DT = 1 / 60;
export const STAR_PICKUP = 24;
/** The darkness never trails the highest point you reached by more than this. */
const DARK_LEAD = 600;

export type Phase = 'orbit' | 'flight' | 'dead';
export type Cause = 'dark';

export type GameEvent =
  | { kind: 'release' }
  | { kind: 'capture'; planet: number; fresh: boolean; bullseye: boolean }
  | { kind: 'star'; id: number }
  | { kind: 'bounce' }
  | { kind: 'dead'; cause: Cause };

/** How fast the ship moves, which creeps up as the run goes on. */
export function shipSpeed(secs: number): number {
  return 215 + Math.min(95, secs * 1.1);
}

/** How fast the darkness climbs. */
export function darkSpeed(secs: number): number {
  return 22 + Math.min(190, secs * 1.05);
}

/**
 * The whole game, with no drawing and no clock of its own. It advances in
 * fixed steps and the only input is "tap this step", so a run can be replayed
 * exactly from its seed and the list of ticks on which the player tapped.
 */
export class Sim {
  readonly seed: number;
  tick = 0;
  phase: Phase = 'orbit';
  cause: Cause | null = null;

  x = 0;
  y = 0;
  vx = 0;
  vy = 0;

  orbit = 0; // index of the planet being orbited
  theta = Math.PI / 2;
  rho = 0;
  dir: 1 | -1 = 1;

  /** The dark starts well below, so a new player has time to read the screen. */
  darkY = 520;
  /** The highest point reached, as a (negative) y. */
  bestY = 0;
  stars = 0;
  captures = 0;
  topPlanet = 0;
  collected = new Set<number>();
  /** Ticks of every tap that did something. */
  taps: number[] = [];

  private planets: Planet[] = [];
  private starCache = new Map<number, Star[]>();
  /** The planet just left. It cannot catch you again until you have flown clear of its zone. */
  private coolPlanet = -1;
  private releasedAt = 0;

  constructor(seed: number) {
    this.seed = seed >>> 0;
    const p0 = this.planet(0);
    this.rho = p0.orbitR;
    this.place();
  }

  get secs(): number {
    return this.tick * DT;
  }

  get height(): number {
    return Math.max(0, Math.floor(-this.bestY / 10));
  }

  get score(): number {
    return this.height + this.stars * 8;
  }

  get speed(): number {
    return shipSpeed(this.secs);
  }

  planet(i: number): Planet {
    while (this.planets.length <= i) {
      const n = this.planets.length;
      this.planets.push(planetAt(this.seed, n, n > 0 ? this.planets[n - 1] : undefined));
    }
    return this.planets[i];
  }

  starsOf(i: number): Star[] {
    let s = this.starCache.get(i);
    if (!s) {
      s = starsFor(this.seed, this.planet(i), this.planet(i + 1));
      this.starCache.set(i, s);
    }
    return s;
  }

  /** Planets worth looking at around a height, lowest index first. */
  planetsNear(y: number, above: number, below: number): Planet[] {
    const out: Planet[] = [];
    let i = 0;
    // Planets climb steadily, so walk until we have passed the window.
    for (;;) {
      const p = this.planet(i);
      if (p.y < y - above) break;
      if (p.y <= y + below) out.push(p);
      i++;
    }
    return out;
  }

  /** Advance one step. Returns what happened. */
  step(tap: boolean): GameEvent[] {
    const events: GameEvent[] = [];
    if (this.phase === 'dead') return events;
    this.tick++;
    const speed = this.speed;

    if (this.phase === 'orbit') {
      const p = this.planet(this.orbit);
      if (tap) {
        this.taps.push(this.tick);
        this.vx = speed * this.dir * -Math.sin(this.theta);
        this.vy = speed * this.dir * Math.cos(this.theta);
        this.phase = 'flight';
        this.coolPlanet = this.orbit;
        this.releasedAt = this.tick;
        events.push({ kind: 'release' });
      } else {
        this.theta += (this.dir * speed * DT) / this.rho;
        this.rho += (p.orbitR - this.rho) * Math.min(1, 6 * DT);
        this.place();
      }
    } else {
      this.x += this.vx * DT;
      this.y += this.vy * DT;
      // The edges of the world are mirrors of light: you bounce, you are never lost.
      if (this.x < 0) {
        this.x = -this.x;
        this.vx = -this.vx;
        events.push({ kind: 'bounce' });
      } else if (this.x > W) {
        this.x = 2 * W - this.x;
        this.vx = -this.vx;
        events.push({ kind: 'bounce' });
      }
      this.pickUpStars(events);
      this.tryCapture(events);
    }

    if (this.y < this.bestY) this.bestY = this.y;

    // The dark climbs, but never falls too far behind the highest point.
    this.darkY = Math.min(this.darkY - darkSpeed(this.secs) * DT, this.bestY + DARK_LEAD);

    if (this.y > this.darkY) this.die('dark', events);
    return events;
  }

  private place(): void {
    const p = this.planet(this.orbit);
    this.x = p.x + Math.cos(this.theta) * this.rho;
    this.y = p.y + Math.sin(this.theta) * this.rho;
  }

  private die(cause: Cause, events: GameEvent[]): void {
    this.phase = 'dead';
    this.cause = cause;
    events.push({ kind: 'dead', cause });
  }

  private pickUpStars(events: GameEvent[]): void {
    // Stars belong to planets; check the few around the ship.
    for (const p of this.planetsNear(this.y, 260, 260)) {
      for (const s of this.starsOf(p.index)) {
        if (this.collected.has(s.id)) continue;
        if (Math.hypot(s.x - this.x, s.y - this.y) <= STAR_PICKUP) {
          this.collected.add(s.id);
          this.stars++;
          events.push({ kind: 'star', id: s.id });
        }
      }
    }
  }

  private tryCapture(events: GameEvent[]): void {
    let best: Planet | null = null;
    let bestD = Infinity;
    for (const p of this.planetsNear(this.y, 200, 200)) {
      const d = Math.hypot(p.x - this.x, p.y - this.y);
      if (p.index === this.coolPlanet) {
        if (d > p.catchR) this.coolPlanet = -1; // clear of it now; it may catch you on a later pass
        continue;
      }
      if (d <= p.catchR && d < bestD) {
        best = p;
        bestD = d;
      }
    }
    if (!best) return;

    const rx = this.x - best.x;
    const ry = this.y - best.y;
    this.dir = rx * this.vy - ry * this.vx >= 0 ? 1 : -1;
    this.theta = Math.atan2(ry, rx);
    this.rho = Math.max(best.r + 16, bestD);
    this.orbit = best.index;
    this.phase = 'orbit';
    this.captures++;
    const fresh = best.index > this.topPlanet;
    if (fresh) this.topPlanet = best.index;
    events.push({
      kind: 'capture',
      planet: best.index,
      fresh,
      bullseye: bestD <= best.orbitR + 18 && this.tick - this.releasedAt > 12,
    });
  }
}

/** Replays a run from its taps. Used for ghosts and for checking scores. */
export function replay(seed: number, taps: readonly number[], maxTicks = 60 * 60 * 10): Sim {
  const sim = new Sim(seed);
  let k = 0;
  while (sim.phase !== 'dead' && sim.tick < maxTicks) {
    const tap = k < taps.length && taps[k] === sim.tick + 1;
    if (tap) k++;
    sim.step(tap);
    if (k >= taps.length && sim.phase === 'orbit' && sim.tick > (taps[taps.length - 1] ?? 0) + 60 * 120) break;
  }
  return sim;
}
