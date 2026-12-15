import { botWantsTap } from '../core/bot';
import { randomSeed } from '../core/seed';
import { dailyId, freeId } from '../courses';
import { clearLinkFromAddress, go, show } from '../nav';
import { sound } from '../audio';
import { getBest, getName, setName } from '../storage';
import { button, el } from '../ui/dom';
import { GameView } from '../ui/view';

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
  return el('label', 'name-row', el('span', '', 'Flying as'), input);
}

export function showHome(notice?: string): void {
  show((root) => {
    clearLinkFromAddress();
    const canvas = document.getElementById('game') as HTMLCanvasElement;

    // The background plays itself: an autopilot flying a random course, over and over.
    const view = new GameView(canvas, randomSeed(), {
      pilot: (sim) => botWantsTap(sim, 0.55),
      silent: true,
      guide: false,
      dim: 0.5,
      onDead: () => {
        window.setTimeout(() => view.restart(randomSeed()), 900);
      },
    });

    const todays = getBest(dailyId());
    const daily = button('', 'primary big spread', () => {
      sound.unlock();
      go.play(dailyId());
    });
    daily.append(
      el('span', '', 'Today’s Course'),
      el('span', 'badge-dark', todays ? `best ${todays.score}` : 'new'),
    );
    const free = button('', 'ghost wide spread', () => {
      sound.unlock();
      go.play(freeId());
    });
    free.append(el('span', '', 'Free Flight'), el('span', 'badge', 'random course'));

    root.append(
      el(
        'main',
        'screen home',
        el(
          'header',
          'hero',
          el('p', 'eyebrow', 'graha · the wanderers'),
          el('h1', 'title', 'GRAHA'),
          el('p', 'tagline', 'orbit · let go · reach the next world'),
        ),
        notice ? el('p', 'notice', notice) : null,
        el('div', 'actions', daily, free),
        el(
          'ol',
          'how panel',
          el('li', '', el('b', '', 'Orbit'), el('span', 'desc', ' You circle a planet on your own.')),
          el('li', '', el('b', '', 'Tap'), el('span', 'desc', ' to let go. You fly dead straight.')),
          el('li', '', el('b', '', 'Catch'), el('span', 'desc', ' the next world. Stay ahead of the dark.')),
        ),
        nameField(),
      ),
    );
    return () => view.destroy();
  });
}
