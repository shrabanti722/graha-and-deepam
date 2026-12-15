import type { CourseId } from './courses';
import type { Rival } from './share';

/** Where each screen can send the player. Filled in by main.ts. */
export interface Routes {
  home(notice?: string): void;
  play(id: CourseId, rival?: Rival): void;
}

export const go = {} as Routes;

let cleanup: (() => void) | null = null;

/** Replaces the current screen. `build` may return a function that tidies up when the screen goes away. */
export function show(build: (root: HTMLElement) => (() => void) | void): void {
  cleanup?.();
  cleanup = null;
  const root = document.getElementById('app');
  if (!root) return;
  root.replaceChildren();
  window.scrollTo(0, 0);
  cleanup = build(root) ?? null;
}

/** Drops `?c=...` from the address so a refresh starts fresh. */
export function clearLinkFromAddress(): void {
  if (window.location.search) window.history.replaceState(null, '', window.location.pathname);
}
