// Backend events and window lifecycle, behind plain callbacks.
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import type { Opened } from './fs';

/** Paths changed on disk. An empty list means "events were missed: anything may have changed". */
export const onFsChanged = (cb: (paths: string[]) => void): Promise<UnlistenFn> =>
  listen<string[]>('fs-changed', (e) => cb(e.payload));

/** Files or folders dropped on the window, already allowed by the backend. */
export const onPathsDropped = (cb: (d: { opened: Opened[]; skipped: number }) => void): Promise<UnlistenFn> =>
  listen<{ opened: Opened[]; skipped: number }>('paths-dropped', (e) => cb(e.payload));

/**
 * Runs `canClose` when the user closes the window. Return true to close, false to keep it open
 * (for example to ask about unsaved changes first).
 */
export const onCloseRequested = (canClose: () => Promise<boolean>): Promise<UnlistenFn> => {
  const w = getCurrentWindow();
  return w.onCloseRequested(async (event) => {
    event.preventDefault();
    if (await canClose()) await w.destroy();
  });
};

/** For the "close anyway" path after the user answered the unsaved-changes prompt. */
export const closeWindow = () => getCurrentWindow().destroy();

export const isTauri = () => '__TAURI_INTERNALS__' in window;
