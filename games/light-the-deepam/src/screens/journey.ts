import { MAX_LEVEL } from '../core/generate';
import { go, show } from '../nav';
import { levelId } from '../puzzles';
import { getRecord } from '../storage';
import { button, el } from '../ui/dom';
import { nextLevel } from './home';

/** The ladder of levels. You can play any level up to the first one you have not finished. */
export function showJourney(): void {
  show((root) => {
    const next = nextLevel();
    const grid = el('div', 'level-grid');
    let stars = 0;
    for (let n = 1; n <= MAX_LEVEL; n++) {
      const rec = getRecord(levelId(n));
      stars += rec?.stars ?? 0;
      const locked = n > next;
      const b = el(
        'button',
        `level${rec ? ' done' : ''}${n === next && !rec ? ' current' : ''}`,
        el('span', 'num', String(n)),
        el('span', 'stars', rec ? '★'.repeat(rec.stars) : locked ? '🔒' : ''),
      );
      b.type = 'button';
      b.disabled = locked;
      b.setAttribute('aria-label', `Level ${n}${rec ? `, ${rec.stars} stars` : locked ? ', locked' : ''}`);
      b.addEventListener('click', () => go.play(levelId(n)));
      grid.append(b);
    }
    root.append(
      el(
        'main',
        'screen journey',
        el('div', 'topbar', button('← Back', 'link', () => go.home())),
        el(
          'header',
          'round-head',
          el('h2', '', 'The Journey'),
          el('p', 'sub', `${stars} of ${MAX_LEVEL * 3} stars`),
        ),
        button(`Continue · Level ${next}`, 'primary big', () => go.play(levelId(next))),
        grid,
      ),
    );
  });
}
