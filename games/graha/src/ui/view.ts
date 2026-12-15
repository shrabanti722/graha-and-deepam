import { sound } from '../audio';
import { hash2 } from '../core/rng';
import { DT, Sim, type GameEvent } from '../core/sim';
import { GRAHA_NAMES, W, type Planet } from '../core/world';

/** Core colour, edge colour, glow (as "r,g,b"). One per graha, in the order of GRAHA_NAMES. */
const PALETTE: [string, string, string][] = [
  ['#ffd27a', '#e8731e', '255,170,60'], // Surya
  ['#f2f6ff', '#8fa3d6', '190,210,255'], // Chandra
  ['#ff9a7a', '#a82a1c', '255,110,90'], // Mangala
  ['#a6f0b0', '#2f8a5a', '110,230,150'], // Budha
  ['#ffe58a', '#d29a1f', '255,220,100'], // Guru
  ['#ffe6f3', '#d77bb0', '255,170,220'], // Shukra
  ['#a8b4ff', '#3a3f9a', '130,140,255'], // Shani
  ['#c4acff', '#432a7a', '170,120,255'], // Rahu
  ['#ecb58a', '#6e3a22', '230,150,100'], // Ketu
];

const VIEW_H = 760; // how many world units are visible top to bottom
const SHIP_AT = 0.66; // where the ship sits on screen, from the top
const TRAIL = 46;

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  rgb: string;
}
interface Ripple {
  x: number;
  y: number;
  born: number;
  rgb: string;
  size: number;
}
interface Floater {
  x: number;
  y: number;
  born: number;
  text: string;
  rgb: string;
  big: boolean;
}

export interface ViewOptions {
  /** A recorded run to race as a ghost. */
  ghost?: { taps: number[]; name: string };
  /** Plays the game for you (the home screen demo). */
  pilot?: (sim: Sim) => boolean;
  /** Draw no effects sounds. */
  silent?: boolean;
  onEvent?: (e: GameEvent, sim: Sim) => void;
  onFrame?: (sim: Sim) => void;
  /** Called once, a moment after the ship is lost. */
  onDead?: (sim: Sim) => void;
  /** Whether to show the aiming guide. */
  guide?: boolean;
  /** Darken the whole scene by this much (0..1), so text can sit on top of it. */
  dim?: number;
}

export class GameView {
  sim: Sim;
  private ghost: Sim | null = null;
  private ghostTaps: number[] = [];
  private ghostIdx = 0;
  private ghostName = '';

  private canvas: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  private opts: ViewOptions;
  private dpr = 1;
  private cssW = 0;
  private cssH = 0;
  private scale = 1;
  private camY = 0;
  private acc = 0;
  private last = 0;
  private raf = 0;
  private pendingTap = false;
  private trail: { x: number; y: number }[] = [];
  private ghostTrail: { x: number; y: number }[] = [];
  private particles: Particle[] = [];
  private ripples: Ripple[] = [];
  private floaters: Floater[] = [];
  private chain = 0;
  private deadFor = 0;
  private deadFired = false;
  private wallFlash = [0, 0];
  private shake = 0;
  private reduceMotion: boolean;
  private cleanups: (() => void)[] = [];

  constructor(canvas: HTMLCanvasElement, seed: number, opts: ViewOptions = {}) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d') as CanvasRenderingContext2D;
    this.opts = opts;
    this.sim = new Sim(seed);
    this.reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.setGhost(opts.ghost);

    const onResize = (): void => this.resize();
    window.addEventListener('resize', onResize);
    this.cleanups.push(() => window.removeEventListener('resize', onResize));

    if (!opts.pilot) {
      const down = (e: PointerEvent): void => {
        if ((e.target as HTMLElement).closest('button, a, input, .sheet')) return;
        e.preventDefault();
        this.tap();
      };
      const key = (e: KeyboardEvent): void => {
        if (e.code === 'Space' || e.code === 'Enter') {
          if ((e.target as HTMLElement).closest('button, input')) return;
          e.preventDefault();
          if (!e.repeat) this.tap();
        }
      };
      window.addEventListener('pointerdown', down);
      window.addEventListener('keydown', key);
      this.cleanups.push(
        () => window.removeEventListener('pointerdown', down),
        () => window.removeEventListener('keydown', key),
      );
    }
    const onVisible = (): void => {
      this.last = 0; // do not simulate the time spent hidden
    };
    document.addEventListener('visibilitychange', onVisible);
    this.cleanups.push(() => document.removeEventListener('visibilitychange', onVisible));

    this.resize();
    this.raf = requestAnimationFrame((t) => this.frame(t));
  }

  tap(): void {
    this.pendingTap = true;
  }

  /** Start over on a course (used by the home demo). */
  restart(seed: number): void {
    this.sim = new Sim(seed);
    this.camY = 0;
    this.trail = [];
    this.particles = [];
    this.ripples = [];
    this.floaters = [];
    this.chain = 0;
    this.deadFor = 0;
    this.deadFired = false;
    this.setGhost(this.opts.ghost);
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    for (const c of this.cleanups) c();
  }

  private setGhost(ghost: ViewOptions['ghost']): void {
    if (ghost && ghost.taps.length > 0) {
      this.ghost = new Sim(this.sim.seed);
      this.ghostTaps = ghost.taps;
      this.ghostIdx = 0;
      this.ghostName = ghost.name;
      this.ghostTrail = [];
    } else {
      this.ghost = null;
    }
  }

  private resize(): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.cssW = window.innerWidth;
    this.cssH = window.innerHeight;
    this.canvas.width = Math.round(this.cssW * this.dpr);
    this.canvas.height = Math.round(this.cssH * this.dpr);
    this.canvas.style.width = `${this.cssW}px`;
    this.canvas.style.height = `${this.cssH}px`;
    this.scale = Math.min(this.cssH / VIEW_H, this.cssW / (W + 36));
  }

  // ---- coordinates -----------------------------------------------------------

  private sx(x: number): number {
    return this.cssW / 2 + (x - W / 2) * this.scale;
  }
  private sy(y: number): number {
    return this.cssH * SHIP_AT + (y - this.camY) * this.scale;
  }

  // ---- loop ------------------------------------------------------------------

  private frame(now: number): void {
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0;
    this.last = now;
    this.acc += dt;
    while (this.acc >= DT) {
      this.advance();
      this.acc -= DT;
    }
    this.updateEffects(dt);
    this.draw(now);
    this.opts.onFrame?.(this.sim);
    this.raf = requestAnimationFrame((t) => this.frame(t));
  }

  private advance(): void {
    const sim = this.sim;
    if (sim.phase === 'dead') {
      this.deadFor += DT;
      if (!this.deadFired && this.deadFor > 1.0) {
        this.deadFired = true;
        this.opts.onDead?.(sim);
      }
      return;
    }
    const tap = this.opts.pilot ? this.opts.pilot(sim) : this.pendingTap;
    this.pendingTap = false;
    const events = sim.step(tap);
    for (const e of events) this.handle(e);

    this.trail.push({ x: sim.x, y: sim.y });
    if (this.trail.length > TRAIL) this.trail.shift();

    const ghost = this.ghost;
    if (ghost && ghost.phase !== 'dead') {
      const gtap = this.ghostIdx < this.ghostTaps.length && this.ghostTaps[this.ghostIdx] === ghost.tick + 1;
      if (gtap) this.ghostIdx++;
      ghost.step(gtap);
      this.ghostTrail.push({ x: ghost.x, y: ghost.y });
      if (this.ghostTrail.length > TRAIL) this.ghostTrail.shift();
    }
  }

  private handle(e: GameEvent): void {
    const sim = this.sim;
    const silent = this.opts.silent;
    this.opts.onEvent?.(e, sim);
    switch (e.kind) {
      case 'release':
        if (!silent) sound.whoosh();
        this.burst(sim.x, sim.y, 8, '255,235,170', 40);
        break;
      case 'capture': {
        const p = sim.planet(e.planet);
        const rgb = PALETTE[p.kind][2];
        this.chain = e.fresh ? this.chain + 1 : 0;
        if (!silent) sound.capture(this.chain);
        this.ripples.push({ x: p.x, y: p.y, born: performance.now(), rgb, size: p.catchR });
        if (e.fresh) {
          this.floaters.push({ x: p.x, y: p.y - p.catchR - 6, born: performance.now(), text: GRAHA_NAMES[p.kind], rgb, big: false });
        }
        if (e.bullseye) {
          this.floaters.push({ x: p.x, y: p.y + p.catchR + 14, born: performance.now(), text: 'Bullseye', rgb: '255,226,150', big: true });
          this.burst(p.x, p.y, 16, rgb, 90);
        }
        break;
      }
      case 'star':
        if (!silent) sound.star();
        this.burst(sim.x, sim.y, 14, '255,226,150', 90);
        break;
      case 'bounce':
        if (!silent) sound.bounce();
        this.wallFlash[sim.x < W / 2 ? 0 : 1] = 1;
        break;
      case 'dead':
        if (!silent) sound.dark();
        this.shake = 1;
        break;
    }
  }

  private burst(x: number, y: number, n: number, rgb: string, speed: number): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.3 + Math.random());
      const life = 0.5 + Math.random() * 0.7;
      this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, size: 1 + Math.random() * 2.2, rgb });
    }
  }

  private updateEffects(dt: number): void {
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.97;
      p.vy *= 0.97;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    const now = performance.now();
    this.ripples = this.ripples.filter((r) => now - r.born < 900);
    this.floaters = this.floaters.filter((f) => now - f.born < 1300);
    this.wallFlash[0] *= 0.92;
    this.wallFlash[1] *= 0.92;
    this.shake *= 0.9;

    // The camera climbs after the ship and never drops back.
    const target = this.sim.y;
    if (target < this.camY) this.camY += (target - this.camY) * (1 - Math.exp(-dt * 5));
    // ...but if the ship falls, follow it down so it never leaves the screen.
    const lowest = this.camY + ((0.86 - SHIP_AT) * this.cssH) / this.scale;
    if (this.sim.phase !== 'dead' && target > lowest) this.camY += (target - lowest) * (1 - Math.exp(-dt * 8));
  }

  // ---- drawing ---------------------------------------------------------------

  private draw(now: number): void {
    const g = this.g;
    const t = now / 1000;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (this.shake > 0.02 && !this.reduceMotion) {
      g.translate((Math.random() - 0.5) * 10 * this.shake, (Math.random() - 0.5) * 10 * this.shake);
    }
    this.drawSky();
    this.drawStarfield(t);
    this.drawWalls();

    const sim = this.sim;
    // Planets in view, plus a margin
    const topY = this.camY - (this.cssH * SHIP_AT) / this.scale - 120;
    const botY = this.camY + (this.cssH * (1 - SHIP_AT)) / this.scale + 120;
    const near = sim.planetsNear((topY + botY) / 2, (botY - topY) / 2, (botY - topY) / 2);
    const aimed = this.guideTarget(near);
    for (const p of near) this.drawPlanet(p, t, p.index === aimed);
    for (const p of near) this.drawStars(p.index, t);

    if (this.opts.guide !== false && sim.phase === 'orbit') this.drawGuide(t);

    this.drawRipples();
    this.drawGhost(t);
    this.drawShip(sim.x, sim.y, this.trail, '255, 226, 150', 1, sim.phase !== 'dead');
    this.drawParticles();
    this.drawFloaters();
    this.drawDark(t);
    this.drawDanger();
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (this.opts.dim) {
      g.fillStyle = `rgba(5, 3, 15, ${this.opts.dim})`;
      g.fillRect(0, 0, this.cssW, this.cssH);
    }
  }

  private drawSky(): void {
    const g = this.g;
    const h = Math.min(1, -this.camY / 9000); // the sky shifts as you climb
    const hue = 252 - h * 70;
    const sky = g.createLinearGradient(0, 0, 0, this.cssH);
    sky.addColorStop(0, `hsl(${hue + 8}, 60%, ${7 + h * 3}%)`);
    sky.addColorStop(0.55, `hsl(${hue}, 55%, ${14 + h * 4}%)`);
    sky.addColorStop(1, `hsl(${hue - 25}, 55%, ${22 + h * 4}%)`);
    g.fillStyle = sky;
    g.fillRect(-20, -20, this.cssW + 40, this.cssH + 40);
  }

  private drawStarfield(t: number): void {
    const g = this.g;
    const layers = [
      { par: 0.12, size: 0.9, tile: 190, alpha: 0.5 },
      { par: 0.28, size: 1.3, tile: 240, alpha: 0.7 },
      { par: 0.5, size: 1.8, tile: 320, alpha: 0.9 },
    ];
    g.fillStyle = '#fff4dc';
    layers.forEach((layer, li) => {
      const camShift = this.camY * layer.par;
      const rows0 = Math.floor((camShift - (this.cssH * SHIP_AT) / this.scale) / layer.tile) - 1;
      const rows1 = Math.floor((camShift + (this.cssH * (1 - SHIP_AT)) / this.scale) / layer.tile) + 1;
      for (let row = rows0; row <= rows1; row++) {
        for (let k = 0; k < 3; k++) {
          const h = hash2(li * 7919 + k, row);
          const x = ((h & 0xffff) / 0xffff) * (W + 200) - 100;
          const y = row * layer.tile + (((h >>> 16) & 0xffff) / 0xffff) * layer.tile;
          const tw = 0.6 + 0.4 * Math.sin(t * (0.8 + (h & 7) * 0.3) + k);
          g.globalAlpha = layer.alpha * tw;
          const px = this.sx(x);
          const py = this.cssH * SHIP_AT + (y - camShift) * this.scale;
          g.beginPath();
          g.arc(px, py, layer.size * Math.max(0.8, this.scale * 0.8), 0, Math.PI * 2);
          g.fill();
        }
      }
    });
    g.globalAlpha = 1;
  }

  private drawWalls(): void {
    const g = this.g;
    const left = this.sx(0);
    const right = this.sx(W);
    g.fillStyle = 'rgba(2, 1, 10, 0.55)';
    g.fillRect(0, 0, Math.max(0, left), this.cssH);
    g.fillRect(right, 0, Math.max(0, this.cssW - right), this.cssH);
    for (const [i, x, dir] of [
      [0, left, -1],
      [1, right, 1],
    ] as const) {
      const flash = this.wallFlash[i];
      const grad = g.createLinearGradient(x, 0, x - dir * 46, 0);
      grad.addColorStop(0, `rgba(160, 220, 255, ${0.22 + flash * 0.5})`);
      grad.addColorStop(1, 'rgba(160, 220, 255, 0)');
      g.fillStyle = grad;
      g.fillRect(Math.min(x, x - dir * 46), 0, 46, this.cssH);
      g.strokeStyle = `rgba(190, 235, 255, ${0.5 + flash * 0.5})`;
      g.lineWidth = 1.5 + flash * 2;
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, this.cssH);
      g.stroke();
    }
  }

  /** The planet the aiming line currently threads, if any. */
  private guideTarget(near: Planet[]): number {
    const sim = this.sim;
    if (this.opts.guide === false || sim.phase !== 'orbit') return -1;
    const sp = sim.speed;
    const vx = sim.dir * -Math.sin(sim.theta);
    const vy = sim.dir * Math.cos(sim.theta);
    let best = -1;
    let bestAlong = Infinity;
    for (const p of near) {
      if (p.index === sim.orbit) continue;
      const px = p.x - sim.x;
      const py = p.y - sim.y;
      const along = px * vx + py * vy;
      if (along <= 0 || along > sp * 2.2) continue;
      const miss = Math.hypot(px - vx * along, py - vy * along);
      if (miss <= p.catchR * 0.92 && along < bestAlong) {
        best = p.index;
        bestAlong = along;
      }
    }
    return best;
  }

  private drawPlanet(p: Planet, t: number, aimed: boolean): void {
    const g = this.g;
    const [core, edge, rgb] = PALETTE[p.kind];
    const cx = this.sx(p.x);
    const cy = this.sy(p.y);
    const r = p.r * this.scale;
    const sim = this.sim;

    // Catch zone: a faint dashed ring, bright when the aiming line threads it.
    g.save();
    g.setLineDash([5 * this.scale + 2, 7 * this.scale + 3]);
    g.lineDashOffset = -t * 8;
    g.strokeStyle = aimed ? `rgba(255, 240, 180, ${0.55 + 0.35 * Math.sin(t * 9)})` : `rgba(${rgb}, 0.16)`;
    g.lineWidth = aimed ? 2.5 : 1.2;
    g.beginPath();
    g.arc(cx, cy, p.catchR * this.scale, 0, Math.PI * 2);
    g.stroke();
    g.restore();

    // Aura
    const aura = g.createRadialGradient(cx, cy, r * 0.8, cx, cy, r * 2.5);
    aura.addColorStop(0, `rgba(${rgb}, 0.32)`);
    aura.addColorStop(1, `rgba(${rgb}, 0)`);
    g.fillStyle = aura;
    g.beginPath();
    g.arc(cx, cy, r * 2.5, 0, Math.PI * 2);
    g.fill();

    // Back half of a ring
    if (p.ringed) this.drawRing(cx, cy, r, rgb, false);

    // Body
    const body = g.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
    body.addColorStop(0, core);
    body.addColorStop(1, edge);
    g.fillStyle = body;
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fill();
    // Soft bands for texture
    g.save();
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.clip();
    g.strokeStyle = 'rgba(0, 0, 0, 0.12)';
    g.lineWidth = r * 0.14;
    for (let k = -1; k <= 1; k++) {
      g.beginPath();
      g.ellipse(cx, cy + k * r * 0.42, r * 1.1, r * 0.22, -0.25, 0, Math.PI * 2);
      g.stroke();
    }
    // Night side
    const shade = g.createRadialGradient(cx + r * 0.5, cy + r * 0.5, r * 0.2, cx + r * 0.5, cy + r * 0.5, r * 1.6);
    shade.addColorStop(0, 'rgba(0, 0, 0, 0)');
    shade.addColorStop(1, 'rgba(5, 2, 20, 0.55)');
    g.fillStyle = shade;
    g.fillRect(cx - r, cy - r, r * 2, r * 2);
    g.restore();

    if (p.ringed) this.drawRing(cx, cy, r, rgb, true);

    // The orbit lane of the planet you are on
    if (sim.phase === 'orbit' && sim.orbit === p.index) {
      g.strokeStyle = `rgba(${rgb}, 0.45)`;
      g.lineWidth = 1.3;
      g.beginPath();
      g.arc(cx, cy, sim.rho * this.scale, 0, Math.PI * 2);
      g.stroke();
    }
  }

  private drawRing(cx: number, cy: number, r: number, rgb: string, front: boolean): void {
    const g = this.g;
    g.save();
    g.translate(cx, cy);
    g.rotate(-0.35);
    g.strokeStyle = `rgba(${rgb}, 0.7)`;
    g.lineWidth = Math.max(1.5, r * 0.12);
    g.beginPath();
    if (front) g.ellipse(0, 0, r * 1.75, r * 0.5, 0, 0, Math.PI);
    else g.ellipse(0, 0, r * 1.75, r * 0.5, 0, Math.PI, Math.PI * 2);
    g.stroke();
    g.restore();
  }

  private drawStars(index: number, t: number): void {
    const g = this.g;
    const sim = this.sim;
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const s of sim.starsOf(index)) {
      if (sim.collected.has(s.id)) continue;
      const x = this.sx(s.x);
      const y = this.sy(s.y);
      const pulse = 0.85 + 0.15 * Math.sin(t * 4 + s.id);
      const r = 9 * this.scale * pulse + 2;
      const glow = g.createRadialGradient(x, y, 0, x, y, r * 2.4);
      glow.addColorStop(0, 'rgba(255, 226, 150, 0.55)');
      glow.addColorStop(1, 'rgba(255, 226, 150, 0)');
      g.fillStyle = glow;
      g.beginPath();
      g.arc(x, y, r * 2.4, 0, Math.PI * 2);
      g.fill();
      // A four-point sparkle
      g.fillStyle = '#fff3c4';
      g.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4 + t * 0.6;
        const rad = k % 2 === 0 ? r : r * 0.3;
        g.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
      }
      g.closePath();
      g.fill();
    }
    g.restore();
  }

  /** The dashed line showing where the ship goes if you let go now, bouncing off the walls. */
  private drawGuide(t: number): void {
    const g = this.g;
    const sim = this.sim;
    let x = sim.x;
    let y = sim.y;
    let vx = sim.dir * -Math.sin(sim.theta);
    let vy = sim.dir * Math.cos(sim.theta);
    const total = 330;
    const step = 6;
    g.save();
    g.lineCap = 'round';
    g.setLineDash([2, 8 * this.scale + 4]);
    g.lineDashOffset = -t * 30;
    g.lineWidth = 2.4;
    for (let d = 0; d < total; d += step) {
      const nx = x + vx * step;
      const ny = y + vy * step;
      g.strokeStyle = `rgba(255, 240, 190, ${0.65 * (1 - d / total)})`;
      g.beginPath();
      g.moveTo(this.sx(x), this.sy(y));
      g.lineTo(this.sx(nx), this.sy(ny));
      g.stroke();
      x = nx;
      y = ny;
      if (x < 0) {
        x = -x;
        vx = -vx;
      } else if (x > W) {
        x = 2 * W - x;
        vx = -vx;
      }
    }
    g.restore();
  }

  private drawShip(x: number, y: number, trail: { x: number; y: number }[], rgb: string, alpha: number, alive: boolean): void {
    const g = this.g;
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    for (let i = 1; i < trail.length; i++) {
      const f = i / trail.length;
      g.strokeStyle = `rgba(${rgb}, ${f * 0.55 * alpha})`;
      g.lineWidth = Math.max(1, f * 7 * this.scale);
      g.beginPath();
      g.moveTo(this.sx(trail[i - 1].x), this.sy(trail[i - 1].y));
      g.lineTo(this.sx(trail[i].x), this.sy(trail[i].y));
      g.stroke();
    }
    if (alive) {
      const px = this.sx(x);
      const py = this.sy(y);
      const r = 5 * this.scale + 2;
      const halo = g.createRadialGradient(px, py, 0, px, py, r * 5);
      halo.addColorStop(0, `rgba(${rgb}, ${0.7 * alpha})`);
      halo.addColorStop(1, `rgba(${rgb}, 0)`);
      g.fillStyle = halo;
      g.beginPath();
      g.arc(px, py, r * 5, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = `rgba(255, 255, 255, ${alpha})`;
      g.beginPath();
      g.arc(px, py, r, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }

  private drawGhost(t: number): void {
    const ghost = this.ghost;
    if (!ghost) return;
    const alive = ghost.phase !== 'dead';
    // A ghost that has been lost simply fades away with its trail.
    if (!alive) {
      if (this.ghostTrail.length > 0) this.ghostTrail.shift();
      if (this.ghostTrail.length === 0) return;
    }
    this.drawShip(ghost.x, ghost.y, this.ghostTrail, '127, 227, 255', 0.55, alive);
    if (alive) {
      const g = this.g;
      g.font = `700 ${Math.round(11 + 2 * this.scale)}px system-ui, sans-serif`;
      g.textAlign = 'center';
      g.fillStyle = `rgba(160, 235, 255, ${0.75 + 0.2 * Math.sin(t * 3)})`;
      g.fillText(this.ghostName, this.sx(ghost.x), this.sy(ghost.y) - 18 * this.scale - 6);
    }
  }

  private drawRipples(): void {
    const g = this.g;
    const now = performance.now();
    for (const r of this.ripples) {
      const age = (now - r.born) / 900;
      g.strokeStyle = `rgba(${r.rgb}, ${(1 - age) * (1 - age) * 0.8})`;
      g.lineWidth = 3 * (1 - age) + 0.5;
      g.beginPath();
      g.arc(this.sx(r.x), this.sy(r.y), r.size * this.scale * (0.5 + age * 0.9), 0, Math.PI * 2);
      g.stroke();
    }
  }

  private drawParticles(): void {
    const g = this.g;
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const p of this.particles) {
      const a = Math.max(0, p.life / p.max);
      g.fillStyle = `rgba(${p.rgb}, ${a})`;
      g.beginPath();
      g.arc(this.sx(p.x), this.sy(p.y), p.size * (0.5 + a) * Math.max(1, this.scale), 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }

  private drawFloaters(): void {
    const g = this.g;
    const now = performance.now();
    g.textAlign = 'center';
    for (const f of this.floaters) {
      const age = (now - f.born) / 1300;
      const size = f.big ? 22 : 14;
      g.font = `${f.big ? 800 : 700} ${Math.round(size * Math.max(0.85, this.scale))}px Georgia, serif`;
      g.fillStyle = `rgba(${f.rgb}, ${Math.min(1, (1 - age) * 1.6)})`;
      g.shadowColor = `rgba(${f.rgb}, 0.8)`;
      g.shadowBlur = 12;
      g.fillText(f.text, this.sx(f.x), this.sy(f.y) - age * 34);
      g.shadowBlur = 0;
    }
  }

  private drawDark(t: number): void {
    const g = this.g;
    const sim = this.sim;
    // The darkness keeps climbing visually after you are lost, swallowing the screen.
    const extra = sim.phase === 'dead' ? Math.min(1, this.deadFor / 1.4) * ((this.cssH * 0.62) / this.scale) : 0;
    const y = this.sy(sim.darkY - extra);
    if (y > this.cssH + 60) return;
    const bottom = this.cssH + 10;
    // Soft glow on the leading edge
    const glow = g.createLinearGradient(0, y - 110, 0, y + 10);
    glow.addColorStop(0, 'rgba(40, 12, 80, 0)');
    glow.addColorStop(1, 'rgba(40, 12, 80, 0.55)');
    g.fillStyle = glow;
    g.fillRect(0, y - 110, this.cssW, 120);
    // The mass of the dark, with a rolling edge
    g.beginPath();
    g.moveTo(0, bottom);
    g.lineTo(0, y);
    for (let x = 0; x <= this.cssW + 12; x += 12) {
      const wob = Math.sin(x * 0.018 + t * 1.3) * 7 + Math.sin(x * 0.047 - t * 2.1) * 4;
      g.lineTo(x, y + wob);
    }
    g.lineTo(this.cssW, bottom);
    g.closePath();
    const mass = g.createLinearGradient(0, y, 0, y + 260);
    mass.addColorStop(0, 'rgba(6, 2, 16, 0.96)');
    mass.addColorStop(1, 'rgba(1, 0, 6, 1)');
    g.fillStyle = mass;
    g.fill();
    // Drifting wisps along the edge
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = 'rgba(110, 60, 190, 0.07)';
    for (let k = 0; k < 7; k++) {
      const wx = ((k * 211 + t * 24 * (1 + (k % 3) * 0.4)) % (this.cssW + 200)) - 100;
      g.beginPath();
      g.ellipse(wx, y - 8 - (k % 3) * 8, 90, 16, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }

  /** A vignette at the bottom of the screen that warns when the dark is close. */
  private drawDanger(): void {
    const sim = this.sim;
    if (sim.phase === 'dead') return;
    const gap = sim.darkY - sim.y;
    const danger = Math.max(0, Math.min(1, 1 - gap / 380));
    if (danger <= 0.02) return;
    const g = this.g;
    const grad = g.createLinearGradient(0, this.cssH * 0.55, 0, this.cssH);
    grad.addColorStop(0, 'rgba(20, 0, 40, 0)');
    grad.addColorStop(1, `rgba(40, 0, 60, ${0.55 * danger})`);
    g.fillStyle = grad;
    g.fillRect(0, this.cssH * 0.55, this.cssW, this.cssH * 0.45);
  }
}
