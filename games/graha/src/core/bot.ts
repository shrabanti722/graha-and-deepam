import { mulberry32 } from './rng';
import { Sim } from './sim';

/**
 * A simple autopilot: while orbiting, release when the straight line ahead
 * passes close to the middle of the next planet's catch zone. Used by tests to
 * prove the course can be beaten, to tune the difficulty, and for a demo.
 *
 * `care` is how close to the middle it insists on (0 = dead centre, 1 = the
 * very edge of the catch zone).
 */
export function botWantsTap(sim: Sim, care = 0.4): boolean {
  if (sim.phase !== 'orbit') return false;
  const target = sim.planet(sim.orbit + 1);
  const speed = sim.speed;
  const vx = speed * sim.dir * -Math.sin(sim.theta);
  const vy = speed * sim.dir * Math.cos(sim.theta);
  const px = target.x - sim.x;
  const py = target.y - sim.y;
  const along = (px * vx + py * vy) / (speed * speed); // seconds until closest approach
  if (along <= 0) return false;
  const missX = px - vx * along;
  const missY = py - vy * along;
  return Math.hypot(missX, missY) <= target.catchR * care;
}

/** A pilot with human flaws: it reacts late, and sometimes lets a good moment go by. */
export class HumanPilot {
  private rand: () => number;
  private pending: number | null = null;
  private wasWanting = false;

  constructor(
    private care = 0.8,
    /** Reaction delay, in ticks, drawn uniformly from 0..jitter. */
    private jitter = 6,
    /** Chance of letting a good window pass. */
    private skip = 0.15,
    seed = 1,
  ) {
    this.rand = mulberry32(seed);
  }

  tap(sim: Sim): boolean {
    if (sim.phase !== 'orbit') {
      this.pending = null;
      this.wasWanting = false;
      return false;
    }
    if (this.pending !== null) {
      this.pending--;
      if (this.pending <= 0) {
        this.pending = null;
        return true;
      }
      return false;
    }
    const wants = botWantsTap(sim, this.care);
    if (wants && !this.wasWanting && this.rand() >= this.skip) {
      this.pending = Math.floor(this.rand() * (this.jitter + 1));
      if (this.pending <= 0) {
        this.pending = null;
        this.wasWanting = wants;
        return true;
      }
    }
    this.wasWanting = wants;
    return false;
  }
}

/** Plays a whole run with the exact autopilot. Returns the finished sim. */
export function botRun(seed: number, care = 0.4, maxSecs = 600): Sim {
  const sim = new Sim(seed);
  while (sim.phase !== 'dead' && sim.secs < maxSecs) sim.step(botWantsTap(sim, care));
  return sim;
}

/** Plays a whole run with a human-like pilot. */
export function humanRun(seed: number, pilot: HumanPilot, maxSecs = 600): Sim {
  const sim = new Sim(seed);
  while (sim.phase !== 'dead' && sim.secs < maxSecs) sim.step(pilot.tap(sim));
  return sim;
}
