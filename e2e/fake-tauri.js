// A stand-in for the Rust backend, injected before the app loads (page.addInitScript).
// In-memory files under C:\notes, kept in sessionStorage so they survive a reload.
// It mirrors the command contracts in src-tauri/src/commands; the real Rust is covered by `cargo test`.
// shortcut: no path allow-list and no Windows name rules here; those are tested in Rust only.
(() => {
  const KEY = 'fake-tauri';
  const lc = (p) => p.toLowerCase();
  const base = (p) => p.slice(p.lastIndexOf('\\') + 1);
  const parent = (p) => p.slice(0, p.lastIndexOf('\\'));
  const isMd = (n) => /\.(md|markdown|mdown|txt)$/i.test(n);

  const seed = {
    clock: 1000,
    dirs: ['C:\\notes', 'C:\\notes\\projects'],
    files: {
      'C:\\notes\\Welcome.md': { content: '# Welcome\n\nSome **bold** text.\n\n## Second\n\nMore text.\n', mtime: 1000 },
      'C:\\notes\\todo.md': { content: '- [ ] milk\n- [x] bread\n', mtime: 1000 },
      'C:\\notes\\projects\\plan.md': { content: '# Plan\n', mtime: 1000 },
    },
    trash: [],
    recents: [{ path: 'C:\\notes', isDir: true }],
    dialogs: [], // queued answers for pick_* and export_document; empty = the user cancelled
    exports: [],
    destroyed: false,
  };
  const st = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') ?? structuredClone(seed);
  const save = () => sessionStorage.setItem(KEY, JSON.stringify(st));
  const findFile = (p) => Object.keys(st.files).find((k) => lc(k) === lc(p));
  const findDir = (p) => st.dirs.find((d) => lc(d) === lc(p));
  const exists = (p) => findFile(p) ?? findDir(p);
  const fail = (msg) => { throw msg; }; // Rust commands reject with a string

  // ---- events (same wire format as @tauri-apps/api) ----
  const callbacks = new Map();
  const listeners = new Map(); // event -> [callback id]
  let nextId = 1;
  const emit = (event, payload) => {
    for (const id of listeners.get(event) ?? []) callbacks.get(id)?.({ event, id, payload });
  };
  // the real watcher reports every write, ours included, about 300 ms later
  const changed = (...paths) => setTimeout(() => emit('fs-changed', paths), 300);

  const tree = (dir) => {
    const kids = [
      ...st.dirs.filter((d) => lc(parent(d)) === lc(dir)).map((d) => ({ name: base(d), path: d, isDir: true, children: tree(d) })),
      ...Object.keys(st.files).filter((f) => lc(parent(f)) === lc(dir) && isMd(base(f)))
        .map((f) => ({ name: base(f), path: f, isDir: false, children: [] })),
    ];
    return kids.sort((a, b) => (a.isDir === b.isDir ? lc(a.name).localeCompare(lc(b.name)) : a.isDir ? -1 : 1));
  };
  const dialog = () => { const a = st.dialogs.shift(); save(); return a ?? null; };
  const opened = (p) => ({ path: exists(p) ?? fail(`Não encontrado: ${p}`), isDir: !!findDir(p) });

  const commands = {
    read_directory_tree: ({ path }) => (findDir(path) ? tree(findDir(path)) : fail(`Pasta não encontrada: ${path}`)),
    read_markdown_file: ({ path }) => {
      const k = findFile(path) ?? fail(`Arquivo não encontrado: ${path}`);
      const f = st.files[k];
      return { path: k, name: base(k), content: f.content, lineEnding: 'lf', modifiedMs: f.mtime, lossy: !!f.lossy };
    },
    write_markdown_file: ({ path, content }) => {
      if (!findDir(parent(path))) fail(`Pasta não encontrada: ${parent(path)}`);
      const k = findFile(path) ?? path;
      st.files[k] = { content, mtime: ++st.clock };
      save(); changed(k);
      return st.clock;
    },
    file_modified: ({ path }) => { const k = findFile(path); return k ? st.files[k].mtime : null; },
    create_file: ({ dir, name }) => {
      const p = `${dir}\\${name}`;
      if (exists(p)) fail(`"${name}" já existe aqui.`);
      st.files[p] = { content: '', mtime: ++st.clock };
      save(); changed(p);
      return p;
    },
    create_folder: ({ dir, name }) => {
      const p = `${dir}\\${name}`;
      if (exists(p)) fail(`"${name}" já existe aqui.`);
      st.dirs.push(p);
      save(); changed(p);
      return p;
    },
    rename_path: ({ path, newName }) => {
      const from = exists(path) ?? fail(`Não encontrado: ${path}`);
      const to = `${parent(from)}\\${newName}`;
      if (exists(to) && lc(to) !== lc(from)) fail(`"${newName}" já existe aqui.`);
      const move = (p) => (lc(p) === lc(from) || lc(p).startsWith(lc(from) + '\\') ? to + p.slice(from.length) : p);
      st.files = Object.fromEntries(Object.entries(st.files).map(([k, v]) => [move(k), v]));
      st.dirs = st.dirs.map(move);
      save(); changed(from, to);
      return to;
    },
    delete_to_trash: ({ path }) => {
      const p = exists(path) ?? fail(`Não encontrado: ${path}`);
      const inside = (k) => lc(k) === lc(p) || lc(k).startsWith(lc(p) + '\\');
      st.trash.push(p);
      st.files = Object.fromEntries(Object.entries(st.files).filter(([k]) => !inside(k)));
      st.dirs = st.dirs.filter((d) => !inside(d));
      save(); changed(p);
    },
    pick_folder: () => { const a = dialog(); return a && opened(a); },
    pick_file: () => { const a = dialog(); return a && opened(a); },
    pick_save_path: () => {
      const a = dialog();
      if (a && !findFile(a)) { st.files[a] = { content: '', mtime: ++st.clock }; save(); }
      return a;
    },
    open_recent: ({ path }) => opened(path),
    activate_path: ({ path }) => opened(path),
    recent_list: () => st.recents.filter((r) => exists(r.path)),
    export_document: (args) => { const a = dialog(); if (a) { st.exports.push({ ...args, output: a }); save(); } return a; },
    'plugin:event|listen': ({ event, handler }) => {
      listeners.set(event, [...(listeners.get(event) ?? []), handler]);
      return handler;
    },
    'plugin:event|unlisten': ({ event, eventId }) => {
      listeners.set(event, (listeners.get(event) ?? []).filter((id) => id !== eventId));
    },
    'plugin:window|destroy': () => { st.destroyed = true; save(); },
  };

  window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: 'main' }, currentWebview: { windowLabel: 'main', label: 'main' } },
    transformCallback: (cb, once = false) => {
      const id = nextId++;
      callbacks.set(id, (data) => { if (once) callbacks.delete(id); return cb?.(data); });
      return id;
    },
    unregisterCallback: (id) => callbacks.delete(id),
    convertFileSrc: (path, protocol = 'asset') => `http://${protocol}.localhost/${encodeURIComponent(path)}`,
    invoke: async (cmd, args = {}) => {
      const run = commands[cmd] ?? fail(`fake-tauri: no command ${cmd}`);
      return run(args);
    },
  };
  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener: () => {} };

  // test controls
  window.__fake = {
    state: () => st,
    queueDialog: (answer) => { st.dialogs.push(answer); save(); },
    writeOutside: (path, content) => { // another program edits the file
      const k = findFile(path) ?? path;
      st.files[k] = { content, mtime: ++st.clock };
      save(); changed(k);
    },
    emit,
    requestClose: () => emit('tauri://close-requested', null),
  };
})();
