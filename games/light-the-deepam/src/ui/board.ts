import { sound } from '../audio';
import { DOWN, DX, DY, isTurnable, LEFT, RIGHT, type Puzzle } from '../core/grid';
import type { Session } from '../core/session';
import { trace, type Trace } from '../core/trace';
import { stage } from './stage';

const GOLD = '255, 226, 150';
const LEAN_ANGLE = [-Math.PI / 4, Math.PI / 4]; // "/" and "\"
/** How fast the light travels, in squares per second (and never slower than this). */
const BEAM_SPEED = 26;

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
}

/**
 * Draws one puzzle on a canvas and turns taps on it into `onTurn` calls. The
 * session owns the rules; this only shows them, animates the changes, and
 * keeps the light looking alive.
 */
export class BoardView {
  onTurn: (square: number) => void = () => undefined;

  private canvas: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  private session!: Session;
  private puzzle!: Puzzle;
  private tr!: Trace;
  private prevLit = new Set<number>();
  private announced = new Set<number>();
  private beamClock = 0;
  private angles: number[] = [];
  private flames = new Map<number, number>();
  private sparks: Spark[] = [];
  private hover = -1;
  private cursor = 0;
  private hintSquare = -1;
  private hintUntil = 0;
  private celebrating = 0;
  private winGlow = 0;
  private last = 0;
  private raf = 0;
  private dpr = 1;
  private cssW = 0;
  private cssH = 0;
  private cell = 0;
  private ox = 0;
  private oy = 0;
  private observer: ResizeObserver;
  private cleanups: (() => void)[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d') as CanvasRenderingContext2D;
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas.parentElement ?? canvas);

    const down = (e: PointerEvent): void => {
      e.preventDefault();
      const i = this.squareAt(e);
      if (i >= 0) {
        this.cursor = i;
        if (isTurnable(this.puzzle, i)) this.onTurn(i);
      }
    };
    const move = (e: PointerEvent): void => {
      const i = this.squareAt(e);
      this.hover = i >= 0 && isTurnable(this.puzzle, i) ? i : -1;
      this.canvas.style.cursor = this.hover >= 0 ? 'pointer' : 'default';
    };
    const leave = (): void => {
      this.hover = -1;
    };
    const key = (e: KeyboardEvent): void => {
      const n = this.puzzle.w;
      const { w, h } = this.puzzle;
      let x = this.cursor % n;
      let y = Math.floor(this.cursor / n);
      if (e.code === 'ArrowLeft') x = Math.max(0, x - 1);
      else if (e.code === 'ArrowRight') x = Math.min(w - 1, x + 1);
      else if (e.code === 'ArrowUp') y = Math.max(0, y - 1);
      else if (e.code === 'ArrowDown') y = Math.min(h - 1, y + 1);
      else if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        if (isTurnable(this.puzzle, this.cursor)) this.onTurn(this.cursor);
        return;
      } else return;
      e.preventDefault();
      this.cursor = y * n + x;
    };
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerleave', leave);
    canvas.addEventListener('keydown', key);
    this.cleanups.push(
      () => canvas.removeEventListener('pointerdown', down),
      () => canvas.removeEventListener('pointermove', move),
      () => canvas.removeEventListener('pointerleave', leave),
      () => canvas.removeEventListener('keydown', key),
    );

    this.raf = requestAnimationFrame((t) => this.frame(t));
  }

  setSession(session: Session): void {
    this.session = session;
    this.puzzle = session.game.puzzle;
    this.angles = this.puzzle.start.map((lean) => LEAN_ANGLE[lean]);
    this.flames = new Map();
    this.sparks = [];
    this.hintSquare = -1;
    this.celebrating = 0;
    this.winGlow = 0;
    this.cursor = 0;
    this.tr = trace(this.puzzle, session.leans);
    // Lamps already lit when the puzzle opens just glow; only new light chimes.
    this.prevLit = new Set(this.tr.lit);
    this.announced = new Set();
    this.beamClock = 0;
    this.resize();
  }

  /** Call after the session changes (a turn, an undo, a reset). */
  refresh(): void {
    this.prevLit = new Set(this.tr.lit);
    this.tr = trace(this.puzzle, this.session.leans);
    this.announced = new Set();
    this.beamClock = 0;
  }

  showHint(square: number): void {
    this.hintSquare = square;
    this.hintUntil = performance.now() + 3200;
  }

  celebrate(): void {
    this.celebrating = 2.4;
    this.winGlow = 1;
    const lamps = [...this.tr.lit].sort((a, b) => (this.tr.litAt.get(a) ?? 0) - (this.tr.litAt.get(b) ?? 0));
    lamps.forEach((i, k) => {
      window.setTimeout(() => {
        const c = this.centre(i);
        this.burst(c.x, c.y, 26);
        const box = this.canvas.getBoundingClientRect();
        stage.ripple(box.left + c.x, box.top + c.y, GOLD, 1.3);
      }, 140 * k + 250);
    });
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    this.observer.disconnect();
    for (const c of this.cleanups) c();
  }

  /** Where a square is on the page, for effects drawn outside the canvas. */
  pageCentre(square: number): { x: number; y: number } {
    const box = this.canvas.getBoundingClientRect();
    const c = this.centre(square);
    return { x: box.left + c.x, y: box.top + c.y };
  }

  // ---- layout ---------------------------------------------------------------

  private resize(): void {
    const parent = this.canvas.parentElement ?? this.canvas;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.cssW = Math.max(160, parent.clientWidth);
    this.cssH = Math.max(160, parent.clientHeight);
    this.canvas.width = Math.round(this.cssW * this.dpr);
    this.canvas.height = Math.round(this.cssH * this.dpr);
    this.canvas.style.width = `${this.cssW}px`;
    this.canvas.style.height = `${this.cssH}px`;
    if (!this.puzzle) return;
    // A little air all round, and extra room on the one side where the light enters.
    const pad = { l: 0.4, r: 0.4, t: 0.4, b: 0.4 };
    const { dir } = this.puzzle.source;
    if (dir === RIGHT) pad.l += 1.05;
    else if (dir === LEFT) pad.r += 1.05;
    else if (dir === DOWN) pad.t += 1.05;
    else pad.b += 1.05;
    const totalW = this.puzzle.w + pad.l + pad.r;
    const totalH = this.puzzle.h + pad.t + pad.b;
    this.cell = Math.floor(Math.min(this.cssW / totalW, this.cssH / totalH));
    this.ox = Math.round((this.cssW - totalW * this.cell) / 2 + pad.l * this.cell);
    this.oy = Math.round((this.cssH - totalH * this.cell) / 2 + pad.t * this.cell);
  }

  private centre(i: number): { x: number; y: number } {
    const x = i % this.puzzle.w;
    const y = Math.floor(i / this.puzzle.w);
    return { x: this.ox + (x + 0.5) * this.cell, y: this.oy + (y + 0.5) * this.cell };
  }

  private squareAt(e: PointerEvent): number {
    const box = this.canvas.getBoundingClientRect();
    const x = Math.floor((e.clientX - box.left - this.ox) / this.cell);
    const y = Math.floor((e.clientY - box.top - this.oy) / this.cell);
    if (x < 0 || y < 0 || x >= this.puzzle.w || y >= this.puzzle.h) return -1;
    return y * this.puzzle.w + x;
  }

  // ---- frame ----------------------------------------------------------------

  private frame(now: number): void {
    const dt = Math.min(0.05, this.last ? (now - this.last) / 1000 : 0.016);
    this.last = now;
    if (this.puzzle && this.cell > 0) {
      this.update(dt, now);
      this.draw(now / 1000, now);
    }
    this.raf = requestAnimationFrame((t) => this.frame(t));
  }

  private update(dt: number, now: number): void {
    const speed = Math.max(BEAM_SPEED, this.tr.reach / 0.5);
    this.beamClock += dt;
    const shown = this.beamClock * speed;

    // Mirrors swing towards the way they now lean.
    const k = 1 - Math.exp(-dt * 16);
    for (let i = 0; i < this.angles.length; i++) {
      this.angles[i] += (LEAN_ANGLE[this.session.leans[i]] - this.angles[i]) * k;
    }

    // Lamps catch light when the beam arrives, and go dark the moment it leaves them.
    let order = 0;
    for (let i = 0; i < this.puzzle.kind.length; i++) {
      if (this.puzzle.kind[i] !== 'lamp') continue;
      const at = this.tr.litAt.get(i);
      const lit = this.tr.lit.has(i);
      const arrived = lit && (this.prevLit.has(i) || shown >= (at ?? 0));
      const f = this.flames.get(i) ?? (arrived ? 1 : 0);
      const next = f + ((arrived ? 1 : 0) - f) * (1 - Math.exp(-dt * (arrived ? 9 : 14)));
      this.flames.set(i, next);
      if (arrived && !this.prevLit.has(i) && !this.announced.has(i)) {
        this.announced.add(i);
        order = this.announced.size + this.prevLit.size - 1;
        sound.ignite(order);
        const c = this.centre(i);
        this.burst(c.x, c.y, 10);
        const box = this.canvas.getBoundingClientRect();
        stage.ripple(box.left + c.x, box.top + c.y, GOLD, 0.8);
      }
    }

    // Sparks
    for (const s of this.sparks) {
      s.life -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy -= 30 * dt; // flames rise
    }
    this.sparks = this.sparks.filter((s) => s.life > 0);

    if (this.celebrating > 0) {
      this.celebrating -= dt;
      this.winGlow = Math.max(0, this.winGlow - dt * 0.35);
      if (Math.random() < 0.55) {
        const lamps = [...this.tr.lit];
        if (lamps.length > 0) {
          const c = this.centre(lamps[Math.floor(Math.random() * lamps.length)]);
          this.burst(c.x, c.y, 2);
        }
      }
    }
    if (this.hintSquare >= 0 && now > this.hintUntil) this.hintSquare = -1;
  }

  private burst(x: number, y: number, n: number): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 20 + Math.random() * 70;
      const life = 0.6 + Math.random() * 0.9;
      this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 25, life, max: life, size: 1 + Math.random() * 2.2 });
    }
  }

  // ---- drawing --------------------------------------------------------------

  private draw(t: number, now: number): void {
    const { g, cell: c, puzzle: p } = this;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, this.cssW, this.cssH);

    // Board panel
    const pad = c * 0.14;
    g.save();
    g.shadowColor = `rgba(${GOLD}, ${0.1 + this.winGlow * 0.5})`;
    g.shadowBlur = 24 + this.winGlow * 40;
    g.fillStyle = 'rgba(16, 9, 44, 0.72)';
    this.roundRect(this.ox - pad, this.oy - pad, p.w * c + pad * 2, p.h * c + pad * 2, c * 0.22);
    g.fill();
    g.restore();
    g.strokeStyle = `rgba(${GOLD}, 0.28)`;
    g.lineWidth = 1.5;
    this.roundRect(this.ox - pad, this.oy - pad, p.w * c + pad * 2, p.h * c + pad * 2, c * 0.22);
    g.stroke();

    // Tiles
    for (let i = 0; i < p.kind.length; i++) {
      const x = this.ox + (i % p.w) * c;
      const y = this.oy + Math.floor(i / p.w) * c;
      g.fillStyle = 'rgba(255, 255, 255, 0.035)';
      g.strokeStyle = 'rgba(255, 226, 150, 0.08)';
      g.lineWidth = 1;
      this.roundRect(x + 2, y + 2, c - 4, c - 4, c * 0.12);
      g.fill();
      g.stroke();
    }

    this.drawEmitter(t);
    this.drawBeam(t);

    for (let i = 0; i < p.kind.length; i++) {
      const k = p.kind[i];
      const ctr = this.centre(i);
      if (k === 'wall') this.drawWall(ctr.x, ctr.y);
      else if (k === 'mirror' || k === 'splitter') this.drawMirror(i, ctr.x, ctr.y, k === 'splitter');
      else if (k === 'lamp') drawLamp(g, ctr.x, ctr.y, c, this.flames.get(i) ?? 0, t, i, this.tr.lit.has(i));
    }

    // Hover, keyboard cursor, hint
    const ring = (i: number, color: string, width: number, grow = 0): void => {
      const x = this.ox + (i % p.w) * c - grow;
      const y = this.oy + Math.floor(i / p.w) * c - grow;
      g.strokeStyle = color;
      g.lineWidth = width;
      this.roundRect(x + 2, y + 2, c - 4 + grow * 2, c - 4 + grow * 2, c * 0.14);
      g.stroke();
    };
    if (this.hover >= 0) ring(this.hover, `rgba(${GOLD}, 0.75)`, 2);
    if (document.activeElement === this.canvas) ring(this.cursor, 'rgba(127, 227, 255, 0.9)', 2.5);
    if (this.hintSquare >= 0) {
      const pulse = 0.5 + 0.5 * Math.sin(now / 160);
      ring(this.hintSquare, `rgba(127, 227, 255, ${0.45 + pulse * 0.55})`, 3, pulse * 3);
    }

    // Sparks
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const s of this.sparks) {
      const a = Math.max(0, s.life / s.max);
      g.fillStyle = `rgba(255, 214, 130, ${a})`;
      g.beginPath();
      g.arc(s.x, s.y, s.size * (0.5 + a), 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }

  private drawEmitter(t: number): void {
    const { g, cell: c } = this;
    const s = this.puzzle.source;
    // The beam enters at the board's edge; the lamp-lighter stands just outside it.
    const ex = this.ox + (s.x + 0.5 - DX[s.dir] * 0.5) * c;
    const ey = this.oy + (s.y + 0.5 - DY[s.dir] * 0.5) * c;
    const cx = ex - DX[s.dir] * c * 0.62;
    const cy = ey - DY[s.dir] * c * 0.62;

    // The short stretch of beam between the source and the board
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    for (const [w, a] of [
      [c * 0.3, 0.1],
      [c * 0.14, 0.3],
      [c * 0.045, 0.95],
    ] as const) {
      g.strokeStyle = `rgba(${GOLD}, ${a})`;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(ex, ey);
      g.stroke();
    }
    // The glowing orb
    const r = c * 0.3;
    const halo = g.createRadialGradient(cx, cy, 0, cx, cy, r * 3);
    halo.addColorStop(0, `rgba(${GOLD}, 0.55)`);
    halo.addColorStop(1, `rgba(${GOLD}, 0)`);
    g.fillStyle = halo;
    g.beginPath();
    g.arc(cx, cy, r * 3, 0, Math.PI * 2);
    g.fill();
    g.restore();

    g.save();
    g.translate(cx, cy);
    g.rotate(t * 0.5);
    g.strokeStyle = `rgba(${GOLD}, 0.85)`;
    g.lineWidth = Math.max(1.5, c * 0.03);
    g.lineCap = 'round';
    for (let k = 0; k < 8; k++) {
      g.rotate(Math.PI / 4);
      g.beginPath();
      g.moveTo(r * 1.15, 0);
      g.lineTo(r * (k % 2 ? 1.5 : 1.8), 0);
      g.stroke();
    }
    g.restore();
    g.fillStyle = '#fff7d6';
    g.beginPath();
    g.arc(cx, cy, r * 0.8, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#ffd36b';
    g.beginPath();
    g.arc(cx, cy, r * 0.5, 0, Math.PI * 2);
    g.fill();
  }

  private drawBeam(t: number): void {
    const { g, cell: c } = this;
    const speed = Math.max(BEAM_SPEED, this.tr.reach / 0.5);
    const shown = this.beamClock * speed;
    const path = new Path2D();
    for (const s of this.tr.segments) {
      const len = Math.abs(s.x2 - s.x1) + Math.abs(s.y2 - s.y1);
      if (len === 0) continue;
      const visible = Math.max(0, Math.min(len, shown - s.at));
      if (visible <= 0) continue;
      const f = visible / len;
      path.moveTo(this.ox + s.x1 * c, this.oy + s.y1 * c);
      path.lineTo(this.ox + (s.x1 + (s.x2 - s.x1) * f) * c, this.oy + (s.y1 + (s.y2 - s.y1) * f) * c);
    }
    const shimmer = 0.9 + 0.1 * Math.sin(t * 6);
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const [w, a] of [
      [c * 0.34, 0.09 * shimmer],
      [c * 0.16, 0.26 * shimmer],
      [c * 0.05, 0.95],
    ] as const) {
      g.strokeStyle = `rgba(${GOLD}, ${a})`;
      g.lineWidth = w;
      g.stroke(path);
    }
    g.restore();
  }

  private drawWall(cx: number, cy: number): void {
    const { g, cell: c } = this;
    const s = c * 0.86;
    // A raised stone block: lighter than the floor, with a lit top edge and a shadow beneath.
    const stone = g.createLinearGradient(0, cy - s / 2, 0, cy + s / 2);
    stone.addColorStop(0, '#4a3f78');
    stone.addColorStop(1, '#2c2452');
    g.save();
    g.shadowColor = 'rgba(0, 0, 0, 0.55)';
    g.shadowBlur = c * 0.14;
    g.shadowOffsetY = c * 0.05;
    g.fillStyle = stone;
    this.roundRect(cx - s / 2, cy - s / 2, s, s, c * 0.12);
    g.fill();
    g.restore();
    g.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    g.lineWidth = 1.5;
    this.roundRect(cx - s / 2, cy - s / 2, s, s, c * 0.12);
    g.stroke();
    // Chiselled cross-hatch, so it reads as "solid" at a glance
    g.save();
    this.roundRect(cx - s / 2 + 3, cy - s / 2 + 3, s - 6, s - 6, c * 0.1);
    g.clip();
    g.strokeStyle = 'rgba(0, 0, 0, 0.22)';
    g.lineWidth = 1.2;
    for (let k = -s; k < s * 2; k += c * 0.16) {
      g.beginPath();
      g.moveTo(cx - s / 2 + k, cy + s / 2);
      g.lineTo(cx - s / 2 + k + s, cy - s / 2);
      g.stroke();
    }
    g.restore();
    // A carved lotus, dimmer than before
    g.strokeStyle = 'rgba(255, 226, 150, 0.35)';
    g.lineWidth = 1.2;
    for (let k = 0; k < 6; k++) {
      g.save();
      g.translate(cx, cy);
      g.rotate((k / 6) * Math.PI * 2);
      g.beginPath();
      g.ellipse(0, -c * 0.13, c * 0.06, c * 0.12, 0, 0, Math.PI * 2);
      g.stroke();
      g.restore();
    }
  }

  private drawMirror(i: number, cx: number, cy: number, splitter: boolean): void {
    const { g, cell: c } = this;
    const turnable = isTurnable(this.puzzle, i);
    const half = c * 0.4;

    if (turnable) {
      // A ring around the pivot says "tap me".
      g.fillStyle = splitter ? 'rgba(127, 227, 255, 0.07)' : 'rgba(255, 226, 150, 0.07)';
      g.strokeStyle = splitter ? 'rgba(127, 227, 255, 0.4)' : 'rgba(255, 226, 150, 0.38)';
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(cx, cy, c * 0.4, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    } else {
      g.fillStyle = 'rgba(0, 0, 0, 0.28)';
      this.roundRect(cx - c * 0.4, cy - c * 0.4, c * 0.8, c * 0.8, c * 0.12);
      g.fill();
    }

    g.save();
    g.translate(cx, cy);
    g.rotate(this.angles[i]);
    g.lineCap = 'round';
    const color = splitter ? '#8fe9ff' : turnable ? '#f3f0ff' : '#d99a55';
    g.shadowColor = splitter ? 'rgba(127, 227, 255, 0.9)' : turnable ? 'rgba(200, 210, 255, 0.85)' : 'rgba(217, 154, 85, 0.7)';
    g.shadowBlur = c * 0.16;
    g.strokeStyle = color;
    if (splitter) {
      // Two thin plates with a gap between them: half-silvered, so light goes through and bounces
      for (const off of [-c * 0.045, c * 0.045]) {
        g.lineWidth = c * 0.035;
        g.beginPath();
        g.moveTo(-half, off);
        g.lineTo(half, off);
        g.stroke();
      }
    } else {
      g.lineWidth = c * 0.08;
      g.beginPath();
      g.moveTo(-half, 0);
      g.lineTo(half, 0);
      g.stroke();
    }
    g.shadowBlur = 0;
    // Pivot / rivets
    g.fillStyle = turnable ? '#7a6bd6' : '#7a4a22';
    g.beginPath();
    g.arc(0, 0, c * 0.055, 0, Math.PI * 2);
    g.fill();
    if (!turnable) {
      g.fillStyle = '#7a4a22';
      for (const sx of [-half, half]) {
        g.beginPath();
        g.arc(sx, 0, c * 0.04, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.restore();
  }

  private roundRect(x: number, y: number, w: number, h: number, r: number): void {
    const g = this.g;
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }
}

/** A clay lamp. `flame` runs from 0 (dark) to 1 (burning). Exported so the home screen can show some. */
export function drawLamp(
  g: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  cell: number,
  flame: number,
  t: number,
  seed: number,
  lit: boolean,
): void {
  const r = cell * 0.27;
  const baseY = cy + cell * 0.1;

  if (flame < 0.5 && !lit) {
    // Waiting for light: a faint dashed ring
    g.save();
    g.strokeStyle = 'rgba(255, 226, 150, 0.22)';
    g.setLineDash([cell * 0.05, cell * 0.07]);
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(cx, cy, cell * 0.43, 0, Math.PI * 2);
    g.stroke();
    g.restore();
  }

  if (flame > 0.02) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    const flicker = 0.92 + 0.08 * Math.sin(t * 9 + seed * 2.3);
    const glow = g.createRadialGradient(cx, baseY - r * 0.9, 0, cx, baseY - r * 0.9, cell * 0.95 * flame * flicker);
    glow.addColorStop(0, `rgba(255, 190, 90, ${0.6 * flame})`);
    glow.addColorStop(1, 'rgba(255, 150, 60, 0)');
    g.fillStyle = glow;
    g.beginPath();
    g.arc(cx, baseY - r * 0.9, cell * 0.95, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  // Bowl
  const clay = g.createLinearGradient(0, baseY - r * 0.2, 0, baseY + r * 1.1);
  clay.addColorStop(0, lit ? '#d9774a' : '#8a4a32');
  clay.addColorStop(1, lit ? '#8f3d22' : '#4d2418');
  g.fillStyle = clay;
  g.beginPath();
  g.moveTo(cx - r * 1.25, baseY);
  g.quadraticCurveTo(cx - r * 1.0, baseY + r * 1.25, cx, baseY + r * 1.25);
  g.quadraticCurveTo(cx + r * 1.0, baseY + r * 1.25, cx + r * 1.25, baseY);
  g.closePath();
  g.fill();
  // Rim and oil
  g.fillStyle = lit ? '#f2a35e' : '#6b3a28';
  g.beginPath();
  g.ellipse(cx, baseY, r * 1.25, r * 0.4, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = lit ? '#ffcf7a' : '#2a130c';
  g.beginPath();
  g.ellipse(cx, baseY, r * 0.95, r * 0.26, 0, 0, Math.PI * 2);
  g.fill();

  // Wick and flame
  g.fillStyle = '#2a1a12';
  g.fillRect(cx - cell * 0.012, baseY - r * 0.3, cell * 0.024, r * 0.32);
  if (flame > 0.02) {
    const sway = Math.sin(t * 7 + seed) * r * 0.1 * flame;
    const hgt = r * 2.0 * flame * (0.94 + 0.06 * Math.sin(t * 11 + seed));
    const wid = r * 0.72 * flame;
    const topX = cx + sway;
    const topY = baseY - r * 0.3 - hgt;
    const grad = g.createLinearGradient(0, topY, 0, baseY);
    grad.addColorStop(0, '#fff6c8');
    grad.addColorStop(0.5, '#ffc04a');
    grad.addColorStop(1, '#ff7a2a');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(cx, baseY - r * 0.28);
    g.bezierCurveTo(cx - wid, baseY - r * 0.4, cx - wid * 0.7, baseY - r * 0.3 - hgt * 0.55, topX, topY);
    g.bezierCurveTo(cx + wid * 0.7, baseY - r * 0.3 - hgt * 0.55, cx + wid, baseY - r * 0.4, cx, baseY - r * 0.28);
    g.fill();
  }
}
