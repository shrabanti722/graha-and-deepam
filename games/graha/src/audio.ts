/**
 * Sound, made from scratch with the Web Audio API: temple bells on a
 * pentatonic scale (Sa Re Ga Pa Dha), a whoosh for letting go, and a low
 * swell for the dark.
 */
const SA = 261.63;
const SCALE = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3];

class Sound {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private muted = false;

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.out) this.out.gain.value = muted ? 0 : 0.7;
  }

  unlock(): void {
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      const compressor = this.ctx.createDynamicsCompressor();
      this.out = this.ctx.createGain();
      this.out.gain.value = this.muted ? 0 : 0.7;
      this.out.connect(compressor).connect(this.ctx.destination);
      const length = Math.floor(this.ctx.sampleRate * 0.6);
      this.noise = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  /** A bell. `step` walks up the scale, wrapping into higher octaves. */
  bell(step: number, delay = 0, level = 0.5): void {
    const ctx = this.ctx;
    if (!ctx || !this.out) return;
    const octave = Math.floor(step / SCALE.length);
    const freq = SA * 2 * SCALE[((step % SCALE.length) + SCALE.length) % SCALE.length] * 2 ** octave;
    const t = ctx.currentTime + 0.01 + delay;
    const partials: [number, number, number][] = [
      [1, 1, 1.7],
      [2.76, 0.45, 1.0],
      [5.4, 0.2, 0.55],
      [8.93, 0.08, 0.3],
    ];
    for (const [ratio, gain, decay] of partials) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq * ratio;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(level * gain, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      osc.connect(g).connect(this.out);
      osc.start(t);
      osc.stop(t + decay + 0.05);
    }
  }

  /** Letting go: a quick rising rush of air. */
  whoosh(): void {
    const ctx = this.ctx;
    if (!ctx || !this.out || !this.noise) return;
    const t = ctx.currentTime + 0.005;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 2.5;
    filter.frequency.setValueAtTime(500, t);
    filter.frequency.exponentialRampToValueAtTime(3200, t + 0.28);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.3, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    src.connect(filter).connect(g).connect(this.out);
    src.start(t);
    src.stop(t + 0.35);
  }

  /** Caught by a planet. A longer chain climbs the scale. */
  capture(chain: number): void {
    this.bell(Math.min(chain, 9), 0, 0.42);
  }

  star(): void {
    this.bell(7 + Math.floor(Math.random() * 3), 0, 0.3);
  }

  bounce(): void {
    const ctx = this.ctx;
    if (!ctx || !this.out) return;
    const t = ctx.currentTime + 0.005;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.frequency.setValueAtTime(900, t);
    osc.frequency.exponentialRampToValueAtTime(500, t + 0.08);
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    osc.connect(g).connect(this.out);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  /** The dark closes in: a low falling tone. */
  dark(): void {
    const ctx = this.ctx;
    if (!ctx || !this.out) return;
    const t = ctx.currentTime + 0.01;
    for (const [from, to, level] of [
      [220, 70, 0.3],
      [110, 40, 0.35],
    ] as const) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(from, t);
      osc.frequency.exponentialRampToValueAtTime(to, t + 1.6);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(level, t + 0.2);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
      osc.connect(g).connect(this.out);
      osc.start(t);
      osc.stop(t + 1.9);
    }
  }
}

export const sound = new Sound();
