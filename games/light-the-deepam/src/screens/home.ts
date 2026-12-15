import { MAX_LEVEL } from '../core/generate';
import { todayLabel } from '../core/seed';
import { clearLinkFromAddress, go, show } from '../nav';
import { dailyId, levelId } from '../puzzles';
import { getName, getRecord, setName } from '../storage';
import { sound } from '../audio';
import { drawLamp } from '../ui/board';
import { button, el } from '../ui/dom';

/** The next journey level you have not finished (or the last one). */
export function nextLevel(): number {
  for (let n = 1; n <= MAX_LEVEL; n++) if (!getRecord(levelId(n))) return n;
  return MAX_LEVEL;
}

export function nameField(onChange?: (name: string) => void): HTMLElement {
  const input = el('input', 'name-input');
  input.type = 'text';
  input.maxLength = 16;
  input.value = getName();
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.setAttribute('aria-label', 'Your name, shown to friends you challenge');
  input.addEventListener('change', () => {
    input.value = setName(input.value);
    onChange?.(input.value);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') input.blur();
  });
  return el('label', 'name-row', el('span', '', 'Playing as'), input);
}

/** A row of five lamps that kindle one after another, over and over. */
function lampRow(): { root: HTMLElement; stop: () => void } {
  const canvas = el('canvas', 'lamp-row');
  const g = canvas.getContext('2d') as CanvasRenderingContext2D;
  const W = 340;
  const H = 130;
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
  canvas.setAttribute('aria-hidden', 'true');
  let raf = 0;
  const start = performance.now();
  const frame = (now: number): void => {
    const t = (now - start) / 1000;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const cycle = 9;
    const phase = t % cycle;
    for (let i = 0; i < 5; i++) {
      const on = phase > 0.8 + i * 0.9 && phase < 8;
      const since = phase - (0.8 + i * 0.9);
      const flame = on ? Math.min(1, since * 3) : phase >= 8 ? Math.max(0, 1 - (phase - 8) * 2) : 0;
      drawLamp(g, 50 + i * 60, 70, 66, flame, t, i, flame > 0.5);
    }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return { root: canvas, stop: () => cancelAnimationFrame(raf) };
}

export function showHome(notice?: string): void {
  show((root) => {
    clearLinkFromAddress();
    const label = todayLabel();
    const todays = getRecord(dailyId(label));
    const next = nextLevel();
    const journeyDone = Boolean(getRecord(levelId(1)));
    const lamps = lampRow();

    const daily = button('', 'primary big spread', () => {
      sound.unlock();
      go.play(dailyId(label));
    });
    daily.append(
      el('span', '', 'Today’s Puzzle'),
      el('span', 'badge-dark', todays ? `${'★'.repeat(todays.stars)} ${todays.moves} moves` : 'new'),
    );

    const journey = button('', 'ghost wide spread', () => {
      sound.unlock();
      go.journey();
    });
    journey.append(
      el('span', '', journeyDone ? 'Journey' : 'Journey · start here'),
      el('span', 'badge', journeyDone ? `Level ${next} of ${MAX_LEVEL}` : `${MAX_LEVEL} levels`),
    );

    root.append(
      el(
        'main',
        'screen home',
        el(
          'header',
          'hero',
          el('p', 'eyebrow', 'jyoti · the light within'),
          el('h1', 'title', el('span', '', 'Light the'), el('span', 'big-word', 'Deepam')),
          lamps.root,
          el('p', 'tagline', 'turn the mirrors · kindle every lamp'),
        ),
        notice ? el('p', 'notice', notice) : null,
        el('div', 'actions', daily, journey),
        el(
          'ol',
          'how panel',
          el('li', '', el('b', '', 'Tap'), el('span', 'desc', ' a mirror to turn it.')),
          el('li', '', el('b', '', 'Guide'), el('span', 'desc', ' the light to reach every lamp.')),
          el('li', '', el('b', '', 'Fewer moves'), el('span', 'desc', ' earn more stars.')),
        ),
        nameField(),
      ),
    );
    return () => lamps.stop();
  });
}
