import { MAX_TAPS } from '../core/codec';
import type { GameEvent, Sim } from '../core/sim';
import { parseCourse, seedOf, titleOf, type CourseId } from '../courses';
import { go, show } from '../nav';
import { courseUrl, share, type Rival } from '../share';
import { getBest, getName, hasFlown, markFlown, saveBest, setName } from '../storage';
import { button, el, toast } from '../ui/dom';
import { GameView } from '../ui/view';
import { nameField } from './home';

export function showPlay(id: CourseId, rival?: Rival): void {
  const seed = seedOf(id);
  if (seed === null) {
    go.home('That course link couldn’t be read.');
    return;
  }

  show((root) => {
    const canvas = document.getElementById('game') as HTMLCanvasElement;
    const parsed = parseCourse(id);
    let name = getName();
    const previousBest = getBest(id);

    // Who to race: a friend's run if you came from a challenge, otherwise your own best.
    const ghost = rival
      ? { taps: rival.taps, name: rival.name }
      : previousBest && previousBest.taps.length > 0
        ? { taps: previousBest.taps, name: 'Your best' }
        : undefined;

    const heightEl = el('b', '', '0');
    const starsEl = el('b', '', '0');
    const hud = el(
      'div',
      'hud',
      el('div', 'hud-main', el('span', 'tri', '▲'), heightEl, el('span', 'unit', 'm')),
      el('div', 'hud-stars', '★ ', starsEl),
    );
    const chip = ghost
      ? el('div', 'rival-chip', rival ? `Racing ${rival.name} · ${rival.height} m` : 'Racing your best run')
      : null;
    const hint = el(
      'p',
      'hint-tap',
      hasFlown() ? 'Tap to let go' : 'Tap to let go. You fly straight, so aim at the next planet.',
    );
    const sheet = el('section', 'sheet');
    sheet.hidden = true;

    let flew = false;
    let lastHeight = -1;
    let lastStars = -1;

    const view = new GameView(canvas, seed, {
      ghost,
      onEvent: (e: GameEvent) => {
        if (e.kind === 'release' && !flew) {
          flew = true;
          markFlown();
          hint.classList.add('gone');
        }
      },
      onFrame: (sim: Sim) => {
        if (sim.height !== lastHeight) {
          lastHeight = sim.height;
          heightEl.textContent = String(sim.height);
        }
        if (sim.stars !== lastStars) {
          lastStars = sim.stars;
          starsEl.textContent = String(sim.stars);
        }
      },
      onDead: (sim: Sim) => finish(sim),
    });

    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__graha = { view };

    function finish(sim: Sim): void {
      const score = sim.score;
      const isBest = saveBest(id, score, sim.taps);
      hint.classList.add('gone');
      hud.classList.add('quiet');
      sheet.hidden = false;

      let versus = '';
      if (rival) {
        const diff = score - rival.score;
        versus =
          diff > 0
            ? `You beat ${rival.name} by ${diff}!`
            : diff === 0
              ? `You matched ${rival.name}.`
              : `${rival.name} still leads by ${-diff}.`;
      }
      const shareText = (): string => {
        const where = parsed?.kind === 'daily' ? `Today’s Course (${parsed.label})` : 'a course';
        return `🪐 Graha · ${where}\n${score} points (${sim.height} m, ${sim.stars} ★). Race my ghost and beat it!`;
      };

      const shareBtn = button('Challenge a friend', 'primary big', () => {
        name = setName(name);
        const url = courseUrl(id, { name, taps: sim.taps });
        void share(shareText(), url).then((r) => {
          if (r === 'copied') toast('Copied. Paste it to a friend!');
        });
      });

      sheet.replaceChildren(
        el('p', 'sheet-eyebrow', 'The dark found you'),
        el('p', 'sheet-score', String(score)),
        el(
          'p',
          'sheet-line',
          `${sim.height} m`,
          el('small', '', ` · ${sim.stars} ${sim.stars === 1 ? 'star' : 'stars'} · ${sim.topPlanet} worlds`),
        ),
        el(
          'p',
          'sheet-verdict',
          versus || (isBest ? (previousBest ? 'A new best!' : 'Your first flight on this course.') : `Best ${previousBest?.score ?? score}`),
        ),
        ...(sim.taps.length > MAX_TAPS ? [el('p', 'sheet-note', 'That run was too long to attach to a link.')] : []),
        nameField((n) => (name = n)),
        shareBtn,
        el(
          'div',
          'row-n n2',
          button('Fly again', 'ghost small', () => go.play(id, rival)),
          button('Home', 'ghost small', () => go.home()),
        ),
      );
    }

    root.append(
      el(
        'main',
        'screen play',
        el('div', 'topbar', button('← Menu', 'link', () => go.home())),
        el('header', 'play-head', el('p', 'sub', titleOf(id))),
        hud,
        chip,
        hint,
        sheet,
      ),
    );
    return () => view.destroy();
  });
}
