// A stand-in for the Rust backend behind window.__TAURI_INTERNALS__: in-memory files under C:\notes.
// It mirrors the command contracts in src-tauri/src/commands; the real Rust is covered by `cargo test`.
// shortcut: no path allow-list and no Windows name rules here; those are tested in Rust only.

export const NOTES = 'C:\\notes';

type FakeFile = { content: string; mtime: number; lossy?: boolean };
type Args = { path: string; dir: string; name: string; newName: string; content: string; event: string; handler: number; eventId: number };
type Callback = (data: unknown) => unknown;

const lc = (p: string) => p.toLowerCase();
const base = (p: string) => p.slice(p.lastIndexOf('\\') + 1);
const parent = (p: string) => p.slice(0, p.lastIndexOf('\\'));
const isMd = (n: string) => /\.(md|markdown|mdown|txt)$/i.test(n);
const fail = (msg: string): never => { throw msg; }; // Rust commands reject with a string

/** Installs a fresh fake backend and returns its state and test controls. */
export function installFakeTauri() {
  const st = {
    clock: 1000,
    dirs: [NOTES, `${NOTES}\\projects`],
    files: {
      [`${NOTES}\\Welcome.md`]: { content: '# Welcome\n\nSome **bold** text.\n\n## Second\n\nMore text.\n', mtime: 1000 },
      [`${NOTES}\\todo.md`]: { content: '- [ ] milk\n- [x] bread\n', mtime: 1000 },
      [`${NOTES}\\projects\\plan.md`]: { content: '# Plan\n', mtime: 1000 },
    } as Record<string, FakeFile>,
    trash: [] as string[],
    recents: [{ path: NOTES, isDir: true }],
    dialogs: [] as string[], // queued answers for pick_* and export_document; empty = the user cancelled
    exports: [] as Record<string, unknown>[],
    destroyed: false,
  };
  const findFile = (p: string) => Object.keys(st.files).find((k) => lc(k) === lc(p));
  const findDir = (p: string) => st.dirs.find((d) => lc(d) === lc(p));
  const exists = (p: string) => findFile(p) ?? findDir(p);

  // ---- events (same wire format as @tauri-apps/api) ----
  const callbacks = new Map<number, Callback>();
  const listeners = new Map<string, number[]>();
  let nextId = 1;
  const emit = (event: string, payload: unknown) => {
    for (const id of listeners.get(event) ?? []) callbacks.get(id)?.({ event, id, payload });
  };
  // the real watcher reports every write, ours included, about 300 ms later
  const changed = (...paths: string[]) => setTimeout(() => emit('fs-changed', paths), 300);

  type Node = { name: string; path: string; isDir: boolean; children: Node[] };
  const tree = (dir: string): Node[] => [
    ...st.dirs.filter((d) => lc(parent(d)) === lc(dir)).map((d) => ({ name: base(d), path: d, isDir: true, children: tree(d) })),
    ...Object.keys(st.files).filter((f) => lc(parent(f)) === lc(dir) && isMd(base(f)))
      .map((f) => ({ name: base(f), path: f, isDir: false, children: [] })),
  ].sort((a, b) => (a.isDir === b.isDir ? lc(a.name).localeCompare(lc(b.name)) : a.isDir ? -1 : 1));
  const dialog = () => st.dialogs.shift() ?? null;
  const opened = (p: string) => ({ path: exists(p) ?? fail(`Não encontrado: ${p}`), isDir: !!findDir(p) });

  const commands: Record<string, (a: Args) => unknown> = {
    read_directory_tree: ({ path }) => tree(findDir(path) ?? fail(`Pasta não encontrada: ${path}`)),
    read_markdown_file: ({ path }) => {
      const k = findFile(path) ?? fail(`Arquivo não encontrado: ${path}`);
      const f = st.files[k];
      return { path: k, name: base(k), content: f.content, lineEnding: 'lf', modifiedMs: f.mtime, lossy: !!f.lossy };
    },
    write_markdown_file: ({ path, content }) => {
      if (!findDir(parent(path))) fail(`Pasta não encontrada: ${parent(path)}`);
      const k = findFile(path) ?? path;
      st.files[k] = { content, mtime: ++st.clock };
      changed(k);
      return st.clock;
    },
    file_modified: ({ path }) => { const k = findFile(path); return k ? st.files[k].mtime : null; },
    create_file: ({ dir, name }) => {
      const p = `${dir}\\${name}`;
      if (exists(p)) fail(`"${name}" já existe aqui.`);
      st.files[p] = { content: '', mtime: ++st.clock };
      changed(p);
      return p;
    },
    create_folder: ({ dir, name }) => {
      const p = `${dir}\\${name}`;
      if (exists(p)) fail(`"${name}" já existe aqui.`);
      st.dirs.push(p);
      changed(p);
      return p;
    },
    rename_path: ({ path, newName }) => {
      const from = exists(path) ?? fail(`Não encontrado: ${path}`);
      const to = `${parent(from)}\\${newName}`;
      if (exists(to) && lc(to) !== lc(from)) fail(`"${newName}" já existe aqui.`);
      const move = (p: string) => (lc(p) === lc(from) || lc(p).startsWith(lc(from) + '\\') ? to + p.slice(from.length) : p);
      st.files = Object.fromEntries(Object.entries(st.files).map(([k, v]) => [move(k), v]));
      st.dirs = st.dirs.map(move);
      changed(from, to);
      return to;
    },
    delete_to_trash: ({ path }) => {
      const p = exists(path) ?? fail(`Não encontrado: ${path}`);
      const inside = (k: string) => lc(k) === lc(p) || lc(k).startsWith(lc(p) + '\\');
      st.trash.push(p);
      st.files = Object.fromEntries(Object.entries(st.files).filter(([k]) => !inside(k)));
      st.dirs = st.dirs.filter((d) => !inside(d));
      changed(p);
      return null;
    },
    pick_folder: () => { const a = dialog(); return a && opened(a); },
    pick_file: () => { const a = dialog(); return a && opened(a); },
    pick_save_path: () => {
      const a = dialog();
      if (a && !findFile(a)) st.files[a] = { content: '', mtime: ++st.clock };
      return a;
    },
    open_recent: ({ path }) => opened(path),
    activate_path: ({ path }) => opened(path),
    default_workspace: () => fail('fake-tauri: sem pasta padrão'), // tests start on the start screen
    recent_list: () => st.recents.filter((r) => exists(r.path)),
    export_document: (args) => { const a = dialog(); if (a) st.exports.push({ ...args, output: a }); return a; },
    'plugin:event|listen': ({ event, handler }) => {
      listeners.set(event, [...(listeners.get(event) ?? []), handler]);
      return handler;
    },
    'plugin:event|unlisten': ({ event, eventId }) => {
      listeners.set(event, (listeners.get(event) ?? []).filter((id) => id !== eventId));
      return null;
    },
    'plugin:window|destroy': () => { st.destroyed = true; return null; },
  };

  Object.assign(window, {
    __TAURI_INTERNALS__: {
      metadata: { currentWindow: { label: 'main' }, currentWebview: { windowLabel: 'main', label: 'main' } },
      transformCallback: (cb?: Callback, once = false) => {
        const id = nextId++;
        callbacks.set(id, (data) => { if (once) callbacks.delete(id); return cb?.(data); });
        return id;
      },
      unregisterCallback: (id: number) => callbacks.delete(id),
      convertFileSrc: (path: string, protocol = 'asset') => `http://${protocol}.localhost/${encodeURIComponent(path)}`,
      invoke: async (cmd: string, args: Partial<Args> = {}) => (commands[cmd] ?? fail(`fake-tauri: no command ${cmd}`))(args as Args),
    },
    __TAURI_EVENT_PLUGIN_INTERNALS__: { unregisterListener: () => {} },
  });

  return {
    state: st,
    text: (path: string) => st.files[path]?.content,
    queueDialog: (answer: string) => { st.dialogs.push(answer); },
    /** Another program edits the file. */
    writeOutside: (path: string, content: string) => {
      const k = findFile(path) ?? path;
      st.files[k] = { content, mtime: ++st.clock };
      changed(k);
    },
    emit,
    requestClose: () => emit('tauri://close-requested', null),
  };
}

export type Fake = ReturnType<typeof installFakeTauri>;
