import { sound } from '../audio';
import { MAX_LEVEL } from '../core/generate';
import { countLit } from '../core/trace';
import { lampCount } from '../core/grid';
import { Session, type Stars } from '../core/session';
import { go, show } from '../nav';
import { levelId, loadPuzzle, parseId, subtitleFor, titleFor, type PuzzleId } from '../puzzles';
import { puzzleUrl, share, type Incoming } from '../share';
import { getName, saveRecord, setName } from '../storage';
import { BoardView } from '../ui/board';
import { button, el, toast } from '../ui/dom';
import { stage } from '../ui/stage';
import { nameField } from './home';

const starText = (n: number): string => '★'.repeat(n) + '☆'.repeat(3 - n);

function tipFor(id: PuzzleId): string | null {
  const parsed = parseId(id);
  if (parsed?.kind !== 'level') return null;
  if (parsed.n === 1) return 'Tap the mirror to turn it, and guide the light to the lamp.';
  if (parsed.n === 2) return 'Fewer moves earn more stars. Every tap counts, even Undo.';
  if (parsed.n === 3) return 'New: stone blocks stop the light. Route the beam around them.';
  if (parsed.n === 9) return 'New: a glass splitter lets light carry on and bend at once.';
  if (parsed.n === 12) return 'Bronze mirrors are fixed in place. Work around them.';
  return null;
}

export function showPlay(id: PuzzleId, challenge?: Incoming['challenge']): void {
  const game = loadPuzzle(id);
  if (!game) {
    go.home('That puzzle link couldn’t be read.');
    return;
  }

  show((root) => {
    const session = new Session(game);
    const lamps = lampCount(game.puzzle);
    const parsed = parseId(id);
    let name = getName();

    const movesEl = el('b', '', '0');
    const litEl = el('b', '', `0/${lamps}`);
    const hud = el(
      'div',
      'hud',
      el('span', '', 'Moves ', movesEl),
      el('span', '', 'Par ', el('b', '', String(session.par))),
      el('span', '', '🪔 ', litEl),
    );
    const tip = tipFor(id);
    const banner =
      challenge
        ? el('p', 'challenge', `${challenge.name} lit them all in ${challenge.moves} moves. Can you do better?`)
        : tip
          ? el('p', 'tip', tip)
          : null;

    const canvas = el('canvas', 'board');
    canvas.tabIndex = 0;
    canvas.setAttribute('aria-label', 'The puzzle board. Arrow keys move, Space or Enter turns a mirror.');
    const wrap = el('div', 'board-wrap', canvas);
    const board = new BoardView(canvas);
    board.setSession(session);

    const sync = (): void => {
      movesEl.textContent = String(session.moves);
      litEl.textContent = `${countLit(game.puzzle, session.leans)}/${lamps}`;
      undo.disabled = !session.canUndo;
      reset.disabled = session.solved || session.moves === 0;
    };

    const undo = button('↶  Undo', 'ghost', () => {
      sound.unlock();
      const i = session.undo();
      if (i !== null) {
        sound.tick();
        board.refresh();
      }
      sync();
    });
    const reset = button('⟲  Reset', 'ghost', () => {
      sound.unlock();
      if (session.reset()) {
        sound.tick();
        board.refresh();
      }
      sync();
    });
    const hintBtn = button('💡  Hint', 'ghost', () => {
      sound.unlock();
      const i = session.hint();
      if (i === null) return;
      board.showHint(i);
      toast('Turn the glowing square. (Hints cap you at two stars.)');
    });
    const controls = el('div', 'controls', undo, reset, hintBtn);
    const sheet = el('section', 'sheet');
    sheet.hidden = true;

    board.onTurn = (i) => {
      sound.unlock();
      if (!session.turn(i)) return;
      sound.tick();
      const at = board.pageCentre(i);
      stage.ripple(at.x, at.y, '255, 226, 150', 0.6);
      board.refresh();
      sync();
      if (session.solved) solved();
    };

    function solved(): void {
      board.celebrate();
      window.setTimeout(() => sound.win(), 350 + 140 * lamps);
      const stars = session.stars();
      const moves = session.moves;
      saveRecord(id, moves, stars);
      window.setTimeout(() => showSheet(stars, moves), 1200 + 140 * lamps);
    }

    function showSheet(stars: Stars, moves: number): void {
      controls.hidden = true;
      sheet.hidden = false;
      screen.classList.add('solved');

      let versus = '';
      if (challenge) {
        const diff = challenge.moves - moves;
        versus =
          diff > 0
            ? `You beat ${challenge.name} by ${diff} move${diff === 1 ? '' : 's'}!`
            : diff === 0
              ? `You matched ${challenge.name}.`
              : `${challenge.name} still leads by ${-diff}.`;
      }
      const verdict =
        moves === session.par
          ? session.hintsUsed > 0
            ? 'The shortest path, with a little help.'
            : 'A perfect path.'
          : moves <= session.par + 2
            ? 'Nicely done.'
            : 'Every lamp is lit.';

      const shareText = (): string => {
        const where = parsed?.kind === 'daily' ? `Today’s puzzle (${parsed.label})` : `Level ${parsed?.kind === 'level' ? parsed.n : ''}`;
        return `🪔 Light the Deepam · ${where}\n${starText(stars)} ${moves} moves (par ${session.par}${session.hintsUsed ? ', with hints' : ''}). Can you do it in fewer?`;
      };

      const shareBtn = button('Share and challenge a friend', 'primary big', () => {
        name = setName(name);
        void share(shareText(), puzzleUrl(id, { name, moves })).then((r) => {
          if (r === 'copied') toast('Copied. Paste it to a friend!');
        });
      });
      const more: HTMLElement[] = [];
      if (parsed?.kind === 'level' && parsed.n < MAX_LEVEL) {
        const next = parsed.n + 1;
        more.push(button('Next  →', 'ghost small', () => go.play(levelId(next))));
      }
      more.push(button('Retry', 'ghost small', () => go.play(id)));
      more.push(
        button(parsed?.kind === 'level' ? 'Journey' : 'Home', 'ghost small', () =>
          parsed?.kind === 'level' ? go.journey() : go.home(),
        ),
      );
      const actions: HTMLElement[] = [shareBtn, el('div', `row-n n${more.length}`, ...more)];

      sheet.replaceChildren(
        el('p', 'sheet-stars', starText(stars)),
        el('p', 'sheet-line', `Solved in ${moves} ${moves === 1 ? 'move' : 'moves'}`, el('small', '', ` · par ${session.par}`)),
        el('p', 'sheet-verdict', versus || verdict),
        ...(parsed?.kind === 'daily' ? [el('p', 'sheet-note', 'A new puzzle arrives tomorrow.')] : []),
        nameField((n) => (name = n)),
        ...actions,
      );
    }

    const screen = el(
        'main',
        'screen play',
        el(
          'div',
          'topbar spread-bar',
          button('← Menu', 'link', () => (parsed?.kind === 'level' ? go.journey() : go.home())),
        ),
        el('header', 'round-head', el('h2', '', titleFor(id)), el('p', 'sub', subtitleFor(id))),
        hud,
        banner,
        wrap,
        controls,
        sheet,
      );
    root.append(screen);
    sync();
    canvas.focus({ preventScroll: true });
    canvas.blur();

    return () => board.destroy();
  });
}
