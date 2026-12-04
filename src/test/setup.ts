// jsdom has no layout, no media queries and no modal dialogs: just enough of each for the app to run.
import { afterEach } from 'vitest';
import { cleanup, configure } from '@testing-library/react';

configure({ asyncUtilTimeout: 3000 }); // autosave waits 1 s, the fake watcher 300 ms

afterEach(() => {
  cleanup();
  localStorage.clear();
  Object.defineProperty(window, 'innerWidth', { value: 1024, configurable: true });
});

// CodeMirror measures text ranges
Object.assign(Range.prototype, {
  getBoundingClientRect: () => ({ x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 }),
  getClientRects: () => [],
});

// narrow mode (max-width: 760px) follows window.innerWidth
const matchMedia = (media: string) => {
  const max = /max-width:\s*(\d+)px/.exec(media);
  return {
    media,
    matches: !!max && window.innerWidth <= Number(max[1]),
    addEventListener: () => {},
    removeEventListener: () => {},
  };
};
Object.assign(window, { matchMedia });
Object.assign(globalThis, { matchMedia }); // App calls the bare global too

Object.assign(HTMLDialogElement.prototype, {
  showModal(this: HTMLDialogElement) { this.open = true; },
  close(this: HTMLDialogElement) { this.open = false; },
});
