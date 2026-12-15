import { mulberry32 } from '../core/rng';

/**
 * The painted night behind everything: twinkling stars, a slowly turning
 * mandala, and rings of light that bloom wherever something is lit or turned.
 */

interface Ripple {
  x: number;
  y: number;
  born: number;
  rgb: string;
  size: number;
}

interface Star {
  x: number;
  y: number;
  r: number;
  phase: number;
  speed: number;
}

class Stage {
  private canvas!: HTMLCanvasElement;
  private g!: CanvasRenderingContext2D;
  private w = 0;
  private h = 0;
  private dpr = 1;
  private stars: Star[] = [];
  private ripples: Ripple[] = [];
  private pulseLevel = 0;
  private raf = 0;
  private reduceMotion = false;

  start(): void {
    this.canvas = document.getElementById('stage') as HTMLCanvasElement;
    const g = this.canvas.getContext('2d');
    if (!g) return;
    this.g = g;
    this.reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const rand = mulberry32(20261215);
    this.stars = Array.from({ length: 120 }, () => ({
      x: rand(),
      y: rand() * 0.8,
      r: 0.4 + rand() * 1.3,
      phase: rand() * Math.PI * 2,
      speed: 0.6 + rand() * 1.8,
    }));

    this.resize();
    window.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => {
      cancelAnimationFrame(this.raf);
      if (!document.hidden) this.raf = requestAnimationFrame((t) => this.frame(t));
    });
    this.raf = requestAnimationFrame((t) => this.frame(t));
  }

  /** A ring of light at a point on screen. `rgb` is like "255, 226, 150". */
  ripple(x: number, y: number, rgb = '255, 226, 150', size = 1): void {
    this.ripples.push({ x, y, born: performance.now(), rgb, size });
    if (this.ripples.length > 30) this.ripples.shift();
    this.pulseLevel = Math.min(1, this.pulseLevel + 0.35 * size);
  }

  private resize(): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
  }

  private frame(now: number): void {
    this.draw(now);
    this.raf = requestAnimationFrame((t) => this.frame(t));
  }

  private draw(now: number): void {
    const { g, w, h, dpr } = this;
    const time = now / 1000;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.pulseLevel *= 0.95;

    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#080618');
    sky.addColorStop(0.5, '#171049');
    sky.addColorStop(1, '#34195a');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    const glow = g.createRadialGradient(w / 2, h * 1.02, 0, w / 2, h * 1.02, h * 0.7);
    glow.addColorStop(0, 'rgba(255, 140, 90, 0.3)');
    glow.addColorStop(1, 'rgba(255, 140, 90, 0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, w, h);

    for (const s of this.stars) {
      const twinkle = this.reduceMotion ? 0.7 : 0.5 + 0.5 * Math.sin(time * s.speed + s.phase);
      g.globalAlpha = 0.25 + 0.75 * twinkle;
      g.fillStyle = '#fff6df';
      g.beginPath();
      g.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;

    this.drawMandala(time);

    this.ripples = this.ripples.filter((r) => now - r.born < 1400);
    for (const r of this.ripples) {
      const age = (now - r.born) / 1400;
      const radius = (24 + age * 220) * r.size;
      g.strokeStyle = `rgba(${r.rgb}, ${Math.pow(1 - age, 2) * 0.55})`;
      g.lineWidth = Math.max(0.6, 4 * (1 - age));
      g.beginPath();
      g.arc(r.x, r.y, radius, 0, Math.PI * 2);
      g.stroke();
    }
  }

  private drawMandala(time: number): void {
    const { g, w, h } = this;
    const size = Math.min(w, h) * 0.62 * (1 + this.pulseLevel * 0.03);
    const spin = this.reduceMotion ? 0 : time;
    const base = 0.04 + this.pulseLevel * 0.14;

    g.save();
    g.translate(w / 2, h * 0.52);
    const rings = [
      { petals: 8, inner: 0.18, outer: 0.5, width: 0.16, speed: 0.04 },
      { petals: 16, inner: 0.3, outer: 0.76, width: 0.13, speed: -0.028 },
      { petals: 24, inner: 0.5, outer: 1, width: 0.1, speed: 0.018 },
    ];
    for (const ring of rings) {
      g.save();
      g.rotate(spin * ring.speed);
      g.strokeStyle = `rgba(255, 226, 150, ${base})`;
      g.lineWidth = 1.2;
      for (let i = 0; i < ring.petals; i++) {
        g.save();
        g.rotate((i / ring.petals) * Math.PI * 2);
        const r0 = ring.inner * size;
        const r1 = ring.outer * size;
        const mid = (r0 + r1) / 2;
        const half = ring.width * size;
        g.beginPath();
        g.moveTo(r0, 0);
        g.quadraticCurveTo(mid, -half, r1, 0);
        g.quadraticCurveTo(mid, half, r0, 0);
        g.stroke();
        g.restore();
      }
      g.restore();
    }
    g.restore();
  }
}

export const stage = new Stage();
