import { describe, expect, it } from 'vitest';
import { parseId } from './puzzles';
import { readIncoming } from './share';

const enc = (s: string): string => {
  let bin = '';
  for (const b of new TextEncoder().encode(s)) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

describe('puzzle ids', () => {
  it('accepts real days and levels', () => {
    expect(parseId('d:2026-12-15')).toEqual({ kind: 'daily', label: '2026-12-15' });
    expect(parseId('l:1')).toEqual({ kind: 'level', n: 1 });
    expect(parseId('l:60')).toEqual({ kind: 'level', n: 60 });
  });

  it('refuses things that are not puzzles', () => {
    for (const bad of ['', 'zzz', 'l:0', 'l:61', 'l:-1', 'l:1x', 'd:2026-13-01', 'd:2026-02-31', 'd:2026-1-1', 'd:1999-01-01', 'x:1']) {
      expect(parseId(bad), bad).toBeNull();
    }
  });
});

describe('reading a link', () => {
  it('has nothing to say when there is no puzzle', () => {
    expect(readIncoming('')).toBeNull();
    expect(readIncoming('?utm=1')).toBeNull();
  });

  it('reads a plain puzzle link', () => {
    expect(readIncoming('?p=l.7')).toEqual({ id: 'l:7' });
  });

  it('reads a challenge, with a name from any script', () => {
    expect(readIncoming(`?p=d.2026-12-15&m=6&n=${enc('Maya')}`)).toEqual({
      id: 'd:2026-12-15',
      challenge: { name: 'Maya', moves: 6 },
    });
    expect(readIncoming(`?p=l.3&m=2&n=${enc('ஸ்ரீ 🪔')}`)).toEqual({
      id: 'l:3',
      challenge: { name: 'ஸ்ரீ 🪔', moves: 2 },
    });
  });

  it('flags a puzzle id it cannot read', () => {
    expect(readIncoming('?p=zzz')).toBe('invalid');
    expect(readIncoming('?p=l.99')).toBe('invalid');
  });

  it('quietly drops a damaged challenge but still opens the puzzle', () => {
    const base = '?p=l.3';
    for (const tail of [
      '&m=999999&n=TWF5YQ',
      '&m=-3&n=TWF5YQ',
      '&m=0&n=TWF5YQ',
      '&m=abc&n=TWF5YQ',
      '&m=4&n=!!!',
      '&m=4&n=',
      '&m=4',
      '&n=TWF5YQ',
      `&m=4&n=${'A'.repeat(200)}`,
    ]) {
      expect(readIncoming(base + tail), tail).toEqual({ id: 'l:3' });
    }
  });

  it('cleans names: markup brackets and hidden characters are removed, length is capped', () => {
    const r = readIncoming(`?p=l.5&m=4&n=${enc('<b>Mira</b>')}`);
    expect(r).toEqual({ id: 'l:5', challenge: { name: 'bMira/b', moves: 4 } });
    const long = readIncoming(`?p=l.5&m=4&n=${enc('x'.repeat(40))}`);
    expect(typeof long === 'object' && long?.challenge?.name.length).toBe(16);
  });
});
