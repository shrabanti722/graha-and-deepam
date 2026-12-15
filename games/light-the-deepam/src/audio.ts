/**
 * Sound, made from scratch with the Web Audio API. Bells are tuned to a
 * pentatonic scale (Sa Re Ga Pa Dha), so any run of them sounds pleasant.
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
      const length = Math.floor(this.ctx.sampleRate * 0.05);
      this.noise = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  /** A temple-bell note. `step` walks up the scale, wrapping into higher octaves. */
  bell(step: number, delay = 0, level = 0.5): void {
    const ctx = this.ctx;
    if (!ctx || !this.out) return;
    const octave = Math.floor(step / SCALE.length);
    const freq = SA * 2 * SCALE[((step % SCALE.length) + SCALE.length) % SCALE.length] * 2 ** octave;
    const t = ctx.currentTime + 0.01 + delay;
    // Bell partials are not whole multiples, which is what makes them ring like metal.
    const partials: [number, number, number][] = [
      [1, 1, 1.9],
      [2.76, 0.45, 1.1],
      [5.4, 0.2, 0.6],
      [8.93, 0.08, 0.35],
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

  /** A small wooden tick for turning a mirror. */
  tick(): void {
    const ctx = this.ctx;
    if (!ctx || !this.out || !this.noise) return;
    const t = ctx.currentTime + 0.005;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2200;
    filter.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.35, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    src.connect(filter).connect(g).connect(this.out);
    src.start(t);
    // plus a short low "tok"
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(240, t + 0.06);
    og.gain.setValueAtTime(0.25, t);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    osc.connect(og).connect(this.out);
    osc.start(t);
    osc.stop(t + 0.08);
  }

  /** A lamp catching light. Later lamps ring higher. */
  ignite(order: number): void {
    this.bell(order + 2, 0, 0.45);
  }

  /** Every lamp lit: a rising run of bells. */
  win(): void {
    [0, 1, 2, 3, 4, 5, 7].forEach((step, k) => this.bell(step + 3, 0.12 * k, 0.4));
  }
}

export const sound = new Sound();
