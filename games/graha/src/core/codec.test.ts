import { describe, expect, it } from 'vitest';
import { HumanPilot, humanRun } from './bot';
import { decodeTaps, encodeTaps, MAX_TAPS } from './codec';
import { replay } from './sim';

describe('run codec', () => {
  it('round-trips', () => {
    for (const taps of [[], [1], [5, 90, 91, 400, 30000], [127, 255, 128, 129, 16384 + 3]]) {
      const sorted = [...taps].sort((a, b) => a - b);
      const unique = sorted.filter((t, i) => i === 0 || t !== sorted[i - 1]);
      expect(decodeTaps(encodeTaps(unique))).toEqual(unique);
    }
  });

  it('is compact: a real two-minute run fits comfortably in a link', () => {
    const s = humanRun(977, new HumanPilot(0.8, 4, 0.1, 3), 600);
    const text = encodeTaps(s.taps);
    expect(s.taps.length).toBeGreaterThan(100);
    expect(text.length).toBeLessThan(800);
  });

  it('a decoded run replays to the very same result', () => {
    const live = humanRun(31, new HumanPilot(0.7, 8, 0.2, 5), 600);
    const taps = decodeTaps(encodeTaps(live.taps)) as number[];
    const again = replay(31, taps);
    expect(again.score).toBe(live.score);
    expect(again.tick).toBe(live.tick);
    expect(again.stars).toBe(live.stars);
  });

  it('rejects damaged or hostile input', () => {
    expect(decodeTaps('!!!')).toBeNull();
    expect(decodeTaps('A'.repeat(2500))).toBeNull();
    expect(decodeTaps('gA')).toBeNull(); // ends mid-number (0x80 continuation, then nothing)
    expect(decodeTaps(btoa(String.fromCharCode(0)))).toBeNull(); // a zero gap
    expect(decodeTaps(encodeTaps(Array.from({ length: MAX_TAPS + 1 }, (_, i) => i + 1)))).toBeNull();
    // Enormous number
    expect(decodeTaps(btoa(String.fromCharCode(0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x01)).replace(/=+$/, ''))).toBeNull();
  });
});
