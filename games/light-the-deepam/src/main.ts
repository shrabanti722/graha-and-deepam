import './style.css';
import { sound } from './audio';
import { clearLinkFromAddress, go } from './nav';
import { showHome } from './screens/home';
import { showJourney } from './screens/journey';
import { showPlay } from './screens/play';
import { readIncoming } from './share';
import { getMuted, setMuted } from './storage';
import { stage } from './ui/stage';

Object.assign(go, {
  home: (notice?: string) => showHome(notice),
  journey: () => showJourney(),
  play: showPlay,
});

stage.start();

// Browsers keep audio off until the person has touched the page.
const unlock = (): void => sound.unlock();
window.addEventListener('pointerdown', unlock, { capture: true });
window.addEventListener('keydown', unlock, { capture: true });

// The mute switch lives outside the screens so it is always there.
const muteButton = document.createElement('button');
muteButton.type = 'button';
muteButton.id = 'mute';
const paintMute = (): void => {
  const muted = getMuted();
  muteButton.textContent = muted ? '🔇' : '🔊';
  muteButton.setAttribute('aria-label', muted ? 'Turn sound on' : 'Turn sound off');
  muteButton.setAttribute('aria-pressed', String(muted));
};
muteButton.addEventListener('click', () => {
  muteButton.blur();
  setMuted(!getMuted());
  sound.setMuted(getMuted());
  paintMute();
});
sound.setMuted(getMuted());
paintMute();
document.body.append(muteButton);

// A shared link drops straight into that puzzle.
const incoming = readIncoming(window.location.search);
if (incoming === null) {
  go.home();
} else if (incoming === 'invalid') {
  clearLinkFromAddress();
  go.home('That link couldn’t be read. Ask your friend to send it again.');
} else {
  go.play(incoming.id, incoming.challenge);
}

if (import.meta.env.DEV) {
  (window as unknown as Record<string, unknown>).__deepam = { go };
}
